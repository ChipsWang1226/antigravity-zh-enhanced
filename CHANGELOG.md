# 更新日志 / Changelog

本项目遵循语义化迭代版本号规则，由根目录 [`version.json`](version.json) 统一管理版本与构建标识（`buildId`）。

All notable changes to **antigravity-theme-suite** (formerly **antigravity-zh-enhanced**) are documented in this file.

---

## [v1.8.10] - 2026-12-26 (`20261226-v1.8.10`)

### ⚡ 推理等级滑块纯 GPU 合成重构与宇宙主题菜单流畅度大幅提升

- **纯 GPU `translate3d` 揭露遮罩 + 静态预烘焙渐变**（`antigravity_patcher.py`）：
  - 彻底移除拖动热路径中每帧重建 `linear-gradient(...)`、重栅格化 `clip-path: inset(...)` 以及改写父级 CSS 变量（`--ces-fill` / `--ces-p` / `--ces-energy`）引发的子树样式重算；改为 `.ces-reveal-clip > .ces-reveal-mask > .ces-reveal-inner` 三层纯 GPU `translate3d` 揭露合成，渐变背景仅在切换模型或档位区间时生成一次，并修正 `ePct >= 100` 尾色重叠与含 `Off` 首档模型的 Claude 中档配色。
  - 新增独立 `.ces-track-glow` 外发光 GPU 合成层（置于 `.ces-reveal-clip` 外层，支持 Codex / Claude 双主题色），在不依赖 `--ces-energy` CSS 变量的前提下完整保留高档位轨道外围呼吸紫光。
- **消除全局 `:has()` 选择器风暴与高刷拖动卡顿**（`antigravity_patcher.py`、`src/styles/cosmos_theme.css`）：
  - 将全局 `body:has(.ces-ag-panel-enhanced)` 与 9 处 `[role='menuitem']:has([data-testid='model-selector-effort-group'])` 替换为轻量 `body.ces-ag-has-panel` 类名与行级 `[data-ces-has-effort-group='1']` 属性标记（菜单关闭时自动回收）。
  - 拖动 `pointermove` 接入 `requestAnimationFrame` 合帧（120Hz/240Hz 鼠标/触控板同帧合并，卸载时自动 `cancelAnimationFrame`），拖动期打标 `data-ces-dragging="1"` 临时关闭过渡动画并跳过未跨档位时的 `getLiveContext()` 全量 React Fiber 遍历。
  - 优化 Claude 像素抖动画布：缓存 2D Canvas Context 与行级波形参数、修正限帧时间戳顺序（拖动中 20fps / 空闲 30fps）并改为单次全宽 `clearRect` 防止拖影。
  - 将宇宙双境（Cosmo Dual）打开态下拉菜单 `[role="menu"][data-open]` 的 `backdrop-filter` 从 `blur(22px)` 降载至 `blur(8px)`，大幅减轻滑块拖动时的合成层重绘压力（设置窗口与对话框仍保持 `blur(22px)`）。
- **滑块几何、星尘同步与多语言 5 处位置全面修复**（`antigravity_patcher.py`）：
  - 首次挂载前调用 `refreshTrackRectCache()` 实测轨道真实像素宽度，并在 `trackResizeObserver` 与 `window.resize` 尺寸变化时即时重刷 `translate3d`，彻底解决非 `280px` 宽度菜单首帧圆钮与填充条偏移/越界问题。
  - 修复在已打开菜单中由 Claude 原地切换至同档位比例 `p` 的 Gemini/Codex 模型时，`starsStageEl` 星尘舞台位移停留在 `0px` 未同步的视觉瑕疵。
  - `findViewUsageTrigger()` 优先通过官方稳定 `[data-testid="model-selector-view-usage"]` 命中，再以英 / 繁中 / 简中 / 日 / 韩精确文案兜底（300ms 悬停防误触）。
  - 新增 `resolveEffortDisplayForDom()` 与 CJK 单字消歧，覆盖普通模型及 Orchestrator 顶栏触发器、菜单主行与二级子菜单规划器行全部 5 处 DOM 显示点，支持繁中 / 简中 / 日语 / 韩语而不误切含「高/中/低」字样的模型名称。

### 🛡️ 热禁用 / 热恢复完整闭环、镜像补齐与配额条加固

- **`enabled: false <-> true` 热切换防自复活与零泄漏闭环**（`src/runtime/patches/runtime_tail.js`、`src/runtime/patches/composer_tray_sync.js`、`build_assets.py`）：
  - 为 `patchMain`、`syncChuanbanPreset`、外观扫描、托盘同步器与全部 IPC/DOM 回调加入 `window.__ag_runtime_disabled_hot` 守卫，彻底阻断热禁用后的异步自复活；同时清理 `#ag-user-plugin-widgets`、`data-ag-composer-tray` / `data-ag-has-tray` 并解绑 `composer_tray_sync` 的 3 个 `document` 捕获监听器。
  - 将 `v10:user-config:updated` 配置监听器的清理句柄 `__ag_config_ipc_cleanup_fn` 从业务清理数组 `__ag_cleanup_fns` 中独立分离；当运行中把 `patch_user/config.json` 改回 `enabled: true` 时，`performHotReenable()` 完整重入 `runBoot(mergedBoot, false)`，无缝恢复 `#ag-ui-widgets`、主题样式、监听器与 IPC 桥接（多轮往返零监听器泄漏、零重复 `<style>`）。
- **本地更新自愈镜像补齐 `upstream_file_preview/`**（`antigravity_patcher.py`）：`sync_runtime_mirror()` 现将全格式文件预览插件完整镜像至 `~/.gemini/antigravity/patch_runtime/upstream_file_preview/`，确保官方更新后自动续打补丁不漏装插件。
- **常驻配额条外观组 SVG 几何兜底**（`upstream_ghang/quota-bar.js`）：`findAppearanceThemeGroup()` 新增官方太阳/月亮/星芒 SVG `path[d]` 几何匹配及繁中/韩语 `aria-label` 兼容，跨任意官方语言稳定挂载配额设置行。
- **细节与校验统一**（`build_assets.py`、`src/runtime/mw/04_patch_updater_ui.js`、`antigravity_patcher.py`、`test_suite.py`）：补充 `early_custom.js` 注入守卫 `typeof boot !== 'undefined'` 保护；统一更新弹窗标题与 `verify()` / `status()` 品牌输出文案（不再对非 `zh-cn` IDE locale 报警告）；清理 `runtime_tail.js` 死变量并在 `test_suite.py` 新增纯 GPU 滑块非 `280px` 几何/光晕/3档渐变/星尘跨模型同步、多语言 CJK 消歧与热切换动态 JSC 回归测试。

> **English Summary**: Feature-grade stability & performance release **`v1.8.10`** rebuilds the **Reasoning Effort Slider** hot path onto pure GPU `translate3d` reveal compositing with static pre-baked gradients (eliminating per-frame `clip-path`, gradient re-rasterization, and global `body:has()` / `menuitem:has()` selector storms), adds 240Hz `pointermove` rAF coalescing, mid-drag React Fiber walk skipping, a dedicated `.ces-track-glow` compositing layer, real initial track-width measurement + `ResizeObserver` repaints, cross-model starfield stage alignment, Claude dither 2D context caching & frame throttling, and lighter `blur(8px)` open menus under Cosmo Dual. It also completes 5-site multi-locale Effort Slider / Orchestrator CJK disambiguation, closes the `enabled: false <-> true` hot-disable / hot-reenable lifecycle with zero listener leaks or self-resurrection, mirrors `upstream_file_preview/` into `~/.gemini/antigravity/patch_runtime/`, adds language-agnostic SVG `path[d]` fallback to `quota-bar.js`, aligns branding in updater UI / `status()` / `verify()`, and expands dynamic JavaScriptCore regression coverage.

### 🚀 安装与升级指南（Install & Upgrade Guide）

- **方式一：发给 Antigravity / AI 全自动安装或升级（新手推荐）**
  ```text
  请帮我下载并安装/升级到这个仓库最新版本的 Antigravity 主题美化与功能增强整合包（按 README 步骤执行）：
  https://github.com/ChipsWang1226/antigravity-theme-suite
  ```
  安装完成后使用 **`⌘ (Command) + Q`** 完全退出并重新打开 Antigravity 即可生效。
- **方式二：手动终端命令**
  ```bash
  git pull origin main && python3 antigravity_patcher.py install
  ```

- **对比上一版本**：[v1.8.01...v1.8.10](https://github.com/ChipsWang1226/antigravity-theme-suite/compare/v1.8.01...v1.8.10)

---

## [v1.8.01] - 2026-12-25 (`20261225-v1.8.01`)

### 🏷️ 仓库正式更名为 `antigravity-theme-suite`

- GitHub 仓库已由 `ChipsWang1226/antigravity-zh-enhanced` 更名为 **`ChipsWang1226/antigravity-theme-suite`**（更贴合“主题美化与功能增强整合包”的新定位）。
- **无缝兼容旧版更新器**：`src/backend/patch_updater.js` 将 `PATCH_REPO_NAME` 切换为 `antigravity-theme-suite`，同时在 `PATCH_ALLOWED_REPO_NAMES` / `isAllowedPatchDownloadUrl()` 中继续放行旧名 `antigravity-zh-enhanced`，确保旧版客户端通过 GitHub 301 重定向仍可顺利检查并下载更新。
- 同步更新 `README.md`、`README_EN.md`、`NOTICE`、`THIRD_PARTY_NOTICES.md`、`src/runtime/mw/04_patch_updater_ui.js`、`src/backend/native_addons.js` 与 `test_suite.py`（补齐新旧仓库名白名单断言）。

> **English Summary**: Patch release **`v1.8.01`** completes the repository rename from `ChipsWang1226/antigravity-zh-enhanced` to **`ChipsWang1226/antigravity-theme-suite`**. Updates the in-app updater target, docs, attribution notices, and tests while keeping `antigravity-zh-enhanced` in the HTTPS download allowlist for seamless redirects from older versions.

### 🚀 安装与升级指南（Install & Upgrade Guide）

- **方式一：发给 Antigravity / AI 全自动安装或升级（新手推荐）**
  ```text
  请帮我下载并安装/升级到这个仓库最新版本的 Antigravity 主题美化与功能增强整合包（按 README 步骤执行）：
  https://github.com/ChipsWang1226/antigravity-theme-suite
  ```
  安装完成后使用 **`⌘ (Command) + Q`** 完全退出并重新打开 Antigravity 即可生效。
- **方式二：手动终端命令**
  ```bash
  git pull origin main && python3 antigravity_patcher.py install
  ```

- **对比上一版本**：[v1.8.00...v1.8.01](https://github.com/ChipsWang1226/antigravity-theme-suite/compare/v1.8.00...v1.8.01)

---

## [v1.8.00] - 2026-12-25 (`20261225-v1.8.00`)

### 📢 重大架构转型：正式退役外挂 DOM 汉化，全面转向主题美化与功能增强整合包

由于 **Google 官方已正式下发内置中文支持（如繁体中文 `zh-TW`）**，本版本正式取消补丁的整页 DOM 汉化层，全面轻量化并专注于主题美化与功能增强体验：

- **彻底移除旧版汉化体系**：删除 `data/*`、`assets/dictionary.json`、`assets/dynamic_regex.json`、`src/runtime/patches/i18n_*`、`build_assets.py` 中的 `DEFAULT_EXCLUDE_I18N` / `normalizeOverrideDict()` / DOM `MutationObserver` 翻译器、`antigravity_patcher.py` 中的原生 Electron 菜单/弹窗文案硬替换，以及整合包设置中多余的 `[ EN | 中文 ]` 语言切换开关（用户本机 `~/.gemini/antigravity/patch_user/i18n.override.json` 保留不动、不再读取）。
- **官方多语言原生兼容**：完整保留 Antigravity `2.43.1` 官方语言渲染（零翻译开销、零冲突）；补丁自绘增强界面保持清晰简体中文，并补齐官方繁体中文兼容性（上下文圆环 `Usage / 用量 / 配額`、猫娘确认按钮 `繼續/核准/允許/拒絕/略過/確認`、宠物与氛围排队态「佇列」、配额条主题文案 `系統/跟隨系統/淺色/深色/選取專案`）。
- **新增可选早期注入钩子**：`src/backend/core.js` 与 `build_assets.py` 新增通用可选的 `~/.gemini/antigravity/patch_user/early_custom.js`（document-start）加载钩子，默认不存在且零副作用。

### 🐛 集中修复 10 项高 / 中 / 低优先级缺陷 & 界面优化

- **修复推理等级滑块误隐藏「设置 → 模型」二级子菜单**：将 4 条隐藏 CSS 选择器限定在 `body:has(.ces-ag-panel-enhanced)` 下，并在 `findOrchestratorSubmenu()` 增加 `findAntigravityPanel(d)` 守卫（`antigravity_patcher.py`）。
- **#1 `early_custom.js` 宿主守卫**：在 `runOptionalUserEarlyCustomJs()` 中补充 `isLikelyAgyHost()` 过滤，避免子 frame 或非宿主页面误执行（`build_assets.py`）。
- **#2 禁用推理滑条 IDE 反向代理误请求**：设置 `window.__agCodexSliderAllowIdeProxy = false` 并门控 `resolveHostBridge()`，消除桌面端 `127.0.0.1` 启动请求 `/__ag_codex_slider/*` 导致的 404、`EventSource` 报错与失效更新/卸载区（`src/plugins/effort_slider_suffix.js`、`antigravity_patcher.py`）。
- **#3 「跟随系统」开关跨重挂载保活**：在创建及重扫复用 `sfRow` 时均绑定/更新 `swBtn.__ag_live_theme_group = group`，并在 `__ag_handle_sys_follow_toggle` 增加 `live group → 抽屉父节点 → .agy-card → document` 多级回退（`build_assets.py`）。
- **#4 自动检查更新关闭彻底拦截后台联网与提示**：主进程 `activeConfig` 读取 `autoCheckPatchUpdates` 并新增 `readPatchUpdateAutoCheckPref()` 读取 `app_storage.json` 门控启动定时器；渲染层 `updHasNew` 与 `v10:patch-update:available` 监听同步受 `autoCheck !== false` 门控（`src/backend/core.js`、`appearance_sync.js`、`runtime_tail.js`）。
- **#5 下一句预测 2.41+/2.43.1 审批门控与 `turnSig` 防碰撞**：补齐 `inline-permission-card` / `interaction-takeover-card` / `inline-permission-scope-*` / `inline-card-option-*` 等选择器；`computeConversationTurnSig()` 改为优先读取 `m.sig` 并使用 FNV-1a 内容哈希替代固定长度（`src/runtime/patches/next_prompt_ghost.js`）。
- **#6 Remote SSH 指标中文与圆环字段对齐**：移除 `ctx?.modules?.i18n === false` 强制英文逻辑，并补齐 `ringTooltipHtml` 与 `contextFraction`（`upstream_ghang/remote-metrics.js`）。
- **#7 推理滑条多语言用量防误触与档位解析**：`findViewUsageTrigger()` 兼容 `檢視用量 / 查看用量 / 用量` 300ms 悬停防误触；扩展 `AG_MODEL_LABEL_RE`、`AG_DISPLAY_EFFORT_RE` 与 `normalizeEffortKey()` 兼容 `無/无/低/中/高/特高/極高/极高/最高/最大`（`antigravity_patcher.py`）。
- **#8 `enabled: false` 清理与热更新卸载**：禁用分支补齐移除 `cosmos` 双按钮与属性；`onUserConfigUpdatedIpc` 在运行中切至 `enabled: false` 时执行完整热卸载（`build_assets.py`、`src/runtime/patches/runtime_tail.js`）。
- **#9 折叠抽屉展开状态跨端口持久化**：将 `ag_v10_patch_drawer_open` 接入 `V10_STORAGE_KEYS` / `ag.patch.drawerOpen`（`boot_storage.js`、`appearance_sync.js`）。
- **#10 猫娘繁中占位项目名过滤**：补充排除 `選擇專案|切換專案|專案`（`src/runtime/mw/06_neko_widget.js`）。
- **视觉与文档同步**：提升 `.ag-font-size-btn[data-active="true"]` 在浅色/Claude 暖色主题下的选中态对比度（`--onyx-raised` + 细边框阴影 + `font-weight: 600`）；更新 `docs/images/` 4 张新版实机截图、`NOTICE`（补齐 `rimesekai/antigravity-file-preview` 与 `gggGalvin/cosmo-dual`）、`README.md` / `README_EN.md` 与 CLI 说明文案，并在 `test_suite.py` 新增全量回归断言。

> **English Summary**: Major milestone release **`v1.8.00`** pivots this project from a DOM localization patch into a pure **Theme & Enhancement Suite**. Following Google's rollout of native built-in Chinese localization (`zh-TW`) in Antigravity, all legacy DOM dictionary files (`data/*`, `assets/dictionary.json`, `assets/dynamic_regex.json`), native Electron menu overrides, and the redundant `[ EN | 中文 ]` switcher have been cleanly retired for zero DOM translation overhead and full compatibility with official locales. All patch-owned UIs remain crisp Chinese. This release also adds an optional `patch_user/early_custom.js` document-start hook, fixes the Effort Slider hiding `Settings → Models` submenus, resolves **10 high/medium/low-priority bugs** (#1–#10), boosts active button contrast inside the settings drawer across light/warm themes, refreshes 4 screenshots in `docs/images/`, and syncs `NOTICE`, docs, CLI descriptions, and regression tests.

### 🚀 安装与升级指南（Install & Upgrade Guide）

- **方式一：发给 Antigravity / AI 全自动安装或升级（新手推荐）**
  ```text
  请帮我下载并安装/升级到这个仓库最新版本的 Antigravity 汉化与美化补丁（按 README 步骤执行）：
  https://github.com/ChipsWang1226/antigravity-theme-suite
  ```
  安装完成后使用 **`⌘ (Command) + Q`** 完全退出并重新打开 Antigravity 即可生效。
- **方式二：手动终端命令**
  ```bash
  git pull origin main && python3 antigravity_patcher.py install
  ```

- **对比上一版本**：[v1.7.1...v1.8.00](https://github.com/ChipsWang1226/antigravity-theme-suite/compare/v1.7.1...v1.8.00)

---

## [v1.7.1] - 2026-12-21 (`20261221-v1.7.1`)

### 🛠️ 宇宙双境深浅双按钮拆分 & 深色星渊透明层修复

- **浅色「✦ 白夜星云」与深色「🪐 深空星渊」独立按钮**（`build_assets.py`、`src/styles/cosmos_theme.css`）：
  - 将原先合二为一的单颗 `🪐` 按钮拆分为两个对称独立按钮，与 `[✳️ Light]` / `[MO 莫兰迪]`（浅色区）及 `[📖 暖纸深色]` / `[🌙 深色]`（深色区）对齐排列，点击 `🪐` 可在任何模式（含「跟随系统」浅色白天状态下）一键直达 **深空星渊（Dark Cosmos）**，点击 `✦` 一键直达 **白夜星云（Light Nebula）**；
  - 完善 `[data-ag-active-slot="cosmos"]` 与 `[data-ag-active-slot="cosmos-dark"]` 高亮互斥判定，修复 `identifyNativeThemeButtons` 在重复扫描挂载场景下可能误计入自定义宇宙按钮的问题；
  - 补全深空星渊与白夜星云的 `--ag-composer-card-bg`、`--ag-seal-chat-*`、`--ag-send-btn-*` 与 `.agy-inset-shell` / `[data-testid="agent-panel"]` 透明层规则，并在 `test_suite.py` 新增双按钮挂载、深色点击切换与重挂载回归断言。

> **English Summary**: Patch release `v1.7.1` splits Cosmo Dual into two explicit preset buttons in **Settings → Appearance** — **✦ Light Nebula (`cosmos`)** in the light group and **🪐 Dark Cosmos (`cosmos-dark`)** in the dark group — so users can switch straight into Dark Cosmos even when Follow System is active during daytime; also fixes `identifyNativeThemeButtons` remount detection and completes composer-card / wax-seal transparency variables in `cosmos_theme.css`.

### 🚀 安装与升级指南（Install & Upgrade Guide）

- **方式一：发给 Antigravity / AI 全自动安装或升级（新手推荐）**
  ```text
  请帮我下载并安装/升级到这个仓库最新版本的 Antigravity 汉化与美化补丁（按 README 步骤执行）：
  https://github.com/ChipsWang1226/antigravity-theme-suite
  ```
  安装完成后使用 **`⌘ (Command) + Q`** 完全退出并重新打开 Antigravity 即可生效。
- **方式二：手动终端命令**
  ```bash
  git pull origin main && python3 antigravity_patcher.py install
  ```

- **对比上一版本**：[v1.7.0...v1.7.1](https://github.com/ChipsWang1226/antigravity-theme-suite/compare/v1.7.0...v1.7.1)

---

## [v1.7.0] - 2026-12-20 (`20261220-v1.7.0`)

### 🌌 第 6 套双色动态主题：「🪐 宇宙双境（Dark Cosmos × Light Nebula）」

- **无侵入接入外观设置第 6 槽位**（`src/styles/cosmos_theme.css`、`src/runtime/mw/09_cosmos_scene.js`、`build_assets.py`）：
  - 基于 [gggGalvin/cosmo-dual](https://github.com/gggGalvin/cosmo-dual)（MIT）适配为独立第 6 套主题 `cosmos`，严格作用域隔离，不污染现有 5 套内置主题、独立字体面板、像素宠物与配额条组件；
  - **昼夜双境自适应**：深色模式自动呈现 **深空星渊（Dark Cosmos）**，浅色模式自动呈现 **白夜星云（Light Nebula）**，无缝联动「跟随系统」开关；未开启跟随时再次点击 `🪐` 按钮可直接切换星渊 / 星云。
  - **WebGL 着色器 + Canvas 2D 回退**：仅在选中 `cosmos` 主题时挂载 WebGL 星空、星环气态巨星、月球、地平线大气弧光、对数螺旋星系与鼠标视差（切回其他主题立即释放 WebGL 上下文）；
  - **智能增强工具子开关**：在「系统设置 → 外观设置 → 智能增强工具」新增「**宇宙双境动态画质**」子行，支持切换 `[静态 | 均衡 | 沉浸]` 三档画质与 **代码雨开关**。

### ✨ 冷启动「开屏粒子动效 + Web Audio 合成音效」

- **冷启动 5 秒品牌动画**（`src/runtime/mw/08_cosmos_splash.js`、`src/runtime/patches/boot_storage.js`）：
  - 在「智能增强工具」新增「**开屏粒子动效（冷启动）**」（默认开启，支持独立开关 **🔊 音效** 及 **预览** 试播）；
  - 仅在窗口首次冷启动时播放 5 秒粒子汇聚、星环动画与 Web Audio API 实时合成玻璃质感音效（零外部音频资产），支持点击画面或按 `Esc` 立即跳过。

### 📊 Token 统计主从占比 & 配额条防风控护栏

- **Token 统计主对话 vs 子代理双色占比条**（`build_assets.py`、`src/styles/enhance.css`）：
  - 在 `taComputeViewModel` 中按 `isSubagent` 与 `scenario === 'subagent'` 拆分主对话与子代理消耗（`mainVal` / `subVal` / `mainRatio` / `subRatio`），在「Token 统计 → 归因覆盖范围」卡片中直观展示主对话与子代理占比条。
- **常驻配额条防限流与防降级护栏**（`upstream_ghang/quota-bar.js`）：
  - 新增 `localStorage` 跨窗口共享退避（`ag-quota-backoff-v1`）：遇到 `429 / 401 / 403 / RESOURCE_EXHAUSTED` 等限流/鉴权错误触发 **600s 长退避**，普通网络错误按 `30s → 300s` 指数退避；
  - 手动点击刷新增加 **15s 冷却**，空闲轮询改为按需传 `forceRefresh = false`；
  - 新增 **周配额防降级覆盖护栏（`shouldPreserveWeeklyQuota`）**：已有完整周配额数据时，拒绝被仅含 5 小时窗口的降级结果覆盖。
- **测试回归**：`test_suite.py` 新增 `cosmos` 主题预设、开屏与画质偏好持久化、Token 主从拆分以及配额条退避/防降级单测，全部通过。

> **English Summary**: Major feature release `v1.7.0` integrating selected MIT components from `gggGalvin/cosmo-dual` alongside Token Analytics and Quota Bar upgrades: adds **Cosmo Dual** (`🪐` 6th theme preset `cosmos`: **Dark Cosmos × Light Nebula** with WebGL shader + Canvas 2D fallback, 3-tier motion budget `Static / Balanced / Immersive`, background code rain toggle, and Follow System sync, strictly scoped and disposed when switching away), **Cold-Boot Particle Splash & Web Audio Synth Chime** (5s convergence animation once per cold boot, click/`Esc` to skip, plus Preview & Sound toggles in Smart Enhancements), a **Main vs. Subagent Token split bar** in Token Analytics, and **Quota Bar anti-rate-limit guardrails** (cross-window 600s rate-limit backoff, 15s manual refresh cooldown, and weekly-quota non-downgrade protection).

### 🚀 安装与升级指南（Install & Upgrade Guide）

- **方式一：发给 Antigravity / AI 全自动安装或升级（新手推荐）**
  ```text
  请帮我下载并安装/升级到这个仓库最新版本的 Antigravity 汉化与美化补丁（按 README 步骤执行）：
  https://github.com/ChipsWang1226/antigravity-theme-suite
  ```
  安装完成后使用 **`⌘ (Command) + Q`** 完全退出并重新打开 Antigravity 即可生效。
- **方式二：手动终端命令**
  ```bash
  git pull origin main && python3 antigravity_patcher.py install
  ```

- **对比上一版本**：[v1.6.31...v1.7.0](https://github.com/ChipsWang1226/antigravity-theme-suite/compare/v1.6.31...v1.7.0)

---

## [v1.6.31] - 2026-12-15 (`20261215-v1.6.31`)

### 🌐 Antigravity 2.41.1 全量界面与原生弹窗汉化适配（Full 2.41.1 Localization）

- **全量扫盲补齐 2.41.1 界面与动态文案**：基于 Antigravity `2.41.1` 实机内嵌前端全量文案逐条核对并过滤内部术语，融合静态词典经护栏清洗后扩至 **`4,913` 条**，动态正则模板由 `542` 条扩至 **`626` 条（`+84`）**：
  - **桌面操控（Computer Use）**：补齐 macOS / Windows 系统设置权限引导、隐私/密码字段保护提示、受保护窗口校验与后台操作动作文案（`Focus app` / `Press key` / `Move pointer` / `Scroll` / `Type text` 等）；
  - **排队消息改版 / 语音听写 / Jupyter Notebook / 工作区信任 / 按键绑定**：覆盖排队消息状态与批量操作、语音听写异常与每日配额提示、Notebook 单元格读写/执行提示、工作区信任状态、VS Code / 独立快捷键方案说明、浏览器标签页接管、多账号默认切换、MCP/Hooks 报错与远程机器重连提示。
- **Electron 原生弹窗汉化扩至 61 处**（`antigravity_patcher.py`）：
  - 新增 `dist/deviceChooser.js`（WebHID / WebUSB / 串口设备选择原生弹窗）、`dist/webauthn.js`（Passkey 通行密钥选择原生弹窗）、`dist/remote/sshPrompts.js`（SSH 确认按钮）及 `dist/remote/remoteManager.js`（切换配置文件/停止服务器按钮与提示）汉化。

### 🧹 代码瘦身精简与工程模块化重构（Code Slimming & Modularization）

- **构建脚本彻底模块化瘦身**：将原 15,500+ 行单文件 `build_assets.py` 拆分为 `src/backend/`、`src/runtime/mw/`、`src/runtime/patches/`、`src/plugins/`、`src/styles/` 与 `data/`（`exempt_keys.json`、`supplemental_dictionary.json`、`supplemental_regex.json`），主构建脚本精简至 ~1,890 行。
- **移除冗余副本与新增构建期护栏**：移除仓库根目录重复维护的 4,900+ 行 `patch_user/` 模板副本（安装时由 `antigravity_patcher.py install` 直接从 `src/plugins/` 与 `upstream_*` 自动生成并保留用户个人定制）；新增 `dedupe_and_validate_dictionary()`（自动清除恒等映射、合并大小写同值冗余并强制零翻译分裂冲突）、清理 `base_dictionary.json` 残留豁免词及 3 条重复动态正则，并在运行时新增 `dedupeBundledPluginCss()` 避免配额条 CSS 重复挂载。

### 🐛 Bug 修复与 2.41.1 兼容性加固（Bug Fixes）

- **修复动态正则不兼容弯撇号（`’` / `‘`）的漏译 Bug**（`src/runtime/patches/i18n_compute_head.js`）：在执行动态正则分桶匹配及用户自定义 `_exemptRegexes` 前统一将弯撇号归一化为直撇号 `'`，修复 2.41.1 中含 `Couldn’t` / `isn’t` / `'s` 等动态文案漏匹配问题。
- **修复 Gemini 猫娘挂件在 2.41.1 下的权限确认按钮探测**（`src/runtime/mw/06_neko_widget.js`）：适配 2.41.1 新增的 `inline-permission-scope-*`、`inline-card-option-*`、`inline-card-dismiss`、`inline-card-freeform-submit` 与 `declared-permissions-next` 选择器，确保点击允许/选项后即时消除待确认提醒。
- **氛围特效防官方霜花关闭按钮叠加**（`src/runtime/mw/00_header.js`）：开启补丁氛围特效时同步隐藏官方 `[data-testid="holiday-frost-dismiss-button"]`。
- **测试回归**：`test_suite.py` 新增 2.41.1 静态/动态文案、弯撇号动态正则归一化与 22 处原生 Electron 弹窗替换单元测试，全部通过。

> **English Summary**: Full Antigravity `2.41.1` localization adaptation (`4,913` deduplicated static entries, `626` bucketed dynamic regex rules, and `61` native Electron dialog/tray/menu localizations including WebHID/WebUSB device chooser, Passkey chooser, and SSH prompts), comprehensive repository slimming & modularization (splitting monolithic `build_assets.py` into `src/` + `data/`, removing duplicated repo-root `patch_user/` copies, adding build-time dictionary dedupe/conflict guards and runtime quota-bar CSS deduplication), plus bug fixes for curly-apostrophe (`’`/`‘`) normalization in dynamic regexes, Gemini Neko's `2.41.1` `inline-permission-scope-*` / `inline-card-option-*` confirmation detection, and hiding the official `holiday-frost-dismiss-button` when patch ambient effects are active.

### 🚀 安装与升级指南（Install & Upgrade Guide）

- **方式一：发给 Antigravity / AI 全自动安装或升级（新手推荐）**
  ```text
  请帮我下载并安装/升级到这个仓库最新版本的 Antigravity 汉化与美化补丁（按 README 步骤执行）：
  https://github.com/ChipsWang1226/antigravity-theme-suite
  ```
  安装完成后使用 **`⌘ (Command) + Q`** 完全退出并重新打开 Antigravity 即可生效。
- **方式二：手动终端命令**
  ```bash
  git pull origin main && python3 antigravity_patcher.py install
  ```

- **对比上一版本**：[v1.6.30...v1.6.31](https://github.com/ChipsWang1226/antigravity-theme-suite/compare/v1.6.30...v1.6.31)

---

## [v1.6.30] - 2026-12-13 (`20261213-v1.6.30`)

### ❄️ 视觉特效重做：「初雪冰霜」1:1 复刻官方物理雪坡 & 程序化霜花引擎（Ambient Snow & Frost Overhaul）

- **1:1 复刻官方 Holiday Snow 物理积雪模拟（`createOfficialSnowSim`）**：
  - 在输入框顶部渲染贴合圆角卡片（`R=26`）的多重正弦动态积雪脊，飘雪密度与积雪厚度随当前对话上下文占用率（`contextFraction`）实时联动；开启补丁氛围特效时自动隐藏官方原生 `holiday-snow-overlay`，避免双层叠加。
  - **像素宠物踏雪联动升级**：像素宠物在雪坡上行走时自动贴合雪脊高度起伏，并按概率激起雪粒飞溅（`spawnPetKick`）。
- **1:1 复刻官方 Holiday Frost 程序化霜花晶体（`drawOfficialFrost`）**：
  - 在输入框右上角与左下角程序化绘制冰雾、冰晶微粒、分形蕨叶霜花（`drawFrostFern`）与边缘冰弧，适配深/浅色双主题调色板及卡片圆角。
  - **打字融霜、停笔结霜**：实时监听输入框编辑状态与文本长度，打字时冰霜平滑融化消退，清空或空闲后重新结晶；支持 `ResizeObserver` 尺寸自适应与 `prefers-reduced-motion` 无障碍降级。

### 🌐 Antigravity 2.39.0 + 2.40.0 全量界面与动态文案汉化（Full 2.39.0 / 2.40.0 Localization）

- 静态词典由 `4,273` 条扩充至 **`4,438` 条（`+165`）**，动态正则由 `503` 条扩充至 **`542` 条（`+39`）**：
  - **2.39.0 新特性**：覆盖引导式模型选择、设置搜索、Fork 分屏与原对话提示、话题收藏与暂缓提醒（Snooze）、个人 Gemini API 密钥、5 小时用量上限提示、可用方案与预付/按量计费弹窗、电脑操控（Computer Use）、MCP 服务器管理、自动化待办积压与话题路由等。
  - **2.40.0 新特性**：修复内置浏览器 `Mute Tab` / `Unmute Tab` / `Mute tab` / `Unmute tab` 被通用正则半译的问题，改为精确翻译「静音标签页 / 取消静音标签页」；补齐长对话 `Scroll to Top` / `Scroll to Bottom (N unread)`、侧边栏 `Expand Plugins` / `Collapse Plugins` 与工作区/项目筛选、Gemini API 密钥显隐与报错、企业组织策略禁用提示、插件权限审核及 Banked Resets 确认弹窗内联片段。

### 🖥 Electron 原生右键菜单 / 托盘 / 菜单栏 / 系统弹窗深度汉化与兼容性修复

- **原生上下文菜单 IPC 直调翻译护栏**：在 `dist/preload.js` 拦截 `window:show-context-menu` 调用并接入 `__ag_translate_context_menu_items`（支持实时 `USER_OVERRIDE_*` 个人覆盖及 `Pin / Unpin Entire Project/Workspace/Folder/Conversation` 动态实体名翻译）。
- **Electron 原生文件汉化扩至 45 处**（`antigravity_patcher.py`）：
  - `dist/tray.js` 兼容 2.39/2.40 新版 `formatRunningAgentsLabel(count)` 托盘动态计数（同时保留旧版回退锚点）；
  - `dist/updater.js` 汉化菜单栏更新状态枚举、`dist/menu.js` 补全 `Connect to WSL` / `Reopen Locally`；
  - `dist/computer/desktopTrayController.js` 与 `computerTray.js` 汉化电脑操控托盘状态与确认/授权通知；
  - `dist/ipcHandlers.js`、`dist/webviewPopupSecurity.js`、`dist/remote/remoteManager.js`、`dist/main.js` 汉化打开工作区/下载文件夹、内置浏览器连接信息、SSH 配置文件选择/连接失败/停止服务器、麦克风权限、共享主目录及 WSL 发行版未找到等原生系统弹窗。
- **兼容性与校验补强**：补齐像素宠物、上下文圆环及实时指标对 2.39/2.40 新版侧边栏输入框（`#antigravity.agentSidePanelInputBox`、`.surface-composer`）的流式状态与 `cascadeId` 探测；`verify` 新增托盘、更新菜单与原生右键菜单钩子校验，`test_suite.py` 新增原生右键、2.39.0 DOM 翻译及原生 Electron 补丁单测。

> **English Summary**: Full Antigravity `2.39.0` & `2.40.0` adaptation (`4,438` static entries, `542` dynamic regex rules), a 1:1 rebuild of the **Snow & Frost** ambient effect replicating the official accumulating multi-sine snow drift (linked to live `contextFraction`, with pixel-pet snow kicks) and procedural corner frost crystals (melting smoothly while typing and regrowing when idle), deep Electron native localization (`showContextMenu` IPC translator hook in `dist/preload.js` + `45` native tray, menu, updater, Computer Use, SSH, and WSL dialog localizations), and updated composer selectors for 2.39/2.40 side-panel streaming & `cascadeId` detection.

### 🚀 安装与升级指南（Install & Upgrade Guide）

- **方式一：发给 Antigravity / AI 全自动安装或升级（新手推荐）**
  ```text
  请帮我下载并安装/升级到这个仓库最新版本的 Antigravity 汉化与美化补丁（按 README 步骤执行）：
  https://github.com/ChipsWang1226/antigravity-theme-suite
  ```
  安装完成后使用 **`⌘ (Command) + Q`** 完全退出并重新打开 Antigravity 即可生效。
- **方式二：手动终端命令**
  ```bash
  git pull origin main && python3 antigravity_patcher.py install
  ```

- **对比上一版本**：[v1.6.21...v1.6.30](https://github.com/ChipsWang1226/antigravity-theme-suite/compare/v1.6.21...v1.6.30)

---

## [v1.6.21] - 2026-12-08 (`20261208-v1.6.21`)

### 🎨 体验优化：上下文圆环弹窗与实时指标极简灰阶统一（UX Polish）

- **圆环收敛弹窗全面对齐原生「上下文窗口」风格（`#ag-ctx-ring-metrics`）**：
  - **去掉重复信息与花哨撞色**：主进程 `parseConversationMetrics` 新增独立的 `ringTooltipHtml`，移除与顶部「上下文窗口」重复的 `会话总计` 进度条，将总轮次/调用数合并至标题行（`本轮与会话` / `Turn & Session`），将 `本轮` 与 `全轮均` 缓存命中率合并进 `缓存命中` / `Cache Hit` 单行展示；
  - **灰阶双段「输出比例」与原生排版对齐**：采用与顶部一致的无衬线字体（`var(--font-sans)` + `tabular-nums`）、实线分隔与留白节奏；「输出比例」改为行内比例文字配全宽深灰/中灰双段进度条（`.ag-tt-ring-split-track`）；
  - **「深度拆解」极简纯文本化**：移除切换标题的 `✦` 以及四个拆解卡片标题中的彩色 Emoji（`🛠 / 📚 / 🏋 / 📄`），虚线分隔改为极细实线。
- **独立悬浮 Tooltip 同步灰阶收敛（`#ag-live-metrics-tooltip`）**：
  - 关闭「上下文圆环弹窗增强」时使用的悬浮详情卡继续保留自身的上下文进度条，但将绿/黄/橙缓存胶囊、四档数字染色与橙蓝拆分条统一为中性灰阶（支持亮色 / 暗色 / `claude-warm` 全主题，仅在缓存 `<50%` 或上下文 `>400K` 等极端异常时保留克制警示红）。
- **测试回归**：`test_suite.py` 新增对 `ringTooltipHtml`、`.ag-tt-ring-split-track` 及圆环弹窗无 Emoji 的结构断言。

> **English Summary**: Polished the Context Ring Popup (`#ag-ctx-ring-metrics`) and live metrics hover tooltip (`#ag-live-metrics-tooltip`) to match the native Context Window's restrained monochrome typography and spacing. Added a dedicated `ringTooltipHtml` payload (removing the redundant `Session Total` context bar, merging turn/session metadata into the header and `Turn · Avg` cache rates into `Cache Hit`, using a full-width two-tone grayscale split bar for `Output Split`, and stripping `✦`/emojis from `Deep Breakdown`), while harmonizing the standalone hover tooltip to neutral grayscale across light, dark, and `claude-warm` themes (reserving muted red strictly for critical thresholds).

### 🚀 安装与升级指南（Install & Upgrade Guide）

- **方式一：发给 Antigravity / AI 全自动安装或升级（新手推荐）**
  ```text
  请帮我下载并安装/升级到这个仓库最新版本的 Antigravity 汉化与美化补丁（按 README 步骤执行）：
  https://github.com/ChipsWang1226/antigravity-theme-suite
  ```
  安装完成后使用 **`⌘ (Command) + Q`** 完全退出并重新打开 Antigravity 即可生效。
- **方式二：手动终端命令**
  ```bash
  git pull origin main && python3 antigravity_patcher.py install
  ```

- **对比上一版本**：[v1.6.20...v1.6.21](https://github.com/ChipsWang1226/antigravity-theme-suite/compare/v1.6.20...v1.6.21)

---

## [v1.6.20] - 2026-12-06 (`20261206-v1.6.20`)

### ✨ 新增功能（New Features）

- **Gemini 猫娘挂件（`nekoAssistant`）**：参考并致敬 [`yunjuanyunshu114-byte/antigravity-observer`](https://github.com/yunjuanyunshu114-byte/antigravity-observer)（MIT 协议立绘与音效资源已纳入 `upstream_neko/`），基于本补丁零 Sidecar 主进程 IPC（`v10:addon:neko:*`）原生重写，与桌面像素宠物独立共存：
  - **五帧状态差分与双皮肤**：内置经典紫瞳（`purple`）与粉金异瞳（`heterochromia`）双皮肤，覆盖 `idle`（待机）、`eat`（AI 思考中吃大米）、`xd`（戳一戳 `><`）、`grin`（连戳 3 次或思考完成彩蛋呲牙笑）、`wait`（待确认提醒）五种姿态；支持逐帧替换为本地图片或恢复默认。
  - **自由拖拽停靠、互动气泡与离线音效**：支持拖拽吸附四角、大小（64–180px）与不透明度调节、摸头次数持久化（`patCount`）、自定义气泡台词（支持 `{ctx_pct}` / `{ctx_used}` / `{ctx_max}` / `{model}` 变量）及尺寸/字体/自动收起时间设置；内置 `boing` / `nya` / `duck` 三套离线 WAV 音效、`combo_chime` 与 `review_alert`，并支持导入本地自定义音频。
  - **跨项目待确认提醒**：结合 Language Server Hub（`GetAllCascadeTrajectories`）与页面 DOM 双通道实时感知提问、终端命令、网页打开、权限请求、子代理批准及产物审查等等待状态，弹出醒目确认提醒气泡并播放提示音。
- **上下文深度观察窗（`contextObserver`）**：右键点击猫娘打开「🔍 上下文深度观察窗」，可切换历史会话并实时查看：
  - 轮次 / 步数、上下文占用（Token 与百分比）、精准缓存命中率、实时生成速度（`tok/s`）与首字延迟（`TTFT`）；
  - 服务端上下文精准构成（`System / Tools / Chat` 进度条）、活跃窗口工具消耗分类估算、已加载 `SKILL.md` 与压缩摘要估算、最重步骤 Top 5 及高频读写文件 Top 5。
- **上下文圆环弹窗增强（`contextRingEnhance`）**：在「**设置 → 外观设置 → 智能增强工具**」新增独立开关（默认开启）：
  - 开启时自动隐藏底栏胶囊上的小圆环与独立悬浮 Tooltip，并将官方圆环弹窗内的 `Usage` / 配额区域隐藏，把 **实时性能指标** 与可折叠的 **「✦ 深度拆解」** 直接收敛进官方上下文弹窗中；
  - `main` 世界指标同步新增按 `cascadeId` 隔离的 `window.__ag_metrics_by_id` 缓存，切换会话时指标不再串台。

### 🌐 汉化策略与修复（Localization & Fixes）

- **`Fork` 术语保留英文**：将 `"Fork"` 纳入 `STRICT_EXEMPT_KEYS` 全局严格豁免列表，并将关联词条与动态正则统一为保留 `Fork` 的表述（如 `Fork 对话`、`在当前工作区中 Fork`、`正在创建 Fork...`、`Fork 自 $1`）。
- **Toast Markdown 提示框汉化修复**：放行 `[data-testid="toast-notification"]` 内的 `[data-markdown-root]` 文本节点汉化（保留内层 `code`/`pre`/`style` 及聊天区 `[data-markdown-root]` 豁免不受影响），并补全内联图标拆分片段的上下文匹配（`View archived in the sidebar (` + `Customize Sidebar).` / `menu).`）及项目归档、Git Push 链接等 Toast 文案（静态词典增至 **`4,273` 条**）。

### 📜 开源合规与验证（Notices & Verification）

- 更新 `NOTICE`、`THIRD_PARTY_NOTICES.md`、`antigravity_patcher.py`（`RUNTIME_UPSTREAM_NEKO` 运行镜像同步与 `verify()` 完整性校验）、`README.md` 与 `README_EN.md`；
- `test_suite.py` 新增猫娘与上下文观察分析后端单测、上下文圆环弹窗收敛 JSC 测试、`Fork` 英文保留断言与 Toast Markdown 汉化回归测试，全量验证 100% 通过。

### 🚀 安装与升级指南（Install & Upgrade Guide）

- **方式一：发给 Antigravity / AI 全自动安装或升级（新手推荐）**
  ```text
  请帮我下载并安装/升级到这个仓库最新版本的 Antigravity 汉化与美化补丁（按 README 步骤执行）：
  https://github.com/ChipsWang1226/antigravity-theme-suite
  ```
  安装完成后使用 **`⌘ (Command) + Q`** 完全退出并重新打开 Antigravity 即可生效。
- **方式二：手动终端命令**
  ```bash
  git pull origin main && python3 antigravity_patcher.py install
  ```

- **对比上一版本**：[v1.6.12...v1.6.20](https://github.com/ChipsWang1226/antigravity-theme-suite/compare/v1.6.12...v1.6.20)

---

## [v1.6.12] - 2026-12-06 (`20261206-v1.6.12`)

### 🌐 2.38.0 界面漏翻全面补齐（Localization Completeness）

本次更新直接对照官方 Antigravity `2.38.0` 完整前端包逐项排查，补齐所有遗漏的界面文案（静态词典由 `4,113` 条增至 **`4,266` 条**，动态正则由 `485` 条增至 **`503` 条**；严格保留混合模式英文豁免）：

- **派生对话（Fork / Git Worktree）菜单与提示**：补齐 `Fork in Current Folder`、`Fork in New Git Worktree`、工作树说明弹窗及历史回退/工作区快照提示。
- **对话交互、审批与侧边栏操作**：补齐 `Approve & proceed` / `Approve & run` / `Deny & Stop` / `Take control`、计划评论与编辑、话题回复与链接复制、父级/关联对话跳转、消息页内搜索、`Move Up/Down`、`Hide from Sidebar`、`Select Sidebar Item 1–9` 等。
- **项目创建、受限模式与远程环境**：补齐新建项目/SSH/CitC 引导提示、`This project is in Restricted Mode`、`Environment paused`、`Available Locally/in Remote` 及各搜索框占位符。
- **插件面板、技能、智能体与权限**：补齐 `Add Skill`、`UI plugins`、`Start Plugin`、面板启停提示、`Personal/Team Agents`、`Live browser`、`Open System Browser`、锁屏提示、`Computer app access` 等。
- **配额、API 密钥、反馈与听写**：补齐 `Manage API Key`、`Using your Gemini API key`、`AI Credits`、`Gemini quota restored to 100%!`、`Seasonal touches`、`Voice dictation error`、`Feedback is not available here` 及 18 条动态正则模板（`Show all (N)`、`Hide non-admin (N)`、`Reset (N cleared)`、`Import cookies from Chrome (...)`、`No messages/settings matching ...`、`Select model, current ...` 等）。

### 🚀 安装与升级指南（Install & Upgrade Guide）

- **方式一：发给 Antigravity / AI 全自动安装或升级（新手推荐）**
  ```text
  请帮我下载并安装/升级到这个仓库最新版本的 Antigravity 汉化与美化补丁（按 README 步骤执行）：
  https://github.com/ChipsWang1226/antigravity-theme-suite
  ```
  安装完成后使用 **`⌘ (Command) + Q`** 完全退出并重新打开 Antigravity 即可生效。
- **方式二：手动终端命令**
  ```bash
  git pull origin main && python3 antigravity_patcher.py install
  ```

- **对比上一版本**：[v1.6.11...v1.6.12](https://github.com/ChipsWang1226/antigravity-theme-suite/compare/v1.6.11...v1.6.12)

---

## [v1.6.11] - 2026-12-05 (`20261205-v1.6.11`)

### ✨ 小更新：集成 File Preview 全格式侧边栏预览插件（Added）

- **集成 [`rimesekai/antigravity-file-preview`](https://github.com/rimesekai/antigravity-file-preview)（`v0.5.6`，MIT 协议）**：
  - 将预构建轻量运行时纳入 `upstream_file_preview/`，并在执行 `python3 antigravity_patcher.py install` 时通过 `ensure_file_preview_plugin()` 自动同步部署至 `~/.gemini/config/plugins/file-preview/`（不修改个人 `i18n.override.json` 与 `patch_user/`）。
  - 与补丁原生 **Omni 侧边栏预览**（代码 / Markdown / 目录）完全互补：新增对 `.pptx`、`.docx`、`.xlsx`/`.xls`/`.csv`/`.tsv`、大体积 `.pdf`（1GB）、音视频（HTTP Range 流式加载）、全格式图片及 `.html`（沙箱 / 交互 / 源码三视图）的高保真侧边栏预览支持。
  - 同步更新 `THIRD_PARTY_NOTICES.md`、`README.md` 与 `README_EN.md` 开源署名与目录说明。

### 🚀 安装与升级指南（Install & Upgrade Guide）

- **方式一：发给 Antigravity / AI 全自动安装或升级（新手推荐）**
  ```text
  请帮我下载并安装/升级到这个仓库最新版本的 Antigravity 汉化与美化补丁（按 README 步骤执行）：
  https://github.com/ChipsWang1226/antigravity-theme-suite
  ```
  安装完成后使用 **`⌘ (Command) + Q`** 完全退出并重新打开 Antigravity 即可生效。
- **方式二：手动终端命令**
  ```bash
  git pull origin main && python3 antigravity_patcher.py install
  ```

- **对比上一版本**：[v1.6.10...v1.6.11](https://github.com/ChipsWang1226/antigravity-theme-suite/compare/v1.6.10...v1.6.11)

---

## [v1.6.10] - 2026-12-04 (`20261204-v1.6.10`)

> **版本递进规则调整说明**：自 `v1.6.10` 起采用分级递进规则——修 Bug 或局部体验微调递增第三位 `+1`（`1.6.10 → 1.6.11`），新增功能或成批特性跳至下一个整十（`1.6.11 → 1.6.20`），重大跨版本适配递增第二位 `+0.1`；历史版本 `v1.6.1` 及之前保持原貌。

### ✨ 新增功能与 2.38.0 全量汉化适配（Added & Adapted）

- **Antigravity `2.38.0`（含 `2.37.0` 补漏）全量 UI 汉化适配（`4,113` 条静态词典 + `485` 条动态正则）**：
  - **定时自动化（Scheduled Automations）**：新增运行模式文案汉化（`Runs in`、`Same conversation each run`、`New conversation each run`）。
  - **设置页全面补全**：
    - **Account**：新增录屏/直播隐私开关 `Hide name and email` 与说明、Workspace / Gemini Enterprise SaaS 组织名称与许可证选择器文案。
    - **Appearance / Advanced Settings**：新增消息框上下文与配额指示器开关（`context and quota indicator`）及共享弹窗 `[data-testid="context-usage-panel"]` 精准作用域翻译（与个人 `model-quota-panel` 英文豁免互不干扰）。
    - **Browser**：补全内置浏览器按站点管理与清除 Cookie、网站访问权限（Site Access）、文件下载目录（File Downloads）及 Chrome 数据导入文案。
    - **Permissions / Environments / Models / App**：补全 Enterprise 组织管理员权限预设 V2 界面、**环境（Environments）**「网络密钥（Network secrets）」与「环境变量（Environment variables）」整页及弹窗（`Key` 在凭证弹窗内精确译为「变量名」）、Models 页 `API Keys` / `Banked Resets`、App 页 `Computer use: app permissions`。
  - **消息框、面板与插件交互**：补全限时雪花装饰（`Frost` / `Snow Dust` / `Hide snow`）、排队消息说明更正（`Send Immediately` → 当前工具调用结束后发送）、Review 面板 200 行分页 `Show more`、Live Voice 通话结束评分卡片、大文件附件路径引用提示、过期插件 `Reconnect` / `Disconnect`、插件主题叠加预览、语音听写与权限通知、2.37.0 模型选择器分组/低配额升级提示、Marketplace 被组织禁用提示与授权失败 `Try again`；并修正 `build_assets.py` 中 `compiled_v9_res` 的过滤源。
- **原生桌面氛围特效（`Ambient Seasonal Effects`）+ 3 档飘落范围（`ambientScope`）**：
  - 在「**系统设置 → 外观设置 → 智能增强工具**」新增 **桌面氛围特效**：支持 **❄️ 初雪冰霜**、**✨ 萤火星尘**、**🌸 樱吹雪**、**🍁 秋枫余烬** 4 套主题特效，且像素宠物踩在效果区域上会留下**雪地脚印 / 星辉轨迹 / 花瓣足迹 / 余烬足迹**。
  - 新增 **「特效飘落范围」** 分段控制：支持 **对话底栏（101px）** / **官方区域（紧贴输入框）** / **全屏幕** 实时热切换。
- **桌面像素宠物自由拖拽弹回（`mascotDrag`）**：
  - 在「**系统设置 → 外观设置 → 智能增强工具**」与宠物自定义弹窗中新增 **「宠物可拖动区域」**：支持 **默认区域**（输入框附近活动）与 **全屏可拖(弹回)**（可拖拽到全屏任意位置，松手后通过弹道物理优雅弹回对话框）。
- **README 文档重构与图文分区排版**：
  - 按功能模块将全部 11 张最新界面截图精准嵌入对应功能段落，取消顶部图片堆砌。

### ✅ 测试与验证（Tests & Verification）

- `build_assets.py`、`test_suite.py` 新增 2.38.0、Environments 弹窗作用域、`mascotDrag` 与 `ambientScope` 回归断言，全量断言 100% 通过（`ALL PATCH SUITE ASSERTIONS PASSED 100%! (v1.6.10)`）；macOS `codesign` 与 `antigravity_patcher.py verify` 全项 PASS。

### 🚀 安装与升级指南（Install & Upgrade Guide）

- **方式一：直接发给 Antigravity（AI）全自动安装 / 升级（最推荐，小白零门槛）**：
  如果你不熟悉终端命令，直接把下面这段话发给 **Antigravity**：
  ```text
  请帮我下载并安装/升级到这个仓库最新版本的 Antigravity 汉化与美化补丁（按 README 步骤执行）：
  https://github.com/ChipsWang1226/antigravity-theme-suite
  ```
- **方式二：应用内一键更新或终端手动升级**：
  - **已安装 `v1.6.1`**：可在客户端左侧栏提示或「系统设置 → 外观设置 → 智能增强工具 → 汉化增强补丁更新」直接点击一键升级；
  - **终端升级**：
    ```bash
    git pull
    python3 antigravity_patcher.py install
    ```
  完成后按 **`⌘ (Command) + Q`** 彻底退出 Antigravity 并重新打开即可生效。

### English Summary

- **Added — Full Antigravity `2.38.0` (and `2.37.0` gap) Localization (`4,113` static entries + `485` dynamic regex rules)**:
  - Covered Scheduled Automations (`Runs in` / `Same conversation each run` / `New conversation each run`), Account privacy mask (`Hide name and email`) & org names, Appearance `context and quota indicator` + scoped `[data-testid="context-usage-panel"]`, Browser per-site cookie management / Site Access / File Downloads / Chrome import, Enterprise Permissions V2, **Environments** (`Network secrets` & `Environment variables`, scoping `Key` inside credential modals to `变量名`), Models (`API Keys`, `Banked Resets`), App (`Computer use: app permissions`), Snow/Frost `Hide snow`, Queued Messages description update, Review `Show more` 200-item pagination, Live Voice rating feedback, oversized attachment path mentions, plugin `Reconnect` / `Disconnect` & theme overlay preview, and remaining `2.37.0` Model Selector / View Usage / disabled Marketplace / OAuth retry strings. Fixed `compiled_v9_res` filtering in `build_assets.py`.
- **Added — Ambient Seasonal Effects (`ambient`) & Scope Control (`ambientScope`)**:
  - Added 4 seasonal ambient effects (**Snow & Frost**, **Stardust**, **Sakura**, **Autumn**) with interactive pet step footprints/trails, plus a live 3-way **Ambient Effect Area** switch (**Chat Bottom** / **Official Area** / **Full Screen**).
- **Added — Full-Screen Pet Drag & Spring-Back (`mascotDrag`)**:
  - Added a **Pet Drag Area** option (**Default Area** vs **Full Screen (Spring Back)**) allowing pixel pets to be dragged anywhere on screen and smoothly bounce back to the composer bar on release.
- **Docs — Sectioned README Redesign**: Reorganized `README.md` and `README_EN.md` so each screenshot sits directly alongside its corresponding feature explanation, updated with the latest `v1.6.10` visuals.
- **Tests**: Passed all `build_assets.py`, `test_suite.py` (including 2.38.0 / Environments / `mascotDrag` / `ambientScope` assertions), `antigravity_patcher.py verify`, and macOS `codesign` checks.
- **Install / Upgrade**:
  - **Recommended for Beginners (AI Auto-Install/Upgrade)**: Paste this prompt directly to **Antigravity**:
    `Please clone and install or upgrade to the latest version of the Antigravity Chinese localization & UI enhancement patch from this repository following its README: https://github.com/ChipsWang1226/antigravity-theme-suite`
  - **In-App / Manual Terminal**: `v1.6.1` users can update directly from inside the app, or run `git pull && python3 antigravity_patcher.py install`, then quit Antigravity completely with `⌘ + Q` and reopen it.

**Full Changelog**: https://github.com/ChipsWang1226/antigravity-theme-suite/compare/v1.6.1...v1.6.10

---

## [v1.6.1] - 2026-12-04 (`20261204-v1.6.1`)

### ✨ 新增功能与体验优化（Added & Polished）

- **公开版客户端内「无打扰更新徽标与一键更新窗口」（`v10:patch-update:*` + `#ag-patch-update-modal`）**：
  - **启动零居中弹窗 · 随主题自适应轻徽标**：客户端启动约 5 秒后后台静默检查新版本（按 6 小时缓存节流，不拖慢启动）；发现新版本时**不主动居中弹出遮罩大框**，而是在左侧栏底部 `设置` 按钮与设置导航 `外观设置` 旁点亮**随 5 套主题 + 原版自适应**的柔和微光徽标（原版钴蓝/晴空蓝、莫兰迪陶土暖橙 `#C86D51`、Absolutely 经典赤陶 `#D97757`、暖纸深色琥珀赤陶 `#E28566`、Onyx 深海石青 `#76A7B5`），并将 **「汉化增强补丁更新」** 置顶高亮展示在「**系统设置 → 外观设置 → 智能增强工具**」顶部（支持一键 `忽略`、`立即更新…` 或关闭提醒，持久化写入 Electron `ag.patch.updatePrefs`）。
  - **点击展开详情窗口 & 三重抗限流检查链路**：仅在用户主动点击 `立即更新…` / `检查更新` 时才打开更新详情与进度窗口；检测链路依次支持 GitHub Releases API → `releases.atom`（免 REST API `403` 限流）→ `raw.githubusercontent.com/.../version.json`，精确比较语义化版本（避免 `v1.6` 与 `v1.6.0` 误报）。
  - **安全下载与无感重启安装**：仅允许通过 HTTPS 从 `ChipsWang1226/antigravity-zh-enhanced` 官方域下载 ZIP，自动完成文件头/体积上限与 `python3 -m py_compile` 完整性校验；就绪后点击 **「立即重启并完成更新」** 即安全退出并自动重装、刷新本地自愈镜像、重签并重新打开 Antigravity（全程保留 `patch_user/` 与 `i18n.override.json`；私人定制或进阶用户亦可在 `patch_user/config.json` 将 `modules.patchUpdateCheck` 设为 `false` 彻底关闭更新检测与设置入口）。
- **macOS 快捷键提示文案修正**：
  - 将 Omni 侧边栏预览与桌面宠物自定义弹窗的提示文案由 Windows 风格的 `Alt+` 统一修正为 macOS 原生 **`⌥ Option+`**（`⌥ Option+点击` / `⌥ Option+右键`）。

### ✅ 测试增强（Tests）

- `test_suite.py` 新增 `PATCH_SELF_UPDATER_BACKEND_OK`（语义版本比对、HTTPS 官方域白名单、`releases.atom` XML 解析、`version.json` 兜底）、`PATCH_SELF_UPDATE_SCRIPT_OK`（`/bin/sh -n` 语法校验）及前端 `4.12` 更新开关/弹窗状态同步与模拟跨重启 IPC 持久化回归测试。

### 🚀 安装与升级指南（Install & Upgrade Guide）

- **方式一：直接发给 Antigravity（AI）全自动安装 / 升级（最推荐，小白零门槛）**：
  如果你不熟悉终端命令，直接把下面这段话发给 **Antigravity**：
  ```text
  请帮我下载并安装/升级到这个仓库最新版本的 Antigravity 汉化与美化补丁（按 README 步骤执行）：
  https://github.com/ChipsWang1226/antigravity-theme-suite
  ```
- **方式二：终端手动升级（从 `v1.6` / `v1.5.x` 升级至 `v1.6.1`；升级至 `v1.6.1+` 后后续版本可直接在客户端更新窗口一键升级）**：
  ```bash
  git pull
  python3 antigravity_patcher.py install
  ```
  完成后按 **`⌘ (Command) + Q`** 彻底退出 Antigravity 并重新打开即可生效。

### English Summary

- **Added — Unobtrusive In-App Patch Update Badge & One-Click Self-Updater (`v10:patch-update:*` + `#ag-patch-update-modal`)**:
  - **Zero Startup Popup · 5-Theme Adaptive Badge**: Silently checks for new GitHub releases ~5s after launch (6-hour cache TTL) with a 3-tier rate-limit-resilient pipeline (`releases/latest` → `releases.atom` → `raw version.json`) and strict semver comparison (`v1.6` == `v1.6.0`). Instead of interrupting the workspace with a startup modal, it lights up a subtle, theme-matched badge on the sidebar **Settings** button and **Appearance** nav item (adapting across Native Blue, Morandi `#C86D51`, Absolutely `#D97757`, Warm Paper `#E28566`, and Onyx Slate-Teal `#76A7B5`), plus a pinned highlight card at the top of **Settings → Appearance → Smart Enhancements** (can also be completely hidden via `modules.patchUpdateCheck: false` in `patch_user/config.json`).
  - **Click-to-Open Modal & Verified Post-Quit Install**: Clicking **Update Now…** / **Check Updates** opens the theme-aware modal with release notes, **Skip**, **GitHub Release**, and **Download & Update**. Restricts archive downloads to HTTPS on official `ChipsWang1226/antigravity-zh-enhanced` hosts, verifies ZIP magic bytes, size limit, and `py_compile` integrity before safely exiting, running `antigravity_patcher.py install`, and reopening Antigravity.
- **Fixed — macOS Shortcut Labels (`Alt+` → `⌥ Option+`)**: Updated UI shortcut hints across Omni Side-Pane preview and the Desktop Pets customizer to match macOS keyboards (`⌥ Option+Click`, `⌥ Option+Right-Click`).
- **Tests**: Added `PATCH_SELF_UPDATER_BACKEND_OK`, `PATCH_SELF_UPDATE_SCRIPT_OK`, and Section `4.12` Settings UI + restart persistence tests in `test_suite.py`.
- **Install / Upgrade**:
  - **Recommended for Beginners (AI Auto-Install/Upgrade)**: Paste this prompt directly to **Antigravity**:
    `Please clone and install or upgrade to the latest version of the Antigravity Chinese localization & UI enhancement patch from this repository following its README: https://github.com/ChipsWang1226/antigravity-theme-suite`
  - **Manual Terminal**: Run `git pull && python3 antigravity_patcher.py install`, then quit Antigravity completely with `⌘ + Q` and reopen it (starting from `v1.6.1`, future releases can be updated directly from inside the app).

**Full Changelog**: https://github.com/ChipsWang1226/antigravity-theme-suite/compare/v1.6.0...v1.6.1

---

## [v1.6] - 2026-12-04 (`20261204-v1.6`)

### 📜 开源协议升级与合规署名（License Upgrade to GPL-3.0）

- **许可证切换为 GNU General Public License v3.0 (`GPL-3.0-only`)**：
  - 为合法合规纳入并署名 `RMvdesi/obsidian-prism` 桌面像素宠物引擎与原创像素美术资产，仓库根目录 [`LICENSE`](LICENSE) 正式切换为 **GPL-3.0-only**。
  - 新增 [`NOTICE`](NOTICE) 与 [`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md)，并在 `upstream_prism/`、`upstream_effort_slider/` 留存对应上游协议与修改声明，完整署名 `RMvdesi/obsidian-prism`、`LLYSH-HANNARI/antigravity-Codex-Claude-effort-slider`、`Anarcadia/chuanban-antigravity-theme-patch`、`ghang/ghang-antigravity-local-ui`、`0DNANCY/agy-claude-style`、`wp3171216237/dsh-TUI` 与 `Microqian2th/dsh-codex-effort-slider`。

### ✨ 4 项原生集成新特性（4 Native Integrated Features）

- **桌面像素宠物（Dual Mascot）+ 自定义数量/种类弹窗**：
  - 集成 `RMvdesi/obsidian-prism` 像素宠物舞台，**默认呈现经典双宠（小猫 + Clawd）**，并适配本补丁 5 套明暗主题（`data-ag-theme-mode`）及输入区聚焦与菜单避让逻辑。
  - 新增原生**宠物自定义弹窗**：可在「**系统设置 → 外观设置 → 智能增强工具 → 自定义数量/种类…**」或对宠物按 **`Option + 右键`** 自由组合 `0–4` 只主宠（小猫 / Clawd / Codex / Deepy）与迷你蟹群，也支持一键预设或对宠物 **`Shift + 右键`** 快捷轮换。
- **原版推理等级滑块（Codex 星尘 / Claude 像素抖动）性能优化集成**：
  - 采用原版 MIT `LLYSH-HANNARI` 推理等级滑块（支持 Gemini/Codex 星尘光效与 Claude 像素抖动渲染，模型选择菜单底部一键拖动）。
  - 针对 Electron 渲染进程完成 **4 项性能专项优化**：① `stepFrame` 动画帧缓存 Fiber 快照（避免每帧全量遍历 React Fiber 树）；② DOM 监听限定至 `opts.seat`（消除冗余全页 `subtree: true` Observer）；③ 移除 22 个星光粒子高耗 `box-shadow` 模糊重绘；④ 为 `.ces-ag-section` 与 `.ces-track` 添加 `contain: layout style`，大幅降低拖滑与页面响应卡顿。
- **全新原生重写：对话内联 Diff 预览（Inline Diff Preview）**：
  - 在 `dist/patch_backend.js`（`v10:inline-diff:read` IPC）与 `runtime_template.js` 主世界原生重写，严格遵循 5 套明暗主题配色及 **`[ EN | 中文 ]`** 热切换，支持在对话文件变更徽章下原地展开/折叠工作区 `git diff` 增删对比，内置敏感路径拦截（`.env`、SSH 密钥、系统关键文件等）。
- **全新原生重写：Omni 侧边栏预览 + 融合中文右键菜单**：
  - 主进程内置 `127.0.0.1` 随机端口与一次性 Token 鉴权本地网关（`AgOmniPreviewServer` / `v10:omni:rpc`），并与补丁原有主题化中文右键菜单**无缝融合**：新增「**在右侧边栏预览**」「**作为 @引用 填入输入框**」，同时支持对文件胶囊 **`Option + 点击`** 快捷预览。
  - 优先通过 React Fiber 调起 Antigravity 原生右侧浏览器侧边栏，若不可用则自动启用原生主题自适应滑出抽屉（`#ag-omni-drawer`）兜底，支持 Markdown / 图片 / 代码 / 目录与路径预览，并严格屏蔽 `.env` 等敏感路径返回 `403`。
- **智能增强工具统一开关 & 跨重启持久化**：
  - 在「**系统设置 → 外观设置 → 智能增强工具**」新增上述 4 项功能的独立热开关（**桌面像素宠物**、**推理等级滑块**、**对话内联 Diff 预览**、**Omni 侧边栏与路径预览**）；**首次安装全部默认开启**，偏好持久化写入 Electron 磁盘存储（`ag.patch.addons`），后续升级与重启自动保留用户的开关与宠物组合设置。

### ✅ 测试与构建增强（Tests & Build）

- `test_suite.py` 新增 **GPL-3.0 协议与署名完整性校验**、**宠物与滑块插件 Builder JSC 语法及 4 项性能优化标记校验**（`MASCOT_EFFORT_SYNTAX_OK`）、**Inline Diff / Omni 敏感路径防护与 Diff 解析后端校验**（`NATIVE_ADDONS_BACKEND_OK`），以及 **4 项开关双语同步 & 模拟重启 IPC 持久化回归测试**（全量 `test_suite.py` 100% 通过）。

### 🚀 安装与升级指南（Install & Upgrade Guide）

- **方式一：直接发给 Antigravity（AI）全自动安装 / 升级（最推荐，小白零门槛）**：
  如果你不熟悉终端命令，直接把下面这段话发给 **Antigravity**，让它帮你全自动拉取、安装或升级到最新版：
  ```text
  请帮我下载并安装/升级到这个仓库最新版本的 Antigravity 汉化与美化补丁（按 README 步骤执行）：
  https://github.com/ChipsWang1226/antigravity-theme-suite
  ```
- **方式二：终端手动升级（从 `v1.5.x` 升级至 `v1.6`）**：
  ```bash
  git pull
  python3 antigravity_patcher.py install
  ```
  完成后按 **`⌘ (Command) + Q`** 彻底退出 Antigravity 并重新打开即可生效（原有 `~/.gemini/antigravity/patch_user/` 定制配置、`i18n.override.json`、主题配色与独立字体设置均自动保留）。

### English Summary

- **License Upgrade — GNU GPL-3.0-only & Full Attribution**: Switched the repository license from MIT to **GPL-3.0-only** ([`LICENSE`](LICENSE)) and added [`NOTICE`](NOTICE) and [`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md) alongside `upstream_prism/` and `upstream_effort_slider/` snapshots to fully comply with `RMvdesi/obsidian-prism` (GPL-3.0) and credit all MIT upstreams (`LLYSH-HANNARI/antigravity-Codex-Claude-effort-slider`, `Anarcadia/chuanban-antigravity-theme-patch`, `ghang/ghang-antigravity-local-ui`, etc.).
- **Added — Desktop Pixel Pets (`Dual Mascot`) + Customizer Modal**: Integrates `RMvdesi/obsidian-prism`'s pixel mascot rig (defaults to classic 2 pets: Cat + Clawd), adapted to all 5 dark/light themes (`data-ag-theme-mode`). Customize 0–4 main pets (Cat / Clawd / Codex / Deepy) and mini crabs via **Settings → Appearance → Smart Enhancements → Customize…** or **`Option + Right-Click`** (**`Shift + Right-Click`** quick-cycles presets).
- **Added — Performance-Tuned Original Reasoning Effort Slider (`Codex` Stardust / `Claude` Dither)**: Integrates the original MIT `LLYSH-HANNARI` slider with 4 optimization fixes: Fiber snapshot caching during `requestAnimationFrame`, scoping DOM observation to `opts.seat`, removing expensive per-particle blur `box-shadow` on 22 `.ces-star__dot` nodes, and adding `contain: layout style`.
- **Added — Cleanly Rewritten Native Inline Diff Preview & Omni Side-Pane Preview**:
  - **Inline Diff (`v10:inline-diff:read`)**: Expand/collapse workspace `git diff` inline under conversation file pills with 5-theme and `[ EN | 中文 ]` adaptation plus sensitive-path blocking.
  - **Omni Side-Pane (`v10:omni:rpc` + `AgOmniPreviewServer`)**: Token-authenticated `127.0.0.1` preview gateway seamlessly fused into the themed Chinese context menu (**Preview in Side Pane**, **Insert as @Mention**, and **`Option + Click`**), targeting the native Browser Side Pane with a fallback slide-over drawer (`#ag-omni-drawer`) while blocking `.env`, SSH keys, and system secrets (`403`).
- **Added — Persistent Smart Enhancement Toggles**: All 4 new modules have live bilingual toggles under **Settings → Appearance → Smart Enhancements**, enabled by default on fresh install and persisted across restarts in Electron storage (`ag.patch.addons`).
- **Tests**: Expanded `test_suite.py` with GPL-3.0/notice assertions, mascot & effort slider builder syntax + performance-fix checks (`MASCOT_EFFORT_SYNTAX_OK`), Inline Diff/Omni security tests (`NATIVE_ADDONS_BACKEND_OK`), and simulated-restart settings persistence checks.
- **Install / Upgrade**:
  - **Recommended for Beginners (AI Auto-Install/Upgrade)**: Paste this prompt directly to **Antigravity**:
    `Please clone and install or upgrade to the latest version of the Antigravity Chinese localization & UI enhancement patch from this repository following its README: https://github.com/ChipsWang1226/antigravity-theme-suite`
  - **Manual Terminal**: Run `git pull && python3 antigravity_patcher.py install`, then quit Antigravity completely with `⌘ + Q` and reopen it.

**Full Changelog**: https://github.com/ChipsWang1226/antigravity-theme-suite/compare/v1.5.3...v1.6.0

---

## [v1.5.3] - 2026-12-02 (`20261202-v1.5.3`)

### 🐛 Bug 修复（Bug Fixes）

- **修复 Antigravity 2.37.0+ 非 4 字节对齐 ASAR 文件头解包/打包错位（Chromium Pickle padding）**：
  - **问题根因**：官方 `2.37.0` 起 `app.asar` 的 header JSON 长度（如 `309766` 字节）非 4 的倍数，ASAR / Chromium Pickle 规范会在 header 末尾补 `1–3` 个 `\x00` 对齐字节；旧版 `antigravity_patcher.py` 的 `read_asar_entry` 与 `unpack_asar` 直接使用 `16 + header_size` 计算数据区起始偏移，且 `pack_asar` 未做 4 字节对齐填充，导致自动更新续打或手动 `install` 后所有打包文件整体错位（例如错位 2 字节），Electron 无法读取 `package.json` / `dist/main.js` 而回退弹出默认 `default_app.asar` 兜底窗口。
  - **修复内容**：新增 `_read_asar_header()` 统一通过 `8 + header_pickle_size` 计算数据区起始偏移（同时修复 `read_asar_entry` 与 `unpack_asar`），并在 `pack_asar` 写入按 4 字节对齐的 header 长度与 `\x00` 填充字节。
  - **已中招用户恢复方式**：升级到 `v1.5.3` 后重新执行一次 `python3 antigravity_patcher.py install`（会自动基于完好的官方备份 `app.asar.bak` 重新构建并同步 `~/.gemini/antigravity/patch_runtime/`），再按 **`⌘ (Command) + Q`** 彻底退出后重新打开 Antigravity 即可恢复。
- **修复最大化右侧面板悬浮输入框（Floating Composer）展开态顶角破框 / 溢出 UI Bug**：
  - **问题根因**：纯 CSS 兄弟选择器无法区分折叠态/空壳/绝对定位节点与真实流内可见顶部托盘，导致悬浮输入框展开时错误抹平 `.surface-composer-card` 顶圆角，产生顶角溢框。
  - **修复内容**：在运行时新增 `syncComposerTrayState()` 与交互防抖监听，仅当实测存在可见流内顶部托盘（`height >= 8px`、非隐藏/绝对定位）时才标记 `data-ag-has-tray="1"` 与 `data-ag-composer-tray="1"`，并修正 `.agy-floating-composer-pill[data-has-status="true"] > .surface-composer-card` 圆角。
- **修复 `i18n.override.json` 自定义豁免透传与异步配额页脚翻译**：
  - `patch_backend.js` 的 `normalizeOverrideDict()` 现会保留用户按需配置的 `_exemptPopups` 与 `_exemptRegexes` 数组（仍自动过滤 `_comment` 等其他 `_` 字段）。
  - 运行时同步支持用户按需通过 `_exemptPopups: ["quota"]` 豁免 `[data-testid="model-quota-panel"]` 整弹窗子树，同时放行其内静态与异步加载的 `[data-testid="model-quota-plan-footer"]` 套餐副标题翻译（默认公开版行为不变，配额弹窗常用词条仍保持汉化）。

### 🌐 词库与新版界面适配（Localization & 2.36 / 2.37 Adaptation）

- **公开版全面补齐 Antigravity 2.36.0 / 2.37.0 新版界面与升级按钮汉化**：
  - 新增 **21** 条静态词条（同时恢复 `Upgrade` → `升级方案`）与 **4** 条动态正则（总计 **3,908** 条静态词条 + **438** 条动态正则），全面覆盖 `2.37.0` 模型选择器改版与升级按钮文案（`Upgrade`、`Upgrade to AI Pro`、`Upgrade to AI Ultra`、`Upgrade to AI Plus`、`Pro plan`、`Not available on your plan`、`Higher limits on AI Pro / Ultra`、`Starter Quota`、`Your plan: ...`）、`2.36.0` 悬浮输入框实时状态栏（`Subagent needs approval`、`Question waiting`、`Compacting`、`Unread message`、`1 Comment` / `N Comments`、`Attached` / `N Attached`、`... — restore split view`）及语音通话总结状态（`Summarizing call...`）。
  - 公开版默认将上述界面、升级按钮、`Add Context (+)` 菜单及 `Usage / Quota` 用量弹窗全部汉化；如个人偏好保留部分英文，仍可随时通过 `~/.gemini/antigravity/patch_user/i18n.override.json` 按需覆盖或配置 `_exemptPopups` / `_exemptRegexes`。

### ✅ 测试增强（Tests）

- `test_suite.py` 新增 `ASAR_ALIGNMENT_OK`（覆盖 header 长度对 4 取模 `0 / 1 / 2 / 3` 往返校验）、`OVERRIDE_EXEMPT_BRIDGE_OK`（校验 `normalizeOverrideDict` 保留豁免数组）、`4.9b` 公开版默认升级按钮/状态词条汉化校验以及 `4.10` 异步 `model-quota-plan-footer` 与双语切换 E2E 回归测试。

### 🚀 安装与升级指南（Install & Upgrade Guide）

- **方式一：直接发给 Antigravity（AI）全自动安装 / 升级（最推荐，小白零门槛）**：
  如果你不熟悉终端命令，直接把下面这段话发给 **Antigravity**，让它帮你全自动拉取、安装或升级到最新版：
  ```text
  请帮我下载并安装/升级到这个仓库最新版本的 Antigravity 汉化与美化补丁（按 README 步骤执行）：
  https://github.com/ChipsWang1226/antigravity-theme-suite
  ```
- **方式二：终端手动升级（从 `v1.5.2` 升级至 `v1.5.3`）**：
  ```bash
  git pull
  python3 antigravity_patcher.py install
  ```
  完成后按 **`⌘ (Command) + Q`** 彻底退出 Antigravity 并重新打开即可生效（原有 `~/.gemini/antigravity/patch_user/` 定制配置、主题配色与独立字体设置均自动保留）。

### English Summary

- **Fixed — ASAR 4-byte Pickle header alignment for Antigravity 2.37.0+**: Official `2.37.0` ships an `app.asar` whose JSON header size (`309766` bytes) is not a multiple of 4, padded with trailing `\x00` bytes under the Chromium Pickle format. `read_asar_entry` and `unpack_asar` previously used `16 + header_size`, and `pack_asar` omitted 4-byte padding, shifting file offsets and causing Electron to fall back to `default_app.asar`. Added `_read_asar_header()` (`8 + header_pickle_size`) and 4-byte `\x00` header padding in `pack_asar`. Users who hit the fallback window after updating can upgrade to `v1.5.3`, re-run `python3 antigravity_patcher.py install` (which rebuilds cleanly from the intact `app.asar.bak`), and fully restart via `⌘ + Q`.
- **Fixed — Floating Composer expanded top-corner UI clipping**: Replaced fragile pure-CSS sibling selectors with runtime visibility measurement (`syncComposerTrayState()`, `data-ag-has-tray="1"`, `data-ag-composer-tray="1"`) plus `.agy-floating-composer-pill[data-has-status="true"] > .surface-composer-card` border-radius correction so collapsed or overlay siblings no longer flatten inner top corners.
- **Fixed — `i18n.override.json` custom exemption bridge & async quota footer translation**: `normalizeOverrideDict()` now preserves `_exemptPopups` and `_exemptRegexes`, and the runtime supports optional user exemption of `[data-testid="model-quota-panel"]` via `_exemptPopups: ["quota"]` while still translating static and asynchronously mounted `[data-testid="model-quota-plan-footer"]` subtitles (default public localization for quota labels remains unchanged).
- **Added — Full Antigravity 2.36 / 2.37 localization (including Upgrade buttons & `Pro plan`)**: Added 21 static entries (plus restored `Upgrade`) and 4 dynamic regex rules (totaling **3,908** static entries + **438** dynamic regexes) covering the 2.37.0 model selector redesign, upgrade actions (`Upgrade`, `Upgrade to AI Pro`, `Upgrade to AI Ultra`, `Upgrade to AI Plus`, `Pro plan`), 2.36.0 Floating Composer status bar, and voice call summarizing states. In the public edition, these controls—alongside `Add Context (+)` and `Usage / Quota`—are localized by default, while power users can still keep any item in English via `i18n.override.json`.
- **Tests**: Added `ASAR_ALIGNMENT_OK` (header length `0 / 1 / 2 / 3 mod 4` roundtrips), `OVERRIDE_EXEMPT_BRIDGE_OK`, Section `4.9b` public default upgrade/status translation checks, and Section `4.10` async `model-quota-plan-footer` + EN/ZH toggle E2E assertions.
- **Install / Upgrade**:
  - **Recommended for Beginners (AI Auto-Install/Upgrade)**: Paste this prompt directly to **Antigravity**:
    `Please clone and install or upgrade to the latest version of the Antigravity Chinese localization & UI enhancement patch from this repository following its README: https://github.com/ChipsWang1226/antigravity-theme-suite`
  - **Manual Terminal**: Run `git pull && python3 antigravity_patcher.py install`, then quit Antigravity completely with `⌘ + Q` and reopen it.

---

## [v1.5.2] - 2026-12-01 (`20261201-v1.5.2`)

### ✨ 新增与优化（Added & Improved）

- **模型配额条刷新优化（`quota-bar`）**：
  - 每次对话（Turn）完成后约 **1 秒**自动强制刷新一次配额，无需等待下一轮轮询；仅读取本地数据，**不消耗 Token**。生成过程中的指标变化触发带 10 秒冷却，避免频繁刷新。
  - 状态监听间隔由 1.5 秒缩短为 0.5 秒，对话结束后的配额数字更新更及时。
  - 「**系统设置 → 外观界面**」新增「**闲置刷新**」分段按钮（`10s / 20s / 25s / 30s / 60s`，默认 `30s`；原固定为 60 秒），修改后热生效，并通过 Cookie 与本地存储跨端口持久化；旧版 3/4 字段偏好数据自动兼容。
- **用户词条覆盖增强（`i18n.override.json`）**：支持在 `~/.gemini/antigravity/patch_user/i18n.override.json` 中使用 `_exemptPopups` 与 `_exemptRegexes`，自定义需要保持英文的弹窗与正则豁免项（仅本机生效，默认不改变任何公开版行为）。
- **测试增强**：`test_suite.py` 新增 `QB_REFRESH_LOGIC_OK` 单测，覆盖刷新秒数归一化与边界钳制、5 字段偏好 Cookie 往返、旧格式向后兼容及对话结束信号判定。

### 🚀 安装与升级指南（Install & Upgrade Guide）

- **方式一：直接发给 Antigravity（AI）全自动安装 / 升级（最推荐，小白零门槛）**：
  如果你不熟悉终端命令，直接把下面这段话发给 **Antigravity**，让它帮你全自动拉取、安装或升级到最新版：
  ```text
  请帮我下载并安装/升级到这个仓库最新版本的 Antigravity 汉化与美化补丁（按 README 步骤执行）：
  https://github.com/ChipsWang1226/antigravity-theme-suite
  ```
- **方式二：终端手动升级（从 `v1.5.1` 升级至 `v1.5.2`）**：
  ```bash
  git pull
  python3 antigravity_patcher.py install
  ```
  完成后按 **`⌘ (Command) + Q`** 彻底退出 Antigravity 并重新打开即可生效（原有 `~/.gemini/antigravity/patch_user/` 定制配置、主题配色与独立字体设置均自动保留）。

### English Summary

- **Improved — Quota bar refresh**: Quota is force-refreshed ~1s after each finished turn (local data only, zero tokens), with a 10s cooldown for mid-turn metric changes; state watch interval reduced from 1.5s to 0.5s. **Settings → Appearance** adds an **Idle Refresh** segmented control (`10s / 20s / 25s / 30s / 60s`, default `30s`, previously fixed at 60s), hot-applied and persisted across ports; legacy 3/4-field preference cookies remain compatible.
- **Tests**: Added `QB_REFRESH_LOGIC_OK` covering refresh-seconds normalization/clamping, 5-field cookie roundtrip, legacy compatibility, and turn-end detection.
- **Install / Upgrade**:
  - **Recommended for Beginners (AI Auto-Install/Upgrade)**: Paste this prompt directly to **Antigravity**:
    `Please clone and install or upgrade to the latest version of the Antigravity Chinese localization & UI enhancement patch from this repository following its README: https://github.com/ChipsWang1226/antigravity-theme-suite`
  - **Manual Terminal**: Run `git pull && python3 antigravity_patcher.py install`, then quit Antigravity completely with `⌘ + Q` and reopen it.

---

## [v1.5.1] - 2026-12-01 (`20261201-v1.5.1`)

### ✨ 新增与优化（Added & Improved）

- **macOS 应用内「重启以更新」自动续打汉化补丁（`autoRepatchOnUpdate`）**：
  - 安装补丁时会自动将最小自愈运行集（`antigravity_patcher.py`、`version.json`、`assets/*`、`upstream_ghang/*`）原子镜像至 `~/.gemini/antigravity/patch_runtime/`，不依赖原始 git 仓库目录是否移动或删除。
  - 通过客户端右上角「重启以更新」校验 Google LLC 官方签名并原子替换新版 `.app` 后，脱管更新脚本会自动触发事务化预打包与补丁续打（内置 90 秒超时保护），更新重启后直接保持汉化与个人主题，无需再手动重跑 `install`。
  - **失败自动回滚（不阻塞启动）**：若未来官方新版结构变化导致自动续打失败或超时，脚本会自动将 `app.asar.bak` 还原为官方原版 `app.asar` 并重新签名后正常启动客户端，完整日志留存于 `~/.gemini/antigravity/patch_cache/auto_repatch.log`。
  - 新增 `config.json` 配置开关 `"autoRepatchOnUpdate": true`（默认开启；设为 `false` 即可退回更新后保持官方原版）。
- **校验与自动化测试增强**：
  - `antigravity_patcher.py install` 新增 `--app-path` 与 `--no-sync-mirror` 参数，`verify` 新增 **`4d`** 检查项校验 `~/.gemini/antigravity/patch_runtime/` 本地自愈镜像版本一致性和完整性。
  - `test_suite.py` 新增端到端沙盒测试 **`AUTO_REPATCH_E2E_OK`**，验证更新后自动续打成功及模拟异常时的自动回滚链路。

### 💡 使用说明：关于「下一句提示词预测（Ghost Bar）」

- **纯本地引擎的适用范围**：默认的零消耗本地引擎只依据少量严格规则触发（如 `task.md` 未完成待办、结尾明确询问「帮你……吗？」、推荐验证命令或未解决的工具报错），平时普通问答或确认场景触发率偏低、体感相对鸡肋；如果你想要更聪明、懂上下文语义的下一句预测，建议在 `~/.gemini/antigravity/patch_user/config.json` 中填写官方 `nextPrompt.geminiApiKey`（或设置环境变量 `GEMINI_API_KEY`），启用 Gemini API 增强预测。
- **不需要时如何关闭 / 移除**：
  - **一键关闭（推荐）**：直接在「**系统设置 → 外观界面 → 智能增强工具**」把「下一句提示词预测」切换为关闭即可，零性能占用。
  - **进阶彻底禁用**：直接让 Antigravity（AI）帮你编辑本地 `~/.gemini/antigravity/patch_user/config.json`（把 `modules.nextPrompt` 改为 `false`，甚至删除对应本地配置项），修改后约 1 秒热生效。

### 🚀 安装与升级指南（Install & Upgrade Guide）

- **方式一：直接发给 Antigravity（AI）全自动安装 / 升级（最推荐，小白零门槛）**：
  如果你不熟悉终端命令，直接把下面这段话发给 **Antigravity**，让它帮你全自动拉取、安装或升级到最新版：
  ```text
  请帮我下载并安装/升级到这个仓库最新版本的 Antigravity 汉化与美化补丁（按 README 步骤执行）：
  https://github.com/ChipsWang1226/antigravity-theme-suite
  ```
- **方式二：终端手动升级（从 `v1.5.0` 升级至 `v1.5.1`）**：
  ```bash
  git pull
  python3 antigravity_patcher.py install
  ```
  完成后按 **`⌘ (Command) + Q`** 彻底退出 Antigravity 并重新打开即可生效（原有 `~/.gemini/antigravity/patch_user/` 定制配置、主题配色与独立字体设置均自动保留）。

### English Summary

- **Added — Post-Update Auto-Repatch Mirror & Rollback (`autoRepatchOnUpdate`)**: `install` atomically mirrors minimal runtime assets to `~/.gemini/antigravity/patch_runtime/`. After macOS in-app "Restart to Update" verifies Google LLC's official signature and swaps `.app`, the detached updater script runs transactional auto-repatching (with a 90s timeout). On any failure, it automatically rolls back `app.asar.bak` and re-signs so the updated app still launches cleanly (`~/.gemini/antigravity/patch_cache/auto_repatch.log`). Configurable via `"autoRepatchOnUpdate": true` in `config.json`.
- **Verification & Tests**: Added `--app-path` / `--no-sync-mirror` CLI flags, `verify` check `4d` (mirror integrity & version check), and `AUTO_REPATCH_E2E_OK` end-to-end sandbox test in `test_suite.py`.
- **Usage Note — Next-Prompt Prediction (Ghost Bar)**: The default zero-cost local engine relies on strict heuristics (`task.md` TODOs, single-step offers, test commands, or tool errors), so it triggers infrequently in casual chats. For smart semantic predictions, configure your official `nextPrompt.geminiApiKey` in `~/.gemini/antigravity/patch_user/config.json` (or `GEMINI_API_KEY`). If you don't need it, simply toggle it off in **Settings → Appearance → Smart Enhancement Tools** (or ask Antigravity to set `modules.nextPrompt` to `false` in `config.json`).
- **Install / Upgrade**:
  - **Recommended for Beginners (AI Auto-Install/Upgrade)**: Paste this prompt directly to **Antigravity**:
    `Please clone and install or upgrade to the latest version of the Antigravity Chinese localization & UI enhancement patch from this repository following its README: https://github.com/ChipsWang1226/antigravity-theme-suite`
  - **Manual Terminal**: Run `git pull && python3 antigravity_patcher.py install`, then quit Antigravity completely with `⌘ + Q` and reopen it.

---

## [v1.5.0] - 2026-12-01 (`20261201-v1.5`)

### ✨ 新增功能（Added）

- **长对话压缩后防失忆 Hook（`rehydrate_after_compact.py`）**：
  - 安装器自动部署 `rehydrate_after_compact.py` 至 `~/.gemini/antigravity/patch_user/`，并增量注册官方 `~/.gemini/config/hooks.json` 的 `PreInvocation` Hook（`ag-post-compact-rehydrate`）。
  - 检测到长上下文触发压缩（`CHECKPOINT`）后，自动脱敏提取并恢复用户需求时间线、近期关键交互、已修改/阅读文件列表及 `task.md` 待办进度，注入模型上下文防遗忘；支持在「**系统设置 → 外观界面 → 智能增强工具**」一键开关。
- **Token 统计面板 API 参考成本估算（`tokenAnalytics`）**：
  - 顶部新增 **API 参考成本栏**：支持 USD `$` / CNY `¥` 一键切换、**缓存已省金额**徽章与按模型拆分的成本列，覆盖 Gemini 4（Argon / Carbon / Hydrogen / Neon）、Gemini 3.8 Flash、Claude 与 GPT 等公开费率估算。
- **下一句提示词预测 Ghost Bar（`nextPrompt`）**：
  - 在空输入框上方以半透明虚线提示条展示预测的下一句用户提示词，默认使用零消耗本地上下文引擎（自动识别 `task.md` 待办、助手单步提议、验证命令或未解决报错，并在 A/B 多选与已勾选 `[x]` 任务上严格留空）。
  - 可选在 `~/.gemini/antigravity/patch_user/config.json` 配置 `nextPrompt.geminiApiKey`（或环境变量 `GEMINI_API_KEY`）启用官方 Gemini API 增强预测。
  - 内置 8 重安全门控：按 **`Tab`** 或点击「**Tab 填入**」**仅填入不自动发送**，按 `Esc` 或点击 `×` 立即关闭，并在外观设置「智能增强工具」提供一键开关。
- **校验与自动化测试增强**：
  - `antigravity_patcher.py verify` 升级 **`3b`** 检查项以校验更新桥接、提示词预测与防失忆 IPC 标记，并新增 **`4c`** 检查项验证 `rehydrate_after_compact.py` 的 Python 3.9 语法编译与 `hooks.json` 注册状态。
  - `test_suite.py` 新增 API 费率与成本计算单测、Ghost Bar 8 重门控与 `Tab`/`Esc` 交互单测、`NEXT_PROMPT_BACKEND_OK`、`NEXT_PROMPT_IPC_ASYNC_OK` 与 `REHYDRATE_HOOK_TEST_OK` 子进程校验。

### 🚀 安装与升级指南（Install & Upgrade Guide）

- **方式一：直接发给 Antigravity（AI）全自动安装 / 升级（最推荐，小白零门槛）**：
  如果你不熟悉终端命令，直接把下面这段话发给 **Antigravity**，让它帮你全自动拉取、安装或升级到最新版：
  ```text
  请帮我下载并安装/升级到这个仓库最新版本的 Antigravity 汉化与美化补丁（按 README 步骤执行）：
  https://github.com/ChipsWang1226/antigravity-theme-suite
  ```
- **方式二：终端手动升级（从 `v1.4.0` 升级至 `v1.5.0`）**：
  ```bash
  git pull
  python3 antigravity_patcher.py install
  ```
  完成后按 **`⌘ (Command) + Q`** 彻底退出 Antigravity 并重新打开即可生效（原有 `~/.gemini/antigravity/patch_user/` 定制配置、主题配色与独立字体设置均自动保留）。
- **使用「重启以更新」升级官方客户端后**：
  - 官方客户端更新覆盖 `app.asar` 后，只需重新运行一次 `python3 antigravity_patcher.py install`（或发给 AI 帮你重装），补丁器会自动识别新版 `app.asar`、同步刷新纯净备份 `app.asar.bak` 并恢复中文增强补丁。

### English Summary

- **Added — Post-Compaction Context Rehydration Hook (`rehydrate_after_compact.py`)**: Automatically deployed to `~/.gemini/antigravity/patch_user/` and incrementally registered as `ag-post-compact-rehydrate` (`PreInvocation`) in `~/.gemini/config/hooks.json`. After long-context `CHECKPOINT` compaction, redacts and restores the requirement timeline, recent turns, read/modified files, and `task.md`; toggleable under **Settings → Appearance → Smart Enhancement Tools**.
- **Added — Token Analytics API Cost Estimator (`tokenAnalytics`)**: Added a top **API reference cost bar** with USD `$` / CNY `¥` toggle, cache-savings badge, and per-model cost column covering Gemini 4 (Argon / Carbon / Hydrogen / Neon), Gemini 3.8 Flash, Claude, and GPT public pricing.
- **Added — Next-Prompt Prediction Ghost Bar (`nextPrompt`)**: Subtle dashed suggestion bar above an empty composer powered by a zero-cost local context engine by default (with optional official Gemini API via `nextPrompt.geminiApiKey` or `GEMINI_API_KEY`). Protected by 8 safety gates: **`Tab`** / **Tab Fill** fills **without auto-sending**, `Esc` / `×` dismisses, and it can be toggled under **Settings → Appearance → Smart Enhancement Tools**.
- **Verification & Tests**: Updated check `3b` and added check `4c` (`rehydrate_after_compact.py` Python 3.9 syntax + `hooks.json` registration) in `antigravity_patcher.py verify`; expanded `test_suite.py` with cost estimation, 8-gate Ghost Bar, `NEXT_PROMPT_BACKEND_OK`, `NEXT_PROMPT_IPC_ASYNC_OK`, and `REHYDRATE_HOOK_TEST_OK` checks.
- **Install / Upgrade**:
  - **Recommended for Beginners (AI Auto-Install/Upgrade)**: Paste this prompt directly to **Antigravity**:
    `Please clone and install or upgrade to the latest version of the Antigravity Chinese localization & UI enhancement patch from this repository following its README: https://github.com/ChipsWang1226/antigravity-theme-suite`
  - **Manual Terminal**: Run `git pull && python3 antigravity_patcher.py install`, then quit Antigravity completely with `⌘ + Q` and reopen it. After any future official update via **Restart to Update**, re-run `python3 antigravity_patcher.py install` to refresh `app.asar.bak` and reapply the patch.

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
  https://github.com/ChipsWang1226/antigravity-theme-suite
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
    `Please clone and install or upgrade to the latest version of the Antigravity Chinese localization & UI enhancement patch from this repository following its README: https://github.com/ChipsWang1226/antigravity-theme-suite`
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

[v1.5.3]: https://github.com/ChipsWang1226/antigravity-theme-suite/compare/v1.5.2...v1.5.3
[v1.5.2]: https://github.com/ChipsWang1226/antigravity-theme-suite/compare/v1.5.1...v1.5.2
[v1.5.1]: https://github.com/ChipsWang1226/antigravity-theme-suite/compare/v1.5.0...v1.5.1
[v1.5.0]: https://github.com/ChipsWang1226/antigravity-theme-suite/compare/v1.4.0...v1.5.0
[v1.4.0]: https://github.com/ChipsWang1226/antigravity-theme-suite/compare/v1.3.0...v1.4.0
[v1.3.0]: https://github.com/ChipsWang1226/antigravity-theme-suite/releases/tag/v1.3.0
