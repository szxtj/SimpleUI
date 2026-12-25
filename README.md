# SimpleUI

<p align="center">
  <a href="README.md"><b>简体中文</b></a> · <a href="README_EN.md">English</a>
</p>

<p align="center">
  <strong>专为 Apple Silicon 打造的离线 AI 工作台（macOS 原生）</strong><br>
  实时双语字幕 · 全局语音输入 · 快速翻译 · 截屏 OCR · 离线维基 RAG · 图文搜文件夹 · 科研级 Markdown 与 Word 导出
</p>

<p align="center">
  <a href="https://github.com/szxtj/SimpleUI/releases/latest"><img src="https://img.shields.io/github/v/release/szxtj/SimpleUI?style=flat-square&label=Release&color=2563eb" alt="Latest Release" /></a>
  <img src="https://img.shields.io/badge/macOS-15%2B%20(26%2B%20Liquid%20Glass)-111827?style=flat-square&logo=apple&logoColor=white" alt="macOS 15+" />
  <img src="https://img.shields.io/badge/Apple%20Silicon-arm64-334155?style=flat-square" alt="Apple Silicon" />
  <a href="LICENSE"><img src="https://img.shields.io/github/license/szxtj/SimpleUI?style=flat-square&color=059669" alt="Apache 2.0" /></a>
  <a href="https://github.com/szxtj/SimpleUI/stargazers"><img src="https://img.shields.io/github/stars/szxtj/SimpleUI?style=flat-square&color=f59e0b" alt="GitHub Stars" /></a>
</p>

<p align="center">
  <a href="https://github.com/szxtj/SimpleUI/releases/latest"><b>下载最新 DMG（arm64）</b></a> · <a href="#界面预览">界面预览</a> · <a href="#科研与办公小框神器">小框神器</a> · <a href="#硬件要求">硬件要求</a> · <a href="#快速开始">快速开始</a> · <a href="#生态兼容与开源致谢">致谢</a>
</p>

SimpleUI 不是又一个套壳聊天框，而是把**一整套端侧 AI 工具**做成轻量、开箱即用的原生 macOS 应用：看视频有实时双语字幕、打字有长按右 `⌘` 语音输入、查资料有离线维基原文 RAG 和图文搜文件夹、写论文有能**一键导出 Word 原生公式和表格**的科研级渲染器。**零 Python / 向量库配置，全部按需加载、闲置自动释放显存，16 GB MacBook Air 也能流畅运行。**

---

## 界面预览

<p align="center">
  <img src="docs/assets/main-cn.png" alt="SimpleUI 主界面（中文浅色）" width="920" />
</p>
<p align="center">
  <sub>主界面（中文浅色）：内置本地模型或云端 API · 实时速度与上下文环 · 富文本科研输出（本图展示外置 Watershed 引擎运行 Qwen4 35B；英文深色版见 <a href="README_EN.md">README_EN.md</a>）</sub>
</p>

### 高频原生悬浮工具

<p align="center">
  <img src="docs/assets/subtitles-cn.png" alt="实时双语字幕悬浮窗" width="760" />
</p>
<p align="center">
  <sub><b>实时双语字幕（菜单栏开启）</b> · 全端侧离线监听系统音频 · 液态玻璃浮层 · 句末标点快通出字 · 开窗加载、关窗即释放显存</sub>
</p>

<table>
  <tr>
    <td width="50%" align="center">
      <img src="docs/assets/voice-cn.png" alt="全局语音输入悬浮胶囊" width="100%" /><br>
      <sub><b>全局语音输入（长按右 ⌘）</b><br>录音动态点阵 + 粘贴预览 · Qwen3-ASR / R2T2 双引擎切换</sub>
    </td>
    <td width="50%" align="center">
      <img src="docs/assets/translate-cn.png" alt="快速翻译浮窗" width="100%" /><br>
      <sub><b>快速翻译浮窗（⌃ Control + Space）</b><br>快速/详解双模式 · 支持表格与 Markdown · 双向朗读</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" align="center">
      <img src="docs/assets/spotlight-cn.png" alt="Spotlight 悬浮快问" width="100%" /><br>
      <sub><b>Spotlight 悬浮快问（⌥ Option + Space）</b><br>不打断当前应用 · 支持离线公式与维基引用</sub>
    </td>
    <td width="50%" align="center">
      <img src="docs/assets/settings-kb-cn.png" alt="离线维基知识库设置" width="100%" /><br>
      <sub><b>离线维基知识库（ZIM）</b><br>选中 `.zim` 即自动启停 · 内置 Kiwix 官方选型引导</sub>
    </td>
  </tr>
</table>

---

## 科研与办公「小框」神器

<p align="center">
  <img src="docs/assets/blocks-cn.png" alt="公式、表格、Mermaid 与 Python/HTML 小框交互特写" width="960" />
</p>

每个输出块都自带针对科研、写作和办公打磨过的实用按钮：

| 输出块 | 一键能力 |
| :--- | :--- |
| **公式块** | 点击公式直接复制为 **Word / WPS 原生可编辑公式（OMML）**、MathML 或 LaTeX 原文 |
| **表格块** | **在 Word 中打开**（原生表格 + 可编辑公式）· **复制图像** · **复制表格**（Excel / Notion / 飞书兼容，保留 LaTeX）· **复制 Markdown** |
| **Mermaid 图表** | 输出结束自动从源码切到图表 · 实时跟随深浅色主题 · **复制高清图像**（无 WebKit 空白坑）· **复制源码** |
| **Python 代码块** | 内置 **Pyodide（WASM）离线沙盒**，免本地环境一键运行 · 代码与输出**双层独立折叠**与清空 |
| **HTML 代码块** | **预览 / 源码**切换（严格沙箱 iframe）· **在浏览器打开** · **下载原始 HTML** |
| **划选与朗读** | 任意文本划选即弹「**翻译** / **朗读**」浮标；整篇回答支持 **Qwen3-TTS** 分段端侧朗读（自动跳过代码和公式） |

---

## 三大独立工作区

<p align="center">
  <img src="docs/assets/wiki-rag-cn.png" alt="离线维基 RAG 与多标签侧栏" width="920" />
</p>
<p align="center">
  <sub><b>离线维基 RAG + 多标签侧栏</b> · Kiwix ZIM 原文直注（不摘要、不改写）· 点击引用打开纯净条目 · 一键核对本轮「参考原文」</sub>
</p>

<table>
  <tr>
    <td width="50%" align="center" valign="top">
      <img src="docs/assets/folder-search-cn.png" alt="文件夹快速检索窗口" width="100%" /><br>
      <sub><b>文件夹快速检索（图文混合语义搜索）</b><br>PDF / docx / pptx / xlsx + 一句话搜图 · 断点续建、关窗卸载</sub>
    </td>
    <td width="50%" align="center" valign="top">
      <img src="docs/assets/markdown-editor-cn.png" alt="独立 Markdown 编辑器窗口" width="100%" /><br>
      <sub><b>独立 Markdown 编辑器</b><br>编辑 / 分栏 / 浏览三态 · 与对话区共用同一套渲染组件</sub>
    </td>
  </tr>
</table>

---

## 全局快捷键

| 快捷键 / 入口 | 功能 | 说明 |
| :--- | :--- | :--- |
| **`⌥ Option + Space`** | Spotlight 悬浮快问 | 随时唤起，不抢夺当前输入焦点 |
| **`⌃ Control + Space`** | 快速翻译浮窗 | 与字幕共享双槽翻译进程（省 ~1.3 GB 内存） |
| **`⌘ ⇧ 2`** | 截屏 OCR 提取 Markdown | 框选屏幕任意区域，提取段落/表格/公式到剪贴板 |
| **长按右侧 `⌘`** | 全局语音输入 | 说话后松开，自动在任意应用光标处输入或粘贴 |
| **菜单栏图标** | 服务总控与独立窗口 | 开启实时字幕、文件夹检索、Markdown 编辑器，实时查看状态灯 |

---

## 其他贴心功能

- **截屏 OCR 提取 Markdown**：`⌘⇧2` 框选后由端侧 **PaddleOCR-VL 1.6** 识别段落、标题、表格、LaTeX 公式和图表并存入剪贴板，支持通用/表格/公式/图表模式与闲置自动卸载。
- **灵活的模型接入**：默认内置 **Qwen3.5 9B**（支持看图）和 **Maple 20B-A1B**，启动时不占内存（`standby`）、首问唤醒、闲置自动释放；也可接入云端 [DeepSeek API](https://api-docs.deepseek.com/) 或挂载社区外置引擎（详见文末[致谢](#生态兼容与开源致谢)）。
- **流畅的长对话体验**：基于几何测量的虚拟窗口化渲染 + 右侧**轮次定位轨**（悬停预览/一键跳转）+ **高清图片查看器**（画廊切换/缩放/平移/打开系统预览）。
- **数据安全与空间管理**：非空对话删除后进入 **30 天回收站**（可恢复）；「设置 → 存储与空间」提供空间统计、暂存清理与所有模型一键卸载。
- **原生双语体验**：中英文零延迟切换、深浅色主题自动同步、统一的拖动边框尺寸遮罩（`W × H`）。

---

## 硬件要求

| 档位 | 配置 | 说明 |
| :--- | :--- | :--- |
| **推荐配置（本机实测基准）** | **MacBook Air (M4, 10 核 CPU)** · **16 GB 统一内存** · **macOS 26+**（本机为 macOS 27.4） | 流畅运行内置对话模型、实时双语字幕、语音输入、OCR、TTS、文件夹检索，原生启用 **Liquid Glass** 液态玻璃 |
| **最低要求** | Apple Silicon（M1 / M2 / M3 / M4，**`arm64`**）· **16 GB 统一内存** · **macOS 15+** | macOS 15 自动回退经典毛玻璃（`NSVisualEffectView`）；不支持 Intel Mac |
| **进阶建议** | **24 GB ~ 36 GB+ 统一内存** · 外置高速 SSD | 适合同时常驻多项服务，或挂载 Watershed 等外置大模型 |

> **磁盘空间**：App 本体约 1.5 GB（DMG 约 634 MB）；以下模型权重均按需下载、支持断点续传、自动共享复用与一键卸载。

| 模块 | 默认模型 | 约占空间 | 备注 |
| :--- | :--- | ---: | :--- |
| 聊天模型 | Qwen3.5 9B（图文）/ Maple 20B-A1B | 5.95 GB / 5.31 GB | 也可用 DeepSeek API 或外置引擎 |
| 语音输入 | Qwen3-ASR-0.6B-8bit（可选 R2T2） | 964 MB | 切到 R2T2 直接复用字幕权重 |
| 实时字幕 | R2T2 Q8_0 + SaT-3L-sm + Index-Translate-2B | 2.31 GB + 238 MB + 1.22 GB | 权重与语音输入/翻译共享 |
| 快速翻译 | Index-Translate-2B Q4_K_M | 1.22 GB | 与实时字幕双槽共用同一进程 |
| 截屏 OCR | PaddleOCR-VL 1.6（8-bit） | 1.02 GB | 闲置自动卸载 |
| 语音合成 | Qwen3-TTS 1.7B CustomVoice（6-bit） | 2.51 GB | 现场加载、结束即卸载 |
| 文件夹检索 | EmbeddingGemma-2 ONNX（int8） | 500 MB | 开窗加载、关窗即卸载 |

---

## 快速开始

### 方式一：直接下载安装包（推荐）

前往 [Releases](https://github.com/szxtj/SimpleUI/releases/latest) 下载最新的 `SimpleUI-v*-arm64.dmg`，拖入「应用程序」即可使用。

> 当前安装包暂未经过 Apple 公证，首次打开若被 macOS Gatekeeper 拦截，请在终端执行一次：
> ```bash
> xattr -cr /Applications/SimpleUI.app
> ```
> 官方 Release 安装包使用固定的项目签名证书，覆盖升级通常可保留已授予的系统权限；若权限偶发失效，在「系统设置 → 隐私与安全性」中移除 SimpleUI 后重新勾选即可。

### 方式二：从源码运行 / 打包

环境要求：Node.js ≥ 22.6（推荐 24）、macOS 15+（构建原生 App 需 Xcode Command Line Tools；macOS 26+ SDK 自动启用 Liquid Glass，macOS 15 SDK 自动回退经典毛玻璃）。

```bash
./start.sh                                  # 一键启动 Web 预览
./start.sh dev                              # 前端开发模式（同步启动后端代理）
./scripts/fetch_runtimes.sh                 # 首次源码打包前拉取预构建 Python/MLX 运行时
./build_mac_app.sh install                  # 构建并安装原生 App 到 /Applications/SimpleUI.app
```

<details>
<summary>展开查看主要目录结构</summary>

```text
SimpleUI/
├── src/                React 19 + TypeScript 前端（聊天、小框渲染器、Pyodide、编辑器、知识库、设置）
├── server/             Node.js 代理与各端侧服务（:31235 统一入口；含 wiki / ocr / tts / asr / subtitles）
├── mac_app/            Swift 原生外壳与悬浮窗口（主窗口、Spotlight、翻译、字幕、OCR、语音胶囊、文件夹检索）
├── bin/                内置运行时（Kiwix / audio.cpp / llama.cpp / CoreML & PDF helpers）
├── scripts/            构建、版本同步与回归测试脚本
└── build_mac_app.sh    macOS App 构建与安装脚本
```

</details>

---

## 生态兼容与开源致谢

SimpleUI 的端侧体验建立在许多优秀的开源项目与模型之上，在此特别感谢以下项目及原作者：

- **可挂载的外置推理引擎**（非本项目开发，SimpleUI 仅提供目录校验与启停适配）：
  - [Watershed](https://github.com/mpesce/watershed-next) — 在外置 SSD 上高效运行 Qwen4 35B-A3B 等大参数 MoE 模型
  - [TurboFieldfare](https://github.com/drumih/turbo-fieldfare) — Gemma 4 26B-A4B 本地推理引擎
- **核心模型与运行时**：
  - [Kiwix](https://github.com/kiwix/kiwix-tools) — 离线维基 ZIM 服务与海量知识档案（[library.kiwix.org](https://library.kiwix.org)）
  - [Confucius4-R2T2](https://huggingface.co/netease-youdao/Confucius4-R2T2-GGUF) / `audio.cpp` — 流式语音识别
  - [Segment Any Text (SaT)](https://huggingface.co/segment-any-text/sat-3l-sm) — 轻量高质量多语言断句
  - [Index-Translate-2B](https://huggingface.co/IndexTeam/Index-Translate-2B-GGUF) — 高速端侧翻译
  - **Qwen**（Qwen3.5 / Qwen3-ASR / Qwen3-TTS）、**PaddleOCR-VL**、**EmbeddingGemma-2**、**MLX / mlx-vlm / mlx-audio**、**llama.cpp**
  - **Pyodide**、**KaTeX**、**Mermaid**、**ONNX Runtime**

---

## 反馈与开源协议

- 发现 Bug 或有功能建议，欢迎提交 [Issue](https://github.com/szxtj/SimpleUI/issues) 或在 [Discussions](https://github.com/szxtj/SimpleUI/discussions) 交流。
- 欢迎 PR；提交规范见 [CONTRIBUTING.md](CONTRIBUTING.md)。
- 如果这个项目帮到了你，欢迎点一个 ⭐ **Star**！

本项目基于 [Apache License 2.0](LICENSE) 开源；各随包运行时、依赖库与模型权重遵循其各自的上游许可证，详见 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)。
