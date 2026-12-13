#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Google Antigravity 2.0 桌面端深度融合资源构建脚本 (build_assets.py)
================================================================================
读取：
  1. 版本单一数据源 (version.json，当前每代递增 +0.1)
  2. 仓库内基础混合模式词库与动态正则 (data/base_dictionary.json, data/base_regex.json)
  3. 上游 chuanban-antigravity-theme-patch 快照 (upstream_chuanban/)

产出到 assets/：
  - dictionary.json          : 核心混合词库 + 经严格豁免审计的船板增量 + 2.33+ 斜杠命令补全 (3,865 条)
  - dynamic_regex.json       : 434 条首字符分桶安全动态正则模板
  - theme.css                : 裁剪后保留三段式拆分标记的样式表
  - patch_backend.js         : 零 CDP 主进程只读 SQLite / 热更新 IPC 后端模块
  - runtime_template.js      : 去守护进程化 + 深度融合运行时引擎模板 (预留 __AG_PATCH_BOOT_PAYLOAD__)
================================================================================
"""

import argparse
import importlib.util
import json
import os
import re
import subprocess
import sys

import antigravity_patcher

WORKSPACE_DIR = os.path.dirname(os.path.abspath(__file__))
VERSION_PATH = os.path.join(WORKSPACE_DIR, "version.json")


def load_version_info() -> dict:
    with open(VERSION_PATH, "r", encoding="utf-8") as f:
        return json.load(f)


VERSION_INFO = load_version_info()
PATCH_VERSION = VERSION_INFO["version"]
PATCH_DISPLAY = VERSION_INFO["display"]
PATCH_BUILD_ID = VERSION_INFO["buildId"]

DATA_DIR = os.path.join(WORKSPACE_DIR, "data")
BASE_DICT_PATH = os.path.join(DATA_DIR, "base_dictionary.json")
BASE_REGEX_PATH = os.path.join(DATA_DIR, "base_regex.json")
UPSTREAM_DIR = os.path.join(WORKSPACE_DIR, "upstream_chuanban")
UPSTREAM_GHANG_DIR = os.path.join(WORKSPACE_DIR, "upstream_ghang")
ASSETS_DIR = os.path.join(WORKSPACE_DIR, "assets")
JSC_PATH = "/System/Library/Frameworks/JavaScriptCore.framework/Versions/Current/Helpers/jsc"

# 严格英文豁免黑名单（大小写不敏感，含标点剥离变体拦截）
STRICT_EXEMPT_KEYS = {
    # 沙盒权限按钮
    "Turbo",
    "Auto",
    "Auto (Preview)",
    # 顶部操作按钮
    "Open IDE",
    # 品牌条目（Add Context 菜单词条与模型配额弹窗词条已放开汉化）
    "Drive",
    "Google Drive",
    # Git / 对话分支术语保留原词
    "Fork",
    # macOS 系统目录与易误伤单体词 / 型号 / 品牌词
    "Documents",
    "Downloads",
    "Desktop",
    "Pictures",
    "Music",
    "Movies",
    "Applications",
    "Library",
    "Public",
    "Source",
    "This",
    "Hub",
    "Icon",
    "Layout",
    "Image",
    "Text",
    "User",
    "Video",
    "Flash",
    "Flash Lite",
    "Pro",
    "PID",
    "Radar",
    "Readme",
    "Project 4K",
    "including",
    "and select",
    "Max",
    "Tab",
    "Extra",
    "Extra High",
    "Minimal",
    "XHigh",
    "Low",
    "Medium",
    "High",
    "Fast",
    "Timed",
    "Follow",
    "Orchestrator",
    "Orchestrator (Argon)",
    "Orchestrator (Carbon)",
    "Orchestrator (Hydrogen)",
    "Orchestrator (Neon)",
    "Google Chat",
    "Google Chrome",
    "Google Docs",
    "Google Sheets",
    "Google Slides",
    "Finder",
    "Jetski",
    "Antigravity",
    "Google",
    "Gemini",
    "Claude",
    "GPT",
    "OpenAI",
    "Anthropic",
    "GitHub",
    "GitLab",
    "Bitbucket",
    "Jira",
    "Confluence",
    "Linear",
    "Notion",
    "Figma",
    "Canva",
}
STRICT_EXEMPT_LOWER = {k.lower() for k in STRICT_EXEMPT_KEYS}
BAD_TRANSLATION_SUBSTRINGS = ("极速免审核", "急速免审核")

# Antigravity 2.33.0+ 新增/改版内置斜杠命令与内置技能说明补全（确保 `/` 菜单无英文遗漏）
SUPPLEMENTAL_PATCH_DICT = {
    # 内置斜杠命令（实机提取自 language_server）
    "Run until the specified goal is completely finished.": "持续运行任务，直至指定目标完全达成。",
    "Preview the multi-agent teamwork workflow.": "预览多智能体团队协作工作流。",
    "Experimental. Invoke the deep agent to plan, build, verify complex coding tasks.": "实验性功能。唤起深度智能体进行复杂编程任务的规划、构建与验证。",
    "Invoke the deep agent to plan, build, verify complex coding tasks.": "唤起深度智能体进行复杂编程任务的规划、构建与验证。",
    "Experimental. Invoke the review agent to audit code changes, surface bugs, and verify correctness.": "实验性功能。唤起代码审查智能体审计代码变更、排查缺陷并验证正确性。",
    "Invoke the review agent to audit code changes, surface bugs, and verify correctness.": "唤起代码审查智能体审计代码变更、排查缺陷并验证正确性。",
    "[Teamfood] Invoke a browser with computer-use tools only with experimental model.": "[内部测试] 使用实验性模型唤起仅含视觉操控工具的浏览器智能体。",
    "Invoke a browser with computer-use tools only with experimental model.": "使用实验性模型唤起仅含视觉操控工具的浏览器智能体。",
    # 内置技能斜杠命令（实机提取自 ~/.gemini/antigravity/builtin/skills/*/SKILL.md）
    "Interactive guide to design and create a scheduled background automation. Use this skill when the user wants to create an automated or recurring scheduled task (e.g. \"summarize my emails every morning\", \"every Monday send me a to-do list\"). Also triggered by the /automation slash command.": "交互式向导：设计并创建定时后台自动化任务。适用于自动或周期性任务（如每日邮件摘要、每周待办清单），亦可通过 /automation 触发。",
    "How to manage and create plugins — namespaced bundles of skills, agents, rules, MCP servers and hooks that install, enable and disable as a single unit. Use this skill when the user wants to enable, disable, install or uninstall a plugin, when they want to create a new plugin, or when a new customization should be packaged into a plugin rather than left loose. Also triggered by the /plugin slash command. Don't use for the underlying customization system itself — discovery roots, loading priority, or authoring a standalone skill, agent, rule, hook or MCP server outside a plugin; see the customizations guide skill for those.": "管理和创建插件（集技能、智能体、规则、MCP 服务器与钩子于一体的可统一启停扩展包）。适用于安装、启用、禁用、卸载或新建插件，亦可通过 /plugin 触发。",
    "How to manage and create plugins — namespaced bundles of skills, agents, rules, MCP servers and hooks that install, enable and disable as a single unit.": "管理和创建插件（集技能、智能体、规则、MCP 服务器与钩子于一体的可统一启停扩展包）。",
    "(Preview & Quota Heavy) Run a swarm: several agents working in parallel on one task, each in its own conversation, collaborating through a shared message board. Use when the work splits into pieces that can be done at the same time, or when a second pair of eyes should check the first pair's work.": "（预览版 · 较耗配额）运行蜂群协作：多个智能体在各自对话中并行处理同一任务，并通过共享消息板协同配合与交叉核验。",
    "(Preview & Quota Heavy) Run a swarm: several agents working in parallel on one task, each in its own conversation, collaborating through a shared message board.": "（预览版 · 较耗配额）运行蜂群协作：多个智能体在各自对话中并行处理同一任务，并通过共享消息板协同配合。",
    "How to write and run a dynamic workflow script with the `run_workflow` tool: a Python script that orchestrates many agents with `agent`, `parallel`, `pipeline`, and `phase`. Use when a task splits into many independent or staged pieces of agent work (fan out over files, modules, bugs, or review angles, then aggregate), or when the user asks for a workflow. Don't use for a single delegated task (use a subagent) or for legacy workflow files (see migrate-workflows).": "使用 `run_workflow` 工具编写并运行动态 Python 工作流脚本，通过并行/流水线编排多个智能体处理批量或分阶段任务。",
    "How to write and run a dynamic workflow script with the `run_workflow` tool: a Python script that orchestrates many agents with `agent`, `parallel`, `pipeline`, and `phase`.": "使用 `run_workflow` 工具编写并运行动态 Python 工作流脚本，编排多个智能体并行或分阶段协同。",
    "Automatically migrate legacy workflows to modern skills across global and workspace configurations. Scans for existing workflows, creates target SKILL.md files, and safely archives old workflow files.": "将全局与工作区配置中的旧版工作流自动迁移为现代技能：扫描现有工作流，生成 SKILL.md 并安全归档旧文件。",
    "Automatically migrate legacy workflows to modern skills across global and workspace configurations.": "将全局与工作区配置中的旧版工作流自动迁移为现代技能。",
    "Migrates the user's MCP servers, skills, slash commands, subagents, and instruction files from other coding agents (Claude Code, Codex, Cursor, Gemini CLI) into one new Antigravity plugin. Use when the user wants to bring over, import, or migrate their setup or config from another agent or tool. Don't use for installing Marketplace plugins or authoring a new plugin from scratch (use the plugin skill).": "将其他编程智能体（Claude Code、Codex、Cursor、Gemini CLI）的 MCP 服务器、技能、斜杠命令、子智能体与指令文件一键迁移为 Antigravity 插件。",
    "Migrates the user's MCP servers, skills, slash commands, subagents, and instruction files from other coding agents (Claude Code, Codex, Cursor, Gemini CLI) into one new Antigravity plugin.": "将 Claude Code、Codex、Cursor、Gemini CLI 等工具的配置一键迁移为 Antigravity 插件。",
    "Comprehensive guide and reference for the Antigravity Customization System. Use to explain how customizations work, their loading priority, discovery mechanisms, and to guide the creation of skills, rules, plugins, hooks, and MCP servers.": "Antigravity 自定义系统完整指南与参考，详解加载优先级、发现机制，并指导创建技能、规则、插件、钩子与 MCP 服务器。",
    "Comprehensive guide and reference for the Antigravity Customization System.": "Antigravity 自定义系统完整指南与参考。",
    "Provides a comprehensive guide, quick reference, and sitemap for Google Antigravity (AGY), including the Antigravity CLI (agy), Antigravity 2.0, Antigravity IDE, Python SDK, slash commands, keybindings, and customizations (skills, rules, MCP, sidecars). Activate this skill when the user asks questions about how to use, configure, or customize Antigravity, AGY, the agy CLI, the Antigravity IDE, or Antigravity 2.0.": "提供 Google Antigravity (AGY) 全面指南与速查手册，涵盖 CLI、桌面端、IDE、Python SDK、斜杠命令、快捷键与自定义扩展。",
    "Provides a comprehensive guide, quick reference, and sitemap for Google Antigravity (AGY), including the Antigravity CLI (agy), Antigravity 2.0, Antigravity IDE, Python SDK, slash commands, keybindings, and customizations (skills, rules, MCP, sidecars).": "提供 Google Antigravity (AGY) 全面使用指南、速查参考与功能导航。",
    "How to render rich interactive HTML widgets inline in the chat or as standalone artifacts. Use this skill when you want to show the user diagrams, data visualizations, interactive controls, educational walkthroughs, or any rich visual content beyond plain text and markdown.": "在对话内联或独立产物中渲染交互式 HTML 富组件，适用于图表、数据可视化、交互控件与教学演示。",
    "How to render rich interactive HTML widgets inline in the chat or as standalone artifacts.": "在对话内联或独立产物中渲染交互式 HTML 富组件。",
    "Build, package, and debug MCP Apps for Antigravity: MCP server tools whose results render as interactive UI in the conversation, in the side pane, or full-page from the sidebar. Use when adding a UI to an MCP tool, building or theming the app itself, packaging it as a plugin, or debugging an app that doesn't render or behave as expected.": "为 Antigravity 构建、打包和调试 MCP 应用，将 MCP 工具结果渲染为对话内、侧边栏或全页交互式界面。",
    "Build, package, and debug MCP Apps for Antigravity: MCP server tools whose results render as interactive UI in the conversation, in the side pane, or full-page from the sidebar.": "为 Antigravity 构建、打包和调试可渲染交互界面的 MCP 应用。",
    "Guidelines for interacting with GitHub and request permissions from the user when commands fail due to restrictions in the agent environment.": "GitHub 交互规范指南：在受限环境下命令失败时按规范向用户申请权限。",
    # Antigravity 2.37.0 模型选择器改版与升级按钮文案
    "Upgrade to AI Pro": "升级至 AI Pro",
    "Upgrade to AI Ultra": "升级至 AI Ultra",
    "Upgrade to AI Plus": "升级至 AI Plus",
    "Pro plan": "Pro 套餐",
    "Not available on your plan": "当前订阅方案未包含",
    "Upgrade for access": "升级套餐以解锁访问",
    "Higher limits on AI Pro": "升级 AI Pro 获取更高额度",
    "Higher limits on AI Ultra": "升级 AI Ultra 获取更高额度",
    "Start paid Pro for Argon & Neon": "开通付费 Pro 以使用 Argon 与 Neon",
    "Upgrade for highest rate limits": "升级以获取最高速率限额",
    "Starter Quota": "入门配额",
    "Antigravity Starter Quota": "Antigravity 入门配额",
    # Antigravity 2.36.0 最大化右侧面板悬浮输入框（Floating Composer）与实时状态栏
    "Subagent needs approval": "子智能体需要审批",
    "Question waiting": "有待回答的问题",
    "Compacting": "正在压缩上下文",
    "Unread message": "有未读消息",
    "1 Comment": "1 条评论",
    "Attached": "已附加",
    "Conversation input": "对话输入框",
    # Antigravity 2.36.0 语音通话转录/交接状态
    "Summarizing call": "正在总结通话",
    "Summarizing call...": "正在总结通话...",
    # Antigravity 2.37.0 补遗（低配额重置提示与授权引导）
    "You still have at least 20% quota remaining. Unused quota won't carry over.": "您仍剩余至少 20% 的配额，未使用的配额不会结转。",
    "Use reset": "使用重置额度",
    "Verify": "验证",
    "Plugins are unavailable until your organization's policy loads.": "在您的组织策略加载完成前，插件暂不可用。",
    "Plugins are disabled by your organization.": "插件已被您的组织禁用。",
    "The plugin marketplace is disabled by your organization.": "插件市场已被您的组织禁用。",
    # Antigravity 2.38.0 定时自动化（运行模式与日程编辑）
    "Runs in": "运行于",
    "Same conversation each run": "每次在同一对话中运行",
    "New conversation each run": "每次新建对话运行",
    "Each run continues this automation's latest unarchived conversation, or starts one if there is none.": "每次运行都会继续此定时自动化最近一次未归档的对话；若尚无对话，则新建一个。",
    "in the same conversation": "在同一对话中",
    "Change conversation": "更改会话模式",
    "How often": "执行频率",
    "Repeat unit": "重复周期单位",
    "Number of hours": "间隔小时数",
    "Day of the month": "每月日期",
    "No command.": "暂无命令。",
    # Antigravity 2.38.0 设置页（Account / Appearance / Browser / Permissions / Workspaces / App）
    "Hide name and email": "隐藏姓名和邮箱",
    "Hide your name, email, and profile photo from the greeting, settings, and feedback screens.": "在欢迎页、设置与反馈界面中隐藏您的姓名、邮箱和头像。",
    "Hidden": "已隐藏",
    "Use Antigravity through your Gemini subscription.": "通过您的 Gemini 订阅使用 Antigravity。",
    "Pay only for the tokens you use, billed through Gemini platform.": "仅按实际使用的 Token 计费，通过 Gemini 平台结算。",
    "Managed by your organization": "由您的组织托管",
    "managed by your organization": "由您的组织托管",
    "Project required": "需要选择项目",
    "License required": "需要选择许可证",
    "Context Window": "上下文窗口",
    "Instructions and tools": "指令与工具",
    "Compacted since the last response; counts update after the next one.": "自上次回复后已压缩上下文；用量将在下次回复后更新。",
    "Cookies the built-in browser stores for each site. Deleting a site's cookies usually signs you out of it. Other site data (local storage, IndexedDB, cache) is cleared only by Browsing data → Clear.": "内置浏览器为每个网站保存的 Cookie。删除某个网站的 Cookie 通常会退出该网站的登录状态。其他网站数据（本地存储、IndexedDB、缓存）仅可通过“浏览数据 → 清空”清除。",
    "Choose sites to sign into using your Chrome sessions. Nothing is selected until you choose it.": "选择要使用您的 Chrome 会话登录的网站。在您主动选择之前，不会选中任何网站。",
    "Search Chrome sites": "搜索 Chrome 网站",
    "Import from Chrome": "从 Chrome 导入",
    "Import selected": "导入所选",
    "Sites in Chrome": "Chrome 中的网站",
    "Chrome profile": "Chrome 配置文件",
    "Select Chrome profile": "选择 Chrome 配置文件",
    "No local Chrome profile available. Managed and work profiles are excluded.": "暂无可用的本地 Chrome 配置文件（已排除受管和工作配置文件）。",
    "No sites have cookies in this Chrome profile.": "此 Chrome 配置文件中没有包含 Cookie 的网站。",
    "Couldn't load Chrome profiles.": "无法加载 Chrome 配置文件。",
    "Couldn't load Chrome sites.": "无法加载 Chrome 网站。",
    "Loading Chrome profiles…": "正在加载 Chrome 配置文件…",
    "Loading Chrome sites…": "正在加载 Chrome 网站…",
    "No cookies found for the selected sites in Chrome.": "在 Chrome 中未找到所选网站的 Cookie。",
    "Sign in directly on Google.": "请直接在 Google 上登录。",
    "Signed in here · Available in Chrome": "此处已登录 · Chrome 中可用",
    "Signed in in Chrome": "已在 Chrome 中登录",
    "Chrome blocked cookie access while running. Open chrome://inspect/#remote-debugging in Chrome, turn on remote debugging, then try again.": "Chrome 运行时阻止了 Cookie 访问。请在 Chrome 中打开 chrome://inspect/#remote-debugging 并开启远程调试后重试。",
    "Chrome blocked cookie access while running. Open": "Chrome 运行时阻止了 Cookie 访问。请打开",
    "in Chrome, turn on remote debugging, then try again.": "在 Chrome 中开启远程调试后重试。",
    "Couldn't delete cookies for": "无法删除该网站的 Cookie：",
    ". Try again.": "。请重试。",
    "Permission preset": "权限预设",
    "Security preset": "安全预设",
    "Enable sandbox mode": "启用沙箱模式",
    "Enable terminal sandbox": "启用终端沙箱",
    "Terminal command auto execution": "终端命令自动执行",
    "Command setup script": "命令初始化脚本",
    "Enter to send": "按 Enter 发送",
    "Default workspace VCS": "默认工作区版本控制",
    "Default Cog repository": "默认 Cog 仓库",
    "Default Cog branch / ref": "默认 Cog 分支 / 引用",
    "Sync JJ worktrees to head": "同步 JJ 工作树至最新提交",
    "Git-on-Borg repository used when creating a new Cog workspace from your initial prompt (e.g., chromium/chromium/src or android/platform/superproject).": "根据初始提示词创建新的 Cog 工作区时使用的 Git-on-Borg 仓库（例如 chromium/chromium/src 或 android/platform/superproject）。",
    "Controls whether terminal commands require your approval before running.\n\nNote: A change to this setting will only apply to new messages sent to the agent. In-progress responses will use the previous setting value.": "控制终端命令在运行前是否需要您的批准。\n\n注意：对此设置的更改仅对发送给智能体的新消息生效；正在进行的回复将继续使用之前的设置值。",
    "Your agent's ability to execute commands is also controlled by enterprise security policies.": "您的智能体执行命令的权限同时受企业安全策略管控。",
    "App": "应用",
    # Antigravity 2.38.0 消息框 / 季节雪花 / 排队发送 / Live Voice 评分 / 听写与附件 / 通知
    "Hide snow": "隐藏雪花",
    "Hide Seasonal Touches": "隐藏季节装饰效果",
    "Send after the current tool call.": "在当前工具调用结束后发送。",
    "Rate call": "通话评分",
    "Good voice call": "通话体验良好",
    "Bad voice call": "通话体验不佳",
    "Thanks for the feedback": "感谢您的反馈",
    "What did you like? Select any that apply (optional).": "您满意哪些方面？可多选（可选）。",
    "What was off? Select any that apply (optional).": "存在哪些问题？可多选（可选）。",
    "What did you like about this call? (optional)": "请补充您对本次通话的满意之处（可选）",
    "Tell us anything else here (optional)": "在此告诉我们其他反馈（可选）",
    "Additional voice call feedback": "语音通话补充反馈",
    "Misheard me": "听错了我说的话",
    "Made things up": "内容存在编造",
    "Too wordy": "回复过于啰嗦",
    "Too slow": "响应太慢",
    "Didn't do it": "未执行我的指令",
    "Call dropped": "通话意外中断",
    "Cut me off": "打断了我说话",
    "Got it done": "顺利完成了任务",
    "Clear answers": "回答清晰明确",
    "Understood me": "准确理解了我",
    "Accurate": "结果准确",
    "Natural voice": "语音自然流畅",
    "Fast replies": "响应迅速",
    "Dismiss voice dictation error": "关闭语音听写错误提示",
    "Permission was denied. Allow microphone access in your browser or system settings and try again.": "麦克风权限被拒绝。请在浏览器或系统设置中允许访问麦克风后重试。",
    "No microphone was found. Connect or enable an audio input device and try again.": "未检测到麦克风。请连接或启用音频输入设备后重试。",
    "Could not access your microphone. Make sure no other app is using it and try again.": "无法访问您的麦克风。请确保没有其他应用正在占用它后重试。",
    "Maximum number of attachments reached": "已达到附件数量上限",
    "Failed to attach file": "附加文件失败",
    "Failed to process image": "处理图片失败",
    "Choose whether to be notified when the agent needs your attention or completes a task.": "选择是否在智能体需要您关注或完成任务时接收通知。",
    # Antigravity 2.38.0 插件账号恢复与主题应用
    "Your connection expired.": "您的连接已过期。",
    "Sign-in is currently unavailable.": "当前暂不可用登录功能。",
    "Couldn't load plugin configuration.": "无法加载插件配置。",
    "Add your API key or configuration to use this plugin.": "添加您的 API 密钥或配置以使用此插件。",
    "Configuration saved.": "配置已保存。",
    "Paste new key": "粘贴新密钥",
    "Add & apply": "添加并应用",
    "Enable & apply": "启用并应用",
    "Sign-in didn't finish. Try again.": "登录未完成，请重试。",
    # Antigravity 2.38.0 设置 → 环境（Network secrets & Environment variables）
    "Configure global network secrets and environment variables for your cloud environments.": "为您的云端环境配置全局网络密钥和环境变量。",
    "Configure global network secrets for your cloud environments.": "为您的云端环境配置全局网络密钥。",
    "Network secrets": "网络密钥",
    "Network Secret": "网络密钥",
    "+ Add secret": "+ 添加密钥",
    "Add Network Secret": "添加网络密钥",
    "Never exposed inside your environment. Injected by the proxy only on requests to allowed hosts.": "绝不会暴露在您的环境中，仅在向允许的主机发起请求时由代理注入。",
    "Never exposed inside your environment. The proxy injects this secret only on requests to allowed hosts.": "绝不会暴露在您的环境中，仅在向允许的主机发起请求时由代理注入。",
    "No global network secrets saved yet.": "尚未保存任何全局网络密钥。",
    "No network secrets saved for this project yet.": "尚未为此项目保存任何网络密钥。",
    "Environment variables": "环境变量",
    "Environment Variable": "环境变量",
    "+ Add variable": "+ 添加变量",
    "Add Environment Variable": "添加环境变量",
    "Available directly inside your environment. Code running in your environment can read these values.": "在您的环境中直接可用，环境中运行的代码可以读取这些值。",
    "No global environment variables saved yet.": "尚未保存任何全局环境变量。",
    "No environment variables saved for this project yet.": "尚未为此项目保存任何环境变量。",
    "Code in the environment can read this value directly. Use Network Secrets for API keys instead.": "环境中的代码可直接读取此值。API 密钥请改用“网络密钥”。",
    "Paste a single KEY=VALUE line or fill fields below": "粘贴单行 KEY=VALUE，或在下方填写字段",
    "Paste .env": "粘贴 .env",
    "Paste .env entries": "粘贴 .env 条目",
    "Parse .env": "解析 .env",
    "No KEY=VALUE entries found in .env text.": "在 .env 文本中未找到 KEY=VALUE 条目。",
    "e.g. App Environment": "例如：App Environment",
    "e.g. Service API Key": "例如：Service API Key",
    "Value": "值",
    "New value": "新值",
    "Secret value": "密钥值",
    "New secret value": "新密钥值",
    "Enter value (hidden after saving; multiline supported)": "输入值（保存后隐藏；支持多行）",
    "Paste secret key (hidden after saving)": "粘贴密钥（保存后隐藏）",
    "Allowed hosts": "允许的主机",
    "At least one host is required (comma-separated). Leaving this empty does not allow all hosts.": "至少需要填写一个主机（以逗号分隔）。留空并不代表允许所有主机。",
    "Auth format": "认证格式",
    "Custom Header": "自定义请求头",
    "Header name": "请求头名称",
    "Cookie name": "Cookie 名称",
    "Query param": "查询参数",
    "Header prefix (optional)": "请求头前缀（可选）",
    "Username (optional)": "用户名（可选）",
    "Placeholder env var": "占位环境变量",
    "Your environment gets a fake placeholder value under this name. The proxy swaps in the real secret only on requests to allowed hosts.": "您的环境将在此名称下获得一个虚拟占位值；仅在向允许的主机发起请求时，代理才会替换为真实密钥。",
    "Global (all projects)": "全局（所有项目）",
    "Save Secret": "保存密钥",
    "Save Variable": "保存变量",
    "Replace Secret": "替换密钥",
    "Replace Variable": "替换变量",
    "Environment error": "环境错误",
    "Dismiss error": "关闭错误提示",
    "Saved securely. Secret values are hidden after saving.": "已安全保存。保存后密钥值将被隐藏。",
    "Delete Environment Variable": "删除环境变量",
    "Delete Network Secret": "删除网络密钥",
    "Are you sure you want to delete": "确定要删除",
    "Deleted environment variables cannot be recovered.": "已删除的环境变量无法恢复。",
    "Deleted secrets cannot be recovered.": "已删除的密钥无法恢复。",
    "Name is required.": "名称不能为空。",
    "At least one allowed host is required.": "至少需要填写一个允许的主机。",
    "Secret value is required.": "密钥值不能为空。",
    "Placeholder env var is required.": "占位环境变量不能为空。",
    "Cookie name is required.": "Cookie 名称不能为空。",
    "Query param is required.": "查询参数不能为空。",
    "Failed to save credential.": "保存凭据失败。",
    "Failed to delete credential.": "删除凭据失败。",
    # Antigravity 2.38.0 设置 → 模型 / 浏览器 / 权限 / 应用程序 / 搜索补充
    "API Keys": "API 密钥",
    "Gemini API Key": "Gemini API 密钥",
    "your Google AI Studio key": "您的 Google AI Studio 密钥",
    "to use Gemini models at API pricing for chats on this computer.": "即可在此电脑的对话中按 API 计费使用 Gemini 模型。",
    "Delete key": "删除密钥",
    "Banked Resets": "备用重置次数",
    "Covered by Banked Resets": "可用备用重置恢复",
    "Refill your Gemini limits to 100%. The soonest-expiring reset is used first.": "将您的 Gemini 配额恢复至 100%。将优先消耗最快过期的重置次数。",
    "Your Gemini usage does not need a reset right now (all covered limits are already at 100%).": "您当前的 Gemini 用量无需重置（所有适用限额均已为 100%）。",
    "Only your Google One family plan manager can redeem banked resets.": "仅您的 Google One 家庭方案管理员可兑换备用重置次数。",
    "Banked resets cannot be used right now.": "当前无法使用备用重置次数。",
    "Approved Sites": "已批准网站",
    "Site Access": "网站访问权限",
    "Browser File Downloads": "浏览器文件下载",
    "Allow or block sites from saving files to your computer through the built-in browser.": "允许或阻止网站通过内置浏览器向您的电脑保存文件。",
    "Configure the websites the agent can visit or read.": "配置智能体可访问或读取的网站。",
    "One list for all websites the agent can visit or read. Accessible from both General → Permissions and Browser.": "统一管理智能体可访问或读取的所有网站列表，可在“通用 → 权限”与“浏览器”中同步访问。",
    "— edits here update the single shared list.": "—— 此处的编辑会同步更新该共享列表。",
    "Opened from": "打开自",
    "Network access rules": "网络访问规则",
    "File access rules": "文件访问规则",
    "File reads": "文件读取",
    "File writes": "文件写入",
    "Terminal commands": "终端命令",
    "Commands outside sandbox": "沙箱外命令",
    "Tool permissions": "工具权限",
    "Configure allowed and denied URLs for reading.": "配置允许与拒绝读取的网址。",
    "Configure allowed terminal commands.": "配置允许执行的终端命令。",
    "Configure allowed commands outside the sandbox.": "配置允许在沙箱外执行的命令。",
    "Changes plugins can make without asking.": "插件无需询问即可执行的变更。",
    "Configure GitHub access policies.": "配置 GitHub 访问策略。",
    "Computer use: app permissions": "电脑操控：应用权限",
    "App permissions are unavailable right now.": "应用权限当前不可用。",
    "App permissions were reset: every app asks again.": "应用权限已重置：所有应用将重新询问授权。",
    "No apps are set to Always or Never. Choose one when the agent asks to control an app.": "尚未将任何应用设为“始终允许”或“从不”。当智能体请求操控某个应用时可进行设置。",
    "Always": "始终允许",
    "Never": "从不",
    "Revoke all Always": "撤销全部“始终允许”",
    "Loading Remote Control QR code…": "正在加载远程控制二维码…",
    "Org recommended": "组织推荐",
    "Org required": "组织强制",
    "No settings match": "没有匹配的设置项：",
    # Antigravity 2.38.0 Fork 对话（Fork / Git Worktree）菜单与提示
    "Fork in Current Folder": "在当前文件夹中 Fork",
    "Fork in New Git Worktree": "在新的 Git 工作树中 Fork",
    "Keeps working in this folder. Nothing is copied.": "继续在当前文件夹中工作，不会复制任何文件。",
    "Rewinds the conversation only. Files in this folder stay as they are now.": "仅回退对话进度，当前文件夹中的文件保持现状。",
    "Creates a git worktree of this repository, with a working copy of its own.": "为此仓库创建一个独立的 Git 工作树（Worktree），拥有各自的工作副本。",
    "Creating git worktree for the forked conversation...": "正在为 Fork 对话创建 Git 工作树…",
    "Keeps working in this workspace. Nothing is copied.": "继续在当前工作区中工作，不会复制任何文件。",
    "Rewinds the conversation only. Files in this workspace stay as they are now.": "仅回退对话进度，当前工作区中的文件保持现状。",
    "Shares this repository, with a working copy of its own. Uncommitted changes stay behind.": "共享此仓库但拥有独立的工作副本，未提交的更改不会带入。",
    "A copy of the workspace snapshot recorded at this step.": "此步骤所记录的工作区快照的完整副本。",
    "A full copy of this workspace, uncommitted changes included.": "此工作区的完整副本（包含未提交的更改）。",
    # Antigravity 2.38.0 对话交互、审批、搜索与侧边栏操作补全
    "Approve & proceed": "批准并继续",
    "Approve & run": "批准并运行",
    "Deny & Stop": "拒绝并停止",
    "Take control": "接管控制",
    "Take over myself": "亲自接管",
    "Confirm before the agent continues": "在智能体继续前需要确认",
    "Loading what the agent wants to do…": "正在加载智能体将要执行的操作…",
    "Expired · Action not taken": "已过期 · 未执行操作",
    "This request is no longer available.": "此请求已失效。",
    "Comment on plan": "评论计划",
    "View plan": "查看计划",
    "Edit in chat": "在对话中编辑",
    "Reply in Thread": "在话题中回复",
    "Reply in thread": "在话题中回复",
    "Copy thread link": "复制话题链接",
    "Copied thread link": "已复制话题链接",
    "Open conversation": "打开对话",
    "Open parent conversation": "打开父级对话",
    "Open linked conversation": "打开关联对话",
    "Continue as a new conversation": "作为新对话继续",
    "Parent thread": "父级话题",
    "Quoted message": "引用的消息",
    "Subagent worker": "子智能体工作线程",
    "Cloud conversation": "云端对话",
    "Delivered to agent": "已发送给智能体",
    "Queued for delivery to the agent": "已加入队列，等待发送给智能体",
    "Sent as a quiet FYI (delivered on next turn without waking agent)": "已作为静默参考发送（将在下一轮次送达，不唤醒智能体）",
    "Close search (Esc)": "关闭搜索 (Esc)",
    "Close search": "关闭搜索",
    "Close details": "关闭详情",
    "Next (newer) match (Enter)": "下一个（较新）匹配项 (Enter)",
    "Previous (older) match (Shift+Enter)": "上一个（较旧）匹配项 (Shift+Enter)",
    "No matches on this page.": "当前页面无匹配项。",
    "Searching messages…": "正在搜索消息…",
    "Hide from Sidebar": "从侧边栏隐藏",
    "Move Up": "上移",
    "Move Down": "下移",
    "Resize details panel": "调整详情面板大小",
    "Filter feed": "筛选动态",
    "Mark done": "标记为已完成",
    "You're all caught up": "所有动态已全部处理完毕",
    "Nothing in this view": "当前视图暂无内容",
    "Review details": "查看详情",
    "Full screen": "全屏",
    "Run now": "立即运行",
    "Run error": "运行错误",
    "Input required": "需要输入",
    "Update required": "需要更新",
    "Failed to send command input": "发送命令输入失败",
    "Text to send": "要发送的文本",
    "Text to type": "要输入的文本",
    "Add reaction": "添加表情回应",
    "Mention suggestions": "提及建议",
    "Click items to multi-select · Drag or ‹/› pills to reorder": "点击条目可多选 · 拖动或点击 ‹/› 标签可调整顺序",
    "Pick →": "选择 →",
    "Select Sidebar Item 1": "选择侧边栏第 1 项",
    "Select Sidebar Item 2": "选择侧边栏第 2 项",
    "Select Sidebar Item 3": "选择侧边栏第 3 项",
    "Select Sidebar Item 4": "选择侧边栏第 4 项",
    "Select Sidebar Item 5": "选择侧边栏第 5 项",
    "Select Sidebar Item 6": "选择侧边栏第 6 项",
    "Select Sidebar Item 7": "选择侧边栏第 7 项",
    "Select Sidebar Item 8": "选择侧边栏第 8 项",
    "Select Sidebar Item 9": "选择侧边栏第 9 项",
    # Antigravity 2.38.0 项目创建、受限模式、远程与搜索占位符补全
    "Create a new project from one or more folders.": "从一个或多个文件夹创建新项目。",
    "Create a new project using normal folders and/or citc workspaces.": "使用普通文件夹和/或 CitC 工作区创建新项目。",
    "Create a project on a machine you reach over SSH. It opens in that host's own window.": "在通过 SSH 连接的远程主机上创建项目，并将在该主机的独立窗口中打开。",
    "Create a project on this computer or remotely.": "在本机或远程主机上创建项目。",
    "Select a folder.": "选择一个文件夹。",
    "Open Projects": "打开项目",
    "Open Workspaces": "打开工作区",
    "This project is in Restricted Mode": "此项目处于受限模式",
    "Stay restricted": "保持受限模式",
    "Couldn't trust this project. Try again.": "无法信任此项目，请重试。",
    "Untrusted folders": "不受信任的文件夹",
    "Environment paused": "环境已暂停",
    "Resume it to see its git changes.": "恢复环境以查看其 Git 更改。",
    "Set up in chat": "在对话中配置",
    "Set up my environment": "配置我的环境",
    "Set up remote automation in chat": "在对话中配置远程自动化",
    "Available Locally": "本地可用",
    "Available in Remote": "远程可用",
    "Search Hosts…": "搜索主机…",
    "Search Repositories…": "搜索仓库…",
    "Search by name or username": "按名称或用户名搜索",
    "Search identities": "搜索身份",
    "Search languages to add (e.g. English, Spanish, 中文, yue)...": "搜索要添加的语言（如 English、Spanish、中文、yue）…",
    # Antigravity 2.38.0 插件面板、技能、团队智能体、浏览器与系统权限补全
    "Add Skill": "添加技能",
    "UI plugins": "界面插件",
    "No plugins available": "暂无可用插件",
    "Start Plugin": "启动插件",
    "Plugin panel is stopped.": "插件面板已停止。",
    "This plugin is currently stopped. Events and stdout streams will appear here once started.": "此插件当前已停止。启动后将在此显示事件和标准输出流。",
    "Could not load plugin panels": "无法加载插件面板",
    "Could not load plugin panels.": "无法加载插件面板。",
    "Could not load the plugin panel.": "无法加载该插件面板。",
    "Could not start the plugin panel.": "无法启动该插件面板。",
    "Personal Agents": "个人智能体",
    "Team Agents": "团队智能体",
    "New Personal Agent": "新建个人智能体",
    "New Team Agent": "新建团队智能体",
    "Agent's description (not verified)": "智能体描述（未经验证）",
    "Browser agents": "浏览器智能体",
    "Live browser": "实时浏览器",
    "Open System Browser": "打开系统浏览器",
    "Latest screenshot": "最新截图",
    "The page shows here once the agent opens one.": "智能体打开页面后将在此显示。",
    "The browser session restarted; earlier tabs were closed.": "浏览器会话已重启，之前的标签页已关闭。",
    "The browser was restarted. Pages that were open, text typed into them and sign-ins from before are gone.": "浏览器已重启。此前打开的页面、输入的文本及登录状态均已清除。",
    "Agent can retrieve console logs from the browser and return it for further processing.": "智能体可从浏览器获取控制台日志并返回以进行进一步处理。",
    "Checking Chrome profiles...": "正在检查 Chrome 配置文件…",
    "Screen locked: agents can't use this Mac until you unlock it": "屏幕已锁定：解锁此 Mac 后智能体才能继续操作",
    "Computer app access": "电脑应用访问权限",
    "Administrator access (UAC)": "管理员权限 (UAC)",
    "Sensitive action confirmation": "敏感操作确认",
    "Checking app identity…": "正在验证应用身份…",
    "App identity check is taking longer than expected": "应用身份验证耗时超出预期",
    "Could not verify app identity": "无法验证应用身份",
    "Already turned on": "已开启",
    "In System Settings, click": "在“系统设置”中，点击",
    "In System Settings, turn on": "在“系统设置”中，开启",
    # Antigravity 2.38.0 配额、API 密钥、账号、反馈、听写与杂项补全
    "Manage API Key": "管理 API 密钥",
    "Using your Gemini API key": "正在使用您的 Gemini API 密钥",
    "Add your Google AI Studio key to use Gemini models at API pricing for chats on this computer.": "添加您的 Google AI Studio 密钥，即可在此电脑的对话中按 API 计费使用 Gemini 模型。",
    "AI Credits are used when you've exceeded your model quota.": "当超出模型配额时，将使用 AI 积分。",
    "Gemini quota restored to 100%!": "Gemini 配额已恢复至 100%！",
    "Reset Gemini usage": "重置 Gemini 用量",
    "Your banked reset was applied. You can continue your conversation immediately.": "已应用备用重置次数，您可以立即继续对话。",
    "Organization prepaid wallet is empty": "组织预付钱包余额不足",
    "GitHub: not signed in": "GitHub：未登录",
    "Open sign-in page": "打开登录页面",
    "Your sign-in page was opened in a new browser tab. If your browser blocked the popup, open it directly below.": "登录页面已在新浏览器标签页中打开。如果浏览器拦截了弹窗，请直接点击下方打开。",
    "Remote Control link": "远程控制链接",
    "Seasonal touches": "季节装饰",
    "Small holiday details through Jan 1": "持续至 1 月 1 日的节日小装饰",
    "Voice dictation error": "语音听写错误",
    "Finalizing transcription…": "正在完成转录…",
    "Feedback is not available here": "此处暂不支持提交反馈",
    "Use /feedback on its own to open the feedback form": "单独输入 /feedback 以打开反馈表单",
    "Send feedback or report a problem.": "发送反馈或报告问题。",
    "Send feedback with your account": "使用您的账号发送反馈",
    "Telemetry is turned off for your account.": "您的账号已关闭遥测数据收集。",
    "Settings search results": "设置搜索结果",
    "cumulative total for the conversation up to this point": "截至目前本对话的累计总计",
    "3 days": "3 天",
    "7 days": "7 天",
    "14 days": "14 天",
    "21 days": "21 天",
    "Project archived": "项目已归档",
    "Folder archived": "文件夹已归档",
    "Failed to archive project": "归档项目失败",
    "Failed to archive folder": "归档文件夹失败",
    "The branch was pushed.": "分支已推送。",
    "Open a pull request": "打开拉取请求",
    "The change was pushed to Gerrit.": "更改已推送到 Gerrit。",
    "Open the change": "打开更改",
    # 原生右键上下文菜单（项目 / 文件夹 / 对话）补全
    "Pin Project": "置顶项目",
    "Unpin Project": "取消置顶项目",
    "Pin Workspace": "置顶工作区",
    "Unpin Workspace": "取消置顶工作区",
    "Copy Project Name": "复制项目名称",
    "Copy Project Path": "复制项目路径",
    "Copy Conversation Title": "复制对话标题",
    "Rename Project": "重命名项目",
    "Unarchive Conversation": "取消归档对话",
    "Reveal in File Explorer": "在文件资源管理器中显示",
    # Antigravity 2.39.0 新增界面、设置、分叉、配额提示、计算机操控与消息操作补全
    "New conversation button": "新建对话按钮",
    "Agent emotes": "智能体表情动作",
    "Play hover and status emotes on agent avatars": "在智能体头像上播放悬停与状态表情动作",
    "Guided model selection": "引导式模型选择",
    "Use each model's recommended thinking level. Turn off to choose thinking levels manually.": "使用每个模型推荐的思考等级。关闭后可手动选择思考等级。",
    "Search settings...": "搜索设置…",
    "Type to search settings": "输入关键词搜索设置",
    "Add & apply": "添加并应用",
    "Enable & apply": "启用并应用",
    "Needs relaunch": "需要重启应用",
    "Relaunch": "重启应用",
    "Relaunch the app to apply Screen Recording.": "重启应用以使屏幕录制权限生效。",
    "Relaunching...": "正在重启…",
    "Run commands in sandbox; ask before sensitive operations.": "在沙盒中运行命令；敏感操作前会先询问。",
    "Sending is currently disabled": "当前已禁用发送",
    "Remove attachments before sending": "发送前请先移除附件",
    "Forked conversation ready": "Fork 对话已就绪",
    "Original conversation": "原始对话",
    "Original conversation was deleted": "原始对话已被删除",
    "The conversation this was forked from is no longer available.": "此对话所 Fork 自的原对话已不可用。",
    "Close split view": "关闭分屏视图",
    "Bookmark thread": "收藏话题",
    "Remove bookmark": "取消收藏",
    "Copy message link": "复制消息链接",
    "Message link copied": "已复制消息链接",
    "Copy text": "复制文本",
    "Quote in reply": "引用回复",
    "Snooze": "暂缓提醒",
    "Snooze conversation": "暂缓提醒此对话",
    "Snoozed": "已暂缓",
    "In 1 hour": "1 小时后",
    "In 3 hours": "3 小时后",
    "Tomorrow": "明天",
    "Next week": "下周",
    "Wake now": "立即唤醒",
    "Moved conversation up": "已上移对话",
    "Moved conversation down": "已下移对话",
    "Move to Workspace": "移至工作区",
    "Remove from Workspace": "从工作区移除",
    "New Workspace...": "新建工作区…",
    "No projects": "暂无项目",
    "No projects found": "未找到项目",
    "No projects found. Switch locations to continue.": "未找到项目，请切换位置以继续。",
    "No workspaces": "暂无工作区",
    "No workspaces found": "未找到工作区",
    "No workspaces found. Switch locations to continue.": "未找到工作区，请切换位置以继续。",
    "No automations yet": "暂无自动化任务",
    "No saved app permissions.": "暂无已保存的应用权限。",
    "App permissions were reset. Every app asks again.": "应用权限已重置，所有应用将重新请求授权。",
    "Control which apps the agent can use without asking. Terminals, code editors, password managers, and System Settings are always blocked.": "控制智能体无需询问即可操作哪些应用。终端、代码编辑器、密码管理器与“系统设置”将始终被屏蔽。",
    "5-hour usage limit reached": "已达到 5 小时用量上限",
    "Your 5-hour usage limit has been reached.": "已达到您的 5 小时用量上限。",
    "Your quota for this model has been reached. Switch to another available model to continue.": "此模型的配额已用尽，请切换至其他可用模型以继续。",
    "Cannot revert a message that is still being sent": "无法回退仍在发送中的消息",
    "Best of N is not supported on Remote Control conversations.": "远程控制对话暂不支持 Best of N。",
    "Your MCP servers": "您的 MCP 服务器",
    "Add MCP server": "添加 MCP 服务器",
    "Add a remote MCP server by URL to use its tools in your agents.": "通过 URL 添加远程 MCP 服务器，以便在智能体中使用其工具。",
    "Available plans": "可用方案",
    "Other plan options": "其他方案选项",
    "Select plan": "选择方案",
    "Your plans": "您的方案",
    "Your plan (ADC)": "您的方案 (ADC)",
    "No plan found": "未找到可用方案",
    "No plan found for this account. Antigravity may not be set up or available for your organization yet.": "未找到此账号的可用方案。您的组织可能尚未开通或配置 Antigravity。",
    "Limited usage at no cost": "免费版有限用量",
    "Limited usage, billed through Google One": "有限用量，通过 Google One 计费",
    "Higher usage limits": "更高用量限额",
    "Higher usage limits, billed through Google One": "更高用量限额，通过 Google One 计费",
    "Pay only for the tokens you use, billed through Gemini platform API.": "仅按实际使用的 Token 计费，通过 Gemini 平台 API 结算。",
    "Free tier conversations may be used to improve Google products and AI models, and may be reviewed by people. Avoid sharing confidential information.": "免费版对话可能会用于改进 Google 产品与 AI 模型，并可能由人工审阅。请勿在其中分享机密信息。",
    "Organization prepaid AI credits are empty": "组织预付 AI 积分已耗尽",
    "Your organization is out of prepaid credits. Add credits or ask your admin to continue.": "您所在组织的预付积分已用完。请充值或联系管理员以继续。",
    "Pay-as-you-go usage is not enabled": "尚未启用按量计费",
    "Pay-as-you-go usage is not enabled for your organization. Turn on pay-as-you-go billing or ask your admin to continue.": "您所在的组织尚未启用按量计费。请开启按量计费或联系管理员以继续。",
    "Get more access": "获取更多权限",
    "Get access through my organization": "通过我的组织获取权限",
    "I have a Gemini Enterprise plan or a Google Cloud project": "我拥有 Gemini Enterprise 方案或 Google Cloud 项目",
    "Use a Gemini Enterprise license purchased on your own Google Cloud project.": "使用在您自己的 Google Cloud 项目上购买的 Gemini Enterprise 许可证。",
    "Use enterprise SSO": "使用企业 SSO 登录",
    "Workforce Identity Federation URL": "Workforce Identity Federation URL",
    "Verification required": "需要验证账号",
    "Please verify your account to continue using Antigravity.": "请验证您的账号以继续使用 Antigravity。",
    "Please verify your account to continue using Jetski.": "请验证您的账号以继续使用 Jetski。",
    "Computer Use": "电脑操控",
    "Computer steps": "电脑操控步骤",
    "Computer windows": "电脑窗口",
    "Computer is working": "电脑操控运行中",
    "Computer access granted.": "已授予电脑操控权限。",
    "Computer access ready": "电脑操控权限已就绪",
    "Computer access required": "需要电脑操控权限",
    "No active computer session": "当前无活跃的电脑操控会话",
    "Open Desktop Hub window required": "需要打开桌面端 Hub 窗口",
    "Open a Desktop Hub window on your host machine to stream and control built-in browser tabs.": "请在宿主机上打开桌面端 Hub 窗口，以推流并控制内置浏览器标签页。",
    "Open the desktop app to review and allow this action.": "请打开桌面端应用以审核并允许此操作。",
    "Screen is locked": "屏幕已锁定",
    "Window hidden for privacy": "窗口已因隐私保护隐藏",
    "Latest status": "最新状态",
    "Deleted conversation": "已删除对话",
    "Attachment removed": "已移除附件",
    "Choose which agents to show in your sidebar.": "选择要在侧边栏中显示的智能体。",
    "Automation backlog": "自动化待办积压",
    "Create new instead": "改为新建",
    "Create new thread instead": "改为新建话题",
    "Existing thread match": "匹配到已有话题",
    "Choose matching thread": "选择匹配的话题",
    "Cancel routing": "取消路由",
    "Cancel routing check": "取消路由检查",
    "A workspace with this name already exists.": "已存在同名工作区。",
    "An automation with this name already exists on this computer. Run it remotely, or go back and rename it.": "此电脑上已存在同名自动化任务。请改为远程运行，或返回重命名。",
    "Live preview unavailable": "实时预览不可用",
    "Streamed browser viewport": "浏览器实时串流视口",
    "Enlarged media": "放大媒体",
    "Show fewer linked artifacts": "收起关联工件",
    "Show 1 more linked artifact": "再显示 1 个关联工件",
    "Sending message": "正在发送消息",
    # Antigravity 2.40.0 新增交互控件、API 密钥状态、企业策略、权限审核与备用重置碎片补全
    "Mute Tab": "静音标签页",
    "Unmute Tab": "取消静音标签页",
    "Mute tab": "静音标签页",
    "Unmute tab": "取消静音标签页",
    "Scroll to Top": "回到顶部",
    "Expand Plugins": "展开插件",
    "Collapse Plugins": "收起插件",
    "Filter workspaces": "筛选工作区",
    "Filter projects": "筛选项目",
    "View archived in the sidebar (Customize Sidebar).": "可在侧边栏中查看已归档项（自定义侧边栏）。",
    "View archived in the sidebar (![tune](icon://tune) Customize Sidebar).": "可在侧边栏中查看已归档项（![tune](icon://tune) 自定义侧边栏）。",
    "Saved Gemini API key": "已保存 Gemini API 密钥",
    "Enter API key": "输入 API 密钥",
    "Show API key": "显示 API 密钥",
    "Hide API key": "隐藏 API 密钥",
    "Gemini API key status is unavailable.": "Gemini API 密钥状态暂不可用。",
    "Failed to save API key. Please try again.": "保存 API 密钥失败，请重试。",
    "Failed to reset API key. Please try again.": "重置 API 密钥失败，请重试。",
    "Failed to delete API key. Please try again.": "删除 API 密钥失败，请重试。",
    "Browser is disabled by administrator": "浏览器已被管理员禁用",
    "Disabled by your organization": "已被您的组织禁用",
    "Unable to verify organization policy": "无法验证组织策略",
    "Plugins are disabled by your organization. Built-in plugins remain active.": "您的组织已禁用插件。内置插件仍保持启用。",
    "Hosted remote agents are disabled by your organization administrator.": "您的组织管理员已禁用托管远程智能体。",
    "This service is disabled by your organization administrator.": "您的组织管理员已禁用此服务。",
    "Hosted remote agents are temporarily unavailable because your organization policy could not be verified. Please try again.": "由于无法验证您的组织策略，托管远程智能体暂时不可用，请重试。",
    "No models are enabled by your organization policy. Contact your administrator to allow models.": "您的组织策略未启用任何模型。请联系管理员开放可用模型。",
    "You cannot sign out from Remote Control. Please sign out on your local application.": "无法在远程控制中退出登录，请在本地应用中退出。",
    "You are logged in using environment credentials and cannot sign out from the application.": "您当前正使用环境变量凭据登录，无法从应用中退出。",
    "Not now": "暂不",
    "Failed to update permissions. Please try again.": "更新权限失败，请重试。",
    "The server returned no conversation to fork into.": "服务器未返回可供 Fork 的对话。",
    "Banked resets vault": "备用重置金库",
    "Resetting...": "正在重置…",
    "1 banked reset": "1 次备用重置",
    "Gemini quota reset": "Gemini 配额重置",
    "This will restore your": "这将把您的",
    "back to 100% using your": "恢复至 100%，并消耗您的",
    "soonest-expiring banked reset": "最快过期的备用重置次数",
    "banked reset": "备用重置次数",
    "no banked resets": "0 次备用重置",
    "remaining afterwards.": "（操作后剩余）。",
}

SUPPLEMENTAL_REGEX_PATTERNS = [
    [r"^Your plan:\s*(.+)$", "当前套餐：$1"],
    [r"^([0-9]+)\s+Comments?$", "$1 条评论"],
    [r"^([0-9]+)\s+Attached$", "已附加 $1 项"],
    [r"^(.+?)\s*—\s*restore split view$", "$1 — 恢复分屏视图"],
    [r"^Context window ([0-9]+)% full$", "上下文窗口已使用 $1%"],
    [r"^Context window about ([0-9]+)% full, compacted since the last response$", "上下文窗口已使用约 $1%（自上次回复后已压缩）"],
    [r"^([0-9]+)% of the context window used$", "已使用 $1% 的上下文窗口"],
    [r"^Show ([0-9,]+) more \(([0-9,]+) remaining\)$", "再显示 $1 项（剩余 $2 项）"],
    [r"^Show ([0-9,]+) more\.\.\.$", "再显示 $1 项…"],
    [r"^Show ([0-9,]+) more$", "再显示 $1 项"],
    [r"^Show ([0-9,]+) More$", "再显示 $1 项"],
    [r"^([0-9]+)\s+cookies?$", "$1 个 Cookie"],
    [r"^Deleted cookies for ([^\n]+)$", "已删除 $1 的 Cookie"],
    [r"^Chrome:\s*([^\n]+)$", "Chrome：$1"],
    [r"^Update cookies for ([^\n]+)$", "更新 $1 的 Cookie"],
    [r"^Import cookies for ([^\n]+)$", "导入 $1 的 Cookie"],
    [r"^Couldn't import cookies for ([^\n]+)\. Try again\.$", "无法导入 $1 的 Cookie，请重试。"],
    [r"^No cookies found for ([^\n]+) in Chrome\.$", "在 Chrome 中未找到 $1 的 Cookie。"],
    [r"^Imported ([0-9]+) cookies? for ([^\n]+) from ([^\n]+)\.(.*)$", "已从 $3 为 $2 导入 $1 个 Cookie。$4"],
    [r"^Imported ([0-9]+) cookies? for ([^\n]+); couldn't import ([^\n]+)\.$", "已为 $2 导入 $1 个 Cookie；无法导入 $3。"],
    [r"^Your connection expired\. Enter your ([^\n]+) to reconnect\.$", "您的连接已过期，请输入 $1 以重新连接。"],
    [r"^Enter your ([^\n]+) to connect an account\.$", "请输入 $1 以连接账号。"],
    [r"^Couldn't load plugin configuration:\s*(.+)$", "无法加载插件配置：$1"],
    [r"^Retry loading sign-in for ([^\n]+)$", "重试加载 $1 的登录"],
    [r"^Retry loading ([^\n]+) configuration$", "重试加载 $1 配置"],
    [r"^Sign-in failed:\s*(.+)$", "登录失败：$1"],
    [r"^Applied ([^\n]+)$", "已应用 $1"],
    [r"^Apply ([^\n]+)$", "应用 $1"],
    [r"^Add & apply ([^\n]+)$", "添加并应用 $1"],
    [r"^Enable & apply ([^\n]+)$", "启用并应用 $1"],
    [r"^Adding ([^\n]+)$", "正在添加 $1"],
    [r"^Enabling ([^\n]+)$", "正在启用 $1"],
    [r"^Managed by ([^\n]+)$", "由 $1 托管"],
    [r"^Location:\s*([^\n]+)$", "区域：$1"],
    [r"^Sorry, this account is ineligible to use ([^\n]+)$", "抱歉，此账号暂不具备使用 $1 的资格"],
    [r"^Further action is required to use ([^\n]+)$", "需要进一步操作才能使用 $1"],
    [r"^Can't access \"([^\n]+)\"\. macOS privacy settings are blocking Antigravity from this location\. Allow Antigravity in System Settings > Privacy & Security > Files and Folders \(or Full Disk Access\)\.$", "无法访问“$1”。macOS 隐私设置正在阻止 Antigravity 访问此位置。请在“系统设置 > 隐私与安全性 > 文件与文件夹”（或“完全磁盘访问权限”）中允许 Antigravity。"],
    [r"^Configure global network secrets and environment variables for your ([^\n]+) environments\.$", "为您的 $1 环境配置全局网络密钥和环境变量。"],
    [r"^Configure global network secrets for your ([^\n]+) environments\.$", "为您的 $1 环境配置全局网络密钥。"],
    [r"^Replace environment variable:\s*([^\n]+)$", "替换环境变量：$1"],
    [r"^Replace secret:\s*([^\n]+)$", "替换密钥：$1"],
    [r"^Add environment variable:\s*([^\n]+)$", "添加环境变量：$1"],
    [r"^Add network secret:\s*([^\n]+)$", "添加网络密钥：$1"],
    [r"^Project:\s*([^\n]+)$", "项目：$1"],
    [r"^Plugin:\s*([^\n]+)$", "插件：$1"],
    [r"^Configure ([^\n]+)$", "配置 $1"],
    [r"^Replace ([^\n]+)$", "替换 $1"],
    [r"^Delete ([^\n]+)$", "删除 $1"],
    [r"^Changes take effect after restarting ([^\n]+)\.$", "更改将在重启 $1 后生效。"],
    [r"^Use ([0-9]+) banked resets?\?$", "使用 $1 次备用重置？"],
    [r"^([0-9]+) available$", "$1 次可用"],
    [r"^([0-9]+) left$", "剩余 $1 次"],
    [r"^·\s*Expires\s+(.+?)\s*\(([0-9]+)d left\)$", "· 有效期至 $1（剩余 $2 天）"],
    [r"^Show all \(([0-9,]+)\)$", "显示全部 ($1)"],
    [r"^Hide non-admin \(([0-9,]+)\)$", "隐藏非管理员 ($1)"],
    [r"^Reset \(([0-9,]+) cleared\)$", "重置（已清除 $1 项）"],
    [r"^Import cookies from Chrome \(([^\n]+)\)$", "从 Chrome 导入 Cookie ($1)"],
    [r'^No messages matching [“"]([^\n]+)[”"]$', "未找到匹配“$1”的消息"],
    [r'^No settings match [“"]([^\n]+)[”"]$', "没有匹配“$1”的设置项"],
    [r"^A personal skill named ([^\n]+) already exists\. Replace it with the selected folder\?$", "名为 $1 的个人技能已存在。是否使用所选文件夹替换？"],
    [r"^Always isn't offered for ([^\n]+): it can reach your messages, files or the web\.$", "不对 $1 提供“始终允许”选项：它可能访问您的消息、文件或网络。"],
    [r"^You're in control — the agent has stopped\. Finish in ([^\n]+)$", "已由您接管控制 — 智能体已停止。请在 $1 中完成操作"],
    [r"^Available AI credits:\s*([^\n]+)$", "可用 AI 积分：$1"],
    [r"^Branch ([^\n]+) no longer exists$", "分支 $1 已不存在"],
    [r'^Are you sure you want to delete the hook "([^\n]+)"\?$', "确定要删除钩子“$1”吗？"],
    [r"^Always allow ([^\n]+) \(still asks before deleting or sending\)$", "始终允许 $1（删除或发送前仍会询问）"],
    [r"^Allowed in ([^\n]+)$", "已在 $1 中允许"],
    [r"^Already saved in ([^\n]+)$", "已保存在 $1"],
    [r"^Copied link to ([^\n]+)$", "已复制 $1 的链接"],
    [r"^Copy link to ([^\n]+)$", "复制 $1 的链接"],
    [r"^Select model, current ([^\n]+)$", "选择模型，当前为 $1"],
    # Antigravity 2.39.0 动态提示与错误模板补全
    [r"^Saved Gemini API key ending in ([^\n]+)$", "已保存尾号为 $1 的 Gemini API 密钥"],
    [r"^Changes take effect after relaunching ([^\n]+)\.$", "更改将在重启 $1 后生效。"],
    [r"^Your 5-hour usage limit has been reached\. It will refresh on ([^\n]+)\.$", "已达到您的 5 小时用量上限，将于 $1 刷新。"],
    [r"^Your quota for ([^\n]+) has been reached\. Switch to another available model to continue\.$", "您使用 $1 的配额已用尽，请切换至其他可用模型以继续。"],
    [r"^Your quota for ([^\n]+) will reset on ([^\n]+)\.$", "您使用 $1 的配额将于 $2 重置。"],
    [r"^Your quota for this model will reset on ([^\n]+)\.$", "您使用此模型的配额将于 $1 重置。"],
    [r"^Your quota for this model resets on ([^\n]+)\.$", "您使用此模型的配额将于 $1 重置。"],
    [r"^Your quota for this model resets at ([^\n]+)\.$", "您使用此模型的配额将于 $1 重置。"],
    [r"^Waking in ([0-9]+) hours?\.$", "将在 $1 小时后唤醒。"],
    [r"^Until Tomorrow, ([^\n]+)\.$", "直到明天 $1。"],
    [r"^Account this MCP server uses:\s*([^\n]+)$", "此 MCP 服务器使用的账号：$1"],
    [r"^Agent permissions preset:\s*([^\n]+)$", "智能体权限预设：$1"],
    [r"^Agent permissions preset selector, current:\s*([^\n]+)$", "智能体权限预设选择器，当前：$1"],
    [r"^Failed to create project:\s*(.+)$", "创建项目失败：$1"],
    [r"^Failed to save project:\s*(.+)$", "保存项目失败：$1"],
    [r"^Failed to save project settings:\s*(.+)$", "保存项目设置失败：$1"],
    [r"^Failed to save project permissions:\s*(.+)$", "保存项目权限失败：$1"],
    [r"^Failed to delete project:\s*(.+)$", "删除项目失败：$1"],
    [r"^Failed to create workspace:\s*(.+)$", "创建工作区失败：$1"],
    [r"^Failed to delete workspace:\s*(.+)$", "删除工作区失败：$1"],
    [r"^Failed to create worktree:\s*(.+)$", "创建工作树失败：$1"],
    [r"^Failed to select workspace:\s*(.+)$", "选择工作区失败：$1"],
    [r"^Error deleting MCP server:\s*(.+)$", "删除 MCP 服务器出错：$1"],
    [r"^Error disconnecting MCP server:\s*(.+)$", "断开 MCP 服务器出错：$1"],
    [r"^Error installing MCP server:\s*(.+)$", "安装 MCP 服务器出错：$1"],
    [r"^Error refreshing MCP servers:\s*(.+)$", "刷新 MCP 服务器出错：$1"],
    [r"^Error restarting MCP server:\s*(.+)$", "重启 MCP 服务器出错：$1"],
    [r"^Error signing in to MCP server:\s*(.+)$", "登录 MCP 服务器出错：$1"],
    [r"^Error toggling MCP server:\s*(.+)$", "切换 MCP 服务器出错：$1"],
    [r"^Error toggling tool:\s*(.+)$", "切换工具出错：$1"],
    [r"^Error updating agent:\s*(.+)$", "更新智能体出错：$1"],
    # Antigravity 2.40.0 动态滚动、API 重启失败、权限审核与备用重置模板补全
    [r"^Scroll to Bottom \(([0-9,]+) unread\)$", "滚动到底部（$1 条未读）"],
    [r"^Failed to relaunch ([^\n]+)\. Please relaunch manually\.$", "重启 $1 失败，请手动重启。"],
    [r"^Review permissions for ([^\n]+)$", "审核 $1 的权限"],
    [r"^Set up ([^\n]+)$", "配置 $1"],
    [r"^([^\n]+) needs a few details from you before it can run\.$", "$1 需要您提供几项信息后才能运行。"],
    [r"^Failed to update remote control setting:\s*(.+)$", "更新远程控制设置失败：$1"],
    [r"^([0-9]+) banked resets$", "$1 次备用重置"],
    [r"^Redeemed ([^\n]+)! ([^\n]+) (?:is|are) back to 100%\.$", "已兑换 $1！$2 已恢复至 100%。"],
    [r"^,\s*expires\s+([A-Z][a-z]{2,8}\s+[0-9]{1,2}(?:,\s*[0-9]{4})?)$", "，有效期至 $1"],
]


def load_v9_module(v9_path: str):
    if not os.path.exists(v9_path):
        raise FileNotFoundError(f"找不到 V9 补丁文件: {v9_path}")
    spec = importlib.util.spec_from_file_location("v9_patcher", v9_path)
    if spec is None or spec.loader is None:
        raise RuntimeError(f"无法加载模块: {v9_path}")
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def load_base_sources(v9_path: str = None):
    if v9_path:
        v9 = load_v9_module(v9_path)
        return dict(v9.SYSTEM_DICTIONARY), list(v9.DYNAMIC_REGEX_PATTERNS)
    for p in (BASE_DICT_PATH, BASE_REGEX_PATH):
        if not os.path.exists(p):
            raise FileNotFoundError(f"找不到基础词库/正则数据文件: {p}")
    with open(BASE_DICT_PATH, "r", encoding="utf-8") as f:
        base_dict = json.load(f)
    with open(BASE_REGEX_PATH, "r", encoding="utf-8") as f:
        base_regex = json.load(f)
    return dict(base_dict), list(base_regex)


def is_strict_exempt(key: str) -> bool:
    if not key:
        return True
    k_norm = key.replace("\u2019", "'").replace("\u2018", "'").strip()
    k_bare = k_norm.rstrip(".:…").strip()
    candidates = (key.strip().lower(), k_norm.lower(), k_bare.lower())
    return any(c in STRICT_EXEMPT_LOWER for c in candidates if c)


def is_valid_translation(val: object) -> bool:
    if not isinstance(val, str) or not val.strip():
        return False
    return not any(bad in val for bad in BAD_TRANSLATION_SUBSTRINGS)


def must_replace(src: str, old: str, new: str, label: str) -> str:
    count = src.count(old)
    if count != 1:
        raise RuntimeError(f"[build_runtime_template] 锚点 '{label}' 匹配次数={count} (期望=1)")
    return src.replace(old, new, 1)


def remove_block(src: str, start_marker: str, end_marker: str, include_end: bool, label: str) -> str:
    s_idx = src.find(start_marker)
    if s_idx == -1:
        raise RuntimeError(f"[build_runtime_template] 找不到起始标记 '{label}': {start_marker[:60]!r}")
    e_idx = src.find(end_marker, s_idx + len(start_marker))
    if e_idx == -1:
        raise RuntimeError(f"[build_runtime_template] 找不到结束标记 '{label}': {end_marker[:60]!r}")
    if include_end:
        e_idx += len(end_marker)
    return src[:s_idx] + src[e_idx:]


def extract_block(src: str, start_marker: str, end_marker: str, include_end: bool, label: str) -> str:
    s_idx = src.find(start_marker)
    if s_idx == -1:
        raise RuntimeError(f"[extract_block] 找不到起始标记 '{label}': {start_marker[:60]!r}")
    e_idx = src.find(end_marker, s_idx + len(start_marker))
    if e_idx == -1:
        raise RuntimeError(f"[extract_block] 找不到结束标记 '{label}': {end_marker[:60]!r}")
    if include_end:
        e_idx += len(end_marker)
    return src[s_idx:e_idx]


def copy_full_theme_css() -> int:
    src_css = os.path.join(UPSTREAM_DIR, "theme.css")
    dst_css = os.path.join(ASSETS_DIR, "theme.css")
    with open(src_css, "r", encoding="utf-8") as f:
        css_text = f.read()

    for marker in (
        "/* __AG_THEME_RULES_START__ */",
        "/* __AG_WIDGETS_CSS_START__ */",
        "/* __AG_TOKEN_ANALYTICS_CSS_START__ */",
        "/* __AG_CONTEXT_MENU_CSS_START__ */",
    ):
        assert marker in css_text, f"upstream theme.css 缺少 {marker}"

    old_tray_css = r""":is(#antigravity\.agentSidePanelInputBox, [id="antigravity.agentSidePanelInputBox"], .surface-composer) > div:not(.surface-composer-card):not([aria-hidden="true"]):not(.voice-glow-ring):not(:empty):not([hidden]) ~ .surface-composer-card {
  border-top-left-radius: 0 !important;
  border-top-right-radius: 0 !important;
}

/* 当普通对话存在展开的非空顶部附加栏（如排队消息或引用块）时，仅作底部分隔线而不产生外围套框（兼容 voice-glow-ring 挂载为首子节点） */
:is(#antigravity\.agentSidePanelInputBox, [id="antigravity.agentSidePanelInputBox"], .surface-composer) > div:nth-child(1 of div:not(.surface-composer-card):not([aria-hidden="true"]):not(.voice-glow-ring):not(:empty):not([hidden])) {
  background-color: var(--ag-composer-tray-bg, #EAE4D8) !important;
  border-bottom: 1px solid var(--ag-composer-tray-divider, rgba(154, 71, 50, 0.15)) !important;
  border-radius: calc(var(--nux-composer-frame-radius, 21px) - var(--ag-composer-bw, 2px)) calc(var(--nux-composer-frame-radius, 21px) - var(--ag-composer-bw, 2px)) 0 0 !important;
}

/* 新建对话主界面（项目/环境/分支选择顶栏）：保留上部托盘深色底，仅消除中间 1px 水平分界线（依托 runtime.js 维护的 data-ag-page-type="home"，彻底避免全局 :nth-child():has() 桶拖慢虚拟滚动） */
html[data-ag-page-type="home"] :is(#antigravity\.agentSidePanelInputBox, [id="antigravity.agentSidePanelInputBox"], .surface-composer) > div:nth-child(1 of div:not(.surface-composer-card):not([aria-hidden="true"]):not(.voice-glow-ring):not(:empty):not([hidden])) {
  border-bottom: 0 solid transparent !important;
}"""

    new_tray_css = r"""/* 仅当 runtime 实测存在可见流内顶部托盘（height >= 8px，排除折叠态/空壳/悬浮定位节点）时才抹平内卡片顶圆角并绘制托盘底色与分隔线，避免最大化侧边栏悬浮输入框展开态顶角溢出破框 */
.agy-floating-composer-pill[data-has-status="true"] > .surface-composer-card {
  border-radius: calc(18px - var(--ag-composer-bw, 2px)) !important;
}

:is(#antigravity\.agentSidePanelInputBox, [id="antigravity.agentSidePanelInputBox"], .surface-composer)[data-ag-has-tray="1"] > .surface-composer-card {
  border-top-left-radius: 0 !important;
  border-top-right-radius: 0 !important;
}

:is(#antigravity\.agentSidePanelInputBox, [id="antigravity.agentSidePanelInputBox"], .surface-composer) > div[data-ag-composer-tray="1"] {
  background-color: var(--ag-composer-tray-bg, #EAE4D8) !important;
  border-bottom: 1px solid var(--ag-composer-tray-divider, rgba(154, 71, 50, 0.15)) !important;
  border-radius: calc(var(--nux-composer-frame-radius, 21px) - var(--ag-composer-bw, 2px)) calc(var(--nux-composer-frame-radius, 21px) - var(--ag-composer-bw, 2px)) 0 0 !important;
}

/* 新建对话主界面（项目/环境/分支选择顶栏）：保留上部托盘深色底，仅消除中间 1px 水平分界线 */
html[data-ag-page-type="home"] :is(#antigravity\.agentSidePanelInputBox, [id="antigravity.agentSidePanelInputBox"], .surface-composer) > div[data-ag-composer-tray="1"] {
  border-bottom: 0 solid transparent !important;
}"""
    css_text = must_replace(css_text, old_tray_css, new_tray_css, "composer-visible-tray-css")

    v10_font_picker_css = """
/* __AG_V10_FONT_PICKER_CSS_START__ */
.ag-font-section-header {
  border-top: 1px solid color-mix(in srgb, var(--foreground, #1f2328) 9%, transparent);
  margin-top: 2px;
  padding-top: 10px !important;
}
.ag-font-section-title {
  font-size: 12.5px;
  font-weight: 600;
  color: var(--foreground, #1f2328);
}
.ag-font-section-sub {
  font-size: 11px;
  color: var(--muted-foreground, #6e7781);
}
.ag-font-reset-btn {
  height: 24px;
  padding: 0 9px;
  border-radius: 6px;
  font-size: 11px;
  font-weight: 500;
  cursor: pointer;
  border: 1px solid color-mix(in srgb, var(--foreground, #1f2328) 14%, transparent);
  background: color-mix(in srgb, var(--foreground, #1f2328) 4%, transparent);
  color: var(--foreground, #1f2328);
  transition: background-color 120ms ease, border-color 120ms ease, opacity 120ms ease;
}
.ag-font-reset-btn:hover:not(:disabled) {
  background: color-mix(in srgb, var(--foreground, #1f2328) 10%, transparent);
}
.ag-font-reset-btn:disabled {
  opacity: 0.42;
  cursor: default;
}
.ag-font-row-label {
  font-size: 13px;
  color: var(--foreground, #1f2328);
}
.ag-font-select {
  color-scheme: light;
  min-width: 184px;
  max-width: 230px;
  height: 28px;
  padding: 0 8px;
  border-radius: 7px;
  font-size: 12px;
  line-height: 28px;
  color: var(--foreground, #1f2328);
  background-color: var(--background, #ffffff);
  border: 1px solid color-mix(in srgb, var(--foreground, #1f2328) 16%, transparent);
  outline: none;
  cursor: pointer;
}
.ag-font-select:hover {
  border-color: color-mix(in srgb, var(--foreground, #1f2328) 30%, transparent);
}
.ag-font-select:focus-visible {
  border-color: var(--primary, #0969da);
  box-shadow: 0 0 0 2px color-mix(in srgb, var(--primary, #0969da) 20%, transparent);
}
.ag-font-size-group {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  padding: 2px;
  border-radius: 7px;
  background: color-mix(in srgb, var(--foreground, #1f2328) 6%, transparent);
  border: 1px solid color-mix(in srgb, var(--foreground, #1f2328) 10%, transparent);
}
.ag-font-size-btn {
  min-width: 30px;
  height: 22px;
  padding: 0 7px;
  border-radius: 5px;
  font-size: 11.5px;
  font-weight: 500;
  border: none;
  background: transparent;
  color: var(--muted-foreground, #6e7781);
  cursor: pointer;
  transition: background-color 120ms ease, color 120ms ease, box-shadow 120ms ease;
}
.ag-font-size-btn:hover {
  color: var(--foreground, #1f2328);
}
.ag-font-size-btn[data-active="true"] {
  background: var(--background, #ffffff);
  color: var(--foreground, #1f2328);
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.1);
}
:is(html[data-ag-theme-mode="dark"] body, body.dark) .ag-font-section-header {
  border-top-color: rgba(255, 255, 255, 0.1);
}
:is(html[data-ag-theme-mode="dark"] body, body.dark) .ag-font-select {
  color-scheme: dark;
  color: var(--foreground, #e6edf3);
  background-color: var(--card, #1e2127);
  border-color: rgba(255, 255, 255, 0.16);
}
:is(html[data-ag-theme-mode="dark"] body, body.dark) .ag-font-select option,
:is(html[data-ag-theme-mode="dark"] body, body.dark) .ag-font-select optgroup {
  background-color: var(--card, #1e2127);
  color: var(--foreground, #e6edf3);
}
:is(html[data-ag-theme-mode="dark"] body, body.dark) .ag-font-reset-btn {
  color: var(--foreground, #e6edf3);
  background: rgba(255, 255, 255, 0.06);
  border-color: rgba(255, 255, 255, 0.15);
}
:is(html[data-ag-theme-mode="dark"] body, body.dark) .ag-font-size-group {
  background: rgba(255, 255, 255, 0.06);
  border-color: rgba(255, 255, 255, 0.1);
}
:is(html[data-ag-theme-mode="dark"] body, body.dark) .ag-font-size-btn[data-active="true"] {
  background: rgba(255, 255, 255, 0.14);
  color: #ffffff;
}
:root,
html[data-ag-preset="native"] {
  --ag-upd-accent: #2563EB;
  --ag-upd-fg: #1D4ED8;
  --ag-upd-bg: rgba(37, 99, 235, 0.11);
  --ag-upd-border: rgba(37, 99, 235, 0.28);
  --ag-upd-btn-fg: #FFFFFF;
}
html[data-ag-theme-mode="dark"],
html[data-ag-theme-mode="dark"][data-ag-preset="native"],
body.dark {
  --ag-upd-accent: #60A5FA;
  --ag-upd-fg: #93C5FD;
  --ag-upd-bg: rgba(96, 165, 250, 0.14);
  --ag-upd-border: rgba(96, 165, 250, 0.30);
  --ag-upd-btn-fg: #0F172A;
}
html:not([data-ag-theme-mode="dark"])[data-ag-preset="morandi"],
html:not([data-ag-theme-mode="dark"])[data-ag-preset="high-contrast"] {
  --ag-upd-accent: #C86D51;
  --ag-upd-fg: #B0593E;
  --ag-upd-bg: rgba(200, 109, 81, 0.13);
  --ag-upd-border: rgba(200, 109, 81, 0.34);
  --ag-upd-btn-fg: #FAF8F3;
}
html:not([data-ag-theme-mode="dark"])[data-ag-preset="absolutely"] {
  --ag-upd-accent: #D97757;
  --ag-upd-fg: #C25A39;
  --ag-upd-bg: rgba(217, 119, 87, 0.13);
  --ag-upd-border: rgba(217, 119, 87, 0.35);
  --ag-upd-btn-fg: #FFFFFF;
}
html[data-ag-theme-mode="dark"]:not([data-ag-preset="native"]) {
  --ag-upd-accent: #76A7B5;
  --ag-upd-fg: #A8D0DC;
  --ag-upd-bg: rgba(110, 154, 166, 0.17);
  --ag-upd-border: rgba(134, 184, 198, 0.34);
  --ag-upd-btn-fg: #F5F8F9;
}
html[data-ag-theme-mode="dark"]:not([data-ag-preset="native"])[data-ag-dark-preset="claude-warm"] {
  --ag-upd-accent: #E28566;
  --ag-upd-fg: #F1AA92;
  --ag-upd-bg: rgba(217, 119, 87, 0.16);
  --ag-upd-border: rgba(217, 119, 87, 0.36);
  --ag-upd-btn-fg: #FFFBF2;
}
[data-ag-patch-update-row="1"][data-has-update="true"] {
  border-left: 2.5px solid var(--ag-upd-accent, #2563EB);
  background: var(--ag-upd-bg, rgba(37, 99, 235, 0.08)) !important;
  border-radius: 8px;
}
.ag-upd-inline-pill {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 1px 7px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 600;
  color: var(--ag-upd-fg, #1D4ED8);
  background: var(--ag-upd-bg, rgba(37, 99, 235, 0.11));
  border: 1px solid var(--ag-upd-border, rgba(37, 99, 235, 0.28));
}
[data-ag-patch-update-btn="1"][data-active="true"] {
  background: var(--ag-upd-accent, #2563EB);
  color: var(--ag-upd-btn-fg, #FFFFFF);
  border-color: transparent;
}
[data-ag-patch-update-btn="1"][data-active="true"]:hover:not(:disabled) {
  filter: brightness(1.07);
  background: var(--ag-upd-accent, #2563EB);
}
/* __AG_V10_FONT_PICKER_CSS_END__ */
"""
    css_text = css_text.rstrip() + "\n" + v10_font_picker_css.lstrip()

    v15_enhance_css = """
/* __AG_V15_ENHANCE_CSS_START__ */
#ag-token-analytics-panel .ag-ta-cost-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 12px 14px;
}
#ag-token-analytics-panel .ag-ta-cost-left {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 200px;
}
#ag-token-analytics-panel .ag-ta-cost-head {
  display: flex;
  align-items: center;
  gap: 8px;
}
#ag-token-analytics-panel .ag-ta-cost-main {
  display: flex;
  align-items: baseline;
  gap: 10px;
  flex-wrap: wrap;
}
#ag-token-analytics-panel .ag-ta-cost-primary {
  font-size: 20px;
  font-weight: 700;
  color: var(--ag-ta-fg);
}
#ag-token-analytics-panel .ag-ta-cost-sec {
  font-size: 12.5px;
  color: var(--ag-ta-muted);
}
#ag-token-analytics-panel .ag-ta-cost-right {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 6px;
  flex: 1 1 280px;
}
#ag-token-analytics-panel .ag-ta-cost-pills {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 6px;
}
#ag-token-analytics-panel .ag-ta-cost-pill {
  padding: 2px 8px;
  border-radius: 999px;
  font-size: 11.5px;
  border: 1px solid var(--ag-ta-border);
  background: var(--ag-ta-hover);
  color: var(--ag-ta-fg);
}
#ag-token-analytics-panel .ag-ta-cost-saved {
  padding: 2px 8px;
  border-radius: 999px;
  font-size: 11.5px;
  font-weight: 600;
  border: 1px solid color-mix(in srgb, var(--ag-ta-success) 40%, transparent);
  background: color-mix(in srgb, var(--ag-ta-success) 13%, transparent);
  color: var(--ag-ta-success);
}
#ag-token-analytics-panel .ag-ta-cost-note {
  font-size: 11px;
  color: var(--ag-ta-muted);
  text-align: right;
}
#ag-token-analytics-panel .ag-ta-row-cost {
  color: var(--ag-ta-primary);
  font-weight: 500;
}
.ag-np-ghost {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin: 4px 10px 2px;
  padding: 5px 10px;
  border-radius: 8px;
  border: 1px dashed color-mix(in srgb, var(--foreground, #1f2328) 24%, transparent);
  background: color-mix(in srgb, var(--foreground, #1f2328) 4%, transparent);
  color: color-mix(in srgb, var(--foreground, #1f2328) 78%, transparent);
  font-size: 12px;
  line-height: 1.4;
  user-select: none;
}
.ag-np-ghost[hidden] {
  display: none !important;
}
.ag-np-badge {
  flex: 0 0 auto;
  padding: 1px 6px;
  border-radius: 999px;
  font-size: 10.5px;
  font-weight: 600;
  border: 1px solid color-mix(in srgb, var(--foreground, #1f2328) 18%, transparent);
  background: color-mix(in srgb, var(--foreground, #1f2328) 7%, transparent);
}
.ag-np-text {
  flex: 1 1 auto;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-style: italic;
}
.ag-np-actions {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  flex: 0 0 auto;
}
.ag-np-btn,
.ag-np-dismiss {
  border-radius: 5px;
  border: 1px solid color-mix(in srgb, var(--foreground, #1f2328) 18%, transparent);
  background: color-mix(in srgb, var(--foreground, #1f2328) 6%, transparent);
  color: inherit;
  font-size: 11px;
  line-height: 1.3;
  padding: 2px 7px;
  cursor: pointer;
}
.ag-np-btn:hover,
.ag-np-dismiss:hover {
  background: color-mix(in srgb, var(--primary, #0969da) 16%, transparent);
  border-color: color-mix(in srgb, var(--primary, #0969da) 45%, transparent);
}
:is(html[data-ag-theme-mode="dark"] body, body.dark) .ag-np-ghost {
  border-color: rgba(255, 255, 255, 0.22);
  background: rgba(255, 255, 255, 0.05);
  color: rgba(230, 237, 243, 0.86);
}
:is(html[data-ag-theme-mode="dark"] body, body.dark) .ag-np-btn,
:is(html[data-ag-theme-mode="dark"] body, body.dark) .ag-np-dismiss,
:is(html[data-ag-theme-mode="dark"] body, body.dark) .ag-np-badge {
  border-color: rgba(255, 255, 255, 0.18);
  background: rgba(255, 255, 255, 0.08);
}
html[data-ag-ctx-ring-enhance="1"] :is(#ag-live-metrics-pill, .ag-live-metrics-pill) {
  cursor: default !important;
}
html[data-ag-ctx-ring-enhance="1"] :is(#ag-live-metrics-pill, .ag-live-metrics-pill) .ag-ctx-ring {
  display: none !important;
}
html[data-ag-ctx-ring-enhance="1"] :is(#ag-live-metrics-pill, .ag-live-metrics-pill) .ag-ring-after {
  margin-left: 0 !important;
}

/* 统一实时指标为顶部原生极简中性灰阶（仅保留极限警示红） */
:is(html, html[data-ag-theme-mode="dark"] body, body.dark, html[data-ag-dark-preset="claude-warm"]:not([data-ag-preset="native"])[data-ag-theme-mode="dark"] body, html[data-ag-dark-preset="claude-warm"]:not([data-ag-preset="native"]) body.dark) :is(#ag-live-metrics-tooltip, #ag-ctx-ring-metrics) .ag-tt-cache-tag:is(.ag-cache-good, .ag-cache-fair, .ag-cache-low) {
  background-color: color-mix(in srgb, var(--foreground, #1f2328) 6%, transparent) !important;
  border-color: color-mix(in srgb, var(--foreground, #1f2328) 14%, transparent) !important;
  color: var(--foreground, #0A0A0A) !important;
  font-weight: 500 !important;
}
:is(html, html[data-ag-theme-mode="dark"] body, body.dark, html[data-ag-dark-preset="claude-warm"]:not([data-ag-preset="native"])[data-ag-theme-mode="dark"] body, html[data-ag-dark-preset="claude-warm"]:not([data-ag-preset="native"]) body.dark) :is(#ag-live-metrics-tooltip, #ag-ctx-ring-metrics) :is(.ag-tt-num-good, .ag-tt-num-fair, .ag-tt-num-low) {
  color: var(--foreground, #0A0A0A) !important;
  font-weight: 500 !important;
}
:is(html, html[data-ag-theme-mode="dark"] body, body.dark, html[data-ag-dark-preset="claude-warm"]:not([data-ag-preset="native"])[data-ag-theme-mode="dark"] body, html[data-ag-dark-preset="claude-warm"]:not([data-ag-preset="native"]) body.dark) :is(#ag-live-metrics-tooltip, #ag-ctx-ring-metrics) :is(.ag-tt-think-lbl, .ag-tt-resp-lbl) {
  color: var(--muted-foreground, #57534E) !important;
}
:is(html, html[data-ag-theme-mode="dark"] body, body.dark, html[data-ag-dark-preset="claude-warm"]:not([data-ag-preset="native"])[data-ag-theme-mode="dark"] body, html[data-ag-dark-preset="claude-warm"]:not([data-ag-preset="native"]) body.dark) :is(#ag-live-metrics-tooltip, #ag-ctx-ring-metrics) .ag-tt-split-track {
  background-color: color-mix(in srgb, var(--foreground, #1f2328) 10%, transparent) !important;
}
:is(html, html[data-ag-theme-mode="dark"] body, body.dark, html[data-ag-dark-preset="claude-warm"]:not([data-ag-preset="native"])[data-ag-theme-mode="dark"] body, html[data-ag-dark-preset="claude-warm"]:not([data-ag-preset="native"]) body.dark) :is(#ag-live-metrics-tooltip, #ag-ctx-ring-metrics) .ag-tt-split-think {
  background-color: color-mix(in srgb, var(--foreground, #1f2328) 65%, transparent) !important;
}
:is(html, html[data-ag-theme-mode="dark"] body, body.dark, html[data-ag-dark-preset="claude-warm"]:not([data-ag-preset="native"])[data-ag-theme-mode="dark"] body, html[data-ag-dark-preset="claude-warm"]:not([data-ag-preset="native"]) body.dark) :is(#ag-live-metrics-tooltip, #ag-ctx-ring-metrics) .ag-tt-split-resp {
  background-color: color-mix(in srgb, var(--foreground, #1f2328) 30%, transparent) !important;
}
:is(html, html[data-ag-theme-mode="dark"] body, body.dark, html[data-ag-dark-preset="claude-warm"]:not([data-ag-preset="native"])[data-ag-theme-mode="dark"] body, html[data-ag-dark-preset="claude-warm"]:not([data-ag-preset="native"]) body.dark) :is(#ag-live-metrics-tooltip, #ag-ctx-ring-metrics) .ag-tt-ctx-bar {
  background-color: color-mix(in srgb, var(--foreground, #1f2328) 10%, transparent) !important;
  border-color: transparent !important;
}
:is(html, html[data-ag-theme-mode="dark"] body, body.dark, html[data-ag-dark-preset="claude-warm"]:not([data-ag-preset="native"])[data-ag-theme-mode="dark"] body, html[data-ag-dark-preset="claude-warm"]:not([data-ag-preset="native"]) body.dark) :is(#ag-live-metrics-tooltip, #ag-ctx-ring-metrics) .ag-tt-ctx-fill:not(.ag-ctx-crit) {
  background: color-mix(in srgb, var(--foreground, #1f2328) 60%, transparent) !important;
}

/* 圆环收敛弹窗专用排版对齐（复刻顶部「上下文窗口」字体、留白与灰阶双段条） */
#ag-ctx-ring-converged-box #ag-ctx-ring-metrics {
  font-family: var(--font-sans, -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif) !important;
  font-variant-numeric: tabular-nums !important;
  font-size: 12px !important;
  line-height: 1.6 !important;
}
#ag-ctx-ring-converged-box #ag-ctx-ring-metrics .ag-tt-hdr {
  font-size: 12.5px !important;
  font-weight: 500 !important;
  color: var(--foreground, #0A0A0A) !important;
  border-bottom: none !important;
  padding-bottom: 0 !important;
  margin-bottom: 8px !important;
}
#ag-ctx-ring-converged-box #ag-ctx-ring-metrics .ag-tt-hdr-meta {
  font-size: 11.5px !important;
  font-weight: 400 !important;
  color: var(--muted-foreground, #57534E) !important;
}
#ag-ctx-ring-converged-box #ag-ctx-ring-metrics .ag-tt-row {
  font-size: 12px !important;
  font-weight: 400 !important;
  line-height: 1.6 !important;
  padding: 1.5px 0;
}
#ag-ctx-ring-converged-box #ag-ctx-ring-metrics .ag-tt-lbl {
  color: var(--muted-foreground, #57534E) !important;
  font-weight: 400 !important;
}
#ag-ctx-ring-converged-box #ag-ctx-ring-metrics .ag-tt-val {
  color: var(--foreground, #0A0A0A) !important;
  font-weight: 450 !important;
}
#ag-ctx-ring-converged-box #ag-ctx-ring-metrics .ag-tt-muted-note,
#ag-ctx-ring-converged-box #ag-ctx-ring-metrics .ag-tt-sep {
  color: var(--muted-foreground, #57534E) !important;
  font-weight: 400 !important;
}
#ag-ctx-ring-converged-box #ag-ctx-ring-metrics .ag-tt-crit-txt {
  color: #B91C1C !important;
  font-weight: 500 !important;
}
:is(html[data-ag-theme-mode="dark"] body, body.dark) #ag-ctx-ring-converged-box #ag-ctx-ring-metrics .ag-tt-crit-txt {
  color: #F87171 !important;
}
#ag-ctx-ring-converged-box #ag-ctx-ring-metrics .ag-tt-ring-split-block {
  margin-top: 4px;
  display: flex;
  flex-direction: column;
  gap: 5px;
}
#ag-ctx-ring-converged-box #ag-ctx-ring-metrics .ag-tt-ring-split-track {
  display: flex;
  width: 100%;
  height: 6px;
  border-radius: 999px;
  overflow: hidden;
  background-color: color-mix(in srgb, var(--foreground, #1f2328) 10%, transparent);
}
#ag-ctx-ring-converged-box #ag-ctx-ring-metrics .ag-tt-ring-split-think {
  height: 100%;
  background-color: color-mix(in srgb, var(--foreground, #1f2328) 65%, transparent);
}
#ag-ctx-ring-converged-box #ag-ctx-ring-metrics .ag-tt-ring-split-resp {
  height: 100%;
  background-color: color-mix(in srgb, var(--foreground, #1f2328) 30%, transparent);
}
/* __AG_V15_ENHANCE_CSS_END__ */
"""
    assert "#ag-live-metrics-tooltip .ag-tt-" in css_text, "upstream theme.css 缺少 .ag-tt- 样式规则"
    css_text = css_text.replace(
        "#ag-live-metrics-tooltip .ag-tt-",
        ":is(#ag-live-metrics-tooltip, #ag-ctx-ring-metrics) .ag-tt-",
    )
    css_text = css_text.rstrip() + "\n" + v15_enhance_css.lstrip()

    qb_css_path = os.path.join(UPSTREAM_GHANG_DIR, "quota-bar.css")
    assert os.path.exists(qb_css_path), f"upstream_ghang 缺少 {qb_css_path}"
    with open(qb_css_path, "r", encoding="utf-8") as f:
        qb_raw_css = f.read().strip()
    bundled_qb_css = (
        "/* __AG_BUNDLED_QUOTA_BAR_CSS_START__ */\n"
        + qb_raw_css
        + "\n/* __AG_BUNDLED_QUOTA_BAR_CSS_END__ */\n"
    )
    bundled_qb_css = antigravity_patcher.harden_quota_bar_css(bundled_qb_css)
    css_text = css_text.rstrip() + "\n" + bundled_qb_css

    with open(dst_css, "w", encoding="utf-8") as f:
        f.write(css_text)
    return len(css_text)


def build_backend_module() -> int:
    """从上游 daemon.mjs 提取零 CDP 只读 SQLite 指标 / Token 统计 / 外置编辑器 / patch_user 热更新逻辑，构建 CommonJS 主进程模块 assets/patch_backend.js。"""
    src_path = os.path.join(UPSTREAM_DIR, "daemon.mjs")
    dst_path = os.path.join(ASSETS_DIR, "patch_backend.js")
    if not os.path.exists(src_path):
        raise FileNotFoundError(f"缺少上游 daemon.mjs: {src_path}")

    with open(src_path, "r", encoding="utf-8") as f:
        dm = f.read()

    helpers_slice = extract_block(
        dm,
        "function readJsonSafe(",
        "const wslDirsCache = new Map();",
        include_end=False,
        label="daemon-helpers",
    )
    caches_slice = extract_block(
        dm,
        "function setMetricsCache(",
        "const HOST_CONFIG_PATH =",
        include_end=False,
        label="daemon-caches-and-activeConfig",
    )
    caches_slice = must_replace(
        caches_slice,
        """function normalizeOverrideDict(rawObj) {
  if (!rawObj || typeof rawObj !== 'object') return {};
  const source = rawObj.exact && typeof rawObj.exact === 'object' ? rawObj.exact : rawObj;
  const clean = {};
  for (const [k, v] of Object.entries(source)) {
    if (k.startsWith('_')) continue;
    if (typeof v === 'string') {
      clean[k] = v;
    }
  }
  return clean;
}""",
        """function normalizeOverrideDict(rawObj) {
  if (!rawObj || typeof rawObj !== 'object') return {};
  const source = rawObj.exact && typeof rawObj.exact === 'object' ? rawObj.exact : rawObj;
  const clean = {};
  if (Array.isArray(rawObj._exemptPopups)) {
    const popups = rawObj._exemptPopups.filter((x) => typeof x === 'string' && x.trim());
    if (popups.length > 0) clean._exemptPopups = popups;
  }
  if (Array.isArray(rawObj._exemptRegexes)) {
    const regexes = rawObj._exemptRegexes.filter((x) => typeof x === 'string' && x.trim());
    if (regexes.length > 0) clean._exemptRegexes = regexes;
  }
  for (const [k, v] of Object.entries(source)) {
    if (k.startsWith('_')) continue;
    if (typeof v === 'string') {
      clean[k] = v;
    }
  }
  return clean;
}""",
        "normalizeOverrideDict-preserve-exempt",
    )
    editors_slice = extract_block(
        dm,
        "const BROWSER_PREVIEW_EXT_WHITELIST_RE =",
        "function readHostThemeMode()",
        include_end=False,
        label="daemon-external-editors",
    )
    metrics_and_ta_slice = extract_block(
        dm,
        "// ============================================================================\n// 4. SQLite + Protobuf 实时会话指标解析器",
        "// ============================================================================\n// 5. CDP 目标发现、WebSocket 会话挂载与热更新推送",
        include_end=False,
        label="daemon-section-4-and-4.5",
    )
    metrics_and_ta_slice = must_replace(
        metrics_and_ta_slice,
        "    let inlineHtml = '';\n    let tooltipHtml = '';",
        "    let inlineHtml = '';\n    let tooltipHtml = '';\n    let ringTooltipHtml = '';",
        "daemon-ring-tooltip-decl",
    )
    metrics_and_ta_slice = must_replace(
        metrics_and_ta_slice,
        """            subRowHtml,
            outputRowHtml,
            zhWarnRowHtml
          ].join('');
    } else {""",
        """            subRowHtml,
            outputRowHtml,
            zhWarnRowHtml
          ].join('');
      ringTooltipHtml = tooltipHtml;
    } else {""",
        "daemon-ring-tooltip-full-fallback",
    )
    metrics_and_ta_slice = must_replace(
        metrics_and_ta_slice,
        """            `<div class="ag-tt-row ag-tt-row-merged"><span class="ag-tt-bar-group"><span class="ag-tt-ctx-bar"><span class="ag-tt-ctx-fill ${ctxClass}" style="width:${clampedPct}%"></span></span><span class="ag-tt-bar-lbl ag-tt-num-${ctxVolTier}">${fmtTok(last.ctx)}/${limitStr} (${ctxPct}%)</span></span><span class="ag-tt-nowrap"><span class="ag-tt-lbl">全轮次平均缓存 </span><span class="ag-tt-val ag-tt-num-${sessionCacheTier}">${sessionCacheRate}%</span></span></div>`,
            zhWarnRowHtml
          ].join('');
    }

    const uncBackoffActive = Boolean(
      childSnap?.uncBackoffActive || (uncParent && Date.now() < wslUncBackoffUntil)
    );
    const payload = {
      cascadeId,
      hasData: true,
      dbFound: true,
      sig: compositeSig,
      isDraining,
      partialStale,
      uncBackoffActive,
      inlineHtml,
      tooltipHtml
    };""",
        """            `<div class="ag-tt-row ag-tt-row-merged"><span class="ag-tt-bar-group"><span class="ag-tt-ctx-bar"><span class="ag-tt-ctx-fill ${ctxClass}" style="width:${clampedPct}%"></span></span><span class="ag-tt-bar-lbl ag-tt-num-${ctxVolTier}">${fmtTok(last.ctx)}/${limitStr} (${ctxPct}%)</span></span><span class="ag-tt-nowrap"><span class="ag-tt-lbl">全轮次平均缓存 </span><span class="ag-tt-val ag-tt-num-${sessionCacheTier}">${sessionCacheRate}%</span></span></div>`,
            zhWarnRowHtml
          ].join('');

      const ringSplitRowEn = effectiveThinkUnreported
        ? `<div class="ag-tt-row"><span class="ag-tt-lbl">Output</span><span class="ag-tt-val">${fmtTok(effectiveTurnOut)} <span class="ag-tt-muted-note">(Think+Resp merged)</span></span></div>`
        : `<div class="ag-tt-ring-split-block"><div class="ag-tt-row"><span class="ag-tt-lbl">Output Split</span><span class="ag-tt-val ag-tt-muted-note">Think ${thinkRatioPct}% · Resp ${respRatioPct}%</span></div><div class="ag-tt-ring-split-track"><span class="ag-tt-ring-split-think" style="width:${thinkRatioPct}%"></span><span class="ag-tt-ring-split-resp" style="width:${respRatioPct}%"></span></div></div>`;
      const ringSplitRowZh = effectiveThinkUnreported
        ? `<div class="ag-tt-row"><span class="ag-tt-lbl">本轮输出</span><span class="ag-tt-val">${fmtTok(effectiveTurnOut)} <span class="ag-tt-muted-note">(接口合并计入思考链)</span></span></div>`
        : `<div class="ag-tt-ring-split-block"><div class="ag-tt-row"><span class="ag-tt-lbl">输出比例</span><span class="ag-tt-val ag-tt-muted-note">思考链 ${thinkRatioPct}% · 正文/工具 ${respRatioPct}%</span></div><div class="ag-tt-ring-split-track"><span class="ag-tt-ring-split-think" style="width:${thinkRatioPct}%"></span><span class="ag-tt-ring-split-resp" style="width:${respRatioPct}%"></span></div></div>`;

      ringTooltipHtml = isEnMetrics
        ? [
            `<div class="ag-tt-hdr"><span>Turn & Session</span><span class="ag-tt-hdr-meta">${turnHdrLabelEn} (${effectiveTurnSteps} ${effectiveTurnSteps === 1 ? 'step' : 'steps'} / ${turnDurStr}) · ${valid.length} calls</span></div>`,
            `<div class="ag-tt-row"><span class="ag-tt-lbl">Throughput</span><span class="ag-tt-val">${useStream ? `Stream ${rawStreamTps.toFixed(1)} tok/s · ` : ''}E2E ${e2eTps.toFixed(1)} tok/s</span></div>`,
            `<div class="ag-tt-row"><span class="ag-tt-lbl">Latency</span><span class="ag-tt-val">${useStream ? `TTFT ${last.ttft.toFixed(2)}s · Stream ${last.stream.toFixed(2)}s · Total ${last.totDur.toFixed(2)}s` : `Wait ${last.ttft.toFixed(2)}s · Flush ${last.stream.toFixed(2)}s · Total ${last.totDur.toFixed(2)}s`}</span></div>`,
            `<div class="ag-tt-row"><span class="ag-tt-lbl">Net Input</span><span class="ag-tt-val">+${fmtTok(effectiveTurnIn)}</span></div>`,
            `<div class="ag-tt-row"><span class="ag-tt-lbl">Cache Hit</span><span class="ag-tt-val">Turn <span class="${lastCacheTier === 'bad' ? 'ag-tt-crit-txt' : ''}">${lastCacheRate}%</span><span class="ag-tt-sep"> · </span>Avg <span class="${sessionCacheTier === 'bad' ? 'ag-tt-crit-txt' : ''}">${sessionCacheRate}%</span></span></div>`,
            ringSplitRowEn
          ].join('')
        : [
            `<div class="ag-tt-hdr"><span>本轮与会话</span><span class="ag-tt-hdr-meta">${turnHdrLabelZh} (${effectiveTurnSteps}步 / ${turnDurStr}) · 总 ${valid.length} 次</span></div>`,
            `<div class="ag-tt-row"><span class="ag-tt-lbl">生成速度</span><span class="ag-tt-val">${useStream ? `流式 ${rawStreamTps.toFixed(1)} tok/s · ` : ''}端到端 ${e2eTps.toFixed(1)} tok/s</span></div>`,
            `<div class="ag-tt-row"><span class="ag-tt-lbl">响应耗时</span><span class="ag-tt-val">${useStream ? `TTFT ${last.ttft.toFixed(2)}s · 流式 ${last.stream.toFixed(2)}s · 总计 ${last.totDur.toFixed(2)}s` : `等待 ${last.ttft.toFixed(2)}s · 刷出 ${last.stream.toFixed(2)}s · 总计 ${last.totDur.toFixed(2)}s`}</span></div>`,
            `<div class="ag-tt-row"><span class="ag-tt-lbl">本轮净增</span><span class="ag-tt-val">+${fmtTok(effectiveTurnIn)}</span></div>`,
            `<div class="ag-tt-row"><span class="ag-tt-lbl">缓存命中</span><span class="ag-tt-val">本轮 <span class="${lastCacheTier === 'bad' ? 'ag-tt-crit-txt' : ''}">${lastCacheRate}%</span><span class="ag-tt-sep"> · </span>全轮均 <span class="${sessionCacheTier === 'bad' ? 'ag-tt-crit-txt' : ''}">${sessionCacheRate}%</span></span></div>`,
            ringSplitRowZh,
            zhWarnRowHtml
          ].join('');
    }

    const uncBackoffActive = Boolean(
      childSnap?.uncBackoffActive || (uncParent && Date.now() < wslUncBackoffUntil)
    );
    const payload = {
      cascadeId,
      hasData: true,
      dbFound: true,
      sig: compositeSig,
      isDraining,
      partialStale,
      uncBackoffActive,
      contextFraction: Math.max(0, Math.min(1, Number(ctxPct || 0) / 100)),
      inlineHtml,
      tooltipHtml,
      ringTooltipHtml
    };""",
        "daemon-ring-tooltip-layout-c",
    )
    cm_helpers_slice = extract_block(
        dm,
        "const CASCADE_UUID_RE = /^[0-9a-f]{8}",
        "const PRELOAD_CM_HOOK_REV =",
        include_end=False,
        label="daemon-cm-helpers",
    )

    backend_header = """'use strict';
/**
 * Antigravity __PATCH_DISPLAY__ 本地无 CDP 主进程后端引擎 (assets/patch_backend.js)
 * 运行于 Antigravity 自带 Electron 44.9.1 (Node 24.22.0 + 原生 node:sqlite) 主进程内部。
 * 零外部 Node 依赖、零 CDP 端口、零后台守护进程，随软件同生共灭。
 */

const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const crypto = require('node:crypto');
const http = require('node:http');
const https = require('node:https');
const { performance } = require('node:perf_hooks');
const { execFile, spawn, spawnSync } = require('node:child_process');
const { pathToFileURL, fileURLToPath } = require('node:url');

let DatabaseSync = null;
try {
  const sqliteMod = require('node:sqlite');
  if (sqliteMod && typeof sqliteMod.DatabaseSync === 'function') {
    DatabaseSync = sqliteMod.DatabaseSync;
  }
} catch (e) {
  DatabaseSync = null;
}

const GEMINI_DIR = path.join(os.homedir(), '.gemini', 'antigravity');
const USER_DIR = path.join(GEMINI_DIR, 'patch_user');
const CACHE_DIR = path.join(GEMINI_DIR, 'patch_cache');
const RUNTIME_DIR = path.join(GEMINI_DIR, 'patch_runtime');
const RUNTIME_PATCHER_PATH = path.join(RUNTIME_DIR, 'antigravity_patcher.py');
const AUTO_REPATCH_LOG_PATH = path.join(CACHE_DIR, 'auto-repatch.log');
const BASE_VERSION = '__PATCH_BUILD_ID__';
const SAFE_MODE = false;
const RUN_ONCE = false;
let daemonExiting = false;

let metricsConfigEpoch = 0;
const metricsCache = new Map();
const lastBestEffortPayloadCache = new Map();
const incrementalMetricsMap = new Map();
const tokenAnalyticsDbCache = new Map();
const tokenAnalyticsSummariesCache = new Map();
let lastTokenAnalyticsAccessMs = 0;
let tokenAnalyticsDiskLoaded = false;
let tokenAnalyticsPersistTimer = null;
let tokenAnalyticsWarmupTimer = null;
let tokenAnalyticsBgAbort = false;
let tokenAnalyticsFgAbortSeq = 0;
let inFlightBgWarmupPromise = null;
let tokenAnalyticsLastJsonCache = { dataRef: null, jsonStr: '' };
let inFlightTokenAnalyticsPromise = null;
let inFlightTokenAnalyticsKey = '';
const MAX_METRICS_CACHE_SIZE = 30;

const wslDirsCache = new Map();
let cachedRegWslDistros = { distros: [], probedAt: 0, promise: null };
let cachedRunningWslDistros = { ok: false, distros: new Set(), probedAt: 0, promise: null };
let wslUncBackoffUntil = 0;

function markUncSlowIfExceeded() {
  return false;
}
function ensureWin32WslProbesWarmAsync() {
  return Promise.resolve({ ok: true });
}
function resolveWin32WslConversationsDirs() {
  return [];
}
function resolveRunningWslDistros() {
  return cachedRunningWslDistros;
}
function resolveWslDistrosFromRegistry() {
  return [];
}
function sleepSync(ms) {
  const n = Number(ms) || 0;
  if (n <= 0) return;
  try {
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, n);
  } catch {}
}
function atomicWriteTextFileSync(tmpPath, targetPath, content) {
  fs.writeFileSync(tmpPath, content, 'utf8');
  fs.renameSync(tmpPath, targetPath);
}

const LOCAL_ENDPOINT = {
  channel: 'stable',
  portFile: path.join(os.homedir(), 'Library', 'Application Support', 'Antigravity', 'DevToolsActivePort'),
  geminiSubDir: '.gemini/antigravity',
  explicitConvDir: false,
  conversationsDir: path.join(GEMINI_DIR, 'conversations')
};
"""

    backend_footer = """
let uiLangOverride = null; // null | 'en' | 'target'
let lastBundleDigest = '';
let cachedCustomFonts = { sig: '', probedAt: 0, list: [] };

const BUILTIN_FONT_PREFIX_RE = /^(?:Anthropic|Sarasa|PingFang|Hiragino|Heiti|Songti|Kaiti|Menlo|Monaco|SF Mono|Google Sans)/i;

function readTtfFamilyName(filePath) {
  try {
    const st = fs.statSync(filePath, { throwIfNoEntry: false });
    if (!st || !st.isFile() || st.size < 64) return '';
    const readSize = Math.min(st.size, 262144);
    const fd = fs.openSync(filePath, 'r');
    const buf = Buffer.allocUnsafe(readSize);
    let bytesRead = 0;
    try {
      bytesRead = fs.readSync(fd, buf, 0, readSize, 0);
    } finally {
      fs.closeSync(fd);
    }
    if (bytesRead < 32) return '';

    let sfntOff = 0;
    const tag4 = buf.toString('ascii', 0, 4);
    if (tag4 === 'ttcf' && bytesRead >= 16) {
      const numFonts = buf.readUInt32BE(8);
      if (numFonts > 0) sfntOff = buf.readUInt32BE(12);
    }
    if (sfntOff + 12 > bytesRead) return '';
    const numTables = buf.readUInt16BE(sfntOff + 4);
    let nameOff = 0;
    let nameLen = 0;
    for (let i = 0; i < numTables; i++) {
      const rec = sfntOff + 12 + i * 16;
      if (rec + 16 > bytesRead) break;
      if (buf.toString('ascii', rec, rec + 4) === 'name') {
        nameOff = buf.readUInt32BE(rec + 8);
        nameLen = buf.readUInt32BE(rec + 12);
        break;
      }
    }
    if (!nameOff || nameOff + 6 > bytesRead) return '';
    const count = buf.readUInt16BE(nameOff + 2);
    const stringOff = buf.readUInt16BE(nameOff + 4);
    const storageBase = nameOff + stringOff;
    let pref16 = '';
    let pref1 = '';
    for (let i = 0; i < count; i++) {
      const rec = nameOff + 6 + i * 12;
      if (rec + 12 > bytesRead) break;
      const platformID = buf.readUInt16BE(rec);
      const nameID = buf.readUInt16BE(rec + 6);
      if (nameID !== 1 && nameID !== 16) continue;
      const strLen = buf.readUInt16BE(rec + 8);
      const strRel = buf.readUInt16BE(rec + 10);
      const absStart = storageBase + strRel;
      if (strLen <= 0 || absStart + strLen > bytesRead || (nameLen > 0 && strRel + strLen > nameLen + 64)) continue;
      let decoded = '';
      if (platformID === 3 || platformID === 0) {
        const slice = buf.subarray(absStart, absStart + strLen);
        const swapped = Buffer.allocUnsafe(slice.length - (slice.length % 2));
        for (let b = 0; b + 1 < slice.length; b += 2) {
          swapped[b] = slice[b + 1];
          swapped[b + 1] = slice[b];
        }
        decoded = swapped.toString('utf16le');
      } else if (platformID === 1) {
        decoded = buf.subarray(absStart, absStart + strLen).toString('utf8');
      }
      decoded = decoded.replace(/['"\\\\;\\r\\n{}\\u0000]/g, '').trim();
      if (!decoded) continue;
      if (nameID === 16) {
        pref16 = decoded;
        if (platformID === 3) break;
      } else if (!pref1 || platformID === 3) {
        pref1 = decoded;
      }
    }
    return pref16 || pref1;
  } catch {
    return '';
  }
}

function detectCustomUserFonts() {
  const dirs = [path.join(os.homedir(), 'Library', 'Fonts'), '/Library/Fonts'];
  const sig = dirs.map(getFileMtimeSig).join('|');
  const now = Date.now();
  if (cachedCustomFonts.sig === sig && now - cachedCustomFonts.probedAt < 60000) {
    return cachedCustomFonts.list;
  }
  const seen = new Set();
  const out = [];
  for (const dir of dirs) {
    let entries = [];
    try {
      if (!fs.existsSync(dir)) continue;
      entries = fs.readdirSync(dir);
    } catch {
      continue;
    }
    for (const fn of entries) {
      if (!/\.(?:ttf|otf|ttc)$/i.test(fn)) continue;
      if (BUILTIN_FONT_PREFIX_RE.test(fn)) continue;
      const full = path.join(dir, fn);
      let fam = readTtfFamilyName(full);
      if (!fam) {
        fam = fn.replace(/\.(?:ttf|otf|ttc)$/i, '').replace(/[-_](?:Regular|Bold|Medium|Light|SemiBold|Italic)$/i, '').replace(/['"\\\\;\\r\\n{}\\u0000]/g, '').trim();
      }
      if (!fam || BUILTIN_FONT_PREFIX_RE.test(fam)) continue;
      const low = fam.toLowerCase();
      if (seen.has(low)) continue;
      seen.add(low);
      out.push(fam);
      if (out.length >= 60) break;
    }
    if (out.length >= 60) break;
  }
  out.sort((a, b) => a.localeCompare(b));
  cachedCustomFonts = { sig, probedAt: now, list: out };
  return out;
}

function normalizeLightPresetLocal(rawVal) {
  const s = String(rawVal || '').trim().toLowerCase();
  if (s === 'morandi' || s === '莫兰迪' || s === '莫兰迪色') return 'morandi';
  if (s === 'absolutely' || s === 'claude-orange' || s === 'absolutely!' || s === 'absolutely！') return 'absolutely';
  if (s === 'claude-desktop-purewhite' || s === 'claude-desktop-official' || s === 'claudedesktop 净白') return 'claude-desktop-purewhite';
  if (s === 'vintage-deep' || s === 'absoulutely-chuanban' || s === '复古深色') return 'vintage-deep';
  return 'native';
}

function normalizeDarkPresetLocal(rawVal) {
  const s = String(rawVal || '').trim().toLowerCase();
  if (s === 'claude-warm' || s === 'warm-paper-night' || s === 'claude-night' || s === '暖炭') return 'claude-warm';
  return 'onyx';
}

function readUserBundle() {
  const userCfg = readJsonSafe(path.join(USER_DIR, 'config.json'), {});
  const enabled = userCfg.enabled !== false;
  const preset = normalizeLightPresetLocal(userCfg.preset || 'native');
  const darkPreset = normalizeDarkPresetLocal(userCfg.darkPreset || 'onyx');
  const rawLocale = String(userCfg.installedLocale || 'zh-CN').trim() || 'zh-CN';
  const installedLocale = rawLocale === 'none' || rawLocale === 'zh-CN' ? rawLocale : 'zh-CN';
  const rawCtxLimit = Number(userCfg.contextLimit);
  const contextLimit = Number.isFinite(rawCtxLimit) && rawCtxLimit > 0 ? rawCtxLimit : 256000;
  const rawCtxOverride = Number(userCfg.contextLimitOverride);
  const contextLimitOverride = Number.isFinite(rawCtxOverride) && rawCtxOverride > 0 ? rawCtxOverride : 0;
  const rawMetricsMode = String(userCfg.metricsMode || 'compact').trim().toLowerCase();
  const metricsMode = rawMetricsMode === 'full' || rawMetricsMode === 'legacy' ? 'full' : 'compact';

  const rawDefaultAmbient = String(userCfg.defaultAmbient || userCfg.ambientEffect || 'off').trim().toLowerCase();
  const defaultAmbient = (rawDefaultAmbient === 'snow' || rawDefaultAmbient === 'stardust' || rawDefaultAmbient === 'sakura' || rawDefaultAmbient === 'autumn')
    ? rawDefaultAmbient
    : 'off';

  const rawModules = Object.assign({}, userCfg.features || {}, userCfg.modules || {});
  if (typeof rawModules.metricsCapsule === 'boolean' && typeof rawModules.metrics !== 'boolean') {
    rawModules.metrics = rawModules.metricsCapsule;
  }
  const modules = Object.assign(
    {
      i18n: true,
      metrics: true,
      tokenAnalytics: true,
      composerWaxSeal: true,
      contextMenu: true,
      deadlockHealer: true,
      coldBootHealer: false,
      zoomShortcuts: true,
      cdpAutoRelaunch: false,
      googleFonts: false,
      customCss: true,
      customJs: true,
      quotaBar: true,
      nextPrompt: true,
      patchUpdateCheck: true
    },
    rawModules
  );
  // 强制保持安全约束：绝不在国内网络拉取外链字体，不使用 CDP 冷启动兜底重启
  modules.googleFonts = false;
  modules.coldBootHealer = false;
  modules.cdpAutoRelaunch = false;
  if (!DatabaseSync) {
    modules.metrics = false;
    modules.tokenAnalytics = false;
  }
  modules.metricsCapsule = modules.metrics;
  if (uiLangOverride === 'en') modules.i18n = false;
  else if (uiLangOverride === 'target') modules.i18n = true;

  if (
    activeConfig &&
    (contextLimit !== activeConfig.contextLimit ||
      contextLimitOverride !== activeConfig.contextLimitOverride ||
      metricsMode !== activeConfig.metricsMode ||
      modules.i18n !== activeConfig.modules?.i18n)
  ) {
    metricsCache.clear();
    lastBestEffortPayloadCache.clear();
    metricsConfigEpoch += 1;
  }

  const themeVars = userCfg.themeVars && typeof userCfg.themeVars === 'object' ? userCfg.themeVars : {};
  const darkThemeVars = userCfg.darkThemeVars && typeof userCfg.darkThemeVars === 'object' ? userCfg.darkThemeVars : {};
  const customEditors = Array.isArray(userCfg.installedEditors) ? userCfg.installedEditors : [];
  const customCss = modules.customCss !== false ? readTextSafe(path.join(USER_DIR, 'custom.css'), '') : '';
  const customJs = modules.customJs !== false ? readTextSafe(path.join(USER_DIR, 'custom.js'), '') : '';
  const customJsHash = customJs ? crypto.createHash('sha256').update(customJs).digest('hex').slice(0, 16) : '';
  const i18nOverride = installedLocale === 'none' ? {} : normalizeOverrideDict(readJsonSafe(path.join(USER_DIR, 'i18n.override.json'), {}));

  let installedEditors = [];
  try {
    installedEditors = getExternalEditorsBundleState().publicList || [];
  } catch {
    installedEditors = [];
  }
  const customFonts = detectCustomUserFonts();
  const nextPromptCfgRaw = userCfg.nextPrompt && typeof userCfg.nextPrompt === 'object' ? userCfg.nextPrompt : {};
  const npCfgResolved = resolveNextPromptConfig(nextPromptCfgRaw);
  const rehydrateEnabled = readRehydrateHookEnabled();

  activeConfig = {
    enabled,
    channel: 'stable',
    preset,
    darkPreset,
    installedLocale,
    metricsMode,
    contextLimit,
    contextLimitOverride,
    modules,
    themeVars,
    darkThemeVars,
    nextPrompt: nextPromptCfgRaw,
    endpoints: [LOCAL_ENDPOINT]
  };

  return {
    version: BASE_VERSION,
    enabled,
    preset,
    darkPreset,
    installedLocale,
    metricsMode,
    contextLimit,
    contextLimitOverride,
    modules,
    themeVars,
    darkThemeVars,
    customCss,
    customJs,
    customJsHash,
    i18nOverride,
    installedEditors,
    customFonts,
    rehydrateEnabled,
    defaultAmbient,
    nextPromptHasApiKey: Boolean(npCfgResolved.apiKey),
    nextPromptModel: npCfgResolved.model,
    config: {
      enabled,
      preset,
      darkPreset,
      installedLocale,
      metricsMode,
      contextLimit,
      contextLimitOverride,
      modules,
      themeVars,
      darkThemeVars,
      installedEditors: customEditors,
      rehydrateEnabled,
      defaultAmbient,
      nextPromptHasApiKey: Boolean(npCfgResolved.apiKey),
      nextPromptModel: npCfgResolved.model
    },
    sqliteAvailable: Boolean(DatabaseSync)
  };
}

const HOOKS_CONFIG_PATH = path.join(os.homedir(), '.gemini', 'config', 'hooks.json');
const REHYDRATE_HOOK_KEY = 'ag-post-compact-rehydrate';
const REHYDRATE_SCRIPT_PATH = path.join(USER_DIR, 'rehydrate_after_compact.py');

function readRehydrateHookEnabled() {
  try {
    if (!fs.existsSync(HOOKS_CONFIG_PATH)) return false;
    const raw = fs.readFileSync(HOOKS_CONFIG_PATH, 'utf8');
    if (!raw || !raw.trim()) return false;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return false;
    const entry = parsed[REHYDRATE_HOOK_KEY];
    return Boolean(entry && entry.enabled !== false);
  } catch {
    return false;
  }
}

function setRehydrateHookEnabled(enabled) {
  const nextEnabled = Boolean(enabled);
  try {
    const dir = path.dirname(HOOKS_CONFIG_PATH);
    fs.mkdirSync(dir, { recursive: true });
    let cfg = {};
    if (fs.existsSync(HOOKS_CONFIG_PATH)) {
      const raw = fs.readFileSync(HOOKS_CONFIG_PATH, 'utf8');
      if (raw && raw.trim()) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          cfg = parsed;
        }
      }
    }
    cfg[REHYDRATE_HOOK_KEY] = {
      enabled: nextEnabled,
      PreInvocation: [
        {
          type: 'command',
          command: `/usr/bin/python3 "${REHYDRATE_SCRIPT_PATH}"`,
          timeout: 10
        }
      ]
    };
    const tmpPath = `${HOOKS_CONFIG_PATH}.tmp.${process.pid}`;
    atomicWriteTextFileSync(tmpPath, HOOKS_CONFIG_PATH, JSON.stringify(cfg, null, 2) + '\\n');
    return { ok: true, enabled: nextEnabled };
  } catch (err) {
    return { ok: false, enabled: readRehydrateHookEnabled(), error: err?.message || String(err || 'hooks update failed') };
  }
}

const NP_ABSTENTION_RE = /^(?:no_suggestion|none|n\\/a|null|empty|skip|\\(none\\)|无建议|留空)$/i;
const NP_FILLER_RE = /^(?:继续|继续吧|请继续|好的|好|行|收到|谢谢|感谢|明白|ok|okay|continue|go ahead|proceed|thanks|thank you|looks good|sounds good|yes|no|done)\\s*[。.!！?？]*$/i;
const npPredictionCache = new Map();

function redactPredictionText(rawText) {
  if (typeof rawText !== 'string' || !rawText) return '';
  return rawText
    .replace(/Bearer\\s+[A-Za-z0-9._~+/=-]{12,}/gi, 'Bearer [REDACTED]')
    .replace(/\\b(?:ya29\\.[A-Za-z0-9_-]{16,}|AIza[A-Za-z0-9_-]{20,}|sk-[A-Za-z0-9_-]{12,}|gh[pousr]_[A-Za-z0-9]{12,}|github_pat_[A-Za-z0-9_]{12,}|AKIA[0-9A-Z]{16}|xox[baprs]-[A-Za-z0-9-]{10,}|1\\/\\/[A-Za-z0-9_-]{16,})\\b/g, '[REDACTED_SECRET]')
    .replace(/\\beyJ[A-Za-z0-9_-]{4,}\\.eyJ[A-Za-z0-9_-]{4,}\\.[A-Za-z0-9_-]{4,}\\b/g, '[REDACTED_JWT]')
    .replace(/\\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\\.[A-Za-z]{2,}\\b/g, '[REDACTED_EMAIL]')
    .replace(/\\r\\n/g, '\\n')
    .trim();
}

function parseTaskChecklistMd(markdown) {
  const completed = [];
  const inProgress = [];
  const pending = [];
  const lines = String(markdown || '').split(/\\r?\\n/);
  for (const line of lines) {
    const m = line.match(/^\\s*(?:[-*]|\\d+\\.)\\s*\\[([ xX/])\\]\\s*(.+)$/);
    if (!m) continue;
    const mark = m[1];
    const item = redactPredictionText(m[2].replace(/<!--.*?-->/g, '').trim());
    if (!item) continue;
    if (mark === 'x' || mark === 'X') completed.push(item);
    else if (mark === '/') inProgress.push(item);
    else pending.push(item);
  }
  return { completed, inProgress, pending };
}

function detectDominantLang(text) {
  const s = String(text || '');
  return /[\\u4e00-\\u9fa5]/.test(s) ? 'zh-CN' : 'en';
}

function sanitizeNextPromptSuggestion(rawOutput, taskChecklist) {
  if (typeof rawOutput !== 'string') return '';
  let text = rawOutput
    .replace(/[\\u0000-\\u001f\\u007f]/g, ' ')
    .replace(/\\s+/g, ' ')
    .trim();
  if (!text || NP_ABSTENTION_RE.test(text)) return '';
  text = text
    .replace(/^[-*•\\d.)]+\\s+/, '')
    .replace(/^["'`「『]+|["'`」』]+$/g, '')
    .trim();
  if (!text || NP_ABSTENTION_RE.test(text) || NP_FILLER_RE.test(text)) return '';
  if (text.length > 120) return '';

  const normSug = text.toLowerCase().replace(/[\\s，。,.!！?？:：]/g, '');
  const doneList = Array.isArray(taskChecklist?.completed) ? taskChecklist.completed : [];
  for (const doneItem of doneList) {
    const normDone = String(doneItem || '').toLowerCase().replace(/[\\s，。,.!！?？:：]/g, '');
    if (normDone && normDone.length >= 6 && (normSug === normDone || normSug.includes(normDone) || normDone.includes(normSug))) {
      return '';
    }
  }
  return text;
}

function unwrapUserTranscriptText(rawContent) {
  const s = String(rawContent || '');
  const m = s.match(/<USER_REQUEST>([\\s\\S]*?)<\\/USER_REQUEST>/);
  const clean = m ? m[1] : s.replace(/<ADDITIONAL_METADATA>[\\s\\S]*?<\\/ADDITIONAL_METADATA>/g, '');
  return redactPredictionText(clean);
}

function extractConversationTurnContext(cascadeId) {
  const cid = String(cascadeId || '').trim().toLowerCase();
  if (!/^[0-9a-f-]{8,64}$/i.test(cid)) return null;
  const convDir = path.join(GEMINI_DIR, 'brain', cid);
  const transcriptPath = path.join(convDir, '.system_generated', 'logs', 'transcript.jsonl');
  let entries = [];
  try {
    const st = fs.statSync(transcriptPath, { throwIfNoEntry: false });
    if (!st || !st.isFile() || st.size === 0) return null;
    const readBytes = Math.min(st.size, 98304);
    const fd = fs.openSync(transcriptPath, 'r');
    const buf = Buffer.allocUnsafe(readBytes);
    try {
      fs.readSync(fd, buf, 0, readBytes, st.size - readBytes);
    } finally {
      fs.closeSync(fd);
    }
    const rawStr = buf.toString('utf8');
    const lines = rawStr.split(/\\r?\\n/);
    const startIdx = st.size > readBytes ? 1 : 0;
    for (let i = startIdx; i < lines.length; i++) {
      const ln = lines[i].trim();
      if (!ln) continue;
      try {
        entries.push(JSON.parse(ln));
      } catch {}
    }
  } catch {
    return null;
  }

  let lastUserText = '';
  let lastAssistantText = '';
  let lastTurnStatus = 'DONE';
  let recentToolError = '';
  let isBackgroundTurn = false;
  for (let i = entries.length - 1; i >= 0; i--) {
    const obj = entries[i];
    if (!obj || typeof obj !== 'object') continue;
    const typ = String(obj.type || '');
    if (!lastAssistantText && typ === 'PLANNER_RESPONSE') {
      lastTurnStatus = String(obj.status || 'DONE');
      const txt = redactPredictionText(String(obj.content || ''));
      if (txt) lastAssistantText = txt;
    } else if (!recentToolError && typ === 'GENERIC' && !lastUserText) {
      const c = String(obj.content || '');
      if (/Command exited with code (?!0\\b)\\d+/.test(c) || c.startsWith('Error:')) {
        recentToolError = redactPredictionText(c).slice(0, 260);
      }
    } else if (typ === 'USER_INPUT' && !lastUserText) {
      const rawC = String(obj.content || '');
      if (rawC.includes('[plan review]') || obj.source === 'SYSTEM') {
        isBackgroundTurn = true;
        break;
      }
      const txt = unwrapUserTranscriptText(rawC);
      if (txt) {
        lastUserText = txt.slice(-800);
        break;
      }
    }
  }

  let taskMdRaw = '';
  try {
    const tPath = path.join(convDir, 'task.md');
    const tst = fs.statSync(tPath, { throwIfNoEntry: false });
    if (tst && tst.isFile() && tst.size <= 65536) {
      taskMdRaw = fs.readFileSync(tPath, 'utf8');
    }
  } catch {}
  const taskChecklist = parseTaskChecklistMd(taskMdRaw);
  const language = detectDominantLang(lastUserText || lastAssistantText);

  return {
    cascadeId: cid,
    lastUserText,
    lastAssistantText: lastAssistantText.slice(-1600),
    lastTurnStatus,
    recentToolError,
    isBackgroundTurn,
    taskChecklist,
    language
  };
}

function predictNextPromptLocal(ctx) {
  if (!ctx || !ctx.lastAssistantText || !ctx.lastUserText) return '';
  if (ctx.isBackgroundTurn || ctx.lastTurnStatus === 'ERROR' || ctx.lastTurnStatus === 'STREAMING') return '';
  const tail = String(ctx.lastAssistantText || '').trim().slice(-700);
  const isEn = ctx.language === 'en';

  // 若助手结尾在让用户做 A/B 多选且用户未指定偏好，严格留空不瞎猜
  const tailQuestionZone = tail.slice(-280);
  if (
    /[？?]\\s*$/.test(tailQuestionZone) &&
    (/(?:还是|或者|选一下|哪种方式|哪一种|more like|which option|option\\s*[a1]|A\\s*\\/\\s*B)/i.test(tailQuestionZone) ||
      (/1\\.\\s+[^\\n]+\\n\\s*2\\.\\s+/m.test(tailQuestionZone) && /[？?]\\s*$/.test(tailQuestionZone)))
  ) {
    return '';
  }

  // Priority 1: task.md 未完成待办项
  const nextTask = (ctx.taskChecklist?.inProgress?.[0] || ctx.taskChecklist?.pending?.[0] || '').trim();
  if (nextTask && nextTask.length >= 4 && nextTask.length <= 90) {
    const cleanTask = nextTask.replace(/[`*]/g, '').trim();
    const cand = isEn ? `Continue with: ${cleanTask}` : `继续完成：${cleanTask}`;
    const valid = sanitizeNextPromptSuggestion(cand, ctx.taskChecklist);
    if (valid) return valid;
  }

  // Priority 2: 助手结尾明确询问的单一后续动作确认
  if (!isEn) {
    const zhOffer = tailQuestionZone.match(/(?:需要我|要我|要不要|是否需要我|我可以)?(?:顺便|直接)?帮你([^？?\\n。!！]{4,50}?)(?:吗|么|行吗|好吗)[？?]?/);
    if (zhOffer && zhOffer[1]) {
      const act = zhOffer[1].trim().replace(/^[，,、\\s]+|[，,、\\s]+$/g, '');
      if (act && !/(?:还是|或者|选)/.test(act)) {
        const valid = sanitizeNextPromptSuggestion(`好的，帮我${act}`, ctx.taskChecklist);
        if (valid) return valid;
      }
    }
  } else {
    const enOffer = tailQuestionZone.match(/(?:Want|Would you like|Should I) (?:me to )?([^?\\n.!]{6,64})\\?/i);
    if (enOffer && enOffer[1] && !/\\bor\\b/i.test(enOffer[1])) {
      const valid = sanitizeNextPromptSuggestion(`Yes, please ${enOffer[1].trim()}`, ctx.taskChecklist);
      if (valid) return valid;
    }
  }

  // Priority 3: 助手结尾推荐的具体验证命令
  const cmdMatches = [...tail.matchAll(/`((?:python3|pytest|npm test|pnpm test|node |git status|git diff|codesign )[^`\\n]{2,56})`/g)];
  if (cmdMatches.length > 0 && !/PASS|PASSED|ALL .* PASSED|SYNTAX_OK|CODESIGN_OK/i.test(tail)) {
    const cmd = cmdMatches[cmdMatches.length - 1][1].trim();
    const cand = isEn ? `Run ${cmd} and check the output` : `帮我执行 ${cmd} 看看结果`;
    const valid = sanitizeNextPromptSuggestion(cand, ctx.taskChecklist);
    if (valid) return valid;
  }

  // Priority 4: 存在未解决的命令/工具报错
  if (ctx.recentToolError) {
    const cand = isEn ? 'Diagnose and fix the error above' : '帮我排查并修复上面的报错';
    const valid = sanitizeNextPromptSuggestion(cand, ctx.taskChecklist);
    if (valid) return valid;
  }

  return '';
}

function resolveNextPromptConfig(rawCfgObj) {
  const cfg = rawCfgObj && typeof rawCfgObj === 'object' ? rawCfgObj : (activeConfig.nextPrompt || {});
  const apiKey = String(cfg.geminiApiKey || process.env.GEMINI_API_KEY || '').trim();
  const model = String(cfg.model || 'gemini-2.5-flash').trim().replace(/^models\\//i, '') || 'gemini-2.5-flash';
  return { apiKey, model };
}

async function callOfficialGeminiPrediction(ctx, apiKey, model) {
  if (!apiKey || typeof fetch !== 'function') return '';
  const langLabel = ctx.language === 'zh-CN' ? 'Simplified Chinese' : 'English';
  const sysText = [
    'Predict the single most likely next short message the USER will type into chat after the assistant turn.',
    `Output MUST be in ${langLabel}.`,
    'Output ONLY one short directly-sendable sentence (max 100 chars), OR output ONLY the exact token NO_SUGGESTION.',
    'Output NO_SUGGESTION if the task is complete, the assistant asked a multiple-choice question, or predicting would guess unstated preferences.',
    'Never repeat completed [x] tasks and never emit filler like "continue", "ok", "继续", or "好的".'
  ].join('\\n');

  const todoLines = [];
  if (ctx.taskChecklist?.completed?.length) todoLines.push(`Completed [x]: ${ctx.taskChecklist.completed.slice(-6).join('; ')}`);
  if (ctx.taskChecklist?.inProgress?.length) todoLines.push(`In progress [/]: ${ctx.taskChecklist.inProgress.join('; ')}`);
  if (ctx.taskChecklist?.pending?.length) todoLines.push(`Pending [ ]: ${ctx.taskChecklist.pending.slice(0, 5).join('; ')}`);

  const userParts = [
    `[USER]\\n${ctx.lastUserText}`,
    todoLines.length ? `[CHECKLIST]\\n${todoLines.join('\\n')}` : '',
    ctx.recentToolError ? `[TOOL_ERROR]\\n${ctx.recentToolError}` : '',
    `[ASSISTANT]\\n${ctx.lastAssistantText}`
  ].filter(Boolean).join('\\n\\n');

  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
  const resp = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-goog-api-key': apiKey
    },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: sysText }] },
      contents: [{ role: 'user', parts: [{ text: userParts }] }],
      generationConfig: { temperature: 0.2, maxOutputTokens: 80 }
    }),
    signal: typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function' ? AbortSignal.timeout(10000) : undefined
  });
  if (!resp.ok) {
    throw new Error(`Gemini API HTTP ${resp.status}`);
  }
  const data = await resp.json();
  const rawOut = data?.candidates?.[0]?.content?.parts?.map((p) => p?.text || '').join('') || '';
  return sanitizeNextPromptSuggestion(rawOut, ctx.taskChecklist);
}

const OFFICIAL_GOOGLE_CODESIGN_REQ =
  '=identifier "com.google.antigravity" and anchor apple generic and certificate 1[field.1.2.840.113635.100.6.2.6] /* exists */ and certificate leaf[field.1.2.840.113635.100.6.1.13] /* exists */ and certificate leaf[subject.OU] = EQHXZ8M8AV';

function execFileAsync(bin, args, opts) {
  return new Promise((resolve, reject) => {
    execFile(
      bin,
      args,
      Object.assign({ encoding: 'utf8', maxBuffer: 4 * 1024 * 1024 }, opts || {}),
      (err, stdout, stderr) => {
        if (err) {
          err.stdout = stdout;
          err.stderr = stderr;
          reject(err);
          return;
        }
        resolve({ stdout: stdout || '', stderr: stderr || '' });
      }
    );
  });
}

function resolveRunningMacAppPath(execPathStr) {
  const exe = String(execPathStr || process.execPath || '').trim();
  if (!exe) return '';
  const candidate = path.resolve(exe, '..', '..', '..');
  if (!candidate.endsWith('.app')) return '';
  if (!fs.existsSync(path.join(candidate, 'Contents', 'Info.plist'))) return '';
  return candidate;
}

function readAutoRepatchEnabled() {
  const userCfg = readJsonSafe(path.join(USER_DIR, 'config.json'), {});
  if (userCfg.autoRepatchOnUpdate === false) return false;
  if (userCfg.modules && userCfg.modules.autoRepatchOnUpdate === false) return false;
  return true;
}

function resolveAutoRepatchScriptPath() {
  if (!readAutoRepatchEnabled()) return '';
  if (
    fs.existsSync(RUNTIME_PATCHER_PATH) &&
    fs.existsSync(path.join(RUNTIME_DIR, 'version.json')) &&
    fs.existsSync(path.join(RUNTIME_DIR, 'assets', 'patch_backend.js'))
  ) {
    return RUNTIME_PATCHER_PATH;
  }
  return '';
}

function buildMacPostQuitUpdateScript() {
  return (
    [
      '#!/bin/sh',
      'PID="$1"',
      'TARGET="$2"',
      'STAGED="$3"',
      'STAGEDIR="$4"',
      'ZIPCACHE="$5"',
      'REPATCH_SCRIPT="$6"',
      'REPATCH_LOG="$7"',
      'PYTHON_BIN="$8"',
      'if [ -z "$REPATCH_LOG" ]; then',
      '  REPATCH_LOG="/dev/null"',
      'fi',
      'if [ -z "$PYTHON_BIN" ]; then',
      '  PYTHON_BIN="/usr/bin/python3"',
      'fi',
      'BACKUP="${TARGET}.update-old.$$"',
      '',
      'i=0',
      'while [ "$i" -lt 120 ]; do',
      '  if ! kill -0 "$PID" 2>/dev/null; then',
      '    break',
      '  fi',
      '  sleep 0.5',
      '  i=$((i + 1))',
      'done',
      '',
      'if kill -0 "$PID" 2>/dev/null; then',
      '  rm -rf "$STAGEDIR" 2>/dev/null || true',
      '  exit 1',
      'fi',
      '',
      'sleep 0.5',
      'if [ ! -d "$STAGED/Contents" ]; then',
      '  rm -rf "$STAGEDIR" 2>/dev/null || true',
      '  exit 1',
      'fi',
      '',
      'mv "$TARGET" "$BACKUP" || {',
      '  rm -rf "$STAGEDIR" 2>/dev/null || true',
      '  exit 1',
      '}',
      '',
      'if mv "$STAGED" "$TARGET"; then',
      '  rm -rf "$BACKUP" "$STAGEDIR" 2>/dev/null || true',
      '  if [ -n "$ZIPCACHE" ] && [ -f "$ZIPCACHE" ]; then',
      '    CACHE_PARENT="$(dirname "$ZIPCACHE")"',
      '    if [ "$(basename "$CACHE_PARENT")" = "pending" ]; then',
      '      rm -f "$ZIPCACHE" "${CACHE_PARENT}/update-info.json" 2>/dev/null || true',
      '    fi',
      '  fi',
      '  if [ -n "$REPATCH_SCRIPT" ] && [ -f "$REPATCH_SCRIPT" ] && [ -x "$PYTHON_BIN" ]; then',
      '    if [ "$REPATCH_LOG" != "/dev/null" ]; then',
      '      mkdir -p "$(dirname "$REPATCH_LOG")" 2>/dev/null || true',
      '    fi',
      '    {',
      '      echo "=== Antigravity Auto-Repatch $(date "+%Y-%m-%d %H:%M:%S" 2>/dev/null || echo now) ==="',
      '      "$PYTHON_BIN" -B "$REPATCH_SCRIPT" install --app-path "$TARGET" --no-sync-mirror &',
      '      RP_PID=$!',
      '      rp_i=0',
      '      while [ "$rp_i" -lt 180 ]; do',
      '        if ! kill -0 "$RP_PID" 2>/dev/null; then',
      '          break',
      '        fi',
      '        sleep 0.5',
      '        rp_i=$((rp_i + 1))',
      '      done',
      '      if kill -0 "$RP_PID" 2>/dev/null; then',
      '        echo "Auto-repatch timed out after 90s, killing pid $RP_PID"',
      '        kill -TERM "$RP_PID" 2>/dev/null || true',
      '        sleep 1',
      '        kill -KILL "$RP_PID" 2>/dev/null || true',
      '      fi',
      '      wait "$RP_PID" 2>/dev/null',
      '      RP_RC=$?',
      '      echo "Auto-repatch exit=$RP_RC"',
      '      if [ "$RP_RC" -ne 0 ]; then',
      '        if [ -f "$TARGET/Contents/Resources/app.asar.bak" ]; then',
      '          mv -f "$TARGET/Contents/Resources/app.asar.bak" "$TARGET/Contents/Resources/app.asar" 2>/dev/null || true',
      '        fi',
      '        if ! /usr/bin/codesign -v "$TARGET" 2>/dev/null; then',
      '          /usr/bin/codesign --force --deep --sign - "$TARGET" 2>/dev/null || true',
      '        fi',
      '      fi',
      '    } >"$REPATCH_LOG" 2>&1 || true',
      '  fi',
      '  open -n "$TARGET" || open "$TARGET"',
      '  exit 0',
      'else',
      '  if [ ! -e "$TARGET" ] && [ -d "$BACKUP" ]; then',
      '    mv "$BACKUP" "$TARGET" 2>/dev/null || true',
      '  fi',
      '  rm -rf "$STAGEDIR" 2>/dev/null || true',
      '  exit 1',
      'fi'
    ].join('\\n') + '\\n'
  );
}

function setupAdhocMacUpdaterBridge(electronMod, updaterOverride) {
  if (!updaterOverride && process.platform !== 'darwin') {
    return false;
  }
  const el = electronMod || require('electron');
  const { app, dialog, BrowserWindow } = el || {};
  if (!updaterOverride) {
    if (!app || !app.isPackaged) return false;
    if (String((typeof app.getName === 'function' ? app.getName() : '') || '').toLowerCase().includes('insiders')) {
      return false;
    }
  }

  let updater = updaterOverride || null;
  if (!updater) {
    try {
      updater = require('electron-updater')?.autoUpdater || null;
    } catch {
      updater = null;
    }
  }
  if (!updater || updater.__agAdhocMacBridgeInstalled) {
    return false;
  }
  updater.__agAdhocMacBridgeInstalled = true;

  // 阻止 MacUpdater 在 update-downloaded 后自动调用 Squirrel.Mac 验证：
  // 汉化重签应用内含 ad-hoc cdhash 要求，会导致 Squirrel 误报官方签名失败并清除 Ready 状态。
  try {
    Object.defineProperty(updater, 'autoInstallOnAppQuit', {
      configurable: true,
      enumerable: true,
      get() {
        return false;
      },
      set() {}
    });
  } catch {
    updater.autoInstallOnAppQuit = false;
  }

  let latestDownloaded = { version: '', downloadedFile: '' };
  let installInProgress = false;

  if (typeof updater.on === 'function') {
    updater.on('update-downloaded', (info) => {
      latestDownloaded = {
        version: String(info?.version || ''),
        downloadedFile: String(info?.downloadedFile || '')
      };
      // 立即释放未使用的本地 Squirrel HTTP 代理端口，避免空挂套接字
      setImmediate(() => {
        try {
          if (typeof updater.closeServerIfExists === 'function') {
            updater.closeServerIfExists();
          }
        } catch {}
      });
    });
    updater.on('update-not-available', () => {
      latestDownloaded = { version: '', downloadedFile: '' };
    });
  }

  function showUpdateErr(detail) {
    const msg = String(detail || '未知错误');
    console.error('[Antigravity Patch Updater]', msg);
    try {
      if (dialog && typeof dialog.showMessageBox === 'function') {
        const win =
          (BrowserWindow && typeof BrowserWindow.getFocusedWindow === 'function' && BrowserWindow.getFocusedWindow()) ||
          null;
        const opts = {
          type: 'error',
          title: '应用更新失败',
          message: '无法自动完成 Antigravity 更新',
          detail: msg
        };
        if (win) {
          void dialog.showMessageBox(win, opts);
        } else {
          void dialog.showMessageBox(opts);
        }
      }
    } catch {}
  }

  updater.quitAndInstall = function patchedMacQuitAndInstall() {
    if (installInProgress) return;

    const candidateZip =
      latestDownloaded.downloadedFile ||
      String(updater.downloadedUpdateHelper?.file || '') ||
      (latestDownloaded.version
        ? path.join(os.homedir(), 'Library', 'Caches', 'com.google.antigravity', 'pending', 'Antigravity.zip')
        : '');

    let zipValid = false;
    try {
      zipValid = Boolean(candidateZip && candidateZip.toLowerCase().endsWith('.zip') && fs.statSync(candidateZip).isFile());
    } catch {
      zipValid = false;
    }
    if (!zipValid) {
      showUpdateErr(
        `未找到已下载的官方更新包 (${candidateZip || '无路径'})。\\n未对当前应用做任何修改，请尝试重新检查更新。`
      );
      return;
    }

    const targetAppPath = resolveRunningMacAppPath(process.execPath);
    if (!targetAppPath) {
      showUpdateErr('无法定位当前运行的 Antigravity.app 路径，未对应用做任何修改。');
      return;
    }
    try {
      fs.accessSync(path.dirname(targetAppPath), fs.constants.W_OK);
    } catch (permErr) {
      showUpdateErr(`缺少目标目录写入权限 (${path.dirname(targetAppPath)}): ${permErr?.message || permErr}。未对应用做任何修改。`);
      return;
    }

    installInProgress = true;
    void (async () => {
      let stageDir = '';
      try {
        stageDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ag-official-update-'));
        try {
          fs.chmodSync(stageDir, 0o700);
        } catch {}

        await execFileAsync('/usr/bin/ditto', ['-x', '-k', candidateZip, stageDir], { timeout: 120000 });

        let stagedApp = path.join(stageDir, 'Antigravity.app');
        if (!fs.existsSync(path.join(stagedApp, 'Contents', 'Info.plist'))) {
          const appCandidates = fs
            .readdirSync(stageDir)
            .filter((name) => name.endsWith('.app') && fs.existsSync(path.join(stageDir, name, 'Contents', 'Info.plist')));
          if (appCandidates.length !== 1) {
            throw new Error(`更新压缩包内未找到唯一有效的 .app 应用目录 (${appCandidates.length})`);
          }
          stagedApp = path.join(stageDir, appCandidates[0]);
        }

        // 强制校验 Google LLC 官方 Developer ID 签名与完整 Bundle 完整性（绝不绕过）
        await execFileAsync('/usr/bin/codesign', ['--verify', '--deep', '--strict', '-R', OFFICIAL_GOOGLE_CODESIGN_REQ, stagedApp], {
          timeout: 60000
        });

        const repatchScript = resolveAutoRepatchScriptPath();
        const applyScript = path.join(stageDir, 'apply_update.sh');
        fs.writeFileSync(applyScript, buildMacPostQuitUpdateScript(), { encoding: 'utf8', mode: 0o700 });

        const child = spawn(
          '/bin/sh',
          [
            applyScript,
            String(process.pid),
            targetAppPath,
            stagedApp,
            stageDir,
            candidateZip,
            repatchScript,
            AUTO_REPATCH_LOG_PATH,
            '/usr/bin/python3'
          ],
          {
            detached: true,
            stdio: 'ignore',
            env: {
              PATH: '/usr/bin:/bin:/usr/sbin:/sbin',
              HOME: os.homedir(),
              LANG: 'en_US.UTF-8',
              LC_ALL: 'en_US.UTF-8',
              PYTHONUTF8: '1'
            }
          }
        );
        child.unref();

        updater.quitAndInstallCalled = true;
        try {
          if (typeof updater.closeServerIfExists === 'function') {
            updater.closeServerIfExists();
          }
        } catch {}
        console.log(
          `[Antigravity Patch Updater] Official update ${latestDownloaded.version || ''} verified (Google LLC EQHXZ8M8AV), restarting to install (${repatchScript ? 'with auto-repatch armed' : 'without auto-repatch'})...`
        );
        app.quit();
      } catch (err) {
        if (stageDir) {
          try {
            fs.rmSync(stageDir, { recursive: true, force: true });
          } catch {}
        }
        installInProgress = false;
        const reason = String(err?.stderr || err?.message || err || '未知错误').trim();
        showUpdateErr(`官方更新包校验或解包失败（未对当前应用做任何修改）：${reason}`);
      }
    })();
  };

  return true;
}

function initPatchBackend() {
  if (global.__patchBackendInitialized) return;
  global.__patchBackendInitialized = true;

  const { ipcMain, webContents, app, shell, dialog, BrowserWindow } = require('electron');
  readUserBundle();
  try {
    setupAdhocMacUpdaterBridge(require('electron'));
  } catch (err) {
    console.error('[Antigravity Patch Updater Bridge Error]', err);
  }

  // 每窗口独立订阅状态：wcId -> { sender, watchedIds, lastHashByCid, timer }
  const subscribers = new Map();

  function syncForSubscriber(sub, forcePush = false) {
    if (!sub || !sub.sender || sub.sender.isDestroyed()) return;
    if (!DatabaseSync || !activeConfig.enabled || !activeConfig.modules?.metrics) return;
    const ids = sub.watchedIds;
    if (!Array.isArray(ids) || ids.length === 0) return;

    for (let i = 0; i < ids.length; i++) {
      const cid = ids[i];
      const dbState = getDbState(cid, LOCAL_ENDPOINT);
      const conversationsDir = dbState?.dbPath ? path.dirname(dbState.dbPath) : '';
      const childSnap = conversationsDir ? getCompositeChildSnapshot(cid, conversationsDir, dbState.rawSig || dbState.sig) : null;
      const sig = childSnap?.sig || dbState?.sig || 'empty';
      const sessionKey = `${cid}@${sig}|${metricsConfigEpoch}`;
      const prev = sub.lastHashByCid.get(cid);
      if (!forcePush && prev && !childSnap?.isDraining && !childSnap?.partialStale && prev.sessionKey === sessionKey) {
        continue;
      }

      const payload = parseConversationMetrics(cid, LOCAL_ENDPOINT, dbState, childSnap);
      if (!payload || payload.transientError) {
        if (forcePush && payload?.cachedPayload) {
          try {
            sub.sender.send('v10:metrics:update', payload.cachedPayload);
          } catch {}
        }
        continue;
      }

      const renderedSig = `${payload.hasData ? '1' : '0'}:${payload.dbFound ? '1' : '0'}\\n${payload.inlineHtml || ''}\\n${payload.tooltipHtml || ''}\\n${payload.ringTooltipHtml || ''}`;
      if (forcePush || !prev || renderedSig !== prev.renderedSig) {
        try {
          sub.sender.send('v10:metrics:update', payload);
          sub.lastHashByCid.set(cid, {
            renderedSig,
            sessionKey: !payload.isDraining && !payload.partialStale ? sessionKey : ''
          });
        } catch {}
      } else if (!payload.isDraining && !payload.partialStale && prev) {
        prev.sessionKey = sessionKey;
      }
    }
  }

  function stopSubscriberTimer(sub) {
    if (sub && sub.timer) {
      clearInterval(sub.timer);
      sub.timer = null;
    }
  }

  ipcMain.on('v10:user-config:read-sync', (event) => {
    try {
      event.returnValue = readUserBundle();
    } catch (err) {
      event.returnValue = null;
    }
  });

  ipcMain.on('v10:ui-lang:set', (_event, rawLang) => {
    const nextLang = String(rawLang || '').trim().toLowerCase() === 'en' ? 'en' : 'target';
    if (uiLangOverride === nextLang) return;
    uiLangOverride = nextLang;
    if (activeConfig.modules) {
      activeConfig.modules.i18n = nextLang !== 'en';
    }
    metricsCache.clear();
    lastBestEffortPayloadCache.clear();
    metricsConfigEpoch += 1;
    for (const sub of subscribers.values()) {
      syncForSubscriber(sub, true);
    }
  });

  ipcMain.on('v10:metrics:subscribe', (event, rawPayload) => {
    const sender = event.sender;
    if (!sender || sender.isDestroyed()) return;
    const wcId = sender.id;
    let sub = subscribers.get(wcId);
    if (!sub) {
      sub = { sender, watchedIds: [], lastHashByCid: new Map(), timer: null };
      subscribers.set(wcId, sub);
      sender.once('destroyed', () => {
        stopSubscriberTimer(sub);
        subscribers.delete(wcId);
      });
    }

    const parsedSub = parseMetricsSubscriptionPayload(rawPayload);
    if (!parsedSub.valid) {
      if (String(rawPayload || '').trim() === '[]') {
        sub.watchedIds = [];
        sub.lastHashByCid.clear();
        stopSubscriberTimer(sub);
      }
      return;
    }

    sub.watchedIds = parsedSub.ids;
    const keepSet = new Set(parsedSub.ids);
    for (const k of sub.lastHashByCid.keys()) {
      if (!keepSet.has(k)) sub.lastHashByCid.delete(k);
    }
    if (sub.watchedIds.length === 0) {
      stopSubscriberTimer(sub);
      return;
    }

    syncForSubscriber(sub, true);
    if (!sub.timer) {
      sub.timer = setInterval(() => {
        if (!sub.sender || sub.sender.isDestroyed()) {
          stopSubscriberTimer(sub);
          subscribers.delete(wcId);
          return;
        }
        syncForSubscriber(sub, false);
      }, 1200);
      if (typeof sub.timer.unref === 'function') sub.timer.unref();
    }
  });

  ipcMain.handle('v10:token-analytics:query', async (_event, rawPayload) => {
    if (!DatabaseSync || !activeConfig.enabled || activeConfig.modules?.tokenAnalytics === false) {
      return { ok: false, error: 'SQLite Token Analytics unavailable or disabled' };
    }
    let req = {};
    try {
      req = rawPayload ? JSON.parse(String(rawPayload)) : {};
    } catch {}
    const maxDays = Number(req?.maxDays) > 0 ? Number(req.maxDays) : 365;
    const force = req?.force === 'hard' ? 'hard' : Boolean(req?.force);
    const silent = Boolean(req?.silent);
    try {
      const data = await runTokenAnalyticsQuery(LOCAL_ENDPOINT, { maxDays, force, silent });
      return { ok: true, data };
    } catch (err) {
      return { ok: false, error: err?.message || String(err || 'token analytics failed') };
    }
  });

  ipcMain.handle('v10:rehydrate:toggle', (_event, rawEnabled) => {
    const res = setRehydrateHookEnabled(Boolean(rawEnabled));
    if (res.ok) {
      try {
        const nextBundle = readUserBundle();
        lastBundleDigest = crypto.createHash('sha1').update(JSON.stringify(nextBundle)).digest('hex');
        for (const wc of webContents.getAllWebContents()) {
          try {
            if (!wc.isDestroyed()) wc.send('v10:user-config:updated', nextBundle);
          } catch {}
        }
      } catch {}
    }
    return res;
  });

  ipcMain.handle('v10:next-prompt:predict', async (_event, rawPayload) => {
    if (!activeConfig.enabled || activeConfig.modules?.nextPrompt === false) {
      return { ok: true, suggestion: '', source: 'disabled' };
    }
    let req = {};
    try {
      req = rawPayload ? JSON.parse(String(rawPayload)) : {};
    } catch {}
    const cid = String(req?.cascadeId || '').trim().toLowerCase();
    const turnSig = String(req?.turnSig || '').trim();
    if (!cid || !/^[0-9a-f-]{8,64}$/i.test(cid)) {
      return { ok: true, suggestion: '', source: 'invalid' };
    }
    const cacheKey = `${cid}|${turnSig}|${String(req?.lang || '')}`;
    if (npPredictionCache.has(cacheKey)) {
      return npPredictionCache.get(cacheKey);
    }

    const ctx = extractConversationTurnContext(cid);
    if (!ctx) {
      return { ok: true, suggestion: '', source: 'no-context' };
    }
    if (req?.lang === 'en' || req?.lang === 'zh-CN') {
      ctx.language = req.lang;
    }

    const { apiKey, model } = resolveNextPromptConfig();
    let suggestion = '';
    let source = 'local';
    if (apiKey) {
      try {
        suggestion = await callOfficialGeminiPrediction(ctx, apiKey, model);
        source = 'gemini-api';
      } catch {
        suggestion = predictNextPromptLocal(ctx);
        source = 'local-fallback';
      }
    } else {
      suggestion = predictNextPromptLocal(ctx);
      source = 'local';
    }

    const out = { ok: true, suggestion, source, model: source === 'gemini-api' ? model : 'local' };
    if (npPredictionCache.size >= 30) {
      const oldest = npPredictionCache.keys().next().value;
      if (oldest !== undefined) npPredictionCache.delete(oldest);
    }
    npPredictionCache.set(cacheKey, out);
    return out;
  });

  let lastExternalOpenMs = 0;
  ipcMain.on('v10:open-in-browser', (_event, rawPayload) => {
    if (!activeConfig.enabled || activeConfig.modules?.contextMenu === false) return;
    const now = Date.now();
    if (now - lastExternalOpenMs < 350) return;
    lastExternalOpenMs = now;
    try {
      const resolved = resolveSafeBrowserPreviewFileUrl(String(rawPayload || ''), LOCAL_ENDPOINT);
      if (resolved.ok) launchSafeFileUrlInDefaultBrowser(resolved.safeFileUrl);
    } catch {}
  });

  ipcMain.on('v10:open-in-editor', (_event, rawPayload) => {
    if (!activeConfig.enabled || activeConfig.modules?.contextMenu === false) return;
    const now = Date.now();
    if (now - lastExternalOpenMs < 350) return;
    lastExternalOpenMs = now;
    try {
      launchSafeFileInDetectedEditor(String(rawPayload || ''), LOCAL_ENDPOINT);
    } catch {}
  });

  // 原生无 CDP 内联 Diff IPC (v10:inline-diff:read)
  ipcMain.handle('v10:inline-diff:read', async (_event, rawPayload) => {
    if (!activeConfig.enabled) return { ok: false, error: 'disabled' };
    try {
      const req = typeof rawPayload === 'string' ? JSON.parse(rawPayload) : rawPayload;
      if (!req || typeof req !== 'object') return { ok: false, error: 'invalid_payload' };
      return await readAgInlineDiff(req.uri || req.path || '', {
        expand: req.expand === true,
        hints: req.hints && typeof req.hints === 'object' ? req.hints : undefined,
      });
    } catch (err) {
      return { ok: false, error: String((err && err.message) || err || 'inline_diff_error') };
    }
  });

  // 原生无 CDP Omni 本地预览服务与 IPC (v10:omni:rpc)
  let agOmniServer = null;
  let agOmniStartPromise = null;
  async function ensureAgOmniServer() {
    if (agOmniServer && agOmniServer.running) return agOmniServer;
    if (agOmniStartPromise) return agOmniStartPromise;
    agOmniStartPromise = (async () => {
      const srv = new AgOmniPreviewServer({ shell });
      await srv.start();
      agOmniServer = srv;
      return srv;
    })().finally(() => {
      agOmniStartPromise = null;
    });
    return agOmniStartPromise;
  }

  ipcMain.handle('v10:omni:rpc', async (_event, rawPayload) => {
    if (!activeConfig.enabled) return { ok: false, error: 'disabled' };
    try {
      const req = typeof rawPayload === 'string' ? JSON.parse(rawPayload) : rawPayload;
      if (!req || typeof req !== 'object') return { ok: false, error: 'invalid_payload' };
      const srv = await ensureAgOmniServer();
      return await srv.handleRpc(req.action || '', req);
    } catch (err) {
      return { ok: false, error: String((err && err.message) || err || 'omni_error') };
    }
  });

  // 原生 Gemini 猫娘挂件 & 上下文深度观察窗 IPC (v10:addon:neko:*)
  ipcMain.handle('v10:addon:neko:boot', async () => {
    try {
      const prefs = nekoLoadPrefs();
      const assets = nekoLoadBootAssets(prefs);
      return {
        ok: true,
        prefs,
        frames: assets.frames,
        defaultFrames: assets.defaultFrames,
        builtinSkins: assets.builtinSkins,
        sounds: assets.sounds,
        customAudio: assets.customAudio,
      };
    } catch (err) {
      return { ok: false, error: String((err && err.message) || err || 'neko_boot_error') };
    }
  });

  ipcMain.handle('v10:addon:neko:save-prefs', async (_event, rawPatch) => {
    try {
      const patch = typeof rawPatch === 'string' ? JSON.parse(rawPatch) : rawPatch;
      const saved = nekoSavePrefs(patch && typeof patch === 'object' ? patch : {});
      return { ok: true, prefs: saved };
    } catch (err) {
      return { ok: false, error: String((err && err.message) || err || 'neko_save_error') };
    }
  });

  ipcMain.handle('v10:addon:neko:get-state', async (_event, rawPayload) => {
    try {
      const req = typeof rawPayload === 'string' ? JSON.parse(rawPayload) : (rawPayload || {});
      return await nekoGetState(req.convId || '', Boolean(req.force));
    } catch (err) {
      return { ok: false, error: String((err && err.message) || err || 'neko_state_error') };
    }
  });

  ipcMain.handle('v10:addon:neko:pick-frame', async (event, rawPayload) => {
    try {
      const req = typeof rawPayload === 'string' ? JSON.parse(rawPayload) : (rawPayload || {});
      return await nekoPickFrameDialog(dialog, BrowserWindow, event && event.sender, req.frameKey || 'idle');
    } catch (err) {
      return { ok: false, error: String((err && err.message) || err || 'neko_pick_frame_error') };
    }
  });

  ipcMain.handle('v10:addon:neko:reset-frames', async (_event, rawPayload) => {
    try {
      const req = typeof rawPayload === 'string' ? JSON.parse(rawPayload) : (rawPayload || {});
      return nekoResetFrames(req.frameKey || '');
    } catch (err) {
      return { ok: false, error: String((err && err.message) || err || 'neko_reset_frames_error') };
    }
  });

  ipcMain.handle('v10:addon:neko:pick-audio', async (event) => {
    try {
      return await nekoPickAudioDialog(dialog, BrowserWindow, event && event.sender);
    } catch (err) {
      return { ok: false, error: String((err && err.message) || err || 'neko_pick_audio_error') };
    }
  });

  ipcMain.handle('v10:addon:neko:list-conversations', async () => {
    try {
      return { ok: true, conversations: await nekoListConversations() };
    } catch (err) {
      return { ok: false, conversations: [], error: String((err && err.message) || err || 'neko_list_error') };
    }
  });

  ipcMain.handle('v10:addon:neko:get-breakdown', async (_event, rawPayload) => {
    try {
      const req = typeof rawPayload === 'string' ? JSON.parse(rawPayload) : (rawPayload || {});
      return await nekoGetContextBreakdown(req.convId || '');
    } catch (err) {
      return { ok: false, error: String((err && err.message) || err || 'neko_breakdown_error') };
    }
  });

  let stagedPatchUpdate = null;
  let restartingForPatchUpdate = false;
  if (app && typeof app.once === 'function') {
    app.once('will-quit', () => {
      if (agOmniServer) {
        try { void agOmniServer.stop(); } catch {}
        agOmniServer = null;
      }
      if (stagedPatchUpdate && !restartingForPatchUpdate && stagedPatchUpdate.stageDir) {
        try { fs.rmSync(stagedPatchUpdate.stageDir, { recursive: true, force: true }); } catch {}
        stagedPatchUpdate = null;
      }
    });
  }

  // 公开版应用内补丁更新检查与一键升级 IPC (v10:patch-update:*)
  let lastStagedUpdate = null;
  let lastPatchCheckResult = null;
  let inFlightPatchCheckPromise = null;
  let inFlightPatchStagePromise = null;

  async function runPatchUpdateCheck(opts = {}) {
    const force = Boolean(opts && opts.force);
    if (!force && inFlightPatchCheckPromise) return inFlightPatchCheckPromise;
    const task = (async () => {
      const now = Date.now();
      const curVer = resolveCurrentPatchVersion();
      if (!force && lastPatchCheckResult && lastPatchCheckResult.checkedAt && now - lastPatchCheckResult.checkedAt < PATCH_UPDATE_CHECK_TTL_MS && lastPatchCheckResult.currentBuildId === BASE_VERSION) {
        return Object.assign({}, lastPatchCheckResult, { cached: true });
      }
      if (!force) {
        const diskCached = readJsonSafe(PATCH_UPDATE_CHECK_CACHE, null);
        if (diskCached && diskCached.result && diskCached.result.currentBuildId === BASE_VERSION && now - Number(diskCached.checkedAt || 0) < PATCH_UPDATE_CHECK_TTL_MS) {
          lastPatchCheckResult = Object.assign({}, diskCached.result, { checkedAt: Number(diskCached.checkedAt) });
          return Object.assign({}, lastPatchCheckResult, { cached: true });
        }
      }

      let relObj = null;
      let verObj = null;
      let fetchErr = '';
      try {
        relObj = await fetchJsonWithTimeout(PATCH_RELEASES_API, 6000);
      } catch (e) {
        fetchErr = String((e && e.message) || e || 'github_api_error');
      }
      if (!relObj || !relObj.tag_name) {
        try {
          const atomXml = await fetchTextWithTimeout(PATCH_RELEASES_ATOM, 7000);
          const parsedAtom = parseGithubReleaseAtom(atomXml);
          if (parsedAtom && parsedAtom.tag_name) relObj = parsedAtom;
        } catch (eAtom) {
          if (!fetchErr) fetchErr = String((eAtom && eAtom.message) || eAtom || 'github_atom_error');
        }
      }
      if (!relObj || !relObj.tag_name) {
        try {
          verObj = await fetchJsonWithTimeout(PATCH_RAW_VERSION_URL, 7000);
        } catch (e2) {
          if (!fetchErr) fetchErr = String((e2 && e2.message) || e2 || 'raw_version_error');
        }
      }
      if ((!relObj || !relObj.tag_name) && (!verObj || !verObj.version)) {
        return {
          ok: false,
          hasUpdate: false,
          currentVersion: curVer,
          currentDisplay: '__PATCH_DISPLAY__',
          currentBuildId: BASE_VERSION,
          releasePageUrl: PATCH_RELEASES_PAGE,
          error: fetchErr || 'network_error',
        };
      }

      const normalized = normalizePatchReleaseInfo(relObj, verObj, curVer, BASE_VERSION);
      const out = Object.assign({ ok: true, checkedAt: now, cached: false }, normalized);
      lastPatchCheckResult = out;
      try {
        fs.mkdirSync(CACHE_DIR, { recursive: true });
        fs.writeFileSync(PATCH_UPDATE_CHECK_CACHE, JSON.stringify({ checkedAt: now, result: out }, null, 2), 'utf8');
      } catch {}
      return out;
    })().finally(() => {
      if (!force) inFlightPatchCheckPromise = null;
    });
    if (!force) inFlightPatchCheckPromise = task;
    return task;
  }

  function emitPatchStageProgress(wc, payload) {
    try {
      if (wc && !wc.isDestroyed()) {
        wc.send('v10:patch-update:progress', payload);
      }
    } catch {}
  }

  async function stagePatchUpdateFromGitHub(req, senderWc) {
    if (inFlightPatchStagePromise) return inFlightPatchStagePromise;
    inFlightPatchStagePromise = (async () => {
      if (process.platform !== 'darwin') {
        return { ok: false, error: 'macOS only' };
      }
      const targetAppPath = resolveRunningMacAppPath(process.execPath);
      if (!targetAppPath) {
        return { ok: false, error: '无法定位 Antigravity.app 安装路径' };
      }
      if (!fs.existsSync(path.join(targetAppPath, 'Contents', 'Resources', 'app.asar.bak'))) {
        return { ok: false, error: '未检测到官方原版备份 app.asar.bak，请先在终端重新执行一次 install' };
      }
      try {
        fs.accessSync(path.join(targetAppPath, 'Contents', 'Resources'), fs.constants.W_OK);
      } catch (permErr) {
        return { ok: false, error: `缺少应用目录写入权限: ${permErr?.message || permErr}` };
      }

      const checkInfo = req && req.latestTag ? req : await runPatchUpdateCheck({ force: true });
      const tag = normalizePatchTag(req?.latestTag || checkInfo?.latestTag || req?.latestVersion || checkInfo?.latestVersion);
      if (!tag) {
        return { ok: false, error: '未获取到有效的更新版本标签' };
      }

      const candidates = extractTagArchiveCandidates(tag, req?.downloadUrl || checkInfo?.downloadUrl || '');
      if (!candidates.length) {
        return { ok: false, error: '更新包下载地址不在安全白名单内' };
      }

      fs.mkdirSync(CACHE_DIR, { recursive: true });
      if (stagedPatchUpdate && stagedPatchUpdate.stageDir && fs.existsSync(stagedPatchUpdate.stageDir)) {
        try { fs.rmSync(stagedPatchUpdate.stageDir, { recursive: true, force: true }); } catch {}
      }
      const stageDir = fs.mkdtempSync(path.join(CACHE_DIR, 'patch-update-stage-'));
      try { fs.chmodSync(stageDir, 0o700); } catch {}
      const zipPath = path.join(stageDir, 'patch_update.zip');
      const extractDir = path.join(stageDir, 'extracted');
      fs.mkdirSync(extractDir, { recursive: true });

      try {
        emitPatchStageProgress(senderWc, { phase: 'downloading', pct: 20, tag });
        let zipBuf = null;
        let lastDlErr = '';
        for (const candUrl of candidates) {
          try {
            zipBuf = await downloadVerifiedZipBuffer(candUrl, 45000);
            if (zipBuf) break;
          } catch (dlErr) {
            lastDlErr = String((dlErr && dlErr.message) || dlErr || 'download_failed');
          }
        }
        if (!zipBuf) {
          throw new Error(lastDlErr || '更新包下载失败，请检查网络连接或前往 GitHub 手动下载');
        }
        fs.writeFileSync(zipPath, zipBuf);

        emitPatchStageProgress(senderWc, { phase: 'extracting', pct: 60, tag });
        await execFileAsync('/usr/bin/ditto', ['-x', '-k', zipPath, extractDir], { timeout: 60000 });

        emitPatchStageProgress(senderWc, { phase: 'verifying', pct: 85, tag });
        const repoRoot = findExtractedPatchRepoRoot(extractDir);
        if (!repoRoot) {
          throw new Error('更新包结构不完整（缺少 antigravity_patcher.py 或核心 assets）');
        }
        const verData = readJsonSafe(path.join(repoRoot, 'version.json'), {});
        const pythonBin = resolvePatchPython3Binary();
        await execFileAsync(pythonBin, ['-B', '-m', 'py_compile', path.join(repoRoot, 'antigravity_patcher.py')], {
          timeout: 15000,
          env: { PATH: '/usr/bin:/bin:/usr/sbin:/sbin', PYTHONUTF8: '1' }
        });

        const scriptPath = path.join(stageDir, 'self_update.sh');
        fs.writeFileSync(scriptPath, buildPatchSelfUpdateShellScript(), { encoding: 'utf8', mode: 0o700 });
        stagedPatchUpdate = {
          stageDir,
          repoRoot,
          targetAppPath,
          scriptPath,
          pythonBin,
          latestTag: tag,
          latestVersion: String(verData.version || req?.latestVersion || tag).replace(/^v/i, ''),
          createdAt: Date.now()
        };
        lastStagedUpdate = stagedPatchUpdate;
        emitPatchStageProgress(senderWc, { phase: 'ready', pct: 100, tag });
        return {
          ok: true,
          ready: true,
          latestTag: stagedPatchUpdate.latestTag,
          latestVersion: stagedPatchUpdate.latestVersion,
          targetAppPath
        };
      } catch (err) {
        try { fs.rmSync(stageDir, { recursive: true, force: true }); } catch {}
        stagedPatchUpdate = null;
        return {
          ok: false,
          error: String((err && err.message) || err || '更新准备失败')
        };
      }
    })().finally(() => {
      inFlightPatchStagePromise = null;
    });
    return inFlightPatchStagePromise;
  }

  ipcMain.handle('v10:patch-update:check', async (_event, rawPayload) => {
    if (!activeConfig.enabled || activeConfig.modules?.patchUpdateCheck === false) return { ok: false, disabled: true, error: 'disabled' };
    try {
      const req = typeof rawPayload === 'string' ? JSON.parse(rawPayload) : rawPayload;
      return await runPatchUpdateCheck(req && typeof req === 'object' ? req : {});
    } catch (err) {
      return { ok: false, error: String((err && err.message) || err || 'check_error') };
    }
  });

  ipcMain.handle('v10:patch-update:stage', async (event, rawPayload) => {
    if (!activeConfig.enabled || activeConfig.modules?.patchUpdateCheck === false) return { ok: false, disabled: true, error: 'disabled' };
    try {
      const req = typeof rawPayload === 'string' ? JSON.parse(rawPayload) : rawPayload;
      return await stagePatchUpdateFromGitHub(req && typeof req === 'object' ? req : {}, event?.sender);
    } catch (err) {
      return { ok: false, error: String((err && err.message) || err || 'stage_error') };
    }
  });

  ipcMain.handle('v10:patch-update:apply-restart', async () => {
    if (!activeConfig.enabled || activeConfig.modules?.patchUpdateCheck === false) return { ok: false, disabled: true, error: 'disabled' };
    if (!stagedPatchUpdate || !fs.existsSync(stagedPatchUpdate.scriptPath) || !fs.existsSync(stagedPatchUpdate.repoRoot)) {
      return { ok: false, error: 'not_staged' };
    }
    try {
      const s = stagedPatchUpdate;
      const child = spawn(
        '/bin/sh',
        [s.scriptPath, String(process.pid), s.targetAppPath, s.repoRoot, s.stageDir, PATCH_SELF_UPDATE_LOG, s.pythonBin],
        {
          detached: true,
          stdio: 'ignore',
          env: {
            PATH: '/usr/bin:/bin:/usr/sbin:/sbin',
            HOME: os.homedir(),
            LANG: 'en_US.UTF-8',
            LC_ALL: 'en_US.UTF-8',
            PYTHONUTF8: '1'
          }
        }
      );
      child.unref();
      restartingForPatchUpdate = true;
      setTimeout(() => {
        try { app.quit(); } catch {}
      }, 150);
      return { ok: true, restarting: true };
    } catch (err) {
      return { ok: false, error: String((err && err.message) || err || 'apply_error') };
    }
  });

  ipcMain.handle('v10:patch-update:open-url', async (_event, rawPayload) => {
    try {
      const req = typeof rawPayload === 'string' ? JSON.parse(rawPayload) : rawPayload;
      const urlStr = String(req?.url || PATCH_RELEASES_PAGE).trim();
      if (!isAllowedPatchDownloadUrl(urlStr)) {
        return { ok: false, error: 'blocked_url' };
      }
      if (shell && typeof shell.openExternal === 'function') {
        await shell.openExternal(urlStr);
      } else if (process.platform === 'darwin') {
        const c = spawn('open', [urlStr], { detached: true, stdio: 'ignore' });
        c.unref();
      }
      return { ok: true };
    } catch (err) {
      return { ok: false, error: String((err && err.message) || err || 'open_url_error') };
    }
  });

  // 应用启动 5 秒后后台静默检查一次新版本（遵循 6 小时节流与 autoCheckPatchUpdates 配置）
  if (activeConfig.enabled && activeConfig.autoCheckPatchUpdates !== false && activeConfig.modules?.patchUpdateCheck !== false) {
    const startupTimer = setTimeout(() => {
      void runPatchUpdateCheck({ force: false }).then((res) => {
        if (res && res.ok && res.hasUpdate && webContents && typeof webContents.getAllWebContents === 'function') {
          for (const wc of webContents.getAllWebContents()) {
            try {
              if (!wc.isDestroyed()) wc.send('v10:patch-update:available', res);
            } catch {}
          }
        }
      }).catch(() => {});
    }, 5000);
    if (startupTimer && typeof startupTimer.unref === 'function') startupTimer.unref();
  }

  // 加载可选私人扩展后端 (patch_user/backend_addons.cjs)，公开版无此文件时零开销跳过
  try {
    const userAddonsPath = path.join(USER_DIR, 'backend_addons.cjs');
    if (fs.existsSync(userAddonsPath)) {
      const addonMod = require(userAddonsPath);
      if (addonMod && typeof addonMod.initUserBackendAddons === 'function') {
        addonMod.initUserBackendAddons({
          ipcMain,
          webContents,
          app,
          shell,
          activeConfig,
          LOCAL_ENDPOINT,
          USER_DIR,
          readUserBundle,
        });
      }
    }
  } catch (addonErr) {
    console.error('[Antigravity Patch User Backend Addons Error]', addonErr);
  }

  // 监听 ~/.gemini/antigravity/patch_user 目录热更新（800ms 防抖，去重推）
  try {
    fs.mkdirSync(USER_DIR, { recursive: true });
    let watchTimer = null;
    const initialBundle = readUserBundle();
    lastBundleDigest = crypto.createHash('sha1').update(JSON.stringify(initialBundle)).digest('hex');

    const watcher = fs.watch(USER_DIR, { persistent: false }, (_evType, filename) => {
      if (filename && String(filename).includes('.tmp')) return;
      if (watchTimer) clearTimeout(watchTimer);
      watchTimer = setTimeout(() => {
        watchTimer = null;
        try {
          const nextBundle = readUserBundle();
          const digest = crypto.createHash('sha1').update(JSON.stringify(nextBundle)).digest('hex');
          if (digest === lastBundleDigest) return;
          lastBundleDigest = digest;
          for (const wc of webContents.getAllWebContents()) {
            try {
              if (!wc.isDestroyed()) wc.send('v10:user-config:updated', nextBundle);
            } catch {}
          }
          for (const sub of subscribers.values()) {
            syncForSubscriber(sub, true);
          }
        } catch {}
      }, 800);
      if (typeof watchTimer.unref === 'function') watchTimer.unref();
    });
    if (watcher && typeof watcher.unref === 'function') watcher.unref();
  } catch {}
}
"""

    native_addons_slice = r"""
// ============================================================================
// 原生无 CDP 内联 Diff 与 Omni 侧边栏本地预览后端（专为 antigravity-zh-enhanced 轻量重写）
// ============================================================================
const AG_SENSITIVE_BASENAMES = new Set([
  '.env', '.env.local', '.env.production', '.env.development', '.env.secret',
  'secrets.json', 'credentials.json', 'auth.json', 'token.json', 'oauth_creds.json',
  'google_accounts.json', 'state.vscdb', '.npmrc', '.pypirc', '.git-credentials',
  '.netrc', 'kubeconfig', 'id_rsa', 'id_ed25519', 'id_ecdsa', 'id_dsa',
  'cookies', 'cookies-journal', 'login data', 'local state', 'web data', 'mcp_config.json',
]);
const AG_SENSITIVE_EXTS = new Set(['.pem', '.key', '.p12', '.pfx', '.jks', '.keystore', '.kdbx']);
const AG_SENSITIVE_DIRS = new Set(['.ssh', '.gnupg', '.aws', '.kube']);
const AG_BLOCKED_EXEC_EXTS = new Set(['.app', '.command', '.sh', '.bash', '.zsh', '.bat', '.cmd', '.ps1', '.exe', '.msi', '.dmg', '.pkg', '.scr', '.vbs', '.lnk']);

const AG_MIME_MAP = Object.freeze({
  '.txt': 'text/plain; charset=utf-8', '.log': 'text/plain; charset=utf-8', '.md': 'text/markdown; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.cjs': 'text/javascript; charset=utf-8', '.ts': 'text/typescript; charset=utf-8', '.tsx': 'text/typescript; charset=utf-8',
  '.jsx': 'text/javascript; charset=utf-8', '.py': 'text/x-python; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.html': 'text/html; charset=utf-8', '.htm': 'text/html; charset=utf-8', '.xml': 'application/xml; charset=utf-8',
  '.yaml': 'text/yaml; charset=utf-8', '.yml': 'text/yaml; charset=utf-8', '.toml': 'text/plain; charset=utf-8',
  '.sql': 'text/plain; charset=utf-8', '.sh': 'text/plain; charset=utf-8', '.rs': 'text/plain; charset=utf-8',
  '.go': 'text/plain; charset=utf-8', '.java': 'text/plain; charset=utf-8', '.c': 'text/plain; charset=utf-8',
  '.cpp': 'text/plain; charset=utf-8', '.h': 'text/plain; charset=utf-8', '.swift': 'text/plain; charset=utf-8',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif',
  '.bmp': 'image/bmp', '.ico': 'image/x-icon', '.avif': 'image/avif', '.svg': 'image/svg+xml',
  '.pdf': 'application/pdf',
  '.mp4': 'video/mp4', '.webm': 'video/webm', '.mov': 'video/quicktime', '.m4v': 'video/mp4',
  '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.ogg': 'audio/ogg', '.m4a': 'audio/mp4', '.flac': 'audio/flac',
});

function isAgBlockedUnc(raw) {
  const s = String(raw || '').trim();
  return /^(\\\\|\/\/)[^/\\]/.test(s) || /^file:\/\/(?!localhost\/|\/)/i.test(s);
}

function isAgSensitivePath(absPath) {
  const norm = String(absPath || '').replace(/\\/g, '/');
  if (!norm || norm.includes('\0')) return true;
  const low = norm.toLowerCase();
  const base = path.basename(low);
  if (AG_SENSITIVE_BASENAMES.has(base) || base.startsWith('.env.')) return true;
  const ext = path.extname(base);
  if (AG_SENSITIVE_EXTS.has(ext)) return true;
  const segs = low.split('/').filter(Boolean);
  for (let i = 0; i < segs.length; i++) {
    if (AG_SENSITIVE_DIRS.has(segs[i])) return true;
    if (segs[i] === '.git' && i < segs.length - 1) return true;
  }
  if (/^\/(?:etc|private\/etc|var\/db|system\/library)\//.test(low)) return true;
  return false;
}

function resolveAgLocalPath(rawInput, workspaceHint = '') {
  let s = String(rawInput || '').trim();
  if (!s || s.length > 2048 || /[\x00-\x1f\x7f]/.test(s)) return { ok: false, error: 'invalid_uri' };
  if (isAgBlockedUnc(s)) return { ok: false, blocked: true, error: 'blocked_unc' };
  if (/^file:\/\//i.test(s)) {
    try {
      const u = new URL(s);
      u.hash = '';
      u.search = '';
      s = fileURLToPath(u);
    } catch {
      return { ok: false, error: 'invalid_uri' };
    }
  } else {
    s = s.replace(/#L\d+(?:C\d+)?(?:-L?\d+(?:C\d+)?)?$/i, '').replace(/:\d+(?::\d+)?$/, '');
    if (s.startsWith('~/')) s = path.join(os.homedir(), s.slice(2));
    else if (!path.isAbsolute(s) && workspaceHint && path.isAbsolute(workspaceHint)) {
      s = path.resolve(workspaceHint, s);
    }
  }
  if (!path.isAbsolute(s)) return { ok: false, error: 'not_absolute' };
  const parts = s.replace(/\\/g, '/').split('/');
  if (parts.includes('..')) return { ok: false, blocked: true, error: 'blocked_traversal' };
  const clean = path.normalize(s);
  if (isAgSensitivePath(clean)) return { ok: false, blocked: true, error: 'blocked_sensitive' };
  return { ok: true, absPath: clean };
}

function execAgGitSafe(args, cwd, timeoutMs = 3500) {
  return new Promise((resolve) => {
    execFile(
      'git',
      ['-c', 'protocol.ext.allow=never', '-c', 'core.fsmonitor=false', '-c', 'submodule.recurse=false', ...args],
      { cwd, encoding: 'utf8', timeout: timeoutMs, maxBuffer: 512 * 1024, windowsHide: true },
      (err, stdout) => {
        if (err) resolve({ ok: false, stdout: '', error: err.message || 'git_error' });
        else resolve({ ok: true, stdout: String(stdout || '') });
      }
    );
  });
}

function parseAgUnifiedDiff(diffText, maxLines = 120) {
  const rawLines = String(diffText || '').split(/\r?\n/);
  const lines = [];
  let additions = 0;
  let deletions = 0;
  let oldLn = 0;
  let newLn = 0;
  let inHunk = false;
  let totalLines = 0;
  const trunc = (t) => (t.length > 260 ? t.slice(0, 260) + '…' : t);

  for (let i = 0; i < rawLines.length; i++) {
    const ln = rawLines[i];
    if (ln.startsWith('Binary files ') || ln === 'GIT binary patch') {
      return { isBinary: true, additions: 0, deletions: 0, truncated: false, totalLines: 0, lines: [] };
    }
    const hm = /^@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@(.*)$/.exec(ln);
    if (hm) {
      inHunk = true;
      oldLn = parseInt(hm[1], 10) || 1;
      newLn = parseInt(hm[2], 10) || 1;
      totalLines++;
      if (lines.length < maxLines) lines.push({ kind: 'hunk', oldLine: null, newLine: null, text: trunc(ln) });
      continue;
    }
    if (!inHunk) continue;
    if (ln.startsWith('+') && !ln.startsWith('+++')) {
      additions++;
      totalLines++;
      if (lines.length < maxLines) lines.push({ kind: 'add', oldLine: null, newLine: newLn, text: trunc(ln.slice(1)) });
      newLn++;
    } else if (ln.startsWith('-') && !ln.startsWith('---')) {
      deletions++;
      totalLines++;
      if (lines.length < maxLines) lines.push({ kind: 'del', oldLine: oldLn, newLine: null, text: trunc(ln.slice(1)) });
      oldLn++;
    } else if (ln.startsWith(' ')) {
      totalLines++;
      if (lines.length < maxLines) lines.push({ kind: 'ctx', oldLine: oldLn, newLine: newLn, text: trunc(ln.slice(1)) });
      oldLn++;
      newLn++;
    }
  }
  return { isBinary: false, additions, deletions, truncated: totalLines > lines.length, totalLines, lines };
}

const agInlineDiffCache = new Map();
async function readAgInlineDiff(rawUri, opts = {}) {
  const resolved = resolveAgLocalPath(rawUri);
  if (!resolved.ok) return { ok: false, error: resolved.error, blocked: Boolean(resolved.blocked) };
  const expand = Boolean(opts.expand);
  const maxLines = expand ? 1200 : 120;
  const maxReadBytes = expand ? 128 * 1024 : 28 * 1024;
  let realFile = '';
  let stat = null;
  try {
    realFile = fs.realpathSync(resolved.absPath);
    if (isAgSensitivePath(realFile)) return { ok: false, blocked: true, error: 'blocked_sensitive' };
    stat = fs.statSync(realFile);
    if (!stat.isFile()) return { ok: false, error: 'not_a_file' };
  } catch {
    return { ok: false, error: 'not_found' };
  }

  const cacheKey = `${realFile}|${stat.mtimeMs}|${expand ? 1 : 0}`;
  const cached = agInlineDiffCache.get(cacheKey);
  if (cached && Date.now() - cached.at < 5000) return cached.val;

  const fileName = path.basename(realFile);
  const dir = path.dirname(realFile);
  let out = null;

  const rootRes = await execAgGitSafe(['rev-parse', '--show-toplevel'], dir, 2200);
  if (rootRes.ok && rootRes.stdout.trim()) {
    try {
      const repoRoot = fs.realpathSync(rootRes.stdout.trim());
      const rel = path.relative(repoRoot, realFile);
      if (rel && !rel.startsWith('..') && !path.isAbsolute(rel)) {
        const relPosix = rel.replace(/\\/g, '/');
        let diffRes = await execAgGitSafe(['diff', '--no-color', '--no-ext-diff', '-U3', 'HEAD', '--', relPosix], repoRoot, 3500);
        if (!diffRes.ok || !diffRes.stdout.trim()) {
          diffRes = await execAgGitSafe(['diff', '--no-color', '--no-ext-diff', '-U3', '--', relPosix], repoRoot, 3500);
        }
        if (diffRes.ok && diffRes.stdout.trim()) {
          const parsed = parseAgUnifiedDiff(diffRes.stdout, maxLines);
          if (parsed.isBinary) {
            out = { ok: false, error: 'binary' };
          } else if (parsed.lines.length > 0) {
            out = { ok: true, source: 'git', fileName, absPath: realFile, ...parsed };
          }
        }
      }
    } catch {}
  }

  if (!out) {
    // 非 Git 改动或新建未跟踪文件：只读展示文件前 N 行作为预览快照
    try {
      const fd = fs.openSync(realFile, 'r');
      const len = Math.min(stat.size, maxReadBytes);
      const buf = Buffer.alloc(len);
      const readLen = fs.readSync(fd, buf, 0, len, 0);
      fs.closeSync(fd);
      const slice = buf.subarray(0, readLen);
      for (let i = 0; i < Math.min(slice.length, 4096); i++) {
        if (slice[i] === 0) return { ok: false, error: 'binary' };
      }
      const textLines = slice.toString('utf8').split(/\r?\n/);
      const isCreated = Boolean(opts.hints && opts.hints.isCreated);
      const kind = isCreated ? 'add' : 'ctx';
      const capped = textLines.slice(0, maxLines).map((t, idx) => ({
        kind,
        oldLine: isCreated ? null : idx + 1,
        newLine: idx + 1,
        text: t.length > 260 ? t.slice(0, 260) + '…' : t,
      }));
      out = {
        ok: true,
        source: isCreated ? 'created' : 'snapshot',
        fileName,
        absPath: realFile,
        additions: isCreated ? capped.length : 0,
        deletions: 0,
        truncated: textLines.length > capped.length || stat.size > maxReadBytes,
        totalLines: textLines.length,
        lines: capped,
      };
    } catch {
      out = { ok: false, error: 'read_error' };
    }
  }

  if (agInlineDiffCache.size >= 48) {
    const oldest = agInlineDiffCache.keys().next().value;
    if (oldest !== undefined) agInlineDiffCache.delete(oldest);
  }
  agInlineDiffCache.set(cacheKey, { at: Date.now(), val: out });
  return out;
}

function detectAgPreviewKind(filePath) {
  const ext = path.extname(String(filePath || '')).toLowerCase();
  if (ext === '.md' || ext === '.markdown') return 'markdown';
  if (ext === '.html' || ext === '.htm') return 'html';
  if (ext === '.svg') return 'svg';
  if (['.png', '.jpg', '.jpeg', '.webp', '.gif', '.bmp', '.ico', '.avif'].includes(ext)) return 'image';
  if (ext === '.pdf') return 'pdf';
  if (['.mp4', '.webm', '.mov', '.m4v'].includes(ext)) return 'video';
  if (['.mp3', '.wav', '.ogg', '.m4a', '.flac'].includes(ext)) return 'audio';
  return 'text';
}

function escapeAgHtml(str) {
  return String(str || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function renderAgOmniViewerHtml({ absPath, fileName, kind, size, streamUrl, textContent, truncated, theme, lang }) {
  const isLight = theme === 'light';
  const isEn = String(lang || '').toLowerCase().startsWith('en');
  const t = isEn
    ? { copy: 'Copy', copied: 'Copied', wrap: 'Wrap', raw: 'Source', preview: 'Preview', truncated: 'Preview truncated (showing head)', zoomIn: '+', zoomOut: '-', reset: 'Fit' }
    : { copy: '复制', copied: '已复制', wrap: '换行', raw: '源码', preview: '预览', truncated: '文件较大，当前仅显示前部预览', zoomIn: '+', zoomOut: '-', reset: '适应' };
  const safeName = escapeAgHtml(fileName);
  const safePath = escapeAgHtml(absPath);
  const sizeStr = size >= 1048576 ? `${(size / 1048576).toFixed(1)} MB` : size >= 1024 ? `${(size / 1024).toFixed(1)} KB` : `${size} B`;
  const payloadJson = JSON.stringify({ kind, streamUrl, textContent: textContent || '', truncated: Boolean(truncated), t }).replace(/</g, '\\u003c');

  return `<!doctype html>
<html lang="${isEn ? 'en' : 'zh-CN'}" data-theme="${isLight ? 'light' : 'dark'}">
<head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${safeName} · Preview</title>
<style>
:root{--bg:${isLight ? '#faf9f7' : '#121316'};--bar:${isLight ? '#f2f0ec' : '#191b20'};--fg:${isLight ? '#1f2328' : '#e6edf3'};--mut:${isLight ? '#656d76' : '#8b949e'};--bd:${isLight ? 'rgba(31,35,40,.12)' : 'rgba(255,255,255,.11)'};--ac:${isLight ? '#2563eb' : '#60a5fa'};--code:${isLight ? '#f4f2ee' : '#1a1d24'};}
*{box-sizing:border-box}html,body{margin:0;padding:0;height:100%;background:var(--bg);color:var(--fg);font:13px/1.55 -apple-system,BlinkMacSystemFont,"PingFang SC","Segoe UI",sans-serif;}
#app{display:flex;flex-direction:column;height:100%;}
header{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:7px 12px;background:var(--bar);border-bottom:1px solid var(--bd);flex-shrink:0;}
.left{display:flex;align-items:center;gap:8px;min-width:0;}
.badge{font:600 10px/1 ui-monospace,SFMono-Regular,Menlo,monospace;padding:3px 6px;border-radius:5px;background:color-mix(in srgb,var(--ac) 16%,transparent);color:var(--ac);text-transform:uppercase;flex-shrink:0;}
.fname{font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}
.meta{font-size:11px;color:var(--mut);flex-shrink:0;}
.tools{display:flex;align-items:center;gap:5px;flex-shrink:0;}
button{height:24px;padding:0 8px;border-radius:6px;border:1px solid var(--bd);background:transparent;color:var(--fg);font-size:11.5px;cursor:pointer;}
button:hover{background:color-mix(in srgb,var(--fg) 8%,transparent);}
button.on{background:color-mix(in srgb,var(--ac) 18%,transparent);border-color:color-mix(in srgb,var(--ac) 40%,transparent);color:var(--ac);}
main{flex:1;min-height:0;overflow:auto;position:relative;}
.notice{padding:6px 12px;font-size:11.5px;color:var(--mut);border-bottom:1px solid var(--bd);background:color-mix(in srgb,var(--ac) 6%,transparent);}
pre.code{margin:0;padding:12px 0;font:12.5px/1.6 ui-monospace,SFMono-Regular,Menlo,Monaco,monospace;tab-size:2;}
.cl{display:flex;padding:0 12px 0 0;}.cl:hover{background:color-mix(in srgb,var(--fg) 4%,transparent);}
.ln{width:48px;padding-right:12px;text-align:right;color:var(--mut);user-select:none;flex-shrink:0;opacity:.75;}
.ct{flex:1;white-space:pre;min-width:0;}
pre.code.wrap .ct{white-space:pre-wrap;word-break:break-word;}
.md{max-width:860px;margin:0 auto;padding:18px 22px;line-height:1.7;}
.md h1,.md h2,.md h3{margin:1.1em 0 .45em;line-height:1.3;}.md h1{font-size:1.5em;border-bottom:1px solid var(--bd);padding-bottom:.25em;}.md h2{font-size:1.25em;}
.md code{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:.9em;padding:1px 5px;border-radius:4px;background:var(--code);}
.md pre{padding:12px;border-radius:8px;background:var(--code);overflow:auto;border:1px solid var(--bd);}.md pre code{padding:0;background:none;}
.md blockquote{margin:8px 0;padding:4px 12px;border-left:3px solid var(--ac);color:var(--mut);}
.media-wrap{display:flex;align-items:center;justify-content:center;min-height:100%;padding:20px;background-image:radial-gradient(var(--bd) 1px,transparent 1px);background-size:16px 16px;}
.media-wrap img{max-width:100%;max-height:calc(100vh - 80px);object-fit:contain;border-radius:6px;transition:transform .12s ease;}
iframe.frame{width:100%;height:100%;border:0;display:block;background:#fff;}
video,audio{max-width:94%;max-height:calc(100vh - 80px);border-radius:8px;}
</style>
</head>
<body>
<div id="app">
  <header>
    <div class="left" title="${safePath}">
      <span class="badge">${escapeAgHtml(kind)}</span>
      <span class="fname">${safeName}</span>
      <span class="meta">${escapeAgHtml(sizeStr)}</span>
    </div>
    <div class="tools" id="tools"></div>
  </header>
  <main id="stage"></main>
</div>
<script>
const P = ${payloadJson};
const stage = document.getElementById('stage');
const tools = document.getElementById('tools');
function esc(s){return String(s||'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');}
function addBtn(lbl, fn, cls){const b=document.createElement('button');b.textContent=lbl;if(cls)b.className=cls;b.onclick=fn;tools.appendChild(b);return b;}
function renderCode(text, wrap){
  stage.innerHTML='';
  if(P.truncated){const n=document.createElement('div');n.className='notice';n.textContent=P.t.truncated;stage.appendChild(n);}
  const pre=document.createElement('pre');pre.className='code'+(wrap?' wrap':'');
  const lines=String(text||'').split(/\\r?\\n/);
  const frag=document.createDocumentFragment();
  for(let i=0;i<lines.length;i++){
    const row=document.createElement('div');row.className='cl';
    const ln=document.createElement('span');ln.className='ln';ln.textContent=String(i+1);
    const ct=document.createElement('span');ct.className='ct';ct.textContent=lines[i];
    row.appendChild(ln);row.appendChild(ct);frag.appendChild(row);
  }
  pre.appendChild(frag);stage.appendChild(pre);return pre;
}
function renderMd(md){
  stage.innerHTML='';
  const div=document.createElement('div');div.className='md';
  let s=esc(md);
  s=s.replace(/\\x60\\x60\\x60([\\w-]*)\\n([\\s\\S]*?)\\x60\\x60\\x60/g,(_,l,c)=>'<pre><code>'+c+'</code></pre>');
  s=s.replace(/^### (.+)$/gm,'<h3>$1</h3>').replace(/^## (.+)$/gm,'<h2>$1</h2>').replace(/^# (.+)$/gm,'<h1>$1</h1>');
  s=s.replace(/^&gt; (.+)$/gm,'<blockquote>$1</blockquote>');
  s=s.replace(/\\*\\*([^*]+)\\*\\*/g,'<strong>$1</strong>').replace(/\\x60([^\\x60]+)\\x60/g,'<code>$1</code>');
  s=s.replace(/^[-*] (.+)$/gm,'<li>$1</li>').replace(/(<li>.*<\\/li>\\n?)+/g,m=>'<ul>'+m+'</ul>');
  s=s.replace(/\\n{2,}/g,'</p><p>');
  div.innerHTML='<p>'+s+'</p>';stage.appendChild(div);
}
if(P.kind==='image'||P.kind==='svg'){
  let zoom=1;
  const wrap=document.createElement('div');wrap.className='media-wrap';
  const img=document.createElement('img');img.src=P.streamUrl;wrap.appendChild(img);stage.appendChild(wrap);
  const applyZ=()=>{img.style.transform=zoom===1?'':'scale('+zoom+')';};
  addBtn(P.t.zoomOut,()=>{zoom=Math.max(0.25,zoom-0.25);applyZ();});
  addBtn(P.t.reset,()=>{zoom=1;applyZ();});
  addBtn(P.t.zoomIn,()=>{zoom=Math.min(4,zoom+0.25);applyZ();});
}else if(P.kind==='video'||P.kind==='audio'){
  const wrap=document.createElement('div');wrap.className='media-wrap';
  const el=document.createElement(P.kind);el.controls=true;el.src=P.streamUrl;wrap.appendChild(el);stage.appendChild(wrap);
}else if(P.kind==='pdf'){
  const ifr=document.createElement('iframe');ifr.className='frame';ifr.src=P.streamUrl;stage.appendChild(ifr);
}else if(P.kind==='html'){
  let mode='preview';
  const draw=()=>{
    stage.innerHTML='';
    if(mode==='preview'){const ifr=document.createElement('iframe');ifr.className='frame';ifr.setAttribute('sandbox','allow-scripts');ifr.src=P.streamUrl;stage.appendChild(ifr);}
    else renderCode(P.textContent,true);
  };
  const b=addBtn(P.t.raw,()=>{mode=mode==='preview'?'raw':'preview';b.textContent=mode==='preview'?P.t.raw:P.t.preview;draw();});
  addBtn(P.t.copy,()=>{navigator.clipboard?.writeText(P.textContent);});
  draw();
}else if(P.kind==='markdown'){
  let mode='preview';
  const draw=()=>{if(mode==='preview')renderMd(P.textContent);else renderCode(P.textContent,true);};
  const b=addBtn(P.t.raw,()=>{mode=mode==='preview'?'raw':'preview';b.textContent=mode==='preview'?P.t.raw:P.t.preview;draw();});
  addBtn(P.t.copy,()=>{navigator.clipboard?.writeText(P.textContent);});
  draw();
}else{
  let wrap=false;
  let pre=renderCode(P.textContent,wrap);
  const wb=addBtn(P.t.wrap,()=>{wrap=!wrap;wb.className=wrap?'on':'';pre.className='code'+(wrap?' wrap':'');});
  const cb=addBtn(P.t.copy,()=>{navigator.clipboard?.writeText(P.textContent);cb.textContent=P.t.copied;setTimeout(()=>cb.textContent=P.t.copy,1200);});
}
</script>
</body></html>`;
}

class AgOmniPreviewServer {
  constructor(opts = {}) {
    this.shell = opts.shell || null;
    this.token = crypto.randomBytes(32).toString('hex');
    this.server = null;
    this.port = 0;
    this.baseUrl = '';
    this.sockets = new Set();
  }
  get running() { return Boolean(this.server && this.port > 0); }
  getInfo() { return { ok: this.running, baseUrl: this.baseUrl, token: this.token, port: this.port }; }
  _matchToken(provided) {
    const a = Buffer.from(this.token, 'utf8');
    const b = Buffer.from(String(provided || ''), 'utf8');
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  }
  async start() {
    if (this.running) return this.getInfo();
    const srv = http.createServer((req, res) => void this._handleHttp(req, res));
    srv.on('connection', (sock) => {
      this.sockets.add(sock);
      sock.on('close', () => this.sockets.delete(sock));
    });
    await new Promise((resolve, reject) => {
      srv.once('error', reject);
      srv.listen(0, '127.0.0.1', () => { srv.removeListener('error', reject); resolve(); });
    });
    const addr = srv.address();
    this.server = srv;
    this.port = addr && typeof addr === 'object' ? addr.port : 0;
    this.baseUrl = `http://127.0.0.1:${this.port}`;
    return this.getInfo();
  }
  async stop() {
    const srv = this.server;
    this.server = null;
    this.port = 0;
    this.baseUrl = '';
    for (const sock of this.sockets) { try { sock.destroy(); } catch {} }
    this.sockets.clear();
    if (srv) await new Promise((r) => srv.close(() => r()));
  }
  _sendText(res, code, body, ct = 'application/json; charset=utf-8', extra = {}) {
    if (res.headersSent) return;
    const buf = Buffer.from(body, 'utf8');
    res.writeHead(code, { 'Content-Type': ct, 'Content-Length': buf.length, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', ...extra });
    res.end(buf);
  }
  async _handleHttp(req, res) {
    try {
      const host = String(req.headers.host || '').trim().toLowerCase();
      if (host !== `127.0.0.1:${this.port}` && host !== '127.0.0.1') {
        return this._sendText(res, 403, JSON.stringify({ ok: false, error: 'invalid_host' }));
      }
      const u = new URL(req.url || '/', this.baseUrl);
      if (!this._matchToken(u.searchParams.get('token'))) {
        return this._sendText(res, 403, JSON.stringify({ ok: false, error: 'forbidden' }));
      }
      const rawPath = u.searchParams.get('path') || '';
      const resolved = resolveAgLocalPath(rawPath);
      if (!resolved.ok) return this._sendText(res, resolved.blocked ? 403 : 400, JSON.stringify({ ok: false, error: resolved.error }));
      let realTarget = '';
      let st = null;
      try {
        realTarget = fs.realpathSync(resolved.absPath);
        if (isAgSensitivePath(realTarget)) return this._sendText(res, 403, JSON.stringify({ ok: false, error: 'blocked_sensitive' }));
        st = fs.statSync(realTarget);
        if (!st.isFile()) return this._sendText(res, 400, JSON.stringify({ ok: false, error: 'not_a_file' }));
      } catch {
        return this._sendText(res, 404, JSON.stringify({ ok: false, error: 'not_found' }));
      }
      if (u.pathname === '/stream') {
        const ext = path.extname(realTarget).toLowerCase();
        const mime = AG_MIME_MAP[ext] || 'application/octet-stream';
        const headers = { 'Content-Type': mime, 'Accept-Ranges': 'bytes', 'Cache-Control': 'private, max-age=0', 'X-Content-Type-Options': 'nosniff' };
        if (ext === '.html' || ext === '.htm') {
          delete headers['X-Content-Type-Options'];
          headers['Content-Security-Policy'] = "sandbox allow-scripts; connect-src 'none'; form-action 'none'; navigate-to 'none'";
        } else if (ext === '.svg') {
          headers['Content-Security-Policy'] = "default-src 'none'; style-src 'unsafe-inline'; sandbox";
        }
        const range = req.headers.range;
        if (range && /^bytes=(\d*)-(\d*)$/.test(range)) {
          const [, rs, re] = /^bytes=(\d*)-(\d*)$/.exec(range);
          const start = rs ? parseInt(rs, 10) : Math.max(0, st.size - (parseInt(re, 10) || 0));
          const end = re ? Math.min(st.size - 1, parseInt(re, 10)) : st.size - 1;
          if (start > end || start >= st.size) {
            res.writeHead(416, { 'Content-Range': `bytes */${st.size}` });
            return res.end();
          }
          res.writeHead(206, { ...headers, 'Content-Range': `bytes ${start}-${end}/${st.size}`, 'Content-Length': end - start + 1 });
          return fs.createReadStream(realTarget, { start, end }).pipe(res);
        }
        res.writeHead(200, { ...headers, 'Content-Length': st.size });
        return fs.createReadStream(realTarget).pipe(res);
      }
      if (u.pathname === '/viewer') {
        const kind = detectAgPreviewKind(realTarget);
        const theme = u.searchParams.get('theme') === 'light' ? 'light' : 'dark';
        const lang = u.searchParams.get('lang') || 'zh-CN';
        const streamUrl = `${this.baseUrl}/stream?token=${encodeURIComponent(this.token)}&path=${encodeURIComponent(realTarget)}`;
        let textContent = '';
        let truncated = false;
        if (kind === 'text' || kind === 'markdown' || kind === 'html') {
          const maxBytes = 512 * 1024;
          const fd = fs.openSync(realTarget, 'r');
          const buf = Buffer.alloc(Math.min(st.size, maxBytes));
          const n = fs.readSync(fd, buf, 0, buf.length, 0);
          fs.closeSync(fd);
          textContent = buf.subarray(0, n).toString('utf8');
          truncated = st.size > maxBytes;
        }
        const html = renderAgOmniViewerHtml({ absPath: realTarget, fileName: path.basename(realTarget), kind, size: st.size, streamUrl, textContent, truncated, theme, lang });
        return this._sendText(res, 200, html, 'text/html; charset=utf-8', {
          'Content-Security-Policy': "default-src 'self' data: blob:; script-src 'unsafe-inline' 'self'; style-src 'unsafe-inline' 'self'; img-src 'self' data: blob: http: https:; media-src 'self' data: blob:; frame-src 'self' blob: data:; object-src 'none'; base-uri 'none'",
        });
      }
      return this._sendText(res, 404, JSON.stringify({ ok: false, error: 'not_found' }));
    } catch {
      return this._sendText(res, 500, JSON.stringify({ ok: false, error: 'internal_error' }));
    }
  }
  async handleRpc(action, params = {}) {
    const act = String(action || '').trim();
    if (act === 'getServerInfo') return this.getInfo();
    if (act === 'inspectPath') {
      const res = resolveAgLocalPath(params.path || params.rawPath || '', params.workspaceHint || '');
      if (!res.ok) return { ok: false, error: res.error, blocked: Boolean(res.blocked) };
      try {
        const real = fs.realpathSync(res.absPath);
        if (isAgSensitivePath(real)) return { ok: false, blocked: true, error: 'blocked_sensitive' };
        const st = fs.statSync(real);
        const kind = st.isFile() ? detectAgPreviewKind(real) : 'directory';
        const theme = params.theme === 'light' ? 'light' : 'dark';
        const lang = params.lang || 'zh-CN';
        const viewerUrl = st.isFile()
          ? `${this.baseUrl}/viewer?token=${encodeURIComponent(this.token)}&path=${encodeURIComponent(real)}&theme=${theme}&lang=${encodeURIComponent(lang)}`
          : '';
        return { ok: true, exists: true, isFile: st.isFile(), isDir: st.isDirectory(), absPath: real, fileName: path.basename(real), kind, size: st.size, viewerUrl };
      } catch {
        return { ok: false, exists: false, error: 'not_found' };
      }
    }
    if (act === 'revealInFolder') {
      const res = resolveAgLocalPath(params.path || params.rawPath || '', params.workspaceHint || '');
      if (!res.ok) return { ok: false, error: res.error };
      try {
        const real = fs.realpathSync(res.absPath);
        if (this.shell && typeof this.shell.showItemInFolder === 'function') {
          this.shell.showItemInFolder(real);
        } else if (process.platform === 'darwin') {
          const st = fs.statSync(real);
          const child = spawn('open', st.isDirectory() ? [real] : ['-R', real], { detached: true, stdio: 'ignore' });
          child.unref();
        }
        return { ok: true, absPath: real };
      } catch {
        return { ok: false, error: 'not_found' };
      }
    }
    if (act === 'openExternal') {
      const raw = String(params.target || params.url || params.path || '').trim();
      if (!raw || /[\x00-\x1f\x7f]/.test(raw)) return { ok: false, blocked: true, error: 'invalid_target' };
      if (/^https?:\/\//i.test(raw) || /^mailto:/i.test(raw)) {
        if (this.shell && typeof this.shell.openExternal === 'function') await this.shell.openExternal(raw);
        else if (process.platform === 'darwin') { const c = spawn('open', [raw], { detached: true, stdio: 'ignore' }); c.unref(); }
        return { ok: true, kind: 'url', target: raw };
      }
      const res = resolveAgLocalPath(raw, params.workspaceHint || '');
      if (!res.ok) return { ok: false, blocked: Boolean(res.blocked), error: res.error };
      try {
        const real = fs.realpathSync(res.absPath);
        if (isAgSensitivePath(real) || AG_BLOCKED_EXEC_EXTS.has(path.extname(real).toLowerCase())) {
          return { ok: false, blocked: true, error: 'blocked_file' };
        }
        if (this.shell && typeof this.shell.openPath === 'function') await this.shell.openPath(real);
        else if (process.platform === 'darwin') { const c = spawn('open', [real], { detached: true, stdio: 'ignore' }); c.unref(); }
        return { ok: true, kind: 'file', target: real };
      } catch {
        return { ok: false, error: 'not_found' };
      }
    }
    return { ok: false, error: `unknown_action:${act}` };
  }
}

"""

    patch_updater_slice = r"""
const PATCH_REPO_OWNER = 'ChipsWang1226';
const PATCH_REPO_NAME = 'antigravity-zh-enhanced';
const PATCH_RELEASES_API = `https://api.github.com/repos/${PATCH_REPO_OWNER}/${PATCH_REPO_NAME}/releases/latest`;
const PATCH_RELEASES_ATOM = `https://github.com/${PATCH_REPO_OWNER}/${PATCH_REPO_NAME}/releases.atom`;
const PATCH_RAW_VERSION_URL = `https://raw.githubusercontent.com/${PATCH_REPO_OWNER}/${PATCH_REPO_NAME}/main/version.json`;
const PATCH_RELEASES_PAGE = `https://github.com/${PATCH_REPO_OWNER}/${PATCH_REPO_NAME}/releases`;
const PATCH_UPDATE_CHECK_CACHE = path.join(CACHE_DIR, 'patch-update-check.json');
const PATCH_SELF_UPDATE_LOG = path.join(CACHE_DIR, 'patch-self-update.log');
const PATCH_UPDATE_CHECK_TTL_MS = 6 * 60 * 60 * 1000;
const PATCH_MAX_ARCHIVE_BYTES = 80 * 1024 * 1024;

function parsePatchSemver(raw) {
  const s = String(raw || '').trim().replace(/^\d{8}-/, '');
  if (!s) return null;
  const m = s.match(/v?(\d+)\.(\d+)(?:\.(\d+))?/i);
  if (!m) return null;
  return [Number(m[1]), Number(m[2]), Number(m[3] || 0)];
}

function comparePatchSemver(a, b) {
  const pa = Array.isArray(a) ? a : parsePatchSemver(a);
  const pb = Array.isArray(b) ? b : parsePatchSemver(b);
  if (!pa || !pb) return 0;
  for (let i = 0; i < 3; i++) {
    if ((pa[i] || 0) !== (pb[i] || 0)) {
      return (pa[i] || 0) > (pb[i] || 0) ? 1 : -1;
    }
  }
  return 0;
}

function resolveCurrentPatchVersion() {
  const disp = '__PATCH_DISPLAY__';
  if (disp && !disp.startsWith('__PATCH_')) {
    return disp.replace(/^v/i, '');
  }
  const rtVer = readJsonSafe(path.join(RUNTIME_DIR, 'version.json'), null);
  if (rtVer && typeof rtVer.version === 'string' && rtVer.version) {
    return rtVer.version.replace(/^v/i, '');
  }
  const parsed = parsePatchSemver(BASE_VERSION);
  return parsed ? `${parsed[0]}.${parsed[1]}.${parsed[2]}` : '1.6';
}

function normalizePatchTag(rawTag) {
  const s = String(rawTag || '').trim();
  if (!s || s.length > 32) return '';
  if (!/^(?:v)?\d+\.\d+(?:\.\d+)?$/.test(s)) return '';
  return s.startsWith('v') ? s : `v${s}`;
}

function isAllowedPatchDownloadUrl(rawUrl) {
  const s = String(rawUrl || '').trim();
  if (!s || /[\x00-\x1f\x7f\s]/.test(s)) return false;
  try {
    let host = '';
    let pathname = '';
    if (typeof URL === 'function') {
      const u = new URL(s);
      if (u.protocol !== 'https:' || u.username || u.password) return false;
      host = String(u.hostname || '').toLowerCase();
      pathname = String(u.pathname || '');
    } else {
      const m = s.match(/^https:\/\/([a-z0-9.-]+)(\/[^?#]*)?(?:[?#].*)?$/i);
      if (!m || s.includes('@')) return false;
      host = String(m[1] || '').toLowerCase();
      pathname = String(m[2] || '/');
    }
    if (pathname.includes('..')) return false;
    if (host === 'codeload.github.com') {
      return pathname.startsWith(`/${PATCH_REPO_OWNER}/${PATCH_REPO_NAME}/zip/`);
    }
    if (host === 'github.com') {
      return pathname.startsWith(`/${PATCH_REPO_OWNER}/${PATCH_REPO_NAME}/`) || pathname === `/${PATCH_REPO_OWNER}/${PATCH_REPO_NAME}`;
    }
    if (host === 'api.github.com') {
      return pathname.startsWith(`/repos/${PATCH_REPO_OWNER}/${PATCH_REPO_NAME}/`);
    }
    if (host === 'objects.githubusercontent.com' || host === 'release-assets.githubusercontent.com') {
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

function extractTagArchiveCandidates(rawTag, explicitDownloadUrl = '') {
  const out = [];
  const pushIfAllowed = (u) => {
    if (u && isAllowedPatchDownloadUrl(u) && !out.includes(u)) out.push(u);
  };
  const norm = normalizePatchTag(rawTag);
  if (norm) {
    pushIfAllowed(`https://codeload.github.com/${PATCH_REPO_OWNER}/${PATCH_REPO_NAME}/zip/refs/tags/${encodeURIComponent(norm)}`);
    const ver = norm.replace(/^v/i, '');
    if (ver.split('.').length === 2) {
      pushIfAllowed(`https://codeload.github.com/${PATCH_REPO_OWNER}/${PATCH_REPO_NAME}/zip/refs/tags/${encodeURIComponent(`v${ver}.0`)}`);
    }
  }
  if (explicitDownloadUrl) pushIfAllowed(explicitDownloadUrl);
  return out;
}

function normalizePatchReleaseInfo(releaseObj, versionJsonObj, currentVerStr, currentBuildStr) {
  const curVer = String(currentVerStr || '1.6').replace(/^v/i, '');
  let latestTag = '';
  let latestDisplay = '';
  let latestVersion = '';
  let notes = '';
  let publishedAt = '';
  let releaseUrl = PATCH_RELEASES_PAGE;
  let downloadUrl = '';
  let source = '';

  if (releaseObj && typeof releaseObj === 'object' && releaseObj.tag_name) {
    latestTag = String(releaseObj.tag_name || '').trim();
    latestVersion = latestTag.replace(/^v/i, '');
    latestDisplay = latestTag.startsWith('v') ? latestTag : `v${latestTag}`;
    notes = String(releaseObj.body || '').trim().slice(0, 6000);
    publishedAt = String(releaseObj.published_at || releaseObj.created_at || '');
    if (isAllowedPatchDownloadUrl(releaseObj.html_url)) releaseUrl = String(releaseObj.html_url);
    const cands = extractTagArchiveCandidates(latestTag, releaseObj.zipball_url || '');
    downloadUrl = cands[0] || '';
    source = 'github-release';
  } else if (versionJsonObj && typeof versionJsonObj === 'object' && versionJsonObj.version) {
    const rawVer = String(versionJsonObj.version || '').trim().replace(/^v/i, '');
    const parts = rawVer.split('.');
    latestVersion = rawVer;
    latestTag = parts.length === 2 ? `v${rawVer}.0` : `v${rawVer}`;
    latestDisplay = String(versionJsonObj.display || latestTag);
    const hist = Array.isArray(versionJsonObj.history) ? versionJsonObj.history : [];
    const lastHist = hist.length ? hist[hist.length - 1] : null;
    notes = String((lastHist && lastHist.summary) || '').trim();
    releaseUrl = `${PATCH_RELEASES_PAGE}/tag/${encodeURIComponent(latestTag)}`;
    const cands = extractTagArchiveCandidates(latestTag, '');
    downloadUrl = cands[0] || '';
    source = 'raw-version-json';
  }

  const hasUpdate = Boolean(latestVersion && comparePatchSemver(latestVersion, curVer) > 0);
  return {
    hasUpdate,
    currentVersion: curVer,
    currentDisplay: curVer.startsWith('v') ? curVer : `v${curVer}`,
    currentBuildId: String(currentBuildStr || BASE_VERSION),
    latestTag,
    latestVersion,
    latestDisplay,
    publishedAt,
    notes,
    releasePageUrl: releaseUrl,
    downloadUrl,
    source
  };
}

function resolvePatchPython3Binary() {
  const candidates = ['/usr/bin/python3', '/opt/homebrew/bin/python3', '/usr/local/bin/python3'];
  for (const p of candidates) {
    try {
      if (fs.existsSync(p)) return p;
    } catch {}
  }
  return '/usr/bin/python3';
}

function buildPatchSelfUpdateShellScript() {
  return (
    [
      '#!/bin/sh',
      'PID="$1"',
      'TARGET="$2"',
      'REPO_DIR="$3"',
      'STAGE_DIR="$4"',
      'LOG_FILE="$5"',
      'PYTHON_BIN="$6"',
      'if [ -z "$LOG_FILE" ]; then LOG_FILE="/dev/null"; fi',
      'if [ -z "$PYTHON_BIN" ]; then PYTHON_BIN="/usr/bin/python3"; fi',
      '',
      'i=0',
      'while [ "$i" -lt 60 ]; do',
      '  if ! kill -0 "$PID" 2>/dev/null; then',
      '    break',
      '  fi',
      '  sleep 0.5',
      '  i=$((i + 1))',
      'done',
      '',
      '{',
      '  echo "[$(date \'+%Y-%m-%d %H:%M:%S\')] Patch self-update starting..."',
      '  echo "TARGET=$TARGET REPO_DIR=$REPO_DIR"',
      '  if [ -d "$TARGET" ] && [ -f "$REPO_DIR/antigravity_patcher.py" ]; then',
      '    PYTHONUTF8=1 "$PYTHON_BIN" -B "$REPO_DIR/antigravity_patcher.py" install --app-path "$TARGET"',
      '    echo "Install exit=$?"',
      '  else',
      '    echo "Missing TARGET or antigravity_patcher.py"',
      '  fi',
      '} >"$LOG_FILE" 2>&1 || true',
      '',
      'rm -rf "$STAGE_DIR" 2>/dev/null || true',
      'open -n "$TARGET" || open "$TARGET"',
      'exit 0'
    ].join('\n') + '\n'
  );
}

async function fetchJsonWithTimeout(urlStr, timeoutMs = 8000) {
  const resp = await fetch(urlStr, {
    method: 'GET',
    headers: {
      Accept: 'application/vnd.github+json, application/json',
      'User-Agent': `${PATCH_REPO_NAME}/__PATCH_DISPLAY__`
    },
    signal: typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function' ? AbortSignal.timeout(timeoutMs) : undefined
  });
  if (!resp.ok) {
    throw new Error(`HTTP ${resp.status}`);
  }
  return await resp.json();
}

async function fetchTextWithTimeout(urlStr, timeoutMs = 8000) {
  const resp = await fetch(urlStr, {
    method: 'GET',
    headers: {
      Accept: 'application/atom+xml, application/xml, text/plain, */*',
      'User-Agent': `${PATCH_REPO_NAME}/__PATCH_DISPLAY__`
    },
    signal: typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function' ? AbortSignal.timeout(timeoutMs) : undefined
  });
  if (!resp.ok) {
    throw new Error(`HTTP ${resp.status}`);
  }
  return await resp.text();
}

function decodeBasicXmlEntities(s) {
  return String(s || '')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&amp;/g, '&');
}

function parseGithubReleaseAtom(xmlText) {
  const src = String(xmlText || '');
  const entryMatch = src.match(/<entry>([\s\S]*?)<\/entry>/i);
  if (!entryMatch) return null;
  const entry = entryMatch[1];
  const linkMatch = entry.match(/<link[^>]*href="([^"]*\/releases\/tag\/([^"/]+))"[^>]*>/i);
  const idMatch = entry.match(/<id>[^<]*\/([^/<]+)<\/id>/i);
  const tagName = decodeBasicXmlEntities((linkMatch && linkMatch[2]) || (idMatch && idMatch[1]) || '').trim();
  if (!tagName) return null;
  const updatedMatch = entry.match(/<updated>([^<]+)<\/updated>/i);
  const titleMatch = entry.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const contentMatch = entry.match(/<content[^>]*>([\s\S]*?)<\/content>/i);
  let body = '';
  if (contentMatch) {
    body = decodeBasicXmlEntities(contentMatch[1])
      .replace(/<\/(?:h[1-6]|p|div|li|tr)>/gi, '\n')
      .replace(/<li[^>]*>/gi, '• ')
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<[^>]+>/g, '')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
  }
  const titleText = titleMatch ? decodeBasicXmlEntities(titleMatch[1]).replace(/<[^>]+>/g, '').trim() : '';
  return {
    tag_name: tagName,
    name: titleText,
    published_at: updatedMatch ? String(updatedMatch[1]).trim() : '',
    html_url: linkMatch && linkMatch[1] ? linkMatch[1] : `${PATCH_RELEASES_PAGE}/tag/${encodeURIComponent(tagName)}`,
    body: body || titleText,
    source: 'github-atom'
  };
}

async function downloadVerifiedZipBuffer(urlStr, timeoutMs = 45000) {
  if (!isAllowedPatchDownloadUrl(urlStr)) {
    throw new Error('blocked_download_host');
  }
  const resp = await fetch(urlStr, {
    method: 'GET',
    redirect: 'follow',
    headers: {
      'User-Agent': `${PATCH_REPO_NAME}/__PATCH_DISPLAY__`
    },
    signal: typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function' ? AbortSignal.timeout(timeoutMs) : undefined
  });
  if (!resp.ok) {
    throw new Error(`HTTP ${resp.status}`);
  }
  if (resp.url && !isAllowedPatchDownloadUrl(resp.url)) {
    throw new Error('blocked_redirect_host');
  }
  const lenHdr = Number(resp.headers && typeof resp.headers.get === 'function' ? resp.headers.get('content-length') || 0 : 0);
  if (lenHdr > PATCH_MAX_ARCHIVE_BYTES) {
    throw new Error('archive_too_large');
  }
  const ab = await resp.arrayBuffer();
  const buf = Buffer.from(ab);
  if (buf.length < 1024 || buf.length > PATCH_MAX_ARCHIVE_BYTES) {
    throw new Error('invalid_archive_size');
  }
  if (buf[0] !== 0x50 || buf[1] !== 0x4b) {
    throw new Error('invalid_zip_magic');
  }
  return buf;
}

function findExtractedPatchRepoRoot(extractDir) {
  const isValidRoot = (dir) => {
    try {
      return (
        fs.existsSync(path.join(dir, 'antigravity_patcher.py')) &&
        fs.existsSync(path.join(dir, 'version.json')) &&
        fs.existsSync(path.join(dir, 'assets', 'patch_backend.js')) &&
        fs.existsSync(path.join(dir, 'assets', 'runtime_template.js'))
      );
    } catch {
      return false;
    }
  };
  if (isValidRoot(extractDir)) return extractDir;
  try {
    const entries = fs.readdirSync(extractDir, { withFileTypes: true });
    for (const ent of entries) {
      if (!ent.isDirectory()) continue;
      const cand = path.join(extractDir, ent.name);
      if (isValidRoot(cand)) return cand;
    }
  } catch {}
  return '';
}
"""

    neko_backend_slice = r"""
// ============================================================================
// 原生 Gemini 猫娘挂件 & 上下文深度观察窗后端引擎 (Zero-Sidecar, MIT Assets)
// ============================================================================
const NEKO_PREFS_PATH = path.join(USER_DIR, 'neko_prefs.json');
const NEKO_CUSTOM_DIR = path.join(USER_DIR, 'neko_custom');
const NEKO_BRAIN_DIR = path.join(GEMINI_DIR, 'brain');
const NEKO_DAEMON_DIR = path.join(GEMINI_DIR, 'daemon');
const NEKO_PROJECTS_DIR = path.join(os.homedir(), '.gemini', 'config', 'projects');
const NEKO_UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const NEKO_SENDER_UUID_RE = /\bsender=([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})(?![/a-z0-9_-])/i;
const NEKO_TRUNCATED_RE = /<truncated\s+(\d+)\s+bytes>/gi;
const NEKO_SKILL_RE = /\/skills\/([^/]+)\/(.+)$/i;
const NEKO_FRAME_KEYS = ['idle', 'eat', 'grin', 'xd', 'wait'];
const NEKO_BUILTIN_SKINS = ['purple', 'heterochromia'];
const NEKO_SOUND_FILES = [
  'boing_press',
  'boing_release',
  'nya_press',
  'nya_release',
  'duck_press',
  'duck_release',
  'combo_chime',
  'review_alert',
];
const NEKO_AUDIO_MIMES = {
  '.wav': 'audio/wav',
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
  '.m4a': 'audio/mp4',
  '.aac': 'audio/aac',
  '.flac': 'audio/flac',
  '.webm': 'audio/webm',
};
const NEKO_IMAGE_MIMES = {
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
};
const NEKO_DEFAULT_ANCHOR = { v: 2, hAnchor: 'right', hDist: 0, vAnchor: 'bottom', vDist: 0 };
const NEKO_DEFAULT_PREFS = {
  prefsVersion: 2,
  size: 112,
  bubbleScale: 1,
  bubbleFontScale: 1,
  bubbleAutoHideSec: 8,
  opacity: 1,
  soundEnabled: true,
  soundSet: 'boing',
  volume: 0.78,
  customAudioPath: '',
  completionEasterEgg: true,
  completionSound: false,
  reviewAlertEnabled: true,
  reviewAlertSound: true,
  skin: 'purple',
  anchor: NEKO_DEFAULT_ANCHOR,
  patCount: 0,
  customDialogues: [],
  customFrames: { idle: '', eat: '', grin: '', xd: '', wait: '' },
};

function nekoNormalizeAnchor(raw) {
  if (!raw || typeof raw !== 'object') return { ...NEKO_DEFAULT_ANCHOR };
  const hAnchor = raw.hAnchor === 'left' ? 'left' : 'right';
  const vAnchor = raw.vAnchor === 'top' ? 'top' : 'bottom';
  const hDist = Number.isFinite(Number(raw.hDist)) ? Math.max(0, Math.min(4000, Math.round(Number(raw.hDist)))) : 0;
  const vDist = Number.isFinite(Number(raw.vDist)) ? Math.max(0, Math.min(4000, Math.round(Number(raw.vDist)))) : 0;
  return { v: 2, hAnchor, hDist, vAnchor, vDist };
}

function nekoNormalizeDialogues(raw) {
  if (!Array.isArray(raw)) return [];
  const seen = new Set();
  const out = [];
  for (const item of raw) {
    const txt = String(item ?? '').trim().slice(0, 120);
    if (!txt || seen.has(txt)) continue;
    seen.add(txt);
    out.push(txt);
    if (out.length >= 60) break;
  }
  return out;
}

function nekoNormalizeCustomFrames(raw) {
  const out = { idle: '', eat: '', grin: '', xd: '', wait: '' };
  if (!raw || typeof raw !== 'object') return out;
  for (const k of NEKO_FRAME_KEYS) {
    out[k] = typeof raw[k] === 'string' ? raw[k] : '';
  }
  return out;
}

function nekoNormalizePrefs(raw) {
  const m = { ...NEKO_DEFAULT_PREFS, ...(raw && typeof raw === 'object' ? raw : {}) };
  const clamp = (v, lo, hi, def) => (Number.isFinite(Number(v)) ? Math.max(lo, Math.min(hi, Number(v))) : def);
  const bAuto = Number(m.bubbleAutoHideSec);
  const autoHide = Number.isFinite(bAuto) ? (bAuto <= 0 ? 0 : Math.max(3, Math.min(60, Math.round(bAuto)))) : 8;
  return {
    prefsVersion: 2,
    size: clamp(m.size, 64, 180, 112),
    bubbleScale: Math.round(clamp(m.bubbleScale, 0.65, 1.6, 1) * 100) / 100,
    bubbleFontScale: Math.round(clamp(m.bubbleFontScale, 0.75, 1.6, 1) * 100) / 100,
    bubbleAutoHideSec: autoHide,
    opacity: clamp(m.opacity, 0.35, 1, 1),
    soundEnabled: m.soundEnabled !== false,
    soundSet: ['boing', 'nya', 'duck', 'custom'].includes(m.soundSet) ? m.soundSet : 'boing',
    volume: clamp(m.volume, 0, 1, 0.78),
    customAudioPath: typeof m.customAudioPath === 'string' ? m.customAudioPath : '',
    completionEasterEgg: m.completionEasterEgg !== false,
    completionSound: Boolean(m.completionSound),
    reviewAlertEnabled: m.reviewAlertEnabled !== false,
    reviewAlertSound: m.reviewAlertSound !== false,
    skin: NEKO_BUILTIN_SKINS.includes(m.skin) ? m.skin : 'purple',
    anchor: nekoNormalizeAnchor(m.anchor),
    patCount: Number.isFinite(Number(m.patCount)) ? Math.max(0, Math.floor(Number(m.patCount))) : 0,
    customDialogues: nekoNormalizeDialogues(m.customDialogues),
    customFrames: nekoNormalizeCustomFrames(m.customFrames),
  };
}

function nekoLoadPrefs() {
  return nekoNormalizePrefs(readJsonSafe(NEKO_PREFS_PATH, {}));
}

function nekoSavePrefs(patch) {
  const next = nekoNormalizePrefs({ ...nekoLoadPrefs(), ...(patch && typeof patch === 'object' ? patch : {}) });
  try {
    fs.mkdirSync(USER_DIR, { recursive: true });
    const tmp = `${NEKO_PREFS_PATH}.tmp.${process.pid}.${Date.now()}`;
    atomicWriteTextFileSync(tmp, NEKO_PREFS_PATH, JSON.stringify(next, null, 2));
  } catch {}
  return next;
}

function nekoReadBase64File(absPath, maxBytes = 8 * 1024 * 1024) {
  try {
    if (!absPath || !fs.existsSync(absPath)) return '';
    const st = fs.statSync(absPath);
    if (!st.isFile() || st.size <= 0 || st.size > maxBytes) return '';
    return fs.readFileSync(absPath).toString('base64');
  } catch {
    return '';
  }
}

function nekoReadImageDataUrl(absPath, maxBytes = 6 * 1024 * 1024) {
  if (!absPath) return '';
  const mime = NEKO_IMAGE_MIMES[path.extname(absPath).toLowerCase()];
  if (!mime) return '';
  const b64 = nekoReadBase64File(absPath, maxBytes);
  return b64 ? `data:${mime};base64,${b64}` : '';
}

function nekoGetAssetRoots() {
  const roots = [];
  const pushIfExists = (dir) => {
    try {
      if (dir && fs.existsSync(path.join(dir, 'frames', 'idle.webp'))) roots.push(dir);
    } catch {}
  };
  pushIfExists(path.join(RUNTIME_DIR, 'upstream_neko', 'assets'));
  const meta = readJsonSafe(path.join(RUNTIME_DIR, 'runtime_meta.json'), null);
  if (meta && typeof meta.sourceWorkspace === 'string' && meta.sourceWorkspace) {
    pushIfExists(path.join(meta.sourceWorkspace, 'upstream_neko', 'assets'));
  }
  pushIfExists(path.resolve(__dirname, '..', 'upstream_neko', 'assets'));
  return roots;
}

function nekoResolveBundledFile(...segments) {
  for (const root of nekoGetAssetRoots()) {
    const cand = path.join(root, ...segments);
    try {
      if (fs.existsSync(cand) && fs.statSync(cand).isFile()) return cand;
    } catch {}
  }
  return '';
}

function nekoLoadBootAssets(prefs) {
  const builtinSkins = { purple: {}, heterochromia: {} };
  for (const k of NEKO_FRAME_KEYS) {
    const pUrl = nekoReadImageDataUrl(nekoResolveBundledFile('frames', `${k}.webp`), 2 * 1024 * 1024);
    if (pUrl) builtinSkins.purple[k] = pUrl;
    const hUrl = nekoReadImageDataUrl(nekoResolveBundledFile('skins', 'heterochromia', `${k}.webp`), 2 * 1024 * 1024);
    if (hUrl) builtinSkins.heterochromia[k] = hUrl;
    else if (pUrl) builtinSkins.heterochromia[k] = pUrl;
  }
  const skin = prefs && NEKO_BUILTIN_SKINS.includes(prefs.skin) ? prefs.skin : 'purple';
  const defaultFrames = {};
  const frames = {};
  const cf = (prefs && prefs.customFrames) || {};
  for (const k of NEKO_FRAME_KEYS) {
    const defUrl = builtinSkins[skin][k] || builtinSkins.purple[k] || '';
    if (defUrl) defaultFrames[k] = defUrl;
    const customUrl = cf[k] ? nekoReadImageDataUrl(cf[k], 6 * 1024 * 1024) : '';
    frames[k] = customUrl || defUrl || '';
  }
  const sounds = {};
  for (const s of NEKO_SOUND_FILES) {
    const b64 = nekoReadBase64File(nekoResolveBundledFile('sounds', `${s}.wav`), 2 * 1024 * 1024);
    if (b64) sounds[s] = b64;
  }
  let customAudio = null;
  if (prefs && prefs.customAudioPath) {
    const ext = path.extname(prefs.customAudioPath).toLowerCase();
    const mime = NEKO_AUDIO_MIMES[ext] || '';
    const b64 = mime ? nekoReadBase64File(prefs.customAudioPath, 8 * 1024 * 1024) : '';
    if (b64) customAudio = { path: prefs.customAudioPath, name: path.basename(prefs.customAudioPath), mime, b64 };
  }
  return { frames, defaultFrames, builtinSkins, sounds, customAudio };
}

function nekoIsPidAlive(pid) {
  const n = Number(pid);
  if (!Number.isFinite(n) || n <= 0) return false;
  try {
    process.kill(n, 0);
    return true;
  } catch (e) {
    return Boolean(e && e.code === 'EPERM');
  }
}

let nekoHubCache = { info: null, checkedAt: 0 };
function nekoDiscoverLiveHubDaemon() {
  const now = Date.now();
  if (nekoHubCache.info && now - nekoHubCache.checkedAt < 8000 && nekoIsPidAlive(nekoHubCache.info.pid)) {
    return nekoHubCache.info;
  }
  try {
    if (!fs.existsSync(NEKO_DAEMON_DIR)) return null;
    const files = fs.readdirSync(NEKO_DAEMON_DIR)
      .filter((n) => n.startsWith('hub_') && n.endsWith('.json'))
      .map((n) => {
        const fp = path.join(NEKO_DAEMON_DIR, n);
        try { return { fp, mtimeMs: fs.statSync(fp).mtimeMs }; } catch { return null; }
      })
      .filter(Boolean)
      .sort((a, b) => b.mtimeMs - a.mtimeMs);
    for (const f of files) {
      const info = readJsonSafe(f.fp, null);
      if (info && info.csrfToken && (info.httpPort || info.httpsPort) && nekoIsPidAlive(info.pid)) {
        nekoHubCache = { info, checkedAt: now };
        return info;
      }
    }
  } catch {}
  return null;
}

function nekoHttpJson({ port, reqPath, headers = {}, body = null, useHttps = false, timeoutMs = 2200 }) {
  return new Promise((resolve) => {
    const mod = useHttps ? https : http;
    const req = mod.request(
      {
        hostname: '127.0.0.1',
        port: Number(port),
        path: reqPath,
        method: 'POST',
        headers: { Accept: 'application/json', ...headers },
        timeout: timeoutMs,
        ...(useHttps ? { rejectUnauthorized: false } : {}),
      },
      (res) => {
        const chunks = [];
        res.on('data', (c) => chunks.push(c));
        res.on('end', () => {
          const raw = Buffer.concat(chunks).toString('utf8').trim();
          if (res.statusCode < 200 || res.statusCode >= 300) {
            return resolve({ ok: false, status: res.statusCode });
          }
          try { resolve({ ok: true, data: raw ? JSON.parse(raw) : {} }); } catch { resolve({ ok: false }); }
        });
      }
    );
    req.on('timeout', () => { req.destroy(); resolve({ ok: false }); });
    req.on('error', () => resolve({ ok: false }));
    if (body !== null) req.write(typeof body === 'string' ? body : JSON.stringify(body));
    req.end();
  });
}

async function nekoCallLs(method, bodyObj = {}) {
  const hub = nekoDiscoverLiveHubDaemon();
  if (!hub) return null;
  const headers = { 'Content-Type': 'application/json', 'x-codeium-csrf-token': hub.csrfToken };
  const reqPath = `/exa.language_server_pb.LanguageServerService/${method}`;
  if (hub.httpPort) {
    const r = await nekoHttpJson({ port: hub.httpPort, reqPath, headers, body: bodyObj, useHttps: false });
    if (r.ok) return r.data;
  }
  if (hub.httpsPort) {
    const r = await nekoHttpJson({ port: hub.httpsPort, reqPath, headers, body: bodyObj, useHttps: true });
    if (r.ok) return r.data;
  }
  return null;
}

let nekoModelMapCache = { map: new Map(), fetchedAt: 0 };
async function nekoGetModelLabelMap(force = false) {
  const now = Date.now();
  if (!force && nekoModelMapCache.map.size > 0 && now - nekoModelMapCache.fetchedAt < 300000) {
    return nekoModelMapCache.map;
  }
  try {
    const res = await nekoCallLs('GetCascadeModelConfigData', {});
    const configs = res && Array.isArray(res.clientModelConfigs) ? res.clientModelConfigs : [];
    if (configs.length > 0) {
      const m = new Map();
      for (const cfg of configs) {
        if (!cfg || !cfg.label) continue;
        const lbl = String(cfg.label).trim();
        const mId = cfg.modelOrAlias && (cfg.modelOrAlias.model || cfg.modelOrAlias.alias);
        if (mId) m.set(String(mId).trim(), lbl);
        const slug = lbl.toLowerCase().replace(/\s*\([^)]*\)\s*/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
        if (slug && !m.has(slug)) m.set(slug, lbl);
      }
      nekoModelMapCache = { map: m, fetchedAt: now };
    }
  } catch {}
  return nekoModelMapCache.map;
}

let nekoProjectsReg = new Map();
let nekoProjectsScan = { dirMtimeMs: -1, checkedAt: 0 };
function nekoExtractLabelFromUri(uri) {
  if (!uri || typeof uri !== 'string') return '';
  let p = uri.trim();
  try {
    if (/^file:\/\//i.test(p)) {
      p = decodeURIComponent(new URL(p).pathname || '');
      if (/^\/[a-zA-Z]:/.test(p)) p = p.slice(1);
    } else {
      p = decodeURIComponent(p);
    }
  } catch {}
  p = p.replace(/[\\/]+$/, '');
  return p ? (path.basename(p) || p) : '';
}

function nekoLoadProjectsRegistry() {
  const now = Date.now();
  if (now - nekoProjectsScan.checkedAt < 2500 && nekoProjectsReg.size > 0) return nekoProjectsReg;
  nekoProjectsScan.checkedAt = now;
  try {
    if (!fs.existsSync(NEKO_PROJECTS_DIR)) return nekoProjectsReg;
    const st = fs.statSync(NEKO_PROJECTS_DIR);
    if (st.mtimeMs === nekoProjectsScan.dirMtimeMs && nekoProjectsReg.size > 0) return nekoProjectsReg;
    nekoProjectsScan.dirMtimeMs = st.mtimeMs;
    const next = new Map();
    for (const f of fs.readdirSync(NEKO_PROJECTS_DIR)) {
      if (!f.toLowerCase().endsWith('.json')) continue;
      const pid = f.slice(0, -5).toLowerCase();
      if (!NEKO_UUID_RE.test(pid)) continue;
      const raw = readJsonSafe(path.join(NEKO_PROJECTS_DIR, f), null);
      if (!raw || typeof raw !== 'object') continue;
      let fbLabel = '';
      const resList = raw.projectResources && Array.isArray(raw.projectResources.resources) ? raw.projectResources.resources : [];
      for (const r of resList) {
        if (!r || typeof r !== 'object') continue;
        fbLabel = nekoExtractLabelFromUri(r.folderUri || (r.gitFolder && r.gitFolder.folderUri) || '');
        if (fbLabel) break;
      }
      const name = (typeof raw.name === 'string' && raw.name.trim()) || fbLabel || '';
      next.set(pid, { id: pid, name });
    }
    nekoProjectsReg = next;
  } catch {}
  return nekoProjectsReg;
}

function nekoCollectWorkspaceUris(summary) {
  const uris = [];
  if (!summary || typeof summary !== 'object') return uris;
  if (Array.isArray(summary.workspaces)) {
    for (const w of summary.workspaces) {
      if (w && typeof w.workspaceFolderAbsoluteUri === 'string') uris.push(w.workspaceFolderAbsoluteUri);
    }
  }
  const tm = summary.trajectoryMetadata;
  if (tm && typeof tm === 'object') {
    if (Array.isArray(tm.workspaceUris)) {
      for (const u of tm.workspaceUris) if (typeof u === 'string') uris.push(u);
    }
    if (Array.isArray(tm.workspaces)) {
      for (const w of tm.workspaces) if (w && typeof w.workspaceFolderAbsoluteUri === 'string') uris.push(w.workspaceFolderAbsoluteUri);
    }
  }
  return uris;
}

function nekoResolveProjectName(projectId, wsUris, fallbackTitle) {
  const cleanProj = typeof projectId === 'string' ? projectId.trim().toLowerCase() : '';
  if (cleanProj) {
    const hit = nekoLoadProjectsRegistry().get(cleanProj);
    if (hit && hit.name) return hit.name;
  }
  if (Array.isArray(wsUris)) {
    for (const u of wsUris) {
      const lbl = nekoExtractLabelFromUri(u);
      if (lbl) return lbl;
    }
  }
  const fb = typeof fallbackTitle === 'string' ? fallbackTitle.trim() : '';
  return fb || '当前项目';
}

function nekoClassifyWaitingStep(ws) {
  const stepObj = ws && ws.step && typeof ws.step === 'object' ? ws.step : {};
  if (stepObj.case === 'askQuestion' || stepObj.askQuestion) return { kind: 'question', label: '提问等待回答' };
  if (stepObj.case === 'runCommand' || stepObj.runCommand) return { kind: 'command', label: '终端命令待确认' };
  if (stepObj.case === 'openBrowserUrl' || stepObj.openBrowserUrl) return { kind: 'browser', label: '打开网页待确认' };
  const ri = stepObj.requestedInteraction || (stepObj.value && stepObj.value.requestedInteraction) || (ws && ws.requestedInteraction);
  const inter = (ri && ri.interaction) || ri;
  if (inter && (inter.case === 'permission' || inter.permission)) return { kind: 'permission', label: '权限请求待确认' };
  return { kind: 'review', label: '审查需求待确认' };
}

let nekoWaitingCache = { fetchedAt: 0, summaries: null, waitingProjects: [] };
async function nekoFetchWaitingProjects(force = false) {
  const now = Date.now();
  if (!force && nekoWaitingCache.summaries && now - nekoWaitingCache.fetchedAt < 1100) {
    return { summaries: nekoWaitingCache.summaries, waitingProjects: nekoWaitingCache.waitingProjects };
  }
  const trajRes = await nekoCallLs('GetAllCascadeTrajectories', { excludeSubtrajectories: true });
  const summaries = trajRes && trajRes.trajectorySummaries && typeof trajRes.trajectorySummaries === 'object'
    ? trajRes.trajectorySummaries
    : null;
  if (!summaries) {
    return { summaries: nekoWaitingCache.summaries || null, waitingProjects: [] };
  }
  const waitingProjects = [];
  for (const [rawId, summary] of Object.entries(summaries)) {
    const cleanId = String(rawId || '').trim().toLowerCase();
    if (!NEKO_UUID_RE.test(cleanId) || !summary || typeof summary !== 'object') continue;
    if (summary.killed || summary.latestExecutorTerminationReason === 'EXECUTOR_TERMINATION_REASON_USER_CANCELED') continue;
    const st = String(summary.status || '');
    const activeStatus = st === 'CASCADE_RUN_STATUS_RUNNING' || st === 'CASCADE_RUN_STATUS_BUSY' || Boolean(summary.hasActiveChildren);
    if (!activeStatus || !Array.isArray(summary.waitingSteps) || summary.waitingSteps.length === 0) continue;
    const ws0 = summary.waitingSteps[0] || {};
    const stepIndex = Number.isFinite(Number(ws0.stepIndex)) ? Number(ws0.stepIndex) : 0;
    const { kind, label } = nekoClassifyWaitingStep(ws0);
    const tm = summary.trajectoryMetadata && typeof summary.trajectoryMetadata === 'object' ? summary.trajectoryMetadata : {};
    const projectId = typeof tm.projectId === 'string' && NEKO_UUID_RE.test(tm.projectId.trim()) ? tm.projectId.trim().toLowerCase() : '';
    const wsUris = nekoCollectWorkspaceUris(summary);
    const convTitle = (summary.annotations && typeof summary.annotations.title === 'string' && summary.annotations.title.trim())
      || (typeof summary.summary === 'string' && summary.summary.trim()) || '';
    const projectName = nekoResolveProjectName(projectId, wsUris, convTitle);
    const updatedAtMs = summary.lastModifiedTime ? (Date.parse(summary.lastModifiedTime) || now) : now;
    waitingProjects.push({ key: `${cleanId}:${stepIndex}`, convId: cleanId, projectId, projectName, convTitle, kind, label, stepIndex, updatedAtMs });
  }
  waitingProjects.sort((a, b) => (b.updatedAtMs || 0) - (a.updatedAtMs || 0));
  nekoWaitingCache = { fetchedAt: now, summaries, waitingProjects };
  return { summaries, waitingProjects };
}

function nekoParseDurationMs(val) {
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  if (typeof val !== 'string') return 0;
  const m = /^([\d.]+)s$/i.exec(val.trim());
  if (!m) return 0;
  const sec = parseFloat(m[1]);
  return Number.isFinite(sec) && sec > 0 ? Math.round(sec * 1000) : 0;
}

function nekoCalcMedian(arr) {
  if (!arr || arr.length === 0) return 0;
  const sorted = [...arr].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  const raw = sorted.length % 2 === 1 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
  return Math.round(raw * 10) / 10;
}

const nekoGenMetaCache = new Map();
async function nekoFetchGeneratorSummary(convId, stepsHint = 0, force = false) {
  const now = Date.now();
  const cached = nekoGenMetaCache.get(convId);
  if (!force && cached && now - cached.ts < 3000 && cached.steps === stepsHint) return cached.data;
  const [gmRes, modelMap] = await Promise.all([
    nekoCallLs('GetCascadeTrajectoryGeneratorMetadata', {
      cascadeId: convId,
      generatorMetadataOffset: 0,
      includeMessages: false,
    }),
    nekoGetModelLabelMap(force),
  ]);
  const list = gmRes && Array.isArray(gmRes.generatorMetadata) ? gmRes.generatorMetadata : [];
  let maxContextTokens = 0;
  let estimatedTokensUsed = 0;
  let modelLabel = '';
  let ttftMs = 0;
  const speedSamples = [];
  const fallbackSamples = [];
  let tokenBreakdown = null;
  for (let i = list.length - 1; i >= 0; i--) {
    const item = list[i];
    const cm = item && item.chatModel;
    if (!cm) continue;
    if (!modelLabel) {
      const mEnum = (item.plannerConfig && item.plannerConfig.requestedModel && (item.plannerConfig.requestedModel.model || item.plannerConfig.requestedModel.alias)) || cm.model || '';
      const rawLbl = cm.modelDisplayName || (item.plannerConfig && item.plannerConfig.modelName) || cm.responseModel || '';
      modelLabel = (mEnum && modelMap.get(String(mEnum))) || (rawLbl && modelMap.get(String(rawLbl).toLowerCase())) || rawLbl || mEnum || '';
    }
    const cwm = cm.chatStartMetadata && cm.chatStartMetadata.contextWindowMetadata;
    if (cwm) {
      if (!maxContextTokens && Number(cwm.maxContextTokens) > 0) maxContextTokens = Number(cwm.maxContextTokens);
      if (!estimatedTokensUsed && Number(cwm.estimatedTokensUsed) > 0) estimatedTokensUsed = Number(cwm.estimatedTokensUsed);
      if (!tokenBreakdown && cwm.tokenBreakdown && Array.isArray(cwm.tokenBreakdown.groups)) {
        tokenBreakdown = {
          totalTokens: Number(cwm.tokenBreakdown.totalTokens) || estimatedTokensUsed,
          groups: cwm.tokenBreakdown.groups.map((g) => ({
            name: g.name || '',
            type: g.type || '',
            numTokens: Number(g.numTokens) || 0,
            children: Array.isArray(g.children)
              ? g.children.slice(0, 12).map((c) => ({ name: c.name || '', numTokens: Number(c.numTokens) || 0 }))
              : [],
          })),
        };
      }
    }
    const sm = nekoParseDurationMs(cm.streamingDuration);
    const usage = cm.usage || {};
    const respOut = Number(usage.responseOutputTokens) || 0;
    const thinkOut = Number(usage.thinkingOutputTokens) || 0;
    const ot = respOut > 0 ? respOut : (thinkOut === 0 ? (Number(usage.outputTokens) || 0) : 0);
    if (sm > 0 && ot > 0) {
      const spd = Math.round((ot / (sm / 1000)) * 10) / 10;
      if (spd > 0 && spd <= 600) {
        if (sm >= 800 && speedSamples.length < 5) speedSamples.push(spd);
        else if (sm >= 450 && fallbackSamples.length < 3) fallbackSamples.push(spd);
      }
    }
    if (!ttftMs) ttftMs = nekoParseDurationMs(cm.timeToFirstToken);
    if (maxContextTokens > 0 && speedSamples.length >= 5 && modelLabel) break;
  }
  const tokPerSec = speedSamples.length > 0 ? nekoCalcMedian(speedSamples) : nekoCalcMedian(fallbackSamples);
  const out = { maxContextTokens, estimatedTokensUsed, modelLabel, ttftMs, tokPerSec, tokenBreakdown };
  setBoundedMap(nekoGenMetaCache, convId, { ts: now, steps: stepsHint, data: out }, 32);
  return out;
}

function nekoCleanUserPrompt(rawContent) {
  if (!rawContent || typeof rawContent !== 'string') return '';
  let text = rawContent;
  const reqMatch = /<USER_REQUEST>\s*([\s\S]*?)\s*<\/USER_REQUEST>/i.exec(text);
  if (reqMatch) {
    text = reqMatch[1];
  } else {
    const sysMsgMatch = /^The following is a <SYSTEM_MESSAGE>[\s\S]*?<SYSTEM_MESSAGE[^>]*>\s*([\s\S]*?)\s*<\/SYSTEM_MESSAGE>/i.exec(text);
    if (sysMsgMatch && sysMsgMatch[1].trim()) {
      text = sysMsgMatch[1];
    } else {
      text = text
        .replace(/<ADDITIONAL_METADATA>[\s\S]*?<\/ADDITIONAL_METADATA>/gi, '')
        .replace(/<USER_SETTINGS_CHANGE>[\s\S]*?<\/USER_SETTINGS_CHANGE>/gi, '')
        .replace(/<EPHEMERAL_MESSAGE>[\s\S]*?<\/EPHEMERAL_MESSAGE>/gi, '');
    }
  }
  return text.replace(/\r\n/g, '\n').trim();
}

function nekoEstimateRawUtf8Bytes(str) {
  if (!str || typeof str !== 'string') return 0;
  let total = Buffer.byteLength(str, 'utf8');
  if (str.includes('<truncated ')) {
    NEKO_TRUNCATED_RE.lastIndex = 0;
    let m;
    while ((m = NEKO_TRUNCATED_RE.exec(str)) !== null) {
      const extra = parseInt(m[1], 10);
      if (Number.isFinite(extra) && extra > 0) total += extra;
    }
  }
  return total;
}

function nekoCleanArgStr(val) {
  if (val === null || val === undefined) return '';
  if (typeof val !== 'string') return String(val);
  let s = val.trim();
  if (s.startsWith('"') && s.endsWith('"') && s.length >= 2) {
    try {
      const parsed = JSON.parse(s);
      if (typeof parsed === 'string') return parsed;
    } catch {}
  }
  if (s.startsWith('"')) s = s.slice(1);
  if (s.endsWith('"')) s = s.slice(0, -1);
  return s.replace(/\\"/g, '"').replace(/\\\\/g, '\\').replace(/\\n/g, '\n').replace(/\\r/g, '\r').replace(/\\t/g, '\t');
}

function nekoExtractToolFilePath(args) {
  if (!args || typeof args !== 'object') return '';
  const raw = args.Path ?? args.AbsolutePath ?? args.TargetFile ?? args.DirectoryPath ?? args.SearchPath ?? args.SearchDirectory ?? args.path ?? '';
  const cleaned = nekoCleanArgStr(raw).trim();
  return cleaned ? cleaned.replace(/\\\\/g, '/').replace(/\\/g, '/') : '';
}

function nekoExtractSkillFromPath(normPath) {
  if (!normPath) return null;
  const m = NEKO_SKILL_RE.exec(normPath);
  return m ? { skillName: m[1], relFile: m[2] } : null;
}

function nekoClassifyToolCat(toolName) {
  if (['read_file', 'view_file', 'view_file_outline', 'view_code_item', 'grep_search', 'find_by_name', 'list_dir'].includes(toolName)) {
    return 'file_reads_search';
  }
  if (['run_command', 'manage_task', 'command_status', 'send_command_input', 'read_terminal', 'schedule'].includes(toolName)) {
    return 'terminal_tasks';
  }
  if (['edit_file', 'write_file', 'replace_file_content', 'multi_replace_file_content', 'delete_file'].includes(toolName)) {
    return 'code_edits_writes';
  }
  return 'subagents_mcp';
}

function nekoFormatToolTarget(toolName, args) {
  const safe = args && typeof args === 'object' ? args : {};
  const normPath = nekoExtractToolFilePath(safe);
  if (toolName === 'read_file' || toolName === 'view_file') {
    const sk = nekoExtractSkillFromPath(normPath);
    let label = sk ? `${sk.skillName}/${sk.relFile}` : (normPath.split('/').filter(Boolean).pop() || normPath || toolName);
    const sL = nekoCleanArgStr(safe.StartLine ?? safe.start_line ?? '').trim();
    const eL = nekoCleanArgStr(safe.EndLine ?? safe.end_line ?? '').trim();
    if (sL && eL) label += ` (L${sL}-${eL})`;
    else if (sL) label += ` (L${sL}+)`;
    else if (eL) label += ` (L1-${eL})`;
    return label;
  }
  if (['edit_file', 'write_file', 'replace_file_content', 'multi_replace_file_content', 'delete_file'].includes(toolName)) {
    return normPath.split('/').filter(Boolean).pop() || normPath || toolName;
  }
  if (toolName === 'run_command') {
    const cmd = nekoCleanArgStr(safe.CommandLine ?? safe.command ?? safe.toolSummary ?? '').replace(/\s+/g, ' ').trim();
    return cmd ? (cmd.length > 64 ? cmd.slice(0, 61) + '...' : cmd) : 'run_command';
  }
  if (toolName === 'grep_search') {
    const q = nekoCleanArgStr(safe.Query ?? safe.query ?? '').replace(/\s+/g, ' ').trim();
    const base = normPath ? normPath.split('/').filter(Boolean).pop() : '';
    const qPart = q ? `"${q.length > 36 ? q.slice(0, 33) + '...' : q}"` : 'grep';
    return base ? `${qPart} in ${base}` : qPart;
  }
  if (toolName === 'call_mcp_tool') {
    return [nekoCleanArgStr(safe.ServerName ?? '').trim(), nekoCleanArgStr(safe.ToolName ?? '').trim()].filter(Boolean).join(' / ') || 'call_mcp_tool';
  }
  if (toolName === 'invoke_subagent') {
    return nekoCleanArgStr(safe.Role ?? safe.role ?? safe.TypeName ?? safe.type_name ?? '').trim() || 'subagent';
  }
  for (const val of Object.values(safe)) {
    const cleaned = nekoCleanArgStr(val).replace(/\s+/g, ' ').trim();
    if (cleaned) return cleaned.length > 50 ? cleaned.slice(0, 47) + '...' : cleaned;
  }
  return toolName;
}

function nekoEstimateToolArgsBytes(args) {
  if (!args || typeof args !== 'object') return 0;
  let total = 0;
  for (const [k, v] of Object.entries(args)) {
    total += Buffer.byteLength(k, 'utf8');
    if (typeof v === 'string') total += nekoEstimateRawUtf8Bytes(nekoCleanArgStr(v));
    else if (v !== null && v !== undefined) total += nekoEstimateRawUtf8Bytes(JSON.stringify(v));
  }
  return total;
}

function nekoAnalyzeTranscript(convId) {
  const tp = path.join(NEKO_BRAIN_DIR, convId, '.system_generated', 'logs', 'transcript.jsonl');
  const categoriesMap = {
    file_reads_search: { id: 'file_reads_search', label: '文件读取与检索', labelEn: 'File Reads & Search', count: 0, bytes: 0 },
    terminal_tasks: { id: 'terminal_tasks', label: '终端命令与任务', labelEn: 'Terminal & Tasks', count: 0, bytes: 0 },
    code_edits_writes: { id: 'code_edits_writes', label: '代码编辑与写入', labelEn: 'Code Edits & Writes', count: 0, bytes: 0 },
    subagents_mcp: { id: 'subagents_mcp', label: '子代理与 MCP 工具', labelEn: 'Subagents & MCP', count: 0, bytes: 0 },
  };
  const activeSkillsMap = new Map();
  const activeToolSteps = [];
  const activeFilesMap = new Map();
  let rounds = 0;
  let stepsMax = 0;
  let totalIn = 0;
  let totalCache = 0;
  let totalOut = 0;
  let contextTokens = 0;
  let compactions = 0;
  let isThinking = false;
  let activePromptsCount = 0;
  let activePlannerStepsCount = 0;
  let activeToolCallsCount = 0;
  let userMessagesBytes = 0;
  let assistantTextBytes = 0;
  let checkpointSummaryBytes = 0;
  let firstPlannerTotal = 0;
  let firstPlannerCacheRead = 0;
  let lastPlannerTotal = 0;

  if (!fs.existsSync(tp)) {
    return {
      exists: false,
      rounds: 0,
      steps: 0,
      inputTokens: 0,
      cacheReadTokens: 0,
      outputTokens: 0,
      totalTokens: 0,
      contextTokens: 0,
      compactions: 0,
      cacheHitPct: null,
      isThinking: false,
      activeSkills: [],
      categories: Object.values(categoriesMap).map((c) => ({ ...c, estTokens: 0 })),
      heaviestSteps: [],
      topFiles: [],
      checkpointSummaryEstTokens: 0,
      activePromptsCount: 0,
      activePlannerStepsCount: 0,
      activeToolCallsCount: 0,
      userMessagesBytes: 0,
      assistantTextBytes: 0,
      baseTokens: 0,
      cachedSystemPrefixTokens: 0,
      activeGrowthTokens: 0,
    };
  }

  let st = null;
  const stepsByIdx = new Map();
  const unindexedSteps = [];
  try {
    st = fs.statSync(tp);
    const lines = fs.readFileSync(tp, 'utf8').split('\n');
    let lastStepType = '';
    let lastStepStatus = '';
    let lastHasTools = false;
    for (const ln of lines) {
      const s = ln.trim();
      if (!s || s.length < 2) continue;
      let obj;
      try { obj = JSON.parse(s); } catch { continue; }
      if (!obj || typeof obj !== 'object') continue;
      const t = obj.type || '';
      lastStepType = t;
      lastStepStatus = obj.status || '';
      lastHasTools = Array.isArray(obj.tool_calls) && obj.tool_calls.length > 0;
      if (typeof obj.step_index === 'number') {
        if (obj.step_index + 1 > stepsMax) stepsMax = obj.step_index + 1;
        const prev = stepsByIdx.get(obj.step_index);
        if (prev) {
          stepsByIdx.set(obj.step_index, {
            ...prev,
            ...obj,
            content: (typeof obj.content === 'string' && obj.content.length > 0) ? obj.content : (prev.content || ''),
            tool_calls: (Array.isArray(obj.tool_calls) && obj.tool_calls.length > 0) ? obj.tool_calls : (prev.tool_calls || []),
            input_tokens: (typeof obj.input_tokens === 'number' && obj.input_tokens > 0) ? obj.input_tokens : (prev.input_tokens || 0),
            cache_read_tokens: (typeof obj.cache_read_tokens === 'number' && obj.cache_read_tokens > 0) ? obj.cache_read_tokens : (prev.cache_read_tokens || 0),
            output_tokens: (typeof obj.output_tokens === 'number' && obj.output_tokens > 0) ? obj.output_tokens : (prev.output_tokens || 0),
          });
        } else {
          stepsByIdx.set(obj.step_index, obj);
        }
      } else {
        unindexedSteps.push(obj);
      }
    }
    isThinking = Boolean(
      st &&
        Date.now() - st.mtimeMs < 180000 &&
        (lastStepStatus === 'RUNNING' ||
          lastStepType === 'USER_INPUT' ||
          lastStepType === 'GENERIC' ||
          (lastStepType === 'PLANNER_RESPONSE' && lastHasTools))
    );
  } catch {}

  const steps = [...[...stepsByIdx.entries()].sort((a, b) => a[0] - b[0]).map((e) => e[1]), ...unindexedSteps];
  let lastCheckpointIdx = -1;
  for (let i = 0; i < steps.length; i++) {
    const step = steps[i];
    if (step.type === 'CHECKPOINT') {
      lastCheckpointIdx = i;
      compactions += 1;
    } else if (step.type === 'USER_INPUT') {
      rounds += 1;
    } else if (step.type === 'PLANNER_RESPONSE') {
      const iTok = Number(step.input_tokens) || 0;
      const cTok = Number(step.cache_read_tokens) || 0;
      const oTok = Number(step.output_tokens) || 0;
      totalIn += iTok;
      totalCache += cTok;
      totalOut += oTok;
      if (iTok + cTok > 0) contextTokens = iTok + cTok;
    }
  }
  if (lastCheckpointIdx >= 0 && steps[lastCheckpointIdx]) {
    checkpointSummaryBytes = nekoEstimateRawUtf8Bytes(steps[lastCheckpointIdx].content || '');
  }

  for (let i = 0; i < steps.length; i++) {
    const step = steps[i];
    const type = step.type || '';
    const isActive = i > lastCheckpointIdx;
    const content = typeof step.content === 'string' ? step.content : '';

    if (isActive && type === 'USER_INPUT') {
      const cleaned = nekoCleanUserPrompt(content);
      if (cleaned) {
        activePromptsCount += 1;
        userMessagesBytes += nekoEstimateRawUtf8Bytes(cleaned);
      }
      continue;
    }
    if (isActive && type === 'SYSTEM_MESSAGE' && i > 0) {
      const sysBytes = nekoEstimateRawUtf8Bytes(content);
      if (sysBytes > 0) {
        const catKey = NEKO_SENDER_UUID_RE.test(content) ? 'subagents_mcp' : 'terminal_tasks';
        categoriesMap[catKey].count += 1;
        categoriesMap[catKey].bytes += sysBytes;
      }
      continue;
    }
    if (type !== 'PLANNER_RESPONSE') continue;

    const toolCalls = Array.isArray(step.tool_calls) ? step.tool_calls : [];
    if (isActive) {
      activePlannerStepsCount += 1;
      if (content) assistantTextBytes += nekoEstimateRawUtf8Bytes(content);
      const stepTot = (Number(step.input_tokens) || 0) + (Number(step.cache_read_tokens) || 0);
      if (stepTot > 0) {
        if (firstPlannerTotal === 0) {
          firstPlannerTotal = stepTot;
          firstPlannerCacheRead = Number(step.cache_read_tokens) || 0;
        }
        lastPlannerTotal = stepTot;
      }
    }
    if (!isActive || toolCalls.length === 0) continue;

    const turnGenerics = [];
    for (let j = i + 1; j < steps.length; j++) {
      const nt = steps[j].type || '';
      if (nt === 'PLANNER_RESPONSE' || nt === 'CHECKPOINT' || nt === 'USER_INPUT') break;
      if (nt === 'GENERIC') turnGenerics.push(steps[j]);
    }
    let filteredGenerics = turnGenerics;
    let extraSubagentBytes = 0;
    if (turnGenerics.length > toolCalls.length) {
      filteredGenerics = [];
      for (const g of turnGenerics) {
        const gc = typeof g.content === 'string' ? g.content : '';
        if (gc.startsWith('Created the following subagent') && turnGenerics.length - filteredGenerics.length > toolCalls.length - filteredGenerics.length) {
          extraSubagentBytes += nekoEstimateRawUtf8Bytes(gc);
        } else {
          filteredGenerics.push(g);
        }
      }
    }

    for (let k = 0; k < toolCalls.length; k++) {
      const tc = toolCalls[k];
      if (!tc || typeof tc !== 'object') continue;
      const toolName = typeof tc.name === 'string' && tc.name.trim() ? tc.name.trim() : 'unknown';
      const args = tc.args && typeof tc.args === 'object' ? tc.args : {};
      const matchedG = k < filteredGenerics.length ? filteredGenerics[k] : null;
      const argBytes = nekoEstimateToolArgsBytes(args);
      let outputBytes = matchedG ? nekoEstimateRawUtf8Bytes(matchedG.content || '') : 0;
      if (toolName === 'invoke_subagent' && extraSubagentBytes > 0) {
        outputBytes += extraSubagentBytes;
        extraSubagentBytes = 0;
      }
      const totalBytes = argBytes + outputBytes;
      const normPath = nekoExtractToolFilePath(args);
      const skillInfo = (toolName === 'read_file' || toolName === 'view_file') ? nekoExtractSkillFromPath(normPath) : null;

      if (skillInfo) {
        const ex = activeSkillsMap.get(skillInfo.skillName);
        if (ex) {
          ex.count += 1;
          ex.bytes += totalBytes;
          if (!ex.files.includes(skillInfo.relFile)) ex.files.push(skillInfo.relFile);
        } else {
          activeSkillsMap.set(skillInfo.skillName, { name: skillInfo.skillName, files: [skillInfo.relFile], count: 1, bytes: totalBytes });
        }
      } else {
        const catId = nekoClassifyToolCat(toolName);
        categoriesMap[catId].count += 1;
        categoriesMap[catId].bytes += totalBytes;
      }

      activeToolCallsCount += 1;
      activeToolSteps.push({
        stepIndex: typeof step.step_index === 'number' ? step.step_index : i,
        tool: toolName,
        target: nekoFormatToolTarget(toolName, args),
        bytes: totalBytes,
        estTokens: Math.round(totalBytes / 4),
      });

      const isRead = toolName === 'read_file' || toolName === 'view_file';
      const isEdit = ['edit_file', 'write_file', 'replace_file_content', 'multi_replace_file_content'].includes(toolName);
      if (!skillInfo && normPath && (isRead || isEdit)) {
        const fKey = process.platform === 'win32' ? normPath.toLowerCase() : normPath;
        const parts = normPath.split('/').filter(Boolean);
        const label = parts.length >= 2 ? `${parts[parts.length - 2]}/${parts[parts.length - 1]}` : (parts[parts.length - 1] || normPath);
        const exF = activeFilesMap.get(fKey);
        if (exF) {
          if (isRead) exF.readCount += 1;
          if (isEdit) exF.editCount += 1;
          exF.totalCount += 1;
          exF.bytes += totalBytes;
        } else {
          activeFilesMap.set(fKey, { path: normPath, label, readCount: isRead ? 1 : 0, editCount: isEdit ? 1 : 0, totalCount: 1, bytes: totalBytes });
        }
      }
    }
  }

  const totalTokens = totalIn + totalCache + totalOut;
  const denom = totalIn + totalCache;
  const cacheHitPct = denom > 0 ? Math.min(100, Math.round((totalCache / denom) * 1000) / 10) : null;
  if (rounds === 0 && stepsMax > 0) rounds = 1;
  const curTok = lastPlannerTotal > 0 ? lastPlannerTotal : contextTokens;
  const baseTokens = firstPlannerTotal > 0 ? Math.min(firstPlannerTotal, curTok || firstPlannerTotal) : curTok;

  return {
    exists: true,
    rounds,
    steps: stepsMax,
    inputTokens: totalIn,
    cacheReadTokens: totalCache,
    outputTokens: totalOut,
    totalTokens,
    contextTokens: curTok,
    compactions,
    cacheHitPct,
    isThinking,
    activeSkills: [...activeSkillsMap.values()].map((s) => ({ ...s, estTokens: Math.round(s.bytes / 4) })).sort((a, b) => b.bytes - a.bytes),
    categories: Object.values(categoriesMap).map((c) => ({ ...c, estTokens: Math.round(c.bytes / 4) })),
    heaviestSteps: activeToolSteps.sort((a, b) => b.bytes - a.bytes).slice(0, 5),
    topFiles: [...activeFilesMap.values()].map((f) => ({ ...f, estTokens: Math.round(f.bytes / 4) })).sort((a, b) => b.bytes - a.bytes).slice(0, 5),
    checkpointSummaryEstTokens: Math.round(checkpointSummaryBytes / 4),
    activePromptsCount,
    activePlannerStepsCount,
    activeToolCallsCount,
    userMessagesBytes,
    assistantTextBytes,
    baseTokens,
    cachedSystemPrefixTokens: firstPlannerCacheRead,
    activeGrowthTokens: Math.max(0, curTok - baseTokens),
  };
}

async function nekoGetState(reqConvId, forceRefresh = false) {
  const convId = reqConvId && NEKO_UUID_RE.test(String(reqConvId).trim()) ? String(reqConvId).trim().toLowerCase() : '';
  const liveScan = await nekoFetchWaitingProjects(Boolean(forceRefresh));
  const summaries = liveScan.summaries || {};
  const waitingProjects = Array.isArray(liveScan.waitingProjects) ? liveScan.waitingProjects : [];
  let conv = null;
  if (convId) {
    const tr = nekoAnalyzeTranscript(convId);
    const traj = summaries[convId] || null;
    if (traj) {
      if (Number(traj.stepCount) > tr.steps) tr.steps = Number(traj.stepCount);
      if (traj.status === 'CASCADE_RUN_STATUS_RUNNING') tr.isThinking = true;
      else if (traj.status === 'CASCADE_RUN_STATUS_IDLE') tr.isThinking = false;
    }
    const gm = await nekoFetchGeneratorSummary(convId, tr.steps, Boolean(forceRefresh));
    const ctxTok = Math.max(tr.contextTokens, gm.estimatedTokensUsed || 0);
    const ctxMax = gm.maxContextTokens || 0;
    const waitHit = waitingProjects.find((w) => w.convId === convId) || null;
    const tm = traj && traj.trajectoryMetadata && typeof traj.trajectoryMetadata === 'object' ? traj.trajectoryMetadata : {};
    const projId = typeof tm.projectId === 'string' ? tm.projectId.trim().toLowerCase() : '';
    const wsUris = nekoCollectWorkspaceUris(traj);
    const title = (traj && ((traj.annotations && traj.annotations.title) || traj.summary)) || (tr.steps > 0 ? `对话 ${convId.slice(0, 8)}` : '新对话');
    const projectName = (waitHit && waitHit.projectName) || ((projId || wsUris.length > 0) ? nekoResolveProjectName(projId, wsUris, title) : '');
    conv = {
      id: convId,
      title,
      projectName,
      isThinking: waitHit ? false : tr.isThinking,
      waitState: waitHit ? waitHit.kind : '',
      modelLabel: gm.modelLabel || '',
      contextTokens: ctxTok,
      contextMaxTokens: ctxMax,
      contextPct: ctxMax > 0 ? Math.min(100, Math.round((ctxTok / ctxMax) * 1000) / 10) : (tr.steps === 0 && ctxTok === 0 ? 0 : null),
    };
  }
  return { ok: true, ts: Date.now(), conv, waitingProjects };
}

async function nekoListConversations() {
  const { summaries } = await nekoFetchWaitingProjects(false);
  const items = [];
  if (summaries && typeof summaries === 'object') {
    for (const [rawId, s] of Object.entries(summaries)) {
      const id = String(rawId || '').trim().toLowerCase();
      if (!NEKO_UUID_RE.test(id) || !s || typeof s !== 'object') continue;
      const mtimeMs = s.lastModifiedTime ? (Date.parse(s.lastModifiedTime) || 0) : 0;
      const title = (s.annotations && s.annotations.title) || s.summary || `对话 ${id.slice(0, 8)}`;
      const steps = Number(s.stepCount) || 0;
      items.push({ id, title: String(title).trim(), steps, mtimeMs });
    }
  }
  if (items.length === 0 && fs.existsSync(NEKO_BRAIN_DIR)) {
    try {
      for (const d of fs.readdirSync(NEKO_BRAIN_DIR, { withFileTypes: true })) {
        if (!d.isDirectory()) continue;
        const id = d.name.toLowerCase();
        if (!NEKO_UUID_RE.test(id)) continue;
        const tp = path.join(NEKO_BRAIN_DIR, id, '.system_generated', 'logs', 'transcript.jsonl');
        try {
          const st = fs.statSync(tp);
          if (st.isFile()) items.push({ id, title: `对话 ${id.slice(0, 8)}`, steps: 0, mtimeMs: st.mtimeMs });
        } catch {}
      }
    } catch {}
  }
  items.sort((a, b) => (b.mtimeMs || 0) - (a.mtimeMs || 0));
  return items.slice(0, 20).map((it) => {
    const tr = nekoAnalyzeTranscript(it.id);
    return {
      id: it.id,
      title: it.title,
      rounds: tr.rounds,
      steps: Math.max(it.steps, tr.steps),
    };
  });
}

async function nekoGetContextBreakdown(reqConvId) {
  const convId = typeof reqConvId === 'string' ? reqConvId.trim().toLowerCase() : '';
  if (!NEKO_UUID_RE.test(convId)) {
    return {
      ok: true,
      id: '',
      title: '',
      modelLabel: '',
      currentTokens: 0,
      observedCeiling: 0,
      compactCount: 0,
      rounds: 0,
      steps: 0,
      tokPerSec: 0,
      ttftMs: 0,
      cacheHitPct: null,
      totalInputTokens: 0,
      totalCacheReadTokens: 0,
      totalOutputTokens: 0,
      totalTokens: 0,
      serverTokenBreakdown: null,
      categories: [],
      activeSkills: [],
      heaviestSteps: [],
      topFiles: [],
      checkpointSummaryEstTokens: 0,
      activePromptsCount: 0,
      activePlannerStepsCount: 0,
      activeToolCallsCount: 0,
    };
  }
  const [liveScan, tr] = await Promise.all([
    nekoFetchWaitingProjects(false),
    Promise.resolve(nekoAnalyzeTranscript(convId)),
  ]);
  const traj = liveScan && liveScan.summaries ? liveScan.summaries[convId] : null;
  const steps = Math.max(tr.steps, traj ? Number(traj.stepCount) || 0 : 0);
  const gm = await nekoFetchGeneratorSummary(convId, steps, true);
  const currentTokens = Math.max(tr.contextTokens, gm.estimatedTokensUsed || 0);
  const observedCeiling = gm.maxContextTokens || 0;
  const title = (traj && ((traj.annotations && traj.annotations.title) || traj.summary)) || `对话 ${convId.slice(0, 8)}`;
  return {
    ok: true,
    id: convId,
    title,
    modelLabel: gm.modelLabel || '',
    currentTokens,
    observedCeiling,
    compactCount: tr.compactions,
    rounds: tr.rounds,
    steps,
    tokPerSec: gm.tokPerSec || 0,
    ttftMs: gm.ttftMs || 0,
    cacheHitPct: tr.cacheHitPct,
    totalInputTokens: tr.inputTokens,
    totalCacheReadTokens: tr.cacheReadTokens,
    totalOutputTokens: tr.outputTokens,
    totalTokens: tr.totalTokens,
    serverTokenBreakdown: gm.tokenBreakdown || null,
    categories: tr.categories,
    activeSkills: tr.activeSkills,
    heaviestSteps: tr.heaviestSteps,
    topFiles: tr.topFiles,
    checkpointSummaryEstTokens: tr.checkpointSummaryEstTokens,
    activePromptsCount: tr.activePromptsCount,
    activePlannerStepsCount: tr.activePlannerStepsCount,
    activeToolCallsCount: tr.activeToolCallsCount,
    baseTokens: tr.baseTokens,
    cachedSystemPrefixTokens: tr.cachedSystemPrefixTokens,
    activeGrowthTokens: Math.max(0, currentTokens - tr.baseTokens),
  };
}

async function nekoPickFrameDialog(dialog, BrowserWindow, senderWc, frameKey) {
  const key = NEKO_FRAME_KEYS.includes(frameKey) ? frameKey : 'idle';
  if (!dialog) return { ok: false, error: 'Dialog unavailable' };
  const win = BrowserWindow && senderWc ? BrowserWindow.fromWebContents(senderWc) : null;
  const labelMap = { idle: '主形象', eat: '思考(吃大米)差分', xd: '戳一下(><)差分', grin: '彩蛋(呲牙笑)差分', wait: '确认/审查差分' };
  const res = await dialog.showOpenDialog(win || undefined, {
    title: `选择自定义${labelMap[key] || '形象'}图片 (PNG / WebP / JPG / GIF)`,
    filters: [{ name: '图片文件', extensions: ['png', 'webp', 'jpg', 'jpeg', 'gif'] }],
    properties: ['openFile'],
  });
  if (!res || res.canceled || !Array.isArray(res.filePaths) || res.filePaths.length === 0) {
    return { ok: false, canceled: true };
  }
  const srcPath = res.filePaths[0];
  const ext = path.extname(srcPath).toLowerCase();
  if (!NEKO_IMAGE_MIMES[ext]) return { ok: false, error: '不支持的图片格式' };
  const st = fs.statSync(srcPath);
  if (!st.isFile() || st.size <= 0 || st.size > 6 * 1024 * 1024) return { ok: false, error: '图片为空或超过 6MB 限制' };
  fs.mkdirSync(NEKO_CUSTOM_DIR, { recursive: true });
  for (const oldExt of Object.keys(NEKO_IMAGE_MIMES)) {
    const oldFile = path.join(NEKO_CUSTOM_DIR, `${key}${oldExt}`);
    if (fs.existsSync(oldFile)) {
      try { fs.rmSync(oldFile, { force: true }); } catch {}
    }
  }
  const destPath = path.join(NEKO_CUSTOM_DIR, `${key}${ext}`);
  fs.copyFileSync(srcPath, destPath);
  const dataUrl = nekoReadImageDataUrl(destPath, 6 * 1024 * 1024);
  if (!dataUrl) return { ok: false, error: '读取自定义图片失败' };
  const cur = nekoLoadPrefs();
  const prefs = nekoSavePrefs({ customFrames: { ...(cur.customFrames || {}), [key]: destPath } });
  return { ok: true, frameKey: key, dataUrl, prefs };
}

function nekoResetFrames(frameKey) {
  const cur = nekoLoadPrefs();
  const nextCf = { ...(cur.customFrames || {}) };
  const targets = frameKey && NEKO_FRAME_KEYS.includes(frameKey) ? [frameKey] : NEKO_FRAME_KEYS;
  for (const k of targets) {
    if (nextCf[k] && nextCf[k].startsWith(NEKO_CUSTOM_DIR)) {
      try { fs.rmSync(nextCf[k], { force: true }); } catch {}
    }
    nextCf[k] = '';
  }
  const prefs = nekoSavePrefs({ customFrames: nextCf });
  const assets = nekoLoadBootAssets(prefs);
  return { ok: true, prefs, frames: assets.frames, defaultFrames: assets.defaultFrames, builtinSkins: assets.builtinSkins };
}

async function nekoPickAudioDialog(dialog, BrowserWindow, senderWc) {
  if (!dialog) return { ok: false, error: 'Dialog unavailable' };
  const win = BrowserWindow && senderWc ? BrowserWindow.fromWebContents(senderWc) : null;
  const res = await dialog.showOpenDialog(win || undefined, {
    title: '选择 Gemini 猫娘戳一戳音效文件',
    filters: [{ name: '音频文件', extensions: ['wav', 'mp3', 'ogg', 'm4a', 'aac', 'flac', 'webm'] }],
    properties: ['openFile'],
  });
  if (!res || res.canceled || !Array.isArray(res.filePaths) || res.filePaths.length === 0) {
    return { ok: false, canceled: true };
  }
  const filePath = res.filePaths[0];
  const ext = path.extname(filePath).toLowerCase();
  const mime = NEKO_AUDIO_MIMES[ext];
  if (!mime) return { ok: false, error: '不支持的音频格式' };
  const b64 = nekoReadBase64File(filePath, 8 * 1024 * 1024);
  if (!b64) return { ok: false, error: '音频文件为空或超过 8MB 限制' };
  const prefs = nekoSavePrefs({ customAudioPath: filePath, soundSet: 'custom', soundEnabled: true });
  return { ok: true, prefs, customAudio: { path: filePath, name: path.basename(filePath), mime, b64 } };
}

module.exports = {
  initPatchBackend,
  _test: {
    readUserBundle,
    parseConversationMetrics,
    runTokenAnalyticsQuery,
    detectInstalledExternalEditors,
    detectCustomUserFonts,
    redactPredictionText,
    parseTaskChecklistMd,
    sanitizeNextPromptSuggestion,
    predictNextPromptLocal,
    readRehydrateHookEnabled,
    setRehydrateHookEnabled,
    OFFICIAL_GOOGLE_CODESIGN_REQ,
    resolveRunningMacAppPath,
    readAutoRepatchEnabled,
    resolveAutoRepatchScriptPath,
    buildMacPostQuitUpdateScript,
    setupAdhocMacUpdaterBridge,
    readAgInlineDiff,
    isAgSensitivePath,
    resolveAgLocalPath,
    parseAgUnifiedDiff,
    AgOmniPreviewServer,
    parsePatchSemver,
    comparePatchSemver,
    normalizePatchTag,
    isAllowedPatchDownloadUrl,
    extractTagArchiveCandidates,
    normalizePatchReleaseInfo,
    parseGithubReleaseAtom,
    buildPatchSelfUpdateShellScript,
    nekoNormalizePrefs,
    nekoClassifyWaitingStep,
    nekoExtractSkillFromPath,
    nekoClassifyToolCat,
    nekoFormatToolTarget,
    nekoAnalyzeTranscript,
    LOCAL_ENDPOINT,
    USER_DIR,
    CACHE_DIR,
    RUNTIME_DIR,
    RUNTIME_PATCHER_PATH,
    AUTO_REPATCH_LOG_PATH,
    hasSqlite: Boolean(DatabaseSync)
  }
};
"""

    backend_js = "\n".join([
        backend_header,
        helpers_slice,
        caches_slice,
        editors_slice,
        metrics_and_ta_slice,
        cm_helpers_slice,
        backend_footer,
        patch_updater_slice,
        native_addons_slice,
        neko_backend_slice,
    ])
    backend_js = backend_js.replace("__PATCH_DISPLAY__", PATCH_DISPLAY).replace("__PATCH_BUILD_ID__", PATCH_BUILD_ID)

    with open(dst_path, "w", encoding="utf-8") as f:
        f.write(backend_js)

    if os.path.exists(JSC_PATH):
        res = subprocess.run(
            [JSC_PATH, "-e", f"new Function({json.dumps(backend_js)}); print('JSC_BACKEND_SYNTAX_OK');"],
            capture_output=True,
            text=True,
        )
        if res.returncode != 0 or "JSC_BACKEND_SYNTAX_OK" not in res.stdout:
            raise RuntimeError(f"patch_backend.js JSC 语法校验失败:\n{res.stdout}\n{res.stderr}")

    return len(backend_js)


def build_runtime_template() -> int:
    src_path = os.path.join(UPSTREAM_DIR, "runtime.js")
    dst_path = os.path.join(ASSETS_DIR, "runtime_template.js")
    with open(src_path, "r", encoding="utf-8") as f:
        js = f.read()

    # 1. 修复顶层窗口 & preload.js 隔离世界检测 + JSC 测试环境兼容
    js = must_replace(
        js,
        "  if (window.top !== window && !IS_SWARM_PLUGIN_FRAME) return;",
        "  if (typeof window !== 'undefined' && window.top !== undefined && window.top !== window && !IS_SWARM_PLUGIN_FRAME) return;",
        "top-frame-check",
    )

    old_host_block = """  const isPreloadHost = () => {
    if (IS_SWARM_PLUGIN_FRAME || (window.location && window.location.protocol === 'vscode-file:')) {
      return true;
    }
    if (window.__APP_CONFIG__ && window.__APP_CONFIG__.productName === 'antigravity') {
      return true;
    }
    return !!(
      window.electronNative &&
      ((typeof window.electronNative.setTitleBarOverlay === 'function' &&
        window.nativeStorage &&
        typeof window.nativeStorage.getItems === 'function') ||
        (typeof window.electronNative.getZoomLevel === 'function' &&
          window.electronNative.wcvBrowser &&
          typeof window.electronNative.wcvBrowser.setThemeColor === 'function'))
    );
  };"""

    new_host_block = """  const getNativeApi = () => {
    if (typeof window !== 'undefined' && window.electronNative) return window.electronNative;
    if (typeof electronNativeAPI !== 'undefined') return electronNativeAPI;
    return null;
  };
  const getWcvBrowserApi = () => {
    const nat = getNativeApi();
    if (nat && nat.wcvBrowser) return nat.wcvBrowser;
    if (typeof wcvBrowserAPI !== 'undefined') return wcvBrowserAPI;
    return null;
  };
  const getIdeApi = () => {
    if (typeof window !== 'undefined' && window.ide) return window.ide;
    if (typeof ideAPI !== 'undefined') return ideAPI;
    return null;
  };
  const isSshRemoteHost = () => {
    if (typeof window !== 'undefined' && window.sshRemote && window.sshRemote.kind === 'ssh') return true;
    if (typeof isRemoteWindow !== 'undefined' && isRemoteWindow) return true;
    return false;
  };
  const v10DispatchCustomEvent = (name, detail) => {
    try {
      if (typeof CustomEvent === 'function' && typeof document !== 'undefined' && typeof document.dispatchEvent === 'function') {
        document.dispatchEvent(new CustomEvent(name, detail === undefined ? undefined : { detail }));
      }
    } catch (e) {}
  };
  const isPreloadHost = () => {
    if (IS_SWARM_PLUGIN_FRAME) return true;
    if (typeof window === 'undefined') return false;
    if (window.top !== undefined && window.top !== window) return false;
    if (!window.location || !window.location.protocol) return true;
    if (window.location.protocol === 'about:') {
      return !!(typeof document !== 'undefined' && document.documentElement && document.documentElement.hasAttribute('data-ag-test'));
    }
    if (/^(?:vscode-file|app|file):$/i.test(window.location.protocol)) {
      return true;
    }
    if (/^(?:127\\.0\\.0\\.1|localhost)$/i.test(window.location.hostname || '')) {
      return true;
    }
    if (window.__APP_CONFIG__ && window.__APP_CONFIG__.productName === 'antigravity') {
      return true;
    }
    return !!(getNativeApi() || typeof electronNativeAPI !== 'undefined');
  };"""
    js = must_replace(js, old_host_block, new_host_block, "isPreloadHost")

    # 2. 更新版本、读取 v10_user 配置包、挂载零 CDP IPC 桥与持久化读写
    old_boot_cfg = """  const PATCH_VERSION = boot.version || '20261126-v6.0.5';
  const DETECTED_OS =
    boot.platform || (/Win/i.test(navigator.platform || '') ? 'win32' : /Mac/i.test(navigator.platform || '') ? 'darwin' : 'linux');
  const ENABLED = boot.enabled !== false;
  const CSS_TEXT = boot.cssText || '';
  const CUSTOM_CSS_TEXT = boot.customCss || '';
  const THEME_VARS = boot.themeVars && typeof boot.themeVars === 'object' ? boot.themeVars : {};
  const DARK_THEME_VARS = boot.darkThemeVars && typeof boot.darkThemeVars === 'object' ? boot.darkThemeVars : {};
  const MODULES = Object.assign(
    {
      i18n: true,
      metrics: true,
      tokenAnalytics: true,
      googleFonts: true,
      composerWaxSeal: true,
      contextMenu: true,
      deadlockHealer: true,
      coldBootHealer: true,
      zoomShortcuts: true,
      cdpAutoRelaunch: true,
      customCss: true,
      customJs: true
    },
    boot.modules || {}
  );

  const DEFAULT_PRESET = boot.preset || 'morandi';
  const DEFAULT_DARK_PRESET = boot.darkPreset || 'onyx';"""

    new_boot_cfg = """  const V10_IPC =
    typeof electron_1 !== 'undefined' && electron_1 && electron_1.ipcRenderer ? electron_1.ipcRenderer : null;
  let v10UserBundle = null;
  if (!IS_SWARM_PLUGIN_FRAME && V10_IPC && typeof V10_IPC.sendSync === 'function') {
    try {
      const b = V10_IPC.sendSync('v10:user-config:read-sync');
      if (b && typeof b === 'object') v10UserBundle = b;
    } catch (e) {}
  }
  if (!v10UserBundle && boot.userBundle && typeof boot.userBundle === 'object') {
    v10UserBundle = boot.userBundle;
  }

  const PATCH_VERSION = (v10UserBundle && v10UserBundle.version) || boot.version || '__PATCH_BUILD_ID__';
  const DETECTED_OS =
    boot.platform ||
    (typeof navigator !== 'undefined'
      ? /Win/i.test(navigator.platform || '')
        ? 'win32'
        : /Mac/i.test(navigator.platform || '')
          ? 'darwin'
          : 'linux'
      : 'darwin');
  const ENABLED = v10UserBundle && typeof v10UserBundle.enabled === 'boolean' ? v10UserBundle.enabled : boot.enabled !== false;
  const CSS_TEXT = boot.cssText || '';
  let CUSTOM_CSS_TEXT = (v10UserBundle && typeof v10UserBundle.customCss === 'string' ? v10UserBundle.customCss : boot.customCss) || '';
  let USER_CUSTOM_JS_TEXT = (v10UserBundle && typeof v10UserBundle.customJs === 'string' ? v10UserBundle.customJs : boot.customJs) || '';
  let USER_CUSTOM_JS_HASH = (v10UserBundle && v10UserBundle.customJsHash) || '';
  let THEME_VARS = Object.assign(
    {},
    boot.themeVars && typeof boot.themeVars === 'object' ? boot.themeVars : {},
    v10UserBundle && v10UserBundle.themeVars && typeof v10UserBundle.themeVars === 'object' ? v10UserBundle.themeVars : {}
  );
  let DARK_THEME_VARS = Object.assign(
    {},
    boot.darkThemeVars && typeof boot.darkThemeVars === 'object' ? boot.darkThemeVars : {},
    v10UserBundle && v10UserBundle.darkThemeVars && typeof v10UserBundle.darkThemeVars === 'object' ? v10UserBundle.darkThemeVars : {}
  );
  const MODULES = Object.assign(
    {
      i18n: true,
      metrics: true,
      tokenAnalytics: true,
      googleFonts: false,
      composerWaxSeal: true,
      contextMenu: true,
      deadlockHealer: true,
      coldBootHealer: false,
      zoomShortcuts: true,
      cdpAutoRelaunch: false,
      customCss: true,
      customJs: true,
      quotaBar: true,
      nextPrompt: true,
      patchUpdateCheck: true
    },
    boot.modules || {},
    (v10UserBundle && v10UserBundle.modules) || {}
  );
  MODULES.googleFonts = false;
  MODULES.coldBootHealer = false;
  MODULES.cdpAutoRelaunch = false;
  if (v10UserBundle && v10UserBundle.sqliteAvailable === false && !(boot.userBundle && boot.userBundle.sqliteAvailable)) {
    MODULES.metrics = false;
    MODULES.tokenAnalytics = false;
  }

  boot.rehydrateEnabled = Boolean(
    (v10UserBundle && typeof v10UserBundle.rehydrateEnabled === 'boolean' && v10UserBundle.rehydrateEnabled) ||
      (boot.userBundle && boot.userBundle.rehydrateEnabled)
  );
  boot.nextPromptHasApiKey = Boolean(
    (v10UserBundle && v10UserBundle.nextPromptHasApiKey) || (boot.userBundle && boot.userBundle.nextPromptHasApiKey)
  );
  boot.nextPromptModel = String(
    (v10UserBundle && v10UserBundle.nextPromptModel) || (boot.userBundle && boot.userBundle.nextPromptModel) || 'gemini-2.5-flash'
  );

  if (v10UserBundle) {
    if (Array.isArray(v10UserBundle.installedEditors)) {
      boot.installedEditors = v10UserBundle.installedEditors;
    }
    boot.config = Object.assign({}, boot.config || {}, v10UserBundle.config || {}, { modules: MODULES, enabled: ENABLED });
  } else {
    boot.config = Object.assign({}, boot.config || {}, { modules: MODULES, enabled: ENABLED });
  }

  const rawUserOverrideInit =
    (v10UserBundle && v10UserBundle.i18nOverride && typeof v10UserBundle.i18nOverride === 'object' ? v10UserBundle.i18nOverride : null) ||
    (boot.userI18nOverride && typeof boot.userI18nOverride === 'object' ? boot.userI18nOverride : {});
  boot.i18nOverrideKeys = Object.keys(rawUserOverrideInit);

  const DEFAULT_PRESET = (v10UserBundle && v10UserBundle.preset) || boot.preset || 'native';
  const DEFAULT_DARK_PRESET = (v10UserBundle && v10UserBundle.darkPreset) || boot.darkPreset || 'onyx';
  const V10_AMBIENT_MODES = new Set(['off', 'snow', 'stardust', 'sakura', 'autumn']);
  const V10_AMBIENT_SCOPES = new Set(['column', 'official', 'fullscreen']);
  const V10_MASCOT_DRAGS = new Set(['default', 'window']);
  function normalizeAmbientEffect(val) {
    const s = String(val || '').trim().toLowerCase();
    return V10_AMBIENT_MODES.has(s) ? s : 'off';
  }
  let DEFAULT_AMBIENT = normalizeAmbientEffect(
    (v10UserBundle && v10UserBundle.defaultAmbient) ||
      (boot.config && boot.config.defaultAmbient) ||
      boot.defaultAmbient ||
      'off'
  );
  let V10_CUSTOM_FONTS = Array.isArray(v10UserBundle && v10UserBundle.customFonts)
    ? v10UserBundle.customFonts
    : Array.isArray(boot.customFonts)
      ? boot.customFonts
      : [];

  if (!IS_SWARM_PLUGIN_FRAME && V10_IPC) {
    window.__agRequestMetrics = (payloadStr) => {
      if (typeof V10_IPC.send === 'function') {
        try {
          V10_IPC.send('v10:metrics:subscribe', String(payloadStr || ''));
        } catch (e) {}
      }
    };
    window.__agRequestTokenAnalytics = (payloadStr) => {
      let reqId = '';
      try {
        const parsed = JSON.parse(String(payloadStr || '{}'));
        reqId = String(parsed.reqId || '');
      } catch (e) {}
      if (typeof V10_IPC.invoke !== 'function') {
        if (typeof window.__ag_on_token_analytics === 'function') {
          window.__ag_on_token_analytics(reqId, { ok: false, error: 'IPC unavailable' });
        }
        return;
      }
      Promise.resolve(V10_IPC.invoke('v10:token-analytics:query', String(payloadStr || '{}')))
        .then(
          (res) => {
            if (typeof window.__ag_on_token_analytics === 'function') {
              window.__ag_on_token_analytics(reqId, res || { ok: false, error: 'Empty response' });
            }
          },
          (err) => {
            if (typeof window.__ag_on_token_analytics === 'function') {
              window.__ag_on_token_analytics(reqId, { ok: false, error: (err && err.message) || String(err || 'IPC error') });
            }
          }
        )
        .catch(() => {});
    };
    window.__agOpenInBrowser = (payloadStr) => {
      if (typeof V10_IPC.send === 'function') {
        try {
          V10_IPC.send('v10:open-in-browser', String(payloadStr || ''));
        } catch (e) {}
      }
    };
    window.__agOpenInEditor = (payloadStr) => {
      if (typeof V10_IPC.send === 'function') {
        try {
          V10_IPC.send('v10:open-in-editor', String(payloadStr || ''));
        } catch (e) {}
      }
    };
    window.__agPredictNextPrompt = (payloadStr) => {
      if (typeof V10_IPC.invoke !== 'function') {
        return Promise.resolve({ ok: false, suggestion: '', source: 'unavailable' });
      }
      return Promise.resolve(V10_IPC.invoke('v10:next-prompt:predict', String(payloadStr || '{}'))).catch(() => ({
        ok: false,
        suggestion: '',
        source: 'error'
      }));
    };
    window.__agToggleRehydrate = (enabled) => {
      if (typeof V10_IPC.invoke !== 'function') {
        return Promise.resolve({ ok: false, enabled: Boolean(boot.rehydrateEnabled) });
      }
      return Promise.resolve(V10_IPC.invoke('v10:rehydrate:toggle', Boolean(enabled))).catch(() => ({
        ok: false,
        enabled: Boolean(boot.rehydrateEnabled)
      }));
    };
    window.__agReadInlineDiff = (payloadStr) => {
      if (typeof V10_IPC.invoke !== 'function') {
        return Promise.resolve({ ok: false, error: 'ipc-unavailable' });
      }
      return Promise.resolve(V10_IPC.invoke('v10:inline-diff:read', String(payloadStr || '{}'))).catch(() => ({
        ok: false,
        error: 'ipc-error'
      }));
    };
    window.__agOmniRpc = (payloadStr) => {
      if (typeof V10_IPC.invoke !== 'function') {
        return Promise.resolve({ ok: false, error: 'ipc-unavailable' });
      }
      return Promise.resolve(V10_IPC.invoke('v10:omni:rpc', String(payloadStr || '{}'))).catch(() => ({
        ok: false,
        error: 'ipc-error'
      }));
    };
  }

  const V10_STORAGE_KEYS = {
    light: { ls: 'theme-color-flavor', ipc: 'ag.patch.lightPreset', legacyIpc: 'ag.v10.lightPreset' },
    dark: { ls: 'theme-dark-flavor', ipc: 'ag.patch.darkPreset', legacyIpc: 'ag.v10.darkPreset' },
    uiLang: { ls: 'ag-patch-ui-lang', ipc: 'ag.patch.uiLang', legacyIpc: 'ag.v10.uiLang', legacyLs: 'ag-v10-ui-lang' },
    fonts: { ls: 'ag-patch-font-prefs', ipc: 'ag.patch.fontPrefs', legacyIpc: 'ag.v10.fontPrefs', legacyLs: 'ag-v10-font-prefs' },
    nextPrompt: { ls: 'ag-patch-next-prompt', ipc: 'ag.patch.nextPromptEnabled' },
    addons: { ls: 'ag-patch-addons-v1', ipc: 'ag.patch.addons' },
    patchUpdate: { ls: 'ag-patch-update-prefs-v1', ipc: 'ag.patch.updatePrefs' }
  };
  function v10ReadStorage(lsKey) {
    try {
      if (typeof Storage !== 'undefined' && Storage.prototype && typeof localStorage !== 'undefined') {
        return Storage.prototype.getItem.call(localStorage, lsKey);
      }
      if (typeof localStorage !== 'undefined' && typeof localStorage.getItem === 'function') {
        return localStorage.getItem(lsKey);
      }
    } catch (e) {}
    return null;
  }
  function v10WriteStorage(lsKey, val) {
    try {
      if (typeof Storage !== 'undefined' && Storage.prototype && typeof localStorage !== 'undefined') {
        Storage.prototype.setItem.call(localStorage, lsKey, val);
      } else if (typeof localStorage !== 'undefined' && typeof localStorage.setItem === 'function') {
        localStorage.setItem(lsKey, val);
      }
    } catch (e) {}
  }
  if (!IS_SWARM_PLUGIN_FRAME && V10_IPC && typeof V10_IPC.sendSync === 'function') {
    try {
      const diskItems = V10_IPC.sendSync('storage:get-items-sync');
      if (diskItems && typeof diskItems === 'object') {
        for (const kind of Object.keys(V10_STORAGE_KEYS)) {
          const cfg = V10_STORAGE_KEYS[kind];
          const diskVal =
            (typeof diskItems[cfg.ipc] === 'string' && diskItems[cfg.ipc]) ||
            (cfg.legacyIpc && typeof diskItems[cfg.legacyIpc] === 'string' && diskItems[cfg.legacyIpc]) ||
            '';
          if (diskVal) {
            v10WriteStorage(cfg.ls, diskVal);
          }
        }
      }
    } catch (e) {}
  }
  if (!IS_SWARM_PLUGIN_FRAME) {
    for (const kind of Object.keys(V10_STORAGE_KEYS)) {
      const cfg = V10_STORAGE_KEYS[kind];
      if (cfg.legacyLs && !v10ReadStorage(cfg.ls)) {
        const oldLsVal = v10ReadStorage(cfg.legacyLs);
        if (typeof oldLsVal === 'string' && oldLsVal) {
          v10WriteStorage(cfg.ls, oldLsVal);
        }
      }
    }
  }
  window.__agSetLightPreset = (val) => {
    v10WriteStorage(V10_STORAGE_KEYS.light.ls, val);
    if (V10_IPC && typeof V10_IPC.invoke === 'function') {
      Promise.resolve(V10_IPC.invoke('storage:update-items', { [V10_STORAGE_KEYS.light.ipc]: val })).catch(() => {});
    }
  };
  window.__agSetDarkPreset = (val) => {
    v10WriteStorage(V10_STORAGE_KEYS.dark.ls, val);
    if (V10_IPC && typeof V10_IPC.invoke === 'function') {
      Promise.resolve(V10_IPC.invoke('storage:update-items', { [V10_STORAGE_KEYS.dark.ipc]: val })).catch(() => {});
    }
  };
  window.__agSetUiLang = (val) => {
    v10WriteStorage(V10_STORAGE_KEYS.uiLang.ls, val);
    if (V10_IPC && typeof V10_IPC.invoke === 'function') {
      Promise.resolve(V10_IPC.invoke('storage:update-items', { [V10_STORAGE_KEYS.uiLang.ipc]: val })).catch(() => {});
    }
  };
  window.__agSetFontPrefs = (val) => {
    v10WriteStorage(V10_STORAGE_KEYS.fonts.ls, val);
    if (V10_IPC && typeof V10_IPC.invoke === 'function') {
      Promise.resolve(V10_IPC.invoke('storage:update-items', { [V10_STORAGE_KEYS.fonts.ipc]: val })).catch(() => {});
    }
  };
  window.__agSetNextPromptPref = (val) => {
    v10WriteStorage(V10_STORAGE_KEYS.nextPrompt.ls, val);
    if (V10_IPC && typeof V10_IPC.invoke === 'function') {
      Promise.resolve(V10_IPC.invoke('storage:update-items', { [V10_STORAGE_KEYS.nextPrompt.ipc]: val })).catch(() => {});
    }
  };
  const V10_ADDON_PREFS_DEFAULT = Object.freeze({
    mascot: 'crab',
    mascotLastOn: 'crab',
    mascotDrag: 'default',
    nekoAssistant: true,
    contextObserver: true,
    contextRingEnhance: true,
    ambient: 'off',
    ambientLastOn: 'snow',
    ambientScope: 'column',
    effortSlider: true,
    inlineDiff: true,
    omniViewer: true
  });
  function v10NormalizeAddonPrefs(raw) {
    const src = raw && typeof raw === 'object' ? raw : {};
    const m = typeof src.mascot === 'string' && src.mascot.trim() ? src.mascot.trim() : V10_ADDON_PREFS_DEFAULT.mascot;
    const mLast = typeof src.mascotLastOn === 'string' && src.mascotLastOn.trim() && src.mascotLastOn !== 'off'
      ? src.mascotLastOn.trim()
      : (m !== 'off' ? m : 'crab');
    const rawDrag = typeof src.mascotDrag === 'string' ? src.mascotDrag.trim().toLowerCase() : '';
    const mascotDrag = V10_MASCOT_DRAGS.has(rawDrag) ? rawDrag : V10_ADDON_PREFS_DEFAULT.mascotDrag;
    const fallbackAmbient = DEFAULT_AMBIENT || V10_ADDON_PREFS_DEFAULT.ambient;
    const rawAmbient = typeof src.ambient === 'string' ? src.ambient.trim().toLowerCase() : '';
    const ambient = V10_AMBIENT_MODES.has(rawAmbient) ? rawAmbient : fallbackAmbient;
    const rawAmbLast = typeof src.ambientLastOn === 'string' ? src.ambientLastOn.trim().toLowerCase() : '';
    const ambientLastOn = V10_AMBIENT_MODES.has(rawAmbLast) && rawAmbLast !== 'off'
      ? rawAmbLast
      : (ambient !== 'off' ? ambient : (fallbackAmbient !== 'off' ? fallbackAmbient : 'snow'));
    const rawScope = typeof src.ambientScope === 'string' ? src.ambientScope.trim().toLowerCase() : '';
    const ambientScope = V10_AMBIENT_SCOPES.has(rawScope) ? rawScope : V10_ADDON_PREFS_DEFAULT.ambientScope;
    return {
      mascot: m,
      mascotLastOn: mLast,
      mascotDrag,
      nekoAssistant: src.nekoAssistant !== false,
      contextObserver: src.contextObserver !== false,
      contextRingEnhance: src.contextRingEnhance !== false,
      ambient,
      ambientLastOn,
      ambientScope,
      effortSlider: src.effortSlider !== false,
      inlineDiff: src.inlineDiff !== false,
      omniViewer: src.omniViewer !== false
    };
  }
  const v10SyncAddonDomAttrs = (prefs) => {
    try {
      const enhanced = !prefs || prefs.contextRingEnhance !== false;
      const docEl = typeof document !== 'undefined' ? document.documentElement : null;
      if (docEl && typeof docEl.setAttribute === 'function') {
        docEl.setAttribute('data-ag-ctx-ring-enhance', enhanced ? '1' : '0');
      }
      if (enhanced && typeof document !== 'undefined') {
        const tt = typeof document.getElementById === 'function' ? document.getElementById('ag-live-metrics-tooltip') : null;
        if (tt && tt.getAttribute && tt.getAttribute('data-visible') === '1') {
          tt.setAttribute('data-visible', '0');
        }
        if (typeof window !== 'undefined') window.__ag_active_tooltip_pill = null;
      }
    } catch (e) {}
  };
  window.__agReadAddonPrefs = () => {
    try {
      const raw = v10ReadStorage(V10_STORAGE_KEYS.addons.ls);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          const norm = v10NormalizeAddonPrefs(parsed);
          v10SyncAddonDomAttrs(norm);
          return norm;
        }
      }
    } catch (e) {}
    const defNorm = v10NormalizeAddonPrefs(null);
    v10SyncAddonDomAttrs(defNorm);
    return defNorm;
  };
  v10SyncAddonDomAttrs(window.__agReadAddonPrefs());
  window.__agSetAddonPrefs = (patch, persist = true) => {
    const cur = window.__agReadAddonPrefs();
    const next = v10NormalizeAddonPrefs(Object.assign({}, cur, patch || {}));
    if (next.mascot && next.mascot !== 'off') next.mascotLastOn = next.mascot;
    if (next.ambient && next.ambient !== 'off') next.ambientLastOn = next.ambient;
    v10SyncAddonDomAttrs(next);
    const serialized = JSON.stringify(next);
    if (persist) {
      v10WriteStorage(V10_STORAGE_KEYS.addons.ls, serialized);
      if (V10_IPC && typeof V10_IPC.invoke === 'function') {
        Promise.resolve(V10_IPC.invoke('storage:update-items', { [V10_STORAGE_KEYS.addons.ipc]: serialized })).catch(() => {});
      }
    }
    v10DispatchCustomEvent('__ag_v10_addon_prefs_sync', serialized);
    if (typeof window.__ag_sync_font_rows_fn === 'function') {
      try { window.__ag_sync_font_rows_fn(); } catch (e) {}
    }
    return next;
  };
  const V10_PATCH_UPDATE_PREFS_DEFAULT = Object.freeze({
    autoCheck: true,
    ignoredVersion: ''
  });
  function v10NormalizePatchUpdatePrefs(raw) {
    const src = raw && typeof raw === 'object' ? raw : {};
    return {
      autoCheck: src.autoCheck !== false,
      ignoredVersion: typeof src.ignoredVersion === 'string' ? src.ignoredVersion.trim().slice(0, 48) : ''
    };
  }
  window.__agReadPatchUpdatePrefs = () => {
    try {
      const raw = v10ReadStorage(V10_STORAGE_KEYS.patchUpdate.ls);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') return v10NormalizePatchUpdatePrefs(parsed);
      }
    } catch (e) {}
    return v10NormalizePatchUpdatePrefs(null);
  };
  window.__agSetPatchUpdatePrefs = (patch, persist = true) => {
    const cur = window.__agReadPatchUpdatePrefs();
    const next = v10NormalizePatchUpdatePrefs(Object.assign({}, cur, patch || {}));
    const serialized = JSON.stringify(next);
    if (persist) {
      v10WriteStorage(V10_STORAGE_KEYS.patchUpdate.ls, serialized);
      if (V10_IPC && typeof V10_IPC.invoke === 'function') {
        Promise.resolve(V10_IPC.invoke('storage:update-items', { [V10_STORAGE_KEYS.patchUpdate.ipc]: serialized })).catch(() => {});
      }
    }
    v10DispatchCustomEvent('__ag_v10_patch_update_prefs_sync', serialized);
    if (typeof window.__ag_sync_font_rows_fn === 'function') {
      try { window.__ag_sync_font_rows_fn(); } catch (e) {}
    }
    return next;
  };
  window.__agOpenOmniFile = (fsPath, title) => {
    if (!fsPath || typeof window.__agOmniRpc !== 'function') return;
    const theme = document.documentElement?.getAttribute?.('data-ag-theme-mode') === 'light' ? 'light' : 'dark';
    const lang = document.documentElement?.getAttribute?.('data-ag-lang') === 'en' ? 'en' : 'zh-CN';
    void window.__agOmniRpc(JSON.stringify({ action: 'inspectPath', path: fsPath, theme, lang })).then((res) => {
      if (res && res.ok && res.viewerUrl) {
        v10DispatchCustomEvent('__ag_v10_open_side_preview', JSON.stringify({
          url: res.viewerUrl,
          title: title || res.fileName || fsPath,
          filePath: res.absPath || fsPath
        }));
      }
    });
  };"""
    js = must_replace(js, old_boot_cfg, new_boot_cfg, "boot-cfg-and-storage")

    # 3. 更新 uiLang 初始化逻辑：优先从持久化读取
    old_lang_init = """    if (!HAS_LOCALE_PACK) {
      window.__ag_runtime_ui_lang = 'en';
    } else if (window.__ag_host_ui_lang === 'en' || window.__ag_host_ui_lang === 'target') {
      window.__ag_runtime_ui_lang = window.__ag_host_ui_lang;
    } else {
      window.__ag_runtime_ui_lang = MODULES.i18n === false ? 'en' : 'target';
    }"""

    new_lang_init = """    const persistedUiLang = v10ReadStorage(V10_STORAGE_KEYS.uiLang.ls);
    if (!HAS_LOCALE_PACK) {
      window.__ag_runtime_ui_lang = 'en';
    } else if (persistedUiLang === 'en' || persistedUiLang === 'target') {
      window.__ag_runtime_ui_lang = persistedUiLang;
    } else if (window.__ag_host_ui_lang === 'en' || window.__ag_host_ui_lang === 'target') {
      window.__ag_runtime_ui_lang = window.__ag_host_ui_lang;
    } else {
      window.__ag_runtime_ui_lang = MODULES.i18n === false ? 'en' : 'target';
    }
    if (!IS_SWARM_PLUGIN_FRAME && V10_IPC && typeof V10_IPC.send === 'function') {
      try {
        V10_IPC.send('v10:ui-lang:set', window.__ag_runtime_ui_lang);
      } catch (e) {}
    }"""
    js = must_replace(js, old_lang_init, new_lang_init, "lang-init")

    # 4. getNativeApi / getWcvBrowserApi 替换 window.electronNative（兼容 preload 隔离世界）
    js = must_replace(
        js,
        """    if (window.electronNative?.customWindowControls === true) return;
    try {
      const setOverlay = window.electronNative?.setTitleBarOverlay;""",
        """    const _natWin = getNativeApi();
    if (_natWin?.customWindowControls === true) return;
    try {
      const setOverlay = _natWin?.setTitleBarOverlay;""",
        "syncWinTitleBarOverlay-native",
    )
    js = must_replace(
        js,
        "const setThemeColor = window.electronNative?.wcvBrowser?.setThemeColor;",
        "const setThemeColor = getWcvBrowserApi()?.setThemeColor;",
        "syncCurtainSurfaceColor-native",
    )

    # 4.1 保护配额条插件与独立字体面板 DOM 不被汉化引擎扫描
    js = must_replace(
        js,
        "[data-ag-lang-row=\"1\"], [data-ag-sys-follow-row=\"1\"]';",
        "[data-ag-lang-row=\"1\"], [data-ag-sys-follow-row=\"1\"], #ag-sidebar-quota-wrap, #ag-sidebar-quota-btn, #ag-titlebar-quota-pill, #ag-quota-tooltip, #ag-quota-bar-card, [data-ag-quota-bar], [data-ag-quota-ui], [data-ag-font-ui], [data-ag-next-prompt-ui], [data-ag-enhance-ui], [data-ag-no-i18n]';",
        "exclude-quota-bar-default",
    )
    js = must_replace(
        js,
        "[data-testid=\"swarm-raw\"], #swarm-title';",
        "[data-testid=\"swarm-raw\"], #swarm-title, #ag-sidebar-quota-wrap, #ag-sidebar-quota-btn, #ag-titlebar-quota-pill, #ag-quota-tooltip, #ag-quota-bar-card, [data-ag-quota-bar], [data-ag-quota-ui], [data-ag-font-ui], [data-ag-next-prompt-ui], [data-ag-enhance-ui], [data-ag-no-i18n]';",
        "exclude-quota-bar-immutable",
    )

    # 4.2 将 user/custom.css 中的插件控件块（如 quota-bar）拆出为常驻 #ag-user-plugin-widgets，避免 native 模式下被 disabled
    old_user_css_mount = """  let userStyle = document.getElementById('antigravity-user-custom-style');
  if (MODULES.customCss && CUSTOM_CSS_TEXT.trim()) {
    if (!userStyle) {
      userStyle = document.createElement('style');
      userStyle.id = 'antigravity-user-custom-style';
      if (headTarget) headTarget.appendChild(userStyle);
    }
    if (userStyle.textContent !== CUSTOM_CSS_TEXT) {
      userStyle.textContent = CUSTOM_CSS_TEXT;
      window.__ag_style_rev = (window.__ag_style_rev || 0) + 1;
    }
  } else if (userStyle) {
    userStyle.remove();
    window.__ag_style_rev = (window.__ag_style_rev || 0) + 1;
  }"""

    new_user_css_mount = """  function splitUserCustomCss(rawCss) {
    const src = String(rawCss || '');
    const startMark = '/* __AG_PLUGIN_QUOTA_BAR_START__ */';
    const endMark = '/* __AG_PLUGIN_QUOTA_BAR_END__ */';
    const sIdx = src.indexOf(startMark);
    const eIdx = sIdx >= 0 ? src.indexOf(endMark, sIdx + startMark.length) : -1;
    if (sIdx >= 0 && eIdx > sIdx) {
      const endPos = eIdx + endMark.length;
      const pluginCss = src.slice(sIdx, endPos).trim();
      const restCss = (src.slice(0, sIdx) + src.slice(endPos)).trim();
      return { pluginCss, themeCss: restCss };
    }
    return { pluginCss: '', themeCss: src.trim() };
  }

  function applyUserCustomCss(rawCss) {
    const h = document.head || document.getElementsByTagName('head')[0] || document.documentElement;
    const { pluginCss, themeCss } = MODULES.customCss ? splitUserCustomCss(rawCss) : { pluginCss: '', themeCss: '' };

    let pluginStyle = document.getElementById('ag-user-plugin-widgets');
    if (pluginCss) {
      if (!pluginStyle) {
        pluginStyle = document.createElement('style');
        pluginStyle.id = 'ag-user-plugin-widgets';
        if (h) h.appendChild(pluginStyle);
      }
      if (pluginStyle.textContent !== pluginCss) {
        pluginStyle.textContent = pluginCss;
        window.__ag_style_rev = (window.__ag_style_rev || 0) + 1;
      }
      if (pluginStyle.disabled) pluginStyle.disabled = false;
      if (pluginStyle.sheet && pluginStyle.sheet.disabled) {
        try {
          pluginStyle.sheet.disabled = false;
        } catch (e) {}
      }
    } else if (pluginStyle) {
      pluginStyle.remove();
      window.__ag_style_rev = (window.__ag_style_rev || 0) + 1;
    }

    let userStyle = document.getElementById('antigravity-user-custom-style');
    if (themeCss) {
      if (!userStyle) {
        userStyle = document.createElement('style');
        userStyle.id = 'antigravity-user-custom-style';
        if (h) h.appendChild(userStyle);
      }
      if (userStyle.textContent !== themeCss) {
        userStyle.textContent = themeCss;
        window.__ag_style_rev = (window.__ag_style_rev || 0) + 1;
      }
    } else if (userStyle) {
      userStyle.remove();
      window.__ag_style_rev = (window.__ag_style_rev || 0) + 1;
    }
  }
  applyUserCustomCss(CUSTOM_CSS_TEXT);"""
    js = must_replace(js, old_user_css_mount, new_user_css_mount, "split-user-plugin-css")

    new_font_engine_block = """  applyUserCustomCss(CUSTOM_CSS_TEXT);

  // V10.2 独立混搭字体引擎 (#ag-v10-font-override 常驻启用，独立于配色主题，原版配色与各皮肤下均生效)
  const V10_FONT_PREFS_DEFAULT = { ui: 'default', chat: 'default', input: 'default', code: 'default', chatSize: 'default' };
  const V10_CHAT_SIZE_ALLOWED = new Set(['default', '14px', '15px', '16px', '17px', '18px']);
  const V10_FONT_CATALOG = {
    ui: [
      { id: 'default', zh: '默认（跟随主题/原版）', en: 'Default (Theme / Native)', stack: '', resetAxes: false },
      { id: 'pingfang', zh: '苹方 (PingFang SC)', en: 'PingFang SC (Apple)', stack: "-apple-system, BlinkMacSystemFont, 'PingFang SC', 'Hiragino Sans GB', sans-serif", resetAxes: true },
      { id: 'pingfang-gsf', zh: '官方西文 + 苹方中文', en: 'Google Sans + PingFang SC', stack: "'Google Sans Flex', 'Google Sans', 'PingFang SC', 'Hiragino Sans GB', sans-serif", resetAxes: false },
      { id: 'sarasa-ui', zh: '更纱黑体 UI', en: 'Sarasa UI SC', stack: "'AgSarasaUI', 'Sarasa UI SC', '更纱黑体 UI SC', 'PingFang SC', sans-serif", resetAxes: true },
      { id: 'sarasa-gsf', zh: '官方西文 + 更纱黑体 UI', en: 'Google Sans + Sarasa UI SC', stack: "'Google Sans Flex', 'Google Sans', 'AgSarasaUI', 'Sarasa UI SC', '更纱黑体 UI SC', 'PingFang SC', sans-serif", resetAxes: false },
      { id: 'hiragino', zh: '冬青黑体 (Hiragino Sans GB)', en: 'Hiragino Sans GB', stack: "-apple-system, 'Hiragino Sans GB', 'PingFang SC', sans-serif", resetAxes: true },
      { id: 'heiti', zh: '黑体-简 (Heiti SC)', en: 'Heiti SC', stack: "-apple-system, 'Heiti SC', 'PingFang SC', sans-serif", resetAxes: true },
      { id: 'songti', zh: '宋体-简 (Songti SC)', en: 'Songti SC', stack: "Georgia, 'Songti SC', 'PingFang SC', serif", resetAxes: true },
      { id: 'kaiti', zh: '楷体-简 (Kaiti SC)', en: 'Kaiti SC', stack: "Georgia, 'Kaiti SC', 'PingFang SC', serif", resetAxes: true },
      { id: 'native-stock', zh: '官方原版字体 (Google Sans)', en: 'Original Stock Font', stack: "'Google Sans Flex', 'Google Sans', 'Inter', -apple-system, BlinkMacSystemFont, 'PingFang SC', sans-serif", resetAxes: false }
    ],
    chat: [
      { id: 'default', zh: '默认（跟随主题/原版）', en: 'Default (Theme / Native)', stack: '' },
      { id: 'pingfang', zh: '苹方 (PingFang SC)', en: 'PingFang SC (Apple)', stack: "-apple-system, BlinkMacSystemFont, 'PingFang SC', 'Hiragino Sans GB', sans-serif" },
      { id: 'pingfang-gsf', zh: '官方西文 + 苹方中文', en: 'Google Sans + PingFang SC', stack: "'Google Sans Flex', 'Google Sans', 'PingFang SC', 'Hiragino Sans GB', sans-serif" },
      { id: 'anthropic-pingfang', zh: 'Anthropic 衬线 + 苹方', en: 'Anthropic Serif + PingFang SC', stack: "'Anthropic Serif', 'Anthropic Serif Web', 'PingFang SC', Georgia, serif" },
      { id: 'anthropic-sarasa', zh: 'Anthropic 衬线 + 更纱 Slab（船板原配）', en: 'Anthropic Serif + Sarasa Slab', stack: "'Anthropic Serif', 'Anthropic Serif Web', 'Sarasa Mono Slab SC', 'Sarasa UI SC', 'PingFang SC', Georgia, serif" },
      { id: 'anthropic-songti', zh: 'Anthropic 衬线 + 宋体书卷', en: 'Anthropic Serif + Songti SC', stack: "'Anthropic Serif', 'Anthropic Serif Web', 'Songti SC', 'PingFang SC', Georgia, serif" },
      { id: 'sarasa-ui', zh: '更纱黑体 UI', en: 'Sarasa UI SC', stack: "'AgSarasaUI', 'Sarasa UI SC', '更纱黑体 UI SC', 'PingFang SC', sans-serif" },
      { id: 'sarasa-slab', zh: '等距更纱黑体 Slab', en: 'Sarasa Mono Slab SC', stack: "'Sarasa Mono Slab SC', '等距更纱黑体 Slab SC', 'PingFang SC', serif" },
      { id: 'hiragino', zh: '冬青黑体 (Hiragino Sans GB)', en: 'Hiragino Sans GB', stack: "-apple-system, 'Hiragino Sans GB', 'PingFang SC', sans-serif" },
      { id: 'songti', zh: '宋体-简 (Songti SC)', en: 'Songti SC', stack: "Georgia, 'Songti SC', 'PingFang SC', serif" },
      { id: 'kaiti', zh: '楷体-简 (Kaiti SC)', en: 'Kaiti SC', stack: "Georgia, 'Kaiti SC', 'PingFang SC', serif" }
    ],
    input: [
      { id: 'default', zh: '默认（跟随主题/原版）', en: 'Default (Theme / Native)', stack: '' },
      { id: 'pingfang', zh: '苹方 (PingFang SC)', en: 'PingFang SC (Apple)', stack: "-apple-system, BlinkMacSystemFont, 'PingFang SC', 'Hiragino Sans GB', sans-serif" },
      { id: 'pingfang-gsf', zh: '官方西文 + 苹方中文', en: 'Google Sans + PingFang SC', stack: "'Google Sans Flex', 'Google Sans', 'PingFang SC', 'Hiragino Sans GB', sans-serif" },
      { id: 'sarasa-ui', zh: '更纱黑体 UI', en: 'Sarasa UI SC', stack: "'AgSarasaUI', 'Sarasa UI SC', '更纱黑体 UI SC', 'PingFang SC', sans-serif" },
      { id: 'sarasa-slab', zh: '等距更纱黑体 Slab（船板原配）', en: 'Sarasa Mono Slab SC', stack: "'Sarasa Mono Slab SC', '等距更纱黑体 Slab SC', 'Anthropic Mono', 'PingFang SC', monospace" },
      { id: 'sf-mono-pingfang', zh: 'SF Mono + 苹方', en: 'SF Mono + PingFang SC', stack: "ui-monospace, 'SF Mono', Menlo, 'PingFang SC', monospace" },
      { id: 'anthropic-mono-pingfang', zh: 'Anthropic Mono + 苹方', en: 'Anthropic Mono + PingFang SC', stack: "'Anthropic Mono', 'Anthropic Mono Web', 'PingFang SC', ui-monospace, monospace" },
      { id: 'hiragino', zh: '冬青黑体 (Hiragino Sans GB)', en: 'Hiragino Sans GB', stack: "-apple-system, 'Hiragino Sans GB', 'PingFang SC', sans-serif" }
    ],
    code: [
      { id: 'default', zh: '默认（跟随主题/原版）', en: 'Default (Theme / Native)', stack: '' },
      { id: 'sf-mono-pingfang', zh: 'SF Mono + 苹方', en: 'SF Mono + PingFang SC', stack: "ui-monospace, 'SF Mono', Menlo, 'PingFang SC', monospace" },
      { id: 'menlo-pingfang', zh: 'Menlo + 苹方', en: 'Menlo + PingFang SC', stack: "Menlo, Monaco, 'PingFang SC', monospace" },
      { id: 'monaco-pingfang', zh: 'Monaco + 苹方', en: 'Monaco + PingFang SC', stack: "Monaco, Menlo, 'PingFang SC', monospace" },
      { id: 'anthropic-mono-pingfang', zh: 'Anthropic Mono + 苹方', en: 'Anthropic Mono + PingFang SC', stack: "'Anthropic Mono', 'Anthropic Mono Web', 'PingFang SC', ui-monospace, monospace" },
      { id: 'anthropic-mono-sarasa', zh: 'Anthropic Mono + 更纱 Slab（船板原配）', en: 'Anthropic Mono + Sarasa Slab', stack: "'Anthropic Mono', 'Anthropic Mono Web', 'Sarasa Mono Slab SC', ui-monospace, monospace" },
      { id: 'sarasa-slab', zh: '等距更纱黑体 Slab', en: 'Sarasa Mono Slab SC', stack: "'Sarasa Mono Slab SC', '等距更纱黑体 Slab SC', ui-monospace, Menlo, monospace" },
      { id: 'pingfang', zh: '苹方 (PingFang SC)', en: 'PingFang SC (Apple)', stack: "'PingFang SC', 'Hiragino Sans GB', sans-serif" }
    ]
  };

  function sanitizeFontFamilyLiteral(name) {
    return String(name || '').replace(/['"\\\\;\\r\\n{}\\u0000]/g, '').trim().slice(0, 96);
  }

  function normalizeSingleFontChoice(slot, rawVal) {
    const val = String(rawVal || 'default').trim();
    if (!val || val === 'default') return 'default';
    if (val.startsWith('custom:')) {
      const fam = sanitizeFontFamilyLiteral(val.slice(7));
      return fam ? 'custom:' + fam : 'default';
    }
    const list = V10_FONT_CATALOG[slot] || [];
    for (let i = 0; i < list.length; i++) {
      if (list[i].id === val) return val;
    }
    return 'default';
  }

  function normalizeV10FontPrefs(raw) {
    let obj = raw;
    if (typeof raw === 'string') {
      try {
        obj = JSON.parse(raw);
      } catch (e) {
        obj = {};
      }
    }
    if (!obj || typeof obj !== 'object') obj = {};
    const rawSize = String(obj.chatSize || 'default').trim();
    return {
      ui: normalizeSingleFontChoice('ui', obj.ui),
      chat: normalizeSingleFontChoice('chat', obj.chat),
      input: normalizeSingleFontChoice('input', obj.input),
      code: normalizeSingleFontChoice('code', obj.code),
      chatSize: V10_CHAT_SIZE_ALLOWED.has(rawSize) ? rawSize : 'default'
    };
  }

  function readV10FontPrefs() {
    const raw = v10ReadStorage(V10_STORAGE_KEYS.fonts.ls);
    return normalizeV10FontPrefs(raw);
  }

  function resolveFontStackInfo(slot, val) {
    if (!val || val === 'default') return null;
    if (val.startsWith('custom:')) {
      const fam = sanitizeFontFamilyLiteral(val.slice(7));
      if (!fam) return null;
      const fb = slot === 'code' ? "'PingFang SC', ui-monospace, monospace" : "'PingFang SC', sans-serif";
      return { stack: `'${fam}', ${fb}`, resetAxes: slot === 'ui' };
    }
    const list = V10_FONT_CATALOG[slot] || [];
    for (let i = 0; i < list.length; i++) {
      if (list[i].id === val && list[i].stack) return list[i];
    }
    return null;
  }

  function buildV10FontOverrideCss(prefs) {
    if (!prefs || typeof prefs !== 'object') return '';
    const rules = [];
    const uiInfo = resolveFontStackInfo('ui', prefs.ui);
    if (uiInfo) {
      rules.push(
        `:root, html, body, body[data-agy-theme], body[data-agy-theme] :where(.font-sans), body[data-agy-font], body[data-agy-font="google-sans"], body[data-agy-font="inter"], body[data-agy-font] :where(.font-sans), .pdf-sdk-root { --font-sans: ${uiInfo.stack} !important; --vscode-font-family: var(--font-sans) !important; --default-font-family: var(--font-sans) !important; --font-family: var(--font-sans) !important; --sdk-font-family: var(--font-sans) !important; --sdk-comment-font-family: var(--font-sans) !important; }`,
        `html, body, body[data-agy-font], button, select, nav, header, aside, .inline-pill:not([data-uri^="file:"]):not([data-uri^="vscode-"]):not([href^="file:"]):not([href^="vscode-"]), .inline-pill:not([data-uri^="file:"]):not([data-uri^="vscode-"]):not([href^="file:"]):not([href^="vscode-"]) .select-text { font-family: var(--font-sans) !important;${uiInfo.resetAxes ? ' font-variation-settings: normal !important;' : ''} }`
      );
    }

    const chatInfo = resolveFontStackInfo('chat', prefs.chat);
    if (chatInfo) {
      rules.push(
        `:is([data-markdown-root], [data-testid="user-message-content"], .agy-user-bubble, .select-text:not([role="dialog"] *), .prose, .markdown, article), :is([data-markdown-root], [data-testid="user-message-content"], .agy-user-bubble, .select-text:not([role="dialog"] *), .prose, .markdown, article) :is(p, li, blockquote, h1, h2, h3, h4, h5, h6, td, th, span, a):not(pre *, code *, kbd *, samp *, .font-mono, .codicon, .google-symbols, [data-uri^="file:"], [data-uri^="vscode-"], a.inline-pill[href^="file:"], a.inline-pill[href^="vscode-"]) { font-family: ${chatInfo.stack} !important; font-variation-settings: normal !important; }`
      );
    }

    const inputInfo = resolveFontStackInfo('input', prefs.input);
    if (inputInfo) {
      rules.push(
        `div[contenteditable="true"], textarea, div[contenteditable="true"] :is(p, span, div), [data-lexical-editor="true"], [data-lexical-editor="true"] :is(p, span, div), [data-lexical-editor="true"] ~ p.pointer-events-none, :is(#antigravity\\\\.agentSidePanelInputBox, [id="antigravity.agentSidePanelInputBox"]) div:has(> [data-lexical-editor="true"]) > p.pointer-events-none, [data-composer], .ProseMirror, .ProseMirror :is(p, span) { font-family: ${inputInfo.stack} !important; font-variation-settings: normal !important; }`
      );
    }

    const codeInfo = resolveFontStackInfo('code', prefs.code);
    if (codeInfo) {
      rules.push(
        `:root, html, body, body[data-agy-theme], body[data-agy-font] { --editor-font-family: ${codeInfo.stack} !important; --font-mono: ${codeInfo.stack} !important; --default-mono-font-family: ${codeInfo.stack} !important; --sdk-font-family-mono: ${codeInfo.stack} !important; }`,
        `code, pre, kbd, samp, .font-mono, [class*="language-"], .monaco-editor, .monaco-editor .view-line, .monaco-diff-editor, .xterm, .xterm-rows, pre .select-text, [class*="group/file-title"], [class*="group/file-title"] .select-text, [class*="file-title"], [class*="file-path"], [data-path], [data-file-path], [data-uri^="file:"], [data-uri^="vscode-"], a.inline-pill[href^="file:"], a.inline-pill[href^="vscode-"], :is([data-uri^="file:"], [data-uri^="vscode-"], a.inline-pill[href^="file:"], a.inline-pill[href^="vscode-"]) .select-text, :is([data-markdown-root], .select-text) :is(code, pre, kbd, samp, .font-mono) { font-family: ${codeInfo.stack} !important; font-variation-settings: normal !important; }`
      );
    }

    if (prefs.chatSize && prefs.chatSize !== 'default' && V10_CHAT_SIZE_ALLOWED.has(prefs.chatSize)) {
      rules.push(
        `:root { --ag-chat-font-size: ${prefs.chatSize}; }`,
        `:is([data-markdown-root], [data-testid="user-message-content"], [data-testid="user-message-content"] .select-text, .agy-user-bubble, .prose, .markdown, [class*="chat-message"]), :is([data-markdown-root], [data-testid="user-message-content"], .agy-user-bubble, .prose, .markdown) :is(p, li, blockquote, td) { font-size: ${prefs.chatSize} !important; }`
      );
    }
    return rules.join('\\n');
  }

  function applyV10FontOverrideStyle(prefs) {
    const norm = normalizeV10FontPrefs(prefs);
    window.__ag_v10_font_prefs = norm;
    const h = document.head || document.getElementsByTagName('head')[0] || document.documentElement;
    const cssOut = buildV10FontOverrideCss(norm);
    let el = document.getElementById('ag-v10-font-override');
    if (cssOut) {
      if (!el) {
        el = document.createElement('style');
        el.id = 'ag-v10-font-override';
        if (h) h.appendChild(el);
      }
      if (el.textContent !== cssOut) {
        el.textContent = cssOut;
      }
      if (el.disabled) el.disabled = false;
      if (el.sheet && el.sheet.disabled) {
        try {
          el.sheet.disabled = false;
        } catch (e) {}
      }
    } else if (el) {
      el.remove();
    }
    if (typeof window.__ag_sync_font_rows_fn === 'function') {
      try {
        window.__ag_sync_font_rows_fn();
      } catch (e) {}
    }
  }

  function setV10FontPrefs(partial, persist = true) {
    const cur = window.__ag_v10_font_prefs || readV10FontPrefs();
    const next = normalizeV10FontPrefs(Object.assign({}, cur, partial || {}));
    applyV10FontOverrideStyle(next);
    if (persist) {
      const jsonStr = JSON.stringify(next);
      v10WriteStorage(V10_STORAGE_KEYS.fonts.ls, jsonStr);
      if (typeof window.__agSetFontPrefs === 'function') {
        try {
          window.__agSetFontPrefs(jsonStr);
        } catch (e) {}
      }
    }
    return next;
  }

  function resetV10FontPrefs(persist = true) {
    return setV10FontPrefs(V10_FONT_PREFS_DEFAULT, persist);
  }

  window.__ag_get_font_prefs_fn = () => window.__ag_v10_font_prefs || readV10FontPrefs();
  window.__ag_set_font_prefs_fn = setV10FontPrefs;
  window.__ag_reset_font_prefs_fn = resetV10FontPrefs;
  applyV10FontOverrideStyle(readV10FontPrefs());"""
    js = must_replace(js, "  applyUserCustomCss(CUSTOM_CSS_TEXT);", new_font_engine_block, "v10-font-override-engine")

    old_ensure_styles = """  function ensureStylesAtEndOfHead() {
    dedupFallbackGoogleFontsLink();
    const h = document.head || document.getElementsByTagName('head')[0];
    if (!h) return;
    const base = document.getElementById('ag-custom-fonts');
    if (!base) return;
    let needsMove = base.parentNode !== h;
    if (!needsMove) {
      for (let sib = base.nextElementSibling; sib; sib = sib.nextElementSibling) {
        if (
          sib.id !== 'ag-font-faces' &&
          sib.id !== 'ag-ui-widgets' &&
          sib.id !== 'ag-user-theme-vars' &&
          sib.id !== 'antigravity-user-custom-style' &&
          (sib.tagName === 'LINK' || sib.tagName === 'STYLE')
        ) {
          needsMove = true;
          break;
        }
      }
    }
    if (needsMove) {
      // 注意：切勿移动常驻的 #ag-font-faces，防止重建 CSSFontFace 实例
      for (const id of ['ag-custom-fonts', 'ag-ui-widgets', 'ag-user-theme-vars', 'antigravity-user-custom-style']) {
        const el = document.getElementById(id);
        if (el) h.appendChild(el);
      }
      // 节点移动会触发 Chromium 重建 CSSStyleSheet 实例并重置 disabled=false，立即回锁状态
      syncThemeStyleSheetEnabled(document.documentElement.getAttribute('data-ag-preset') === 'native');
    }
  }"""

    new_ensure_styles = """  function ensureStylesAtEndOfHead() {
    dedupFallbackGoogleFontsLink();
    const h = document.head || document.getElementsByTagName('head')[0];
    if (!h) return;
    const managedIds = [
      'ag-custom-fonts',
      'ag-ui-widgets',
      'ag-user-plugin-widgets',
      'ag-user-theme-vars',
      'antigravity-user-custom-style',
      'ag-v10-font-override'
    ];
    const managedSet = new Set(managedIds);
    const base = document.getElementById('ag-custom-fonts');
    let needsMove = false;
    for (let i = 0; i < managedIds.length; i++) {
      const el = document.getElementById(managedIds[i]);
      if (el && el.parentNode !== h) {
        needsMove = true;
        break;
      }
    }
    if (!needsMove && base) {
      for (let sib = base.nextElementSibling; sib; sib = sib.nextElementSibling) {
        if (
          sib.id !== 'ag-font-faces' &&
          !managedSet.has(sib.id) &&
          (sib.tagName === 'LINK' || sib.tagName === 'STYLE')
        ) {
          needsMove = true;
          break;
        }
      }
    }
    if (needsMove) {
      // 注意：切勿移动常驻的 #ag-font-faces，防止重建 CSSFontFace 实例
      for (let i = 0; i < managedIds.length; i++) {
        const el = document.getElementById(managedIds[i]);
        if (el) h.appendChild(el);
      }
      // 节点移动会触发 Chromium 重建 CSSStyleSheet 实例并重置 disabled=false，立即回锁状态
      syncThemeStyleSheetEnabled(document.documentElement.getAttribute('data-ag-preset') === 'native');
    }
    for (const permId of ['ag-ui-widgets', 'ag-user-plugin-widgets', 'ag-v10-font-override']) {
      const el = document.getElementById(permId);
      if (!el) continue;
      if (el.disabled) el.disabled = false;
      if (el.sheet && el.sheet.disabled) {
        try {
          el.sheet.disabled = false;
        } catch (e) {}
      }
    }
  }"""
    js = must_replace(js, old_ensure_styles, new_ensure_styles, "ensureStylesAtEndOfHead-hardened")

    js = must_replace(
        js,
        """    const s2 = document.getElementById('antigravity-user-custom-style');
    if (s2) s2.remove();""",
        """    const s2 = document.getElementById('antigravity-user-custom-style');
    if (s2) s2.remove();
    const s2p = document.getElementById('ag-user-plugin-widgets');
    if (s2p) s2p.remove();
    const s2f = document.getElementById('ag-v10-font-override');
    if (s2f) s2f.remove();""",
        "disabled-cleanup-extra-styles",
    )

    js = must_replace(
        js,
        """    window.__ag_dcl_handler = () => {
      window.__ag_dcl_handler = null;
      ensureStylesAtEndOfHead();""",
        """    window.__ag_dcl_handler = () => {
      window.__ag_dcl_handler = null;
      if (MODULES.customCss && CUSTOM_CSS_TEXT && !document.getElementById('ag-user-plugin-widgets')) {
        applyUserCustomCss(CUSTOM_CSS_TEXT);
      }
      ensureStylesAtEndOfHead();""",
        "dcl-handler-reverify-custom-css",
    )

    # 5. 移除外链 Google Fonts 插入逻辑，杜绝国内无代理网络阻塞
    old_gf_block = """  if (!dedupFallbackGoogleFontsLink() && headTarget && !document.getElementById('ag-google-sans-flex-fonts')) {
    try {
      const gfLink = document.createElement('link');
      gfLink.id = 'ag-google-sans-flex-fonts';
      gfLink.rel = 'stylesheet';
      gfLink.href =
        'https://fonts.googleapis.com/css2?family=Google+Sans:ital,wght@0,400..700;1,400..700&family=Google+Sans+Code:ital,wght@0,300..800;1,300..800&family=Google+Sans+Flex:ROND,opsz,slnt,wdth,wght@0..100,6..144,-10..0,92..100,100..1000&family=Inter:ital,opsz,wght@0,14..32,100..900;1,14..32,100..900&display=swap';
      gfLink.onerror = () => {
        try {
          gfLink.remove();
        } catch (e) {}
      };
      headTarget.appendChild(gfLink);
    } catch (e) {}
  }"""
    js = must_replace(js, old_gf_block, "  dedupFallbackGoogleFontsLink();", "disable-google-fonts-network")

    # 6. 剔除 Section 2.05 (coldBootHealer)
    js = remove_block(
        js,
        "  // ============================================================================\n  // 2.05 冷启动内嵌兜底包漂移安全自愈",
        "  // ============================================================================\n  // 2.1 缩放快捷键修复",
        include_end=False,
        label="section-2.05-coldboot",
    )

    # 7. zoomShortcuts 使用 getNativeApi()
    js = must_replace(
        js,
        "const initZoom = window.electronNative?.getZoomLevel?.();",
        "const initZoom = getNativeApi()?.getZoomLevel?.();",
        "zoom-init",
    )
    js = must_replace(
        js,
        "  window.__ag_zoom_resize_fn = () => {\n    const native = window.electronNative;",
        "  window.__ag_zoom_resize_fn = () => {\n    const native = getNativeApi();",
        "zoom-resize-native",
    )
    js = must_replace(
        js,
        "    const native = window.electronNative;\n    if (!native) return;",
        "    const native = getNativeApi();\n    if (!native) return;",
        "zoom-keydown-native",
    )

    # 8. 默认保持官方原版外观 ('native') + 不覆写已持久化的主题偏好
    old_resolve_light = """  function resolveNormalizedLightPreset(rawVal) {
    const s = String(rawVal || '').trim().toLowerCase();
    if (s === PRESETS.NATIVE || s === 'stock' || s === 'original' || s === '原版配色') {
      return PRESETS.NATIVE;
    }
    if (s === PRESETS.ABSOLUTELY || s === 'claude-orange' || s === 'absolutely!' || s === 'absolutely！') {
      return PRESETS.ABSOLUTELY;
    }
    if (s === PRESETS.CLAUDE_PUREWHITE || s === PRESETS.LEGACY_OFFICIAL || s === 'claudedesktop 净白') {
      return PRESETS.CLAUDE_PUREWHITE;
    }
    if (s === PRESETS.VINTAGE_DEEP || s === PRESETS.LEGACY_CHUANBAN || s === '复古深色') {
      return PRESETS.VINTAGE_DEEP;
    }
    return PRESETS.MORANDI;
  }"""

    new_resolve_light = """  function resolveNormalizedLightPreset(rawVal) {
    const s = String(rawVal || '').trim().toLowerCase();
    if (s === PRESETS.MORANDI || s === '莫兰迪' || s === '莫兰迪色') {
      return PRESETS.MORANDI;
    }
    if (s === PRESETS.ABSOLUTELY || s === 'claude-orange' || s === 'absolutely!' || s === 'absolutely！') {
      return PRESETS.ABSOLUTELY;
    }
    if (s === PRESETS.CLAUDE_PUREWHITE || s === PRESETS.LEGACY_OFFICIAL || s === 'claudedesktop 净白') {
      return PRESETS.CLAUDE_PUREWHITE;
    }
    if (s === PRESETS.VINTAGE_DEEP || s === PRESETS.LEGACY_CHUANBAN || s === '复古深色') {
      return PRESETS.VINTAGE_DEEP;
    }
    if (s === PRESETS.NATIVE || s === 'stock' || s === 'original' || s === '原版配色') {
      return PRESETS.NATIVE;
    }
    return PRESETS.NATIVE;
  }"""
    js = must_replace(js, old_resolve_light, new_resolve_light, "resolveNormalizedLightPreset")

    old_boot_overwrite = """  // 当用户在 user/config.json 中修改了 preset / darkPreset 时，同步刷新 localStorage 中的预设标记（跳过处于防抖待提交窗口内的页面防回滚）
  const hasPendingLightPersist =
    !!window.__ag_persist_preset_timer ||
    !!(window.__ag_pending_persist_map && window.__ag_pending_persist_map.light !== undefined);
  const hasPendingDarkPersist =
    !!window.__ag_persist_preset_timer ||
    !!(window.__ag_pending_persist_map && window.__ag_pending_persist_map.dark !== undefined);

  const effectiveBootLightPreset = resolveNormalizedLightPreset(
    IS_SWARM_PLUGIN_FRAME && window.__ag_host_light_preset ? window.__ag_host_light_preset : DEFAULT_PRESET
  );
  if (effectiveBootLightPreset !== PRESETS.NATIVE && !window.__ag_last_non_native_light) {
    window.__ag_last_non_native_light = effectiveBootLightPreset;
  }
  if (!hasPendingLightPersist && effectiveBootLightPreset && window.__ag_last_boot_preset !== effectiveBootLightPreset) {
    window.__ag_last_boot_preset = effectiveBootLightPreset;
    window.__ag_runtime_light_preset = effectiveBootLightPreset;
    try {
      Storage.prototype.setItem.call(localStorage, 'theme-color-flavor', effectiveBootLightPreset);
    } catch (e) {}
  }
  const effectiveBootDarkPreset =
    IS_SWARM_PLUGIN_FRAME &&
    (window.__ag_host_dark_preset === DARK_PRESETS.CLAUDE_WARM || window.__ag_host_dark_preset === DARK_PRESETS.ONYX)
      ? window.__ag_host_dark_preset
      : DEFAULT_DARK_PRESET;
  if (!hasPendingDarkPersist && effectiveBootDarkPreset && window.__ag_last_boot_dark_preset !== effectiveBootDarkPreset) {
    window.__ag_last_boot_dark_preset = effectiveBootDarkPreset;
    window.__ag_runtime_dark_preset = effectiveBootDarkPreset;
    try {
      Storage.prototype.setItem.call(localStorage, 'theme-dark-flavor', effectiveBootDarkPreset);
    } catch (e) {}
  }"""

    new_boot_preserve = """  // 读取本地持久化主题偏好，仅在无任何存储记录时回落到 DEFAULT_PRESET ('native')，绝不覆盖用户手动切换的选择
  const persistedLight = v10ReadStorage('theme-color-flavor');
  const persistedDark = v10ReadStorage('theme-dark-flavor');
  window.__ag_runtime_light_preset = resolveNormalizedLightPreset(
    (IS_SWARM_PLUGIN_FRAME && window.__ag_host_light_preset) || persistedLight || DEFAULT_PRESET
  );
  window.__ag_runtime_dark_preset = resolveNormalizedDarkPreset(
    (IS_SWARM_PLUGIN_FRAME && window.__ag_host_dark_preset) || persistedDark || DEFAULT_DARK_PRESET
  );
  if (window.__ag_runtime_light_preset !== PRESETS.NATIVE && !window.__ag_last_non_native_light) {
    window.__ag_last_non_native_light = window.__ag_runtime_light_preset;
  }"""
    js = must_replace(js, old_boot_overwrite, new_boot_preserve, "boot-preset-preserve")

    js = must_replace(
        js,
        "        DEFAULT_PRESET ||\n        PRESETS.MORANDI;",
        "        DEFAULT_PRESET ||\n        PRESETS.NATIVE;",
        "syncChuanbanPreset-fallback",
    )
    js = must_replace(
        js,
        "const currentPreset = document.documentElement.getAttribute('data-ag-preset') || PRESETS.MORANDI;",
        "const currentPreset = document.documentElement.getAttribute('data-ag-preset') || PRESETS.NATIVE;",
        "syncAppearanceWarmNightToggle-fallback",
    )
    js = must_replace(
        js,
        "const curPresetAttr = document.documentElement.getAttribute('data-ag-preset') || PRESETS.MORANDI;",
        "const curPresetAttr = document.documentElement.getAttribute('data-ag-preset') || PRESETS.NATIVE;",
        "mountWarmNightBtnOnGroup-fallback",
    )

    # 9. 强化 setRuntimeUiLang / setRuntimeDarkPreset / setRuntimeLightPreset 双写持久化与主进程/主世界联动
    old_setters = """    function setRuntimeUiLang(nextUiLang, persist = true) {
      const normalized = !HAS_LOCALE_PACK || String(nextUiLang || '').trim().toLowerCase() === 'en' ? 'en' : 'target';
      const prev = isUiEnglish() ? 'en' : 'target';
      window.__ag_runtime_ui_lang = normalized;
      window.__ag_host_ui_lang = normalized;
      if (document.documentElement) {
        document.documentElement.setAttribute('data-ag-lang', isUiEnglish() ? 'en' : INSTALLED_LOCALE);
      }
      hideThemeBtnTooltip(false);
      if (prev !== normalized && typeof window.__ag_apply_i18n_dom_state === 'function') {
        window.__ag_apply_i18n_dom_state();
      }
      refreshSelfOwnedUiLang();
      if (persist) {
        schedulePresetPersist('uiLang', normalized);
      }
    }
    window.__ag_set_ui_lang_fn = setRuntimeUiLang;

    function setRuntimeDarkPreset(nextPreset, persist = true) {
      const normalized = resolveNormalizedDarkPreset(nextPreset);
      window.__ag_runtime_dark_preset = normalized;
      try {
        Storage.prototype.setItem.call(localStorage, 'theme-dark-flavor', normalized);
      } catch (e) {}
      syncChuanbanPreset();
      if (typeof window.__ag_sync_warm_night_btn_fn === 'function') {
        window.__ag_sync_warm_night_btn_fn();
      }
      if (persist) {
        schedulePresetPersist('dark', normalized);
      }
    }

    function setRuntimeLightPreset(nextPreset, persist = true) {
      const normalized = resolveNormalizedLightPreset(nextPreset);
      window.__ag_runtime_light_preset = normalized;
      try {
        Storage.prototype.setItem.call(localStorage, 'theme-color-flavor', normalized);
      } catch (e) {}
      syncChuanbanPreset();
      if (typeof window.__ag_sync_warm_night_btn_fn === 'function') {
        window.__ag_sync_warm_night_btn_fn();
      }
      if (persist) {
        schedulePresetPersist('light', normalized);
      }
    }"""

    new_setters = """    function setRuntimeUiLang(nextUiLang, persist = true) {
      const normalized = !HAS_LOCALE_PACK || String(nextUiLang || '').trim().toLowerCase() === 'en' ? 'en' : 'target';
      const prev = isUiEnglish() ? 'en' : 'target';
      window.__ag_runtime_ui_lang = normalized;
      window.__ag_host_ui_lang = normalized;
      v10WriteStorage(V10_STORAGE_KEYS.uiLang.ls, normalized);
      if (document.documentElement) {
        document.documentElement.setAttribute('data-ag-lang', isUiEnglish() ? 'en' : INSTALLED_LOCALE);
      }
      hideThemeBtnTooltip(false);
      if (prev !== normalized && typeof window.__ag_apply_i18n_dom_state === 'function') {
        window.__ag_apply_i18n_dom_state();
      }
      refreshSelfOwnedUiLang();
      if (!IS_SWARM_PLUGIN_FRAME && V10_IPC && typeof V10_IPC.send === 'function') {
        try {
          V10_IPC.send('v10:ui-lang:set', normalized);
        } catch (e) {}
      }
      v10DispatchCustomEvent('__ag_v10_lang_changed', normalized);
      if (persist) {
        if (typeof window.__agSetUiLang === 'function') {
          try {
            window.__agSetUiLang(normalized);
          } catch (e) {}
        }
        schedulePresetPersist('uiLang', normalized);
      }
    }
    window.__ag_set_ui_lang_fn = setRuntimeUiLang;

    function setRuntimeDarkPreset(nextPreset, persist = true) {
      const normalized = resolveNormalizedDarkPreset(nextPreset);
      window.__ag_runtime_dark_preset = normalized;
      v10WriteStorage('theme-dark-flavor', normalized);
      syncChuanbanPreset();
      if (typeof window.__ag_sync_warm_night_btn_fn === 'function') {
        window.__ag_sync_warm_night_btn_fn();
      }
      if (persist) {
        if (typeof window.__agSetDarkPreset === 'function') {
          try {
            window.__agSetDarkPreset(normalized);
          } catch (e) {}
        }
        schedulePresetPersist('dark', normalized);
      }
    }

    function setRuntimeLightPreset(nextPreset, persist = true) {
      const normalized = resolveNormalizedLightPreset(nextPreset);
      window.__ag_runtime_light_preset = normalized;
      v10WriteStorage('theme-color-flavor', normalized);
      syncChuanbanPreset();
      if (typeof window.__ag_sync_warm_night_btn_fn === 'function') {
        window.__ag_sync_warm_night_btn_fn();
      }
      if (persist) {
        if (typeof window.__agSetLightPreset === 'function') {
          try {
            window.__agSetLightPreset(normalized);
          } catch (e) {}
        }
        schedulePresetPersist('light', normalized);
      }
    }"""
    js = must_replace(js, old_setters, new_setters, "setRuntime-setters")

    # 9.5 设置 → 外观界面「独立字体搭配」面板（4 个独立选择器 + 6 档字号 + 自动扫描 ~/Library/Fonts）
    appearance_sync_hoist = """    function getFontUiStrings() {
      const en = isUiEnglish();
      return en
        ? {
            sectionTitle: 'Custom Font Mix',
            sectionSub: 'Independent of color theme (works in Original too)',
            resetLabel: 'Reset Fonts',
            uiLabel: 'UI Font',
            chatLabel: 'Chat Prose',
            inputLabel: 'Input Box',
            codeLabel: 'Code & Terminal',
            sizeLabel: 'Chat Size',
            sizeDefault: 'Auto',
            customOptGroup: 'Installed in Fonts Folder'
          }
        : {
            sectionTitle: '独立字体搭配',
            sectionSub: '不捆绑主题配色，原版配色与各皮肤下均独立生效',
            resetLabel: '恢复默认',
            uiLabel: '界面字体',
            chatLabel: '对话正文',
            inputLabel: '输入框字体',
            codeLabel: '代码与终端',
            sizeLabel: '正文字号',
            sizeDefault: '默认',
            customOptGroup: '本机字体文件夹'
          };
    }

    function populateFontSelectOptions(sel, slot, curVal, en, customGroupLabel) {
      const list = V10_FONT_CATALOG[slot] || [];
      const customList = Array.isArray(V10_CUSTOM_FONTS) ? V10_CUSTOM_FONTS.slice() : [];
      if (curVal && curVal.startsWith('custom:')) {
        const curFam = sanitizeFontFamilyLiteral(curVal.slice(7));
        if (curFam && !customList.some((x) => String(x).toLowerCase() === curFam.toLowerCase())) {
          customList.push(curFam);
        }
      }
      const sig = (en ? 'en' : 'zh') + '|' + customList.join(',') + '|' + curVal;
      if (sel.getAttribute('data-ag-opt-sig') === sig) {
        if (sel.value !== curVal) sel.value = curVal;
        return;
      }
      sel.setAttribute('data-ag-opt-sig', sig);
      while (sel.childNodes && sel.childNodes.length > 0) {
        const last = sel.childNodes[sel.childNodes.length - 1];
        if (typeof last.remove === 'function') last.remove();
        else break;
      }
      for (let i = 0; i < list.length; i++) {
        const item = list[i];
        const opt = document.createElement('option');
        opt.value = item.id;
        opt.textContent = en ? item.en : item.zh;
        if (item.id === curVal) opt.selected = true;
        sel.appendChild(opt);
      }
      if (customList.length > 0) {
        const og = document.createElement('optgroup');
        og.label = customGroupLabel;
        for (let j = 0; j < customList.length; j++) {
          const fam = sanitizeFontFamilyLiteral(customList[j]);
          if (!fam) continue;
          const cVal = 'custom:' + fam;
          const opt = document.createElement('option');
          opt.value = cVal;
          opt.textContent = fam;
          if (cVal === curVal) opt.selected = true;
          og.appendChild(opt);
        }
        sel.appendChild(og);
      }
      sel.value = curVal;
    }

    function getEnhanceUiStrings() {
      const en = isUiEnglish();
      const hasApi = Boolean(boot.nextPromptHasApiKey);
      const npModel = String(boot.nextPromptModel || 'gemini-2.5-flash');
      return en
        ? {
            sectionTitle: 'Smart Enhancements',
            sectionSub: 'Post-compaction rehydration hook & next-prompt prediction',
            rehydrateLabel: 'Post-Compact Rehydration (Hook)',
            rehydrateSub: 'Restores task timeline & files after long-chat compaction (~/.gemini/config/hooks.json)',
            npLabel: 'Next-Prompt Prediction (Tab Fill)',
            npSub: hasApi ? `Official Gemini API (${npModel}) · Tab fills without sending` : 'Zero-cost local context engine · Tab fills without sending',
            mascotLabel: 'Desktop Pixel Pets',
            mascotCustomize: 'Customize…',
            nekoLabel: 'Gemini Neko Assistant',
            nekoSub: 'Interactive corner catgirl: 5-frame expressions, custom skins/lines/sounds & cross-project confirmation alerts',
            nekoSettingsBtn: 'Widget Settings…',
            ctxRingLabel: 'Context Ring Popup Enhance',
            ctxRingSub: 'Hide official Usage and merge live metrics & deep breakdown into the official ring popup',
            mascotDragLabel: 'Pet Drag Area',
            mascotDragSub: 'Default keeps pets on input bar; Full Screen lets you drag anywhere and spring back',
            mascotDragOptions: [
              { val: 'default', text: 'Default Area' },
              { val: 'window', text: 'Full Screen (Spring Back)' }
            ],
            ambientLabel: 'Ambient Seasonal Effects',
            ambientScopeLabel: 'Ambient Effect Area',
            ambientScopeSub: 'Choose bottom chat bar (101px), official tight input area, or full screen',
            ambientScopeOptions: [
              { val: 'column', text: 'Chat Bottom' },
              { val: 'official', text: 'Official Area' },
              { val: 'fullscreen', text: 'Full Screen' }
            ],
            ambientSubMap: {
              off: 'Off · Snow & Frost, Stardust, Sakura, or Autumn (with pet footprints)',
              snow: 'Winter Snow & Frost · Pixel pet snow footprints active',
              stardust: 'Stardust & Fireflies · Glowing pet step trails active',
              sakura: 'Sakura Petals · Blossom drift & petal trails active',
              autumn: 'Autumn Leaves · Warm embers & leaf trails active'
            },
            ambientOptions: [
              { val: 'snow', text: '❄️ Snow & Frost' },
              { val: 'stardust', text: '✨ Stardust' },
              { val: 'sakura', text: '🌸 Sakura' },
              { val: 'autumn', text: '🍁 Autumn' }
            ],
            sliderLabel: 'Reasoning Effort Slider (Codex / Claude)',
            sliderSub: 'Smooth effort slider in model selector (Right-click slider for settings)',
            diffLabel: 'Inline Diff Preview',
            diffSub: 'Click file change badges (+N -M) in chat to expand unified diff inline',
            omniLabel: 'Omni Side-Pane & Path Preview',
            omniSub: 'Preview local files & links in right side pane via context menu or ⌥ Option+Click',
            updateLabel: 'Patch Updates',
            updateSubOk: `Installed __PATCH_DISPLAY__ · Unobtrusive sidebar badge on updates`,
            updateSubFound: (ver) => `Version ${ver} ready (installed __PATCH_DISPLAY__)`,
            updatePillFound: (ver) => `New ${ver}`,
            updateSkipBtn: 'Skip',
            updateCheckBtn: 'Check Updates',
            updateOpenBtn: 'Update Now…',
            onText: 'On',
            offText: 'Off'
          }
        : {
            sectionTitle: '智能增强工具',
            sectionSub: '长对话防失忆、交互增强与本地只读预览（首次默认全开，升级保留设置）',
            rehydrateLabel: '压缩后防失忆（PreInvocation Hook）',
            rehydrateSub: '对话压缩后自动补回需求时间线与活跃文件（~/.gemini/config/hooks.json）',
            npLabel: '下一句提示词预测（Tab 填入）',
            npSub: hasApi ? `官方 Gemini API (${npModel}) · 按 Tab 仅填入不发送` : '零消耗本地上下文引擎（可在 config.json 配官方 Key）· 仅填不发',
            mascotLabel: '桌面像素宠物（Dual Mascot）',
            mascotCustomize: '自定义数量/种类…',
            nekoLabel: 'Gemini 猫娘（功能看板娘）',
            nekoSub: '独立于像素宠物：五帧状态差分、紫瞳/异瞳换肤、自定义立绘台词音效与跨项目确认提醒',
            nekoSettingsBtn: '挂件设置…',
            ctxRingLabel: '上下文圆环弹窗增强',
            ctxRingSub: '隐藏官方 Usage，将性能指标与深度拆解收敛进官方圆环弹窗',
            mascotDragLabel: '宠物可拖动区域',
            mascotDragSub: '默认仅在输入框附近活动；选「全屏可拖」可拖到全屏任意位置，松手弹回对话框',
            mascotDragOptions: [
              { val: 'default', text: '默认区域' },
              { val: 'window', text: '全屏可拖(弹回)' }
            ],
            ambientLabel: '桌面氛围特效（Ambient Effects）',
            ambientScopeLabel: '特效飘落范围',
            ambientScopeSub: '可切换「对话底栏（我们的范围）」「官方区域（紧贴输入框）」或「全屏幕」',
            ambientScopeOptions: [
              { val: 'column', text: '对话底栏' },
              { val: 'official', text: '官方区域' },
              { val: 'fullscreen', text: '全屏幕' }
            ],
            ambientSubMap: {
              off: '已关闭 · 支持初雪冰霜、萤火星尘、樱吹雪、秋枫余烬（含宠物脚印）',
              snow: '初雪冰霜 · 飘雪、积雪霜角与像素宠物踩雪脚印',
              stardust: '萤火星尘 · 微光粒子、极光顶边与星辉脚印',
              sakura: '樱吹雪 · 粉白落花与花瓣足迹',
              autumn: '秋枫余烬 · 暖橙秋叶与余烬足迹'
            },
            ambientOptions: [
              { val: 'snow', text: '❄️ 初雪冰霜' },
              { val: 'stardust', text: '✨ 萤火星尘' },
              { val: 'sakura', text: '🌸 樱吹雪' },
              { val: 'autumn', text: '🍁 秋枫余烬' }
            ],
            sliderLabel: '推理等级滑块（Codex / Claude）',
            sliderSub: '模型菜单底部平滑推理滑条（右键滑条可调动画与刻度样式）',
            diffLabel: '对话内联 Diff 预览',
            diffSub: '点击对话里的文件变更徽章（+N -M）原地展开红绿代码对比',
            omniLabel: 'Omni 侧边栏与路径预览',
            omniSub: '右键文件/链接或 ⌥ Option+点击文件胶囊在右侧边栏直接预览',
            updateLabel: '汉化增强补丁更新',
            updateSubOk: `当前已安装 __PATCH_DISPLAY__ · 有新版时仅在设置入口轻提示`,
            updateSubFound: (ver) => `发现新版本 ${ver}（当前 __PATCH_DISPLAY__）`,
            updatePillFound: (ver) => `新版 ${ver}`,
            updateSkipBtn: '忽略',
            updateCheckBtn: '检查更新',
            updateOpenBtn: '立即更新…',
            onText: '开启',
            offText: '关闭'
          };
    }

    function summarizeMascotSpec(spec, en) {
      const s = String(spec || 'crab').trim();
      if (s === 'off') return en ? 'Hidden (⌥ Option+Right-Click pet to customize)' : '已关闭（可点击右侧按钮自定义）';
      const names = [];
      let minis = /minis$|\+m$/.test(s);
      if (s === 'crab' || s === 'dual' || s === 'minis') {
        names.push(en ? 'Cat' : '小猫', 'Clawd');
      } else if (s === 'quad' || s === 'quad-minis') {
        names.push(en ? 'Cat' : '小猫', 'Clawd', 'Codex', 'Deepy');
      } else if (s.startsWith('r:')) {
        if (/k[1-4]/.test(s)) names.push(en ? 'Cat' : '小猫');
        if (/c[1-4]/.test(s)) names.push('Clawd');
        if (/d[1-4]/.test(s)) names.push('Codex');
        if (/w[1-4]/.test(s)) names.push('Deepy');
      }
      if (!names.length && !minis) return en ? 'Hidden' : '已关闭';
      const base = names.length ? names.join(' + ') : (en ? 'Minis only' : '仅迷你蟹');
      if (minis) return en ? `${base} + 3 Minis` : `${base} + 3只迷你蟹`;
      return en ? `${names.length} Pet${names.length > 1 ? 's' : ''}: ${base}` : `${names.length} 只主宠：${base}`;
    }

    function readNextPromptPrefOn() {
      if (MODULES.nextPrompt === false) return false;
      const stored = String(v10ReadStorage(V10_STORAGE_KEYS.nextPrompt.ls) || '').trim().toLowerCase();
      if (stored === 'off' || stored === 'false' || stored === '0') return false;
      return true;
    }

    function syncAppearanceFontRows() {
      const prefs = window.__ag_v10_font_prefs || readV10FontPrefs();
      const en = isUiEnglish();
      const fsStr = getFontUiStrings();
      const enhStr = getEnhanceUiStrings();
      const anyCustom =
        prefs.ui !== 'default' ||
        prefs.chat !== 'default' ||
        prefs.input !== 'default' ||
        prefs.code !== 'default' ||
        prefs.chatSize !== 'default';

      const hdrs = document.querySelectorAll('[data-ag-font-section="1"]');
      for (let i = 0; i < hdrs.length; i++) {
        const h = hdrs[i];
        const tEl = h.querySelector('[data-ag-font-section-title="1"]');
        if (tEl && tEl.textContent !== fsStr.sectionTitle) tEl.textContent = fsStr.sectionTitle;
        const sEl = h.querySelector('[data-ag-font-section-sub="1"]');
        if (sEl && sEl.textContent !== fsStr.sectionSub) sEl.textContent = fsStr.sectionSub;
        const rBtn = h.querySelector('[data-ag-font-reset-btn="1"]');
        if (rBtn) {
          if (rBtn.textContent !== fsStr.resetLabel) rBtn.textContent = fsStr.resetLabel;
          rBtn.disabled = !anyCustom;
        }
      }

      const labelMap = {
        ui: fsStr.uiLabel,
        chat: fsStr.chatLabel,
        input: fsStr.inputLabel,
        code: fsStr.codeLabel
      };
      const slotRows = document.querySelectorAll('[data-ag-font-slot-row]');
      for (let i = 0; i < slotRows.length; i++) {
        const row = slotRows[i];
        const slot = row.getAttribute('data-ag-font-slot-row');
        if (!slot || !labelMap[slot]) continue;
        const lbl = row.querySelector('[data-ag-font-slot-label]');
        if (lbl && lbl.textContent !== labelMap[slot]) lbl.textContent = labelMap[slot];
        const sel = row.querySelector('select[data-ag-font-select]');
        if (sel) {
          populateFontSelectOptions(sel, slot, prefs[slot] || 'default', en, fsStr.customOptGroup);
        }
      }

      const sizeRows = document.querySelectorAll('[data-ag-font-size-row="1"]');
      for (let i = 0; i < sizeRows.length; i++) {
        const sRow = sizeRows[i];
        const sLbl = sRow.querySelector('[data-ag-font-size-label="1"]');
        if (sLbl && sLbl.textContent !== fsStr.sizeLabel) sLbl.textContent = fsStr.sizeLabel;
        const btns = sRow.querySelectorAll('button[data-ag-font-size-val]');
        for (let j = 0; j < btns.length; j++) {
          const b = btns[j];
          const bVal = b.getAttribute('data-ag-font-size-val');
          const active = (prefs.chatSize || 'default') === bVal;
          b.setAttribute('data-active', active ? 'true' : 'false');
          b.setAttribute('aria-pressed', active ? 'true' : 'false');
          if (bVal === 'default' && b.textContent !== fsStr.sizeDefault) {
            b.textContent = fsStr.sizeDefault;
          }
        }
      }

      const rehOn = Boolean(boot.rehydrateEnabled);
      const npOn = readNextPromptPrefOn();
      const enhHdrs = document.querySelectorAll('[data-ag-enhance-section="1"]');
      for (let i = 0; i < enhHdrs.length; i++) {
        const eh = enhHdrs[i];
        const et = eh.querySelector('[data-ag-enhance-section-title="1"]');
        if (et && et.textContent !== enhStr.sectionTitle) et.textContent = enhStr.sectionTitle;
        const es = eh.querySelector('[data-ag-enhance-section-sub="1"]');
        if (es && es.textContent !== enhStr.sectionSub) es.textContent = enhStr.sectionSub;
      }
      const rehRows = document.querySelectorAll('[data-ag-rehydrate-row="1"]');
      for (let i = 0; i < rehRows.length; i++) {
        const rr = rehRows[i];
        const rl = rr.querySelector('[data-ag-rehydrate-label="1"]');
        if (rl && rl.textContent !== enhStr.rehydrateLabel) rl.textContent = enhStr.rehydrateLabel;
        const rs = rr.querySelector('[data-ag-rehydrate-sub="1"]');
        if (rs && rs.textContent !== enhStr.rehydrateSub) rs.textContent = enhStr.rehydrateSub;
        const btns = rr.querySelectorAll('button[data-ag-rehydrate-val]');
        for (let j = 0; j < btns.length; j++) {
          const b = btns[j];
          const bv = b.getAttribute('data-ag-rehydrate-val') === 'on';
          const act = rehOn === bv;
          b.setAttribute('data-active', act ? 'true' : 'false');
          b.setAttribute('aria-pressed', act ? 'true' : 'false');
          const wantTxt = bv ? enhStr.onText : enhStr.offText;
          if (b.textContent !== wantTxt) b.textContent = wantTxt;
        }
      }
      const npRows = document.querySelectorAll('[data-ag-next-prompt-row="1"]');
      for (let i = 0; i < npRows.length; i++) {
        const nr = npRows[i];
        const nl = nr.querySelector('[data-ag-np-label="1"]');
        if (nl && nl.textContent !== enhStr.npLabel) nl.textContent = enhStr.npLabel;
        const ns = nr.querySelector('[data-ag-np-sub="1"]');
        if (ns && ns.textContent !== enhStr.npSub) ns.textContent = enhStr.npSub;
        const btns = nr.querySelectorAll('button[data-ag-np-val]');
        for (let j = 0; j < btns.length; j++) {
          const b = btns[j];
          const bv = b.getAttribute('data-ag-np-val') === 'on';
          const act = npOn === bv;
          b.setAttribute('data-active', act ? 'true' : 'false');
          b.setAttribute('aria-pressed', act ? 'true' : 'false');
          const wantTxt = bv ? enhStr.onText : enhStr.offText;
          if (b.textContent !== wantTxt) b.textContent = wantTxt;
        }
      }
      const addonPrefs = typeof window.__agReadAddonPrefs === 'function' ? window.__agReadAddonPrefs() : { mascot: 'crab', mascotDrag: 'default', nekoAssistant: true, contextObserver: true, contextRingEnhance: true, ambient: DEFAULT_AMBIENT || 'off', ambientLastOn: 'snow', ambientScope: 'column', effortSlider: true, inlineDiff: true, omniViewer: true };
      const ambCur = addonPrefs.ambient || 'off';
      const ambShowStyle = ambCur !== 'off' ? ambCur : (addonPrefs.ambientLastOn || 'snow');
      const ambScopeCur = addonPrefs.ambientScope || 'column';
      const dragCur = addonPrefs.mascotDrag || 'default';
      const subRowMetaMap = {
        mascotDrag: { label: enhStr.mascotDragLabel, sub: enhStr.mascotDragSub, val: dragCur, opts: enhStr.mascotDragOptions, parentOn: addonPrefs.mascot !== 'off' },
        ambientScope: { label: enhStr.ambientScopeLabel, sub: enhStr.ambientScopeSub, val: ambScopeCur, opts: enhStr.ambientScopeOptions, parentOn: ambCur !== 'off' }
      };
      const subRows = document.querySelectorAll('[data-ag-addon-subrow]');
      for (let i = 0; i < subRows.length; i++) {
        const sr = subRows[i];
        const sk = sr.getAttribute('data-ag-addon-subrow');
        const info = subRowMetaMap[sk];
        if (!info) continue;
        sr.style.opacity = info.parentOn ? '' : '0.62';
        const sl = sr.querySelector('[data-ag-addon-subrow-label="1"]');
        if (sl && sl.textContent !== info.label) sl.textContent = info.label;
        const ss = sr.querySelector('[data-ag-addon-subrow-sub="1"]');
        if (ss && ss.textContent !== info.sub) ss.textContent = info.sub;
        const btns = sr.querySelectorAll('button[data-ag-subrow-val]');
        for (let j = 0; j < btns.length; j++) {
          const b = btns[j];
          const bv = b.getAttribute('data-ag-subrow-val');
          const act = info.val === bv;
          b.setAttribute('data-active', act ? 'true' : 'false');
          b.setAttribute('aria-pressed', act ? 'true' : 'false');
          const matchOpt = info.opts.find((o) => o.val === bv);
          if (matchOpt && b.textContent !== matchOpt.text) b.textContent = matchOpt.text;
        }
      }
      const addonMetaMap = {
        mascot: { label: enhStr.mascotLabel, sub: summarizeMascotSpec(addonPrefs.mascot, en), on: addonPrefs.mascot !== 'off' },
        nekoAssistant: { label: enhStr.nekoLabel, sub: enhStr.nekoSub, on: addonPrefs.nekoAssistant !== false },
        contextRingEnhance: { label: enhStr.ctxRingLabel, sub: enhStr.ctxRingSub, on: addonPrefs.contextRingEnhance !== false },
        ambient: { label: enhStr.ambientLabel, sub: (enhStr.ambientSubMap && enhStr.ambientSubMap[ambCur]) || enhStr.ambientSubMap.off, on: ambCur !== 'off' },
        effortSlider: { label: enhStr.sliderLabel, sub: enhStr.sliderSub, on: addonPrefs.effortSlider !== false },
        inlineDiff: { label: enhStr.diffLabel, sub: enhStr.diffSub, on: addonPrefs.inlineDiff !== false },
        omniViewer: { label: enhStr.omniLabel, sub: enhStr.omniSub, on: addonPrefs.omniViewer !== false }
      };
      const addonRows = document.querySelectorAll('[data-ag-addon-row]');
      for (let i = 0; i < addonRows.length; i++) {
        const ar = addonRows[i];
        const key = ar.getAttribute('data-ag-addon-row');
        const info = addonMetaMap[key];
        if (!info) continue;
        const al = ar.querySelector('[data-ag-addon-label="1"]');
        if (al && al.textContent !== info.label) al.textContent = info.label;
        const as = ar.querySelector('[data-ag-addon-sub="1"]');
        if (as && as.textContent !== info.sub) as.textContent = info.sub;
        const cb = ar.querySelector('[data-ag-mascot-custom-btn="1"]');
        if (cb && cb.textContent !== enhStr.mascotCustomize) cb.textContent = enhStr.mascotCustomize;
        const nb = ar.querySelector('[data-ag-neko-settings-btn="1"]');
        if (nb) {
          if (nb.textContent !== enhStr.nekoSettingsBtn) nb.textContent = enhStr.nekoSettingsBtn;
          nb.disabled = !info.on;
          nb.style.opacity = info.on ? '' : '0.45';
        }
        const ambSel = ar.querySelector('[data-ag-ambient-select="1"]');
        if (ambSel) {
          if (ambSel.options && ambSel.options.length === enhStr.ambientOptions.length) {
            for (let oi = 0; oi < enhStr.ambientOptions.length; oi++) {
              const o = ambSel.options[oi];
              const optDef = enhStr.ambientOptions[oi];
              if (o.value !== optDef.val) o.value = optDef.val;
              if (o.textContent !== optDef.text) o.textContent = optDef.text;
            }
          }
          if (ambSel.value !== ambShowStyle) ambSel.value = ambShowStyle;
        }
        const btns = ar.querySelectorAll('button[data-ag-addon-val]');
        for (let j = 0; j < btns.length; j++) {
          const b = btns[j];
          const bv = b.getAttribute('data-ag-addon-val') === 'on';
          const act = info.on === bv;
          b.setAttribute('data-active', act ? 'true' : 'false');
          b.setAttribute('aria-pressed', act ? 'true' : 'false');
          const wantTxt = bv ? enhStr.onText : enhStr.offText;
          if (b.textContent !== wantTxt) b.textContent = wantTxt;
        }
      }
      const updPrefs = typeof window.__agReadPatchUpdatePrefs === 'function' ? window.__agReadPatchUpdatePrefs() : { autoCheck: true, ignoredVersion: '' };
      const lastUpdInfo = window.__ag_v10_last_patch_update || null;
      const updIgnored = Boolean(lastUpdInfo && updPrefs.ignoredVersion && (updPrefs.ignoredVersion === lastUpdInfo.latestVersion || updPrefs.ignoredVersion === lastUpdInfo.latestTag));
      const updHasNew = Boolean(lastUpdInfo && lastUpdInfo.ok && lastUpdInfo.hasUpdate && lastUpdInfo.latestDisplay && !updIgnored);
      const updRows = document.querySelectorAll('[data-ag-patch-update-row="1"]');
      const updModuleOn = MODULES.patchUpdateCheck !== false;
      for (let i = 0; i < updRows.length; i++) {
        const ur = updRows[i];
        ur.style.display = updModuleOn ? '' : 'none';
        if (!updModuleOn) continue;
        ur.setAttribute('data-has-update', updHasNew ? 'true' : 'false');
        const ul = ur.querySelector('[data-ag-patch-update-label="1"]');
        if (ul && ul.textContent !== enhStr.updateLabel) ul.textContent = enhStr.updateLabel;
        const uPill = ur.querySelector('[data-ag-patch-update-pill="1"]');
        if (uPill) {
          uPill.style.display = updHasNew ? 'inline-flex' : 'none';
          const wantPill = updHasNew ? enhStr.updatePillFound(lastUpdInfo.latestDisplay) : '';
          if (uPill.textContent !== wantPill) uPill.textContent = wantPill;
        }
        const us = ur.querySelector('[data-ag-patch-update-sub="1"]');
        const wantSub = updHasNew ? enhStr.updateSubFound(lastUpdInfo.latestDisplay) : enhStr.updateSubOk;
        if (us && us.textContent !== wantSub) us.textContent = wantSub;
        const uSkipBtn = ur.querySelector('[data-ag-patch-update-skip="1"]');
        if (uSkipBtn) {
          uSkipBtn.style.display = updHasNew ? '' : 'none';
          if (uSkipBtn.textContent !== enhStr.updateSkipBtn) uSkipBtn.textContent = enhStr.updateSkipBtn;
        }
        const uBtn = ur.querySelector('[data-ag-patch-update-btn="1"]');
        const wantBtn = updHasNew ? enhStr.updateOpenBtn : enhStr.updateCheckBtn;
        if (uBtn) {
          if (uBtn.textContent !== wantBtn) uBtn.textContent = wantBtn;
          uBtn.setAttribute('data-active', updHasNew ? 'true' : 'false');
        }
        const btns = ur.querySelectorAll('button[data-ag-patch-update-val]');
        for (let j = 0; j < btns.length; j++) {
          const b = btns[j];
          const bv = b.getAttribute('data-ag-patch-update-val') === 'on';
          const act = (updPrefs.autoCheck !== false) === bv;
          b.setAttribute('data-active', act ? 'true' : 'false');
          b.setAttribute('aria-pressed', act ? 'true' : 'false');
          const wantTxt = bv ? enhStr.onText : enhStr.offText;
          if (b.textContent !== wantTxt) b.textContent = wantTxt;
        }
      }
    }
    window.__ag_sync_font_rows_fn = syncAppearanceFontRows;

    function mountWarmNightBtnOnGroup(group) {"""
    js = must_replace(js, "    function mountWarmNightBtnOnGroup(group) {", appearance_sync_hoist, "appearance-sync-hoist")

    js = must_replace(
        js,
        """          if (sw.getAttribute('aria-label') !== uiStr.followSystemLabel) {
            sw.setAttribute('aria-label', uiStr.followSystemLabel);
          }
        }
      }
    }""",
        """          if (sw.getAttribute('aria-label') !== uiStr.followSystemLabel) {
            sw.setAttribute('aria-label', uiStr.followSystemLabel);
          }
        }
      }
      if (typeof window.__ag_sync_font_rows_fn === 'function') {
        try {
          window.__ag_sync_font_rows_fn();
        } catch (e) {}
      }
    }""",
        "syncAppearanceFontRows-hook",
    )

    old_lang_row_tail = """          langGroup.appendChild(mkLangBtn('en', 'EN', () => getSelfUiStrings().enTooltip));
          langGroup.appendChild(mkLangBtn('target', localeInfo.btnLabel, () => localeInfo.tooltip));
          rightCol.appendChild(langGroup);
          langRow.appendChild(leftCol);
          langRow.appendChild(rightCol);
          card.appendChild(langRow);
        }
      }
      return true;
    }"""

    new_lang_row_tail = """          langGroup.appendChild(mkLangBtn('en', 'EN', () => getSelfUiStrings().enTooltip));
          langGroup.appendChild(mkLangBtn('target', localeInfo.btnLabel, () => localeInfo.tooltip));
          rightCol.appendChild(langGroup);
          langRow.appendChild(leftCol);
          langRow.appendChild(rightCol);
          card.appendChild(langRow);
        }
      }

      if (card && !card.querySelector('[data-ag-font-section="1"]')) {
        const fsStr = getFontUiStrings();
        const curPrefs = window.__ag_v10_font_prefs || readV10FontPrefs();
        const rowCls = themeRow.className || 'py-2 px-3 w-full bg-transparent flex justify-between gap-4 items-center';
        const anchorBeforeQuota = card.querySelector('[data-ag-quota-style-row="1"]') || null;
        const appendFontRow = (node) => {
          if (anchorBeforeQuota && anchorBeforeQuota.parentElement === card && typeof card.insertBefore === 'function') {
            card.insertBefore(node, anchorBeforeQuota);
          } else {
            card.appendChild(node);
          }
        };

        // Header + Reset row
        const hdrRow = document.createElement('div');
        hdrRow.setAttribute('data-ag-font-section', '1');
        hdrRow.setAttribute('data-ag-font-ui', '1');
        hdrRow.className = rowCls + ' ag-font-section-header';
        const hLeft = document.createElement('div');
        hLeft.className = 'flex-1 flex flex-col gap-0.5';
        const hTitle = document.createElement('span');
        hTitle.className = 'ag-font-section-title';
        hTitle.setAttribute('data-ag-font-section-title', '1');
        hTitle.textContent = fsStr.sectionTitle;
        const hSub = document.createElement('span');
        hSub.className = 'ag-font-section-sub';
        hSub.setAttribute('data-ag-font-section-sub', '1');
        hSub.textContent = fsStr.sectionSub;
        hLeft.appendChild(hTitle);
        hLeft.appendChild(hSub);
        const hRight = document.createElement('div');
        hRight.className = 'shrink-0 flex items-center';
        const resetBtn = document.createElement('button');
        resetBtn.type = 'button';
        resetBtn.className = 'ag-font-reset-btn';
        resetBtn.setAttribute('data-ag-font-reset-btn', '1');
        resetBtn.textContent = fsStr.resetLabel;
        resetBtn.addEventListener('click', (ev) => {
          ev.preventDefault();
          ev.stopPropagation();
          resetV10FontPrefs(true);
        });
        hRight.appendChild(resetBtn);
        hdrRow.appendChild(hLeft);
        hdrRow.appendChild(hRight);
        appendFontRow(hdrRow);

        const slotDefs = [
          { slot: 'ui', label: fsStr.uiLabel },
          { slot: 'chat', label: fsStr.chatLabel },
          { slot: 'input', label: fsStr.inputLabel },
          { slot: 'code', label: fsStr.codeLabel }
        ];
        for (let i = 0; i < slotDefs.length; i++) {
          const def = slotDefs[i];
          const fRow = document.createElement('div');
          fRow.setAttribute('data-ag-font-slot-row', def.slot);
          fRow.setAttribute('data-ag-font-ui', '1');
          fRow.className = rowCls;
          const fLeft = document.createElement('div');
          fLeft.className = 'flex-1 flex flex-col gap-0.5';
          const fLbl = document.createElement('span');
          fLbl.className = 'ag-font-row-label';
          fLbl.setAttribute('data-ag-font-slot-label', def.slot);
          fLbl.textContent = def.label;
          fLeft.appendChild(fLbl);
          const fRight = document.createElement('div');
          fRight.className = 'shrink-0';
          const sel = document.createElement('select');
          sel.className = 'ag-font-select';
          sel.setAttribute('data-ag-font-select', def.slot);
          sel.setAttribute('aria-label', def.label);
          populateFontSelectOptions(sel, def.slot, curPrefs[def.slot] || 'default', isUiEnglish(), fsStr.customOptGroup);
          sel.addEventListener('change', () => {
            setV10FontPrefs({ [def.slot]: sel.value }, true);
          });
          fRight.appendChild(sel);
          fRow.appendChild(fLeft);
          fRow.appendChild(fRight);
          appendFontRow(fRow);
        }

        // Chat font-size row
        const sRow = document.createElement('div');
        sRow.setAttribute('data-ag-font-size-row', '1');
        sRow.setAttribute('data-ag-font-ui', '1');
        sRow.className = rowCls;
        const sLeft = document.createElement('div');
        sLeft.className = 'flex-1 flex flex-col gap-0.5';
        const sLbl = document.createElement('span');
        sLbl.className = 'ag-font-row-label';
        sLbl.setAttribute('data-ag-font-size-label', '1');
        sLbl.textContent = fsStr.sizeLabel;
        sLeft.appendChild(sLbl);
        const sRight = document.createElement('div');
        sRight.className = 'shrink-0';
        const sGroup = document.createElement('div');
        sGroup.className = 'ag-font-size-group';
        sGroup.setAttribute('role', 'group');
        const sizeOpts = [
          { val: 'default', text: fsStr.sizeDefault },
          { val: '14px', text: '14' },
          { val: '15px', text: '15' },
          { val: '16px', text: '16' },
          { val: '17px', text: '17' },
          { val: '18px', text: '18' }
        ];
        for (let i = 0; i < sizeOpts.length; i++) {
          const so = sizeOpts[i];
          const b = document.createElement('button');
          b.type = 'button';
          b.className = 'ag-font-size-btn';
          b.setAttribute('data-ag-font-size-val', so.val);
          b.textContent = so.text;
          b.addEventListener('click', (ev) => {
            ev.preventDefault();
            ev.stopPropagation();
            setV10FontPrefs({ chatSize: so.val }, true);
          });
          sGroup.appendChild(b);
        }
        sRight.appendChild(sGroup);
        sRow.appendChild(sLeft);
        sRow.appendChild(sRight);
        appendFontRow(sRow);

        // v1.5 Smart Enhancements Section (#5 Rehydrate + #12 Next-Prompt)
        const enhStr = getEnhanceUiStrings();
        const enhHdr = document.createElement('div');
        enhHdr.setAttribute('data-ag-enhance-section', '1');
        enhHdr.setAttribute('data-ag-enhance-ui', '1');
        enhHdr.className = rowCls + ' ag-font-section-header';
        const ehLeft = document.createElement('div');
        ehLeft.className = 'flex-1 flex flex-col gap-0.5';
        const ehTitle = document.createElement('span');
        ehTitle.className = 'ag-font-section-title';
        ehTitle.setAttribute('data-ag-enhance-section-title', '1');
        ehTitle.textContent = enhStr.sectionTitle;
        const ehSub = document.createElement('span');
        ehSub.className = 'ag-font-section-sub';
        ehSub.setAttribute('data-ag-enhance-section-sub', '1');
        ehSub.textContent = enhStr.sectionSub;
        ehLeft.appendChild(ehTitle);
        ehLeft.appendChild(ehSub);
        enhHdr.appendChild(ehLeft);
        appendFontRow(enhHdr);

        // 置顶放置「汉化增强补丁更新」行（可通过 patch_user/config.json modules.patchUpdateCheck=false 完全隐藏）
        if (MODULES.patchUpdateCheck !== false) {
        const uRow = document.createElement('div');
        uRow.setAttribute('data-ag-patch-update-row', '1');
        uRow.setAttribute('data-ag-enhance-ui', '1');
        uRow.setAttribute('data-ag-no-i18n', '1');
        uRow.className = rowCls;
        const uLeft = document.createElement('div');
        uLeft.className = 'flex-1 flex flex-col gap-0.5';
        const uTitleLine = document.createElement('div');
        uTitleLine.className = 'flex items-center gap-1.5 flex-wrap';
        const uLbl = document.createElement('span');
        uLbl.className = 'ag-font-row-label';
        uLbl.setAttribute('data-ag-patch-update-label', '1');
        const uPill = document.createElement('span');
        uPill.className = 'ag-upd-inline-pill';
        uPill.setAttribute('data-ag-patch-update-pill', '1');
        uPill.style.display = 'none';
        uTitleLine.appendChild(uLbl);
        uTitleLine.appendChild(uPill);
        const uSub = document.createElement('span');
        uSub.className = 'ag-font-section-sub';
        uSub.setAttribute('data-ag-patch-update-sub', '1');
        uLeft.appendChild(uTitleLine);
        uLeft.appendChild(uSub);
        const uRight = document.createElement('div');
        uRight.className = 'shrink-0 flex items-center gap-1.5';
        const uSkipBtn = document.createElement('button');
        uSkipBtn.type = 'button';
        uSkipBtn.className = 'ag-font-reset-btn';
        uSkipBtn.setAttribute('data-ag-patch-update-skip', '1');
        uSkipBtn.style.display = 'none';
        uSkipBtn.textContent = enhStr.updateSkipBtn;
        uSkipBtn.addEventListener('click', (ev) => {
          ev.preventDefault();
          ev.stopPropagation();
          const info = window.__ag_v10_last_patch_update;
          const ver = String(info?.latestVersion || info?.latestTag || '').trim();
          if (ver && typeof window.__agSetPatchUpdatePrefs === 'function') {
            window.__agSetPatchUpdatePrefs({ ignoredVersion: ver }, true);
          }
        });
        const uCheckBtn = document.createElement('button');
        uCheckBtn.type = 'button';
        uCheckBtn.className = 'ag-font-reset-btn';
        uCheckBtn.setAttribute('data-ag-patch-update-btn', '1');
        uCheckBtn.textContent = enhStr.updateCheckBtn;
        uCheckBtn.addEventListener('click', (ev) => {
          ev.preventDefault();
          ev.stopPropagation();
          const prefs = typeof window.__agReadPatchUpdatePrefs === 'function' ? window.__agReadPatchUpdatePrefs() : { ignoredVersion: '' };
          const info = window.__ag_v10_last_patch_update;
          const ignored = Boolean(info && prefs.ignoredVersion && (prefs.ignoredVersion === info.latestVersion || prefs.ignoredVersion === info.latestTag));
          const hasReady = Boolean(info && info.ok && info.hasUpdate && !ignored);
          v10DispatchCustomEvent('__ag_v10_open_patch_update_modal', JSON.stringify({ manual: !hasReady }));
        });
        uRight.appendChild(uSkipBtn);
        uRight.appendChild(uCheckBtn);
        const uGroup = document.createElement('div');
        uGroup.className = 'ag-font-size-group';
        uGroup.setAttribute('role', 'group');
        for (const opt of [
          { val: 'on', bool: true, text: enhStr.onText },
          { val: 'off', bool: false, text: enhStr.offText }
        ]) {
          const b = document.createElement('button');
          b.type = 'button';
          b.className = 'ag-font-size-btn';
          b.setAttribute('data-ag-patch-update-val', opt.val);
          b.textContent = opt.text;
          b.addEventListener('click', (ev) => {
            ev.preventDefault();
            ev.stopPropagation();
            if (typeof window.__agSetPatchUpdatePrefs === 'function') {
              window.__agSetPatchUpdatePrefs({ autoCheck: opt.bool }, true);
            }
          });
          uGroup.appendChild(b);
        }
        uRight.appendChild(uGroup);
        uRow.appendChild(uLeft);
        uRow.appendChild(uRight);
        appendFontRow(uRow);
        }

        const rehRow = document.createElement('div');
        rehRow.setAttribute('data-ag-rehydrate-row', '1');
        rehRow.setAttribute('data-ag-enhance-ui', '1');
        rehRow.className = rowCls;
        const rehLeft = document.createElement('div');
        rehLeft.className = 'flex-1 flex flex-col gap-0.5';
        const rehLbl = document.createElement('span');
        rehLbl.className = 'ag-font-row-label';
        rehLbl.setAttribute('data-ag-rehydrate-label', '1');
        rehLbl.textContent = enhStr.rehydrateLabel;
        const rehSub = document.createElement('span');
        rehSub.className = 'ag-font-section-sub';
        rehSub.setAttribute('data-ag-rehydrate-sub', '1');
        rehSub.textContent = enhStr.rehydrateSub;
        rehLeft.appendChild(rehLbl);
        rehLeft.appendChild(rehSub);
        const rehRight = document.createElement('div');
        rehRight.className = 'shrink-0';
        const rehGroup = document.createElement('div');
        rehGroup.className = 'ag-font-size-group';
        rehGroup.setAttribute('role', 'group');
        for (const opt of [
          { val: 'on', bool: true, text: enhStr.onText },
          { val: 'off', bool: false, text: enhStr.offText }
        ]) {
          const b = document.createElement('button');
          b.type = 'button';
          b.className = 'ag-font-size-btn';
          b.setAttribute('data-ag-rehydrate-val', opt.val);
          b.textContent = opt.text;
          b.addEventListener('click', (ev) => {
            ev.preventDefault();
            ev.stopPropagation();
            boot.rehydrateEnabled = opt.bool;
            syncAppearanceFontRows();
            if (typeof window.__agToggleRehydrate === 'function') {
              void window.__agToggleRehydrate(opt.bool).then((res) => {
                if (res && typeof res.enabled === 'boolean') {
                  boot.rehydrateEnabled = res.enabled;
                  syncAppearanceFontRows();
                }
              });
            }
          });
          rehGroup.appendChild(b);
        }
        rehRight.appendChild(rehGroup);
        rehRow.appendChild(rehLeft);
        rehRow.appendChild(rehRight);
        appendFontRow(rehRow);

        const npRow = document.createElement('div');
        npRow.setAttribute('data-ag-next-prompt-row', '1');
        npRow.setAttribute('data-ag-enhance-ui', '1');
        npRow.className = rowCls;
        const npLeft = document.createElement('div');
        npLeft.className = 'flex-1 flex flex-col gap-0.5';
        const npLbl = document.createElement('span');
        npLbl.className = 'ag-font-row-label';
        npLbl.setAttribute('data-ag-np-label', '1');
        npLbl.textContent = enhStr.npLabel;
        const npSub = document.createElement('span');
        npSub.className = 'ag-font-section-sub';
        npSub.setAttribute('data-ag-np-sub', '1');
        npSub.textContent = enhStr.npSub;
        npLeft.appendChild(npLbl);
        npLeft.appendChild(npSub);
        const npRight = document.createElement('div');
        npRight.className = 'shrink-0';
        const npGroup = document.createElement('div');
        npGroup.className = 'ag-font-size-group';
        npGroup.setAttribute('role', 'group');
        for (const opt of [
          { val: 'on', bool: true, text: enhStr.onText },
          { val: 'off', bool: false, text: enhStr.offText }
        ]) {
          const b = document.createElement('button');
          b.type = 'button';
          b.className = 'ag-font-size-btn';
          b.setAttribute('data-ag-np-val', opt.val);
          b.textContent = opt.text;
          b.addEventListener('click', (ev) => {
            ev.preventDefault();
            ev.stopPropagation();
            if (typeof window.__ag_set_next_prompt_enabled === 'function') {
              window.__ag_set_next_prompt_enabled(opt.bool, true);
            } else if (typeof window.__agSetNextPromptPref === 'function') {
              window.__agSetNextPromptPref(opt.val);
            }
            syncAppearanceFontRows();
          });
          npGroup.appendChild(b);
        }
        npRight.appendChild(npGroup);
        npRow.appendChild(npLeft);
        npRow.appendChild(npRight);
        appendFontRow(npRow);

        // v1.6 Native Addon Switches (Mascot + Ambient Effects + Effort Slider + Inline Diff + Omni Preview)
        const addonDefs = [
          { key: 'mascot', isMascot: true },
          { key: 'nekoAssistant', isNeko: true },
          { key: 'contextRingEnhance' },
          { key: 'ambient', isAmbient: true },
          { key: 'effortSlider' },
          { key: 'inlineDiff' },
          { key: 'omniViewer' }
        ];
        for (let ai = 0; ai < addonDefs.length; ai++) {
          const ad = addonDefs[ai];
          const aRow = document.createElement('div');
          aRow.setAttribute('data-ag-addon-row', ad.key);
          aRow.setAttribute('data-ag-enhance-ui', '1');
          aRow.setAttribute('data-ag-no-i18n', '1');
          aRow.className = rowCls;
          const aLeft = document.createElement('div');
          aLeft.className = 'flex-1 flex flex-col gap-0.5';
          const aLbl = document.createElement('span');
          aLbl.className = 'ag-font-row-label';
          aLbl.setAttribute('data-ag-addon-label', '1');
          const aSub = document.createElement('span');
          aSub.className = 'ag-font-section-sub';
          aSub.setAttribute('data-ag-addon-sub', '1');
          aLeft.appendChild(aLbl);
          aLeft.appendChild(aSub);
          const aRight = document.createElement('div');
          aRight.className = 'shrink-0 flex items-center gap-1.5';
          if (ad.isMascot) {
            const cBtn = document.createElement('button');
            cBtn.type = 'button';
            cBtn.className = 'ag-font-reset-btn';
            cBtn.setAttribute('data-ag-mascot-custom-btn', '1');
            cBtn.textContent = enhStr.mascotCustomize;
            cBtn.addEventListener('click', (ev) => {
              ev.preventDefault();
              ev.stopPropagation();
              v10DispatchCustomEvent('__ag_v10_open_mascot_modal');
            });
            aRight.appendChild(cBtn);
          } else if (ad.isNeko) {
            const nBtn = document.createElement('button');
            nBtn.type = 'button';
            nBtn.className = 'ag-font-reset-btn';
            nBtn.setAttribute('data-ag-neko-settings-btn', '1');
            nBtn.textContent = enhStr.nekoSettingsBtn;
            nBtn.addEventListener('click', (ev) => {
              ev.preventDefault();
              ev.stopPropagation();
              v10DispatchCustomEvent('__ag_v10_open_neko_settings');
            });
            aRight.appendChild(nBtn);
          } else if (ad.isAmbient) {
            const aSel = document.createElement('select');
            aSel.className = 'ag-font-select';
            aSel.style.width = 'auto';
            aSel.style.minWidth = '118px';
            aSel.setAttribute('data-ag-ambient-select', '1');
            for (const ao of enhStr.ambientOptions) {
              const oEl = document.createElement('option');
              oEl.value = ao.val;
              oEl.textContent = ao.text;
              aSel.appendChild(oEl);
            }
            aSel.addEventListener('change', (ev) => {
              ev.stopPropagation();
              const chosen = String(aSel.value || 'snow').trim().toLowerCase();
              if (typeof window.__agSetAddonPrefs === 'function') {
                window.__agSetAddonPrefs({ ambient: chosen, ambientLastOn: chosen }, true);
              }
            });
            aRight.appendChild(aSel);
          }
          const aGroup = document.createElement('div');
          aGroup.className = 'ag-font-size-group';
          aGroup.setAttribute('role', 'group');
          for (const opt of [
            { val: 'on', bool: true, text: enhStr.onText },
            { val: 'off', bool: false, text: enhStr.offText }
          ]) {
            const b = document.createElement('button');
            b.type = 'button';
            b.className = 'ag-font-size-btn';
            b.setAttribute('data-ag-addon-val', opt.val);
            b.textContent = opt.text;
            b.addEventListener('click', (ev) => {
              ev.preventDefault();
              ev.stopPropagation();
              if (typeof window.__agSetAddonPrefs === 'function') {
                if (ad.isMascot) {
                  const cur = window.__agReadAddonPrefs();
                  if (opt.bool) {
                    const restore = cur.mascotLastOn && cur.mascotLastOn !== 'off' ? cur.mascotLastOn : 'crab';
                    window.__agSetAddonPrefs({ mascot: restore }, true);
                  } else {
                    window.__agSetAddonPrefs({ mascot: 'off', mascotLastOn: cur.mascot !== 'off' ? cur.mascot : (cur.mascotLastOn || 'crab') }, true);
                  }
                } else if (ad.isAmbient) {
                  const cur = window.__agReadAddonPrefs();
                  if (opt.bool) {
                    const restore = cur.ambientLastOn && cur.ambientLastOn !== 'off' ? cur.ambientLastOn : 'snow';
                    window.__agSetAddonPrefs({ ambient: restore }, true);
                  } else {
                    window.__agSetAddonPrefs({ ambient: 'off', ambientLastOn: cur.ambient !== 'off' ? cur.ambient : (cur.ambientLastOn || 'snow') }, true);
                  }
                } else {
                  window.__agSetAddonPrefs({ [ad.key]: opt.bool }, true);
                }
              }
            });
            aGroup.appendChild(b);
          }
          aRight.appendChild(aGroup);
          aRow.appendChild(aLeft);
          aRow.appendChild(aRight);
          appendFontRow(aRow);

          if (ad.isMascot || ad.isAmbient) {
            const subKey = ad.isMascot ? 'mascotDrag' : 'ambientScope';
            const subOpts = ad.isMascot ? enhStr.mascotDragOptions : enhStr.ambientScopeOptions;
            const sRow2 = document.createElement('div');
            sRow2.setAttribute('data-ag-addon-subrow', subKey);
            sRow2.setAttribute('data-ag-enhance-ui', '1');
            sRow2.setAttribute('data-ag-no-i18n', '1');
            sRow2.className = rowCls;
            sRow2.style.paddingLeft = '14px';
            const sLeft2 = document.createElement('div');
            sLeft2.className = 'flex-1 flex flex-col gap-0.5';
            const sLbl2 = document.createElement('span');
            sLbl2.className = 'ag-font-row-label';
            sLbl2.setAttribute('data-ag-addon-subrow-label', '1');
            const sSub2 = document.createElement('span');
            sSub2.className = 'ag-font-section-sub';
            sSub2.setAttribute('data-ag-addon-subrow-sub', '1');
            sLeft2.appendChild(sLbl2);
            sLeft2.appendChild(sSub2);
            const sRight2 = document.createElement('div');
            sRight2.className = 'shrink-0 flex items-center';
            const tabGrp = document.createElement('div');
            tabGrp.className = 'ag-font-size-group';
            tabGrp.setAttribute('role', 'tablist');
            for (const o of subOpts) {
              const tb = document.createElement('button');
              tb.type = 'button';
              tb.className = 'ag-font-size-btn';
              tb.setAttribute('role', 'tab');
              tb.setAttribute('data-ag-subrow-val', o.val);
              tb.textContent = o.text;
              tb.addEventListener('click', (ev) => {
                ev.preventDefault();
                ev.stopPropagation();
                if (typeof window.__agSetAddonPrefs === 'function') {
                  window.__agSetAddonPrefs({ [subKey]: o.val }, true);
                }
              });
              tabGrp.appendChild(tb);
            }
            sRight2.appendChild(tabGrp);
            sRow2.appendChild(sLeft2);
            sRow2.appendChild(sRight2);
            appendFontRow(sRow2);
          }
        }

        syncAppearanceFontRows();
      }
      return true;
    }"""
    js = must_replace(js, old_lang_row_tail, new_lang_row_tail, "appearance-font-picker-rows")

    # 10. 保留 Section 3.5 (实时指标胶囊) 与 Section 4.5 (Token 统计) 与 CONTEXT_MENU_JS (主题化中文右键菜单)
    # 10a. Feature #6 (v1.5): Token 统计面板增加 API 参考成本估算 + 缓存节省徽章 + USD/CNY 切换
    old_ta_cost_state = """          onlyLowCache: false,
          expandedIds: new Set()
        };
      }"""
    new_ta_cost_state = """          onlyLowCache: false,
          expandedIds: new Set(),
          costCurrency: typeof localStorage !== 'undefined' && localStorage.getItem('ag-ta-currency') === 'CNY' ? 'CNY' : 'USD'
        };
      }

      const TA_USD_TO_CNY = 7.25;

      function taResolveModelPricing(modelName, dateStr) {
        const n = String(modelName || '').toLowerCase();
        const d = String(dateStr || '');
        if (n.includes('argon')) return { inPerM: 2.0, cachePerM: 0.2, outPerM: 12.0, estimated: false };
        if (n.includes('carbon')) {
          return d && d >= '2026-12-01'
            ? { inPerM: 1.5, cachePerM: 0.15, outPerM: 9.0, estimated: false }
            : { inPerM: 2.0, cachePerM: 0.2, outPerM: 12.0, estimated: false };
        }
        if (n.includes('hydrogen')) return { inPerM: 0.15, cachePerM: 0.015, outPerM: 0.8, estimated: true };
        if (n.includes('neon') || n.includes('orchestrator')) return { inPerM: 0.3, cachePerM: 0.03, outPerM: 2.5, estimated: false };
        if (n.includes('flash-lite') || n.includes('flash lite')) return { inPerM: 0.1, cachePerM: 0.01, outPerM: 0.4, estimated: false };
        if (n.includes('gemini') && n.includes('flash')) return { inPerM: 0.3, cachePerM: 0.03, outPerM: 2.5, estimated: false };
        if (n.includes('gemini') && n.includes('pro')) return { inPerM: 1.25, cachePerM: 0.125, outPerM: 10.0, estimated: false };
        if (n.includes('claude') && n.includes('opus')) return { inPerM: 5.0, cachePerM: 0.5, outPerM: 25.0, estimated: false };
        if (n.includes('claude') && n.includes('sonnet')) return { inPerM: 3.0, cachePerM: 0.3, outPerM: 15.0, estimated: false };
        if (n.includes('claude') && n.includes('haiku')) return { inPerM: 1.0, cachePerM: 0.1, outPerM: 5.0, estimated: false };
        if (n.includes('gpt')) return { inPerM: 2.5, cachePerM: 0.25, outPerM: 10.0, estimated: false };
        return { inPerM: 1.0, cachePerM: 0.1, outPerM: 4.0, estimated: true };
      }

      function taEstimateFactCost(f) {
        const p = taResolveModelPricing(f?.model || f?.pool || f?.key || '', f?.date || '');
        const inTok = Number(f?.inTok) || 0;
        const cacheTok = Number(f?.cacheRead) || 0;
        const outTok = Number(f?.outTok) || 0;
        const inUsd = (inTok / 1e6) * p.inPerM;
        const cacheUsd = (cacheTok / 1e6) * p.cachePerM;
        const outUsd = (outTok / 1e6) * p.outPerM;
        const costUsd = inUsd + cacheUsd + outUsd;
        const uncachedCacheEquiv = (cacheTok / 1e6) * p.inPerM;
        const cacheSavedUsd = Math.max(0, uncachedCacheEquiv - cacheUsd);
        return { costUsd, cacheSavedUsd, inUsd, cacheUsd, outUsd };
      }

      function taFormatCurrency(usdAmount, currency = 'USD', compact = false) {
        const isCny = String(currency || 'USD').toUpperCase() === 'CNY';
        const sym = isCny ? '¥' : '$';
        const raw = Number(usdAmount) || 0;
        const val = isCny ? raw * TA_USD_TO_CNY : raw;
        if (!Number.isFinite(val) || val <= 0) return `${sym}0.00`;
        if (val < 0.01) return `${sym}${val.toFixed(4)}`;
        if (compact && val >= 1000) return `${sym}${(val / 1000).toFixed(2)}k`;
        if (val >= 100) return `${sym}${val.toFixed(1)}`;
        return `${sym}${val.toFixed(2)}`;
      }"""
    js = must_replace(js, old_ta_cost_state, new_ta_cost_state, "ta-cost-state")

    old_ta_cost_engine = """      function taMakeEmptyTotals() {
        return {
          calls: 0,
          inTok: 0,
          cacheRead: 0,
          outTok: 0,
          thinkTok: 0,
          respTok: 0,
          total: 0,
          weighted: 0,
          billable: 0
        };
      }

      function taAddTotals(acc, f) {
        acc.calls += f.calls || 0;
        acc.inTok += f.inTok || 0;
        acc.cacheRead += f.cacheRead || 0;
        acc.outTok += f.outTok || 0;
        acc.thinkTok += f.thinkTok || 0;
        acc.respTok += f.respTok || 0;
        acc.total += f.total || 0;
        acc.weighted += f.weighted || 0;
        acc.billable += f.billable || 0;
      }"""
    new_ta_cost_engine = """      function taMakeEmptyTotals() {
        return {
          calls: 0,
          inTok: 0,
          cacheRead: 0,
          outTok: 0,
          thinkTok: 0,
          respTok: 0,
          total: 0,
          weighted: 0,
          billable: 0,
          costUsd: 0,
          cacheSavedUsd: 0,
          inUsd: 0,
          cacheUsd: 0,
          outUsd: 0
        };
      }

      function taAddTotals(acc, f) {
        acc.calls += f.calls || 0;
        acc.inTok += f.inTok || 0;
        acc.cacheRead += f.cacheRead || 0;
        acc.outTok += f.outTok || 0;
        acc.thinkTok += f.thinkTok || 0;
        acc.respTok += f.respTok || 0;
        acc.total += f.total || 0;
        acc.weighted += f.weighted || 0;
        acc.billable += f.billable || 0;
        const est = Number.isFinite(f?.costUsd)
          ? {
              costUsd: f.costUsd,
              cacheSavedUsd: Number(f.cacheSavedUsd) || 0,
              inUsd: Number(f.inUsd) || 0,
              cacheUsd: Number(f.cacheUsd) || 0,
              outUsd: Number(f.outUsd) || 0
            }
          : taEstimateFactCost(f);
        acc.costUsd += est.costUsd;
        acc.cacheSavedUsd += est.cacheSavedUsd;
        acc.inUsd += est.inUsd;
        acc.cacheUsd += est.cacheUsd;
        acc.outUsd += est.outUsd;
      }"""
    js = must_replace(js, old_ta_cost_engine, new_ta_cost_engine, "ta-cost-engine")

    old_ta_cost_hm_day = """            billable: rec?.billable || 0,
            topProject: rec?.topProject || '',"""
    new_ta_cost_hm_day = """            billable: rec?.billable || 0,
            costUsd: rec?.costUsd || 0,
            cacheSavedUsd: rec?.cacheSavedUsd || 0,
            topProject: rec?.topProject || '',"""
    js = must_replace(js, old_ta_cost_hm_day, new_ta_cost_hm_day, "ta-cost-hm-day")

    old_ta_cost_proj_sum = """            weighted: p.weighted,
            billable: p.billable
          }))
          .sort((a, b) => taGetMetricVal(b, metric) - taGetMetricVal(a, metric));

        return {
          kpi,
          heatmap,
          avgDaily,
          models,
          scenarios,
          baseSessions,
          sessions,
          projectsSummary
        };
      }"""
    new_ta_cost_proj_sum = """            weighted: p.weighted,
            billable: p.billable,
            costUsd: p.costUsd || 0,
            cacheSavedUsd: p.cacheSavedUsd || 0
          }))
          .sort((a, b) => taGetMetricVal(b, metric) - taGetMetricVal(a, metric));

        return {
          kpi,
          heatmap,
          avgDaily,
          models,
          scenarios,
          baseSessions,
          sessions,
          projectsSummary
        };
      }
      window.__ag_ta_test = {
        taResolveModelPricing,
        taEstimateFactCost,
        taComputeViewModel,
        taFormatCurrency,
        taCreateDefaultState
      };"""
    js = must_replace(js, old_ta_cost_proj_sum, new_ta_cost_proj_sum, "ta-cost-proj-sum")

    old_ta_cost_skeleton = """        <div id="ag-ta-kpi-grid" class="ag-ta-kpis"></div>"""
    new_ta_cost_skeleton = """        <div id="ag-ta-cost-bar" class="ag-ta-card ag-ta-cost-bar" data-ag-token-ui="1"></div>
        <div id="ag-ta-kpi-grid" class="ag-ta-kpis"></div>"""
    js = must_replace(js, old_ta_cost_skeleton, new_ta_cost_skeleton, "ta-cost-skeleton")

    old_ta_cost_render = """        }

        const monthsBar = panel.querySelector('#ag-ta-hm-months');"""
    new_ta_cost_render = """        }

        const costBar = panel.querySelector('#ag-ta-cost-bar');
        if (costBar) {
          const cur = uiState.costCurrency === 'CNY' ? 'CNY' : 'USD';
          const altCur = cur === 'CNY' ? 'USD' : 'CNY';
          const primaryStr = taFormatCurrency(kpi.costUsd || 0, cur);
          const altStr = taFormatCurrency(kpi.costUsd || 0, altCur);
          const inCostStr = taFormatCurrency(kpi.inUsd || 0, cur);
          const cacheCostStr = taFormatCurrency(kpi.cacheUsd || 0, cur);
          const outCostStr = taFormatCurrency(kpi.outUsd || 0, cur);
          const savedStr = taFormatCurrency(kpi.cacheSavedUsd || 0, cur);
          costBar.innerHTML =
            `<div class="ag-ta-cost-left">` +
            `  <div class="ag-ta-cost-head">` +
            `    <span class="ag-ta-kpi-lbl">${en ? 'API Reference Cost' : 'API 参考成本估算'}</span>` +
            `    <div class="ag-ta-seg" data-ag-ta-cur-sw="1">` +
            `      <button type="button" class="ag-ta-seg-btn ${cur === 'USD' ? 'active' : ''}" data-ta-cur="USD">USD $</button>` +
            `      <button type="button" class="ag-ta-seg-btn ${cur === 'CNY' ? 'active' : ''}" data-ta-cur="CNY">CNY ¥</button>` +
            `    </div>` +
            `  </div>` +
            `  <div class="ag-ta-cost-main">` +
            `    <span class="ag-ta-cost-primary ag-ta-mono">${esc(primaryStr)}</span>` +
            `    <span class="ag-ta-cost-sec ag-ta-mono">≈ ${esc(altStr)}</span>` +
            `  </div>` +
            `</div>` +
            `<div class="ag-ta-cost-right">` +
            `  <div class="ag-ta-cost-pills ag-ta-mono">` +
            `    <span class="ag-ta-cost-pill">${en ? `In ${inCostStr}` : `新输入 ${inCostStr}`}</span>` +
            `    <span class="ag-ta-cost-pill">${en ? `Cache ${cacheCostStr}` : `缓存读 ${cacheCostStr}`}</span>` +
            `    <span class="ag-ta-cost-pill">${en ? `Out ${outCostStr}` : `输出 ${outCostStr}`}</span>` +
            `    <span class="ag-ta-cost-saved">${en ? `Cache Saved ${savedStr}` : `缓存已省 ${savedStr}`}</span>` +
            `  </div>` +
            `  <div class="ag-ta-cost-note">${
              en
                ? 'Estimated via public API list prices (1 USD ≈ ¥7.25); actual Antigravity billing uses credit pools.'
                : '按公开 API 定价估算（1 USD ≈ ¥7.25）；实际 Antigravity 配额按积分池结算，仅供参考。'
            }</div>` +
            `</div>`;
          costBar.querySelectorAll('[data-ta-cur]').forEach((btn) => {
            btn.addEventListener('click', () => {
              const nextCur = btn.getAttribute('data-ta-cur') === 'CNY' ? 'CNY' : 'USD';
              if (uiState.costCurrency === nextCur) return;
              uiState.costCurrency = nextCur;
              try {
                if (typeof localStorage !== 'undefined') localStorage.setItem('ag-ta-currency', nextCur);
              } catch {}
              renderPanel();
            });
          });
        }

        const monthsBar = panel.querySelector('#ag-ta-hm-months');"""
    js = must_replace(js, old_ta_cost_render, new_ta_cost_render, "ta-cost-render")

    old_ta_cost_model_row = """                  `      <span class="ag-ta-num-cell ag-ta-mono ag-ta-num-muted ag-ta-row-calls">${en ? m.calls : `${m.calls}次`}</span>` +"""
    new_ta_cost_model_row = """                  `      <span class="ag-ta-num-cell ag-ta-mono ag-ta-row-cost">${esc(taFormatCurrency(m.costUsd || 0, uiState.costCurrency || 'USD'))}</span>` +
                  `      <span class="ag-ta-num-cell ag-ta-mono ag-ta-num-muted ag-ta-row-calls">${en ? m.calls : `${m.calls}次`}</span>` +"""
    js = must_replace(js, old_ta_cost_model_row, new_ta_cost_model_row, "ta-cost-model-row")

    # 10b. Feature #12 (v1.5): 下一句提示词预测 Ghost Bar（8重安全门控 + Tab 仅填不发 + Esc 关闭）
    old_np_hook_tail = """        if (boxCid === cid) {
          if (payload.hasData) {
            applyPayloadToPill(box, pill, payload);
          } else if (shouldShowPendingForBox(box, cid)) {
            applyPendingStateToPill(box, pill);
          } else {
            applyPayloadToPill(box, pill, null);
          }
        }
      }
      if (mountedNewPill) {
        const kept = pruneOrphanedPills(boxes);
        assignPrimaryPillIds(kept, primaryCid);
      }
    } catch (e) {}
  };"""
    new_np_hook_tail = """        if (boxCid === cid) {
          if (payload.hasData) {
            applyPayloadToPill(box, pill, payload);
          } else if (shouldShowPendingForBox(box, cid)) {
            applyPendingStateToPill(box, pill);
          } else {
            applyPayloadToPill(box, pill, null);
          }
        }
      }
      if (mountedNewPill) {
        const kept = pruneOrphanedPills(boxes);
        assignPrimaryPillIds(kept, primaryCid);
      }
      if (typeof agNpScheduleEvaluate === 'function') {
        agNpScheduleEvaluate(280);
      }
    } catch (e) {}
  };

  // --- Feature #12 (v1.5): Next-Prompt Prediction Ghost Bar Controller ---
  const npState = {
    visible: false,
    box: null,
    cid: '',
    turnSig: '',
    suggestion: '',
    source: 'local',
    isComposing: false,
    reqSeq: 0,
    evalTimer: null,
    lastEvalKey: '',
    inFlightKey: ''
  };
  const npDismissedByCid = new Map();
  let npRuntimeEnabled = true;

  function readNextPromptEnabled() {
    if (MODULES.nextPrompt === false || !npRuntimeEnabled) return false;
    try {
      if (typeof v10ReadStorage === 'function' && V10_STORAGE_KEYS?.nextPrompt?.ls) {
        const stored = String(v10ReadStorage(V10_STORAGE_KEYS.nextPrompt.ls) || '').trim().toLowerCase();
        if (stored === 'off' || stored === 'false' || stored === '0') return false;
      }
    } catch {}
    return true;
  }

  function readBoxDraftText(box) {
    if (!box) return '';
    try {
      const ta = box.matches && box.matches('textarea, input[type="text"]') ? box : box.querySelector?.('textarea, input[type="text"]');
      if (ta && typeof ta.value === 'string') {
        return ta.value.replace(/[\\u200b-\\u200d\\ufeff\\s]/g, '');
      }
      const ed = box.matches && box.matches('[contenteditable="true"]') ? box : box.querySelector?.('[contenteditable="true"]');
      if (ed) {
        return String(ed.textContent || ed.innerText || '').replace(/[\\u200b-\\u200d\\ufeff\\s]/g, '');
      }
      return String(box.textContent || '').replace(/[\\u200b-\\u200d\\ufeff\\s]/g, '');
    } catch {
      return '';
    }
  }

  function isSettingsOrModalBlockingNp(box) {
    try {
      const tokenActive = document.querySelector?.('[data-ag-token-tab-active="1"]');
      if (tokenActive) return true;
      const modal = document.querySelector?.('.settings-modal-container');
      if (modal) {
        if (modal.getAttribute('aria-hidden') === 'false') return true;
        const backdrop = modal.closest?.('.settings-modal-backdrop');
        if (backdrop && backdrop.getAttribute('aria-hidden') === 'false') return true;
        if (modal.getAttribute('aria-hidden') !== 'true') {
          const focusedInBox = Boolean(
            box && document.activeElement && (box === document.activeElement || (box.contains && box.contains(document.activeElement)))
          );
          if (!focusedInBox && modal.querySelector?.('[data-testid="settings-sidebar"], [data-ag-native-settings-scroll="1"]')) {
            return true;
          }
        }
      }
    } catch {}
    return false;
  }

  function hasPendingApprovalInView() {
    try {
      const conv = document.querySelector?.('[data-testid="conversation-view"], [data-testid="side-question-tab-conversation"]') || document;
      if (conv.querySelector?.('button[data-testid*="approve"], button[data-testid*="reject"], [data-testid*="tool-approval"], [data-testid*="command-approval"]')) {
        return true;
      }
    } catch {}
    return false;
  }

  function isCompactingIndicatorVisible() {
    try {
      if (document.querySelector?.('[data-testid*="compact"]')) return true;
    } catch {}
    return false;
  }

  function hasOpenComposerMenu(box) {
    try {
      if (box && box.querySelector && box.querySelector('[role="listbox"], [role="menu"], [data-testid*="mention-menu"], [data-testid*="slash-command"]')) {
        return true;
      }
      if (document.querySelector?.('[data-radix-popper-content-wrapper] [role="listbox"], [data-testid*="mention-popover"], [data-testid*="slash-menu"]')) {
        return true;
      }
    } catch {}
    return false;
  }

  function computeConversationTurnSig(box, cid) {
    const m = metricsById && metricsById[cid] ? metricsById[cid] : null;
    const stepPart = m ? String(m.stepCount || m.lastStepIdx || m.updatedAt || m.totalTokens || '') : '';
    let domCount = 0;
    let tailSnippet = '';
    try {
      const conv =
        box?.closest?.('[data-testid="side-question-tab-content"], [data-media-drop-scope="subpane"]')?.querySelector?.('[data-testid="side-question-tab-conversation"]') ||
        document.querySelector?.('[data-testid="conversation-view"]');
      if (conv && conv.querySelectorAll) {
        const turns = conv.querySelectorAll('[data-message-author-role], [data-testid*="message"], [data-markdown-root]');
        domCount = turns.length || 0;
        if (domCount > 0) {
          tailSnippet = String(turns[domCount - 1]?.textContent || '').trim().slice(-40);
        }
      }
    } catch {}
    return `${stepPart}|${domCount}|${tailSnippet.length}`;
  }

  function checkNpSafetyGates(box, cid) {
    if (!readNextPromptEnabled()) return { ok: false, reason: 'disabled' };
    if (!box || !cid || !CASCADE_UUID_RE.test(cid)) return { ok: false, reason: 'no-cid' };
    if (box.getAttribute?.('aria-disabled') === 'true' || box.hasAttribute?.('disabled')) return { ok: false, reason: 'not-editable' };
    if (isSettingsOrModalBlockingNp(box)) return { ok: false, reason: 'modal-open' };
    if (npState.isComposing) return { ok: false, reason: 'composing' };
    if (readBoxDraftText(box) !== '') return { ok: false, reason: 'non-empty-draft' };
    if (isBoxActivelyRunning(box)) return { ok: false, reason: 'running' };
    if (hasPendingApprovalInView()) return { ok: false, reason: 'approval-pending' };
    if (isCompactingIndicatorVisible()) return { ok: false, reason: 'compacting' };
    if (hasOpenComposerMenu(box)) return { ok: false, reason: 'menu-open' };
    return { ok: true };
  }

  function hideNpGhost(recordDismissal) {
    if (recordDismissal && npState.cid && npState.turnSig) {
      npDismissedByCid.set(npState.cid, npState.turnSig);
    }
    npState.visible = false;
    npState.suggestion = '';
    try {
      const existing = document.getElementById?.('ag-np-ghost-bar');
      if (existing) {
        existing.setAttribute('hidden', '');
        if (existing.style) existing.style.display = 'none';
      }
    } catch {}
  }

  function insertPredictionIntoBox(box, text) {
    if (!box || !text) return false;
    try {
      const ta = box.matches && box.matches('textarea, input[type="text"]') ? box : box.querySelector?.('textarea, input[type="text"]');
      if (ta) {
        try {
          ta.focus?.();
        } catch {}
        const setter =
          (typeof HTMLTextAreaElement !== 'undefined' && Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')?.set) ||
          (typeof HTMLInputElement !== 'undefined' && Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set);
        if (typeof setter === 'function') setter.call(ta, text);
        else ta.value = text;
        try {
          if (typeof ta.setSelectionRange === 'function') ta.setSelectionRange(text.length, text.length);
        } catch {}
        try {
          ta.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText', data: text }));
        } catch {
          ta.dispatchEvent?.(new Event('input', { bubbles: true }));
        }
        return true;
      }

      const ed = box.matches && box.matches('[contenteditable="true"]') ? box : box.querySelector?.('[contenteditable="true"]') || box;
      try {
        ed.focus?.();
      } catch {}
      try {
        if (typeof window.getSelection === 'function' && typeof document.createRange === 'function') {
          const sel = window.getSelection();
          const range = document.createRange();
          range.selectNodeContents(ed);
          range.collapse(false);
          sel?.removeAllRanges?.();
          sel?.addRange?.(range);
        }
      } catch {}
      let execOk = false;
      try {
        if (typeof document.execCommand === 'function') {
          execOk = Boolean(document.execCommand('insertText', false, text));
        }
      } catch {
        execOk = false;
      }
      if (!execOk || readBoxDraftText(box) === '') {
        ed.textContent = text;
        try {
          ed.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText', data: text }));
        } catch {
          ed.dispatchEvent?.(new Event('input', { bubbles: true }));
        }
      }
      return true;
    } catch {
      return false;
    }
  }

  function renderNpGhostBar(box, cid, turnSig, suggestion, source) {
    if (!box || !suggestion) {
      hideNpGhost(false);
      return null;
    }
    const gate = checkNpSafetyGates(box, cid);
    if (!gate.ok) {
      hideNpGhost(false);
      return null;
    }
    const footerRow = findFooterRow(box);
    const parent = footerRow && footerRow.parentElement ? footerRow.parentElement : box;
    if (!parent || typeof parent.appendChild !== 'function') return null;

    let el = document.getElementById?.('ag-np-ghost-bar') || null;
    if (!el) {
      el = document.createElement('div');
      el.id = 'ag-np-ghost-bar';
      el.className = 'ag-np-ghost';
      el.setAttribute('data-ag-next-prompt-ui', '1');
      el.setAttribute('data-ag-enhance-ui', '1');

      const badge = document.createElement('span');
      badge.className = 'ag-np-badge';
      badge.setAttribute('data-ag-np-badge', '1');

      const txt = document.createElement('span');
      txt.className = 'ag-np-text';
      txt.setAttribute('data-ag-np-text', '1');

      const actions = document.createElement('span');
      actions.className = 'ag-np-actions';

      const fillBtn = document.createElement('button');
      fillBtn.type = 'button';
      fillBtn.className = 'ag-np-btn';
      fillBtn.setAttribute('data-ag-np-fill', '1');
      fillBtn.addEventListener('click', (ev) => {
        ev.preventDefault?.();
        ev.stopPropagation?.();
        if (npState.visible && npState.box && npState.suggestion) {
          insertPredictionIntoBox(npState.box, npState.suggestion);
          hideNpGhost(true);
        }
      });

      const dismissBtn = document.createElement('button');
      dismissBtn.type = 'button';
      dismissBtn.className = 'ag-np-dismiss';
      dismissBtn.setAttribute('data-ag-np-dismiss', '1');
      dismissBtn.textContent = '×';
      dismissBtn.addEventListener('click', (ev) => {
        ev.preventDefault?.();
        ev.stopPropagation?.();
        hideNpGhost(true);
      });

      actions.appendChild(fillBtn);
      actions.appendChild(dismissBtn);
      el.appendChild(badge);
      el.appendChild(txt);
      el.appendChild(actions);
    }

    if (footerRow && footerRow.parentElement === parent && typeof parent.insertBefore === 'function') {
      if (el.nextSibling !== footerRow || el.parentElement !== parent) {
        parent.insertBefore(el, footerRow);
      }
    } else if (el.parentElement !== parent) {
      parent.appendChild(el);
    }

    const en = isUiEnglish();
    const isApi = source === 'gemini-api';
    const badgeEl = el.querySelector?.('[data-ag-np-badge="1"]');
    if (badgeEl) badgeEl.textContent = isApi ? 'Gemini' : (en ? 'Local' : '本地');
    const txtEl = el.querySelector?.('[data-ag-np-text="1"]');
    if (txtEl) {
      txtEl.textContent = suggestion;
      txtEl.setAttribute?.('title', suggestion);
    }
    const fillEl = el.querySelector?.('[data-ag-np-fill="1"]');
    if (fillEl) fillEl.textContent = en ? 'Tab Fill' : 'Tab 填入';

    el.removeAttribute?.('hidden');
    if (el.style) el.style.display = 'flex';

    npState.visible = true;
    npState.box = box;
    npState.cid = cid;
    npState.turnSig = turnSig;
    npState.suggestion = suggestion;
    npState.source = source || 'local';
    return el;
  }

  function resolvePrimaryNpBoxAndCid() {
    const boxes = getAllInputBoxes();
    if (!boxes || boxes.length === 0) return { box: null, cid: '' };
    const total = boxes.length;
    const active = typeof document !== 'undefined' ? document.activeElement : null;
    for (let i = 0; i < total; i++) {
      if (active && boxes[i] && boxes[i].contains && (boxes[i] === active || boxes[i].contains(active))) {
        const cid = resolveBoxCascadeId(boxes[i], total) || extractFocusedOrPrimaryCascadeId();
        return { box: boxes[i], cid };
      }
    }
    const box = boxes[0];
    const cid = resolveBoxCascadeId(box, total) || extractFocusedOrPrimaryCascadeId();
    return { box, cid };
  }

  async function evaluateNextPromptNow() {
    const { box, cid } = resolvePrimaryNpBoxAndCid();
    const gate = checkNpSafetyGates(box, cid);
    if (!gate.ok) {
      hideNpGhost(false);
      return;
    }
    const turnSig = computeConversationTurnSig(box, cid);
    if (npDismissedByCid.get(cid) === turnSig) {
      hideNpGhost(false);
      return;
    }
    const evalKey = `${cid}|${turnSig}|${isUiEnglish() ? 'en' : 'zh-CN'}`;
    if (npState.visible && npState.cid === cid && npState.turnSig === turnSig && npState.suggestion) {
      return;
    }
    if (npState.inFlightKey === evalKey || typeof window.__agPredictNextPrompt !== 'function') {
      return;
    }
    npState.inFlightKey = evalKey;
    const seq = ++npState.reqSeq;
    try {
      const res = await window.__agPredictNextPrompt(
        JSON.stringify({
          cascadeId: cid,
          turnSig,
          lang: isUiEnglish() ? 'en' : 'zh-CN'
        })
      );
      if (npState.inFlightKey === evalKey) npState.inFlightKey = '';
      if (seq !== npState.reqSeq) return;
      if (!res || !res.ok || !res.suggestion) {
        hideNpGhost(false);
        return;
      }
      const { box: curBox, cid: curCid } = resolvePrimaryNpBoxAndCid();
      if (curCid !== cid || !checkNpSafetyGates(curBox, curCid).ok) {
        hideNpGhost(false);
        return;
      }
      const curTurnSig = computeConversationTurnSig(curBox, curCid);
      if (npDismissedByCid.get(curCid) === curTurnSig) {
        hideNpGhost(false);
        return;
      }
      npState.lastEvalKey = evalKey;
      renderNpGhostBar(curBox, curCid, curTurnSig, String(res.suggestion), String(res.source || 'local'));
    } catch {
      if (npState.inFlightKey === evalKey) npState.inFlightKey = '';
    }
  }

  function agNpScheduleEvaluate(delayMs = 360) {
    if (npState.evalTimer) {
      clearTimeout(npState.evalTimer);
      npState.evalTimer = null;
    }
    if (!readNextPromptEnabled()) {
      hideNpGhost(false);
      return;
    }
    npState.evalTimer = setTimeout(() => {
      npState.evalTimer = null;
      void evaluateNextPromptNow();
    }, Math.max(0, Number(delayMs) || 0));
  }

  function onNpKeyDown(ev) {
    if (!npState.visible || !npState.box || !npState.suggestion) return;
    if (ev.key === 'Escape') {
      hideNpGhost(true);
      return;
    }
    if (ev.key !== 'Tab' || ev.altKey || ev.ctrlKey || ev.metaKey || ev.shiftKey || ev.isComposing || npState.isComposing) {
      return;
    }
    const target = ev.target;
    const active = document.activeElement;
    const inBox =
      (target && (npState.box === target || (npState.box.contains && npState.box.contains(target)))) ||
      (active && (npState.box === active || (npState.box.contains && npState.box.contains(active))));
    if (!inBox) return;
    const gate = checkNpSafetyGates(npState.box, npState.cid);
    if (!gate.ok) {
      hideNpGhost(false);
      return;
    }
    ev.preventDefault?.();
    ev.stopPropagation?.();
    insertPredictionIntoBox(npState.box, npState.suggestion);
    hideNpGhost(true);
  }

  function onNpInputOrFocus(ev) {
    if (ev && ev.type === 'compositionstart') {
      npState.isComposing = true;
      hideNpGhost(false);
      return;
    }
    if (ev && ev.type === 'compositionend') {
      npState.isComposing = false;
      agNpScheduleEvaluate(250);
      return;
    }
    const { box, cid } = resolvePrimaryNpBoxAndCid();
    if (box && readBoxDraftText(box) !== '') {
      hideNpGhost(false);
      return;
    }
    if (cid && cid !== npState.cid && npState.visible) {
      hideNpGhost(false);
    }
    agNpScheduleEvaluate(320);
  }

  window.__ag_set_next_prompt_enabled = (enabled, persist = true) => {
    const nextBool = Boolean(enabled);
    npRuntimeEnabled = nextBool;
    if (persist && typeof window.__agSetNextPromptPref === 'function') {
      window.__agSetNextPromptPref(nextBool ? 'on' : 'off');
    }
    if (!nextBool) {
      hideNpGhost(false);
    } else {
      agNpScheduleEvaluate(150);
    }
  };

  window.__ag_next_prompt_test = {
    checkNpSafetyGates,
    readBoxDraftText,
    renderNpGhostBar,
    insertPredictionIntoBox,
    hideNpGhost,
    readNextPromptEnabled,
    evaluateNextPromptNow,
    npState,
    npDismissedByCid
  };

  if (!IS_SWARM_PLUGIN_FRAME && typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
    document.addEventListener('keydown', onNpKeyDown, true);
    document.addEventListener('input', onNpInputOrFocus, true);
    document.addEventListener('focusin', onNpInputOrFocus, true);
    document.addEventListener('compositionstart', onNpInputOrFocus, true);
    document.addEventListener('compositionend', onNpInputOrFocus, true);
    const npPollTimer = setInterval(() => {
      if (document.hidden) return;
      const { box, cid } = resolvePrimaryNpBoxAndCid();
      if (!box || !cid) return;
      if (npState.visible && (!checkNpSafetyGates(box, cid).ok || cid !== npState.cid)) {
        hideNpGhost(false);
      } else if (!npState.visible && readNextPromptEnabled() && checkNpSafetyGates(box, cid).ok) {
        const turnSig = computeConversationTurnSig(box, cid);
        if (npDismissedByCid.get(cid) !== turnSig) {
          void evaluateNextPromptNow();
        }
      }
    }, 2200);
    window.__ag_cleanup_fns.push(() => {
      try {
        clearInterval(npPollTimer);
        if (npState.evalTimer) clearTimeout(npState.evalTimer);
        document.removeEventListener('keydown', onNpKeyDown, true);
        document.removeEventListener('input', onNpInputOrFocus, true);
        document.removeEventListener('focusin', onNpInputOrFocus, true);
        document.removeEventListener('compositionstart', onNpInputOrFocus, true);
        document.removeEventListener('compositionend', onNpInputOrFocus, true);
      } catch {}
    });
  }"""
    js = must_replace(js, old_np_hook_tail, new_np_hook_tail, "np-controller-and-hook")

    old_pill_tt_head = """  function showMetricsTooltipForPill(pill) {
    if (!pill || !pill.isConnected) return;"""
    new_pill_tt_head = """  function isContextRingEnhanced() {
    try {
      if (typeof document !== 'undefined' && document.documentElement && typeof document.documentElement.getAttribute === 'function') {
        const attr = document.documentElement.getAttribute('data-ag-ctx-ring-enhance');
        if (attr === '0') return false;
        if (attr === '1') return true;
      }
      if (typeof window !== 'undefined' && typeof window.__agReadAddonPrefs === 'function') {
        return window.__agReadAddonPrefs().contextRingEnhance !== false;
      }
    } catch (e) {}
    return true;
  }

  function showMetricsTooltipForPill(pill) {
    if (!pill || !pill.isConnected) return;
    if (isContextRingEnhanced()) {
      try {
        const existingTt = typeof document !== 'undefined' && typeof document.getElementById === 'function' ? document.getElementById('ag-live-metrics-tooltip') : null;
        if (existingTt && existingTt.getAttribute && existingTt.getAttribute('data-visible') === '1') {
          existingTt.setAttribute('data-visible', '0');
        }
        if (typeof window !== 'undefined') window.__ag_active_tooltip_pill = null;
      } catch (e) {}
      return;
    }"""
    js = must_replace(js, old_pill_tt_head, new_pill_tt_head, "pill-tooltip-suppress-when-ring-enhanced")

    # 11. 融合 V10 汉化引擎核心：USER_I18N_OVERRIDE + EXEMPT_LOWER_SET + V9 434 动态正则桶 + 多行归一化 + isExemptSubtree
    old_dict_build = """  const RE_CURLY_APOS = /[\\u2018\\u2019]/g;
  const DICT_APOS = new Map();
  const DICT_CI = new Map();
  for (const k in DICT) {
    const v = DICT[k];
    if (typeof v !== 'string') continue;
    const kNorm = k.indexOf('\\u2019') !== -1 || k.indexOf('\\u2018') !== -1 ? k.replace(RE_CURLY_APOS, "'") : k;
    if (kNorm !== k && !(kNorm in DICT) && !DICT_APOS.has(kNorm)) {
      DICT_APOS.set(kNorm, v);
    }
    const lk = kNorm.toLowerCase();
    if (!DICT_CI.has(lk)) DICT_CI.set(lk, v);
  }"""

    exempt_lower_list = sorted(STRICT_EXEMPT_LOWER)
    exempt_lower_js = json.dumps(exempt_lower_list, ensure_ascii=False)
    new_dict_build = f"""  const EXEMPT_LOWER_SET = new Set({exempt_lower_js});
  const RE_CURLY_APOS = /[\\u2018\\u2019]/g;
  const DICT_APOS = new Map();
  const DICT_CI = new Map();
  for (const k in DICT) {{
    const v = DICT[k];
    if (typeof v !== 'string') continue;
    const kNorm = k.indexOf('\\u2019') !== -1 || k.indexOf('\\u2018') !== -1 ? k.replace(RE_CURLY_APOS, "'") : k;
    const lk = kNorm.toLowerCase();
    if (EXEMPT_LOWER_SET.has(lk)) {{
      delete DICT[k];
      continue;
    }}
    if (kNorm !== k && !(kNorm in DICT) && !DICT_APOS.has(kNorm)) {{
      DICT_APOS.set(kNorm, v);
    }}
    if (!DICT_CI.has(lk)) DICT_CI.set(lk, v);
  }}

  // 用户额外覆盖词条（来自 ~/.gemini/antigravity/patch_user/i18n.override.json，支持热重载且优先级高于 DICT）
  let USER_OVERRIDE_EXACT = new Map();
  let USER_OVERRIDE_APOS = new Map();
  let USER_OVERRIDE_CI = new Map();
  let USER_EXEMPT_REGEXES = [];
  let USER_EXEMPT_POPUPS = new Set();
  function rebuildUserI18nOverride(rawObj) {{
    USER_OVERRIDE_EXACT = new Map();
    USER_OVERRIDE_APOS = new Map();
    USER_OVERRIDE_CI = new Map();
    USER_EXEMPT_REGEXES = [];
    USER_EXEMPT_POPUPS = new Set();
    const keys = [];
    if (rawObj && typeof rawObj === 'object') {{
      if (Array.isArray(rawObj._exemptRegexes)) {{
        for (const pat of rawObj._exemptRegexes) {{
          if (typeof pat !== 'string' || !pat) continue;
          try {{
            USER_EXEMPT_REGEXES.push(new RegExp(pat, 'i'));
          }} catch (e) {{}}
        }}
      }}
      if (Array.isArray(rawObj._exemptPopups)) {{
        for (const p of rawObj._exemptPopups) {{
          if (typeof p === 'string' && p.trim()) {{
            USER_EXEMPT_POPUPS.add(p.trim().toLowerCase());
          }}
        }}
      }}
      for (const k of Object.keys(rawObj)) {{
        const v = rawObj[k];
        if (!k || k.startsWith('_') || typeof v !== 'string') continue;
        const kNorm = k.indexOf('\\u2019') !== -1 || k.indexOf('\\u2018') !== -1 ? k.replace(RE_CURLY_APOS, "'") : k;
        const lk = kNorm.toLowerCase();
        if (EXEMPT_LOWER_SET.has(lk)) continue;
        USER_OVERRIDE_EXACT.set(k, v);
        if (kNorm !== k && !USER_OVERRIDE_APOS.has(kNorm)) USER_OVERRIDE_APOS.set(kNorm, v);
        if (!USER_OVERRIDE_CI.has(lk)) USER_OVERRIDE_CI.set(lk, v);
        keys.push(k);
      }}
    }}
    boot.i18nOverrideKeys = keys;
  }}
  rebuildUserI18nOverride(rawUserOverrideInit);

  // V10 融合：编译 V9 的 434 条首字符分桶安全动态正则模板
  const RAW_V9_DYNAMIC_PATTERNS = Array.isArray(boot.dynamicPatterns) ? boot.dynamicPatterns : [];
  const V9_DIGIT_REGEXES = [];
  const V9_REGEX_BUCKETS = Object.create(null);
  const V9_FALLBACK_REGEXES = [];
  for (let i = 0; i < RAW_V9_DYNAMIC_PATTERNS.length; i++) {{
    const item = RAW_V9_DYNAMIC_PATTERNS[i];
    if (!Array.isArray(item) || item.length < 2) continue;
    const pat = item[0];
    const rep = item[1];
    let compiledRe = null;
    try {{
      compiledRe = new RegExp(pat);
    }} catch (e) {{
      continue;
    }}
    const entry = [compiledRe, rep];
    if (pat.startsWith('^([0-9]') || pat.startsWith('^\\\\d')) {{
      V9_DIGIT_REGEXES.push(entry);
    }} else if (pat.length >= 2 && pat[0] === '^') {{
      const ch = pat[1];
      if (ch === '\\\\' && pat.length >= 3 && '+()[]?.$'.includes(pat[2])) {{
        const bKey = pat[2];
        if (!V9_REGEX_BUCKETS[bKey]) V9_REGEX_BUCKETS[bKey] = [];
        V9_REGEX_BUCKETS[bKey].push(entry);
      }} else if (/[A-Za-z0-9 @'"#%<>:,;-]/.test(ch)) {{
        if (!V9_REGEX_BUCKETS[ch]) V9_REGEX_BUCKETS[ch] = [];
        V9_REGEX_BUCKETS[ch].push(entry);
      }} else {{
        V9_FALLBACK_REGEXES.push(entry);
      }}
    }} else {{
      V9_FALLBACK_REGEXES.push(entry);
    }}
  }}
  function applyV9RegexBucket(trimmed, bucket) {{
    if (!bucket) return null;
    for (let i = 0; i < bucket.length; i++) {{
      const pair = bucket[i];
      if (pair[0].test(trimmed)) {{
        return trimmed.replace(pair[0], pair[1]);
      }}
    }}
    return null;
  }}"""
    js = must_replace(js, old_dict_build, new_dict_build, "dict-build-and-v9-buckets")

    # 12. dictLookupCore + dictLookup 增加 EXEMPT_LOWER_SET 兜底、USER_OVERRIDE_* 优先查询 & 多行空白归一化
    old_dict_lookup = """  function dictLookupCore(s) {
    const exact = DICT[s];"""
    new_dict_lookup = """  function isExemptKey(s) {
    if (!s) return false;
    const sNorm = (s.indexOf('\\u2019') !== -1 || s.indexOf('\\u2018') !== -1 ? s.replace(RE_CURLY_APOS, "'") : s).trim();
    const low = sNorm.toLowerCase();
    if (EXEMPT_LOWER_SET.has(low)) return true;
    const bare = low.replace(/[.:…]+$/, '').trim();
    return bare ? EXEMPT_LOWER_SET.has(bare) : false;
  }

  function userOverrideLookupCore(s) {
    if (USER_OVERRIDE_EXACT.size === 0 || !s) return undefined;
    const ovExact = USER_OVERRIDE_EXACT.get(s);
    if (typeof ovExact === 'string') return ovExact;
    const sNorm = s.indexOf('\\u2019') !== -1 || s.indexOf('\\u2018') !== -1 ? s.replace(RE_CURLY_APOS, "'") : s;
    if (sNorm !== s) {
      const ovNorm = USER_OVERRIDE_EXACT.get(sNorm);
      if (typeof ovNorm === 'string') return ovNorm;
    }
    const ovApos = USER_OVERRIDE_APOS.get(sNorm);
    if (typeof ovApos === 'string') return ovApos;
    const c0 = sNorm.charCodeAt(0);
    if (c0 >= 65 && c0 <= 90) {
      return USER_OVERRIDE_CI.get(sNorm.toLowerCase());
    }
    return undefined;
  }

  function dictLookupCore(s) {
    if (isExemptKey(s)) return undefined;
    const ovHit = userOverrideLookupCore(s);
    if (typeof ovHit === 'string') return ovHit;
    const exact = DICT[s];"""
    js = must_replace(js, old_dict_lookup, new_dict_lookup, "dictLookupCore-exempt")

    old_dict_lookup_tail = """    if (s.length > 2 && s.endsWith(':')) {
      const bareColonHit = dictLookupCore(s.slice(0, -1));
      if (typeof bareColonHit === 'string') {
        return bareColonHit.endsWith('：') || bareColonHit.endsWith(':') ? bareColonHit : bareColonHit + '：';
      }
    }
    return undefined;
  }"""

    new_dict_lookup_tail = """    if (s.length > 2 && s.endsWith(':')) {
      const bareColonHit = dictLookupCore(s.slice(0, -1));
      if (typeof bareColonHit === 'string') {
        return bareColonHit.endsWith('：') || bareColonHit.endsWith(':') ? bareColonHit : bareColonHit + '：';
      }
    }
    if (s.indexOf('\\n') !== -1 || s.indexOf('  ') !== -1) {
      const wsNorm = s.replace(/\\s+/g, ' ');
      if (wsNorm !== s) {
        const wsHit = dictLookupCore(wsNorm);
        if (typeof wsHit === 'string') return wsHit;
      }
    }
    return undefined;
  }"""
    js = must_replace(js, old_dict_lookup_tail, new_dict_lookup_tail, "dictLookup-multiline-ws")

    # 13. 保留配额/限额动态正则，仅移除模型名称与思考档位正则常量
    js = must_replace(
        js,
        "    const RE_ORCHESTRATOR_MODEL = /^Orchestrator\\s*\\(([^)]+)\\)$/i;\n",
        "",
        "remove-RE_ORCHESTRATOR_MODEL-const",
    )
    js = must_replace(
        js,
        """    const RE_MODEL_EFFORT_LABEL =
      /^(Gemini\\b[\\w .+-]*?|Claude\\b[\\w .+-]*?|GPT\\b[\\w .+-]*?)\\s+(?:\\((Extra\\s+High|Minimal|Low|Medium|High|Extra|XHigh|Max)\\)|(Extra\\s+High|Minimal|Low|Medium|High|Extra|XHigh|Max))$/i;\n""",
        "",
        "remove-RE_MODEL_EFFORT_LABEL-const",
    )

    # 14. 接入 isExemptSubtree 到 isExcludedElement & canTranslateElementAttrs & walkerFilter & computeTextTranslation
    old_is_excluded = """    function isExcludedElement(el, batchSafeSet) {
      if (!el || el.nodeType !== 1) return true;
      if (immutableTextExclCache.get(el) === true) return true;
      if (batchSafeSet && batchSafeSet.has(el)) return false;
      if (el.closest(TEXT_IMMUTABLE_EXCLUDE_SELECTOR)) {
        if (el.isConnected) immutableTextExclCache.set(el, true);
        return true;
      }
      if (DYNAMIC_TEXT_EXCLUDE_SELECTOR && el.closest(DYNAMIC_TEXT_EXCLUDE_SELECTOR)) {
        return true;
      }
      if (batchSafeSet) batchSafeSet.add(el);
      return false;
    }"""

    new_is_excluded = """    const EXEMPT_POPUP_SELECTOR =
      '[role="menu"], [role="dialog"], [role="listbox"], [data-radix-popper-content-wrapper], [data-floating-ui-portal], [data-slot$="-content"], [data-base-ui-portal] > *, [data-hover-card-popup]';

    function isExemptSubtree(el) {
      if (USER_EXEMPT_POPUPS.size === 0 || !el || typeof el.closest !== 'function') return false;
      if (el.closest('[data-testid="model-quota-plan-footer"]') || el.closest('[data-testid="context-usage-panel"]')) {
        return false;
      }
      if (USER_EXEMPT_POPUPS.has('quota') && el.closest('[data-testid="model-quota-panel"]')) {
        return true;
      }
      const popup = el.closest(EXEMPT_POPUP_SELECTOR);
      if (!popup) return false;
      const txt = popup.textContent || '';
      if (
        USER_EXEMPT_POPUPS.has('addcontext') &&
        (txt.includes('Add Context') || txt.includes('添加上下文')) &&
        (txt.includes('Files') || txt.includes('Folders') || txt.includes('Mentions') || txt.includes('文件') || txt.includes('目录'))
      ) {
        return true;
      }
      if (
        USER_EXEMPT_POPUPS.has('quota') &&
        (txt.includes('Weekly limit') || txt.includes('5h limit') || txt.includes('每周限额') || txt.includes('5 小时限额')) &&
        !txt.includes('Appearance') &&
        !txt.includes('外观')
      ) {
        return true;
      }
      return false;
    }

    function isToastMarkdownRoot(el) {
      return !!(
        el &&
        el.nodeType === 1 &&
        el.matches &&
        el.matches('[data-markdown-root]') &&
        typeof el.closest === 'function' &&
        el.closest('[data-testid="toast-notification"]')
      );
    }

    function isExcludedElement(el, batchSafeSet) {
      if (!el || el.nodeType !== 1) return true;
      if (immutableTextExclCache.get(el) === true) return true;
      if (isExemptSubtree(el)) return true;
      if (batchSafeSet && batchSafeSet.has(el)) return false;
      if (typeof el.closest === 'function') {
        const immHit = el.closest(TEXT_IMMUTABLE_EXCLUDE_SELECTOR);
        if (immHit) {
          if (
            isToastMarkdownRoot(immHit) &&
            !(immHit.parentElement && immHit.parentElement.closest(TEXT_IMMUTABLE_EXCLUDE_SELECTOR))
          ) {
            // Toast 通知（isMarkdown: true）使用 [data-markdown-root] 包裹标题与正文，放行其文本汉化（仍保留内层 code/pre/style 排除）
          } else {
            if (el.isConnected) immutableTextExclCache.set(el, true);
            return true;
          }
        }
      }
      if (DYNAMIC_TEXT_EXCLUDE_SELECTOR && typeof el.closest === 'function' && el.closest(DYNAMIC_TEXT_EXCLUDE_SELECTOR)) {
        return true;
      }
      if (batchSafeSet) batchSafeSet.add(el);
      return false;
    }"""
    js = must_replace(js, old_is_excluded, new_is_excluded, "isExemptSubtree-and-isExcludedElement")

    old_can_attr = """    function canTranslateElementAttrs(el, batchSafeSet) {
      if (!el || el.nodeType !== 1) return false;
      if (isMarkdownChromeAttrTarget(el)) return true;
      if (isFormAttrTarget(el)) {
        if (immutableContainerExclCache.get(el) === true) return false;
        if (el.closest(CONTAINER_IMMUTABLE_EXCLUDE_SELECTOR)) {
          if (el.isConnected) immutableContainerExclCache.set(el, true);
          return false;
        }
        return FORM_ATTR_EXCLUDE_SELECTOR ? !el.closest(FORM_ATTR_EXCLUDE_SELECTOR) : true;
      }
      return !isExcludedElement(el, batchSafeSet);
    }"""

    new_can_attr = """    function canTranslateElementAttrs(el, batchSafeSet) {
      if (!el || el.nodeType !== 1) return false;
      if (isExemptSubtree(el)) return false;
      if (isMarkdownChromeAttrTarget(el)) return true;
      if (isFormAttrTarget(el)) {
        if (immutableContainerExclCache.get(el) === true) return false;
        if (typeof el.closest === 'function' && el.closest(CONTAINER_IMMUTABLE_EXCLUDE_SELECTOR)) {
          if (el.isConnected) immutableContainerExclCache.set(el, true);
          return false;
        }
        return FORM_ATTR_EXCLUDE_SELECTOR && typeof el.closest === 'function' ? !el.closest(FORM_ATTR_EXCLUDE_SELECTOR) : true;
      }
      return !isExcludedElement(el, batchSafeSet);
    }"""
    js = must_replace(js, old_can_attr, new_can_attr, "canTranslateElementAttrs")

    # 15. computeTextTranslation 入口加入 isExemptSubtree + 相对时间优先 + V9 434 正则桶 + 清除绕过配额/模型名正则
    old_compute_head = """    function computeTextTranslation(raw, contextEl, textNode = null) {
      if (!raw) return null;
      const trimmed = raw.trim();
      if (!trimmed) return null;
      if (isUserEntityBreadcrumbText(contextEl)) return null;

      // 1. 无原型静态词典 O(1) 精确匹配（附句尾句号自动回退；函数式 replace 防止 $&/$1 二次展开）
      let replacement = dictLookup(trimmed);
      if (typeof replacement !== 'string' && trimmed.endsWith('.')) {
        const withoutDot = dictLookup(trimmed.slice(0, -1));
        if (typeof withoutDot === 'string') {
          replacement = withoutDot.endsWith('。') ? withoutDot : withoutDot + '。';
        }
      }
      if (typeof replacement === 'string') {
        if (RE_HAS_CJK.test(replacement) && RE_PURE_ALPHA.test(raw)) {
          return replacement;
        }
        return raw.replace(trimmed, () => replacement);
      }

      // 2. 快速短路：不含任何英文字母直接跳过动态正则
      if (!RE_HAS_ALPHA.test(trimmed)) return null;"""

    new_compute_head = """    function computeTextTranslation(raw, contextEl, textNode = null, skipExemptCheck = false) {
      if (!raw) return null;
      if (!skipExemptCheck && contextEl && isExemptSubtree(contextEl)) return null;
      const trimmed = raw.trim();
      if (!trimmed) return null;
      if (isUserEntityBreadcrumbText(contextEl)) return null;

      if (contextEl && typeof contextEl.closest === 'function' && contextEl.closest('[data-testid="context-usage-panel"]')) {
        if (trimmed === 'Conversation') return raw.replace(trimmed, () => '对话内容');
        if (trimmed === 'Free') return raw.replace(trimmed, () => '剩余可用');
        if (trimmed === '% used') return raw.replace(trimmed, () => '% 已用');
        if (trimmed === 'of') return raw.replace(trimmed, () => '/');
        if (trimmed === 'tokens') return raw.replace(trimmed, () => 'Token');
      }
      if (trimmed === 'Key' && contextEl && typeof contextEl.closest === 'function' && contextEl.closest('[data-testid="credential-modal"]')) {
        return raw.replace(trimmed, () => '变量名');
      }
      if (contextEl && typeof contextEl.closest === 'function' && contextEl.closest('[data-testid="toast-notification"]')) {
        if (trimmed === 'View archived in the sidebar (') return raw.replace(trimmed, () => '在侧边栏查看已归档内容（');
        if (trimmed === 'Customize Sidebar).') return raw.replace(trimmed, () => '自定义侧边栏）。');
        if (trimmed === 'menu).') return raw.replace(trimmed, () => '菜单）。');
      }

      // 1. 无原型静态词典 O(1) 精确/归一化匹配（附句尾句号自动回退；函数式 replace 防止 $&/$1 二次展开）
      let replacement = dictLookup(trimmed);
      if (typeof replacement !== 'string' && trimmed.endsWith('.')) {
        const withoutDot = dictLookup(trimmed.slice(0, -1));
        if (typeof withoutDot === 'string') {
          replacement = withoutDot.endsWith('。') ? withoutDot : withoutDot + '。';
        }
      }
      if (typeof replacement === 'string') {
        if (RE_HAS_CJK.test(replacement) && RE_PURE_ALPHA.test(raw)) {
          return replacement;
        }
        return raw.replace(trimmed, () => replacement);
      }

      // 2. 快速短路：不含任何英文字母或属全局豁免词直接跳过动态正则
      if (!RE_HAS_ALPHA.test(trimmed) || isExemptKey(trimmed)) return null;
      if (USER_EXEMPT_REGEXES.length > 0) {
        for (let i = 0; i < USER_EXEMPT_REGEXES.length; i++) {
          if (USER_EXEMPT_REGEXES[i].test(trimmed)) return null;
        }
      }

      // 2.8 V10 融合：执行 V9 434 条首字符分桶安全动态正则引擎（保留 V9 原版动态时间如 5m 前）
      if (trimmed.length <= 260 && !RE_HAS_CJK.test(trimmed)) {
        const v9First = trimmed[0];
        let v9Hit = null;
        if (v9First >= '0' && v9First <= '9') {
          v9Hit = applyV9RegexBucket(trimmed, V9_DIGIT_REGEXES);
        }
        if (v9Hit === null && V9_REGEX_BUCKETS[v9First]) {
          v9Hit = applyV9RegexBucket(trimmed, V9_REGEX_BUCKETS[v9First]);
        }
        if (v9Hit === null) {
          v9Hit = applyV9RegexBucket(trimmed, V9_FALLBACK_REGEXES);
        }
        if (v9Hit !== null && v9Hit !== trimmed) {
          return raw.replace(trimmed, () => v9Hit);
        }
      }"""
    js = must_replace(js, old_compute_head, new_compute_head, "computeTextTranslation-head")

    # 清除 computeTextTranslation 内部遗留的非配额绕过规则调用点（保留配额/限额/重置倒计时匹配）
    js = must_replace(
        js,
        """        const mRel = trimmed.match(RE_REL_TIME);
        if (mRel) {
          const unit = REL_UNIT_MAP[mRel[2].toLowerCase()] || mRel[2];
          return raw.replace(trimmed, () => mRel[1] + ' ' + unit + '前');
        }
""",
        "",
        "remove-rel-time-match",
    )
    js = must_replace(
        js,
        """        const mUpd = trimmed.match(RE_UPDATED_AT);
        if (mUpd) {
          return raw.replace(trimmed, () => formatUpdatedAtZh(mUpd[1], mUpd[2]));
        }
""",
        "",
        "remove-updated-at-match",
    )
    js = must_replace(
        js,
        """        if (RE_ORCHESTRATOR_MODEL.test(trimmed)) {
          return raw.replace(RE_ORCHESTRATOR_MODEL, '编排器 ($1)');
        }
""",
        "",
        "remove-orchestrator-model-match",
    )
    js = must_replace(
        js,
        """        const mModEff = trimmed.match(RE_MODEL_EFFORT_LABEL);
        if (mModEff) {
          if (mModEff[2]) {
            const effZh = EFFORT_MAP[mModEff[2].replace(/\\s+/g, ' ').toLowerCase()] || mModEff[2];
            return raw.replace(trimmed, () => mModEff[1].trim() + ' (' + effZh + ')');
          }
          if (
            mModEff[3] &&
            (!contextEl ||
              (contextEl.closest &&
                contextEl.closest(
                  '[data-testid*="model-selector"], [data-testid*="orchestrator"], [role="menu"], [role="listbox"], [role="option"], [role="menuitem"], [role="menuitemradio"], [role="dialog"], button'
                )))
          ) {
            const effZh = EFFORT_MAP[mModEff[3].replace(/\\s+/g, ' ').toLowerCase()] || mModEff[3];
            return raw.replace(trimmed, () => mModEff[1].trim() + ' · ' + effZh);
          }
        }
""",
        "",
        "remove-model-effort-match",
    )

    # resolveAttrTranslation 中 RE_ARIA_MODEL 保持模型名原样（不用 RE_EFFORT_SUFFIX 篡改）
    old_aria_model_effort = """        const directModelZh = dictLookup(mName) || computeTextTranslation(mName, el);
        if (directModelZh) {
          mName = directModelZh;
        } else {
          const mEff = mName.match(RE_EFFORT_SUFFIX);
          if (mEff) {
            const effRaw = mEff[2] || mEff[3];
            const effZh = EFFORT_MAP[effRaw.replace(/\\s+/g, ' ').toLowerCase()] || effRaw;
            const baseRaw = mEff[1].trim();
            const baseZh = dictLookup(baseRaw) || computeTextTranslation(baseRaw, el) || baseRaw;
            const ctxTail = mEff[4] ? ' · ' + mEff[4].trim() : '';
            mName = baseZh + (mEff[2] ? ' (' + effZh + ')' : ' · ' + effZh) + ctxTail;
          }
        }"""

    new_aria_model_effort = """        if (!isExemptKey(mName)) {
          const directModelZh = dictLookup(mName) || computeTextTranslation(mName, el);
          if (directModelZh) {
            mName = directModelZh;
          }
        }"""
    js = must_replace(js, old_aria_model_effort, new_aria_model_effort, "aria-model-preserve-name")

    # walkerFilter.acceptNode 增加 isExemptSubtree 守卫 + scanAndTranslate 避免重复检查
    old_walker_accept = """      acceptNode(node) {
        if (node.nodeType === 1) {
          if (node.matches && node.matches(EXCLUDE_SELECTOR)) {"""
    new_walker_accept = """      acceptNode(node) {
        if (node.nodeType === 3) {
          if (node.parentElement && isExemptSubtree(node.parentElement)) {
            return NodeFilter.FILTER_REJECT;
          }
          return NodeFilter.FILTER_ACCEPT;
        }
        if (node.nodeType === 1) {
          if (isExemptSubtree(node)) {
            if (node.querySelector && (node.querySelector('[data-testid="model-quota-plan-footer"]') || node.querySelector('[data-testid="context-usage-panel"]'))) {
              return NodeFilter.FILTER_SKIP;
            }
            return NodeFilter.FILTER_REJECT;
          }
          if (node.matches && node.matches(EXCLUDE_SELECTOR)) {
            if (isToastMarkdownRoot(node) && !isExcludedElement(node)) {
              if (
                node.hasAttribute &&
                (node.hasAttribute('title') || node.hasAttribute('aria-label') || node.hasAttribute('placeholder'))
              ) {
                translateElementAttrs(node);
              }
              return NodeFilter.FILTER_SKIP;
            }"""
    js = must_replace(js, old_walker_accept, new_walker_accept, "walkerFilter-isExemptSubtree")

    old_scan_excl = """      if (isExcludedElement(root)) {
        if (root.closest && root.closest('[data-markdown-root]')) {"""
    new_scan_excl = """      if (isExcludedElement(root)) {
        if (root.querySelector) {
          const quotaFooter = root.querySelector('[data-testid="model-quota-plan-footer"]');
          if (quotaFooter) {
            scanAndTranslate(quotaFooter);
          }
          const ctxPanel = root.querySelector('[data-testid="context-usage-panel"]');
          if (ctxPanel) {
            scanAndTranslate(ctxPanel);
          }
        }
        if (root.closest && root.closest('[data-markdown-root]')) {"""
    js = must_replace(js, old_scan_excl, new_scan_excl, "scanAndTranslate-quota-footer")

    old_observer_child = """        } else if (m.type === 'childList' && m.addedNodes.length > 0) {
          if (m.target && m.target.nodeType === 1 && isExcludedElement(m.target, batchSafeSet)) {
            if (
              m.target.closest &&"""
    new_observer_child = """        } else if (m.type === 'childList' && m.addedNodes.length > 0) {
          if (m.target && m.target.nodeType === 1 && isExcludedElement(m.target, batchSafeSet)) {
            if (isExemptSubtree(m.target)) {
              for (let j = 0; j < m.addedNodes.length; j++) {
                const n = m.addedNodes[j];
                if (n && n.nodeType === 1) {
                  if (n.matches && (n.matches('[data-testid="model-quota-plan-footer"]') || n.matches('[data-testid="context-usage-panel"]'))) {
                    dirtyRoots.add(n);
                  } else if (n.querySelector) {
                    const qf = n.querySelector('[data-testid="model-quota-plan-footer"]');
                    if (qf) dirtyRoots.add(qf);
                    const cp = n.querySelector('[data-testid="context-usage-panel"]');
                    if (cp) dirtyRoots.add(cp);
                  }
                }
              }
            }
            if (
              m.target.closest &&"""
    js = must_replace(js, old_observer_child, new_observer_child, "observer-childList-quota-footer")

    js = must_replace(
        js,
        """    function translateTextNode(node) {
      const currentVal = node.nodeValue;
      if (!currentVal) return;

      const rec = origTextMap.get(node);
      if (rec && rec.lastVal === currentVal && rec.ver === PATCH_VERSION) {
        return;
      }
      const origRaw = rec && rec.lastVal === currentVal ? rec.origRaw : currentVal;

      const nextVal = computeTextTranslation(origRaw, node.parentElement, node);""",
        """    function translateTextNode(node, skipExemptCheck = false) {
      const currentVal = node.nodeValue;
      if (!currentVal) return;

      const rec = origTextMap.get(node);
      if (rec && rec.lastVal === currentVal && rec.ver === PATCH_VERSION) {
        return;
      }
      const origRaw = rec && rec.lastVal === currentVal ? rec.origRaw : currentVal;

      const nextVal = computeTextTranslation(origRaw, node.parentElement, node, skipExemptCheck);""",
        "translateTextNode-skipExempt",
    )
    js = must_replace(
        js,
        """      while (walker.nextNode()) {
        translateTextNode(walker.currentNode);
      }""",
        """      while (walker.nextNode()) {
        translateTextNode(walker.currentNode, true);
      }""",
        "scanAndTranslate-skipExempt",
    )

    # 16. 接入 installNativeContextMenuTranslator 中的实时 USER_OVERRIDE_* 检查与原生右键菜单直调护栏
    js = must_replace(
        js,
        """      function hasUserOverrideKey(s) {
        if (userOverrideExact.size === 0 || !s) return false;
        if (userOverrideExact.has(s)) return true;
        const norm = s.replace(RE_CURLY_APOS, "'");
        if (userOverrideExact.has(norm)) return true;
        const c0 = norm.charCodeAt(0);
        return c0 >= 65 && c0 <= 90 && userOverrideCi.has(norm.toLowerCase());
      }
      function lookupUserOverride(s) {
        if (!hasUserOverrideKey(s)) return null;
        const hit = dictLookup(s);
        return typeof hit === 'string' ? hit : null;
      }""",
        """      function hasUserOverrideKey(s) {
        if (typeof userOverrideLookupCore(s) === 'string') return true;
        if (userOverrideExact.size === 0 || !s) return false;
        if (userOverrideExact.has(s)) return true;
        const norm = s.replace(RE_CURLY_APOS, "'");
        if (userOverrideExact.has(norm)) return true;
        const c0 = norm.charCodeAt(0);
        return c0 >= 65 && c0 <= 90 && userOverrideCi.has(norm.toLowerCase());
      }
      function lookupUserOverride(s) {
        const directOv = userOverrideLookupCore(s);
        if (typeof directOv === 'string') return directOv;
        if (!hasUserOverrideKey(s)) return null;
        const hit = dictLookup(s);
        return typeof hit === 'string' ? hit : null;
      }""",
        "cm-live-user-override",
    )
    js = must_replace(
        js,
        "      const RE_CM_PIN_ENTIRE = /^(Pin Entire|Unpin)\\s+(Project|Workspace|Repository|Repo)$/i;",
        "      const RE_CM_PIN_ENTIRE = /^(Pin Entire|Pin|Unpin)\\s+(Project|Workspace|Repository|Repo)$/i;",
        "cm-pin-entire-regex",
    )
    js = must_replace(
        js,
        """        if (hasUserOverrideKey(trimmed)) {
          const userHit = dictLookup(trimmed);
          if (typeof userHit === 'string') {
            return rawLabel.replace(trimmed, () => userHit);
          }
        }""",
        """        const userHit = lookupUserOverride(trimmed);
        if (typeof userHit === 'string') {
          return rawLabel.replace(trimmed, () => userHit);
        }""",
        "cm-user-override-lookup",
    )
    js = must_replace(
        js,
        """        const mPin = trimmed.match(RE_CM_PIN_ENTIRE);
        if (mPin) {
          const nounZh = CM_ENTITY_NOUN_ZH[mPin[2].toLowerCase()] || mPin[2];
          const verbZh = /^pin/i.test(mPin[1]) ? '置顶整个' : '取消置顶';
          return rawLabel.replace(trimmed, () => verbZh + nounZh);
        }""",
        """        const mPin = trimmed.match(RE_CM_PIN_ENTIRE);
        if (mPin) {
          const nounZh = CM_ENTITY_NOUN_ZH[mPin[2].toLowerCase()] || mPin[2];
          const verbZh = /^pin\\s+entire/i.test(mPin[1]) ? '置顶整个' : /^pin/i.test(mPin[1]) ? '置顶' : '取消置顶';
          return rawLabel.replace(trimmed, () => verbZh + nounZh);
        }""",
        "cm-pin-entire-verb",
    )
    js = must_replace(
        js,
        """      function translateContextMenuItems(items, parentId = '') {
        if (!Array.isArray(items) || items.length === 0) return items;""",
        """      function translateContextMenuItems(items, parentId = '') {
        if (!ENABLED || isUiEnglish()) return items;
        if (!Array.isArray(items) || items.length === 0) return items;""",
        "cm-translate-guard",
    )

    # 17. 修复 CONTEXT_MENU_JS 中的 preload 隔离世界宿主接口调用 (getIdeApi / getNativeApi / isSshRemoteHost)
    js = must_replace(
        js,
        "        window.ide?.isInstalled?.().then((v) => {",
        "        getIdeApi()?.isInstalled?.().then((v) => {",
        "cm-ide-api",
    )
    js = must_replace(
        js,
        """      function openExternalUri(uri) {
        if (!uri) return;
        if (window.electronNative && typeof window.electronNative.openExternal === 'function') {
          return window.electronNative.openExternal(uri);
        }""",
        """      function openExternalUri(uri) {
        if (!uri) return;
        const _natOpen = getNativeApi();
        if (_natOpen && typeof _natOpen.openExternal === 'function') {
          return _natOpen.openExternal(uri);
        }""",
        "cm-open-external",
    )
    js = must_replace(
        js,
        """        const isSsh = Boolean(window.sshRemote && window.sshRemote.kind === 'ssh');
        const items = [
          {
            label: t.copyImage,""",
        """        const isSsh = isSshRemoteHost();
        const items = [
          {
            label: t.copyImage,""",
        "cm-image-is-ssh",
    )
    js = must_replace(
        js,
        """          if (!isSsh && window.electronNative && typeof window.electronNative.revealInFilePicker === 'function') {
            items.push({
              label: t.revealInOs,
              icon: 'folder',
              onSelect: () => window.electronNative.revealInFilePicker(localFile.cleanFileUrl)
            });
          }""",
        """          const _natImg = getNativeApi();
          if (!isSsh && _natImg && typeof _natImg.revealInFilePicker === 'function') {
            items.push({
              label: t.revealInOs,
              icon: 'folder',
              onSelect: () => _natImg.revealInFilePicker(localFile.cleanFileUrl)
            });
          }""",
        "cm-image-reveal",
    )
    js = must_replace(
        js,
        """        const isSsh = Boolean(window.sshRemote && window.sshRemote.kind === 'ssh');
        const canDaemonOpenInBrowser = !isSsh && isBrowserPreviewable && typeof window.__agOpenInBrowser === 'function';""",
        """        const isSsh = isSshRemoteHost();
        const canDaemonOpenInBrowser = !isSsh && isBrowserPreviewable && typeof window.__agOpenInBrowser === 'function';""",
        "cm-file-is-ssh",
    )
    js = must_replace(
        js,
        """        if (!isSsh && window.electronNative && typeof window.electronNative.revealInFilePicker === 'function') {
          items.push({
            label: t.revealInOs,
            icon: 'folder',
            onSelect: () => window.electronNative.revealInFilePicker(file.cleanFileUrl)
          });
        }""",
        """        const _natFile = getNativeApi();
        if (!isSsh && _natFile && typeof _natFile.revealInFilePicker === 'function') {
          items.push({
            label: t.revealInOs,
            icon: 'folder',
            onSelect: () => _natFile.revealInFilePicker(file.cleanFileUrl)
          });
        }""",
        "cm-file-reveal",
    )
    js = must_replace(
        js,
        """        if (file.clickableEl && typeof file.clickableEl.click === 'function') {
          items.push({
            label: isHtml ? t.openPreview : t.openInEditor,
            icon: 'fileOpen',
            onSelect: () => {
              file.clickableEl.click();
            }
          });
        }""",
        """        if (!isSsh && typeof window.__agReadAddonPrefs === 'function' && window.__agReadAddonPrefs().omniViewer !== false) {
          items.push(
            {
              label: isUiEnglish() ? 'Preview in Side Pane' : '在右侧边栏预览',
              icon: 'globe',
              onSelect: () => {
                if (typeof window.__agOpenOmniFile === 'function') window.__agOpenOmniFile(file.fsPath, file.fileName);
              }
            },
            {
              label: isUiEnglish() ? 'Insert as @Mention' : '作为 @引用 填入输入框',
              icon: 'copy',
              onSelect: () => v10DispatchCustomEvent('__ag_v10_insert_mention', file.fsPath)
            }
          );
        }
        if (file.clickableEl && typeof file.clickableEl.click === 'function') {
          items.push({
            label: isHtml ? t.openPreview : t.openInEditor,
            icon: 'fileOpen',
            onSelect: () => {
              file.clickableEl.click();
            }
          });
        }""",
        "cm-file-omni-preview",
    )
    js = must_replace(
        js,
        """          items.push(
            {
              label: t.openInBrowser,
              icon: 'globe',
              onSelect: () => openExternalUri(href)
            },""",
        """          if (typeof window.__agReadAddonPrefs === 'function' && window.__agReadAddonPrefs().omniViewer !== false && /^https?:/i.test(href)) {
            items.push({
              label: isUiEnglish() ? 'Open in Side Pane' : '在右侧边栏打开',
              icon: 'globe',
              onSelect: () => v10DispatchCustomEvent('__ag_v10_open_side_preview', JSON.stringify({ url: href, title: linkText || href }))
            });
          }
          items.push(
            {
              label: t.openInBrowser,
              icon: 'globe',
              onSelect: () => openExternalUri(href)
            },""",
        "cm-link-omni-preview",
    )
    js = must_replace(
        js,
        "          if (window.sshRemote && window.sshRemote.kind === 'ssh') return;",
        "          if (isSshRemoteHost()) return;",
        "cm-editable-is-ssh",
    )
    js = must_replace(
        js,
        "if (composer && !target.closest('button, [role=\"button\"], a, [data-ag-metrics-pill], #ag-live-metrics-pill')) {",
        "if (composer && !target.closest('button, [role=\"button\"], a, [data-ag-metrics-pill], #ag-live-metrics-pill, .ag-cs-crab, .ag-v2-mascot-actor, .ag-v2-mini-pile, [data-ag-no-ctx]')) {",
        "cm-composer-exclude-addons",
    )
    js = must_replace(
        js,
        """        const chatZone = target.closest(CHAT_ZONE_SEL);
        if (!chatZone) return;

        const inDialog = target.closest('[role="dialog"]');
        if (inDialog && !target.closest('[data-markdown-root], .prose, .markdown')) return;

        const linkRaw = target.closest('a[href]');
        const linkEl = linkRaw && /^(https?:|mailto:)/i.test(linkRaw.href || '') ? linkRaw : null;
        const imgTarget = resolveChatImageTarget(target);
        const { text: selectedText } = getSelectionInside(null);

        if (!linkEl && !imgTarget && !selectedText && target.closest('video, audio, canvas, button, [role="button"], summary, select')) {
          return;
        }

        e.preventDefault();
        e.stopImmediatePropagation();""",
        """        const chatZone = target.closest(CHAT_ZONE_SEL);
        if (!chatZone) return;
        if (target.closest('[data-ag-no-ctx], .ag-cs-crab, .ag-v2-mascot-actor, .ces-ag-effort-row, .ces-set, .ag-native-diff-box, .ag-omni-drawer, .ag-mascot-modal-backdrop')) {
          return;
        }

        const inDialog = target.closest('[role="dialog"]');
        if (inDialog && !target.closest('[data-markdown-root], .prose, .markdown')) return;

        const linkRaw = target.closest('a[href]');
        const linkEl = linkRaw && /^(https?:|mailto:)/i.test(linkRaw.href || '') ? linkRaw : null;
        const imgTarget = resolveChatImageTarget(target);
        const { text: selectedText } = getSelectionInside(null);

        if (!linkEl && !imgTarget && !selectedText && target.closest('video, audio, canvas, button, [role="button"], summary, select')) {
          return;
        }

        if (typeof CustomEvent === 'function' && typeof target.dispatchEvent === 'function') {
          const claimEv = new CustomEvent('__ag_v10_ctx_claim', {
            bubbles: true,
            cancelable: true,
            detail: JSON.stringify({ x: e.clientX || 0, y: e.clientY || 0 })
          });
          target.dispatchEvent(claimEv);
          if (claimEv.defaultPrevented) return;
        }

        e.preventDefault();
        e.stopImmediatePropagation();""",
        "cm-addon-ctx-claim",
    )

    # 18. 更新尾部 __AG_PATCH_CTX__（保留 ensureMetricsPill）+ Main World webFrame 执行 user/custom.js + 跨世界事件/IPC 热更新桥
    old_tail = """    syncPreset: syncChuanbanPreset,
    ensureMetricsPill,
    onCleanup(fn) {
      if (typeof fn === 'function') {
        window.__ag_cleanup_fns.push(fn);
      }
    }
  };

  if (MODULES.customJs && boot.customJs && typeof boot.customJs === 'string' && boot.customJs.trim()) {
    try {
      const fn = new Function('ctx', 'boot', boot.customJs);
      fn(window.__AG_PATCH_CTX__, window.__AG_PATCH_CTX__);
    } catch (err) {
      console.error('[Antigravity Patch] Error in user/custom.js:', err);
    }
  }
  if (!IS_SWARM_PLUGIN_FRAME) {
    return window.__ag_resolved_theme_mode || null;
  }
})(__AG_BOOT_PAYLOAD__);"""

    new_tail = """    syncPreset: syncChuanbanPreset,
    ensureMetricsPill,
    onCleanup(fn) {
      if (typeof fn === 'function') {
        window.__ag_cleanup_fns.push(fn);
      }
    }
  };

  const V10_WEBFRAME =
    typeof electron_1 !== 'undefined' && electron_1 && electron_1.webFrame ? electron_1.webFrame : null;

  function runUserCustomJsInMainWorld(jsCode, jsHash) {
    if (IS_SWARM_PLUGIN_FRAME) return;
    if (typeof window !== 'undefined' && window.top !== undefined && window.top !== window) return;
    if (!ENABLED || MODULES.customJs === false) return;
    const codeStr = typeof jsCode === 'string' ? jsCode : '';
    if (!codeStr.trim()) return;
    window.__ag_v10_last_custom_js_hash = jsHash || '';

    const payloadArgs = [
      String(PATCH_VERSION || '__PATCH_BUILD_ID__'),
      Object.assign({}, boot.config || {}, {
        preset: window.__ag_runtime_light_preset || DEFAULT_PRESET,
        darkPreset: window.__ag_runtime_dark_preset || DEFAULT_DARK_PRESET,
        enabled: ENABLED
      }),
      MODULES,
      Array.isArray(boot.installedEditors) ? boot.installedEditors : [],
      codeStr
    ];
    const wrappedScript = `(function(patchVer, ctxConfig, ctxModules, ctxEditors, userCode) {
      try {
        if (Array.isArray(window.__ag_v10_main_cleanup_fns) && window.__ag_v10_main_cleanup_fns.length > 0) {
          var prevMainCleanups = window.__ag_v10_main_cleanup_fns.splice(0, window.__ag_v10_main_cleanup_fns.length);
          for (var i = 0; i < prevMainCleanups.length; i++) {
            try { if (typeof prevMainCleanups[i] === 'function') prevMainCleanups[i](); } catch (e) {}
          }
        }
        window.__ag_v10_main_cleanup_fns = [];
        if (!window.__ag_metrics_by_id || typeof window.__ag_metrics_by_id !== 'object') {
          window.__ag_metrics_by_id = Object.create(null);
        }
        if (!window.__ag_v10_main_bridges_installed) {
          window.__ag_v10_main_bridges_installed = true;
          if (typeof window.__ag_open_token_analytics_tab !== 'function') {
            window.__ag_open_token_analytics_tab = function () {
              try { document.dispatchEvent(new CustomEvent('__ag_v10_open_token_analytics')); } catch (e) {}
            };
          }
          if (typeof window.__ag_render_metrics !== 'function') {
            window.__ag_render_metrics = function (payload) {
              try {
                if (payload && typeof payload === 'object') {
                  document.dispatchEvent(new CustomEvent('__ag_v10_remote_metrics_push', { detail: payload }));
                }
              } catch (e) {}
            };
          }
          document.addEventListener('__ag_v10_metrics_sync', function (ev) {
            var d = ev && ev.detail;
            var p = d && d.payload ? d.payload : d;
            if (p && typeof p === 'object') {
              var cid = String(p.cascadeId || '').trim().toLowerCase();
              if (cid) window.__ag_metrics_by_id[cid] = p;
              if (d && d.primaryLastMetrics !== undefined) {
                window.__ag_last_metrics = d.primaryLastMetrics;
              } else {
                window.__ag_last_metrics = p;
              }
            }
          });
          document.addEventListener('__ag_v10_lang_changed', function () {
            if (typeof window.__ag_rerender_quota_bar_fn === 'function') {
              try { window.__ag_rerender_quota_bar_fn(); } catch (e) {}
            }
          });
          if (!window.__ag_v10_addon_pending) window.__ag_v10_addon_pending = Object.create(null);
          if (typeof window.__ag_v10_addon_seq !== 'number') window.__ag_v10_addon_seq = 0;
          if (!window.__ag_v10_native_res_bound) {
            window.__ag_v10_native_res_bound = true;
            document.addEventListener('__ag_v10_addon_res', function (ev) {
              try {
                var msg = typeof ev.detail === 'string' ? JSON.parse(ev.detail) : ev.detail;
                if (!msg || typeof msg !== 'object') return;
                var entry = window.__ag_v10_addon_pending && window.__ag_v10_addon_pending[msg.id];
                if (!entry) return;
                delete window.__ag_v10_addon_pending[msg.id];
                clearTimeout(entry.timer);
                entry.resolve(msg.ok ? msg.result : { ok: false, error: msg.error || 'addon-ipc-error' });
              } catch (e) {}
            });
          }
        }
        var mainCtx = {
          version: patchVer,
          preset: ctxConfig.preset || 'native',
          darkPreset: ctxConfig.darkPreset || 'onyx',
          config: ctxConfig,
          modules: ctxModules,
          features: ctxModules,
          installedEditors: ctxEditors,
          get metrics() { return window.__ag_last_metrics || null; },
          invokeAddon: function (channel, payload, timeoutMs) {
            return new Promise(function (resolve) {
              var ch = String(channel || '');
              if (ch !== 'v10:inline-diff:read' && ch !== 'v10:omni:rpc' && ch.indexOf('v10:addon:') !== 0) {
                resolve({ ok: false, error: 'invalid-addon-channel' });
                return;
              }
              var id = ++window.__ag_v10_addon_seq;
              var ms = Number(timeoutMs) > 0 ? Number(timeoutMs) : 8000;
              var timer = setTimeout(function () {
                if (window.__ag_v10_addon_pending) delete window.__ag_v10_addon_pending[id];
                resolve({ ok: false, error: 'timeout' });
              }, ms);
              window.__ag_v10_addon_pending[id] = { resolve: resolve, timer: timer };
              try {
                document.dispatchEvent(new CustomEvent('__ag_v10_addon_req', {
                  detail: JSON.stringify({ id: id, channel: ch, payload: payload === undefined ? null : payload })
                }));
              } catch (err) {
                delete window.__ag_v10_addon_pending[id];
                clearTimeout(timer);
                resolve({ ok: false, error: String(err && err.message || err) });
              }
            });
          },
          getAddonPrefs: function () {
            try {
              var raw = localStorage.getItem('ag-patch-addons-v1');
              if (raw) return Object.assign({ mascot: 'crab', mascotLastOn: 'crab', mascotDrag: 'default', nekoAssistant: true, contextObserver: true, contextRingEnhance: true, ambient: 'off', ambientLastOn: 'snow', ambientScope: 'column', effortSlider: true, inlineDiff: true, omniViewer: true }, window.__ag_v10_addon_prefs_cache || {}, JSON.parse(raw));
            } catch (e) {}
            return Object.assign({ mascot: 'crab', mascotLastOn: 'crab', mascotDrag: 'default', nekoAssistant: true, contextObserver: true, contextRingEnhance: true, ambient: 'off', ambientLastOn: 'snow', ambientScope: 'column', effortSlider: true, inlineDiff: true, omniViewer: true }, window.__ag_v10_addon_prefs_cache || {});
          },
          setAddonPrefs: function (patch) {
            try {
              document.dispatchEvent(new CustomEvent('__ag_v10_addon_prefs_set', { detail: JSON.stringify(patch || {}) }));
            } catch (e) {}
          },
          onCleanup: function (fn) {
            if (typeof fn === 'function') window.__ag_v10_main_cleanup_fns.push(fn);
          }
        };
        window.__ag_v10_invoke_native = mainCtx.invokeAddon;
        window.__ag_v10_get_addon_prefs = mainCtx.getAddonPrefs;
        window.__ag_v10_set_addon_prefs = mainCtx.setAddonPrefs;
        var userFn = new Function('ctx', 'boot', userCode);
        userFn(mainCtx, mainCtx);
      } catch (err) {
        if (typeof console !== 'undefined' && console.error) {
          console.error('[Antigravity Patch] Error in patch_user/custom.js:', err);
        }
      }
    }).apply(null, ${JSON.stringify(payloadArgs)});`;

    if (V10_WEBFRAME && typeof V10_WEBFRAME.executeJavaScript === 'function') {
      try {
        Promise.resolve(V10_WEBFRAME.executeJavaScript(wrappedScript)).catch(() => {});
        return;
      } catch (e) {}
    }
    try {
      new Function(wrappedScript)();
    } catch (err) {
      if (typeof console !== 'undefined' && console.error) {
        console.error('[Antigravity V10] Fallback custom.js error:', err);
      }
    }
  }
  window.__ag_run_user_custom_js_fn = runUserCustomJsInMainWorld;

  if (!IS_SWARM_PLUGIN_FRAME && typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
    const onOpenTaBridge = () => {
      if (typeof window.__ag_open_token_analytics_tab === 'function') {
        try {
          window.__ag_open_token_analytics_tab();
        } catch (e) {}
      }
    };
    const onRemoteMetricsBridge = (ev) => {
      const payload = ev && ev.detail;
      if (payload && typeof payload === 'object' && typeof window.__ag_render_metrics === 'function') {
        try {
          window.__ag_render_metrics(payload);
        } catch (e) {}
      }
    };
    const onAddonReqBridge = (ev) => {
      try {
        const req = typeof ev.detail === 'string' ? JSON.parse(ev.detail) : ev.detail;
        if (!req || typeof req !== 'object') return;
        const ch = String(req.channel || '');
        const reqId = req.id;
        if (ch !== 'v10:inline-diff:read' && ch !== 'v10:omni:rpc' && !ch.startsWith('v10:addon:') && !ch.startsWith('v10:patch-update:')) {
          v10DispatchCustomEvent('__ag_v10_addon_res', JSON.stringify({ id: reqId, ok: false, error: 'forbidden-channel' }));
          return;
        }
        if (!V10_IPC || typeof V10_IPC.invoke !== 'function') {
          v10DispatchCustomEvent('__ag_v10_addon_res', JSON.stringify({ id: reqId, ok: false, error: 'ipc-unavailable' }));
          return;
        }
        Promise.resolve(V10_IPC.invoke(ch, req.payload)).then(
          (result) => {
            v10DispatchCustomEvent('__ag_v10_addon_res', JSON.stringify({ id: reqId, ok: true, result }));
          },
          (err) => {
            v10DispatchCustomEvent('__ag_v10_addon_res', JSON.stringify({ id: reqId, ok: false, error: String((err && err.message) || err || 'ipc-error') }));
          }
        );
      } catch (e) {}
    };
    const onAddonPrefsSetBridge = (ev) => {
      try {
        const patch = typeof ev.detail === 'string' ? JSON.parse(ev.detail) : ev.detail;
        if (patch && typeof patch === 'object' && typeof window.__agSetAddonPrefs === 'function') {
          window.__agSetAddonPrefs(patch, true);
        }
      } catch (e) {}
    };
    const onPatchUpdatePrefsSetBridge = (ev) => {
      try {
        const patch = typeof ev.detail === 'string' ? JSON.parse(ev.detail) : ev.detail;
        if (patch && typeof patch === 'object' && typeof window.__agSetPatchUpdatePrefs === 'function') {
          window.__agSetPatchUpdatePrefs(patch, true);
        }
      } catch (e) {}
    };
    const onPatchUpdateStatusSyncBridge = (ev) => {
      try {
        const info = typeof ev.detail === 'string' ? JSON.parse(ev.detail) : ev.detail;
        if (info && typeof info === 'object') {
          window.__ag_v10_last_patch_update = info;
          if (typeof window.__ag_sync_font_rows_fn === 'function') {
            window.__ag_sync_font_rows_fn();
          }
        }
      } catch (e) {}
    };
    document.addEventListener('__ag_v10_open_token_analytics', onOpenTaBridge);
    document.addEventListener('__ag_v10_remote_metrics_push', onRemoteMetricsBridge);
    document.addEventListener('__ag_v10_addon_req', onAddonReqBridge);
    document.addEventListener('__ag_v10_addon_prefs_set', onAddonPrefsSetBridge);
    document.addEventListener('__ag_v10_patch_update_prefs_set', onPatchUpdatePrefsSetBridge);
    document.addEventListener('__ag_v10_patch_update_status', onPatchUpdateStatusSyncBridge);
    window.__ag_cleanup_fns.push(() => {
      try {
        document.removeEventListener('__ag_v10_open_token_analytics', onOpenTaBridge);
        document.removeEventListener('__ag_v10_remote_metrics_push', onRemoteMetricsBridge);
        document.removeEventListener('__ag_v10_addon_req', onAddonReqBridge);
        document.removeEventListener('__ag_v10_addon_prefs_set', onAddonPrefsSetBridge);
        document.removeEventListener('__ag_v10_patch_update_prefs_set', onPatchUpdatePrefsSetBridge);
        document.removeEventListener('__ag_v10_patch_update_status', onPatchUpdateStatusSyncBridge);
      } catch (e) {}
    });
  }

  if (!IS_SWARM_PLUGIN_FRAME && V10_IPC && typeof V10_IPC.on === 'function') {
    const onMetricsUpdateIpc = (_ev, payload) => {
      if (payload && typeof payload === 'object') {
        if (typeof window.__ag_render_metrics === 'function') {
          try {
            window.__ag_render_metrics(payload);
          } catch (e) {}
        }
        v10DispatchCustomEvent('__ag_v10_metrics_sync', {
          payload,
          primaryLastMetrics: window.__ag_last_metrics || null
        });
      }
    };
    const onUserConfigUpdatedIpc = (_ev, nextBundle) => {
      if (!nextBundle || typeof nextBundle !== 'object') return;
      try {
        if (nextBundle.modules && typeof nextBundle.modules === 'object') {
          Object.assign(MODULES, nextBundle.modules, {
            googleFonts: false,
            coldBootHealer: false,
            cdpAutoRelaunch: false
          });
        }
        if (Array.isArray(nextBundle.installedEditors)) {
          boot.installedEditors = nextBundle.installedEditors;
        }
        if (Array.isArray(nextBundle.customFonts)) {
          V10_CUSTOM_FONTS = nextBundle.customFonts;
        }
        if (nextBundle.config && typeof nextBundle.config === 'object') {
          boot.config = Object.assign({}, boot.config || {}, nextBundle.config, { modules: MODULES });
        }
        if (typeof nextBundle.defaultAmbient === 'string') {
          DEFAULT_AMBIENT = normalizeAmbientEffect(nextBundle.defaultAmbient);
          boot.defaultAmbient = DEFAULT_AMBIENT;
          v10DispatchCustomEvent('__ag_v10_addon_prefs_sync', JSON.stringify(window.__agReadAddonPrefs()));
        }
        if (typeof nextBundle.rehydrateEnabled === 'boolean') {
          boot.rehydrateEnabled = nextBundle.rehydrateEnabled;
        }
        if (typeof nextBundle.nextPromptHasApiKey === 'boolean') {
          boot.nextPromptHasApiKey = nextBundle.nextPromptHasApiKey;
        }
        if (typeof nextBundle.nextPromptModel === 'string' && nextBundle.nextPromptModel) {
          boot.nextPromptModel = nextBundle.nextPromptModel;
        }
        if (MODULES.nextPrompt === false && typeof window.__ag_set_next_prompt_enabled === 'function') {
          window.__ag_set_next_prompt_enabled(false, false);
        }
        THEME_VARS = nextBundle.themeVars && typeof nextBundle.themeVars === 'object' ? nextBundle.themeVars : {};
        DARK_THEME_VARS = nextBundle.darkThemeVars && typeof nextBundle.darkThemeVars === 'object' ? nextBundle.darkThemeVars : {};
        applyThemeVars(THEME_VARS, DARK_THEME_VARS);
        CUSTOM_CSS_TEXT = typeof nextBundle.customCss === 'string' ? nextBundle.customCss : '';
        applyUserCustomCss(CUSTOM_CSS_TEXT);
        syncChuanbanPreset();
        applyV10FontOverrideStyle(readV10FontPrefs());
        v10DispatchCustomEvent('__ag_v10_patch_update_module_sync', JSON.stringify({ enabled: MODULES.patchUpdateCheck !== false }));
        if (typeof window.__ag_sync_font_rows_fn === 'function') {
          try {
            window.__ag_sync_font_rows_fn();
          } catch (e) {}
        }

        if (nextBundle.i18nOverride && typeof nextBundle.i18nOverride === 'object') {
          rebuildUserI18nOverride(nextBundle.i18nOverride);
          if (typeof document !== 'undefined' && document.body && typeof restoreAllTranslations === 'function') {
            restoreAllTranslations(document.body);
            if (typeof window.__ag_apply_i18n_dom_state === 'function') {
              window.__ag_apply_i18n_dom_state();
            }
          }
        }
        if (typeof nextBundle.customJs === 'string') {
          USER_CUSTOM_JS_TEXT = nextBundle.customJs;
          const nextHash = String(nextBundle.customJsHash || '');
          if (nextHash !== String(window.__ag_v10_last_custom_js_hash || '') || USER_CUSTOM_JS_HASH !== nextHash) {
            USER_CUSTOM_JS_HASH = nextHash;
            runUserCustomJsInMainWorld(USER_CUSTOM_JS_TEXT, USER_CUSTOM_JS_HASH);
          }
        }
      } catch (e) {}
    };
    const onPatchUpdateAvailIpc = (_ev, payload) => {
      if (payload && typeof payload === 'object') {
        window.__ag_v10_last_patch_update = payload;
        if (typeof window.__ag_sync_font_rows_fn === 'function') {
          try { window.__ag_sync_font_rows_fn(); } catch (e) {}
        }
        v10DispatchCustomEvent('__ag_v10_patch_update_available', JSON.stringify(payload));
      }
    };
    const onPatchUpdateProgressIpc = (_ev, payload) => {
      if (payload && typeof payload === 'object') {
        v10DispatchCustomEvent('__ag_v10_patch_update_progress', JSON.stringify(payload));
      }
    };
    V10_IPC.on('v10:metrics:update', onMetricsUpdateIpc);
    V10_IPC.on('v10:user-config:updated', onUserConfigUpdatedIpc);
    V10_IPC.on('v10:patch-update:available', onPatchUpdateAvailIpc);
    V10_IPC.on('v10:patch-update:progress', onPatchUpdateProgressIpc);
    window.__ag_cleanup_fns.push(() => {
      try {
        if (typeof V10_IPC.removeListener === 'function') {
          V10_IPC.removeListener('v10:metrics:update', onMetricsUpdateIpc);
          V10_IPC.removeListener('v10:user-config:updated', onUserConfigUpdatedIpc);
          V10_IPC.removeListener('v10:patch-update:available', onPatchUpdateAvailIpc);
          V10_IPC.removeListener('v10:patch-update:progress', onPatchUpdateProgressIpc);
        }
      } catch (e) {}
    });
  }

  if (!IS_SWARM_PLUGIN_FRAME && ENABLED) {
    const runNativeMw = () => {
      const nativeCode = __AG_NATIVE_MW_ENHANCEMENTS__;
      const initPrefs = typeof window.__agReadAddonPrefs === 'function' ? window.__agReadAddonPrefs() : { mascot: 'crab', mascotLastOn: 'crab', mascotDrag: 'default', nekoAssistant: true, contextObserver: true, contextRingEnhance: true, ambient: DEFAULT_AMBIENT || 'off', ambientLastOn: 'snow', ambientScope: 'column', effortSlider: true, inlineDiff: true, omniViewer: true };
      const initUpdPrefs = typeof window.__agReadPatchUpdatePrefs === 'function' ? window.__agReadPatchUpdatePrefs() : { autoCheck: true, ignoredVersion: '' };
      const initUpdEnabled = MODULES.patchUpdateCheck !== false;
      const wrappedNative = `(function(initPrefs, initUpdPrefs, initUpdEnabled, codeStr) {
        try {
          if (typeof window.__ag_native_mw_cleanup === 'function') {
            try { window.__ag_native_mw_cleanup(); } catch (e) {}
          }
          if (!window.__ag_v10_addon_pending) window.__ag_v10_addon_pending = Object.create(null);
          if (typeof window.__ag_v10_addon_seq !== 'number') window.__ag_v10_addon_seq = 0;
          if (!window.__ag_v10_native_res_bound) {
            window.__ag_v10_native_res_bound = true;
            document.addEventListener('__ag_v10_addon_res', function (ev) {
              try {
                var msg = typeof ev.detail === 'string' ? JSON.parse(ev.detail) : ev.detail;
                if (!msg || typeof msg !== 'object') return;
                var entry = window.__ag_v10_addon_pending && window.__ag_v10_addon_pending[msg.id];
                if (!entry) return;
                delete window.__ag_v10_addon_pending[msg.id];
                clearTimeout(entry.timer);
                entry.resolve(msg.ok ? msg.result : { ok: false, error: msg.error || 'ipc-error' });
              } catch (e) {}
            });
          }
          window.__ag_v10_invoke_native = function (channel, payload, timeoutMs) {
            return new Promise(function (resolve) {
              var ch = String(channel || '');
              var id = ++window.__ag_v10_addon_seq;
              var ms = Number(timeoutMs) > 0 ? Number(timeoutMs) : 8000;
              var timer = setTimeout(function () {
                if (window.__ag_v10_addon_pending) delete window.__ag_v10_addon_pending[id];
                resolve({ ok: false, error: 'timeout' });
              }, ms);
              window.__ag_v10_addon_pending[id] = { resolve: resolve, timer: timer };
              try {
                document.dispatchEvent(new CustomEvent('__ag_v10_addon_req', {
                  detail: JSON.stringify({ id: id, channel: ch, payload: payload === undefined ? null : payload })
                }));
              } catch (err) {
                delete window.__ag_v10_addon_pending[id];
                clearTimeout(timer);
                resolve({ ok: false, error: String(err && err.message || err) });
              }
            });
          };
          window.__ag_v10_addon_prefs_cache = Object.assign({ mascot: 'crab', mascotLastOn: 'crab', mascotDrag: 'default', nekoAssistant: true, contextObserver: true, contextRingEnhance: true, ambient: 'off', ambientLastOn: 'snow', ambientScope: 'column', effortSlider: true, inlineDiff: true, omniViewer: true }, initPrefs || {});
          window.__ag_v10_get_addon_prefs = function () {
            try {
              var raw = localStorage.getItem('ag-patch-addons-v1');
              if (raw) return Object.assign({}, window.__ag_v10_addon_prefs_cache, JSON.parse(raw));
            } catch (e) {}
            return Object.assign({}, window.__ag_v10_addon_prefs_cache);
          };
          window.__ag_v10_set_addon_prefs = function (patch) {
            window.__ag_v10_addon_prefs_cache = Object.assign({}, window.__ag_v10_get_addon_prefs(), patch || {});
            try {
              document.dispatchEvent(new CustomEvent('__ag_v10_addon_prefs_set', { detail: JSON.stringify(patch || {}) }));
            } catch (e) {}
          };
          window.__ag_v10_patch_update_prefs_cache = Object.assign({ autoCheck: true, ignoredVersion: '' }, initUpdPrefs || {});
          window.__ag_v10_get_patch_update_prefs = function () {
            try {
              var raw = localStorage.getItem('ag-patch-update-prefs-v1');
              if (raw) return Object.assign({}, window.__ag_v10_patch_update_prefs_cache, JSON.parse(raw));
            } catch (e) {}
            return Object.assign({}, window.__ag_v10_patch_update_prefs_cache);
          };
          window.__ag_v10_set_patch_update_prefs = function (patch) {
            window.__ag_v10_patch_update_prefs_cache = Object.assign({}, window.__ag_v10_get_patch_update_prefs(), patch || {});
            try {
              document.dispatchEvent(new CustomEvent('__ag_v10_patch_update_prefs_set', { detail: JSON.stringify(patch || {}) }));
            } catch (e) {}
          };
          window.__ag_v10_enable_patch_update = initUpdEnabled !== false;
          new Function(codeStr)();
        } catch (err) {
          if (typeof console !== 'undefined' && console.error) console.error('[Antigravity Patch Native MW]', err);
        }
      }).apply(null, ${JSON.stringify([initPrefs, initUpdPrefs, initUpdEnabled, nativeCode])});`;
      if (V10_WEBFRAME && typeof V10_WEBFRAME.executeJavaScript === 'function') {
        try { Promise.resolve(V10_WEBFRAME.executeJavaScript(wrappedNative)).catch(() => {}); return; } catch (e) {}
      }
      try { new Function(wrappedNative)(); } catch (e) {}
    };
    if (typeof document !== 'undefined' && document.body) {
      runNativeMw();
    } else if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
      window.addEventListener('DOMContentLoaded', runNativeMw, { once: true });
    }
  }

  if (!IS_SWARM_PLUGIN_FRAME && MODULES.customJs !== false && USER_CUSTOM_JS_TEXT && USER_CUSTOM_JS_TEXT.trim()) {
    if (typeof document !== 'undefined' && document.body) {
      runUserCustomJsInMainWorld(USER_CUSTOM_JS_TEXT, USER_CUSTOM_JS_HASH);
    } else if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
      const runCustomOnDcl = () => {
        runUserCustomJsInMainWorld(USER_CUSTOM_JS_TEXT, USER_CUSTOM_JS_HASH);
      };
      window.addEventListener('DOMContentLoaded', runCustomOnDcl, { once: true });
      window.__ag_cleanup_fns.push(() => {
        try {
          window.removeEventListener('DOMContentLoaded', runCustomOnDcl);
        } catch (e) {}
      });
    }
  }

  window.__antigravity_zh_installed = true;
  window.__antigravity_zh_patch_version = PATCH_VERSION;
  if (!IS_SWARM_PLUGIN_FRAME) {
    return window.__ag_resolved_theme_mode || null;
  }
})(__AG_PATCH_BOOT_PAYLOAD__);"""
    native_mw_src = r"""
(function () {
  if (typeof window === 'undefined' || typeof document === 'undefined' || window.top !== window) return;
  const cleanups = [];
  const STYLE_ID = 'ag-native-enhancements-css';
  const DRAWER_ID = 'ag-omni-drawer';
  const MODAL_ID = 'ag-mascot-customizer-modal';

  const CSS = `
.ag-native-diff-box{margin:6px 0 8px;border-radius:10px;border:1px solid var(--border,rgba(148,163,184,.22));background:var(--card,rgba(22,24,30,.92));color:var(--foreground,#e6edf3);overflow:hidden;font-family:var(--font-sans,-apple-system,BlinkMacSystemFont,"PingFang SC",sans-serif);box-shadow:0 4px 16px rgba(0,0,0,.16);}
.ag-native-diff-hd{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:6px 10px;border-bottom:1px solid var(--border,rgba(148,163,184,.16));background:color-mix(in srgb,var(--foreground,#fff) 4%,transparent);font-size:12px;}
.ag-native-diff-title{display:flex;align-items:center;gap:8px;min-width:0;font-weight:500;}
.ag-native-diff-fname{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}
.ag-native-diff-stat{font:500 11px/1 ui-monospace,SFMono-Regular,Menlo,monospace;display:inline-flex;gap:5px;flex-shrink:0;}
.ag-native-diff-stat .add{color:#3fb950;}.ag-native-diff-stat .del{color:#f85149;}
.ag-native-diff-tools{display:flex;align-items:center;gap:4px;flex-shrink:0;}
.ag-native-diff-btn{height:22px;padding:0 7px;border-radius:5px;border:1px solid var(--border,rgba(148,163,184,.22));background:transparent;color:var(--muted-foreground,#8b949e);font-size:11px;cursor:pointer;}
.ag-native-diff-btn:hover{background:color-mix(in srgb,var(--foreground,#fff) 8%,transparent);color:var(--foreground,#fff);}
.ag-native-diff-body{max-height:360px;overflow:auto;font:12px/1.55 ui-monospace,SFMono-Regular,Menlo,Monaco,monospace;padding:4px 0;}
.ag-native-diff-row{display:flex;padding:0 10px 0 0;white-space:pre;}
.ag-native-diff-row.add{background:rgba(46,160,67,.16);}.ag-native-diff-row.del{background:rgba(248,81,73,.16);}.ag-native-diff-row.hunk{background:rgba(56,139,253,.12);color:var(--muted-foreground,#8b949e);}
.ag-native-diff-ln{width:38px;padding-right:6px;text-align:right;color:var(--muted-foreground,#8b949e);opacity:.65;user-select:none;flex-shrink:0;}
.ag-native-diff-sig{width:14px;text-align:center;user-select:none;flex-shrink:0;opacity:.85;}
.ag-native-diff-row.add .ag-native-diff-sig{color:#3fb950;}.ag-native-diff-row.del .ag-native-diff-sig{color:#f85149;}
.ag-native-diff-txt{flex:1;min-width:0;}
.ag-native-diff-msg{padding:12px;font-size:12px;color:var(--muted-foreground,#8b949e);text-align:center;}
html:not([data-ag-theme-mode="dark"]) body:not(.dark):not(.theme-dark) .ag-native-diff-row.add{background:rgba(46,160,67,.12);}
html:not([data-ag-theme-mode="dark"]) body:not(.dark):not(.theme-dark) .ag-native-diff-row.del{background:rgba(248,81,73,.11);}
html:not([data-ag-theme-mode="dark"]) body:not(.dark):not(.theme-dark) .ag-native-diff-stat .add,html:not([data-ag-theme-mode="dark"]) body:not(.dark):not(.theme-dark) .ag-native-diff-row.add .ag-native-diff-sig{color:#1a7f37;}
html:not([data-ag-theme-mode="dark"]) body:not(.dark):not(.theme-dark) .ag-native-diff-stat .del,html:not([data-ag-theme-mode="dark"]) body:not(.dark):not(.theme-dark) .ag-native-diff-row.del .ag-native-diff-sig{color:#cf222e;}
[data-testid="diff-line-count"]{cursor:pointer;}
.ag-omni-drawer{position:fixed;top:38px;right:0;bottom:0;width:min(48vw,680px);min-width:340px;z-index:2147483630;display:flex;flex-direction:column;background:var(--background,#121316);color:var(--foreground,#e6edf3);border-left:1px solid var(--border,rgba(148,163,184,.22));box-shadow:-12px 0 36px rgba(0,0,0,.32);}
.ag-omni-drawer-hd{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:7px 10px;background:var(--card,#191b20);border-bottom:1px solid var(--border,rgba(148,163,184,.18));font-size:12px;}
.ag-omni-drawer-title{font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0;}
.ag-omni-drawer-frame{flex:1;width:100%;border:0;display:block;background:var(--background,#121316);}
.ag-mascot-modal-backdrop{position:fixed;inset:0;z-index:2147483646;display:flex;align-items:center;justify-content:center;background:rgba(0,0,0,.46);backdrop-filter:blur(4px);}
.ag-mascot-modal{width:388px;max-width:calc(100vw - 24px);border-radius:14px;padding:16px;background:var(--popover,var(--card,#1b1d23));color:var(--foreground,#f2f2f5);border:1px solid var(--border,rgba(255,255,255,.14));box-shadow:0 20px 50px rgba(0,0,0,.5);font-family:var(--font-sans,-apple-system,BlinkMacSystemFont,"PingFang SC",sans-serif);}
.ag-mascot-modal-hd{display:flex;align-items:center;justify-content:space-between;margin-bottom:10px;}
.ag-mascot-modal-title{font-size:14px;font-weight:600;}
.ag-mascot-modal-close{border:0;background:transparent;color:var(--muted-foreground,#94a3b8);cursor:pointer;font-size:16px;padding:2px 6px;border-radius:6px;}
.ag-mascot-modal-close:hover{background:color-mix(in srgb,var(--foreground,#fff) 10%,transparent);color:var(--foreground,#fff);}
.ag-mascot-presets{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:12px;}
.ag-mascot-chip{height:26px;padding:0 10px;border-radius:999px;border:1px solid var(--border,rgba(148,163,184,.28));background:transparent;color:inherit;font-size:11.5px;font-weight:500;cursor:pointer;}
.ag-mascot-chip:hover{background:color-mix(in srgb,var(--foreground,#fff) 8%,transparent);}
.ag-mascot-chip[data-active="true"]{background:var(--primary,#2563eb);border-color:transparent;color:#fff;}
.ag-mascot-list{display:flex;flex-direction:column;gap:6px;margin-bottom:12px;}
.ag-mascot-item{display:flex;align-items:center;justify-content:space-between;padding:8px 10px;border-radius:10px;border:1px solid var(--border,rgba(148,163,184,.18));background:color-mix(in srgb,var(--foreground,#fff) 3%,transparent);cursor:pointer;}
.ag-mascot-item:hover{background:color-mix(in srgb,var(--foreground,#fff) 7%,transparent);}
.ag-mascot-item-left{display:flex;align-items:center;gap:9px;}
.ag-mascot-item-icon{font-size:16px;line-height:1;}
.ag-mascot-item-name{font-size:12.5px;font-weight:500;}
.ag-mascot-item-sub{font-size:11px;color:var(--muted-foreground,#94a3b8);}
.ag-mascot-footer{display:flex;align-items:center;justify-content:space-between;font-size:11.5px;color:var(--muted-foreground,#94a3b8);}
#ag-ambient-bg-canvas{position:fixed;left:0;top:0;width:0;height:0;pointer-events:none;z-index:12;display:none;}
[data-ag-ambient-anchor="1"]{position:relative !important;overflow:visible !important;}
.surface-composer-card[data-ag-ambient-anchor="1"]{isolation:isolate;}
#ag-ambient-top-edge{position:absolute;top:-7px;left:10px;right:10px;height:14px;pointer-events:none;z-index:19;overflow:visible;contain:layout style;}
#ag-ambient-top-edge[data-mode="snow"]{inset:0;top:0;left:0;right:0;height:auto;z-index:2;contain:layout;}
#ag-ambient-snow-drift-canvas{position:absolute;left:-16px;top:-101px;display:block;pointer-events:none;}
#ag-ambient-footprints-canvas{position:absolute;top:-16px;left:0;width:100%;height:26px;pointer-events:none;z-index:20;image-rendering:pixelated;}
#ag-ambient-corners{position:absolute;inset:0;border-radius:inherit;overflow:hidden;pointer-events:none;z-index:2;contain:layout style;}
#ag-ambient-corners[data-mode="snow"]{z-index:-1;}
#ag-ambient-frost-canvas{position:absolute;left:0;top:0;display:block;pointer-events:none;}
.ag-ambient-corner-l{position:absolute;left:0;bottom:0;width:124px;height:82px;pointer-events:none;}
.ag-ambient-corner-r{position:absolute;right:0;bottom:0;width:132px;height:82px;pointer-events:none;}
html[data-ag-ambient-active] [data-testid="holiday-snow-overlay"],html[data-ag-ambient-active] [data-testid="holiday-frost-overlay"]{display:none !important;}
@keyframes agAmbientAurora{0%,100%{opacity:.42}50%{opacity:.88}}
.ag-ambient-aurora{width:100%;height:3px;margin-top:6px;border-radius:999px;animation:agAmbientAurora 3.6s ease-in-out infinite;}
.ag-update-modal{width:468px;max-width:calc(100vw - 24px);}
.ag-update-ver-row{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:10px;padding:8px 10px;border-radius:10px;border:1px solid var(--border,rgba(148,163,184,.18));background:color-mix(in srgb,var(--foreground,#fff) 3%,transparent);font-size:12px;}
.ag-update-pill{display:inline-flex;align-items:center;gap:5px;padding:2px 8px;border-radius:999px;font-size:11.5px;font-weight:600;background:var(--ag-upd-bg,color-mix(in srgb,var(--primary,#2563eb) 16%,transparent));border:1px solid var(--ag-upd-border,transparent);color:var(--ag-upd-fg,var(--foreground,#f8fafc));}
.ag-update-notes{max-height:210px;overflow:auto;padding:10px 12px;margin-bottom:12px;border-radius:10px;border:1px solid var(--border,rgba(148,163,184,.18));background:color-mix(in srgb,var(--background,#0f1115) 65%,transparent);font-size:12px;line-height:1.55;white-space:pre-wrap;word-break:break-word;color:var(--foreground,#e2e8f0);}
.ag-update-prog-wrap{margin-bottom:12px;}
.ag-update-prog-bar{height:6px;border-radius:999px;overflow:hidden;background:color-mix(in srgb,var(--foreground,#fff) 10%,transparent);margin-bottom:6px;}
.ag-update-prog-fill{height:100%;width:0%;border-radius:999px;background:var(--ag-upd-accent,var(--primary,#2563eb));transition:width .24s ease;}
.ag-update-prog-text{font-size:11.5px;color:var(--muted-foreground,#94a3b8);}
.ag-update-err{margin-bottom:10px;padding:8px 10px;border-radius:8px;border:1px solid rgba(248,81,73,.38);background:rgba(248,81,73,.12);color:#fca5a5;font-size:11.5px;}
html:not([data-ag-theme-mode="dark"]) body:not(.dark):not(.theme-dark) .ag-update-err{color:#b91c1c;}
.ag-update-actions{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;}
.ag-update-actions-group{display:flex;align-items:center;gap:6px;flex-wrap:wrap;}
.ag-update-btn{height:30px;padding:0 12px;border-radius:8px;border:1px solid var(--border,rgba(148,163,184,.28));background:transparent;color:inherit;font-size:12px;font-weight:500;cursor:pointer;}
.ag-update-btn:hover:not(:disabled){background:color-mix(in srgb,var(--foreground,#fff) 8%,transparent);}
.ag-update-btn:disabled{opacity:.5;cursor:not-allowed;}
.ag-update-btn-primary{background:var(--ag-upd-accent,var(--primary,#2563eb));border-color:transparent;color:var(--ag-upd-btn-fg,#fff);}
.ag-update-btn-primary:hover:not(:disabled){filter:brightness(1.08);background:var(--ag-upd-accent,var(--primary,#2563eb));}
@keyframes agUpdPulse{0%,100%{transform:scale(1);opacity:1}50%{transform:scale(1.22);opacity:.72}}
.ag-sidebar-update-badge{margin-left:auto;display:inline-flex;align-items:center;gap:4px;padding:1px 6px;border-radius:999px;font-size:10.5px;font-weight:600;line-height:1.35;color:var(--ag-upd-fg,#1d4ed8);background:var(--ag-upd-bg,rgba(37,99,235,.12));border:1px solid var(--ag-upd-border,rgba(37,99,235,.3));flex-shrink:0;pointer-events:none;}
.ag-sidebar-update-badge[data-compact="1"]{padding:3px;border-radius:999px;}
.ag-sidebar-update-badge[data-compact="1"] .ag-upd-badge-txt{display:none;}
.ag-upd-dot{width:6px;height:6px;border-radius:999px;background:var(--ag-upd-accent,#2563eb);flex-shrink:0;animation:agUpdPulse 2.2s ease-in-out infinite;}
.ag-nav-upd-dot{margin-left:auto;display:inline-block;pointer-events:none;}
html[data-ag-ctx-ring-enhance="1"] [data-ag-ctx-enhanced-popup="1"] [data-testid="model-quota-panel"],
html[data-ag-ctx-ring-enhance="1"] [data-ag-ctx-enhanced-popup="1"] [data-testid="model-quota-plan-footer"],
html[data-ag-ctx-ring-enhance="1"] [data-ag-ctx-enhanced-popup="1"] [data-ag-ctx-hidden-usage="1"]{display:none !important;}
html[data-ag-ctx-ring-enhance="1"] [data-ag-ctx-enhanced-surface="1"]{min-width:min(370px,92vw) !important;max-width:min(440px,94vw) !important;max-height:min(80vh,680px) !important;overflow-y:auto !important;overscroll-behavior:contain;}
html:not([data-ag-ctx-ring-enhance="1"]) #ag-ctx-ring-converged-box{display:none !important;}
#ag-ctx-ring-converged-box{margin-top:12px;padding-top:12px;border-top:1px solid var(--border,rgba(148,163,184,.2));font-family:var(--font-sans,-apple-system,BlinkMacSystemFont,"PingFang SC",sans-serif);}
#ag-ctx-ring-converged-box *{box-sizing:border-box;}
#ag-ctx-ring-metrics{font-family:var(--font-sans,-apple-system,BlinkMacSystemFont,"PingFang SC",sans-serif);font-variant-numeric:tabular-nums;font-size:12px;line-height:1.6;}
#ag-ctx-ring-metrics .ag-tt-empty{font-family:var(--font-sans,-apple-system,BlinkMacSystemFont,"PingFang SC",sans-serif);font-size:12px;color:var(--muted-foreground,#8b949e);padding:2px 0;}
#ag-ctx-ring-bd-sec{margin-top:12px;padding-top:10px;border-top:1px solid var(--border,rgba(148,163,184,.2));}
#ag-ctx-ring-bd-toggle{width:100%;display:flex;align-items:center;justify-content:space-between;gap:8px;padding:3px 2px;border-radius:6px;border:1px solid transparent;background:transparent;color:var(--foreground,inherit);font-size:12.5px;font-weight:500;cursor:pointer;text-align:left;transition:opacity 120ms ease,background-color 120ms ease;}
#ag-ctx-ring-bd-toggle:hover{background:color-mix(in srgb,var(--foreground,#888) 5%,transparent);}
#ag-ctx-ring-bd-meta{font-size:11.5px;font-weight:400;color:var(--muted-foreground,#8b949e);font-variant-numeric:tabular-nums;margin-left:auto;}
#ag-ctx-ring-bd-body{margin-top:8px;display:flex;flex-direction:column;gap:8px;max-height:260px;overflow-y:auto;overscroll-behavior:contain;padding-right:2px;}
#ag-ctx-ring-bd-body[hidden]{display:none !important;}
.ag-cr-card{padding:8px 10px;border-radius:8px;border:1px solid var(--border,rgba(148,163,184,.18));background:color-mix(in srgb,var(--foreground,#888) 3%,transparent);}
.ag-cr-card-hd{display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:12px;font-weight:500;margin-bottom:4px;}
.ag-cr-row{display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:11.5px;line-height:1.5;padding:1.5px 0;}
.ag-cr-mono{font-variant-numeric:tabular-nums;}
.ag-cr-trunc{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}
.ag-cr-muted{font-size:11.5px;color:var(--muted-foreground,#8b949e);}
`;

  let styleEl = document.getElementById(STYLE_ID);
  if (!styleEl) {
    styleEl = document.createElement('style');
    styleEl.id = STYLE_ID;
    (document.head || document.documentElement).appendChild(styleEl);
  }
  styleEl.textContent = CSS;
  cleanups.push(() => { try { document.getElementById(STYLE_ID)?.remove?.(); } catch (_) {} });

  const isEn = () => document.documentElement.getAttribute('data-ag-lang') === 'en';
  const getTheme = () => document.documentElement.getAttribute('data-ag-theme-mode') === 'light' ? 'light' : 'dark';
  const getPrefs = () => (typeof window.__ag_v10_get_addon_prefs === 'function' ? window.__ag_v10_get_addon_prefs() : { mascot: 'crab', nekoAssistant: true, contextObserver: true, contextRingEnhance: true, effortSlider: true, inlineDiff: true, omniViewer: true });
  const setPrefs = (p) => { if (typeof window.__ag_v10_set_addon_prefs === 'function') window.__ag_v10_set_addon_prefs(p); };

  // ── 1. Native Inline Diff UI ──────────────────────────────────────────────
  function extractUriFromNodeOrFiber(el) {
    if (!el) return '';
    const checkEl = (n) => {
      if (!n || typeof n.getAttribute !== 'function') return '';
      for (const attr of ['data-uri', 'data-file-uri', 'data-file-path', 'href']) {
        const v = String(n.getAttribute(attr) || '').trim();
        if (v && (v.startsWith('file://') || v.startsWith('/'))) return v;
      }
      return '';
    };
    const row = el.closest('[data-testid="tool-call-row"], button, [role="button"], li, div') || el;
    let found = checkEl(el) || checkEl(row);
    if (found) return found;
    const link = row.querySelector && row.querySelector('a[href^="file:"], [data-uri^="file:"], [data-file-path]');
    if (link) {
      found = checkEl(link);
      if (found) return found;
    }
    try {
      const scanObj = (obj, depth) => {
        if (!obj || typeof obj !== 'object' || depth > 3) return '';
        for (const k of ['uri', 'fileUri', 'absolutePath', 'filePath', 'path', 'targetFile', 'TargetFile']) {
          const v = obj[k];
          if (typeof v === 'string' && (v.startsWith('file://') || v.startsWith('/'))) return v;
        }
        for (const k of ['file', 'item', 'step', 'diff', 'metadata', 'args', 'payload']) {
          if (obj[k] && typeof obj[k] === 'object') {
            const sub = scanObj(obj[k], depth + 1);
            if (sub) return sub;
          }
        }
        return '';
      };
      for (const startNode of [el, row]) {
        const fk = Object.keys(startNode).find((k) => k.startsWith('__reactFiber'));
        let cur = fk ? startNode[fk] : null;
        for (let step = 0; cur && step < 16; step++, cur = cur.return) {
          const hit = scanObj(cur.memoizedProps, 0);
          if (hit) return hit;
        }
      }
    } catch (_) {}
    return '';
  }

  function renderDiffBox(box, res, uri, onReloadFull) {
    const en = isEn();
    box.innerHTML = '';
    const hd = document.createElement('div');
    hd.className = 'ag-native-diff-hd';
    const title = document.createElement('div');
    title.className = 'ag-native-diff-title';
    const fn = document.createElement('span');
    fn.className = 'ag-native-diff-fname';
    fn.textContent = (res && res.fileName) || uri.split('/').pop() || 'Diff';
    fn.title = (res && res.absPath) || uri;
    title.appendChild(fn);
    if (res && res.ok) {
      const st = document.createElement('span');
      st.className = 'ag-native-diff-stat';
      const a = document.createElement('span'); a.className = 'add'; a.textContent = '+' + (res.additions || 0);
      const d = document.createElement('span'); d.className = 'del'; d.textContent = '-' + (res.deletions || 0);
      st.appendChild(a); st.appendChild(d);
      title.appendChild(st);
    }
    const tools = document.createElement('div');
    tools.className = 'ag-native-diff-tools';
    const mkBtn = (txt, fnClick) => {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'ag-native-diff-btn'; b.textContent = txt;
      b.onclick = (e) => { e.preventDefault(); e.stopPropagation(); fnClick(b); };
      tools.appendChild(b);
      return b;
    };
    if (res && res.ok && res.truncated && typeof onReloadFull === 'function') {
      mkBtn(en ? 'Expand All' : '展开全部', () => onReloadFull());
    }
    if (res && res.ok && res.absPath && getPrefs().omniViewer !== false) {
      mkBtn(en ? 'Preview' : '侧边栏预览', () => openFileInOmni(res.absPath, res.fileName));
    }
    if (res && res.ok && Array.isArray(res.lines)) {
      mkBtn(en ? 'Copy' : '复制', (btn) => {
        const plain = res.lines.map((l) => (l.kind === 'add' ? '+' : l.kind === 'del' ? '-' : l.kind === 'ctx' ? ' ' : '') + l.text).join('\n');
        try { navigator.clipboard?.writeText(plain); btn.textContent = en ? 'Copied' : '已复制'; setTimeout(() => { btn.textContent = en ? 'Copy' : '复制'; }, 1200); } catch (_) {}
      });
    }
    mkBtn('✕', () => box.remove());
    hd.appendChild(title); hd.appendChild(tools);
    box.appendChild(hd);

    const body = document.createElement('div');
    body.className = 'ag-native-diff-body';
    if (!res || !res.ok || !Array.isArray(res.lines) || !res.lines.length) {
      const msg = document.createElement('div');
      msg.className = 'ag-native-diff-msg';
      const errMap = en
        ? { blocked_sensitive: 'Blocked sensitive file', binary: 'Binary file cannot be previewed', not_found: 'File not found on disk' }
        : { blocked_sensitive: '出于安全策略，已拦截敏感文件预览', binary: '二进制文件暂不支持文本 Diff', not_found: '本地文件不存在或已被移除' };
      msg.textContent = errMap[res && res.error] || (en ? 'No diff content available' : '暂无可展示的代码差异');
      body.appendChild(msg);
    } else {
      const frag = document.createDocumentFragment();
      for (let i = 0; i < res.lines.length; i++) {
        const ln = res.lines[i];
        const row = document.createElement('div');
        row.className = 'ag-native-diff-row ' + (ln.kind || 'ctx');
        const oldN = document.createElement('span'); oldN.className = 'ag-native-diff-ln'; oldN.textContent = ln.oldLine != null ? String(ln.oldLine) : '';
        const newN = document.createElement('span'); newN.className = 'ag-native-diff-ln'; newN.textContent = ln.newLine != null ? String(ln.newLine) : '';
        const sig = document.createElement('span'); sig.className = 'ag-native-diff-sig'; sig.textContent = ln.kind === 'add' ? '+' : ln.kind === 'del' ? '-' : ln.kind === 'hunk' ? '@' : ' ';
        const txt = document.createElement('span'); txt.className = 'ag-native-diff-txt'; txt.textContent = ln.text || '';
        row.appendChild(oldN); row.appendChild(newN); row.appendChild(sig); row.appendChild(txt);
        frag.appendChild(row);
      }
      body.appendChild(frag);
    }
    box.appendChild(body);
  }

  function onDiffClick(ev) {
    if (getPrefs().inlineDiff === false) return;
    const t = ev.target && ev.target.nodeType === 1 ? ev.target : ev.target?.parentElement;
    if (!t || typeof t.closest !== 'function' || t.closest('.ag-native-diff-box')) return;
    const badge = t.closest('[data-testid="diff-line-count"]');
    if (!badge || badge.closest('[data-testid="changed-files-card"]')) return;
    const uri = extractUriFromNodeOrFiber(badge);
    if (!uri) return;
    ev.preventDefault();
    ev.stopPropagation();
    const hostRow = badge.closest('[data-testid="tool-call-row"], button, [role="button"]') || badge.parentElement;
    if (!hostRow || !hostRow.parentNode) return;
    const existing = hostRow.nextElementSibling;
    if (existing && existing.classList && existing.classList.contains('ag-native-diff-box')) {
      existing.remove();
      return;
    }
    const box = document.createElement('div');
    box.className = 'ag-native-diff-box';
    box.setAttribute('data-ag-no-i18n', '1');
    box.setAttribute('data-ag-no-ctx', '1');
    box.innerHTML = `<div class="ag-native-diff-msg">${isEn() ? 'Loading diff…' : '正在加载代码差异…'}</div>`;
    hostRow.parentNode.insertBefore(box, hostRow.nextSibling);
    const loadDiff = (expand) => {
      window.__ag_v10_invoke_native('v10:inline-diff:read', JSON.stringify({ uri, expand: Boolean(expand) }), 7000).then((res) => {
        if (box.isConnected) renderDiffBox(box, res, uri, expand ? null : () => loadDiff(true));
      });
    };
    loadDiff(false);
  }
  document.addEventListener('click', onDiffClick, true);
  cleanups.push(() => {
    document.removeEventListener('click', onDiffClick, true);
    document.querySelectorAll('.ag-native-diff-box').forEach((n) => n.remove());
  });
  window.__agNativeInlineDiff = { extractUriFromNodeOrFiber };

  // ── 2. Native Omni Side-Pane Router + Drawer Fallback ─────────────────────
  function tryOpenHostBrowserPane(url, title) {
    try {
      const queue = [];
      for (const rootNode of [document.getElementById('root'), document.body].filter(Boolean)) {
        for (const k of Object.keys(rootNode)) {
          if ((k.startsWith('__reactContainer') || k.startsWith('__reactFiber')) && rootNode[k]) queue.push(rootNode[k]);
        }
      }
      let browserCtx = null;
      let reduxStore = null;
      const seen = new Set();
      let steps = 0;
      while (queue.length && steps++ < 1800 && (!browserCtx || !reduxStore)) {
        const n = queue.shift();
        if (!n || seen.has(n)) continue;
        seen.add(n);
        const mp = n.memoizedProps;
        if (mp && typeof mp === 'object') {
          if (!reduxStore && typeof mp.store?.getState === 'function' && typeof mp.store?.dispatch === 'function') reduxStore = mp.store;
          const ctxVal = typeof mp.openUrlInBrowserPane === 'function' ? mp : (typeof mp.value?.openUrlInBrowserPane === 'function' ? mp.value : null);
          if (!browserCtx && ctxVal && ctxVal.isBrowserPaneAvailable !== false) browserCtx = ctxVal;
        }
        if (n.child) queue.push(n.child);
        if (n.sibling) queue.push(n.sibling);
      }
      if (browserCtx && typeof browserCtx.openUrlInBrowserPane === 'function') {
        browserCtx.openUrlInBrowserPane(url);
        return true;
      }
      if (reduxStore) {
        const st = reduxStore.getState() || {};
        const hasV2 = Boolean(st.sidePanelV2);
        const treeId = st.sidePanelV2?.activeScope || st.sidePanel?.activeTreeId || null;
        if (treeId) {
          const tabId = 'omni_' + Date.now().toString(36);
          const serializedInputs = JSON.stringify({ tabId, initialUrl: url, entryUrl: url, pageTitle: title || url });
          reduxStore.dispatch({ type: 'sidePanel/setSidePanelOpen', payload: { treeId, isOpen: true } });
          reduxStore.dispatch({
            type: hasV2 ? 'sidePanelV2/setContent' : 'sidePanel/setContent',
            payload: hasV2
              ? { panelScope: treeId, treeId, tabId, content: { type: 'customView', customView: { customPaneKey: 'browser', serializedInputs } } }
              : { treeId, tabId, content: { type: 'customView', customView: { customPaneKey: 'browser', serializedInputs } } }
          });
          return true;
        }
      }
    } catch (_) {}
    return false;
  }

  function openFallbackDrawer(url, title, filePath) {
    document.getElementById(DRAWER_ID)?.remove?.();
    const en = isEn();
    const drawer = document.createElement('div');
    drawer.id = DRAWER_ID;
    drawer.className = 'ag-omni-drawer';
    drawer.setAttribute('data-ag-no-i18n', '1');
    drawer.setAttribute('data-ag-no-ctx', '1');
    const hd = document.createElement('div');
    hd.className = 'ag-omni-drawer-hd';
    const tEl = document.createElement('span');
    tEl.className = 'ag-omni-drawer-title';
    tEl.textContent = title || url;
    tEl.title = filePath || url;
    const tools = document.createElement('div');
    tools.className = 'ag-native-diff-tools';
    if (filePath) {
      const rev = document.createElement('button');
      rev.type = 'button'; rev.className = 'ag-native-diff-btn'; rev.textContent = en ? 'Finder' : 'Finder 显示';
      rev.onclick = () => void window.__ag_v10_invoke_native('v10:omni:rpc', JSON.stringify({ action: 'revealInFolder', path: filePath }));
      tools.appendChild(rev);
    }
    const ext = document.createElement('button');
    ext.type = 'button'; ext.className = 'ag-native-diff-btn'; ext.textContent = en ? 'Open External' : '外部打开';
    ext.onclick = () => void window.__ag_v10_invoke_native('v10:omni:rpc', JSON.stringify({ action: 'openExternal', target: filePath || url }));
    tools.appendChild(ext);
    const cls = document.createElement('button');
    cls.type = 'button'; cls.className = 'ag-native-diff-btn'; cls.textContent = '✕';
    cls.onclick = () => drawer.remove();
    tools.appendChild(cls);
    hd.appendChild(tEl); hd.appendChild(tools);
    const ifr = document.createElement('iframe');
    ifr.className = 'ag-omni-drawer-frame';
    ifr.src = url;
    drawer.appendChild(hd); drawer.appendChild(ifr);
    document.body.appendChild(drawer);
  }

  function openSidePreview(url, title, filePath) {
    if (!url) return;
    if (!tryOpenHostBrowserPane(url, title)) {
      openFallbackDrawer(url, title, filePath);
    }
  }

  function openFileInOmni(fsPath, title) {
    if (!fsPath || getPrefs().omniViewer === false) return;
    window.__ag_v10_invoke_native('v10:omni:rpc', JSON.stringify({ action: 'inspectPath', path: fsPath, theme: getTheme(), lang: isEn() ? 'en' : 'zh-CN' }), 7000)
      .then((res) => {
        if (res && res.ok && res.viewerUrl) openSidePreview(res.viewerUrl, title || res.fileName, res.absPath);
      });
  }

  const onSidePreviewEvent = (ev) => {
    try {
      const p = typeof ev.detail === 'string' ? JSON.parse(ev.detail) : ev.detail;
      if (p && p.url) openSidePreview(p.url, p.title || '', p.filePath || '');
    } catch (_) {}
  };
  const onInsertMentionEvent = (ev) => {
    const raw = String(ev && ev.detail || '').trim();
    if (!raw) return;
    const ed = document.querySelector('[data-testid="agent-input-box"] [data-lexical-editor="true"], [id="antigravity.agentSidePanelInputBox"] [data-lexical-editor="true"], [contenteditable="true"]');
    if (!ed) return;
    try {
      ed.focus();
      document.execCommand('insertText', false, '@' + raw + ' ');
    } catch (_) {}
  };
  const onAltClickFile = (ev) => {
    if (!ev.altKey || getPrefs().omniViewer === false) return;
    const t = ev.target && ev.target.nodeType === 1 ? ev.target : ev.target?.parentElement;
    if (!t || typeof t.closest !== 'function') return;
    const pill = t.closest('a.inline-pill[href^="file:"], [data-uri^="file:"], [data-file-path]');
    if (!pill) return;
    const uri = pill.getAttribute('href') || pill.getAttribute('data-uri') || pill.getAttribute('data-file-path') || '';
    if (!uri) return;
    ev.preventDefault();
    ev.stopPropagation();
    openFileInOmni(uri, (pill.textContent || '').trim());
  };
  document.addEventListener('__ag_v10_open_side_preview', onSidePreviewEvent);
  document.addEventListener('__ag_v10_insert_mention', onInsertMentionEvent);
  document.addEventListener('click', onAltClickFile, true);
  cleanups.push(() => {
    document.removeEventListener('__ag_v10_open_side_preview', onSidePreviewEvent);
    document.removeEventListener('__ag_v10_insert_mention', onInsertMentionEvent);
    document.removeEventListener('click', onAltClickFile, true);
    document.getElementById(DRAWER_ID)?.remove?.();
  });
  window.__agNativeOmni = { openSidePreview, openFileInOmni };

  // ── 3. Native Mascot Customizer Modal ─────────────────────────────────────
  function parseRoster(spec) {
    const s = String(spec || 'crab').trim();
    if (s === 'off') return { c: 0, k: 0, d: 0, w: 0, minis: false };
    if (s === 'crab' || s === 'dual') return { c: 1, k: 1, d: 0, w: 0, minis: false };
    if (s === 'minis') return { c: 1, k: 1, d: 0, w: 0, minis: true };
    if (s === 'quad') return { c: 1, k: 1, d: 1, w: 1, minis: false };
    if (s === 'quad-minis') return { c: 1, k: 1, d: 1, w: 1, minis: true };
    return {
      c: /c[1-4]/.test(s) ? 1 : 0,
      k: /k[1-4]/.test(s) ? 1 : 0,
      d: /d[1-4]/.test(s) ? 1 : 0,
      w: /w[1-4]/.test(s) ? 1 : 0,
      minis: /\+m$/.test(s),
    };
  }
  function encodeRoster(r) {
    const c = r.c ? 1 : 0, k = r.k ? 1 : 0, d = r.d ? 1 : 0, w = r.w ? 1 : 0, m = Boolean(r.minis);
    const total = c + k + d + w;
    if (total === 0 && !m) return 'off';
    if (c && k && !d && !w) return m ? 'minis' : 'crab';
    if (c && k && d && w) return m ? 'quad-minis' : 'quad';
    const parts = [];
    if (c) parts.push('c1');
    if (k) parts.push('k1');
    if (d) parts.push('d1');
    if (w) parts.push('w1');
    return 'r:' + parts.join(',') + (m ? '+m' : '');
  }
  function closeMascotModal() { document.getElementById(MODAL_ID)?.remove?.(); }
  function openMascotModal() {
    closeMascotModal();
    const en = isEn();
    const backdrop = document.createElement('div');
    backdrop.id = MODAL_ID;
    backdrop.className = 'ag-mascot-modal-backdrop';
    backdrop.setAttribute('data-ag-no-i18n', '1');
    backdrop.setAttribute('data-ag-no-ctx', '1');

    const modal = document.createElement('div');
    modal.className = 'ag-mascot-modal';
    modal.setAttribute('role', 'dialog');

    const hd = document.createElement('div');
    hd.className = 'ag-mascot-modal-hd';
    const title = document.createElement('span');
    title.className = 'ag-mascot-modal-title';
    title.textContent = en ? 'Desktop Pets Customizer' : '桌面宠物自定义（自由点选数量与伙伴）';
    const closeBtn = document.createElement('button');
    closeBtn.type = 'button'; closeBtn.className = 'ag-mascot-modal-close'; closeBtn.textContent = '✕';
    closeBtn.onclick = closeMascotModal;
    hd.appendChild(title); hd.appendChild(closeBtn);
    modal.appendChild(hd);

    const presetsEl = document.createElement('div');
    presetsEl.className = 'ag-mascot-presets';
    const presets = [
      { spec: 'r:k1', zh: '仅小猫 (1只)', en: 'Cat Only (1)' },
      { spec: 'crab', zh: '经典双宠 (2只)', en: 'Dual (2)' },
      { spec: 'quad', zh: '四宠全员 (4只)', en: 'Quad (4)' },
      { spec: 'quad-minis', zh: '四宠 + 迷你蟹', en: 'All + Minis' },
      { spec: 'off', zh: '全部关闭', en: 'Off' },
    ];
    const presetBtns = [];
    for (const p of presets) {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'ag-mascot-chip'; b.textContent = en ? p.en : p.zh;
      b.onclick = () => { setPrefs({ mascot: p.spec }); renderModal(); };
      presetsEl.appendChild(b);
      presetBtns.push({ btn: b, spec: p.spec });
    }
    modal.appendChild(presetsEl);

    const listEl = document.createElement('div');
    listEl.className = 'ag-mascot-list';
    const species = [
      { key: 'k', icon: '🐱', zh: '小猫 (Gemini Cat)', en: 'Gemini Cat', subZh: '默认温柔伙伴，随 Gemini 联动', subEn: 'Gemini companion' },
      { key: 'c', icon: '🦀', zh: 'Clawd (Claude 橙蟹)', en: 'Claude Clawd', subZh: '经典像素螃蟹，随 Claude 联动', subEn: 'Claude mascot' },
      { key: 'd', icon: '🤖', zh: 'Codex (OpenAI 伙伴)', en: 'Codex Bot', subZh: '随 GPT / Codex 模型联动', subEn: 'OpenAI / Codex companion' },
      { key: 'w', icon: '🐳', zh: 'Deepy (DeepSeek 鲸鱼)', en: 'Deepy Whale', subZh: '喷水像素小鲸鱼', subEn: 'Pixel whale' },
      { key: 'minis', icon: '🐾', zh: '迷你小蟹群 (3 只)', en: 'Mini Crabs (3)', subZh: '输入框左下角巡逻小蟹堆', subEn: '3 small roaming crabs' },
    ];
    const cbs = {};
    for (const sp of species) {
      const row = document.createElement('label');
      row.className = 'ag-mascot-item';
      const left = document.createElement('div');
      left.className = 'ag-mascot-item-left';
      const ic = document.createElement('span'); ic.className = 'ag-mascot-item-icon'; ic.textContent = sp.icon;
      const info = document.createElement('div');
      const nm = document.createElement('div'); nm.className = 'ag-mascot-item-name'; nm.textContent = en ? sp.en : sp.zh;
      const sb = document.createElement('div'); sb.className = 'ag-mascot-item-sub'; sb.textContent = en ? sp.subEn : sp.subZh;
      info.appendChild(nm); info.appendChild(sb);
      left.appendChild(ic); left.appendChild(info);
      const cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.onchange = () => {
        const cur = parseRoster(getPrefs().mascot);
        cur[sp.key] = sp.key === 'minis' ? cb.checked : (cb.checked ? 1 : 0);
        setPrefs({ mascot: encodeRoster(cur) });
        renderModal();
      };
      row.appendChild(left); row.appendChild(cb);
      listEl.appendChild(row);
      cbs[sp.key] = cb;
    }
    modal.appendChild(listEl);

    const dragBar = document.createElement('div');
    dragBar.className = 'ag-mascot-presets';
    dragBar.style.alignItems = 'center';
    const dragTitle = document.createElement('span');
    dragTitle.style.fontSize = '11.5px';
    dragTitle.style.opacity = '0.8';
    dragTitle.textContent = en ? 'Drag Area:' : '拖动范围：';
    dragBar.appendChild(dragTitle);
    const dragBtns = [];
    for (const dOpt of [
      { val: 'default', zh: '默认区域', en: 'Default' },
      { val: 'window', zh: '全屏可拖 (松手弹回)', en: 'Full Screen (Spring Back)' }
    ]) {
      const db = document.createElement('button');
      db.type = 'button'; db.className = 'ag-mascot-chip'; db.textContent = en ? dOpt.en : dOpt.zh;
      db.onclick = () => { setPrefs({ mascotDrag: dOpt.val }); renderModal(); };
      dragBar.appendChild(db);
      dragBtns.push({ btn: db, val: dOpt.val });
    }
    modal.appendChild(dragBar);

    const footer = document.createElement('div');
    footer.className = 'ag-mascot-footer';
    const sumEl = document.createElement('span');
    const tipEl = document.createElement('span');
    tipEl.textContent = en ? 'Tip: ⌥ Option+Right-Click pet to open' : '提示：⌥ Option+右键宠物也可快速打开';
    footer.appendChild(sumEl); footer.appendChild(tipEl);
    modal.appendChild(footer);

    function renderModal() {
      const pAll = getPrefs();
      const curSpec = pAll.mascot || 'crab';
      const curDrag = pAll.mascotDrag === 'window' ? 'window' : 'default';
      const r = parseRoster(curSpec);
      for (const sp of species) cbs[sp.key].checked = sp.key === 'minis' ? Boolean(r.minis) : r[sp.key] > 0;
      for (const pb of presetBtns) pb.btn.setAttribute('data-active', curSpec === pb.spec ? 'true' : 'false');
      for (const db of dragBtns) db.btn.setAttribute('data-active', curDrag === db.val ? 'true' : 'false');
      const cnt = r.c + r.k + r.d + r.w;
      sumEl.textContent = cnt === 0 && !r.minis
        ? (en ? 'Hidden' : '已关闭')
        : (en ? `${cnt} Pet${cnt > 1 ? 's' : ''}${r.minis ? ' + 3 Minis' : ''}` : `已选 ${cnt} 只主宠${r.minis ? ' + 3 只迷你蟹' : ''}`);
    }

    backdrop.onclick = (ev) => { if (ev.target === backdrop) closeMascotModal(); };
    backdrop.appendChild(modal);
    document.body.appendChild(backdrop);
    renderModal();
  }
  const onOpenMascotModal = () => openMascotModal();
  document.addEventListener('__ag_v10_open_mascot_modal', onOpenMascotModal);
  cleanups.push(() => {
    document.removeEventListener('__ag_v10_open_mascot_modal', onOpenMascotModal);
    closeMascotModal();
  });
  window.__agOpenMascotModal = openMascotModal;

  // ── 4. Native Patch Update Window ─────────────────────────────────────────
  const UPDATE_MODAL_ID = 'ag-patch-update-modal';
  function getPatchUpdPrefs() {
    return typeof window.__ag_v10_get_patch_update_prefs === 'function'
      ? window.__ag_v10_get_patch_update_prefs()
      : { autoCheck: true, ignoredVersion: '' };
  }
  function setPatchUpdPrefs(p) {
    if (typeof window.__ag_v10_set_patch_update_prefs === 'function') {
      window.__ag_v10_set_patch_update_prefs(p);
    }
  }
  function invokePatchUpd(ch, payload, timeoutMs) {
    return typeof window.__ag_v10_invoke_native === 'function'
      ? window.__ag_v10_invoke_native(ch, payload, timeoutMs || 15000)
      : Promise.resolve({ ok: false, error: 'bridge-unavailable' });
  }
  function closePatchUpdateModal() { document.getElementById(UPDATE_MODAL_ID)?.remove?.(); }
  function cleanReleaseNotesText(rawNotes) {
    const s = String(rawNotes || '').trim();
    if (!s) return '';
    return s
      .replace(/\r\n/g, '\n')
      .replace(/```[\s\S]*?```/g, (m) => m.replace(/```\w*\n?/g, '').trim())
      .replace(/^#{1,6}\s*/gm, '')
      .replace(/\*\*([^*]+)\*\*/g, '$1')
      .replace(/`([^`]+)`/g, '$1')
      .slice(0, 2200);
  }
  function formatPubDate(raw) {
    if (!raw) return '';
    try {
      const d = new Date(raw);
      return Number.isNaN(d.getTime()) ? '' : d.toISOString().slice(0, 10);
    } catch { return ''; }
  }

  let activeUpdateModalControls = null;
  function openPatchUpdateModal(initialInfo, opts = {}) {
    closePatchUpdateModal();
    const en = isEn();
    const backdrop = document.createElement('div');
    backdrop.id = UPDATE_MODAL_ID;
    backdrop.className = 'ag-mascot-modal-backdrop';
    backdrop.setAttribute('data-ag-no-i18n', '1');
    backdrop.setAttribute('data-ag-no-ctx', '1');

    const modal = document.createElement('div');
    modal.className = 'ag-mascot-modal ag-update-modal';
    modal.setAttribute('role', 'dialog');

    const hd = document.createElement('div');
    hd.className = 'ag-mascot-modal-hd';
    const title = document.createElement('span');
    title.className = 'ag-mascot-modal-title';
    title.textContent = en ? 'Antigravity Patch Update' : 'Antigravity 汉化增强补丁更新';
    const closeBtn = document.createElement('button');
    closeBtn.type = 'button'; closeBtn.className = 'ag-mascot-modal-close'; closeBtn.textContent = '✕';
    hd.appendChild(title); hd.appendChild(closeBtn);
    modal.appendChild(hd);

    const verRow = document.createElement('div');
    verRow.className = 'ag-update-ver-row';
    const verLeft = document.createElement('span');
    const verPill = document.createElement('span');
    verPill.className = 'ag-update-pill';
    verRow.appendChild(verLeft); verRow.appendChild(verPill);
    modal.appendChild(verRow);

    const notesEl = document.createElement('div');
    notesEl.className = 'ag-update-notes';
    modal.appendChild(notesEl);

    const progWrap = document.createElement('div');
    progWrap.className = 'ag-update-prog-wrap';
    progWrap.style.display = 'none';
    const progBar = document.createElement('div');
    progBar.className = 'ag-update-prog-bar';
    const progFill = document.createElement('div');
    progFill.className = 'ag-update-prog-fill';
    progBar.appendChild(progFill);
    const progText = document.createElement('div');
    progText.className = 'ag-update-prog-text';
    progWrap.appendChild(progBar); progWrap.appendChild(progText);
    modal.appendChild(progWrap);

    const errEl = document.createElement('div');
    errEl.className = 'ag-update-err';
    errEl.style.display = 'none';
    modal.appendChild(errEl);

    const actionsEl = document.createElement('div');
    actionsEl.className = 'ag-update-actions';
    const leftActs = document.createElement('div');
    leftActs.className = 'ag-update-actions-group';
    const rightActs = document.createElement('div');
    rightActs.className = 'ag-update-actions-group';

    const skipBtn = document.createElement('button');
    skipBtn.type = 'button'; skipBtn.className = 'ag-update-btn';
    skipBtn.textContent = en ? 'Skip Version' : '忽略此版本';
    const ghBtn = document.createElement('button');
    ghBtn.type = 'button'; ghBtn.className = 'ag-update-btn';
    ghBtn.textContent = en ? 'GitHub Release' : '查看 GitHub';
    leftActs.appendChild(skipBtn); leftActs.appendChild(ghBtn);

    const laterBtn = document.createElement('button');
    laterBtn.type = 'button'; laterBtn.className = 'ag-update-btn';
    laterBtn.textContent = en ? 'Close' : '稍后提醒';
    const mainBtn = document.createElement('button');
    mainBtn.type = 'button'; mainBtn.className = 'ag-update-btn ag-update-btn-primary';
    rightActs.appendChild(laterBtn); rightActs.appendChild(mainBtn);
    actionsEl.appendChild(leftActs); actionsEl.appendChild(rightActs);
    modal.appendChild(actionsEl);

    backdrop.appendChild(modal);
    document.body.appendChild(backdrop);

    let state = {
      phase: initialInfo ? 'loaded' : 'checking',
      info: initialInfo || null,
      pct: 0,
      error: ''
    };

    const canDismiss = () => state.phase !== 'downloading' && state.phase !== 'extracting' && state.phase !== 'verifying';
    const doClose = () => {
      if (!canDismiss()) return;
      activeUpdateModalControls = null;
      closePatchUpdateModal();
    };
    closeBtn.onclick = doClose;
    laterBtn.onclick = doClose;
    backdrop.onclick = (ev) => { if (ev.target === backdrop) doClose(); };

    ghBtn.onclick = () => {
      const targetUrl = state.info?.releasePageUrl || 'https://github.com/ChipsWang1226/antigravity-zh-enhanced/releases';
      void invokePatchUpd('v10:patch-update:open-url', { url: targetUrl }, 5000);
    };

    skipBtn.onclick = () => {
      const verToSkip = String(state.info?.latestVersion || state.info?.latestTag || '').trim();
      if (verToSkip) setPatchUpdPrefs({ ignoredVersion: verToSkip });
      doClose();
    };

    function render() {
      const info = state.info;
      const busy = !canDismiss();
      closeBtn.disabled = busy;
      laterBtn.disabled = busy;
      laterBtn.textContent = state.phase === 'ready'
        ? (en ? 'Later' : '稍后手动重启')
        : (info && !info.hasUpdate ? (en ? 'Close' : '关闭') : (en ? 'Later' : '稍后提醒'));

      if (state.error) {
        errEl.style.display = 'block';
        errEl.textContent = state.error;
      } else {
        errEl.style.display = 'none';
      }

      if (state.phase === 'checking') {
        verLeft.textContent = en ? 'Checking GitHub Releases…' : '正在检查 GitHub 最新版本…';
        verPill.textContent = '__PATCH_DISPLAY__';
        notesEl.textContent = en ? 'Fetching latest release notes…' : '正在获取版本信息与更新说明，请稍候…';
        progWrap.style.display = 'none';
        skipBtn.style.display = 'none';
        mainBtn.disabled = true;
        mainBtn.textContent = en ? 'Checking…' : '检查中…';
        return;
      }

      if (!info || !info.ok) {
        verLeft.textContent = en ? 'Could not reach GitHub Releases' : '检查更新失败（网络或访问受限）';
        verPill.textContent = '__PATCH_DISPLAY__';
        notesEl.textContent = en
          ? 'Please check your internet connection or open the GitHub Releases page directly.'
          : '无法连接到 GitHub 检查更新，请检查网络或点击左侧「查看 GitHub」手动查看最新版。';
        progWrap.style.display = 'none';
        skipBtn.style.display = 'none';
        mainBtn.disabled = false;
        mainBtn.textContent = en ? 'Retry' : '重新检查';
        return;
      }

      const curDisp = info.currentDisplay || '__PATCH_DISPLAY__';
      const newDisp = info.latestDisplay || '';
      const pubDate = formatPubDate(info.publishedAt);
      if (info.hasUpdate) {
        verLeft.textContent = (en ? 'New version available' : '发现新版本') + (pubDate ? ` (${pubDate})` : '');
        verPill.textContent = `${curDisp} → ${newDisp}`;
        notesEl.textContent = cleanReleaseNotesText(info.notes) || (en ? 'Visit GitHub Release for details.' : '请点击「查看 GitHub」浏览完整更新日志。');
        skipBtn.style.display = state.phase === 'loaded' ? '' : 'none';
      } else {
        verLeft.textContent = en ? 'You are up to date' : '当前已是最新版本';
        verPill.textContent = curDisp;
        notesEl.textContent = (newDisp ? (en ? `Latest release on GitHub: ${newDisp}\n\n` : `GitHub 最新发布版本：${newDisp}\n\n`) : '') + (cleanReleaseNotesText(info.notes) || '');
        skipBtn.style.display = 'none';
      }

      if (state.phase === 'downloading' || state.phase === 'extracting' || state.phase === 'verifying' || state.phase === 'ready' || state.phase === 'restarting') {
        progWrap.style.display = 'block';
        progFill.style.width = `${Math.max(8, Math.min(100, Number(state.pct) || 15))}%`;
        const phaseLabels = {
          downloading: en ? 'Downloading release archive from GitHub…' : '正在从 GitHub 下载更新压缩包…',
          extracting: en ? 'Extracting archive & checking files…' : '正在解压更新包并检查文件结构…',
          verifying: en ? 'Verifying Python patcher integrity…' : '正在校验更新脚本完整性…',
          ready: en ? 'Ready! Click Restart & Install to apply the new patch and reopen Antigravity.' : '更新包已就绪！点击「立即重启并完成更新」将自动安装并重新打开客户端。',
          restarting: en ? 'Closing Antigravity and applying patch…' : '正在退出并自动应用新版本补丁…'
        };
        progText.textContent = phaseLabels[state.phase] || '';
      } else {
        progWrap.style.display = 'none';
      }

      if (state.phase === 'ready') {
        mainBtn.disabled = false;
        mainBtn.textContent = en ? 'Restart & Install Now' : '立即重启并完成更新';
      } else if (state.phase === 'restarting') {
        mainBtn.disabled = true;
        mainBtn.textContent = en ? 'Restarting…' : '正在重启…';
      } else if (busy) {
        mainBtn.disabled = true;
        mainBtn.textContent = en ? 'Updating…' : '正在更新…';
      } else if (info.hasUpdate) {
        mainBtn.disabled = false;
        mainBtn.textContent = en ? 'Download & Update' : '一键下载并更新';
      } else {
        mainBtn.disabled = false;
        mainBtn.textContent = en ? 'Check Again' : '重新检查';
      }
    }

    async function doCheck(forceCheck) {
      state.phase = 'checking';
      state.error = '';
      render();
      const res = await invokePatchUpd('v10:patch-update:check', { force: Boolean(forceCheck) }, 15000);
      state.info = res;
      state.phase = 'loaded';
      if (res && res.ok) {
        window.__ag_v10_last_patch_update = res;
        document.dispatchEvent(new CustomEvent('__ag_v10_patch_update_status', { detail: JSON.stringify(res) }));
      } else {
        state.error = String((res && res.error) || 'network_error');
      }
      render();
    }

    mainBtn.onclick = async () => {
      if (state.phase === 'ready') {
        state.phase = 'restarting';
        state.error = '';
        render();
        const r = await invokePatchUpd('v10:patch-update:apply-restart', {}, 8000);
        if (!r || !r.ok) {
          state.phase = 'ready';
          state.error = String((r && r.error) || 'Failed to restart');
          render();
        }
        return;
      }
      if (!state.info || !state.info.ok || !state.info.hasUpdate) {
        void doCheck(true);
        return;
      }
      state.phase = 'downloading';
      state.pct = 15;
      state.error = '';
      render();
      const stRes = await invokePatchUpd('v10:patch-update:stage', {
        latestTag: state.info.latestTag,
        latestVersion: state.info.latestVersion,
        downloadUrl: state.info.downloadUrl
      }, 65000);
      if (stRes && stRes.ok && stRes.ready) {
        state.phase = 'ready';
        state.pct = 100;
        render();
      } else {
        state.phase = 'loaded';
        state.pct = 0;
        state.error = String((stRes && stRes.error) || (en ? 'Download failed' : '下载或校验失败'));
        render();
      }
    };

    activeUpdateModalControls = {
      onProgress(p) {
        if (!p || typeof p !== 'object') return;
        if (p.phase && ['downloading', 'extracting', 'verifying', 'ready'].includes(p.phase)) {
          state.phase = p.phase;
        }
        if (typeof p.pct === 'number') state.pct = p.pct;
        render();
      }
    };

    if (!initialInfo || opts.manual) {
      void doCheck(Boolean(opts.manual));
    } else {
      render();
    }
  }

  const SIDEBAR_BADGE_ID = 'ag-sidebar-update-badge';
  let badgeObs = null;
  let badgeObsTimer = null;

  function shouldShowPatchUpdateBadge(info) {
    if (window.__ag_v10_enable_patch_update === false) return false;
    const upd = info || window.__ag_v10_last_patch_update;
    if (!upd || !upd.ok || !upd.hasUpdate) return false;
    const prefs = getPatchUpdPrefs();
    if (prefs.autoCheck === false) return false;
    if (prefs.ignoredVersion && (prefs.ignoredVersion === upd.latestVersion || prefs.ignoredVersion === upd.latestTag)) {
      return false;
    }
    return true;
  }

  function syncPatchUpdateBadges() {
    const show = shouldShowPatchUpdateBadge();
    const en = isEn();

    const settingsBtn = document.querySelector('[data-testid="settings-button"]');
    if (settingsBtn) {
      let badge = document.getElementById(SIDEBAR_BADGE_ID);
      if (show) {
        if (!badge) {
          badge = document.createElement('span');
          badge.id = SIDEBAR_BADGE_ID;
          badge.className = 'ag-sidebar-update-badge';
          badge.setAttribute('data-ag-no-i18n', '1');
          const dot = document.createElement('span');
          dot.className = 'ag-upd-dot';
          const txt = document.createElement('span');
          txt.className = 'ag-upd-badge-txt';
          badge.appendChild(dot);
          badge.appendChild(txt);
        }
        const txtEl = badge.querySelector('.ag-upd-badge-txt');
        const wantTxt = en ? 'New' : '新版';
        if (txtEl && txtEl.textContent !== wantTxt) txtEl.textContent = wantTxt;
        let isCompact = false;
        try {
          const w = settingsBtn.getBoundingClientRect?.().width || 0;
          if (w > 0 && w < 120) isCompact = true;
        } catch (_) {}
        if (isCompact) badge.setAttribute('data-compact', '1');
        else badge.removeAttribute('data-compact');
        if (badge.parentElement !== settingsBtn) settingsBtn.appendChild(badge);
      } else if (badge) {
        badge.remove();
      }
    } else if (!show) {
      document.getElementById(SIDEBAR_BADGE_ID)?.remove?.();
    }

    const navAppear =
      document.querySelector('[data-testid="settings-nav-item-Appearance"]') ||
      document.querySelector('[data-testid="settings-nav-item-appearance"]');
    if (navAppear) {
      let navDot = navAppear.querySelector('[data-ag-patch-nav-dot="1"]');
      if (show) {
        if (!navDot) {
          navDot = document.createElement('span');
          navDot.className = 'ag-upd-dot ag-nav-upd-dot';
          navDot.setAttribute('data-ag-patch-nav-dot', '1');
          navDot.setAttribute('data-ag-no-i18n', '1');
          navAppear.appendChild(navDot);
        }
      } else if (navDot) {
        navDot.remove();
      }
    }

    if (show) {
      if (!badgeObs && typeof MutationObserver === 'function' && document.body) {
        badgeObs = new MutationObserver(() => {
          if (badgeObsTimer) return;
          badgeObsTimer = setTimeout(() => {
            badgeObsTimer = null;
            syncPatchUpdateBadges();
          }, 120);
        });
        badgeObs.observe(document.body, { childList: true, subtree: true });
      }
    } else if (badgeObs) {
      try { badgeObs.disconnect(); } catch (_) {}
      badgeObs = null;
      if (badgeObsTimer) { clearTimeout(badgeObsTimer); badgeObsTimer = null; }
    }
  }

  function handleIncomingPatchUpdate(info) {
    if (!info || !info.ok) return;
    window.__ag_v10_last_patch_update = info;
    document.dispatchEvent(new CustomEvent('__ag_v10_patch_update_status', { detail: JSON.stringify(info) }));
    syncPatchUpdateBadges();
  }

  const onOpenPatchUpdateModal = (ev) => {
    let manual = false;
    try {
      const d = typeof ev.detail === 'string' ? JSON.parse(ev.detail) : ev.detail;
      manual = Boolean(d && d.manual);
    } catch (_) {}
    openPatchUpdateModal(manual ? null : (window.__ag_v10_last_patch_update || null), { manual });
  };
  const onPatchUpdateAvailableEv = (ev) => {
    try {
      const d = typeof ev.detail === 'string' ? JSON.parse(ev.detail) : ev.detail;
      handleIncomingPatchUpdate(d);
    } catch (_) {}
  };
  const onPatchUpdatePrefsSyncEv = () => {
    syncPatchUpdateBadges();
  };
  const onPatchUpdateProgressEv = (ev) => {
    try {
      const d = typeof ev.detail === 'string' ? JSON.parse(ev.detail) : ev.detail;
      if (activeUpdateModalControls) activeUpdateModalControls.onProgress(d);
    } catch (_) {}
  };
  const onPatchUpdateModuleSyncEv = (ev) => {
    try {
      const d = typeof ev.detail === 'string' ? JSON.parse(ev.detail) : ev.detail;
      if (d && typeof d.enabled === 'boolean') {
        window.__ag_v10_enable_patch_update = d.enabled;
        if (!d.enabled) closePatchUpdateModal();
        syncPatchUpdateBadges();
      }
    } catch (_) {}
  };
  document.addEventListener('__ag_v10_open_patch_update_modal', onOpenPatchUpdateModal);
  document.addEventListener('__ag_v10_patch_update_available', onPatchUpdateAvailableEv);
  document.addEventListener('__ag_v10_patch_update_prefs_sync', onPatchUpdatePrefsSyncEv);
  document.addEventListener('__ag_v10_lang_changed', onPatchUpdatePrefsSyncEv);
  document.addEventListener('__ag_v10_patch_update_module_sync', onPatchUpdateModuleSyncEv);
  document.addEventListener('__ag_v10_patch_update_progress', onPatchUpdateProgressEv);
  const patchCheckBootTimer = setTimeout(() => {
    if (window.__ag_v10_enable_patch_update === false) return;
    const prefs = getPatchUpdPrefs();
    if (prefs.autoCheck === false) return;
    void invokePatchUpd('v10:patch-update:check', { force: false }, 15000).then((res) => {
      handleIncomingPatchUpdate(res);
    });
  }, 5500);
  cleanups.push(() => {
    clearTimeout(patchCheckBootTimer);
    if (badgeObsTimer) { clearTimeout(badgeObsTimer); badgeObsTimer = null; }
    if (badgeObs) { try { badgeObs.disconnect(); } catch (_) {} badgeObs = null; }
    document.removeEventListener('__ag_v10_open_patch_update_modal', onOpenPatchUpdateModal);
    document.removeEventListener('__ag_v10_patch_update_available', onPatchUpdateAvailableEv);
    document.removeEventListener('__ag_v10_patch_update_prefs_sync', onPatchUpdatePrefsSyncEv);
    document.removeEventListener('__ag_v10_lang_changed', onPatchUpdatePrefsSyncEv);
    document.removeEventListener('__ag_v10_patch_update_module_sync', onPatchUpdateModuleSyncEv);
    document.removeEventListener('__ag_v10_patch_update_progress', onPatchUpdateProgressEv);
    document.getElementById(SIDEBAR_BADGE_ID)?.remove?.();
    document.querySelectorAll('[data-ag-patch-nav-dot="1"]').forEach((n) => n.remove());
    closePatchUpdateModal();
  });
  window.__agOpenPatchUpdateModal = openPatchUpdateModal;
  window.__agSyncPatchUpdateBadges = syncPatchUpdateBadges;

  // ── 5. Native Ambient Seasonal Effects & Pet Footprints (1:1 Official Snow & Frost Replica) ───
  const VALID_AMBIENT_SET = { off: 1, snow: 1, stardust: 1, sakura: 1, autumn: 1 };
  const VALID_SCOPE_SET = { column: 1, official: 1, fullscreen: 1 };
  const AMBIENT_COUNTS = { snow: 44, stardust: 28, sakura: 22, autumn: 22 };
  const normalizeAmbient = (v) => {
    const s = String(v || '').trim().toLowerCase();
    return VALID_AMBIENT_SET[s] ? s : 'off';
  };
  const normalizeAmbientScope = (v) => {
    const s = String(v || '').trim().toLowerCase();
    return VALID_SCOPE_SET[s] ? s : 'column';
  };
  const clamp01 = (v) => Math.max(0, Math.min(1, v));
  const mulberry32 = (seed) => {
    let b = seed | 0;
    return () => {
      b = (b + 1831565813) | 0;
      let c = Math.imul(b ^ (b >>> 15), 1 | b);
      c ^= c + Math.imul(c ^ (c >>> 7), 61 | c);
      return ((c ^ (c >>> 14)) >>> 0) / 4294967296;
    };
  };
  const setupHiDpiCanvas = (canvas, w, h) => {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const cw = Math.max(0, w);
    const ch = Math.max(0, h);
    const pw = Math.max(1, Math.round(cw * dpr));
    const ph = Math.max(1, Math.round(ch * dpr));
    if (canvas.width !== pw) canvas.width = pw;
    if (canvas.height !== ph) canvas.height = ph;
    const wPx = `${cw}px`;
    const hPx = `${ch}px`;
    if (canvas.style.width !== wPx) canvas.style.width = wPx;
    if (canvas.style.height !== hPx) canvas.style.height = hPx;
    const ctx = typeof canvas.getContext === 'function' ? canvas.getContext('2d') : null;
    if (!ctx) return null;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return ctx;
  };

  // Official Holiday Frost procedural crystal engine (top-right + bottom-left haze, specks, fractal ferns, rim arc)
  const OFFICIAL_FROST_DENOM = 175 * (1 + 0.36);
  const OFFICIAL_FROST_DARK = {
    hazeRgb: '196,224,255',
    hazeAlpha0: 0.13,
    hazeAlpha1: 0.05,
    speckRgb: '230,242,255',
    speckAlphaScale: 1,
    fernRgb: '226,240,255',
    fernAlphaScale: 1,
    rimRgb: '235,246,255',
    rimAlpha: 0.42
  };
  const OFFICIAL_FROST_LIGHT = {
    hazeRgb: '110,162,218',
    hazeAlpha0: 0.14,
    hazeAlpha1: 0.055,
    speckRgb: '74,128,188',
    speckAlphaScale: 0.85,
    fernRgb: '62,118,182',
    fernAlphaScale: 1.05,
    rimRgb: '92,152,216',
    rimAlpha: 0.42
  };
  const OFFICIAL_SNOW_DARK = {
    flakeRgb: '255,255,255',
    flakeAlphaScale: 1,
    puffRgb: '255,255,255',
    puffAlphaScale: 0.85,
    driftTopRgba: 'rgba(255,255,255,0.98)',
    driftBottomRgba: 'rgba(206,224,246,0.95)',
    driftStrokeRgba: ''
  };
  const OFFICIAL_SNOW_LIGHT = {
    flakeRgb: '110,162,218',
    flakeAlphaScale: 0.85,
    puffRgb: '92,152,216',
    puffAlphaScale: 0.78,
    driftTopRgba: 'rgba(235,245,255,0.98)',
    driftBottomRgba: 'rgba(168,204,240,0.92)',
    driftStrokeRgba: 'rgba(92,152,216,0.38)'
  };
  const frostSpeckCache = new Map();
  const frostFernCache = new Map();
  const lruGet = (map, key) => {
    const val = map.get(key);
    if (val !== undefined) {
      map.delete(key);
      map.set(key, val);
    }
    return val;
  };
  const lruSet = (map, key, val) => {
    if (map.size >= 16) {
      const oldest = map.keys().next().value;
      if (oldest !== undefined) map.delete(oldest);
    }
    map.set(key, val);
  };
  const frostTargetFromTextLen = (len) => 1 - Math.min(1, Math.max(0, Number(len) || 0) / 24) * 0.94;
  const parseCornerRadius = (cs, prop) => {
    const v = cs ? Number.parseFloat(cs[prop]) : NaN;
    return Number.isFinite(v) && v > 0 ? v : 20;
  };
  function getFrostGeometry(seed, scale, cornerR) {
    const baseKey = `${seed}:${scale.toFixed(3)}`;
    let specks = lruGet(frostSpeckCache, baseKey);
    if (!specks) {
      const maxR = 175 * scale;
      const rng = mulberry32(seed);
      const count = Math.round(1300 * scale);
      specks = [];
      for (let i = 0; i < count; i++) {
        const d = Math.pow(rng(), 1.7) * maxR;
        const ang = (rng() * Math.PI) / 2;
        const p = rng();
        const big = rng() < 0.08;
        specks.push({
          x: Math.cos(ang) * d,
          y: Math.sin(ang) * d,
          d,
          baseAlpha: 0.05 + p * 0.3,
          size: big ? 1.4 : 0.8
        });
      }
      lruSet(frostSpeckCache, baseKey, specks);
    }
    const fernKey = `${baseKey}:${cornerR.toFixed(1)}`;
    let ferns = lruGet(frostFernCache, fernKey);
    if (!ferns) {
      const rng = mulberry32(seed + 99);
      const raw = [];
      for (let h = cornerR - 2; h < 150 * scale; h += 9 + rng() * 7) {
        raw.push({ x: h, y: 0, a: Math.PI / 2 + (rng() - 0.5) * 0.9, d: h });
      }
      for (let h = cornerR - 2; h < 84 * scale + 12; h += 9 + rng() * 7) {
        raw.push({ x: 0, y: h, a: (rng() - 0.5) * 0.9, d: h * 1.7 });
      }
      for (let h = 0; h < 2; h++) {
        const k = Math.PI + ((h + 0.5) / 2) * (Math.PI / 2);
        raw.push({
          x: cornerR + Math.cos(k) * cornerR,
          y: cornerR + Math.sin(k) * cornerR,
          a: k + Math.PI + (rng() - 0.5) * 0.4,
          d: 30 * scale
        });
      }
      ferns = raw.map((m, idx) => {
        const near = 1 - clamp01(m.d / (150 * scale));
        const len = (5 + 24 * Math.pow(near, 1.3)) * Math.pow(scale, 0.5) * (0.6 + rng() * 0.7);
        return {
          seed: seed * 13 + idx * 101,
          x: m.x,
          y: m.y,
          a: m.a,
          len,
          near,
          baseAlpha: 0.1 + 0.3 * near
        };
      });
      lruSet(frostFernCache, fernKey, ferns);
    }
    return { specks, ferns };
  }
  function drawFrostFern(ctx, seed, x0, y0, angle, len, depth, baseAlpha, progress) {
    if (progress <= 0 || len < 2.5) return;
    const rng = mulberry32(seed);
    const steps = Math.max(3, Math.round(len / 4.5));
    const stepLen = len / steps;
    let qx = x0;
    let qy = y0;
    let ang = angle;
    for (let d = 1; d <= steps; d++) {
      ang += (rng() - 0.5) * 0.16;
      const t = d / steps;
      const prevT = (d - 1) / steps;
      const u = rng();
      const c = rng();
      const nx = qx + Math.cos(ang) * stepLen;
      const ny = qy + Math.sin(ang) * stepLen;
      if (prevT < progress) {
        const segFrac = clamp01((progress - prevT) * steps);
        ctx.globalAlpha = clamp01(baseAlpha * (1 - t * 0.7));
        ctx.lineWidth = Math.max(0.45, (1.05 - depth * 0.28) * (1 - t * 0.45));
        ctx.beginPath();
        ctx.moveTo(qx, qy);
        ctx.lineTo(qx + (nx - qx) * segFrac, qy + (ny - qy) * segFrac);
        ctx.stroke();
        if ((depth < 1 || (depth < 2 && len > 13)) && d < steps && segFrac >= 1) {
          const subLen = len * 0.36 * (1 - t * 0.8) * (0.7 + u * 0.6);
          const subProg = clamp01(((progress - t) / (1 - t + 0.001)) * 1.15);
          const subSeed = (seed * 31 + d * 7) % 2147483000;
          drawFrostFern(ctx, subSeed + 1, nx, ny, ang + 0.95, subLen, depth + 1, baseAlpha * 0.8, subProg);
          drawFrostFern(ctx, subSeed + 2, nx, ny, ang - 0.95, subLen * (0.6 + c * 0.6), depth + 1, baseAlpha * 0.8, subProg);
        }
      }
      qx = nx;
      qy = ny;
    }
  }
  function drawFrostCorner(ctx, tx, ty, sx, sy, scale, seed, grow, cornerR, pal) {
    const rad = 175 * scale * (0.25 + 0.75 * grow);
    if (rad <= 1) return;
    const r = Math.max(1, Math.min(cornerR, rad));
    const geom = getFrostGeometry(seed, scale, r);
    ctx.save();
    ctx.translate(tx, ty);
    ctx.scale(sx, sy);
    const haze = ctx.createRadialGradient(0, 0, 0, 0, 0, rad);
    haze.addColorStop(0, `rgba(${pal.hazeRgb},${pal.hazeAlpha0 * grow})`);
    haze.addColorStop(0.45, `rgba(${pal.hazeRgb},${pal.hazeAlpha1 * grow})`);
    haze.addColorStop(1, `rgba(${pal.hazeRgb},0)`);
    ctx.fillStyle = haze;
    ctx.fillRect(0, 0, rad, rad);

    const maxSpeckA = 0.35 * pal.speckAlphaScale * grow;
    if (maxSpeckA > 0.002) {
      const buckets = [[], [], [], [], [], [], [], []];
      for (let i = 0; i < geom.specks.length; i++) {
        const sp = geom.specks[i];
        if (sp.d > rad) continue;
        const idx = Math.min(7, Math.floor((((1 - sp.d / rad) * sp.baseAlpha * pal.speckAlphaScale * grow) / maxSpeckA) * 8));
        if (idx >= 0) buckets[idx].push(sp);
      }
      ctx.fillStyle = `rgb(${pal.speckRgb})`;
      for (let b = 0; b < 8; b++) {
        const list = buckets[b];
        if (!list.length) continue;
        ctx.globalAlpha = clamp01(((b + 0.5) / 8) * maxSpeckA);
        for (let i = 0; i < list.length; i++) {
          const sp = list[i];
          ctx.fillRect(sp.x, sp.y, sp.size, sp.size);
        }
      }
    }

    ctx.strokeStyle = `rgb(${pal.fernRgb})`;
    for (let i = 0; i < geom.ferns.length; i++) {
      const f = geom.ferns[i];
      drawFrostFern(ctx, f.seed, f.x, f.y, f.a, f.len, 0, f.baseAlpha * pal.fernAlphaScale, clamp01(grow * 1.7 - (1 - f.near) * 0.7));
    }

    ctx.globalAlpha = 1;
    const rim = ctx.createRadialGradient(0, 0, 0, 0, 0, rad * 0.9);
    rim.addColorStop(0, `rgba(${pal.rimRgb},${pal.rimAlpha * grow})`);
    rim.addColorStop(1, `rgba(${pal.rimRgb},0)`);
    ctx.strokeStyle = rim;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(rad, 0.5);
    ctx.lineTo(r, 0.5);
    ctx.arc(r, r, Math.max(0.5, r - 0.5), -Math.PI / 2, Math.PI, true);
    ctx.lineTo(0.5, rad);
    ctx.stroke();
    ctx.restore();
  }
  function drawOfficialFrost(ctx, width, height, grow, topRightR, bottomLeftR, pal) {
    ctx.clearRect(0, 0, width, height);
    if (grow < 0.01 || width <= 0 || height <= 0) return;
    const scale = Math.min(1, (width * 0.92) / OFFICIAL_FROST_DENOM);
    if (scale <= 0) return;
    drawFrostCorner(ctx, width, 0, -1, 1, scale, 7, grow, topRightR, pal);
    drawFrostCorner(ctx, 0, height, 1, -1, 0.36 * scale, 23, grow, bottomLeftR, pal);
  }

  // Official Holiday Snow simulation (accumulating multi-sine ridge + R=26 rounded corner hug + flakes + puffs)
  function createOfficialSnowSim() {
    const rng = mulberry32(5);
    const flakes = [];
    const puffs = [];
    let width = 0;
    let height = 0;
    let ridge = { x: 0, y: 0, w: 0 };
    let ctxFrac = 0;
    let curH = new Float32Array(0);
    let targetH = new Float32Array(0);
    let cornerDrop = new Float32Array(0);
    let pathDirty = true;
    let cachedPath = null;
    let cachedGrad = null;
    let cachedGradCtx = null;
    let cachedGradPal = null;
    let cachedGradY = -1;

    const rebuildTargets = (len) => {
      const amp = 3.2 + 8.8 * Math.pow(clamp01(ctxFrac), 1.8);
      for (let i = 0; i < len; i++) {
        const taper = clamp01((Math.min(i, len - 1 - i) - 16) / 22);
        targetH[i] = Math.max(0.3, amp * (0.72 + 0.16 * Math.sin(i * 0.045 + 1) + 0.08 * Math.sin(i * 0.13 + 4) + 0.04 * Math.sin(i * 0.31))) * taper;
      }
    };
    const resetFlake = (fl, fromTop) => {
      fl.x = rng() * width;
      fl.y = fromTop ? -4 : rng() * Math.max(1, ridge.y);
      fl.vy = 13 + rng() * 16;
      fl.r = 0.6 + rng();
      fl.a = 0.35 + rng() * 0.5;
      fl.sw = 0.6 + rng() * 1.2;
      fl.ph = rng() * 6.28;
      return fl;
    };
    const spawnPuffs = (count, retain, scaleAll = false) => {
      const len = curH.length;
      if (len <= 24) return;
      for (let i = 0; i < len; i++) {
        if (scaleAll) {
          curH[i] *= retain;
        } else {
          const tgt = targetH[i];
          if (curH[i] > tgt) curH[i] = tgt + (curH[i] - tgt) * retain;
        }
      }
      pathDirty = true;
      for (let i = 0; i < count; i++) {
        const idx = 12 + Math.floor(rng() * (len - 24));
        puffs.push({
          x: ridge.x + idx,
          y: ridge.y + cornerDrop[idx] - curH[idx] - 1,
          vx: (rng() - 0.5) * 46,
          vy: -(8 + rng() * 30),
          life: 0,
          max: 0.7 + rng() * 0.6,
          r: 0.7 + rng() * 0.9
        });
      }
    };
    const depositAt = (idx, radius) => {
      const len = curH.length;
      if (len <= 32 || idx <= 8 || idx >= len - 8) return false;
      let changed = false;
      for (let d = -5; d <= 5; d++) {
        const n = idx + d;
        if (n >= 0 && n < len) {
          const cap = targetH[n] + 2.4 * clamp01((Math.min(n, len - 1 - n) - 16) / 22);
          const next = Math.min(cap, curH[n] + 0.3 * radius * Math.exp((-d * d) / 8));
          if (next > curH[n]) {
            curH[n] = next;
            changed = true;
          }
        }
      }
      if (changed) pathDirty = true;
      return changed;
    };

    return {
      resize(w, h, nextRidge) {
        width = w;
        height = h;
        ridge = nextRidge;
        const len = Math.max(2, Math.round(ridge.w));
        if (len !== curH.length) {
          curH = new Float32Array(len);
          targetH = new Float32Array(len);
          cornerDrop = new Float32Array(len);
          rebuildTargets(len);
          for (let i = 0; i < len; i++) {
            curH[i] = targetH[i];
            const edge = Math.min(i, len - 1 - i);
            if (edge >= 26) {
              cornerDrop[i] = 0;
            } else {
              const dx = 26 - edge;
              cornerDrop[i] = 26 - Math.sqrt(Math.max(0, 676 - dx * dx));
            }
          }
        }
        pathDirty = true;
        if (flakes.length === 0 && width > 0 && height > 0) {
          for (let i = 0; i < 44; i++) {
            flakes.push(resetFlake({ x: 0, y: 0, vy: 0, r: 0, a: 0, sw: 0, ph: 0 }, false));
          }
        }
      },
      setContextFraction(frac, opts) {
        const next = clamp01(frac);
        const prev = ctxFrac;
        const compacted = Boolean(opts && opts.compacted) || prev - next >= 0.15;
        ctxFrac = next;
        const len = curH.length;
        if (len > 0) {
          rebuildTargets(len);
          if (opts && opts.snap) {
            for (let i = 0; i < len; i++) curH[i] = targetH[i];
            pathDirty = true;
          } else if (compacted) {
            spawnPuffs(28, 0.15, true);
          }
        }
      },
      getContextFraction() { return ctxFrac; },
      getRidgeSurfaceOffset(hostRelX) {
        const len = curH.length;
        if (len <= 32) return { valid: false, drop: 0, height: 3.2 };
        const idx = Math.round(hostRelX + 5);
        if (idx < 16 || idx >= len - 16) return { valid: false, drop: 0, height: 3.2 };
        return { valid: true, drop: cornerDrop[idx], height: curH[idx], idx };
      },
      depositAtHostX(hostRelX, radius) {
        const idx = Math.round(hostRelX + 5);
        return depositAt(idx, radius);
      },
      puff(count, retain, scaleAll = false) { spawnPuffs(count, retain, scaleAll); },
      spawnPetKick(hostRelX, dir) {
        const len = curH.length;
        if (len <= 32) return;
        const idx = Math.max(16, Math.min(len - 17, Math.round(hostRelX + 5)));
        puffs.push({
          x: ridge.x + idx,
          y: ridge.y + cornerDrop[idx] - curH[idx] - 0.5,
          vx: -dir * (10 + rng() * 18) + (rng() - 0.5) * 10,
          vy: -(8 + rng() * 16),
          life: 0,
          max: 0.45 + rng() * 0.35,
          r: 0.65 + rng() * 0.65
        });
      },
      clearPuffs() { puffs.length = 0; },
      hasActivePuffs() { return puffs.length > 0; },
      stepAndDraw(ctx, timeSec, dt, pal, drawFlakes = true) {
        const len = curH.length;
        ctx.clearRect(0, 0, width, height);
        if (width <= 0 || height <= 0 || len <= 32) return;
        if (dt > 0) {
          const relax = Math.min(1, dt * 4);
          let moved = false;
          for (let i = 16; i < len - 16; i++) {
            const tgt = targetH[i];
            const maxH = tgt + 2.4 * clamp01((Math.min(i, len - 1 - i) - 16) / 22);
            if (curH[i] < tgt - 0.02) {
              curH[i] += (tgt - curH[i]) * relax;
              moved = true;
            } else if (curH[i] > maxH + 0.02) {
              curH[i] += (maxH - curH[i]) * relax;
              moved = true;
            }
          }
          if (moved) pathDirty = true;

          if (drawFlakes) {
            const activeCount = Math.min(flakes.length, Math.round(20 + 24 * Math.pow(clamp01(ctxFrac), 1.5)));
            ctx.fillStyle = `rgb(${pal.flakeRgb})`;
            for (let i = 0; i < activeCount; i++) {
              const fl = flakes[i];
              const prevY = fl.y;
              fl.y += fl.vy * dt;
              fl.x += Math.sin(timeSec * fl.sw + fl.ph) * 7 * dt;
              const j = Math.round(fl.x - ridge.x);
              if (j > 8 && j < len - 8) {
                const surfY = ridge.y + cornerDrop[j] - curH[j];
                if (prevY < surfY && fl.y >= surfY) {
                  depositAt(j, fl.r);
                  resetFlake(fl, true);
                  continue;
                }
              }
              if (fl.y > height + 4) resetFlake(fl, true);
              const alpha = fl.a * pal.flakeAlphaScale * clamp01(fl.y / 22) * (fl.y > ridge.y + 4 ? clamp01(1 - (fl.y - (ridge.y + 4)) / 18) : 1);
              if (alpha > 0.01) {
                ctx.globalAlpha = clamp01(alpha);
                ctx.beginPath();
                ctx.arc(fl.x, fl.y, fl.r, 0, Math.PI * 2);
                ctx.fill();
              }
            }
          }
        }

        if (dt > 0 && puffs.length > 0) {
          ctx.fillStyle = `rgb(${pal.puffRgb})`;
          for (let i = puffs.length - 1; i >= 0; i--) {
            const pf = puffs[i];
            pf.life += dt;
            if (pf.life > pf.max) {
              puffs.splice(i, 1);
              continue;
            }
            pf.vy += 70 * dt;
            pf.x += pf.vx * dt;
            pf.y += pf.vy * dt;
            ctx.globalAlpha = clamp01(pal.puffAlphaScale * (1 - pf.life / pf.max));
            ctx.beginPath();
            ctx.arc(pf.x, pf.y, pf.r, 0, Math.PI * 2);
            ctx.fill();
          }
        }

        ctx.globalAlpha = 1;
        if (pathDirty || !cachedPath) {
          const path = typeof Path2D === 'function' ? new Path2D() : null;
          if (path) {
            path.moveTo(ridge.x + 16, ridge.y + cornerDrop[16] + 0.6);
            for (let i = 16; i < len - 16; i++) {
              path.lineTo(ridge.x + i, ridge.y + cornerDrop[i] - curH[i]);
            }
            for (let i = len - 16 - 1; i >= 16; i--) {
              path.lineTo(ridge.x + i, ridge.y + cornerDrop[i] + 0.6);
            }
            path.closePath();
            cachedPath = path;
          }
          pathDirty = false;
        }
        if (!cachedGrad || cachedGradCtx !== ctx || cachedGradPal !== pal || cachedGradY !== ridge.y) {
          const grad = ctx.createLinearGradient(0, ridge.y - 12 - 2.4, 0, ridge.y + 3);
          grad.addColorStop(0, pal.driftTopRgba);
          grad.addColorStop(1, pal.driftBottomRgba);
          cachedGrad = grad;
          cachedGradCtx = ctx;
          cachedGradPal = pal;
          cachedGradY = ridge.y;
        }
        ctx.fillStyle = cachedGrad;
        if (cachedPath) {
          ctx.fill(cachedPath);
          if (pal.driftStrokeRgba) {
            ctx.strokeStyle = pal.driftStrokeRgba;
            ctx.lineWidth = 0.75;
            ctx.stroke(cachedPath);
          }
        } else {
          ctx.beginPath();
          ctx.moveTo(ridge.x + 16, ridge.y + cornerDrop[16] + 0.6);
          for (let i = 16; i < len - 16; i++) ctx.lineTo(ridge.x + i, ridge.y + cornerDrop[i] - curH[i]);
          for (let i = len - 16 - 1; i >= 16; i--) ctx.lineTo(ridge.x + i, ridge.y + cornerDrop[i] + 0.6);
          ctx.closePath();
          ctx.fill();
          if (pal.driftStrokeRgba) {
            ctx.strokeStyle = pal.driftStrokeRgba;
            ctx.lineWidth = 0.75;
            ctx.stroke();
          }
        }
      }
    };
  }

  let ambientMode = normalizeAmbient(getPrefs().ambient);
  let ambientScope = normalizeAmbientScope(getPrefs().ambientScope);
  let ambientBgCanvas = null;
  let ambientBgCtx = null;
  let ambientAnchorCard = null;
  let ambientTopHost = null;
  let ambientTopEdgeEl = null;
  let ambientCornersEl = null;
  let ambientFpCanvas = null;
  let ambientFpCtx = null;
  let ambientSnowCanvas = null;
  let ambientSnowCtx = null;
  let ambientSnowSim = null;
  let ambientSnowLastHostW = 0;
  let ambientFrostCanvas = null;
  let ambientFrostCtx = null;
  let ambientFrostW = 0;
  let ambientFrostH = 0;
  let ambientFrostTopRightR = 20;
  let ambientFrostBottomLeftR = 20;
  let ambientFrostGrow = 1;
  let ambientFrostTarget = 1;
  let ambientFrostDirty = true;
  let ambientLastTextLen = 0;
  let ambientLastTypePuffTs = 0;
  let ambientLastConvId = '';
  let ambientInputCleanups = [];
  let ambientParticles = [];
  let ambientFootprints = [];
  let ambientSparks = [];
  let ambientRafId = 0;
  let ambientLastTs = 0;
  let ambientObs = null;
  let ambientResizeObs = null;
  let ambientSyncTimer = null;
  let ambientDisposed = false;
  let ambientLastPaletteKey = '';
  let ambientZoneRect = { left: 0, top: 0, width: 0, height: 0, horizonY: 101, fullscreen: false };
  const petTrackMap = new WeakMap();

  function syncAmbientActiveAttr() {
    try {
      const html = document.documentElement;
      if (!html) return;
      if (ambientMode && ambientMode !== 'off') {
        if (html.getAttribute('data-ag-ambient-active') !== ambientMode) {
          html.setAttribute('data-ag-ambient-active', ambientMode);
        }
      } else if (html.hasAttribute('data-ag-ambient-active')) {
        html.removeAttribute('data-ag-ambient-active');
      }
    } catch (_) {}
  }

  function detectAmbientConvId() {
    try {
      const lp = (window.location && window.location.pathname) || '';
      const lh = (window.location && window.location.hash) || '';
      const um = (`${lp} ${lh}`).match(/\/c\/([0-9a-f-]{8,})/i);
      const urlId = um ? um[1].toLowerCase() : '';
      const views = document.querySelectorAll('[data-testid="conversation-view"]');
      for (let i = views.length - 1; i >= 0; i--) {
        const v = views[i];
        const r = v && typeof v.getBoundingClientRect === 'function' ? v.getBoundingClientRect() : null;
        if (!r || r.width <= 0 || r.height <= 0) continue;
        const cid = String(v.getAttribute('data-cascade-id') || '').trim().toLowerCase();
        if (urlId && cid === urlId) return cid;
        if (/^[0-9a-f-]{8,}$/i.test(cid)) return cid;
      }
      return urlId;
    } catch (_) {
      return '';
    }
  }

  function readAmbientContextFraction() {
    const cid = detectAmbientConvId();
    try {
      const byId = window.__ag_metrics_by_id && typeof window.__ag_metrics_by_id === 'object' ? window.__ag_metrics_by_id : null;
      const last = window.__ag_last_metrics && typeof window.__ag_last_metrics === 'object' ? window.__ag_last_metrics : null;
      const p = (cid && byId && byId[cid]) || (last && (!cid || !last.cascadeId || String(last.cascadeId).toLowerCase() === cid) ? last : null);
      if (p) {
        if (typeof p.contextFraction === 'number' && Number.isFinite(p.contextFraction)) {
          return { cid, frac: clamp01(p.contextFraction) };
        }
        const m = String(p.tooltipHtml || p.inlineHtml || '').match(/\((\d{1,3})%\)/);
        if (m) return { cid, frac: clamp01(Number(m[1]) / 100) };
      }
      const nativeOv = document.querySelector('[data-testid="holiday-snow-overlay"][data-context-fraction]');
      if (nativeOv) {
        const nf = Number.parseFloat(nativeOv.getAttribute('data-context-fraction'));
        if (Number.isFinite(nf)) return { cid, frac: clamp01(nf) };
      }
    } catch (_) {}
    return { cid, frac: 0 };
  }

  function readComposerTextLength() {
    if (!ambientAnchorCard || !ambientAnchorCard.isConnected) return 0;
    try {
      const ed = ambientAnchorCard.querySelector('[data-lexical-editor="true"], [contenteditable="true"], textarea');
      if (!ed) return 0;
      if (ed.tagName === 'TEXTAREA' || ed.tagName === 'INPUT') return String(ed.value || '').length;
      const txt = String(ed.innerText || ed.textContent || '').replace(/[\u200B\uFEFF\r\n]/g, '');
      return txt.length;
    } catch (_) {
      return 0;
    }
  }

  function handleComposerTextCheck() {
    if (ambientMode !== 'snow' || !ambientAnchorCard || !ambientAnchorCard.isConnected) return;
    const len = readComposerTextLength();
    if (len === ambientLastTextLen) return;
    const prev = ambientLastTextLen;
    ambientLastTextLen = len;
    const nextTarget = frostTargetFromTextLen(len);
    if (Math.abs(nextTarget - ambientFrostTarget) > 0.001) {
      ambientFrostTarget = nextTarget;
      const reduced = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (reduced && ambientFrostCanvas) {
        ambientFrostCanvas.style.transition = 'opacity 220ms ease';
        ambientFrostCanvas.style.opacity = ambientFrostTarget.toFixed(3);
      } else {
        ambientFrostDirty = true;
      }
    }
    const reduced = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!reduced && ambientSnowSim && !document.hidden) {
      const now = performance.now();
      if (len === 0 && prev >= 2) {
        ambientSnowSim.puff(22, 0.04);
      } else if (len > 0 && now - ambientLastTypePuffTs > 90) {
        ambientLastTypePuffTs = now;
        ambientSnowSim.puff(5, 0.74);
      }
    }
  }

  function detachComposerInputListeners() {
    while (ambientInputCleanups.length) {
      const fn = ambientInputCleanups.pop();
      try { fn(); } catch (_) {}
    }
  }

  function attachComposerInputListeners(card) {
    detachComposerInputListeners();
    if (!card || !card.isConnected) return;
    const onInput = () => handleComposerTextCheck();
    const onKeyUp = () => handleComposerTextCheck();
    card.addEventListener('input', onInput, true);
    card.addEventListener('keyup', onKeyUp, true);
    card.addEventListener('compositionend', onInput, true);
    ambientInputCleanups.push(() => {
      card.removeEventListener('input', onInput, true);
      card.removeEventListener('keyup', onKeyUp, true);
      card.removeEventListener('compositionend', onInput, true);
    });
  }

  function syncAmbientSnowContext(forceSnap = false) {
    if (!ambientSnowSim || ambientMode !== 'snow') return;
    const { cid, frac } = readAmbientContextFraction();
    const convChanged = Boolean(cid && ambientLastConvId && cid !== ambientLastConvId) || (!ambientLastConvId && Boolean(cid));
    ambientLastConvId = cid || ambientLastConvId;
    const reduced = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    ambientSnowSim.setContextFraction(frac, { snap: forceSnap || reduced || convChanged || document.hidden });
    if (reduced && ambientSnowCtx) {
      const t = getAmbientPalette();
      ambientSnowSim.stepAndDraw(ambientSnowCtx, 0, 0, t.snowOfficial, ambientScope === 'official');
    }
  }

  function computeAmbientZoneRect() {
    if (ambientScope === 'fullscreen') {
      const vw = window.innerWidth || 1200;
      const vh = window.innerHeight || 800;
      return { left: 0, top: 0, width: Math.max(1, vw), height: Math.max(1, vh), horizonY: vh, fullscreen: true };
    }
    if (!ambientAnchorCard || !ambientAnchorCard.isConnected) {
      return { left: 0, top: 0, width: 0, height: 0, horizonY: 101, fullscreen: false };
    }
    const cardRect = ambientAnchorCard.getBoundingClientRect();
    const topRef = (ambientTopHost && ambientTopHost.isConnected) ? ambientTopHost : ambientAnchorCard;
    const topRect = topRef.getBoundingClientRect();
    if (!cardRect || cardRect.width < 80 || !topRect || topRect.height < 8) {
      return { left: 0, top: 0, width: 0, height: 0, horizonY: 101, fullscreen: false };
    }
    let colLeft = 0;
    let colWidth = window.innerWidth || 1200;
    if (ambientScope === 'official') {
      colLeft = Math.max(0, Math.round(topRect.left - 16));
      colWidth = Math.round(topRect.width + 32);
    } else {
      let cur = topRef.parentElement;
      while (cur && cur !== document.body && cur !== document.documentElement) {
        const cr = cur.getBoundingClientRect();
        const parent = cur.parentElement;
        if (parent && cr && cr.width >= cardRect.width && cr.height >= 180) {
          let hasHorizSib = false;
          const sibs = parent.children || [];
          for (let i = 0; i < sibs.length; i++) {
            const sib = sibs[i];
            if (sib === cur || sib.nodeType !== 1) continue;
            const sr = sib.getBoundingClientRect();
            if (sr && sr.width >= 80 && sr.height >= 200 && (sr.right <= cr.left + 12 || sr.left >= cr.right - 12)) {
              hasHorizSib = true;
              break;
            }
          }
          if (hasHorizSib) {
            colLeft = Math.round(cr.left);
            colWidth = Math.round(cr.width);
            break;
          }
        }
        cur = parent;
      }
    }
    const zoneTop = Math.max(0, Math.round(topRect.top - 101));
    const horizonY = Math.max(24, Math.round(topRect.top - zoneTop));
    const zoneBottom = Math.min(window.innerHeight || 900, Math.round(cardRect.bottom + 8));
    const zoneHeight = Math.max(horizonY + 23, zoneBottom - zoneTop);
    return { left: colLeft, top: zoneTop, width: Math.max(1, colWidth), height: Math.max(124, zoneHeight), horizonY, fullscreen: false };
  }

  function getAmbientPalette() {
    const html = document.documentElement;
    const rawMode = html?.getAttribute?.('data-ag-theme-mode');
    const isLight = rawMode === 'light' || (rawMode !== 'dark' && !html?.classList?.contains?.('dark') && !document.body?.classList?.contains?.('dark'));
    const preset = html?.getAttribute?.('data-ag-preset') || 'native';
    const darkPreset = html?.getAttribute?.('data-ag-dark-preset') || 'onyx';
    if (isLight) {
      return {
        key: `light:${preset}`,
        mode: 'light',
        snowOfficial: OFFICIAL_SNOW_LIGHT,
        frostOfficial: OFFICIAL_FROST_LIGHT,
        snowColor: 'rgb(110,162,218)',
        snowCap: '#ebf5ff',
        snowShade: 'rgba(92,152,216,0.38)',
        frostStroke: 'rgba(62,118,182,0.42)',
        footprintMain: '#5e8fc2',
        accent: preset === 'morandi' ? '#C86D51' : (preset === 'absolutely' ? '#D97757' : '#3b82f6'),
        gold: '#f59e0b'
      };
    }
    return {
      key: `dark:${darkPreset}`,
      mode: 'dark',
      snowOfficial: OFFICIAL_SNOW_DARK,
      frostOfficial: OFFICIAL_FROST_DARK,
      snowColor: 'rgb(255,255,255)',
      snowCap: '#ffffff',
      snowShade: 'rgba(206,224,246,0.95)',
      frostStroke: 'rgba(226,240,255,0.42)',
      footprintMain: '#6d90b8',
      accent: darkPreset === 'onyx' ? '#76A7B5' : '#E28566',
      gold: '#fde68a'
    };
  }

  function findAmbientComposerCard() {
    const cards = document.querySelectorAll('[data-testid="agent-input-box"] .surface-composer-card, [id="antigravity.agentSidePanelInputBox"] .surface-composer-card, .surface-composer > .surface-composer-card');
    for (let i = 0; i < cards.length; i++) {
      const c = cards[i];
      if (!c || !c.isConnected) continue;
      if (c.closest('[data-testid="subagent-tab-conversation"], [data-testid="side-question-tab-conversation"]')) continue;
      const r = c.getBoundingClientRect();
      if (r && r.width > 80 && r.height > 20) return c;
    }
    return null;
  }

  function findAmbientTopHost(card) {
    if (!card || !card.isConnected) return card;
    const cardRect = card.getBoundingClientRect();
    if (!cardRect || cardRect.width < 80) return card;
    const composer = card.closest('[data-testid="agent-input-box"], [id="antigravity.agentSidePanelInputBox"], .surface-composer') || card.parentElement;
    const composerRect = (composer && composer.getBoundingClientRect) ? composer.getBoundingClientRect() : cardRect;
    const isValidTray = (el, refTop) => {
      if (!el || !el.isConnected || el === card || el.nodeType !== 1) return false;
      if (el.hasAttribute('hidden') || el.getAttribute('aria-hidden') === 'true') return false;
      if (el.classList && (el.classList.contains('surface-composer-card') || el.classList.contains('voice-glow-ring') || el.classList.contains('ag-cs-crab'))) return false;
      if (el.matches?.('[data-testid="autoscroll-viewport"], [data-testid="conversation-view"]') || el.querySelector?.('[data-testid="autoscroll-viewport"]')) return false;
      const r = el.getBoundingClientRect();
      if (!r || r.width < Math.max(120, cardRect.width * 0.45) || r.height < 22 || r.height > 260) return false;
      const cs = window.getComputedStyle ? window.getComputedStyle(el) : null;
      if (cs && (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity || '1') <= 0.01)) return false;
      if (r.bottom > refTop + 10 || refTop - r.bottom > 22) return false;
      if (Math.abs(r.left - cardRect.left) > 48) return false;
      return true;
    };
    let cur = composer;
    for (let depth = 0; cur && depth < 3; depth++) {
      let prev = cur.previousElementSibling;
      while (prev) {
        const pr = prev.getBoundingClientRect ? prev.getBoundingClientRect() : null;
        if (pr && pr.height >= 2) {
          if (isValidTray(prev, composerRect.top)) {
            const txt = String(prev.textContent || '');
            const looksLikeQueue = /排队发送消息|Queued|智能体完成工作后发送/i.test(txt) || Boolean(prev.querySelector?.('button, [role="button"], [data-testid*="queue" i]'));
            if (looksLikeQueue) return prev;
          }
          break;
        }
        prev = prev.previousElementSibling;
      }
      cur = cur.parentElement;
    }
    if (composer && composer.children) {
      for (let i = 0; i < composer.children.length; i++) {
        const ch = composer.children[i];
        if (ch === card) break;
        if (isValidTray(ch, cardRect.top)) return composer;
      }
    }
    return card;
  }

  function makeAmbientParticle(eff, w, horizonY, randomY) {
    const maxFall = Math.max(120, (horizonY || 101) + 22);
    if (eff === 'snow') {
      return {
        x: Math.random() * (w || 900),
        y: randomY ? Math.random() * Math.max(1, (horizonY || 101) - 5) : -4,
        r: 0.6 + Math.random(),
        vy: 13 + Math.random() * 16,
        sw: 0.6 + Math.random() * 1.2,
        ph: Math.random() * 6.28,
        alpha: 0.35 + Math.random() * 0.5
      };
    }
    return {
      x: Math.random() * (w || 900),
      y: randomY ? Math.random() * maxFall : (eff === 'stardust' ? maxFall - 4 : -6),
      r: 2.1 + Math.random() * 2.1,
      vy: eff === 'stardust' ? -(0.22 + Math.random() * 0.34) : (0.32 + Math.random() * 0.54),
      vx: eff === 'sakura' ? (0.24 + Math.random() * 0.38) : (Math.random() - 0.5) * 0.28,
      phase: Math.random() * Math.PI * 2,
      rot: Math.random() * Math.PI * 2,
      vrot: (Math.random() - 0.5) * 0.032,
      alpha: 0.38 + Math.random() * 0.54,
      hue: Math.random()
    };
  }

  function resizeOfficialSnowAndFrost(forceRedraw = false) {
    if (ambientMode !== 'snow') return;
    const t = getAmbientPalette();
    const reduced = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (ambientTopHost && ambientTopHost.isConnected && ambientSnowCanvas) {
      const hostW = Math.round(ambientTopHost.clientWidth || ambientTopHost.getBoundingClientRect().width || 0);
      if (hostW > 0 && (hostW !== ambientSnowLastHostW || !ambientSnowCtx || forceRedraw)) {
        ambientSnowLastHostW = hostW;
        const cw = hostW + 32;
        ambientSnowCanvas.style.left = '-16px';
        ambientSnowCanvas.style.top = '-101px';
        ambientSnowCtx = setupHiDpiCanvas(ambientSnowCanvas, cw, 124);
        if (!ambientSnowSim) ambientSnowSim = createOfficialSnowSim();
        ambientSnowSim.resize(cw, 124, { x: 11, y: 96, w: hostW + 10 });
        syncAmbientSnowContext(true);
        if (ambientSnowCtx) {
          ambientSnowSim.stepAndDraw(ambientSnowCtx, 0, 0, t.snowOfficial, ambientScope === 'official');
        }
      }
    }
    if (ambientAnchorCard && ambientAnchorCard.isConnected && ambientFrostCanvas && ambientCornersEl) {
      const fw = Math.round(ambientCornersEl.clientWidth || ambientAnchorCard.clientWidth || 0);
      const fh = Math.round(ambientCornersEl.clientHeight || ambientAnchorCard.clientHeight || 0);
      if (fw > 0 && fh > 0) {
        const cs = typeof window.getComputedStyle === 'function' ? window.getComputedStyle(ambientAnchorCard) : null;
        const tr = parseCornerRadius(cs, 'borderTopRightRadius');
        const bl = parseCornerRadius(cs, 'borderBottomLeftRadius');
        if (fw !== ambientFrostW || fh !== ambientFrostH || tr !== ambientFrostTopRightR || bl !== ambientFrostBottomLeftR || !ambientFrostCtx || forceRedraw) {
          ambientFrostW = fw;
          ambientFrostH = fh;
          ambientFrostTopRightR = tr;
          ambientFrostBottomLeftR = bl;
          ambientFrostCtx = setupHiDpiCanvas(ambientFrostCanvas, fw, fh);
          ambientFrostDirty = true;
          if (ambientFrostCtx) {
            if (reduced) {
              ambientFrostCanvas.style.transition = 'opacity 220ms ease';
              ambientFrostCanvas.style.opacity = ambientFrostTarget.toFixed(3);
              drawOfficialFrost(ambientFrostCtx, fw, fh, 1, tr, bl, t.frostOfficial);
            } else {
              ambientFrostCanvas.style.transition = '';
              ambientFrostCanvas.style.opacity = '1';
              drawOfficialFrost(ambientFrostCtx, fw, fh, ambientFrostGrow, tr, bl, t.frostOfficial);
            }
            ambientFrostDirty = false;
          }
        }
      }
    }
  }

  function renderAmbientComposerDeco() {
    if (!ambientTopEdgeEl || !ambientCornersEl) return;
    const t = getAmbientPalette();
    ambientLastPaletteKey = t.key;
    const eff = ambientMode;
    ambientTopEdgeEl.setAttribute('data-mode', eff);
    ambientCornersEl.setAttribute('data-mode', eff);
    if (eff === 'snow') {
      if (!ambientSnowCanvas || !ambientSnowCanvas.isConnected) {
        ambientTopEdgeEl.innerHTML = '';
        ambientSnowCanvas = document.createElement('canvas');
        ambientSnowCanvas.id = 'ag-ambient-snow-drift-canvas';
        ambientSnowCanvas.setAttribute('aria-hidden', 'true');
        ambientSnowCanvas.setAttribute('data-ag-no-i18n', '1');
        ambientSnowCanvas.setAttribute('data-ag-no-ctx', '1');
        ambientSnowCanvas.setAttribute('data-ag-owned', '1');
        ambientTopEdgeEl.appendChild(ambientSnowCanvas);
        ambientSnowCtx = null;
        ambientSnowLastHostW = 0;
        if (!ambientSnowSim) ambientSnowSim = createOfficialSnowSim();
      }
      if (!ambientFrostCanvas || !ambientFrostCanvas.isConnected) {
        ambientCornersEl.innerHTML = '';
        ambientFrostCanvas = document.createElement('canvas');
        ambientFrostCanvas.id = 'ag-ambient-frost-canvas';
        ambientFrostCanvas.setAttribute('aria-hidden', 'true');
        ambientFrostCanvas.setAttribute('data-ag-no-i18n', '1');
        ambientFrostCanvas.setAttribute('data-ag-no-ctx', '1');
        ambientFrostCanvas.setAttribute('data-ag-owned', '1');
        ambientCornersEl.appendChild(ambientFrostCanvas);
        ambientFrostCtx = null;
        ambientFrostW = 0;
        ambientFrostH = 0;
        ambientLastTextLen = readComposerTextLength();
        ambientFrostTarget = frostTargetFromTextLen(ambientLastTextLen);
        ambientFrostGrow = ambientFrostTarget;
      }
      ambientFrostDirty = true;
      resizeOfficialSnowAndFrost(true);
    } else {
      ambientSnowCanvas = null;
      ambientSnowCtx = null;
      ambientSnowSim = null;
      ambientSnowLastHostW = 0;
      ambientFrostCanvas = null;
      ambientFrostCtx = null;
      ambientFrostW = 0;
      ambientFrostH = 0;
      if (eff === 'stardust') {
        ambientTopEdgeEl.innerHTML = `<div class="ag-ambient-aurora" style="background:linear-gradient(90deg,transparent 3%,${t.accent} 28%,${t.gold} 55%,${t.accent} 82%,transparent 97%);filter:blur(0.6px);"></div>`;
        const mkStar = (flip) => `<svg viewBox="0 0 120 80" style="width:100%;height:100%;display:block;${flip ? 'transform:scaleX(-1)' : ''}"><defs><radialGradient id="agAmbSg${flip}" cx="0%" cy="100%" r="80%"><stop offset="0%" stop-color="${t.accent}" stop-opacity="0.22"/><stop offset="100%" stop-color="${t.accent}" stop-opacity="0"/></radialGradient></defs><rect width="120" height="80" fill="url(#agAmbSg${flip})"/><circle cx="14" cy="64" r="1.4" fill="${t.gold}" opacity="0.8"/><circle cx="28" cy="54" r="1" fill="${t.accent}" opacity="0.75"/><circle cx="42" cy="70" r="1.2" fill="${t.gold}" opacity="0.65"/><path d="M22,67 L24,63 L26,67 Z" fill="${t.gold}" opacity="0.75"/></svg>`;
        ambientCornersEl.innerHTML = `<div class="ag-ambient-corner-l">${mkStar(0)}</div><div class="ag-ambient-corner-r">${mkStar(1)}</div>`;
      } else if (eff === 'sakura') {
        ambientTopEdgeEl.innerHTML = `<svg viewBox="0 0 640 16" preserveAspectRatio="none" style="width:100%;height:100%;display:block"><ellipse cx="48" cy="8" rx="6" ry="2.6" transform="rotate(-12 48 8)" fill="#f9a8d4" opacity="0.9"/><ellipse cx="140" cy="8.5" rx="5.5" ry="2.3" transform="rotate(14 140 8.5)" fill="#fbcfe8" opacity="0.88"/><ellipse cx="268" cy="8" rx="6.5" ry="2.5" transform="rotate(-8 268 8)" fill="#f472b6" opacity="0.75"/><ellipse cx="410" cy="8.5" rx="5" ry="2.2" transform="rotate(18 410 8.5)" fill="#f9a8d4" opacity="0.9"/><ellipse cx="536" cy="8" rx="6" ry="2.4" transform="rotate(-15 536 8)" fill="#fbcfe8" opacity="0.85"/></svg>`;
        const mkSak = (flip) => `<svg viewBox="0 0 120 80" style="width:100%;height:100%;display:block;${flip ? 'transform:scaleX(-1)' : ''}"><defs><radialGradient id="agAmbPkg${flip}" cx="0%" cy="100%" r="80%"><stop offset="0%" stop-color="#f472b6" stop-opacity="0.20"/><stop offset="100%" stop-color="#f472b6" stop-opacity="0"/></radialGradient></defs><rect width="120" height="80" fill="url(#agAmbPkg${flip})"/><ellipse cx="16" cy="66" rx="5" ry="2.5" transform="rotate(-24 16 66)" fill="#f9a8d4" opacity="0.65"/><ellipse cx="32" cy="72" rx="4" ry="2" transform="rotate(18 32 72)" fill="#fbcfe8" opacity="0.7"/></svg>`;
        ambientCornersEl.innerHTML = `<div class="ag-ambient-corner-l">${mkSak(0)}</div><div class="ag-ambient-corner-r">${mkSak(1)}</div>`;
      } else if (eff === 'autumn') {
        ambientTopEdgeEl.innerHTML = `<svg viewBox="0 0 640 16" preserveAspectRatio="none" style="width:100%;height:100%;display:block"><ellipse cx="72" cy="8.5" rx="6.5" ry="2.6" transform="rotate(-10 72 8.5)" fill="#e06d44" opacity="0.9"/><ellipse cx="196" cy="8" rx="5.5" ry="2.4" transform="rotate(16 196 8)" fill="#f59e0b" opacity="0.88"/><ellipse cx="352" cy="8.5" rx="6" ry="2.5" transform="rotate(-14 352 8.5)" fill="#d97757" opacity="0.88"/><ellipse cx="512" cy="8" rx="6.5" ry="2.4" transform="rotate(11 512 8)" fill="#f59e0b" opacity="0.82"/></svg>`;
        const mkAut = (flip) => `<svg viewBox="0 0 120 80" style="width:100%;height:100%;display:block;${flip ? 'transform:scaleX(-1)' : ''}"><defs><radialGradient id="agAmbAg${flip}" cx="0%" cy="100%" r="80%"><stop offset="0%" stop-color="#D97757" stop-opacity="0.22"/><stop offset="100%" stop-color="#D97757" stop-opacity="0"/></radialGradient></defs><rect width="120" height="80" fill="url(#agAmbAg${flip})"/><ellipse cx="18" cy="68" rx="5.5" ry="2.6" transform="rotate(-22 18 68)" fill="#e06d44" opacity="0.65"/><circle cx="38" cy="60" r="1.4" fill="#fbbf24" opacity="0.75"/></svg>`;
        ambientCornersEl.innerHTML = `<div class="ag-ambient-corner-l">${mkAut(0)}</div><div class="ag-ambient-corner-r">${mkAut(1)}</div>`;
      }
    }
  }

  function unmountAmbientComposer() {
    detachComposerInputListeners();
    if (ambientResizeObs) { try { ambientResizeObs.disconnect(); } catch (_) {} ambientResizeObs = null; }
    if (ambientBgCanvas && ambientScope !== 'fullscreen') { try { ambientBgCanvas.style.display = 'none'; } catch (_) {} }
    if (ambientTopEdgeEl) { try { ambientTopEdgeEl.remove(); } catch (_) {} ambientTopEdgeEl = null; }
    if (ambientCornersEl) { try { ambientCornersEl.remove(); } catch (_) {} ambientCornersEl = null; }
    if (ambientFpCanvas) { try { ambientFpCanvas.remove(); } catch (_) {} ambientFpCanvas = null; ambientFpCtx = null; }
    ambientSnowCanvas = null;
    ambientSnowCtx = null;
    ambientSnowSim = null;
    ambientSnowLastHostW = 0;
    ambientFrostCanvas = null;
    ambientFrostCtx = null;
    ambientFrostW = 0;
    ambientFrostH = 0;
    if (ambientTopHost && ambientTopHost !== ambientAnchorCard) {
      try { ambientTopHost.removeAttribute('data-ag-ambient-anchor'); } catch (_) {}
    }
    if (ambientAnchorCard) {
      try { ambientAnchorCard.removeAttribute('data-ag-ambient-anchor'); } catch (_) {}
      ambientAnchorCard = null;
    }
    ambientTopHost = null;
    ambientFootprints = [];
    ambientSparks = [];
  }

  function unmountAllAmbient() {
    if (ambientRafId) { cancelAnimationFrame(ambientRafId); ambientRafId = 0; }
    if (ambientBgCanvas) { try { ambientBgCanvas.remove(); } catch (_) {} ambientBgCanvas = null; ambientBgCtx = null; }
    unmountAmbientComposer();
    ambientParticles = [];
    try { document.documentElement?.removeAttribute?.('data-ag-ambient-active'); } catch (_) {}
  }

  function resizeAmbientCanvases() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const hideBgForOfficialSnow = ambientMode === 'snow' && ambientScope === 'official';
    if (ambientBgCanvas && ambientBgCtx) {
      if (hideBgForOfficialSnow) {
        if (ambientBgCanvas.style.display !== 'none') ambientBgCanvas.style.display = 'none';
      } else {
        const zr = computeAmbientZoneRect();
        ambientZoneRect = zr;
        if (zr.width <= 0 || zr.height <= 0) {
          if (ambientBgCanvas.style.display !== 'none') ambientBgCanvas.style.display = 'none';
        } else {
          if (ambientBgCanvas.style.display !== 'block') ambientBgCanvas.style.display = 'block';
          const lPx = zr.left + 'px', tPx = zr.top + 'px', wPx = zr.width + 'px', hPx = zr.height + 'px';
          if (ambientBgCanvas.style.left !== lPx) ambientBgCanvas.style.left = lPx;
          if (ambientBgCanvas.style.top !== tPx) ambientBgCanvas.style.top = tPx;
          if (ambientBgCanvas.style.width !== wPx) ambientBgCanvas.style.width = wPx;
          if (ambientBgCanvas.style.height !== hPx) ambientBgCanvas.style.height = hPx;
          if (ambientBgCanvas.width !== Math.floor(zr.width * dpr) || ambientBgCanvas.height !== Math.floor(zr.height * dpr)) {
            ambientBgCanvas.width = Math.max(1, Math.floor(zr.width * dpr));
            ambientBgCanvas.height = Math.max(1, Math.floor(zr.height * dpr));
            ambientBgCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
          }
        }
      }
    }
    if (ambientMode === 'snow') {
      resizeOfficialSnowAndFrost(false);
    }
    if (ambientFpCanvas && ambientFpCtx && ambientTopHost && ambientTopHost.isConnected) {
      const r = ambientTopHost.getBoundingClientRect();
      const fw = Math.max(1, Math.floor(r.width));
      const fh = 26;
      if (ambientFpCanvas.width !== Math.floor(fw * dpr) || ambientFpCanvas.height !== Math.floor(fh * dpr)) {
        ambientFpCanvas.width = Math.max(1, Math.floor(fw * dpr));
        ambientFpCanvas.height = Math.max(1, Math.floor(fh * dpr));
        ambientFpCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
      }
    }
  }

  function mountAmbientComposer() {
    const card = findAmbientComposerCard();
    if (!card) { unmountAmbientComposer(); return; }
    const nextTopHost = findAmbientTopHost(card) || card;
    let needsResizeObserve = false;
    if (ambientAnchorCard !== card || !ambientCornersEl?.isConnected) {
      unmountAmbientComposer();
      ambientAnchorCard = card;
      card.setAttribute('data-ag-ambient-anchor', '1');
      ambientCornersEl = document.createElement('div');
      ambientCornersEl.id = 'ag-ambient-corners';
      ambientCornersEl.setAttribute('aria-hidden', 'true');
      ambientCornersEl.setAttribute('data-ag-no-i18n', '1');
      ambientCornersEl.setAttribute('data-ag-no-ctx', '1');
      ambientCornersEl.setAttribute('data-ag-owned', '1');
      card.appendChild(ambientCornersEl);
      attachComposerInputListeners(card);
      needsResizeObserve = true;
    }
    if (ambientTopHost !== nextTopHost || !ambientTopEdgeEl?.isConnected || !ambientFpCanvas?.isConnected) {
      if (ambientTopEdgeEl) { try { ambientTopEdgeEl.remove(); } catch (_) {} ambientTopEdgeEl = null; }
      if (ambientFpCanvas) { try { ambientFpCanvas.remove(); } catch (_) {} ambientFpCanvas = null; ambientFpCtx = null; }
      ambientSnowCanvas = null;
      ambientSnowCtx = null;
      ambientSnowLastHostW = 0;
      if (ambientTopHost && ambientTopHost !== ambientAnchorCard) {
        try { ambientTopHost.removeAttribute('data-ag-ambient-anchor'); } catch (_) {}
      }
      ambientTopHost = nextTopHost;
      ambientTopHost.setAttribute('data-ag-ambient-anchor', '1');

      ambientTopEdgeEl = document.createElement('div');
      ambientTopEdgeEl.id = 'ag-ambient-top-edge';
      ambientTopEdgeEl.setAttribute('aria-hidden', 'true');
      ambientTopEdgeEl.setAttribute('data-ag-no-i18n', '1');
      ambientTopEdgeEl.setAttribute('data-ag-no-ctx', '1');
      ambientTopEdgeEl.setAttribute('data-ag-owned', '1');
      ambientTopHost.appendChild(ambientTopEdgeEl);

      ambientFpCanvas = document.createElement('canvas');
      ambientFpCanvas.id = 'ag-ambient-footprints-canvas';
      ambientFpCanvas.setAttribute('aria-hidden', 'true');
      ambientFpCanvas.setAttribute('data-ag-no-i18n', '1');
      ambientFpCanvas.setAttribute('data-ag-no-ctx', '1');
      ambientFpCanvas.setAttribute('data-ag-owned', '1');
      ambientTopHost.appendChild(ambientFpCanvas);
      ambientFpCtx = typeof ambientFpCanvas.getContext === 'function' ? ambientFpCanvas.getContext('2d') : null;
      ambientFootprints = [];
      ambientSparks = [];
      needsResizeObserve = true;
      renderAmbientComposerDeco();
      resizeAmbientCanvases();
    }
    if (needsResizeObserve && typeof ResizeObserver === 'function') {
      if (ambientResizeObs) { try { ambientResizeObs.disconnect(); } catch (_) {} }
      ambientResizeObs = new ResizeObserver(() => {
        if (!ambientDisposed && ambientMode !== 'off') resizeAmbientCanvases();
      });
      if (ambientAnchorCard) ambientResizeObs.observe(ambientAnchorCard);
      if (ambientTopHost && ambientTopHost !== ambientAnchorCard) ambientResizeObs.observe(ambientTopHost);
    }
  }

  function tickAmbient(ts) {
    ambientRafId = 0;
    if (ambientDisposed || ambientMode === 'off' || document.hidden) return;
    const dtMs = ambientLastTs > 0 ? Math.min(100, ts - ambientLastTs) : 16;
    const dtSec = dtMs / 1000;
    ambientLastTs = ts;
    const t = getAmbientPalette();
    if (t.key !== ambientLastPaletteKey) renderAmbientComposerDeco();

    const eff = ambientMode;
    resizeAmbientCanvases();

    if (eff === 'snow') {
      // Check input text length (catches programmatic clears / send resets even without keyup)
      handleComposerTextCheck();

      // 1. Official Procedural Corner Frost melt / regrow interpolation
      if (ambientFrostCtx && ambientFrostW > 0 && ambientFrostH > 0) {
        const diff = ambientFrostTarget - ambientFrostGrow;
        if (Math.abs(diff) > 0.003) {
          ambientFrostGrow += diff * Math.min(1, Math.min(0.05, dtSec) * (diff > 0 ? 1.1 : 3.4));
          drawOfficialFrost(ambientFrostCtx, ambientFrostW, ambientFrostH, ambientFrostGrow, ambientFrostTopRightR, ambientFrostBottomLeftR, t.frostOfficial);
          ambientFrostDirty = false;
        } else if (ambientFrostDirty || ambientFrostGrow !== ambientFrostTarget) {
          ambientFrostGrow = ambientFrostTarget;
          drawOfficialFrost(ambientFrostCtx, ambientFrostW, ambientFrostH, ambientFrostGrow, ambientFrostTopRightR, ambientFrostBottomLeftR, t.frostOfficial);
          ambientFrostDirty = false;
        }
      }

      // 2. Official Snow Drift + Snowflakes (official scope draws flakes directly on drift canvas; column/fullscreen draws flakes on bg canvas and deposits onto drift)
      const useOfficialSingleCanvas = ambientScope === 'official';
      if (ambientSnowSim && ambientSnowCtx) {
        ambientSnowSim.stepAndDraw(ambientSnowCtx, ts / 1000, dtSec, t.snowOfficial, useOfficialSingleCanvas);
      }
      if (!useOfficialSingleCanvas && ambientBgCanvas && ambientBgCtx) {
        const zr = ambientZoneRect;
        const w = zr.width || 0;
        const h = zr.height || 0;
        const hy = zr.horizonY || 101;
        if (w > 0 && h > 0) {
          ambientBgCtx.clearRect(0, 0, w, h);
          const sp = t.snowOfficial;
          const ctxFrac = ambientSnowSim ? ambientSnowSim.getContextFraction() : 0;
          const baseCount = Math.round(20 + 24 * Math.pow(clamp01(ctxFrac), 1.5));
          const hostRect = (ambientTopHost && ambientTopHost.isConnected) ? ambientTopHost.getBoundingClientRect() : null;
          const refW = hostRect && hostRect.width > 80 ? (hostRect.width + 32) : 640;
          const areaScale = zr.fullscreen
            ? Math.min(2.6, Math.max(1.2, (w * h) / (refW * 320)))
            : Math.min(1.8, Math.max(1.0, w / refW));
          const activeCount = Math.min(ambientParticles.length, Math.max(18, Math.round(baseCount * areaScale)));
          const timeSec = ts / 1000;
          const maxFall = zr.fullscreen ? h + 14 : (hy + 23);
          ambientBgCtx.fillStyle = `rgb(${sp.flakeRgb})`;
          for (let i = 0; i < activeCount; i++) {
            const p = ambientParticles[i];
            const prevY = p.y;
            p.y += p.vy * dtSec;
            p.x += Math.sin(timeSec * p.sw + p.ph) * 7 * dtSec;
            // Deposit onto official snow drift when crossing top of composer
            if (hostRect && ambientSnowSim) {
              const sx = zr.left + p.x;
              const sy = zr.top + p.y;
              const prevSy = zr.top + prevY;
              const relHostX = sx - hostRect.left;
              if (relHostX > 3 && relHostX < hostRect.width - 3) {
                const surf = ambientSnowSim.getRidgeSurfaceOffset(relHostX);
                if (surf.valid) {
                  const surfScreenY = hostRect.top - 5 + surf.drop - surf.height;
                  if (prevSy < surfScreenY && sy >= surfScreenY) {
                    ambientSnowSim.depositAtHostX(relHostX, p.r);
                    ambientParticles[i] = makeAmbientParticle('snow', w, hy, false);
                    continue;
                  }
                }
              }
            }
            if (p.y > maxFall || p.x > w + 12 || p.x < -12) {
              ambientParticles[i] = makeAmbientParticle('snow', w, hy, false);
              continue;
            }
            const fadeTop = clamp01(p.y / 22);
            const fadeBot = zr.fullscreen ? 1 : (p.y > hy - 1 ? clamp01(1 - (p.y - (hy - 1)) / 18) : 1);
            const alpha = p.alpha * sp.flakeAlphaScale * fadeTop * fadeBot;
            if (alpha > 0.01) {
              ambientBgCtx.globalAlpha = clamp01(alpha);
              ambientBgCtx.beginPath();
              ambientBgCtx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
              ambientBgCtx.fill();
            }
          }
          ambientBgCtx.globalAlpha = 1;
        }
      }
    } else if (ambientBgCanvas && ambientBgCtx) {
      const zr = ambientZoneRect;
      const w = zr.width || 0;
      const h = zr.height || 0;
      const hy = zr.horizonY || 101;
      if (w > 0 && h > 0) {
        ambientBgCtx.clearRect(0, 0, w, h);
        const maxFall = zr.fullscreen ? h + 14 : (hy + 23);
        for (let i = 0; i < ambientParticles.length; i++) {
          const p = ambientParticles[i];
          p.phase += 0.018;
          p.x += p.vx + Math.sin(p.phase) * 0.24;
          p.y += p.vy;
          p.rot += p.vrot;
          if (eff === 'stardust' && p.y < -8) ambientParticles[i] = makeAmbientParticle(eff, w, hy, false);
          else if (eff !== 'stardust' && (p.y > maxFall || p.x > w + 16 || p.x < -16)) ambientParticles[i] = makeAmbientParticle(eff, w, hy, false);

          const edgeFade = zr.fullscreen
            ? Math.min(1, Math.max(0, p.y / 22))
            : (Math.min(1, Math.max(0, p.y / 22)) * (p.y > hy + 4 ? Math.max(0, 1 - (p.y - (hy + 4)) / 18) : 1));
          if (edgeFade <= 0.01) continue;
          ambientBgCtx.save();
          if (eff === 'stardust') {
            const pulse = 0.45 + 0.55 * Math.abs(Math.sin(p.phase * 1.3));
            const col = p.hue > 0.45 ? t.gold : t.accent;
            ambientBgCtx.fillStyle = col;
            ambientBgCtx.globalAlpha = p.alpha * pulse * edgeFade;
            ambientBgCtx.beginPath();
            ambientBgCtx.arc(p.x, p.y, p.r * 0.65, 0, Math.PI * 2);
            ambientBgCtx.fill();
            ambientBgCtx.globalAlpha = p.alpha * pulse * edgeFade * 0.24;
            ambientBgCtx.beginPath();
            ambientBgCtx.arc(p.x, p.y, p.r * 1.85, 0, Math.PI * 2);
            ambientBgCtx.fill();
          } else if (eff === 'sakura') {
            ambientBgCtx.translate(p.x, p.y);
            ambientBgCtx.rotate(p.rot);
            ambientBgCtx.fillStyle = p.hue > 0.5 ? '#f9a8d4' : '#fbcfe8';
            ambientBgCtx.globalAlpha = p.alpha * edgeFade * 0.9;
            const sz = p.r * 1.35;
            ambientBgCtx.beginPath();
            ambientBgCtx.moveTo(0, -sz * 0.55);
            ambientBgCtx.quadraticCurveTo(sz, -sz * 0.65, sz, 0);
            ambientBgCtx.quadraticCurveTo(sz, sz * 0.65, 0, sz * 0.55);
            ambientBgCtx.quadraticCurveTo(-sz * 0.9, sz * 0.5, -sz * 0.7, 0);
            ambientBgCtx.quadraticCurveTo(-sz * 0.9, -sz * 0.5, 0, -sz * 0.55);
            ambientBgCtx.fill();
          } else if (eff === 'autumn') {
            ambientBgCtx.translate(p.x, p.y);
            ambientBgCtx.rotate(p.rot);
            ambientBgCtx.fillStyle = p.hue > 0.6 ? '#f59e0b' : (p.hue > 0.25 ? '#e06d44' : '#D97757');
            ambientBgCtx.globalAlpha = p.alpha * edgeFade * 0.9;
            const sz = p.r * 1.4;
            ambientBgCtx.beginPath();
            ambientBgCtx.moveTo(-sz, 0);
            ambientBgCtx.quadraticCurveTo(0, -sz * 0.85, sz, 0);
            ambientBgCtx.quadraticCurveTo(0, sz * 0.85, -sz, 0);
            ambientBgCtx.fill();
          }
          ambientBgCtx.restore();
        }
      }
    }

    // Track real pixel pets (.ag-v2-mascot-actor & mini crabs) and stamp footprints on ambientTopHost
    if (ambientTopHost && ambientTopHost.isConnected && ambientFpCanvas && ambientFpCtx) {
      const cardRect = ambientTopHost.getBoundingClientRect();
      const fw = Math.max(1, cardRect.width);
      ambientFpCtx.clearRect(0, 0, fw, 26);
      const actors = ambientTopHost.querySelectorAll('.ag-cs-dual-stage .ag-v2-mascot-actor, .ag-cs-dual-stage .ag-v2-mini-crab-canvas');
      for (let i = 0; i < actors.length; i++) {
        const act = actors[i];
        const ar = act.getBoundingClientRect();
        if (!ar || ar.width < 12 || Math.abs(ar.bottom - cardRect.top) > 30) continue;
        const relX = ar.left + ar.width * 0.5 - cardRect.left;
        if (relX < 6 || relX > fw - 6) continue;
        let tr = petTrackMap.get(act);
        if (!tr) {
          tr = { lastX: relX, parity: 0 };
          petTrackMap.set(act, tr);
        } else if (Math.abs(relX - tr.lastX) >= 11) {
          const dir = relX >= tr.lastX ? 1 : -1;
          tr.lastX = relX;
          tr.parity = 1 - tr.parity;
          let fy = 15 + tr.parity * 2;
          if (eff === 'snow' && ambientSnowSim) {
            const surf = ambientSnowSim.getRidgeSurfaceOffset(relX);
            if (surf.valid) {
              fy = Math.max(3, Math.min(20, Math.round(11 + surf.drop - surf.height * 0.55) + tr.parity));
              if (Math.random() < 0.65) ambientSnowSim.spawnPetKick(relX, dir);
            }
          }
          ambientFootprints.push({ x: relX, y: fy, dir, life: 1.0 });
          if (eff !== 'snow' && Math.random() < 0.6) {
            ambientSparks.push({
              x: relX,
              y: fy,
              vx: -dir * (0.25 + Math.random() * 0.5),
              vy: -(0.3 + Math.random() * 0.55),
              life: 1.0,
              color: eff === 'sakura' ? '#f9a8d4' : (eff === 'stardust' ? t.gold : '#f59e0b')
            });
          }
        }
      }

      for (let i = ambientFootprints.length - 1; i >= 0; i--) {
        const fp = ambientFootprints[i];
        fp.life -= dtMs / 3600;
        if (fp.life <= 0) { ambientFootprints.splice(i, 1); continue; }
        const a = Math.min(1, fp.life * 1.25);
        ambientFpCtx.save();
        if (eff === 'snow') {
          ambientFpCtx.globalAlpha = a * 0.72;
          ambientFpCtx.fillStyle = t.footprintMain;
          ambientFpCtx.fillRect(Math.round(fp.x), Math.round(fp.y), 3, 2);
          ambientFpCtx.fillRect(Math.round(fp.x + (fp.dir > 0 ? 3 : -2)), Math.round(fp.y - 1), 2, 1);
          ambientFpCtx.fillStyle = '#ffffff';
          ambientFpCtx.globalAlpha = a * 0.42;
          ambientFpCtx.fillRect(Math.round(fp.x), Math.round(fp.y + 2), 3, 1);
        } else if (eff === 'stardust') {
          ambientFpCtx.globalAlpha = a * 0.85;
          ambientFpCtx.fillStyle = t.gold;
          ambientFpCtx.fillRect(Math.round(fp.x), Math.round(fp.y), 3, 2);
          ambientFpCtx.globalAlpha = a * 0.45;
          ambientFpCtx.fillStyle = t.accent;
          ambientFpCtx.fillRect(Math.round(fp.x - 1), Math.round(fp.y - 1), 5, 1);
        } else if (eff === 'sakura') {
          ambientFpCtx.globalAlpha = a * 0.82;
          ambientFpCtx.fillStyle = '#f472b6';
          ambientFpCtx.fillRect(Math.round(fp.x), Math.round(fp.y), 3, 2);
          ambientFpCtx.fillStyle = '#fbcfe8';
          ambientFpCtx.fillRect(Math.round(fp.x + 2), Math.round(fp.y - 1), 2, 1);
        } else {
          ambientFpCtx.globalAlpha = a * 0.85;
          ambientFpCtx.fillStyle = '#f59e0b';
          ambientFpCtx.fillRect(Math.round(fp.x), Math.round(fp.y), 3, 2);
          ambientFpCtx.fillStyle = '#D97757';
          ambientFpCtx.fillRect(Math.round(fp.x - 1), Math.round(fp.y + 1), 2, 1);
        }
        ambientFpCtx.restore();
      }

      for (let i = ambientSparks.length - 1; i >= 0; i--) {
        const s = ambientSparks[i];
        s.x += s.vx;
        s.y += s.vy;
        s.life -= 0.036;
        if (s.life <= 0) { ambientSparks.splice(i, 1); continue; }
        ambientFpCtx.globalAlpha = s.life * 0.85;
        ambientFpCtx.fillStyle = s.color;
        ambientFpCtx.fillRect(Math.round(s.x), Math.round(s.y), 2, 2);
      }
      ambientFpCtx.globalAlpha = 1;
    }

    ambientRafId = requestAnimationFrame(tickAmbient);
  }

  function syncAmbientEffect(forceReinit = false) {
    if (ambientDisposed) return;
    const eff = ambientMode;
    syncAmbientActiveAttr();
    if (eff === 'off') {
      unmountAllAmbient();
      return;
    }
    if (!ambientBgCanvas && document.body) {
      ambientBgCanvas = document.createElement('canvas');
      ambientBgCanvas.id = 'ag-ambient-bg-canvas';
      ambientBgCanvas.setAttribute('aria-hidden', 'true');
      ambientBgCanvas.setAttribute('data-ag-no-i18n', '1');
      ambientBgCanvas.setAttribute('data-ag-no-ctx', '1');
      ambientBgCanvas.setAttribute('data-ag-owned', '1');
      document.body.appendChild(ambientBgCanvas);
      ambientBgCtx = typeof ambientBgCanvas.getContext === 'function' ? ambientBgCanvas.getContext('2d') : null;
      resizeAmbientCanvases();
      forceReinit = true;
    }
    mountAmbientComposer();
    renderAmbientComposerDeco();
    resizeAmbientCanvases();
    if (eff === 'snow') syncAmbientSnowContext(forceReinit);
    if (forceReinit || !ambientParticles.length) {
      const cnt = eff === 'snow' ? 110 : (AMBIENT_COUNTS[eff] || 28);
      const w = ambientZoneRect.width || window.innerWidth || 900;
      const hy = ambientZoneRect.horizonY || 101;
      ambientParticles = Array.from({ length: cnt }, () => makeAmbientParticle(eff, w, hy, true));
      ambientFootprints = [];
      ambientSparks = [];
    }
    const reduced = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!reduced && !ambientRafId && !document.hidden) {
      ambientLastTs = 0;
      ambientRafId = requestAnimationFrame(tickAmbient);
    }
  }

  function scheduleAmbientSync() {
    if (ambientDisposed || ambientSyncTimer || ambientMode === 'off') return;
    ambientSyncTimer = setTimeout(() => {
      ambientSyncTimer = null;
      mountAmbientComposer();
      if (ambientMode === 'snow') syncAmbientSnowContext(false);
    }, 120);
  }

  const onAmbientPrefsSync = (ev) => {
    try {
      const p = typeof ev.detail === 'string' ? JSON.parse(ev.detail) : ev.detail;
      const cur = getPrefs();
      const next = normalizeAmbient(p && typeof p.ambient === 'string' ? p.ambient : cur.ambient);
      const nextScope = normalizeAmbientScope(p && typeof p.ambientScope === 'string' ? p.ambientScope : cur.ambientScope);
      if (next !== ambientMode || nextScope !== ambientScope) {
        ambientMode = next;
        ambientScope = nextScope;
        syncAmbientEffect(true);
      }
    } catch (_) {}
  };
  const onAmbientMetricsSync = () => {
    if (ambientMode === 'snow' && !ambientDisposed) {
      syncAmbientSnowContext(false);
    }
  };
  const onAmbientVisibility = () => {
    if (!document.hidden && ambientMode !== 'off' && !ambientRafId && !ambientDisposed) {
      ambientLastTs = 0;
      const reduced = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (!reduced) ambientRafId = requestAnimationFrame(tickAmbient);
    } else if (document.hidden && ambientSnowSim) {
      ambientSnowSim.clearPuffs();
    }
  };
  const onAmbientResize = () => {
    if (ambientMode !== 'off') resizeAmbientCanvases();
  };
  document.addEventListener('__ag_v10_addon_prefs_sync', onAmbientPrefsSync);
  document.addEventListener('__ag_v10_metrics_sync', onAmbientMetricsSync);
  document.addEventListener('visibilitychange', onAmbientVisibility);
  window.addEventListener('resize', onAmbientResize);

  if (typeof MutationObserver === 'function' && document.body) {
    ambientObs = new MutationObserver((muts) => {
      if (ambientMode === 'off') return;
      for (let i = 0; i < muts.length; i++) {
        const m = muts[i];
        if (m.type === 'attributes') {
          if (m.target === document.documentElement || m.target === document.body) {
            renderAmbientComposerDeco();
            return;
          }
        }
        const t = m.target;
        if (t && typeof t.closest === 'function' && t.closest('#ag-ambient-top-edge, #ag-ambient-corners, #ag-ambient-footprints-canvas, .ag-cs-crab, [data-testid="autoscroll-viewport"]')) continue;
        scheduleAmbientSync();
        return;
      }
    });
    ambientObs.observe(document.documentElement, { attributes: true, attributeFilter: ['class', 'data-ag-theme-mode', 'data-ag-preset', 'data-ag-dark-preset'] });
    ambientObs.observe(document.body, { childList: true, subtree: true });
  }
  syncAmbientEffect(true);
  cleanups.push(() => {
    ambientDisposed = true;
    if (ambientSyncTimer) { clearTimeout(ambientSyncTimer); ambientSyncTimer = null; }
    if (ambientObs) { try { ambientObs.disconnect(); } catch (_) {} ambientObs = null; }
    document.removeEventListener('__ag_v10_addon_prefs_sync', onAmbientPrefsSync);
    document.removeEventListener('__ag_v10_metrics_sync', onAmbientMetricsSync);
    document.removeEventListener('visibilitychange', onAmbientVisibility);
    window.removeEventListener('resize', onAmbientResize);
    unmountAllAmbient();
  });

  // ── 6. Gemini Neko Assistant & Context Deep Observer (MIT Rewrite) ─────────
  (function initNekoAndObserver() {
    const NEKO_STYLE_ID = 'ag-neko-observer-css';
    const NEKO_ROOT_ID = 'ag-neko-pet-root';
    const OBS_MODAL_ID = 'ag-context-observer-modal';
    const REVIEW_AUTO_HIDE_MS = 4000;
    const AUDIO_IDLE_MS = 60000;
    const RELEASE_LEAD_MS = 28;
    const FRAME_KEYS = ['idle', 'eat', 'grin', 'xd', 'wait'];

    const BUILTIN_DIALOGUES = [
      '好猫猫... ♥',
      '今天也要一起写厉害的代码喵！',
      '上下文才占 {ctx_pct}%，本喵还很有精神喵！',
      '当前在用 {model}，有需要随时叫本喵～',
      '吃饱大米就继续干活喵！',
      '不知道用户有什么用…反正本喵很可爱喵！',
      '别戳太用力啦……会变笨的喵 ><',
      '右键点我可以打开「上下文深度观察窗」和挂件设置喵～'
    ];

    const NEKO_CSS = `
#${NEKO_ROOT_ID} {
  position: fixed;
  right: 0;
  bottom: 0;
  width: var(--gn-size, 112px);
  height: var(--gn-size, 112px);
  z-index: 2147483643;
  pointer-events: none;
  user-select: none;
  -webkit-app-region: no-drag;
  transition: left 0.28s cubic-bezier(0.22, 1, 0.36, 1), top 0.28s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.2s ease;
  font-family: var(--font-sans, -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif);
}
#${NEKO_ROOT_ID}.is-panel-open { z-index: 2147483647; }
#${NEKO_ROOT_ID}.is-dragging, #${NEKO_ROOT_ID}.is-resizing { transition: none !important; }
#${NEKO_ROOT_ID} * { box-sizing: border-box; -webkit-app-region: no-drag; }
#${NEKO_ROOT_ID} .gn-stage { position: relative; width: 100%; height: 100%; pointer-events: none; }
#${NEKO_ROOT_ID} .gn-avatar-btn {
  position: relative; width: 100%; height: 100%; padding: 0; border: 0; background: transparent;
  pointer-events: auto; cursor: grab; outline: none !important; -webkit-tap-highlight-color: transparent;
}
#${NEKO_ROOT_ID} .gn-avatar-btn:focus, #${NEKO_ROOT_ID} .gn-avatar-btn:focus-visible { outline: none !important; box-shadow: none !important; }
#${NEKO_ROOT_ID}.is-dragging .gn-avatar-btn { cursor: grabbing; }
#${NEKO_ROOT_ID} .gn-avatar-flip {
  width: 100%; height: 100%; transform-origin: 50% 100%;
  transition: transform 0.24s cubic-bezier(0.34, 1.56, 0.64, 1); pointer-events: none;
}
#${NEKO_ROOT_ID}.is-top .gn-avatar-flip { transform-origin: 50% 0%; }
#${NEKO_ROOT_ID}.is-left .gn-avatar-flip { transform: scaleX(-1); }
#${NEKO_ROOT_ID} .gn-avatar-btn.is-pressed .gn-avatar-flip {
  transform: scaleX(1.06) scaleY(0.87) !important; transition: transform 0.07s ease-out !important;
}
#${NEKO_ROOT_ID}.is-left .gn-avatar-btn.is-pressed .gn-avatar-flip {
  transform: scaleX(-1.06) scaleY(0.87) !important;
}
#${NEKO_ROOT_ID} .gn-avatar-anim { width: 100%; height: 100%; position: relative; pointer-events: none; animation: agGnFloat 4.4s ease-in-out infinite; }
#${NEKO_ROOT_ID}[data-pose="eat"] .gn-avatar-anim { animation: agGnEat 0.68s ease-in-out infinite; }
#${NEKO_ROOT_ID}[data-pose="xd"] .gn-avatar-anim { animation: agGnPoke 0.38s ease-out; }
#${NEKO_ROOT_ID}[data-pose="grin"] .gn-avatar-anim { animation: agGnGrin 0.55s ease-in-out infinite; }
#${NEKO_ROOT_ID}[data-pose="wait"] .gn-avatar-anim { animation: agGnWait 0.9s ease-in-out infinite; }
@keyframes agGnFloat { 0%,100%{transform:translateY(0)} 50%{transform:translateY(-2.5px)} }
@keyframes agGnEat { 0%,100%{transform:translateY(0) scale(1,1)} 35%{transform:translateY(1px) scale(1.02,0.98)} 70%{transform:translateY(-2px) scale(0.99,1.02)} }
@keyframes agGnPoke { 0%{transform:scale(1.04,0.94) rotate(-2deg)} 45%{transform:scale(0.97,1.04) rotate(2deg)} 100%{transform:scale(1,1) rotate(0)} }
@keyframes agGnGrin { 0%,100%{transform:translateY(0) rotate(-1deg)} 50%{transform:translateY(-3px) rotate(1.5deg)} }
@keyframes agGnWait { 0%,100%{transform:translateY(0) rotate(0)} 25%{transform:translateY(-3.5px) rotate(-1.6deg)} 50%{transform:translateY(0) rotate(0)} 75%{transform:translateY(-2.5px) rotate(1.6deg)} }
#${NEKO_ROOT_ID} .gn-frame {
  position: absolute; inset: 0; width: 100%; height: 100%; object-fit: contain; object-position: bottom right;
  opacity: 0; pointer-events: none; -webkit-user-drag: none; user-select: none;
}
#${NEKO_ROOT_ID} .gn-frame.is-active { opacity: 1; }

#${NEKO_ROOT_ID} .gn-thought-wrap {
  position: absolute; bottom: calc(100% - 4px); right: 12px;
  width: min(calc(222px * var(--gn-bubble-scale, 1)), calc(100vw - 24px));
  height: calc(152px * var(--gn-bubble-scale, 1));
  pointer-events: none; opacity: 0; transform: translateY(8px) scale(0.92); transform-origin: 76% 96%;
  transition: opacity 0.2s ease, transform 0.22s cubic-bezier(0.34, 1.4, 0.64, 1), width 0.16s ease, height 0.16s ease;
  z-index: 9;
}
#${NEKO_ROOT_ID}.is-left .gn-thought-wrap { right: auto; left: 12px; transform-origin: 24% 96%; }
#${NEKO_ROOT_ID}.is-top .gn-thought-wrap { bottom: auto; top: calc(100% - 4px); transform: translateY(-8px) scale(0.92); transform-origin: 76% 4%; }
#${NEKO_ROOT_ID}.is-top.is-left .gn-thought-wrap { transform-origin: 24% 4%; }
#${NEKO_ROOT_ID}.is-bubble-open .gn-thought-wrap { opacity: 1; transform: translateY(0) scale(1); }
#${NEKO_ROOT_ID}.is-panel-open .gn-thought-wrap,
#${NEKO_ROOT_ID}.is-panel-open .gn-thought-hit { opacity: 0 !important; pointer-events: none !important; }
#${NEKO_ROOT_ID}.is-bubble-passthrough .gn-thought-wrap,
#${NEKO_ROOT_ID}.is-bubble-passthrough .gn-thought-wrap *,
#${NEKO_ROOT_ID}.is-bubble-passthrough .gn-thought-hit { pointer-events: none !important; cursor: default !important; }
#${NEKO_ROOT_ID} .gn-thought-svg {
  width: 100%; height: 100%; display: block; overflow: visible; pointer-events: none;
  filter: drop-shadow(0 8px 20px rgba(15, 23, 42, 0.22)); transition: transform 0.25s ease;
}
#${NEKO_ROOT_ID}.is-left .gn-thought-svg { transform: scaleX(-1); }
#${NEKO_ROOT_ID}.is-top .gn-thought-svg { transform: scaleY(-1); }
#${NEKO_ROOT_ID}.is-top.is-left .gn-thought-svg { transform: scale(-1, -1); }
#${NEKO_ROOT_ID}.is-review-alert .gn-thought-svg ellipse { stroke: #d97706; }
#${NEKO_ROOT_ID} .gn-thought-hit {
  position: absolute; left: 8%; top: 5%; width: 84%; height: 65%; border-radius: 999px;
  pointer-events: none; cursor: pointer; display: flex; flex-direction: column;
  align-items: center; justify-content: center; text-align: center;
  padding: calc(14px * var(--gn-bubble-scale, 1)) calc(12px * var(--gn-bubble-scale, 1)) calc(2px * var(--gn-bubble-scale, 1));
  overflow: hidden; transition: opacity 0.12s ease;
}
#${NEKO_ROOT_ID}.is-bubble-open .gn-thought-hit { pointer-events: auto; }
#${NEKO_ROOT_ID}.is-top .gn-thought-hit { top: 30%; }
#${NEKO_ROOT_ID} .gn-thought-hit.is-fading { opacity: 0; }
.gn-th-label { font-size: calc(11px * var(--gn-bubble-scale, 1) * var(--gn-bubble-font-scale, 1)); font-weight: 700; color: #3b4b8c; line-height: 1.2; }
.gn-th-proj { font-size: calc(14px * var(--gn-bubble-scale, 1) * var(--gn-bubble-font-scale, 1)); font-weight: 900; color: #b45309; line-height: 1.25; max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.gn-th-sub { font-size: calc(10px * var(--gn-bubble-scale, 1) * var(--gn-bubble-font-scale, 1)); font-weight: 600; color: #5b6b88; line-height: 1.25; }
.gn-th-line {
  font-size: calc(13px * var(--gn-bubble-scale, 1) * var(--gn-bubble-font-scale, 1)); font-weight: 800; color: #33418c; line-height: 1.35;
  word-break: break-word; max-width: 100%; display: -webkit-box; -webkit-line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden;
}
.gn-th-hint { margin-top: 3px; font-size: calc(9px * var(--gn-bubble-scale, 1) * var(--gn-bubble-font-scale, 1)); color: #94a3b8; font-weight: 600; }

#${NEKO_ROOT_ID} .gn-panel {
  position: absolute; bottom: calc(100% + 6px); right: 8px; width: 304px; max-width: calc(100vw - 20px);
  max-height: min(76vh, 540px); overflow-y: auto; padding: 11px 12px; border-radius: 14px;
  background: var(--popover, var(--card, #181a24)); color: var(--foreground, #f8fafc);
  border: 1px solid color-mix(in srgb, var(--border, rgba(167, 139, 250, 0.35)) 80%, #8b5cf6 20%);
  box-shadow: 0 18px 44px rgba(0, 0, 0, 0.44); backdrop-filter: blur(16px); z-index: 12;
  opacity: 0; visibility: hidden; pointer-events: none; transform: translateY(8px) scale(0.97);
  transition: opacity 0.18s ease, transform 0.18s ease, visibility 0.18s ease;
}
#${NEKO_ROOT_ID}.is-left .gn-panel { right: auto; left: 8px; }
#${NEKO_ROOT_ID}.is-top .gn-panel { bottom: auto; top: calc(100% + 6px); transform: translateY(-8px) scale(0.97); }
#${NEKO_ROOT_ID}.is-panel-open .gn-panel { opacity: 1; visibility: visible; pointer-events: auto; transform: translateY(0) scale(1); }
.gn-card-head { display: flex; align-items: center; justify-content: space-between; gap: 6px; padding-bottom: 8px; border-bottom: 1px solid color-mix(in srgb, var(--border, rgba(255,255,255,0.12)) 85%, transparent); }
.gn-card-title { display: flex; align-items: center; gap: 6px; font-size: 12.5px; font-weight: 800; min-width: 0; }
.gn-state-tag { font-size: 10px; font-weight: 700; padding: 1px 6px; border-radius: 999px; background: rgba(139,92,246,0.18); color: color-mix(in srgb, #8b5cf6 60%, var(--foreground, #e9d5ff)); border: 1px solid rgba(139,92,246,0.38); white-space: nowrap; }
.gn-state-tag.is-eat { background: rgba(245,158,11,0.18); color: color-mix(in srgb, #f59e0b 68%, var(--foreground, #fef3c7)); border-color: rgba(245,158,11,0.42); }
.gn-state-tag.is-xd { background: rgba(236,72,153,0.18); color: color-mix(in srgb, #ec4899 68%, var(--foreground, #fce7f3)); border-color: rgba(236,72,153,0.42); }
.gn-state-tag.is-grin { background: rgba(16,185,129,0.18); color: color-mix(in srgb, #10b981 68%, var(--foreground, #d1fae5)); border-color: rgba(16,185,129,0.42); }
.gn-state-tag.is-wait { background: rgba(245,158,11,0.22); color: color-mix(in srgb, #d97706 72%, var(--foreground, #fef3c7)); border-color: rgba(217,119,6,0.5); }
.gn-card-sec { margin-top: 9px; }
.gn-kv { padding: 7px 9px; border-radius: 8px; background: color-mix(in srgb, var(--foreground, #fff) 4%, transparent); border: 1px solid color-mix(in srgb, var(--border, rgba(255,255,255,0.1)) 85%, transparent); font-size: 11px; }
.gn-card-actions { display: flex; gap: 6px; margin-top: 10px; flex-wrap: wrap; }
.gn-btn {
  flex: 1 1 auto; padding: 6px 8px; border-radius: 8px;
  border: 1px solid color-mix(in srgb, var(--border, rgba(255,255,255,0.18)) 90%, transparent);
  background: color-mix(in srgb, var(--foreground, #fff) 6%, transparent); color: inherit;
  font-size: 11.5px; font-weight: 600; cursor: pointer; text-align: center; white-space: nowrap;
  transition: border-color 0.14s ease, background 0.14s ease;
}
.gn-btn:hover { border-color: #8b5cf6; background: rgba(139, 92, 246, 0.15); }
.gn-btn-primary { background: linear-gradient(135deg, #7c3aed, #2563eb); color: #fff; border-color: transparent; }
.gn-btn-primary:hover { filter: brightness(1.08); background: linear-gradient(135deg, #7c3aed, #2563eb); }
.gn-chip {
  padding: 3px 8px; border-radius: 999px;
  border: 1px solid color-mix(in srgb, var(--border, rgba(148,163,184,0.3)) 85%, transparent);
  background: color-mix(in srgb, var(--foreground, #fff) 5%, transparent); color: inherit;
  font-size: 10.5px; font-weight: 600; cursor: pointer; white-space: nowrap;
}
.gn-chip:hover { border-color: #8b5cf6; }
.gn-chip.is-active { background: var(--primary, #7c3aed); color: #fff; border-color: transparent; }
.gn-set-row { margin-top: 8px; padding-top: 8px; border-top: 1px solid color-mix(in srgb, var(--border, rgba(255,255,255,0.08)) 85%, transparent); }
.gn-set-label { display: flex; justify-content: space-between; align-items: center; font-size: 11.5px; font-weight: 600; margin-bottom: 5px; }
.gn-range { width: 100%; accent-color: #8b5cf6; cursor: pointer; }
.gn-chip-row { display: flex; flex-wrap: wrap; gap: 4px; }
.gn-input-row { display: flex; gap: 6px; align-items: center; }
.gn-text-input {
  flex: 1; min-width: 0; padding: 5px 8px; border-radius: 7px;
  border: 1px solid color-mix(in srgb, var(--border, rgba(255,255,255,0.22)) 90%, transparent);
  background: color-mix(in srgb, var(--foreground, #fff) 5%, transparent); color: inherit; font-size: 11px; outline: none;
}
.gn-text-input:focus { border-color: #8b5cf6; }
.gn-dialogue-list { margin-top: 6px; max-height: 92px; overflow-y: auto; display: flex; flex-direction: column; gap: 3px; }
.gn-dialogue-item { display: flex; align-items: center; justify-content: space-between; gap: 6px; padding: 3px 6px; border-radius: 6px; background: color-mix(in srgb, var(--foreground, #fff) 5%, transparent); font-size: 10.5px; }
.gn-dialogue-item span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.gn-del-btn { border: 0; background: transparent; color: var(--muted-foreground, #94a3b8); cursor: pointer; font-size: 12px; padding: 0 3px; line-height: 1; }
.gn-del-btn:hover { color: #ef4444; }
.gn-particle { position: fixed; z-index: 2147483645; pointer-events: none; font-size: 14px; font-weight: 700; animation: agGnParticleRise 0.92s cubic-bezier(0.22, 1, 0.36, 1) forwards; }
@keyframes agGnParticleRise { 0%{opacity:0;transform:translate(-50%,0) scale(0.6)} 20%{opacity:1;transform:translate(-50%,-10px) scale(1.12)} 100%{opacity:0;transform:translate(-50%,-48px) scale(0.88)} }
@media (prefers-reduced-motion: reduce) { #${NEKO_ROOT_ID} .gn-avatar-anim { animation: none !important; } }

#${OBS_MODAL_ID} {
  position: fixed; inset: 0; z-index: 2147483647; background: rgba(9, 11, 20, 0.56); backdrop-filter: blur(6px);
  display: none; align-items: center; justify-content: center; padding: 20px; -webkit-app-region: no-drag;
  font-family: var(--font-sans, -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif);
}
#${OBS_MODAL_ID}.is-open { display: flex; }
#${OBS_MODAL_ID} * { box-sizing: border-box; -webkit-app-region: no-drag; }
.ag-obs-card {
  width: min(760px, 95vw); max-height: 86vh; display: flex; flex-direction: column; border-radius: 16px;
  background: var(--popover, var(--card, #141722)); color: var(--foreground, #f8fafc);
  border: 1px solid color-mix(in srgb, var(--border, rgba(139,92,246,0.35)) 75%, #8b5cf6 25%);
  box-shadow: 0 24px 64px rgba(0, 0, 0, 0.52); overflow: hidden; pointer-events: auto;
}
.ag-obs-head { flex-shrink: 0; padding: 13px 18px; display: flex; align-items: center; justify-content: space-between; gap: 10px; border-bottom: 1px solid color-mix(in srgb, var(--border, rgba(255,255,255,0.12)) 85%, transparent); }
.ag-obs-select { max-width: 300px; padding: 4px 8px; border-radius: 8px; border: 1px solid var(--border, rgba(148,163,184,.35)); background: var(--card, transparent); color: inherit; font-size: 12px; }
.ag-obs-body { flex: 1 1 auto; min-height: 0; padding: 15px 18px 20px; overflow-y: auto; overscroll-behavior: contain; }
.ag-obs-body > * + * { margin-top: 12px; }
.ag-obs-cards { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 8px; }
@media (max-width: 640px) { .ag-obs-cards { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
.ag-obs-box { padding: 11px 13px; border-radius: 11px; background: color-mix(in srgb, var(--foreground, #fff) 4%, transparent); border: 1px solid color-mix(in srgb, var(--border, rgba(255,255,255,0.1)) 90%, transparent); }
.ag-obs-box-title { font-size: 12px; font-weight: 700; margin-bottom: 8px; display: flex; justify-content: space-between; align-items: center; gap: 8px; }
.ag-obs-kv-k { font-size: 10.5px; color: var(--muted-foreground, #94a3b8); margin-bottom: 3px; }
.ag-obs-kv-v { font-size: 14px; font-weight: 800; }
.ag-obs-row { display: flex; justify-content: space-between; align-items: center; gap: 10px; font-size: 12px; padding: 3px 0; }
.ag-obs-bar-row { margin-bottom: 7px; }
.ag-obs-bar-meta { display: flex; justify-content: space-between; align-items: center; gap: 8px; font-size: 11.5px; margin-bottom: 3px; }
.ag-obs-bar-track { height: 6px; border-radius: 999px; background: color-mix(in srgb, var(--foreground, #fff) 10%, transparent); overflow: hidden; }
.ag-obs-bar-fill { height: 100%; border-radius: 999px; transition: width 0.25s ease; }
.ag-obs-mono { font-variant-numeric: tabular-nums; font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; }
`;

    let nekoStyleEl = document.getElementById(NEKO_STYLE_ID);
    if (!nekoStyleEl) {
      nekoStyleEl = document.createElement('style');
      nekoStyleEl.id = NEKO_STYLE_ID;
      (document.head || document.documentElement).appendChild(nekoStyleEl);
    }
    nekoStyleEl.textContent = NEKO_CSS;

    const st = {
      booted: false,
      disposed: false,
      prefs: {
        size: 112, bubbleScale: 1, bubbleFontScale: 1, bubbleAutoHideSec: 8, opacity: 1,
        soundEnabled: true, soundSet: 'boing', volume: 0.78, customAudioPath: '',
        completionEasterEgg: true, completionSound: false, reviewAlertEnabled: true, reviewAlertSound: true,
        skin: 'purple', anchor: { v: 2, hAnchor: 'right', hDist: 0, vAnchor: 'bottom', vDist: 0 },
        patCount: 0, customDialogues: [], customFrames: { idle: '', eat: '', grin: '', xd: '', wait: '' },
      },
      frames: {},
      defaultFrames: {},
      builtinSkins: { purple: {}, heterochromia: {} },
      soundsB64: {},
      customAudio: null,
      activeConvId: '__init__',
      refreshSeq: 0,
      convState: null,
      waitingProjects: [],
      panelMode: '',
      bubbleStage: 0, // 0 closed, 2 dialogue, 4 review alert
      currentDialogue: '',
      lastDialogueText: '',
      pokeUntil: 0,
      pokeTimer: null,
      celebrateUntil: 0,
      celebrateTimer: null,
      pokeCombo: 0,
      lastPokeAt: 0,
      wasThinking: false,
      pokeBubbleTimer: null,
      reviewBubbleTimer: null,
      bubbleHovered: false,
      activeReview: null,
      alertedReviewKeys: new Set(),
      dismissedReviewKeys: new Set(),
      reviewClearGrace: new Map(),
      curPose: 'idle',
      composing: false,
      pollTimer: null,
      obsModalOpen: false,
      obsConvId: '',
      obsConvList: [],
      obsBreakdown: null,
      obsLoading: false,
    };

    const esc = (v) => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    const fmtTok = (n) => {
      const v = Number(n) || 0;
      if (v >= 1e6) return `${(v / 1e6).toFixed(2)}M`;
      if (v >= 1000) return `${(v / 1000).toFixed(1)}K`;
      return String(Math.round(v));
    };
    const pctCol = (p) => (p >= 85 ? '#ef4444' : (p >= 60 ? '#f59e0b' : '#3b82f6'));
    const isVis = (el) => {
      if (!el || typeof el.getBoundingClientRect !== 'function') return false;
      const r = el.getBoundingClientRect();
      return r.width > 0 && r.height > 0;
    };
    const qVisAll = (sel, root = document) => Array.from((root || document).querySelectorAll(sel)).filter(isVis);
    const fVis = (sel, root = document) => qVisAll(sel, root)[0] || null;

    function detectConvId() {
      const lp = (window.location && window.location.pathname) || '';
      const lh = (window.location && window.location.hash) || '';
      const um = (`${lp} ${lh}`).match(/\/c\/([0-9a-f-]{8,})/i);
      const urlId = um ? um[1].toLowerCase() : '';
      const views = qVisAll('[data-testid="conversation-view"]');
      const av = views.length > 0 ? ((urlId && views.find((v) => (v.getAttribute('data-cascade-id') || '').trim().toLowerCase() === urlId)) || views[views.length - 1]) : null;
      if (av) {
        const attr = (av.getAttribute('data-cascade-id') || '').trim();
        if (/^[0-9a-f-]{8,}$/i.test(attr)) return attr.toLowerCase();
      }
      const ib = fVis('[data-testid="agent-input-box"], [id="antigravity.agentSidePanelInputBox"], .surface-composer') || document.querySelector('[data-testid="agent-input-box"], [id="antigravity.agentSidePanelInputBox"], .surface-composer');
      const anc = ib && ib.closest ? ib.closest('[data-cascade-id]') : null;
      if (anc && isVis(anc)) {
        const a = (anc.getAttribute('data-cascade-id') || '').trim();
        if (/^[0-9a-f-]{8,}$/i.test(a)) return a.toLowerCase();
      }
      return urlId;
    }

    const detectDomBusy = () => Boolean(document.querySelector('[data-tooltip-id="input-send-button-cancel-tooltip"]'));
    const isThinkingNow = () => detectDomBusy() || Boolean(st.convState && st.convState.isThinking);

    // Web Audio engine (idle suspend + IME safe)
    let audioCtx = null;
    let audioSuspendTimer = null;
    const decodedAudio = Object.create(null);
    const decodingAudio = Object.create(null);
    let lastPressPlay = { startedAt: 0, duration: 0 };

    function suspendAudioNow() {
      if (audioSuspendTimer) { clearTimeout(audioSuspendTimer); audioSuspendTimer = null; }
      if (audioCtx && audioCtx.state === 'running') { try { audioCtx.suspend(); } catch {} }
    }
    function armAudioIdle() {
      if (audioSuspendTimer) clearTimeout(audioSuspendTimer);
      audioSuspendTimer = setTimeout(() => { audioSuspendTimer = null; suspendAudioNow(); }, AUDIO_IDLE_MS);
    }
    function getAudioCtx(create = true) {
      if (!st.prefs.soundEnabled) return null;
      if (!audioCtx && create) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return null;
        try { audioCtx = new AC({ latencyHint: 'interactive' }); } catch { return null; }
      }
      if (audioCtx && audioCtx.state === 'suspended') { try { audioCtx.resume(); } catch {} }
      if (audioCtx) armAudioIdle();
      return audioCtx;
    }
    function decodeSoundKey(key, b64) {
      if (!key || !b64) return Promise.resolve(null);
      if (decodedAudio[key]) return Promise.resolve(decodedAudio[key]);
      if (decodingAudio[key]) return decodingAudio[key];
      const ctx = getAudioCtx(true);
      if (!ctx) return Promise.resolve(null);
      try {
        const bin = atob(b64);
        const bytes = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        decodingAudio[key] = new Promise((resolve) => {
          ctx.decodeAudioData(bytes.buffer, (buf) => { decodedAudio[key] = buf; delete decodingAudio[key]; resolve(buf); }, () => { delete decodingAudio[key]; resolve(null); });
        });
        return decodingAudio[key];
      } catch { return Promise.resolve(null); }
    }
    function warmSounds() {
      if (!st.prefs.soundEnabled || st.composing) return;
      const set = st.prefs.soundSet || 'boing';
      if (set === 'custom' && st.customAudio && st.customAudio.b64) void decodeSoundKey('custom', st.customAudio.b64);
      else {
        const s = ['boing', 'nya', 'duck'].includes(set) ? set : 'boing';
        if (st.soundsB64[`${s}_press`]) void decodeSoundKey(`${s}_press`, st.soundsB64[`${s}_press`]);
        if (st.soundsB64[`${s}_release`]) void decodeSoundKey(`${s}_release`, st.soundsB64[`${s}_release`]);
      }
      if (st.soundsB64.combo_chime) void decodeSoundKey('combo_chime', st.soundsB64.combo_chime);
      if (st.soundsB64.review_alert) void decodeSoundKey('review_alert', st.soundsB64.review_alert);
    }
    function playBuffer(buf, delaySec = 0) {
      const ctx = getAudioCtx(true);
      if (!ctx || !buf) return false;
      const vol = Math.max(0, Math.min(1, Number(st.prefs.volume) ?? 0.78));
      if (vol <= 0.001) return true;
      try {
        const g = ctx.createGain();
        g.gain.value = vol;
        g.connect(ctx.destination);
        const src = ctx.createBufferSource();
        src.buffer = buf;
        src.connect(g);
        src.start(delaySec > 0 ? ctx.currentTime + delaySec : 0);
        return true;
      } catch { return false; }
    }
    function playOsc(kind) {
      const ctx = getAudioCtx(true);
      if (!ctx) return;
      try {
        const now = ctx.currentTime;
        const vol = Math.max(0, Math.min(1, Number(st.prefs.volume) ?? 0.78)) * 0.22;
        if (vol <= 0.001) return;
        const notes = kind === 'alert' ? [880, 1108.73, 1318.51] : [kind === 'press' ? 340 : 520];
        notes.forEach((freq, idx) => {
          const t0 = now + idx * 0.095;
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(freq, t0);
          if (kind !== 'alert') osc.frequency.exponentialRampToValueAtTime(kind === 'press' ? 240 : 860, t0 + 0.08);
          gain.gain.setValueAtTime(0.001, t0);
          gain.gain.linearRampToValueAtTime(vol, t0 + 0.01);
          gain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.13);
          osc.connect(gain); gain.connect(ctx.destination);
          osc.start(t0); osc.stop(t0 + 0.14);
        });
      } catch {}
    }
    function playSoundKey(key, b64, delaySec = 0, fallback = 'release') {
      if (!st.prefs.soundEnabled) return;
      const vol = Math.max(0, Math.min(1, Number(st.prefs.volume) ?? 0.78));
      if (vol <= 0.001) return;
      if (decodedAudio[key]) { playBuffer(decodedAudio[key], delaySec); return; }
      if (b64) {
        decodeSoundKey(key, b64).then((buf) => { if (buf) playBuffer(buf, 0); else playOsc(fallback); });
        return;
      }
      playOsc(fallback);
    }
    function playPressSound() {
      if (!st.prefs.soundEnabled) return;
      const set = st.prefs.soundSet || 'boing';
      if (set === 'custom') return;
      const key = `${set}_press`;
      const buf = decodedAudio[key];
      if (buf) {
        lastPressPlay = { startedAt: performance.now(), duration: buf.duration };
        playBuffer(buf, 0);
      } else {
        lastPressPlay = { startedAt: performance.now(), duration: 0.06 };
        playSoundKey(key, st.soundsB64[key], 0, 'press');
      }
    }
    function playPokeSound(isCombo) {
      if (!st.prefs.soundEnabled) return;
      if (isCombo && st.soundsB64.combo_chime) { playSoundKey('combo_chime', st.soundsB64.combo_chime, 0.02, 'release'); return; }
      const set = st.prefs.soundSet || 'boing';
      if (set === 'custom' && st.customAudio && st.customAudio.b64) { playSoundKey('custom', st.customAudio.b64, 0, 'release'); return; }
      const s = ['boing', 'nya', 'duck'].includes(set) ? set : 'boing';
      const key = `${s}_release`;
      let delay = 0;
      if (lastPressPlay.startedAt > 0 && lastPressPlay.duration > 0) {
        const rem = lastPressPlay.duration - (performance.now() - lastPressPlay.startedAt) / 1000;
        if (rem > 0.005) delay = Math.max(0, rem - RELEASE_LEAD_MS / 1000);
      }
      playSoundKey(key, st.soundsB64[key], delay, 'release');
    }

    function saveNekoPrefsPatch(patch) {
      st.prefs = Object.assign({}, st.prefs, patch || {});
      applyPosition();
      updateNekoWidget();
      return window.__ag_v10_invoke_native('v10:addon:neko:save-prefs', JSON.stringify(patch || {})).then((res) => {
        if (res && res.ok && res.prefs) st.prefs = Object.assign({}, st.prefs, res.prefs);
        return st.prefs;
      }).catch(() => st.prefs);
    }

    function computeAnchorFromRect(left, top, size) {
      const vw = Math.max(200, window.innerWidth || 1280);
      const vh = Math.max(200, window.innerHeight || 800);
      const ld = Math.max(0, left), rd = Math.max(0, vw - (left + size));
      const td = Math.max(0, top), bd = Math.max(0, vh - (top + size));
      return { v: 2, hAnchor: ld <= rd ? 'left' : 'right', hDist: Math.round(Math.min(ld, rd)), vAnchor: td <= bd ? 'top' : 'bottom', vDist: Math.round(Math.min(td, bd)) };
    }
    function setPetLeftTop(left, top) {
      const root = document.getElementById(NEKO_ROOT_ID);
      if (!root) return null;
      const sz = st.prefs.size || 112;
      const vw = Math.max(200, window.innerWidth || 1280);
      const vh = Math.max(200, window.innerHeight || 800);
      const cl = Math.min(Math.max(0, Math.round(left)), Math.max(0, vw - sz));
      const ct = Math.min(Math.max(0, Math.round(top)), Math.max(0, vh - sz));
      root.style.left = `${cl}px`;
      root.style.top = `${ct}px`;
      root.style.right = 'auto';
      root.style.bottom = 'auto';
      root.classList.toggle('is-left', cl + sz / 2 < vw * 0.5);
      root.classList.toggle('is-top', ct + sz / 2 < vh * 0.42);
      return { left: cl, top: ct };
    }
    function applyPosition() {
      const root = document.getElementById(NEKO_ROOT_ID);
      if (!root) return;
      const sz = Math.max(64, Math.min(180, Number(st.prefs.size) || 112));
      const bs = Math.max(0.65, Math.min(1.6, Number(st.prefs.bubbleScale) || 1));
      const bfs = Math.max(0.75, Math.min(1.6, Number(st.prefs.bubbleFontScale) || 1));
      root.style.setProperty('--gn-size', `${sz}px`);
      root.style.setProperty('--gn-bubble-scale', String(bs));
      root.style.setProperty('--gn-bubble-font-scale', String(bfs));
      root.style.opacity = String(Math.max(0.35, Math.min(1, Number(st.prefs.opacity) ?? 1)));
      const a = st.prefs.anchor || { hAnchor: 'right', hDist: 0, vAnchor: 'bottom', vDist: 0 };
      const vw = Math.max(200, window.innerWidth || 1280);
      const vh = Math.max(200, window.innerHeight || 800);
      const hDist = Math.min(Math.max(0, Number(a.hDist) || 0), Math.max(0, vw - sz));
      const vDist = Math.min(Math.max(0, Number(a.vDist) || 0), Math.max(0, vh - sz));
      setPetLeftTop(a.hAnchor === 'left' ? hDist : Math.max(0, vw - sz - hDist), a.vAnchor === 'top' ? vDist : Math.max(0, vh - sz - vDist));
    }

    function detectDomProjectName() {
      for (const sel of ['[data-testid="project-header"]', '[data-testid="project-selector-trigger"]']) {
        const el = fVis(sel);
        const txt = el ? String(el.textContent || '').replace(/\s+/g, ' ').trim() : '';
        if (txt && !/^(Select|Choose|Projects?|选择项目|切换项目)$/i.test(txt)) return txt.slice(0, 60);
      }
      if (st.convState && st.convState.projectName) return String(st.convState.projectName).trim();
      if (st.convState && st.convState.title) return String(st.convState.title).trim();
      const dt = typeof document.title === 'string' ? document.title.replace(/\s*[-—–|·]\s*Antigravity.*$/i, '').trim() : '';
      return (dt && !/^Antigravity$/i.test(dt)) ? dt : '当前项目';
    }

    function detectDomPendingReview() {
      const cid = detectConvId();
      const mk = (kind, label) => ({
        key: `dom:${cid || 'win'}:${kind}`,
        convId: cid || '',
        projectName: detectDomProjectName(),
        convTitle: (st.convState && st.convState.title) || '',
        kind, label, source: 'dom', extraCount: 0,
      });
      if (fVis('[data-testid="inline-permission-card"]')) return mk('permission', '权限/命令待确认');
      if (fVis('[data-testid="ask-question-header-text"], [data-testid="ask-question-option"]')) return mk('question', '提问等待主人回答');
      if (fVis('[data-testid="subagent-approve"]')) return mk('permission', '子代理请求批准');
      if (fVis('[data-testid="interaction-takeover-card"]')) return mk('review', '需要主人接管确认');
      for (const card of qVisAll('[data-testid="inline-card"]')) {
        if (fVis('[data-testid="inline-card-submit"], [data-testid="inline-card-next"]', card)) return mk('review', '审查需求待确认');
      }
      if (fVis('[data-testid="webview-prompt-card"], [data-testid="declared-permissions-modal"], [data-testid="computer-permissions-card"], [data-testid="external-link-confirm-modal"], [data-testid="toast-permission"]')) {
        return mk('permission', '操作权限待确认');
      }
      for (const box of qVisAll('[data-testid="artifact-card"], [data-testid="bubble-artifact-card"], [data-testid="changed-files-card"]')) {
        for (const btn of qVisAll('button', box)) {
          if (/^(Proceed|Approve|Allow|继续|批准|允许|确认)(\s*•.*)?$/i.test(String(btn.textContent || '').trim())) {
            return mk('review', '方案/改动待审查确认');
          }
        }
      }
      return null;
    }

    function isGraceSuppressed(item) {
      if (!item) return false;
      const now = Date.now();
      for (const [k, exp] of st.reviewClearGrace.entries()) if (exp <= now) st.reviewClearGrace.delete(k);
      if (item.key && (st.reviewClearGrace.get(item.key) || 0) > now) return true;
      if (item.convId && (st.reviewClearGrace.get(`conv:${item.convId}`) || 0) > now) return true;
      return false;
    }

    function resolveActiveReview() {
      if (st.prefs.reviewAlertEnabled === false) return null;
      const activeCid = detectConvId();
      const domHit = detectDomPendingReview();
      const byConv = new Map();
      for (const raw of (st.waitingProjects || [])) {
        if (!raw || !raw.convId) continue;
        const item = {
          key: raw.key || `${raw.convId}:${raw.stepIndex ?? 0}`,
          convId: String(raw.convId).trim().toLowerCase(),
          projectName: String(raw.projectName || raw.convTitle || '当前项目').trim(),
          convTitle: String(raw.convTitle || '').trim(),
          kind: raw.kind || 'review',
          label: raw.label || '审查需求待确认',
          extraCount: 0,
        };
        if (!isGraceSuppressed(item)) byConv.set(item.convId, item);
      }
      if (domHit && !isGraceSuppressed(domHit)) {
        const kId = domHit.convId || '__dom__';
        const ex = domHit.convId ? byConv.get(domHit.convId) : null;
        byConv.set(kId, ex ? { ...ex, kind: domHit.kind || ex.kind, label: domHit.label || ex.label, projectName: ex.projectName || domHit.projectName } : domHit);
      }
      const list = Array.from(byConv.values());
      if (list.length === 0) return null;
      const chosen = (activeCid && byConv.get(activeCid)) || byConv.get('__dom__') || list[0];
      return {
        ...chosen,
        extraCount: Math.max(0, list.length - 1),
        _allKeys: list.map((x) => x.key),
        _allConvTags: list.filter((x) => x.convId).map((x) => `conv:${x.convId}`),
      };
    }

    function spawnParticles(cx, cy, isCombo) {
      if (!document.body) return;
      const glyphs = isCombo ? ['✦', '♥', '✨', '♪', '★'] : ['><', '✦', '♥'];
      const colors = ['#a78bfa', '#f472b6', '#60a5fa', '#fbbf24'];
      const count = isCombo ? 6 : 3;
      for (let i = 0; i < count; i++) {
        const el = document.createElement('span');
        el.className = 'gn-particle';
        el.textContent = glyphs[(i + Math.floor(Math.random() * glyphs.length)) % glyphs.length];
        el.style.color = colors[(i + Math.floor(Math.random() * colors.length)) % colors.length];
        el.style.left = `${Math.round(cx + (Math.random() - 0.5) * 44)}px`;
        el.style.top = `${Math.round(cy - 12 + (Math.random() - 0.5) * 20)}px`;
        document.body.appendChild(el);
        setTimeout(() => { try { el.remove(); } catch {} }, 950);
      }
    }

    function clearReviewTimer() { if (st.reviewBubbleTimer) { clearTimeout(st.reviewBubbleTimer); st.reviewBubbleTimer = null; } }
    function clearPokeBubbleTimer() { if (st.pokeBubbleTimer) { clearTimeout(st.pokeBubbleTimer); st.pokeBubbleTimer = null; } }

    function schedulePokeBubbleAutoHide() {
      clearPokeBubbleTimer();
      const rawSec = Number(st.prefs.bubbleAutoHideSec);
      const sec = Number.isFinite(rawSec) ? rawSec : 8;
      if (sec <= 0 || st.bubbleHovered || st.bubbleStage !== 2) return;
      st.pokeBubbleTimer = setTimeout(() => {
        st.pokeBubbleTimer = null;
        if (st.bubbleHovered || st.bubbleStage !== 2) return;
        st.bubbleStage = 0;
        st.currentDialogue = '';
        renderBubble();
      }, sec * 1000);
    }

    function syncReviewAlert() {
      const root = document.getElementById(NEKO_ROOT_ID);
      const next = resolveActiveReview();
      st.activeReview = next;
      if (!next) {
        clearReviewTimer();
        st.alertedReviewKeys.clear();
        st.dismissedReviewKeys.clear();
        if (root) root.classList.remove('is-review-alert');
        if (st.bubbleStage === 4) { st.bubbleStage = 0; renderBubble(); }
        return;
      }
      const liveSet = new Set([...(next._allKeys || []), ...(next._allConvTags || [])]);
      for (const k of Array.from(st.alertedReviewKeys)) if (!liveSet.has(k)) st.alertedReviewKeys.delete(k);
      if (root) root.classList.add('is-review-alert');
      const convTag = next.convId ? `conv:${next.convId}` : '';
      const already = st.alertedReviewKeys.has(next.key) || (convTag && st.alertedReviewKeys.has(convTag));
      const dismissed = st.dismissedReviewKeys.has(next.key) || (convTag && st.dismissedReviewKeys.has(convTag));
      if (!already) {
        st.alertedReviewKeys.add(next.key);
        if (convTag) st.alertedReviewKeys.add(convTag);
        clearReviewTimer();
        clearPokeBubbleTimer();
        if (st.panelMode !== 'settings') {
          st.bubbleStage = 4;
          renderBubble();
          const ak = next.key, act = convTag;
          st.reviewBubbleTimer = setTimeout(() => {
            st.reviewBubbleTimer = null;
            if (ak) st.dismissedReviewKeys.add(ak);
            if (act) st.dismissedReviewKeys.add(act);
            if (st.bubbleStage === 4) { st.bubbleStage = 0; renderBubble(); }
          }, REVIEW_AUTO_HIDE_MS);
        }
        if (st.prefs.soundEnabled && st.prefs.reviewAlertSound !== false) {
          playSoundKey('review_alert', st.soundsB64.review_alert, 0, 'alert');
        }
        if (root && root.getBoundingClientRect) {
          const r = root.getBoundingClientRect();
          spawnParticles(r.left + (r.width || 112) * 0.48, r.top + (r.height || 112) * 0.25, true);
        }
      } else if (st.bubbleStage === 4 && !dismissed) {
        renderBubble();
      }
    }

    function markReviewConfirmed() {
      if (!st.activeReview) return;
      clearReviewTimer();
      const exp = Date.now() + 2500;
      const curCid = detectConvId();
      if (st.activeReview.key) st.reviewClearGrace.set(st.activeReview.key, exp);
      const targetConv = st.activeReview.convId || curCid;
      if (targetConv) {
        st.reviewClearGrace.set(`conv:${targetConv}`, exp);
        st.reviewClearGrace.set(`dom:${targetConv}:${st.activeReview.kind || 'review'}`, exp);
      } else {
        st.reviewClearGrace.set(`dom:win:${st.activeReview.kind || 'review'}`, exp);
      }
      if (!st.activeReview.convId || !curCid || st.activeReview.convId === curCid) {
        st.activeReview = null;
        const root = document.getElementById(NEKO_ROOT_ID);
        if (root) root.classList.remove('is-review-alert');
        if (st.bubbleStage === 4) { st.bubbleStage = 0; renderBubble(); }
      }
      syncReviewAlert();
      updatePoseDom();
      setTimeout(() => { void refreshNekoState(true); }, 450);
    }

    function isConfirmTarget(t) {
      if (!t || !t.closest) return false;
      if (t.closest('[data-testid="inline-permission-allow"], [data-testid="inline-permission-deny"], [data-testid="inline-card-submit"], [data-testid="inline-card-skip"], [data-testid="subagent-approve"], [data-testid="subagent-deny"], [data-testid="interaction-continue-button"], [data-testid="interaction-skip-button"], [data-testid="ask-question-option"], [data-testid="ask-question-dismiss-button"], [data-testid="webview-prompt-ok"], [data-testid="webview-prompt-cancel"], [data-testid="declared-permissions-confirm"], [data-testid="computer-permissions-continue"], [data-testid="external-link-confirm-open"], [data-testid="external-link-confirm-cancel"]')) return true;
      const btn = t.closest('button');
      if (btn && btn.closest && btn.closest('[data-testid="artifact-card"], [data-testid="bubble-artifact-card"], [data-testid="changed-files-card"]')) {
        return /^(Proceed|Approve|Allow|Reject|Deny|Skip|继续|批准|允许|拒绝|跳过|确认)(\s*•.*)?$/i.test(String(btn.textContent || '').trim());
      }
      return false;
    }

    function triggerCelebrate(ms = 2200) {
      st.celebrateUntil = Date.now() + ms;
      if (st.celebrateTimer) clearTimeout(st.celebrateTimer);
      st.celebrateTimer = setTimeout(() => { st.celebrateTimer = null; updatePoseDom(); }, ms + 30);
      updatePoseDom();
    }

    function computePose() {
      const now = Date.now();
      if (now < st.pokeUntil) return 'xd';
      if (st.activeReview && st.prefs.reviewAlertEnabled !== false) return 'wait';
      if (now < st.celebrateUntil) return 'grin';
      if (isThinkingNow()) return 'eat';
      return 'idle';
    }

    function updatePoseDom() {
      const root = document.getElementById(NEKO_ROOT_ID);
      if (!root) return;
      const pose = computePose();
      if (st.curPose !== pose || root.getAttribute('data-pose') !== pose) {
        st.curPose = pose;
        root.setAttribute('data-pose', pose);
        for (const img of root.querySelectorAll('.gn-frame')) {
          img.classList.toggle('is-active', img.getAttribute('data-frame') === pose);
        }
      }
    }

    function syncThinkingTransition() {
      const thinking = isThinkingNow();
      const cid = detectConvId();
      if (st.wasThinking && !thinking) {
        if (st.activeReview && (!st.activeReview.convId || st.activeReview.convId === cid)) {
          st.wasThinking = false;
          return;
        }
        if (st.prefs.completionEasterEgg !== false) {
          triggerCelebrate(2200);
          if (st.prefs.soundEnabled && st.prefs.completionSound && st.soundsB64.combo_chime) {
            playSoundKey('combo_chime', st.soundsB64.combo_chime, 0, 'release');
          }
        }
      }
      st.wasThinking = thinking;
    }

    function pickDialogue() {
      const custom = Array.isArray(st.prefs.customDialogues) ? st.prefs.customDialogues : [];
      const pool = [...custom, ...BUILTIN_DIALOGUES];
      let chosen = pool[Math.floor(Math.random() * pool.length)] || '好猫猫... ♥';
      if (pool.length > 1 && chosen === st.lastDialogueText) {
        chosen = pool[(pool.indexOf(chosen) + 1) % pool.length];
      }
      st.lastDialogueText = chosen;
      const c = st.convState;
      const ctxPct = c && c.contextPct !== null && c.contextPct !== undefined ? String(c.contextPct) : '0';
      return String(chosen)
        .replace(/\{ctx_pct\}/g, ctxPct)
        .replace(/\{ctx_used\}/g, c ? fmtTok(c.contextTokens) : '0')
        .replace(/\{ctx_max\}/g, c && c.contextMaxTokens ? fmtTok(c.contextMaxTokens) : '?')
        .replace(/\{model\}/g, (c && c.modelLabel) || 'Gemini');
    }

    function renderBubble(withFade = false) {
      const root = document.getElementById(NEKO_ROOT_ID);
      if (!root) return;
      root.classList.toggle('is-bubble-open', st.bubbleStage > 0);
      root.classList.toggle('is-bubble-passthrough', st.bubbleStage === 4);
      const hit = root.querySelector('.gn-thought-hit');
      if (!hit || st.bubbleStage === 0) return;
      let html = '';
      if (st.bubbleStage === 4 && st.activeReview) {
        const r = st.activeReview;
        const headText = r.extraCount > 0 ? `⚠️ 待确认 (${r.extraCount + 1}个项目)` : '⚠️ 审查确认提醒';
        const parts = [r.label || '审查需求待确认'];
        if (r.convTitle && r.convTitle !== r.projectName) parts.push(r.convTitle.slice(0, 18));
        html = `
          <div class="gn-th-label" style="color:#d97706;">${esc(headText)}</div>
          <div class="gn-th-proj" title="${esc(r.projectName)}">【${esc(r.projectName || '当前项目')}】</div>
          <div class="gn-th-sub" style="color:#1e293b;font-weight:800;">请求主人确认啦！</div>
          <div class="gn-th-sub">${esc(parts.join(' · '))}</div>
          <div class="gn-th-hint">4秒后自动收起 · 不遮挡点击</div>`;
      } else {
        const txt = st.currentDialogue || pickDialogue();
        st.currentDialogue = txt;
        html = `<div class="gn-th-line">${esc(txt)}</div>`;
      }
      if (hit.__gnHtml !== html) {
        hit.__gnHtml = html;
        hit.innerHTML = html;
        if (withFade) { hit.classList.add('is-fading'); void hit.offsetWidth; hit.classList.remove('is-fading'); }
      }
    }

    function renderControlCard() {
      const root = document.getElementById(NEKO_ROOT_ID);
      if (!root || st.panelMode !== 'card') return;
      const panel = root.querySelector('.gn-panel');
      if (!panel) return;
      const pose = computePose();
      const poseMap = {
        wait: { cls: 'is-wait', txt: '请求主人确认中…' },
        eat: { cls: 'is-eat', txt: '吃大米思考中…' },
        xd: { cls: 'is-xd', txt: '被戳啦 ><' },
        grin: { cls: 'is-grin', txt: '呲牙得意中' },
        idle: { cls: '', txt: '待机中' },
      };
      const pi = poseMap[pose] || poseMap.idle;
      const c = st.convState;
      const obsOn = getPrefs().contextObserver !== false;
      const html = `
        <div class="gn-card-head">
          <div class="gn-card-title">
            <span>✦ Gemini 猫娘</span>
            <span class="gn-state-tag ${pi.cls}">${pi.txt}</span>
          </div>
          <button type="button" class="gn-chip" data-gn-act="close-panel" title="关闭">×</button>
        </div>
        <div class="gn-card-sec">
          <div class="gn-kv">
            <div style="display:flex;justify-content:space-between;gap:8px;">
              <span style="opacity:.72;">当前项目</span>
              <span style="font-weight:700;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:170px;">${esc((c && c.projectName) || detectDomProjectName())}</span>
            </div>
            <div style="display:flex;justify-content:space-between;gap:8px;margin-top:4px;">
              <span style="opacity:.72;">当前模型</span>
              <span style="font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:170px;">${esc((c && c.modelLabel) || '待命')}</span>
            </div>
            <div style="display:flex;justify-content:space-between;gap:8px;margin-top:4px;">
              <span style="opacity:.72;">摸头互动</span>
              <span>已戳 ${st.prefs.patCount || 0} 次</span>
            </div>
          </div>
        </div>
        <div class="gn-card-actions">
          ${obsOn ? `<button type="button" class="gn-btn gn-btn-primary" style="flex:0 0 100%;" data-gn-act="open-observer">🔍 上下文深度观察窗</button>` : ''}
          <button type="button" class="gn-btn" data-gn-act="say-line">💬 换句台词</button>
          <button type="button" class="gn-btn" data-gn-act="open-settings">⚙️ 挂件设置</button>
          <button type="button" class="gn-btn" data-gn-act="refresh">🔄 刷新</button>
        </div>
      `;
      if (panel.__gnHtml !== html || panel.getAttribute('data-mode') !== 'card') {
        panel.setAttribute('data-mode', 'card');
        panel.__gnHtml = html;
        panel.innerHTML = html;
      }
    }

    function renderSettingsPanel() {
      const root = document.getElementById(NEKO_ROOT_ID);
      if (!root || st.panelMode !== 'settings') return;
      const panel = root.querySelector('.gn-panel');
      if (!panel) return;
      const curSize = st.prefs.size || 112;
      const bs = Math.max(0.65, Math.min(1.6, Number(st.prefs.bubbleScale) || 1));
      const bfs = Math.max(0.75, Math.min(1.6, Number(st.prefs.bubbleFontScale) || 1));
      const autoHide = Number.isFinite(Number(st.prefs.bubbleAutoHideSec)) ? Number(st.prefs.bubbleAutoHideSec) : 8;
      const curOpacity = Math.round((st.prefs.opacity ?? 1) * 100);
      const curVol = Math.round((st.prefs.volume ?? 0.78) * 100);
      const curSet = st.prefs.soundSet || 'boing';
      const a = st.prefs.anchor || { hAnchor: 'right', vAnchor: 'bottom' };
      const curCorner = `${a.vAnchor}-${a.hAnchor}`;
      const customLabel = (st.customAudio && st.customAudio.name) || (st.prefs.customAudioPath ? st.prefs.customAudioPath.split(/[\\/]/).pop() : '未选择');
      const customDlgs = Array.isArray(st.prefs.customDialogues) ? st.prefs.customDialogues : [];
      const cf = st.prefs.customFrames || {};
      const hasCustomFrame = Boolean(cf.idle || cf.eat || cf.xd || cf.grin || cf.wait);
      const curSkin = st.prefs.skin === 'heterochromia' ? 'heterochromia' : 'purple';

      panel.setAttribute('data-mode', 'settings');
      panel.__gnHtml = '';
      panel.innerHTML = `
        <div class="gn-card-head">
          <div style="display:flex;align-items:center;gap:6px;">
            <button type="button" class="gn-chip" data-gn-act="back-card">← 返回</button>
            <span class="gn-card-title">✦ 猫娘挂件设置</span>
          </div>
          <button type="button" class="gn-chip" data-gn-act="close-panel">×</button>
        </div>

        <div class="gn-set-row" style="border-top:0;padding-top:4px;">
          <div class="gn-set-label"><span>📏 挂件大小</span><span class="ag-obs-mono" data-gn-val="size">${curSize}px</span></div>
          <input type="range" class="gn-range" min="64" max="180" step="2" value="${curSize}" data-gn-range="size" />
        </div>

        <div class="gn-set-row">
          <div class="gn-set-label"><span>💭 气泡大小</span><span class="ag-obs-mono">${Math.round(bs * 100)}%</span></div>
          <div class="gn-chip-row">
            <button type="button" class="gn-chip" data-gn-bsize-step="-0.1">－</button>
            ${[[0.8, '小'], [1, '默认'], [1.2, '大'], [1.45, '超大']].map(([v, l]) => `<button type="button" class="gn-chip ${Math.abs(bs - v) < 0.03 ? 'is-active' : ''}" data-gn-bsize="${v}">${l}</button>`).join('')}
            <button type="button" class="gn-chip" data-gn-bsize-step="0.1">＋</button>
          </div>
        </div>

        <div class="gn-set-row">
          <div class="gn-set-label"><span>🔠 气泡内字体</span><span class="ag-obs-mono">${Math.round(bfs * 100)}%</span></div>
          <div class="gn-chip-row">
            <button type="button" class="gn-chip" data-gn-bfont-step="-0.1">－</button>
            ${[[0.85, '小'], [1, '默认'], [1.15, '中'], [1.3, '大'], [1.45, '超大']].map(([v, l]) => `<button type="button" class="gn-chip ${Math.abs(bfs - v) < 0.03 ? 'is-active' : ''}" data-gn-bfont="${v}">${l}</button>`).join('')}
            <button type="button" class="gn-chip" data-gn-bfont-step="0.1">＋</button>
          </div>
        </div>

        <div class="gn-set-row">
          <div class="gn-set-label"><span>⏱️ 气泡自动收起</span><span class="ag-obs-mono">${autoHide <= 0 ? '手动关闭' : `${autoHide} 秒`}</span></div>
          <div class="gn-chip-row">
            ${[[0, '关闭'], [5, '5秒'], [8, '8秒'], [15, '15秒'], [30, '30秒']].map(([v, l]) => `<button type="button" class="gn-chip ${autoHide === v ? 'is-active' : ''}" data-gn-autohide="${v}">${l}</button>`).join('')}
          </div>
        </div>

        <div class="gn-set-row">
          <div class="gn-set-label"><span>👁 不透明度</span><span class="ag-obs-mono" data-gn-val="opacity">${curOpacity}%</span></div>
          <input type="range" class="gn-range" min="35" max="100" step="5" value="${curOpacity}" data-gn-range="opacity" />
        </div>

        <div class="gn-set-row">
          <div class="gn-set-label"><span>🎨 默认皮肤</span><span style="font-size:10px;opacity:.65;">${curSkin === 'heterochromia' ? '粉金异瞳' : '经典紫瞳'}</span></div>
          <div class="gn-chip-row">
            <button type="button" class="gn-chip ${curSkin === 'purple' ? 'is-active' : ''}" data-gn-skin="purple">💜 经典紫瞳</button>
            <button type="button" class="gn-chip ${curSkin === 'heterochromia' ? 'is-active' : ''}" data-gn-skin="heterochromia">💗💛 粉金异瞳</button>
          </div>
        </div>

        <div class="gn-set-row">
          <div class="gn-set-label">
            <span>🖼️ 自定义形象</span>
            ${hasCustomFrame ? `<button type="button" class="gn-chip" data-gn-act="reset-frames">↺ 恢复默认</button>` : `<span style="font-size:10px;opacity:.65;">默认五帧立绘</span>`}
          </div>
          <div class="gn-chip-row">
            <button type="button" class="gn-chip ${cf.idle ? 'is-active' : ''}" data-gn-pick-frame="idle">主形象${cf.idle ? ' ✓' : ''}</button>
            <button type="button" class="gn-chip ${cf.eat ? 'is-active' : ''}" data-gn-pick-frame="eat">思考${cf.eat ? ' ✓' : ''}</button>
            <button type="button" class="gn-chip ${cf.xd ? 'is-active' : ''}" data-gn-pick-frame="xd">戳一戳${cf.xd ? ' ✓' : ''}</button>
            <button type="button" class="gn-chip ${cf.grin ? 'is-active' : ''}" data-gn-pick-frame="grin">彩蛋${cf.grin ? ' ✓' : ''}</button>
            <button type="button" class="gn-chip ${cf.wait ? 'is-active' : ''}" data-gn-pick-frame="wait">确认${cf.wait ? ' ✓' : ''}</button>
          </div>
        </div>

        <div class="gn-set-row">
          <div class="gn-set-label"><span>💬 自定义气泡台词</span><span style="font-size:10px;opacity:.65;">${customDlgs.length} 条</span></div>
          <div class="gn-input-row">
            <input id="ag-neko-dlg-input" type="text" class="gn-text-input" maxlength="120" placeholder="输入台词（支持 {ctx_pct} {model}）" />
            <button type="button" class="gn-chip is-active" data-gn-act="add-dlg">+ 添加</button>
          </div>
          ${customDlgs.length > 0 ? `<div class="gn-dialogue-list">${customDlgs.map((line, i) => `<div class="gn-dialogue-item"><span title="${esc(line)}">${esc(line)}</span><button type="button" class="gn-del-btn" data-gn-del-dlg="${i}">×</button></div>`).join('')}</div>` : ''}
        </div>

        <div class="gn-set-row">
          <div class="gn-set-label">
            <span>🔊 戳一下音效</span>
            <button type="button" class="gn-chip ${st.prefs.soundEnabled ? 'is-active' : ''}" data-gn-act="toggle-sound">${st.prefs.soundEnabled ? '已开启' : '已静音'}</button>
          </div>
          <div class="gn-chip-row" style="margin-bottom:6px;">
            ${[['boing', 'Q弹叮咚'], ['nya', '软萌喵呜'], ['duck', '小黄鸭'], ['custom', '自定义']].map(([id, lbl]) => `<button type="button" class="gn-chip ${curSet === id ? 'is-active' : ''}" data-gn-sound="${id}">${lbl}</button>`).join('')}
          </div>
          <div class="gn-set-label"><span style="font-size:10.5px;opacity:.8;">音量</span><span class="ag-obs-mono" data-gn-val="volume">${curVol}%</span></div>
          <input type="range" class="gn-range" min="0" max="100" step="5" value="${curVol}" data-gn-range="volume" />
          <div class="gn-card-actions" style="margin-top:6px;">
            <button type="button" class="gn-btn" data-gn-act="test-sound">▶ 试听</button>
            <button type="button" class="gn-btn" data-gn-act="pick-audio">🎵 选本地音频</button>
          </div>
          ${curSet === 'custom' ? `<div style="font-size:10px;opacity:.75;margin-top:4px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">当前自定义: ${esc(customLabel)}</div>` : ''}
        </div>

        <div class="gn-set-row">
          <div class="gn-set-label"><span>⚠️ 审查/确认提醒</span><button type="button" class="gn-chip ${st.prefs.reviewAlertEnabled !== false ? 'is-active' : ''}" data-gn-act="toggle-review">${st.prefs.reviewAlertEnabled !== false ? '已开启' : '已关闭'}</button></div>
          <div class="gn-set-label"><span>🔔 确认提醒音效</span><button type="button" class="gn-chip ${st.prefs.reviewAlertSound !== false ? 'is-active' : ''}" data-gn-act="toggle-review-sound">${st.prefs.reviewAlertSound !== false ? '已开启' : '已关闭'}</button></div>
          <div class="gn-set-label"><span>😄 思考完呲牙笑彩蛋</span><button type="button" class="gn-chip ${st.prefs.completionEasterEgg !== false ? 'is-active' : ''}" data-gn-act="toggle-easter">${st.prefs.completionEasterEgg !== false ? '已开启' : '已关闭'}</button></div>
          <div class="gn-set-label" style="margin-bottom:0;"><span>🔔 思考完提示音</span><button type="button" class="gn-chip ${st.prefs.completionSound ? 'is-active' : ''}" data-gn-act="toggle-done-sound">${st.prefs.completionSound ? '已开启' : '已关闭'}</button></div>
        </div>

        <div class="gn-set-row">
          <div class="gn-set-label"><span>📍 贴边停靠角落 (支持直接拖拽)</span></div>
          <div class="gn-chip-row">
            ${[['bottom-right', '右下角'], ['bottom-left', '左下角'], ['top-right', '右上角'], ['top-left', '左上角']].map(([k, lbl]) => `<button type="button" class="gn-chip ${curCorner === k ? 'is-active' : ''}" data-gn-corner="${k}">${lbl}</button>`).join('')}
          </div>
        </div>
      `;
    }

    function syncPanelVisibility() {
      const root = document.getElementById(NEKO_ROOT_ID);
      if (!root) return;
      root.classList.toggle('is-panel-open', Boolean(st.panelMode));
      if (st.panelMode === 'card') renderControlCard();
      else if (st.panelMode === 'settings') renderSettingsPanel();
      renderBubble();
    }

    function updateFrameSrcs() {
      const root = document.getElementById(NEKO_ROOT_ID);
      if (!root) return;
      for (const img of root.querySelectorAll('.gn-frame')) {
        const k = img.getAttribute('data-frame');
        const src = st.frames[k] || st.frames.idle || st.defaultFrames[k] || st.defaultFrames.idle || '';
        if (src && img.getAttribute('src') !== src) img.setAttribute('src', src);
      }
    }

    function applyBuiltinSkin(skinId) {
      const skin = skinId === 'heterochromia' ? 'heterochromia' : 'purple';
      const skinMap = (st.builtinSkins && st.builtinSkins[skin]) || {};
      const fbMap = (st.builtinSkins && st.builtinSkins.purple) || {};
      const cf = st.prefs.customFrames || {};
      for (const k of FRAME_KEYS) {
        const defSrc = skinMap[k] || fbMap[k] || st.defaultFrames[k] || '';
        if (defSrc) st.defaultFrames[k] = defSrc;
        if (!cf[k] && defSrc) st.frames[k] = defSrc;
      }
      updateFrameSrcs();
    }

    function updateNekoWidget() {
      const root = document.getElementById(NEKO_ROOT_ID);
      if (!root) return;
      syncReviewAlert();
      syncThinkingTransition();
      updatePoseDom();
      if (st.bubbleStage > 0) renderBubble();
      if (st.panelMode === 'card') renderControlCard();
    }

    function handleCharacterPoke(e) {
      const now = Date.now();
      st.pokeCombo = now - st.lastPokeAt <= 1600 ? st.pokeCombo + 1 : 1;
      st.lastPokeAt = now;
      const isCombo = st.pokeCombo >= 3;
      if (isCombo) {
        st.pokeCombo = 0;
        st.pokeUntil = 0;
        triggerCelebrate(2200);
      } else {
        st.pokeUntil = now + 1150;
        if (st.pokeTimer) clearTimeout(st.pokeTimer);
        st.pokeTimer = setTimeout(() => { st.pokeTimer = null; updatePoseDom(); }, 1170);
      }
      playPokeSound(isCombo);
      const nextPat = (st.prefs.patCount || 0) + 1;
      st.prefs.patCount = nextPat;
      void window.__ag_v10_invoke_native('v10:addon:neko:save-prefs', JSON.stringify({ patCount: nextPat })).catch(() => {});
      const root = document.getElementById(NEKO_ROOT_ID);
      const rect = root ? root.getBoundingClientRect() : null;
      const px = e && Number.isFinite(e.clientX) ? e.clientX : (rect ? rect.left + rect.width * 0.5 : window.innerWidth - 60);
      const py = e && Number.isFinite(e.clientY) ? e.clientY : (rect ? rect.top + rect.height * 0.3 : window.innerHeight - 90);
      spawnParticles(px, py, isCombo);

      clearReviewTimer();
      clearPokeBubbleTimer();
      if (st.panelMode) { st.panelMode = ''; syncPanelVisibility(); }
      if (st.bubbleStage === 2) {
        st.bubbleStage = 0;
        st.currentDialogue = '';
      } else {
        st.bubbleStage = 2;
        st.currentDialogue = pickDialogue();
        schedulePokeBubbleAutoHide();
      }
      updatePoseDom();
      renderBubble(true);
    }

    function mountNekoWidget() {
      if (getPrefs().nekoAssistant === false || !st.booted || st.disposed) {
        const old = document.getElementById(NEKO_ROOT_ID);
        if (old) old.remove();
        return;
      }
      if (document.getElementById(NEKO_ROOT_ID) || !document.body) return;
      const root = document.createElement('div');
      root.id = NEKO_ROOT_ID;
      root.setAttribute('data-ag-no-i18n', '1');
      root.setAttribute('data-ag-no-ctx', '1');
      root.setAttribute('data-pose', 'idle');

      const framesHtml = FRAME_KEYS.map((k) => {
        const src = st.frames[k] || st.frames.idle || st.defaultFrames[k] || st.defaultFrames.idle || '';
        return `<img class="gn-frame ${k === 'idle' ? 'is-active' : ''}" data-frame="${k}" alt="Gemini Neko ${k}" draggable="false" ${src ? `src="${src}"` : ''} />`;
      }).join('');

      root.innerHTML = `
        <div class="gn-stage">
          <div class="gn-thought-wrap">
            <svg class="gn-thought-svg" viewBox="0 0 222 152" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
              <ellipse cx="111" cy="57" rx="102" ry="50" fill="#ffffff" fill-opacity="0.96" stroke="#293978" stroke-width="2" />
              <ellipse cx="150" cy="116" rx="11" ry="7.5" fill="#ffffff" fill-opacity="0.96" stroke="#293978" stroke-width="1.6" />
              <ellipse cx="168" cy="134" rx="7" ry="5" fill="#ffffff" fill-opacity="0.96" stroke="#293978" stroke-width="1.5" />
            </svg>
            <div class="gn-thought-hit"></div>
          </div>
          <div class="gn-panel"></div>
          <div class="gn-avatar-btn" role="button" aria-label="Gemini 猫娘挂件">
            <div class="gn-avatar-flip"><div class="gn-avatar-anim">${framesHtml}</div></div>
          </div>
        </div>`;

      document.body.appendChild(root);
      applyPosition();

      const avatarBtn = root.querySelector('.gn-avatar-btn');
      const thoughtHit = root.querySelector('.gn-thought-hit');

      avatarBtn.addEventListener('contextmenu', (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (st.panelMode) st.panelMode = '';
        else {
          st.panelMode = 'card';
          if (st.bubbleStage > 0 && st.bubbleStage !== 4) { clearPokeBubbleTimer(); st.bubbleStage = 0; }
          void refreshNekoState(true);
        }
        syncPanelVisibility();
      });

      if (thoughtHit) {
        thoughtHit.addEventListener('click', (e) => {
          e.stopPropagation();
          if (st.bubbleStage === 4) return;
          clearPokeBubbleTimer();
          st.bubbleStage = 2;
          st.currentDialogue = pickDialogue();
          renderBubble(true);
          schedulePokeBubbleAutoHide();
        });
        thoughtHit.addEventListener('mouseenter', () => { st.bubbleHovered = true; clearPokeBubbleTimer(); });
        thoughtHit.addEventListener('mouseleave', () => { st.bubbleHovered = false; schedulePokeBubbleAutoHide(); });
      }

      let drag = null;
      avatarBtn.addEventListener('focus', () => { try { avatarBtn.blur(); } catch {} });
      avatarBtn.addEventListener('pointerdown', (e) => {
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        e.preventDefault();
        e.stopPropagation();
        const r = root.getBoundingClientRect();
        drag = { id: e.pointerId, sx: e.clientX, sy: e.clientY, ox: r.left, oy: r.top, moved: false, t: Date.now() };
        avatarBtn.classList.add('is-pressed');
        try { avatarBtn.setPointerCapture(e.pointerId); } catch {}
        playPressSound();
      });
      avatarBtn.addEventListener('pointermove', (e) => {
        if (!drag || e.pointerId !== drag.id) return;
        const dx = e.clientX - drag.sx, dy = e.clientY - drag.sy;
        if (!drag.moved && dx * dx + dy * dy >= 81) {
          drag.moved = true;
          avatarBtn.classList.remove('is-pressed');
          root.classList.add('is-dragging');
        }
        if (drag.moved) setPetLeftTop(drag.ox + dx, drag.oy + dy);
      });
      const finishDrag = (e, canceled) => {
        if (!drag || e.pointerId !== drag.id) return;
        const cd = drag;
        drag = null;
        avatarBtn.classList.remove('is-pressed');
        root.classList.remove('is-dragging');
        try { avatarBtn.releasePointerCapture(e.pointerId); } catch {}
        if (canceled) return;
        if (!cd.moved && Date.now() - cd.t < 750) { handleCharacterPoke(e); return; }
        const vw = Math.max(200, window.innerWidth || 1280);
        const vh = Math.max(200, window.innerHeight || 800);
        const sz = st.prefs.size || 112;
        const r = root.getBoundingClientRect();
        const cx = r.left + sz / 2, cy = r.top + sz / 2;
        let tl = r.left, tt = r.top;
        if (cx < vw * 0.25) tl = 0; else if (cx > vw * 0.75) tl = vw - sz;
        if (cy < vh * 0.25) tt = 36; else if (cy > vh * 0.75) tt = vh - sz;
        const fp = setPetLeftTop(tl, tt) || { left: tl, top: tt };
        void saveNekoPrefsPatch({ anchor: computeAnchorFromRect(fp.left, fp.top, sz) });
      };
      avatarBtn.addEventListener('pointerup', (e) => finishDrag(e, false));
      avatarBtn.addEventListener('pointercancel', (e) => finishDrag(e, true));

      const addDlgFromInput = () => {
        const inp = root.querySelector('#ag-neko-dlg-input');
        if (!inp) return;
        const text = String(inp.value || '').trim().slice(0, 120);
        if (!text) return;
        const prev = Array.isArray(st.prefs.customDialogues) ? st.prefs.customDialogues : [];
        if (prev.includes(text)) { inp.value = ''; return; }
        void saveNekoPrefsPatch({ customDialogues: [text, ...prev].slice(0, 60) }).then(() => renderSettingsPanel());
      };

      root.addEventListener('click', (e) => {
        const actEl = e.target && e.target.closest ? e.target.closest('[data-gn-act]') : null;
        if (actEl) {
          e.stopPropagation();
          const act = actEl.getAttribute('data-gn-act');
          if (act === 'close-panel') { st.panelMode = ''; syncPanelVisibility(); }
          else if (act === 'open-settings') { st.panelMode = 'settings'; syncPanelVisibility(); }
          else if (act === 'back-card') { st.panelMode = 'card'; syncPanelVisibility(); }
          else if (act === 'open-observer') { st.panelMode = ''; syncPanelVisibility(); void openObserverModal(); }
          else if (act === 'say-line') {
            st.panelMode = ''; syncPanelVisibility();
            clearPokeBubbleTimer();
            st.bubbleStage = 2; st.currentDialogue = pickDialogue();
            renderBubble(true); schedulePokeBubbleAutoHide();
          } else if (act === 'refresh') { void refreshNekoState(true); }
          else if (act === 'add-dlg') { addDlgFromInput(); }
          else if (act === 'reset-frames') {
            void window.__ag_v10_invoke_native('v10:addon:neko:reset-frames', JSON.stringify({ frameKey: '' })).then((res) => {
              if (res && res.ok) {
                if (res.prefs) st.prefs = Object.assign({}, st.prefs, res.prefs);
                if (res.defaultFrames) st.defaultFrames = res.defaultFrames;
                if (res.builtinSkins) st.builtinSkins = res.builtinSkins;
                if (res.frames) st.frames = res.frames;
                updateFrameSrcs(); renderSettingsPanel();
              }
            });
          } else if (act === 'toggle-sound') {
            const nxt = !st.prefs.soundEnabled;
            void saveNekoPrefsPatch({ soundEnabled: nxt });
            if (nxt) warmSounds(); else suspendAudioNow();
            renderSettingsPanel();
          } else if (act === 'test-sound') {
            if (!st.prefs.soundEnabled) void saveNekoPrefsPatch({ soundEnabled: true });
            warmSounds(); playPokeSound(false);
          } else if (act === 'pick-audio') {
            void window.__ag_v10_invoke_native('v10:addon:neko:pick-audio', '{}', 60000).then((res) => {
              if (res && res.ok) {
                if (res.prefs) st.prefs = Object.assign({}, st.prefs, res.prefs);
                if (res.customAudio) {
                  st.customAudio = res.customAudio;
                  delete decodedAudio.custom; delete decodingAudio.custom;
                  warmSounds(); playPokeSound(false);
                }
                renderSettingsPanel();
              }
            });
          } else if (act === 'toggle-review') {
            void saveNekoPrefsPatch({ reviewAlertEnabled: st.prefs.reviewAlertEnabled === false });
            syncReviewAlert(); updatePoseDom(); renderSettingsPanel();
          } else if (act === 'toggle-review-sound') {
            const nxt = st.prefs.reviewAlertSound === false;
            void saveNekoPrefsPatch({ reviewAlertSound: nxt });
            if (nxt) { warmSounds(); playSoundKey('review_alert', st.soundsB64.review_alert, 0, 'alert'); }
            renderSettingsPanel();
          } else if (act === 'toggle-easter') {
            void saveNekoPrefsPatch({ completionEasterEgg: st.prefs.completionEasterEgg === false });
            renderSettingsPanel();
          } else if (act === 'toggle-done-sound') {
            void saveNekoPrefsPatch({ completionSound: !st.prefs.completionSound });
            renderSettingsPanel();
          }
          return;
        }
        const bsz = e.target.closest && e.target.closest('[data-gn-bsize]');
        if (bsz) { e.stopPropagation(); void saveNekoPrefsPatch({ bubbleScale: Number(bsz.getAttribute('data-gn-bsize')) }); renderSettingsPanel(); return; }
        const bszStep = e.target.closest && e.target.closest('[data-gn-bsize-step]');
        if (bszStep) { e.stopPropagation(); void saveNekoPrefsPatch({ bubbleScale: Math.max(0.65, Math.min(1.6, Math.round(((Number(st.prefs.bubbleScale) || 1) + Number(bszStep.getAttribute('data-gn-bsize-step'))) * 100) / 100)) }); renderSettingsPanel(); return; }
        const bfn = e.target.closest && e.target.closest('[data-gn-bfont]');
        if (bfn) { e.stopPropagation(); void saveNekoPrefsPatch({ bubbleFontScale: Number(bfn.getAttribute('data-gn-bfont')) }); renderSettingsPanel(); return; }
        const bfnStep = e.target.closest && e.target.closest('[data-gn-bfont-step]');
        if (bfnStep) { e.stopPropagation(); void saveNekoPrefsPatch({ bubbleFontScale: Math.max(0.75, Math.min(1.6, Math.round(((Number(st.prefs.bubbleFontScale) || 1) + Number(bfnStep.getAttribute('data-gn-bfont-step'))) * 100) / 100)) }); renderSettingsPanel(); return; }
        const ah = e.target.closest && e.target.closest('[data-gn-autohide]');
        if (ah) { e.stopPropagation(); const sec = Number(ah.getAttribute('data-gn-autohide')); void saveNekoPrefsPatch({ bubbleAutoHideSec: sec }); if (st.bubbleStage === 2) { if (sec <= 0) clearPokeBubbleTimer(); else schedulePokeBubbleAutoHide(); } renderSettingsPanel(); return; }
        const pf = e.target.closest && e.target.closest('[data-gn-pick-frame]');
        if (pf) {
          e.stopPropagation();
          void window.__ag_v10_invoke_native('v10:addon:neko:pick-frame', JSON.stringify({ frameKey: pf.getAttribute('data-gn-pick-frame') }), 60000).then((res) => {
            if (res && res.ok) {
              if (res.prefs) st.prefs = Object.assign({}, st.prefs, res.prefs);
              if (res.frameKey && res.dataUrl) { st.frames[res.frameKey] = res.dataUrl; updateFrameSrcs(); }
              renderSettingsPanel();
            }
          });
          return;
        }
        const dd = e.target.closest && e.target.closest('[data-gn-del-dlg]');
        if (dd) {
          e.stopPropagation();
          const idx = Number(dd.getAttribute('data-gn-del-dlg'));
          const prev = Array.isArray(st.prefs.customDialogues) ? st.prefs.customDialogues : [];
          void saveNekoPrefsPatch({ customDialogues: prev.filter((_, i) => i !== idx) }).then(() => renderSettingsPanel());
          return;
        }
        const sk = e.target.closest && e.target.closest('[data-gn-skin]');
        if (sk) {
          e.stopPropagation();
          const nextSkin = sk.getAttribute('data-gn-skin') === 'heterochromia' ? 'heterochromia' : 'purple';
          st.prefs.skin = nextSkin; applyBuiltinSkin(nextSkin);
          void saveNekoPrefsPatch({ skin: nextSkin }); renderSettingsPanel();
          return;
        }
        const ss = e.target.closest && e.target.closest('[data-gn-sound]');
        if (ss) {
          e.stopPropagation();
          void saveNekoPrefsPatch({ soundSet: ss.getAttribute('data-gn-sound'), soundEnabled: true });
          warmSounds(); playPokeSound(false); renderSettingsPanel();
          return;
        }
        const cn = e.target.closest && e.target.closest('[data-gn-corner]');
        if (cn) {
          e.stopPropagation();
          const [va, ha] = cn.getAttribute('data-gn-corner').split('-');
          void saveNekoPrefsPatch({ anchor: { v: 2, hAnchor: ha === 'left' ? 'left' : 'right', hDist: 0, vAnchor: va === 'top' ? 'top' : 'bottom', vDist: va === 'top' ? 36 : 0 } });
          renderSettingsPanel();
        }
      });

      root.addEventListener('keydown', (e) => {
        if (e.target && e.target.id === 'ag-neko-dlg-input') {
          e.stopPropagation();
          if (e.key === 'Enter') { e.preventDefault(); addDlgFromInput(); }
          else if (e.key === 'Escape') { e.preventDefault(); st.panelMode = ''; syncPanelVisibility(); }
        }
      });
      root.addEventListener('input', (e) => {
        const rg = e.target && e.target.closest ? e.target.closest('[data-gn-range]') : null;
        if (!rg) return;
        const k = rg.getAttribute('data-gn-range'), v = Number(rg.value);
        if (k === 'size') { root.classList.add('is-resizing'); st.prefs.size = v; const l = root.querySelector('[data-gn-val="size"]'); if (l) l.textContent = `${v}px`; applyPosition(); }
        else if (k === 'opacity') { st.prefs.opacity = Math.round(v) / 100; const l = root.querySelector('[data-gn-val="opacity"]'); if (l) l.textContent = `${v}%`; applyPosition(); }
        else if (k === 'volume') { st.prefs.volume = Math.round(v) / 100; const l = root.querySelector('[data-gn-val="volume"]'); if (l) l.textContent = `${v}%`; }
      });
      root.addEventListener('change', (e) => {
        const rg = e.target && e.target.closest ? e.target.closest('[data-gn-range]') : null;
        if (!rg) return;
        root.classList.remove('is-resizing');
        const k = rg.getAttribute('data-gn-range'), v = Number(rg.value);
        if (k === 'size') void saveNekoPrefsPatch({ size: v });
        else if (k === 'opacity') void saveNekoPrefsPatch({ opacity: Math.round(v) / 100 });
        else if (k === 'volume') void saveNekoPrefsPatch({ volume: Math.round(v) / 100 });
      });

      updateNekoWidget();
    }

    // ── Context Deep Observer Modal ──
    function ensureObserverModal() {
      let modal = document.getElementById(OBS_MODAL_ID);
      if (modal || !document.body) return modal;
      modal = document.createElement('div');
      modal.id = OBS_MODAL_ID;
      modal.setAttribute('data-ag-no-i18n', '1');
      modal.setAttribute('data-ag-no-ctx', '1');
      modal.innerHTML = `
        <div class="ag-obs-card">
          <div class="ag-obs-head">
            <div style="display:flex;align-items:center;gap:10px;min-width:0;flex:1;">
              <span data-ag-obs-title="1" style="font-size:15px;font-weight:800;white-space:nowrap;"></span>
              <select class="ag-obs-select" id="ag-obs-conv-select"></select>
            </div>
            <div style="display:flex;align-items:center;gap:6px;">
              <button type="button" class="gn-chip" data-ag-obs-refresh="1">🔄</button>
              <button type="button" class="gn-chip" data-ag-obs-close="1" style="font-size:13px;padding:4px 10px;">×</button>
            </div>
          </div>
          <div class="ag-obs-body" id="ag-obs-body"></div>
        </div>`;
      modal.addEventListener('click', (e) => {
        if (e.target === modal || (e.target.closest && e.target.closest('[data-ag-obs-close]'))) {
          closeObserverModal();
          return;
        }
        if (e.target.closest && e.target.closest('[data-ag-obs-refresh]') && st.obsConvId) {
          void loadObserverBreakdown(st.obsConvId);
        }
      });
      modal.addEventListener('change', (e) => {
        const sel = e.target.closest && e.target.closest('#ag-obs-conv-select');
        if (sel) {
          st.obsConvId = sel.value || '';
          if (st.obsConvId) void loadObserverBreakdown(st.obsConvId);
          else { st.obsBreakdown = null; renderObserverModal(); }
        }
      });
      document.body.appendChild(modal);
      return modal;
    }

    async function loadObserverBreakdown(convId) {
      if (!convId) { st.obsBreakdown = null; renderObserverModal(); return; }
      st.obsLoading = true;
      renderObserverModal();
      try {
        const bd = await window.__ag_v10_invoke_native('v10:addon:neko:get-breakdown', JSON.stringify({ convId }), 8000);
        if (st.obsConvId === convId && bd && bd.ok) st.obsBreakdown = bd;
      } catch {}
      st.obsLoading = false;
      renderObserverModal();
    }

    async function openObserverModal() {
      if (getPrefs().contextObserver === false) return;
      const modal = ensureObserverModal();
      if (!modal) return;
      st.obsModalOpen = true;
      modal.classList.add('is-open');
      st.obsConvId = detectConvId();
      st.obsBreakdown = null;
      renderObserverModal();
      try {
        const listRes = await window.__ag_v10_invoke_native('v10:addon:neko:list-conversations', '{}', 6000);
        st.obsConvList = listRes && Array.isArray(listRes.conversations) ? listRes.conversations : [];
      } catch { st.obsConvList = []; }
      if (!st.obsConvId && st.obsConvList.length > 0) st.obsConvId = st.obsConvList[0].id;
      if (st.obsConvId) await loadObserverBreakdown(st.obsConvId);
      else renderObserverModal();
    }

    function closeObserverModal() {
      st.obsModalOpen = false;
      const modal = document.getElementById(OBS_MODAL_ID);
      if (modal) modal.classList.remove('is-open');
    }

    function renderObserverModal() {
      const modal = document.getElementById(OBS_MODAL_ID);
      if (!modal || !st.obsModalOpen) return;
      const en = isEn();
      const titleEl = modal.querySelector('[data-ag-obs-title="1"]');
      if (titleEl) titleEl.textContent = en ? '✦ Context Deep Observer' : '✦ 上下文深度观察窗口';
      const selEl = modal.querySelector('#ag-obs-conv-select');
      if (selEl) {
        const opts = [];
        const hasMatch = Boolean(st.obsConvId && st.obsConvList.some((c) => c.id === st.obsConvId));
        if (!st.obsConvId) opts.push(`<option value="" selected>${en ? 'New Conversation (No Data)' : '当前新对话 (暂无记录)'}</option>`);
        else if (!hasMatch) opts.push(`<option value="${esc(st.obsConvId)}" selected>${en ? 'Current' : '当前对话'} (${esc(st.obsConvId.slice(0, 8))})</option>`);
        for (const c of st.obsConvList) {
          opts.push(`<option value="${esc(c.id)}" ${c.id === st.obsConvId ? 'selected' : ''}>${esc(c.title)} (${c.rounds}${en ? 'r' : '轮'} ${c.steps}${en ? 's' : '步'})</option>`);
        }
        const optsHtml = opts.join('');
        if (selEl.__obsOptsHtml !== optsHtml) { selEl.__obsOptsHtml = optsHtml; selEl.innerHTML = optsHtml; }
        if (selEl.value !== (st.obsConvId || '')) selEl.value = st.obsConvId || '';
      }

      const bodyEl = modal.querySelector('#ag-obs-body');
      if (!bodyEl) return;
      const bd = st.obsBreakdown;
      if (!bd && st.obsLoading) {
        bodyEl.innerHTML = `<div class="ag-obs-box" style="text-align:center;padding:24px;opacity:.75;">${en ? 'Analyzing conversation context…' : '正在解析会话上下文与工具构成…'}</div>`;
        return;
      }
      const curTok = (bd && bd.currentTokens) || 0;
      const maxTok = (bd && bd.observedCeiling) || 0;
      const pct = maxTok > 0 ? Math.min(100, Math.round((curTok / maxTok) * 1000) / 10) : 0;
      const srvGroups = (bd && bd.serverTokenBreakdown && bd.serverTokenBreakdown.groups) || [];
      const cats = (bd && Array.isArray(bd.categories)) ? bd.categories : [];
      const skills = (bd && Array.isArray(bd.activeSkills)) ? bd.activeSkills : [];
      const heavy = (bd && Array.isArray(bd.heaviestSteps)) ? bd.heaviestSteps : [];
      const topFiles = (bd && Array.isArray(bd.topFiles)) ? bd.topFiles : [];
      const hitStr = bd && bd.cacheHitPct !== null && bd.cacheHitPct !== undefined ? `${bd.cacheHitPct}%` : '—';
      const ttftSec = bd && bd.ttftMs > 0 ? `${(bd.ttftMs / 1000).toFixed(2)}s` : '';

      bodyEl.innerHTML = `
        <div class="ag-obs-cards">
          <div class="ag-obs-box">
            <div class="ag-obs-kv-k">${en ? 'Turns / Steps' : '轮次 / 步数'}</div>
            <div class="ag-obs-kv-v ag-obs-mono">${(bd && bd.rounds) || 0}${en ? 'r' : '轮'} ${(bd && bd.steps) || 0}${en ? 's' : '步'}</div>
          </div>
          <div class="ag-obs-box">
            <div class="ag-obs-kv-k">${en ? 'Context Window' : '上下文占用'}</div>
            <div class="ag-obs-kv-v ag-obs-mono" style="color:${pctCol(pct)};">${fmtTok(curTok)} / ${maxTok ? fmtTok(maxTok) : '?'} (${pct}%)</div>
          </div>
          <div class="ag-obs-box">
            <div class="ag-obs-kv-k">${en ? 'Cache Hit Rate' : '精准缓存命中率'}</div>
            <div class="ag-obs-kv-v ag-obs-mono" style="color:#38bdf8;">${hitStr}</div>
          </div>
          <div class="ag-obs-box">
            <div class="ag-obs-kv-k">${en ? 'Output Speed' : '实时生成速度'}</div>
            <div class="ag-obs-kv-v ag-obs-mono">${(bd && bd.tokPerSec) || 0} tok/s${ttftSec ? ` <span style="font-size:10.5px;opacity:.65;">(${ttftSec})</span>` : ''}</div>
          </div>
        </div>

        ${srvGroups.length > 0 ? `
          <div class="ag-obs-box">
            <div class="ag-obs-box-title">
              <span>🧠 ${en ? 'Server Context Breakdown (System / Tools / Chat)' : '服务端上下文精准构成 (System / Tools / Chat)'}</span>
              <span class="ag-obs-mono">${fmtTok(curTok)} tok${bd && bd.modelLabel ? ` · ${esc(bd.modelLabel)}` : ''}</span>
            </div>
            ${srvGroups.map((g) => {
              const gp = curTok > 0 ? Math.min(100, Math.round((g.numTokens / curTok) * 1000) / 10) : 0;
              return `
                <div class="ag-obs-bar-row">
                  <div class="ag-obs-bar-meta"><span>${esc(g.name)}</span><span class="ag-obs-mono">${fmtTok(g.numTokens)} tok (${gp}%)</span></div>
                  <div class="ag-obs-bar-track"><div class="ag-obs-bar-fill" style="width:${Math.max(2, gp)}%;background:#8b5cf6;"></div></div>
                </div>`;
            }).join('')}
          </div>` : ''}

        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:10px;">
          <div class="ag-obs-box">
            <div class="ag-obs-box-title"><span>🛠 ${en ? 'Active Window Tool Usage' : '活跃窗口工具消耗估算'}</span><span class="ag-obs-mono">${(bd && bd.activeToolCallsCount) || 0} ${en ? 'calls' : '次'}</span></div>
            ${cats.length > 0 ? cats.map((c) => `
              <div class="ag-obs-row">
                <span>${esc(en ? (c.labelEn || c.label) : c.label)} (${c.count})</span>
                <span class="ag-obs-mono" style="opacity:.85;">~${fmtTok(c.estTokens)} tok</span>
              </div>`).join('') : `<div style="font-size:11.5px;opacity:.6;">${en ? 'No tool calls in active window' : '当前窗口暂无工具调用'}</div>`}
          </div>

          <div class="ag-obs-box">
            <div class="ag-obs-box-title"><span>📚 ${en ? 'Loaded Skills & Compactions' : '已加载技能与压缩状态'}</span><span>${en ? 'Compacts' : '压缩'} ${(bd && bd.compactCount) || 0}</span></div>
            ${skills.length > 0 ? skills.map((s) => `
              <div class="ag-obs-row"><span>${esc(s.name)}</span><span class="ag-obs-mono">~${fmtTok(s.estTokens)} tok</span></div>
            `).join('') : `<div style="font-size:11.5px;opacity:.6;">${en ? 'No extra SKILL.md loaded in active window' : '当前窗口未额外加载 SKILL.md'}</div>`}
            ${bd && bd.checkpointSummaryEstTokens > 0 ? `<div class="ag-obs-row" style="margin-top:6px;opacity:.78;border-top:1px dashed var(--border,rgba(148,163,184,.2));padding-top:6px;"><span>${en ? 'Compaction Summary' : '压缩摘要占用'}</span><span class="ag-obs-mono">~${fmtTok(bd.checkpointSummaryEstTokens)} tok</span></div>` : ''}
          </div>
        </div>

        ${heavy.length > 0 ? `
          <div class="ag-obs-box">
            <div class="ag-obs-box-title"><span>🏋 ${en ? 'Heaviest Steps Top 5' : '最重步骤 Top 5'}</span></div>
            ${heavy.map((s, i) => `
              <div class="ag-obs-row">
                <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">#${i + 1} [${esc(s.tool)}] ${esc(s.target)}</span>
                <span class="ag-obs-mono" style="flex-shrink:0;">~${fmtTok(s.estTokens)} tok</span>
              </div>`).join('')}
          </div>` : ''}

        ${topFiles.length > 0 ? `
          <div class="ag-obs-box">
            <div class="ag-obs-box-title"><span>📄 ${en ? 'Frequent Read / Edited Files' : '高频读写文件 Top 5'}</span></div>
            ${topFiles.map((f) => `
              <div class="ag-obs-row">
                <span class="ag-obs-mono" style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${esc(f.label)} (${en ? 'R' : '读'}${f.readCount}/${en ? 'W' : '写'}${f.editCount})</span>
                <span class="ag-obs-mono" style="flex-shrink:0;">~${fmtTok(f.estTokens)} tok</span>
              </div>`).join('')}
          </div>` : ''}

        <div style="font-size:11px;opacity:.68;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px;">
          <span>${en ? 'Press Esc to close' : '按 Esc 或点击遮罩关闭本观察窗'}</span>
          <span class="ag-obs-mono">${en ? 'In' : '新输入'} ${fmtTok(bd && bd.totalInputTokens)} · ${en ? 'Cache' : '缓存'} ${fmtTok(bd && bd.totalCacheReadTokens)} · ${en ? 'Out' : '输出'} ${fmtTok(bd && bd.totalOutputTokens)}</span>
        </div>`;
    }

    let refreshBusy = false;
    async function refreshNekoState(force = false) {
      if (st.disposed || getPrefs().nekoAssistant === false) return;
      if (refreshBusy && !force) return;
      refreshBusy = true;
      const cid = detectConvId();
      const seq = st.refreshSeq;
      try {
        const res = await window.__ag_v10_invoke_native('v10:addon:neko:get-state', JSON.stringify({ convId: cid, force: Boolean(force) }), 6000);
        if (seq !== st.refreshSeq || detectConvId() !== cid) return;
        if (res && res.ok) {
          st.convState = res.conv || null;
          st.waitingProjects = Array.isArray(res.waitingProjects) ? res.waitingProjects : [];
          updateNekoWidget();
        }
      } catch {} finally { refreshBusy = false; }
    }

    function syncConvChanged() {
      const next = detectConvId();
      if (next === st.activeConvId) return false;
      const prev = st.activeConvId;
      st.activeConvId = next;
      st.refreshSeq += 1;
      st.convState = null;
      st.wasThinking = false;
      updateNekoWidget();
      if (prev !== '__init__') void refreshNekoState(true);
      return true;
    }

    const onCompStart = () => { st.composing = true; };
    const onCompEnd = () => { st.composing = false; };
    const onVisChange = () => { if (document.hidden) suspendAudioNow(); else void refreshNekoState(false); };
    const onWinResize = () => { requestAnimationFrame(applyPosition); };
    const onDocClick = (e) => {
      const root = document.getElementById(NEKO_ROOT_ID);
      if (st.panelMode && root && !root.contains(e.target)) { st.panelMode = ''; syncPanelVisibility(); }
      if (root && root.contains(e.target)) return;
      if (st.activeReview && isConfirmTarget(e.target)) markReviewConfirmed();
    };
    const onDocKeydown = (e) => {
      if (e.target && e.target.id === 'ag-neko-dlg-input') return;
      if (e.key === 'Escape') {
        if (st.obsModalOpen) { closeObserverModal(); return; }
        if (st.panelMode) { st.panelMode = ''; syncPanelVisibility(); return; }
        if (st.bubbleStage > 0) { clearReviewTimer(); clearPokeBubbleTimer(); st.bubbleStage = 0; renderBubble(); }
      }
    };
    const onAddonPrefsSync = () => {
      if (getPrefs().nekoAssistant !== false) {
        if (st.booted) mountNekoWidget();
      } else {
        st.panelMode = '';
        st.bubbleStage = 0;
        const old = document.getElementById(NEKO_ROOT_ID);
        if (old) old.remove();
      }
      if (getPrefs().contextObserver === false && st.obsModalOpen) closeObserverModal();
    };
    const onOpenNekoSettings = () => {
      if (getPrefs().nekoAssistant === false) return;
      if (!document.getElementById(NEKO_ROOT_ID)) mountNekoWidget();
      st.panelMode = 'settings';
      syncPanelVisibility();
    };
    const onOpenObserver = () => { void openObserverModal(); };

    document.addEventListener('compositionstart', onCompStart, true);
    document.addEventListener('compositionend', onCompEnd, true);
    document.addEventListener('visibilitychange', onVisChange);
    window.addEventListener('resize', onWinResize);
    document.addEventListener('click', onDocClick, true);
    document.addEventListener('keydown', onDocKeydown, true);
    document.addEventListener('__ag_v10_addon_prefs_sync', onAddonPrefsSync);
    document.addEventListener('__ag_v10_open_neko_settings', onOpenNekoSettings);
    document.addEventListener('__ag_v10_open_context_observer', onOpenObserver);

    let pollTick = 0;
    let bootRetryTimer = null;
    function bootNekoAssets(attempt = 0) {
      if (st.disposed) return;
      void window.__ag_v10_invoke_native('v10:addon:neko:boot', '{}', 8000).then((boot) => {
        if (st.disposed) return;
        if (boot && boot.ok && boot.frames && boot.frames.idle) {
          if (boot.prefs) st.prefs = Object.assign({}, st.prefs, boot.prefs);
          st.frames = boot.frames;
          if (boot.defaultFrames) st.defaultFrames = boot.defaultFrames;
          if (boot.builtinSkins) st.builtinSkins = boot.builtinSkins;
          if (boot.sounds) st.soundsB64 = boot.sounds;
          if (boot.customAudio) st.customAudio = boot.customAudio;
          st.booted = true;
          mountNekoWidget();
          updateFrameSrcs();
          applyPosition();
          void refreshNekoState(true);
          return;
        }
        if (attempt < 5) {
          bootRetryTimer = setTimeout(() => { bootRetryTimer = null; bootNekoAssets(attempt + 1); }, 600 * (attempt + 1));
        } else {
          st.booted = true;
          mountNekoWidget();
        }
      }).catch(() => {
        if (!st.disposed && attempt < 5) {
          bootRetryTimer = setTimeout(() => { bootRetryTimer = null; bootNekoAssets(attempt + 1); }, 800 * (attempt + 1));
        }
      });
    }
    bootNekoAssets(0);

    st.pollTimer = setInterval(() => {
      if (st.disposed || getPrefs().nekoAssistant === false) return;
      if (!document.getElementById(NEKO_ROOT_ID) && st.booted) mountNekoWidget();
      pollTick += 1;
      const switched = syncConvChanged();
      syncReviewAlert();
      syncThinkingTransition();
      updatePoseDom();
      if (!switched && pollTick % 6 === 0) {
        void refreshNekoState(isThinkingNow() || Boolean(st.activeReview));
      }
    }, 280);

    cleanups.push(() => {
      st.disposed = true;
      if (st.pollTimer) { clearInterval(st.pollTimer); st.pollTimer = null; }
      if (bootRetryTimer) { clearTimeout(bootRetryTimer); bootRetryTimer = null; }
      clearReviewTimer();
      clearPokeBubbleTimer();
      if (st.pokeTimer) clearTimeout(st.pokeTimer);
      if (st.celebrateTimer) clearTimeout(st.celebrateTimer);
      suspendAudioNow();
      document.removeEventListener('compositionstart', onCompStart, true);
      document.removeEventListener('compositionend', onCompEnd, true);
      document.removeEventListener('visibilitychange', onVisChange);
      window.removeEventListener('resize', onWinResize);
      document.removeEventListener('click', onDocClick, true);
      document.removeEventListener('keydown', onDocKeydown, true);
      document.removeEventListener('__ag_v10_addon_prefs_sync', onAddonPrefsSync);
      document.removeEventListener('__ag_v10_open_neko_settings', onOpenNekoSettings);
      document.removeEventListener('__ag_v10_open_context_observer', onOpenObserver);
      try { document.getElementById(NEKO_ROOT_ID)?.remove?.(); } catch {}
      try { document.getElementById(OBS_MODAL_ID)?.remove?.(); } catch {}
      try { document.getElementById(NEKO_STYLE_ID)?.remove?.(); } catch {}
    });
  })();

  // ── 7. Official Context Ring Popup Enhancer ────────────────────────────────
  (function initContextRingEnhancer() {
    const BOX_ID = 'ag-ctx-ring-converged-box';
    const POPUP_SURFACE_SEL = '[role="dialog"], [role="menu"], [data-slot$="-content"], [data-hover-card-popup]';
    const isRingOn = () => getPrefs().contextRingEnhance !== false;
    const syncRingEnhanceAttr = () => {
      try {
        document.documentElement.setAttribute('data-ag-ctx-ring-enhance', isRingOn() ? '1' : '0');
      } catch {}
    };
    syncRingEnhanceAttr();

    const escHtml = (v) => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    const fmtTok = (n) => {
      const v = Number(n) || 0;
      if (v >= 1e6) return `${(v / 1e6).toFixed(2)}M`;
      if (v >= 1000) return `${(v / 1000).toFixed(1)}K`;
      return String(Math.round(v));
    };
    const isVisibleEl = (el) => {
      if (!el || typeof el.getBoundingClientRect !== 'function') return false;
      const r = el.getBoundingClientRect();
      return r.width > 0 && r.height > 0;
    };

    function detectActiveConvId() {
      const lp = (window.location && window.location.pathname) || '';
      const lh = (window.location && window.location.hash) || '';
      const um = (`${lp} ${lh}`).match(/\/c\/([0-9a-f-]{8,})/i);
      const urlId = um ? um[1].toLowerCase() : '';
      const views = Array.from(document.querySelectorAll('[data-testid="conversation-view"]')).filter(isVisibleEl);
      const av = views.length > 0
        ? ((urlId && views.find((v) => String(v.getAttribute('data-cascade-id') || '').trim().toLowerCase() === urlId)) || views[views.length - 1])
        : null;
      if (av) {
        const attr = String(av.getAttribute('data-cascade-id') || '').trim();
        if (/^[0-9a-f-]{8,}$/i.test(attr)) return attr.toLowerCase();
      }
      const ibs = Array.from(document.querySelectorAll('[data-testid="agent-input-box"], [id="antigravity.agentSidePanelInputBox"], .surface-composer'));
      const ib = ibs.find(isVisibleEl) || ibs[0] || null;
      const anc = ib && ib.closest ? ib.closest('[data-cascade-id]') : null;
      if (anc && isVisibleEl(anc)) {
        const a = String(anc.getAttribute('data-cascade-id') || '').trim();
        if (/^[0-9a-f-]{8,}$/i.test(a)) return a.toLowerCase();
      }
      return urlId;
    }

    function resolveMetricsPayload(cid) {
      const byId = window.__ag_metrics_by_id && typeof window.__ag_metrics_by_id === 'object' ? window.__ag_metrics_by_id : {};
      if (cid && byId[cid]) return byId[cid];
      const last = window.__ag_last_metrics && typeof window.__ag_last_metrics === 'object' ? window.__ag_last_metrics : null;
      if (last) {
        const lastCid = String(last.cascadeId || '').trim().toLowerCase();
        if (!cid || !lastCid || lastCid === cid) return last;
      }
      return null;
    }

    function resolvePopupHierarchy(ctxPanel) {
      let cur = ctxPanel.parentElement;
      let lca = null;
      for (let i = 0; i < 6 && cur && cur !== document.body && cur !== document.documentElement; i++) {
        if (cur.querySelector && cur.querySelector('[data-testid="model-quota-panel"]')) {
          lca = cur;
          break;
        }
        cur = cur.parentElement;
      }
      const surface = (ctxPanel.closest && ctxPanel.closest(POPUP_SURFACE_SEL)) || lca || ctxPanel.parentElement;
      if (!lca) lca = surface || ctxPanel.parentElement;
      return { lca, surface };
    }

    function directChildContaining(parent, target) {
      let n = target;
      while (n && n.parentElement && n.parentElement !== parent) n = n.parentElement;
      return n && n.parentElement === parent ? n : null;
    }

    function markHiddenUsageNodes(lca, ctxPanel) {
      if (!lca || !ctxPanel) return;
      const ctxBranch = directChildContaining(lca, ctxPanel) || ctxPanel;
      const quotaPanel = lca.querySelector ? lca.querySelector('[data-testid="model-quota-panel"]') : null;
      const footerPanel = lca.querySelector ? lca.querySelector('[data-testid="model-quota-plan-footer"]') : null;
      const quotaBranch = quotaPanel ? directChildContaining(lca, quotaPanel) : null;
      const footerBranch = footerPanel ? directChildContaining(lca, footerPanel) : null;
      if (quotaBranch && quotaBranch !== ctxBranch && !quotaBranch.contains(ctxPanel)) {
        quotaBranch.setAttribute('data-ag-ctx-hidden-usage', '1');
        let prev = quotaBranch.previousElementSibling;
        while (prev && prev !== ctxBranch && !prev.contains(ctxPanel)) {
          const txt = String(prev.textContent || '').trim();
          const h = prev.getBoundingClientRect ? prev.getBoundingClientRect().height : 99;
          const isSep = prev.tagName === 'HR' || prev.getAttribute('role') === 'separator' || (!txt && h <= 6);
          const isUsageHdr = /^(Usage|Quota)$/i.test(txt);
          if (!isSep && !isUsageHdr) break;
          prev.setAttribute('data-ag-ctx-hidden-usage', '1');
          prev = prev.previousElementSibling;
        }
      }
      if (footerBranch && footerBranch !== ctxBranch && !footerBranch.contains(ctxPanel)) {
        footerBranch.setAttribute('data-ag-ctx-hidden-usage', '1');
      }
    }

    function renderMetricsHtml(box, cid) {
      const mEl = box.querySelector('#ag-ctx-ring-metrics');
      if (!mEl) return;
      const en = isEn();
      const payload = resolveMetricsPayload(cid);
      const rawRingHtml = payload && payload.hasData ? (payload.ringTooltipHtml || payload.tooltipHtml) : '';
      const html = rawRingHtml
        ? String(rawRingHtml)
        : `<div class="ag-tt-empty">${en ? 'Turn performance metrics will appear after a response.' : '本轮响应完成后将在此显示实时性能指标。'}</div>`;
      if (mEl.__agRenderedHtml !== html) {
        mEl.__agRenderedHtml = html;
        mEl.innerHTML = html;
      }
    }

    function renderBreakdownBody(box) {
      const state = box.__agRingBdState;
      const toggleBtn = box.querySelector('#ag-ctx-ring-bd-toggle');
      const titleEl = box.querySelector('#ag-ctx-ring-bd-title');
      const metaEl = box.querySelector('#ag-ctx-ring-bd-meta');
      const chevEl = box.querySelector('#ag-ctx-ring-bd-chev');
      const bodyEl = box.querySelector('#ag-ctx-ring-bd-body');
      if (!state || !toggleBtn || !bodyEl) return;
      const en = isEn();
      if (titleEl) titleEl.textContent = en ? 'Deep Breakdown' : '深度拆解';
      if (chevEl) chevEl.textContent = state.expanded ? '▴' : '▾';
      toggleBtn.setAttribute('aria-expanded', state.expanded ? 'true' : 'false');
      bodyEl.hidden = !state.expanded;

      const bd = state.data;
      if (metaEl) {
        if (bd && bd.ok) {
          const skillsN = Array.isArray(bd.activeSkills) ? bd.activeSkills.length : 0;
          const callsN = Number(bd.activeToolCallsCount) || 0;
          metaEl.textContent = en
            ? `${callsN} calls · ${skillsN} skills`
            : `${callsN}次工具 · ${skillsN}技能`;
        } else {
          metaEl.textContent = state.loading ? (en ? 'Loading…' : '加载中…') : '';
        }
      }
      if (!state.expanded) return;

      if (state.loading && !bd) {
        const loadingHtml = `<div class="ag-cr-card"><div class="ag-cr-muted">${en ? 'Analyzing tools, skills & heavy steps…' : '正在解析工具消耗、已加载技能与最重步骤…'}</div></div>`;
        if (bodyEl.__agBdHtml !== loadingHtml) {
          bodyEl.__agBdHtml = loadingHtml;
          bodyEl.innerHTML = loadingHtml;
        }
        return;
      }
      if (!bd || !bd.ok) {
        const emptyHtml = `<div class="ag-cr-card"><div class="ag-cr-muted">${en ? 'No transcript breakdown available yet.' : '当前会话暂无可拆解的上下文记录。'}</div></div>`;
        if (bodyEl.__agBdHtml !== emptyHtml) {
          bodyEl.__agBdHtml = emptyHtml;
          bodyEl.innerHTML = emptyHtml;
        }
        return;
      }

      const cats = (Array.isArray(bd.categories) ? bd.categories : []).filter((c) => Number(c.count) > 0 || Number(c.estTokens) > 0);
      const skills = Array.isArray(bd.activeSkills) ? bd.activeSkills : [];
      const heavy = Array.isArray(bd.heaviestSteps) ? bd.heaviestSteps : [];
      const topFiles = Array.isArray(bd.topFiles) ? bd.topFiles : [];

      const nextHtml = `
        <div class="ag-cr-card">
          <div class="ag-cr-card-hd">
            <span>${en ? 'Active Window Tool Usage' : '活跃窗口工具消耗'}</span>
            <span class="ag-cr-mono ag-cr-muted">${Number(bd.activeToolCallsCount) || 0} ${en ? 'calls' : '次'}</span>
          </div>
          ${cats.length > 0
            ? cats.map((c) => `<div class="ag-cr-row"><span>${escHtml(en ? (c.labelEn || c.label) : c.label)} (${c.count})</span><span class="ag-cr-mono ag-cr-muted">~${fmtTok(c.estTokens)} tok</span></div>`).join('')
            : `<div class="ag-cr-muted">${en ? 'No tool calls in active window' : '当前窗口暂无工具调用'}</div>`}
        </div>
        <div class="ag-cr-card">
          <div class="ag-cr-card-hd">
            <span>${en ? 'Loaded Skills & Compactions' : '已加载技能与压缩摘要'}</span>
            <span class="ag-cr-mono ag-cr-muted">${en ? 'Compacts' : '压缩'} ${Number(bd.compactCount) || 0}</span>
          </div>
          ${skills.length > 0
            ? skills.map((s) => `<div class="ag-cr-row"><span class="ag-cr-trunc">${escHtml(s.name)}</span><span class="ag-cr-mono ag-cr-muted">~${fmtTok(s.estTokens)} tok</span></div>`).join('')
            : `<div class="ag-cr-muted">${en ? 'No SKILL.md loaded in active window' : '当前窗口未加载额外 SKILL.md'}</div>`}
          ${bd.checkpointSummaryEstTokens > 0
            ? `<div class="ag-cr-row" style="margin-top:4px;padding-top:4px;border-top:1px dashed var(--border,rgba(148,163,184,.2));"><span>${en ? 'Compaction Summary' : '压缩摘要估算'}</span><span class="ag-cr-mono ag-cr-muted">~${fmtTok(bd.checkpointSummaryEstTokens)} tok</span></div>`
            : ''}
        </div>
        ${heavy.length > 0 ? `
          <div class="ag-cr-card">
            <div class="ag-cr-card-hd"><span>${en ? 'Heaviest Steps Top 5' : '最重步骤 Top 5'}</span></div>
            ${heavy.map((s, i) => `<div class="ag-cr-row"><span class="ag-cr-trunc">#${i + 1} [${escHtml(s.tool)}] ${escHtml(s.target)}</span><span class="ag-cr-mono ag-cr-muted" style="flex-shrink:0;">~${fmtTok(s.estTokens)} tok</span></div>`).join('')}
          </div>` : ''}
        ${topFiles.length > 0 ? `
          <div class="ag-cr-card">
            <div class="ag-cr-card-hd"><span>${en ? 'Frequent Read / Edited Files' : '高频读写文件 Top 5'}</span></div>
            ${topFiles.map((f) => `<div class="ag-cr-row"><span class="ag-cr-mono ag-cr-trunc">${escHtml(f.label)} (${en ? 'R' : '读'}${f.readCount}/${en ? 'W' : '写'}${f.editCount})</span><span class="ag-cr-mono ag-cr-muted" style="flex-shrink:0;">~${fmtTok(f.estTokens)} tok</span></div>`).join('')}
          </div>` : ''}
      `;
      if (bodyEl.__agBdHtml !== nextHtml) {
        bodyEl.__agBdHtml = nextHtml;
        bodyEl.innerHTML = nextHtml;
      }
    }

    async function fetchBreakdownIntoBox(box, cidHint) {
      const state = box.__agRingBdState;
      if (!state || state.loading || typeof window.__ag_v10_invoke_native !== 'function') return;
      state.loading = true;
      renderBreakdownBody(box);
      try {
        let targetCid = cidHint || detectActiveConvId();
        if (!targetCid) {
          try {
            const listRes = await window.__ag_v10_invoke_native('v10:addon:neko:list-conversations', '{}', 6000);
            if (listRes && Array.isArray(listRes.conversations) && listRes.conversations.length > 0) {
              targetCid = String(listRes.conversations[0].id || '').trim().toLowerCase();
            }
          } catch {}
        }
        if (targetCid) {
          const bd = await window.__ag_v10_invoke_native('v10:addon:neko:get-breakdown', JSON.stringify({ convId: targetCid }), 8000);
          if (box.isConnected && bd) {
            state.cid = targetCid;
            state.data = bd;
          }
        }
      } catch {}
      state.loading = false;
      if (box.isConnected) renderBreakdownBody(box);
    }

    function ensureConvergedBox(ctxPanel) {
      const { lca, surface } = resolvePopupHierarchy(ctxPanel);
      if (!lca || !surface) return;
      lca.setAttribute('data-ag-ctx-enhanced-popup', '1');
      surface.setAttribute('data-ag-ctx-enhanced-surface', '1');
      markHiddenUsageNodes(lca, ctxPanel);

      const cid = detectActiveConvId();
      let box = lca.querySelector(`#${BOX_ID}`);
      if (!box) {
        box = document.createElement('div');
        box.id = BOX_ID;
        box.setAttribute('data-ag-no-i18n', '1');
        box.setAttribute('data-ag-no-ctx', '1');
        box.__agRingBdState = { expanded: false, loading: false, cid: '', data: null };
        box.innerHTML = `
          <div id="ag-ctx-ring-metrics"></div>
          <div id="ag-ctx-ring-bd-sec">
            <button type="button" id="ag-ctx-ring-bd-toggle" aria-expanded="false">
              <span id="ag-ctx-ring-bd-title"></span>
              <span id="ag-ctx-ring-bd-meta"></span>
              <span id="ag-ctx-ring-bd-chev">▾</span>
            </button>
            <div id="ag-ctx-ring-bd-body" hidden></div>
          </div>`;
        try {
          const csLca = getComputedStyle(lca);
          const csCtx = getComputedStyle(ctxPanel);
          if (parseFloat(csLca.paddingLeft) < 6 && parseFloat(csCtx.paddingLeft) >= 6) {
            box.style.paddingLeft = csCtx.paddingLeft;
            box.style.paddingRight = csCtx.paddingRight;
            box.style.paddingBottom = parseFloat(csCtx.paddingBottom) >= 6 ? csCtx.paddingBottom : '12px';
          }
        } catch {}
        box.addEventListener('click', (e) => {
          e.stopPropagation();
          const copyBtn = e.target && e.target.closest ? e.target.closest('.ag-tt-copy-btn') : null;
          if (copyBtn) {
            const cmd = String(copyBtn.getAttribute('data-ag-copy-cmd') || '').trim();
            if (cmd && navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
              void navigator.clipboard.writeText(cmd).then(() => {
                copyBtn.textContent = isEn() ? '✓ Copied' : '✓ 已复制';
              }).catch(() => {});
            }
            return;
          }
          const tog = e.target && e.target.closest ? e.target.closest('#ag-ctx-ring-bd-toggle') : null;
          if (!tog) return;
          e.preventDefault();
          const state = box.__agRingBdState;
          state.expanded = !state.expanded;
          const liveCid = detectActiveConvId();
          if (state.expanded && (!state.data || (liveCid && state.cid && state.cid !== liveCid))) {
            if (liveCid && state.cid && state.cid !== liveCid) state.data = null;
            void fetchBreakdownIntoBox(box, liveCid);
          } else {
            renderBreakdownBody(box);
          }
        });
        lca.appendChild(box);
      }

      renderMetricsHtml(box, cid);
      renderBreakdownBody(box);
    }

    function scanRingPopups() {
      syncRingEnhanceAttr();
      if (!isRingOn()) return;
      const panels = Array.from(document.querySelectorAll('[data-testid="context-usage-panel"]')).filter(isVisibleEl);
      for (let i = 0; i < panels.length; i++) {
        ensureConvergedBox(panels[i]);
      }
    }

    let rafId = null;
    const scheduleScan = () => {
      if (rafId !== null) return;
      rafId = requestAnimationFrame(() => {
        rafId = null;
        scanRingPopups();
      });
    };

    const mo = new MutationObserver(() => {
      if (!isRingOn()) return;
      if (document.querySelector('[data-testid="context-usage-panel"]')) scheduleScan();
    });
    if (document.body) {
      mo.observe(document.body, { childList: true, subtree: true });
    }
    const onMetricsSync = () => { if (document.getElementById(BOX_ID)) scheduleScan(); };
    const onPrefsSync = () => { syncRingEnhanceAttr(); if (isRingOn()) scheduleScan(); };
    const onLangChanged = () => { if (document.getElementById(BOX_ID)) scheduleScan(); };

    document.addEventListener('__ag_v10_metrics_sync', onMetricsSync);
    document.addEventListener('__ag_v10_addon_prefs_sync', onPrefsSync);
    document.addEventListener('__ag_v10_lang_changed', onLangChanged);
    scheduleScan();

    cleanups.push(() => {
      try { mo.disconnect(); } catch {}
      if (rafId !== null) { cancelAnimationFrame(rafId); rafId = null; }
      document.removeEventListener('__ag_v10_metrics_sync', onMetricsSync);
      document.removeEventListener('__ag_v10_addon_prefs_sync', onPrefsSync);
      document.removeEventListener('__ag_v10_lang_changed', onLangChanged);
      try { document.getElementById(BOX_ID)?.remove?.(); } catch {}
    });
  })();

  window.__ag_native_mw_cleanup = () => {
    while (cleanups.length) {
      const fn = cleanups.pop();
      try { fn(); } catch (_) {}
    }
  };
})();
"""
    js = must_replace(js, old_tail, new_tail.replace("__AG_NATIVE_MW_ENHANCEMENTS__", json.dumps(native_mw_src)), "runtime-tail")

    # 精确检测输入框可见顶部托盘（排除悬浮输入框折叠/空壳/绝对定位 sibling 导致内卡片顶圆角被归零破框）
    old_check_route_head = """  function checkRouteAndMountMetrics() {"""
    new_check_route_head = r"""  let composerTraySyncRafId = 0;
  let composerTraySyncTimerId = 0;

  function syncComposerTrayState() {
    try {
      if (typeof document === 'undefined' || typeof document.querySelectorAll !== 'function') return;
      const boxes = document.querySelectorAll('[id="antigravity.agentSidePanelInputBox"], .surface-composer');
      for (let i = 0; i < boxes.length; i++) {
        const box = boxes[i];
        const children = box && box.children;
        if (!children) continue;
        let card = null;
        for (let j = 0; j < children.length; j++) {
          const c = children[j];
          if (c.classList && c.classList.contains('surface-composer-card')) {
            card = c;
            break;
          }
        }
        let firstVisibleTray = null;
        if (card) {
          for (let j = 0; j < children.length; j++) {
            const c = children[j];
            if (c === card) break;
            if (c.tagName !== 'DIV') continue;
            if (c.classList && (c.classList.contains('surface-composer-card') || c.classList.contains('voice-glow-ring'))) continue;
            if ((c.getAttribute && c.getAttribute('aria-hidden') === 'true') || (c.hasAttribute && c.hasAttribute('hidden'))) continue;
            const rect = typeof c.getBoundingClientRect === 'function' ? c.getBoundingClientRect() : null;
            if (!rect || rect.height < 8 || rect.width < 16) continue;
            const cs = typeof window !== 'undefined' && typeof window.getComputedStyle === 'function' ? window.getComputedStyle(c) : null;
            if (cs) {
              if (cs.display === 'none' || cs.visibility === 'hidden' || cs.position === 'absolute' || cs.position === 'fixed') continue;
              if (parseFloat(cs.opacity || '1') <= 0.01) continue;
            }
            firstVisibleTray = c;
            break;
          }
        }
        for (let j = 0; j < children.length; j++) {
          const c = children[j];
          if (c === firstVisibleTray) {
            if (c.getAttribute('data-ag-composer-tray') !== '1') {
              c.setAttribute('data-ag-composer-tray', '1');
            }
          } else if (c.hasAttribute && c.hasAttribute('data-ag-composer-tray')) {
            c.removeAttribute('data-ag-composer-tray');
          }
        }
        const nextFlag = firstVisibleTray ? '1' : '0';
        if (box.getAttribute('data-ag-has-tray') !== nextFlag) {
          box.setAttribute('data-ag-has-tray', nextFlag);
        }
      }
    } catch (e) {}
  }

  function scheduleComposerTraySync(withDelay = false) {
    try {
      if (IS_SWARM_PLUGIN_FRAME || typeof document === 'undefined') return;
      if (!composerTraySyncRafId && typeof requestAnimationFrame === 'function') {
        composerTraySyncRafId = scheduleTrackedHandle(activeMetricsRafs, requestAnimationFrame, () => {
          composerTraySyncRafId = 0;
          syncComposerTrayState();
        });
      } else if (typeof requestAnimationFrame !== 'function') {
        syncComposerTrayState();
      }
      if (withDelay && typeof setTimeout === 'function') {
        if (composerTraySyncTimerId) {
          try {
            clearTimeout(composerTraySyncTimerId);
          } catch (e) {}
          composerTraySyncTimerId = 0;
        }
        composerTraySyncTimerId = scheduleTrackedHandle(
          metricsRouteTimers,
          (cb) => setTimeout(cb, 160),
          () => {
            composerTraySyncTimerId = 0;
            syncComposerTrayState();
          }
        );
      }
    } catch (e) {}
  }

  function checkRouteAndMountMetrics() {"""
    js = must_replace(js, old_check_route_head, new_check_route_head, "syncComposerTrayState-def")

    old_page_type_block = """      if (document.documentElement.getAttribute('data-ag-page-type') !== pageType) {
        document.documentElement.setAttribute('data-ag-page-type', pageType);
      }"""
    new_page_type_block = """      if (document.documentElement.getAttribute('data-ag-page-type') !== pageType) {
        document.documentElement.setAttribute('data-ag-page-type', pageType);
      }
      syncComposerTrayState();"""
    js = must_replace(js, old_page_type_block, new_page_type_block, "syncComposerTrayState-call")

    old_relevant_footer = """    if (node.classList && node.classList.contains('agy-composer-footer')) return 1;"""
    new_relevant_footer = """    if (
      node.classList &&
      (node.classList.contains('agy-composer-footer') ||
        node.classList.contains('surface-composer') ||
        node.classList.contains('surface-composer-card'))
    ) {
      return 1;
    }"""
    js = must_replace(js, old_relevant_footer, new_relevant_footer, "composer-tray-relevant-node")

    old_watch_sel = """    const watchDescendantSel = escId
      ? `[id="${escId}"], .agy-composer-footer, [data-testid="conversation-view"], [data-testid="side-question-tab-conversation"], [data-testid="subagent-tab-conversation"]`
      : '.agy-composer-footer, [data-testid="conversation-view"], [data-testid="side-question-tab-conversation"], [data-testid="subagent-tab-conversation"]';"""
    new_watch_sel = """    const watchDescendantSel = escId
      ? `[id="${escId}"], .surface-composer, .surface-composer-card, .agy-composer-footer, [data-testid="conversation-view"], [data-testid="side-question-tab-conversation"], [data-testid="subagent-tab-conversation"]`
      : '.surface-composer, .surface-composer-card, .agy-composer-footer, [data-testid="conversation-view"], [data-testid="side-question-tab-conversation"], [data-testid="subagent-tab-conversation"]';"""
    js = must_replace(js, old_watch_sel, new_watch_sel, "composer-tray-watch-sel")

    old_metrics_init = """  if (document.body || IS_SWARM_PLUGIN_FRAME) {
    ensureMetricsDomObserver();
    checkRouteAndMountMetrics();
  }"""
    new_metrics_init = """  if (!IS_SWARM_PLUGIN_FRAME && typeof document !== 'undefined' && typeof document.addEventListener === 'function' && !window.__ag_composer_tray_listeners_bound) {
    window.__ag_composer_tray_listeners_bound = true;
    const onComposerInteraction = () => {
      if (document.querySelector('[id="antigravity.agentSidePanelInputBox"], .surface-composer')) {
        scheduleComposerTraySync(true);
      }
    };
    document.addEventListener('click', onComposerInteraction, { capture: true, passive: true });
    document.addEventListener('focusin', onComposerInteraction, { capture: true, passive: true });
    document.addEventListener('transitionend', onComposerInteraction, { capture: true, passive: true });
  }
  if (document.body || IS_SWARM_PLUGIN_FRAME) {
    ensureMetricsDomObserver();
    checkRouteAndMountMetrics();
  }"""
    js = must_replace(js, old_metrics_init, new_metrics_init, "composer-tray-listeners")

    js = js.replace("__PATCH_BUILD_ID__", PATCH_BUILD_ID).replace("__PATCH_DISPLAY__", PATCH_DISPLAY)

    with open(dst_path, "w", encoding="utf-8") as f:
        f.write(js)

    # 语法校验：替换为测试空载荷并在 JavaScriptCore 验证 new Function(...) 解析无误
    if os.path.exists(JSC_PATH):
        probe_code = js.replace("__AG_PATCH_BOOT_PAYLOAD__", "{}")
        res = subprocess.run(
            [JSC_PATH, "-e", f"new Function({json.dumps(probe_code)}); print('JSC_TEMPLATE_SYNTAX_OK');"],
            capture_output=True,
            text=True,
        )
        if res.returncode != 0 or "JSC_TEMPLATE_SYNTAX_OK" not in res.stdout:
            raise RuntimeError(f"runtime_template.js JSC 语法校验失败:\n{res.stdout}\n{res.stderr}")

    return len(js)


def build_assets(v9_path: str = None) -> None:
    os.makedirs(ASSETS_DIR, exist_ok=True)

    v9_dict, v9_regex_patterns = load_base_sources(v9_path)
    merged_regex_patterns = list(v9_regex_patterns)
    seen_regex_pats = {pat for pat, _ in merged_regex_patterns}
    for pat, repl in SUPPLEMENTAL_REGEX_PATTERNS:
        if pat not in seen_regex_pats:
            merged_regex_patterns.append([pat, repl])
            seen_regex_pats.add(pat)
    compiled_v9_res = [re.compile(pat) for pat, _ in v9_regex_patterns]

    cb_i18n_path = os.path.join(UPSTREAM_DIR, "i18n.json")
    with open(cb_i18n_path, "r", encoding="utf-8") as f:
        cb_dict = json.load(f)

    merged_dict = {}
    v9_exempt_filtered = []
    for k, v in v9_dict.items():
        if is_strict_exempt(k):
            v9_exempt_filtered.append(k)
            continue
        if not is_valid_translation(v):
            raise ValueError(f"基础词典包含非法译文: {k!r} -> {v!r}")
        merged_dict[k] = v

    cb_added = 0
    cb_skipped_v9 = 0
    cb_skipped_exempt = 0
    cb_skipped_regex = 0
    cb_skipped_bad = 0

    for k, v in cb_dict.items():
        if k in v9_dict:
            cb_skipped_v9 += 1
            continue
        if is_strict_exempt(k):
            cb_skipped_exempt += 1
            continue
        if any(r.match(k) for r in compiled_v9_res):
            cb_skipped_regex += 1
            continue
        if not is_valid_translation(v):
            cb_skipped_bad += 1
            continue
        merged_dict[k] = v
        cb_added += 1

    supp_added = 0
    for k, v in SUPPLEMENTAL_PATCH_DICT.items():
        if is_strict_exempt(k):
            continue
        if not is_valid_translation(v):
            raise ValueError(f"SUPPLEMENTAL_PATCH_DICT 包含非法译文: {k!r} -> {v!r}")
        if merged_dict.get(k) != v:
            merged_dict[k] = v
            supp_added += 1

    leaked_exempt = [k for k in merged_dict if is_strict_exempt(k)]
    if leaked_exempt:
        raise AssertionError(f"检测到豁免词泄漏进 V10 词典: {leaked_exempt}")
    bad_vals = [(k, v) for k, v in merged_dict.items() if not is_valid_translation(v)]
    if bad_vals:
        raise AssertionError(f"检测到非法或黑名单译文: {bad_vals[:5]}")

    sorted_dict = {k: merged_dict[k] for k in sorted(merged_dict.keys())}
    dict_out_path = os.path.join(ASSETS_DIR, "dictionary.json")
    with open(dict_out_path, "w", encoding="utf-8") as f:
        json.dump(sorted_dict, f, ensure_ascii=False, indent=2)

    regex_out_path = os.path.join(ASSETS_DIR, "dynamic_regex.json")
    with open(regex_out_path, "w", encoding="utf-8") as f:
        json.dump(merged_regex_patterns, f, ensure_ascii=False, indent=2)

    css_bytes = copy_full_theme_css()
    backend_bytes = build_backend_module()
    rt_bytes = build_runtime_template()

    print("==========================================================")
    print(f"   Antigravity 融合补丁资产构建完成 {PATCH_DISPLAY} (build_assets.py)")
    print("==========================================================")
    print(f"基础混合词库总数    : {len(v9_dict)}")
    print(f"严格豁免清洗        : {len(v9_exempt_filtered)} -> {v9_exempt_filtered}")
    print(f"船板总词条数        : {len(cb_dict)}")
    print(f"  - 基础词库已有保留 : {cb_skipped_v9}")
    print(f"  - 严格豁免拦截     : {cb_skipped_exempt}")
    print(f"  - 动态正则覆盖     : {cb_skipped_regex}")
    print(f"  - 黑名单/无效过滤  : {cb_skipped_bad}")
    print(f"  - 安全增量合入     : {cb_added}")
    print(f"2.33+ 补充斜杠词条   : {supp_added}")
    print(f"最终静态词典        : {len(sorted_dict)} 条 -> {dict_out_path}")
    print(f"动态正则模板        : {len(merged_regex_patterns)} 条 -> {regex_out_path}")
    print(f"完整主题样式表      : {css_bytes:,} 字节 -> {os.path.join(ASSETS_DIR, 'theme.css')}")
    print(f"主进程 IPC 后端     : {backend_bytes:,} 字节 -> {os.path.join(ASSETS_DIR, 'patch_backend.js')} (JSC 语法校验 PASS)")
    print(f"运行时引擎模板      : {rt_bytes:,} 字节 -> {os.path.join(ASSETS_DIR, 'runtime_template.js')} (JSC 语法校验 PASS)")


def main():
    parser = argparse.ArgumentParser(description=f"构建 Antigravity {PATCH_DISPLAY} 深度融合词典与样式资产")
    parser.add_argument("--v9-path", default=None, help="可选：从旧版单文件补丁脚本导入基础词库与动态正则（默认读取 data/base_dictionary.json 与 data/base_regex.json）")
    args = parser.parse_args()
    build_assets(args.v9_path)


if __name__ == "__main__":
    main()
