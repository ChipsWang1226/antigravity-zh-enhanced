<p align="center">
  <strong>简体中文</strong> | <a href="README_EN.md">English</a> | <a href="CHANGELOG.md">更新日志</a> | <a href="LICENSE">GPL-3.0 协议</a> | <a href="THIRD_PARTY_NOTICES.md">第三方署名</a>
</p>

# Google Antigravity 2.0+ macOS 主题美化与功能增强整合包 (v1.8.10)

<p align="center"><sub>原仓库名：<code>antigravity-zh-enhanced</code>，现已更名为 <code>antigravity-theme-suite</code>（旧链接由 GitHub 自动跳转，旧版应用内更新器保持兼容）</sub></p>

[![License: GPL v3](https://img.shields.io/badge/License-GPLv3-blue.svg)](LICENSE)

面向 macOS 桌面端 Google Antigravity 2.0+ 的开源深度融合**主题美化与功能增强整合包**。本项目以 **GNU GPL-3.0 开源协议**发布，融合并重构了 [Anarcadia/chuanban-antigravity-theme-patch](https://github.com/Anarcadia/chuanban-antigravity-theme-patch)、[ghang/ghang-antigravity-local-ui](https://github.com/ghang/ghang-antigravity-local-ui)、[RMvdesi/obsidian-prism](https://github.com/RMvdesi/obsidian-prism)、[LLYSH-HANNARI/antigravity-Codex-Claude-effort-slider](https://github.com/LLYSH-HANNARI/antigravity-Codex-Claude-effort-slider)、[yunjuanyunshu114-byte/antigravity-observer](https://github.com/yunjuanyunshu114-byte/antigravity-observer) 与 [gggGalvin/cosmo-dual](https://github.com/gggGalvin/cosmo-dual) 的精选特性，并提供原生重写的 **Gemini 猫娘挂件**、**上下文深度观察窗**、**上下文圆环弹窗增强**、**对话内联 Diff 预览**、**Omni 侧边栏预览**、**桌面氛围特效**、**宇宙双境动态主题**与**冷启动开屏粒子动效**，做到**零外部 Node.js、零 CDP 调试端口、零后台常驻进程、默认保持官方原版外观**，并支持随时一键无损还原官方原版。

> **📢 v1.8.00 重大方向调整：正式退役外挂 DOM 汉化，全面转向「美化 + 功能增强整合」**  
> 感谢一路陪伴本项目从早期词库走到今天的每一位朋友！由于 **Google 官方已正式下发内置中文支持（如繁体中文 `zh-TW`）**，Antigravity 原生多语言体系已经覆盖绝大部分界面文案。继续维护侵入式整页 DOM 替换、动态正则分桶与 Electron 原生菜单硬改，不仅与官方译文重复甚至冲突，还会带来额外的运行时扫描开销。  
> 因此，自 **`v1.8.00`** 起，本项目正式**取消外挂中文汉化功能**：
> - **已彻底移除**：旧版静态词典（`data/*`、`assets/dictionary.json`）、动态正则引擎（`assets/dynamic_regex.json`）、整页 DOM `MutationObserver` 翻译器、Electron 原生菜单/弹窗文案硬替换，以及整合包内多余的 `[ EN | 中文 ]` 语言切换开关（原用户目录 `i18n.override.json` 仍安全保留在磁盘、不会被删除，但不再读取）。
> - **官方界面原样呈现**：你在 Antigravity 官方设置中选择什么语言（繁体中文、英文等），客户端就原汁原味显示什么语言——零翻译性能损耗、零官方升级错翻风险。
> - **自绘增强面板保持清晰中文**：所有由本整合包绘制的增强 UI（设置抽屉、性能指标、上下文观察窗、猫娘挂件、开屏与更新窗）继续保持清晰简体中文，并全面适配官方多语言下的选择器与文案（如 `Usage / 用量 / 配額`、`檢視用量`、`低/中/高/特高/最高`、`佇列` 与 `選擇專案` 等）。
> - **v1.8.10 深度性能优化 & 大规模稳定性修复**：推理等级滑块全面重构为**纯 GPU `translate3d` 合成管线**（零 `clip-path`、零每帧渐变重绘、零全局 `:has()` 选择器风暴、240Hz 拖动 `rAF` 合帧、Claude 点阵缓存限帧与宇宙菜单模糊降载），并补齐 Orchestrator 全部 5 处多语言档位消歧、`enabled: false <-> true` 热禁用/热恢复零泄漏闭环、`patch_runtime` 镜像补齐 `upstream_file_preview/` 与配额条 SVG 几何兜底（完整更新明细见 [`CHANGELOG.md`](CHANGELOG.md)）。

---

## 💻 适用环境与前置要求

- **操作系统**：**仅支持 macOS 桌面端**（Apple Silicon / Intel 均可；脚本直接读取 `/Applications/Antigravity.app` 并调用 macOS 原生 `codesign` 与 `JavaScriptCore`）。
- **目标应用**：已安装官方原版 `/Applications/Antigravity.app`（完整适配至最新 `2.43.1`）。
- **运行依赖**：macOS 系统自带或已安装的 `python3`（纯标准库实现，**无需任何第三方 `pip` 依赖**，也无需安装 Node.js）。

---

## ✨ 功能特性与实机展示

### 1. 轻量化架构、官方多语言原生兼容 & 更新自适应

- **告别侵入式 DOM 汉化**：顺应 Google 官方内置多语言支持，已移除旧版整页 DOM 词典、动态正则与原生菜单替换逻辑（及整合包内冗余的语言切换开关），零 DOM 翻译开销，完整兼容官方繁体中文、英文等界面；补丁自绘增强界面保持清晰简体中文。
- **全组件多语言兼容与稳定性加固（`v1.8.00` / `v1.8.10`）**：适配 Antigravity `2.43.1`，覆盖上下文圆环弹窗 `Usage / 用量 / 配額`、猫娘 `2.41.1+` 权限确认与繁中按钮探测、推理滑块 `[data-testid="model-selector-view-usage"]` + 多语言 300ms 防误触与英/繁/简/日/韩 5 处（含 Orchestrator）档位消歧、配额条主题栏 SVG 几何兜底、`enabled: false <-> true` 热切换零泄漏闭环与 `patch_runtime` 全插件镜像同步（完整修复记录见 [`CHANGELOG.md`](CHANGELOG.md)）。
- **更新自适应与死锁修复**：内置 TanStack Router 设置弹窗假死自愈、防双倍缩放快捷键保护、ASAR 4 字节对齐读写修复，以及 macOS「重启以更新」签名校验桥接与 `~/.gemini/antigravity/patch_runtime/` 更新后自动续打镜像（支持失败自动回滚与 `autoRepatchOnUpdate` 开关）。

---

### 2. 6 套主题皮肤（含宇宙双境）与独立字体搭配

- 在「**系统设置 → 外观设置**」的原生主题栏可一键切换 **`[ A 原版 | ✳️ Absolutely！ | MO 莫兰迪色 | ✦ 白夜星云 | 📖 暖纸深色 | 🌙 深色 | 🪐 深空星渊 ]`**（首次安装默认保持官方 **`A 原版配色`**），展开下方 **「整合包增强设置 ›」** 抽屉即可管理 **「跟随系统」**、独立字体搭配、智能增强工具与常驻配额条；抽屉展开/折叠状态与全部设置均持久化写入 Electron `app_storage.json`（跨端口重启不丢失）。
- **🌌 宇宙双境动态主题（`v1.7.0` / `v1.7.1`）**：提供 **✦ 白夜星云（Light Nebula，浅色）** 与 **🪐 深空星渊（Dark Cosmos，深色）** 两颗独立按钮一键直达（同时支持配合「跟随系统」昼夜自动切换），并可在下方「智能增强工具」调节 `[静态 | 均衡 | 沉浸]` 动态画质与背景代码雨开关；内置 WebGL 着色器 + Canvas 2D 回退，切回其他主题时自动释放 GPU 上下文。
- **独立字体搭配面板**：支持 **界面字体 / 对话正文 / 输入框字体 / 代码与终端** 4 组独立字体选择器、6 档**正文字号**（`默认 / 14 / 15 / 16 / 17 / 18`）与一键**恢复默认**；开箱支持苹果自带 **苹方 (`PingFang SC`)**，并自动扫描 `~/Library/Fonts/` 与 `/Library/Fonts/` 中的自定义字体。

<p align="center">
  <img src="docs/images/appearance-settings.jpg" alt="外观设置与独立字体搭配" width="680"/>
</p>

---

### 3. 智能增强工具总控、开屏粒子动效 & 无打扰应用内一键更新

- **统一热开关 & 跨重启持久化**：在「**系统设置 → 外观设置 → 智能增强工具**」集中管理所有增强模块（首次安装默认全开，升级自动保留你的偏好设置）。
- **✨ 冷启动开屏粒子动效 + 合成音效（`v1.7.0` 新增）**：窗口首次冷启动时播放 5 秒粒子汇聚与星环品牌动画（搭配 Web Audio 实时合成音效，点击画面或按 `Esc` 立即跳过）；支持独立开关音效与点击「**预览**」随时试播。
- **应用内无打扰更新徽标（`v1.6.1+`）**：启动后后台静默检查 GitHub 新版本（支持 `releases.atom` 与 `version.json` 抗限流兜底），不主动弹窗打扰，仅在左侧栏 `设置` 按钮与 `外观设置` 旁点亮随 5 套主题自适应的轻徽标；点击 **「立即更新…」** 后完成校验、退出重装并自动重开（私用可通过 `patch_user/config.json` 将 `modules.patchUpdateCheck` 设为 `false` 隐藏）。

| 整合包增强设置（上半：跟随系统、独立字体与增强总控） | 整合包增强设置（下半：氛围特效、宇宙画质、开屏与配额条） |
| :---: | :---: |
| <img src="docs/images/smart-enhancements.jpg" alt="整合包增强设置上半部分" width="420"/> | <img src="docs/images/smart-enhancements-bottom.jpg" alt="整合包增强设置下半部分与常驻配额条" width="420"/> |

---

### 4. 桌面像素宠物（Dual Mascot）+ 自由拖拽弹回

- 集成 `RMvdesi/obsidian-prism` 像素宠物引擎（默认经典双宠：**小猫 + Clawd**），自适应 5 套明暗主题及输入区避让逻辑；支持在设置弹窗或对宠物按 **`⌥ Option + 右键`** 自由组合 `0–4` 只主宠（小猫 / Clawd / Codex / Deepy）及迷你蟹群，按 **`Shift + 右键`** 快捷轮换预设。
- **宠物可拖动区域（`v1.6.10` 新增）**：支持切换 **「默认区域」**（输入框附近活动）与 **「全屏可拖(弹回)」**——可把宠物拖到屏幕任意位置，松手后通过弹道物理优雅弹回对话框。

| 经典桌面像素宠物（自适应主题与输入区） | 三宠同框细节特写（小猫 / Clawd / Codex 互动与爱心） |
| :---: | :---: |
| <img src="docs/images/desktop-pets.png" alt="桌面像素宠物" width="430"/> | <img src="docs/images/desktop-pets-closeup.png" alt="桌面像素宠物特写" width="430"/> |

---

### 5. Gemini 猫娘挂件 & 上下文深度观察窗（`v1.6.20` 新增）

- **Gemini 猫娘（功能看板娘，独立于像素宠物）**：集成来自 `yunjuanyunshu114-byte/antigravity-observer` 的 MIT 五帧立绘与离线音效资源，并通过补丁零 Sidecar 原生后端驱动：
  - 支持 **经典紫瞳 / 粉金异瞳** 双皮肤与 5 帧状态差分（待机 / 思考吃大米 / 被戳 `><` / 彩蛋呲牙笑 / 待确认提醒），支持拖拽停靠四角、尺寸与不透明度调节、自定义每帧图片/台词（支持 `{ctx_pct}` / `{model}` 变量）及多套音效或本地音频导入；
  - **跨项目待确认提醒**：自动感知跨项目对话的权限审批、终端命令、提问或产物审查等等待状态，弹出提醒气泡并播放提示音。
- **上下文深度观察窗**：右键点击猫娘打开「🔍 上下文深度观察窗」，支持切换任意历史会话查看 **System / Tools / Chat 精准 Token 构成**、**缓存命中率与 `tok/s`**、**活跃窗口工具消耗**、**已加载 `SKILL.md` 与压缩摘要**、**最重步骤 Top 5** 及 **高频读写文件 Top 5**。

| Gemini 猫娘挂件与动态气泡 | 上下文深度观察窗（全局构成与 Top 5 拆解） |
| :---: | :---: |
| <img src="docs/images/neko-assistant.jpg" alt="Gemini 猫娘挂件" width="320"/> | <img src="docs/images/context-observer.jpg" alt="上下文深度观察窗" width="460"/> |

---

### 6. 桌面氛围特效（Ambient Effects）+ 3 档飘落范围（`v1.6.10` 新增）

- 在「**系统设置 → 外观设置 → 智能增强工具 → 桌面氛围特效**」中提供 4 套四季动态氛围效果，并与像素宠物实时联动留下交互足迹：
  - **❄️ 初雪冰霜（`v1.6.30` 1:1 官方物理雪霜引擎重做）**：贴合圆角卡片的多重正弦动态积雪脊（随上下文占用率联动雪量）、程序化蕨叶霜花晶体（打字平滑融霜、停笔重新结霜）以及像素宠物踏雪飞溅与脚印；
  - **✨ 萤火星尘**：微光粒子、极光顶边与星辉脚印；
  - **🌸 樱吹雪**：粉白落花与花瓣足迹；
  - **🍁 秋枫余烬**：暖橙秋叶与余烬足迹。
- **3 档特效飘落范围（`ambientScope`）**：支持热切 **「对话底栏（101px）」「官方区域（紧贴输入框）」** 或 **「全屏幕」**。

<p align="center">
  <img src="docs/images/ambient-sakura-pets.png" alt="樱吹雪全屏氛围特效与休息中的像素宠物" width="760"/>
</p>

---

### 7. 原版推理等级滑块（Codex / Claude Effort Slider · `v1.8.10` 纯 GPU 流畅重构）

- 集成原版 `LLYSH-HANNARI` 推理等级滑块，并在 **`v1.8.10`** 完成深度渲染管线重构与多语言加固：
  - **纯 GPU 合成热路径**：以三层 `translate3d` 揭露遮罩 + 静态预烘焙渐变 + 独立 `.ces-track-glow` 外发光层取代每帧 `clip-path`、动态渐变重绘与父级 CSS 变量级联；彻底移除全局 `body:has()` / `menuitem:has()` 选择器风暴；
  - **高刷顺滑跟手**：拖动 `pointermove` `rAF` 合帧、拖动期临时禁过渡并跳过未跨档 React Fiber 遍历、Claude 点阵 2D Context 缓存限帧（20fps 拖动 / 30fps 空闲），并联动将宇宙双境下拉菜单 `backdrop-filter` 降至 `blur(8px)`；
  - **几何与多语言精准适配**：首帧实测真实轨道宽度 + `ResizeObserver` 动态重绘（杜绝窄/宽菜单圆钮偏移或越界）、跨模型切回星尘坐标即时对齐，支持繁中 / 简中 / 日语 / 韩语及 Orchestrator 全部 5 处档位显示。右键滑条可自定义动画与刻度样式。

| Gemini / Codex 星尘特效 | Claude 像素抖动（Dither）特效 |
| :---: | :---: |
| <img src="docs/images/effort-slider-gemini.png" alt="推理等级滑块 Gemini 星尘特效" width="400"/> | <img src="docs/images/effort-slider-claude-dither.png" alt="推理等级滑块 Claude 像素抖动特效" width="400"/> |

---

### 8. 零 CDP 原生主进程后端（实时指标 · 圆环收敛 · 配额监控 · Token 成本 · 预览工具）

将原本依赖外部 Node 守护进程与 CDP 调试端口的能力直接内嵌至 Antigravity 主进程模块（`dist/patch_backend.js`，复用 Electron 内置 `node:sqlite`），随客户端启停、零额外端口或后台残留：

- **上下文圆环弹窗增强（`contextRingEnhance`，`v1.6.20` 新增，`v1.6.21` 极简灰阶重构）**：默认开启（可在「智能增强工具」随时切换）。开启后自动隐藏底栏胶囊上的小圆环与独立悬浮 Tooltip，并将官方圆环弹窗内的 `Usage` / 配额区域隐藏，把 **实时性能指标**（对齐原生「上下文窗口」的极简灰阶排版、合并缓存命中行与灰阶双段输出比例条）与可折叠的 **「深度拆解」**（工具消耗、已加载技能、最重步骤 Top 5）直接收敛进官方上下文圆环弹窗，按会话 `cascadeId` 独立缓存、清爽不重复。
- **实时指标胶囊 & 悬浮详情卡（`metrics`）**：在输入框模型栏同行展示 `TPS · TTFT · Out`（关闭圆环弹窗增强时恢复圆环与统一灰阶风格的悬停详情卡）。
- **常驻模型配额监控（`quota-bar` + `remote-metrics`）**：顶栏胶囊（`#ag-titlebar-quota-pill`）与侧栏配额条实时展示各配额池剩余额度与重置倒计时，每轮对话结束 1 秒后自动无损刷新（`0 Token` 消耗），支持 `10s / 20s / 25s / 30s / 60s` 闲置刷新频率切换，并内置 `429/401/403` 跨窗口 600s 退避、15s 手动冷却及周配额防降级保护。

| 上下文圆环弹窗增强（收敛性能指标） | 展开「深度拆解」明细 |
| :---: | :---: |
| <img src="docs/images/context-ring-popup.png" alt="上下文圆环弹窗增强" width="410"/> | <img src="docs/images/context-ring-breakdown.jpg" alt="上下文圆环深度拆解" width="410"/> |

| 模型配额详情与重置倒计时 | 实时性能指标悬浮卡（关闭圆环收敛时） |
| :---: | :---: |
| <img src="docs/images/quota-popup.png" alt="模型配额详情" width="380"/> | <img src="docs/images/metrics-card.png" alt="实时性能指标卡" width="440"/> |

- **「Token 统计」面板 & API 参考成本估算（`tokenAnalytics`）**：查看每日消耗热力图、按模型 / 配额池 / 会话拆解统计、主对话 vs 子代理双色占比条及缓存命中率，顶部提供 **API 参考成本栏**（USD `$` / CNY `¥` 一键切换、缓存已省徽章、分模型成本估算）。

<p align="center">
  <img src="docs/images/token-analytics.jpg" alt="Token 消耗分析与 API 参考成本估算" width="700"/>
</p>

- **主题化中文右键菜单、内联 Diff 预览 & Omni 侧边栏预览**：
  - 对话区、图片、链接与文件胶囊提供自适应 5 套主题的中文右键菜单，集成「**在右侧边栏预览**」「**作为 `@引用` 填入输入框**」及 Cursor / 本地编辑器 / 浏览器快捷打开；
  - **对话内联 Diff 预览（`v10:inline-diff:read`）**：点击对话中的文件变更徽章（`+N -M`）即可原地折叠/展开代码对比；
  - **Omni 侧边栏与路径预览（`v10:omni:rpc`）**：右键或 **`⌥ Option + 点击`** 文件胶囊即可在原生右侧边栏（含滑出抽屉兜底）安全预览 Markdown / 图片 / 代码与目录，严格拦截 `.env`、SSH 密钥与敏感系统路径。
  - **File Preview 全格式侧边栏预览插件（`v0.5.6`）**：安装补丁时自动同步部署至 `~/.gemini/config/plugins/file-preview/`，与 Omni 互补支持 `.pptx`、`.docx`、`.xlsx`/`.xls`/`.csv`、大体积 `.pdf` / 音视频（HTTP Range 流式加载）、全格式图片及 `.html` 沙箱预览。

---

### 9. 压缩后防失忆 Hook & 下一句提示词预测 Ghost Bar

- **压缩后上下文防失忆 Hook（`rehydrate_after_compact.py`）**：自动增量注册至 `~/.gemini/config/hooks.json` 的 `PreInvocation` Hook（`ag-post-compact-rehydrate`），长对话触发上下文压缩（`CHECKPOINT`）后自动脱敏并恢复需求时间线、近期交互、读写文件清单与 `task.md`。
- **下一句提示词预测 Ghost Bar（`nextPrompt`）**：在空输入框上方以半透明虚线提示条预测下一句提示词（默认零消耗本地上下文引擎，亦可在 `~/.gemini/antigravity/patch_user/config.json` 配置 `nextPrompt.geminiApiKey` 或 `GEMINI_API_KEY` 启用官方 Gemini API 语义预测），具备 8 重安全门控，按 **`Tab`** 或点击 **「Tab 填入」** **仅填入不自动发送**，`Esc` / `×` 立即关闭。

<p align="center">
  <img src="docs/images/next-prompt-ghost.jpg" alt="下一句提示词预测 Ghost Bar" width="760"/>
</p>

---

## 🌐 官方多语言与可选本地钩子说明

- **官方界面完全原生**：本补丁不再替换官方界面文字，你在 Antigravity 设置中选择的语言（如繁体中文、英文）会原样呈现；补丁自绘增强界面（指标、观察窗、设置抽屉、猫娘、开屏与更新窗）保持清晰简体中文，并兼容官方多语言选择器和按钮文案。
- **可选早期注入钩子（`early_custom.js`）**：如需在客户端渲染前执行本地定制逻辑，可自行在 `~/.gemini/antigravity/patch_user/` 下放置 `early_custom.js`（默认不存在，零副作用，且安装升级不会覆盖）。

---

## 🚀 快速开始（安装 / 更新 / 校验 / 还原）

### 方式一：直接交给 Antigravity（AI）自动安装 / 升级（最推荐，小白零门槛）

如果你不熟悉终端命令，可以直接把本仓库链接发给 **Antigravity**，让它帮你全自动安装或升级到最新版：

```text
请帮我下载并安装/升级到这个仓库最新版本的 Antigravity 主题美化与功能增强整合包（按 README 步骤执行）：
https://github.com/ChipsWang1226/antigravity-theme-suite
```

> 安装完成后，按 **`⌘ (Command) + Q`** 彻底退出 Antigravity 并重新打开即可生效。

### 方式二：手动克隆仓库并安装补丁

```bash
git clone https://github.com/ChipsWang1226/antigravity-theme-suite.git
cd antigravity-theme-suite

# 安装或升级到 v1.8.10 整合包（`v1.6.1+` 亦可在客户端更新窗口内一键升级）
python3 antigravity_patcher.py install
```

> **已安装旧版（如 `v1.6.x` / `v1.5.x` / `v1.4`）的用户升级**：
> ```bash
> git pull && python3 antigravity_patcher.py install
> ```
> 完成后按 **`⌘ (Command) + Q`** 彻底退出重开即可，详细变更见 [`CHANGELOG.md`](CHANGELOG.md)。

> **个人定制层（`~/.gemini/antigravity/patch_user/`）说明**  
> 执行 `python3 antigravity_patcher.py install` 时会自动在 `~/.gemini/antigravity/patch_user/` 初始化并维护 `config.json`、`custom.css` 与 `custom.js`（另支持可选的 document-start 钩子 `early_custom.js`；含亮色 `native` / 暗色 `onyx` 预设、紧凑指标与常驻额度条），升级时会自动保留你写入的个人定制内容，不会覆盖你已有的文件。

> **重要**：每次执行安装或还原后，请在 Antigravity 桌面端按 **`⌘ (Command) + Q`** 彻底退出应用后再重新打开，新补丁才会完整加载生效。

### 2. 日常检查、校验与还原命令

```bash
# 查看当前安装版本、备份与 codesign 签名状态
python3 antigravity_patcher.py status

# 执行完整性、patch_user 热更新块、语法防泄漏与 codesign 校验
python3 antigravity_patcher.py verify

# 运行仓库内置的 JavaScriptCore 单元测试与组件回归检查
python3 test_suite.py

# 一键无损还原为官方纯净英文原版（Antigravity 桌面端）
python3 restore_english.py

# 如需同时将 Antigravity IDE 语言设置切回英文 (en)：
python3 restore_english.py --ide
```

---

## 🔤 字体说明（可选）

- 本仓库**故意不包含**体积较大或受版权约束的第三方字体二进制文件。
- 首次安装即可直接使用 macOS 系统自带 **苹方 (`PingFang SC`)** 与 Antigravity 原版字体组合，补丁与 `verify` 校验均不受任何影响。
- 若你需要使用开源字体 **更纱黑体 (`Sarasa Gothic SC` / `Sarasa Mono Slab SC` / `Sarasa UI SC`)** 等字体，可自行下载 `.ttf`/`.otf`/`.ttc` 文件放入 `~/Library/Fonts/` 或 `/Library/Fonts/`；补丁后端会在启动与打开字体面板时自动扫描并供你自由搭配。

---

## 🛠️ 个人定制与开发构建

- **零重打包热定制**：编辑 `~/.gemini/antigravity/patch_user/` 下的 `custom.css`、`custom.js`、`config.json`（或可选的 `early_custom.js`，保留其中的 `__AG_PLUGIN_*__` 与 `__AG_QUOTA_BAR_GUARD_*__` 标记块即可，额外自定义内容不受升级覆盖影响）。
- **重新构建融合资产**：`build_assets.py` 完全自包含，直接从仓库内的 `src/`、`upstream_chuanban/` 与 `upstream_ghang/` 读取模块化源文件构建 `assets/`：

```bash
# 重新生成 assets/* 并自动运行 JavaScriptCore 语法校验
python3 build_assets.py

# 运行全量单元测试与性能压测
python3 test_suite.py
```

---

## 📁 目录结构

```text
.
├── version.json                  # 版本信息文件（当前 v1.8.10）
├── CHANGELOG.md                  # 版本更新日志（含升级说明）
├── docs/images/                  # 分区功能预览截图
├── src/                          # 模块化补丁源码（backend / runtime / plugins / styles）
├── upstream_chuanban/            # 上游主题与规则快照（MIT 协议留档）
├── upstream_ghang/               # 上游配额条与远程指标插件快照（MIT 协议留档）
├── upstream_prism/               # 上游桌面像素宠物引擎与美术资源（GPL-3.0 协议留档）
├── upstream_effort_slider/       # 上游原版 Codex/Claude 推理等级滑块（MIT 协议留档）
├── upstream_file_preview/        # 上游全格式侧边栏预览插件预构建产物（MIT 协议留档）
├── upstream_neko/                # 上游 Gemini 猫娘五帧皮肤与离线 WAV 音效资源（MIT 协议留档）
├── assets/                       # 融合构建产物
│   ├── theme.css                 # 三段式主题与组件样式表（含常驻配额条防退化护盾）
│   ├── patch_backend.js          # 零 CDP Electron 主进程只读 SQLite / Inline Diff / Omni 网关 / 热更新模块
│   ├── runtime_template.js       # 渲染进程运行时引擎模板
│   └── rehydrate_after_compact.py # 长对话压缩后防失忆 PreInvocation Hook 脚本
├── build_assets.py               # 自包含资产构建脚本（读取 src/ + upstream_* 构建 assets/）
├── antigravity_patcher.py        # 零依赖 Python 3 主部署 CLI (install / verify / status / restore)
├── restore_english.py            # 一键还原官方纯净原版 (app.asar)
├── test_suite.py                 # JavaScriptCore 自动化验证套件与回归测试
├── LICENSE                       # GNU General Public License v3.0 (GPL-3.0-only)
├── NOTICE                        # GPL-3.0 版权与修改声明
├── THIRD_PARTY_NOTICES.md        # 第三方开源组件清单与署名明细
├── .gitignore
├── README.md                     # 中文说明文档
└── README_EN.md                  # 英文说明文档
```

---

## 🙏 致谢与开源协议（Credits & License）

本项目以 [**GNU General Public License v3.0 (GPL-3.0-only)**](LICENSE) 开源发布（完整版权声明与第三方开源组件清单请见 [`NOTICE`](NOTICE) 与 [`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md)）。在开发与融合过程中，本项目使用了以下优秀开源项目的成果并保留其原始协议与署名：

- [RMvdesi/obsidian-prism](https://github.com/RMvdesi/obsidian-prism)（GPL-3.0）— 桌面像素宠物引擎与像素美术资源（`upstream_prism/dual-mascot-rig.js`、`mascot-hop-transition.js`；原始协议与声明见 [`upstream_prism/LICENSE`](upstream_prism/LICENSE) 与 [`upstream_prism/NOTICE`](upstream_prism/NOTICE)）
- [LLYSH-HANNARI/antigravity-Codex-Claude-effort-slider](https://github.com/LLYSH-HANNARI/antigravity-Codex-Claude-effort-slider)（MIT）— 原版 Codex / Claude 推理等级滑块（协议见 [`upstream_effort_slider/LICENSE`](upstream_effort_slider/LICENSE)）
- [Anarcadia/chuanban-antigravity-theme-patch](https://github.com/Anarcadia/chuanban-antigravity-theme-patch)（MIT）— 主题配色体系、WeakMap 双语切换思路、指标胶囊、Token 统计、右键菜单与增补词库（协议见 [`upstream_chuanban/LICENSE`](upstream_chuanban/LICENSE)）
- [ghang/ghang-antigravity-local-ui](https://github.com/ghang/ghang-antigravity-local-ui)（MIT）— 常驻模型配额条与远程指标插件（协议见 [`upstream_ghang/LICENSE`](upstream_ghang/LICENSE)）
- [rimesekai/antigravity-file-preview](https://github.com/rimesekai/antigravity-file-preview)（MIT）— 侧边栏全格式本地文件预览插件（PPT / Word / Excel / PDF / 音视频 / 图片 / HTML；协议见 [`upstream_file_preview/LICENSE`](upstream_file_preview/LICENSE)）
- [yunjuanyunshu114-byte/antigravity-observer](https://github.com/yunjuanyunshu114-byte/antigravity-observer)（MIT）— Gemini 猫娘五帧立绘、双皮肤与离线音效资源及上下文观察设计参考（协议见 [`upstream_neko/LICENSE`](upstream_neko/LICENSE)）
- [gggGalvin/cosmo-dual](https://github.com/gggGalvin/cosmo-dual)（MIT）— 双宇宙主题（Dark Cosmos × Light Nebula）WebGL 着色器、背景代码雨、5 秒开屏粒子汇聚动画与 Web Audio 合成音效，以及配额退避护栏设计参考（见 [`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md)）
- 同时感谢 `0DNANCY/agy-claude-style`、`wp3171216237/dsh-TUI`、`Microqian2th/dsh-codex-effort-slider` 以及早期基础汉化词库整理者与社区贡献者们提供的灵感与基础积累（详见 [`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md)；如有遗漏署名或需要补充出处，欢迎通过 Issue 联系补充）。

---

## ⚠️ 免责声明

- 本项目为非官方社区主题美化与界面增强工具，与 Google 或 Antigravity 官方团队无任何关联。
- 安装过程仅在本地修改 `/Applications/Antigravity.app/Contents/Resources/app.asar` 并执行本地自签名（`codesign --force --deep --sign -`），同时会自动留存官方原版备份 `app.asar.bak`，可随时通过 `python3 restore_english.py` 或重新覆盖安装官方客户端完整恢复。
- 使用前建议确认系统已备好还原方式；对于因使用非官方客户端修改导致的任何直接或间接影响，请使用者自行评估与承担。
