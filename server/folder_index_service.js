import { URL } from 'url';
import { spawn } from 'child_process';
import fs from 'fs';
import path from 'path';
import { folderIndex } from './folder_index/engine.js';
import { embedService } from './embed_service.js';
import { sendJson as sendJsonUtil, readJsonBody } from './service_utils.js';

/**
 * 文件夹快速检索服务（/api/folder_index/*）。
 *
 * 与其它受管服务的区别：这里没有独立子进程、没有端口，模型和索引都在 proxy 进程里。
 * 生命周期靠窗口驱动：
 *   - 窗口打开 → /open（标记窗口活着，按需续建，暂停态不动）
 *   - 窗口关闭 → /close（停止建索引，等当前批落盘后卸载模型）
 */
class FolderIndexService {
  constructor() {
    this.windowOpen = false;
    this.activeId = null;
    this.watchTimer = null; // 窗口打开期间的文件变化检测（纯 stat 扫描，不碰模型）
  }

  /**
   * 窗口打开期间的文件变化检测：每 5s 对当前选中文件夹做一次纯 stat 扫描。
   * start() 内部自带 diff —— 没变化就是空转一圈（只花几十 ms 的 stat），不会碰模型；
   * 有新增/修改则增量建索引（run 里逐文件对比 mtime/size，只重嵌变化的块）。
   * 只在窗口打开期间检测：关窗后索引任务本来就停，检测没有意义。
   */
  startWatch() {
    if (this.watchTimer) return;
    this.watchTimer = setInterval(() => {
      try {
        if (!this.windowOpen || !this.activeId) return;
        const item = folderIndex.list().find((x) => x.id === this.activeId);
        if (!item || item.paused || !item.exists) return;
        // isRunning 防重入：正在建索引时本轮直接跳过，跑完的下一轮再看
        folderIndex.start(item.id, { reason: 'watch' }).catch(() => {});
      } catch {
        // 轮询尽力而为
      }
    }, 5000);
  }

  stopWatch() {
    if (this.watchTimer) {
      clearInterval(this.watchTimer);
      this.watchTimer = null;
    }
  }

  /** App 退出链（proxy cleanupAndExit）调用：停建索引任务、落盘元数据。模型随进程退出释放。 */
  shutdownSync() {
    this.stopWatch();
    try {
      folderIndex.shutdownSync();
    } catch (e) {
      console.warn('[FolderIndex] 退出清理失败:', e.message);
    }
    try {
      embedService.shutdownSync();
    } catch {
      // 退出路径尽力而为
    }
  }

  shutdownForce() {
    this.stopWatch();
    try {
      embedService.shutdownForce();
    } catch {
      // 强制兜底尽力而为
    }
  }

  init() {
    // 上次进程被强杀时可能有半条记录，这里把全部索引回滚到水位线（顺带修好磁盘）
    try {
      for (const item of folderIndex.list()) folderIndex.getStore(item.id);
      console.log('[FolderIndex] 索引已就绪');
    } catch (err) {
      console.warn('[FolderIndex] 初始化失败:', err.message);
    }
  }

  async handleApi(req, res) {
    const host = req.headers.host || '127.0.0.1:31235';
    const urlObj = new URL(req.url, `http://${host}`);
    const pathname = urlObj.pathname.replace(/^\/api\/folder_index/, '');

    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    if (req.method === 'OPTIONS') {
      res.writeHead(204);
      res.end();
      return;
    }

    const sendJson = (code, obj) => sendJsonUtil(res, code, obj);
    const readBody = () => readJsonBody(req, 1e6);

    try {
      const body = await readBody();

      if (pathname === '/list' && req.method === 'GET') {
        sendJson(200, { items: folderIndex.list(), embed: embedService.status() });
        return;
      }

      if (pathname === '/add' && req.method === 'POST') {
        if (!body.path) return sendJson(400, { error: '缺少路径' });
        const item = await folderIndex.addFolder(body.path);
        // 添加即建索引：必须在 /add 里启动，而不是等页面下一次 /open ——
        // 否则页面在 /add 后立刻 refresh，看到的还是 0 文件 / running=false，
        // 轮询不启动，索引在后台默默跑完，界面永远停在 0（实测踩过）。
        if (!item.paused) {
          folderIndex.start(item.id, { reason: 'add' }).catch((e) => {
            console.warn('[FolderIndex] 添加后建索引失败:', e.message);
          });
        }
        sendJson(200, { item });
        return;
      }

      if (pathname === '/remove' && req.method === 'POST') {
        const ok = folderIndex.remove(body.id);
        sendJson(200, { ok });
        return;
      }

      if (pathname === '/pause' && req.method === 'POST') {
        const ok = folderIndex.setPaused(body.id, !!body.paused);
        sendJson(200, { ok, item: folderIndex.list().find((x) => x.id === body.id) });
        return;
      }

      if (pathname === '/start' && req.method === 'POST') {
        // 用户点「继续」：先解除暂停，再开跑
        folderIndex.setPaused(body.id, false);
        folderIndex.start(body.id, { reason: 'manual' }).catch((e) => {
          console.warn('[FolderIndex] 建索引失败:', e.message);
        });
        sendJson(200, { ok: true });
        return;
      }

      if (pathname === '/open' && req.method === 'POST') {
        this.windowOpen = true;
        this.activeId = body.id || null;
        // 打开窗口不加载模型（standby），只启动变化检测：
        // 检测是纯文件系统 stat 扫描，与模型完全解耦；有差异才拉模型建索引
        this.startWatch();
        // 窗口重开时照常核对一次（内部自带 diff：没变化就是空转一圈）
        if (this.activeId) {
          const item = folderIndex.list().find((x) => x.id === this.activeId);
          if (item && !item.paused) {
            folderIndex.start(this.activeId, { reason: 'open' }).catch(() => {});
          }
        }
        sendJson(200, { ok: true });
        return;
      }

      if (pathname === '/close' && req.method === 'POST') {
        this.windowOpen = false;
        this.stopWatch();
        const id = body.id || this.activeId;
        if (id) await folderIndex.stop(id);
        await embedService.unload();
        sendJson(200, { ok: true });
        return;
      }

      if (pathname === '/status' && req.method === 'GET') {
        const id = urlObj.searchParams.get('id');
        const item = folderIndex.list().find((x) => x.id === id);
        sendJson(200, { item: item || null, embed: embedService.status() });
        return;
      }

      // 图片缩略图：直接把原图吐给页面（WKWebView 不能加载 file://）
      if (pathname === '/thumb' && req.method === 'GET') {
        const id = urlObj.searchParams.get('id');
        const rel = urlObj.searchParams.get('rel') || '';
        const store = folderIndex.getStore(id);
        if (!store) return sendJson(404, { error: 'no index' });
        const abs = path.join(store.meta.root, rel);
        const normalized = path.resolve(abs);
        if (!normalized.startsWith(path.resolve(store.meta.root))) return sendJson(403, { error: 'forbidden' });
        const ext = path.extname(normalized).toLowerCase();
        const mime = {
          '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
          '.heic': 'image/heic', '.heif': 'image/heif', '.webp': 'image/webp',
          '.gif': 'image/gif', '.bmp': 'image/bmp', '.tiff': 'image/tiff', '.tif': 'image/tiff',
        }[ext];
        if (!mime) return sendJson(415, { error: 'not an image' });
        try {
          const stat = fs.statSync(normalized);
          if (stat.size > 24 * 1024 * 1024) return sendJson(413, { error: 'too large' });
          res.writeHead(200, { 'Content-Type': mime, 'Cache-Control': 'max-age=60' });
          fs.createReadStream(normalized).pipe(res);
        } catch {
          sendJson(404, { error: 'not found' });
        }
        return;
      }

      if (pathname === '/search' && req.method === 'GET') {
        const id = urlObj.searchParams.get('id');
        const q = urlObj.searchParams.get('q') || '';
        const limit = Math.min(parseInt(urlObj.searchParams.get('limit') || '40', 10) || 40, 100);
        const result = await folderIndex.search(id, q, limit);
        sendJson(200, result);
        return;
      }

      // 模型准备：后台下载，前端轮询 /model
      if (pathname === '/model' && req.method === 'GET') {
        sendJson(200, embedService.status());
        return;
      }
      if (pathname === '/model/prepare' && req.method === 'POST') {
        const needVision = body.needVision !== false;
        embedService.ensureFiles(needVision).catch((e) => {
          console.warn('[FolderIndex] 模型下载失败:', e.message);
        });
        sendJson(200, embedService.status());
        return;
      }
      if (pathname === '/model/load' && req.method === 'POST') {
        embedService.load(body.needVision !== false)
          .then(() => sendJson(200, { ok: true }))
          .catch((e) => sendJson(500, { error: e.message }));
        return;
      }
      if (pathname === '/model/delete' && req.method === 'POST') {
        // 先停掉正在跑的建索引任务，再卸载 worker 与磁盘模型文件
        for (const item of folderIndex.list()) {
          await folderIndex.stop(item.id).catch(() => {});
        }
        const result = await embedService.deleteModel();
        if (!result.ok) {
          sendJson(result.error === 'DOWNLOAD_IN_PROGRESS' ? 409 : 500, {
            ...result,
            status: embedService.status(),
          });
          return;
        }
        sendJson(200, { ...result, status: embedService.status() });
        return;
      }

      if (pathname === '/open-dir' && req.method === 'POST') {
        try {
          fs.mkdirSync(embedService.dir, { recursive: true });
          spawn('open', [embedService.dir], { detached: true, stdio: 'ignore' }).unref();
          sendJson(200, { ok: true, path: embedService.dir });
        } catch (e) {
          sendJson(500, { ok: false, error: e.message });
        }
        return;
      }

      sendJson(404, { error: 'not found' });
    } catch (err) {
      sendJson(500, { error: String(err.message || err) });
    }
  }
}

export const folderIndexService = new FolderIndexService();
