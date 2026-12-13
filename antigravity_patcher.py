#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Google Antigravity 2.0 桌面端 深度融合旗舰版汉化与换肤补丁 (antigravity_patcher.py)
================================================================================
零 Node.js、零后台守护进程、默认保持官方原版外观、严格遵守混合模式英文豁免：
- 静态精确词典：3,887 条（基础混合词库绝对优先 + 船板 711 条安全增量 + 2.33+ 斜杠命令补全）
- 动态正则引擎：434 条首字符分桶正则（保留原版动态时间样式，如 5m 前） + 船板 Swarm 等安全格式化
- WeakMap 无损双语秒切：外观设置新增 [ EN | 中文 ]，支持零重启实时切换并跨端口持久化
- 5 套精选配色预设（默认「原版配色」，可选「Absolutely！」「莫兰迪色」「暖纸深色」「深色」）
  与「跟随系统」开关
- 独立字体搭配面板：解耦主题配色，支持原生苹果苹方、配套字体与本机字体目录扫描
- 死锁与快捷键修复：修复 TanStack Router 设置弹窗假死及防双倍缩放保护
- Electron 原生汉化：同步汉化 macOS 顶部状态栏托盘菜单、退出确认弹窗、检查更新弹窗
- 智能官方更新识别：自动探测官方升级并刷新 app.asar.bak，避免旧备份覆盖新版本
================================================================================
"""

import argparse
from typing import Optional, Tuple
import hashlib
import json
import os
import re
import shutil
import struct
import subprocess
import sys
import tempfile

WORKSPACE_DIR = os.path.dirname(os.path.abspath(__file__))
VERSION_PATH = os.path.join(WORKSPACE_DIR, "version.json")


def load_version_info() -> dict:
    with open(VERSION_PATH, "r", encoding="utf-8") as f:
        return json.load(f)


VERSION_INFO = load_version_info()
PATCH_VERSION = VERSION_INFO["version"]
PATCH_DISPLAY = VERSION_INFO["display"]
PATCH_BUILD_ID = VERSION_INFO["buildId"]

ASSETS_DIR = os.path.join(WORKSPACE_DIR, "assets")
UPSTREAM_GHANG_DIR = os.path.join(WORKSPACE_DIR, "upstream_ghang")
UPSTREAM_PRISM_DIR = os.path.join(WORKSPACE_DIR, "upstream_prism")
UPSTREAM_EFFORT_DIR = os.path.join(WORKSPACE_DIR, "upstream_effort_slider")
UPSTREAM_NEKO_DIR = os.path.join(WORKSPACE_DIR, "upstream_neko")
UPSTREAM_FILE_PREVIEW_DIR = os.path.join(WORKSPACE_DIR, "upstream_file_preview")
FILE_PREVIEW_PLUGIN_DIR = os.path.expanduser("~/.gemini/config/plugins/file-preview")

APP_PATH = "/Applications/Antigravity.app"
RESOURCES_DIR = os.path.join(APP_PATH, "Contents", "Resources")
ASAR_PATH = os.path.join(RESOURCES_DIR, "app.asar")
BACKUP_PATH = os.path.join(RESOURCES_DIR, "app.asar.bak")
SHA_RECORD_PATH = os.path.expanduser("~/.gemini/antigravity/scratch/.patch_last_sha256")
LEGACY_SHA_RECORD_PATH = os.path.expanduser("~/.gemini/antigravity/scratch/.v10_last_patched_sha256")
USER_DIR = os.path.expanduser("~/.gemini/antigravity/patch_user")
LEGACY_USER_DIR = os.path.expanduser("~/.gemini/antigravity/v10_user")
CACHE_DIR = os.path.expanduser("~/.gemini/antigravity/patch_cache")
LEGACY_CACHE_DIR = os.path.expanduser("~/.gemini/antigravity/v10_cache")
RUNTIME_DIR = os.path.expanduser("~/.gemini/antigravity/patch_runtime")
RUNTIME_ASSETS = (
    "dictionary.json",
    "dynamic_regex.json",
    "theme.css",
    "runtime_template.js",
    "patch_backend.js",
    "rehydrate_after_compact.py",
)
RUNTIME_UPSTREAM_GHANG = ("quota-bar.css", "quota-bar.js", "remote-metrics.js")
RUNTIME_UPSTREAM_PRISM = ("dual-mascot-rig.js", "mascot-hop-transition.js")
RUNTIME_UPSTREAM_EFFORT = ("client.js",)
RUNTIME_UPSTREAM_NEKO = (
    os.path.join("assets", "frames", "idle.webp"),
    os.path.join("assets", "frames", "eat.webp"),
    os.path.join("assets", "frames", "grin.webp"),
    os.path.join("assets", "frames", "xd.webp"),
    os.path.join("assets", "frames", "wait.webp"),
    os.path.join("assets", "skins", "heterochromia", "idle.webp"),
    os.path.join("assets", "skins", "heterochromia", "eat.webp"),
    os.path.join("assets", "skins", "heterochromia", "grin.webp"),
    os.path.join("assets", "skins", "heterochromia", "xd.webp"),
    os.path.join("assets", "skins", "heterochromia", "wait.webp"),
    os.path.join("assets", "sounds", "boing_press.wav"),
    os.path.join("assets", "sounds", "boing_release.wav"),
    os.path.join("assets", "sounds", "nya_press.wav"),
    os.path.join("assets", "sounds", "nya_release.wav"),
    os.path.join("assets", "sounds", "duck_press.wav"),
    os.path.join("assets", "sounds", "duck_release.wav"),
    os.path.join("assets", "sounds", "combo_chime.wav"),
    os.path.join("assets", "sounds", "review_alert.wav"),
)
FONTS_DIR = os.path.expanduser("~/Library/Fonts")
HOOKS_CONFIG_PATH = os.path.expanduser("~/.gemini/config/hooks.json")
REHYDRATE_HOOK_KEY = "ag-post-compact-rehydrate"
REHYDRATE_SRC_PATH = os.path.join(ASSETS_DIR, "rehydrate_after_compact.py")
IDE_ARGV_PATH = os.path.expanduser("~/.antigravity-ide/argv.json")
JSC_PATH = "/System/Library/Frameworks/JavaScriptCore.framework/Versions/Current/Helpers/jsc"


def set_app_path(app_path: str) -> None:
    global APP_PATH, RESOURCES_DIR, ASAR_PATH, BACKUP_PATH
    APP_PATH = os.path.abspath(os.path.expanduser(app_path))
    RESOURCES_DIR = os.path.join(APP_PATH, "Contents", "Resources")
    ASAR_PATH = os.path.join(RESOURCES_DIR, "app.asar")
    BACKUP_PATH = os.path.join(RESOURCES_DIR, "app.asar.bak")

PATCH_MARKERS = (
    "__antigravity_zh_installed",
    "__antigravity_zh_v10_installed",
    "__antigravity_zh_v9_installed",
    "Antigravity Chinese Localization Patch",
)

QUOTA_BAR_GUARD_BODY = """#ag-titlebar-quota-pill {
  display: inline-flex !important;
  flex-direction: row !important;
  flex-wrap: nowrap !important;
  align-items: center !important;
  gap: 8px !important;
  height: 22px !important;
  min-height: 22px !important;
  max-height: 22px !important;
  padding: 0 9px !important;
  margin-left: 18px !important;
  box-sizing: border-box !important;
  border-radius: 999px !important;
  border: 1px solid var(--ag-qb-border, rgba(44, 42, 41, 0.12)) !important;
  background: var(--ag-qb-pill-bg, rgba(44, 42, 41, 0.055)) !important;
  color: var(--ag-qb-text, #2C2A29) !important;
  font-size: 11px !important;
  font-weight: 500 !important;
  line-height: 1 !important;
  white-space: nowrap !important;
  overflow: hidden !important;
  flex: 0 0 auto !important;
  vertical-align: middle !important;
}
#ag-titlebar-quota-pill:hover,
#ag-titlebar-quota-pill[aria-expanded="true"] {
  background: var(--ag-qb-pill-hover-bg, rgba(44, 42, 41, 0.105)) !important;
  border-color: var(--ag-qb-border-hover, rgba(44, 42, 41, 0.22)) !important;
}
#ag-titlebar-quota-pill .ag-qb-pill-item {
  display: inline-flex !important;
  flex-direction: row !important;
  flex-wrap: nowrap !important;
  align-items: center !important;
  gap: 4px !important;
  line-height: 1 !important;
  white-space: nowrap !important;
}
#ag-titlebar-quota-pill .ag-qb-pill-name {
  display: inline-block !important;
  font-size: 11px !important;
  line-height: 1 !important;
  white-space: nowrap !important;
}
#ag-titlebar-quota-pill .ag-qb-pill-tag {
  font-size: 10.5px !important;
  line-height: 1 !important;
  white-space: nowrap !important;
}
#ag-titlebar-quota-pill .ag-qb-pct-text {
  font-size: 10.5px !important;
  line-height: 1 !important;
  white-space: nowrap !important;
}
.ag-qb-ring-svg {
  display: inline-block !important;
  flex-shrink: 0 !important;
  overflow: visible !important;
  fill: none !important;
  vertical-align: middle !important;
}
.ag-qb-ring-track,
.ag-qb-ring-arc {
  fill: none !important;
}"""


def sha256_file(path: str) -> str:
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(1024 * 1024), b""):
            h.update(chunk)
    return h.hexdigest()


def _read_asar_header(f) -> Tuple[dict, int]:
    """读取 ASAR header JSON 及数据区起始偏移（兼容 Chromium Pickle 4 字节对齐填充）。"""
    header_raw = f.read(16)
    if len(header_raw) < 16:
        raise ValueError("ASAR 文件头不完整")
    _, header_pickle_size, _, header_size = struct.unpack("<IIII", header_raw)
    header = json.loads(f.read(header_size).decode("utf-8"))
    base_offset = 8 + header_pickle_size
    return header, base_offset


def read_asar_entry(asar_file: str, rel_parts: Tuple[str, ...]) -> Optional[str]:
    if not os.path.exists(asar_file):
        return None
    with open(asar_file, "rb") as f:
        try:
            header, base_offset = _read_asar_header(f)
        except Exception:
            return None
        node = header
        for part in rel_parts:
            files = node.get("files", {})
            if part not in files:
                return None
            node = files[part]
        if "size" not in node or "offset" not in node:
            return None
        f.seek(base_offset + int(node["offset"]))
        return f.read(node["size"]).decode("utf-8", errors="ignore")


def is_patched_asar(asar_file: str) -> bool:
    preload_code = read_asar_entry(asar_file, ("dist", "preload.js"))
    if not preload_code:
        return False
    return any(m in preload_code for m in PATCH_MARKERS)


def upsert_marker_block(existing: str, start_marker: str, end_marker: str, block_body: str) -> str:
    """幂等写入/更新标记区块，保留用户在标记外部手写的内容。"""
    wrapped = f"{start_marker}\n{block_body.strip()}\n{end_marker}\n"
    s_idx = existing.find(start_marker)
    e_idx = existing.find(end_marker, s_idx + len(start_marker)) if s_idx >= 0 else -1
    if s_idx >= 0 and e_idx > s_idx:
        end_pos = e_idx + len(end_marker)
        if end_pos < len(existing) and existing[end_pos] == "\n":
            end_pos += 1
        before = existing[:s_idx]
        after = existing[end_pos:]
        out = before + wrapped + after
        return out if out.endswith("\n") else out + "\n"
    if existing.strip():
        return existing.rstrip() + "\n\n" + wrapped
    return wrapped


def remove_marker_block(existing: str, start_marker: str, end_marker: str) -> str:
    """幂等移除指定标记区块，保留其余用户内容。"""
    s_idx = existing.find(start_marker)
    e_idx = existing.find(end_marker, s_idx + len(start_marker)) if s_idx >= 0 else -1
    if s_idx >= 0 and e_idx > s_idx:
        end_pos = e_idx + len(end_marker)
        while end_pos < len(existing) and existing[end_pos] in ("\r", "\n"):
            end_pos += 1
        before = existing[:s_idx].rstrip()
        after = existing[end_pos:].lstrip("\r\n")
        if before and after:
            return before + "\n\n" + after
        return (before or after) + ("\n" if (before or after) else "")
    return existing


def build_mascot_plugin_js(hop_src: str, rig_src: str) -> str:
    """封装桌面像素宠物（upstream_prism/dual-mascot-rig.js）并与 Electron 持久设置双向同步。"""
    adapted_rig = rig_src.replace(
        "const isLightTheme = () => doc?.documentElement?.getAttribute?.('data-ag-cs-theme') === 'light';",
        "const isLightTheme = () => { const h = doc?.documentElement; const m = h?.getAttribute?.('data-ag-theme-mode'); if (m === 'light') return true; if (m === 'dark') return false; return Boolean(doc?.body && !doc.body.classList?.contains?.('dark') && !doc.body.classList?.contains?.('theme-dark')); };",
    ).replace(
        "const HAB_THEME_ATTRS = ['data-ag-cs-theme', 'data-ag-cs-accent', 'data-ag-cs-palette', 'data-ag-cs-light-preset'];",
        "const HAB_THEME_ATTRS = ['data-ag-theme-mode', 'data-ag-preset', 'data-ag-dark-preset', 'data-ag-cs-theme'];",
    ).replace(
        "    let yieldMode = options.yieldMode || 'none';",
        "    let yieldMode = options.yieldMode || 'none';\n    let freeDrag = !!options.freeDrag;",
    ).replace(
        "    const syncMascotDragRootAttr = () => {\n"
        "      const anyDragging =\n"
        "        !disposed &&\n"
        "        (activeMainActors().some((a) => !!a.dragging) ||\n"
        "          miniCrabs.some((mc) => !!mc.dragging));\n"
        "      if (rootMascotDragAttr === anyDragging) return;\n"
        "      rootMascotDragAttr = anyDragging;\n"
        "      const htmlEl = doc?.documentElement;\n"
        "      if (!htmlEl) return;\n"
        "      try {\n"
        "        if (anyDragging) htmlEl.setAttribute?.(MASCOT_DRAG_ATTR, '1');\n"
        "        else htmlEl.removeAttribute?.(MASCOT_DRAG_ATTR);\n"
        "      } catch {}\n"
        "    };",
        "    let rootFreeFlightAttr = false;\n"
        "    const syncMascotDragRootAttr = () => {\n"
        "      const mainsNow = activeMainActors();\n"
        "      const anyDragging = !disposed && (mainsNow.some((a) => !!a.dragging) || miniCrabs.some((mc) => !!mc.dragging));\n"
        "      const anyFlight = !disposed && freeDrag && (anyDragging || mainsNow.some((a) => !!a.ballisticActive) || miniCrabs.some((mc) => !!mc.ballisticActive));\n"
        "      const htmlEl = doc?.documentElement;\n"
        "      if (rootMascotDragAttr !== anyDragging && htmlEl) {\n"
        "        rootMascotDragAttr = anyDragging;\n"
        "        try { if (anyDragging) htmlEl.setAttribute?.(MASCOT_DRAG_ATTR, '1'); else htmlEl.removeAttribute?.(MASCOT_DRAG_ATTR); } catch {}\n"
        "      }\n"
        "      if (rootFreeFlightAttr !== anyFlight && hostEl && hostEl.style) {\n"
        "        rootFreeFlightAttr = anyFlight;\n"
        "        try {\n"
        "          if (anyFlight) {\n"
        "            const ap = hostEl.parentElement;\n"
        "            const pr = ap?.getBoundingClientRect?.();\n"
        "            if (pr && pr.width > 40) {\n"
        "              const aKind = ap.getAttribute?.('data-ag-cs-crab-anchor');\n"
        "              const off = aKind === 'composer' ? 9 : 6;\n"
        "              hostEl.style.position = 'fixed';\n"
        "              hostEl.style.left = Math.round(pr.left) + 'px';\n"
        "              hostEl.style.width = Math.round(pr.width) + 'px';\n"
        "              hostEl.style.top = Math.round(pr.top - 84 + off) + 'px';\n"
        "              hostEl.style.bottom = 'auto';\n"
        "              hostEl.style.zIndex = '2147483640';\n"
        "              hostEl.setAttribute?.('data-ag-free-flight', '1');\n"
        "            }\n"
        "          } else {\n"
        "            hostEl.style.position = ''; hostEl.style.left = ''; hostEl.style.width = ''; hostEl.style.top = ''; hostEl.style.bottom = ''; hostEl.style.zIndex = '';\n"
        "            hostEl.removeAttribute?.('data-ag-free-flight');\n"
        "          }\n"
        "        } catch {}\n"
        "      }\n"
        "    };",
    ).replace(
        "        if (mini) {\n"
        "          const { minX, maxX } = stageBoundsX(), hw = entHalfW(ent);\n"
        "          let cx = entCx(ent) + vx * k;\n"
        "          if (cx < minX + hw) { cx = minX + hw; vx = -0.45 * vx; }\n"
        "          else if (cx > maxX - hw) { cx = maxX - hw; vx = -0.45 * vx; }\n"
        "          setCx(ent, cx); ent.y = max(-180, (ent.y || 0) + vy * k);\n"
        "        } else {\n"
        "          ent.x += vx * k; ent.y += vy * k;\n"
        "          if (hasReboundTarget) {\n"
        "            const targetX = clamp(bopts.reboundTargetX, mainMinX, mainMaxX);\n"
        "            if ((vx >= 0 && ent.x > targetX) || (vx < 0 && ent.x < targetX)) { ent.x = targetX; vx = 0; }\n"
        "          }\n"
        "          if (ent.x < mainMinX) { ent.x = mainMinX; vx = -0.45 * vx; }\n"
        "          else if (ent.x > mainMaxX) { ent.x = mainMaxX; vx = -0.45 * vx; }\n"
        "          if (ent.y < -180) { ent.y = -180; vy = -0.45 * vy; }\n"
        "        }",
        "        if (mini) {\n"
        "          const { minX, maxX } = stageBoundsX(), hw = entHalfW(ent);\n"
        "          let cx = entCx(ent) + vx * k;\n"
        "          if (bopts.freeReturn) {\n"
        "            const targetCx = clamp(cx, minX + hw, maxX - hw);\n"
        "            if (cx < minX + hw || cx > maxX - hw) vx = (targetCx - cx) * 0.17 + vx * 0.58;\n"
        "            if (ent.y < -28) vy += (0 - ent.y) * 0.014 * k;\n"
        "            if (ent.y > 14) vy = Math.min(vy, -2.0) + (0 - ent.y) * 0.05 * k;\n"
        "            setCx(ent, cx); ent.y = (ent.y || 0) + vy * k;\n"
        "          } else {\n"
        "            if (cx < minX + hw) { cx = minX + hw; vx = -0.45 * vx; }\n"
        "            else if (cx > maxX - hw) { cx = maxX - hw; vx = -0.45 * vx; }\n"
        "            setCx(ent, cx); ent.y = max(-180, (ent.y || 0) + vy * k);\n"
        "          }\n"
        "        } else {\n"
        "          ent.x += vx * k; ent.y += vy * k;\n"
        "          if (bopts.freeReturn) {\n"
        "            const targetX = clamp(ent.x, mainMinX, mainMaxX);\n"
        "            if (ent.x < mainMinX || ent.x > mainMaxX) vx = (targetX - ent.x) * 0.16 + vx * 0.6;\n"
        "            if (ent.y < -30) vy += (0 - ent.y) * 0.014 * k;\n"
        "            if (ent.y > 14) vy = Math.min(vy, -2.0) + (0 - ent.y) * 0.05 * k;\n"
        "          } else {\n"
        "            if (hasReboundTarget) {\n"
        "              const targetX = clamp(bopts.reboundTargetX, mainMinX, mainMaxX);\n"
        "              if ((vx >= 0 && ent.x > targetX) || (vx < 0 && ent.x < targetX)) { ent.x = targetX; vx = 0; }\n"
        "            }\n"
        "            if (ent.x < mainMinX) { ent.x = mainMinX; vx = -0.45 * vx; }\n"
        "            else if (ent.x > mainMaxX) { ent.x = mainMaxX; vx = -0.45 * vx; }\n"
        "            if (ent.y < -180) { ent.y = -180; vy = -0.45 * vy; }\n"
        "          }\n"
        "        }",
    ).replace(
        "        if (ent.y >= 0) {\n"
        "          ent.y = 0;\n"
        "          if (!mini && !scattered) { scattered = true; scatterCrabsNear(ent.x + 48); }\n"
        "          if (abs(vy) > (mini ? 2.6 : 2.4) && bounces < (mini ? 1 : 2)) {",
        "        if (ent.y >= 0 && (!bopts.freeReturn || vy >= -1.2)) {\n"
        "          if (bopts.freeReturn) {\n"
        "            const outHoriz = mini ? (entCx(ent) < stageBoundsX().minX + entHalfW(ent) - 2 || entCx(ent) > stageBoundsX().maxX - entHalfW(ent) + 2) : (ent.x < mainMinX - 2 || ent.x > mainMaxX + 2);\n"
        "            if (outHoriz) {\n"
        "              ent.y = 0;\n"
        "              vy = -3.6;\n"
        "              vx = ((mini ? clamp(entCx(ent), stageBoundsX().minX + entHalfW(ent), stageBoundsX().maxX - entHalfW(ent)) - entCx(ent) : clamp(ent.x, mainMinX, mainMaxX) - ent.x)) * 0.22;\n"
        "              ent.vx = vx; ent.vy = vy;\n"
        "              if (mini) syncTower(ent, now); else applyActorTransform(ent, now);\n"
        "              rAF(step); return;\n"
        "            }\n"
        "          }\n"
        "          ent.y = 0;\n"
        "          if (!mini && !scattered) { scattered = true; scatterCrabsNear(ent.x + 48); }\n"
        "          if (abs(vy) > (mini ? 2.6 : 2.4) && bounces < (mini ? 1 : 2)) {",
    ).replace(
        "            enforceGroundSeparation();\n"
        "            if (!mini) applyActorTransform(ent, now); else syncTower(ent, now);\n"
        "            renderAllFrames(now);\n"
        "            return;",
        "            enforceGroundSeparation();\n"
        "            if (!mini) applyActorTransform(ent, now); else syncTower(ent, now);\n"
        "            syncMascotDragRootAttr();\n"
        "            renderAllFrames(now);\n"
        "            return;",
    ).replace(
        "        const nextY = clamp(startY + dyTotal, -180, 0);\n"
        "        if (mini) {\n"
        "          const nextPx = clamp(startX + dxTotal, cachedA, cachedB) - 32;\n"
        "          ent.px = nextPx; ent.lastX = round(nextPx); ent.y = nextY;\n"
        "          applyMiniTransform(ent, snapCoord(nextPx, true), snapCoord(nextY, true), '39', ent.rot);\n"
        "        } else {\n"
        "          const { minAx, maxAx } = actorBoundsX(cachedA);\n"
        "          ent.x = clamp(startX + dxTotal, minAx, maxAx); ent.y = nextY;\n"
        "          applyActorTransform(ent, now);\n"
        "        }",
        "        let nextY = clamp(startY + dyTotal, -180, 0);\n"
        "        if (freeDrag) {\n"
        "          const hr = hostEl?.getBoundingClientRect?.() || { left: 0, top: 200, bottom: 284 };\n"
        "          const vw = (typeof window !== 'undefined' && window.innerWidth) || 1200;\n"
        "          const vh = (typeof window !== 'undefined' && window.innerHeight) || 800;\n"
        "          nextY = clamp(startY + dyTotal, min(-180, -hr.top - 8), max(0, vh - hr.bottom + 8));\n"
        "          if (mini) {\n"
        "            const nextPx = clamp(startX + dxTotal, min(cachedA, -hr.left + 12), max(cachedB, vw - hr.left - 12)) - 32;\n"
        "            ent.px = nextPx; ent.lastX = round(nextPx); ent.y = nextY;\n"
        "            applyMiniTransform(ent, snapCoord(nextPx, true), snapCoord(nextY, true), '39', ent.rot);\n"
        "          } else {\n"
        "            const { minAx, maxAx } = actorBoundsX(cachedA);\n"
        "            ent.x = clamp(startX + dxTotal, min(minAx, -hr.left - 8), max(maxAx, vw - hr.left - 84));\n"
        "            ent.y = nextY;\n"
        "            applyActorTransform(ent, now);\n"
        "          }\n"
        "        } else if (mini) {\n"
        "          const nextPx = clamp(startX + dxTotal, cachedA, cachedB) - 32;\n"
        "          ent.px = nextPx; ent.lastX = round(nextPx); ent.y = nextY;\n"
        "          applyMiniTransform(ent, snapCoord(nextPx, true), snapCoord(nextY, true), '39', ent.rot);\n"
        "        } else {\n"
        "          const { minAx, maxAx } = actorBoundsX(cachedA);\n"
        "          ent.x = clamp(startX + dxTotal, minAx, maxAx); ent.y = nextY;\n"
        "          applyActorTransform(ent, now);\n"
        "        }",
    ).replace(
        "          const mul = mini ? 0.78 : 0.85;\n"
        "          startEntityBallistic(ent, ent.vx * mul, ent.vy * mul); moved = false; return;",
        "          const mul = mini ? 0.78 : 0.85;\n"
        "          let isFreeOut = false;\n"
        "          if (freeDrag) {\n"
        "            if (mini) isFreeOut = entCx(ent) < cachedA || entCx(ent) > cachedB || ent.y < -18 || ent.y > 0;\n"
        "            else { const { minAx, maxAx } = actorBoundsX(cachedA); isFreeOut = ent.x < minAx || ent.x > maxAx || ent.y < -18 || ent.y > 0; }\n"
        "          }\n"
        "          startEntityBallistic(ent, ent.vx * mul, ent.vy * mul, isFreeOut ? { freeReturn: true, noSnap: true } : {});\n"
        "          syncMascotDragRootAttr(); moved = false; return;",
    ).replace(
        "    const stVec = () => [popoverRightWidth, camp, streaming, streamTier, hasError, yieldMode, leapOffsetY, miniPileEnabled, quadEnabled, orchestrator, reducedMotion, mascotSpec, leftReserveWidth, rightReserveWidth];\n"
        "    return {\n"
        "      setState(next = {}) {\n"
        "        const prev = stVec();\n"
        "        const { camp: c, streaming: st, streamTier: tr, hasError: er, yieldMode: ym, leapOffsetY: ly, popoverRightWidth: pw, leftReserveWidth: lw, rightReserveWidth: rw, orchestrator: or, reducedMotion: rm, mascot: ms, quadEnabled: qe, miniPileEnabled: mp } = next;",
        "    const stVec = () => [popoverRightWidth, camp, streaming, streamTier, hasError, yieldMode, leapOffsetY, miniPileEnabled, quadEnabled, orchestrator, reducedMotion, mascotSpec, leftReserveWidth, rightReserveWidth, freeDrag];\n"
        "    return {\n"
        "      setState(next = {}) {\n"
        "        const prev = stVec();\n"
        "        const { camp: c, streaming: st, streamTier: tr, hasError: er, yieldMode: ym, leapOffsetY: ly, popoverRightWidth: pw, leftReserveWidth: lw, rightReserveWidth: rw, orchestrator: or, reducedMotion: rm, mascot: ms, quadEnabled: qe, miniPileEnabled: mp, freeDrag: fd } = next;\n"
        "        if (fd !== undefined) freeDrag = !!fd;",
    )
    prefix = """((ctx) => {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  if (window.top !== window) return;
  if (window.location && String(window.location.protocol || '').startsWith('plugin:')) return;
  if (ctx?.config?.enabled === false) return;

  const STYLE_ID = 'ag-prism-mascot-stage-css';
  const MODES = ['crab', 'quad', 'quad-minis', 'minis', 'off'];
  const MODE_LABELS = {
    crab: '双宠 (小猫 + Clawd)',
    quad: '四宠全员',
    'quad-minis': '四宠 + 迷你蟹群',
    minis: '双宠 + 迷你蟹群',
    off: '已隐藏桌面宠物',
  };
  const STAGE_CSS = `
html[data-ag-cs-has-crab="1"] [data-testid="conversation-view"] [data-testid="autoscroll-viewport"]>div.mx-auto.w-full{padding-bottom:76px !important;}
[data-ag-cs-crab-anchor="composer"]{position:relative !important;overflow:visible !important;}
[data-ag-cs-crab-anchor="queued"]{position:relative !important;overflow:visible !important;}
[data-ag-cs-crab-host-wrap="1"]{overflow:visible !important;}
.ag-cs-crab{position:absolute;right:6px;bottom:100%;z-index:8;width:104px;height:72px;pointer-events:none;user-select:none;transition:opacity .15s ease;}
.ag-cs-crab.ag-cs-dual-stage,.ag-cs-dual-stage{position:absolute;inset-inline:0;width:auto;bottom:calc(100% - 9px);height:84px;z-index:22;visibility:visible;pointer-events:none;user-select:none;overflow:visible;}
[data-ag-cs-crab-anchor="queued"] > .ag-cs-dual-stage,
[data-ag-cs-crab-anchor="composer-outer"] > .ag-cs-dual-stage{bottom:calc(100% - 6px);}
[data-ag-cs-crab-anchor="composer-outer"]{position:relative !important;overflow:visible !important;}
.ag-cs-crab[data-ag-mascot-pass="1"],.ag-cs-crab[data-ag-mascot-pass="1"] :is(.ag-v2-mascot-actor,.ag-v2-mini-pile,.ag-v2-mini-crab-canvas,canvas){pointer-events:none !important;cursor:default !important;}
.ag-cs-crab[data-ag-mascot-pass="1"]{opacity:.9 !important;}
.ag-cs-dual-stage .ag-v2-mascot-actor{position:absolute;inset:auto auto 0 0;width:96px;height:84px;pointer-events:auto;cursor:grab;touch-action:none;transition:transform .22s cubic-bezier(.22,1,.36,1);outline:0;}
.ag-cs-dual-stage .ag-v2-mascot-actor:focus,.ag-cs-dual-stage .ag-v2-mascot-actor:focus-visible{outline:none !important;box-shadow:none !important;}
.ag-cs-dual-stage .ag-v2-mascot-actor::after{content:"";position:absolute;left:50%;bottom:5px;width:44px;height:8px;transform:translateX(-50%);border-radius:999px;background:radial-gradient(50% 50% at 50% 50%,#0000006B,#00000029 58%,#0000);pointer-events:none;z-index:0;}
html:not([data-ag-theme-mode="dark"]) .ag-cs-dual-stage .ag-v2-mascot-actor::after{background:radial-gradient(50% 50% at 50% 50%,#0F172A33,#0F172A12 58%,#0000);}
.ag-cs-dual-stage .ag-v2-mascot-actor:active,.ag-cs-dual-stage .ag-v2-mascot-actor[data-direct="1"]{transition:none !important;will-change:transform;}
.ag-cs-dual-stage .ag-v2-mascot-actor:active,.ag-cs-dual-stage .ag-v2-mascot-actor[data-dragging="1"]{cursor:grabbing !important;}
.ag-cs-dual-stage .ag-v2-mascot-canvas{position:relative;z-index:1;width:96px;height:84px;display:block;image-rendering:pixelated;pointer-events:none;}
.ag-cs-dual-stage .ag-v2-mini-pile{position:absolute;left:12px;bottom:1px;height:32px;display:none;align-items:flex-end;pointer-events:none;z-index:20;}
.ag-cs-dual-stage .ag-v2-mini-crab-canvas{position:absolute;inset:auto auto 0 0;width:40px;height:32px;image-rendering:pixelated;pointer-events:none;transition:transform .1s linear;}
.ag-cs-crab[data-ag-mascot-peek="1"],html[data-ag-cs-model-menu="1"] .ag-cs-crab{z-index:8 !important;pointer-events:none !important;user-select:none !important;clip-path:inset(-48px -24px 8px -24px) !important;}
.ag-cs-crab[data-ag-mascot-peek="1"] :is(.ag-v2-mascot-actor,.ag-v2-mini-pile,.ag-v2-mini-crab-canvas,canvas){pointer-events:none !important;cursor:default !important;}
.ag-cs-crab[data-ag-mascot-peek="1"] .ag-v2-mascot-actor::after{opacity:0 !important;}
.ag-mascot-toast{position:fixed;left:50%;bottom:24px;transform:translateX(-50%);z-index:2147483645;padding:6px 12px;border-radius:999px;font-size:12px;font-weight:500;color:#f8fafc;background:rgba(15,23,42,.88);border:1px solid rgba(255,255,255,.14);box-shadow:0 8px 24px rgba(0,0,0,.36);pointer-events:none;backdrop-filter:blur(10px);}
`;
  let styleEl = document.getElementById(STYLE_ID);
  if (!styleEl) {
    styleEl = document.createElement('style');
    styleEl.id = STYLE_ID;
    (document.head || document.documentElement).appendChild(styleEl);
  }
  styleEl.textContent = STAGE_CSS;
"""
    suffix = """
  function readMascotMode() {
    try {
      if (typeof ctx?.getAddonPrefs === 'function') {
        const p = ctx.getAddonPrefs();
        if (p && typeof p.mascot === 'string' && p.mascot) return p.mascot;
      }
      if (typeof window.__ag_v10_get_addon_prefs === 'function') {
        const p = window.__ag_v10_get_addon_prefs();
        if (p && typeof p.mascot === 'string' && p.mascot) return p.mascot;
      }
    } catch (_) {}
    return 'crab';
  }
  function readMascotDragMode() {
    try {
      if (typeof ctx?.getAddonPrefs === 'function') {
        const p = ctx.getAddonPrefs();
        if (p && p.mascotDrag === 'window') return 'window';
      }
      if (typeof window.__ag_v10_get_addon_prefs === 'function') {
        const p = window.__ag_v10_get_addon_prefs();
        if (p && p.mascotDrag === 'window') return 'window';
      }
    } catch (_) {}
    return 'default';
  }
  function saveMascotMode(nextSpec) {
    if (typeof ctx?.setAddonPrefs === 'function') ctx.setAddonPrefs({ mascot: nextSpec });
    else if (typeof window.__ag_v10_set_addon_prefs === 'function') window.__ag_v10_set_addon_prefs({ mascot: nextSpec });
  }

  let currentMode = readMascotMode();
  let currentDragMode = readMascotDragMode();
  let stageEl = null;
  let anchorCard = null;
  let anchorKind = 'composer';
  let anchorHoverEl = null;
  let anchorWrap = null;
  let rig = null;
  let wasStreaming = false;
  let syncTimer = null;
  let observer = null;
  let disposed = false;

  function showToast(text) {
    try {
      const prev = document.getElementById('ag-mascot-mode-toast');
      if (prev) prev.remove();
      const el = document.createElement('div');
      el.id = 'ag-mascot-mode-toast';
      el.className = 'ag-mascot-toast';
      el.setAttribute('data-ag-no-i18n', '1');
      el.textContent = text;
      document.body.appendChild(el);
      setTimeout(() => { try { el.remove(); } catch (_) {} }, 2000);
    } catch (_) {}
  }

  function findPrimaryCard() {
    const cards = document.querySelectorAll('[data-testid="agent-input-box"] .surface-composer-card, [id="antigravity.agentSidePanelInputBox"] .surface-composer-card, .surface-composer > .surface-composer-card');
    for (const c of cards) {
      if (!c || !c.isConnected) continue;
      if (c.closest('[data-testid="subagent-tab-conversation"], [data-testid="side-question-tab-conversation"]')) continue;
      const r = c.getBoundingClientRect();
      if (r && r.width > 80 && r.height > 20) return c;
    }
    return null;
  }

  function findMascotHost(card) {
    if (!card || !card.isConnected) return { host: card, kind: 'composer', hoverEl: null, wrapEl: null };
    const cardRect = card.getBoundingClientRect();
    if (!cardRect || cardRect.width < 80) return { host: card, kind: 'composer', hoverEl: null, wrapEl: null };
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
    // 1. Separate queued-messages card placed right above composer wrapper
    let cur = composer;
    for (let depth = 0; cur && depth < 3; depth++) {
      let prev = cur.previousElementSibling;
      while (prev) {
        const pr = prev.getBoundingClientRect ? prev.getBoundingClientRect() : null;
        if (pr && pr.height >= 2) {
          if (isValidTray(prev, composerRect.top)) {
            const txt = String(prev.textContent || '');
            const looksLikeQueue = /排队发送消息|Queued|智能体完成工作后发送/i.test(txt) || Boolean(prev.querySelector?.('button, [role="button"], [data-testid*="queue" i]'));
            if (looksLikeQueue) return { host: prev, kind: 'queued', hoverEl: prev, wrapEl: null };
          }
          break;
        }
        prev = prev.previousElementSibling;
      }
      cur = cur.parentElement;
    }
    // 2. Internal top tray inside .surface-composer (e.g. 本地电脑/项目/分支栏 or queued tray inside composer)
    if (composer && composer.children) {
      for (let i = 0; i < composer.children.length; i++) {
        const ch = composer.children[i];
        if (ch === card) break;
        if (isValidTray(ch, cardRect.top)) {
          return { host: composer, kind: 'composer-outer', hoverEl: ch, wrapEl: null };
        }
      }
    }
    return { host: card, kind: 'composer', hoverEl: null, wrapEl: null };
  }

  function detectModelState(card) {
    const ib = card ? (card.closest('[data-testid="agent-input-box"], [id="antigravity.agentSidePanelInputBox"]') || card.parentElement) : document;
    const btn = (ib && ib.querySelector('[data-testid="model-selector-trigger"]')) || document.querySelector('[data-testid="model-selector-trigger"]');
    const txt = String(btn?.textContent || '').toLowerCase();
    const isOrch = /orchestrator/.test(txt);
    let camp = 'gemini';
    if (/claude|opus|sonnet|haiku/.test(txt)) camp = 'claude';
    else if (/gpt|openai|codex|o1|o3|o4/.test(txt)) camp = 'gpt';
    else if (/deepseek/.test(txt)) camp = 'deepseek';
    const streaming = Boolean(
      (ib && ib.querySelector('[data-testid="input-cancel-button"], [data-testid="stop-button"]')) ||
      document.querySelector('[data-testid="agent-input-box"] [data-testid="input-cancel-button"], [id="antigravity.agentSidePanelInputBox"] [data-testid="input-cancel-button"], .surface-composer [data-testid="input-cancel-button"]')
    );
    const hasOpenMenu = Boolean(
      document.querySelector('[data-testid="model-selector-panel"], [data-testid="slash-command-menu"], [data-testid="permissions-menu"], [data-testid="interaction-takeover-card"]')
    );
    return { camp, isOrch, streaming, yieldMode: hasOpenMenu ? 'peek' : 'none' };
  }

  function unmountRig() {
    if (rig) {
      try { (rig.dispose || rig.destroy)?.call(rig); } catch (_) {}
      rig = null;
    }
    if (stageEl) {
      try { stageEl.remove(); } catch (_) {}
      stageEl = null;
    }
    if (anchorCard) {
      try { anchorCard.removeAttribute('data-ag-cs-crab-anchor'); } catch (_) {}
      anchorCard = null;
    }
    if (anchorWrap) {
      try { anchorWrap.removeAttribute('data-ag-cs-crab-host-wrap'); } catch (_) {}
      anchorWrap = null;
    }
    anchorKind = 'composer';
    anchorHoverEl = null;
    try { document.documentElement.removeAttribute('data-ag-cs-has-crab'); } catch (_) {}
  }

  function syncMascot() {
    if (disposed) return;
    if (currentMode === 'off') { unmountRig(); return; }
    const card = findPrimaryCard();
    if (!card) { unmountRig(); return; }
    const resolved = findMascotHost(card);
    const host = resolved.host || card;
    const nextKind = resolved.kind || 'composer';
    const nextWrap = resolved.wrapEl || null;
    anchorHoverEl = resolved.hoverEl || null;
    const info = detectModelState(card);
    if (wasStreaming && !info.streaming && rig && typeof rig.notify === 'function') {
      try { rig.notify('streamDone', { error: false }); } catch (_) {}
    }
    wasStreaming = info.streaming;

    if (!stageEl) {
      stageEl = document.createElement('div');
      stageEl.className = 'ag-cs-crab ag-cs-dual-stage';
      stageEl.setAttribute('data-mascot-stage', 'true');
      stageEl.setAttribute('aria-hidden', 'true');
      stageEl.setAttribute('data-ag-no-i18n', '1');
      stageEl.setAttribute('data-ag-no-ctx', '1');
      stageEl.setAttribute('data-ag-owned', '1');
    }
    if (anchorWrap && anchorWrap !== nextWrap) {
      try { anchorWrap.removeAttribute('data-ag-cs-crab-host-wrap'); } catch (_) {}
      anchorWrap = null;
    }
    if (nextWrap) {
      nextWrap.setAttribute('data-ag-cs-crab-host-wrap', '1');
      anchorWrap = nextWrap;
    }
    if (anchorCard !== host || anchorKind !== nextKind || stageEl.parentElement !== host) {
      if (anchorCard && anchorCard !== host) {
        try { anchorCard.removeAttribute('data-ag-cs-crab-anchor'); } catch (_) {}
      }
      host.setAttribute('data-ag-cs-crab-anchor', nextKind);
      host.appendChild(stageEl);
      anchorCard = host;
      anchorKind = nextKind;
      if (!anchorHoverEl) stageEl.removeAttribute('data-ag-mascot-pass');
    }
    document.documentElement.setAttribute('data-ag-cs-has-crab', '1');
    stageEl.toggleAttribute('data-ag-mascot-peek', info.yieldMode === 'peek');

    const state = {
      camp: info.camp,
      mascot: currentMode,
      streaming: info.streaming,
      streamTier: info.isOrch ? 3 : 2,
      hasError: false,
      yieldMode: info.yieldMode,
      leapOffsetY: 0,
      popoverRightWidth: 0,
      leftReserveWidth: 0,
      rightReserveWidth: 0,
      miniPileEnabled: /minis$|\+m$/.test(currentMode),
      orchestrator: info.isOrch,
      reducedMotion: false,
      freeDrag: currentDragMode === 'window',
    };
    const rigApi = window.__agDualMascotRig;
    if (!rig && rigApi && typeof rigApi.mountDualMascotStage === 'function') {
      try { rig = rigApi.mountDualMascotStage(stageEl, state); } catch (_) { rig = null; }
    } else if (rig && typeof rig.setState === 'function') {
      try { rig.setState(state); } catch (_) {}
    }
  }

  function scheduleSync() {
    if (disposed || syncTimer) return;
    syncTimer = setTimeout(() => { syncTimer = null; syncMascot(); }, 90);
  }

  const onPrefsSync = (ev) => {
    try {
      const p = typeof ev.detail === 'string' ? JSON.parse(ev.detail) : ev.detail;
      let dirty = false;
      if (p && typeof p.mascot === 'string' && p.mascot !== currentMode) {
        currentMode = p.mascot;
        dirty = true;
      }
      const nextDrag = p && p.mascotDrag === 'window' ? 'window' : 'default';
      if (nextDrag !== currentDragMode) {
        currentDragMode = nextDrag;
        dirty = true;
      }
      if (dirty) syncMascot();
    } catch (_) {}
  };
  document.addEventListener('__ag_v10_addon_prefs_sync', onPrefsSync);

  const onPetContext = (ev) => {
    const t = ev.target;
    if (!t || typeof t.closest !== 'function' || !t.closest('.ag-cs-crab, .ag-v2-mascot-actor')) return;
    if (ev.altKey) {
      ev.preventDefault();
      ev.stopImmediatePropagation();
      document.dispatchEvent(new CustomEvent('__ag_v10_open_mascot_modal'));
      return;
    }
    if (!ev.shiftKey) return;
    ev.preventDefault();
    ev.stopImmediatePropagation();
    const idx = MODES.indexOf(currentMode);
    currentMode = MODES[(idx + 1) % MODES.length];
    saveMascotMode(currentMode);
    showToast('宠物模式：' + (MODE_LABELS[currentMode] || currentMode));
    syncMascot();
  };
  document.addEventListener('contextmenu', onPetContext, true);

  const onPointerMoveQueuedPass = (ev) => {
    if (!stageEl) return;
    const targetEl = anchorHoverEl;
    if (!targetEl || !targetEl.isConnected) {
      if (stageEl.hasAttribute('data-ag-mascot-pass')) stageEl.removeAttribute('data-ag-mascot-pass');
      return;
    }
    const r = targetEl.getBoundingClientRect();
    const insideBody = ev.clientX >= r.left && ev.clientX <= r.right && ev.clientY >= r.top + 8 && ev.clientY <= r.bottom;
    stageEl.toggleAttribute('data-ag-mascot-pass', insideBody);
  };
  document.addEventListener('pointermove', onPointerMoveQueuedPass, { passive: true });

  function startMascotBoot() {
    if (disposed) return;
    if (typeof MutationObserver === 'function' && document.body && !observer) {
      observer = new MutationObserver((muts) => {
        for (let i = 0; i < muts.length; i++) {
          const t = muts[i].target;
          if (t && typeof t.closest === 'function' && t.closest('.ag-cs-crab')) return;
        }
        scheduleSync();
      });
      observer.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-ag-theme-mode', 'aria-expanded', 'disabled'] });
    }
    syncMascot();
  }
  if (document.body) {
    startMascotBoot();
  } else {
    document.addEventListener('DOMContentLoaded', startMascotBoot, { once: true });
  }

  ctx?.onCleanup?.(() => {
    disposed = true;
    document.removeEventListener('DOMContentLoaded', startMascotBoot);
    if (syncTimer) { clearTimeout(syncTimer); syncTimer = null; }
    if (observer) { try { observer.disconnect(); } catch (_) {} observer = null; }
    document.removeEventListener('__ag_v10_addon_prefs_sync', onPrefsSync);
    document.removeEventListener('contextmenu', onPetContext, true);
    document.removeEventListener('pointermove', onPointerMoveQueuedPass, true);
    document.removeEventListener('pointermove', onPointerMoveQueuedPass);
    unmountRig();
    try { window.__agDualMascotRig?.dispose?.(document); } catch (_) {}
    try { document.getElementById(STYLE_ID)?.remove?.(); } catch (_) {}
  });
})(typeof ctx !== 'undefined' ? ctx : undefined);"""
    return prefix + "\n" + hop_src + "\n" + adapted_rig + "\n" + suffix


def build_effort_slider_plugin_js(client_src: str) -> str:
    """封装原版推理等级滑块（LLYSH-HANNARI, MIT），应用性能优化并接入原生设置开关。"""
    tuned = client_src.replace("\r\n", "\n")
    tuned = tuned.replace(
        "    function stepFrame(ts) {\n      rafId = null;\n      if (destroyed) return;\n      var snap = readSeatSnapshot();",
        "    var animSnapCache = null;\n    function stepFrame(ts) {\n      rafId = null;\n      if (destroyed) return;\n      var snap = (dragging && dragSnapCache) ? dragSnapCache : (animSnapCache || (animSnapCache = readSeatSnapshot()));",
    )
    tuned = tuned.replace(
        "    function stopFrames() {\n      if (rafId !== null && win && typeof win.cancelAnimationFrame === \"function\") {",
        "    function stopFrames() {\n      animSnapCache = null;\n      if (rafId !== null && win && typeof win.cancelAnimationFrame === \"function\") {",
    )
    tuned = tuned.replace(
        "      if (!motionSettled(m, params)) {\n        startFrames();\n      } else {\n        m.x = clamp01(m.target);\n        m.v = 0;\n        m.a = 0;\n        lastFrameMs = 0;\n        if (!dragging) {\n          snapIndex = null;\n        }\n        applyVisualPct(snap, m.x, currentShownIndex(snap));\n      }",
        "      if (!motionSettled(m, params)) {\n        startFrames();\n      } else {\n        animSnapCache = null;\n        m.x = clamp01(m.target);\n        m.v = 0;\n        m.a = 0;\n        lastFrameMs = 0;\n        if (!dragging) {\n          snapIndex = null;\n        }\n        applyVisualPct(snap, m.x, currentShownIndex(snap));\n      }",
    )
    tuned = tuned.replace("    if (!hasNativeInitially || opts.seat) {", "    if (opts.seat) {")
    tuned = tuned.replace(
        "    \".ces-star__dot {\",\n    \"  position: absolute;\",\n    \"  left: 100%;\",\n    \"  top: 0;\",\n    \"  width: 3px;\",\n    \"  height: 3px;\",\n    \"  margin-left: -1.5px;\",\n    \"  border-radius: 50%;\",\n    \"  background: #f5f3ff;\",\n    \"  box-shadow: 0 0 5px rgba(216, 180, 254, 0.95);\",\n    \"  opacity: var(--ces-b, 1);\",\n    \"  transform: scale(var(--ces-b, 1));\",\n    \"}\",",
        "    \".ces-star__dot {\",\n    \"  position: absolute;\",\n    \"  left: 100%;\",\n    \"  top: 0;\",\n    \"  width: 3px;\",\n    \"  height: 3px;\",\n    \"  margin-left: -1.5px;\",\n    \"  border-radius: 50%;\",\n    \"  background: #f5f3ff;\",\n    \"  opacity: var(--ces-b, 1);\",\n    \"  transform: scale(var(--ces-b, 1));\",\n    \"}\",",
    )
    tuned = tuned.replace(
        "    \".ces-ag-section {\",\n    \"  display: flex;\"",
        "    \".ces-ag-section {\",\n    \"  contain: layout style;\",\n    \"  display: flex;\"",
    )
    tuned = tuned.replace(
        "    \".ces-track {\",\n    \"  position: relative;\"",
        "    \".ces-track {\",\n    \"  contain: layout style;\",\n    \"  position: relative;\"",
    )
    prefix = """((ctx) => {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  if (window.top !== window) return;
  if (window.location && String(window.location.protocol || '').startsWith('plugin:')) return;
  if (ctx?.config?.enabled === false) return;
  window.__agCodexEffortSliderDisableAutoBoot = true;
"""
    suffix = """
  function isSliderEnabled() {
    try {
      const p = typeof ctx?.getAddonPrefs === 'function' ? ctx.getAddonPrefs() : window.__ag_v10_get_addon_prefs?.();
      return !p || p.effortSlider !== false;
    } catch (_) { return true; }
  }
  function syncSliderState(wantOn) {
    if (wantOn) {
      if (!document.body) {
        document.addEventListener('DOMContentLoaded', () => { if (isSliderEnabled()) syncSliderState(true); }, { once: true });
        return;
      }
      if (!window.__agCodexEffortSliderInstance && window.AntigravityCodexEffortSlider?.installCodexEffortSlider) {
        try { window.AntigravityCodexEffortSlider.installCodexEffortSlider({ document, window }); } catch (_) {}
      }
    } else {
      try { window.__agCodexEffortSliderInstance?.stop?.(); } catch (_) {}
      try { document.getElementById('ag-codex-effort-slider-styles')?.remove?.(); } catch (_) {}
    }
  }
  syncSliderState(isSliderEnabled());
  const onPrefsSync = (ev) => {
    try {
      const p = typeof ev.detail === 'string' ? JSON.parse(ev.detail) : ev.detail;
      if (p && typeof p.effortSlider === 'boolean') syncSliderState(p.effortSlider);
    } catch (_) {}
  };
  document.addEventListener('__ag_v10_addon_prefs_sync', onPrefsSync);
  ctx?.onCleanup?.(() => {
    document.removeEventListener('__ag_v10_addon_prefs_sync', onPrefsSync);
    syncSliderState(false);
  });
})(typeof ctx !== 'undefined' ? ctx : undefined);"""
    return prefix + "\n" + tuned + "\n" + suffix


def atomic_write_text(target_path: str, content: str) -> None:
    """通过同目录 .tmp + os.replace 原子写入文件，避免 fs.watch 读到半截内容。"""
    tmp_path = target_path + ".tmp"
    with open(tmp_path, "w", encoding="utf-8") as f:
        f.write(content)
    os.replace(tmp_path, target_path)


def harden_quota_bar_css(qb_css: str) -> str:
    """注入高优先级 !important 布局与 fill: none 护盾，防止宿主 Reset/Tailwind 破坏顶栏胶囊与圆环。"""
    return upsert_marker_block(
        qb_css,
        "/* __AG_QUOTA_BAR_GUARD_START__ */",
        "/* __AG_QUOTA_BAR_GUARD_END__ */",
        QUOTA_BAR_GUARD_BODY,
    )


def harden_quota_bar_js(qb_js: str) -> str:
    """在部署态为 buildRingSvg 的 svg/circle 显式写入 fill=\"none\" 属性，杜绝纯黑实心圆退化。"""
    replacements = (
        (
            "svg.setAttribute('height', String(sizePx));\n    svg.setAttribute('aria-hidden', 'true');",
            "svg.setAttribute('height', String(sizePx));\n    svg.setAttribute('aria-hidden', 'true');\n    svg.setAttribute('fill', 'none');",
            "svg-fill-none",
        ),
        (
            "track.setAttribute('class', 'ag-qb-ring-track');",
            "track.setAttribute('class', 'ag-qb-ring-track');\n      track.setAttribute('fill', 'none');",
            "track-fill-none",
        ),
        (
            "arc.setAttribute('class', 'ag-qb-ring-arc');",
            "arc.setAttribute('class', 'ag-qb-ring-arc');\n        arc.setAttribute('fill', 'none');",
            "arc-fill-none",
        ),
    )
    out = qb_js
    for old, new, label in replacements:
        if new in out:
            continue
        cnt = out.count(old)
        if cnt != 1:
            raise RuntimeError(f"[harden_quota_bar_js] 锚点 '{label}' 匹配次数={cnt} (期望=1)")
        out = out.replace(old, new, 1)
    return out


def ensure_rehydrate_hook() -> None:
    """部署并注册压缩后防失忆 PreInvocation Hook (~/.gemini/config/hooks.json)。"""
    if not os.path.isfile(REHYDRATE_SRC_PATH):
        raise FileNotFoundError(f"缺少 Hook 脚本资源: {REHYDRATE_SRC_PATH}")

    os.makedirs(USER_DIR, exist_ok=True)
    dst_script = os.path.join(USER_DIR, "rehydrate_after_compact.py")
    with open(REHYDRATE_SRC_PATH, "r", encoding="utf-8") as f:
        script_text = f.read()
    atomic_write_text(dst_script, script_text)
    os.chmod(dst_script, 0o755)

    os.makedirs(os.path.dirname(HOOKS_CONFIG_PATH), exist_ok=True)
    cfg = {}
    if os.path.exists(HOOKS_CONFIG_PATH):
        with open(HOOKS_CONFIG_PATH, "r", encoding="utf-8") as f:
            raw = f.read()
        if raw.strip():
            parsed = json.loads(raw)
            if not isinstance(parsed, dict):
                raise RuntimeError(f"{HOOKS_CONFIG_PATH} 顶层必须是 JSON 对象，已中止写入以防覆盖")
            cfg = parsed

    prev_entry = cfg.get(REHYDRATE_HOOK_KEY)
    prev_enabled = True
    if isinstance(prev_entry, dict) and isinstance(prev_entry.get("enabled"), bool):
        prev_enabled = prev_entry["enabled"]

    cfg[REHYDRATE_HOOK_KEY] = {
        "enabled": prev_enabled,
        "PreInvocation": [
            {
                "type": "command",
                "command": f'/usr/bin/python3 "{dst_script}"',
                "timeout": 10,
            }
        ],
    }
    atomic_write_text(HOOKS_CONFIG_PATH, json.dumps(cfg, ensure_ascii=False, indent=2) + "\n")


def ensure_file_preview_plugin() -> None:
    """将内置的 rimesekai/antigravity-file-preview (MIT) 侧边栏插件同步至 ~/.gemini/config/plugins/file-preview/。"""
    manifest_src = os.path.join(UPSTREAM_FILE_PREVIEW_DIR, "plugin.json")
    if not os.path.isdir(UPSTREAM_FILE_PREVIEW_DIR) or not os.path.isfile(manifest_src):
        return
    required_entries = (
        "plugin.json",
        "assets",
        "rules",
        "skills",
        "sidecars",
        "dist",
        "README.md",
        "README.en.md",
        "LICENSE",
    )
    os.makedirs(FILE_PREVIEW_PLUGIN_DIR, exist_ok=True)
    for entry in required_entries:
        src_path = os.path.join(UPSTREAM_FILE_PREVIEW_DIR, entry)
        dst_path = os.path.join(FILE_PREVIEW_PLUGIN_DIR, entry)
        if not os.path.exists(src_path):
            continue
        if os.path.isdir(src_path):
            if os.path.exists(dst_path):
                shutil.rmtree(dst_path, ignore_errors=True)
            shutil.copytree(src_path, dst_path)
        else:
            shutil.copy2(src_path, dst_path)
    try:
        with open(manifest_src, "r", encoding="utf-8") as f:
            ver = json.load(f).get("version", "")
    except Exception:
        ver = ""
    ver_label = f" v{ver}" if ver else ""
    print(f"✔ 已同步安装 File Preview 侧边栏预览插件{ver_label} -> {FILE_PREVIEW_PLUGIN_DIR}")


def ensure_user_dir(install_quota_bar: bool = True) -> None:
    """初始化 ~/.gemini/antigravity/patch_user/ 与配额条/个人定制层，并平滑迁移旧 v10_user 数据。"""
    os.makedirs(USER_DIR, exist_ok=True)
    os.makedirs(CACHE_DIR, exist_ok=True)

    if os.path.isdir(LEGACY_USER_DIR):
        for entry in os.listdir(LEGACY_USER_DIR):
            src_item = os.path.join(LEGACY_USER_DIR, entry)
            dst_item = os.path.join(USER_DIR, entry)
            if os.path.isfile(src_item):
                if not os.path.exists(dst_item) or os.path.getmtime(src_item) > os.path.getmtime(dst_item):
                    shutil.copy2(src_item, dst_item)
            elif os.path.isdir(src_item) and not os.path.exists(dst_item):
                shutil.copytree(src_item, dst_item)

    cfg_path = os.path.join(USER_DIR, "config.json")
    if not os.path.exists(cfg_path):
        default_cfg = {
            "preset": "native",
            "darkPreset": "onyx",
            "metricsMode": "compact",
            "contextLimit": 256000,
            "contextLimitOverride": 0,
            "modules": {
                "i18n": True,
                "metrics": True,
                "tokenAnalytics": True,
                "contextMenu": True,
                "composerWaxSeal": True,
                "deadlockHealer": True,
                "zoomShortcuts": True,
                "customCss": True,
                "customJs": True,
                "quotaBar": True,
                "nextPrompt": True,
            },
            "nextPrompt": {
                "model": "gemini-2.5-flash",
                "geminiApiKey": "",
            },
            "autoRepatchOnUpdate": True,
            "themeVars": {},
            "darkThemeVars": {},
            "installedEditors": [],
        }
        with open(cfg_path, "w", encoding="utf-8") as f:
            json.dump(default_cfg, f, ensure_ascii=False, indent=2)
            f.write("\n")

    override_path = os.path.join(USER_DIR, "i18n.override.json")
    if not os.path.exists(override_path):
        default_ov = {
            "_comment": "在此添加自定义中英文覆盖词条，格式：\"English\": \"自定义中文\"（保存后约 1 秒热生效，豁免项仍保持英文）"
        }
        with open(override_path, "w", encoding="utf-8") as f:
            json.dump(default_ov, f, ensure_ascii=False, indent=2)
            f.write("\n")

    custom_css_path = os.path.join(USER_DIR, "custom.css")
    existing_css = ""
    if os.path.exists(custom_css_path):
        with open(custom_css_path, "r", encoding="utf-8") as f:
            existing_css = f.read()
    elif not install_quota_bar:
        existing_css = f"/* {PATCH_DISPLAY} 个人自定义样式（支持实时热更新，无需重打包 app.asar） */\n"

    custom_js_path = os.path.join(USER_DIR, "custom.js")
    existing_js = ""
    if os.path.exists(custom_js_path):
        with open(custom_js_path, "r", encoding="utf-8") as f:
            existing_js = f.read()
    elif not install_quota_bar:
        existing_js = f"// {PATCH_DISPLAY} 个人自定义脚本（运行于页面主世界，可访问 ctx.onCleanup，保存后自动热生效）\n"

    if install_quota_bar:
        qb_css_src = os.path.join(UPSTREAM_GHANG_DIR, "quota-bar.css")
        qb_js_src = os.path.join(UPSTREAM_GHANG_DIR, "quota-bar.js")
        rm_js_src = os.path.join(UPSTREAM_GHANG_DIR, "remote-metrics.js")
        for p in (qb_css_src, qb_js_src, rm_js_src):
            if not os.path.exists(p):
                raise FileNotFoundError(f"缺少配额条插件资源: {p}")

        with open(qb_css_src, "r", encoding="utf-8") as f:
            qb_css = harden_quota_bar_css(f.read())
        with open(qb_js_src, "r", encoding="utf-8") as f:
            qb_js = harden_quota_bar_js(f.read())
        with open(rm_js_src, "r", encoding="utf-8") as f:
            rm_js = f.read()

        existing_css = upsert_marker_block(
            existing_css,
            "/* __AG_PLUGIN_QUOTA_BAR_START__ */",
            "/* __AG_PLUGIN_QUOTA_BAR_END__ */",
            qb_css,
        )
        existing_js = upsert_marker_block(
            existing_js,
            "/* __AG_PLUGIN_QUOTA_BAR_START__ */",
            "/* __AG_PLUGIN_QUOTA_BAR_END__ */",
            qb_js,
        )
        existing_js = upsert_marker_block(
            existing_js,
            "/* __AG_PLUGIN_REMOTE_METRICS_START__ */",
            "/* __AG_PLUGIN_REMOTE_METRICS_END__ */",
            rm_js,
        )

    # 清理早期临时私人原型区块，避免与公开版原生模块重复挂载
    for legacy_start, legacy_end in (
        ("/* __AG_USER_ADDON_MASCOT_START__ */", "/* __AG_USER_ADDON_MASCOT_END__ */"),
        ("/* __AG_USER_ADDON_EFFORT_SLIDER_START__ */", "/* __AG_USER_ADDON_EFFORT_SLIDER_END__ */"),
        ("/* __AG_USER_ADDON_INLINE_DIFF_START__ */", "/* __AG_USER_ADDON_INLINE_DIFF_END__ */"),
        ("/* __AG_USER_ADDON_OMNI_VIEWER_START__ */", "/* __AG_USER_ADDON_OMNI_VIEWER_END__ */"),
        ("/* __AG_USER_ADDON_SETTINGS_UI_START__ */", "/* __AG_USER_ADDON_SETTINGS_UI_END__ */"),
    ):
        existing_js = remove_marker_block(existing_js, legacy_start, legacy_end)

    # 桌面像素宠物（upstream_prism）+ 原版推理等级滑块（upstream_effort_slider）
    hop_path = os.path.join(UPSTREAM_PRISM_DIR, "mascot-hop-transition.js")
    rig_path = os.path.join(UPSTREAM_PRISM_DIR, "dual-mascot-rig.js")
    if os.path.isfile(hop_path) and os.path.isfile(rig_path):
        with open(hop_path, "r", encoding="utf-8") as f:
            hop_src = f.read()
        with open(rig_path, "r", encoding="utf-8") as f:
            rig_src = f.read()
        existing_js = upsert_marker_block(
            existing_js,
            "/* __AG_PLUGIN_MASCOT_START__ */",
            "/* __AG_PLUGIN_MASCOT_END__ */",
            build_mascot_plugin_js(hop_src, rig_src),
        )

    effort_path = os.path.join(UPSTREAM_EFFORT_DIR, "client.js")
    if os.path.isfile(effort_path):
        with open(effort_path, "r", encoding="utf-8") as f:
            effort_src = f.read()
        existing_js = upsert_marker_block(
            existing_js,
            "/* __AG_PLUGIN_EFFORT_SLIDER_START__ */",
            "/* __AG_PLUGIN_EFFORT_SLIDER_END__ */",
            build_effort_slider_plugin_js(effort_src),
        )

    atomic_write_text(custom_css_path, existing_css)
    atomic_write_text(custom_js_path, existing_js)
    ensure_rehydrate_hook()

    required_user_files = (cfg_path, override_path, custom_css_path, custom_js_path)
    if all(os.path.exists(p) for p in required_user_files):
        if os.path.isdir(LEGACY_USER_DIR):
            shutil.rmtree(LEGACY_USER_DIR, ignore_errors=True)
        if os.path.isdir(LEGACY_CACHE_DIR):
            shutil.rmtree(LEGACY_CACHE_DIR, ignore_errors=True)
        if os.path.exists(LEGACY_SHA_RECORD_PATH):
            try:
                os.unlink(LEGACY_SHA_RECORD_PATH)
            except OSError:
                pass


def generate_injection_script() -> str:
    dict_path = os.path.join(ASSETS_DIR, "dictionary.json")
    regex_path = os.path.join(ASSETS_DIR, "dynamic_regex.json")
    css_path = os.path.join(ASSETS_DIR, "theme.css")
    tpl_path = os.path.join(ASSETS_DIR, "runtime_template.js")
    backend_path = os.path.join(ASSETS_DIR, "patch_backend.js")

    for p in (dict_path, regex_path, css_path, tpl_path, backend_path):
        if not os.path.exists(p):
            raise FileNotFoundError(f"缺少 {PATCH_DISPLAY} 资产文件: {p}（请先运行 build_assets.py）")

    with open(dict_path, "r", encoding="utf-8") as f:
        v10_dict = json.load(f)
    with open(regex_path, "r", encoding="utf-8") as f:
        v10_regex = json.load(f)
    with open(css_path, "r", encoding="utf-8") as f:
        theme_css = f.read()
    with open(tpl_path, "r", encoding="utf-8") as f:
        runtime_tpl = f.read()

    if "__AG_PATCH_BOOT_PAYLOAD__" not in runtime_tpl:
        raise RuntimeError("runtime_template.js 缺少 __AG_PATCH_BOOT_PAYLOAD__ 占位符")

    boot_payload = {
        "version": PATCH_BUILD_ID,
        "platform": "darwin",
        "enabled": True,
        "preset": "native",
        "darkPreset": "onyx",
        "installedLocale": "zh-CN",
        "cssText": theme_css,
        "customCss": "",
        "themeVars": {},
        "darkThemeVars": {},
        "modules": {
            "i18n": True,
            "metrics": True,
            "tokenAnalytics": True,
            "googleFonts": False,
            "composerWaxSeal": True,
            "contextMenu": True,
            "deadlockHealer": True,
            "coldBootHealer": False,
            "zoomShortcuts": True,
            "cdpAutoRelaunch": False,
            "customCss": True,
            "customJs": True,
            "quotaBar": True,
        },
        "i18nDict": v10_dict,
        "dynamicPatterns": v10_regex,
    }
    payload_json = json.dumps(boot_payload, ensure_ascii=False, separators=(",", ":"))
    compiled = runtime_tpl.replace("__AG_PATCH_BOOT_PAYLOAD__", payload_json, 1)
    return (
        f"// --- Antigravity Chinese Localization & Theme Engine {PATCH_DISPLAY} (Start) ---\n"
        + compiled.strip()
        + f"\n// --- Antigravity Chinese Localization & Theme Engine {PATCH_DISPLAY} (End) ---\n"
    )


def patch_main_backend(extract_dir: str) -> None:
    """将无 CDP 只读 SQLite 主进程模块 dist/patch_backend.js 部署并接入 dist/main.js。"""
    src_backend = os.path.join(ASSETS_DIR, "patch_backend.js")
    dst_backend = os.path.join(extract_dir, "dist", "patch_backend.js")
    shutil.copy2(src_backend, dst_backend)

    main_js_path = os.path.join(extract_dir, "dist", "main.js")
    if not os.path.exists(main_js_path):
        raise FileNotFoundError("未在 app.asar 中找到 dist/main.js")

    with open(main_js_path, "r", encoding="utf-8") as f:
        main_code = f.read()

    anchor = "electron_1.ipcMain.handle('deep-link:get-stored',"
    count = main_code.count(anchor)
    if count != 1:
        raise RuntimeError(f"dist/main.js 锚点匹配次数={count} (期望=1)")

    hook_stmt = "try { require('./patch_backend').initPatchBackend(); } catch (patchErr) { console.error('[Antigravity Patch Backend Init Error]', patchErr); }\n    "
    main_code = main_code.replace(anchor, hook_stmt + anchor, 1)
    with open(main_js_path, "w", encoding="utf-8") as f:
        f.write(main_code)
    print(f"✔ 无 CDP 主进程 IPC 后端已挂载到 dist/main.js（patch_backend.js {os.path.getsize(dst_backend):,} bytes）！")


def patch_native_electron_files(extract_dir: str) -> int:
    """Surgical localization of macOS native tray menu, quit dialog, updater dialog, and menu bar."""
    replacements = {
        os.path.join("dist", "main.js"): [
            ("buttons: ['Cancel', 'Quit'],", "buttons: ['取消', '退出'],"),
            ("title: 'Confirm Quit',", "title: '确认退出',"),
            ("message: 'Are you sure you want to quit?',", "message: '确定要退出 Antigravity 吗？',"),
            ("detail: 'There may be agents or background tasks running.',", "detail: '当前可能仍有智能体或后台任务正在运行。',"),
            ("label: 'No agents running',", "label: '当前无运行中的智能体',"),
            ("label: `Open ${electron_1.app.getName()}`,", "label: `打开 ${electron_1.app.getName()}`,"),
            ("label: 'Quit',", "label: '退出',"),
            ("label: 'New Window',", "label: '新建窗口',"),
            ("title: 'WSL distro not found',", "title: '未找到 WSL 发行版',"),
            ("detail: 'Antigravity opened on Windows instead.',", "detail: 'Antigravity 已改为在 Windows 上打开。',"),
        ],
        os.path.join("dist", "tray.js"): [
            (
                "function formatRunningAgentsLabel(count) {\n    return ((count > 0 ? `${count}` : 'No') +\n        ' agent' +\n        (count === 1 ? '' : 's') +\n        ' running');\n}",
                "function formatRunningAgentsLabel(count) {\n    return count > 0 ? `${count} 个智能体运行中` : '当前无运行中的智能体';\n}",
            ),
            (
                "(count > 0 ? `${count}` : 'No') +\n                    ' agent' +\n                    (count === 1 ? '' : 's') +\n                    ' running';",
                "count > 0 ? `${count} 个智能体运行中` : '当前无运行中的智能体';",
            ),
        ],
        os.path.join("dist", "updater.js"): [
            ('MenuUpdateStep["CheckForUpdates"] = "Check for Updates";', 'MenuUpdateStep["CheckForUpdates"] = "检查更新";'),
            ('MenuUpdateStep["CheckingForUpdates"] = "Checking for Updates...";', 'MenuUpdateStep["CheckingForUpdates"] = "正在检查更新…";'),
            ('MenuUpdateStep["DownloadingUpdate"] = "Downloading Update...";', 'MenuUpdateStep["DownloadingUpdate"] = "正在下载更新…";'),
            ('MenuUpdateStep["RestartToUpdate"] = "Restart to Update";', 'MenuUpdateStep["RestartToUpdate"] = "重启以更新";'),
            ("title: 'Check for Updates',", "title: '检查更新',"),
            ("message: 'No updates available',", "message: '当前已是最新版本',"),
            ("buttons: ['OK'],", "buttons: ['好的'],"),
        ],
        os.path.join("dist", "menu.js"): [
            ("label: 'New Window',", "label: '新建窗口',"),
            ("label: 'Docs',", "label: '帮助文档',"),
            ("return { label: 'Connect to WSL', submenu };", "return { label: '连接到 WSL', submenu };"),
            ("return { label: 'Reopen Locally',", "return { label: '在本地重新打开',"),
        ],
        os.path.join("dist", "ipcHandlers.js"): [
            ("title: 'Open workspace',", "title: '打开工作区',"),
            ("title: 'Open workspaces',", "title: '打开工作区',"),
            ("title: 'Select Download Folder',", "title: '选择下载文件夹',"),
            ("message: 'Folder is on the Windows filesystem',", "message: '文件夹位于 Windows 文件系统中',"),
        ],
        os.path.join("dist", "remote", "remoteManager.js"): [
            ("title: 'Choose an SSH config file',", "title: '选择 SSH 配置文件',"),
            ("title: 'Choose another SSH config file',", "title: '选择其他 SSH 配置文件',"),
            ("title: 'SSH connection failed',", "title: 'SSH 连接失败',"),
            ("title: 'Stop SSH server',", "title: '停止 SSH 服务器',"),
            ("detail: 'Reconnect first, then stop its server.',", "detail: '请先重新连接，再停止其服务器。',"),
            ("title: 'Microphone access',", "title: '麦克风权限',"),
            ("title: 'Shared home directory',", "title: '共享主目录',"),
        ],
        os.path.join("dist", "computer", "desktopTrayController.js"): [
            ("needs_confirmation: 'Needs confirmation',", "needs_confirmation: '需要确认',"),
            ("needs_permission: 'Needs permission',", "needs_permission: '需要权限',"),
            ('in_control: "You\'re in control",', 'in_control: "已由您接管控制",'),
            ("working: 'Working',", "working: '运行中',"),
            ("items.push({ label: 'Review in Hub',", "items.push({ label: '在 Hub 中查看',"),
            ("label: r.status === 'needs_confirmation' ? 'Deny && Stop' : 'Stop',", "label: r.status === 'needs_confirmation' ? '拒绝并停止' : '停止',"),
            ("label: 'Stop all desktop agents',", "label: '停止所有桌面智能体',"),
        ],
        os.path.join("dist", "computer", "computerTray.js"): [
            ("? 'An agent needs your confirmation'", "? '有智能体需要您的确认'"),
            (": 'An agent needs your permission',", ": '有智能体需要您的授权',"),
        ],
        os.path.join("dist", "webviewPopupSecurity.js"): [
            ("label: 'Connection info…',", "label: '连接信息…',"),
            ("title: 'Connection info',", "title: '连接信息',"),
        ],
        os.path.join("dist", "preload.js"): [
            (
                "showContextMenu: (items) => electron_1.ipcRenderer.invoke('window:show-context-menu', items),",
                "showContextMenu: (items) => { try { if (Array.isArray(items) && items.length > 0 && typeof window !== 'undefined' && typeof window.__ag_translate_context_menu_items === 'function') { const nextItems = window.__ag_translate_context_menu_items(items, ''); if (Array.isArray(nextItems)) items = nextItems; } } catch (_agCmErr) {} return electron_1.ipcRenderer.invoke('window:show-context-menu', items); },",
            ),
        ],
    }
    patched_count = 0
    for rel_path, pairs in replacements.items():
        fp = os.path.join(extract_dir, rel_path)
        if not os.path.exists(fp):
            continue
        with open(fp, "r", encoding="utf-8") as f:
            content = f.read()
        changed = False
        for old, new in pairs:
            if old in content:
                content = content.replace(old, new)
                changed = True
                patched_count += 1
        if changed:
            with open(fp, "w", encoding="utf-8") as f:
                f.write(content)
    print(f"✔ 原生 Electron 菜单/托盘/弹窗汉化完成（共替换 {patched_count} 处）！")
    return patched_count


def unpack_asar(asar_file: str, dest_dir: str) -> None:
    if os.path.exists(dest_dir):
        shutil.rmtree(dest_dir)
    os.makedirs(dest_dir, exist_ok=True)
    with open(asar_file, "rb") as f:
        header, base_offset = _read_asar_header(f)

        with open(os.path.join(dest_dir, "__asar_header__.json"), "w", encoding="utf-8") as hf:
            json.dump(header, hf)

        def extract(node, curr_path):
            os.makedirs(curr_path, exist_ok=True)
            for name, info in node.get("files", {}).items():
                target = os.path.join(curr_path, name)
                if "files" in info:
                    extract(info, target)
                elif info.get("unpacked"):
                    pass
                elif "size" in info and "offset" in info:
                    f.seek(base_offset + int(info["offset"]))
                    with open(target, "wb") as out_f:
                        out_f.write(f.read(info["size"]))

        extract(header, dest_dir)


def pack_asar(src_dir: str, out_file: str) -> None:
    with open(os.path.join(src_dir, "__asar_header__.json"), "r", encoding="utf-8") as hf:
        header = json.load(hf)

    patch_backend_disk = os.path.join(src_dir, "dist", "patch_backend.js")
    if os.path.exists(patch_backend_disk):
        dist_files = header.setdefault("files", {}).setdefault("dist", {}).setdefault("files", {})
        if "patch_backend.js" not in dist_files:
            dist_files["patch_backend.js"] = {"size": 0, "offset": "0"}

    files_order = []

    def update_and_collect(node, curr_path):
        for name, info in node.get("files", {}).items():
            file_path = os.path.join(curr_path, name)
            if "files" in info:
                update_and_collect(info, file_path)
            elif info.get("unpacked"):
                pass
            else:
                if os.path.exists(file_path):
                    info["size"] = os.path.getsize(file_path)
                    files_order.append(file_path)

    update_and_collect(header, src_dir)
    current_offset = 0

    def assign_offsets(node):
        nonlocal current_offset
        for _, info in node.get("files", {}).items():
            if "files" in info:
                assign_offsets(info)
            elif not info.get("unpacked"):
                info["offset"] = str(current_offset)
                current_offset += info["size"]

    assign_offsets(header)
    header_json = json.dumps(header, separators=(",", ":")).encode("utf-8")
    header_size = len(header_json)
    aligned_size = (header_size + 3) & ~3
    padding = aligned_size - header_size

    tmp_out = out_file + ".tmp"
    with open(tmp_out, "wb") as f:
        f.write(struct.pack("<IIII", 4, aligned_size + 8, aligned_size + 4, header_size))
        f.write(header_json)
        if padding:
            f.write(b"\x00" * padding)
        for fp in files_order:
            with open(fp, "rb") as in_f:
                shutil.copyfileobj(in_f, f)
    os.replace(tmp_out, out_file)


def resign_app() -> bool:
    print("▶ 正在修复 macOS 安全隔离属性与应用代码签名...")
    subprocess.run(["xattr", "-dr", "com.apple.quarantine", APP_PATH], stderr=subprocess.DEVNULL)
    res = subprocess.run(["codesign", "--force", "--deep", "--sign", "-", APP_PATH], capture_output=True, text=True)
    if res.returncode == 0:
        print("✔ 应用代码签名修复完成！")
        return True
    print(f"⚠ 签名输出: {res.stderr.strip()}")
    return False


def sync_runtime_mirror() -> bool:
    """将补丁器最小运行集原子镜像到 ~/.gemini/antigravity/patch_runtime/，供应用内更新后自动重打。"""
    try:
        if os.path.realpath(WORKSPACE_DIR) == os.path.realpath(RUNTIME_DIR):
            return True
    except OSError:
        pass

    src_patcher = os.path.join(WORKSPACE_DIR, "antigravity_patcher.py")
    src_version = os.path.join(WORKSPACE_DIR, "version.json")
    required_files = [
        (src_patcher, "antigravity_patcher.py", True),
        (src_version, "version.json", False),
    ]
    for fn in RUNTIME_ASSETS:
        required_files.append((os.path.join(ASSETS_DIR, fn), os.path.join("assets", fn), fn.endswith(".py")))
    for fn in RUNTIME_UPSTREAM_GHANG:
        required_files.append((os.path.join(UPSTREAM_GHANG_DIR, fn), os.path.join("upstream_ghang", fn), False))
    for fn in RUNTIME_UPSTREAM_PRISM:
        required_files.append((os.path.join(UPSTREAM_PRISM_DIR, fn), os.path.join("upstream_prism", fn), False))
    for fn in RUNTIME_UPSTREAM_EFFORT:
        required_files.append((os.path.join(UPSTREAM_EFFORT_DIR, fn), os.path.join("upstream_effort_slider", fn), False))
    for fn in RUNTIME_UPSTREAM_NEKO:
        required_files.append((os.path.join(UPSTREAM_NEKO_DIR, fn), os.path.join("upstream_neko", fn), False))

    missing = [src for src, _, _ in required_files if not os.path.isfile(src)]
    if missing:
        print(f"⚠ 跳过同步本地运行镜像（缺失文件）: {missing}")
        return False

    parent_dir = os.path.dirname(RUNTIME_DIR)
    os.makedirs(parent_dir, exist_ok=True)
    tmp_dir = f"{RUNTIME_DIR}.tmp.{os.getpid()}"
    old_dir = f"{RUNTIME_DIR}.old.{os.getpid()}"
    for d in (tmp_dir, old_dir):
        if os.path.exists(d):
            shutil.rmtree(d, ignore_errors=True)

    try:
        os.makedirs(tmp_dir, exist_ok=True)
        for src, rel_dst, executable in required_files:
            dst = os.path.join(tmp_dir, rel_dst)
            os.makedirs(os.path.dirname(dst), exist_ok=True)
            shutil.copy2(src, dst)
            if executable:
                os.chmod(dst, 0o755)

        meta = {
            "version": PATCH_VERSION,
            "display": PATCH_DISPLAY,
            "buildId": PATCH_BUILD_ID,
            "sourceWorkspace": WORKSPACE_DIR,
        }
        with open(os.path.join(tmp_dir, "runtime_meta.json"), "w", encoding="utf-8") as mf:
            json.dump(meta, mf, ensure_ascii=False, indent=2)
            mf.write("\n")

        had_old = os.path.exists(RUNTIME_DIR)
        if had_old:
            os.replace(RUNTIME_DIR, old_dir)
        try:
            os.replace(tmp_dir, RUNTIME_DIR)
        except Exception:
            if had_old and os.path.exists(old_dir) and not os.path.exists(RUNTIME_DIR):
                os.replace(old_dir, RUNTIME_DIR)
            raise
        if had_old and os.path.exists(old_dir):
            shutil.rmtree(old_dir, ignore_errors=True)
        print(f"✔ 本地更新自愈镜像已同步: {RUNTIME_DIR}")
        return True
    except Exception as exc:
        print(f"⚠ 同步本地更新自愈镜像失败: {exc}")
        if os.path.exists(tmp_dir):
            shutil.rmtree(tmp_dir, ignore_errors=True)
        return False


def install(sync_mirror: bool = True) -> bool:
    dict_path = os.path.join(ASSETS_DIR, "dictionary.json")
    regex_path = os.path.join(ASSETS_DIR, "dynamic_regex.json")
    with open(dict_path, "r", encoding="utf-8") as f:
        dict_cnt = len(json.load(f))
    with open(regex_path, "r", encoding="utf-8") as f:
        regex_cnt = len(json.load(f))

    print("==========================================================")
    print(f"   Google Antigravity 2.0 深度融合旗舰版补丁 {PATCH_DISPLAY} (混合模式)")
    print(f"   静态词典: {dict_cnt} 条 | 动态模板: {regex_cnt} 条 | 默认外观: 原版")
    print("==========================================================")

    if not os.path.exists(ASAR_PATH):
        print(f"❌ 找不到 Antigravity 应用资源: {ASAR_PATH}")
        return False

    cur_patched = is_patched_asar(ASAR_PATH)
    need_create_backup = False
    need_refresh_backup = False
    if not os.path.exists(BACKUP_PATH):
        if cur_patched:
            print("❌ 当前 app.asar 已打过补丁且缺少 app.asar.bak，无法确保纯净源码！")
            return False
        source_asar = ASAR_PATH
        need_create_backup = True
    elif not cur_patched:
        print("🔄 检测到 Antigravity 官方已更新 app.asar（不含历史补丁标记），将在构建校验通过后刷新 app.asar.bak ...")
        source_asar = ASAR_PATH
        need_refresh_backup = True
    else:
        if is_patched_asar(BACKUP_PATH):
            print("❌ 警告：检测到 app.asar.bak 本身含有补丁标记，请先恢复官方原版应用！")
            return False
        print("ℹ 检测到官方纯净备份 app.asar.bak，将基于纯净原版执行无残留构建。")
        source_asar = BACKUP_PATH

    ensure_user_dir(install_quota_bar=True)
    ensure_file_preview_plugin()
    injection_content = generate_injection_script()

    with tempfile.TemporaryDirectory(prefix="ag_patch_asar_") as tmp_dir:
        print(f"▶ 正在从官方纯净源码解包 {os.path.basename(source_asar)} ...")
        unpack_asar(source_asar, tmp_dir)
        print("✔ 解包成功！")

        preload_js = os.path.join(tmp_dir, "dist", "preload.js")
        if not os.path.exists(preload_js):
            print("❌ 未在 app.asar 中找到 dist/preload.js")
            return False

        with open(preload_js, "r", encoding="utf-8") as f:
            content = f.read()

        content = content.rstrip() + "\n" + injection_content
        with open(preload_js, "w", encoding="utf-8") as f:
            f.write(content)
        print(f"✔ {PATCH_DISPLAY} 融合引擎已注入 dist/preload.js（总计 {len(content):,} 字节）！")

        patch_main_backend(tmp_dir)
        patch_native_electron_files(tmp_dir)

        staged_asar = os.path.join(tmp_dir, "patched_app.asar")
        print("▶ 正在临时目录中预打包 app.asar ...")
        pack_asar(tmp_dir, staged_asar)
        print("✔ app.asar 预打包完成！")

        if need_create_backup or need_refresh_backup:
            tmp_bak = BACKUP_PATH + ".bak.tmp"
            shutil.copy2(ASAR_PATH, tmp_bak)
            os.replace(tmp_bak, BACKUP_PATH)
            if need_create_backup:
                print("✔ 已备份官方原版 app.asar 到 app.asar.bak！")
            else:
                print("✔ app.asar.bak 已同步刷新为新版官方原版！")

        tmp_new_asar = ASAR_PATH + ".new.tmp"
        shutil.copy2(staged_asar, tmp_new_asar)
        os.replace(tmp_new_asar, ASAR_PATH)
        print("✔ app.asar 原子替换完成！")

    if not resign_app():
        print("❌ 重签名失败，正在回滚官方原版 app.asar ...")
        tmp_rb = ASAR_PATH + ".rollback.tmp"
        shutil.copy2(BACKUP_PATH, tmp_rb)
        os.replace(tmp_rb, ASAR_PATH)
        if need_create_backup and os.path.exists(BACKUP_PATH):
            try:
                os.unlink(BACKUP_PATH)
            except OSError:
                pass
        return False

    try:
        os.makedirs(os.path.dirname(SHA_RECORD_PATH), exist_ok=True)
        with open(SHA_RECORD_PATH, "w", encoding="utf-8") as sf:
            sf.write(sha256_file(ASAR_PATH) + "\n")
    except OSError as exc:
        print(f"ℹ 跳过记录 SHA256 ({exc})")

    if sync_mirror:
        sync_runtime_mirror()

    print(f"\n🎉 Antigravity 深度融合旗舰版补丁 {PATCH_DISPLAY} 安装成功！")
    print("   - 默认外观：官方原版（设置 → 外观界面 可独立搭配字体与热切 [A 原版 / ✳️ / MO / 📖 / 🌙]、跟随系统及 [EN | 中文]）")
    print("   - 无 CDP 增强：实时指标胶囊 + Token 统计 + 主题中文右键菜单 + 独立字体/苹方 + patch_user 定制层 + 常驻配额条")
    print("   - 混合豁免：Turbo / Auto / Open IDE / Google Drive / 模型名与系统目录保持原汁英文，动态时间保留原定制样式 (5m 前)")
    return True


def restore() -> bool:
    print("==========================================================")
    print("   恢复 Google Antigravity 官方纯净原版 (app.asar)")
    print("==========================================================")
    if not os.path.exists(BACKUP_PATH):
        print(f"❌ 未找到官方备份 {BACKUP_PATH}，无法自动还原。")
        return False
    if is_patched_asar(BACKUP_PATH):
        print(f"❌ 备份文件 {BACKUP_PATH} 非纯净原版，中止还原。")
        return False
    tmp_out = ASAR_PATH + ".restore.tmp"
    shutil.copy2(BACKUP_PATH, tmp_out)
    os.replace(tmp_out, ASAR_PATH)
    print(f"✔ 已从 {BACKUP_PATH} 还原官方纯净 app.asar！")
    resign_app()
    return True


def verify() -> bool:
    print("==========================================================")
    print(f"   Antigravity 补丁 {PATCH_DISPLAY} 实机完整性与签名校验 (verify)")
    print("==========================================================")
    ok = True

    if not os.path.exists(BACKUP_PATH):
        print("❌ 1. 缺失官方备份 app.asar.bak")
        return False
    if is_patched_asar(BACKUP_PATH):
        print("❌ 1. app.asar.bak 非纯净原版！")
        return False
    print(f"✔ 1. 官方纯净备份 app.asar.bak 完整 ({os.path.getsize(BACKUP_PATH):,} bytes)")

    if not os.path.exists(JSC_PATH):
        print(f"❌ 2. 找不到 JavaScriptCore: {JSC_PATH}")
        return False

    for fname in ("preload.js", "patch_backend.js", "main.js", "tray.js", "updater.js", "menu.js"):
        code = read_asar_entry(ASAR_PATH, ("dist", fname))
        if code is None:
            print(f"❌ 2. app.asar 中缺失 dist/{fname}")
            ok = False
            continue
        with tempfile.NamedTemporaryFile("w", suffix=".js", delete=False, encoding="utf-8") as tf:
            tf.write(f"new Function({json.dumps(code)}); print('SYNTAX_OK');")
            tmp_js = tf.name
        try:
            res = subprocess.run([JSC_PATH, tmp_js], capture_output=True, text=True)
            if res.returncode != 0 or "SYNTAX_OK" not in res.stdout:
                print(f"❌ 2. dist/{fname} 语法校验失败:\n{res.stdout}\n{res.stderr}")
                ok = False
            else:
                print(f"✔ 2. SYNTAX_OK: dist/{fname} ({len(code):,} bytes)")
        finally:
            os.unlink(tmp_js)

        if fname == "main.js":
            if "require('./patch_backend').initPatchBackend()" not in code:
                print("❌ 3. dist/main.js 未包含 patch_backend 初始化钩子")
                ok = False
            else:
                print("✔ 3. dist/main.js 无 CDP IPC 后端初始化钩子: PASS")

        if fname == "tray.js":
            if "个智能体运行中" not in code:
                print("❌ 3c. dist/tray.js 托盘状态文本未汉化")
                ok = False
            else:
                print("✔ 3c. dist/tray.js 托盘状态文本汉化校验: PASS")

        if fname == "updater.js":
            if 'MenuUpdateStep["CheckForUpdates"] = "检查更新"' not in code:
                print("❌ 3d. dist/updater.js 菜单栏更新项未汉化")
                ok = False
            else:
                print("✔ 3d. dist/updater.js 菜单栏更新项汉化校验: PASS")

        if fname == "patch_backend.js":
            pb_markers = [
                "setupAdhocMacUpdaterBridge",
                "OFFICIAL_GOOGLE_CODESIGN_REQ",
                "EQHXZ8M8AV",
                "buildMacPostQuitUpdateScript",
                "autoInstallOnAppQuit",
                "v10:next-prompt:predict",
                "predictNextPromptLocal",
                "v10:rehydrate:toggle",
                "setRehydrateHookEnabled",
                "resolveAutoRepatchScriptPath",
                "readAutoRepatchEnabled",
                "v10:inline-diff:read",
                "v10:omni:rpc",
                "AgOmniPreviewServer",
            ]
            missing_pb = [m for m in pb_markers if m not in code]
            if missing_pb:
                print(f"❌ 3b. dist/patch_backend.js 缺少关键标记: {missing_pb}")
                ok = False
            else:
                print("✔ 3b. dist/patch_backend.js 更新桥接 / 预测与防失忆 IPC 标记: PASS")

        if fname == "preload.js":
            required_markers = [
                "__antigravity_zh_installed",
                "__antigravity_zh_patch_version",
                PATCH_BUILD_ID,
                "v10:metrics:subscribe",
                "v10:token-analytics:query",
                "v10:open-in-editor",
                "v10:user-config:read-sync",
                "ag-custom-context-menu",
                "ag-token-analytics-panel",
                "ensureMetricsPill",
                "ag-user-plugin-widgets",
                "[data-ag-quota-ui]",
                "#ag-titlebar-quota-pill",
                "__AG_QUOTA_BAR_GUARD_START__",
                "ag-v10-font-override",
                "[data-ag-font-ui]",
                "V10_FONT_CATALOG",
                "isExemptSubtree",
                "V9_DIGIT_REGEXES",
                "storage:update-items",
                "EXEMPT_LOWER_SET",
                "taEstimateFactCost",
                "ag-ta-cost-bar",
                "v10:next-prompt:predict",
                "ag-np-ghost",
                "v10:rehydrate:toggle",
                "ag-patch-next-prompt",
                "ag-patch-addons-v1",
                "__agNativeInlineDiff",
                "__agNativeOmni",
                "__agOpenMascotModal",
                "__ag_translate_context_menu_items(items",
            ]
            for rm in required_markers:
                if rm not in code:
                    print(f"❌ 3. preload.js 缺失关键标记: {rm}")
                    ok = False

            forbidden_leaks = [
                '"Turbo":',
                '"Auto":',
                '"Open IDE":',
                '"Google Drive":',
                "极速免审核",
                "急速免审核",
            ]
            leaked = [b for b in forbidden_leaks if b in code]
            if leaked:
                print(f"❌ 3. preload.js 检测到豁免/机翻词泄漏: {leaked}")
                ok = False
            else:
                print(f"✔ 3. preload.js {PATCH_DISPLAY} 全量标记与混合模式豁免防泄漏校验: PASS")

    # 校验 patch_user 个人定制层与配额条 + 可选扩展字体检测
    user_ok = True
    for uf in ("config.json", "i18n.override.json", "custom.css", "custom.js"):
        upath = os.path.join(USER_DIR, uf)
        if not os.path.exists(upath):
            print(f"❌ 4. 缺失个人定制文件: {upath}")
            user_ok = False
            ok = False
            continue
        if uf.endswith(".json"):
            try:
                with open(upath, "r", encoding="utf-8") as f:
                    json.load(f)
            except Exception as exc:
                print(f"❌ 4. {upath} JSON 解析失败: {exc}")
                user_ok = False
                ok = False
        elif uf == "custom.css":
            with open(upath, "r", encoding="utf-8") as f:
                ccss = f.read()
            if (
                "__AG_PLUGIN_QUOTA_BAR_START__" not in ccss
                or "__AG_QUOTA_BAR_GUARD_START__" not in ccss
                or "#ag-titlebar-quota-pill" not in ccss
            ):
                print("❌ 4. custom.css 缺少配额条样式或防退化护盾区块")
                user_ok = False
                ok = False
        elif uf == "custom.js":
            with open(upath, "r", encoding="utf-8") as f:
                cjs = f.read()
            if "__AG_PLUGIN_QUOTA_BAR_START__" not in cjs or "__AG_PLUGIN_REMOTE_METRICS_START__" not in cjs:
                print("❌ 4. custom.js 缺少配额条 / 远程指标插件区块")
                user_ok = False
                ok = False
            if "__AG_PLUGIN_MASCOT_START__" not in cjs or "__AG_PLUGIN_EFFORT_SLIDER_START__" not in cjs:
                print("❌ 4. custom.js 缺少桌面宠物 / 推理等级滑块插件区块")
                user_ok = False
                ok = False
            if "track.setAttribute('fill', 'none')" not in cjs or "arc.setAttribute('fill', 'none')" not in cjs:
                print("❌ 4. custom.js 缺少 SVG fill=\"none\" 显式属性加固")
                user_ok = False
                ok = False
            with tempfile.NamedTemporaryFile("w", suffix=".js", delete=False, encoding="utf-8") as tf:
                tf.write(f"new Function('ctx', 'boot', {json.dumps(cjs)}); print('CJS_OK');")
                tmp_cjs = tf.name
            try:
                res = subprocess.run([JSC_PATH, tmp_cjs], capture_output=True, text=True)
                if res.returncode != 0 or "CJS_OK" not in res.stdout:
                    print(f"❌ 4. patch_user/custom.js JSC 语法校验失败:\n{res.stderr}")
                    user_ok = False
                    ok = False
            finally:
                os.unlink(tmp_cjs)

    if user_ok:
        print("✔ 4. patch_user 个人定制层与配额条插件校验 (JSON / CSS 护盾 / JS 语法): PASS")

    font_files = os.listdir(FONTS_DIR) if os.path.isdir(FONTS_DIR) else []
    sarasa_cnt = sum(1 for fn in font_files if fn.startswith("Sarasa") and fn.lower().endswith(".ttf"))
    has_anthropic = (
        "AnthropicSerif-Regular.ttf" in font_files
        and "AnthropicSerif-Bold.ttf" in font_files
        and "AnthropicMono-Regular.ttf" in font_files
    )
    if has_anthropic and sarasa_cnt >= 10:
        print(f"✔ 4b. 可选扩展字体已就绪 (Anthropic Serif/Mono + Sarasa TTF x{sarasa_cnt})")
    else:
        ant_state = "已安装" if has_anthropic else "未安装"
        print(
            f"ℹ 4b. 可选扩展字体未全部安装 (Anthropic={ant_state}, Sarasa TTF x{sarasa_cnt})"
            " — 系统自带苹方 (PingFang SC) 与原版字体可直接使用，不影响补丁运行"
        )

    dst_rehydrate = os.path.join(USER_DIR, "rehydrate_after_compact.py")
    hook_ok = True
    if not os.path.isfile(dst_rehydrate):
        print(f"❌ 4c. 缺少压缩后防失忆 Hook 脚本: {dst_rehydrate}")
        hook_ok = False
    else:
        with tempfile.TemporaryDirectory() as tmp_pyc_dir:
            py_res = subprocess.run(
                [
                    "/usr/bin/python3",
                    "-B",
                    "-c",
                    "import py_compile, sys; py_compile.compile(sys.argv[1], cfile=sys.argv[2], doraise=True)",
                    dst_rehydrate,
                    os.path.join(tmp_pyc_dir, "rehydrate.pyc"),
                ],
                capture_output=True,
                text=True,
            )
            if py_res.returncode != 0:
                print(f"❌ 4c. rehydrate_after_compact.py 语法校验失败:\n{py_res.stderr}")
                hook_ok = False
    if not os.path.isfile(HOOKS_CONFIG_PATH):
        print(f"❌ 4c. 缺少 {HOOKS_CONFIG_PATH}")
        hook_ok = False
    else:
        try:
            with open(HOOKS_CONFIG_PATH, "r", encoding="utf-8") as f:
                h_cfg = json.load(f)
            if not isinstance(h_cfg, dict) or REHYDRATE_HOOK_KEY not in h_cfg:
                print(f"❌ 4c. {HOOKS_CONFIG_PATH} 未注册 {REHYDRATE_HOOK_KEY}")
                hook_ok = False
        except Exception as e:
            print(f"❌ 4c. {HOOKS_CONFIG_PATH} JSON 读取失败: {e}")
            hook_ok = False
    if hook_ok:
        print("✔ 4c. 压缩后防失忆 Hook 脚本 (Python 3.9 语法) 与 hooks.json 注册: PASS")
    else:
        ok = False

    mirror_ok = True
    mirror_required = [
        os.path.join(RUNTIME_DIR, "antigravity_patcher.py"),
        os.path.join(RUNTIME_DIR, "version.json"),
    ]
    mirror_required.extend(os.path.join(RUNTIME_DIR, "assets", fn) for fn in RUNTIME_ASSETS)
    mirror_required.extend(os.path.join(RUNTIME_DIR, "upstream_ghang", fn) for fn in RUNTIME_UPSTREAM_GHANG)
    mirror_required.extend(os.path.join(RUNTIME_DIR, "upstream_prism", fn) for fn in RUNTIME_UPSTREAM_PRISM)
    mirror_required.extend(os.path.join(RUNTIME_DIR, "upstream_effort_slider", fn) for fn in RUNTIME_UPSTREAM_EFFORT)
    mirror_required.extend(os.path.join(RUNTIME_DIR, "upstream_neko", fn) for fn in RUNTIME_UPSTREAM_NEKO)
    missing_mirror = [p for p in mirror_required if not os.path.isfile(p)]
    if missing_mirror:
        print(f"❌ 4d. 本地更新自愈镜像缺失文件: {missing_mirror}")
        mirror_ok = False
    else:
        try:
            with open(os.path.join(RUNTIME_DIR, "version.json"), "r", encoding="utf-8") as vf:
                mv = json.load(vf)
            if mv.get("buildId") != PATCH_BUILD_ID:
                print(f"❌ 4d. 本地更新自愈镜像 buildId 不匹配: {mv.get('buildId')} (期望 {PATCH_BUILD_ID})")
                mirror_ok = False
        except Exception as exc:
            print(f"❌ 4d. 本地更新自愈镜像 version.json 解析失败: {exc}")
            mirror_ok = False
    if mirror_ok:
        print(f"✔ 4d. 本地更新自愈镜像 ({RUNTIME_DIR}, {PATCH_BUILD_ID}): PASS")
    else:
        ok = False

    cs_res = subprocess.run(["codesign", "-v", APP_PATH], capture_output=True, text=True)
    if cs_res.returncode == 0:
        print("✔ 5. macOS codesign -v 验证: PASS")
    else:
        print(f"❌ 5. macOS codesign -v 验证失败: {cs_res.stderr.strip()}")
        ok = False

    if os.path.exists(IDE_ARGV_PATH):
        with open(IDE_ARGV_PATH, "r", encoding="utf-8") as f:
            ide_cfg = f.read()
        has_zh = '"locale": "zh-cn"' in ide_cfg
        print(f"{'✔' if has_zh else '⚠'} 6. Antigravity IDE locale zh-cn 保持生效: {has_zh}")
    else:
        print("ℹ 6. 未检测到 ~/.antigravity-ide/argv.json")

    return ok


def status() -> None:
    print("==========================================================")
    print(f"   Antigravity 补丁状态检查 (当前工作区版本 {PATCH_DISPLAY})")
    print("==========================================================")
    print(f"应用路径        : {APP_PATH}")
    print(f"app.asar 存在   : {os.path.exists(ASAR_PATH)}")
    print(f"app.asar.bak    : {os.path.exists(BACKUP_PATH)}")
    preload_code = read_asar_entry(ASAR_PATH, ("dist", "preload.js")) or ""
    ver_match = re.search(r'"version":"([^"]+)"', preload_code)
    installed_ver = ver_match.group(1) if ver_match else ""
    if "__antigravity_zh_installed" in preload_code:
        print(f"当前补丁状态    : 已安装 Antigravity 中文增强补丁 {PATCH_DISPLAY if PATCH_BUILD_ID == installed_ver else ''} ({installed_ver or 'unknown'})".strip())
    elif "__antigravity_zh_v10_installed" in preload_code:
        print(f"当前补丁状态    : 已安装旧版补丁 ({installed_ver or 'v1.1/v1.0'})（可运行 install 升级至 {PATCH_DISPLAY}）")
    elif "__antigravity_zh_v9_installed" in preload_code:
        print(f"当前补丁状态    : 已安装旧版 V9/v0.9 补丁（可运行 install 升级至 {PATCH_DISPLAY}）")
    else:
        print("当前补丁状态    : 官方原版（未安装汉化补丁）")
    cs_res = subprocess.run(["codesign", "-v", APP_PATH], capture_output=True, text=True)
    print(f"codesign 状态   : {'PASS' if cs_res.returncode == 0 else 'FAIL'}")


def main():
    parser = argparse.ArgumentParser(description=f"Antigravity 2.0 深度融合汉化与换肤补丁管理工具 ({PATCH_DISPLAY})")
    parser.add_argument(
        "action",
        nargs="?",
        default="install",
        choices=["install", "restore", "verify", "status"],
        help="执行动作：install（默认）/ restore / verify / status",
    )
    parser.add_argument(
        "--app-path",
        default=APP_PATH,
        help=f"指定目标 .app 路径（默认：{APP_PATH}）",
    )
    parser.add_argument(
        "--no-sync-mirror",
        action="store_true",
        help="跳过同步 ~/.gemini/antigravity/patch_runtime/ 本地运行镜像",
    )
    args = parser.parse_args()
    if args.app_path:
        set_app_path(args.app_path)

    if args.action == "install":
        sys.exit(0 if install(sync_mirror=not args.no_sync_mirror) else 1)
    elif args.action == "restore":
        sys.exit(0 if restore() else 1)
    elif args.action == "verify":
        sys.exit(0 if verify() else 1)
    elif args.action == "status":
        status()
        sys.exit(0)


if __name__ == "__main__":
    main()
