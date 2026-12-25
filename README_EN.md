# SimpleUI

<p align="center">
  <a href="README.md">简体中文</a> · <a href="README_EN.md"><b>English</b></a>
</p>

<p align="center">
  <strong>Your Offline AI Workbench for Apple Silicon (Native macOS)</strong><br>
  Live Bilingual Captions · Voice Input · Quick Translate · Screen OCR · Offline Wiki RAG · Hybrid Folder Search · Word-Ready Math &amp; Tables
</p>

<p align="center">
  <a href="https://github.com/szxtj/SimpleUI/releases/latest"><img src="https://img.shields.io/github/v/release/szxtj/SimpleUI?style=flat-square&label=Release&color=2563eb" alt="Latest Release" /></a>
  <img src="https://img.shields.io/badge/macOS-15%2B%20(26%2B%20Liquid%20Glass)-111827?style=flat-square&logo=apple&logoColor=white" alt="macOS 15+" />
  <img src="https://img.shields.io/badge/Apple%20Silicon-arm64-334155?style=flat-square" alt="Apple Silicon" />
  <a href="LICENSE"><img src="https://img.shields.io/github/license/szxtj/SimpleUI?style=flat-square&color=059669" alt="Apache 2.0" /></a>
  <a href="https://github.com/szxtj/SimpleUI/stargazers"><img src="https://img.shields.io/github/stars/szxtj/SimpleUI?style=flat-square&color=f59e0b" alt="GitHub Stars" /></a>
</p>

<p align="center">
  <a href="https://github.com/szxtj/SimpleUI/releases/latest"><b>Download Latest DMG (arm64)</b></a> · <a href="#screenshots">Screenshots</a> · <a href="#interactive-blocks">Interactive Blocks</a> · <a href="#hardware-requirements">Hardware</a> · <a href="#quick-start">Quick Start</a> · <a href="#ecosystem--credits">Credits</a>
</p>

SimpleUI isn't just another chat wrapper — it brings a **complete suite of on-device AI tools** into a lightweight, native macOS app: live bilingual captions for any audio, hold-right-`⌘` voice dictation, offline Wikipedia RAG, natural-language image & document search, and a research-grade renderer that exports **editable Word equations and native tables** in one click. **Zero Python or vector DB setup, on-demand loading with idle auto-unload, built to run smoothly even on a 16 GB MacBook Air.**

---

## Screenshots

<p align="center">
  <img src="docs/assets/main-en.png" alt="SimpleUI main window (English dark theme)" width="920" />
</p>
<p align="center">
  <sub>Main window (English dark): local or cloud models · live throughput &amp; context ring · scientific Markdown (shown with external Watershed engine running Qwen4 35B; Chinese light theme in <a href="README.md">README.md</a>)</sub>
</p>

### Everyday Native Floating Tools

<p align="center">
  <img src="docs/assets/subtitles-en.png" alt="Live bilingual captions overlay (English)" width="760" />
</p>
<p align="center">
  <sub><b>Live Bilingual Captions (Menu bar)</b> · 100% on-device system audio · Liquid Glass overlay · fast sentence-end flushing · loads on open, unloads on close</sub>
</p>

<table>
  <tr>
    <td width="50%" align="center">
      <img src="docs/assets/voice-en.png" alt="Global voice input overlay (English)" width="100%" /><br>
      <sub><b>Global Voice Input (Hold Right ⌘)</b><br>Live audio dot matrix + preview pill · Qwen3-ASR / R2T2 engines</sub>
    </td>
    <td width="50%" align="center">
      <img src="docs/assets/translate-en.png" alt="Quick Translate floating panel (English)" width="100%" /><br>
      <sub><b>Quick Translate (⌃ Control + Space)</b><br>Quick / Detail modes · Markdown &amp; GFM tables · two-way TTS</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" align="center">
      <img src="docs/assets/spotlight-en.png" alt="Spotlight quick-ask panel (English)" width="100%" /><br>
      <sub><b>Spotlight Quick Ask (⌥ Option + Space)</b><br>Never steals focus · offline math &amp; Wiki citations</sub>
    </td>
    <td width="50%" align="center">
      <img src="docs/assets/settings-kb-en.png" alt="Offline Wiki Knowledge Base settings (English)" width="100%" /><br>
      <sub><b>Offline Wiki Knowledge Base (ZIM)</b><br>Pick a `.zim` file to start · auto-detects ZH/EN metadata</sub>
    </td>
  </tr>
</table>

---

## Interactive Blocks

<p align="center">
  <img src="docs/assets/blocks-en.png" alt="Equation, table, Mermaid, and Python/HTML interactive block showcase" width="960" />
</p>

Every block ships with practical one-click actions tailored for research, writing, and everyday productivity:

| Block | One-Click Actions |
| :--- | :--- |
| **Equations** | Click any equation to copy as an **editable Word / WPS native OMML equation**, MathML, or raw LaTeX |
| **Tables** | **Open in Word** (native table + editable math) · **Copy Image** · **Copy Table** (Excel / Notion / Sheets friendly, LaTeX preserved) · **Copy Markdown** |
| **Mermaid Diagrams** | Auto-renders after streaming · live light/dark sync · **Copy Image** (crisp raster, no WebKit blank-canvas bug) · **Copy Source** |
| **Python Code** | Built-in **Pyodide (WASM) offline sandbox** — zero local setup, one-click run, independent code &amp; output collapse/clear |
| **HTML Code** | **Preview / Source** toggle inside a strictly sandboxed iframe · **Open in Browser** · **Download raw HTML** |
| **Selection &amp; Speech** | Select any text to pop up **Translate** / **Read**; full-reply read-aloud via **Qwen3-TTS** (skips code &amp; math automatically) |

---

## Three Standalone Workspaces

<p align="center">
  <img src="docs/assets/wiki-rag-en.png" alt="Offline Wiki RAG and multi-tab side panel (English)" width="920" />
</p>
<p align="center">
  <sub><b>Offline Wiki RAG + Multi-tab Side Panel</b> · Verbatim Kiwix ZIM injection (no summarizing) · clickable citations · raw context inspector</sub>
</p>

<table>
  <tr>
    <td width="50%" align="center" valign="top">
      <img src="docs/assets/folder-search-en.png" alt="Folder Quick Search window (English)" width="100%" /><br>
      <sub><b>Folder Quick Search (Text + Image Hybrid)</b><br>PDF / docx / pptx / xlsx + search photos by sentence · unloads on close</sub>
    </td>
    <td width="50%" align="center" valign="top">
      <img src="docs/assets/markdown-editor-en.png" alt="Standalone Markdown editor window (English)" width="100%" /><br>
      <sub><b>Standalone Markdown Editor</b><br>Edit / Split / Read modes · shares the exact same chat renderer</sub>
    </td>
  </tr>
</table>

---

## Global Hotkeys

| Shortcut / Entry | Feature | Description |
| :--- | :--- | :--- |
| **`⌥ Option + Space`** | Spotlight Quick Ask | Summon from anywhere without stealing focus |
| **`⌃ Control + Space`** | Quick Translate | Shares dual-slot engine with captions (saves ~1.3 GB RAM) |
| **`⌘ ⇧ 2`** | Screen Capture OCR | Select a region to extract Markdown &amp; LaTeX to clipboard |
| **Hold Right `⌘`** | Global Voice Input | Release to auto-insert or paste transcript at the cursor |
| **Menu bar icon** | Controls &amp; Windows | Toggle Live Captions, Folder Search, Markdown Editor &amp; check live status dots |

---

## More Built-In Details

- **Screen Capture OCR to Markdown**: `⌘⇧2` runs on-device **PaddleOCR-VL 1.6** to extract paragraphs, headings, tables, LaTeX math, and charts straight into your clipboard, with task presets and idle auto-unload.
- **Flexible Model Choices**: ships with app-managed **Qwen3.5 9B** (vision-capable) and **Maple 20B-A1B** (standby on launch, wake on first message, idle auto-unload), plus optional [DeepSeek API](https://api-docs.deepseek.com/) or external community engines (see [Credits](#ecosystem--credits)).
- **Smooth Long Chats**: measured virtual scrolling + right-side **Turn Rail** (hover preview / one-click jump) + high-res **Image Viewer** (gallery, zoom, pan, Preview.app).
- **Storage &amp; Safety**: deleted non-empty chats stay in a **30-day Recycle Bin**; Settings → Storage tracks disk usage, cleans stale downloads, and lets you uninstall any model in one click.
- **Native Bilingual Polish**: instant ZH/EN &amp; light/dark theme switching and smooth `W × H` resize overlay across windows.

---

## Hardware Requirements

| Tier | Specification | Notes |
| :--- | :--- | :--- |
| **Recommended (Reference Machine)** | **MacBook Air (M4, 10-core CPU)** · **16 GB Unified Memory** · **macOS 26+** *(tested on macOS 27.4)* | Smoothly runs built-in chat, Live Captions, Voice Input, OCR, TTS, Folder Search, and native **Liquid Glass** visuals |
| **Minimum** | Apple Silicon (M1 / M2 / M3 / M4, **`arm64`**) · **16 GB Unified Memory** · **macOS 15+** | Falls back automatically to frosted glass (`NSVisualEffectView`) on macOS 15; Intel Macs are not supported |
| **Power Users** | **24 GB–36 GB+ Unified Memory** · fast external SSD | More headroom for concurrent services or mounting larger external engines like Watershed |

> **Disk space**: The app bundle is ~1.5 GB unpacked (~634 MB DMG). Optional models download on demand with resumable transfers, automatic weight sharing, and one-click removal.

| Module | Default Model | Approx. Size | Notes |
| :--- | :--- | ---: | :--- |
| Chat Model | Qwen3.5 9B (vision) / Maple 20B-A1B | 5.95 GB / 5.31 GB | Or use DeepSeek API / external engines |
| Voice Input | Qwen3-ASR-0.6B-8bit (optional R2T2) | 964 MB | R2T2 reuses Live Captions weights |
| Live Captions | R2T2 Q8_0 + SaT-3L-sm + Index-Translate-2B | 2.31 GB + 238 MB + 1.22 GB | Shared with Voice Input &amp; Quick Translate |
| Quick Translate | Index-Translate-2B Q4_K_M | 1.22 GB | Dual-slot shared process with Live Captions |
| Screen OCR | PaddleOCR-VL 1.6 (8-bit) | 1.02 GB | Auto-unloads on idle |
| Voice Synthesis | Qwen3-TTS 1.7B CustomVoice (6-bit) | 2.51 GB | Loads per run, unloads immediately after |
| Folder Search | EmbeddingGemma-2 ONNX (int8) | 500 MB | Loads on open, unloads on close |

---

## Quick Start

### Option 1: Download Prebuilt App (Recommended)

Grab the latest `SimpleUI-v*-arm64.dmg` from [Releases](https://github.com/szxtj/SimpleUI/releases/latest) and drag `SimpleUI.app` into `Applications`.

> The current DMG is not yet Apple-notarized. If macOS Gatekeeper blocks the first launch, run once in Terminal:
> ```bash
> xattr -cr /Applications/SimpleUI.app
> ```
> After upgrading over an older build, because the DMG is ad-hoc signed, you may need to remove and re-add SimpleUI in **System Settings → Privacy & Security** (Microphone, Accessibility, Input Monitoring, Screen & System Audio Recording) if permissions stop working.

### Option 2: Run or Build from Source

Requires Node.js ≥ 22.6 (24 recommended) and macOS 15+ (plus Xcode Command Line Tools; macOS 26+ SDK enables Liquid Glass automatically, while macOS 15 SDK compiles cleanly with frosted glass fallback).

```bash
./start.sh                                  # One-command web preview
./start.sh dev                              # Frontend dev server (with backend proxy)
./scripts/fetch_runtimes.sh                 # Download prebuilt Python/MLX runtimes before first native build
./build_mac_app.sh install                  # Build and install to /Applications/SimpleUI.app
```

<details>
<summary>Expand project structure</summary>

```text
SimpleUI/
├── src/                React 19 + TypeScript frontend (chat, interactive blocks, Pyodide, editor, wiki, settings)
├── server/             Node.js proxy & managed services (:31235; wiki, ocr, tts, asr, subtitles)
├── mac_app/            Swift native shell & floating panels (main, Spotlight, translate, captions, OCR, voice, search)
├── bin/                Bundled runtimes (Kiwix, audio.cpp, llama.cpp, CoreML & PDF helpers)
├── scripts/            Build, version-sync & regression test scripts
└── build_mac_app.sh    macOS app build & install script
```

</details>

---

## Ecosystem & Credits

SimpleUI stands on the shoulders of many great open-source projects and model teams. Special thanks to:

- **Supported External Engines** (independent third-party projects; SimpleUI provides optional path checks and lifecycle integration):
  - [Watershed](https://github.com/mpesce/watershed-next) — efficient external-SSD inference for large MoE models like Qwen4 35B-A3B
  - [TurboFieldfare](https://github.com/drumih/turbo-fieldfare) — local inference engine for Gemma 4 26B-A4B
- **Core Models & Runtimes**:
  - [Kiwix](https://github.com/kiwix/kiwix-tools) — offline Wikipedia ZIM server & archives ([library.kiwix.org](https://library.kiwix.org))
  - [Confucius4-R2T2](https://huggingface.co/netease-youdao/Confucius4-R2T2-GGUF) / `audio.cpp` — streaming speech recognition
  - [Segment Any Text (SaT)](https://huggingface.co/segment-any-text/sat-3l-sm) — fast multilingual sentence segmentation
  - [Index-Translate-2B](https://huggingface.co/IndexTeam/Index-Translate-2B-GGUF) — lightweight neural translation
  - **Qwen** (Qwen3.5 / Qwen3-ASR / Qwen3-TTS), **PaddleOCR-VL**, **EmbeddingGemma-2**, **MLX / mlx-vlm / mlx-audio**, **llama.cpp**
  - **Pyodide**, **KaTeX**, **Mermaid**, **ONNX Runtime**

---

## Community & License

- Found a bug or have an idea? Open an [Issue](https://github.com/szxtj/SimpleUI/issues) or join [Discussions](https://github.com/szxtj/SimpleUI/discussions).
- Pull requests are welcome — see [CONTRIBUTING.md](CONTRIBUTING.md).
- If SimpleUI helps your workflow, please consider giving it a ⭐ **Star**!

Released under the [Apache License 2.0](LICENSE). Bundled runtimes, third-party packages, and model weights remain governed by their respective upstream licenses — see [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
