import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

let passed = 0;
async function test(name, fn) {
  await fn();
  console.log(`✅ PASS: ${name}`);
  passed += 1;
}

console.log('=== Backend Core Regression Tests ===\n');

// 1. qwen-qa 3-layer orphan cleanup alignment
await test('qwen-qa binaryBasename matches mlx_vlm.server across server and Swift', () => {
  const ttfSrc = fs.readFileSync(path.join(ROOT, 'server/ttf_service.js'), 'utf8');
  assert.match(ttfSrc, /'qwen-qa':\s*\{[\s\S]*?binaryBasename:\s*'mlx_vlm\.server'/);
  assert.match(ttfSrc, /pkill -9 -f "mlx_vlm\\\\\.server\.\*--port \$\{port\}"/);
  const pmSrc = fs.readFileSync(path.join(ROOT, 'mac_app/src/ProcessManager.swift'), 'utf8');
  assert.match(pmSrc, /"\/tmp\/qwen_qa_server\.pid"/);
  assert.match(pmSrc, /"\/tmp\/simpleui_embed_worker\.pid"/);
  assert.doesNotMatch(pmSrc, /\/\/ Maple 用/);
  assert.match(pmSrc, /pkill -f "mlx_\(lm\|vlm\)\[\. \]server"/);
});

// 2. proxy.js security & path rewrite checks
await test('proxy.js guards static path traversal, validates x-target-port, and preserves rewritten URL path', () => {
  const proxySrc = fs.readFileSync(path.join(ROOT, 'server/proxy.js'), 'utf8');
  assert.match(proxySrc, /resolved\.startsWith\(DIST_DIR \+ path\.sep\)/);
  assert.match(proxySrc, /Number\.isInteger\(parsedCustomPort\)/);
  assert.match(proxySrc, /urlObj\.pathname \+ urlObj\.search/);
  assert.doesNotMatch(proxySrc, /const TARGET_API\b/);
  assert.doesNotMatch(proxySrc, /import \{ spawn \} from 'child_process'/);
});

// 3. qwen_qa_download.js progress & integrity checks
await test('qwen_qa_download.js preserves totalBytes estimate during loop and validates Content-Length', () => {
  const src = fs.readFileSync(path.join(ROOT, 'server/qwen_qa_download.js'), 'utf8');
  assert.match(src, /Math\.max\(QWEN_QA_TOTAL_BYTES, totalBytes, this\.state\.downloadedBytes\)/);
  assert.match(src, /incomplete transfer/);
  assert.match(src, /verifiedSize > 0 && localSize === verifiedSize/);
});

// 4. embed_service.js & folder_index_service.js mirror fallback & shutdownForce
await test('embed_service.js has hf-mirror fallback, PID file, and shutdownForce wired through folder_index_service', async () => {
  const { HF_ENDPOINTS, embedService } = await import(path.join(ROOT, 'server/embed_service.js'));
  assert.ok(Array.isArray(HF_ENDPOINTS) && HF_ENDPOINTS.length >= 2);
  assert.ok(HF_ENDPOINTS.some((u) => u.includes('hf-mirror.com')));
  assert.ok(HF_ENDPOINTS.some((u) => u.includes('huggingface.co')));
  assert.equal(typeof embedService.shutdownForce, 'function');

  const { folderIndexService } = await import(path.join(ROOT, 'server/folder_index_service.js'));
  assert.equal(typeof folderIndexService.shutdownForce, 'function');
});

// 5. translate_service.js supports all 4 base model engines
await test('translate_service.js includes maple-mlx and qwen-qa engine configs', () => {
  const src = fs.readFileSync(path.join(ROOT, 'server/translate_service.js'), 'utf8');
  assert.match(src, /'maple-mlx':\s*\{/);
  assert.match(src, /'qwen-qa':\s*\{/);
  assert.match(src, /'maple-mlx':\s*'default_model'/);
  assert.match(src, /'qwen-qa':\s*'Qwen3\.5-9B-MLX-4bit'/);
});

// 6. Verify all 6 WKWebView controllers use WeakScriptMessageHandler
await test('all 6 WKWebView controllers avoid strong WKScriptMessageHandler retain cycles', () => {
  const controllers = [
    'mac_app/src/MainWindowController.swift',
    'mac_app/src/SpotlightPanelController.swift',
    'mac_app/src/MarkdownEditorPanelController.swift',
    'mac_app/src/FolderSearchPanelController.swift',
    'mac_app/src/VoiceOverlayPanelController.swift',
    'mac_app/src/SubtitleOverlayPanelController.swift',
  ];
  for (const rel of controllers) {
    const src = fs.readFileSync(path.join(ROOT, rel), 'utf8');
    assert.doesNotMatch(src, /userContent(?:Controller)?\.add\(self,/ , `${rel} still retains self strongly`);
    assert.match(src, /WeakScriptMessageHandler\(self\)/, `${rel} missing WeakScriptMessageHandler`);
  }
});

// 7. Verify MarkdownEditorPanelController checks isDocumentEdited before fullscreen close
await test('MarkdownEditorPanelController prompts for unsaved changes before exiting fullscreen', () => {
  const src = fs.readFileSync(path.join(ROOT, 'mac_app/src/MarkdownEditorPanelController.swift'), 'utf8');
  const idx = src.indexOf('func windowShouldClose(');
  assert.ok(idx > 0);
  const body = src.slice(idx, idx + 1500);
  const dirtyIdx = body.indexOf('if sender.isDocumentEdited');
  const fsIdx = body.indexOf('fullscreenCloser?.handleCloseRequest()');
  assert.ok(dirtyIdx > 0 && fsIdx > 0 && dirtyIdx < fsIdx, 'isDocumentEdited must be checked before fullscreenCloser');
});

// 8. service_utils.js shared primitives
await test('service_utils.js deriveServiceState, dirSize, PID helpers, and formatPort work correctly', async () => {
  const os = await import('node:os');
  const utils = await import(path.join(ROOT, 'server/service_utils.js'));
  assert.equal(utils.deriveServiceState({ loading: true }), 'starting');
  assert.equal(utils.deriveServiceState({ status: 'start' }), 'starting');
  assert.equal(utils.deriveServiceState({ status: 'restart' }), 'starting');
  assert.equal(utils.deriveServiceState({ status: 'standby' }), 'standby');
  assert.equal(utils.deriveServiceState({ status: 'running' }), 'online');
  assert.equal(utils.deriveServiceState({ status: 'ready' }), 'online');
  assert.equal(utils.deriveServiceState({ paused: true }), 'online');
  assert.equal(utils.deriveServiceState({ loaded: true }), 'standby');
  assert.equal(utils.deriveServiceState({ status: 'incomplete' }), 'offline');
  assert.equal(utils.deriveServiceState({}), 'offline');

  assert.equal(utils.formatPort(1235), '1235');
  assert.equal(utils.formatPort(':1236'), '1236');
  assert.equal(utils.formatPort(null), null);
  assert.equal(utils.formatPort(''), null);

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'simpleui-utils-test-'));
  try {
    const f = path.join(tmpDir, 'a.bin');
    fs.writeFileSync(f, '12345');
    assert.equal(utils.dirSize(tmpDir), 5);
    const pidFile = path.join(tmpDir, 'test.pid');
    assert.equal(utils.writePidFile(pidFile, 42424), true);
    assert.equal(utils.readPidFile(pidFile), 42424);
    utils.clearPidFile(pidFile);
    assert.equal(utils.readPidFile(pidFile), null);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

// 9. Aggregated /api/services/status and StatusBarController single-request polling
await test('proxy.js exposes /api/services/status and StatusBarController polls it once', () => {
  const proxySrc = fs.readFileSync(path.join(ROOT, 'server/proxy.js'), 'utf8');
  assert.match(proxySrc, /\/api\/services\/status/);
  assert.match(proxySrc, /deriveServiceState/);
  const sbSrc = fs.readFileSync(path.join(ROOT, 'mac_app/src/StatusBarController.swift'), 'utf8');
  assert.match(sbSrc, /fetchJSON\("\/api\/services\/status"\)/);
  assert.doesNotMatch(sbSrc, /fetchJSON\("\/api\/wiki\/status"\)/);
  assert.doesNotMatch(sbSrc, /fetchJSON\("\/api\/ocr\/status"\)/);
});

// 10. Zero NSScreen.screens[0] force-indexing across mac_app/src/
await test('mac_app/src/ contains zero NSScreen.screens[0] force-indexing calls', () => {
  const swiftDir = path.join(ROOT, 'mac_app/src');
  for (const name of fs.readdirSync(swiftDir)) {
    if (!name.endsWith('.swift')) continue;
    const src = fs.readFileSync(path.join(swiftDir, name), 'utf8');
    assert.doesNotMatch(src, /NSScreen\.screens\[0\]/, `${name} still force-indexes NSScreen.screens[0]`);
  }
});

console.log(`\n🎉 All ${passed} backend core regression tests passed!`);
