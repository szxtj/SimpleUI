# SimpleUI

<p align="center">
  <a href="README.md"><b>简体中文</b></a> · <a href="README_EN.md">English</a>
</p>

<p align="center">
  <strong>离线的 AI Studio（macOS 原生）</strong><br>
  多模型集成 · 离线维基 RAG · 科学计算与 Markdown · 实时双语字幕 · 原生悬浮窗
</p>

<p align="center">
  React 19 · TypeScript · Vite · Tailwind CSS · KaTeX · Pyodide · Swift / WebKit · Apple Silicon
</p>

SimpleUI 的定位是运行在 Apple Silicon Mac 上的**离线 AI Studio** —— 集成 **Qwen3.5 9B**、**Maple 20B-A1B** 两个内置本地引擎，支持外置挂载 [Watershed](https://github.com/mpesce/watershed-next)（Qwen4 35B-A3B）与 [TurboFieldfare](https://github.com/drumih/turbo-fieldfare)（Gemma 4 26B-A4B），并将 [DeepSeek 官方 API](https://api-docs.deepseek.com/) 与本地引擎作为同一级别的五源 Chat Model 统一托管。

---

## 界面预览

<p align="center">
  <img src="docs/assets/main-cn.png" alt="SimpleUI 主界面（中文浅色）" width="920" />
</p>

<p align="center">
  <sub>主界面（中文浅色）：固定模型状态胶囊 · KaTeX 公式 · Word 兼容表格 · Mermaid 流程图 · Pyodide Python 沙盒 · 性能指标（英文深色版见 <a href="README_EN.md">README_EN.md</a>）</sub>
</p>

<table>
  <tr>
    <td width="50%" align="center">
      <img src="docs/assets/wiki-rag-cn.png" alt="离线维基 RAG 与多标签侧栏" width="100%" /><br>
      <sub><b>离线维基 RAG + 多标签侧栏</b><br>检索阶段阶梯 · 参考原文直查 · 纯净百科条目页</sub>
    </td>
    <td width="50%" align="center">
      <img src="docs/assets/spotlight-cn.png" alt="Spotlight 悬浮快问窗口" width="100%" /><br>
      <sub><b>Spotlight 原生悬浮快问</b><br>全局唤起 · 离线公式与维基引用 · 深色玻璃态</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" align="center">
      <img src="docs/assets/markdown-editor-cn.png" alt="独立 Markdown 编辑器窗口" width="100%" /><br>
      <sub><b>独立 Markdown 编辑器</b><br>编辑 / 分栏 / 浏览三态 · 与对话区共用同一渲染引擎</sub>
    </td>
    <td width="50%" align="center">
      <img src="docs/assets/settings-models-cn.png" alt="五源聊天模型设置与外置项目引导" width="100%" /><br>
      <sub><b>统一五源聊天模型设置</b><br>内置 / 外置 / 云端同级切换 · 外置仓库 GitHub 引导与三态清单</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" align="center">
      <img src="docs/assets/settings-kb-cn.png" alt="离线维基知识库设置与 Kiwix 下载引导" width="100%" /><br>
      <sub><b>离线维基知识库设置（ZIM）</b><br>官方 Kiwix 下载引导 · 语种与 maxi/nopic/mini 选型说明</sub>
    </td>
    <td width="50%" align="center">
      <img src="docs/assets/main-en.png" alt="SimpleUI 英文深色模式" width="100%" /><br>
      <sub><b>中英文界面 &amp; 深浅色主题</b><br>零延迟切换 · 全套 10 页设置统一主题色系</sub>
    </td>
  </tr>
</table>

---

## 核心亮点

- **本地优先**：模型推理、知识库、语音识别、语音合成、OCR 识图、字幕和翻译都在本机完成；无需自行安装或配置 Python 环境、向量数据库或云端 API。
- **模型集成服务**：统一托管 **Chat Model**（默认 Qwen3.5 9B；内置 Qwen3.5 9B / Maple 20B-A1B、外置 Watershed Qwen4 35B-A3B / TurboFieldfare Gemma 4 26B-A4B 与云端 DeepSeek API 五源同级切换）、Qwen3-ASR / Confucius4-R2T2 双引擎语音输入、Qwen3-TTS 语音合成、PaddleOCR-VL 视觉文档识别、R2T2 流式字幕、Index-Translate 独立端侧快速翻译与 CoreML 断句模型；提供统一四态服务控制面板（就绪绿 / 待命天蓝 / 启动黄 / 离线红）、独立集中管理且互不撞色的 10 页设置色系（`theme.ts`）、模型并发测速下载与断点续传、一键卸载模型权重、共享 `IdleUnloadController` 按需待命与闲置自动释放，以及存储空间概览与孤儿文件清理。
- **视觉图文识别（OCR 提取 Markdown）**：快捷键 `⌘⇧2` 框选屏幕任意区域，由端侧多模态模型 PaddleOCR-VL 自动提取结构化 Markdown（段落、表格、LaTeX 公式、图表）存入剪贴板；纯按需运行，闲置超时自动释放显存。
- **DeepSeek API 一等集成**：在统一的「聊天模型」服务中与本地引擎同级管理，自动检测连通性并点亮绿灯，支持与离线维基 RAG、快捷翻译详解模式直接协同，并针对官方缓存命中做上下文修剪。
- **离线维基 RAG**：Kiwix ZIM + 多通道检索 + 原文直注；不摘要、不改写、不机械截断，答案带可点击引用；纯 `.zim` 文件选择，未选文件自动待命（`standby`）、选中即启、丢失标红，大小窗口均支持 DeepSeek 与本地模型共用知识库。
- **浏览器式多标签侧栏**：右侧集成统一的多标签页抽屉（离线维基检索 / 百科条目 / 回答源码 / 原生大图预览），支持多标签并发切换、拖拽分栏与实时尺寸 HUD，Spotlight 浮窗具备同款轻量单页层。
- **长对话虚拟化与刻度定位**：采用基于几何测量的虚拟窗口化渲染（20 轮内原生全量挂载，长会话动态预算挂载），彻底消除长对话卡顿掉帧；右侧配备轮次定位轨（Turn Rail），支持悬停预览与一键直达跳转。
- **实时双语字幕**：SOTA SaT 断句、R2T2 流式识别、Index-Translate 整句翻译，原文实时、译文按句追加。
- **强大前端与科学计算**：Markdown / KaTeX / Mermaid，代码块支持一键收起与复制代码；内置 **Pyodide Python 科学计算沙盒**，免配置环境在浏览器沙盒内一键运行代码，源码与运行结果双层独立折叠；公式块可复制为 Word / WPS 原生公式，表格可保留格式粘贴到 Word；HTML 代码块可在严格沙箱内直接预览，并支持在浏览器打开或下载原始文件。
- **独立工作窗口**：**文件夹快速检索**（本地语义 / 图文检索，开窗加载模型、关窗即卸载）与 **Markdown 编辑器**（编辑 / 分栏 / 浏览三态，直接读写磁盘 `.md`，预览用与对话区**同一个**渲染组件；顶栏与窗口控制按钮同一行、窄窗自动收成纯图标）。
- **原生 macOS**：主窗口 + Spotlight 浮窗 + 快捷翻译 + 字幕悬浮窗 + 文件夹检索 + Markdown 编辑器 + 全屏截图 OCR；三个窗口共用同一套尺寸遮罩与动画缩放，侧栏 / 头部 / 主题完全一致；支持中英文界面与深浅色主题。

---

## 系统架构

```text
React 前端 / Swift 原生窗口
        │
        ▼
Node.js 代理（127.0.0.1:31235）
        │
        ├── 聊天模型服务（Qwen3.5 9B :1243 / Maple 20B-A1B :1242 / Watershed :1245 / TTF :1235 / DeepSeek API）
        ├── 离线维基 RAG（Kiwix :31236 + 本地 .zim 文件）
        ├── 语音输入（Qwen3-ASR-0.6B MLX / R2T2 audio.cpp · :1236 · 按需）
        ├── 语音合成（Qwen3-TTS 1.7B · MLX :1237 · 现场加载）
        ├── 视觉文档识别（PaddleOCR-VL 1.6 · MLX :1238 · 按需）
        ├── 实时双语字幕
        │     ├── R2T2 Q8_0 流式识别（:1250 · Metal）
        │     ├── SaT-3L-sm CoreML 断句（ANE / CPU）
        │     └── Index-Translate-2B Q4_K_M（:1249 · 共享双槽槽位 0 · Metal）
        └── 快捷翻译（独立原生悬浮窗 · :1249 共享双槽槽位 1 / 云端 DeepSeek）
```

| 服务 | 默认端口 | 职责 |
| :--- | :--- | :--- |
| Node 代理 `proxy.js` | `31235` | 静态托管、SSE 透传、动态路由、受管服务 API 与进程看门狗 |
| Kiwix 离线百科 | `31236` | 本地 ZIM 条目、标题联想、全文检索 |
| 语音输入（双引擎） | `1236` | 长按右 ⌘ 本地录音转写；默认 Qwen3-ASR-0.6B（MLX，整段）可切 R2T2（audio.cpp 流式），按需加载 |
| Qwen3-TTS 语音合成 | `1237` | 回复朗读时的端侧语音合成（逐段合成后拼接落盘，每次生成现场加载） |
| PaddleOCR-VL 视觉识别 | `1238` | `⌘⇧2` 框选屏幕提取 Markdown 到剪贴板（纯按需，闲置超时自动卸载） |
| R2T2 字幕识别 | `1250` | 追加式流式识别，原生标点（字幕流水线第 1 级） |
| Index-Translate 共享翻译引擎 | `1249` | 单进程双槽（`-np 2 -c 5120`）同时服务实时字幕（槽位 0）与快速翻译（槽位 1）；引用计数租约托管，省约 1.3 GB 统一内存，全部释放即卸载 |
| 文件夹检索（EmbeddingGemma-2） | `—`（随代理进程） | 独立窗口的本地语义 / 图文检索；模型手动下载，开窗加载、关窗即卸载（默认 3 分钟闲置释放） |
| 聊天模型（Chat Model） | `1243` / `1242` / `1245` / `1235` / 云端 | 默认 Qwen3.5 9B；内置（Qwen3.5 9B / Maple 20B-A1B）、外置（Watershed Qwen4 35B-A3B / TurboFieldfare Gemma 4 26B-A4B）与云端 DeepSeek API；启动均不自动加载本地模型（`standby`），无静默跨引擎回退；Maple 与 Qwen3.5 9B 支持按需唤醒与闲置自动释放（默认 30 分钟） |
| Maple MLX 运行时 | `—` | 独立 Python venv（约 376 MB），随 App 分发 |
| Qwen3.5 9B 运行时 | `—` | 随包 TTS/OCR Python（mlx-vlm 0.7.9，约 804 MB），与语音合成/OCR 共用，支持图片输入 |
| DeepSeek API | 云端 | 官方 API：对话、推理、知识库检索规划与快捷翻译详解模式 |

> 基础模型本体与权重不随本仓库分发，需要用户自行准备；语音输入、TTS、OCR、字幕与快速翻译模型均可在应用内「服务管理」面板一键并发自动测速下载与断点续传。同款资源系统自动复用、不重复下载：R2T2 与 Index-Translate 权重在字幕与语音输入/快速翻译之间共享；Qwen3.5 9B 的运行时与语音合成/OCR 共用（mlx-vlm）；语音输入的两个引擎各自独立下载、互不覆盖。

---

## 离线维基 RAG

SimpleUI 使用本地 Kiwix ZIM 构建端到端离线知识库。核心原则是：

> **注入给模型的正文是原文，不是模型摘要；不重写、不截断。**

```text
提问
  → 按 ZIM 语种自动策略（中文走 OpenCC 简繁归一；英文/其他语种保留原语言）
  → 当前 Chat Model 规划 0~2 个条目名（附带最近 2~3 轮对话上下文消解指代；纯闲聊/纯代码返回空数组直接跳过）
  → 多通道召回（精确探针 / 大小写无关联想 / 消歧义页义项筛选 / 繁简全文兜底）
  → 命名空间过滤 + 规范路径去重
  → 抓取条目 HTML，DOM 解析
  → 原文直注（Infobox / 引言 / 段落 / 列表 / 表格 / 公式）
  → 生成答案 + 引用胶囊 + 可查看实际注入的参考原文
```

- 条目名由当前激活的 Chat Model 规划（全链路走共享协议层 `server/model_protocol.js`），检索结果按可靠度收敛；支持多轮追问的指代消解，纯闲聊/纯代码/纯数学自动返回空数组跳过查库。
- 长条目只做“目录路由”（中文 `>3500` 字 / 英文等西文 `>8000` 字符），保留完整引言，不机械截断正文。
- 自动从 Kiwix Catalog XML 读取 `<language>` 与 `contentId`，动态适配中英文 ZIM 的规划提示词、图片资源路径与外链端口（不再写死 `wikipedia_zh_all_maxi:31236`）。
- 公式以 LaTeX 保留，表格以管道表/结构化数据保留，图片与图注在右侧多标签面板中还原。
- **统一的纯净条目页 & 独立参考原文视图**：点击引用胶囊与主动搜索打开的是同一个纯净百科阅读页（`WikiArticlePage`）；本轮实际注入给模型的最终 RAG 文本（含截断后版本）统一保存在 `message.ragContext`，可点击 `Knowledge retrieval` 摘要旁的「参考原文」按钮在侧栏/浮窗复用 `RawTextPage` 查看。
- `citations` 仅保存 `{ title, url }`，不再重复存储大段正文；`kiwix-serve` 启动具备单飞锁与指数退避重连（`5s → 60s`）。
- 需要本地 `.zim` 文件；运行时已随包分发。在「服务设置 → 知识库」中直接选择 `.zim` 文件即可（**无手动开关与路径输入框**）：未选择文件时为天蓝灯 `standby`，并附官方 [library.kiwix.org](https://library.kiwix.org) 下载引导、语种适配说明（已针对中文简/繁/港/台与英文美/英式维基百科优化）及 `maxi` / `nopic` / `mini` 选型提示；选中有效文件后立即拉起 `kiwix-serve`、亮绿灯并在文件名旁展示从 ZIM 内嵌元数据识别出的语种徽章（`ZH` / `EN`），主窗口与 Spotlight 输入框才会出现「知识库」RAG 开关按钮（无置灰态）；若已选文件丢失或外置盘拔出则转为红灯离线并自动隐藏按钮（放大镜搜索按钮常驻，会话原有开关记忆保留）。
- **主窗口与 Spotlight 均支持在 DeepSeek 与本地模型下启用离线维基 RAG**，检索规划由当前激活的 Chat Model 担任。

### 中文检索为什么准

1. **中文优先归一**：先用 OpenCC 做简繁与港台词汇归一，再扩展字形变体，避免中文 ZIM 因“鼠標/鼠标/滑鼠”等写法差异漏检。
2. **模型规划 + 多通道召回**：主力模型只负责规划 1~2 个规范条目名；精确探针、标题联想、消歧义页、全文检索按可靠度收敛，全文检索只在必要时启用。
3. **消歧义交给模型**：精确命中消歧义页时，由主力模型从义项列表中选一个；不靠硬编码实体类型打分。
4. **原文直注**：DOM 解析后注入 Infobox、完整引言、段落、列表、表格与 LaTeX 公式；不做模型摘要、不机械截断，答案可直接引用原文。
5. **引用可回看**：答案中的引用胶囊点击即可打开纯净条目全文（与主动搜索完全统一），并可在 `Knowledge retrieval` 右侧点击「参考原文」一键查看本轮真正送入模型的 RAG 文本。

---

## 模型集成服务

### 聊天模型（Chat Model）

- **统一五源模型管理**：「服务设置 → 聊天模型」将原来的 Chat Mode 与 Base Mode 合并，按**本地模型**（2×2：`Qwen3.5 9B`、`Maple 20B-A1B`、`Qwen4 35B-A3B`、`Gemma 4 26B-A4B`）与**云端 API**（`DeepSeek`）上下两栏展示，卡片副标题统一为「模态 · 提供方」（外置项目明确标注「外置」，并常驻对应 GitHub 仓库入口、仓库/服务程序/权重三态检查清单与目录位置提示）且严格随中英文界面切换。默认选中 **Qwen3.5 9B**（`:1243`），四个本地引擎（含外置 **Watershed** `:1245` 与 **TurboFieldfare** `:1235`）两两互斥，切换时自动释放上一个引擎占用的显存，且**不做跨引擎静默回退**（缺失权重/外置目录或未填 API Key 时直接给出明确双语提示）。
- **极简一致的配置面板与固定顶栏**：主界面仅暴露「上下文窗口」「温度」「系统提示词」三项核心参数，端口、目录、推理深度、Base URL、自定义模型 ID 与运行日志统一收进底部默认折叠的「高级选项」抽屉；点击 Tab 仅查看/编辑，点击确认按钮才真正切换模型。聊天主窗口顶栏不再提供下拉选择框，改为固定显示与设置卡片一致的模型名及四态状态灯（整块可点击直达「设置 → 聊天模型」），移除 `/v1/models` 探测回写并固定各本地引擎的 `modelId`，彻底杜绝跨引擎状态污染。
- **启动待命与闲置自动释放**：所有本地模型在 App 启动时均不自动加载，资产完备时统一显示 `standby`（天蓝灯），首条对话或翻译详解请求时由 `ensureRunning()`（基于 `SingleflightRunner` 单飞冷启动）透明唤醒；其中由 SimpleUI 全权托管的 **Maple MLX** 与 **Qwen3.5 9B** 支持闲置自动释放显存（默认 **30 分钟**，可在高级选项中调整），切换时直接进入 `standby` 不强制冷启动。
- **统一协议层与精准上下文预算**：
  - `server/model_protocol.js` 统一处理五个模型的 `model` 线缆字段与思考开关协议（兼容 `mlx-vlm`、`mlx-lm`、Watershed、TTF 与 DeepSeek），供对话与翻译详解复用。
  - `server/context_budget.js` 实现五源隔离的 token EMA 校准（仅在无引用且无图片的干净轮次更新）、视觉能力感知的图片 token 计费、滑动窗口裁剪、RAG 上下文截断与单轮溢出拦截；输入区 `ContextRing` 以扣除输出预留后的可用输入预算（`maxContext - maxTokens`）为准。
- **Watershed（外置 Qwen4 35B-A3B）**：支持将运行时与量化权重放在外置 SSD 上运行（默认端口 `1245`、16K 上下文、`Q4G_POOL_NOCACHE=1`、`--keep-warm --kv-half --expert-pool-mb 6144` 调优参数），启动脚本自动生成并持久化本地鉴权 API Key（`0600`），仅支持纯文本推理，并采用官方推荐的非思考默认采样参数。
- **Maple MLX 与 Qwen3.5 9B**：Maple preview 20B-A1B（权重约 5.31 GB）与 Qwen3.5 9B（权重约 5.95 GB，含视觉塔，经 `mlx-vlm` 提供接口、默认不推理）均在设置面板内一键下载并支持一键卸载；运行时随 App 分发，不提供路径选择。
- **DeepSeek 官方 API**：作为一等 Provider 独立管理 API Key、Base URL 与模型，确认连通后同样点亮绿灯，并针对官方缓存行为做上下文修剪；默认采样参数与各引擎官方推荐一致，最大生成长度恒为上下文的 50%。
- Maple 的 Flash head 默认**关闭**：该开关需与权重配套，对当前发布的 2-bit 权重开启会导致输出异常（token 级抄写错误），宁慢勿错。
- **快速翻译详解模式与统一设置主题**：`Detail Mode` 状态行直接复用全局四态指示灯并精准反映当前 Chat Model（含 DeepSeek API）的实际运行状态；全部 10 个设置页面的强调色集中配置于 `src/components/settings/theme.ts`（常规/存储 `slate`、Chat Model `blue`、知识库 `emerald`、语音输入 `violet`、语音合成 `rose`、实时字幕 `cyan`、快速翻译 `indigo`、视觉 OCR `purple`、文件夹检索 `amber`），下载进度条与就绪徽章自动跟随当前页主题色，仅四态语义灯与错误/成功提示保留全局语义色。
- 状态栏菜单展示统一的四态指示灯（就绪绿 / 待命天蓝 / 启动黄 / 离线红），点击任意服务项直接跳转至对应的设置标签页。

### 全局语音输入

- 双引擎可切换（「服务管理 → 语音输入服务」顶部二选一，切换即重启进程）：
  - **Qwen3-ASR-0.6B-8bit（默认，MLX / mlx-audio）**：约 964 MB，中英混说与专有名词更准（实测同一句「帮我 check 一下这个 pull request」不会把「帮我」译成 Help me），热态 RTF 约 0.04；**整段非流式**，松手后一次性出结果，录音过程中不出字。
  - **Confucius4-R2T2 Q8_0（audio.cpp · Metal，约 2.31 GB）**：与实时双语字幕共用同一份静态权重文件，**真流式逐词上屏**，适合需要边说边看的场景。
- 操作：长按右侧 `⌘` 说话，松开后自动转写并在任意前台应用的光标处直接输入；在其它 App 中通过剪贴板无缝粘贴。
- 架构：纯按需拉起（默认端口 `1236`），未激活时保持待命，闲置超时（默认 30 分钟）自动退出进程释放统一显存；完全离线可用。Qwen3 引擎复用 TTS/OCR 的内置 Python + mlx-audio 运行时，不额外增加依赖。
- 语言配置相互独立：R2T2 用自己的 `language`，Qwen3 用自己的 `qwen3Language`（默认 `Auto` = 中英混说、以中文为基础、英文原词保留），切换引擎互不覆盖。模型缺失时服务报 incomplete 并提示下载，与 TTS / OCR / 字幕同一条规范。
- 首次使用需授予麦克风、辅助功能、输入监控权限（可在「服务管理 → 语音输入服务」中直观查看授权状态并一键跳转系统设置）。

### 离线实时双语字幕

SimpleUI 的实时字幕完全在 Apple Silicon 本地运行：**音频不上传，不调用云端 API**，ASR、断句和翻译均由本地模型完成。适用于看剧、会议、演讲、播客等场景。

```text
系统音频（16kHz mono PCM）
  → R2T2 Q8_0 流式识别（audio.cpp · Metal）
  → SaT-3L-sm 断句（CoreML · ANE）
  → Index-Translate-2B 整句翻译（llama.cpp · Metal）
  → 原文实时流 / 译文按句追加
```

| 组件 | 模型 / 版本 | 体积 | 运行位置 |
| :--- | :--- | ---: | :--- |
| 流式识别 | Confucius4-R2T2 Q8_0 | 2.31 GB | audiocpp · Metal（`:1250`） |
| 智能断句 | [SaT-3L-sm](https://huggingface.co/segment-any-text/sat-3l-sm) CoreML FP16 | 238 MB | CoreML · ANE / CPU |
| 整句翻译 | [Index-Translate-2B](https://huggingface.co/IndexTeam/Index-Translate-2B-GGUF) Q4_K_M | 1.22 GB | llama-server · Metal（`:1249`） |
| 断句分词 | XLM-R `tokenizer.json` | 9 MB | Node |

> 字幕模型遵循各自上游许可证；SaT 权重为 MIT，其 CoreML 转换包请自行确认分发授权。
>
> R2T2 只接受 **audio.cpp 打包格式**的 GGUF（当前随下载提供 `Q8_0`，2.31 GB）。官方
> [netease-youdao/Confucius4-R2T2-GGUF](https://huggingface.co/netease-youdao/Confucius4-R2T2-GGUF)
> 是 llama.cpp 布局（`blk.*` + 独立 `mmproj`），audio.cpp 无法加载，因此其中的 `Q4_K_M` 等低比特档位暂不可用。

工作方式：

- **音频全量直连 R2T2**：不使用能量 VAD、不裁剪静音、不丢帧。
- **完整句翻译**：SaT 按完整句切分，翻译只处理完整句；只有收尾时的尾部半句才会单独翻译。
- **会话轮转**：断出 2 句立即轮转；只有 1 句但 live 流已满 5.2 秒也轮转；9.6 秒为硬上限，防止单条流无限累积导致 GPU 重算开销爆炸。
- **静音收尾**：连续静音超过 1.8 秒且已有识别文本时收尾，此时才把尾部半句作为完整句提交。
- **稳定吐出尾部**：关闭请求前补 360ms 静音，确保 R2T2 返回最后未提交的文本。
- **语言方向**：支持英文→中文/日文、中文→英文/日文；声音源与目标语言在字幕悬浮窗切换。
- **严格按需**：打开字幕窗口才加载，关闭即卸载；失败直接 fatal，不自动重启/重连。
- **模型目录**：`~/Library/Application Support/SimpleUI/models/subtitles_pipeline/`；服务管理面板支持三模型测速下载与断点续传。

### 划选浮标（翻译 / 朗读）

- 在任意消息正文中划选文本，选区旁会出现「**翻译**」与「**朗读**」两个圆角按钮：翻译会直接呼出快捷翻译窗口，把选区的纯文本填入，并以快速模式自动翻译；朗读走 macOS 系统语音，再点一次或按 `Esc` 停止。
- 划选浮标由主窗口与 Spotlight 浮窗共用同一套实现，两个窗口行为完全一致；纯浏览器调试（无原生桥）时自动隐藏「翻译」按钮。
- 每条回答下方也有一个朗读按钮（在「重试」左侧）：点击后按**视觉段落**切开（标题、列表、表格各自成段，段落内的软换行先拼回一行），逐段交给模型合成；代码块与公式（`$…$` / `$$…$$` / `\[…\]`）整段跳过、一个字符都不送进去，emoji 与键帽符号一律剔除，表格按行读取、单元格用「，」连接。消息下方先出现分段进度条，全部完成后变成播放器（播放 / 暂停、进度拖动、静音、重新生成与删除音频）。
- 模型：Qwen3-TTS 1.7B CustomVoice（MLX 6bit，约 2.51 GB，含独立语音 codec），默认音色 `serena`。
- 公式块带 `select-none`，划选时会自然跳过；代码块按原文朗读，不解释语法。
- 每次生成现场加载模型、生成结束后立即卸载，**不保留常驻进程，也没有闲置计时**；模型载入约 15 秒（权重已在页缓存时更快），进度条会显示「正在加载语音模型」。
- 合成完成的音频会拼成一条 WAV 落盘到 `~/Library/Application Support/SimpleUI/tts_output/`，重启应用后播放条按内容指纹自动恢复；接口 `POST /api/tts/article`（NDJSON 进度流）。
- 「服务管理 → 语音合成服务」：面板展示内置 Python 运行环境与模型就绪状态，支持音色切换、采样参数（`temperature` 0.85 / `top_p` 0.95 / `top_k` 50 / `repetition_penalty` 1.05 / `max_tokens` 1024，均可调）、双源自动测速下载与恢复默认配置。
- 该功能的推理走随包分发的 mlx-audio（Python）运行时，主对话链路仍不依赖 Python。

### 截屏图文识别（OCR 提取 Markdown）

- 全局快捷键 `⌘⇧2`（或通过状态栏菜单触发），调起原生全屏十字框选截屏工具。
- 模型：PaddleOCR-VL 1.6（MLX 8-bit 量化，约 1.02 GB），纯端侧运行，图像与文本数据不离开本机。
- 结构化提取：针对复杂版面深度优化，自动提取正文段落、层级标题、Markdown 复杂表格、LaTeX 行内/行间数学公式（`$...$` / `$$...$$`）与图表文本，识别完成后自动存入系统剪贴板并弹出完成通知。
- 纯按需运行：首次截图触发时拉起 Python MLX-VLM 后端（冷启动预热约 2~5 秒），**闲置超时自动卸载**（默认 30 分钟，可自由指定）并退出进程，彻底释放统一内存与显存；对应接口 `POST /api/ocr/recognize`。
- 服务管理面板：支持切换识别任务模式（通用文档 / 表格提取 / 公式识别 / 图表解析）、调节图像分辨率预算（均衡 / 高 / 最高）、自定义闲置超时，并提供官方源与国内镜像源自动并发测速下载与断点续传。

### 快捷翻译

- 全局快捷键 `⌃ Control + Space`，原生非激活浮窗，不抢当前应用焦点。
- 快速与详解两种模式，`Enter` 翻译、`⌘C` 复制、双向 TTS。
- **快速模式**：与实时字幕共用同一个 **Index-Translate-2B 双槽共享运行时**（`server/index_translate_runtime.js`，端口 `1249`，`-np 2 -c 5120`；字幕固定槽位 `0`、快速翻译固定槽位 `1`），通过引用计数租约实现零冷启动复用与闲置自动卸载（默认 30 分钟），同时避免双份 Metal 权重占用与长段落阻塞字幕。
- **详解模式**：自动跟随当前激活的 **Chat Model**（本地引擎或 DeepSeek API），若目标本地模型处于 `standby` 会自动按需唤醒；翻译专用提示词与采样参数独立内置，不提供额外模型选择。
- 详解模式的结果区默认不可朗读：先在结果中划选文字，朗读按钮才会启用，并且只朗读选中的内容；快速模式仍是一键朗读整段结果。按钮不可用时会显示中英文提示，鼠标保持普通箭头。单击结果框内会取消选中，关闭再打开也会清空选区。
- 结果区支持基础 Markdown 排版：标题、列表、引用、代码块、分割线，以及粗体、斜体、行内代码、删除线和链接；GFM 表格按列宽对齐渲染（表头加粗、支持左/中/右对齐、超长单元格折行不截断，仍是可选中复制的纯文本），多级标题按普通文本显示。
- 结果区使用原生可选文本视图，支持 `⌘C`、`⌘A` 和右键复制，并带有轻量圆角容器与强调色选中边框。
- 配置全部收归「设置 → 服务设置 → 快速翻译」：快速模式（本地 `Index-Translate-2B`）与详解模式（跟随当前 Chat Model）并存展示，不再使用 Tab 分隔，也不再单独维护一套 DeepSeek 密钥；原生浮窗统一经本机网关 `/api/translate/v1` 调用。
- 服务端未连接时自动重连 3 次后给出中英文错误提示；不再使用 3 秒硬超时，详解等较长结果可以正常返回。

### 文件夹快速检索

- 独立窗口「文件夹检索」：左侧是已索引文件夹列表（增删、暂停/继续），右侧是检索台，支持列表 / 网格两种结果视图。
- **三路混合检索**：语义向量（EmbeddingGemma-2，768 维、按 MRL 截断到 256 维存储）+ 全文关键词 + 文件名命中，RRF 融合排序；建索引的过程中也能搜。
- **模型全端侧运行**：`onnx-community/embeddinggemma-2-ONNX` int8（文本 314MB + 视觉 186MB），ONNX Runtime 随 App 内置，无新增常驻进程；服务状态为 standby，打开检索窗口时加载模型，关窗即卸载。模型在设置「服务管理 → 文件夹检索」中手动下载，存放于 App 支持目录标准位置。
- **支持格式**：PDF（PDFKit 逐页抽取，保留页码）、docx / pptx / xlsx（内置 ZIP 解析，零第三方依赖）、纯文本 / Markdown / 代码 / 网页，以及独立图片文件（视觉编码器，与文本同一向量空间，可以用一句话描述画面来搜图）。
- **断点续建**：索引按 `sha1(realpath)` 唯一确定，逐块原子提交（水位线 + 半条记录回滚），关窗把当前批落盘后停止；「暂停」状态持久化，重开窗口不会自动续建。索引存放在 `~/Library/Application Support/SimpleUI/folder-index/`，删除索引不会动原文件。
- 递归读取整个文件夹（自动排除 `.git`、`node_modules`、隐藏目录、应用包、未下载的 iCloud 占位与超过 200MB 的文件）；单条查询延迟约 50–70ms，吞吐约 20 块/秒（文本）与 0.4s/张（图片，M4 实测）。

---

## 前端

- **轻量**：React 19 + TypeScript + Vite + Tailwind；原生 Swift/WebKit 外壳，无重型前端框架依赖。
- **浏览器式多标签侧栏**：内置统一的多标签页面板，支持离线知识库检索、百科条目阅读、Markdown 源码核对与高清图片查看；支持拖拽调整分栏宽度（附实时尺寸 HUD 与最小宽度保护），主窗口与 Spotlight 浮窗体验高度统一。
- **长对话虚拟化与定位轨**：测量式虚拟窗口化加载（按轮次预估与实测占位高度，短会话全量原生挂载，长会话动态预算挂载），彻底消除长对话卡顿掉帧；配备右侧轮次刻度轨（Turn Rail），支持悬停预览、点击直达与拖动导航。
- **高清图片查看器**：多图画廊导航、滚轮与双击平滑缩放、拖拽平移、原图尺寸统计，支持一键复制图片、本地保存以及直接唤起 macOS 系统预览（Preview.app）。
- **生命周期保护与对话回收站**：用户发送的图片采用内容寻址（SHA-256）落盘，生命周期严格绑定至消息轮次与会话删除；删除的非空对话自动移入独立回收站（`sessions_trash.json`）保留 **30 天**，启动时自动彻底清理到期记录，期间关联图片与 TTS 音频受保护，可在「设置 → 存储与空间」中提前彻底删除、清空或一键恢复。历史长会话切换自动平滑定位至最后一条消息。
- **富文本渲染**：Markdown、KaTeX 公式、Mermaid 图、表格、代码块（HTML 块内置沙箱预览）、图片缩放预览、思考折叠。
- **独立窗口**：
  - **文件夹快速检索**：本地语义 / 图文检索独立窗口（列表 / 网格两种结果视图、断点续建、暂停 / 继续）；模型开窗加载、关窗即卸载。
  - **Markdown 编辑器**：编辑 / 分栏 / 浏览三态；通过原生面板直接打开与保存磁盘 `.md`，未保存内容在关窗与退出前都会被拦下；编辑区支持 `⌘S` / `⌘O` / `⌘B` / `⌘I` / `⌘K` 与 Tab 缩进。
  - **渲染同源**：编辑器预览区渲染的就是对话区那一个 `MarkdownRenderer`（KaTeX / Mermaid / 表格 / 代码运行 / HTML 预览 / 划选浮标 / 公式复制按钮全部一致），不是另一套简化实现。
- **窗口尺寸遮罩与缩放**：主窗口、文件夹检索与 Markdown 编辑器共用 `WindowResizeChrome` —— 拖动边框时冻结 WebView 并显示居中「宽 × 高」遮罩（逐帧重排 10 次 → 0 次，松手后只排版一次），双击标题栏 / 绿色按钮走同一套动画缩放，缩放态拖动标题栏会先还原尺寸再续拖。
- **内置 Python 科学计算沙盒**：
  - **免本地环境**：基于 WebAssembly 技术的 Pyodide 解释器在独立的 Web Worker 中全离线沙盒运行，随前端资源随包打包，无需本机安装 Python、pip 或任何虚拟环境。
  - **一键即时运行**：Python 代码块顶栏集成「运行」按钮，支持标准输出（`stdout`）、末尾表达式结果（`Out:`）与运行时异常完整追踪（Traceback）。
  - **双层独立折叠交互**：代码层与执行结果层各自拥有独立的折叠/展开控件，互不干扰；点击「运行」或「重新运行」时保留代码块现有的折叠状态，避免长代码自动弹开破坏阅读视野。
- **长代码折叠与高度封顶**：所有代码块顶栏最右侧均配备收起按钮；代码区高度上限 480px（与 HTML 预览同高，切换视图不跳），超出部分在块内滚动，不再出现一段长代码把整条对话顶下去。
- **HTML 代码块内置预览**：`html` / `htm` / `xhtml` 围栏块顶栏集成「预览 / 源码」切换，在**严格沙箱** iframe 内直接渲染（脚本可运行，但拿不到父页面与原生桥），并提供「在浏览器打开」与「下载 HTML」。生成过程中锁定源码视图、该块输出结束自动切到预览（按块判定，前面已写完的块可立即预览）。复制代码 / 复制整条回答 / 下载 / 浏览器打开拿到的**始终是模型生成的原始 HTML**，预览只是一个视图。
- **复制能力（Word 兼容）**：

| 内容 | 复制行为 |
| :--- | :--- |
| 公式块 | 复制为 Word / WPS 原生 OMML 或标准 MathML，粘贴后是可编辑公式 |
| 表格 | 复制为带样式的 DOCX 表格 XML / 富文本，保留表头、边框、合并单元格 |
| 代码块 | 右上角按钮一键复制纯代码；选中代码时只复制选中行 |
| 普通文本 | 复制为干净的 Markdown 原文 |

公式与表格的 Word 兼容序列化位于 `src/utils/selectionToMarkdown.ts`；代码块复制与运行沙盒由 `MarkdownRenderer` 的代码块组件提供。

- **原生体验**：主窗口、Spotlight 浮窗、快捷翻译、字幕悬浮窗、语音胶囊；全局快捷键与深浅色主题。
- **双语界面**：中英文文案同步，字幕/服务面板/错误提示均支持中英文。
- **上下文可视化**：实时上下文圆环、阶段阶梯、逐条性能指标（预填充 / 生成 tok/s）与跨窗口流同步。

---

## 快速开始

### 前提

- Node.js ≥ 18
- macOS 15+（构建原生 App）
- 可选：本地聊天模型服务（Qwen3.5 9B / Maple 20B-A1B / 外置 Watershed / 外置 TurboFieldfare）或 DeepSeek API Key
- 可选：本地 Kiwix `.zim` 文件（离线维基）

### 一键启动

```bash
./start.sh
```

首次运行会安装依赖；若 `dist/` 不存在会先构建，然后启动代理并打开 `http://127.0.0.1:31235`。

### 开发模式

```bash
./start.sh dev
# 或
npm run dev
```

### 构建 macOS App

```bash
./build_mac_app.sh install
```

构建 Swift 原生外壳、前端产物与内置运行时，安装到 `/Applications/SimpleUI.app`。修改前端后需要重新执行构建，已安装 App 使用包内副本。

### 模型与知识库

- 聊天模型：默认使用 Qwen3.5 9B（约 5.95 GB，含视觉塔）；Qwen3.5 9B 与 Maple MLX（约 5.31 GB）均在「设置 → 聊天模型」里一键下载与卸载，运行时随 App 分发（Maple 用 mlx-lm，Qwen3.5 9B 用与语音合成/OCR 共用的 mlx-vlm）；外置引擎 Watershed（Qwen4 35B-A3B）与 TurboFieldfare（Gemma 4 26B-A4B）需自行准备项目目录与权重；也可在同面板配置 DeepSeek API Key。
- 语音输入模型：默认 Qwen3-ASR-0.6B-8bit（约 964 MB，MLX）在「服务管理 → 语音输入服务」下载；切到 Confucius4-R2T2 Q8_0（约 2.31 GB）时可直接复用字幕服务那份静态权重文件，无需重复下载或多占磁盘。
- 语音合成模型：在「服务管理 → 语音合成服务」一键测速下载 Qwen3-TTS 1.7B 模型（约 2.51 GB；语音 codec 与旧版字节相同，会被完整性校验直接复用）。
- 视觉 OCR 模型：在「服务管理 → 视觉图文识别服务」一键测速下载 PaddleOCR-VL 1.6 模型（约 1.02 GB）。
- 字幕模型：在「服务管理 → 实时字幕服务」下载，包含 R2T2、SaT、Index-Translate 与 tokenizer。
- 模型下载采用**暂存 → 提交**：文件先写入 `<模型目录>/.incoming/<模型>/`，全部到齐并逐个校验后才一次性移动到正式目录。因此下载途中目标目录里不会出现半成品，两条下载也不会写坏同一份文件；取消会清空暂存，失败保留暂存以便下次断点续传（超过 7 天的残留会在下次下载时自动清理）。提交完成后会在模型目录写一个 `.ready-*` 封条，作为「这批文件已校验完整」的凭据。
- 快速翻译模型：在「服务管理 → 快速翻译服务」一键下载或直接复用实时字幕的 Index-Translate-2B Q4_K_M 权重（约 1.22 GB）。
- 模型卸载、存储清理与对话回收站：所有由用户下载的模型均提供二次确认卸载按钮；「设置 → 存储与空间」提供统一的存储空间统计、过期下载暂存清理、孤儿 TTS 音频垃圾回收，以及保留 **30 天**（启动自动清理）的对话回收站（支持恢复、提前彻底删除与清空）。
- 离线维基：在「设置 → 知识库」中直接选择本地 `.zim` 文件即可自动启用（未选择时为 `standby`，清除或文件丢失后自动停服）。

---

## 项目结构

```text
SimpleUI/
├── src/                  React 前端（聊天、Markdown/KaTeX、Markdown 编辑器、知识库、字幕、OCR、统一服务管理面板与 `settings/theme.ts` 色系中心）
├── server/               Node 代理与受管服务
│   ├── proxy.js          HTTP/SSE 入口与多层进程看门狗（:31235）
│   ├── index_translate_runtime.js 共享 Index-Translate-2B 双槽运行时（:1249，-np 2 -c 5120，引用计数租约）
│   ├── translate_service.js 快速翻译托管服务（快速模式复用 :1249 槽位 1 / 详解模式跟随 Chat Model）
│   ├── ocr_service.js    PaddleOCR-VL 托管服务（:1238）
│   ├── tts_service.js    Qwen3-TTS 托管服务（:1237）
│   ├── subtitle_service.js 实时字幕流水线服务（ASR :1250 / 复用翻译 :1249 槽位 0）
│   ├── asr_service.js    语音输入托管服务（:1236 · 双引擎：Qwen3-ASR / R2T2）
│   ├── asr/              Qwen3-ASR 的 Python 包装服务（mlx-audio，复用 tts/python 运行时）
│   ├── asr_model_download.js  Qwen3-ASR 权重下载器（双源测速 + 断点续传）
│   ├── idle_lifecycle.js 统一闲置自动释放（IdleUnloadController）与单飞冷启动（SingleflightRunner）
│   ├── model_protocol.js Chat Model 线缆模型名与思考开关协议层（对话 / 翻译共用）
│   ├── context_budget.js 五源隔离上下文预算、EMA 校准与滑窗/RAG 截断
│   ├── storage_service.js 存储空间统计（含回收站）、下载暂存测量与媒体/音频清理
│   ├── qwen_qa_server.sh  Qwen3.5 9B 引擎启动脚本（mlx-vlm :1243，复用 TTS/OCR 运行时）
│   ├── watershed_server.sh 外置 Watershed 引擎启动脚本（Qwen4 35B-A3B :1245，支持鉴权 API Key）
│   ├── qwen_qa_download.js  Qwen3.5 9B 权重下载器（HF 清单 + 断点续传）
│   ├── wiki_service.js   Kiwix 离线维基门面层与 HTTP API（:31236，按会话隔离阶段上报）
│   ├── wiki/             知识库核心子模块（kiwix_process / dom_parser / planner / retrieval）
│   ├── ocr/              Python MLX-VLM OCR 推理服务
│   ├── tts/              Python MLX-Audio TTS 推理服务
│   └── subtitles/        字幕 helper / 断句 / 翻译模块
├── mac_app/              Swift 原生应用（主窗口、Spotlight、快捷翻译、字幕悬浮窗、Markdown 编辑器、框选截图、语音胶囊、窗口尺寸遮罩、多层安全退出清理）
├── bin/                  Kiwix / audio.cpp / llama.cpp / 字幕 helper
├── scripts/              构建、同步与测试脚本
└── build_mac_app.sh      macOS App 构建与安装
```

---

## 开源协议

本项目基于 [Apache License 2.0](LICENSE) 开源。
