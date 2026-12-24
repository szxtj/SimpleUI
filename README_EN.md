# SimpleUI

<p align="center">
  <a href="README.md">简体中文</a> · <a href="README_EN.md"><b>English</b></a>
</p>

<p align="center">
  <strong>Your Offline AI Studio for Apple Silicon (Native macOS)</strong><br>
  5-Source Chat Models · Offline Wiki RAG · Live Bilingual Captions · Voice Input · Quick Translate · Screen OCR · Folder Search · Scientific Markdown
</p>

<p align="center">
  <a href="https://github.com/szxtj/SimpleUI/releases/latest"><img src="https://img.shields.io/github/v/release/szxtj/SimpleUI?style=flat-square&label=Release&color=2563eb" alt="Latest Release" /></a>
  <img src="https://img.shields.io/badge/macOS-15%2B%20(26%2B%20Liquid%20Glass)-111827?style=flat-square&logo=apple&logoColor=white" alt="macOS 15+" />
  <img src="https://img.shields.io/badge/Apple%20Silicon-arm64-334155?style=flat-square" alt="Apple Silicon" />
  <a href="LICENSE"><img src="https://img.shields.io/github/license/szxtj/SimpleUI?style=flat-square&color=059669" alt="Apache 2.0" /></a>
  <a href="https://github.com/szxtj/SimpleUI/stargazers"><img src="https://img.shields.io/github/stars/szxtj/SimpleUI?style=flat-square&color=f59e0b" alt="GitHub Stars" /></a>
</p>

<p align="center">
  <a href="https://github.com/szxtj/SimpleUI/releases/latest"><b>Download Latest DMG (arm64)</b></a> · <a href="#screenshots">Screenshots</a> · <a href="#features">Features</a> · <a href="#hardware-requirements">Hardware</a> · <a href="#quick-start">Quick Start</a>
</p>

SimpleUI brings local LLM chat, offline Wikipedia RAG, live bilingual captions, global voice dictation, quick translation, screen OCR, text-to-speech, and hybrid folder search together in a lightweight, native, local-first macOS app — **no manual Python or vector database setup required**, while supporting the official [DeepSeek API](https://api-docs.deepseek.com/) alongside local engines.

---

## Screenshots

<p align="center">
  <img src="docs/assets/main-en.png" alt="SimpleUI main window (English dark theme)" width="920" />
</p>
<p align="center">
  <sub>Main window (English dark): fixed model status pill · KaTeX equations · Word-ready tables · Mermaid diagrams · Pyodide Python sandbox (Chinese light theme in <a href="README.md">README.md</a>)</sub>
</p>

### Live Bilingual Captions (`Chinese ↔ English / Japanese`)

<p align="center">
  <img src="docs/assets/subtitles-en.png" alt="Live bilingual captions overlay (English)" width="760" />
</p>
<p align="center">
  <sub>100% on-device system audio capture · Liquid Glass floating overlay · clear source/target hierarchy · loads on open, unloads on close</sub>
</p>

<table>
  <tr>
    <td width="50%" align="center">
      <img src="docs/assets/voice-en.png" alt="Global voice input overlay (English)" width="100%" /><br>
      <sub><b>Global Voice Input (Hold Right ⌘)</b><br>Live audio dot matrix + preview pill · Qwen3-ASR / R2T2 dual engines</sub>
    </td>
    <td width="50%" align="center">
      <img src="docs/assets/translate-en.png" alt="Quick Translate floating panel (English)" width="100%" /><br>
      <sub><b>Quick Translate Panel (⌃ Control + Space)</b><br>Quick / Detail modes · Markdown &amp; GFM tables · two-way TTS</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" align="center">
      <img src="docs/assets/wiki-rag-cn.png" alt="Offline Wiki RAG and multi-tab side panel" width="100%" /><br>
      <sub><b>Offline Wiki RAG + Multi-tab Side Panel</b><br>Kiwix ZIM raw-text injection · clickable citations &amp; raw context viewer</sub>
    </td>
    <td width="50%" align="center">
      <img src="docs/assets/spotlight-cn.png" alt="Spotlight floating quick-ask panel" width="100%" /><br>
      <sub><b>Spotlight Floating Panel (⌥ Option + Space)</b><br>Instant summon · offline math &amp; Wiki citations · dark glass</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" align="center">
      <img src="docs/assets/markdown-editor-cn.png" alt="Standalone Markdown editor window" width="100%" /><br>
      <sub><b>Standalone Markdown Editor</b><br>Edit / Split / Read modes · shares the exact chat renderer</sub>
    </td>
    <td width="50%" align="center">
      <img src="docs/assets/settings-models-cn.png" alt="Unified five-source Chat Model settings" width="100%" /><br>
      <sub><b>Unified Five-Source Chat Model Settings</b><br>Built-in / External SSD / Cloud · standby &amp; idle auto-unload</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" align="center">
      <img src="docs/assets/settings-kb-cn.png" alt="Offline Knowledge Base settings" width="100%" /><br>
      <sub><b>Offline Knowledge Base Settings (ZIM)</b><br>Kiwix catalog guide · auto-detected ZH/EN ZIM language badge</sub>
    </td>
    <td width="50%" align="center">
      <img src="docs/assets/main-cn.png" alt="SimpleUI Chinese light theme" width="100%" /><br>
      <sub><b>Bilingual UI &amp; Light/Dark Themes</b><br>Zero-latency switching · cohesive palette across all 10 settings pages</sub>
    </td>
  </tr>
</table>

---

## Global Hotkeys

| Shortcut / Trigger | Feature | Description |
| :--- | :--- | :--- |
| **`⌥ Option + Space`** | Spotlight Quick Ask | Summon from anywhere without leaving your current app |
| **`⌃ Control + Space`** | Quick Translate | Quick mode (on-device) or Detail mode (follows active Chat Model) |
| **`⌘ ⇧ 2`** | Screen Capture OCR | Select a region to extract structured Markdown &amp; LaTeX to clipboard |
| **Hold Right `⌘`** | Global Voice Input | Release to auto-insert or paste transcript at the cursor |
| **Menu bar icon** | Controls &amp; Windows | Toggle Live Captions, Folder Search, Markdown Editor &amp; view live status dots |

---

## Features

### 1. Unified Five-Source Chat Model
- **App-managed local engines**: **Qwen3.5 9B** (default, multimodal via bundled `mlx-vlm`) and **Maple 20B-A1B** (`mlx-lm`), both downloadable and uninstallable right inside Settings.
- **External SSD engines**: connect [Watershed](https://github.com/mpesce/watershed-next) (Qwen4 35B-A3B, text-only) and [TurboFieldfare](https://github.com/drumih/turbo-fieldfare) (Gemma 4 26B-A4B).
- **Cloud API**: first-class [DeepSeek API](https://api-docs.deepseek.com/) support alongside local models, sharing Offline Wiki RAG and Quick Translate Detail mode.
- **Standby & VRAM hygiene**: local engines never auto-load on launch (sky-blue `standby`), wake on your first message, unload after idle timeout (default 30 min), and swap cleanly with no silent cross-engine fallback.
- **Context visibility**: live context ring, per-turn prefill/decode throughput (`tok/s`), and clean collapsed Advanced Options drawer.

### 2. Offline Wiki RAG (Kiwix ZIM)
- Pick any local `.zim` file to activate automatically (auto-detects ZH/EN metadata), with built-in [library.kiwix.org](https://library.kiwix.org) links and `maxi / nopic / mini` tips.
- **Raw text, never summaries**: the active Chat Model plans 0–2 article titles (with multi-turn coreference and Chinese variant normalization), injecting infoboxes, leads, sections, lists, tables, and LaTeX formulas verbatim.
- Clickable citation chips open the clean article view in the multi-tab side panel, with a button to inspect the exact raw context sent to the model.

### 3. Live Bilingual Captions (On-Device)
- **Fully offline pipeline**: system audio → **Confucius4-R2T2** streaming ASR → **SaT-3L-sm** phrasing (CoreML / ANE) → **Index-Translate-2B** sentence translation; zero cloud calls.
- **Directions & layout**: `English → Chinese / Japanese`, `Chinese → English / Japanese`, `Bilingual / Translation / Original` modes, font size presets, and snap-to-line resizing.
- **Responsive & cool**: terminal punctuation flushes immediately without waiting for the next sentence; tighter session rotation and bounded DOM rendering minimize sustained GPU heat and stutter. Loads on open, unloads on close.

### 4. Global Voice Input (Dual Engine)
- Hold right `⌘` to dictate into any foreground app; auto-inserts or pastes on release.
- **Qwen3-ASR-0.6B-8bit (default)**: stronger Chinese-English code-switching and proper nouns; fast full-clip output on release.
- **Confucius4-R2T2 Q8_0**: reuses the Live Captions weights with no extra disk cost, streaming words live as you speak.
- Built-in permission checker for Microphone, Accessibility, and Input Monitoring with direct links to macOS System Settings.

### 5. Quick Translate (Shared Dual-Slot Engine)
- **Quick Mode**: shares one dual-slot `Index-Translate-2B` runtime with Live Captions, saving ~1.3 GB of unified memory with instant reuse.
- **Detail Mode**: follows your active Chat Model (local or DeepSeek API) for explanations, examples, and grammar breakdowns.
- Renders Markdown and aligned GFM tables, supports one-click copy, and offers two-way TTS (selection-based reading in Detail mode).

### 6. Screen Capture OCR to Markdown
- `⌘⇧2` launches a native crosshair capture tool backed by on-device **PaddleOCR-VL 1.6**.
- Extracts paragraphs, headings, Markdown tables, LaTeX math, and charts directly to your clipboard.
- Switch task presets (general / table / formula / chart) and resolution budgets; unloads automatically after idle timeout.

### 7. Selection Toolbar & Voice Synthesis (TTS)
- Selecting text in any reply pops up **Translate** and **Read** buttons (in both main and Spotlight windows).
- Full-answer read-aloud via **Qwen3-TTS 1.7B** splits replies into readable blocks (skipping code and math), caches audio locally, and restores the player bar after restart. Loads per run and unloads immediately when finished.

### 8. Folder Quick Search (Hybrid Text & Image)
- Standalone window that recursively indexes PDFs (preserving page numbers), `docx / pptx / xlsx`, text/Markdown/code, and **standalone images** (search photos with natural sentences).
- Combines **EmbeddingGemma-2** semantic vectors, full-text keywords, and filename matches with resumable indexing, pause persistence, and list/grid views. Loads on open, unloads on close.

### 9. Standalone Markdown Editor & Scientific Frontend
- **Markdown Editor**: Edit / Split / Read modes backed by real `.md` files with unsaved-change guards, sharing the **exact same renderer** as chat.
- **Pyodide Python Sandbox**: run Python offline in a Web Worker with zero local setup and independent collapsible code/output layers.
- **Word-compatible Copy & Rich Rendering**: KaTeX equations (copy as native Word/WPS OMML), DOCX-ready tables, Mermaid diagrams, inline sandboxed HTML previews (open in browser or download source), and collapsible long code blocks.
- **Polished UX**: multi-tab side panel, high-res image viewer, virtualized chat scrolling with Turn Rail navigation, bilingual UI & light/dark themes, smooth resize overlay, **30-day chat recycle bin**, storage overview, and one-click model uninstall.

---

## Hardware Requirements

| Tier | Specification | Notes |
| :--- | :--- | :--- |
| **Recommended (Reference Machine)** | **MacBook Air (M4, 10-core CPU)** · **16 GB Unified Memory** · **macOS 26+** *(tested on macOS 27.4)* | Smoothly runs Qwen3.5 9B, Live Captions, Voice Input, OCR, TTS, Folder Search, and native **Liquid Glass** visuals |
| **Minimum** | Apple Silicon (M1 / M2 / M3 / M4, **`arm64`**) · **16 GB Unified Memory** · **macOS 15+** | Falls back automatically to frosted glass (`NSVisualEffectView`) on macOS 15; Intel Macs are not supported |
| **Power Users** | **24 GB–36 GB+ Unified Memory** · fast external SSD | Better headroom for concurrent services and external engines like Watershed (Qwen4 35B-A3B) |

> **Disk space**: The app bundle is ~1.5 GB unpacked (~669 MB DMG). Optional on-demand model weights range from 500 MB to 6 GB each and support speed-tested resumable downloads, automatic weight sharing, and one-click removal.

---

## On-Demand Models

Model weights are not bundled in the repository or DMG. Download them with one click inside **Settings → Service Manager** (staged, verified, and committed atomically):

| Module | Default Model | Approx. Size | Sharing / Notes |
| :--- | :--- | ---: | :--- |
| Chat Model | Qwen3.5 9B (vision) / Maple 20B-A1B | 5.95 GB / 5.31 GB | Or mount Watershed / TurboFieldfare / DeepSeek API |
| Voice Input | Qwen3-ASR-0.6B-8bit (optional R2T2) | 964 MB | R2T2 reuses Live Captions weights |
| Live Captions | R2T2 Q8_0 + SaT-3L-sm + Index-Translate-2B | 2.31 GB + 238 MB + 1.22 GB | Weights shared with Voice Input &amp; Quick Translate |
| Quick Translate | Index-Translate-2B Q4_K_M | 1.22 GB | Dual-slot shared process with Live Captions |
| Screen OCR | PaddleOCR-VL 1.6 (8-bit) | 1.02 GB | Auto-unloads on idle |
| Voice Synthesis | Qwen3-TTS 1.7B CustomVoice (6-bit) | 2.51 GB | Loads per run, unloads immediately after |
| Folder Search | EmbeddingGemma-2 ONNX (int8) | 500 MB (314 text + 186 vision) | Loads on open, unloads on close |

---

## Quick Start

### Option 1: Download Prebuilt App (Recommended)

Grab the latest `SimpleUI-v*-arm64.dmg` from [Releases](https://github.com/szxtj/SimpleUI/releases/latest) and drag `SimpleUI.app` into `Applications`.

> The current DMG is not yet Apple-notarized. If macOS Gatekeeper blocks the first launch, run once in Terminal:
> ```bash
> xattr -cr /Applications/SimpleUI.app
> ```

### Option 2: Run or Build from Source

Requires Node.js ≥ 18 and macOS 15+ (plus Xcode Command Line Tools for the native app build).

```bash
# One-command web preview (installs deps & builds if needed)
./start.sh

# Frontend dev server
./start.sh dev

# Build and install the native macOS app to /Applications/SimpleUI.app
./build_mac_app.sh install
```

---

## Architecture Overview

```text
React 19 + TypeScript Frontend / Swift + WebKit Native Windows
                        │
                        ▼
           Node.js Proxy (127.0.0.1:31235)
   ├── Chat Models (Qwen3.5 :1243 / Maple :1242 / Watershed :1245 / TTF :1235 / DeepSeek API)
   ├── Offline Wiki (Kiwix :31236 + local .zim)
   ├── Voice Input (Qwen3-ASR / R2T2 · :1236)
   ├── Voice Synthesis (Qwen3-TTS · :1237) & Screen OCR (PaddleOCR-VL · :1238)
   ├── Live Captions (R2T2 :1250 + SaT CoreML + Shared NMT :1249 slot 0)
   ├── Quick Translate (Shared NMT :1249 slot 1 / Detail via Chat Model)
   └── Folder Search (EmbeddingGemma-2 ONNX · in-process, on-demand)
```

<details>
<summary>Expand project structure</summary>

```text
SimpleUI/
├── src/                React frontend (chat, Markdown/KaTeX/Pyodide, editor, wiki, captions, settings)
├── server/             Node proxy & managed model services (wiki, ocr, tts, asr, subtitles)
├── mac_app/            Swift native shell & floating panels (main, Spotlight, translate, captions, OCR, voice)
├── bin/                Bundled runtimes (Kiwix, audio.cpp, llama.cpp, helpers)
├── scripts/            Build, version-sync & test scripts
├── docs/               Screenshots & design docs
└── build_mac_app.sh    macOS app build & install script
```

</details>

---

## Contributing & Support

- Found a bug or have an idea? Open an [Issue](https://github.com/szxtj/SimpleUI/issues).
- Pull requests improving docs, UI polish, or local engine integrations are welcome.
- If SimpleUI is useful to you, consider giving it a ⭐ **Star**!

## License

Released under the [Apache License 2.0](LICENSE). On-device model weights remain governed by their respective upstream licenses.
