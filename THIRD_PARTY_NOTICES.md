# Third-Party Open Source Notices & Upstream Credits

> **Non-Affiliation Disclaimer**: `antigravity-zh-enhanced` is an independent open-source project and is not affiliated with or endorsed by Google LLC, Anthropic, OpenAI, or any upstream authors.

This repository as a combined work is licensed under the **GNU General Public License v3.0 (`GPL-3.0-only`)** (see [`LICENSE`](./LICENSE) and [`NOTICE`](./NOTICE)).

---

## 1. GPL-3.0 Upstream Components

### 1.1 `RMvdesi/obsidian-prism`
- **Repository**: <https://github.com/RMvdesi/obsidian-prism>
- **Author**: `RMvdesi`
- **Copyright**: `Copyright (C) 2026 RMvdesi`
- **License**: GNU General Public License v3.0 (`GPL-3.0-only`)
- **Snapshot Location**: `upstream_prism/` (`dual-mascot-rig.js`, `mascot-hop-transition.js`, `LICENSE`, `NOTICE`)
- **Modifications (2026-12-04)**: Adapted theme attribute observation (`data-ag-theme-mode`, `data-ag-preset`, `data-ag-dark-preset`) and integrated with `antigravity-zh-enhanced`'s native Settings UI and Electron persistent storage. Inline Diff Preview and Omni Side-Pane Preview in `antigravity-zh-enhanced` are cleanly rewritten from scratch on top of `patch_backend.js` IPC and `runtime_template.js`.
- **Preserved Upstream Credits from Obsidian Prism**:
  - `0DNANCY/agy-claude-style` (`Copyright (c) 2026 0DNANCY`, MIT License) — pixel mascot rig foundation
  - `wp3171216237/dsh-TUI` (`Copyright (c) 2026 chimney (@wp3171216237)`, MIT License) — Deepy pixel whale visual reference
  - `claudenoshujin/claude-web` (by `lulu`) — mascot pile & micro-ecology interaction concept inspiration

---

## 2. MIT-Licensed Upstream Components (GPL-3.0 Compatible)

### 2.1 `LLYSH-HANNARI/antigravity-Codex-Claude-effort-slider`
- **Repository**: <https://github.com/LLYSH-HANNARI/antigravity-Codex-Claude-effort-slider>
- **Author**: `月上寒 (LLYSH-HANNARI)`
- **Copyright**: `Copyright (c) 2026 月上寒 (LLYSH-HANNARI)`
- **License**: MIT License (see `upstream_effort_slider/LICENSE`)
- **Snapshot Location**: `upstream_effort_slider/client.js`
- **Modifications (2026-12-04)**: Performance optimizations (cached React Fiber snapshot during spring settle animation, skipped redundant `document.body` Seat demo observer, CSS `contain: layout style` isolation, reduced per-star shadow overdraw) and Settings toggle wiring.
- **Design Inspiration Credit**: `Microqian2th/dsh-codex-effort-slider` (MIT License)

### 2.2 `Anarcadia/chuanban-antigravity-theme-patch`
- **Repository**: <https://github.com/Anarcadia/chuanban-antigravity-theme-patch>
- **License**: MIT License (see `upstream_chuanban/LICENSE`)
- **Scope**: Theme system, WeakMap bilingual switching architecture, metrics capsule, Token Analytics, themed context menu, and dictionary extensions.

### 2.3 `ghang/ghang-antigravity-local-ui`
- **Repository**: <https://github.com/ghang/ghang-antigravity-local-ui>
- **License**: MIT License (see `upstream_ghang/LICENSE`)
- **Scope**: Persistent sidebar & titlebar model quota bar and remote metrics fallback plugin.

### 2.4 `rimesekai/antigravity-file-preview`
- **Repository**: <https://github.com/rimesekai/antigravity-file-preview>
- **Author**: `rimesekai`
- **Copyright**: `Copyright (c) 2026 rimesekai`
- **License**: MIT License (see `upstream_file_preview/LICENSE`)
- **Snapshot Location**: `upstream_file_preview/` (`v0.5.6` prebuilt Sidecar plugin bundle)
- **Scope**: Optional Antigravity Aux Pane Sidecar plugin for high-fidelity preview of `.pptx`, `.docx`, `.xlsx`/`.xls`/`.csv`/`.tsv`, large `.pdf`/audio/video via local HTTP Range streaming, images, and `.html` files (`~/.gemini/config/plugins/file-preview/`).

### 2.5 `yunjuanyunshu114-byte/antigravity-observer`
- **Repository**: <https://github.com/yunjuanyunshu114-byte/antigravity-observer>
- **Author**: `yunjuanyunshu114-byte`
- **Copyright**: `Copyright (c) 2026 yunjuanyunshu114-byte`
- **License**: MIT License (see `upstream_neko/LICENSE`)
- **Snapshot Location**: `upstream_neko/` (`assets/frames/*.webp`, `assets/skins/heterochromia/*.webp`, `assets/sounds/*.wav`)
- **Scope & Modifications (2026-12-06)**: Bundled the Gemini Neko 5-frame skin artwork (Purple & Heterochromia) and offline WAV sound effects (`boing`, `nya`, `duck`, `combo_chime`, `review_alert`). The Neko corner assistant widget, cross-project confirmation/waiting alert, and Context Observer modal (`System / Tools / Chat` breakdown, active `SKILL.md`, heaviest steps, frequent files) were cleanly rewritten on top of `antigravity-zh-enhanced`'s zero-Sidecar Electron IPC backend (`patch_backend.js`) and `runtime_template.js` without duplicate quota/token bars.

### 2.6 `gggGalvin/cosmo-dual`
- **Repository**: <https://github.com/gggGalvin/cosmo-dual>
- **Author**: `gggGalvin`
- **Copyright**: `Copyright (c) 2026 gggGalvin`
- **License**: MIT License
- **Scope & Modifications (2026-12-20)**: Adapted the Dual Cosmos WebGL shader (`space.glsl`), Canvas 2D fallback renderer, interactive background code rain, composer proximity glow, 5-second cold-boot particle splash (`splash.js`), and Web Audio synthesized startup chime (`splash-sound.js`) into `src/styles/cosmos_theme.css`, `src/runtime/mw/08_cosmos_splash.js`, and `src/runtime/mw/09_cosmos_scene.js` as an opt-in 6th preset (`cosmos`: Dark Cosmos × Light Nebula) and cold-boot splash module wired into `antigravity-zh-enhanced`'s zero-CDP Settings UI and `app_storage.json` persistence, alongside quota-bar rate-limit backoff and weekly-quota non-downgrade guardrails.

---

## 3. Preserved MIT License Text

```text
MIT License

Copyright (c) 2026 Anarcadia (chuanban-antigravity-theme-patch)
Copyright (c) 2026 ghang (ghang-antigravity-local-ui)
Copyright (c) 2026 月上寒 / LLYSH-HANNARI (antigravity-Codex-Claude-effort-slider)
Copyright (c) 2026 0DNANCY (agy-claude-style)
Copyright (c) 2026 chimney / @wp3171216237 (dsh-TUI)
Copyright (c) 2026 Microqian2th (dsh-codex-effort-slider)
Copyright (c) 2026 rimesekai (antigravity-file-preview)
Copyright (c) 2026 yunjuanyunshu114-byte (antigravity-observer)
Copyright (c) 2026 gggGalvin (cosmo-dual)

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```
