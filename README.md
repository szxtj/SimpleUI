# SimpleUI

<p align="center">
  <a href="README.md"><b>简体中文</b></a> · <a href="README_EN.md">English</a>
</p>

<p align="center">
  <strong>面向 Apple Silicon 的 macOS 原生离线 AI 工作台</strong><br>
  实时双语字幕 · 全局语音输入 · 快速翻译 · 截屏 OCR · 离线维基 RAG · 文件夹图文检索 · Word 原生公式与表格导出
</p>

<p align="center">
  <a href="https://github.com/szxtj/SimpleUI/releases/latest"><img src="https://img.shields.io/github/v/release/szxtj/SimpleUI?style=flat-square&label=Release&color=2563eb" alt="Latest Release" /></a>
  <img src="https://img.shields.io/badge/macOS-15%2B%20(26%2B%20Liquid%20Glass)-111827?style=flat-square&logo=apple&logoColor=white" alt="macOS 15+" />
  <img src="https://img.shields.io/badge/Apple%20Silicon-arm64-334155?style=flat-square" alt="Apple Silicon" />
  <a href="LICENSE"><img src="https://img.shields.io/github/license/szxtj/SimpleUI?style=flat-square&color=059669" alt="Apache 2.0" /></a>
  <a href="https://github.com/szxtj/SimpleUI/stargazers"><img src="https://img.shields.io/github/stars/szxtj/SimpleUI?style=flat-square&color=f59e0b" alt="GitHub Stars" /></a>
</p>

<p align="center">
  <a href="https://github.com/szxtj/SimpleUI/releases/latest"><b>下载最新 DMG（arm64）</b></a> · <a href="#界面预览">界面预览</a> · <a href="#代码块与导出能力">代码块与导出</a> · <a href="#硬件要求">硬件要求</a> · <a href="#快速开始">快速开始</a> · <a href="#外置引擎与开源致谢">致谢</a>
</p>

SimpleUI 是一个运行在 Apple Silicon 上的 macOS 原生离线 AI 工具箱。除本地对话外，还集成了实时双语字幕、长按右 `⌘` 全局语音输入、快速翻译、截屏 OCR、离线维基原文 RAG、文件夹图文检索，以及支持一键导出 Word 原生公式和表格的 Markdown 渲染器。所有内置服务按需加载、闲置自动释放显存，无需单独配置 Python 或向量数据库，16 GB 内存的 MacBook Air 也可日常运行。

---

## 界面预览

<p align="center">
  <img src="docs/assets/main-cn.png" alt="SimpleUI 主界面（中文浅色）" width="920" />
</p>
<p align="center">
  <sub>主界面（中文浅色）：支持内置本地模型或云端 API · 实时速度与上下文占用 · 富文本排版（本图使用外置 Watershed 引擎运行 Qwen4 35B；英文深色版见 <a href="README_EN.md">README_EN.md</a>）</sub>
</p>

### 常用悬浮工具

<p align="center">
  <img src="docs/assets/subtitles-cn.png" alt="实时双语字幕悬浮窗" width="760" />
</p>
<p align="center">
  <sub><b>实时双语字幕（菜单栏开启）</b> · 离线监听系统音频 · macOS 26+ 支持液态玻璃（macOS 15 回退经典毛玻璃）· 开窗加载、关窗释放显存</sub>
</p>

<table>
  <tr>
    <td width="50%" align="center">
      <img src="docs/assets/voice-cn.png" alt="全局语音输入悬浮胶囊" width="100%" /><br>
      <sub><b>全局语音输入（长按右 ⌘）</b><br>动态音量点阵 + 转写预览 · 支持 Qwen3-ASR / R2T2 切换</sub>
    </td>
    <td width="50%" align="center">
      <img src="docs/assets/translate-cn.png" alt="快速翻译浮窗" width="100%" /><br>
      <sub><b>快速翻译浮窗（⌃ Control + Space）</b><br>快速 / 详解双模式 · 支持表格与 Markdown · 双向朗读</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" align="center">
      <img src="docs/assets/spotlight-cn.png" alt="Spotlight 悬浮快问" width="100%" /><br>
      <sub><b>Spotlight 悬浮快问（⌥ Option + Space）</b><br>不打断当前应用 · 支持数学公式与离线维基引用</sub>
    </td>
    <td width="50%" align="center">
      <img src="docs/assets/settings-kb-cn.png" alt="离线维基知识库设置" width="100%" /><br>
      <sub><b>离线维基知识库（ZIM）</b><br>选定 `.zim` 文件即自动启停 · 内置 Kiwix 选型说明</sub>
    </td>
  </tr>
</table>

---

## 代码块与导出能力

<p align="center">
  <img src="docs/assets/blocks-cn.png" alt="公式、表格、Mermaid 与 Python/HTML 输出块交互" width="960" />
</p>

针对论文写作、技术笔记和日常办公，每类输出块都提供了直接可用的操作按钮：

| 输出块 | 支持操作 |
| :--- | :--- |
| **数学公式** | 点击任意公式直接复制为 **Word / WPS 原生可编辑公式（OMML）**、MathML 或 LaTeX 原文 |
| **表格** | **在 Word 中打开**（原生表格 + 可编辑公式）· **复制图像** · **复制表格**（兼容 Excel / Notion / 飞书，保留 LaTeX）· **复制 Markdown** |
| **Mermaid 图表** | 输出结束后自动渲染图表 · 跟随深浅色主题 · **复制高清图像** · **复制源码** |
| **Python 代码** | 内置 **Pyodide（WASM）离线沙盒**（含 `numpy` / `scipy` / `sympy`），免配置一键运行 · 代码与输出独立折叠和清空 |
| **HTML 代码** | 沙箱 iframe 内切换**预览 / 源码** · **在浏览器打开** · **下载 HTML** |
| **划选与朗读** | 划选任意文本弹出「**翻译** / **朗读**」；整篇回答支持 **Qwen3-TTS** 端侧分段朗读（自动跳过代码块与公式） |

---

## 三个独立工作区

<p align="center">
  <img src="docs/assets/wiki-rag-cn.png" alt="离线维基 RAG 与多标签侧栏" width="920" />
</p>
<p align="center">
  <sub><b>离线维基 RAG + 多标签侧栏</b> · Kiwix ZIM 原文直注（不做二次摘要）· 点击引用打开条目 · 随时核对本轮「参考原文」</sub>
</p>

<table>
  <tr>
    <td width="50%" align="center" valign="top">
      <img src="docs/assets/folder-search-cn.png" alt="文件夹快速检索窗口" width="100%" /><br>
      <sub><b>文件夹快速检索（图文混合搜索）</b><br>支持 PDF / docx / pptx / xlsx 与自然语言搜图 · 断点续建、关窗卸载</sub>
    </td>
    <td width="50%" align="center" valign="top">
      <img src="docs/assets/markdown-editor-cn.png" alt="独立 Markdown 编辑器窗口" width="100%" /><br>
      <sub><b>独立 Markdown 编辑器</b><br>编辑 / 分栏 / 浏览三态 · 与对话区共用同一套渲染器</sub>
    </td>
  </tr>
</table>

---

## 全局快捷键

| 快捷键 / 入口 | 功能 | 说明 |
| :--- | :--- | :--- |
| **`⌥ Option + Space`** | Spotlight 悬浮快问 | 随时唤起，不抢夺当前应用焦点 |
| **`⌃ Control + Space`** | 快速翻译浮窗 | 与实时字幕共享双槽翻译进程（省 ~1.3 GB 内存） |
| **`⌘ ⇧ 2`** | 截屏 OCR 提取 Markdown | 框选屏幕区域，识别段落、表格和公式并写入剪贴板 |
| **长按右侧 `⌘`** | 全局语音输入 | 松开后自动在当前应用光标处输入或粘贴 |
| **菜单栏图标** | 服务总控与独立窗口 | 开启实时字幕、文件夹检索、Markdown 编辑器，查看服务状态 |

---

## 其他功能

- **截屏 OCR**：`⌘⇧2` 框选后调用端侧 **PaddleOCR-VL 1.6** 识别段落、标题、表格、LaTeX 公式和图表并写入剪贴板，支持任务预设与闲置自动卸载。
- **多种模型接入**：内置 **Qwen3.5 9B**（支持图片）和 **Maple 20B-A1B**，启动时不占内存（`standby`）、首问唤醒、闲置自动释放；也可接入 [DeepSeek API](https://api-docs.deepseek.com/) 或挂载社区外置引擎（见文末[致谢](#外置引擎与开源致谢)）。
- **长对话优化**：基于实测高度的虚拟窗口渲染 + 右侧**轮次定位轨**（悬停预览、点击跳转）+ 高清图片查看器（画廊切换、缩放、平移、调用系统预览）。
- **存储与恢复**：删除的非空对话会保留在 **30 天回收站**；「设置 → 存储与空间」可查看空间占用、清理下载暂存或一键卸载单个模型。
- **双语与窗口交互**：支持中英文即时切换、深浅色主题同步，以及统一的窗口缩放尺寸提示（`W × H`）。

---

## 硬件要求

| 档位 | 配置 | 说明 |
| :--- | :--- | :--- |
| **推荐配置（开发机实测）** | **MacBook Air (M4, 10 核 CPU)** · **16 GB 统一内存** · **macOS 26+**（实测环境 macOS 27.4） | 可流畅运行内置对话模型、实时双语字幕、语音输入、OCR、TTS、文件夹检索，并启用系统 **Liquid Glass** 液态玻璃 |
| **最低要求** | Apple Silicon（M1 / M2 / M3 / M4，**`arm64`**）· **16 GB 统一内存** · **macOS 15+** | macOS 15 自动回退经典毛玻璃（`NSVisualEffectView`）；不支持 Intel Mac |
| **进阶配置** | **24 GB ~ 36 GB+ 统一内存** · 外置高速 SSD | 适合同时运行多项服务，或挂载 Watershed 等外置大模型 |

> 所有模型权重均按需下载，支持断点续传、跨模块权重共享及一键卸载：

| 模块 | 默认模型 | 约占空间 | 备注 |
| :--- | :--- | ---: | :--- |
| 聊天模型 | Qwen3.5 9B（图文）/ Maple 20B-A1B | 5.95 GB / 5.31 GB | 也可用 DeepSeek API 或外置引擎 |
| 语音输入 | Qwen3-ASR-0.6B-8bit（可选 R2T2） | 964 MB | 切到 R2T2 时直接复用字幕权重 |
| 实时字幕 | R2T2 Q8_0 + SaT-3L-sm + Index-Translate-2B | 2.31 GB + 238 MB + 1.22 GB | 与语音输入、快速翻译共享权重 |
| 快速翻译 | Index-Translate-2B Q4_K_M | 1.22 GB | 与实时字幕双槽共用同一进程 |
| 截屏 OCR | PaddleOCR-VL 1.6（8-bit） | 1.02 GB | 闲置自动卸载 |
| 语音合成 | Qwen3-TTS 1.7B CustomVoice（6-bit） | 2.51 GB | 按次加载，结束即卸载 |
| 文件夹检索 | EmbeddingGemma-2 ONNX（int8） | 500 MB | 开窗加载，关窗卸载 |

---

## 快速开始

### 方式一：下载安装包（推荐）

前往 [Releases](https://github.com/szxtj/SimpleUI/releases/latest) 下载最新的 `SimpleUI-v*-arm64.dmg`，拖入「应用程序」即可运行。

> 当前安装包暂未经过 Apple 公证，首次打开若被 macOS Gatekeeper 拦截，请在终端执行一次：
> ```bash
> xattr -cr /Applications/SimpleUI.app
> ```
> 官方 Release 使用固定的项目签名证书，覆盖升级通常可保留已授予的系统权限；若个别权限在升级后失效，在「系统设置 → 隐私与安全性」中移除 SimpleUI 后重新勾选即可。

### 方式二：从源码运行 / 打包

环境要求：Node.js ≥ 22.6（推荐 24）、macOS 15+（构建原生 App 需 Xcode Command Line Tools；macOS 26+ SDK 自动启用 Liquid Glass，macOS 15 SDK 自动回退毛玻璃）。

```bash
./start.sh                                  # 启动本地 Web 预览
./start.sh dev                              # 前端开发模式（同步启动后端代理）
./scripts/fetch_runtimes.sh                 # 首次原生打包前拉取预构建 Python/MLX 运行时
./build_mac_app.sh install                  # 构建并安装到 /Applications/SimpleUI.app
```

<details>
<summary>展开查看主要目录结构</summary>

```text
SimpleUI/
├── src/                React 19 + TypeScript 前端（对话、输出块渲染、Pyodide、编辑器、知识库、设置）
├── server/             Node.js 代理与各端侧服务（:31235 统一入口；含 wiki / ocr / tts / asr / subtitles）
├── mac_app/            Swift 原生外壳与悬浮窗口（主窗口、Spotlight、翻译、字幕、OCR、语音胶囊、文件夹检索）
├── bin/                内置运行时（Kiwix / audio.cpp / llama.cpp / CoreML & PDF helpers）
├── scripts/            构建、运行时拉取、版本同步、包校验与回归测试脚本
└── build_mac_app.sh    macOS 原生 App 构建与安装脚本
```

</details>

---

## 外置引擎与开源致谢

SimpleUI 依赖以下开源项目与模型，感谢各上游团队与作者：

- **可选挂载的外置推理引擎**（非本项目开发，SimpleUI 仅提供目录校验与启停管理）：
  - [Watershed](https://github.com/mpesce/watershed-next) — 通过外置 SSD 运行 Qwen4 35B-A3B 等大参数 MoE 模型
  - [TurboFieldfare](https://github.com/drumih/turbo-fieldfare) — Gemma 4 26B-A4B 本地推理引擎
- **核心模型与运行时**：
  - [Kiwix](https://github.com/kiwix/kiwix-tools) — 离线维基 ZIM 服务与知识档案（[library.kiwix.org](https://library.kiwix.org)）
  - [Confucius4-R2T2](https://huggingface.co/netease-youdao/Confucius4-R2T2-GGUF) / [audio.cpp](https://github.com/0xShug0/audio.cpp) — 流式语音识别
  - [Segment Any Text (SaT)](https://huggingface.co/segment-any-text/sat-3l-sm) — 多语言断句
  - [Index-Translate-2B](https://huggingface.co/IndexTeam/Index-Translate-2B-GGUF) — 端侧翻译
  - **Qwen**（Qwen3.5 / Qwen3-ASR / Qwen3-TTS）、**PaddleOCR-VL**、**EmbeddingGemma-2**、**MLX / mlx-vlm / mlx-audio**、**llama.cpp**
  - **Pyodide**、**KaTeX**、**Mermaid**、**ONNX Runtime**

---

## 反馈与开源协议

- 遇到问题或有建议，欢迎提 [Issue](https://github.com/szxtj/SimpleUI/issues) 或在 [Discussions](https://github.com/szxtj/SimpleUI/discussions) 交流。
- 欢迎提交 PR，开发约定见 [CONTRIBUTING.md](CONTRIBUTING.md)。
- 如果这个项目对你有帮助，欢迎点一个 Star。

本项目基于 [Apache License 2.0](LICENSE) 开源；各随包运行时、依赖库与模型权重遵循其各自的上游许可证，详见 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)。
