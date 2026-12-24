# SimpleUI

<p align="center">
  <a href="README.md"><b>简体中文</b></a> · <a href="README_EN.md">English</a>
</p>

<p align="center">
  <strong>专为 Apple Silicon 打造的离线 AI Studio（macOS 原生）</strong><br>
  五源聊天模型 · 离线维基 RAG · 实时双语字幕 · 全局语音输入 · 快速翻译 · 截屏 OCR · 文件夹语义检索 · 科学计算与 Markdown
</p>

<p align="center">
  <a href="https://github.com/szxtj/SimpleUI/releases/latest"><img src="https://img.shields.io/github/v/release/szxtj/SimpleUI?style=flat-square&label=Release&color=2563eb" alt="Latest Release" /></a>
  <img src="https://img.shields.io/badge/macOS-15%2B%20(26%2B%20Liquid%20Glass)-111827?style=flat-square&logo=apple&logoColor=white" alt="macOS 15+" />
  <img src="https://img.shields.io/badge/Apple%20Silicon-arm64-334155?style=flat-square" alt="Apple Silicon" />
  <a href="LICENSE"><img src="https://img.shields.io/github/license/szxtj/SimpleUI?style=flat-square&color=059669" alt="Apache 2.0" /></a>
  <a href="https://github.com/szxtj/SimpleUI/stargazers"><img src="https://img.shields.io/github/stars/szxtj/SimpleUI?style=flat-square&color=f59e0b" alt="GitHub Stars" /></a>
</p>

<p align="center">
  <a href="https://github.com/szxtj/SimpleUI/releases/latest"><b>下载最新 DMG（arm64）</b></a> · <a href="#界面预览">界面预览</a> · <a href="#核心功能">核心功能</a> · <a href="#硬件要求">硬件要求</a> · <a href="#快速开始">快速开始</a>
</p>

SimpleUI 将本地大模型对话、离线维基知识库、实时双语字幕、全局语音输入、快速翻译、视觉 OCR、语音合成与文件夹图文检索整合进一套轻量、原生、默认离线的 macOS 工具中——**数据默认留在本地，无需自行配置 Python 或向量数据库**，同时支持将云端 [DeepSeek 官方 API](https://api-docs.deepseek.com/) 与本地引擎同级切换。

---

## 界面预览

<p align="center">
  <img src="docs/assets/main-cn.png" alt="SimpleUI 主界面（中文浅色）" width="920" />
</p>
<p align="center">
  <sub>主界面（中文浅色）：固定模型状态胶囊 · KaTeX 公式 · Word 兼容表格 · Mermaid 图表 · Pyodide Python 沙盒（英文深色版见 <a href="README_EN.md">README_EN.md</a>）</sub>
</p>

### 实时字幕悬浮窗（`英文 ↔ 中文 / 日文`）

<p align="center">
  <img src="docs/assets/subtitles-cn.png" alt="实时双语字幕悬浮窗（中文）" width="760" />
</p>
<p align="center">
  <sub>全端侧离线监听系统音频 · 方案 A 液态玻璃浮层 · 原文/译文清晰主次层级 · 仅开窗加载、关窗即释放显存</sub>
</p>

<table>
  <tr>
    <td width="50%" align="center">
      <img src="docs/assets/voice-cn.png" alt="全局语音输入悬浮胶囊（中文）" width="100%" /><br>
      <sub><b>全局语音输入（长按右 ⌘）</b><br>录音动态点阵 + 完成预览卡片 · Qwen3-ASR / R2T2 双引擎切换</sub>
    </td>
    <td width="50%" align="center">
      <img src="docs/assets/translate-cn.png" alt="快速翻译悬浮窗（中文）" width="100%" /><br>
      <sub><b>快速翻译浮窗（⌃ Control + Space）</b><br>快速/详解双模式 · 支持表格与 Markdown · 双向朗读</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" align="center">
      <img src="docs/assets/wiki-rag-cn.png" alt="离线维基 RAG 与多标签侧栏" width="100%" /><br>
      <sub><b>离线维基 RAG + 多标签侧栏</b><br>Kiwix ZIM 原文直注 · 可点击引用与参考原文直查</sub>
    </td>
    <td width="50%" align="center">
      <img src="docs/assets/spotlight-cn.png" alt="Spotlight 悬浮快问窗口" width="100%" /><br>
      <sub><b>Spotlight 原生悬浮快问（⌥ Option + Space）</b><br>全局唤起 · 离线公式与维基引用 · 深色玻璃态</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" align="center">
      <img src="docs/assets/markdown-editor-cn.png" alt="独立 Markdown 编辑器窗口" width="100%" /><br>
      <sub><b>独立 Markdown 编辑器</b><br>编辑 / 分栏 / 浏览三态 · 与对话区共用同一渲染引擎</sub>
    </td>
    <td width="50%" align="center">
      <img src="docs/assets/settings-models-cn.png" alt="五源聊天模型设置" width="100%" /><br>
      <sub><b>统一五源聊天模型设置</b><br>内置 / 外置 SSD / 云端同级管理 · 按需待命与闲置卸载</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" align="center">
      <img src="docs/assets/settings-kb-cn.png" alt="离线维基知识库设置" width="100%" /><br>
      <sub><b>离线维基知识库设置（ZIM）</b><br>官方 Kiwix 选型引导 · 自动识别中/英 ZIM 语种</sub>
    </td>
    <td width="50%" align="center">
      <img src="docs/assets/main-en.png" alt="SimpleUI 英文深色模式" width="100%" /><br>
      <sub><b>中英文双语 &amp; 深浅色主题</b><br>零延迟切换 · 全套 10 页设置统一主题色系</sub>
    </td>
  </tr>
</table>

---

## 全局快捷键

| 快捷键 / 入口 | 功能 | 说明 |
| :--- | :--- | :--- |
| **`⌥ Option + Space`** | Spotlight 悬浮快问 | 不打断当前应用，随时问答与查离线维基 |
| **`⌃ Control + Space`** | 快速翻译浮窗 | 快速模式（本地端侧）/ 详解模式（跟随当前聊天模型） |
| **`⌘ ⇧ 2`** | 截屏 OCR 提取 Markdown | 框选屏幕区域，自动提取段落、表格与 LaTeX 到剪贴板 |
| **长按右侧 `⌘`** | 全局语音输入 | 说话后松开，自动在任意应用光标处输入或粘贴 |
| **菜单栏图标** | 服务总控与独立窗口 | 一键开启实时字幕、文件夹检索、Markdown 编辑器，实时查看四态指示灯 |

---

## 核心功能

### 1. 五源统一聊天模型（Chat Model）
- **内置本地引擎**：默认 **Qwen3.5 9B**（支持图文输入，复用内置 `mlx-vlm` 运行时），以及 **Maple 20B-A1B**（`mlx-lm`）；均支持应用内一键下载与卸载。
- **外置 SSD 引擎**：支持挂载 [Watershed](https://github.com/mpesce/watershed-next)（Qwen4 35B-A3B，纯文本）与 [TurboFieldfare](https://github.com/drumih/turbo-fieldfare)（Gemma 4 26B-A4B）。
- **云端 API**：[DeepSeek 官方 API](https://api-docs.deepseek.com/) 作为一等模型同级管理，可与离线维基 RAG 和快速翻译详解模式协同。
- **按需待命与显存保护**：本地模型启动时不自动占用内存（天蓝灯 `standby`），首次提问自动唤醒，闲置超时自动释放显存（默认 30 分钟可调）；切换模型自动卸载前一个引擎，不做静默跨引擎回退。
- **精准上下文可视化**：内置实时上下文占比圆环、逐条预填充/生成速度指标（`tok/s`）与独立收起的「高级选项」抽屉。

### 2. 离线维基 RAG（Kiwix ZIM）
- 选择本地 `.zim` 文件即自动启用（自动识别中/英 ZIM 语种），内置 [library.kiwix.org](https://library.kiwix.org) 下载与 `maxi / nopic / mini` 选型引导。
- **原文直注而非摘要**：由当前激活的聊天模型规划 0~2 个条目名，支持多轮指代消解与中文简繁/港台词汇归一，将 Infobox、引言、段落、列表、表格和 LaTeX 公式完整注入模型上下文。
- 答案附带可点击引用胶囊，可在右侧多标签面板打开纯净百科全文，并一键核对本轮实际注入的「参考原文」。

### 3. 实时双语字幕（纯本地）
- **全离线流水线**：采集系统音频 → **Confucius4-R2T2** 流式识别 → **SaT-3L-sm** 智能断句（CoreML / ANE）→ **Index-Translate-2B** 整句翻译；音频不上传，零云端调用。
- **支持方向**：`英文 → 中文 / 日文`、`中文 → 英文 / 日文`，也可切换「双语 / 仅译文 / 仅原文」、字号档位（小/中/大）与动态行数吸附。
- **低延迟与控温**：句末终结标点快通提交，不必硬等下一句；短会话轮转与滚动 DOM 裁切显著降低长时间观看视频的发热与卡顿；开窗加载、关窗即释放显存。

### 4. 全局语音输入（双引擎）
- 长按右侧 `⌘` 说话、松开自动输入/粘贴到任意前台应用。
- **Qwen3-ASR-0.6B-8bit（默认）**：中英混说与专有名词更准，松手后快速一次性出结果。
- **Confucius4-R2T2 Q8_0**：与实时字幕共享同一份权重（不重复占空间），边说边出字。
- 首次使用在「设置 → 语音输入」中查看麦克风、辅助功能、输入监控授权状态并一键跳转系统设置。

### 5. 快速翻译（共享双槽省内存）
- **快速模式**：与实时字幕共享同一个 `Index-Translate-2B` 双槽进程，省去约 1.3 GB 重复内存占用，零冷启动切换。
- **详解模式**：自动跟随当前激活的聊天模型（本地或 DeepSeek API），输出结构化解释、例句与语法分析。
- 结果区支持 Markdown 与对齐 GFM 表格、一键复制、输入/结果双向朗读（详解模式支持划选局部朗读）。

### 6. 截屏图文识别（OCR 提取 Markdown）
- `⌘⇧2` 框选屏幕任意区域，由端侧 **PaddleOCR-VL 1.6** 提取段落、层级标题、Markdown 表格、LaTeX 公式与图表文本并写入剪贴板。
- 支持任务模式切换（通用 / 表格 / 公式 / 图表）与分辨率预算调节；闲置超时自动释放显存。

### 7. 划选浮标与语音合成（TTS）
- 任意消息正文划选文字即可弹出「**翻译**」「**朗读**」浮标（主窗口与 Spotlight 一致）。
- 每条回答支持**整篇端侧朗读**：由 **Qwen3-TTS 1.7B** 按视觉段落合成并跳过代码/公式，完成后生成可拖动播放条并本地缓存（重启自动恢复）；每次现场加载、合成结束立刻卸载，不常驻占显存。

### 8. 文件夹快速检索（图文混合语义搜索）
- 独立窗口，支持递归索引 PDF（保留页码）、`docx / pptx / xlsx`、文本/Markdown/代码以及**独立图片**（用一句话描述画面即可搜图）。
- 语义向量（**EmbeddingGemma-2**）+ 全文关键词 + 文件名三路混合排序，支持断点续建、暂停持久化、列表/网格视图切换；开窗加载、关窗即卸载，删除索引绝不改动原文件。

### 9. 独立 Markdown 编辑器 & 科学计算前端
- **Markdown 编辑器**：编辑 / 分栏 / 浏览三态，直接读写磁盘 `.md` 并保护未保存改动，预览区与对话区共用**同一套**渲染组件。
- **内置 Pyodide Python 沙盒**：免配置本地环境，浏览器 Web Worker 内一键运行 Python，源码与运行结果双层独立折叠。
- **富文本与 Word 兼容复制**：支持 KaTeX 公式（一键复制为 Word/WPS 原生可编辑公式）、Mermaid 图表、HTML 代码块沙箱内预览（可浏览器打开或下载源码）、带格式表格粘贴到 Word、长代码折叠封顶。
- **流畅体验与数据管理**：浏览器式多标签侧栏、高清图片查看器、长对话虚拟化与右侧轮次定位轨、中英文界面与深浅色主题、统一尺寸遮罩缩放、**30 天对话回收站**、存储空间概览与模型一键卸载。

---

## 硬件要求

| 档位 | 配置 | 说明 |
| :--- | :--- | :--- |
| **推荐配置（本机实测基准）** | **MacBook Air (M4, 10 核 CPU)** · **16 GB 统一内存** · **macOS 26+**（本机为 macOS 27.4） | 流畅运行 Qwen3.5 9B、实时双语字幕、语音输入、OCR、TTS、文件夹检索，并原生启用 **Liquid Glass** 液态玻璃材质 |
| **最低要求** | Apple Silicon（M1 / M2 / M3 / M4，**`arm64`**）· **16 GB 统一内存** · **macOS 15+** | macOS 15 自动回退经典毛玻璃（`NSVisualEffectView`）；不支持 Intel x86_64 Mac |
| **进阶建议** | **24 GB ~ 36 GB+ 统一内存** · 外置高速 SSD | 可更从容地同时驻留多项服务，或外置挂载 Watershed（Qwen4 35B-A3B）等大型模型 |

> **磁盘空间参考**：App 本体解压后约 1.5 GB（DMG 约 669 MB）；按需下载的模型权重通常占 1~6 GB/个，所有模型均支持应用内测速下载、断点续传、共享复用与一键卸载。

---

## 按需模型一览

模型权重不随仓库或 DMG 分发，打开「设置 → 服务管理」即可并发自动测速下载与断点续传（采用「暂存 → 校验 → 提交」机制，避免半成品污染）：

| 模块 | 默认模型 | 约占空间 | 共享 / 备注 |
| :--- | :--- | ---: | :--- |
| 聊天模型 | Qwen3.5 9B（含视觉塔）/ Maple 20B-A1B | 5.95 GB / 5.31 GB | 支持外置 Watershed / TurboFieldfare 或 DeepSeek API |
| 语音输入 | Qwen3-ASR-0.6B-8bit（可选 R2T2） | 964 MB | 切到 R2T2 可复用字幕权重 |
| 实时双语字幕 | R2T2 Q8_0 + SaT-3L-sm + Index-Translate-2B | 2.31 GB + 238 MB + 1.22 GB | 权重与语音输入/快速翻译共享 |
| 快速翻译 | Index-Translate-2B Q4_K_M | 1.22 GB | 与实时字幕双槽共用同一进程 |
| 截屏 OCR | PaddleOCR-VL 1.6（8-bit） | 1.02 GB | 闲置自动卸载 |
| 语音合成 | Qwen3-TTS 1.7B CustomVoice（6-bit） | 2.51 GB | 每次现场加载、结束即卸载 |
| 文件夹检索 | EmbeddingGemma-2 ONNX（int8） | 500 MB（文本 314 + 视觉 186） | 开窗加载、关窗即卸载 |

---

## 快速开始

### 方式一：直接下载安装包（推荐）

前往 [Releases](https://github.com/szxtj/SimpleUI/releases/latest) 下载最新的 `SimpleUI-v*-arm64.dmg`，拖入「应用程序」即可使用。

> 当前发布包暂未经过 Apple 公证，首次打开若被 macOS Gatekeeper 拦截，请在终端执行一次：
> ```bash
> xattr -cr /Applications/SimpleUI.app
> ```

### 方式二：从源码运行 / 打包

环境要求：Node.js ≥ 18、macOS 15+（打包原生 App 需 Xcode Command Line Tools）。

```bash
# 一键启动 Web 预览（自动安装依赖并构建）
./start.sh

# 前端开发模式
./start.sh dev

# 构建并安装原生 macOS App 到 /Applications/SimpleUI.app
./build_mac_app.sh install
```

---

## 系统架构（简览）

```text
React 19 + TypeScript 前端 / Swift + WebKit 原生窗口
                    │
                    ▼
        Node.js 代理（127.0.0.1:31235）
   ├── 聊天模型（Qwen3.5 :1243 / Maple :1242 / Watershed :1245 / TTF :1235 / DeepSeek API）
   ├── 离线维基（Kiwix :31236 + 本地 .zim）
   ├── 语音输入（Qwen3-ASR / R2T2 · :1236）
   ├── 语音合成（Qwen3-TTS · :1237） & 截屏 OCR（PaddleOCR-VL · :1238）
   ├── 实时字幕（R2T2 :1250 + SaT CoreML + 共享翻译 :1249 槽位 0）
   ├── 快速翻译（共享翻译 :1249 槽位 1 / 详解跟随聊天模型）
   └── 文件夹检索（EmbeddingGemma-2 ONNX · 随代理按需加载）
```

<details>
<summary>展开查看主要目录结构</summary>

```text
SimpleUI/
├── src/                React 前端（聊天、Markdown/KaTeX/Pyodide、编辑器、知识库、字幕、设置）
├── server/             Node 代理与各模型托管服务（含 wiki / ocr / tts / asr / subtitles 子模块）
├── mac_app/            Swift 原生外壳与悬浮窗口（主窗口、Spotlight、翻译、字幕、OCR、语音胶囊）
├── bin/                内置运行时（Kiwix / audio.cpp / llama.cpp / helpers）
├── scripts/            构建、版本同步与测试脚本
├── docs/               截图资产与设计文档
└── build_mac_app.sh    macOS App 一键打包安装脚本
```

</details>

---

## 反馈与贡献

- 发现 Bug 或有功能建议，欢迎提交 [Issue](https://github.com/szxtj/SimpleUI/issues)。
- 欢迎提交 Pull Request 改进文档、界面体验或本地模型适配。
- 如果这个项目对你有帮助，欢迎点一个 ⭐ **Star** 支持！

## 开源协议

基于 [Apache License 2.0](LICENSE) 开源。各端侧模型权重遵循其上游仓库许可证。
