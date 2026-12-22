import { spawn } from 'child_process';
import fs from 'fs';
import path from 'path';
import http from 'http';
import { fileURLToPath } from 'url';
import { startWatchdog } from '../watchdog.js';
import { SingleflightRunner } from '../idle_lifecycle.js';
import { normalizeZimLanguage } from './dom_parser.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const DEFAULT_KIWIX_PORT = 31236;
const KIWIX_PID_FILE = '/tmp/simpleui_kiwix.pid';

const userConfigDir = path.join(
  process.env.HOME || '',
  'Library',
  'Application Support',
  'SimpleUI'
);
if (!fs.existsSync(userConfigDir)) {
  try {
    fs.mkdirSync(userConfigDir, { recursive: true });
  } catch {
    // ignore
  }
}
const CONFIG_FILE = path.join(userConfigDir, 'wiki_config.json');
const DEV_CONFIG_FILE = path.resolve(__dirname, '../wiki_config.json');

export function expandTilde(p) {
  if (!p || typeof p !== 'string') return '';
  const t = p.trim();
  if (t === '~') return process.env.HOME || '';
  if (t.startsWith('~/')) return path.join(process.env.HOME || '', t.slice(2));
  return t;
}

export function isValidZimFile(filePath) {
  if (!filePath || typeof filePath !== 'string') return false;
  if (!filePath.toLowerCase().endsWith('.zim')) return false;
  try {
    return fs.existsSync(filePath) && fs.statSync(filePath).isFile();
  } catch {
    return false;
  }
}

export function loadStoredConfig() {
  try {
    let data = null;
    if (fs.existsSync(CONFIG_FILE)) {
      data = JSON.parse(fs.readFileSync(CONFIG_FILE, 'utf-8'));
    } else if (fs.existsSync(DEV_CONFIG_FILE)) {
      data = JSON.parse(fs.readFileSync(DEV_CONFIG_FILE, 'utf-8'));
    }
    if (data) {
      const port = Number(data.port);
      return {
        zimPath: (data.zimPath || '').trim(),
        port: Number.isInteger(port) && port >= 1024 && port <= 65535 ? port : DEFAULT_KIWIX_PORT,
      };
    }
  } catch {
    // ignore
  }
  return { zimPath: '', port: DEFAULT_KIWIX_PORT };
}

export function saveStoredConfig(zimPath, port) {
  const payload = {
    zimPath: (zimPath || '').trim(),
    port: Number.isInteger(port) && port >= 1024 && port <= 65535 ? port : DEFAULT_KIWIX_PORT,
  };
  try {
    fs.writeFileSync(CONFIG_FILE, JSON.stringify(payload, null, 2), 'utf-8');
  } catch (e) {
    console.error('[WikiService] Failed to save wiki_config.json:', e);
  }
  try {
    if (DEV_CONFIG_FILE !== CONFIG_FILE && fs.existsSync(DEV_CONFIG_FILE)) {
      fs.writeFileSync(DEV_CONFIG_FILE, JSON.stringify(payload, null, 2), 'utf-8');
    }
  } catch {
    // ignore
  }
}

/**
 * Kiwix-serve 子进程托管：
 *  - 严格只认当前选中的单个 .zim 文件
 *  - 单飞锁（SingleflightRunner）避免连续换文件竞态
 *  - 指数退避重连（5s → 10s → 20s → 40s → 60s），避免损坏文件死循环拉起
 *  - 自动解析 Catalog XML 中的 contentId 与 language（zho / eng / jpn ...）
 */
export class KiwixProcess {
  constructor() {
    const stored = loadStoredConfig();
    this.kiwixProcess = null;
    this.currentZimPath = stored.zimPath || '';
    this.port = stored.port;
    this.contentId = null;
    this.language = 'zh';
    this.bookTitle = '知识库';
    this.articleCount = 0;
    this.mediaCount = 0;
    this.isOnline = false;
    this.isStarting = false;
    this.watchdog = null;
    this.scanInterval = null;
    this.startRunner = new SingleflightRunner();
    this.retryCount = 0;
    this.nextRetryAt = 0;
    // 兼容历史字段读取
    this.enabled = true;
  }

  findZimFile(preferredPath) {
    const raw = preferredPath !== undefined ? preferredPath : this.currentZimPath;
    const expanded = expandTilde(raw);
    return isValidZimFile(expanded) ? expanded : null;
  }

  findKiwixServeBin() {
    const candidates = [path.resolve(__dirname, '../../bin/kiwix/kiwix-serve')];
    for (const p of candidates) {
      if (fs.existsSync(p)) return p;
    }
    return null;
  }

  deriveStatus() {
    const selected = expandTilde(this.currentZimPath);
    if (!selected) return 'standby';
    if (!isValidZimFile(selected)) return 'stopped';
    if (!this.findKiwixServeBin()) return 'stopped';
    if (this.isOnline) return 'running';
    if (this.isStarting) return 'starting';
    return 'stopped';
  }

  resetMetadata() {
    this.articleCount = 0;
    this.mediaCount = 0;
    this.contentId = null;
    this.language = 'zh';
  }

  parseCatalogData(xml) {
    try {
      const nameMatch = xml.match(/<name>(.*?)<\/name>/);
      const flavourMatch = xml.match(/<flavour>(.*?)<\/flavour>/);
      const titleMatch = xml.match(/<title>(.*?)<\/title>/);
      const langMatch = xml.match(/<language>(.*?)<\/language>/);
      const articleCountMatch = xml.match(/<articleCount>(\d+)<\/articleCount>/);
      const mediaCountMatch = xml.match(/<mediaCount>(\d+)<\/mediaCount>/);

      if (nameMatch && flavourMatch && flavourMatch[1]) {
        this.contentId = `${nameMatch[1]}_${flavourMatch[1]}`;
      } else {
        const linkMatch = xml.match(/href="\/content\/([^"]+)"/);
        if (linkMatch) this.contentId = linkMatch[1];
      }

      if (langMatch && langMatch[1]) {
        this.language = normalizeZimLanguage(langMatch[1]);
      }
      if (titleMatch) this.bookTitle = titleMatch[1];
      if (articleCountMatch) this.articleCount = parseInt(articleCountMatch[1], 10);
      if (mediaCountMatch) this.mediaCount = parseInt(mediaCountMatch[1], 10);
    } catch (e) {
      console.error('[WikiService] Failed to parse catalog XML:', e);
    }
  }

  checkHealth() {
    return new Promise((resolve) => {
      const req = http.get(
        `http://127.0.0.1:${this.port}/catalog/v2/entries`,
        { timeout: 1500 },
        (res) => {
          if (res.statusCode === 200) {
            let data = '';
            res.on('data', (chunk) => (data += chunk));
            res.on('end', () => {
              this.parseCatalogData(data);
              this.isOnline = true;
              this.retryCount = 0;
              this.nextRetryAt = 0;
              resolve(true);
            });
          } else {
            this.isOnline = false;
            resolve(false);
          }
        }
      );
      req.on('error', () => {
        this.isOnline = false;
        resolve(false);
      });
      req.on('timeout', () => {
        req.destroy();
        this.isOnline = false;
        resolve(false);
      });
    });
  }

  async startService(customPath) {
    return this.startRunner.run('kiwix', async () => {
      this.isStarting = true;
      try {
        if (customPath !== undefined) {
          this.currentZimPath = String(customPath || '').trim();
        }
        const zimPath = this.findZimFile(this.currentZimPath);
        if (!zimPath) {
          this.isOnline = false;
          this.resetMetadata();
          return false;
        }
        this.currentZimPath = zimPath;

        if (await this.checkHealth()) {
          return true;
        }

        if (this.kiwixProcess) {
          try { this.kiwixProcess.kill('SIGTERM'); } catch {}
          this.kiwixProcess = null;
          await new Promise((r) => setTimeout(r, 300));
        }

        const bin = this.findKiwixServeBin();
        if (!bin) {
          console.error('[WikiService] kiwix-serve binary not found');
          return false;
        }

        console.log(`[WikiService] Launching kiwix-serve for: ${zimPath}`);
        const args = [
          '-p', `${this.port}`,
          '-i', '127.0.0.1',
          '-n',
          '-m',
          '-z',
          `--attachToProcess=${process.pid}`,
          zimPath,
        ];

        if (!this.watchdog) {
          try {
            this.watchdog = startWatchdog({
              pidFile: KIWIX_PID_FILE,
              binaryBasename: 'kiwix-serve',
            });
          } catch {}
        }

        const child = spawn(bin, args, { detached: false, stdio: 'ignore' });
        this.kiwixProcess = child;
        try {
          if (child.pid) fs.writeFileSync(KIWIX_PID_FILE, String(child.pid));
        } catch {}

        child.on('exit', (code) => {
          console.log(`[WikiService] kiwix-serve exited with code: ${code}`);
          this.isOnline = false;
          if (this.kiwixProcess === child) {
            this.kiwixProcess = null;
            try {
              if (fs.existsSync(KIWIX_PID_FILE)) fs.unlinkSync(KIWIX_PID_FILE);
            } catch {}
          }
        });

        // 最长等待 15s，适配外置 SSD 上数十 GB 级超大 ZIM 冷启动
        for (let i = 0; i < 60; i++) {
          await new Promise((r) => setTimeout(r, 250));
          if (this.kiwixProcess !== child) break; // 进程已退出，立即结束等待
          if (await this.checkHealth()) {
            console.log(
              `[WikiService] kiwix-serve ready on port ${this.port}, content: ${this.contentId}, lang: ${this.language}`
            );
            return true;
          }
        }

        // 启动失败：记录指数退避窗口
        this.retryCount += 1;
        const backoffMs = Math.min(60_000, 5_000 * Math.pow(2, Math.min(4, this.retryCount - 1)));
        this.nextRetryAt = Date.now() + backoffMs;
        return false;
      } catch (e) {
        console.error('[WikiService] startService error:', e);
        return false;
      } finally {
        this.isStarting = false;
      }
    });
  }

  async stopService() {
    this.retryCount = 0;
    this.nextRetryAt = 0;
    if (this.kiwixProcess) {
      try { this.kiwixProcess.kill('SIGTERM'); } catch {}
      await new Promise((r) => setTimeout(r, 300));
      if (this.kiwixProcess && !this.kiwixProcess.killed) {
        try { this.kiwixProcess.kill('SIGKILL'); } catch {}
      }
      this.kiwixProcess = null;
    }
    try {
      if (fs.existsSync(KIWIX_PID_FILE)) {
        const pid = parseInt(fs.readFileSync(KIWIX_PID_FILE, 'utf-8').trim(), 10);
        if (Number.isInteger(pid) && pid > 1) {
          try { process.kill(pid, 'SIGKILL'); } catch {}
        }
        fs.unlinkSync(KIWIX_PID_FILE);
      }
    } catch {}
    this.isOnline = false;
    this.isStarting = false;
    return true;
  }

  async restartService() {
    await this.stopService();
    return this.startService(this.currentZimPath);
  }

  initWatcher() {
    if (this.findZimFile(this.currentZimPath)) {
      this.startService(this.currentZimPath);
    }
    if (this.scanInterval) clearInterval(this.scanInterval);
    this.scanInterval = setInterval(async () => {
      if (!expandTilde(this.currentZimPath)) {
        if (this.kiwixProcess || this.isOnline) await this.stopService();
        return;
      }

      const validPath = this.findZimFile(this.currentZimPath);
      if (!validPath) {
        if (this.isOnline || this.kiwixProcess) {
          console.log(`[WikiService] 检测到 ZIM 文件已断开或被移走: ${this.currentZimPath}`);
          this.isOnline = false;
          this.resetMetadata();
          if (this.kiwixProcess) {
            try { this.kiwixProcess.kill('SIGKILL'); } catch {}
            this.kiwixProcess = null;
          }
          try {
            if (fs.existsSync(KIWIX_PID_FILE)) fs.unlinkSync(KIWIX_PID_FILE);
          } catch {}
        }
        return;
      }

      const alive = await this.checkHealth();
      if (!alive && !this.isStarting && Date.now() >= this.nextRetryAt) {
        console.log('[WikiService] 检测到 ZIM 服务离线但文件就绪，正在自动重新连接...');
        await this.startService(validPath);
      }
    }, 5000);
    this.scanInterval.unref?.();
  }

  shutdownSync() {
    if (this.scanInterval) {
      clearInterval(this.scanInterval);
      this.scanInterval = null;
    }
    if (this.kiwixProcess) {
      try { this.kiwixProcess.kill('SIGTERM'); } catch {}
    }
  }

  shutdownForce() {
    if (this.scanInterval) {
      clearInterval(this.scanInterval);
      this.scanInterval = null;
    }
    if (this.kiwixProcess) {
      try { this.kiwixProcess.kill('SIGKILL'); } catch {}
      this.kiwixProcess = null;
    }
    try {
      if (fs.existsSync(KIWIX_PID_FILE)) {
        const pid = parseInt(fs.readFileSync(KIWIX_PID_FILE, 'utf-8').trim(), 10);
        if (Number.isInteger(pid) && pid > 1) {
          try { process.kill(pid, 'SIGKILL'); } catch {}
        }
        fs.unlinkSync(KIWIX_PID_FILE);
      }
    } catch {}
  }

  statusPayload(extra = {}) {
    const selected = expandTilde(this.currentZimPath);
    return {
      success: true,
      enabled: true,
      connected: this.isOnline,
      status: this.deriveStatus(),
      port: this.port,
      zimPath: this.currentZimPath || null,
      fileExists: selected ? isValidZimFile(selected) : false,
      contentId: this.contentId,
      language: this.language,
      bookTitle: this.bookTitle,
      articleCount: this.articleCount,
      mediaCount: this.mediaCount,
      ...extra,
    };
  }
}
