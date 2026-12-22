/** 媒体目录的磁盘占用（orphan* = 超过宽限期且未被任何会话引用的文件） */
export interface MediaStorageStats {
  mediaDir: string;
  fileCount: number;
  totalBytes: number;
  totalMB: string;
  orphanCount: number;
  orphanBytes: number;
  orphanMB: string;
  protectedRecentCount?: number;
  gracePeriodSeconds?: number;
}

export interface StorageOverview {
  totalBytes: number;
  models: { dir: string; bytes: number; items: Array<{ name: string; bytes: number }> };
  media: {
    dir: string;
    fileCount: number;
    bytes: number;
    orphanCount: number;
    orphanBytes: number;
    protectedRecentCount: number;
    gracePeriodSeconds: number;
  };
  ttsOutput: {
    dir: string;
    fileCount: number;
    bytes: number;
    orphanCount: number;
    orphanBytes: number;
  };
  sessions: { bytes: number };
  trash?: { count: number; bytes: number; retentionDays: number };
  folderIndex: { dir: string; bytes: number };
  staging: { dirs: number; bytes: number };
}

export interface TrashSessionSummary {
  id: string;
  title: string;
  messageCount: number;
  imageCount: number;
  deletedAt: number;
  expiresAt: number;
  remainingDays: number;
  sizeBytes: number;
}

export const DEFAULT_MEDIA_GC_GRACE_SECONDS = 300;

export async function getMediaStats(
  gracePeriodSeconds: number = DEFAULT_MEDIA_GC_GRACE_SECONDS
): Promise<MediaStorageStats | null> {
  try {
    const res = await fetch(`/api/media/stats?grace=${encodeURIComponent(String(gracePeriodSeconds))}`, {
      cache: 'no-store',
    });
    if (res.ok) return (await res.json()) as MediaStorageStats;
  } catch (err) {
    console.warn('[mediaCleanup] Failed to read media stats:', err);
  }
  return null;
}

export async function getStorageOverview(
  gracePeriodSeconds: number = DEFAULT_MEDIA_GC_GRACE_SECONDS
): Promise<StorageOverview | null> {
  try {
    const res = await fetch(`/api/storage/overview?grace=${encodeURIComponent(String(gracePeriodSeconds))}`, {
      cache: 'no-store',
    });
    if (res.ok) return (await res.json()) as StorageOverview;
  } catch (err) {
    console.warn('[mediaCleanup] Failed to read storage overview:', err);
  }
  return null;
}

/** 在访达里打开媒体目录 */
export async function openMediaDir(): Promise<boolean> {
  try {
    const res = await fetch('/api/media/open-dir', { method: 'POST' });
    if (res.ok) return true;
  } catch (err) {
    console.warn('[mediaCleanup] Failed to open media folder:', err);
  }
  return false;
}

/** 在访达里打开模型目录 */
export async function openModelsDir(): Promise<boolean> {
  try {
    const res = await fetch('/api/storage/open-models-dir', { method: 'POST' });
    if (res.ok) return true;
  } catch (err) {
    console.warn('[mediaCleanup] Failed to open models folder:', err);
  }
  return false;
}

/**
 * 清理磁盘上不再被任何会话引用的图片（默认保留 5 分钟内刚上传的未发送草稿图）。
 * 仅由用户在设置 → 存储手动触发；服务端会二次核对全部会话（含正文引用）。
 */
export async function triggerMediaGC(
  gracePeriodSeconds: number = DEFAULT_MEDIA_GC_GRACE_SECONDS
): Promise<{ deletedCount: number; freedMB: string } | null> {
  try {
    const res = await fetch('/api/media/gc', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ gracePeriodSeconds }),
    });
    if (res.ok) {
      const data = await res.json();
      return {
        deletedCount: Number(data?.deletedCount) || 0,
        freedMB: String(data?.freedMB ?? '0.00'),
      };
    }
  } catch (err) {
    console.warn('[mediaCleanup] Media cleanup request failed:', err);
  }
  return null;
}

/** 清理已删除消息/会话遗留的 TTS 音频缓存 */
export async function cleanTtsOrphans(
  gracePeriodSeconds: number = DEFAULT_MEDIA_GC_GRACE_SECONDS
): Promise<{ deletedCount: number; freedMB: string; overview?: StorageOverview } | null> {
  try {
    const res = await fetch('/api/storage/clean-tts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ gracePeriodSeconds }),
    });
    if (res.ok) {
      const data = await res.json();
      return {
        deletedCount: Number(data?.deletedCount) || 0,
        freedMB: String(data?.freedMB ?? '0.00'),
        overview: data?.overview,
      };
    }
  } catch (err) {
    console.warn('[mediaCleanup] TTS cleanup request failed:', err);
  }
  return null;
}

/** 清理非活跃的下载暂存残留（.incoming/） */
export async function cleanStaleStaging(): Promise<{ removedDirs: number; overview?: StorageOverview } | null> {
  try {
    const res = await fetch('/api/storage/clean-staging', { method: 'POST' });
    if (res.ok) {
      const data = await res.json();
      return {
        removedDirs: Number(data?.removedDirs) || 0,
        overview: data?.overview,
      };
    }
  } catch (err) {
    console.warn('[mediaCleanup] Staging cleanup request failed:', err);
  }
  return null;
}

/** 读取已删除对话回收站列表 */
export async function getTrashSessions(): Promise<{ retentionDays: number; items: TrashSessionSummary[] } | null> {
  try {
    const res = await fetch('/api/sessions/trash', { cache: 'no-store' });
    if (res.ok) {
      const data = await res.json();
      return {
        retentionDays: Number(data?.retentionDays) || 30,
        items: Array.isArray(data?.items) ? data.items : [],
      };
    }
  } catch (err) {
    console.warn('[mediaCleanup] Failed to read trash sessions:', err);
  }
  return null;
}

/** 恢复回收站中的对话 */
export async function restoreTrashSession(id: string): Promise<{ ok: boolean; trash?: TrashSessionSummary[] } | null> {
  try {
    const res = await fetch(`/api/sessions/trash/${encodeURIComponent(id)}/restore`, { method: 'POST' });
    if (res.ok) return await res.json();
  } catch (err) {
    console.warn('[mediaCleanup] Failed to restore trash session:', err);
  }
  return null;
}

/** 彻底删除回收站中的单条对话 */
export async function deleteTrashSession(id: string): Promise<{ ok: boolean; trash?: TrashSessionSummary[] } | null> {
  try {
    const res = await fetch(`/api/sessions/trash/${encodeURIComponent(id)}`, { method: 'DELETE' });
    if (res.ok) return await res.json();
  } catch (err) {
    console.warn('[mediaCleanup] Failed to delete trash session:', err);
  }
  return null;
}

/** 清空整个对话回收站 */
export async function emptyTrashSessions(): Promise<{ ok: boolean; deletedCount: number; trash: TrashSessionSummary[] } | null> {
  try {
    const res = await fetch('/api/sessions/trash/empty', { method: 'POST' });
    if (res.ok) return await res.json();
  } catch (err) {
    console.warn('[mediaCleanup] Failed to empty trash:', err);
  }
  return null;
}
