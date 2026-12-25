import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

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
  assert.match(pmSrc, /kill_if_owned "mlx_\(lm\|vlm\)\[\. \]server" "SimpleUI\|qwen35-9b-mlx\|maple-preview-2bit-mlx"/);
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

// 11. Unified Chat Model: DeepSeek check endpoint, activeProvider, status bar deep-links, and unified dots
await test('unified Chat Model exposes /deepseek/check, activeProvider, and drops custom provider', () => {
  const ttfSrc = fs.readFileSync(path.join(ROOT, 'server/ttf_service.js'), 'utf8');
  assert.match(ttfSrc, /pathname === '\/deepseek\/check'/);
  assert.match(ttfSrc, /activeProvider/);
  assert.match(ttfSrc, /body\.engine === 'all'/);
  assert.match(ttfSrc, /activeProvider is deepseek; checking cloud connectivity/);
  const proxySrc = fs.readFileSync(path.join(ROOT, 'server/proxy.js'), 'utf8');
  assert.match(proxySrc, /activeProvider:/);
  const embedSrc = fs.readFileSync(path.join(ROOT, 'server/embed_service.js'), 'utf8');
  assert.match(embedSrc, /installed === 'full' \? 'standby' : 'idle'/);
  const sbSrc = fs.readFileSync(path.join(ROOT, 'mac_app/src/StatusBarController.swift'), 'utf8');
  assert.match(sbSrc, /"聊天模型"/);
  assert.match(sbSrc, /onOpenServiceSettings/);
  for (const tabId of ['svc-model', 'svc-kb', 'svc-asr', 'svc-tts', 'svc-subtitles', 'svc-translate', 'svc-ocr', 'svc-folder-search']) {
    assert.ok(sbSrc.includes(`"${tabId}"`), `StatusBarController missing deep-link for ${tabId}`);
  }
  const spSrc = fs.readFileSync(path.join(ROOT, 'src/components/settings/ServicesPanel.tsx'), 'utf8');
  assert.doesNotMatch(spSrc, /subtitleStatus\.downloadState\?\.active \|\| subtitleStatus\.loading/);
  const typesSrc = fs.readFileSync(path.join(ROOT, 'src/types/chat.ts'), 'utf8');
  assert.doesNotMatch(typesSrc, /CustomProviderConfig|customConfig/);
  const storageSrc = fs.readFileSync(path.join(ROOT, 'src/services/storage.ts'), 'utf8');
  assert.doesNotMatch(storageSrc, /DEFAULT_CUSTOM_CONFIG|customConfig/);
  const sessionSrc = fs.readFileSync(path.join(ROOT, 'server/session_service.js'), 'utf8');
  assert.doesNotMatch(sessionSrc, /apiProvider === 'custom'/);
});

// 12. Model uninstall safety helpers, routes, shared stop hooks, and media hardening
await test('model uninstall helpers and routes enforce safety boundaries', async () => {
  const { isPathInside, removeModelEntries } = await import(pathToFileURL(path.join(ROOT, 'server/download_store.js')).href);
  const { MapleModelDownloader, MapleRuntimeInstaller } = await import(pathToFileURL(path.join(ROOT, 'server/maple_download.js')).href);
  const { QwenQaModelDownloader } = await import(pathToFileURL(path.join(ROOT, 'server/qwen_qa_download.js')).href);
  const { mediaService } = await import(pathToFileURL(path.join(ROOT, 'server/media_service.js')).href);

  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'simpleui-uninstall-'));
  try {
    assert.strictEqual(isPathInside(tmp, path.join(tmp, 'a.bin')), true);
    assert.strictEqual(isPathInside(tmp, tmp), false);
    assert.strictEqual(isPathInside(tmp, path.join(tmp, '..', 'escape')), false);

    // removeModelEntries deletes listed files, .part, .ready-<key>, and .incoming/<key>, leaving unrelated files
    fs.writeFileSync(path.join(tmp, 'keep.txt'), 'ok');
    fs.writeFileSync(path.join(tmp, 'model.bin'), 'x');
    fs.writeFileSync(path.join(tmp, 'model.bin.part'), 'y');
    fs.writeFileSync(path.join(tmp, '.ready-test'), '{}');
    fs.mkdirSync(path.join(tmp, '.incoming', 'test'), { recursive: true });
    fs.writeFileSync(path.join(tmp, '.incoming', 'test', 'model.bin'), 'z');

    removeModelEntries(tmp, ['model.bin', '../outside.bin'], { stagingKeys: ['test'], markKeys: ['test'] });
    assert.strictEqual(fs.existsSync(path.join(tmp, 'keep.txt')), true);
    assert.strictEqual(fs.existsSync(path.join(tmp, 'model.bin')), false);
    assert.strictEqual(fs.existsSync(path.join(tmp, 'model.bin.part')), false);
    assert.strictEqual(fs.existsSync(path.join(tmp, '.ready-test')), false);
    assert.strictEqual(fs.existsSync(path.join(tmp, '.incoming')), false);

    // Bundled runtime guard rejects deleting outside allowedRoot
    const rt = new MapleRuntimeInstaller(path.join(tmp, 'outside'));
    assert.strictEqual(rt.uninstall({ allowedRoot: path.join(tmp, 'runtimes') }).error, 'CANNOT_DELETE_BUNDLED_RUNTIME');

    // Active download guard rejects uninstalling
    const ml = new MapleModelDownloader(path.join(tmp, 'maple'));
    ml.state.active = true;
    assert.strictEqual(ml.uninstall().error, 'DOWNLOAD_IN_PROGRESS');

    const qq = new QwenQaModelDownloader(path.join(tmp, 'qwen'));
    qq.state.active = true;
    assert.strictEqual(qq.uninstall({ allowedRoot: tmp }).error, 'DOWNLOAD_IN_PROGRESS');

    // MediaService rejects traversal / dotfiles
    assert.strictEqual(mediaService.extractFilename('..'), '');
    assert.strictEqual(mediaService.extractFilename('.DS_Store'), '');
    assert.strictEqual(mediaService.extractFilename('/api/media/abc123.png'), 'abc123.png');
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }

  // Verify every backend delete route & shared hook exists
  for (const [file, pattern] of [
    ['server/ttf_service.js', /pathname === '\/maple\/runtime\/delete'/],
    ['server/ttf_service.js', /pathname === '\/maple\/download\/delete'/],
    ['server/ttf_service.js', /pathname === '\/qwen-qa\/download\/delete'/],
    ['server/asr_service.js', /pathname === '\/models\/delete'/],
    ['server/asr_service.js', /registerModelDeleteHook\('asr'/],
    ['server/subtitle_service.js', /pathname === '\/api\/subtitles\/models\/delete'/],
    ['server/translate_service.js', /pathname === '\/api\/translate\/delete'/],
    ['server/translate_service.js', /registerModelDeleteHook\('translate'/],
    ['server/tts_service.js', /pathname === '\/delete'/],
    ['server/ocr_service.js', /pathname === '\/delete'/],
    ['server/folder_index_service.js', /pathname === '\/model\/delete'/],
  ]) {
    const src = fs.readFileSync(path.join(ROOT, file), 'utf8');
    assert.match(src, pattern, `${file} missing ${pattern}`);
  }
  const ttfSrc = fs.readFileSync(path.join(ROOT, 'server/ttf_service.js'), 'utf8');
  assert.match(ttfSrc, /fs\.existsSync\(path\.join\(runtimeDir, 'bin', 'python3'\)\)/);
});

// 13. Storage overview, TTS orphan GC, draft-safe media GC, and reset/maxTokens consistency
await test('storage overview, TTS orphan GC, and reset consistency are properly wired', async () => {
  const { measureStaleStaging, sweepStaleStaging } = await import(pathToFileURL(path.join(ROOT, 'server/download_store.js')).href);

  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'simpleui-staging-'));
  try {
    const stale = path.join(tmp, '.incoming', 'old-key');
    fs.mkdirSync(stale, { recursive: true });
    fs.writeFileSync(path.join(stale, 'part.bin'), '12345');
    const m = measureStaleStaging(tmp, { maxAgeMs: 0 });
    assert.strictEqual(m.dirs, 1);
    assert.strictEqual(m.bytes, 5);
    assert.strictEqual(sweepStaleStaging(tmp, { maxAgeMs: 0 }), 1);
    assert.strictEqual(fs.existsSync(stale), false);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }

  const proxySrc = fs.readFileSync(path.join(ROOT, 'server/proxy.js'), 'utf8');
  assert.match(proxySrc, /\/api\/storage\//);
  assert.match(proxySrc, /ttsService\.setMessageIdProvider/);

  const sessionSrc = fs.readFileSync(path.join(ROOT, 'server/session_service.js'), 'utf8');
  assert.match(sessionSrc, /getAllMessageIds\(/);
  assert.match(sessionSrc, /inlineMediaRe/);

  const ttsSrc = fs.readFileSync(path.join(ROOT, 'server/tts_service.js'), 'utf8');
  assert.match(ttsSrc, /cleanupOrphanAudio\(/);
  assert.match(ttsSrc, /pathname === '\/audio\/gc'/);

  const mediaCleanupSrc = fs.readFileSync(path.join(ROOT, 'src/services/mediaCleanup.ts'), 'utf8');
  assert.doesNotMatch(mediaCleanupSrc, /deleteUnreferencedMedia/);
  assert.match(mediaCleanupSrc, /DEFAULT_MEDIA_GC_GRACE_SECONDS = 300/);

  const trSrc = fs.readFileSync(path.join(ROOT, 'src/components/settings/services/TranslateServiceCard.tsx'), 'utf8');
  const resetBlock = trSrc.slice(trSrc.indexOf('const handleReset ='), trSrc.indexOf('const handleDownload ='));
  assert.doesNotMatch(resetBlock, /onSave\?/);

  const storageSrc = fs.readFileSync(path.join(ROOT, 'src/services/storage.ts'), 'utf8');
  assert.match(storageSrc, /DEFAULT_QWEN_QA_CONFIG[\s\S]*?maxTokens:\s*8192/);
  assert.match(storageSrc, /mapleConfig\.maxTokens = Math\.floor\(settings\.maxContext \/ 2\)/);
  assert.match(storageSrc, /qwenQaConfig\.maxTokens = Math\.floor\(settings\.maxContext \/ 2\)/);
});

// 14. Settings modal fixed header, centralized accents, and Translate Detail Mode following Chat Model
await test('settings modal fixes close button overlap, centralizes accents, and Translate follows Chat Model', () => {
  const modalSrc = fs.readFileSync(path.join(ROOT, 'src/components/settings/UnifiedSettingsModal.tsx'), 'utf8');
  assert.doesNotMatch(modalSrc, /absolute top-4 right-4/);
  assert.match(modalSrc, /APP_NAV_ITEMS/);
  assert.match(modalSrc, /SERVICE_NAV_ITEMS/);

  const themeSrc = fs.readFileSync(path.join(ROOT, 'src/components/settings/theme.ts'), 'utf8');
  for (const sym of ['SERVICE_ACCENTS', 'SETTINGS_TAB_ACCENTS']) {
    assert.ok(themeSrc.includes(`export const ${sym}`), `theme.ts missing ${sym}`);
  }
  const sharedSrc = fs.readFileSync(path.join(ROOT, 'src/components/settings/services/shared.tsx'), 'utf8');
  for (const sym of ['ServiceCard', 'ServiceCardHeader', 'ServiceAssetRow', 'ServicePrimaryButton', 'ServiceFooterBar', 'ServiceAdvancedDrawer']) {
    assert.ok(sharedSrc.includes(`export const ${sym}`), `shared.tsx missing ${sym}`);
  }
  assert.ok(sharedSrc.includes("from '../theme'"), 'shared.tsx should re-export from ../theme');
  assert.doesNotMatch(sharedSrc.slice(sharedSrc.indexOf('export const IdleTimeoutSelector')), /focus:border-violet-500/);

  const translateJs = fs.readFileSync(path.join(ROOT, 'server/translate_service.js'), 'utf8');
  assert.match(translateJs, /resolveDetailTarget\(/);
  assert.match(translateJs, /DETAIL_DEEPSEEK_PARAMS/);
  assert.match(translateJs, /DETAIL_BASE_PARAMS/);
  assert.match(translateJs, /readSharedDeepSeek\(/);
  assert.doesNotMatch(translateJs, /detailProvider/);

  const translateCard = fs.readFileSync(path.join(ROOT, 'src/components/settings/services/TranslateServiceCard.tsx'), 'utf8');
  assert.doesNotMatch(translateCard, /detailProvider|clearOverride/);

  const folderJs = fs.readFileSync(path.join(ROOT, 'server/folder_index_service.js'), 'utf8');
  assert.match(folderJs, /pathname === '\/open-dir'/);

  const kbSrc = fs.readFileSync(path.join(ROOT, 'src/components/settings/services/KbServiceCard.tsx'), 'utf8');
  assert.doesNotMatch(kbSrc, /handleKbPathSave/);

  const i18nSrc = fs.readFileSync(path.join(ROOT, 'src/i18n/translations.ts'), 'utf8');
  assert.match(i18nSrc, /folderSearchWindowTitle: 'Folder Search'/);
  assert.match(i18nSrc, /wikiKnowledgeBase: 'Knowledge Base'/);
});

// 15. Shared model_protocol.js handles all 5 Chat Model wireModel + thinking fields consistently
await test('model_protocol.js resolves wire models and thinking protocol across all 5 Chat Models', async () => {
  const { resolveWireModel, applyThinkingProtocol, stripThinkTags } = await import(
    pathToFileURL(path.join(ROOT, 'server/model_protocol.js')).href
  );
  const fakeTtf = { qwenQaDirs: () => ({ modelDir: '/abs/path/models/qwen35-9b-mlx' }) };

  // Wire model mapping
  assert.strictEqual(resolveWireModel('qwen-qa', 'Qwen3.5-9B-MLX-4bit', fakeTtf), '/abs/path/models/qwen35-9b-mlx');
  assert.strictEqual(resolveWireModel('maple-mlx', 'anything', fakeTtf), 'default_model');
  assert.strictEqual(resolveWireModel('maple', 'anything', fakeTtf), 'default_model');
  assert.strictEqual(resolveWireModel('turbo-fieldfare', '', fakeTtf), 'gemma-4-26b-a4b-it');
  assert.strictEqual(resolveWireModel('watershed', '', fakeTtf), 'qwen4-35b-a3b-4bit');
  assert.strictEqual(resolveWireModel('deepseek', 'deepseek-v4-pro', fakeTtf), 'deepseek-v4-pro');

  // Thinking disabled protocol (Translate Detail Mode)
  const qwenOff = applyThinkingProtocol({}, 'qwen-qa', { enabled: false });
  assert.deepStrictEqual(qwenOff, { enable_thinking: false });

  const mapleOff = applyThinkingProtocol({}, 'maple-mlx', { enabled: false });
  assert.deepStrictEqual(mapleOff, {});

  const ttfOff = applyThinkingProtocol({}, 'turbo-fieldfare', { enabled: false });
  assert.deepStrictEqual(ttfOff, { chat_template_kwargs: { enable_thinking: false }, reasoning_effort: 'none' });

  const dsOff = applyThinkingProtocol({}, 'deepseek', { enabled: false });
  assert.deepStrictEqual(dsOff, { thinking: { type: 'disabled' } });

  // Thinking enabled protocol (Chat Mode)
  assert.deepStrictEqual(
    applyThinkingProtocol({}, 'watershed', { enabled: true, reasoningEffort: 'high' }),
    { chat_template_kwargs: { enable_thinking: true }, reasoning_effort: 'high' }
  );
  assert.deepStrictEqual(
    applyThinkingProtocol({}, 'deepseek', { enabled: true, reasoningEffort: 'max' }),
    { thinking: { type: 'enabled' }, reasoning_effort: 'max' }
  );

  // stripThinkTags handles closed and unclosed <think>
  assert.strictEqual(stripThinkTags('<think>hmm</think>你好'), '你好');
  assert.strictEqual(stripThinkTags('<think>truncated without close'), '');

  // Both session_service and translate_service import the shared protocol layer
  const sessionSrc = fs.readFileSync(path.join(ROOT, 'server/session_service.js'), 'utf8');
  const translateSrc = fs.readFileSync(path.join(ROOT, 'server/translate_service.js'), 'utf8');
  assert.match(sessionSrc, /from '\.\/model_protocol\.js'/);
  assert.match(translateSrc, /from '\.\/model_protocol\.js'/);
  assert.match(translateSrc, /resolveWireModel\(/);
  assert.match(translateSrc, /applyThinkingProtocol\(/);
});

// 16. Shared context_budget.js: isolated calibration, vision-aware image tokens, RAG truncation, and RAG planner fix
await test('context_budget.js enforces isolated calibration, vision-aware image tokens, and overflow guards', async () => {
  const {
    CALIBRATION_PROVIDERS,
    createDefaultCalibrationFactors,
    computePromptBudget,
    updateCalibrationFactor,
    applyCalibration,
    estimateTextTokens,
    estimateImageTokens,
    estimateHistoryTokens,
    selectActiveContextMessages,
    truncateTextToTokenBudget,
  } = await import(pathToFileURL(path.join(ROOT, 'server/context_budget.js')).href);

  // 5 isolated providers, no legacy local/custom/mference
  assert.deepStrictEqual(CALIBRATION_PROVIDERS, ['ttf', 'watershed', 'maple', 'qwen-qa', 'deepseek']);
  const factors = createDefaultCalibrationFactors();
  assert.strictEqual('local' in factors, false);
  assert.strictEqual('custom' in factors, false);

  // EMA calibration smoothing & clamping
  assert.strictEqual(updateCalibrationFactor(1.0, 200, 100), 1.5);
  assert.strictEqual(updateCalibrationFactor(1.5, 200, 100), 1.65);
  assert.strictEqual(updateCalibrationFactor(1.0, 99999, 10), 1.75); // clamped at 2.5 then alpha=0.5
  assert.strictEqual(applyCalibration(100, 'qwen-qa', { ttf: 2.0 }), 100); // zero cross-provider bleed

  // Prompt budget math (16K window, 8K reserved => 8K input budget)
  const b16 = computePromptBudget(16384, 8192);
  assert.strictEqual(b16.availablePromptBudget, 8192);
  assert.strictEqual(b16.reservedOutputTokens, 8192);
  assert.strictEqual(b16.triggerThreshold, Math.floor(8192 * 0.85));
  assert.strictEqual(b16.targetThreshold, Math.floor(8192 * 0.7));

  // Vision-aware image tokens: 0 on maple/watershed, >0 on ttf/qwen-qa/deepseek
  assert.strictEqual(estimateImageTokens(3, 'maple'), 0);
  assert.strictEqual(estimateImageTokens(3, 'watershed'), 0);
  assert.strictEqual(estimateImageTokens(2, 'ttf'), 1152);
  assert.strictEqual(estimateImageTokens(2, 'qwen-qa'), 1152);
  assert.strictEqual(estimateImageTokens(1, 'deepseek'), 1400);

  // qwen-qa uses Qwen BPE (lower than Gemma/ttf for Chinese)
  const zhSample = '这是一个用来测试不同模型中文分词器压缩率差异的长文本示例。'.repeat(10);
  assert.ok(estimateTextTokens(zhSample, 'qwen-qa') < estimateTextTokens(zhSample, 'ttf'));

  // Reasoning content never leaks into history tokens
  const withReasoning = estimateHistoryTokens([
    { role: 'user', content: 'hi' },
    { role: 'assistant', content: 'ok', reasoningContent: 'long thought '.repeat(200) },
  ], '', 'ttf');
  const withoutReasoning = estimateHistoryTokens([
    { role: 'user', content: 'hi' },
    { role: 'assistant', content: 'ok' },
  ], '', 'ttf');
  assert.strictEqual(withReasoning, withoutReasoning);

  // Sliding window always keeps latest message and prunes oldest pairs
  const msgs = [
    { role: 'user', content: 'a'.repeat(4000) },
    { role: 'assistant', content: 'b'.repeat(4000) },
    { role: 'user', content: 'c'.repeat(4000) },
    { role: 'assistant', content: 'd'.repeat(4000) },
    { role: 'user', content: 'latest question' },
  ];
  const kept = selectActiveContextMessages(msgs, { maxContext: 4096, maxTokens: 2048, provider: 'ttf' });
  assert.ok(kept.length >= 1);
  assert.strictEqual(kept[kept.length - 1].content, 'latest question');
  assert.ok(kept.length < msgs.length);

  // Truncation keeps text within token budget
  const longRag = Array.from({ length: 100 }, (_, i) => `第 ${i} 行百科内容用于测试截断逻辑`).join('\n');
  const clipped = truncateTextToTokenBudget(longRag, 120, 'qwen-qa');
  assert.ok(clipped.length > 0);
  assert.ok(estimateTextTokens(clipped, 'qwen-qa') <= 120);

  // Verify session_service wires clean calibration, RAG planner resolveWireModel, and ContextRing uses computePromptBudget
  const sessionSrc = fs.readFileSync(path.join(ROOT, 'server/session_service.js'), 'utf8');
  assert.match(sessionSrc, /isCleanCalibrationTurn/);
  assert.match(sessionSrc, /resolveWireModel\(settings\.apiProvider, settings\.modelId, ttfService\)/);
  assert.match(sessionSrc, /truncateTextToTokenBudget\(/);
  assert.doesNotMatch(sessionSrc, /model: settings\.model\b/);

  const ringSrc = fs.readFileSync(path.join(ROOT, 'src/components/ContextRing.tsx'), 'utf8');
  assert.match(ringSrc, /computePromptBudget\(/);
});

await test('17. Unified IdleUnloadController, SingleflightRunner, and Chat Model standby (1B/2A/3A/4A)', async () => {
  const { IdleUnloadController, SingleflightRunner } = await import(
    pathToFileURL(path.join(ROOT, 'server/idle_lifecycle.js')).href
  );

  // IdleUnloadController: timeout 0 never schedules
  let fired = 0;
  const zeroCtrl = new IdleUnloadController({
    name: 'TestZero',
    getTimeoutMin: () => 0,
    isRunning: () => true,
    onIdle: () => { fired += 1; },
  });
  zeroCtrl.touch();
  assert.strictEqual(zeroCtrl.timer, null);
  assert.strictEqual(fired, 0);

  // IdleUnloadController: beginRequest cancels timer; endRequest re-arms
  let running = true;
  let extInFlight = 0;
  let idleCount = 0;
  const ctrl = new IdleUnloadController({
    name: 'TestActive',
    getTimeoutMin: () => 0.001, // ~60ms
    isRunning: () => running,
    getExternalInFlight: () => extInFlight,
    onIdle: () => { idleCount += 1; },
  });
  ctrl.beginRequest();
  assert.strictEqual(ctrl.timer, null);
  await new Promise((r) => setTimeout(r, 90));
  assert.strictEqual(idleCount, 0);

  // External in-flight blocks idle fire even when timer elapses
  extInFlight = 1;
  ctrl.endRequest();
  await new Promise((r) => setTimeout(r, 90));
  assert.strictEqual(idleCount, 0);

  // Releasing external in-flight lets timer fire
  extInFlight = 0;
  ctrl.touch();
  await new Promise((r) => setTimeout(r, 110));
  assert.strictEqual(idleCount, 1);

  // Cancel prevents firing
  ctrl.touch();
  ctrl.cancel();
  await new Promise((r) => setTimeout(r, 90));
  assert.strictEqual(idleCount, 1);

  // SingleflightRunner deduplicates concurrent calls for the same key
  const sf = new SingleflightRunner();
  let calls = 0;
  const [r1, r2, r3] = await Promise.all([
    sf.run('maple-mlx', async () => { calls += 1; await new Promise((r) => setTimeout(r, 30)); return 'ok'; }),
    sf.run('maple-mlx', async () => { calls += 1; return 'dup'; }),
    sf.run('maple-mlx', async () => { calls += 1; return 'dup2'; }),
  ]);
  assert.strictEqual(calls, 1);
  assert.deepStrictEqual([r1, r2, r3], ['ok', 'ok', 'ok']);

  // Verify managed on-demand engine set & ttf_service standby contract
  const ttfSrc = fs.readFileSync(path.join(ROOT, 'server/ttf_service.js'), 'utf8');
  assert.match(ttfSrc, /MANAGED_ON_DEMAND_ENGINES = new Set\(\['maple-mlx', 'qwen-qa'\]\)/);
  assert.match(ttfSrc, /idleUnloadMin:\s*30/);
  assert.doesNotMatch(ttfSrc, /checkIdleAutoReset\(/);
  assert.match(ttfSrc, /async ensureRunning\(engine\)/);
  assert.match(ttfSrc, /ttfStatus = 'standby'/);
  assert.match(ttfSrc, /watershedStatus = 'standby'/);
  assert.match(ttfSrc, /mapleStatus = 'standby'/);
  assert.match(ttfSrc, /qwenQaStatus = 'standby'/);
  assert.match(ttfSrc, /本地模型启动不自动加载/);

  // Verify all 5 idle-managed services share IdleUnloadController
  for (const rel of [
    'server/embed_service.js',
    'server/asr_service.js',
    'server/ocr_service.js',
    'server/translate_service.js',
    'server/ttf_service.js',
  ]) {
    const src = fs.readFileSync(path.join(ROOT, rel), 'utf8');
    assert.match(src, /new IdleUnloadController\(/, `${rel} should use IdleUnloadController`);
  }

  // Verify embed_service kept its 3-minute default (4A)
  const embedSrc = fs.readFileSync(path.join(ROOT, 'server/embed_service.js'), 'utf8');
  assert.match(embedSrc, /IDLE_UNLOAD_MIN\s*=\s*3/);

  // Verify session_service and translate_service wake & protect local Chat Model requests
  const sessionSrc = fs.readFileSync(path.join(ROOT, 'server/session_service.js'), 'utf8');
  assert.match(sessionSrc, /ttfService\.ensureRunning\(localEngine\)/);
  assert.match(sessionSrc, /ttfService\.beginRequest\(localEngine\)/);
  assert.match(sessionSrc, /ttfService\.endRequest\(localEngine\)/);

  const translateSrc = fs.readFileSync(path.join(ROOT, 'server/translate_service.js'), 'utf8');
  assert.match(translateSrc, /ttfService\.ensureRunning\(engine\)/);
  assert.match(translateSrc, /ttfService\.beginRequest\(engine\)/);
  assert.match(translateSrc, /ttfService\.endRequest\(engine\)/);
  assert.doesNotMatch(translateSrc, /reapIdle\(/);

  // Verify frontend switch/reset/drawer wiring (1B/3A)
  const cardSrc = fs.readFileSync(path.join(ROOT, 'src/components/settings/services/ModelServiceCard.tsx'), 'utf8');
  assert.match(cardSrc, /isManagedOnDemand = targetEngine === 'maple-mlx' \|\| targetEngine === 'qwen-qa'/);
  assert.match(cardSrc, /chatModelSwitchedStandby/);
  assert.match(cardSrc, /maplePort: DEFAULT_PORTS\.maple, idleUnloadMin: 30/);
  assert.match(cardSrc, /qwenQaPort: DEFAULT_PORTS\['qwen-qa'\], idleUnloadMin: 30/);

  const drawerSrc = fs.readFileSync(path.join(ROOT, 'src/components/settings/services/ChatModelAdvancedDrawer.tsx'), 'utf8');
  assert.match(drawerSrc, /IdleTimeoutSelector/);
  assert.match(drawerSrc, /viewingProvider === 'maple' \|\| viewingProvider === 'qwen-qa'/);
});

await test('18. Knowledge Base file-only selection, standby/offline/online lifecycle, and UI visibility', async () => {
  const kiwixSrc = fs.readFileSync(path.join(ROOT, 'server/wiki/kiwix_process.js'), 'utf8');
  assert.doesNotMatch(kiwixSrc, /\/Volumes\/JustinSSD/);
  assert.match(kiwixSrc, /deriveStatus\(\)/);
  assert.match(kiwixSrc, /if \(!selected\) return 'standby';/);
  assert.match(kiwixSrc, /if \(!isValidZimFile\(selected\)\) return 'stopped';/);
  assert.doesNotMatch(kiwixSrc, /if \(!this\.enabled\)/);
  assert.match(kiwixSrc, /<language>/);

  const wikiSrc = fs.readFileSync(path.join(ROOT, 'server/wiki_service.js'), 'utf8');
  assert.match(wikiSrc, /data\.clear === true/);

  const proxySrc = fs.readFileSync(path.join(ROOT, 'server/proxy.js'), 'utf8');
  assert.match(proxySrc, /wikiService\.deriveStatus\(\)/);
  assert.doesNotMatch(proxySrc, /\/wiki-content\//);

  const sessionSrc = fs.readFileSync(path.join(ROOT, 'server/session_service.js'), 'utf8');
  assert.doesNotMatch(sessionSrc, /wikiService\.enabled/);

  const kbCardSrc = fs.readFileSync(path.join(ROOT, 'src/components/settings/services/KbServiceCard.tsx'), 'utf8');
  assert.doesNotMatch(kbCardSrc, /role="switch"/);
  assert.doesNotMatch(kbCardSrc, /handleToggleWikiService/);
  assert.doesNotMatch(kbCardSrc, /kbPathPlaceholder/);
  assert.match(kbCardSrc, /allowedExtensions: \['zim'\]/);
  assert.match(kbCardSrc, /clear: true/);

  const chatInputSrc = fs.readFileSync(path.join(ROOT, 'src/components/ChatInput.tsx'), 'utf8');
  assert.match(chatInputSrc, /\{wikiBtn\.visible && \(/);

  const spotlightSrc = fs.readFileSync(path.join(ROOT, 'src/components/SpotlightView.tsx'), 'utf8');
  assert.doesNotMatch(spotlightSrc, /isDeepSeek \? false : enableWikiSearch/);
  assert.match(spotlightSrc, /if \(!wikiBtn\.visible\) return null;/);
  assert.match(spotlightSrc, /\{wikiSearchButton\}/);

  const servicesPanelSrc = fs.readFileSync(path.join(ROOT, 'src/components/settings/ServicesPanel.tsx'), 'utf8');
  assert.match(servicesPanelSrc, /pollTimerRef\.current = setInterval\(\(\) => \{\s*WikiAPI\.getStatus\(\)/);
});

await test('19. End-to-end Wiki RAG pipeline: modelRef propagation, protocol layer, hyphen titles, case-insensitive suggest, catch return', async () => {
  const http = await import('http');
  const { wikiService } = await import(pathToFileURL(path.join(ROOT, 'server/wiki_service.js')).href);

  const capturedPayloads = [];
  const llmServer = http.createServer((req, res) => {
    let body = '';
    req.on('data', (c) => (body += c));
    req.on('end', () => {
      const payload = JSON.parse(body || '{}');
      capturedPayloads.push(payload);
      const userText = payload.messages?.find((m) => m.role === 'user')?.content || '';
      const reply = userText.includes('候选条目')
        ? '{"pick": "苹果公司"}'
        : userText.includes('小米集团')
        ? '{"target_articles": ["小米集团"]}'
        : userText.includes('GPT-4')
        ? '{"target_articles": ["GPT-4"]}'
        : '{"target_articles": ["苹果"]}';
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(
        JSON.stringify({
          choices: [{ message: { content: `<think>fast</think>${reply}` } }],
        })
      );
    });
  });

  const kiwixServer = http.createServer((req, res) => {
    const u = new URL(req.url, 'http://127.0.0.1');
    if (u.pathname === '/suggest') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify([{ kind: 'path', value: 'Python', path: 'Python' }]));
      return;
    }
    const title = decodeURIComponent(u.pathname.split('/').pop() || '');
    if (req.method === 'HEAD') {
      if (['小米集团', 'GPT-4', '苹果', '苹果公司'].includes(title)) {
        res.writeHead(200);
      } else {
        res.writeHead(404);
      }
      res.end();
      return;
    }
    if (title === '小米集团') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end('<html><head><title>小米集团 - 维基百科</title></head><body><div class="mw-parser-output"><p>2024年员工人数为43688名。</p></div></body></html>');
      return;
    }
    if (title === 'GPT-4') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end('<html><head><title>GPT-4 - Wikipedia</title></head><body><div class="mw-parser-output"><p>GPT-4 is a multimodal model.</p></div></body></html>');
      return;
    }
    if (title === '苹果') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end('<html><head><title>苹果 - 维基百科</title></head><body><script>{"wgCategories":["消歧义"]}</script><div class="mw-parser-output"><ul><li><a title="苹果公司" href="苹果公司">苹果公司</a>：美国科技公司</li></ul></div></body></html>');
      return;
    }
    if (title === '苹果公司') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end('<html><head><title>苹果公司 - 维基百科</title></head><body><div class="mw-parser-output"><p>苹果公司总部位于库比蒂诺。</p></div></body></html>');
      return;
    }
    res.writeHead(404);
    res.end();
  });

  await new Promise((r) => llmServer.listen(0, '127.0.0.1', r));
  await new Promise((r) => kiwixServer.listen(0, '127.0.0.1', r));
  const llmPort = llmServer.address().port;
  const kiwixPort = kiwixServer.address().port;

  const prevState = {
    port: wikiService.port,
    isOnline: wikiService.isOnline,
    contentId: wikiService.contentId,
    currentZimPath: wikiService.currentZimPath,
  };
  try {
    wikiService.port = kiwixPort;
    wikiService.isOnline = true;
    wikiService.contentId = 'test_zh_zim';
    wikiService.currentZimPath = ''; // skip disk exists check in mock

    const qwenRef = { provider: 'local', engine: 'qwen-qa', port: llmPort, model: '/mock/qwen' };

    // 1. Exact article hit (previously threw ReferenceError: modelRef is not defined!)
    const rag1 = await wikiService.getRagContext('小米集团有多少员工？', undefined, qwenRef);
    assert.strictEqual(rag1.needsWiki, true);
    assert.strictEqual(rag1.citations[0].title, '小米集团');
    assert.match(rag1.promptContext, /43688/);

    // Verify qwen-qa protocol used enable_thinking: false & stream: false & no TTF fields
    assert.strictEqual(capturedPayloads[0].stream, false);
    assert.strictEqual(capturedPayloads[0].enable_thinking, false);
    assert.strictEqual(capturedPayloads[0].chat_template_kwargs, undefined);
    assert.strictEqual(capturedPayloads[0].reasoning_effort, undefined);

    // 2. Hyphenated title preservation (GPT-4 must NOT become GPT)
    const rag2 = await wikiService.getRagContext('GPT-4 是什么？', undefined, qwenRef);
    assert.strictEqual(rag2.needsWiki, true);
    assert.strictEqual(rag2.citations[0].title, 'GPT-4');

    // 3. Disambiguation hit (previously also threw ReferenceError: modelRef is not defined!)
    const rag3 = await wikiService.getRagContext('苹果公司在哪？', undefined, qwenRef);
    assert.strictEqual(rag3.needsWiki, true);
    assert.strictEqual(rag3.citations[0].title, '苹果公司');
    assert.match(rag3.promptContext, /库比蒂诺/);

    // 4. Case-insensitive suggest filtering
    const suggests = await wikiService._suggestTitles(['python']);
    assert.strictEqual(suggests.length, 1);
    assert.strictEqual(suggests[0].title, 'Python');

    // 5. Verify session_service RAG catch returns early, passes history/sessionId, and saves ragContext
    const sessionSrc = fs.readFileSync(path.join(ROOT, 'server/session_service.js'), 'utf8');
    assert.match(
      sessionSrc,
      /this\.broadcast\('turn-finished', \{\s*sessionId,\s*messageId: assistantMessageId,\s*message: finalMsg,\s*\}\);\s*return;\s*\}\s*finally\s*\{\s*unsubscribeStage\(\);/
    );
    assert.match(sessionSrc, /historyMessages,\s*sessionId/);
    assert.match(sessionSrc, /ragContext: ragContextSent/);

    // 6. Verify 3A empty target_articles skips Kiwix lookup cleanly
    const plannerSrc = fs.readFileSync(path.join(ROOT, 'server/wiki/planner.js'), 'utf8');
    assert.match(plannerSrc, /MAIN_PLANNER_SYSTEM_EN/);
    assert.match(plannerSrc, /buildCompactHistory/);
    const wikiFacadeSrc = fs.readFileSync(path.join(ROOT, 'server/wiki_service.js'), 'utf8');
    assert.match(wikiFacadeSrc, /if \(targetArticles\.length === 0\)/);
    assert.match(wikiFacadeSrc, /skipped: true/);

    // 7. Verify 4B raw RAG button in StageLadder reuses onOpenRawText in MessageItem
    const ladderSrc = fs.readFileSync(path.join(ROOT, 'src/components/StageLadder.tsx'), 'utf8');
    assert.match(ladderSrc, /data-open-rag-raw="true"/);
    const msgSrc = fs.readFileSync(path.join(ROOT, 'src/components/MessageItem.tsx'), 'utf8');
    assert.match(msgSrc, /messageId: `\$\{message\.id\}-rag`/);
  } finally {
    wikiService.port = prevState.port;
    wikiService.isOnline = prevState.isOnline;
    wikiService.contentId = prevState.contentId;
    wikiService.currentZimPath = prevState.currentZimPath;
    await new Promise((r) => llmServer.close(r));
    await new Promise((r) => kiwixServer.close(r));
  }
});

// 20. Session recycle bin: soft delete, empty bypass, asset protection, restore order, manual delete/empty, and 30-day auto-purge
await test('20. Session recycle bin lifecycle, asset protection, and 30-day startup auto-purge', async () => {
  const { execFileSync } = await import('child_process');
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'simpleui-trash-test-'));
  try {
    const script = `
      import assert from 'assert';
      import fs from 'fs';
      import path from 'path';
      import { pathToFileURL } from 'url';

      const root = process.argv[1];
      const dataDir = process.env.SIMPLEUI_DATA_DIR;
      const now = Date.now();
      const DAY = 24 * 60 * 60 * 1000;

      // Seed sessions.json + sessions_trash.json (one expired 31d, one fresh 2d)
      fs.writeFileSync(path.join(dataDir, 'sessions.json'), JSON.stringify({
        version: 2,
        mainSessionId: 's-keep',
        sessions: [
          {
            id: 's-keep',
            title: 'Keep',
            createdAt: now - 5 * DAY,
            updatedAt: now - 1 * DAY,
            messages: [{ id: 'm-keep-1', role: 'user', content: 'hi', timestamp: now - 1 * DAY }],
          },
          {
            id: 's-del',
            title: 'To Trash',
            createdAt: now - 4 * DAY,
            updatedAt: now - 3 * DAY,
            messages: [
              { id: 'm-del-1', role: 'user', content: 'with pic', images: ['/api/media/abc123.png'], timestamp: now - 3 * DAY },
              { id: 'm-del-2', role: 'assistant', content: 'reply', timestamp: now - 3 * DAY + 100 },
            ],
          },
          {
            id: 's-empty',
            title: 'Empty',
            createdAt: now - 2 * DAY,
            updatedAt: now - 2 * DAY,
            messages: [],
          },
        ],
      }));

      fs.writeFileSync(path.join(dataDir, 'sessions_trash.json'), JSON.stringify({
        version: 1,
        items: [
          {
            id: 't-expired',
            title: 'Expired',
            createdAt: now - 40 * DAY,
            updatedAt: now - 40 * DAY,
            deletedAt: now - 31 * DAY,
            messages: [{ id: 'm-exp-1', role: 'user', content: 'old', timestamp: now - 40 * DAY }],
          },
          {
            id: 't-fresh',
            title: 'Fresh',
            createdAt: now - 10 * DAY,
            updatedAt: now - 10 * DAY,
            deletedAt: now - 2 * DAY,
            messages: [{ id: 'm-fresh-1', role: 'assistant', content: 'recent', timestamp: now - 10 * DAY }],
          },
        ],
      }));

      const { sessionService } = await import(pathToFileURL(path.join(root, 'server/session_service.js')).href);
      const { ttsService } = await import(pathToFileURL(path.join(root, 'server/tts_service.js')).href);

      // 1. Startup auto-purge removed t-expired and kept t-fresh
      let summary = sessionService.getTrashSummary();
      assert.strictEqual(summary.length, 1);
      assert.strictEqual(summary[0].id, 't-fresh');
      assert.ok(summary[0].remainingDays >= 27 && summary[0].remainingDays <= 29);

      // Pending TTS cleanup flushed on handler registration
      const purgedTts = [];
      sessionService.setTtsCleanupHandler((ids) => purgedTts.push(...ids));
      assert.deepStrictEqual(purgedTts, ['m-exp-1']);

      // 2. Empty session bypasses recycle bin
      sessionService.deleteSession('s-empty');
      assert.strictEqual(sessionService.getTrashSummary().length, 1);
      assert.ok(!sessionService.sessions.some((s) => s.id === 's-empty'));

      // 3. Non-empty session moves to trash and its media/message IDs stay protected
      sessionService.deleteSession('s-del');
      assert.ok(!sessionService.sessions.some((s) => s.id === 's-del'));
      summary = sessionService.getTrashSummary();
      assert.strictEqual(summary.length, 2);
      assert.strictEqual(summary[0].id, 's-del');
      assert.strictEqual(summary[0].imageCount, 1);
      assert.ok(sessionService.getReferencedMediaFilenames().has('abc123.png'));
      assert.ok(sessionService.getAllMessageIds().has('m-del-1'));
      assert.ok(sessionService.getAllMessageIds().has('m-del-2'));

      // 4. Restore puts s-del back in chronological order (after s-keep) and removes from trash
      const restored = sessionService.restoreTrashSession('s-del');
      assert.strictEqual(restored.ok, true);
      assert.deepStrictEqual(sessionService.sessions.map((s) => s.id), ['s-keep', 's-del']);
      assert.strictEqual(sessionService.getTrashSummary().length, 1);

      // 5. Delete again then permanently delete -> releases message IDs and triggers TTS cleanup
      sessionService.deleteSession('s-del');
      purgedTts.length = 0;
      const perm = sessionService.permanentlyDeleteTrashItem('s-del');
      assert.strictEqual(perm.ok, true);
      assert.ok(!sessionService.getReferencedMediaFilenames().has('abc123.png'));
      assert.ok(!sessionService.getAllMessageIds().has('m-del-2'));
      assert.deepStrictEqual(purgedTts.sort(), ['m-del-1', 'm-del-2']);

      // 6. Empty trash removes remaining item and triggers TTS cleanup
      purgedTts.length = 0;
      const emptied = sessionService.emptyTrash();
      assert.strictEqual(emptied.ok, true);
      assert.strictEqual(emptied.deletedCount, 1);
      assert.strictEqual(sessionService.getTrashSummary().length, 0);
      assert.deepStrictEqual(purgedTts, ['m-fresh-1']);
      assert.strictEqual(typeof ttsService.deleteAudioForMessageIds, 'function');

      // Ensure heartbeat timer does not hang the subprocess
      clearInterval(sessionService.heartbeatTimer);
    `;

    execFileSync(process.execPath, ['--input-type=module', '-e', script, ROOT], {
      env: { ...process.env, SIMPLEUI_DATA_DIR: tmpDir },
      stdio: 'pipe',
    });

    const storageSrc = fs.readFileSync(path.join(ROOT, 'server/storage_service.js'), 'utf8');
    assert.match(storageSrc, /trash:\s*trashStats/);
    const panelSrc = fs.readFileSync(path.join(ROOT, 'src/components/settings/AppSettingsPanel.tsx'), 'utf8');
    assert.match(panelSrc, /storageTrashTitle/);
    assert.match(panelSrc, /handleEmptyTrash/);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

// 21. Watershed (Qwen4-35B-A3B) external managed engine wiring, protocol, budget, vision=false, and auth key
await test('21. Watershed external engine wiring, protocol, vision guard, and optimal defaults', async () => {
  const { ALL_ENGINES, ENGINE_METADATA, DEFAULT_MODEL_CONFIG, PROVIDER_TO_ENGINE } = await import(
    pathToFileURL(path.join(ROOT, 'server/ttf_service.js')).href
  );
  assert.ok(ALL_ENGINES.includes('watershed'));
  assert.strictEqual(PROVIDER_TO_ENGINE.watershed, 'watershed');
  assert.strictEqual(ENGINE_METADATA.watershed.defaultPort, 1245);
  assert.strictEqual(DEFAULT_MODEL_CONFIG.watershedMaxContext, 16384);
  assert.strictEqual(DEFAULT_MODEL_CONFIG.watershedExpertPoolMB, 6144);
  assert.strictEqual(DEFAULT_MODEL_CONFIG.watershedKeepWarm, true);
  assert.strictEqual(DEFAULT_MODEL_CONFIG.watershedKvHalf, true);
  assert.ok(!ALL_ENGINES.includes('mference'));
  assert.strictEqual(DEFAULT_MODEL_CONFIG.engine, 'qwen-qa');
  assert.ok(fs.existsSync(path.join(ROOT, 'server/watershed_server.sh')));
  assert.match(fs.readFileSync(path.join(ROOT, 'server/watershed_server.sh'), 'utf8'), /Q4G_POOL_NOCACHE/);
  assert.ok(!fs.existsSync(path.join(ROOT, 'server/mference_server.sh')));

  const { resolveWireModel, applyThinkingProtocol } = await import(
    pathToFileURL(path.join(ROOT, 'server/model_protocol.js')).href
  );
  assert.strictEqual(resolveWireModel('watershed'), 'qwen4-35b-a3b-4bit');
  const offPayload = applyThinkingProtocol({}, 'watershed', { enabled: false });
  assert.deepStrictEqual(offPayload.chat_template_kwargs, { enable_thinking: false });
  assert.strictEqual(offPayload.reasoning_effort, 'none');
  const onMedPayload = applyThinkingProtocol({}, 'watershed', { enabled: true, reasoningEffort: 'medium' });
  assert.deepStrictEqual(onMedPayload.chat_template_kwargs, { enable_thinking: true });
  assert.strictEqual(onMedPayload.reasoning_effort, 'high');

  const { CALIBRATION_PROVIDERS, supportsVisionForProvider } = await import(
    pathToFileURL(path.join(ROOT, 'server/context_budget.js')).href
  );
  assert.ok(CALIBRATION_PROVIDERS.includes('watershed'));
  assert.strictEqual(supportsVisionForProvider('watershed'), false);

  const storageSrc = fs.readFileSync(path.join(ROOT, 'src/services/storage.ts'), 'utf8');
  assert.match(storageSrc, /DEFAULT_WATERSHED_CONFIG/);
  assert.match(storageSrc, /apiProvider: 'qwen-qa'/);
  assert.match(storageSrc, /temperature: 0\.7/);
  assert.match(storageSrc, /topP: 0\.8/);

  const svcStateSrc = fs.readFileSync(path.join(ROOT, 'src/utils/serviceState.ts'), 'utf8');
  assert.match(svcStateSrc, /if \(state === 'standby'\) return t\('statusStandby'\)/);
});

// 22. Shared IndexTranslateRuntime (single process, -np 2 dual slots, ref-counted leases)
await test('22. Shared IndexTranslateRuntime lease lifecycle, singleflight, cancel race, and dual-slot wiring', async () => {
  const {
    IndexTranslateRuntime,
    INDEX_TRANSLATE_PORT,
    INDEX_TRANSLATE_SLOTS,
    INDEX_TRANSLATE_CTX_SIZE,
    INDEX_TRANSLATE_SLOT,
  } = await import(pathToFileURL(path.join(ROOT, 'server/index_translate_runtime.js')).href);

  assert.strictEqual(INDEX_TRANSLATE_PORT, 1249);
  assert.strictEqual(INDEX_TRANSLATE_SLOTS, 2);
  assert.strictEqual(INDEX_TRANSLATE_CTX_SIZE, 5120);
  assert.deepStrictEqual(INDEX_TRANSLATE_SLOT, { subtitles: 0, quick: 1 });

  let spawns = 0;
  let kills = 0;
  let alive = false;
  let spawnedArgs = null;
  let healthChecksBeforeReady = 0;
  const procs = [];

  const rt = new IndexTranslateRuntime({
    port: 12499,
    enableWatchdog: false,
    skipSystemCleanup: true,
    pollIntervalMs: 5,
    maxPollAttempts: 20,
    resolveRuntime: () => ({ ready: true, binPath: '/fake/llama-server', libDir: '/fake/lib' }),
    spawnImpl: (_bin, args) => {
      spawns += 1;
      spawnedArgs = args;
      healthChecksBeforeReady = 0;
      const listeners = {};
      const proc = {
        pid: 9000 + spawns,
        killed: false,
        exitCode: null,
        stdout: { on: () => {} },
        stderr: { on: () => {} },
        on: (ev, cb) => { listeners[ev] = cb; },
        kill: () => {
          kills += 1;
          proc.killed = true;
          proc.exitCode = 137;
          alive = false;
          listeners.exit?.();
        },
      };
      procs.push(proc);
      return proc;
    },
    checkHealthImpl: async () => {
      if (alive) return true;
      if (spawns > 0 && procs[procs.length - 1] && !procs[procs.length - 1].killed) {
        healthChecksBeforeReady += 1;
        if (healthChecksBeforeReady >= 2) {
          alive = true;
          return true;
        }
      }
      return false;
    },
  });

  // Verify -np 2 -c 5120 args
  const args = rt.buildArgs('/fake/model.gguf');
  assert.ok(args.includes('-np') && args[args.indexOf('-np') + 1] === '2');
  assert.ok(args.includes('-c') && args[args.indexOf('-c') + 1] === '5120');

  // 1. Concurrent acquire -> single spawn, both succeed
  const [r1, r2] = await Promise.all([rt.acquire('subtitles'), rt.acquire('quick')]);
  assert.strictEqual(r1, true);
  assert.strictEqual(r2, true);
  assert.strictEqual(spawns, 1);
  assert.strictEqual(kills, 0);
  assert.strictEqual(rt.leaseCount(), 2);
  assert.deepStrictEqual(spawnedArgs.slice(spawnedArgs.indexOf('-np'), spawnedArgs.indexOf('-np') + 4), ['-np', '2', '-c', '5120']);

  // 2. Release one -> stays alive for the other
  const stoppedAfterFirst = rt.release('subtitles');
  assert.strictEqual(stoppedAfterFirst, false);
  assert.strictEqual(kills, 0);
  assert.strictEqual(rt.hasLease('quick'), true);

  // 3. Release last -> kills immediately
  const stoppedAfterSecond = rt.release('quick');
  assert.strictEqual(stoppedAfterSecond, true);
  assert.strictEqual(kills, 1);
  assert.strictEqual(rt.leaseCount(), 0);

  // 4. Cancel mid-startup + immediate new acquire by another owner -> clean respawn, no false failure
  const pCancel = rt.acquire('subtitles');
  const stoppedMidFlight = rt.release('subtitles');
  assert.strictEqual(stoppedMidFlight, true);
  const pQuick = rt.acquire('quick');
  const [rc, rq] = await Promise.all([pCancel, pQuick]);
  assert.strictEqual(rc, false);
  assert.strictEqual(rq, true);
  assert.strictEqual(rt.hasLease('quick'), true);
  assert.strictEqual(rt.hasLease('subtitles'), false);

  // 5. forceStop clears all leases and kills immediately
  rt.forceStop();
  assert.strictEqual(rt.leaseCount(), 0);
  assert.strictEqual(alive, false);

  // 6. Verify wiring across subtitle_service, translate_service, proxy, and translation.js
  const subSrc = fs.readFileSync(path.join(ROOT, 'server/subtitle_service.js'), 'utf8');
  const transSrc = fs.readFileSync(path.join(ROOT, 'server/translate_service.js'), 'utf8');
  const proxySrc = fs.readFileSync(path.join(ROOT, 'server/proxy.js'), 'utf8');
  const engSrc = fs.readFileSync(path.join(ROOT, 'server/subtitles/translation.js'), 'utf8');
  assert.match(subSrc, /indexTranslateRuntime\.acquire\('subtitles'\)/);
  assert.match(subSrc, /indexTranslateRuntime\.release\('subtitles'\)/);
  assert.doesNotMatch(subSrc, /pkill -f "llama-server\.\*--port 1249"/);
  assert.match(transSrc, /indexTranslateRuntime\.acquire\('quick'\)/);
  assert.match(transSrc, /indexTranslateRuntime\.release\('quick'\)/);
  assert.match(transSrc, /indexTranslateRuntime\.forceStop\(\)/);
  assert.doesNotMatch(transSrc, /const QUICK_PORT = 1248/);
  assert.match(proxySrc, /indexTranslateRuntime\.init\(\)/);
  assert.match(proxySrc, /MANAGED_SERVICES[\s\S]*indexTranslateRuntime/);
  assert.match(engSrc, /payload\.id_slot = slotId/);
});

console.log(`\n🎉 All ${passed} backend core regression tests passed!`);
