import fs from 'fs';
import path from 'path';

/** 统一的 HuggingFace 双源镜像列表（大陆优先镜像 + 官方回退） */
export const HF_SOURCES = [
  { id: 'mirror', name: 'HF-Mirror', baseUrl: 'https://hf-mirror.com' },
  { id: 'official', name: 'HuggingFace', baseUrl: 'https://huggingface.co' },
];

/** 统一 JSON 响应 */
export function sendJson(res, statusCode, payload) {
  res.writeHead(statusCode, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(payload));
}

/** 统一 JSON 请求体读取（带默认 2MB 体积上限，防异常大包） */
export function readJsonBody(req, maxBytes = 2 * 1024 * 1024) {
  return new Promise((resolve) => {
    if (req.method !== 'POST' && req.method !== 'PUT' && req.method !== 'PATCH') {
      resolve({});
      return;
    }
    let raw = '';
    let exceeded = false;
    req.on('data', (chunk) => {
      if (exceeded) return;
      raw += chunk;
      if (raw.length > maxBytes) {
        exceeded = true;
        req.destroy();
        resolve({});
      }
    });
    req.on('end', () => {
      if (exceeded) return;
      try {
        resolve(raw ? JSON.parse(raw) : {});
      } catch {
        resolve({});
      }
    });
    req.on('error', () => resolve({}));
  });
}

/** 判断 PID 是否存活 */
export function isPidAlive(pid) {
  const n = Number(pid);
  if (!Number.isInteger(n) || n <= 1) return false;
  try {
    process.kill(n, 0);
    return true;
  } catch {
    return false;
  }
}

/** 读取 PID 文件（不存在或非法返回 null） */
export function readPidFile(pidFile) {
  try {
    if (!fs.existsSync(pidFile)) return null;
    const n = parseInt(fs.readFileSync(pidFile, 'utf8').trim(), 10);
    return Number.isInteger(n) && n > 1 ? n : null;
  } catch {
    return null;
  }
}

/** 写入 PID 文件 */
export function writePidFile(pidFile, pid) {
  try {
    const n = Number(pid);
    if (!Number.isInteger(n) || n <= 1) return false;
    fs.writeFileSync(pidFile, String(n));
    return true;
  } catch {
    return false;
  }
}

/** 删除 PID 文件 */
export function clearPidFile(pidFile) {
  try {
    if (fs.existsSync(pidFile)) fs.unlinkSync(pidFile);
  } catch {
    /* ignore */
  }
}

/** 递归统计目录字节总数（不存在或无权限安全跳过） */
export function dirSize(dirPath) {
  let total = 0;
  const walk = (d) => {
    let entries;
    try {
      entries = fs.readdirSync(d, { withFileTypes: true });
    } catch {
      return;
    }
    for (const ent of entries) {
      const full = path.join(d, ent.name);
      if (ent.isDirectory()) {
        walk(full);
      } else {
        try {
          total += fs.statSync(full).size;
        } catch {
          /* ignore */
        }
      }
    }
  };
  walk(dirPath);
  return total;
}

/**
 * 受管服务四态唯一判定入口（与 src/utils/serviceState.ts 语义完全一致）。
 * 返回值：'online' | 'offline' | 'starting' | 'standby'
 */
export function deriveServiceState(input = {}) {
  const { status = null, running = false, loading = false, loaded = false, paused = false } = input;

  if (loading) return 'starting';

  switch (status) {
    case 'loading':
    case 'starting':
    case 'start':
    case 'restart':
      return 'starting';
    case 'standby':
      return 'standby';
    case 'running':
    case 'ready':
      return 'online';
    default:
      break;
  }

  // 字幕暂停只是停掉「收听」，模型、子进程与端口都还在，按「就绪」处理
  if (running || paused) return 'online';
  if (loaded) return 'standby';
  return 'offline';
}

/** 端口归一化（接受数字或 ':1235' 字符串） */
export function formatPort(value) {
  if (value === null || value === undefined || value === '') return null;
  const n = Number(String(value).trim().replace(/^:/, ''));
  return Number.isInteger(n) && n > 0 ? String(n) : null;
}
