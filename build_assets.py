#!/usr/bin/env python3
"""
Antigravity 深度融合补丁资产构建器 (build_assets.py)
整合数据与源码目录：
  1. data/ (基础词典、补充词典、动态正则、严格豁免表)
  2. src/styles/ + src/backend/ + src/runtime/ (模块化 CSS / 主进程后端 / 运行时引擎与主世界增强)
  3. upstream_chuanban/ + upstream_ghang/ (上游主题与配额条基础素材)

输出产物至 assets/：
  - assets/dictionary.json
  - assets/dynamic_regex.json
  - assets/theme.css
  - assets/patch_backend.js
  - assets/runtime_template.js
"""

import argparse
import collections
import json
import os
import re
import subprocess
import sys

import antigravity_patcher

WORKSPACE_DIR = os.path.dirname(os.path.abspath(__file__))
VERSION_FILE = os.path.join(WORKSPACE_DIR, "version.json")


def load_version_info() -> dict:
    with open(VERSION_FILE, "r", encoding="utf-8") as f:
        return json.load(f)


VERSION_INFO = load_version_info()
PATCH_VERSION = VERSION_INFO["version"]
PATCH_DISPLAY = VERSION_INFO["display"]
PATCH_BUILD_ID = VERSION_INFO["buildId"]

DATA_DIR = os.path.join(WORKSPACE_DIR, "data")
SRC_DIR = os.path.join(WORKSPACE_DIR, "src")
ASSETS_DIR = os.path.join(WORKSPACE_DIR, "assets")
UPSTREAM_DIR = os.path.join(WORKSPACE_DIR, "upstream_chuanban")
UPSTREAM_GHANG_DIR = os.path.join(WORKSPACE_DIR, "upstream_ghang")
BASE_DICT_PATH = os.path.join(DATA_DIR, "base_dictionary.json")
BASE_REGEX_PATH = os.path.join(DATA_DIR, "base_regex.json")
EXEMPT_KEYS_PATH = os.path.join(DATA_DIR, "exempt_keys.json")
SUPPLEMENTAL_DICT_PATH = os.path.join(DATA_DIR, "supplemental_dictionary.json")
SUPPLEMENTAL_REGEX_PATH = os.path.join(DATA_DIR, "supplemental_regex.json")
JSC_PATH = "/System/Library/Frameworks/JavaScriptCore.framework/Versions/A/Helpers/jsc"

MW_MODULE_FILES = (
    "00_header.js",
    "01_inline_diff.js",
    "02_omni_viewer.js",
    "03_mascot_modal.js",
    "04_patch_updater_ui.js",
    "05_ambient_effects.js",
    "06_neko_widget.js",
    "07_context_ring.js",
    "08_cosmos_splash.js",
    "09_cosmos_scene.js",
    "99_footer.js",
)

# 兼容导出：供测试或外部工具直接 import build_assets 读取
with open(EXEMPT_KEYS_PATH, "r", encoding="utf-8") as _f:
    STRICT_EXEMPT_KEYS = set(json.load(_f))
STRICT_EXEMPT_LOWER = {k.lower() for k in STRICT_EXEMPT_KEYS}
BANNED_ZH_SUBSTRINGS = ("极速免审核", "急速免审核")

with open(SUPPLEMENTAL_DICT_PATH, "r", encoding="utf-8") as _f:
    SUPPLEMENTAL_PATCH_DICT = json.load(_f)

with open(SUPPLEMENTAL_REGEX_PATH, "r", encoding="utf-8") as _f:
    SUPPLEMENTAL_REGEX_PATTERNS = [tuple(item) for item in json.load(_f)]


def read_src(*parts: str) -> str:
    path = os.path.join(SRC_DIR, *parts)
    with open(path, "r", encoding="utf-8") as f:
        return f.read()


def load_mw_bundle() -> str:
    parts = [read_src("runtime", "mw", fn) for fn in MW_MODULE_FILES]
    bundle = "".join(parts)
    if os.path.exists(JSC_PATH):
        res = subprocess.run([JSC_PATH, "-e", f"new Function({json.dumps(bundle)})"], capture_output=True, text=True)
        if res.returncode != 0:
            raise RuntimeError(f"src/runtime/mw 主世界模块 JSC 语法校验失败:\n{res.stderr}")
    return bundle


def load_base_sources():
    with open(BASE_DICT_PATH, "r", encoding="utf-8") as f:
        base_dict = json.load(f)
    with open(BASE_REGEX_PATH, "r", encoding="utf-8") as f:
        base_regex = [tuple(item) for item in json.load(f)]
    return base_dict, base_regex


def is_strict_exempt(key: str) -> bool:
    if not isinstance(key, str):
        return True
    s = key.strip()
    if not s:
        return True
    return s.lower() in STRICT_EXEMPT_LOWER


def is_valid_translation(val: object) -> bool:
    if not isinstance(val, str) or not val.strip():
        return False
    return not any(bad in val for bad in BANNED_ZH_SUBSTRINGS)


def must_replace(src: str, old: str, new: str, label: str) -> str:
    if old not in src:
        raise RuntimeError(f"未找到上游代码锚点 [{label}]: {old[:120]!r}")
    return src.replace(old, new, 1)


def remove_block(src: str, start_marker: str, end_marker: str, include_end: bool, label: str) -> str:
    s_idx = src.find(start_marker)
    if s_idx == -1:
        raise RuntimeError(f"未找到移除起点 [{label}]: {start_marker!r}")
    e_idx = src.find(end_marker, s_idx)
    if e_idx == -1:
        raise RuntimeError(f"未找到移除终点 [{label}]: {end_marker!r}")
    if include_end:
        e_idx += len(end_marker)
    return src[:s_idx] + src[e_idx:]


def extract_block(src: str, start_marker: str, end_marker: str, include_end: bool, label: str) -> str:
    s_idx = src.find(start_marker)
    if s_idx == -1:
        raise RuntimeError(f"未找到提取起点 [{label}]: {start_marker!r}")
    e_idx = src.find(end_marker, s_idx)
    if e_idx == -1:
        raise RuntimeError(f"未找到提取终点 [{label}]: {end_marker!r}")
    if include_end:
        e_idx += len(end_marker)
    return src[s_idx:e_idx]


def dedupe_and_validate_dictionary(merged_dict: dict, base_dict: dict) -> tuple:
    """
    构建期词典质量护栏：
    1. 清除恒等映射 (k == v)
    2. 对运行时 DICT_CI 可覆盖的首字母大写同值冗余变体自动去重（保留标准键，优先 base_dict 中的键）
    3. 强制校验零大小写翻译分裂冲突（同一小写键不得对应多个不同译文）
    """
    # 1. Remove identity mappings
    identity_removed = [k for k, v in merged_dict.items() if k == v]
    for k in identity_removed:
        del merged_dict[k]

    # 2. Check case-insensitive conflicts & deduplicate redundant uppercase-initial same-value variants
    ci_groups = collections.defaultdict(list)
    for k, v in merged_dict.items():
        ci_groups[k.lower()].append((k, v))

    conflicts = {lk: vals for lk, vals in ci_groups.items() if len({v for _, v in vals}) > 1}
    if conflicts:
        preview = list(conflicts.items())[:10]
        raise AssertionError(f"检测到 {len(conflicts)} 处大小写翻译分裂冲突，请统一译文: {preview}")

    ci_deduped = 0
    for lk, vals in ci_groups.items():
        if len(vals) <= 1:
            continue
        # 运行时仅对首字母 ASCII 大写 (A-Z) 回落 DICT_CI；首字母小写键必须保留用于精确匹配
        upper_keys = [k for k, _ in vals if k and "A" <= k[0] <= "Z"]
        if len(upper_keys) <= 1:
            continue
        # 优先保留 base_dict 中出现的键，其次按更偏向 Title Case / 字典序稳定选择
        upper_keys.sort(key=lambda x: (0 if x in base_dict else 1, -sum(1 for c in x if "A" <= c <= "Z"), x))
        keep = upper_keys[0]
        for drop in upper_keys[1:]:
            del merged_dict[drop]
            ci_deduped += 1

    return identity_removed, ci_deduped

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

    new_tray_css = read_src("styles", "composer_tray.css")
    css_text = must_replace(css_text, old_tray_css, new_tray_css, "composer-visible-tray-css")

    cosmos_css = read_src("styles", "cosmos_theme.css")
    css_text = css_text.rstrip() + "\n" + cosmos_css.lstrip()

    v10_font_picker_css = read_src("styles", "font_picker.css")
    css_text = css_text.rstrip() + "\n" + v10_font_picker_css.lstrip()

    v15_enhance_css = read_src("styles", "enhance.css")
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

    backend_header = read_src("backend", "header.js")

    backend_footer = "\n" + read_src("backend", "core.js")

    native_addons_slice = "\n" + read_src("backend", "native_addons.js")

    patch_updater_slice = "\n" + read_src("backend", "patch_updater.js")

    neko_backend_slice = "\n" + read_src("backend", "neko_backend.js")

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

    new_host_block = read_src("runtime", "patches", "host_block.js")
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

    new_boot_cfg = read_src("runtime", "patches", "boot_storage.js")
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

    new_user_css_mount = read_src("runtime", "patches", "user_css_mount.js")
    js = must_replace(js, old_user_css_mount, new_user_css_mount, "split-user-plugin-css")

    new_font_engine_block = read_src("runtime", "patches", "font_engine.js")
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

    new_ensure_styles = read_src("runtime", "patches", "ensure_styles.js")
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
    if (s === PRESETS.COSMOS || s === 'cosmic' || s === '宇宙双境' || s === '白夜星云' || s === '深空星渊') {
      return PRESETS.COSMOS;
    }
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

    # 8.5 新增第 6 套主题「宇宙双境 (cosmos)」：PRESETS / DARK_PRESETS / 工具提示 / 按钮挂载与同步
    js = must_replace(
        js,
        """  const PRESETS = {
    NATIVE: 'native',
    MORANDI: 'morandi',
    ABSOLUTELY: 'absolutely',
    HIGH_CONTRAST: 'high-contrast',
    CLAUDE_PUREWHITE: 'claude-desktop-purewhite',
    VINTAGE_DEEP: 'vintage-deep',
    LEGACY_WARM_WHITE: 'chuanban-warm-white',
    LEGACY_OFFICIAL: 'claude-desktop-official',
    LEGACY_CHUANBAN: 'absoulutely-chuanban'
  };

  const DARK_PRESETS = {
    ONYX: 'onyx',
    CLAUDE_WARM: 'claude-warm'
  };""",
        """  const PRESETS = {
    NATIVE: 'native',
    MORANDI: 'morandi',
    ABSOLUTELY: 'absolutely',
    COSMOS: 'cosmos',
    HIGH_CONTRAST: 'high-contrast',
    CLAUDE_PUREWHITE: 'claude-desktop-purewhite',
    VINTAGE_DEEP: 'vintage-deep',
    LEGACY_WARM_WHITE: 'chuanban-warm-white',
    LEGACY_OFFICIAL: 'claude-desktop-official',
    LEGACY_CHUANBAN: 'absoulutely-chuanban'
  };

  const DARK_PRESETS = {
    ONYX: 'onyx',
    CLAUDE_WARM: 'claude-warm',
    COSMOS: 'cosmos'
  };""",
        "cosmos-presets-enum",
    )
    js = must_replace(
        js,
        """  function resolveNormalizedDarkPreset(rawVal) {
    const s = String(rawVal || '').trim().toLowerCase();
    if (
      s === DARK_PRESETS.CLAUDE_WARM ||
      s === 'warm-paper-night' ||
      s === 'claude-night' ||
      s === '暖炭'
    ) {
      return DARK_PRESETS.CLAUDE_WARM;
    }
    return DARK_PRESETS.ONYX;
  }""",
        """  function resolveNormalizedDarkPreset(rawVal) {
    const s = String(rawVal || '').trim().toLowerCase();
    if (s === DARK_PRESETS.COSMOS || s === 'cosmic' || s === '宇宙双境' || s === '深空星渊' || s === '白夜星云') {
      return DARK_PRESETS.COSMOS;
    }
    if (
      s === DARK_PRESETS.CLAUDE_WARM ||
      s === 'warm-paper-night' ||
      s === 'claude-night' ||
      s === '暖炭'
    ) {
      return DARK_PRESETS.CLAUDE_WARM;
    }
    return DARK_PRESETS.ONYX;
  }""",
        "cosmos-resolve-dark-preset",
    )
    js = must_replace(
        js,
        """      const liveHostDarkPreset =
        IS_SWARM_PLUGIN_FRAME &&
        (window.__ag_host_dark_preset === DARK_PRESETS.CLAUDE_WARM ||
          window.__ag_host_dark_preset === DARK_PRESETS.ONYX)
          ? window.__ag_host_dark_preset
          : null;""",
        """      const liveHostDarkPreset =
        IS_SWARM_PLUGIN_FRAME &&
        (window.__ag_host_dark_preset === DARK_PRESETS.CLAUDE_WARM ||
          window.__ag_host_dark_preset === DARK_PRESETS.COSMOS ||
          window.__ag_host_dark_preset === DARK_PRESETS.ONYX)
          ? window.__ag_host_dark_preset
          : null;""",
        "cosmos-live-host-dark-preset",
    )
    js = must_replace(
        js,
        """        warmDark: '暖纸深色',
        onyx: '深色'
      },""",
        """        warmDark: '暖纸深色',
        onyx: '深色',
        cosmos: '宇宙双境（星渊 / 星云）',
        cosmosLight: '白夜星云（浅色宇宙）',
        cosmosDark: '深空星渊（深色宇宙）'
      },""",
        "cosmos-zh-theme-tooltips",
    )
    js = must_replace(
        js,
        """      warmDark: 'Warm Dark',
      onyx: 'Dark'
    },""",
        """      warmDark: 'Warm Dark',
      onyx: 'Dark',
      cosmos: 'Cosmo Dual (Cosmos / Nebula)',
      cosmosLight: 'Light Nebula (Cosmos Light)',
      cosmosDark: 'Dark Cosmos (Cosmos Dark)'
    },""",
        "cosmos-en-theme-tooltips",
    )
    js = must_replace(
        js,
        """      } else if (currentPreset === PRESETS.VINTAGE_DEEP) {
        lightName = uiStr.themeTooltips.vintageDeep;
      }
      const darkName =
        currentDarkPreset === DARK_PRESETS.CLAUDE_WARM ? uiStr.themeTooltips.warmDark : uiStr.themeTooltips.onyx;""",
        """      } else if (currentPreset === PRESETS.COSMOS) {
        lightName = uiStr.themeTooltips.cosmosLight || uiStr.themeTooltips.cosmos;
      } else if (currentPreset === PRESETS.VINTAGE_DEEP) {
        lightName = uiStr.themeTooltips.vintageDeep;
      }
      const darkName =
        currentDarkPreset === DARK_PRESETS.COSMOS
          ? uiStr.themeTooltips.cosmosDark || uiStr.themeTooltips.cosmos
          : currentDarkPreset === DARK_PRESETS.CLAUDE_WARM
            ? uiStr.themeTooltips.warmDark
            : uiStr.themeTooltips.onyx;""",
        "cosmos-follow-system-desc",
    )
    js = must_replace(
        js,
        """      // 单一真值源：5 选 1 互斥穷举，从根源上消除双高亮或全灭
      let activeSlot = PRESETS.MORANDI;
      if (isNativePreset) {
        activeSlot = PRESETS.NATIVE;
      } else if (isDarkNow) {
        activeSlot = isWarmNight ? DARK_PRESETS.CLAUDE_WARM : DARK_PRESETS.ONYX;
      } else {
        activeSlot = currentPreset === PRESETS.ABSOLUTELY ? PRESETS.ABSOLUTELY : PRESETS.MORANDI;
      }""",
        """      // 单一真值源：7 选 1 互斥穷举（原版 / 3 浅色 / 3 深色），从根源上消除双高亮或全灭
      let activeSlot = PRESETS.MORANDI;
      if (isNativePreset) {
        activeSlot = PRESETS.NATIVE;
      } else if (isDarkNow) {
        activeSlot =
          currentDarkPreset === DARK_PRESETS.COSMOS
            ? 'cosmos-dark'
            : isWarmNight
              ? DARK_PRESETS.CLAUDE_WARM
              : DARK_PRESETS.ONYX;
      } else {
        activeSlot =
          currentPreset === PRESETS.COSMOS
            ? PRESETS.COSMOS
            : currentPreset === PRESETS.ABSOLUTELY
              ? PRESETS.ABSOLUTELY
              : PRESETS.MORANDI;
      }""",
        "cosmos-active-slot",
    )
    js = must_replace(
        js,
        """        const morandiBtn = group.querySelector('button[data-ag-morandi-btn="1"]');
        const bookBtn = group.querySelector('button[data-ag-warm-night-btn="1"]');""",
        """        const morandiBtn = group.querySelector('button[data-ag-morandi-btn="1"]');
        const bookBtn = group.querySelector('button[data-ag-warm-night-btn="1"]');
        const cosmosBtn = group.querySelector('button[data-ag-cosmos-btn="1"]');
        const cosmosDarkBtn = group.querySelector('button[data-ag-cosmos-dark-btn="1"]');""",
        "cosmos-query-btn",
    )
    js = must_replace(
        js,
        """        if (bookBtn) {
          const wantBookAria = uiStr.themeTooltips.warmDark;
          if (bookBtn.getAttribute('aria-label') !== wantBookAria) {
            bookBtn.setAttribute('aria-label', wantBookAria);
          }
        }""",
        """        if (bookBtn) {
          const wantBookAria = uiStr.themeTooltips.warmDark;
          if (bookBtn.getAttribute('aria-label') !== wantBookAria) {
            bookBtn.setAttribute('aria-label', wantBookAria);
          }
        }
        if (cosmosBtn) {
          const cosmosLightOn = activeSlot === PRESETS.COSMOS;
          if (cosmosLightOn) {
            if (!cosmosBtn.hasAttribute('data-pressed')) cosmosBtn.setAttribute('data-pressed', '');
            if (cosmosBtn.getAttribute('aria-pressed') !== 'true') cosmosBtn.setAttribute('aria-pressed', 'true');
          } else {
            if (cosmosBtn.hasAttribute('data-pressed')) cosmosBtn.removeAttribute('data-pressed');
            if (cosmosBtn.getAttribute('aria-pressed') !== 'false') cosmosBtn.setAttribute('aria-pressed', 'false');
          }
          const wantCosLightAria = uiStr.themeTooltips.cosmosLight || uiStr.themeTooltips.cosmos || 'Light Nebula';
          if (cosmosBtn.getAttribute('aria-label') !== wantCosLightAria) {
            cosmosBtn.setAttribute('aria-label', wantCosLightAria);
          }
        }
        if (cosmosDarkBtn) {
          const cosmosDarkOn = activeSlot === 'cosmos-dark';
          if (cosmosDarkOn) {
            if (!cosmosDarkBtn.hasAttribute('data-pressed')) cosmosDarkBtn.setAttribute('data-pressed', '');
            if (cosmosDarkBtn.getAttribute('aria-pressed') !== 'true') cosmosDarkBtn.setAttribute('aria-pressed', 'true');
          } else {
            if (cosmosDarkBtn.hasAttribute('data-pressed')) cosmosDarkBtn.removeAttribute('data-pressed');
            if (cosmosDarkBtn.getAttribute('aria-pressed') !== 'false') cosmosDarkBtn.setAttribute('aria-pressed', 'false');
          }
          const wantCosDarkAria = uiStr.themeTooltips.cosmosDark || uiStr.themeTooltips.cosmos || 'Dark Cosmos';
          if (cosmosDarkBtn.getAttribute('aria-label') !== wantCosDarkAria) {
            cosmosDarkBtn.setAttribute('aria-label', wantCosDarkAria);
          }
        }""",
        "cosmos-sync-btn-state",
    )
    js = must_replace(
        js,
        """      } else if (kind === DARK_PRESETS.CLAUDE_WARM) {
        if (document.documentElement.getAttribute('data-ag-preset') === PRESETS.NATIVE) {
          setRuntimeLightPreset(window.__ag_last_non_native_light || PRESETS.MORANDI, true);
        }
        setRuntimeDarkPreset(DARK_PRESETS.CLAUDE_WARM, true);
        const liveDarkBtn = group.querySelector('button[data-ag-native-theme-slot="dark"]');
        const moonPressed = isThemeBtnPressed(liveDarkBtn);
        if (liveDarkBtn && !moonPressed && !(isFollowSystem && isDarkNow)) {
          window.__ag_internal_moon_click = true;
          try {
            liveDarkBtn.click();
          } finally {
            window.__ag_internal_moon_click = false;
          }
        }
      }""",
        """      } else if (kind === DARK_PRESETS.CLAUDE_WARM) {
        if (document.documentElement.getAttribute('data-ag-preset') === PRESETS.NATIVE) {
          setRuntimeLightPreset(window.__ag_last_non_native_light || PRESETS.MORANDI, true);
        }
        setRuntimeDarkPreset(DARK_PRESETS.CLAUDE_WARM, true);
        const liveDarkBtn = group.querySelector('button[data-ag-native-theme-slot="dark"]');
        const moonPressed = isThemeBtnPressed(liveDarkBtn);
        if (liveDarkBtn && !moonPressed && !(isFollowSystem && isDarkNow)) {
          window.__ag_internal_moon_click = true;
          try {
            liveDarkBtn.click();
          } finally {
            window.__ag_internal_moon_click = false;
          }
        }
      } else if (kind === PRESETS.COSMOS) {
        setRuntimeLightPreset(PRESETS.COSMOS, true);
        const liveLightBtn = group.querySelector('button[data-ag-native-theme-slot="light"]');
        const sunPressed = isThemeBtnPressed(liveLightBtn);
        if (liveLightBtn && !sunPressed && !(isFollowSystem && !isDarkNow)) {
          window.__ag_internal_sun_click = true;
          try {
            liveLightBtn.click();
          } finally {
            window.__ag_internal_sun_click = false;
          }
        }
      } else if (kind === 'cosmos-dark') {
        if (document.documentElement.getAttribute('data-ag-preset') === PRESETS.NATIVE) {
          setRuntimeLightPreset(window.__ag_last_non_native_light || PRESETS.COSMOS, true);
        }
        setRuntimeDarkPreset(DARK_PRESETS.COSMOS, true);
        const liveDarkBtn = group.querySelector('button[data-ag-native-theme-slot="dark"]');
        const moonPressed = isThemeBtnPressed(liveDarkBtn);
        if (liveDarkBtn && !moonPressed && !(isFollowSystem && isDarkNow)) {
          window.__ag_internal_moon_click = true;
          try {
            liveDarkBtn.click();
          } finally {
            window.__ag_internal_moon_click = false;
          }
        }
      }
      if (typeof window.__ag_sync_font_rows_fn === 'function') {
        requestAnimationFrame(() => { try { window.__ag_sync_font_rows_fn(); } catch (e) {} });
      }""",
        "cosmos-handle-custom-click",
    )
    js = must_replace(
        js,
        """          !ch.hasAttribute('data-ag-warm-night-btn') &&
          !ch.hasAttribute('data-ag-morandi-btn')
        ) {""",
        """          !ch.hasAttribute('data-ag-warm-night-btn') &&
          !ch.hasAttribute('data-ag-morandi-btn') &&
          !ch.hasAttribute('data-ag-cosmos-btn') &&
          !ch.hasAttribute('data-ag-cosmos-dark-btn')
        ) {""",
        "cosmos-exclude-identify-native-btns",
    )
    js = must_replace(
        js,
        """        // 物理挂载在末尾（不干扰 React 前 3 个按钮的 nextSibling 链），由 CSS order 排位
        group.appendChild(bookBtn);
      }""",
        """        // 物理挂载在末尾（不干扰 React 前 3 个按钮的 nextSibling 链），由 CSS order 排位
        group.appendChild(bookBtn);
      }

      // 第 4 格：宇宙浅色「✦ 白夜星云（Light Nebula）」按钮
      let cosmosBtn = group.querySelector('button[data-ag-cosmos-btn="1"]');
      if (!cosmosBtn) {
        cosmosBtn = document.createElement('button');
        cosmosBtn.type = 'button';
        cosmosBtn.setAttribute('data-ag-cosmos-btn', '1');
        cosmosBtn.setAttribute('aria-label', getSelfUiStrings().themeTooltips.cosmosLight || 'Light Nebula');
        cosmosBtn.setAttribute('aria-pressed', 'false');
        cosmosBtn.className = lightBtn.className;

        const nebSpan = document.createElement('span');
        nebSpan.className = 'shrink-0 flex items-center';
        const nebSvg = document.createElementNS(svgNS, 'svg');
        nebSvg.setAttribute('xmlns', svgNS);
        nebSvg.setAttribute('width', '16');
        nebSvg.setAttribute('height', '16');
        nebSvg.setAttribute('viewBox', '0 0 24 24');
        nebSvg.setAttribute('fill', 'none');
        nebSvg.setAttribute('aria-hidden', 'true');
        const nebStar = document.createElementNS(svgNS, 'path');
        nebStar.setAttribute('d', 'M12 3.2L14.1 9.5L20.4 11.6L14.1 13.7L12 20L9.9 13.7L3.6 11.6L9.9 9.5Z');
        nebStar.setAttribute('stroke', 'currentColor');
        nebStar.setAttribute('stroke-width', '1.65');
        nebStar.setAttribute('stroke-linejoin', 'round');
        const nebOrb = document.createElementNS(svgNS, 'circle');
        nebOrb.setAttribute('cx', '18.2');
        nebOrb.setAttribute('cy', '5.8');
        nebOrb.setAttribute('r', '1.35');
        nebOrb.setAttribute('fill', 'currentColor');
        nebSvg.appendChild(nebStar);
        nebSvg.appendChild(nebOrb);
        nebSpan.appendChild(nebSvg);
        cosmosBtn.appendChild(nebSpan);

        cosmosBtn.addEventListener('mouseenter', () => {
          scheduleThemeBtnTooltip(cosmosBtn, getSelfUiStrings().themeTooltips.cosmosLight || 'Light Nebula', false);
        });
        cosmosBtn.addEventListener('mouseleave', hideThemeBtnTooltip);
        cosmosBtn.addEventListener('focus', () => {
          scheduleThemeBtnTooltip(cosmosBtn, getSelfUiStrings().themeTooltips.cosmosLight || 'Light Nebula', false);
        });
        cosmosBtn.addEventListener('blur', hideThemeBtnTooltip);
        cosmosBtn.addEventListener('click', (ev) => {
          window.__ag_handle_custom_theme_btn_click?.(ev, group, PRESETS.COSMOS);
        });

        group.appendChild(cosmosBtn);
      }

      // 第 7 格：宇宙深色「🪐 深空星渊（Dark Cosmos）」按钮
      let cosmosDarkBtn = group.querySelector('button[data-ag-cosmos-dark-btn="1"]');
      if (!cosmosDarkBtn) {
        cosmosDarkBtn = document.createElement('button');
        cosmosDarkBtn.type = 'button';
        cosmosDarkBtn.setAttribute('data-ag-cosmos-dark-btn', '1');
        cosmosDarkBtn.setAttribute('aria-label', getSelfUiStrings().themeTooltips.cosmosDark || 'Dark Cosmos');
        cosmosDarkBtn.setAttribute('aria-pressed', 'false');
        cosmosDarkBtn.className = lightBtn.className;

        const cosSpan = document.createElement('span');
        cosSpan.className = 'shrink-0 flex items-center';
        const cosSvg = document.createElementNS(svgNS, 'svg');
        cosSvg.setAttribute('xmlns', svgNS);
        cosSvg.setAttribute('width', '16');
        cosSvg.setAttribute('height', '16');
        cosSvg.setAttribute('viewBox', '0 0 24 24');
        cosSvg.setAttribute('fill', 'none');
        cosSvg.setAttribute('aria-hidden', 'true');
        const planetBody = document.createElementNS(svgNS, 'circle');
        planetBody.setAttribute('cx', '12');
        planetBody.setAttribute('cy', '12');
        planetBody.setAttribute('r', '5.2');
        planetBody.setAttribute('stroke', 'currentColor');
        planetBody.setAttribute('stroke-width', '1.75');
        const planetRing = document.createElementNS(svgNS, 'ellipse');
        planetRing.setAttribute('cx', '12');
        planetRing.setAttribute('cy', '12');
        planetRing.setAttribute('rx', '10.2');
        planetRing.setAttribute('ry', '3.3');
        planetRing.setAttribute('transform', 'rotate(-24 12 12)');
        planetRing.setAttribute('stroke', 'currentColor');
        planetRing.setAttribute('stroke-width', '1.5');
        cosSvg.appendChild(planetBody);
        cosSvg.appendChild(planetRing);
        cosSpan.appendChild(cosSvg);
        cosmosDarkBtn.appendChild(cosSpan);

        cosmosDarkBtn.addEventListener('mouseenter', () => {
          scheduleThemeBtnTooltip(cosmosDarkBtn, getSelfUiStrings().themeTooltips.cosmosDark || 'Dark Cosmos', false);
        });
        cosmosDarkBtn.addEventListener('mouseleave', hideThemeBtnTooltip);
        cosmosDarkBtn.addEventListener('focus', () => {
          scheduleThemeBtnTooltip(cosmosDarkBtn, getSelfUiStrings().themeTooltips.cosmosDark || 'Dark Cosmos', false);
        });
        cosmosDarkBtn.addEventListener('blur', hideThemeBtnTooltip);
        cosmosDarkBtn.addEventListener('click', (ev) => {
          window.__ag_handle_custom_theme_btn_click?.(ev, group, 'cosmos-dark');
        });

        group.appendChild(cosmosDarkBtn);
      }""",
        "cosmos-mount-btn",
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

    new_setters = read_src("runtime", "patches", "runtime_setters.js")
    js = must_replace(js, old_setters, new_setters, "setRuntime-setters")

    # 9.5 设置 → 外观界面「独立字体搭配」面板（4 个独立选择器 + 6 档字号 + 自动扫描 ~/Library/Fonts）
    appearance_sync_hoist = read_src("runtime", "patches", "appearance_sync.js")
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

    new_lang_row_tail = read_src("runtime", "patches", "appearance_rows.js")
    js = must_replace(js, old_lang_row_tail, new_lang_row_tail, "appearance-font-picker-rows")

    # 10. 保留 Section 3.5 (实时指标胶囊) 与 Section 4.5 (Token 统计) 与 CONTEXT_MENU_JS (主题化中文右键菜单)
    # 10a. Feature #6 (v1.5): Token 统计面板增加 API 参考成本估算 + 缓存节省徽章 + USD/CNY 切换
    old_ta_cost_state = """          onlyLowCache: false,
          expandedIds: new Set()
        };
      }"""
    new_ta_cost_state = read_src("runtime", "patches", "token_cost_state.js")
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
    new_ta_cost_engine = read_src("runtime", "patches", "token_cost_engine.js")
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
    new_ta_cost_render = read_src("runtime", "patches", "token_cost_render.js")
    js = must_replace(js, old_ta_cost_render, new_ta_cost_render, "ta-cost-render")

    old_ta_cost_model_row = """                  `      <span class="ag-ta-num-cell ag-ta-mono ag-ta-num-muted ag-ta-row-calls">${en ? m.calls : `${m.calls}次`}</span>` +"""
    new_ta_cost_model_row = """                  `      <span class="ag-ta-num-cell ag-ta-mono ag-ta-row-cost">${esc(taFormatCurrency(m.costUsd || 0, uiState.costCurrency || 'USD'))}</span>` +
                  `      <span class="ag-ta-num-cell ag-ta-mono ag-ta-num-muted ag-ta-row-calls">${en ? m.calls : `${m.calls}次`}</span>` +"""
    js = must_replace(js, old_ta_cost_model_row, new_ta_cost_model_row, "ta-cost-model-row")

    old_ta_kpi_totals = """        const kpiTotals = taMakeEmptyTotals();
        const activeDates = new Map();
        const kpiRootIds = new Set();
        const kpiSubIds = new Set();
        const kpiProjKeys = new Set();

        for (const f of facts) {
          if (!matchesFact(f)) continue;
          taAddTotals(kpiTotals, f);
          let dAcc = activeDates.get(f.date);
          if (!dAcc) {
            dAcc = { date: f.date, ...taMakeEmptyTotals() };
            activeDates.set(f.date, dAcc);
          }
          taAddTotals(dAcc, f);
          const c = conversations[f.cid];
          if (c) {
            const rId = c.rootId && conversations[c.rootId] ? c.rootId : c.id;
            kpiRootIds.add(rId);
            if (c.isSubagent) kpiSubIds.add(c.id);
            if (c.projectKey) kpiProjKeys.add(c.projectKey);
          }
        }

        const activeDayList = [...activeDates.values()];
        const peakDay = activeDayList.reduce(
          (best, d) => (!best || taGetMetricVal(d, metric) > taGetMetricVal(best, metric) ? d : best),
          null
        );
        const kpi = {
          ...kpiTotals,
          cacheRate: taCalcCacheRate(kpiTotals),
          activeDays: activeDayList.length,
          windowDays: state?.selectedDate ? 1 : rangeDays >= 365 ? Math.max(1, activeDayList.length) : rangeDays,
          peakDay,
          mainSessions: kpiRootIds.size,
          subagentCount: kpiSubIds.size,
          projectCount: kpiProjKeys.size
        };"""
    new_ta_kpi_totals = """        const kpiTotals = taMakeEmptyTotals();
        const kpiMainTotals = taMakeEmptyTotals();
        const kpiSubTotals = taMakeEmptyTotals();
        const activeDates = new Map();
        const kpiRootIds = new Set();
        const kpiSubIds = new Set();
        const kpiProjKeys = new Set();

        for (const f of facts) {
          if (!matchesFact(f)) continue;
          taAddTotals(kpiTotals, f);
          const c = conversations[f.cid];
          if (c?.isSubagent || f.scenario === 'subagent') taAddTotals(kpiSubTotals, f);
          else taAddTotals(kpiMainTotals, f);
          let dAcc = activeDates.get(f.date);
          if (!dAcc) {
            dAcc = { date: f.date, ...taMakeEmptyTotals() };
            activeDates.set(f.date, dAcc);
          }
          taAddTotals(dAcc, f);
          if (c) {
            const rId = c.rootId && conversations[c.rootId] ? c.rootId : c.id;
            kpiRootIds.add(rId);
            if (c.isSubagent) kpiSubIds.add(c.id);
            if (c.projectKey) kpiProjKeys.add(c.projectKey);
          }
        }

        const activeDayList = [...activeDates.values()];
        const peakDay = activeDayList.reduce(
          (best, d) => (!best || taGetMetricVal(d, metric) > taGetMetricVal(best, metric) ? d : best),
          null
        );
        const mainVal = taGetMetricVal(kpiMainTotals, metric);
        const subVal = taGetMetricVal(kpiSubTotals, metric);
        const msTotal = mainVal + subVal;
        const kpi = {
          ...kpiTotals,
          cacheRate: taCalcCacheRate(kpiTotals),
          activeDays: activeDayList.length,
          windowDays: state?.selectedDate ? 1 : rangeDays >= 365 ? Math.max(1, activeDayList.length) : rangeDays,
          peakDay,
          mainSessions: kpiRootIds.size,
          subagentCount: kpiSubIds.size,
          projectCount: kpiProjKeys.size,
          mainVal,
          subVal,
          mainRatio: msTotal > 0 ? mainVal / msTotal : null,
          subRatio: msTotal > 0 ? subVal / msTotal : null
        };"""
    js = must_replace(js, old_ta_kpi_totals, new_ta_kpi_totals, "ta-kpi-main-sub-calc")

    old_ta_kpi_scope_card = """            `<div class="ag-ta-card">` +
            `  <div class="ag-ta-kpi-lbl">${en ? 'Attribution Scope' : '归因覆盖范围'}</div>` +
            `  <div class="ag-ta-kpi-val ag-ta-mono">${kpi.mainSessions} <span style="font-size:12px;font-weight:400;color:var(--ag-ta-muted);">${
              en ? 'sessions' : '主会话'
            }</span></div>` +
            `  <div class="ag-ta-kpi-sub">${
              en
                ? `<span class="ag-ta-mono">${kpi.projectCount}</span> projects · <span class="ag-ta-mono">${kpi.subagentCount}</span> subagents`
                : `覆盖 <span class="ag-ta-mono">${kpi.projectCount}</span> 个项目 · 含 <span class="ag-ta-mono">${kpi.subagentCount}</span> 个子 Agent`
            }</div>` +
            `</div>`;"""
    new_ta_kpi_scope_card = """            `<div class="ag-ta-card">` +
            `  <div class="ag-ta-kpi-lbl">${en ? 'Attribution Scope' : '归因覆盖范围'}</div>` +
            `  <div class="ag-ta-kpi-val ag-ta-mono">${kpi.mainSessions} <span style="font-size:12px;font-weight:400;color:var(--ag-ta-muted);">${
              en ? 'sessions' : '主会话'
            }</span></div>` +
            `  <div class="ag-ta-kpi-sub">${
              en
                ? `<span class="ag-ta-mono">${kpi.projectCount}</span> projects · <span class="ag-ta-mono">${kpi.subagentCount}</span> subagents`
                : `覆盖 <span class="ag-ta-mono">${kpi.projectCount}</span> 个项目 · 含 <span class="ag-ta-mono">${kpi.subagentCount}</span> 个子 Agent`
            }</div>` +
            (kpi.mainRatio !== null
              ? `  <div class="ag-ta-ms-row ag-ta-mono">` +
                `    <span>${en ? `Main ${(kpi.mainRatio * 100).toFixed(1)}%` : `主对话 ${(kpi.mainRatio * 100).toFixed(1)}%`}</span>` +
                `    <span>${en ? `Sub ${(kpi.subRatio * 100).toFixed(1)}%` : `子代理 ${(kpi.subRatio * 100).toFixed(1)}%`}</span>` +
                `  </div>` +
                `  <div class="ag-ta-ms-bar" title="${
                  en
                    ? `Main ${taFormatMetricVal({ weighted: kpi.mainVal, total: kpi.mainVal, billable: kpi.mainVal, calls: kpi.mainVal }, uiState.metric)} · Subagent ${taFormatMetricVal({ weighted: kpi.subVal, total: kpi.subVal, billable: kpi.subVal, calls: kpi.subVal }, uiState.metric)}`
                    : `主对话 ${taFormatMetricVal({ weighted: kpi.mainVal, total: kpi.mainVal, billable: kpi.mainVal, calls: kpi.mainVal }, uiState.metric)} · 子代理 ${taFormatMetricVal({ weighted: kpi.subVal, total: kpi.subVal, billable: kpi.subVal, calls: kpi.subVal }, uiState.metric)}`
                }">` +
                `    <div class="ag-ta-ms-main" style="width:${(kpi.mainRatio * 100).toFixed(2)}%"></div>` +
                `    <div class="ag-ta-ms-sub" style="width:${(kpi.subRatio * 100).toFixed(2)}%"></div>` +
                `  </div>`
              : '') +
            `</div>`;"""
    js = must_replace(js, old_ta_kpi_scope_card, new_ta_kpi_scope_card, "ta-kpi-main-sub-render")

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
    new_np_hook_tail = read_src("runtime", "patches", "next_prompt_ghost.js")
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
    new_dict_build = read_src("runtime", "patches", "i18n_dict_build.js").replace("__AG_EXEMPT_LOWER_JSON__", exempt_lower_js)
    js = must_replace(js, old_dict_build, new_dict_build, "dict-build-and-v9-buckets")

    # 12. dictLookupCore + dictLookup 增加 EXEMPT_LOWER_SET 兜底、USER_OVERRIDE_* 优先查询 & 多行空白归一化
    old_dict_lookup = """  function dictLookupCore(s) {
    const exact = DICT[s];"""
    new_dict_lookup = read_src("runtime", "patches", "i18n_dict_lookup.js")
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

    new_is_excluded = read_src("runtime", "patches", "i18n_excluded.js")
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

    new_compute_head = read_src("runtime", "patches", "i18n_compute_head.js")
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

    new_tail = read_src("runtime", "patches", "runtime_tail.js")
    native_mw_src = load_mw_bundle()
    js = must_replace(js, old_tail, new_tail.replace("__AG_NATIVE_MW_ENHANCEMENTS__", json.dumps(native_mw_src)), "runtime-tail")

    # 精确检测输入框可见顶部托盘（排除悬浮输入框折叠/空壳/绝对定位 sibling 导致内卡片顶圆角被归零破框）
    old_check_route_head = """  function checkRouteAndMountMetrics() {"""
    new_check_route_head = read_src("runtime", "patches", "composer_tray_sync.js")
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

def build_assets() -> None:
    os.makedirs(ASSETS_DIR, exist_ok=True)

    base_dict, base_regex_patterns = load_base_sources()
    merged_regex_patterns = list(base_regex_patterns)
    seen_regex_pats = {pat for pat, _ in merged_regex_patterns}
    for pat, repl in SUPPLEMENTAL_REGEX_PATTERNS:
        if pat not in seen_regex_pats:
            merged_regex_patterns.append([pat, repl])
            seen_regex_pats.add(pat)
    compiled_base_res = [re.compile(pat) for pat, _ in base_regex_patterns]

    cb_i18n_path = os.path.join(UPSTREAM_DIR, "i18n.json")
    with open(cb_i18n_path, "r", encoding="utf-8") as f:
        cb_dict = json.load(f)

    merged_dict = {}
    base_exempt_filtered = []
    for k, v in base_dict.items():
        if is_strict_exempt(k):
            base_exempt_filtered.append(k)
            continue
        if not is_valid_translation(v):
            raise ValueError(f"基础词典包含非法译文: {k!r} -> {v!r}")
        merged_dict[k] = v

    cb_added = 0
    cb_skipped_base = 0
    cb_skipped_exempt = 0
    cb_skipped_regex = 0
    cb_skipped_bad = 0

    for k, v in cb_dict.items():
        if k in base_dict:
            cb_skipped_base += 1
            continue
        if is_strict_exempt(k):
            cb_skipped_exempt += 1
            continue
        if any(r.match(k) for r in compiled_base_res):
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
            raise ValueError(f"supplemental_dictionary.json 包含非法译文: {k!r} -> {v!r}")
        if merged_dict.get(k) != v:
            merged_dict[k] = v
            supp_added += 1

    identity_removed, ci_deduped = dedupe_and_validate_dictionary(merged_dict, base_dict)

    leaked_exempt = [k for k in merged_dict if is_strict_exempt(k)]
    if leaked_exempt:
        raise AssertionError(f"检测到豁免词泄漏进词典: {leaked_exempt}")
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
    print(f"基础混合词库总数    : {len(base_dict)}")
    print(f"严格豁免清洗        : {len(base_exempt_filtered)} -> {base_exempt_filtered}")
    print(f"船板总词条数        : {len(cb_dict)}")
    print(f"  - 基础词库已有保留 : {cb_skipped_base}")
    print(f"  - 严格豁免拦截     : {cb_skipped_exempt}")
    print(f"  - 动态正则覆盖     : {cb_skipped_regex}")
    print(f"  - 黑名单/无效过滤  : {cb_skipped_bad}")
    print(f"  - 安全增量合入     : {cb_added}")
    print(f"补充词条合入/统一   : {supp_added}")
    print(f"词典护栏清洗        : 恒等映射 -{len(identity_removed)}, 大小写同值冗余 -{ci_deduped}, 翻译冲突 0")
    print(f"最终静态词典        : {len(sorted_dict)} 条 -> {dict_out_path}")
    print(f"动态正则模板        : {len(merged_regex_patterns)} 条 -> {regex_out_path}")
    print(f"完整主题样式表      : {css_bytes:,} 字节 -> {os.path.join(ASSETS_DIR, 'theme.css')}")
    print(f"主进程 IPC 后端     : {backend_bytes:,} 字节 -> {os.path.join(ASSETS_DIR, 'patch_backend.js')} (JSC 语法校验 PASS)")
    print(f"运行时引擎模板      : {rt_bytes:,} 字节 -> {os.path.join(ASSETS_DIR, 'runtime_template.js')} (JSC 语法校验 PASS)")


def main():
    parser = argparse.ArgumentParser(description=f"构建 Antigravity {PATCH_DISPLAY} 深度融合词典与样式资产")
    parser.parse_args()
    build_assets()


if __name__ == "__main__":
    main()

