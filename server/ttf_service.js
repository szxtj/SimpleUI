// 模型服务托管模块（支持 TurboFieldfare / Mference / Maple MLX 三引擎切换）
//
// 职责：把模型服务的日常管理能力（启停 / 运行参数 / 路径 / 日志）
// 内置到 SimpleUI 的 Node 服务层，SimpleUI 成为本地模型服务的唯一管理方：
//   - 支持在 TurboFieldfare (Gemma 4)、Mference (Qwen 3.6)、Maple MLX (Maple 20B-A1B) 之间切换；
//   - 随 SimpleUI 启动自动拉起选中的基础模型服务（enabled 开关，默认开启）；
//   - 切换引擎时严格互斥，安全停止前一个模型以彻底释放统一显存；
//   - SimpleUI 退出时一并终止服务（与 wiki 数据库服务行为对齐）；
//   - 配置持久化在 SimpleUI 自己的 model_config.json。
//
// 运行时依赖：
//   - TurboFieldfare: ttf_server.sh -> .build/release/TurboFieldfareServer (默认端口 1235)
//   - Watershed: watershed_server.sh -> Packages/WatershedNextCore/.build/release/watershed-next-cli (默认端口 1245)
//   - Maple MLX: maple_mlx_server.sh -> 独立 Python venv 里的 mlx_lm.server (默认端口 1242)
//     运行时与权重都由本模块托管（见 maple_download.js），首次使用需在设置面板下载。
//   - Qwen 3.5 9B: qwen_qa_server.sh -> 随包 TTS/OCR Python 的 mlx_vlm server
//     (默认端口 1243，含视觉塔，支持图片输入)；只托管权重（见 qwen_qa_download.js）。

import { spawn, execSync } from 'child_process';
import crypto from 'crypto';
import fs from 'fs';
import os from 'os';
import path from 'path';
import http from 'http';
import { fileURLToPath } from 'url';
import { startWatchdog } from './watchdog.js';
import { MapleModelDownloader, MapleRuntimeInstaller } from './maple_download.js';
import { QwenQaModelDownloader } from './qwen_qa_download.js';
import { IdleUnloadController, SingleflightRunner } from './idle_lifecycle.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const HOME = os.homedir();

// ----------------------------- 配置持久化 -----------------------------

const userConfigDir = path.join(HOME, 'Library', 'Application Support', 'SimpleUI');
const CONFIG_FILE = path.join(userConfigDir, 'model_config.json');
const SETTINGS_FILE = path.join(userConfigDir, 'settings.json');
const WATERSHED_API_KEY_FILE = path.join(userConfigDir, 'watershed_api_key');

export const PROVIDER_TO_ENGINE = {
  ttf: 'turbo-fieldfare',
  local: 'turbo-fieldfare',
  watershed: 'watershed',
  maple: 'maple-mlx',
  'qwen-qa': 'qwen-qa',
};

export const ENGINE_TO_PROVIDER = {
  'turbo-fieldfare': 'ttf',
  watershed: 'watershed',
  'maple-mlx': 'maple',
  'qwen-qa': 'qwen-qa',
};

/** 仅由 SimpleUI 全权托管的本地模型（Maple / Qwen 3.5 9B）启用「按需待命 + 闲置自动释放」 */
export const MANAGED_ON_DEMAND_ENGINES = new Set(['maple-mlx', 'qwen-qa']);

function readAppSettingsSafe() {
  try {
    if (!fs.existsSync(SETTINGS_FILE)) return null;
    const raw = fs.readFileSync(SETTINGS_FILE, 'utf-8');
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    return null;
  }
}

function normalizeActiveProvider(raw) {
  if (raw === 'local' || raw === 'custom') return 'qwen-qa';
  if (raw === 'ttf' || raw === 'watershed' || raw === 'maple' || raw === 'qwen-qa' || raw === 'deepseek') {
    return raw;
  }
  return 'qwen-qa';
}

// 兼容导出：TurboFieldfareBar 读取的 config.env
const ENV_EXPORT_DIR = path.join(HOME, 'Library', 'Application Support', 'TurboFieldfare');
const ENV_EXPORT_FILE = path.join(ENV_EXPORT_DIR, 'config.env');

export const ENGINE_METADATA = {
  'turbo-fieldfare': {
    name: 'TurboFieldfare',
    modelName: 'Gemma 4 26B',
    defaultPort: 1235,
    binaryBasename: 'TurboFieldfareServer',
    pidFile: '/tmp/turbo_fieldfare_server.pid',
    logFile: process.env.TTF_LOG_FILE || path.join(HOME, 'Library', 'Logs', 'turbo-fieldfare.log'),
    projectUrl: 'https://github.com/drumih/turbo-fieldfare',
    scriptBasename: 'ttf_server.sh',
  },
  'watershed': {
    name: 'Watershed',
    modelName: 'Qwen4-35B-A3B (4-bit)',
    defaultPort: 1245,
    binaryBasename: 'watershed-next-cli',
    pidFile: '/tmp/watershed_server.pid',
    logFile: path.join(HOME, 'Library', 'Logs', 'watershed.log'),
    projectUrl: 'https://github.com/mpesce/watershed-next',
    scriptBasename: 'watershed_server.sh',
  },
  'maple-mlx': {
    name: 'Maple MLX',
    modelName: 'Maple Preview 20B-A1B',
    defaultPort: 1242,
    // 看门狗只拿它做命令行校验（`ps -o args=` 里含 mlx_lm.server），不做全局匹配
    binaryBasename: 'mlx_lm.server',
    pidFile: '/tmp/maple_mlx_server.pid',
    logFile: path.join(HOME, 'Library', 'Logs', 'maple-mlx.log'),
    projectUrl: 'https://github.com/deepgrove-ai/mlx-lm-deepgrove',
    scriptBasename: 'maple_mlx_server.sh',
  },
  'qwen-qa': {
    name: 'Qwen 3.5 9B',
    modelName: 'Qwen 3.5 9B (4-bit MLX)',
    defaultPort: 1243,
    // 随包分发 TTS/OCR 共享 Python（mlx-vlm），看门狗按命令行校验
    binaryBasename: 'mlx_vlm.server',
    pidFile: '/tmp/qwen_qa_server.pid',
    logFile: path.join(HOME, 'Library', 'Logs', 'qwen-qa.log'),
    projectUrl: 'https://github.com/Blaizzy/mlx-vlm',
    scriptBasename: 'qwen_qa_server.sh',
  },
};

/** 全部受管引擎（顺序即界面顺序） */
export const ALL_ENGINES = ['qwen-qa', 'watershed', 'turbo-fieldfare', 'maple-mlx'];

const defaultWatershedDir = path.join(HOME, 'watershed-next');

export function findWatershedModelDir(projectDir) {
  const candidates = [
    path.join(projectDir, 'models', 'Qwen4-35B-A3B-MLX-4bit'),
    path.join(projectDir, 'models', 'Qwen4-35B-A3B-mlx-3bit'),
    path.join(projectDir, 'models', 'Qwen4-35B-A3B-mlx-3bit-dwq'),
  ];
  const hasWeights = (dir) => {
    try {
      if (!fs.existsSync(path.join(dir, 'config.json')) || !fs.existsSync(path.join(dir, 'tokenizer.json'))) {
        return false;
      }
      return fs.readdirSync(dir).some((f) => f.endsWith('.safetensors'));
    } catch {
      return false;
    }
  };
  for (const dir of candidates) {
    if (hasWeights(dir)) return dir;
  }
  try {
    const modelsRoot = path.join(projectDir, 'models');
    if (fs.existsSync(modelsRoot)) {
      for (const ent of fs.readdirSync(modelsRoot, { withFileTypes: true })) {
        if (!ent.isDirectory() || ent.name.startsWith('.')) continue;
        const full = path.join(modelsRoot, ent.name);
        if (hasWeights(full)) return full;
      }
    }
  } catch {}
  return candidates[0];
}

// Maple MLX 的运行时与权重由 SimpleUI 托管（非用户自备仓库）
export const SUPPORT_DIR = path.join(userConfigDir);
export const DEFAULT_MAPLE_RUNTIME_DIR = path.join(SUPPORT_DIR, 'runtimes', 'maple-mlx');
export const DEFAULT_MAPLE_MODEL_DIR = path.join(SUPPORT_DIR, 'models', 'maple-preview-2bit-mlx');
// Qwen 3.5 9B：运行时复用 Maple 的 Python，只单独托管权重
export const DEFAULT_QWEN_QA_MODEL_DIR = path.join(SUPPORT_DIR, 'models', 'qwen35-9b-mlx');

export const DEFAULT_MODEL_CONFIG = {
  enabled: false,
  engine: 'qwen-qa', // 'qwen-qa' | 'watershed' | 'turbo-fieldfare' | 'maple-mlx'
  ttfEnabled: false,
  watershedEnabled: false,
  mapleEnabled: false,
  qwenQaEnabled: false,

  // 1. TurboFieldfare 配置参数
  projectDir: path.join(HOME, 'turbo-fieldfare'),
  port: 1235,
  maxContext: 16384,
  expertCacheSlots: 32,
  expertCachePolicy: 'lfu',
  prefill: 'on',
  prefillChunkTokens: 'auto',
  visionResidency: 'on-demand',
  promptCacheMode: 'single-prefix',
  thinking: 'default',
  rdadvise: 'adaptive',
  allowUnbackedContext: false,

  // 2. Watershed (Qwen4-35B-A3B) 外置托管最优默认参数（M4 16GB + TB5 SSD 实测）
  watershedProjectDir: defaultWatershedDir,
  watershedPort: 1245,
  watershedMaxContext: 16384,
  watershedExpertPoolMB: 6144,
  watershedIoThreads: 0,
  watershedKeepWarm: true,
  watershedKvHalf: true,

  // 3. Maple MLX 配置参数（运行时 + 权重由 SimpleUI 托管）
  maplePort: 1242,
  maplePromptCacheSize: 4,
  maplePrefillStepSize: 2048,
  mapleFlashHead: false,

  // 4. Qwen 3.5 9B 配置参数（问答引擎：默认不推理、上下文压低以便 16GB 机器可用）
  qwenQaPort: 1243,
  qwenQaMaxTokens: 4096,
  qwenQaPromptCacheSize: 2,
  qwenQaThinking: false,

  // 闲置自动卸载（仅对 SimpleUI 全权托管的 maple-mlx / qwen-qa 生效，0 表示不自动释放）
  idleUnloadMin: 30,

  // 兼容历史配置字段（旧「自动重启」逻辑已移除）
  idleAutoResetMinutes: 0,
};

// 合法取值域
const ENUMS = {
  engine: ALL_ENGINES,
  // TurboFieldfare
  expertCacheSlots: [8, 16, 24, 32],
  expertCachePolicy: ['lfu', 'lru'],
  prefill: ['on', 'off'],
  prefillChunkTokens: ['auto', '32', '64', '128', '256'],
  visionResidency: ['on-demand', 'keep-ready'],
  promptCacheMode: ['single-prefix', 'off'],
  thinking: ['default', 'on', 'off'],
  rdadvise: ['adaptive', 'bounded', 'default', 'off'],
  maxContext: [4096, 8192, 16384, 32768, 65536, 98304, 131072, 196608, 262144],
  // Watershed (Qwen4-35B-A3B)
  watershedMaxContext: [8192, 16384, 32768],
  watershedExpertPoolMB: [0, 1024, 2048, 3072, 4096, 5120, 6144, 7168],
  watershedIoThreads: [0, 4, 8, 12, 16],
  // Maple MLX（mlx_lm.server 只接受生成参数，没有上下文/专家槽概念）
  maplePromptCacheSize: [1, 2, 4, 8, 16],
  maplePrefillStepSize: [512, 1024, 2048, 4096],
  // Qwen 3.5 9B（同样走 mlx_lm.server；上下文由模型自身决定，这里只管生成与缓存）
  qwenQaMaxTokens: [1024, 2048, 4096, 8192],
  qwenQaPromptCacheSize: [1, 2, 4, 8],
};

function loadStoredConfig() {
  try {
    if (fs.existsSync(CONFIG_FILE)) {
      const data = JSON.parse(fs.readFileSync(CONFIG_FILE, 'utf-8'));
      if (data && typeof data === 'object') {
        // 基础模型服务不做闲置自动退出：旧配置里残留的 30 分钟一律归零
        return { ...DEFAULT_MODEL_CONFIG, ...data, idleAutoResetMinutes: 0 };
      }
    }
  } catch (e) {
    // 配置损坏时回退默认值
  }
  return { ...DEFAULT_MODEL_CONFIG };
}

function expandHome(p) {
  if (typeof p !== 'string' || !p) return p;
  if (p === '~') return HOME;
  if (p.startsWith('~/')) return path.join(HOME, p.slice(2));
  return p;
}

function resolveProjectDir(dir, defaultDir) {
  const expanded = expandHome(String(dir || '').trim() || defaultDir);
  try {
    if (fs.existsSync(expanded)) {
      return fs.realpathSync(expanded);
    }
  } catch (e) {
    // ignore
  }
  return expanded;
}

function sanitizeConfig(partial) {
  const out = {};
  if (partial.enabled !== undefined) out.enabled = partial.enabled === true || partial.enabled === 'true';
  if (partial.ttfEnabled !== undefined) out.ttfEnabled = partial.ttfEnabled === true || partial.ttfEnabled === 'true';
  if (partial.watershedEnabled !== undefined) out.watershedEnabled = partial.watershedEnabled === true || partial.watershedEnabled === 'true';
  if (partial.mapleEnabled !== undefined) out.mapleEnabled = partial.mapleEnabled === true || partial.mapleEnabled === 'true';
  if (partial.qwenQaEnabled !== undefined) out.qwenQaEnabled = partial.qwenQaEnabled === true || partial.qwenQaEnabled === 'true';
  if (partial.engine !== undefined && ENUMS.engine.includes(partial.engine)) {
    out.engine = partial.engine;
  }

  // TurboFieldfare
  if (partial.projectDir !== undefined) {
    const dir = String(partial.projectDir || '').trim();
    if (dir) out.projectDir = dir;
  }
  if (partial.port !== undefined) {
    const port = Number(partial.port);
    if (Number.isInteger(port) && port >= 1024 && port <= 65535) out.port = port;
  }
  if (partial.maxContext !== undefined) {
    const v = Number(partial.maxContext);
    if (ENUMS.maxContext.includes(v)) out.maxContext = v;
  }
  if (partial.expertCacheSlots !== undefined) {
    const v = Number(partial.expertCacheSlots);
    if (ENUMS.expertCacheSlots.includes(v)) out.expertCacheSlots = v;
  }
  for (const key of ['expertCachePolicy', 'prefill', 'visionResidency', 'promptCacheMode', 'thinking', 'rdadvise']) {
    if (partial[key] !== undefined && ENUMS[key].includes(partial[key])) out[key] = partial[key];
  }
  if (partial.prefillChunkTokens !== undefined) {
    const v = String(partial.prefillChunkTokens);
    if (ENUMS.prefillChunkTokens.includes(v)) out.prefillChunkTokens = v;
  }
  if (partial.allowUnbackedContext !== undefined) {
    out.allowUnbackedContext = partial.allowUnbackedContext === true || partial.allowUnbackedContext === 'true';
  }

  // Watershed (Qwen4-35B-A3B)
  if (partial.watershedProjectDir !== undefined) {
    const dir = String(partial.watershedProjectDir || '').trim();
    if (dir) out.watershedProjectDir = dir;
  }
  if (partial.watershedPort !== undefined) {
    const port = Number(partial.watershedPort);
    if (Number.isInteger(port) && port >= 1024 && port <= 65535) out.watershedPort = port;
  }
  if (partial.watershedMaxContext !== undefined) {
    const v = Number(partial.watershedMaxContext);
    if (ENUMS.watershedMaxContext.includes(v)) out.watershedMaxContext = v;
  }
  if (partial.watershedExpertPoolMB !== undefined) {
    const v = Number(partial.watershedExpertPoolMB);
    if (Number.isInteger(v) && v >= 0 && v <= 16384) out.watershedExpertPoolMB = v;
  }
  if (partial.watershedIoThreads !== undefined) {
    const v = Number(partial.watershedIoThreads);
    if (Number.isInteger(v) && v >= 0 && v <= 32) out.watershedIoThreads = v;
  }
  if (partial.watershedKeepWarm !== undefined) {
    out.watershedKeepWarm = partial.watershedKeepWarm === true || partial.watershedKeepWarm === 'true';
  }
  if (partial.watershedKvHalf !== undefined) {
    out.watershedKvHalf = partial.watershedKvHalf === true || partial.watershedKvHalf === 'true';
  }

  // Maple MLX：运行时与权重目录固定由 App 托管，这里刻意**不接受**路径覆写
  // （设置了也不生效，避免「面板能填、实际不认」的错觉）。
  if (partial.maplePort !== undefined) {
    const port = Number(partial.maplePort);
    if (Number.isInteger(port) && port >= 1024 && port <= 65535) out.maplePort = port;
  }
  for (const key of ['maplePromptCacheSize', 'maplePrefillStepSize']) {
    if (partial[key] !== undefined) {
      const v = Number(partial[key]);
      if (ENUMS[key].includes(v)) out[key] = v;
    }
  }

  // Qwen 3.5 9B：权重目录同样由 App 托管，只开放端口与两个内存相关项
  if (partial.qwenQaPort !== undefined) {
    const port = Number(partial.qwenQaPort);
    if (Number.isInteger(port) && port >= 1024 && port <= 65535) out.qwenQaPort = port;
  }
  for (const key of ['qwenQaMaxTokens', 'qwenQaPromptCacheSize']) {
    if (partial[key] !== undefined) {
      const v = Number(partial[key]);
      if (ENUMS[key].includes(v)) out[key] = v;
    }
  }
  if (partial.qwenQaThinking !== undefined) {
    out.qwenQaThinking = partial.qwenQaThinking === true || partial.qwenQaThinking === 'true';
  }
  if (partial.mapleTemperature !== undefined) {
    const v = Number(partial.mapleTemperature);
    if (Number.isFinite(v) && v >= 0 && v <= 2) out.mapleTemperature = v;
  }
  if (partial.mapleTopP !== undefined) {
    const v = Number(partial.mapleTopP);
    if (Number.isFinite(v) && v > 0 && v <= 1) out.mapleTopP = v;
  }
  if (partial.mapleTopK !== undefined) {
    const v = Number(partial.mapleTopK);
    if (Number.isInteger(v) && v >= 0 && v <= 256) out.mapleTopK = v;
  }
  if (partial.mapleMinP !== undefined) {
    const v = Number(partial.mapleMinP);
    if (Number.isFinite(v) && v >= 0 && v <= 1) out.mapleMinP = v;
  }
  if (partial.mapleRepPenalty !== undefined) {
    const v = Number(partial.mapleRepPenalty);
    if (Number.isFinite(v) && v >= 1 && v <= 2) out.mapleRepPenalty = v;
  }
  if (partial.mapleFlashHead !== undefined) {
    out.mapleFlashHead = partial.mapleFlashHead === true || partial.mapleFlashHead === 'true';
  }

  // 仅托管按需引擎（maple-mlx / qwen-qa）的闲置自动卸载时长（分钟，0 = 永不自动释放）
  if (partial.idleUnloadMin !== undefined) {
    const m = Number(partial.idleUnloadMin);
    if (Number.isFinite(m) && m >= 0) out.idleUnloadMin = m;
  }

  return out;
}

// ----------------------------- 进程状态辅助 -----------------------------

function readPidForFile(pidFile) {
  try {
    if (fs.existsSync(pidFile)) {
      const pid = parseInt(fs.readFileSync(pidFile, 'utf-8').trim(), 10);
      if (Number.isInteger(pid) && pid > 0) return pid;
    }
  } catch (e) {
    // ignore
  }
  return null;
}

function isPidAlive(pid) {
  if (!pid) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch (e) {
    return false;
  }
}

// ----------------------------- 服务类定义 -----------------------------

class TtfService {
  constructor() {
    this.config = loadStoredConfig();
    this.pendingOp = null; // 'start' | 'stop' | 'restart'
    this.pendingOpEngine = null; // 'turbo-fieldfare' | 'watershed' | 'maple-mlx' | 'qwen-qa' | null
    this.lastActionLog = '';
    this.lastActionAt = 0;
    this.watchdog = null;
    this.watchdogs = new Map();
    this.startRunner = new SingleflightRunner();
    this.idleController = new IdleUnloadController({
      name: 'ModelService',
      getTimeoutMin: () => Number(this.config.idleUnloadMin ?? 30),
      isRunning: () => this.runningManagedEngine() !== null,
      onIdle: () => this.stopManagedIdle(),
    });
    // Maple MLX：运行时安装与权重下载（首次使用需要按需下载）
    this.mapleModelDownloader = null;
    this.mapleRuntimeInstaller = null;
    // Qwen 3.5 9B：运行时复用 Maple 的 Python，只有权重需要下载
    this.qwenQaModelDownloader = null;
  }

  getActiveEngine() {
    const engine = this.config.engine;
    return ALL_ENGINES.includes(engine) ? engine : 'qwen-qa';
  }

  getActivePort() {
    return this.portForEngine(this.getActiveEngine());
  }

  /** 该引擎的「自动启动」独立开关对应的配置键 */
  engineEnabledKey(engine) {
    if (engine === 'watershed') return 'watershedEnabled';
    if (engine === 'maple-mlx') return 'mapleEnabled';
    if (engine === 'qwen-qa') return 'qwenQaEnabled';
    return 'ttfEnabled';
  }

  isEngineEnabled(engine) {
    return Boolean(this.config[this.engineEnabledKey(engine)]);
  }

  isManagedOnDemand(engine) {
    return MANAGED_ON_DEMAND_ENGINES.has(engine);
  }

  runningManagedEngine() {
    for (const engine of MANAGED_ON_DEMAND_ENGINES) {
      if (isPidAlive(this.readPid(engine))) return engine;
    }
    return null;
  }

  beginRequest(engine) {
    if (this.isManagedOnDemand(engine)) {
      this.idleController.beginRequest();
    }
  }

  endRequest(engine) {
    if (this.isManagedOnDemand(engine)) {
      this.idleController.endRequest();
    }
  }

  touchIdle(engine) {
    if (this.isManagedOnDemand(engine)) {
      this.idleController.touch();
    }
  }

  async stopManagedIdle() {
    const engine = this.runningManagedEngine();
    if (!engine) return;
    const minutes = Number(this.config.idleUnloadMin ?? 30);
    const notice = `已闲置 ${minutes} 分钟，自动释放 ${engine} 显存回到待命状态 (standby)`;
    console.log(`[ModelService] ${notice}`);
    this.lastActionLog = notice;
    this.lastActionAt = Date.now();
    this.pendingOp = 'stop';
    this.pendingOpEngine = engine;
    try {
      await this.stopEngine(engine);
    } finally {
      this.pendingOp = null;
      this.pendingOpEngine = null;
    }
  }

  async ensureRunning(engine) {
    const target = engine || this.getActiveEngine();
    // 严格校验当前目标引擎资产完整性：缺失时直接报错，绝不静默回退到其他引擎
    if (target === 'qwen-qa') {
      if (!this.getQwenQaModelDownloader().ready()) {
        return { ok: false, error: 'model_missing', engine: target };
      }
    } else if (target === 'maple-mlx') {
      if (!this.getMapleRuntimeInstaller().ready() || !this.getMapleModelDownloader().ready()) {
        return { ok: false, error: 'model_missing', engine: target };
      }
    } else if (target === 'watershed') {
      const wsDir = resolveProjectDir(this.config.watershedProjectDir, DEFAULT_MODEL_CONFIG.watershedProjectDir);
      const wsModel = findWatershedModelDir(wsDir);
      const ok =
        fs.existsSync(path.join(wsDir, 'Packages/WatershedNextCore/Package.swift')) &&
        fs.existsSync(path.join(wsDir, 'Packages/WatershedNextCore/.build/release/watershed-next-cli')) &&
        fs.existsSync(path.join(wsModel, 'config.json')) &&
        fs.existsSync(path.join(wsModel, 'tokenizer.json'));
      if (!ok) return { ok: false, error: 'external_not_ready', engine: target };
    } else if (target === 'turbo-fieldfare') {
      const ttfDir = resolveProjectDir(this.config.projectDir, DEFAULT_MODEL_CONFIG.projectDir);
      const ok =
        fs.existsSync(path.join(ttfDir, 'Package.swift')) &&
        fs.existsSync(path.join(ttfDir, '.build/release/TurboFieldfareServer')) &&
        fs.existsSync(path.join(ttfDir, 'scratch/gemma4/manifest.json'));
      if (!ok) return { ok: false, error: 'external_not_ready', engine: target };
    }
    if (isPidAlive(this.readPid(target)) && (await this.checkHealth(target))) {
      this.touchIdle(target);
      return { ok: true, existing: true, engine: target, port: this.portForEngine(target) };
    }
    return this.startRunner.run(target, async () => {
      if (isPidAlive(this.readPid(target)) && (await this.checkHealth(target))) {
        this.touchIdle(target);
        return { ok: true, existing: true, engine: target, port: this.portForEngine(target) };
      }
      const startRes = await this.startService(target);
      if (!startRes?.accepted) {
        return { ok: false, error: startRes?.reason || 'start_failed', detail: this.lastActionLog };
      }
      // 等待进程进入 healthy 状态（最长 90s）
      for (let i = 0; i < 180; i++) {
        if (await this.checkHealth(target)) {
          this.touchIdle(target);
          return { ok: true, existing: false, engine: target, port: this.portForEngine(target) };
        }
        if (i >= 4 && !isPidAlive(this.readPid(target))) {
          return { ok: false, error: 'process_exited', detail: this.lastActionLog };
        }
        await new Promise((r) => setTimeout(r, 500));
      }
      return { ok: false, error: 'startup_timeout', detail: this.lastActionLog };
    });
  }

  // ---- Maple MLX 托管资源（惰性构造：只有用到才建目录/对象） ----

  /**
   * Maple 的运行时与权重目录是**固定**的（App 托管），与语音输入 / 语音合成 / 实时字幕 /
   * 快速翻译 / 视觉识别五个服务保持同一套约定：用户只需要「安装/下载/启停」，
   * 不提供路径选择。配置里即使残留旧的 mapleModelDir/mapleRuntimeDir 也不采信。
   *
   * 运行时随包优先（打包态 Resources/server/maple-mlx，开发态 bin/maple_runtime，
   * 由 scripts/build_maple_runtime.sh 构建并带 .ready 标记）；两者都不存在时
   * 才回落用户目录的 venv（旧装配 / 未构建随包运行时的开发机）。
   */
  mapleDirs() {
    const bundled = [
      path.resolve(__dirname, 'maple-mlx'),
      path.resolve(__dirname, '..', 'bin', 'maple_runtime'),
    ].find((p) => fs.existsSync(path.join(p, 'bin', 'python')));
    return {
      runtimeDir: bundled || DEFAULT_MAPLE_RUNTIME_DIR,
      modelDir: DEFAULT_MAPLE_MODEL_DIR,
    };
  }

  getMapleModelDownloader() {
    const { modelDir } = this.mapleDirs();
    if (!this.mapleModelDownloader || this.mapleModelDownloader.modelDir !== modelDir) {
      this.mapleModelDownloader = new MapleModelDownloader(modelDir);
    }
    return this.mapleModelDownloader;
  }

  getMapleRuntimeInstaller() {
    const { runtimeDir } = this.mapleDirs();
    if (!this.mapleRuntimeInstaller || this.mapleRuntimeInstaller.runtimeDir !== runtimeDir) {
      this.mapleRuntimeInstaller = new MapleRuntimeInstaller(runtimeDir);
    }
    return this.mapleRuntimeInstaller;
  }

  /**
   * Qwen 3.5 9B 的目录：**运行时就是 Maple 那一份**（mlx-lm 已内置 qwen3_5），
   * 只有权重单独放 models/qwen35-9b-mlx。所以这里只需要一个 modelDir。
   */
  qwenQaDirs() {
    // Qwen 3.5 9B 用 mlx-vlm 起服务（带视觉塔，支持图片输入），
    // 运行时就是 TTS/OCR 共用的那份 Python —— 与 Maple 的 mlx-lm 运行时是两份不同的东西。
    const candidates = [
      path.join(__dirname, 'tts', 'python'),                                  // 打包态
      path.resolve(__dirname, '..', 'bin', 'tts_runtime', 'python'),          // 开发态
    ];
    const runtimeDir = candidates.find((d) => fs.existsSync(path.join(d, 'bin', 'python3'))) || candidates[0];
    return { runtimeDir, modelDir: DEFAULT_QWEN_QA_MODEL_DIR };
  }

  getQwenQaModelDownloader() {
    const { modelDir } = this.qwenQaDirs();
    if (!this.qwenQaModelDownloader || this.qwenQaModelDownloader.modelDir !== modelDir) {
      this.qwenQaModelDownloader = new QwenQaModelDownloader(modelDir);
    }
    return this.qwenQaModelDownloader;
  }

  getActiveMeta() {
    return ENGINE_METADATA[this.getActiveEngine()];
  }

  readPid(engine = this.getActiveEngine()) {
    const meta = ENGINE_METADATA[engine];
    return readPidForFile(meta.pidFile);
  }

  findScript(engine = this.getActiveEngine()) {
    const scriptBasename = ENGINE_METADATA[engine].scriptBasename;
    const candidates = [
      path.join(__dirname, scriptBasename),
      path.resolve(__dirname, `../server/${scriptBasename}`),
      `/Applications/SimpleUI.app/Contents/Resources/server/${scriptBasename}`,
    ];
    for (const p of candidates) {
      if (fs.existsSync(p)) return p;
    }
    return null;
  }

  getWatershedApiKey() {
    if (this._watershedApiKey) return this._watershedApiKey;
    try {
      if (fs.existsSync(WATERSHED_API_KEY_FILE)) {
        const existing = fs.readFileSync(WATERSHED_API_KEY_FILE, 'utf-8').trim();
        if (existing.length >= 16) {
          this._watershedApiKey = existing;
          return existing;
        }
      }
    } catch {}
    const generated = crypto.randomBytes(24).toString('hex');
    try {
      fs.mkdirSync(userConfigDir, { recursive: true });
      fs.writeFileSync(WATERSHED_API_KEY_FILE, generated, { encoding: 'utf-8', mode: 0o600 });
    } catch {}
    this._watershedApiKey = generated;
    return generated;
  }

  /** 为绑定 0.0.0.0 的本地 Watershed 服务注入随机 Bearer Key（其余端口返回空对象） */
  authHeadersForPort(port) {
    const targetPort = Number(port);
    if (!Number.isFinite(targetPort)) return {};
    if (targetPort === this.portForEngine('watershed')) {
      return { Authorization: `Bearer ${this.getWatershedApiKey()}` };
    }
    return {};
  }

  buildEnv(engine = this.getActiveEngine()) {
    if (engine === 'watershed') {
      const projectDir = resolveProjectDir(this.config.watershedProjectDir, DEFAULT_MODEL_CONFIG.watershedProjectDir);
      const modelPath = findWatershedModelDir(projectDir);
      return {
        WATERSHED_DIR: projectDir,
        WATERSHED_MODEL_PATH: modelPath,
        WATERSHED_PORT: String(this.config.watershedPort || 1245),
        WATERSHED_MAX_CONTEXT: String(this.config.watershedMaxContext || 16384),
        WATERSHED_EXPERT_POOL_MB: String(this.config.watershedExpertPoolMB ?? 6144),
        WATERSHED_IO_THREADS: String(this.config.watershedIoThreads ?? 0),
        WATERSHED_KEEP_WARM: this.config.watershedKeepWarm !== false ? '1' : '0',
        WATERSHED_KV_HALF: this.config.watershedKvHalf !== false ? '1' : '0',
        WATERSHED_API_KEY: this.getWatershedApiKey(),
      };
    }

    if (engine === 'maple-mlx') {
      const { runtimeDir, modelDir } = this.mapleDirs();
      return {
        MAPLE_PORT: String(this.config.maplePort || 1242),
        MAPLE_RUNTIME_DIR: runtimeDir,
        MAPLE_MODEL_DIR: modelDir,
        MAPLE_PROMPT_CACHE_SIZE: String(this.config.maplePromptCacheSize || 4),
        MAPLE_PREFILL_STEP_SIZE: String(this.config.maplePrefillStepSize || 2048),
        MAPLE_FLASH_HEAD: this.config.mapleFlashHead === false ? 'off' : 'on',
      };
    }

    if (engine === 'qwen-qa') {
      const { runtimeDir, modelDir } = this.qwenQaDirs();
      return {
        QWEN_QA_PORT: String(this.config.qwenQaPort || 1243),
        // TTS/OCR 共用的 Python（带 mlx-vlm）：脚本里按 QWEN_QA_PYTHON 优先取
        QWEN_QA_PYTHON: path.join(runtimeDir, 'bin', 'python3'),
        QWEN_QA_MODEL_DIR: modelDir,
        QWEN_QA_MAX_TOKENS: String(this.config.qwenQaMaxTokens || 4096),
        QWEN_QA_PROMPT_CACHE_SIZE: String(this.config.qwenQaPromptCacheSize || 2),
        QWEN_QA_THINKING: this.config.qwenQaThinking === true ? 'on' : 'off',
      };
    }

    const projectDir = resolveProjectDir(this.config.projectDir, DEFAULT_MODEL_CONFIG.projectDir);
    return {
      TURBO_FIELDFARE_DIR: projectDir,
      TURBO_PORT: String(this.config.port || 1235),
      TURBO_MAX_CONTEXT: String(this.config.maxContext || 16384),
      TURBO_EXPERT_CACHE_SLOTS: String(this.config.expertCacheSlots || 32),
      TURBO_EXPERT_CACHE_POLICY: this.config.expertCachePolicy || 'lfu',
      TURBO_PREFILL: this.config.prefill || 'on',
      TURBO_PREFILL_CHUNK_TOKENS: this.config.prefillChunkTokens || 'auto',
      TURBO_VISION_RESIDENCY: this.config.visionResidency || 'on-demand',
      TURBO_PROMPT_CACHE_MODE: this.config.promptCacheMode || 'single-prefix',
      TURBO_THINKING: this.config.thinking || 'default',
      TURBO_FIELDFARE_ALLOW_UNBACKED_CONTEXT: this.config.allowUnbackedContext ? '1' : '0',
      TURBO_RDADVISE: this.config.rdadvise || 'adaptive',
      TURBO_IDLE_RESET_MINUTES: String(this.config.idleAutoResetMinutes ?? 30),
    };
  }

  exportEnvFile() {
    // 所有配置已统一收敛至 ~/Library/Application Support/SimpleUI/model_config.json
  }

  /** 任一引擎的监听端口（全部本地引擎唯一端口映射来源） */
  portForEngine(engine) {
    if (engine === 'watershed') return Number(this.config.watershedPort) || 1245;
    if (engine === 'maple-mlx') return Number(this.config.maplePort) || 1242;
    if (engine === 'qwen-qa') return Number(this.config.qwenQaPort) || 1243;
    return Number(this.config.port) || 1235;
  }

  async checkHealth(engine = this.getActiveEngine()) {
    const port = this.portForEngine(engine);
    return new Promise((resolve) => {
      // 先尝试 /health，再尝试 /v1/models
      const req = http.get(`http://127.0.0.1:${port}/health`, { timeout: 1500 }, (res) => {
        res.resume();
        resolve(res.statusCode === 200);
      });
      req.on('error', () => {
        const req2 = http.get(`http://127.0.0.1:${port}/v1/models`, { timeout: 1500 }, (res2) => {
          res2.resume();
          resolve(res2.statusCode === 200);
        });
        req2.on('error', () => resolve(false));
        req2.on('timeout', () => {
          req2.destroy();
          resolve(false);
        });
      });
      req.on('timeout', () => {
        req.destroy();
        resolve(false);
      });
    });
  }

  async getStatus() {
    // 1. 独立探测 TurboFieldfare
    const ttfPid = this.readPid('turbo-fieldfare');
    const ttfAlive = isPidAlive(ttfPid);
    const ttfHealthy = ttfAlive ? await this.checkHealth('turbo-fieldfare') : false;
    let ttfStatus = 'stopped';
    if (this.pendingOp && this.pendingOpEngine === 'turbo-fieldfare') {
      ttfStatus = this.pendingOp;
    } else if (ttfAlive && ttfHealthy) {
      ttfStatus = 'running';
    } else if (ttfAlive) {
      ttfStatus = 'loading';
    }

    const ttfProjectDir = resolveProjectDir(this.config.projectDir, DEFAULT_MODEL_CONFIG.projectDir);
    const ttfModelPath = path.join(ttfProjectDir, 'scratch/gemma4.gturbo');
    const ttfVisionPath = path.join(ttfProjectDir, 'scratch/gemma4.vision.gturbo');
    const ttfChecks = {
      repo: fs.existsSync(path.join(ttfProjectDir, 'Package.swift')),
      binary: fs.existsSync(path.join(ttfProjectDir, '.build/release/TurboFieldfareServer')),
      model: fs.existsSync(ttfModelPath),
      vision: fs.existsSync(ttfVisionPath),
    };
    const ttfPort = Number(this.config.port) || 1235;
    if (ttfStatus === 'stopped' && ttfChecks.repo && ttfChecks.binary && ttfChecks.model) {
      ttfStatus = 'standby';
    }

    // 2. 独立探测 Watershed (Qwen4-35B-A3B)
    const watershedPid = this.readPid('watershed');
    const watershedAlive = isPidAlive(watershedPid);
    const watershedHealthy = watershedAlive ? await this.checkHealth('watershed') : false;
    let watershedStatus = 'stopped';
    if (this.pendingOp && this.pendingOpEngine === 'watershed') {
      watershedStatus = this.pendingOp;
    } else if (watershedAlive && watershedHealthy) {
      watershedStatus = 'running';
    } else if (watershedAlive) {
      watershedStatus = 'loading';
    }

    const watershedProjectDir = resolveProjectDir(this.config.watershedProjectDir, DEFAULT_MODEL_CONFIG.watershedProjectDir);
    const watershedModelPath = findWatershedModelDir(watershedProjectDir);
    const hasWatershedWeights = (() => {
      try {
        if (!fs.existsSync(path.join(watershedModelPath, 'config.json')) || !fs.existsSync(path.join(watershedModelPath, 'tokenizer.json'))) {
          return false;
        }
        return fs.readdirSync(watershedModelPath).some((f) => f.endsWith('.safetensors'));
      } catch {
        return false;
      }
    })();
    const watershedChecks = {
      repo: fs.existsSync(path.join(watershedProjectDir, 'Packages/WatershedNextCore/Package.swift')),
      binary: fs.existsSync(path.join(watershedProjectDir, 'Packages/WatershedNextCore/.build/release/watershed-next-cli')),
      model: hasWatershedWeights,
      vision: false,
    };
    const watershedPort = Number(this.config.watershedPort) || 1245;
    if (watershedStatus === 'stopped' && watershedChecks.repo && watershedChecks.binary && watershedChecks.model) {
      watershedStatus = 'standby';
    }

    // 3. 独立探测 Maple MLX
    const maplePid = this.readPid('maple-mlx');
    const mapleAlive = isPidAlive(maplePid);
    const mapleHealthy = mapleAlive ? await this.checkHealth('maple-mlx') : false;
    let mapleStatus = 'stopped';
    if (this.pendingOp && this.pendingOpEngine === 'maple-mlx') {
      mapleStatus = this.pendingOp;
    } else if (mapleAlive && mapleHealthy) {
      mapleStatus = 'running';
    } else if (mapleAlive) {
      mapleStatus = 'loading';
    }

    const { runtimeDir: mapleRuntimeDir, modelDir: mapleModelDir } = this.mapleDirs();
    const mapleRuntimeReady = this.getMapleRuntimeInstaller().ready();
    const mapleModelReady = this.getMapleModelDownloader().ready();
    const mapleChecks = {
      // 与另外两个引擎的字段对齐：repo→运行时，binary→可执行 python，model→权重
      repo: mapleRuntimeReady,
      binary: fs.existsSync(path.join(mapleRuntimeDir, 'bin', 'python')),
      model: mapleModelReady,
      vision: false,
    };
    if (mapleStatus === 'stopped' && mapleChecks.repo && mapleChecks.binary && mapleChecks.model) {
      mapleStatus = 'standby';
    }
    const maplePort = Number(this.config.maplePort) || 1242;
    const mapleRuntime = this.getMapleRuntimeInstaller();
    const mapleDownload = this.getMapleModelDownloader();
    const mapleAssets = {
      runtime: {
        ready: mapleRuntimeReady,
        dir: mapleRuntimeDir,
        presentBytes: mapleRuntime.presentBytes(),
        totalBytes: mapleRuntime.state.totalBytes,
        installState: mapleRuntime.status(),
      },
      model: {
        ready: mapleModelReady,
        dir: mapleModelDir,
        presentBytes: mapleDownload.presentBytes(),
        totalBytes: mapleDownload.state.totalBytes,
        downloadState: mapleDownload.status(),
      },
    };

    // 4. 独立探测 Qwen 3.5 9B（问答引擎）
    const qwenQaPid = this.readPid('qwen-qa');
    const qwenQaAlive = isPidAlive(qwenQaPid);
    const qwenQaHealthy = qwenQaAlive ? await this.checkHealth('qwen-qa') : false;
    let qwenQaStatus = 'stopped';
    if (this.pendingOp && this.pendingOpEngine === 'qwen-qa') {
      qwenQaStatus = this.pendingOp;
    } else if (qwenQaAlive && qwenQaHealthy) {
      qwenQaStatus = 'running';
    } else if (qwenQaAlive) {
      qwenQaStatus = 'loading';
    }

    const { runtimeDir: qwenQaRuntimeDir, modelDir: qwenQaModelDir } = this.qwenQaDirs();
    // 运行时就是 Maple 的那份：它的 ready() 同时决定 Qwen 问答引擎能不能启动
    const qwenQaDownload = this.getQwenQaModelDownloader();
    const qwenQaModelReady = qwenQaDownload.ready();
    const qwenQaPython = path.join(qwenQaRuntimeDir, 'bin', 'python3');
    const qwenQaChecks = {
      // 运行时随包分发（TTS/OCR 共用），存在即可用
      repo: fs.existsSync(qwenQaPython),
      binary: fs.existsSync(qwenQaPython),
      model: qwenQaModelReady,
      // mlx-vlm 会加载 Qwen3.5 的视觉塔，支持图片输入
      vision: true,
    };
    if (qwenQaStatus === 'stopped' && qwenQaChecks.repo && qwenQaChecks.binary && qwenQaChecks.model) {
      qwenQaStatus = 'standby';
    }
    const qwenQaPort = Number(this.config.qwenQaPort) || 1243;
    const qwenQaAssets = {
      runtime: {
        ready: qwenQaChecks.repo && qwenQaChecks.binary,
        dir: qwenQaRuntimeDir,
        // 运行时随包分发（与 TTS/OCR 共用），这里只回读就绪态，不重复算体积
        shared: true,
      },
      model: {
        ready: qwenQaModelReady,
        dir: qwenQaModelDir,
        presentBytes: qwenQaDownload.presentBytes(),
        totalBytes: qwenQaDownload.state.totalBytes,
        downloadState: qwenQaDownload.status(),
      },
    };

    const byEngine = {
      'turbo-fieldfare': {
        engine: 'turbo-fieldfare',
        status: ttfStatus,
        port: ttfPort,
        pid: ttfAlive ? ttfPid : null,
        enabled: Boolean(this.config.ttfEnabled),
        checks: ttfChecks,
        projectDir: ttfProjectDir,
        modelPath: ttfModelPath,
        projectUrl: ENGINE_METADATA['turbo-fieldfare'].projectUrl,
      },
      watershed: {
        engine: 'watershed',
        status: watershedStatus,
        port: watershedPort,
        pid: watershedAlive ? watershedPid : null,
        enabled: Boolean(this.config.watershedEnabled),
        checks: watershedChecks,
        projectDir: watershedProjectDir,
        modelPath: watershedModelPath,
        projectUrl: ENGINE_METADATA['watershed'].projectUrl,
      },
      'maple-mlx': {
        engine: 'maple-mlx',
        status: mapleStatus,
        port: maplePort,
        pid: mapleAlive ? maplePid : null,
        enabled: Boolean(this.config.mapleEnabled),
        checks: mapleChecks,
        projectDir: mapleRuntimeDir,
        modelPath: mapleModelDir,
        projectUrl: ENGINE_METADATA['maple-mlx'].projectUrl,
        assets: mapleAssets,
      },
      'qwen-qa': {
        engine: 'qwen-qa',
        status: qwenQaStatus,
        port: qwenQaPort,
        pid: qwenQaAlive ? qwenQaPid : null,
        enabled: Boolean(this.config.qwenQaEnabled),
        checks: qwenQaChecks,
        projectDir: qwenQaRuntimeDir,
        modelPath: qwenQaModelDir,
        projectUrl: ENGINE_METADATA['qwen-qa'].projectUrl,
        assets: qwenQaAssets,
      },
    };

    // 严格读取 settings.json 中用户选中的 activeProvider；缺失时默认 qwen-qa，绝不回退或串台到其他引擎
    const appSettings = readAppSettingsSafe();
    const activeProvider = appSettings
      ? normalizeActiveProvider(appSettings.apiProvider)
      : (ENGINE_TO_PROVIDER[this.getActiveEngine()] || 'qwen-qa');
    const targetLocalEngine =
      activeProvider === 'deepseek' ? null : (PROVIDER_TO_ENGINE[activeProvider] || 'qwen-qa');
    const activeEngine = targetLocalEngine || this.getActiveEngine();
    const current = byEngine[activeEngine] || byEngine['qwen-qa'];
    const dsCreds = this.resolveDeepSeekCredentials(appSettings);
    const cacheKey = `${dsCreds.baseUrl}|${dsCreds.apiKey}`;
    const cache = this._deepseekCache;
    const now = Date.now();
    const DEEPSEEK_CACHE_TTL_MS = 60 * 1000;

    let deepseekDetail = 'missing_key';
    let deepseekCheckedAt = null;
    if (dsCreds.apiKey) {
      if (cache && cache.key === cacheKey) {
        deepseekDetail = cache.status;
        deepseekCheckedAt = cache.checkedAt;
        if (activeProvider === 'deepseek' && now - cache.checkedAt > DEEPSEEK_CACHE_TTL_MS && !this._deepseekChecking) {
          this.checkDeepSeek({}, false).catch(() => {});
        }
      } else {
        deepseekDetail = 'offline';
        if (activeProvider === 'deepseek' && !this._deepseekChecking) {
          this.checkDeepSeek({}, false).catch(() => {});
        }
      }
    }

    const deepseekState = {
      status: this._deepseekChecking
        ? 'loading'
        : deepseekDetail === 'ok'
        ? 'running'
        : 'stopped',
      detail: deepseekDetail,
      configured: Boolean(dsCreds.apiKey),
      checkedAt: deepseekCheckedAt,
    };

    // 顶层状态与端口严格只反映用户当前选中的 activeProvider（绝不回退显示其他引擎状态）
    const selectedLocal = targetLocalEngine ? byEngine[targetLocalEngine] : null;
    const topStatus =
      activeProvider === 'deepseek'
        ? deepseekState.status
        : (selectedLocal ? selectedLocal.status : 'stopped');
    const topPort =
      activeProvider === 'deepseek'
        ? null
        : (selectedLocal ? selectedLocal.port : null);

    return {
      activeProvider,
      activeEngine,
      engine: activeEngine,
      status: topStatus,
      port: topPort,
      pid: activeProvider === 'deepseek' ? null : (selectedLocal ? selectedLocal.pid : null),
      projectDir: current.projectDir,
      modelPath: current.modelPath,
      projectUrl: current.projectUrl,
      checks: current.checks,
      enabled: current.enabled,

      // 独立五模型源数据（本地四引擎 + 云端 DeepSeek 同级）
      ttf: byEngine['turbo-fieldfare'],
      watershed: byEngine.watershed,
      maple: byEngine['maple-mlx'],
      qwenQa: byEngine['qwen-qa'],
      deepseek: deepseekState,

      lastActionAt: this.lastActionAt || undefined,
      lastActionLog: this.lastActionLog || undefined,
      config: this.publicConfig(),
    };
  }

  resolveDeepSeekCredentials(overrideOrSettings = null) {
    const appSettings = overrideOrSettings && overrideOrSettings.deepseekConfig !== undefined
      ? overrideOrSettings
      : readAppSettingsSafe();
    const override = overrideOrSettings && overrideOrSettings.deepseekConfig === undefined
      ? overrideOrSettings
      : {};
    const rawKey =
      (typeof override.apiKey === 'string' ? override.apiKey : '') ||
      appSettings?.deepseekConfig?.apiKey ||
      appSettings?.deepseekApiKey ||
      '';
    const rawUrl =
      (typeof override.baseUrl === 'string' && override.baseUrl.trim() ? override.baseUrl : '') ||
      appSettings?.deepseekConfig?.baseUrl ||
      appSettings?.deepseekBaseUrl ||
      'https://api.deepseek.com';
    return {
      apiKey: String(rawKey).trim(),
      baseUrl: String(rawUrl).trim().replace(/\/+$/, '') || 'https://api.deepseek.com',
    };
  }

  async checkDeepSeek(override = {}, force = false) {
    const { apiKey, baseUrl } = this.resolveDeepSeekCredentials(override);
    const now = Date.now();
    const cacheKey = `${baseUrl}|${apiKey}`;
    const DEEPSEEK_CACHE_TTL_MS = 60 * 1000;

    if (!apiKey) {
      const result = { ok: false, status: 'missing_key', checkedAt: now };
      this._deepseekCache = { key: cacheKey, ...result };
      return result;
    }

    if (!force && this._deepseekCache && this._deepseekCache.key === cacheKey && now - this._deepseekCache.checkedAt < DEEPSEEK_CACHE_TTL_MS) {
      return {
        ok: this._deepseekCache.ok,
        status: this._deepseekCache.status,
        checkedAt: this._deepseekCache.checkedAt,
      };
    }

    if (this._deepseekChecking) {
      return this._deepseekChecking;
    }

    this._deepseekChecking = (async () => {
      try {
        const res = await fetch(`${baseUrl}/models`, {
          method: 'GET',
          headers: {
            Accept: 'application/json',
            Authorization: `Bearer ${apiKey}`,
          },
          signal: AbortSignal.timeout(5000),
        });
        let status = 'offline';
        if (res.ok) status = 'ok';
        else if (res.status === 401 || res.status === 403) status = 'auth_error';
        const result = { ok: status === 'ok', status, checkedAt: Date.now() };
        this._deepseekCache = { key: cacheKey, ...result };
        return result;
      } catch {
        const result = { ok: false, status: 'offline', checkedAt: Date.now() };
        this._deepseekCache = { key: cacheKey, ...result };
        return result;
      } finally {
        this._deepseekChecking = null;
      }
    })();

    return this._deepseekChecking;
  }

  ensureWatchdogs() {
    if (!this.watchdogs) this.watchdogs = new Map();
    for (const engine of ALL_ENGINES) {
      const meta = ENGINE_METADATA[engine];
      if (meta && !this.watchdogs.has(meta.pidFile)) {
        try {
          const w = startWatchdog({
            pidFile: meta.pidFile,
            binaryBasename: meta.binaryBasename,
          });
          this.watchdogs.set(meta.pidFile, w);
          if (engine === this.getActiveEngine()) {
            this.watchdog = w;
          }
        } catch (e) {
          // ignore
        }
      }
    }
  }

  ensureWatchdog() {
    this.ensureWatchdogs();
  }

  // ----------------------------- 闲置自动重置 -----------------------------

  // ----------------------------- 启停动作 -----------------------------

  async stopEngine(engine) {
    if (this.isManagedOnDemand(engine)) {
      this.idleController.cancel();
    }
    const meta = ENGINE_METADATA[engine];
    const script = this.findScript(engine);
    if (script) {
      await new Promise((resolve) => {
        const child = spawn('/bin/bash', [script, 'stop'], { stdio: 'ignore' });
        child.on('exit', resolve);
        setTimeout(() => {
          try { child.kill('SIGKILL'); } catch (e) { /* ignore */ }
          resolve();
        }, 15 * 1000);
      });
    }

    const pid = readPidForFile(meta.pidFile);
    if (isPidAlive(pid)) {
      try { process.kill(pid, 'SIGTERM'); } catch (e) { /* ignore */ }
      for (let i = 0; i < 10 && isPidAlive(pid); i++) {
        await new Promise((r) => setTimeout(r, 200));
      }
      if (isPidAlive(pid)) {
        try { process.kill(pid, 'SIGKILL'); } catch (e) { /* ignore */ }
      }
    }
  }

  async startService(engineToStart) {
    const activeEngine = engineToStart || this.getActiveEngine();
    this.config.engine = activeEngine;
    this.config[this.engineEnabledKey(activeEngine)] = true;
    this.config.enabled = true;

    try {
      if (!fs.existsSync(userConfigDir)) fs.mkdirSync(userConfigDir, { recursive: true });
      fs.writeFileSync(CONFIG_FILE, JSON.stringify(this.config, null, 2));
    } catch (e) { /* ignore */ }

    // 显存严格互斥：三个引擎两两互斥，确保非当前选中的引擎完全停止
    for (const otherEngine of ALL_ENGINES) {
      if (otherEngine === activeEngine) continue;
      const otherPid = this.readPid(otherEngine);
      if (isPidAlive(otherPid)) {
        console.log(`[ModelService] 正在停止互斥的旧引擎 (${otherEngine})...`);
        await this.stopEngine(otherEngine);
      }
    }

    const script = this.findScript(activeEngine);
    if (!script) {
      const missing = ENGINE_METADATA[activeEngine].scriptBasename;
      this.lastActionLog = `${missing} not found (server/ 运行时资产缺失)`;
      this.lastActionAt = Date.now();
      return { accepted: false, reason: 'script_not_found' };
    }

    this.ensureWatchdogs();
    const alive = isPidAlive(this.readPid(activeEngine));
    if (alive && !this.pendingOp) {
      return { accepted: true, alreadyRunning: true };
    }

    this.exportEnvFile();
    this.pendingOp = 'start';
    this.pendingOpEngine = activeEngine;
    this.lastActionAt = Date.now();

    await new Promise((resolve) => {
      const env = { ...process.env, ...this.buildEnv(activeEngine) };
      const child = spawn('/bin/bash', [script, 'start'], { env, stdio: ['ignore', 'pipe', 'pipe'] });
      let out = '';
      child.stdout.on('data', (d) => (out += d));
      child.stderr.on('data', (d) => (out += d));
      child.on('exit', () => {
        this.lastActionLog = out.split('\n').filter(Boolean).slice(-8).join('\n');
        resolve();
      });
      const timer = setTimeout(() => {
        try { child.kill('SIGKILL'); } catch (e) { /* ignore */ }
      }, 10 * 60 * 1000);
      child.on('exit', () => clearTimeout(timer));
    });

    this.pendingOp = null;
    this.pendingOpEngine = null;
    if (this.isManagedOnDemand(activeEngine)) {
      this.idleController.touch();
    }
    return { accepted: true };
  }

  async stopService(engineToStop) {
    this.pendingOp = 'stop';
    this.pendingOpEngine = engineToStop || null;
    this.lastActionAt = Date.now();
    try {
      if (ALL_ENGINES.includes(engineToStop)) {
        this.config[this.engineEnabledKey(engineToStop)] = false;
        await this.stopEngine(engineToStop);
      } else {
        // 无参数 = 全停（退出 App / 关闭总开关）
        for (const engine of ALL_ENGINES) this.config[this.engineEnabledKey(engine)] = false;
        this.config.enabled = false;
        for (const engine of ALL_ENGINES) {
          await this.stopEngine(engine);
        }
      }
    } finally {
      this.pendingOp = null;
      this.pendingOpEngine = null;
    }

    try {
      if (!fs.existsSync(userConfigDir)) fs.mkdirSync(userConfigDir, { recursive: true });
      fs.writeFileSync(CONFIG_FILE, JSON.stringify(this.config, null, 2));
    } catch (e) { /* ignore */ }

    return { accepted: true };
  }

  async restartService(engineToRestart) {
    const target = engineToRestart || this.getActiveEngine();
    this.pendingOp = 'restart';
    this.pendingOpEngine = target;
    await this.stopService(target);
    const result = await this.startService(target);
    return result;
  }

  async applyConfig(partial, restartIfRunning) {
    const clean = sanitizeConfig(partial);
    if (Object.keys(clean).length === 0) {
      return { success: false, error: 'NO_VALID_FIELDS' };
    }

    // 若只传了通用的 enabled（如状态栏原生菜单），根据当前活跃引擎同步到对应的独立开关
    if (
      clean.enabled !== undefined &&
      clean.ttfEnabled === undefined &&
      clean.watershedEnabled === undefined &&
      clean.mapleEnabled === undefined &&
      clean.qwenQaEnabled === undefined
    ) {
      clean[this.engineEnabledKey(this.getActiveEngine())] = clean.enabled;
    }

    const oldEngine = this.getActiveEngine();
    const wasRunning = isPidAlive(this.readPid(oldEngine));

    const prevIdleMin = Number(this.config.idleUnloadMin ?? 30);
    this.config = { ...this.config, ...clean };
    try {
      if (!fs.existsSync(userConfigDir)) fs.mkdirSync(userConfigDir, { recursive: true });
      fs.writeFileSync(CONFIG_FILE, JSON.stringify(this.config, null, 2));
    } catch (e) {
      return { success: false, error: e.message };
    }

    this.exportEnvFile();

    if (clean.idleUnloadMin !== undefined && Number(this.config.idleUnloadMin ?? 30) !== prevIdleMin) {
      this.idleController.reschedule();
    }

    const newEngine = this.getActiveEngine();
    const onlyIdleChanged = Object.keys(clean).every((k) => k === 'idleUnloadMin');

    // 仅在目标引擎本身确实处于运行中且进程级字段发生变化时热重启使其生效；不意外强启已停止/待命的引擎
    let restarted = false;
    if (restartIfRunning && !onlyIdleChanged && isPidAlive(this.readPid(newEngine))) {
      await this.restartService(newEngine);
      restarted = true;
    }

    return { success: true, restarted, config: this.publicConfig() };
  }

  publicConfig() {
    return { ...this.config };
  }

  init() {
    this.ensureWatchdogs();
    const appSettings = readAppSettingsSafe();
    if (appSettings && normalizeActiveProvider(appSettings.apiProvider) === 'deepseek') {
      console.log('[ModelService] activeProvider is deepseek; checking cloud connectivity');
      this.checkDeepSeek(appSettings, false).catch(() => {});
      return;
    }
    const target = this.getActiveEngine();
    console.log(`[ModelService] 本地模型启动不自动加载（standby 待命模式），当前目标引擎: ${target}`);
  }

  shutdownSync() {
    this.idleController.cancel();
    for (const engine of ALL_ENGINES) {
      const pid = this.readPid(engine);
      if (isPidAlive(pid)) {
        try { process.kill(pid, 'SIGTERM'); } catch (e) { /* ignore */ }
      }
    }
  }

  shutdownForce() {
    this.idleController.cancel();
    for (const engine of ALL_ENGINES) {
      const pid = this.readPid(engine);
      if (isPidAlive(pid)) {
        try { process.kill(pid, 'SIGKILL'); } catch (e) { /* ignore */ }
      }
      try { fs.unlinkSync(ENGINE_METADATA[engine].pidFile); } catch (e) { /* ignore */ }
      const bin = ENGINE_METADATA[engine]?.binaryBasename;
      if (!bin) continue;
      try {
        if (engine === 'maple-mlx') {
          // 进程名是 python3.12，不是 mlx_lm.server —— `pkill -x` 一定匹配不到。
          // 这里只按「命令行含 mlx_lm.server + 本引擎端口」精确兜底，
          // 绝不裸杀 python（会误伤用户自己的脚本）。
          const port = Number(this.config.maplePort) || 1242;
          execSync(`pkill -9 -f "mlx_lm\\.server.*--port ${port}"`, { stdio: 'ignore' });
        } else if (engine === 'qwen-qa') {
          // Qwen 问答引擎已迁到 mlx_vlm.server，命令行含 mlx_vlm.server + 本引擎端口
          const port = Number(this.config.qwenQaPort) || 1243;
          execSync(`pkill -9 -f "mlx_vlm\\.server.*--port ${port}"`, { stdio: 'ignore' });
        } else {
          // 兜底双保险：若仍有同名孤儿进程残留，按二进制全名精确清理
          execSync(`pkill -x "${bin}"`, { stdio: 'ignore' });
        }
      } catch (e) {
        // ignore (pkill returns 1 when no matching processes exist)
      }
    }
  }

  tailLog(engine = this.getActiveEngine(), maxLines = 200) {
    if (typeof engine === 'number') {
      maxLines = engine;
      engine = this.getActiveEngine();
    }
    const meta = ENGINE_METADATA[engine] || this.getActiveMeta();
    const logFile = meta.logFile;
    try {
      const st = fs.statSync(logFile);
      if (!st.isFile()) return { found: false, lines: [] };
      const TAIL = 512 * 1024;
      const start = Math.max(0, st.size - TAIL);
      const len = st.size - start;
      const buf = Buffer.alloc(len);
      const fd = fs.openSync(logFile, 'r');
      try {
        fs.readSync(fd, buf, 0, len, start);
      } finally {
        fs.closeSync(fd);
      }
      const all = buf.toString('utf-8').split('\n').filter((l) => l.trim());
      return { found: true, lines: all.slice(-maxLines), size: st.size, mtime: st.mtimeMs };
    } catch (e) {
      return { found: false, lines: [] };
    }
  }

  async handleApi(req, res) {
    try {
      const host = req.headers.host || `127.0.0.1:31235`;
      const urlObj = new URL(req.url, `http://${host}`);
      const pathname = urlObj.pathname.replace(/^\/api\/model/, '');

      res.setHeader('Access-Control-Allow-Origin', '*');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

      if (req.method === 'OPTIONS') {
        res.writeHead(204);
        res.end();
        return;
      }

      const sendJson = (code, obj) => {
        res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify(obj));
      };

      const readBody = () => new Promise((resolve, reject) => {
        let body = '';
        req.on('data', (chunk) => (body += chunk));
        req.on('end', () => {
          try { resolve(JSON.parse(body || '{}')); } catch (e) { reject(e); }
        });
        req.on('error', reject);
      });

      if (pathname === '/status' && req.method === 'GET') {
        sendJson(200, await this.getStatus());
        return;
      }

      if (pathname === '/deepseek/check' && req.method === 'POST') {
        const body = await readBody().catch(() => ({}));
        const result = await this.checkDeepSeek(body, true);
        sendJson(200, { ...result, statusObj: await this.getStatus() });
        return;
      }

      if (pathname === '/start' && req.method === 'POST') {
        const body = await readBody().catch(() => ({}));
        const engine = body.engine || urlObj.searchParams.get('engine') || this.getActiveEngine();
        const r = await this.startService(engine);
        sendJson(200, { ...r, status: await this.getStatus() });
        return;
      }

      if (pathname === '/stop' && req.method === 'POST') {
        const body = await readBody().catch(() => ({}));
        const stopAll = body.engine === 'all' || body.all === true;
        const engine = stopAll ? undefined : (body.engine || urlObj.searchParams.get('engine') || this.getActiveEngine());
        const r = await this.stopService(engine);
        sendJson(200, { ...r, status: await this.getStatus() });
        return;
      }

      if (pathname === '/restart' && req.method === 'POST') {
        const body = await readBody().catch(() => ({}));
        const engine = body.engine || urlObj.searchParams.get('engine') || this.getActiveEngine();
        const r = await this.restartService(engine);
        sendJson(200, { ...r, status: await this.getStatus() });
        return;
      }

      if (pathname === '/config' && req.method === 'GET') {
        sendJson(200, this.publicConfig());
        return;
      }

      if (pathname === '/config' && req.method === 'POST') {
        const body = await readBody();
        const restartIfRunning = body.restartIfRunning === true;
        delete body.restartIfRunning;
        sendJson(200, await this.applyConfig(body, restartIfRunning));
        return;
      }

      if (pathname === '/logs' && req.method === 'GET') {
        const engine = urlObj.searchParams.get('engine') || this.getActiveEngine();
        const maxLines = Math.min(Number(urlObj.searchParams.get('lines')) || 200, 1000);
        sendJson(200, this.tailLog(engine, maxLines));
        return;
      }

      // ---------------- Maple MLX 托管资源（运行时 / 权重） ----------------
      // 与其它受管服务一致：只暴露状态与动作，真正的下载逻辑在 maple_download.js。
      const mapleState = () => {
        const runtime = this.getMapleRuntimeInstaller();
        const model = this.getMapleModelDownloader();
        const { runtimeDir, modelDir } = this.mapleDirs();
        return {
          runtime: {
            ready: runtime.ready(),
            dir: runtimeDir,
            deletable: path.resolve(runtimeDir) === path.resolve(DEFAULT_MAPLE_RUNTIME_DIR),
            presentBytes: runtime.presentBytes(),
            totalBytes: runtime.state.totalBytes,
            state: runtime.status(),
          },
          model: {
            ready: model.ready(),
            dir: modelDir,
            presentBytes: model.presentBytes(),
            totalBytes: model.state.totalBytes,
            state: model.status(),
          },
        };
      };

      if (pathname === '/maple/state' && req.method === 'GET') {
        sendJson(200, mapleState());
        return;
      }

      if (pathname === '/maple/runtime/install' && req.method === 'POST') {
        const installer = this.getMapleRuntimeInstaller();
        if (!installer.state.active) {
          // 不阻塞请求：安装是分钟级任务，前端轮询 /maple/state
          Promise.resolve(installer.start()).catch((e) => console.error('[ModelService] maple runtime install:', e.message));
        }
        sendJson(200, mapleState());
        return;
      }

      if (pathname === '/maple/runtime/cancel' && req.method === 'POST') {
        this.getMapleRuntimeInstaller().cancel();
        sendJson(200, mapleState());
        return;
      }

      if (pathname === '/maple/runtime/delete' && req.method === 'POST') {
        const installer = this.getMapleRuntimeInstaller();
        if (installer.state.active) {
          sendJson(409, { ok: false, error: 'INSTALL_IN_PROGRESS', ...mapleState() });
          return;
        }
        await this.stopEngine('maple-mlx');
        const result = installer.uninstall({ allowedRoot: path.join(SUPPORT_DIR, 'runtimes') });
        if (!result.ok) {
          sendJson(result.error === 'CANNOT_DELETE_BUNDLED_RUNTIME' ? 403 : 500, {
            ...result,
            ...mapleState(),
          });
          return;
        }
        sendJson(200, { ok: true, ...mapleState() });
        return;
      }

      if (pathname === '/maple/download/start' && req.method === 'POST') {
        const dl = this.getMapleModelDownloader();
        if (!dl.state.active) {
          Promise.resolve(dl.start()).catch((e) => console.error('[ModelService] maple model download:', e.message));
        }
        sendJson(200, mapleState());
        return;
      }

      if (pathname === '/maple/download/cancel' && req.method === 'POST') {
        this.getMapleModelDownloader().cancel();
        sendJson(200, mapleState());
        return;
      }

      if (pathname === '/maple/download/delete' && req.method === 'POST') {
        const dl = this.getMapleModelDownloader();
        if (dl.state.active) {
          sendJson(409, { ok: false, error: 'DOWNLOAD_IN_PROGRESS', ...mapleState() });
          return;
        }
        await this.stopEngine('maple-mlx');
        const result = dl.uninstall();
        if (!result.ok) {
          sendJson(500, { ...result, ...mapleState() });
          return;
        }
        sendJson(200, { ok: true, ...mapleState() });
        return;
      }

      // ---------------- Qwen 3.5 9B（问答引擎）托管资源 ----------------
      // 运行时复用随包 TTS/OCR Python（含 mlx_vlm），这里只托管权重。
      const qwenQaState = () => {
        const model = this.getQwenQaModelDownloader();
        const { runtimeDir, modelDir } = this.qwenQaDirs();
        return {
          runtime: {
            ready: fs.existsSync(path.join(runtimeDir, 'bin', 'python3')),
            dir: runtimeDir,
            shared: true,
          },
          model: {
            ready: model.ready(),
            dir: modelDir,
            presentBytes: model.presentBytes(),
            totalBytes: model.state.totalBytes,
            state: model.status(),
          },
        };
      };

      if (pathname === '/qwen-qa/state' && req.method === 'GET') {
        sendJson(200, qwenQaState());
        return;
      }

      if (pathname === '/qwen-qa/download/start' && req.method === 'POST') {
        const dl = this.getQwenQaModelDownloader();
        if (!dl.state.active) {
          Promise.resolve(dl.start()).catch((e) => console.error('[ModelService] qwen-qa model download:', e.message));
        }
        sendJson(200, qwenQaState());
        return;
      }

      if (pathname === '/qwen-qa/download/cancel' && req.method === 'POST') {
        this.getQwenQaModelDownloader().cancel();
        sendJson(200, qwenQaState());
        return;
      }

      if (pathname === '/qwen-qa/download/delete' && req.method === 'POST') {
        const dl = this.getQwenQaModelDownloader();
        if (dl.state.active) {
          sendJson(409, { ok: false, error: 'DOWNLOAD_IN_PROGRESS', ...qwenQaState() });
          return;
        }
        await this.stopEngine('qwen-qa');
        const result = dl.uninstall({ allowedRoot: path.join(SUPPORT_DIR, 'models') });
        if (!result.ok) {
          sendJson(500, { ...result, ...qwenQaState() });
          return;
        }
        sendJson(200, { ok: true, ...qwenQaState() });
        return;
      }

      sendJson(404, { error: 'Unknown model endpoint' });
    } catch (err) {
      console.error('[ModelService] handleApi error:', err);
      if (!res.headersSent) {
        res.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ error: err.message }));
      }
    }
  }
}

export const ttfService = new TtfService();
