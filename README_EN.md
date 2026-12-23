# SimpleUI

<p align="center">
  <a href="README.md">简体中文</a> · <a href="README_EN.md"><b>English</b></a>
</p>

<p align="center">
  <strong>Your Offline AI Studio for macOS</strong><br>
  Multi-model integration · Offline Wiki RAG · Scientific Computing &amp; Markdown · Real-time bilingual subtitles · Native floating panels
</p>

<p align="center">
  React 19 · TypeScript · Vite · Tailwind CSS · KaTeX · Pyodide · Swift / WebKit · Apple Silicon
</p>

SimpleUI is designed as an **offline AI Studio** on Apple Silicon Macs — shipping two app-managed local engines (**Qwen3.5 9B** and **Maple 20B-A1B**), supporting external SSD engines via [Watershed](https://github.com/mpesce/watershed-next) (Qwen4 35B-A3B) and [TurboFieldfare](https://github.com/drumih/turbo-fieldfare) (Gemma 4 26B-A4B), and managing the [DeepSeek official API](https://api-docs.deepseek.com/) on equal footing as a unified five-source Chat Model.

---

## Screenshots

<p align="center">
  <img src="docs/assets/main-en.png" alt="SimpleUI main window (English dark theme)" width="920" />
</p>

<p align="center">
  <sub>Main window (English dark): fixed model pill · KaTeX equations · Word-ready tables · Mermaid diagrams · Pyodide Python sandbox · throughput metrics (Chinese light theme in <a href="README.md">README.md</a>)</sub>
</p>

<table>
  <tr>
    <td width="50%" align="center">
      <img src="docs/assets/main-cn.png" alt="SimpleUI main window with Mermaid and Python" width="100%" /><br>
      <sub><b>Rich Scientific Output (Chinese light)</b><br>KaTeX · Word-ready tables · Mermaid · Pyodide Python</sub>
    </td>
    <td width="50%" align="center">
      <img src="docs/assets/wiki-rag-cn.png" alt="Offline Wiki RAG and multi-tab side panel" width="100%" /><br>
      <sub><b>Offline Wiki RAG + Multi-tab Side Panel</b><br>Retrieval stage ladder · Raw context viewer · Native article page</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" align="center">
      <img src="docs/assets/spotlight-cn.png" alt="Spotlight floating quick-ask panel" width="100%" /><br>
      <sub><b>Native Spotlight Floating Panel</b><br>Global summon · Offline math &amp; Wiki citations · Dark glass</sub>
    </td>
    <td width="50%" align="center">
      <img src="docs/assets/markdown-editor-cn.png" alt="Standalone Markdown editor window" width="100%" /><br>
      <sub><b>Standalone Markdown Editor</b><br>Edit / Split / Read modes · Shared renderer with chat</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" align="center">
      <img src="docs/assets/settings-models-cn.png" alt="Unified five-source Chat Model settings" width="100%" /><br>
      <sub><b>Unified Five-Source Chat Model Settings</b><br>Internal / External / Cloud · GitHub setup guide &amp; 3-step checklist</sub>
    </td>
    <td width="50%" align="center">
      <img src="docs/assets/settings-kb-cn.png" alt="Knowledge Base settings with Kiwix guide" width="100%" /><br>
      <sub><b>Offline Knowledge Base Settings (ZIM)</b><br>Official Kiwix catalog link · Language &amp; maxi/nopic/mini guide</sub>
    </td>
  </tr>
</table>

---

## Highlights

- **Local-first**: inference, knowledge retrieval, speech recognition, speech synthesis, OCR, subtitles, and translation all run on-device — no need to install or configure Python yourself, no vector database, and no cloud API.
- **Model integration services**: unified management for **Chat Model** (default Qwen3.5 9B; internal Qwen3.5 9B / Maple 20B-A1B, external Watershed Qwen4 35B-A3B / TurboFieldfare Gemma 4 26B-A4B, and cloud DeepSeek API on equal footing), dual-engine speech input (Qwen3-ASR / Confucius4-R2T2), Qwen3-TTS speech synthesis, PaddleOCR-VL visual OCR, R2T2 streaming captions, Index-Translate standalone on-device translation, and CoreML segmentation models; unified 4-state status indicators (online green / standby sky-blue / starting amber / offline red), centralized collision-free per-page palette (`src/components/settings/theme.ts`), concurrent speed-tested resumable downloads, one-click model uninstall, shared `IdleUnloadController` standby & idle auto-unload, plus storage overview and orphan cleanup.
- **Visual OCR (Screen Capture to Markdown)**: Global hotkey `⌘⇧2` captures any screen region and uses on-device PaddleOCR-VL to extract structured Markdown (paragraphs, headings, tables, LaTeX formulas) directly into the clipboard; runs strictly on demand and unloads on idle timeout to reclaim VRAM.
- **First-class DeepSeek API integration**: managed alongside local engines under the unified Chat Model service, lighting up green once connectivity is verified, cooperating directly with Offline Wiki RAG and Quick Translate Detail mode, with cache-friendly context trimming.
- **Offline Wiki RAG**: Kiwix ZIM + multi-channel retrieval + direct raw-text injection; no summarization, no rewriting, no mechanical truncation, with clickable citations; pure `.zim` file picker (unselected → `standby`, valid → online, missing → offline); works with both DeepSeek and local models across main and Spotlight windows.
- **Browser-style multi-tab side panel**: unified right-side drawer supporting offline wiki search, article reading, raw Markdown source inspection, and a native image viewer; supports concurrent tabs, draggable split-pane with a live size HUD, and Spotlight single-page layer passthrough.
- **Virtualized turn window & Turn Rail**: measured virtual window rendering (native mounting for ≤20 turns, dynamic budget for long chats) eliminating scroll lag; sidebar Turn Rail with hover preview and one-click jump navigation.
- **Real-time bilingual subtitles**: SOTA SaT sentence segmentation, R2T2 streaming ASR, and Index-Translate sentence translation; source text streams live while translations are appended per sentence.
- **Strong frontend & scientific computing**: Markdown / KaTeX / Mermaid, one-click code-block collapse/copy; built-in **Pyodide Python scientific computing sandbox** running client-side with zero local environment setup, two independent collapsible layers for source and execution output; formulas copyable as native Word/WPS equations, and tables retain formatting when pasted into Word; HTML blocks preview inline inside a strict sandbox, with open-in-browser and download of the original file.
- **Standalone windows**: **Folder Quick Search** (local semantic / image-text retrieval; model loads on open and unloads on close) and a **Markdown Editor** (edit / split / read, reads and writes real `.md` files, previews with the *same* renderer component the chat uses; its toolbar shares the title-bar row with the window controls and collapses to icons-only on narrow widths).
- **Native macOS**: main window, Spotlight panel, quick translate, subtitle overlay, folder search, Markdown editor, full-screen OCR capture, and voice capsule; one shared resize overlay and animated zoom across three identically-styled windows; Chinese/English UI with light/dark themes.

---

## Architecture

```text
React frontend / Swift native windows
        │
        ▼
Node.js proxy (127.0.0.1:31235)
        │
        ├── Chat Model service (Qwen3.5 9B :1243 / Maple 20B-A1B :1242 / Watershed :1245 / TTF :1235 / DeepSeek API)
        ├── Offline Wiki RAG (Kiwix :31236 + local .zim file)
        ├── Speech input (Qwen3-ASR-0.6B MLX / R2T2 audio.cpp · :1236 · on-demand)
        ├── Voice synthesis (Qwen3-TTS 1.7B · MLX :1237 · loads per run)
        ├── Visual OCR (PaddleOCR-VL 1.6 · MLX :1238 · on-demand)
        ├── Real-time bilingual subtitles
        │     ├── R2T2 Q8_0 streaming ASR (:1250 · Metal)
        │     ├── SaT-3L-sm CoreML segmentation (ANE / CPU)
        │     └── Index-Translate-2B Q4_K_M (:1249 · shared slot 0 · Metal)
        └── Quick Translate (separate native floating panel · :1249 shared slot 1 / cloud DeepSeek)
```

| Service | Default port | Role |
| :--- | :--- | :--- |
| Node proxy `proxy.js` | `31235` | Static hosting, SSE passthrough, dynamic routing, managed-service APIs and process watchdog |
| Kiwix offline encyclopedia | `31236` | Local ZIM articles, title suggestions, full-text search |
| Speech input (dual engine) | `1236` | Local dictation via long-press right ⌘; default Qwen3-ASR-0.6B (MLX, full-clip), switchable to R2T2 (audio.cpp streaming); on-demand |
| Qwen3-TTS voice synthesis | `1237` | On-device speech synthesis for reading aloud (per-paragraph synthesis joined into one file; loads on every run) |
| PaddleOCR-VL visual OCR | `1238` | `⌘⇧2` screen region capture to Markdown clipboard (on-demand, unloads on idle) |
| R2T2 subtitle ASR | `1250` | Append-only streaming recognition with native punctuation (subtitle pipeline stage 1) |
| Index-Translate shared engine | `1249` | Single dual-slot process (`-np 2 -c 5120`) serving Live Subtitles (slot 0) and Quick Translate (slot 1); ref-counted leases save ~1.3 GB unified memory and unload once all leases release |
| Folder search (EmbeddingGemma-2) | `—` (in proxy process) | Standalone window for local semantic / image-text retrieval; model downloaded manually, loads on open and unloads on close (3 min idle unload) |
| Chat Model | `1243` / `1242` / `1245` / `1235` / cloud | Default Qwen3.5 9B; internal (Qwen3.5 9B / Maple 20B-A1B), external (Watershed Qwen4 35B-A3B / TurboFieldfare Gemma 4 26B-A4B), and cloud DeepSeek API; local engines start in `standby` without auto-loading or silent cross-engine fallback; Maple & Qwen3.5 9B support on-demand wake and idle auto-unload (default 30 min) |
| Maple MLX runtime | `—` | Dedicated Python venv (~376 MB), bundled with the app |
| Qwen3.5 9B runtime | `—` | Bundled TTS/OCR Python (mlx-vlm 0.7.9, ~804 MB), shared with Voice Synthesis / OCR; supports image input |
| DeepSeek API | Cloud | Official API: chat, reasoning, Wiki RAG planning, and Quick Translate Detail mode |

> Base-model repositories and weights are not distributed with this project; users provide them. Speech input, TTS, OCR, subtitle, and Quick Translate models can all be downloaded with one-click concurrent speed testing and resumable transfers under the in-app Service Manager. Identical resources are reused automatically instead of downloading twice: R2T2 and Index-Translate weights are shared between subtitles, speech input and Quick Translate, and Qwen3.5 9B shares its runtime (mlx-vlm) with Voice Synthesis / OCR. The two speech-input engines still download independently.

---

## Offline Wiki RAG

SimpleUI builds an end-to-end offline knowledge base on a local Kiwix ZIM. The core principle:

> **The body injected into the model is raw article text, not a model-written summary; it is not rewritten or truncated.**

```text
Query
  → Language-aware strategy from ZIM XML (OpenCC normalization for Chinese; original language preserved for English/others)
  → Active Chat Model plans 0–2 article titles (with recent 2–3 turns for coreference; pure chat/code returns [] to skip lookup)
  → Multi-channel recall (exact probe / case-insensitive suggest / disambiguation sense pick / full-text fallback)
  → Namespace filtering + canonical-path deduplication
  → Fetch article HTML, parse the DOM
  → Direct raw-text injection (infobox / lead / paragraphs / lists / tables / formulas)
  → Answer generation + citation chips + raw injected RAG context viewer
```

- Article titles are planned by the active Chat Model via the shared protocol layer `server/model_protocol.js`; supports multi-turn coreference resolution and skips Kiwix lookup when `target_articles` is empty.
- Long articles use section routing (`>3500` CJK chars / `>8000` Latin chars) while keeping the full lead; body text is never mechanically truncated.
- Automatically reads `<language>` and `contentId` from Kiwix Catalog XML to adapt planning prompts, image URLs, and external links for both Chinese and English ZIMs.
- Formulas are preserved as LaTeX; tables are preserved as pipe tables/structured data; images and captions are restored in the right-side multi-tab panel.
- **Unified article page & raw RAG view**: clicking citation chips and manual search open the exact same clean `WikiArticlePage`. The final RAG text actually injected into the model is stored in `message.ragContext` and can be inspected via the button beside the `Knowledge retrieval` summary (reusing `RawTextPage` in the side panel or Spotlight overlay).
- `citations` stores only `{ title, url }`; `kiwix-serve` startup uses a singleflight lock and exponential backoff (`5s → 60s`).
- A local `.zim` file is required; the Kiwix runtime is bundled. Select a `.zim` file directly under Settings → Knowledge Base (**no manual toggle or path input box**): unselected stays sky-blue `standby` with a built-in guide to [library.kiwix.org](https://library.kiwix.org) (noting optimization for Chinese all-variants & English US/UK Wikipedia ZIMs plus `maxi` / `nopic` / `mini` edition tips); selecting a valid file starts `kiwix-serve`, displays a language badge (`ZH` / `EN`) read directly from embedded ZIM Catalog XML metadata, and shows the Knowledge Base toggle in both main and Spotlight composers; a missing file turns red offline and hides the toggle.
- **Both main and Spotlight windows support Offline Wiki RAG with DeepSeek and local models alike.**

### Why Chinese retrieval is accurate

1. **Chinese-first normalization**: OpenCC normalizes Traditional/Simplified forms and HK/TW vocabulary before expanding glyph variants, so a Chinese ZIM is not missed because it stores “鼠標” instead of “鼠标”.
2. **Model planning + multi-channel recall**: the primary model only plans 1–2 canonical titles; exact probes, title suggestions, disambiguation pages, and full-text search converge by reliability, with full-text search used only when necessary.
3. **Model-driven disambiguation**: when an exact hit is a disambiguation page, the primary model picks a sense from the candidate list instead of relying on hardcoded entity-type scores.
4. **Direct raw-text injection**: the DOM parser injects infoboxes, the full lead, paragraphs, lists, tables, and LaTeX formulas — no model summary, no mechanical truncation; answers can quote the source directly.
5. **Reviewable citations**: citation chips point to article titles; clicking them opens a dedicated tab in the side panel with source text highlighting for verification.

---

## Model Integration Services

### Chat Model

- **Unified five-source management**: "Settings → Chat Model" merges the former Chat Mode and Base Mode into two stacked horizontal sections — **Local Models** (`Qwen3.5 9B`, `Maple 20B-A1B`, `Qwen4 35B-A3B`, `Gemma 4 26B-A4B`) and **Cloud API** (`DeepSeek`) — with uniform bilingual `modality · provider` subtitles (explicitly tagging external engines, with always-visible GitHub links, a 3-step repo/binary/weights checklist, and directory path hints). **Qwen3.5 9B** (`:1243`) is the default; all four local engines (including external **Watershed** `:1245` and **TurboFieldfare** `:1235`) are pairwise exclusive, release VRAM automatically on switch, and perform **no silent cross-engine fallback** (missing weights, unmounted external dirs, or missing API keys surface clear bilingual errors).
- **Minimal consistent layout & fixed header**: the main form exposes only Context Window, Temperature, and System Prompt; ports, directories, reasoning effort, Base URL, custom model ID, and logs live in a collapsed-by-default Advanced Options drawer. Clicking a tab only previews/edits; clicking confirm switches the active model. The main chat header replaces the old dropdown with a single clickable model-name + status-dot button (matching Settings card titles and jumping straight to Settings → Chat Model), removing `/v1/models` auto-overwrites and isolating each local engine's fixed `modelId`.
- **Standby on launch & idle auto-unload**: local engines never auto-load on launch and show `standby` (sky-blue dot) when assets are ready, waking transparently on the first message or Translate Detail request via `ensureRunning()` (`SingleflightRunner`). App-managed **Maple MLX** and **Qwen3.5 9B** also auto-unload after idle timeout (default **30 minutes**, configurable in Advanced Options).
- **Shared protocol layer & isolated context budgeting**:
  - `server/model_protocol.js` unifies wire model resolution and thinking toggles across all five Chat Models (compatible with `mlx-vlm`, `mlx-lm`, Watershed, TTF, and DeepSeek; shared by chat and Translate Detail mode).
  - `server/context_budget.js` provides per-provider EMA token calibration, vision-aware image token accounting, sliding-window pruning, RAG truncation, and single-turn overflow guards.
- **Watershed (external Qwen4 35B-A3B)**: runs both the runtime and quantized weights from an external SSD (default port `1245`, 16K context, tuned with `Q4G_POOL_NOCACHE=1` and `--keep-warm --kv-half --expert-pool-mb 6144`), generates and persists a local `0600` bearer API key, operates as text-only, and ships official non-thinking sampling defaults.
- **Maple MLX & Qwen3.5 9B**: Maple Preview 20B-A1B (~5.31 GB) and Qwen3.5 9B (~5.95 GB, with vision tower via `mlx-vlm`) support one-click download and uninstall inside Settings; runtimes are bundled with no path picker.
- **DeepSeek official API**: first-class provider with connectivity verification (green dot when online) and batch context trimming for prompt-cache hits. Max completion tokens are always 50% of the context window.
- Maple's Flash head defaults to **off**: enabling it on the released 2-bit weights causes token-level corruption. Correctness over speed.
- **Quick Translate Detail mode & centralized settings palette**: the Detail Mode row reflects the active Chat Model's real 4-state status (including DeepSeek API). All 10 settings pages share a single collision-free palette in `src/components/settings/theme.ts` (`slate` for General/Storage, `blue` Chat Model, `emerald` Knowledge Base, `violet` Speech Input, `rose` Voice Synthesis, `cyan` Live Subtitles, `indigo` Quick Translate, `purple` Visual OCR, `amber` Folder Search); progress bars and ready badges follow the page accent, keeping only semantic status dots and success/error text global.
- The menu bar displays unified 4-state dots (online green / standby sky-blue / starting amber / offline red); clicking any service jumps straight to its settings tab.

### Global Voice Input

- Two switchable engines (pick one at the top of "Service Manager → Speech Input"; switching restarts the process):
  - **Qwen3-ASR-0.6B-8bit (default, MLX / mlx-audio)**: ~964 MB, noticeably better on Chinese-English code-switching and proper nouns (in our test the same sentence no longer turns "帮我" into "Help me"), RTF ~0.04 warm; **full-clip, non-streaming** — the transcript appears once you release the key.
  - **Confucius4-R2T2 Q8_0 (audio.cpp · Metal, ~2.31 GB)**: shares the exact same static GGUF weights with the live bilingual subtitle pipeline, and streams word by word while you speak.
- Usage: hold the right `⌘` key, speak, release; the transcript is inserted automatically at the current cursor position in any foreground application; in other apps it pastes seamlessly via the clipboard.
- Architecture: strictly on-demand (default port `1236`), remains on standby when inactive, and automatically unloads the process after an idle timeout (default 30 minutes) to free unified memory/VRAM; fully offline. The Qwen3 engine reuses the bundled Python + mlx-audio runtime from TTS/OCR, adding no new dependencies.
- Independent language settings: R2T2 keeps its own `language`, Qwen3 has its own `qwen3Language` (default `Auto` = Chinese-English mixed, Chinese-based, English terms kept verbatim); switching engines never overwrites the other. When a model is missing the service reports incomplete and points at the download, exactly like TTS / OCR / Subtitles.
- First use requires Microphone, Accessibility, and Input Monitoring permissions (easily view permission status and jump directly to macOS System Settings via "Service Manager → Speech Input").

### Offline Real-time Bilingual Subtitles

SimpleUI's subtitles run entirely on Apple Silicon: **audio is never uploaded and no cloud API is called** — ASR, segmentation, and translation are all local. It is designed for videos, meetings, talks, and podcasts.

```text
System audio (16 kHz mono PCM)
  → R2T2 Q8_0 streaming ASR (audio.cpp · Metal)
  → SaT-3L-sm segmentation (CoreML · ANE)
  → Index-Translate-2B sentence translation (llama.cpp · Metal)
  → live source stream / per-sentence target stream
```

| Component | Model / version | Size | Runtime |
| :--- | :--- | ---: | :--- |
| Streaming ASR | Confucius4-R2T2 Q8_0 | 2.31 GB | audiocpp · Metal (`:1250`) |
| Sentence segmentation | [SaT-3L-sm](https://huggingface.co/segment-any-text/sat-3l-sm) CoreML FP16 | 238 MB | CoreML · ANE / CPU |
| Sentence translation | [Index-Translate-2B](https://huggingface.co/IndexTeam/Index-Translate-2B-GGUF) Q4_K_M | 1.22 GB | llama-server · Metal (`:1249`) |
| Segmentation tokenizer | XLM-R `tokenizer.json` | 9 MB | Node |

> Subtitle models follow their upstream licenses; SaT weights are MIT — verify the distribution terms of the CoreML conversion package.
>
> R2T2 only accepts GGUF files in the **audio.cpp package format** (currently `Q8_0`, 2.31 GB). The official
> [netease-youdao/Confucius4-R2T2-GGUF](https://huggingface.co/netease-youdao/Confucius4-R2T2-GGUF) uses the
> llama.cpp layout (`blk.*` plus a separate `mmproj`), which audio.cpp cannot load — so its `Q4_K_M` and other
> low-bit variants are not usable yet.

How it works:

- **All audio goes directly to R2T2**: no energy VAD, no silence trimming, no dropped frames.
- **Sentence-level translation**: SaT cuts complete sentences; translation only handles complete sentences. A trailing half-sentence is translated only at close.
- **Session rotation**: rotate as soon as two sentences are committed; also rotate when one sentence is committed and the live stream has run for 5.2 s; 9.6 s is a hard cap so a single stream can never accumulate enough to blow up GPU re-computation.
- **Silence close**: after 1.8 s of continuous silence with recognized text, the stream is closed and the trailing half-sentence is committed as a complete sentence.
- **Stable tail flush**: a 360 ms trailing silence is appended before closing so R2T2 returns its final uncommitted text.
- **Language directions**: English → Chinese/Japanese and Chinese → English/Japanese; source and target are switchable in the subtitle overlay.
- **Strictly on-demand**: models load when the subtitle window opens and unload when it closes; failures are fatal with no auto-restart or reconnect.
- **Model directory**: `~/Library/Application Support/SimpleUI/models/subtitles_pipeline/`; the Service Manager supports speed-tested downloads and resumable transfers for all three models.

### Selection Toolbar (Translate / Read)

- Select any text in a message; two rounded buttons appear next to the selection — **Translate** and **Read**. Translate opens the Quick Translate panel with the selected plain text filled in and starts translating immediately in Quick mode; Read uses the macOS system voice, and clicking again (or pressing `Esc`) stops it.
- The selection toolbar is shared by the main window and the Spotlight panel, so both behave identically; the Translate button is hidden in plain-browser development where the native bridge is unavailable.
- Every answer also has a read-aloud button in its footer, to the left of Retry. Clicking it splits the answer into **visual blocks** (headings, lists and tables each become their own block, while soft line breaks inside a paragraph are joined back), then feeds them to the model one by one. Code blocks and math (`$…$` / `$$…$$` / `\[…\]`) are skipped entirely, emoji and keycap symbols are stripped, and tables are read row by row with cells joined by commas. A per-segment progress bar appears under the message and turns into a player when finished (play/pause, seek, mute, regenerate, delete audio).
- Model: Qwen3-TTS 1.7B CustomVoice (MLX 6bit, ~2.51 GB including the separate speech codec); default voice `serena`.
- Formula blocks are `select-none`, so they are skipped naturally; code blocks are read as plain text.
- The model is loaded on every run and unloaded as soon as synthesis finishes: **no resident process and no idle timer**. Loading takes ~15 s (faster when the weights are already in the page cache); the progress bar shows "Loading voice model".
- The finished audio is joined into one WAV under `~/Library/Application Support/SimpleUI/tts_output/`, and the player bar is restored by content fingerprint after a restart; endpoint `POST /api/tts/article` (NDJSON progress stream).
- “Service Manager → Voice Synthesis”: shows the bundled Python runtime and model readiness, with voice selection, sampling parameters (`temperature` 0.85 / `top_p` 0.95 / `top_k` 50 / `repetition_penalty` 1.05 / `max_tokens` 1024, all adjustable), dual-source speed-tested downloads, and default settings restoration.
- Inference runs on the bundled mlx-audio (Python) runtime; the main chat path still needs no Python.

### Screen Capture OCR (Markdown Extraction)

- Global hotkey `⌘⇧2` (or triggered via the macOS menubar menu) launches a native full-screen crosshair region capture tool.
- Model: PaddleOCR-VL 1.6 (MLX 8-bit quantized, ~1.02 GB), runs entirely on-device; screen captures and recognized text never leave the local machine.
- Structured extraction: Deeply optimized for complex document layouts, automatically extracting paragraphs, hierarchical headings, Markdown tables, LaTeX inline/display math formulas (`$...$` / `$$...$$`), and charts directly into the system clipboard with an instant completion notification.
- Strictly on-demand: Automatically starts the Python MLX-VLM backend on first capture (2–5s warmup), then stays in standby; **unloads the model and terminates the process after the idle timeout** (default 30 minutes, customizable) to completely free unified memory and VRAM; endpoint `POST /api/ocr/recognize`.
- Service Manager: Allows switching recognition tasks (general document, table extraction, formula, chart), adjusting resolution budget (balanced, high, max), customizing idle unload timeout, and auto speed-testing official vs. mirror sources with resumable downloads.

### Quick Translate

- Global hotkey `⌃ Control + Space`; a native non-activating panel that does not steal focus from the current app.
- Two modes: Quick and Detail; `Enter` to translate, `⌘C` to copy, bidirectional TTS.
- **Quick Mode**: shares a single dual-slot **Index-Translate-2B runtime** with Live Subtitles (`server/index_translate_runtime.js`, port `1249`, `-np 2 -c 5120`; slot `0` pinned to Subtitles, slot `1` pinned to Quick Translate). Reference-counted leases provide zero-cold-start reuse and idle auto-unload (default 30 min) without duplicating Metal weight buffers or blocking live captions.
- **Detail Mode**: automatically follows the active **Chat Model** (local engine or DeepSeek API), waking a `standby` local engine on demand, with dedicated translation prompts and sampling parameters built in.
- In Detail mode the result read-aloud button is disabled by default: select text in the result box to enable it, and only the selected text is read. Quick mode still reads the whole result in one click. When the button is unavailable, it shows a bilingual hint and keeps the standard arrow cursor. A single click inside the result box clears the selection, and reopening the panel also resets it.
- The result box supports basic Markdown: headings, lists, blockquotes, code blocks, horizontal rules, bold, italic, inline code, strikethrough, and links. GFM tables are rendered with aligned columns (bold header, left/center/right alignment, long cells wrapped without truncation, still selectable and copyable as plain text); deep heading levels are shown as plain text.
- The result box uses a native selectable text view with `⌘C`, `⌘A`, and context-menu copy, a subtle rounded container, and an accent selection border.
- Configuration lives under "Settings → Quick Translate": Quick mode (local `Index-Translate-2B`) and Detail mode (following the active Chat Model) appear side by side without tabs or a separate DeepSeek API key. Native floating panels call the local gateway `/api/translate/v1`.
- If the service is unreachable, it retries the connection three times before showing a bilingual error. The old 3-second hard timeout is gone, so longer Detail results can complete normally.

### Folder Quick Search

- Standalone "Folder Search" window: an indexed-folder list on the left (add / remove, pause / resume), a search workbench on the right with list and grid result views.
- **Hybrid three-way retrieval**: semantic vectors (EmbeddingGemma-2, 768-dim, stored as 256-dim via MRL truncation) + full-text keywords + filename matches, fused with RRF. You can search while indexing is still running.
- **Fully on-device model**: `onnx-community/embeddinggemma-2-ONNX` int8 (text 314MB + vision 186MB) on the bundled ONNX Runtime, with no extra resident process. The service sits in standby: the model loads when the search window opens and unloads on close. Download it manually under "Service Manager → Folder Search"; weights live in the standard App Support location.
- **Supported formats**: PDF (page-by-page extraction via PDFKit, page numbers preserved), docx / pptx / xlsx (built-in ZIP parsing, zero third-party dependencies), plain text / Markdown / code / web pages, and standalone images (vision encoder projecting into the same vector space, so a plain sentence like "a cat on the sofa" finds the right photo).
- **Resumable indexing**: each index is keyed by `sha1(realpath)`; chunks are committed atomically (watermark + rollback of torn records), and closing the window flushes the current batch before stopping. "Paused" is persisted, so reopening never auto-resumes. Indexes live in `~/Library/Application Support/SimpleUI/folder-index/`; removing an index never touches the original files.
- Recursively reads the whole folder (auto-excluding `.git`, `node_modules`, hidden directories, app bundles, un-downloaded iCloud placeholders and files over 200MB); query latency is ~50–70ms with ~20 chunks/s for text and ~0.4s per image on M4.

---

## Frontend

- **Lightweight**: React 19 + TypeScript + Vite + Tailwind, wrapped in a native Swift/WebKit shell with no heavy frontend framework.
- **Browser-style multi-tab side panel**: unified tab system for offline knowledge search, article reading, Markdown source inspection, and high-res image viewing; draggable pane width with real-time HUD dimensions and minimum-width protection, consistent across main and Spotlight windows.
- **Virtualized turn window & Turn Rail**: measured virtualized window rendering (estimated and measured turn offsets, native mounting for short sessions, dynamic budget for long sessions) preventing scroll jank; right-side Turn Rail with hover previews, one-click jump, and drag navigation.
- **High-res image viewer**: multi-image gallery navigation, smooth wheel/double-click zooming, drag-to-pan, original dimensions display, one-click copy, local download, and direct macOS Preview integration.
- **Robust media lifecycle & chat recycle bin**: user images use content-addressed (SHA-256) disk storage strictly bound to explicit turn/session deletion; deleted non-empty chats move to a separate recycle bin (`sessions_trash.json`) for **30 days** with automatic purge on launch, keeping linked images and TTS audio protected until permanently deleted, emptied, or expired. Restore, permanent delete, and empty controls live under Settings → Storage. Opening historical sessions smoothly scrolls to the latest turn.
- **Rich rendering**: Markdown, KaTeX formulas, Mermaid diagrams, tables, code blocks (with inline sandboxed preview for HTML), image preview, and collapsible thinking.
- **Standalone windows**:
  - **Folder quick search**: standalone local semantic / image-text retrieval window (list / grid result views, resumable indexing, pause / resume); the model loads when the window opens and unloads on close.
  - **Markdown editor**: edit / split / read modes; opens and saves `.md` files through native panels, and blocks window close or app quit when there is unsaved content; the editor supports `⌘S` / `⌘O` / `⌘B` / `⌘I` / `⌘K` and Tab indentation.
  - **One renderer, two surfaces**: the editor preview renders the very same `MarkdownRenderer` used by chat (KaTeX / Mermaid / tables / Python code execution / HTML preview / selection toolbar / formula copy buttons) — not a simplified re-implementation.
- **Window resize overlay & zoom**: the main window, folder search, and Markdown editor share `WindowResizeChrome` — dragging an edge freezes the WebView and shows a centered `W × H` overlay (per-frame relayout: 10 → 0, one final layout on mouse-up); double-clicking the title bar or the green button runs the same animated zoom, and dragging a zoomed window restores its previous size first.
- **Built-in Python scientific computing sandbox**:
  - **Zero local setup**: Powered by Pyodide (WebAssembly) running inside an isolated Web Worker sandbox — entirely client-side and offline, bundled with frontend assets without requiring Python, pip, or virtual environments on macOS.
  - **One-click instant execution**: Python code blocks feature an integrated "Run" button with full support for standard output (`stdout`), final expression evaluation (`Out:`), and error traceback display.
  - **Dual independent collapsible layers**: The source code block and execution output each have their own independent collapse/expand toggles; running or rerunning code preserves the current collapsed state of the code block, avoiding unwanted layout disruption.
- **Long-code collapse & height cap**: All code blocks include a collapse button on the far right of the header bar; the code area is capped at 480px (the same height as the HTML preview, so switching views never jumps) and scrolls internally instead of pushing the whole conversation down.
- **Inline HTML block preview**: `html` / `htm` / `xhtml` fenced blocks get a Preview / Source toggle in the header and render inside a **strictly sandboxed** iframe (scripts run, but the page cannot reach the host document or the native bridge), plus "Open in Browser" and "Download HTML". The source view is locked while the block is still streaming, and the block switches to preview automatically once it is finished (judged per block, so earlier finished blocks are previewable immediately). Copy code, copying the whole answer, download, and open-in-browser always operate on the **model's original HTML** — preview is only a view.
- **Copy capabilities (Word-compatible)**:

| Content | Copy behavior |
| :--- | :--- |
| Formula block | Native Word / WPS OMML or standard MathML; pastes as an editable equation |
| Table | Styled DOCX table XML / rich text; keeps headers, borders, and merged cells |
| Code block | One-click copy of plain code; selecting inside a block copies only the selected lines |
| Normal text | Clean Markdown source |

Word-compatible formula/table serialization lives in `src/utils/selectionToMarkdown.ts`; code-block copy and execution sandbox are provided by the `MarkdownRenderer` code-block component.

- **Native experience**: main window, Spotlight panel, Quick Translate, subtitle overlay, and voice capsule; global hotkeys and light/dark themes.
- **Bilingual UI**: Chinese/English strings stay in sync, including subtitles, service panels, and error messages.
- **Context visualization**: live context ring, stage ladder, per-turn metrics (prefill / decode tok/s), and cross-window stream sync.

---

## Quick Start

### Prerequisites

- Node.js ≥ 18
- macOS 15+ (for the native app build)
- Optional: a local Chat Model service (Qwen3.5 9B / Maple 20B-A1B / external Watershed / external TurboFieldfare) or DeepSeek API key
- Optional: a local Kiwix ZIM file (offline wiki)

### One-command start

```bash
./start.sh
```

The first run installs dependencies; if `dist/` is missing it builds the frontend, then starts the proxy and opens `http://127.0.0.1:31235`.

### Development mode

```bash
./start.sh dev
# or
npm run dev
```

### Build the macOS app

```bash
./build_mac_app.sh install
```

Builds the Swift native shell, frontend assets, and bundled runtimes, then installs to `/Applications/SimpleUI.app`. Rebuild after frontend changes; the installed app uses its bundled copy.

### Models and knowledge base

- Chat models: Qwen3.5 9B (~5.95 GB, with vision tower) is the default; both Qwen3.5 9B and Maple MLX (~5.31 GB) support one-click download and uninstall in Settings → Chat Model, with runtimes bundled in the app (mlx-lm for Maple; shared mlx-vlm runtime for Qwen3.5 9B). External engines Watershed (Qwen4 35B-A3B) and TurboFieldfare (Gemma 4 26B-A4B) use user-managed directories and weights. You can also configure a DeepSeek API key in the same panel.
- Speech input models: the default Qwen3-ASR-0.6B-8bit (~964 MB, MLX) downloads from "Service Manager → Speech Input"; switching to Confucius4-R2T2 Q8_0 (~2.31 GB) reuses the subtitle service's existing weights without duplicate downloads or storage.
- Voice synthesis model: Download Qwen3-TTS 1.7B (~2.51 GB) via one-click speed-tested download under Service Manager → Voice Synthesis. The speech codec is byte-identical to the previous release, so integrity checks reuse it.
- Visual OCR model: Download PaddleOCR-VL 1.6 (~1.02 GB) via one-click speed-tested download under Service Manager → Visual OCR.
- Subtitle models: download in Service Manager → Live Subtitles; the set includes R2T2, SaT, Index-Translate, and the tokenizer.
- Model downloads use a **stage → commit** flow: files are written to `<model dir>/.incoming/<model>/` first and moved into place in one go only after everything is present and verified. The target directory therefore never contains half-finished files, and two concurrent downloads can never corrupt each other. Cancel clears the staging area; a failure keeps it for resuming later (leftovers older than 7 days are cleaned on the next download). A `.ready-*` marker is written once committed, as proof that the set was verified complete.
- Quick Translate model: download in "Settings → Quick Translate" or directly reuse the Index-Translate-2B Q4_K_M weights (~1.22 GB) from Live Subtitles.
- Model uninstall, storage cleanup & recycle bin: all user-downloaded models include a two-step inline uninstall button; "Settings → Storage" provides unified storage accounting, stale staging cleanup, orphan TTS audio GC, and a **30-day** chat recycle bin (auto-purged on launch, with restore, permanent delete, and empty controls).
- Offline wiki: select a local `.zim` file under Settings → Knowledge Base (stays `standby` when empty, stops automatically when cleared or missing).

---

## Project Structure

```text
SimpleUI/
├── src/                  React frontend (chat, Markdown/KaTeX, Markdown editor, wiki, subtitles, OCR, unified Service Manager & `settings/theme.ts` palette)
├── server/               Node proxy and managed services
│   ├── proxy.js          HTTP/SSE entry and multi-layer process watchdog (`:31235`)
│   ├── index_translate_runtime.js Shared dual-slot Index-Translate-2B runtime (`:1249`, `-np 2 -c 5120`, ref-counted leases)
│   ├── translate_service.js Quick Translate service (Quick uses `:1249` slot 1 / Detail follows Chat Model)
│   ├── ocr_service.js    PaddleOCR-VL management service (`:1238`)
│   ├── tts_service.js    Qwen3-TTS management service (`:1237`)
│   ├── subtitle_service.js Subtitle pipeline service (ASR `:1250` / shared NMT `:1249` slot 0)
│   ├── asr_service.js    Speech input service (`:1236` · dual engine: Qwen3-ASR / R2T2)
│   ├── asr/              Qwen3-ASR Python wrapper (mlx-audio, reuses the tts/python runtime)
│   ├── asr_model_download.js  Qwen3-ASR weight downloader (dual-source probe + resume)
│   ├── idle_lifecycle.js Unified `IdleUnloadController` and `SingleflightRunner`
│   ├── model_protocol.js Shared Chat Model wire-model and thinking protocol layer
│   ├── context_budget.js Per-provider context budget, EMA calibration, and sliding-window/RAG truncation
│   ├── storage_service.js Unified storage stats (including recycle bin), staging measurement, and media/audio GC
│   ├── qwen_qa_server.sh  Qwen3.5 9B engine launcher (mlx-vlm `:1243`, reuses TTS/OCR runtime)
│   ├── watershed_server.sh External Watershed engine launcher (Qwen4 35B-A3B `:1245`, bearer API key auth)
│   ├── qwen_qa_download.js  Qwen3.5 9B weight downloader (HF manifest + resume)
│   ├── wiki_service.js   Kiwix offline wiki facade and HTTP API (`:31236`, session-scoped stages)
│   ├── wiki/             Knowledge base core modules (`kiwix_process` / `dom_parser` / `planner` / `retrieval`)
│   ├── ocr/              Python MLX-VLM OCR engine
│   ├── tts/              Python MLX-Audio TTS engine
│   └── subtitles/        Subtitle helper / segmentation / translation modules
├── mac_app/              Swift native app (main window, Spotlight, Quick Translate, subtitle overlay, Markdown editor, screen capture, voice capsule, window resize overlay, multi-layer safe exit cleanup)
├── bin/                  Kiwix / audio.cpp / llama.cpp / subtitle helper
├── scripts/              Build, sync, and test scripts
└── build_mac_app.sh      macOS app build & install
```

---

## License

This project is released under the [Apache License 2.0](LICENSE).
