import http from 'http';
import https from 'https';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DIST_DIR = path.resolve(__dirname, '../dist');

const PORT = parseInt(process.env.PORT || '31235', 10);

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.ico': 'image/x-icon',
  '.wasm': 'application/wasm',
  '.whl': 'application/zip',
  '.zip': 'application/zip',
  '.mjs': 'application/javascript; charset=utf-8',
};

const VITE_PORT = parseInt(process.env.VITE_PORT || '5173', 10);

const ALLOWED_CORS_ORIGINS = new Set([
  `http://127.0.0.1:${PORT}`,
  `http://localhost:${PORT}`,
  `http://127.0.0.1:${VITE_PORT}`,
  `http://localhost:${VITE_PORT}`,
  'http://127.0.0.1:5173',
  'http://localhost:5173',
]);

function getCorsHeaders(req, methods = 'GET, POST, OPTIONS') {
  const origin = req.headers?.origin;
  const headers = {
    'Access-Control-Allow-Methods': methods,
    'Access-Control-Allow-Headers': 'Content-Type, Authorization, x-target-port',
    Vary: 'Origin',
  };
  if (origin && ALLOWED_CORS_ORIGINS.has(origin)) {
    headers['Access-Control-Allow-Origin'] = origin;
  }
  return headers;
}

function proxyRequest(req, res, targetUrl) {
  // 推理请求的转发时刻：SSE 首块（携带 id）可能到 prefill 结束才出现，
  // 归属兜底需要知道"我们刚刚发出过推理请求"（见 ttf_log.js prefillStatus）
  if (req.url.includes('/v1/chat/completions')) noteChatForward();

  const isChatCompletions = req.url.includes('/v1/chat/completions') && req.method === 'POST';

  const sendRequest = (bodyBuffer) => {
    const urlObj = new URL(targetUrl);
    const headers = {
      ...req.headers,
      host: `${urlObj.hostname}:${urlObj.port}`,
    };

    // Remove origin to prevent upstream confusion
    delete headers['origin'];
    delete headers['referer'];

    if (bodyBuffer) {
      headers['content-length'] = Buffer.byteLength(bodyBuffer);
    }

    const options = {
      hostname: urlObj.hostname,
      port: urlObj.port || (urlObj.protocol === 'https:' ? 443 : 80),
      path: (urlObj.pathname && urlObj.pathname !== '/') || urlObj.search ? (urlObj.pathname + urlObj.search) : req.url,
      method: req.method,
      headers,
    };

    if (
      (urlObj.hostname === '127.0.0.1' || urlObj.hostname === 'localhost') &&
      ttfService?.authHeadersForPort
    ) {
      const extraAuth = ttfService.authHeadersForPort(Number(options.port));
      for (const [k, v] of Object.entries(extraAuth)) {
        headers[k.toLowerCase()] = v;
      }
    }

    let completed = false;
    let upstreamRes = null;

    const transport = urlObj.protocol === 'https:' ? https : http;
    const proxyReq = transport.request(options, (proxyRes) => {
      upstreamRes = proxyRes;
      // 记录本代理转发的推理请求 id（SSE 首块的 id 字段）——供 /api/ttf/prefill 做归属判定：
      // TTF 日志是全局的，其他客户端的任务不能显示在本 APP 的阶段指示器里
      const respCt = String(proxyRes.headers['content-type'] || '');
      if (respCt.includes('text/event-stream')) {
        proxyRes.once('data', (chunk) => {
          try {
            const line = String(chunk).split('\n').find((l) => l.startsWith('data:'));
            if (!line) return;
            const j = JSON.parse(line.slice(5).trim());
            if (j && typeof j.id === 'string') noteForwardedRequest(j.id);
          } catch {
            // 非 JSON 行忽略
          }
        });
      }
      // Add CORS headers restricted to local loopback origins
      res.writeHead(proxyRes.statusCode, {
        ...proxyRes.headers,
        ...getCorsHeaders(req, 'GET, POST, OPTIONS'),
      });
      proxyRes.pipe(res);
    });

    const abortUpstream = () => {
      if (!completed) {
        if (!proxyReq.destroyed) proxyReq.destroy();
        if (upstreamRes && !upstreamRes.destroyed) upstreamRes.destroy();
      }
    };

    res.on('finish', () => {
      completed = true;
    });

    res.on('close', () => {
      if (!completed) abortUpstream();
    });

    req.on('aborted', abortUpstream);

    proxyReq.on('error', (err) => {
      if (err.code === 'ECONNRESET' || proxyReq.destroyed) {
        return;
      }
      console.error('[Proxy Error]:', err.message);
      if (!res.headersSent) {
        res.writeHead(502, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({
          error: {
            message: `Failed to connect to model server at ${targetUrl}. Open Settings → Chat Model to download a local model or configure DeepSeek API.`,
            code: 'upstream_unavailable',
          },
        }));
      }
    });

    if (bodyBuffer) {
      proxyReq.end(bodyBuffer);
    } else {
      req.pipe(proxyReq);
    }
  };

  if (isChatCompletions) {
    const chunks = [];
    req.on('data', (chunk) => chunks.push(chunk));
    req.on('end', () => {
      let buf = Buffer.concat(chunks);
      const str = buf.toString('utf-8');
      if (str.includes('/api/media/')) {
        try {
          const payload = JSON.parse(str);
          const resolved = mediaService.resolveMediaUrlsInPayload(payload);
          if (resolved > 0) {
            buf = Buffer.from(JSON.stringify(payload), 'utf-8');
          }
        } catch (e) {
          console.error('[Proxy] Failed to resolve media URLs in payload:', e);
        }
      }
      sendRequest(buf);
    });
  } else {
    sendRequest(null);
  }
}

function serveStatic(req, res) {
  let reqPath = req.url.split('?')[0];
  try { reqPath = decodeURIComponent(reqPath); } catch { /* keep raw */ }
  if (reqPath === '/') reqPath = '/index.html';

  const resolved = path.resolve(DIST_DIR, '.' + reqPath);
  if (!resolved.startsWith(DIST_DIR + path.sep) && resolved !== DIST_DIR) {
    res.writeHead(403, { 'Content-Type': 'text/plain' });
    res.end('Forbidden');
    return;
  }
  let filePath = resolved;
  if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    filePath = path.join(DIST_DIR, 'index.html');
  }

  if (!fs.existsSync(filePath)) {
    res.writeHead(404, { 'Content-Type': 'text/plain' });
    res.end('Not Found. Please run `npm run build` first.');
    return;
  }

  const ext = path.extname(filePath).toLowerCase();
  const contentType = MIME_TYPES[ext] || 'application/octet-stream';

  res.writeHead(200, {
    'Content-Type': contentType,
    'Cache-Control': ext === '.html' ? 'no-cache' : 'public, max-age=31536000',
  });
  fs.createReadStream(filePath).pipe(res);
}

import { wikiService } from './wiki_service.js';
import { ttfLogService, noteForwardedRequest, noteChatForward } from './ttf_log.js';
import { ttfService } from './ttf_service.js';
import { asrService } from './asr_service.js';
import { mediaService } from './media_service.js';
import { subtitleService } from './subtitle_service.js';
import { translateService } from './translate_service.js';
import { indexTranslateRuntime } from './index_translate_runtime.js';
import { ttsService } from './tts_service.js';
import { ocrService } from './ocr_service.js';
import { folderIndexService } from './folder_index_service.js';
import { embedService } from './embed_service.js';
import { sessionService } from './session_service.js';
import { handleStorageApi } from './storage_service.js';
import { sendJson, deriveServiceState, formatPort } from './service_utils.js';
/**
 * 受管服务统一退出注册表 —— 三重清理的前两层在这里收敛：
 *   ① cleanupAndExit（SIGTERM / SIGINT / 远程退出）→ shutdownSync()   温和清理：SIGTERM 子进程、停任务、落盘
 *   ② process.on('exit')                          → shutdownForce()   最终兜底：SIGKILL 子进程
 *   ③ 原生层 forceSweepResidualProcesses（ProcessManager.managedPidFiles）→ 按文件里残留 PID 扫尾
 * 新增受管服务：实现 shutdownSync / shutdownForce 并在本表加一行，三层退出自动覆盖，
 * 不要再往 cleanupAndExit / exit 钩子里手抄 try/catch。
 *
 * 例外说明：嵌入模型（folderIndexService 背后的 EmbeddingGemma-2）没有子进程，
 * 驻留在本代理进程内存里，随 process.exit 一并释放；它的 shutdownSync 只做
 * 「停建索引任务 + 落盘元数据」。sessionService 同理是纯数据服务，shutdownSync = 落盘。
 */
const MANAGED_SERVICES = [
  sessionService,
  wikiService,
  ttfService,
  asrService,
  subtitleService,
  translateService,
  indexTranslateRuntime,
  ttsService,
  ocrService,
  folderIndexService,
];

/** 按方法名遍历注册表做退出清理；单个服务失败不阻断其余清理 */
function shutdownManagedServices(method) {
  for (const svc of MANAGED_SERVICES) {
    try {
      svc?.[method]?.();
    } catch {
      // 退出路径尽力而为
    }
  }
}

// 本进程是否成功抢到端口、从而成为受管服务的管理方。
// 见 server.listen 回调与 server.on('error')：失败的重复实例不得清理别人的服务。
let ownsServices = false;

const server = http.createServer((req, res) => {
  // Handle CORS preflight
  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      ...getCorsHeaders(req, 'GET, POST, PATCH, DELETE, OPTIONS'),
      'Access-Control-Max-Age': '86400',
    });
    res.end();
    return;
  }

  // ----------------------------- 代理自身的管理端点 -----------------------------

  // 身份探针：App 用它判断「31235 上跑的确实是 SimpleUI 代理」。
  // 不能用 /health —— 它会被转发给基础模型服务（见下方路由），模型未就绪时返回 502，
  // App 会误判成「代理没在跑」而重复拉起一个注定 EADDRINUSE 的 node；更糟的是
  // 那个进程会成为 App 眼里的「代理」，退出时自然也就停不掉真正的代理与三个服务。
  if (req.url === '/api/system/ping') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ app: 'SimpleUI', role: 'proxy', pid: process.pid }));
    return;
  }

  // 远程退出：代理不是本 App 拉起时（例如先在终端跑过 ./start.sh），
  // App 仍要能把它连同三个受管服务一起停掉 —— 满足「退出即全停」。
  // 只接受非浏览器发起的 POST：带 Origin 的一律拒绝，否则任意网页都能
  // POST 到 127.0.0.1 把用户的服务关掉（CSRF）。
  if (req.url === '/api/system/quit') {
    const origin = req.headers['origin'];
    if (req.method !== 'POST' || (origin && origin !== `http://127.0.0.1:${PORT}`)) {
      res.writeHead(403, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'forbidden' }));
      return;
    }
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ ok: true }));
    // 先把响应发出去，再走与 SIGTERM 完全相同的退出钩子
    setTimeout(() => cleanupAndExit(0), 30);
    return;
  }

  // 会话与流式生成状态中心 API（主窗口与 Spotlight 唯一事实来源）
  if (req.url.startsWith('/api/sessions/')) {
    sessionService.handleApi(req, res);
    return;
  }

  // Handle Wiki Knowledge Base APIs
  if (req.url.startsWith('/api/wiki/')) {
    wikiService.handleApi(req, res);
    return;
  }

  // TTF 日志只读探针：供前端在生成过程中取真实的 prompt token 数
  if (req.url.startsWith('/api/ttf/')) {
    ttfLogService.handleApi(req, res);
    return;
  }

  // 模型服务管理 API（启停 / 运行参数 / 路径 / 日志）：
  // SimpleUI 作为 TTF 服务的唯一管理方，随 App 自动拉起、退出一并终止。
  if (req.url.startsWith('/api/model/')) {
    ttfService.handleApi(req, res);
    return;
  }

  // 语音识别服务 API（Confucius4-R2T2 / audio.cpp 托管 + 转写）：
  // 与基础模型服务并列的第三个受管服务，随 App 自动拉起、退出一并终止。
  if (req.url.startsWith('/api/asr/')) {
    asrService.handleApi(req, res);
    return;
  }

  // 实时双语字幕服务 API（R2T2 + SaT 断句 + Index-Translate-2B 端侧离线流）
  if (req.url.startsWith('/api/subtitles/')) {
    subtitleService.handleApi(req, res);
    return;
  }

  // 快速翻译服务 API（快速模式复用字幕翻译小模型；详解模式走 DeepSeek / 基础模型服务）
  // 同时承载原生快捷翻译窗口的 OpenAI 兼容网关 /api/translate/v1/chat/completions
  if (req.url.startsWith('/api/translate/')) {
    translateService.handleApi(req, res);
    return;
  }

  // 文字转语音服务 API（Qwen3-TTS 0.6B CustomVoice · MLX · 按需加载）
  if (req.url.startsWith('/api/tts/')) {
    ttsService.handleApi(req, res);
    return;
  }

  // 视觉文档识别服务 API（PaddleOCR-VL 1.6 MLX 8bit · 按需加载）
  if (req.url.startsWith('/api/ocr/')) {
    ocrService.handleApi(req, res);
    return;
  }

  // 聚合服务状态（状态栏菜单单次轮询，状态语义与 src/utils/serviceState.ts 同源）
  if (req.url.startsWith('/api/services/status') && req.method === 'GET') {
    (async () => {
      const [model, asr, tts, translate, ocr] = await Promise.all([
        Promise.resolve().then(() => ttfService.getStatus()).catch(() => null),
        Promise.resolve().then(() => asrService.getStatus()).catch(() => null),
        Promise.resolve().then(() => ttsService.getStatus()).catch(() => null),
        Promise.resolve().then(() => translateService.getStatus()).catch(() => null),
        Promise.resolve().then(() => ocrService.getStatus()).catch(() => null),
      ]);
      const wikiStatusStr = wikiService.deriveStatus();
      const sub = (() => { try { return subtitleService.getFullStatusPayload(); } catch { return null; } })();
      const embed = (() => { try { return embedService.status(); } catch { return null; } })();
      const subAsrPort = formatPort(sub?.asrPort);
      const subPort = formatPort(sub?.port);
      sendJson(res, 200, {
        wiki: {
          state: deriveServiceState({ status: wikiStatusStr }),
          port: formatPort(wikiService.port),
          enabled: true,
        },
        model: {
          state: model ? deriveServiceState({ status: model.status }) : 'offline',
          port: model?.activeProvider === 'deepseek' ? null : formatPort(model?.port),
          activeEngine: model?.activeEngine || 'qwen-qa',
          activeProvider: model?.activeProvider || 'qwen-qa',
        },
        asr: {
          state: asr
            ? deriveServiceState({
                status: asr.status,
                running: Boolean(asr.running),
                loaded: Boolean(asr.model?.ready ?? asr.checks?.model),
              })
            : 'offline',
          port: formatPort(asr?.port),
        },
        tts: {
          state: tts
            ? deriveServiceState({
                status: tts.status,
                running: Boolean(tts.running),
                loaded: Boolean(tts.model?.ready),
              })
            : 'offline',
          port: formatPort(tts?.port),
        },
        subtitles: {
          state: sub
            ? deriveServiceState({
                running: Boolean(sub.running),
                loading: Boolean(sub.loading),
                loaded: Boolean(sub.allReady),
                paused: Boolean(sub.paused),
              })
            : 'offline',
          port: subPort ? (subAsrPort ? `${subAsrPort}/${subPort}` : subPort) : null,
        },
        translate: {
          state: translate
            ? deriveServiceState({
                running: Boolean(translate.quick?.serverReady),
                loading: Boolean(translate.quick?.starting),
                loaded: Boolean(translate.quick?.modelReady),
              })
            : 'offline',
          port: formatPort(translate?.quick?.port),
        },
        ocr: {
          state: ocr
            ? deriveServiceState({
                status: ocr.status,
                running: Boolean(ocr.running),
                loaded: Boolean(ocr.model?.ready),
              })
            : 'offline',
          port: formatPort(ocr?.port),
        },
        folderSearch: {
          state: embed
            ? deriveServiceState({
                status: embed.status,
                running: Boolean(embed.running),
                loaded: Boolean(embed.model?.ready),
              })
            : 'offline',
          port: null,
        },
      });
    })().catch((err) => sendJson(res, 500, { error: err?.message || 'STATUS_ERROR' }));
    return;
  }

  // 文件夹快速检索（EmbeddingGemma-2 端侧嵌入 + 本地索引 · 开窗建索引/关窗停止）
  if (req.url.startsWith('/api/folder_index/')) {
    folderIndexService.handleApi(req, res);
    return;
  }

  // 本地媒体资源存储 API（上传、按哈希寻址获取、持久化图片库）
  if (req.url.startsWith('/api/media/')) {
    mediaService.handleApi(req, res);
    return;
  }

  // 统一存储空间统计与安全清理（模型、媒体、TTS 缓存、会话、索引、暂存残留）
  if (req.url.startsWith('/api/storage/')) {
    handleStorageApi(req, res).catch((err) => sendJson(res, 500, { error: err?.message || 'STORAGE_ERROR' }));
    return;
  }

  // Kiwix 条目内容同源转发（供条目内的 ./_assets_/... 图片资源加载）
  if (req.url.startsWith('/content/')) {
    proxyRequest(req, res, `http://127.0.0.1:${wikiService.port}${req.url}`);
    return;
  }

  // Forward API calls（默认目标跟随当前基础模型服务激活引擎的端口，改端口无需重启代理）
  if (req.url.startsWith('/v1/') || req.url === '/health' || req.url.startsWith('/health?')) {
    const customPortRaw = req.headers['x-target-port'];
    const parsedCustomPort = customPortRaw !== undefined ? Number(customPortRaw) : NaN;
    const validCustomPort = Number.isInteger(parsedCustomPort) && parsedCustomPort >= 1 && parsedCustomPort <= 65535;
    const defaultPort = ttfService?.getActivePort ? ttfService.getActivePort() : (ttfService?.config?.port || 1235);
    const targetUrl = validCustomPort ? `http://127.0.0.1:${parsedCustomPort}` : `http://127.0.0.1:${defaultPort}`;
    proxyRequest(req, res, targetUrl);
    return;
  }

  // Serve static UI
  serveStatic(req, res);
});

// 说明：LAYA 意图门禁已移除（实测误判率约 1/3，会把知识类提问拦在链路外），
// 1236 端口的 LAYA 服务不再被自动拉起；server/laya_mlx_server.py 保留在原处以备后用。

let listenRetries = 0;
const MAX_LISTEN_RETRIES = 3;

function startServer() {
  server.listen(PORT, '127.0.0.1');
}

server.on('listening', () => {
  // 只有真正抢到端口的实例才有资格管理/清理受管服务。
  // 否则重复拉起的代理在 EADDRINUSE 退出时，会顺着退出钩子把**正在运行的**
  // 那个实例的服务（共用同一批 PID 文件）一起杀掉。
  ownsServices = true;
  console.log(`🚀 SimpleUI running at http://127.0.0.1:${PORT}`);
  wikiService.initWatcher();
  // 模型服务随 SimpleUI 自动启动（enabled 开关在设置页模型卡片中控制）
  ttfService.init();
  // 语音识别服务随 SimpleUI 自动启动（enabled 开关在设置页语音卡片中控制）
  asrService.init();
  // 共享 Index-Translate-2B 运行时初始化（清扫孤儿进程 + 挂载看门狗，不预加载模型）
  indexTranslateRuntime.init();
  // 实时双语字幕服务初始化
  subtitleService.init();
  // 快速翻译服务初始化（只装空闲回收定时器，不预加载任何模型）
  translateService.init();
  // 绑定权威消息 ID 提供器，供 TTS 孤儿音频清理与存储页统计使用
  ttsService.setMessageIdProvider(() => sessionService.getAllMessageIds());
  // 绑定回收站到期/彻底删除时的 TTS 音频即时清理钩子
  sessionService.setTtsCleanupHandler((ids) => ttsService.deleteAudioForMessageIds(ids));
  // 文字转语音服务初始化（按需加载，不在启动时拉起模型）
  ttsService.init();
  // 视觉文档识别服务初始化（按需加载）
  ocrService.init();
  // 文件夹快速检索：只做索引回滚校验，不加载模型
  folderIndexService.init();

  // Automatically exit if parent process (e.g. SimpleUI app) terminates
  if (process.ppid && process.ppid > 1) {
    setInterval(() => {
      try {
        process.kill(process.ppid, 0);
      } catch (e) {
        console.log('[Proxy] Parent process no longer running, exiting.');
        cleanupAndExit(0);
      }
    }, 2500);
  }
});

// 端口被占用说明已有实例在跑或前次实例正在释放：
// 先给予极短重试（消除杀残留进程与新拉起之间的瞬态 socket TIME_WAIT 竞争），
// 若反复尝试仍被占用，说明存在另一个活跃运行的 SimpleUI，干净退出且**不触碰**受管服务（ownsServices 仍为 false）
server.on('error', (err) => {
  if (err && err.code === 'EADDRINUSE') {
    if (listenRetries < MAX_LISTEN_RETRIES) {
      listenRetries++;
      console.warn(`[Proxy] 端口 ${PORT} 暂被占用（可能前次进程正在释放），等待 350ms 进行第 ${listenRetries} 次重试...`);
      setTimeout(() => {
        try {
          server.close();
        } catch {}
        startServer();
      }, 350);
      return;
    }
    console.error(`[Proxy] 端口 ${PORT} 已被占用，另一个 SimpleUI 代理正在运行；本进程直接退出。`);
  } else {
    console.error('[Proxy] server error:', err && err.message);
  }
  process.exit(1);
});

startServer();

process.on('uncaughtException', (err) => {
  console.error('[Proxy] ⚠ Uncaught Exception:', err);
});
process.on('unhandledRejection', (reason, promise) => {
  console.error('[Proxy] ⚠ Unhandled Rejection:', reason);
});

let exiting = false;

function cleanupAndExit(code = 0) {
  if (exiting) return;
  exiting = true;
  // 没抢到端口的实例不是服务的管理方，绝不能去杀别人的服务
  if (!ownsServices) process.exit(code);
  // 受管服务统一清理（温和层）：SIGTERM 子进程、停任务、落盘 —— 见 MANAGED_SERVICES 注释
  // （sessionService 的 shutdownSync 就是同步落盘会话数据）
  shutdownManagedServices('shutdownSync');
  process.exit(code);
}

process.on('SIGINT', () => cleanupAndExit(0));
process.on('SIGTERM', () => cleanupAndExit(0));
process.on('exit', () => {
  if (!ownsServices) return;
  // 最终兜底（SIGKILL 层）：温和清理后仍有残留的子进程在这里强杀
  shutdownManagedServices('shutdownForce');
});
