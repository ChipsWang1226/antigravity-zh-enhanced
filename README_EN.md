<p align="center">
  <a href="README.md">简体中文</a> | <strong>English</strong> | <a href="CHANGELOG.md">Changelog</a> | <a href="LICENSE">GPL-3.0 License</a> | <a href="THIRD_PARTY_NOTICES.md">Third-Party Notices</a>
</p>

# Google Antigravity 2.0+ macOS Chinese Localization & UI Enhancement Patch (v1.6.1)

[![License: GPL v3](https://img.shields.io/badge/License-GPLv3-blue.svg)](LICENSE)

An open-source, deeply integrated Chinese localization and UI enhancement patch for Google Antigravity 2.0+ on macOS, now licensed under **GNU GPL-3.0**. Built upon a curated **hybrid localization dictionary and dynamic regex rules**, this project integrates and adapts selected features from [Anarcadia/chuanban-antigravity-theme-patch](https://github.com/Anarcadia/chuanban-antigravity-theme-patch), [ghang/ghang-antigravity-local-ui](https://github.com/ghang/ghang-antigravity-local-ui), [RMvdesi/obsidian-prism](https://github.com/RMvdesi/obsidian-prism), and [LLYSH-HANNARI/antigravity-Codex-Claude-effort-slider](https://github.com/LLYSH-HANNARI/antigravity-Codex-Claude-effort-slider), along with cleanly rewritten native **Inline Diff Preview** and **Omni Side-Pane Preview** — featuring **zero external Node.js, zero CDP debug ports, zero background daemons, native default appearance, strict English exemptions for technical terms**, and one-command lossless restoration.

---

## 📸 Screenshots

| Desktop Pixel Pets (Default 2 Pets: Cat + Clawd, Theme-Aware) | Smart Enhancements Toggles & Mascot Customizer (`v1.6`) |
| :---: | :---: |
| <img src="docs/images/desktop-pets.png" alt="Desktop Pixel Pets" width="440"/> | <img src="docs/images/smart-enhancements-v1.6.jpg" alt="Smart Enhancements Settings" width="400"/> |

| Reasoning Effort Slider · Gemini / Codex Stardust | Reasoning Effort Slider · Claude Pixel Dither |
| :---: | :---: |
| <img src="docs/images/effort-slider-gemini.png" alt="Reasoning Effort Slider Gemini Stardust" width="380"/> | <img src="docs/images/effort-slider-claude-dither.png" alt="Reasoning Effort Slider Claude Dither" width="380"/> |

| Appearance Settings & Independent Font Picker | Token Analytics & API Cost Estimator |
| :---: | :---: |
| <img src="docs/images/appearance-settings.jpg" alt="Appearance Settings & Font Picker" width="420"/> | <img src="docs/images/token-analytics.jpg" alt="Token Analytics & API Cost Estimator" width="420"/> |

| Model Quota & Reset Countdown | Live Performance Metrics Card |
| :---: | :---: |
| <img src="docs/images/quota-popup.png" alt="Model Quota Popup" width="360"/> | <img src="docs/images/metrics-card.png" alt="Live Metrics Card" width="420"/> |

| Next-Prompt Prediction Ghost Bar (Local Engine · Tab Fill Only) |
| :---: |
| <img src="docs/images/next-prompt-ghost.jpg" alt="Next-Prompt Prediction Ghost Bar" width="760"/> |

---

## 💻 Requirements

- **OS**: **macOS Desktop only** (Apple Silicon & Intel supported; the installer patches `/Applications/Antigravity.app` and uses native macOS `codesign` and `JavaScriptCore`).
- **Target App**: Official `/Applications/Antigravity.app` installed.
- **Runtime**: Built-in or installed `python3` (pure Python standard library — **no `pip` packages** and no Node.js required).

---

## ✨ Key Features (v1.6.1)

1. **Zero-CDP Native Main-Process Backend (using Electron's built-in `node:sqlite`)**:
   - Embeds backend capabilities directly into Antigravity's main process (`dist/patch_backend.js`) with zero external daemon processes or CDP ports:
     - **Live Metrics Pill (`metrics`)**: Displays `TPS · TTFT · Context Ring · Out` inline with the composer model selector, plus a hover detail card.
     - **Token Analytics & API Cost Estimator (`tokenAnalytics`, `v1.5`)**: Built-in settings page showing daily usage heatmaps, breakdowns by model/quota pool/session, and cache hit rates; `v1.5` adds a top **API reference cost bar** (one-click USD `$` / CNY `¥` toggle, cache-savings badge, and per-model cost column) covering Gemini 4 (Argon / Carbon / Hydrogen / Neon), Gemini 3.8 Flash, Claude, and GPT public pricing.
     - **Themed Chinese Context Menu (`contextMenu`)**: Theme-aware context menus for chats, images, links, and file pills, with quick-open actions in Cursor/editors/browser plus seamlessly unified **Omni Side-Pane Preview** and **`@Mention` Insert** actions.
     - **Native Inline Diff Preview & Omni Side-Pane Preview**: Cleanly rewritten from scratch directly inside the main-process IPC (`v10:inline-diff:read` / `v10:omni:rpc`) and a token-authenticated `127.0.0.1` loopback gateway, adapting to all 5 dark/light themes and `[ EN | 中文 ]`: expand/collapse workspace `git diff` inline under file pills, or preview Markdown/images/code/paths in the native Browser Side Pane (with slide-over drawer fallback) via context menu or **`⌥ Option + Click`**, while strictly blocking `.env`, SSH keys, and sensitive system paths.
2. **`~/.gemini/antigravity/patch_user/` Hot-Reload Customization, Persistent Quota Bar & Smart Enhancements**:
   - Automatically initializes `config.json`, `custom.css`, `custom.js`, `i18n.override.json`, and `rehydrate_after_compact.py` with ~1s debounce hot-reload (no `app.asar` repackaging required; automatically migrates legacy `v10_user/` configs).
   - Built-in **Persistent Model Quota Bar (`quota-bar` + `remote-metrics`)**: Titlebar pill (`#ag-titlebar-quota-pill`) and sidebar widget showing real-time remaining quota per pool, integrated with the **`[ EN | 中文 ]`** toggle and `#ag-ui-widgets` style guard. Since `v1.5.2`, quota is force-refreshed ~1s after each finished turn (reads local data only, zero tokens), and **Settings → Appearance** adds an **Idle Refresh** segmented control (`10s / 20s / 25s / 30s / 60s`, default `30s`, hot-applied and persisted).
   - **Desktop Pixel Pets (Dual Mascot) + Customizer Modal**: Integrates `RMvdesi/obsidian-prism`'s pixel mascot engine (defaults to classic 2 pets: Cat + Clawd), adapts to all 5 dark/light themes, and lets you customize 0–4 main pets (Cat / Clawd / Codex / Deepy) plus mini crabs via **Settings → Appearance → Smart Enhancements → Customize…** or **`⌥ Option + Right-Click`** on any pet (**`Shift + Right-Click`** quick-cycles presets).
   - **Original Reasoning Effort Slider (Codex / Claude)**: Integrates the original MIT `LLYSH-HANNARI` slider with dedicated rendering performance fixes (cached animation-frame Fiber snapshots, scoped DOM observation, and removal of expensive per-particle blur shadows).
   - **Unobtrusive In-App Patch Update Badge & One-Click Self-Updater (`v1.6.1`)**: Silently checks GitHub for newer releases after launch (with rate-limit-resilient `releases.atom` and `version.json` fallbacks). Instead of interrupting with a startup popup, it shows a subtle badge matched to your active theme on the sidebar **Settings** button and pins a highlight row at the top of **Settings → Appearance → Smart Enhancements**; clicking **Update Now…** opens the full release-notes modal with verified download & post-quit reinstall.
   - **Post-Compaction Context Rehydration Hook (`v1.5`)**: Auto-deploys `rehydrate_after_compact.py` and incrementally registers `ag-post-compact-rehydrate` as a `PreInvocation` hook in `~/.gemini/config/hooks.json`. After long-context compaction (`CHECKPOINT`), it automatically redacts and restores the requirement timeline, recent turns, read/edited files, and `task.md`; toggleable under **Settings → Appearance → Smart Enhancements**.
   - **Next-Prompt Prediction Ghost Bar (`v1.5`)**: Displays a subtle dashed suggestion bar above an empty composer using a zero-cost local rule engine by default (focused on `task.md` TODOs, single-step offers, and unresolved tool errors, so casual Q&A triggers sparingly); for smart semantic predictions, configure `nextPrompt.geminiApiKey` in `~/.gemini/antigravity/patch_user/config.json` (or `GEMINI_API_KEY`) to enable the official Gemini API. Protected by 8 safety gates (**`Tab`** / **Tab Fill** fills without auto-sending; `Esc` / `×` dismisses). All smart enhancement modules (Desktop Pixel Pets, Reasoning Effort Slider, Inline Diff Preview, Omni Side-Pane Preview, Context Rehydration Hook, Next-Prompt Prediction) have independent live toggles under **Settings → Appearance → Smart Enhancements** persisted across restarts (enabled by default on fresh install; existing user choices preserved on upgrade).
3. **Independent Font Picker & Native Apple PingFang SC Support**:
   - Under **Settings → Appearance → Independent Font Pairing**, configure 4 independent font slots (**UI Font** / **Chat Body** / **Input Font** / **Code & Terminal**), 6 **Body Font Sizes** (`Default / 14 / 15 / 16 / 17 / 18`), and a one-click **Reset**.
   - Supports Apple **PingFang SC** out of the box and automatically scans custom `.ttf/.otf/.ttc` fonts in `~/Library/Fonts/` and `/Library/Fonts/`.
4. **3,908 Hybrid Static Entries + 438 Bucketed Dynamic Regex Rules**:
   - High-precision hybrid localization with upstream Swarm workspace, Voice, `/btw`, Antigravity 2.33+ slash commands (`/goal`, `/deep`, `/review`, `/teamwork`), built-in skill menus, plus Antigravity `2.36 / 2.37` model selector redesign, upgrade buttons (`Upgrade`, `Upgrade to AI Pro / Ultra / Plus`), Floating Composer live status bar, and voice call summary states.
5. **Lossless `WeakMap` Bilingual Toggle & 5 Built-in Themes**:
   - Instant zero-restart **`[ EN | 中文 ]`** switching under **Settings → Appearance**, plus 5 themes (**Native**, **Absolutely!**, **Morandi**, **Warm Paper Dark**, **Onyx Dark**) and **Follow System** toggle (defaults to **Native** on fresh install).
6. **Native Client Fixes & Auto-Update Resilience**:
   - Includes TanStack Router settings modal deadlock healer, double-zoom shortcut guard, smart ellipsis/apostrophe/punctuation normalization, and 14 native macOS tray/menu localizations.
   - Built-in macOS "Restart to Update" official-signature bridge with post-update auto-repatch (`v1.5.1` adds a `~/.gemini/antigravity/patch_runtime/` local mirror, rollback on failure, and `autoRepatchOnUpdate` config toggle; `v1.5.3` fixes ASAR 4-byte alignment for Antigravity `2.37.0+`, Floating Composer expanded top-corner UI clipping, and `i18n.override.json` exemption propagation — see [`CHANGELOG.md`](CHANGELOG.md)). If auto-repatch is disabled or you reinstall manually, re-running `install` refreshes `app.asar.bak` and reapplies the patch.

---

## 🛡️ Hybrid Mode English Exemptions

To keep core controls intuitive and protect user workspaces from accidental translation, the following items **remain in English**:

- **Sandbox Mode Buttons**: `Turbo`, `Auto`, `Auto (Preview)`.
- **Top-Right Action Button**: `Open IDE`.
- **Brands & Proper Nouns**: `Drive`, `Google Drive`, model names (e.g. `Orchestrator (Neon)`, `Gemini 3.8 Flash (Medium)`), and thinking effort levels (`Minimal`, `Low`, `Medium`, `High`, `Extra High`). Common actions and quota labels inside `Add Context (+)` and the usage popup are localized.
- **User Content & Custom Widgets**: Project names, macOS system folders (`Documents`, `Downloads`), code blocks, terminals, input text, `[data-ag-quota-ui]`, and `[data-ag-font-ui]`, while keeping compact relative timestamps (e.g. `5m 前`).

---

## 🚀 Quick Start (Install / Update / Verify / Restore)

### Option 1: Let Antigravity (AI) Install / Upgrade Automatically (Recommended for Beginners)

If you prefer not to run terminal commands manually, simply paste this repository URL into **Antigravity** and ask it to install or upgrade it for you:

```text
Please clone and install or upgrade to the latest version of the Antigravity Chinese localization & UI enhancement patch from this repository following its README:
https://github.com/ChipsWang1226/antigravity-zh-enhanced
```

> Once installed, quit Antigravity completely with **`⌘ (Command) + Q`** and reopen it for the patch to take full effect.

### Option 2: Manual Clone & Install

```bash
git clone https://github.com/ChipsWang1226/antigravity-zh-enhanced.git
cd antigravity-zh-enhanced

# Install or upgrade to v1.6.1 (future updates can also be applied directly inside the app)
python3 antigravity_patcher.py install
```

> **Upgrading from an earlier version (e.g. `v1.6` / `v1.5.x` / `v1.4`)**:
> ```bash
> git pull && python3 antigravity_patcher.py install
> ```
> Then quit Antigravity completely with **`⌘ (Command) + Q`** and reopen it. See [`CHANGELOG.md`](CHANGELOG.md) for full release notes.

> **Optional: Use Preset Customization Only (`patch_user/`)**  
> This repository also includes a ready-to-use `patch_user/` preset (`config.json`, `custom.css`, `custom.js`, `i18n.override.json`). If you already have a compatible patcher installed and only want the theme preset (`native` light / `onyx` dark, compact metrics, and quota bar), copy it directly to `~/.gemini/antigravity/patch_user/`:
> ```bash
> mkdir -p ~/.gemini/antigravity/patch_user
> cp -r patch_user/* ~/.gemini/antigravity/patch_user/
> ```

> **Important**: After installing or restoring, quit Antigravity completely with **`⌘ (Command) + Q`** and reopen it for the patch to take full effect.

### 2. Status, Verification & Restore

```bash
# Check installed version, backup, and codesign status
python3 antigravity_patcher.py status

# Run integrity, patch_user hot-reload, syntax, and codesign checks
python3 antigravity_patcher.py verify

# Run built-in JavaScriptCore unit tests & 10,000-node DOM benchmark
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

- **Hot Customization**: Edit `custom.css`, `custom.js`, `i18n.override.json`, or `config.json` in `~/.gemini/antigravity/patch_user/` (keep the `__AG_PLUGIN_*__` and `__AG_QUOTA_BAR_GUARD_*__` markers intact).
- **Rebuild Assets**: `build_assets.py` is self-contained and builds `assets/` from `data/`, `upstream_chuanban/`, and `upstream_ghang/`:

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
├── version.json                  # Version metadata (current v1.6.1)
├── CHANGELOG.md                  # Release changelog & upgrade notes
├── data/                         # Base hybrid dictionary & dynamic regex sources
│   ├── base_dictionary.json      # 3,149 base hybrid entries
│   └── base_regex.json           # 434 base dynamic regex templates
├── upstream_chuanban/            # Upstream theme & rule snapshot (MIT)
├── upstream_ghang/               # Upstream quota bar & remote metrics snapshot (MIT)
├── upstream_prism/               # Upstream desktop pixel mascot rig & artwork (GPL-3.0)
├── upstream_effort_slider/       # Upstream original Codex/Claude effort slider (MIT)
├── patch_user/                   # Preset theme & quota bar config (optional standalone use)
├── assets/                       # Built patch assets
│   ├── dictionary.json           # 3,908 merged static entries
│   ├── dynamic_regex.json        # 438 bucketed dynamic regex templates
│   ├── theme.css                 # Three-stage theme & component stylesheet
│   ├── patch_backend.js          # Zero-CDP Electron main-process backend (SQLite, Inline Diff, Omni gateway)
│   ├── runtime_template.js       # Renderer runtime template
│   └── rehydrate_after_compact.py # Post-compaction context rehydration PreInvocation hook script
├── build_assets.py               # Self-contained asset build script
├── antigravity_patcher.py        # Zero-dependency Python 3 installer CLI (install / verify / status / restore)
├── restore_english.py            # One-click restore to official English app.asar
├── test_suite.py                 # JavaScriptCore test suite & 10,000-node benchmark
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
- Thanks also to `0DNANCY/agy-claude-style`, `wp3171216237/dsh-TUI`, `Microqian2th/dsh-codex-effort-slider`, and the early base localization dictionary maintainers and community contributors (see [`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md); if any attribution is missing, please feel free to open an issue).

---

## ⚠️ Disclaimer

- This is an unofficial community localization and UI enhancement tool, not affiliated with Google or the Antigravity team.
- Installation modifies `/Applications/Antigravity.app/Contents/Resources/app.asar` locally with ad-hoc codesigning (`codesign --force --deep --sign -`) while keeping an official `app.asar.bak` backup. You can restore anytime via `python3 restore_english.py` or by reinstalling the official app.
- Use at your own discretion.
