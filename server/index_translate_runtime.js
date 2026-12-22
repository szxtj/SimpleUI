// 共享 Index-Translate-2B 运行时托管模块（单进程双槽 -np 2 + 引用计数租约）
//
// 供 subtitle_service.js（槽位 0，端口 1249）与 translate_service.js（槽位 1，端口 1249）共用：
//   - 单一 llama-server 实例加载同一份 Metal 权重 buffer，双槽并行避免长段落翻译阻塞实时字幕；
//   - 引用计数租约（'subtitles' / 'quick'）：
//       · 任一方 acquire() 启动或复用实例（SingleflightRunner 防并发重复拉起）；
//       · 任一方 release() 仅释放自身租约，仅当所有租约归零时立即终止进程释放统一内存；
//       · 显式 forceStop()（删除模型 / 应用退出）立即清空租约并终止进程。
//   - 本模块不依赖 subtitle_service / translate_service，杜绝循环引用。

import http from 'http';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { spawn, execSync } from 'child_process';
import { fileURLToPath } from 'url';
import { startWatchdog } from './watchdog.js';
import { SingleflightRunner } from './idle_lifecycle.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const HOME = os.homedir();
const userConfigDir = path.join(HOME, 'Library', 'Application Support', 'SimpleUI');

export const SUBTITLE_MODELS_DIR = path.join(userConfigDir, 'models', 'subtitles_pipeline');
export const INDEX_TRANSLATE_MODEL_FILE = 'index_translate_2b_q4_k_m.gguf';
export const INDEX_TRANSLATE_PORT = 1249;
export const INDEX_TRANSLATE_PID_FILE = '/tmp/simpleui_index_translate.pid';
const LEGACY_SUBTITLE_TRANS_PID_FILE = '/tmp/simpleui_subtitle_trans.pid';
const LEGACY_QUICK_PID_FILE = '/tmp/simpleui_translate_quick.pid';
export const INDEX_TRANSLATE_LOG_FILE = path.join(HOME, 'Library', 'Logs', 'simpleui-index-translate.log');

// 双槽总上下文：单句字幕（~1024）+ 整段选区快速翻译（~4096）= 5120
export const INDEX_TRANSLATE_SLOTS = 2;
export const INDEX_TRANSLATE_CTX_SIZE = 5120;

export const INDEX_TRANSLATE_SLOT = {
  subtitles: 0,
  quick: 1,
};

function readPidFile(pidFile) {
  try {
    if (!fs.existsSync(pidFile)) return null;
    const raw = fs.readFileSync(pidFile, 'utf-8').trim();
    const pid = parseInt(raw, 10);
    return Number.isInteger(pid) && pid > 0 ? pid : null;
  } catch {
    return null;
  }
}

function isPidAlive(pid) {
  if (!pid || pid <= 0) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

/**
 * 解析标准内置文件夹中的 llama-server 及其动态库目录：
 *   1. App 包内内置目录: Contents/Resources/llama/{bin/llama-server, lib}
 *   2. 开发态项目内置目录: bin/llama/{bin/llama-server, lib}
 *   3. 用户级标准内置目录: ~/Library/Application Support/SimpleUI/runtime/llama/{bin/llama-server, lib}
 */
export function resolveLlamaRuntime() {
  const roots = [
    path.resolve(__dirname, '../llama'),
    path.resolve(__dirname, '../bin/llama'),
    path.join(userConfigDir, 'runtime', 'llama'),
  ];

  for (const root of roots) {
    const binPath = path.join(root, 'bin', 'llama-server');
    if (fs.existsSync(binPath)) {
      const libDir = path.join(root, 'lib');
      return {
        ready: true,
        binPath,
        libDir: fs.existsSync(libDir) ? libDir : path.dirname(binPath),
        bundled: !root.startsWith(userConfigDir),
      };
    }
  }

  return {
    ready: false,
    binPath: null,
    libDir: path.join(userConfigDir, 'runtime', 'llama', 'lib'),
    bundled: false,
  };
}

export class IndexTranslateRuntime {
  constructor(opts = {}) {
    this.port = opts.port ?? INDEX_TRANSLATE_PORT;
    this.pidFile = opts.pidFile ?? INDEX_TRANSLATE_PID_FILE;
    this.logFile = opts.logFile ?? INDEX_TRANSLATE_LOG_FILE;
    this.modelPath = opts.modelPath ?? path.join(SUBTITLE_MODELS_DIR, INDEX_TRANSLATE_MODEL_FILE);
    this.slots = opts.slots ?? INDEX_TRANSLATE_SLOTS;
    this.ctxSize = opts.ctxSize ?? INDEX_TRANSLATE_CTX_SIZE;

    // 测试注入钩子（生产态走默认真实实现）
    this._resolveRuntime = opts.resolveRuntime || resolveLlamaRuntime;
    this._spawnImpl = opts.spawnImpl || spawn;
    this._checkHealthImpl = opts.checkHealthImpl || ((port) => this._defaultCheckHealth(port));
    this._pollIntervalMs = opts.pollIntervalMs ?? 300;
    this._maxPollAttempts = opts.maxPollAttempts ?? 160;
    this._enableWatchdog = opts.enableWatchdog ?? true;
    this._skipSystemCleanup = opts.skipSystemCleanup ?? false;

    this.proc = null;
    this.watchdog = null;
    this.leases = new Set();
    this.spawnGeneration = 0;
    this.singleflight = new SingleflightRunner();
    this.initialized = false;
  }

  init() {
    if (this.initialized) return;
    this.initialized = true;
    this.cleanStaleProcesses();
    this.ensureWatchdog();
  }

  ensureWatchdog() {
    if (!this._enableWatchdog || this.watchdog) return;
    try {
      this.watchdog = startWatchdog({ pidFile: this.pidFile, binaryBasename: 'llama-server' });
    } catch {
      this.watchdog = null;
    }
  }

  hasLease(owner) {
    return this.leases.has(owner);
  }

  leaseCount() {
    return this.leases.size;
  }

  getLeases() {
    return Array.from(this.leases);
  }

  isRunning() {
    if (this.proc && !this.proc.killed) {
      if (this.proc.exitCode === null || this.proc.exitCode === undefined) {
        return true;
      }
    }
    return isPidAlive(readPidFile(this.pidFile));
  }

  isStarting() {
    return this.singleflight.isRunning(`start:${this.spawnGeneration}`);
  }

  buildArgs(modelPath = this.modelPath) {
    return [
      '-m',
      modelPath,
      '--host',
      '127.0.0.1',
      '--port',
      String(this.port),
      '-ngl',
      '99',
      '-fa',
      'on',
      '-np',
      String(this.slots),
      '-c',
      String(this.ctxSize),
      '--cache-reuse',
      '64',
      '--jinja',
      '--reasoning',
      'off',
    ];
  }

  _defaultCheckHealth(port = this.port) {
    return new Promise((resolve) => {
      const req = http.get(`http://127.0.0.1:${port}/health`, { timeout: 1000 }, (res) => {
        res.resume();
        resolve(res.statusCode === 200);
      });
      req.on('error', () => resolve(false));
      req.setTimeout(1000, () => {
        req.destroy();
        resolve(false);
      });
    });
  }

  checkHealth() {
    return this._checkHealthImpl(this.port);
  }

  /**
   * 申请租约并确保共享 llama-server 已就绪。
   * 返回 true 表示就绪；false 表示启动失败或等待期间租约已被释放/取消。
   */
  async acquire(owner) {
    const key = String(owner || '').trim();
    if (!key) throw new Error('IndexTranslateRuntime.acquire requires owner');

    this.ensureWatchdog();
    this.leases.add(key);
    const myGen = this.spawnGeneration;

    // 快速路径：已在运行且健康
    if (await this.checkHealth()) {
      if (!this.leases.has(key) || myGen !== this.spawnGeneration) {
        return false;
      }
      return true;
    }

    const ok = await this.singleflight.run(`start:${myGen}`, () => this._startInternal(myGen));

    // 启动期间发生 forceStop 或当前 owner 已主动 release
    if (!this.leases.has(key) || myGen !== this.spawnGeneration) {
      if (this.leases.size === 0 && this.proc) {
        this._killCurrentProc();
      }
      return false;
    }

    if (!ok) {
      this.leases.delete(key);
      return false;
    }

    return true;
  }

  /**
   * 释放指定租约；若所有租约都已归零，立即终止共享进程释放统一内存。
   * 返回 true 表示进程已被停止（无剩余租约），false 表示仍有其他调用方在复用。
   */
  release(owner) {
    const key = String(owner || '').trim();
    if (key) {
      this.leases.delete(key);
    }
    if (this.leases.size > 0) {
      console.log(
        `[IndexTranslate] 释放租约 ${key || '-'}，仍有 ${this.leases.size} 个调用方复用 (${this.getLeases().join(', ')})，保持运行`
      );
      return false;
    }
    this.spawnGeneration += 1;
    this._killCurrentProc();
    return true;
  }

  /**
   * 无视租约立即停止共享进程（用于删除共享模型权重、应用退出清理）。
   */
  forceStop() {
    this.leases.clear();
    this.spawnGeneration += 1;
    this._killCurrentProc();
  }

  _killCurrentProc() {
    if (this.proc) {
      const p = this.proc;
      this.proc = null;
      try {
        p.kill('SIGKILL');
      } catch {}
    }
    try {
      const pid = readPidFile(this.pidFile);
      if (isPidAlive(pid)) {
        try {
          process.kill(pid, 'SIGKILL');
        } catch {}
      }
      if (fs.existsSync(this.pidFile)) fs.unlinkSync(this.pidFile);
    } catch {}
  }

  cleanStaleProcesses() {
    if (this._skipSystemCleanup) return;
    for (const pf of [this.pidFile, LEGACY_SUBTITLE_TRANS_PID_FILE, LEGACY_QUICK_PID_FILE]) {
      const pid = readPidFile(pf);
      if (isPidAlive(pid)) {
        try {
          process.kill(pid, 'SIGTERM');
        } catch {}
        try {
          process.kill(pid, 'SIGKILL');
        } catch {}
      }
      try {
        if (fs.existsSync(pf)) fs.unlinkSync(pf);
      } catch {}
    }
    try {
      execSync(`pkill -f "llama-server.*--port ${this.port}"`, { stdio: 'ignore' });
    } catch {}
    try {
      execSync('pkill -f "llama-server.*--port 1248"', { stdio: 'ignore' });
    } catch {}
  }

  async _startInternal(expectedGen = this.spawnGeneration) {
    // 进入单飞前再次确认是否已有健康实例
    if (await this.checkHealth()) {
      return this.leases.size > 0 && expectedGen === this.spawnGeneration;
    }
    if (this.leases.size === 0 || expectedGen !== this.spawnGeneration) {
      return false;
    }

    const myGen = expectedGen;
    const runtime = this._resolveRuntime();
    if (!runtime?.ready || !runtime?.binPath) {
      console.error('[IndexTranslate] 未找到内置 llama-server 运行时');
      return false;
    }

    if (!this._skipSystemCleanup && !this.proc) {
      try {
        execSync(`pkill -f "llama-server.*--port ${this.port}"`, { stdio: 'ignore' });
      } catch {}
    }

    const fallbackLibDir = path.join(userConfigDir, 'runtime', 'llama', 'lib');
    const dyldPath = [runtime.libDir, fallbackLibDir, process.env.DYLD_LIBRARY_PATH]
      .filter(Boolean)
      .join(':');

    console.log(
      `[IndexTranslate] 正在启动共享翻译服务 (端口 ${this.port}, -np ${this.slots}, -c ${this.ctxSize}, leases: ${this.getLeases().join(', ')})...`
    );

    const proc = this._spawnImpl(runtime.binPath, this.buildArgs(), {
      stdio: ['ignore', 'pipe', 'pipe'],
      env: {
        ...process.env,
        DYLD_LIBRARY_PATH: dyldPath,
        DYLD_FALLBACK_LIBRARY_PATH: dyldPath,
      },
    });
    this.proc = proc;

    let logStream = null;
    if (!this._skipSystemCleanup) {
      try {
        fs.mkdirSync(path.dirname(this.logFile), { recursive: true });
        logStream = fs.createWriteStream(this.logFile, { flags: 'w' });
      } catch {}
      const capture = (d) => {
        try {
          logStream?.write(d);
        } catch {}
      };
      proc.stdout?.on('data', capture);
      proc.stderr?.on('data', capture);
      try {
        if (proc.pid) fs.writeFileSync(this.pidFile, String(proc.pid));
      } catch {}
    }

    let exitedEarly = false;
    proc.on?.('exit', () => {
      exitedEarly = true;
      if (this.proc === proc) {
        this.proc = null;
        this.leases.clear();
        try {
          if (fs.existsSync(this.pidFile)) fs.unlinkSync(this.pidFile);
        } catch {}
      }
      try {
        logStream?.end();
      } catch {}
    });

    let alive = false;
    for (let i = 0; i < this._maxPollAttempts; i++) {
      // 等待期间所有租约已释放或被 forceStop → 立刻中止并回收子进程
      if (exitedEarly || this.leases.size === 0 || myGen !== this.spawnGeneration) {
        break;
      }
      if (this._pollIntervalMs > 0) {
        await new Promise((r) => setTimeout(r, this._pollIntervalMs));
      }
      if (exitedEarly || this.leases.size === 0 || myGen !== this.spawnGeneration) {
        break;
      }
      if (await this.checkHealth()) {
        alive = true;
        break;
      }
    }

    if (!alive || this.leases.size === 0 || myGen !== this.spawnGeneration) {
      if (this.proc === proc) {
        this._killCurrentProc();
      } else {
        try {
          proc.kill?.('SIGKILL');
        } catch {}
      }
      return false;
    }

    console.log(
      `[IndexTranslate] ✅ 共享翻译服务已就绪 (端口 ${this.port}, -np ${this.slots}, -c ${this.ctxSize})`
    );
    return true;
  }

  shutdownSync() {
    this.forceStop();
  }

  shutdownForce() {
    this.forceStop();
    this.cleanStaleProcesses();
  }
}

export const indexTranslateRuntime = new IndexTranslateRuntime();
