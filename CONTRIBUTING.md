# Contributing to SimpleUI / 参与贡献

感谢你对 SimpleUI 的关注！无论是修 Bug、完善文档、优化界面，还是适配新的端侧模型，都非常欢迎提交 PR。

Thank you for your interest in SimpleUI! Bug fixes, documentation improvements, UI polish, and local model integrations are all welcome.

## Development Setup / 开发环境

- **Node.js** ≥ 22.6 (24 recommended, matching CI)
- **macOS 15+** with Xcode Command Line Tools (macOS 15 SDK compiles with `NSVisualEffectView` fallback; macOS 26+ SDK enables `Liquid Glass`)

```bash
npm install
./start.sh dev                              # Frontend + backend proxy dev mode / 前后端开发模式
./scripts/fetch_runtimes.sh                 # Download prebuilt Python/MLX runtimes once / 拉取预构建运行时
./build_mac_app.sh --verify                 # Build & verify SimpleUI.app / 构建并校验原生应用
./build_mac_app.sh --fetch-runtimes install # Fetch runtimes if missing, build & install / 拉取、构建并安装
```

> Local signing tip: builds default to ad-hoc signing (`-`). To keep macOS TCC permissions across local rebuilds, put `CODESIGN_IDENTITY="Apple Development: ..."` in a gitignored `.env.local` file at the repo root.

## Checks Before PR / 提交前自检

```bash
npm run version:check   # Verify version.json sync / 校验版本号同步
npm run test            # Markdown pipeline unit tests / Markdown 管道单测
npm run test:backend    # Backend regression suite / 后端回归测试
npm run test:virtual    # Virtual window tests / 虚拟窗口测试
npm run build           # TypeScript + Vite build / 类型检查与构建
```

Local-only smoke test (requires compiled `bin/subtitle_ml_helper` and downloaded subtitle models; not run in CI):

```bash
npm run test:subtitles  # Subtitle segmentation smoke test / 字幕断句本地冒烟测试
```

## Conventions / 约定

- Keep UI strings bilingual in `src/i18n/translations.ts` (`zh` & `en` keys in parity).
- Avoid committing model weights, `.zim` files, or local logs.
- Only bump `version.json` when preparing a release (`npm run version:sync` syncs derived files).
