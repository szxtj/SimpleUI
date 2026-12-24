# Contributing to SimpleUI / 参与贡献

感谢你对 SimpleUI 的关注！无论是修 Bug、完善文档、优化界面，还是适配新的端侧模型，都非常欢迎提交 PR。

Thank you for your interest in SimpleUI! Bug fixes, documentation improvements, UI polish, and local model integrations are all welcome.

## Development Setup / 开发环境

- **Node.js** ≥ 18
- **macOS 15+** with Xcode Command Line Tools (for native Swift app builds)

```bash
npm install
./start.sh dev          # Frontend dev server / 前端开发模式
./build_mac_app.sh      # Build SimpleUI.app / 构建原生应用
```

## Checks Before PR / 提交前自检

```bash
npm run build           # TypeScript + Vite build
npm run test:backend    # Backend regression suite
npm run test:subtitles  # Subtitle segmentation smoke test
npm run version:check   # Verify version.json sync (if version changed)
```

## Conventions / 约定

- Keep UI strings bilingual in `src/i18n/translations.ts` (`zh` & `en` keys in parity).
- Avoid committing model weights, `.zim` files, or local logs.
- Only bump `version.json` when preparing a release (`npm run version:sync` syncs derived files).
