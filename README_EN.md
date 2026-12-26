<p align="center">
  <a href="README.md">简体中文</a> | <strong>English</strong> | <a href="CHANGELOG.md">Changelog</a> | <a href="LICENSE">GPL-3.0 License</a> | <a href="THIRD_PARTY_NOTICES.md">Third-Party Notices</a>
</p>

# Google Antigravity 2.0+ macOS Theme & Enhancement Suite (v1.8.10)

<p align="center"><sub>Formerly <code>antigravity-zh-enhanced</code>, now renamed to <code>antigravity-theme-suite</code> (legacy URLs redirect automatically on GitHub and remain allowlisted by the in-app updater).</sub></p>

[![License: GPL v3](https://img.shields.io/badge/License-GPLv3-blue.svg)](LICENSE)

An open-source, deeply integrated **UI theme and enhancement suite** for Google Antigravity 2.0+ on macOS, licensed under **GNU GPL-3.0**. It integrates and adapts selected features from [Anarcadia/chuanban-antigravity-theme-patch](https://github.com/Anarcadia/chuanban-antigravity-theme-patch), [ghang/ghang-antigravity-local-ui](https://github.com/ghang/ghang-antigravity-local-ui), [RMvdesi/obsidian-prism](https://github.com/RMvdesi/obsidian-prism), [LLYSH-HANNARI/antigravity-Codex-Claude-effort-slider](https://github.com/LLYSH-HANNARI/antigravity-Codex-Claude-effort-slider), [yunjuanyunshu114-byte/antigravity-observer](https://github.com/yunjuanyunshu114-byte/antigravity-observer), and [gggGalvin/cosmo-dual](https://github.com/gggGalvin/cosmo-dual), along with cleanly rewritten native **Gemini Neko Assistant**, **Context Deep Observer**, **Context Ring Popup Enhancement**, **Inline Diff Preview**, **Omni Side-Pane Preview**, **Ambient Seasonal Effects**, **Cosmo Dual Theme (`Dark Cosmos × Light Nebula`)**, and **Cold-Boot Particle Splash** — featuring **zero external Node.js, zero CDP debug ports, zero background daemons, native default appearance**, and one-command lossless restoration.

> **📢 Major Direction Shift in `v1.8.00`: Legacy DOM Localization Retired — Now a Pure Theme & Enhancement Suite**  
> Thank you to everyone who followed this project from its early dictionary days! Because **Google has officially shipped built-in Chinese localization (e.g. Traditional Chinese `zh-TW`)** inside Antigravity, maintaining an invasive full-page DOM translation engine, dynamic regex bucketing, and Electron menu overrides has become redundant and introduces unnecessary runtime overhead and potential conflicts with official copy.  
> Starting with **`v1.8.00`**, we have **formally retired the patch's Chinese DOM localization layer**:
> - **Removed**: Legacy static dictionaries (`data/*`, `assets/dictionary.json`), dynamic regex rules (`assets/dynamic_regex.json`), full-page DOM `MutationObserver` translator, Electron native menu/dialog string replacement, and the redundant `[ EN | 中文 ]` switcher row (any legacy `i18n.override.json` in `patch_user/` is left untouched on disk and simply ignored).
> - **Native Official Locales**: Whatever language you select in official Antigravity settings (Traditional Chinese, English, etc.) renders completely natively with zero DOM translation overhead.
> - **Clean Chinese Enhancement UIs**: All patch-owned UIs (Settings drawer, live metrics, Context Observer, Neko widget, splash, updater) remain crisp Chinese and stay compatible with official multi-language selectors (`Usage / 用量 / 配額`, `檢視用量`, `低/中/高/特高/最高`, `佇列`, `選擇專案`, etc.).
> - **Deep Performance Overhaul & Stability Fixes in `v1.8.10`**: Rebuilt the Reasoning Effort Slider onto a **pure GPU `translate3d` compositing pipeline** (zero per-frame `clip-path`, zero gradient re-rasterization, zero global `:has()` selector storms, 240Hz `pointermove` rAF coalescing, Claude dither caching/throttling, and lighter `blur(8px)` Cosmo Dual menus), plus 5-site Orchestrator/multi-locale effort disambiguation, leak-free `enabled: false <-> true` hot-toggle lifecycle, `upstream_file_preview/` runtime mirroring, and SVG geometric fallback in `quota-bar.js` (full notes in [`CHANGELOG.md`](CHANGELOG.md)).

---

## 💻 Requirements

- **OS**: **macOS Desktop only** (Apple Silicon & Intel supported; the installer patches `/Applications/Antigravity.app` and uses native macOS `codesign` and `JavaScriptCore`).
- **Target App**: Official `/Applications/Antigravity.app` installed (adapted through `2.43.1`).
- **Runtime**: Built-in or installed `python3` (pure Python standard library — **no `pip` packages** and no Node.js required).

---

## ✨ Key Features & Visual Walkthrough

### 1. Lightweight Architecture, Official Locale Compatibility & Auto-Repatch

- **Retired Invasive DOM Localization**: Following Google's built-in multi-language support, the legacy full-page DOM dictionary engine, dynamic regexes, native menu string replacement, and redundant language switcher row have been removed for zero DOM translation overhead and clean compatibility with official `zh-TW`, `en`, and other locales; patch-owned enhancement panels remain clean Chinese.
- **Cross-Locale Hardening & Stability (`v1.8.00` / `v1.8.10`)**: Adapted through Antigravity `2.43.1`, covering Context Ring `Usage / 用量 / 配額`, Neko `2.41.1+` permission cards and Traditional Chinese buttons, Effort Slider `[data-testid="model-selector-view-usage"]` 300ms hover guard & 5-site CJK/Orchestrator effort disambiguation, language-agnostic SVG `path[d]` fallback in `quota-bar.js`, leak-free `enabled: false <-> true` hot toggling, and full `upstream_file_preview/` mirroring in `patch_runtime` (details in [`CHANGELOG.md`](CHANGELOG.md)).
- **Auto-Repatch & Deadlock Healing**: Includes TanStack Router settings modal deadlock healing, double-zoom shortcut guard, ASAR 4-byte alignment support, and the macOS "Restart to Update" signature bridge with a `~/.gemini/antigravity/patch_runtime/` local mirror (`autoRepatchOnUpdate`).

---

### 2. 6 Built-in Themes (Incl. Cosmo Dual) & Independent Font Picker

- Under **Settings → Appearance**, pick directly from **Native**, **Absolutely!**, **Morandi**, **✦ Light Nebula**, **Warm Paper Dark**, **Onyx Dark**, and **🪐 Dark Cosmos** (defaults to **Native** on fresh install), and expand **Patch Enhancements ›** below for **Follow System**, independent font pairing, Smart Enhancements, and the persistent Quota Bar — drawer expansion state persists across restarts via Electron `app_storage.json`.
- **🌌 Cosmo Dual Dynamic Theme (`v1.7.0` / `v1.7.1`)**: Dedicated **✦ Light Nebula (light)** and **🪐 Dark Cosmos (dark)** buttons let you enter either look in one click (or pair them automatically with **Follow System**), with WebGL shader + Canvas 2D fallback, 3-tier motion budget (`Static / Balanced / Immersive`), and background code rain toggle under **Smart Enhancements** (automatically disposes WebGL resources when switching to any other theme).
- **Independent Font Pairing**: Configure 4 independent font slots (**UI Font** / **Chat Body** / **Input Font** / **Code & Terminal**), 6 **Body Font Sizes** (`Default / 14 / 15 / 16 / 17 / 18`), and one-click **Reset**. Supports Apple **PingFang SC** out of the box and auto-scans custom fonts in `~/Library/Fonts/` and `/Library/Fonts/`.

<p align="center">
  <img src="docs/images/appearance-settings.jpg" alt="Appearance Settings & Independent Font Picker" width="680"/>
</p>

---

### 3. Smart Enhancements Hub, Cold-Boot Particle Splash & Unobtrusive In-App Self-Updater

- **Live Module Controls**: Every enhancement module can be toggled independently under **Settings → Appearance → Smart Enhancements** (all enabled on fresh install; existing user choices preserved on upgrade).
- **✨ Cold-Boot Particle Splash + Synthesized Sound (`v1.7.0`)**: Plays a 5-second particle convergence & orbital ring splash with Web Audio synthesized chime once per cold boot (click or press `Esc` to skip), with independent **Sound** and **Preview** controls under **Smart Enhancements**.
- **Unobtrusive Patch Update Badge (`v1.6.1+`)**: Silently checks GitHub for newer releases after launch (with rate-limit-resilient `releases.atom` and `version.json` fallbacks). Instead of interrupting with a startup popup, it lights up a subtle, 5-theme-adaptive badge on the sidebar **Settings** button and pins a highlight card at the top of **Smart Enhancements**; click **Update Now…** for verified download & post-quit reinstall (or set `modules.patchUpdateCheck: false` in `patch_user/config.json` to hide).

| Patch Enhancements Drawer (Top: Follow System, Fonts & Controls) | Patch Enhancements Drawer (Bottom: Ambient, Cosmos, Splash & Quota Bar) |
| :---: | :---: |
| <img src="docs/images/smart-enhancements.jpg" alt="Patch Enhancements Drawer Top" width="420"/> | <img src="docs/images/smart-enhancements-bottom.jpg" alt="Patch Enhancements Drawer Bottom & Quota Bar" width="420"/> |

---

### 4. Desktop Pixel Pets (`Dual Mascot`) + Free Screen Drag & Spring-Back

- Integrates `RMvdesi/obsidian-prism`'s pixel mascot rig (defaults to classic 2 pets: **Cat + Clawd**), adapted to all 5 dark/light themes. Customize `0–4` main pets (**Cat / Clawd / Codex / Deepy**) plus mini crabs via **Settings → Appearance → Smart Enhancements → Customize…** or **`⌥ Option + Right-Click`** (**`Shift + Right-Click`** quick-cycles presets).
- **Pet Drag Area (`v1.6.10`)**: Toggle between **Default Area** (stays on composer bar) and **Full Screen (Spring Back)** — drag pets anywhere across the window and watch them smoothly bounce back to the composer on release.

| Desktop Pixel Pets (Theme & Composer-Aware) | 3-Pet Close-Up Interaction (Cat / Clawd / Codex) |
| :---: | :---: |
| <img src="docs/images/desktop-pets.png" alt="Desktop Pixel Pets" width="430"/> | <img src="docs/images/desktop-pets-closeup.png" alt="Desktop Pixel Pets Close-Up" width="430"/> |

---

### 5. Gemini Neko Assistant & Context Deep Observer (`v1.6.20`)

- **Gemini Neko Assistant (`nekoAssistant`, independent of Desktop Pixel Pets)**: Integrates MIT 5-frame artwork and offline WAV sound effects from `yunjuanyunshu114-byte/antigravity-observer`, cleanly driven by the patch's zero-Sidecar main-process IPC:
  - Features **Purple** and **Heterochromia** skins with 5 state poses (`idle`, `eat`, `xd`, `grin`, `wait`), corner-snapping drag, size (64–180px) & opacity sliders, per-frame custom image/line/audio picker, and **cross-project confirmation alerts** when any conversation is waiting on permissions, terminal commands, questions, or artifact review.
- **Context Deep Observer (`contextObserver`)**: Right-click Neko → **Context Deep Observer** to switch across conversations and inspect **server context breakdown (`System / Tools / Chat`)**, **cache hit rate & `tok/s`**, **active-window tool usage**, **loaded `SKILL.md` & compaction summary**, **Heaviest Steps Top 5**, and **Frequent Read/Edited Files Top 5**.

| Gemini Neko Assistant & Dynamic Bubble | Context Deep Observer Modal |
| :---: | :---: |
| <img src="docs/images/neko-assistant.jpg" alt="Gemini Neko Assistant" width="320"/> | <img src="docs/images/context-observer.jpg" alt="Context Deep Observer" width="460"/> |

---

### 6. Ambient Seasonal Effects (`ambient`) + 3-Way Effect Area (`v1.6.10`)

- Choose from 4 theme-aware seasonal ambient overlays under **Settings → Appearance → Smart Enhancements → Ambient Seasonal Effects**, complete with interactive pixel-pet footprints and trails:
  - **❄️ Snow & Frost (`v1.6.30` 1:1 Official Physics Rebuild)**: Rounded-corner accumulating multi-sine snow drift linked to live context usage, procedural corner frost crystals that melt while typing and regrow when idle, plus pixel-pet snow kicks and footprints;
  - **✨ Stardust**: Soft glowing fireflies, aurora top glow, and starlight trails;
  - **🌸 Sakura**: Drifting cherry blossoms and petal trails;
  - **🍁 Autumn**: Warm autumn leaves and ember trails.
- **3-Way Ambient Effect Area (`ambientScope`)**: Switch live between **Chat Bottom (101px)**, **Official Area (tight input bar)**, or **Full Screen**.

<p align="center">
  <img src="docs/images/ambient-sakura-pets.png" alt="Full-Screen Sakura Ambient Effect with Resting Pixel Pets" width="760"/>
</p>

---

### 7. Pure-GPU Reasoning Effort Slider (`Codex` / `Claude` · Rebuilt in `v1.8.10`)

- Integrates the MIT `LLYSH-HANNARI` slider with a full **`v1.8.10`** rendering and multi-locale overhaul:
  - **Pure GPU Compositing**: Replaces per-frame `clip-path`, gradient rebuilds, and cascading CSS variables with a 3-layer `translate3d` reveal mask, static pre-baked gradients, and a dedicated `.ces-track-glow` compositing layer; removes global `body:has()` / `menuitem:has()` selector storms;
  - **Silky High-Refresh Dragging**: Coalesces 120Hz/240Hz `pointermove` bursts per `rAF`, disables CSS transitions and skips unchanged-detent React Fiber walks while dragging, caches & throttles Claude's 2D dither canvas (20fps drag / 30fps idle), and lowers open Cosmo Dual menu `backdrop-filter` to `blur(8px)`;
  - **Exact Geometry & Multi-Locale Accuracy**: Measures real track width on initial mount + repaints on `ResizeObserver`, keeps Codex starfield stage aligned when switching from Claude at the same effort ratio, and preserves localized effort labels across all 5 standard & Orchestrator DOM sites (`zh-TW` / `zh-CN` / `ja` / `ko` / `en`). Right-click the slider to customize animation and ticks.

| Gemini / Codex Stardust | Claude Pixel Dither |
| :---: | :---: |
| <img src="docs/images/effort-slider-gemini.png" alt="Reasoning Effort Slider Gemini Stardust" width="400"/> | <img src="docs/images/effort-slider-claude-dither.png" alt="Reasoning Effort Slider Claude Dither" width="400"/> |

---

### 8. Zero-CDP Main-Process Backend (Live Metrics, Context Ring Enhance, Quota Bar, Token Analytics & Previews)

Embeds backend capabilities directly into Antigravity's main process (`dist/patch_backend.js` using Electron's built-in `node:sqlite`) with zero external Node.js daemons or CDP ports:

- **Context Ring Popup Enhancement (`contextRingEnhance`, `v1.6.20`, monochrome polish in `v1.6.21`)**: Enabled by default under **Smart Enhancements**. Automatically hides the compact ring/hover tooltip on the composer pill and hides the official popup's built-in `Usage` section, converging **live turn metrics** (styled in the same restrained monochrome sans-serif layout as the native Context Window, with merged `Turn · Avg` cache hit and a full-width grayscale output split bar) and a collapsible **Deep Breakdown** (tool usage, loaded skills, heaviest steps Top 5) directly inside the official context ring popup with per-`cascadeId` metrics isolation.
- **Live Metrics Pill & Hover Card (`metrics`)**: Displays `TPS · TTFT · Out` inline with the composer model selector (toggling off Context Ring Enhance restores the ring & hover tooltip).
- **Persistent Model Quota Bar (`quota-bar` + `remote-metrics`)**: Titlebar pill (`#ag-titlebar-quota-pill`) and sidebar widget with remaining quota and reset countdown, auto-refreshing ~1s after each completed turn (`0` tokens), configurable **Idle Refresh** (`10s / 20s / 25s / 30s / 60s`), plus cross-window 600s rate-limit backoff (`429/401/403`), 15s manual cooldown, and weekly-quota non-downgrade protection.

| Context Ring Popup Enhancement | Expanded Deep Breakdown |
| :---: | :---: |
| <img src="docs/images/context-ring-popup.png" alt="Context Ring Popup Enhancement" width="410"/> | <img src="docs/images/context-ring-breakdown.jpg" alt="Context Ring Deep Breakdown" width="410"/> |

| Model Quota & Reset Countdown | Live Performance Metrics Card (Hover Mode) |
| :---: | :---: |
| <img src="docs/images/quota-popup.png" alt="Model Quota Popup" width="380"/> | <img src="docs/images/metrics-card.png" alt="Live Metrics Card" width="440"/> |

- **Token Analytics & API Reference Cost Estimator (`tokenAnalytics`)**: Built-in settings page showing daily heatmaps, per-model / pool / session breakdowns, a **Main vs. Subagent Token split bar**, cache hit rates, and a top **API reference cost bar** (one-click USD `$` / CNY `¥` toggle and cache-savings badge).

<p align="center">
  <img src="docs/images/token-analytics.jpg" alt="Token Analytics & API Cost Estimator" width="700"/>
</p>

- **Themed Context Menu, Inline Diff Preview & Omni Side-Pane Preview**:
  - Theme-aware Chinese context menus for chats, images, links, and file pills (**Preview in Side Pane**, **Insert as `@Mention`**, quick-open in Cursor/editor/browser);
  - **Inline Diff Preview (`v10:inline-diff:read`)**: Click file change badges (`+N -M`) in chat to expand/collapse workspace `git diff` inline;
  - **Omni Side-Pane Preview (`v10:omni:rpc`)**: Context menu or **`⌥ Option + Click`** previews Markdown/images/code/paths in the native right side pane (with slide-over drawer fallback) while blocking `.env`, SSH keys, and sensitive system paths.
  - **File Preview Side-Pane Plugin (`v0.5.6`)**: Automatically deployed to `~/.gemini/config/plugins/file-preview/` during patch installation, complementing Omni with high-fidelity previews for `.pptx`, `.docx`, `.xlsx`/`.xls`/`.csv`, large `.pdf`/audio/video (HTTP Range streaming), images, and sandboxed `.html`.

---

### 9. Post-Compaction Rehydration Hook & Next-Prompt Prediction Ghost Bar

- **Post-Compaction Context Rehydration Hook (`rehydrate_after_compact.py`)**: Automatically registers `ag-post-compact-rehydrate` in `~/.gemini/config/hooks.json` (`PreInvocation`) to redact and restore requirement timelines, recent turns, read/edited files, and `task.md` after long-context compaction (`CHECKPOINT`).
- **Next-Prompt Prediction Ghost Bar (`nextPrompt`)**: Subtle dashed suggestion bar above an empty composer using a zero-cost local engine by default (or official Gemini API when `nextPrompt.geminiApiKey` / `GEMINI_API_KEY` is configured). Protected by 8 safety gates (**`Tab`** / **Tab Fill** fills without auto-sending; `Esc` / `×` dismisses).

<p align="center">
  <img src="docs/images/next-prompt-ghost.jpg" alt="Next-Prompt Prediction Ghost Bar" width="760"/>
</p>

---

## 🌐 Official Locales & Optional Early Hook

- **Native Official UI**: This patch no longer rewrites official Antigravity text — whichever locale you pick in official settings (e.g. Traditional Chinese or English) displays natively, while patch-owned enhancement UIs remain crisp Chinese and stay compatible with official multi-language selectors and button labels.
- **Optional Document-Start Hook (`early_custom.js`)**: Power users may place an optional `early_custom.js` under `~/.gemini/antigravity/patch_user/` to run local logic at document start (not created by default, never overwritten on upgrades).

---

## 🚀 Quick Start (Install / Update / Verify / Restore)

### Option 1: Let Antigravity (AI) Install / Upgrade Automatically (Recommended for Beginners)

If you prefer not to run terminal commands manually, simply paste this repository URL into **Antigravity** and ask it to install or upgrade it for you:

```text
Please clone and install or upgrade to the latest version of the Antigravity Theme & Enhancement Suite from this repository following its README:
https://github.com/ChipsWang1226/antigravity-theme-suite
```

> Once installed, quit Antigravity completely with **`⌘ (Command) + Q`** and reopen it for the patch to take full effect.

### Option 2: Manual Clone & Install

```bash
git clone https://github.com/ChipsWang1226/antigravity-theme-suite.git
cd antigravity-theme-suite

# Install or upgrade to v1.8.10 (`v1.6.1+` can also be updated directly inside the app)
python3 antigravity_patcher.py install
```

> **Upgrading from an earlier version (e.g. `v1.6.x` / `v1.5.x` / `v1.4`)**:
> ```bash
> git pull && python3 antigravity_patcher.py install
> ```
> Then quit Antigravity completely with **`⌘ (Command) + Q`** and reopen it. See [`CHANGELOG.md`](CHANGELOG.md) for full release notes.

> **Personal Customization Layer (`~/.gemini/antigravity/patch_user/`)**  
> Running `python3 antigravity_patcher.py install` automatically initializes and maintains `config.json`, `custom.css`, and `custom.js` under `~/.gemini/antigravity/patch_user/` (plus optional document-start `early_custom.js` hook; includes `native` light / `onyx` dark presets, compact metrics, and the persistent quota bar) while preserving all of your personal customizations across upgrades.

> **Important**: After installing or restoring, quit Antigravity completely with **`⌘ (Command) + Q`** and reopen it for the patch to take full effect.

### 2. Status, Verification & Restore

```bash
# Check installed version, backup, and codesign status
python3 antigravity_patcher.py status

# Run integrity, patch_user hot-reload, syntax, and codesign checks
python3 antigravity_patcher.py verify

# Run built-in JavaScriptCore unit tests & component regression checks
python3 test_suite.py

# Losslessly restore the official English Antigravity desktop app
python3 restore_english.py

# Also reset Antigravity IDE language setting back to English (en):
python3 restore_english.py --ide
```

---

## 🔤 Fonts (Optional)

- This repository **intentionally excludes** large or licensed third-party font binaries.
- Works out of the box with macOS **PingFang SC** and default Antigravity fonts.
- You can drop custom fonts (e.g. `Sarasa Gothic SC`) into `~/Library/Fonts/` or `/Library/Fonts/`, and the patch backend will auto-detect them.

---

## 🛠️ Customization & Rebuilding Assets

- **Hot Customization**: Edit `custom.css`, `custom.js`, `config.json` (or optional `early_custom.js`) in `~/.gemini/antigravity/patch_user/` (keep the `__AG_PLUGIN_*__` and `__AG_QUOTA_BAR_GUARD_*__` markers intact).
- **Rebuild Assets**: `build_assets.py` is self-contained and builds `assets/` from modular sources in `src/`, `upstream_chuanban/`, and `upstream_ghang/`:

```bash
# Rebuild assets/* and run JavaScriptCore syntax verification
python3 build_assets.py

# Run full unit tests and performance benchmark
python3 test_suite.py
```

---

## 📁 Repository Structure

```text
.
├── version.json                  # Version metadata (current v1.8.10)
├── CHANGELOG.md                  # Release changelog & upgrade notes
├── docs/images/                  # Sectioned feature screenshots
├── src/                          # Modular patch sources (backend / runtime / plugins / styles)
├── upstream_chuanban/            # Upstream theme & rule snapshot (MIT)
├── upstream_ghang/               # Upstream quota bar & remote metrics snapshot (MIT)
├── upstream_prism/               # Upstream desktop pixel mascot rig & artwork (GPL-3.0)
├── upstream_effort_slider/       # Upstream original Codex/Claude effort slider (MIT)
├── upstream_file_preview/        # Upstream prebuilt File Preview Sidecar plugin (MIT)
├── upstream_neko/                # Upstream Gemini Neko 5-frame skins & offline WAV sounds (MIT)
├── assets/                       # Built patch assets
│   ├── theme.css                 # Three-stage theme & component stylesheet
│   ├── patch_backend.js          # Zero-CDP Electron main-process backend (SQLite, Inline Diff, Omni gateway)
│   ├── runtime_template.js       # Renderer runtime template
│   └── rehydrate_after_compact.py # Post-compaction context rehydration PreInvocation hook script
├── build_assets.py               # Self-contained asset build script (reads src/ + upstream_*)
├── antigravity_patcher.py        # Zero-dependency Python 3 installer CLI (install / verify / status / restore)
├── restore_english.py            # One-click restore to official English app.asar
├── test_suite.py                 # JavaScriptCore test suite & component regression checks
├── LICENSE                       # GNU General Public License v3.0 (GPL-3.0-only)
├── NOTICE                        # GPL-3.0 copyright & modification notices
├── THIRD_PARTY_NOTICES.md        # Third-party open-source attributions & license index
├── .gitignore
├── README.md                     # Chinese documentation
└── README_EN.md                  # English documentation
```

---

## 🙏 Credits & License

Open-sourced under the [**GNU General Public License v3.0 (GPL-3.0-only)**](LICENSE) (full copyright notices and third-party license details in [`NOTICE`](NOTICE) and [`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md)). Built with upstream components and inspiration from the following open-source projects (original licenses included in the repo):

- [RMvdesi/obsidian-prism](https://github.com/RMvdesi/obsidian-prism) (GPL-3.0) — Desktop pixel mascot engine and pixel artwork (`upstream_prism/dual-mascot-rig.js`, `mascot-hop-transition.js`; see [`upstream_prism/LICENSE`](upstream_prism/LICENSE) and [`upstream_prism/NOTICE`](upstream_prism/NOTICE))
- [LLYSH-HANNARI/antigravity-Codex-Claude-effort-slider](https://github.com/LLYSH-HANNARI/antigravity-Codex-Claude-effort-slider) (MIT) — Original Codex / Claude reasoning effort slider (see [`upstream_effort_slider/LICENSE`](upstream_effort_slider/LICENSE))
- [Anarcadia/chuanban-antigravity-theme-patch](https://github.com/Anarcadia/chuanban-antigravity-theme-patch) (MIT) — Theme system, WeakMap bilingual switching, metrics pill, Token Analytics, context menu, and extended dictionary (see [`upstream_chuanban/LICENSE`](upstream_chuanban/LICENSE))
- [ghang/ghang-antigravity-local-ui](https://github.com/ghang/ghang-antigravity-local-ui) (MIT) — Persistent quota bar and remote metrics plugin (see [`upstream_ghang/LICENSE`](upstream_ghang/LICENSE))
- [rimesekai/antigravity-file-preview](https://github.com/rimesekai/antigravity-file-preview) (MIT) — Side-pane local file preview plugin for PPT/Word/Excel/PDF/media/images/HTML (see [`upstream_file_preview/LICENSE`](upstream_file_preview/LICENSE))
- [yunjuanyunshu114-byte/antigravity-observer](https://github.com/yunjuanyunshu114-byte/antigravity-observer) (MIT) — Gemini Neko 5-frame skins, offline WAV sound assets, and Context Observer reference (see [`upstream_neko/LICENSE`](upstream_neko/LICENSE))
- [gggGalvin/cosmo-dual](https://github.com/gggGalvin/cosmo-dual) (MIT) — Dual Cosmos (`Dark Cosmos × Light Nebula`) WebGL shader, interactive code rain, 5s particle splash & Web Audio synthesized chime, and quota-bar backoff guardrail reference (see [`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md))
- Thanks also to `0DNANCY/agy-claude-style`, `wp3171216237/dsh-TUI`, `Microqian2th/dsh-codex-effort-slider`, and the early base localization dictionary maintainers and community contributors (see [`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md); if any attribution is missing, please feel free to open an issue).

---

## ⚠️ Disclaimer

- This is an unofficial community theme and UI enhancement tool, not affiliated with Google or the Antigravity team.
- Installation modifies `/Applications/Antigravity.app/Contents/Resources/app.asar` locally with ad-hoc codesigning (`codesign --force --deep --sign -`) while keeping an official `app.asar.bak` backup. You can restore anytime via `python3 restore_english.py` or by reinstalling the official app.
- Use at your own discretion.
