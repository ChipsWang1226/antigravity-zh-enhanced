# 更新日志 / Changelog

本项目遵循语义化迭代版本号规则，由根目录 [`version.json`](version.json) 统一管理版本与构建标识（`buildId`）。

All notable changes to **antigravity-zh-enhanced** are documented in this file.

---

## [v1.4.0] - 2026-12-01 (`20261201-v1.4`)

### ✨ 新增与修复（Added & Fixed）

- **修复 macOS 重签补丁下右上角「重启以更新 (Restart to Update)」按钮闪现后消失且无法更新的问题**：
  - 补丁重签后的应用带有本地 ad-hoc `cdhash`，导致原生 Squirrel.Mac 在 `update-downloaded` 后校验官方更新包签名时误判失败并清除更新就绪状态。
  - `assets/patch_backend.js`（由 `build_assets.py` 构建，挂载于 `initPatchBackend()`）新增 `setupAdhocMacUpdaterBridge`：
    - 通过 `Object.defineProperty` 将 `autoInstallOnAppQuit` 锁定为 `false`，阻止 Squirrel.Mac 误触发校验并保留右上角「重启以更新」按钮常驻；下载完成后在下一轮事件循环立即调用 `closeServerIfExists()` 释放未使用的本地 Squirrel 代理端口。
    - 接管 `updater.quitAndInstall()`：点击「重启以更新」时校验已下载的官方 `.zip` 更新包路径及目标应用目录写入权限；在权限为 `0700` 的独立临时目录中解包，并调用 `/usr/bin/codesign --verify --deep --strict -R` 强制验证 Google LLC 官方 Developer ID 签名（`identifier "com.google.antigravity"`，Team ID `EQHXZ8M8AV`）。
    - 官方签名完整校验通过后，由脱管脚本（`buildMacPostQuitUpdateScript`）等待主进程退出、原子替换 `.app`（替换失败时自动从 `.update-old.$$` 回滚恢复）、清理 `pending/` 更新缓存并重新启动新版客户端；若校验失败或权限不足则安全中止且不改动当前应用。
- **校验与自动化测试增强**：
  - `antigravity_patcher.py verify` 新增 **`3b`** 检查项，校验 `dist/patch_backend.js` 内 macOS 官方签名校验更新桥接的关键标识（`setupAdhocMacUpdaterBridge`、`OFFICIAL_GOOGLE_CODESIGN_REQ`、`EQHXZ8M8AV`、`buildMacPostQuitUpdateScript`、`autoInstallOnAppQuit`）。
  - 同步清理 `antigravity_patcher.py verify` 禁译防泄漏列表中的过期条目（移除 `v1.3` 已放开汉化的 `Add Context` 菜单及模型配额弹窗词条），并更新静态词典计数说明为 `3,887` 条。
  - `test_suite.py` 新增 JavaScriptCore 更新桥接单元测试（`MAC_UPDATER_LOCK_OK`）及脱管更新脚本 `/bin/sh -n` 语法校验（`MAC_UPDATER_SCRIPT_SYNTAX_OK`）。

### 🚀 安装与升级指南（Install & Upgrade Guide）

- **方式一：直接发给 Antigravity（AI）全自动安装 / 升级（最推荐，小白零门槛）**：
  如果你不熟悉终端命令，直接把下面这段话发给 **Antigravity**，让它帮你全自动拉取、安装或升级到最新版：
  ```text
  请帮我下载并安装/升级到这个仓库最新版本的 Antigravity 汉化与美化补丁（按 README 步骤执行）：
  https://github.com/ChipsWang1226/antigravity-zh-enhanced
  ```
- **方式二：终端手动升级（从 `v1.3.0` 升级至 `v1.4.0`）**：
  ```bash
  git pull
  python3 antigravity_patcher.py install
  ```
  完成后按 **`⌘ (Command) + Q`** 彻底退出 Antigravity 并重新打开即可生效（原有 `~/.gemini/antigravity/patch_user/` 定制配置、主题配色与独立字体设置均自动保留）。
- **使用「重启以更新」升级官方客户端后**：
  - 经过上述签名桥接更新为全新官方原版后，只需重新运行一次 `python3 antigravity_patcher.py install`（或发给 AI 帮你重装），补丁器会自动识别新版 `app.asar`、同步刷新纯净备份 `app.asar.bak` 并恢复中文增强补丁。

### English Summary

- **Fixed**: Resolved the issue on ad-hoc codesigned macOS builds where the top-right **"Restart to Update"** button flashed and disappeared because Squirrel.Mac rejected the official update package against the patched app's ad-hoc `cdhash`.
- **Added (`patch_backend.js` / `build_assets.py`)**: Introduced `setupAdhocMacUpdaterBridge` inside `initPatchBackend()`. It locks `autoInstallOnAppQuit` to `false`, closes idle Squirrel local proxy sockets after `update-downloaded`, and replaces `quitAndInstall()` with a strict pipeline: unpacks the downloaded official `.zip` into an isolated `0700` staging directory, verifies the full bundle against Google LLC's official Developer ID codesign requirement (`com.google.antigravity`, Team ID `EQHXZ8M8AV`) using `/usr/bin/codesign --verify --deep --strict`, and spawns a detached script (`buildMacPostQuitUpdateScript`) to atomically swap `.app` with rollback protection, clear `pending/` cache, and relaunch.
- **Verification & Tests**: Added check `3b` to `antigravity_patcher.py verify`, removed outdated `Add Context` / quota items from `forbidden_leaks`, updated the documented static dictionary count to 3,887 entries, and added JavaScriptCore (`MAC_UPDATER_LOCK_OK`) + `/bin/sh -n` (`MAC_UPDATER_SCRIPT_SYNTAX_OK`) coverage in `test_suite.py`.
- **Install / Upgrade**:
  - **Recommended for Beginners (AI Auto-Install/Upgrade)**: Paste this prompt directly to **Antigravity**:
    `Please clone and install or upgrade to the latest version of the Antigravity Chinese localization & UI enhancement patch from this repository following its README: https://github.com/ChipsWang1226/antigravity-zh-enhanced`
  - **Manual Terminal**: Run `git pull && python3 antigravity_patcher.py install`, then restart Antigravity completely with `⌘ + Q`. After any future official update via **Restart to Update**, re-run `python3 antigravity_patcher.py install` to refresh `app.asar.bak` and reapply the patch.

---

## [v1.3.0] - 2026-11-27 (`20261127-v1.3`)

- **首个 GitHub 公开版本（Initial Public Release）**：
  - 修复顶栏配额胶囊（`#ag-titlebar-quota-pill`）样式失效与 SVG 圆环黑圆错位问题（`#ag-ui-widgets` 内置防退化护盾 + `SVG fill="none"` 显式加固）。
  - 补齐 Antigravity 2.33+ `/goal`、`/deep`、`/review`、`/teamwork` 及内置技能斜杠命令汉化，融合 **3,887** 条混合模式静态词典与 **434** 条首字符分桶动态正则。
  - 提供中英文双语文档（`README.md` / `README_EN.md`）、效果图预览（`docs/images/`）及可选 `patch_user/` 预设配置目录。
- **English**: First public GitHub release featuring titlebar quota pill hardening (`#ag-ui-widgets` + `fill="none"`), Antigravity 2.33+ slash command & built-in skill localization, 3,887 static entries + 434 dynamic regex rules, zero-CDP native backend, WeakMap bilingual toggle, 5 themes, independent font picker, bilingual docs, and `patch_user/` preset.

---

## 历史里程碑 / Earlier Milestones (`v0.1 – v1.2`)

- **`v1.2`** *(原 V10.2)*：外观设置新增「**独立字体搭配**」面板（彻底解耦配色主题）、原生苹果 **苹方 (`PingFang SC`)** 支持与本机字体目录自动扫描。
- **`v1.1`** *(原 V10.1)*：零 CDP 主进程后端（实时指标胶囊、Token 消耗分析、主题中文右键菜单）、配套字体、`~/.gemini/antigravity/patch_user/` 热更新定制层与常驻配额条。
- **`v1.0`** *(原 V10)*：融合 `WeakMap` 无损双语秒切、5 套精选主题、默认保持官方原版外观与 TanStack Router 死锁 / 防双倍缩放快捷键修复。
- **`v0.1 – v0.9`** *(原 V1–V9)*：混合模式汉化词库与动态正则引擎奠基迭代。

[v1.4.0]: https://github.com/ChipsWang1226/antigravity-zh-enhanced/compare/v1.3.0...v1.4.0
[v1.3.0]: https://github.com/ChipsWang1226/antigravity-zh-enhanced/releases/tag/v1.3.0
