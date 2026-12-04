<p align="center">
  <strong>简体中文</strong> | <a href="README_EN.md">English</a> | <a href="CHANGELOG.md">更新日志</a> | <a href="LICENSE">GPL-3.0 协议</a> | <a href="THIRD_PARTY_NOTICES.md">第三方署名</a>
</p>

# Google Antigravity 2.0+ macOS 中文汉化与主题增强补丁 (v1.6.1)

[![License: GPL v3](https://img.shields.io/badge/License-GPLv3-blue.svg)](LICENSE)

面向 macOS 桌面端 Google Antigravity 2.0+ 的开源深度融合汉化与界面增强补丁。本项目现已升级至 **GNU GPL-3.0 开源协议**，在沉淀演进的**混合模式汉化词库与动态正则**基础上，融合并重构了 [Anarcadia/chuanban-antigravity-theme-patch](https://github.com/Anarcadia/chuanban-antigravity-theme-patch)、[ghang/ghang-antigravity-local-ui](https://github.com/ghang/ghang-antigravity-local-ui)、[RMvdesi/obsidian-prism](https://github.com/RMvdesi/obsidian-prism) 与 [LLYSH-HANNARI/antigravity-Codex-Claude-effort-slider](https://github.com/LLYSH-HANNARI/antigravity-Codex-Claude-effort-slider) 的精选特性，并全新原生重写了**对话内联 Diff 预览**与 **Omni 侧边栏预览**，做到**零外部 Node.js、零 CDP 调试端口、零后台常驻进程、默认保持官方原版外观、严格遵守混合模式英文豁免**，并支持随时一键无损还原官方原版。

---

## 📸 效果预览

| 桌面像素宠物（默认经典双宠：小猫 + Clawd，自适应明暗主题） | 智能增强工具开关 & 自定义宠物面板入口（`v1.6`） |
| :---: | :---: |
| <img src="docs/images/desktop-pets.png" alt="桌面像素宠物" width="440"/> | <img src="docs/images/smart-enhancements-v1.6.jpg" alt="智能增强工具设置" width="400"/> |

| 推理等级滑块 · Gemini / Codex 星尘特效 | 推理等级滑块 · Claude 像素抖动（Dither）特效 |
| :---: | :---: |
| <img src="docs/images/effort-slider-gemini.png" alt="推理等级滑块 Gemini 星尘特效" width="380"/> | <img src="docs/images/effort-slider-claude-dither.png" alt="推理等级滑块 Claude 像素抖动特效" width="380"/> |

| 外观设置与独立字体搭配 | Token 消耗分析与 API 参考成本估算 |
| :---: | :---: |
| <img src="docs/images/appearance-settings.jpg" alt="外观设置与独立字体搭配" width="420"/> | <img src="docs/images/token-analytics.jpg" alt="Token 消耗分析与 API 参考成本估算" width="420"/> |

| 模型配额与重置倒计时 | 实时性能指标悬浮卡 |
| :---: | :---: |
| <img src="docs/images/quota-popup.png" alt="模型配额详情" width="360"/> | <img src="docs/images/metrics-card.png" alt="实时性能指标卡" width="420"/> |

| 下一句提示词预测 Ghost Bar（本地引擎 · Tab 仅填不发） |
| :---: |
| <img src="docs/images/next-prompt-ghost.jpg" alt="下一句提示词预测 Ghost Bar" width="760"/> |

---

## 💻 适用环境与前置要求

- **操作系统**：**仅支持 macOS 桌面端**（Apple Silicon / Intel 均可；当前脚本直接读取 `/Applications/Antigravity.app` 并调用 macOS 原生 `codesign` 与 `JavaScriptCore`）。
- **目标应用**：已安装官方原版 `/Applications/Antigravity.app`。
- **运行依赖**：macOS 系统自带或已安装的 `python3`（纯标准库实现，**无需任何第三方 `pip` 依赖**，也无需安装 Node.js）。

---

## ✨ 核心特性（v1.6.1）

1. **零 CDP 原生主进程后端（复用 Electron 内置 `node:sqlite`）**：
   - 将原需外部 Node 守护进程与 CDP 调试端口的能力内嵌为 Antigravity 主进程模块（`dist/patch_backend.js`），随客户端启停，无额外端口或后台进程残留：
     - **实时指标胶囊（`metrics`）**：在输入框模型栏同行展示 `TPS · TTFT · 上下文进度圆环 · Out` 与悬停详情卡。
     - **「Token 统计」面板 & API 参考成本估算（`tokenAnalytics`，`v1.5`）**：设置页内查看每日消耗热力图、按模型 / 配额池 / 会话统计及缓存命中率；`v1.5` 新增顶部 **API 参考成本栏（USD `$` / CNY `¥` 一键切换、缓存已省徽章、分模型成本列）**，覆盖 Gemini 4（Argon / Carbon / Hydrogen / Neon）、Gemini 3.8 Flash、Claude / GPT 等公开费率估算。
     - **主题化中文右键菜单（`contextMenu`）**：对话区、图片、链接与文件胶囊提供随当前主题配色的中文菜单，支持快捷在 Cursor / 本地编辑器 / 浏览器中打开，并与原生 **Omni 侧边栏预览**与 **`@引用` 填入**无缝融合。
     - **原生对话内联 Diff 预览 & Omni 侧边栏预览**：全新原生重写并内置于主进程 IPC（`v10:inline-diff:read` / `v10:omni:rpc`）与本机回环鉴权网关（`127.0.0.1`），自适应 5 套明暗主题与 `[ EN | 中文 ]` 切换：文件变更胶囊支持原地折叠/展开代码 Diff，点击菜单或 **`⌥ Option + 点击`** 可在原生右侧边栏（含滑出抽屉兜底）预览 Markdown / 图片 / 代码与路径，并严格拦截 `.env`、SSH 密钥与系统敏感路径。
2. **`~/.gemini/antigravity/patch_user/` 热更新定制层、常驻配额条与智能增强工具**：
   - 自动初始化 `config.json`、`custom.css`、`custom.js`、`i18n.override.json`、`rehydrate_after_compact.py`，修改保存后约 1 秒防抖热生效，无需重新打包 `app.asar`（安装时会自动兼容迁移旧版 `v10_user/` 配置）。
   - 内置 **常驻模型配额监控（`quota-bar` + `remote-metrics`）**：顶栏胶囊（`#ag-titlebar-quota-pill`）与侧栏组件实时展示各配额池剩余额度，并与 **`[ EN | 中文 ]`** 双语切换及 `#ag-ui-widgets` 防退化护盾联动。`v1.5.2` 起每次对话完成后约 1 秒自动强制刷新配额（仅读取本地数据，不消耗 Token），并在「**系统设置 → 外观界面**」新增「**闲置刷新**」分段按钮（`10s / 20s / 25s / 30s / 60s`，默认 `30s`，热生效并持久化）。
   - **桌面像素宠物（Dual Mascot）+ 自定义面板**：集成 `RMvdesi/obsidian-prism` 像素宠物引擎（默认经典双宠：`小猫 + Clawd`），自适应 5 套主题明暗模式，支持在「**系统设置 → 外观界面 → 智能增强工具 → 自定义数量/种类…**」或对宠物按 **`⌥ Option + 右键`** 自由搭配 0–4 只主宠（小猫 / Clawd / Codex / Deepy）及迷你蟹群，按 **`Shift + 右键`** 快捷轮换模式。
   - **原版推理等级滑块（Codex / Claude Effort Slider）**：集成原版 `LLYSH-HANNARI` 推理等级滑块并针对渲染性能进行专项优化（动画帧 Fiber 快照缓存、取消冗余全量 DOM 监听与星光模糊重绘），拖拽丝滑流畅。
   - **应用内无打扰更新徽标 & 一键升级（`v1.6.1`）**：客户端启动后后台静默检查 GitHub 新版本（支持 `releases.atom` 与 `version.json` 抗限流兜底），发现新版时不主动弹窗打扰，仅在左侧栏 `设置` 按钮旁点亮**随 5 套主题 + 原版自适应**的轻徽标，并在「**系统设置 → 外观设置 → 智能增强工具**」顶部置顶提示；点击 **「立即更新…」** 后展开更新详情与进度窗口，校验完整性并在退出后自动完成覆盖安装与重开。
   - **压缩后上下文防失忆 Hook（`v1.5`）**：安装器自动部署 `rehydrate_after_compact.py` 并增量注册官方 `~/.gemini/config/hooks.json` 的 `PreInvocation` Hook（`ag-post-compact-rehydrate`）。检测到对话触发长上下文压缩（`CHECKPOINT`）后，自动脱敏并恢复需求时间线、近期交互、修改/阅读文件列表与 `task.md`，支持在「**系统设置 → 外观界面 → 智能增强工具**」一键开关。
   - **下一句提示词预测 Ghost Bar（`v1.5`）**：在空输入框上方以半透明虚线提示条展示预测的下一句用户提示词，默认采用零消耗本地规则引擎（偏重 `task.md` 待办、单一动作确认与未解决报错，日常普通问答触发率较低、体感相对有限）；如需更聪明的语义预测，建议在 `~/.gemini/antigravity/patch_user/config.json` 配置 `nextPrompt.geminiApiKey`（或环境变量 `GEMINI_API_KEY`）启用官方 Gemini API。具备 8 重安全门控，按 **`Tab`** 或点击「**Tab 填入**」**仅填入不自动发送**，`Esc` / `×` 立即关闭；所有增强功能（桌面像素宠物、推理等级滑块、内联 Diff 预览、Omni 侧边栏预览、防失忆 Hook、下一句预测）均在「**系统设置 → 外观界面 → 智能增强工具**」提供独立热开关并跨重启持久化保存（首次安装默认开启，后续升级自动保留你的偏好设置）。
3. **外观设置「独立字体搭配」面板 & 原生苹果苹方支持**：
   - 在「**系统设置 → 外观界面 → 独立字体搭配**」内提供 4 组独立选择器（**界面字体** / **对话正文** / **输入框字体** / **代码与终端**）、6 档**正文字号**按钮（`默认 / 14 / 15 / 16 / 17 / 18`）与一键**恢复默认**，彻底与主题配色解耦，跨重启持久化保留。
   - 开箱即用苹果系统自带 **苹方 (`PingFang SC`)** 与原版字体，同时自动扫描 `~/Library/Fonts/` 与 `/Library/Fonts/` 中的自定义 `.ttf/.otf/.ttc` 字体列入下拉菜单「本机字体文件夹」分组。
4. **3,908 条混合模式静态词典 + 438 条首字符分桶动态正则**：
   - 保留精准混合模式译文为最高优先级，合入上游 Swarm 工作台、Voice 实时语音、`/btw` 支线提问与 Antigravity 2.33+ `/goal`、`/deep`、`/review`、`/teamwork` 及内置技能斜杠菜单汉化，并补齐 `2.36 / 2.37` 模型选择器改版、升级按钮（`Upgrade` / `Upgrade to AI Pro / Ultra / Plus`）、悬浮输入框实时状态栏与语音通话总结提示汉化，同时自动拦截会破坏英文习惯与专业术语的词条。
5. **`WeakMap` 无损双语秒切 & 5 套可选主题皮肤**：
   - 在「**系统设置 → 外观界面**」可零重启热切换 **`[ EN | 中文 ]`** 语言，或切换 **`[ A 原版 | ✳️ Absolutely！ | MO 莫兰迪色 | 📖 暖纸深色 | 🌙 深色 ]`** 及「**跟随系统**」开关（首次安装默认保持官方 **`A 原版配色`**），状态持久化写入 Electron `app_storage.json`。
6. **原生客户端修复与官方更新自适应**：
   - 内置 TanStack Router 设置弹窗假死自愈、防双倍缩放快捷键保护、省略号（`…`/`...`）/弯撇号（`’`/`'`）/句尾标点智能归一化，以及 14 处 macOS 托盘菜单、退出确认、检查更新与系统菜单栏原生汉化。
   - 内置 macOS「重启以更新」签名校验桥接与更新后自动续打补丁（`v1.5.1` 新增 `~/.gemini/antigravity/patch_runtime/` 本地自愈镜像、失败自动回滚与 `autoRepatchOnUpdate` 开关，详见 [`CHANGELOG.md`](CHANGELOG.md)）；`v1.5.3` 修复官方 `2.37.0+` 非 4 字节对齐 ASAR 解包/打包错位、最大化侧栏悬浮输入框展开态顶角破框 UI 与 `i18n.override.json` 豁免通道问题（详见 [`CHANGELOG.md`](CHANGELOG.md)）；若关闭自动续打或手动覆盖安装官方客户端，重跑 `install` 即可刷新纯净备份 `app.asar.bak` 并恢复中文补丁。

---

## 🛡️ 混合模式英文豁免规则（严格保持）

为保证核心操控直观、不误伤模型与工作区内容，以下区域与词汇 **100% 保持原汁英文**：

- **沙盒模式按钮**：`Turbo`、`Auto`、`Auto (Preview)` 严格保持英文。
- **右上角操作按钮**：`Open IDE` 保持英文。
- **品牌与专有名词保护**：`Drive`、`Google Drive`、模型名称（如 `Orchestrator (Neon)`、`Gemini 3.8 Flash (Medium)`）及思考档位（`Minimal`、`Low`、`Medium`、`High`、`Extra High`）保持英文；`Add Context (+)` 菜单及模型配额弹窗内的常用操作与限额词条（`用量`、`每周限额`、`5 小时限额`、`添加上下文`等）已支持汉化。
- **用户内容与专用标识保护**：用户项目名、macOS 系统目录（`Documents`、`Downloads`）、代码块、终端、输入框正文、配额条 (`[data-ag-quota-ui]`) 及独立字体面板 (`[data-ag-font-ui]`) 全部豁免，同时保留紧凑相对时间样式（如 `5m 前`）。

---

## 🚀 快速开始（安装 / 更新 / 校验 / 还原）

### 方式一：直接交给 Antigravity（AI）自动安装 / 升级（最推荐，小白零门槛）

如果你不熟悉终端命令，可以直接把本仓库链接发给 **Antigravity**，让它帮你全自动安装或升级到最新版：

```text
请帮我下载并安装/升级到这个仓库最新版本的 Antigravity 汉化与美化补丁（按 README 步骤执行）：
https://github.com/ChipsWang1226/antigravity-zh-enhanced
```

> 安装完成后，按 **`⌘ (Command) + Q`** 彻底退出 Antigravity 并重新打开即可生效。

### 方式二：手动克隆仓库并安装补丁

```bash
git clone https://github.com/ChipsWang1226/antigravity-zh-enhanced.git
cd antigravity-zh-enhanced

# 安装或升级到 v1.6.1 补丁（`v1.6.1+` 后续亦可在客户端更新窗口内一键升级）
python3 antigravity_patcher.py install
```

> **已安装旧版（如 `v1.6` / `v1.5.x` / `v1.4`）的用户升级**：
> ```bash
> git pull && python3 antigravity_patcher.py install
> ```
> 完成后按 **`⌘ (Command) + Q`** 彻底退出重开即可，详细变更见 [`CHANGELOG.md`](CHANGELOG.md)。

> **可选：单独使用预设美化配置（`patch_user/`）**  
> 本仓库同时附带了现成的 `patch_user/` 预设目录（包含 `config.json`、`custom.css`、`custom.js`、`i18n.override.json`）。如果你已安装过补丁器、仅想同步这套主题预设（亮色 `native` / 暗色 `onyx`、紧凑指标与额度条），可直接将其复制到 `~/.gemini/antigravity/patch_user/`：
> ```bash
> mkdir -p ~/.gemini/antigravity/patch_user
> cp -r patch_user/* ~/.gemini/antigravity/patch_user/
> ```

> **重要**：每次执行安装或还原后，请在 Antigravity 桌面端按 **`⌘ (Command) + Q`** 彻底退出应用后再重新打开，新补丁才会完整加载生效。

### 2. 日常检查、校验与还原命令

```bash
# 查看当前安装版本、备份与 codesign 签名状态
python3 antigravity_patcher.py status

# 执行完整性、patch_user 热更新块、语法防泄漏与 codesign 校验
python3 antigravity_patcher.py verify

# 运行仓库内置的 JavaScriptCore 单元测试与 10,000 节点 DOM 性能压测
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

- **零重打包热定制**：编辑 `~/.gemini/antigravity/patch_user/` 下的 `custom.css`、`custom.js`、`i18n.override.json` 或 `config.json`（保留其中的 `__AG_PLUGIN_*__` 与 `__AG_QUOTA_BAR_GUARD_*__` 标记块即可，额外自定义内容不受升级覆盖影响）。
- **重新构建融合资产**：`build_assets.py` 完全自包含，直接从仓库内的 `data/base_dictionary.json`、`data/base_regex.json`、`upstream_chuanban/` 与 `upstream_ghang/` 读取源文件构建 `assets/`：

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
├── version.json                  # 版本信息文件（当前 v1.6.1）
├── CHANGELOG.md                  # 版本更新日志（含升级说明）
├── data/                         # 仓库自包含基础混合词库与动态正则源数据
│   ├── base_dictionary.json      # 3,149 条基础混合模式词库
│   └── base_regex.json           # 434 条基础动态正则模板
├── upstream_chuanban/            # 上游主题与规则快照（MIT 协议留档）
├── upstream_ghang/               # 上游配额条与远程指标插件快照（MIT 协议留档）
├── upstream_prism/               # 上游桌面像素宠物引擎与美术资源（GPL-3.0 协议留档）
├── upstream_effort_slider/       # 上游原版 Codex/Claude 推理等级滑块（MIT 协议留档）
├── patch_user/                   # 预设美化配置与额度条插件（可选单独同步使用）
├── assets/                       # 融合构建产物
│   ├── dictionary.json           # 3,908 条最终融合静态词典
│   ├── dynamic_regex.json        # 438 条首字符分桶动态正则模板
│   ├── theme.css                 # 三段式主题与组件样式表（含常驻配额条防退化护盾）
│   ├── patch_backend.js          # 零 CDP Electron 主进程只读 SQLite / Inline Diff / Omni 网关 / 热更新模块
│   ├── runtime_template.js       # 渲染进程运行时引擎模板
│   └── rehydrate_after_compact.py # 长对话压缩后防失忆 PreInvocation Hook 脚本
├── build_assets.py               # 自包含资产构建脚本（读取 data/ + upstream_* 构建 assets/）
├── antigravity_patcher.py        # 零依赖 Python 3 主部署 CLI (install / verify / status / restore)
├── restore_english.py            # 一键还原官方纯净原版 (app.asar)
├── test_suite.py                 # JavaScriptCore 自动化验证套件与 10,000 节点压测
├── LICENSE                       # GNU General Public License v3.0 (GPL-3.0-only)
├── NOTICE                        # GPL-3.0 版权与修改声明
├── THIRD_PARTY_NOTICES.md        # 第三方开源组件清单与署名明细
├── .gitignore
├── README.md                     # 中文说明文档
└── README_EN.md                  # 英文说明文档
```

---

## 🙏 致谢与开源协议（Credits & License）

本项目现以 [**GNU General Public License v3.0 (GPL-3.0-only)**](LICENSE) 开源发布（完整版权声明与第三方开源组件清单请见 [`NOTICE`](NOTICE) 与 [`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md)）。在开发与融合过程中，本项目使用了以下优秀开源项目的成果并保留其原始协议与署名：

- [RMvdesi/obsidian-prism](https://github.com/RMvdesi/obsidian-prism)（GPL-3.0）— 桌面像素宠物引擎与像素美术资源（`upstream_prism/dual-mascot-rig.js`、`mascot-hop-transition.js`；原始协议与声明见 [`upstream_prism/LICENSE`](upstream_prism/LICENSE) 与 [`upstream_prism/NOTICE`](upstream_prism/NOTICE)）
- [LLYSH-HANNARI/antigravity-Codex-Claude-effort-slider](https://github.com/LLYSH-HANNARI/antigravity-Codex-Claude-effort-slider)（MIT）— 原版 Codex / Claude 推理等级滑块（协议见 [`upstream_effort_slider/LICENSE`](upstream_effort_slider/LICENSE)）
- [Anarcadia/chuanban-antigravity-theme-patch](https://github.com/Anarcadia/chuanban-antigravity-theme-patch)（MIT）— 主题配色体系、WeakMap 双语切换思路、指标胶囊、Token 统计、右键菜单与增补词库（协议见 [`upstream_chuanban/LICENSE`](upstream_chuanban/LICENSE)）
- [ghang/ghang-antigravity-local-ui](https://github.com/ghang/ghang-antigravity-local-ui)（MIT）— 常驻模型配额条与远程指标插件（协议见 [`upstream_ghang/LICENSE`](upstream_ghang/LICENSE)）
- 同时感谢 `0DNANCY/agy-claude-style`、`wp3171216237/dsh-TUI`、`Microqian2th/dsh-codex-effort-slider` 以及早期基础汉化词库整理者与社区贡献者们提供的灵感与基础积累（详见 [`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md)；如有遗漏署名或需要补充出处，欢迎通过 Issue 联系补充）。

---

## ⚠️ 免责声明

- 本项目为非官方社区汉化与界面增强工具，与 Google 或 Antigravity 官方团队无任何关联。
- 安装过程仅在本地修改 `/Applications/Antigravity.app/Contents/Resources/app.asar` 并执行本地自签名（`codesign --force --deep --sign -`），同时会自动留存官方原版备份 `app.asar.bak`，可随时通过 `python3 restore_english.py` 或重新覆盖安装官方客户端完整恢复。
- 使用前建议确认系统已备好还原方式；对于因使用非官方客户端修改导致的任何直接或间接影响，请使用者自行评估与承担。
