# Third-Party Notices

SimpleUI itself is licensed under the [Apache License 2.0](LICENSE).

This repository and its packaged macOS application bundle or invoke third-party binaries, libraries, and runtimes governed by their own respective licenses. SimpleUI does **not** relicense those components under Apache 2.0.

## Bundled Binaries & Runtimes

| Component | Path in Repo | Version | License | Upstream / Source | Notes |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **kiwix-tools** (`kiwix-serve`, `kiwix-manage`, `kiwix-search`) | `bin/kiwix/` | `3.8.2` (`libkiwix 14.2.0`, `libzim 9.5.0`, `libxapian 1.4.23`) | GPL-3.0-or-later | <https://github.com/kiwix/kiwix-tools> | Invoked solely as standalone CLI subprocesses; source code is available from the upstream repository. |
| **llama.cpp** (`llama-server` + `ggml` dylibs) | `bin/llama/` | `0.8.0-dev` (build `12040`, commit `00ef13664`) | MIT | <https://github.com/ggml-org/llama.cpp> | Invoked as a standalone local inference subprocess (`Index-Translate-2B` etc.). |
| **audio.cpp** (`audiocpp_server`) + Silero VAD | `bin/audiocpp/` | Upstream snapshot | See upstream license | <https://github.com/0xShug0/audio.cpp> | Invoked as a standalone streaming ASR subprocess. Silero VAD model from <https://github.com/snakers4/silero-vad> (MIT). |
| **mlx-lm** | `server/vendor/maple/mlx_lm-0.31.3-py3-none-any.whl` | `0.31.3` | MIT | <https://github.com/ml-explore/mlx-lm> | Installed inside the portable Maple MLX runtime. |
| **mlx-lm-maple-kernels** | `server/vendor/maple/mlx_lm_maple_kernels-0.1.0-cp312-cp312-macosx_26_0_arm64.whl` | `0.1.0` | MIT AND BSD-3-Clause | Prebuilt Maple kernels for MLX | Installed inside the portable Maple MLX runtime. |

## Key Bundled Frontend & Node Dependencies

| Package | Version | License | Upstream |
| :--- | :--- | :--- | :--- |
| **Pyodide** (plus bundled `numpy`, `scipy`, `sympy`, `mpmath` wheels) | `314.0.7` | MPL-2.0 (wheels retain upstream licenses) | <https://github.com/pyodide/pyodide> |
| **mathml2omml** | `0.5.0` | LGPL-3.0-or-later | <https://github.com/fiduswriter/mathml2omml> |
| **KaTeX** | `0.16.47` | MIT | <https://github.com/KaTeX/KaTeX> |
| **Mermaid** | `12.2.0` | MIT | <https://github.com/mermaid-js/mermaid> |
| **opencc-js** | `1.4.2` | MIT AND Apache-2.0 | <https://github.com/nk2028/opencc-js> |
| **@huggingface/transformers** | `4.3.2` | Apache-2.0 | <https://github.com/huggingface/transformers.js> |
| **sharp** | `0.35.5` | Apache-2.0 | <https://github.com/lovell/sharp> |
| **tokenizers** | `0.23.2` | Apache-2.0 | <https://github.com/huggingface/tokenizers> |
| **lucide-react** | `1.47.0` | ISC | <https://github.com/lucide-icons/lucide> |
| **node-html-parser** | `9.0.4` | MIT | <https://github.com/taoqf/node-html-parser> |
| **React / React DOM** | `19.3.0` | MIT | <https://github.com/facebook/react> |
| **react-markdown / rehype-katex / remark-*** | various | MIT | `remarkjs` ecosystem |

## On-Demand Models & Optional External Engines

Model weights and optional external engines (such as Watershed, TurboFieldfare, Qwen models, Confucius4-R2T2, SaT-3L-sm, Index-Translate-2B, PaddleOCR-VL, and EmbeddingGemma-2) are **not** bundled in this repository or DMG. They are downloaded on demand by the user or mounted from user-provided directories, and remain governed by their respective upstream licenses and terms of use.

## License Texts & Source Availability

- For **GPL-3.0-or-later** (`kiwix-tools`) and **LGPL-3.0-or-later** (`mathml2omml`) components, full license texts and corresponding source code are available from the upstream repositories listed above.
- If you believe any attribution is missing or inaccurate, please open an issue at <https://github.com/szxtj/SimpleUI/issues>.
