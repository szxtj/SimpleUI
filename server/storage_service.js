import fs from 'fs';
import os from 'os';
import path from 'path';
import { spawn } from 'child_process';
import { dirSize, sendJson, readJsonBody } from './service_utils.js';
import { measureStaleStaging, sweepStaleStaging } from './download_store.js';
import { mediaService } from './media_service.js';
import { ttsService } from './tts_service.js';
import { sessionService } from './session_service.js';

const USER_DIR = path.join(os.homedir(), 'Library', 'Application Support', 'SimpleUI');
const MODELS_DIR = path.join(USER_DIR, 'models');
const SESSIONS_FILE = path.join(USER_DIR, 'sessions.json');
const FOLDER_INDEX_DIR = path.join(USER_DIR, 'folder-index');

function safeFileSize(p) {
  try {
    const st = fs.statSync(p);
    return st.isFile() ? st.size : 0;
  } catch {
    return 0;
  }
}

function collectModelDirs() {
  const dirs = [];
  if (!fs.existsSync(MODELS_DIR)) return dirs;
  dirs.push(MODELS_DIR);
  try {
    for (const ent of fs.readdirSync(MODELS_DIR, { withFileTypes: true })) {
      if (!ent.isDirectory() || ent.name.startsWith('.')) continue;
      const sub = path.join(MODELS_DIR, ent.name);
      dirs.push(sub);
      // 某些模型位于二级目录（例如 models/asr/qwen3-asr-0.6b-8bit）
      try {
        for (const subEnt of fs.readdirSync(sub, { withFileTypes: true })) {
          if (!subEnt.isDirectory() || subEnt.name.startsWith('.')) continue;
          dirs.push(path.join(sub, subEnt.name));
        }
      } catch {}
    }
  } catch {}
  return dirs;
}

export function getStorageOverview(graceSeconds = 300) {
  const modelsBytes = dirSize(MODELS_DIR);
  const modelsBreakdown = [];
  if (fs.existsSync(MODELS_DIR)) {
    try {
      for (const ent of fs.readdirSync(MODELS_DIR, { withFileTypes: true })) {
        if (!ent.isDirectory() || ent.name.startsWith('.')) continue;
        const p = path.join(MODELS_DIR, ent.name);
        modelsBreakdown.push({ name: ent.name, bytes: dirSize(p) });
      }
      modelsBreakdown.sort((a, b) => b.bytes - a.bytes);
    } catch {}
  }

  let stagingDirs = 0;
  let stagingBytes = 0;
  for (const d of collectModelDirs()) {
    const m = measureStaleStaging(d, { maxAgeMs: 0 });
    stagingDirs += m.dirs;
    stagingBytes += m.bytes;
  }

  // Media stats with grace period matching GC
  const graceMs = Math.max(0, Number(graceSeconds) || 0) * 1000;
  const now = Date.now();
  const referenced = mediaService.getReferencedFilenames();
  let mediaFiles = 0;
  let mediaBytes = 0;
  let mediaOrphanCount = 0;
  let mediaOrphanBytes = 0;
  let mediaProtectedRecent = 0;
  if (fs.existsSync(mediaService.mediaDir)) {
    try {
      for (const file of fs.readdirSync(mediaService.mediaDir)) {
        if (file.startsWith('.')) continue;
        let st;
        try { st = fs.statSync(path.join(mediaService.mediaDir, file)); } catch { continue; }
        if (!st.isFile()) continue;
        mediaFiles += 1;
        mediaBytes += st.size;
        if (!referenced.has(file)) {
          if (graceMs > 0 && now - st.mtimeMs < graceMs) mediaProtectedRecent += 1;
          else {
            mediaOrphanCount += 1;
            mediaOrphanBytes += st.size;
          }
        }
      }
    } catch {}
  }

  const tts = ttsService.getAudioStorageStats();
  const sessionsBytes = safeFileSize(SESSIONS_FILE);
  const trashStats = sessionService.getTrashStats();
  const folderIndexBytes = dirSize(FOLDER_INDEX_DIR);
  const totalBytes = modelsBytes + mediaBytes + tts.totalBytes + sessionsBytes + trashStats.bytes + folderIndexBytes;

  return {
    totalBytes,
    models: { dir: MODELS_DIR, bytes: modelsBytes, items: modelsBreakdown },
    media: {
      dir: mediaService.mediaDir,
      fileCount: mediaFiles,
      bytes: mediaBytes,
      orphanCount: mediaOrphanCount,
      orphanBytes: mediaOrphanBytes,
      protectedRecentCount: mediaProtectedRecent,
      gracePeriodSeconds: graceSeconds,
    },
    ttsOutput: {
      dir: tts.dir,
      fileCount: tts.fileCount,
      bytes: tts.totalBytes,
      orphanCount: tts.orphanCount,
      orphanBytes: tts.orphanBytes,
    },
    sessions: { bytes: sessionsBytes },
    trash: trashStats,
    folderIndex: { dir: FOLDER_INDEX_DIR, bytes: folderIndexBytes },
    staging: { dirs: stagingDirs, bytes: stagingBytes },
  };
}

export async function handleStorageApi(req, res) {
  const url = new URL(req.url || '/api/storage/overview', 'http://127.0.0.1');
  const pathname = url.pathname;

  if (pathname === '/api/storage/overview' && req.method === 'GET') {
    const graceRaw = url.searchParams.get('grace');
    const grace =
      graceRaw !== null && Number.isFinite(Number(graceRaw)) && Number(graceRaw) >= 0
        ? Number(graceRaw)
        : 300;
    sendJson(res, 200, getStorageOverview(grace));
    return;
  }

  if (pathname === '/api/storage/clean-staging' && req.method === 'POST') {
    let removedDirs = 0;
    for (const d of collectModelDirs()) {
      removedDirs += sweepStaleStaging(d, { maxAgeMs: 0 });
    }
    sendJson(res, 200, { ok: true, removedDirs, overview: getStorageOverview(300) });
    return;
  }

  if (pathname === '/api/storage/open-models-dir' && req.method === 'POST') {
    try {
      fs.mkdirSync(MODELS_DIR, { recursive: true });
      spawn('open', [MODELS_DIR], { detached: true, stdio: 'ignore' }).unref();
      sendJson(res, 200, { ok: true, path: MODELS_DIR });
    } catch (e) {
      sendJson(res, 500, { ok: false, error: e.message });
    }
    return;
  }

  if (pathname === '/api/storage/clean-tts' && req.method === 'POST') {
    const body = await readJsonBody(req, 64 * 1024);
    const grace = typeof body?.gracePeriodSeconds === 'number' ? body.gracePeriodSeconds : 300;
    const result = ttsService.cleanupOrphanAudio(grace);
    sendJson(res, 200, { ...result, overview: getStorageOverview(grace) });
    return;
  }

  sendJson(res, 404, { error: 'Not found' });
}
