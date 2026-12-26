#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Google Antigravity 2.0 桌面端 深度融合主题美化与功能增强补丁 (antigravity_patcher.py)
================================================================================
零 Node.js、零后台守护进程、默认保持官方原版外观、完整适配官方多语言（含繁体中文）：
- 6 套精选配色预设（默认「原版配色」，可选「Absolutely！」「莫兰迪色」「白夜星云」「暖纸深色」「深色」「深空星渊」）
  与「跟随系统」开关
- 独立字体搭配面板：解耦主题配色，支持原生苹果苹方、配套字体与本机字体目录扫描
- 零 CDP 主进程后端：实时指标胶囊、上下文圆环弹窗增强、常驻配额条、Token 统计、内联 Diff 与 Omni 侧边栏预览
- 增强生态：桌面像素宠物、Gemini 猫娘看板娘、四季氛围特效、冷启动粒子开屏、推理等级滑块与压缩后防失忆 Hook
- 死锁与快捷键修复：修复 TanStack Router 设置弹窗假死及防双倍缩放保护
- 智能官方更新识别：自动探测官方升级并刷新 app.asar.bak，避免旧备份覆盖新版本
- 本地可选扩展：~/.gemini/antigravity/patch_user/ 支持 custom.css / custom.js / early_custom.js 热加载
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
SRC_PLUGINS_DIR = os.path.join(WORKSPACE_DIR, "src", "plugins")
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
    "theme.css",
    "runtime_template.js",
    "patch_backend.js",
    "rehydrate_after_compact.py",
)
RUNTIME_SRC_PLUGINS = ("quota_bar_guard.css", "mascot_prefix.js", "mascot_suffix.js", "effort_slider_suffix.js")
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

def _read_plugin_asset(filename: str) -> str:
    with open(os.path.join(SRC_PLUGINS_DIR, filename), "r", encoding="utf-8") as f:
        return f.read()


QUOTA_BAR_GUARD_BODY = _read_plugin_asset("quota_bar_guard.css")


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
    prefix = _read_plugin_asset("mascot_prefix.js")
    suffix = _read_plugin_asset("mascot_suffix.js")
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
    # 仅在聊天底栏已挂载推理滑块面板 (.ces-ag-panel-enhanced) 时隐藏冗余的右侧档位子菜单；
    # 避免误伤「设置 → 模型 → Orchestrator 模型 / 执行器模型」下拉菜单的二级思考档位子窗口！
    tuned = tuned.replace(
        "    \"[role='menu']:has([data-testid='model-selector-effort-option']):not(:has([data-testid='model-selector-panel'])),\",\n"
        "    \"div[role='presentation']:has(> [role='menu'] [data-testid='model-selector-effort-option']):not(:has([data-testid='model-selector-panel'])),\",\n"
        "    \"[role='menu']:has([data-testid='orchestrator-picker-effort']):not(:has([data-testid='model-selector-panel'])):not(:has([data-testid='orchestrator-picker-row'])),\",\n"
        "    \"div[role='presentation']:has(> [role='menu'] [data-testid='orchestrator-picker-effort']):not(:has([data-testid='model-selector-panel'])):not(:has([data-testid='orchestrator-picker-row'])) {\",",
        "    \"body:has(.ces-ag-panel-enhanced) [role='menu']:has([data-testid='model-selector-effort-option']):not(:has([data-testid='model-selector-panel'])),\",\n"
        "    \"body:has(.ces-ag-panel-enhanced) div[role='presentation']:has(> [role='menu'] [data-testid='model-selector-effort-option']):not(:has([data-testid='model-selector-panel'])),\",\n"
        "    \"body:has(.ces-ag-panel-enhanced) [role='menu']:has([data-testid='orchestrator-picker-effort']):not(:has([data-testid='model-selector-panel'])):not(:has([data-testid='orchestrator-picker-row'])),\",\n"
        "    \"body:has(.ces-ag-panel-enhanced) div[role='presentation']:has(> [role='menu'] [data-testid='orchestrator-picker-effort']):not(:has([data-testid='model-selector-panel'])):not(:has([data-testid='orchestrator-picker-row'])) {\",",
    )
    tuned = tuned.replace(
        "  function findOrchestratorSubmenu(doc) {\n"
        "    var d = doc || (typeof document !== \"undefined\" ? document : null);\n"
        "    if (!d || typeof d.querySelector !== \"function\") return null;\n"
        "    var row = d.querySelector('[data-testid=\"orchestrator-picker-row\"]');",
        "  function findOrchestratorSubmenu(doc) {\n"
        "    var d = doc || (typeof document !== \"undefined\" ? document : null);\n"
        "    if (!d || typeof d.querySelector !== \"function\") return null;\n"
        "    if (!findAntigravityPanel(d)) return null;\n"
        "    var row = d.querySelector('[data-testid=\"orchestrator-picker-row\"]');",
    )
    tuned = tuned.replace(
        "      if (\n"
        "        w &&\n"
        "        w.location &&\n"
        "        (w.location.protocol === \"http:\" || w.location.protocol === \"https:\") &&",
        "      if (\n"
        "        w &&\n"
        "        w.__agCodexSliderAllowIdeProxy === true &&\n"
        "        w.location &&\n"
        "        (w.location.protocol === \"http:\" || w.location.protocol === \"https:\") &&",
    )
    # 优先通过官方稳定 data-testid="model-selector-view-usage" 拦截划过展开，再以收窄的多语言精确文案兜底（300ms 防误触）
    tuned = tuned.replace(
        "      function findViewUsageTrigger(target) {\n"
        "        if (!target || typeof target.closest !== \"function\") return null;\n"
        "        var item = target.closest('[role=\"menuitem\"], .agy-overlay-item, button');\n"
        "        if (!item) {\n"
        "          var div = target.closest('div');\n"
        "          if (div && div !== panel && panel.contains(div)) {\n"
        "            var text = (div.textContent || \"\").trim();\n"
        "            if ((text.startsWith(\"View Usage\") || text === \"Usage\") && !text.includes(\"Claude\") && !text.includes(\"Gemini\") && !text.includes(\"GPT\")) {\n"
        "              item = div;\n"
        "            }\n"
        "          }\n"
        "        }\n"
        "        if (!item || !panel.contains(item) || item === panel) return null;\n"
        "        var itemText = (item.textContent || \"\").trim();\n"
        "        if (itemText.includes(\"View Usage\") || itemText.includes(\"Usage\")) {\n"
        "          return item;\n"
        "        }\n"
        "        return null;\n"
        "      }",
        "      function findViewUsageTrigger(target) {\n"
        "        if (!target || typeof target.closest !== \"function\") return null;\n"
        "        var byTestId = target.closest('[data-testid=\"model-selector-view-usage\"]');\n"
        "        if (byTestId && panel.contains(byTestId)) return byTestId;\n"
        "        var usageExactRe = /^(?:view\\s+usage|usage|檢視用量|查看用量|用量|使用量を表示|사용량\\s*보기)$/i;\n"
        "        var item = target.closest('[role=\"menuitem\"], .agy-overlay-item, button');\n"
        "        if (!item) {\n"
        "          var div = target.closest('div');\n"
        "          if (div && div !== panel && panel.contains(div)) {\n"
        "            var text = (div.textContent || \"\").trim();\n"
        "            if (usageExactRe.test(text) && !text.includes(\"Claude\") && !text.includes(\"Gemini\") && !text.includes(\"GPT\")) {\n"
        "              item = div;\n"
        "            }\n"
        "          }\n"
        "        }\n"
        "        if (!item || !panel.contains(item) || item === panel) return null;\n"
        "        if (item.getAttribute && item.getAttribute('data-testid') === 'model-selector-view-usage') return item;\n"
        "        var itemText = (item.textContent || \"\").trim();\n"
        "        if (usageExactRe.test(itemText)) {\n"
        "          return item;\n"
        "        }\n"
        "        return null;\n"
        "      }",
    )
    # 兼容官方繁中 / 简中 / 日语 / 韩语思考档位标签反解析，并在公开版非英文 UI 下保留本地化显示而非强改英文
    def _must_rep(src: str, old: str, new: str, label: str) -> str:
        cnt = src.count(old)
        if cnt != 1:
            raise RuntimeError(f"[build_effort_slider_plugin_js] 锚点 '{label}' 匹配次数={cnt} (期望=1)")
        return src.replace(old, new, 1)

    tuned = _must_rep(
        tuned,
        "  var AG_MODEL_LABEL_RE = /^(.*?)\\s*\\((off|low|medium|high|xhigh|extra\\s+high|extra|max)(?:\\s+thinking)?\\)\\s*$/i;\n"
        "  var AG_DISPLAY_EFFORT_RE = /^(.*?)\\s+(off|low|medium|high|xhigh|extra\\s+high|extra|max)$/i;",
        "  var AG_MODEL_LABEL_RE = /^(.*?)\\s*\\((off|low|medium|high|xhigh|extra\\s+high|extra|max|無|无|低|中|高|特高|極高|极高|最高|最大|なし|超高|없음|낮음|보통|높음|매우\\s*높음|최대)(?:\\s+thinking)?\\)\\s*$/i;\n"
        "  var AG_DISPLAY_EFFORT_RE = /^(.*?)\\s+(off|low|medium|high|xhigh|extra\\s+high|extra|max|無|无|低|中|高|特高|極高|极高|最高|最大|なし|超高|없음|낮음|보통|높음|매우\\s*높음|최대)$/i;",
        "model-label-regex-i18n",
    )
    tuned = _must_rep(
        tuned,
        "    if (key === \"extra\" || key === \"extra high\" || key === \"extra-high\" || key === \"extra_high\") {\n"
        "      return \"xhigh\";\n"
        "    }",
        "    if (key === \"extra\" || key === \"extra high\" || key === \"extra-high\" || key === \"extra_high\" || key === \"特高\" || key === \"極高\" || key === \"极高\" || key === \"超高\" || key === \"매우 높음\") {\n"
        "      return \"xhigh\";\n"
        "    }\n"
        "    if (key === \"無\" || key === \"无\" || key === \"なし\" || key === \"없음\") return \"off\";\n"
        "    if (key === \"低\" || key === \"낮음\") return \"low\";\n"
        "    if (key === \"中\" || key === \"보통\") return \"medium\";\n"
        "    if (key === \"高\" || key === \"높음\") return \"high\";\n"
        "    if (key === \"最高\" || key === \"最大\" || key === \"최대\") return \"max\";",
        "normalize-effort-key-i18n",
    )
    # 注入统一的语种感知档位显示解析器（覆盖普通模型与 Orchestrator 全部 5 处渲染点）
    locale_helper_js = """
  var AG_LOCAL_EFFORT_MAPS = {
    "zh-TW": { off: "無", low: "低", medium: "中", high: "高", xhigh: "特高", max: "最高" },
    "zh-CN": { off: "无", low: "低", medium: "中", high: "高", xhigh: "极高", max: "最大" },
    "ja":    { off: "なし", low: "低", medium: "中", high: "高", xhigh: "超高", max: "最大" },
    "ko":    { off: "없음", low: "낮음", medium: "보통", high: "높음", xhigh: "매우 높음", max: "최대" }
  };
  function detectHostEffortLocale(curText, docObj) {
    var cur = String(curText || "").trim();
    if (/^[\\uAC00-\\uD7AF\\s]+$/.test(cur)) return "ko";
    if (/^(?:なし|超高)$/.test(cur)) {
      if (typeof window !== "undefined") window.__agCodexSliderLastCjkLocale = "ja";
      return "ja";
    }
    if (/^(?:無|特高|極高|最高)$/.test(cur)) {
      if (typeof window !== "undefined") window.__agCodexSliderLastCjkLocale = "zh-TW";
      return "zh-TW";
    }
    if (/^(?:无|极高)$/.test(cur)) {
      if (typeof window !== "undefined") window.__agCodexSliderLastCjkLocale = "zh-CN";
      return "zh-CN";
    }
    var rawLoc = "";
    try {
      if (typeof chrome !== "undefined" && chrome.i18n && typeof chrome.i18n.getUILanguage === "function") {
        rawLoc = String(chrome.i18n.getUILanguage() || "");
      }
    } catch (e) {}
    if (!rawLoc) {
      try {
        var dEl = (docObj && docObj.documentElement) || (typeof document !== "undefined" ? document.documentElement : null);
        rawLoc = String((dEl && dEl.getAttribute && dEl.getAttribute("lang")) || "");
      } catch (e) {}
    }
    if (!rawLoc) {
      try {
        if (typeof localStorage !== "undefined") {
          rawLoc = String(localStorage.getItem("jetski.language") || localStorage.getItem("locale") || "");
        }
      } catch (e) {}
    }
    var norm = rawLoc.trim().toLowerCase().replace(/_/g, "-");
    if (norm === "ja" || norm.indexOf("ja-") === 0) return "ja";
    if (/^(?:zh-tw|zh-hk|zh-mo|zh-hant)/.test(norm)) return "zh-TW";
    if (norm === "zh" || norm.indexOf("zh-") === 0) return "zh-CN";
    if (norm === "ko" || norm.indexOf("ko-") === 0) return "ko";
    if (typeof window !== "undefined" && window.__agCodexSliderLastCjkLocale) {
      return window.__agCodexSliderLastCjkLocale;
    }
    return "en";
  }
  function resolveEffortDisplayForDom(effortKey, fallbackEnLabel, currentDomText, docObj) {
    if (typeof window !== "undefined" && window.__agCodexSliderForceEnglishLabels === true) {
      return fallbackEnLabel;
    }
    var cur = String(currentDomText || "").trim();
    if (!cur || !/[^\\x00-\\x7F]/.test(cur)) return fallbackEnLabel;
    var loc = detectHostEffortLocale(cur, docObj);
    var map = AG_LOCAL_EFFORT_MAPS[loc];
    var ek = normalizeEffortKey(effortKey || fallbackEnLabel);
    if (map && map[ek]) return map[ek];
    return fallbackEnLabel;
  }
"""
    tuned = _must_rep(
        tuned,
        "  function parseModelLabel(label) {",
        locale_helper_js + "\n  function parseModelLabel(label) {",
        "inject-effort-locale-helper",
    )
    # 1) Trigger button - Orchestrator (保留非英文「協調器」标签，并同步本地化档位)
    tuned = _must_rep(
        tuned,
        "            if (profile.isOrchestrator && profile.baseName) {\n"
        "              var orchFirstNode = outerSpan.firstChild;\n"
        "              if (orchFirstNode && orchFirstNode.nodeType === 3 && orchFirstNode.nodeValue !== \"Orchestrator\") {\n"
        "                orchFirstNode.nodeValue = \"Orchestrator\";\n"
        "              }\n"
        "              if (effortSpan) {\n"
        "                var trigOrchColor = profile.locked\n"
        "                  ? \"\"\n"
        "                  : valueColorFor(profile.currentLabel, idx, count, isMax, false, profile.isClaude) || \"\";\n"
        "                renderSplitEffortSpan(\n"
        "                  effortSpan,\n"
        "                  \" \" + profile.baseName + \" \",\n"
        "                  profile.currentLabel,\n"
        "                  trigOrchColor,\n"
        "                  \"trigger-orch-name\",\n"
        "                  \"trigger-orch-effort\"\n"
        "                );\n"
        "              }",
        "            if (profile.isOrchestrator && profile.baseName) {\n"
        "              var orchFirstNode = outerSpan.firstChild;\n"
        "              if (orchFirstNode && orchFirstNode.nodeType === 3 && orchFirstNode.nodeValue !== \"Orchestrator\") {\n"
        "                var curOrchHead = String(orchFirstNode.nodeValue || \"\").trim();\n"
        "                var keepLocalOrchHead = curOrchHead && /[^\\x00-\\x7F]/.test(curOrchHead) && !(typeof window !== \"undefined\" && window.__agCodexSliderForceEnglishLabels === true);\n"
        "                if (!keepLocalOrchHead) orchFirstNode.nodeValue = \"Orchestrator\";\n"
        "              }\n"
        "              if (effortSpan) {\n"
        "                var existingOrchEffEl = effortSpan.querySelector ? effortSpan.querySelector('[data-ces-part=\"trigger-orch-effort\"]') : null;\n"
        "                var curTrigOrchEffTxt = String((existingOrchEffEl ? existingOrchEffEl.textContent : effortSpan.textContent) || \"\").trim();\n"
        "                if (curTrigOrchEffTxt.indexOf(profile.baseName) === 0) curTrigOrchEffTxt = curTrigOrchEffTxt.slice(profile.baseName.length).trim();\n"
        "                var trigOrchLabel = resolveEffortDisplayForDom(profile.currentEffort, profile.currentLabel, curTrigOrchEffTxt, doc);\n"
        "                var trigOrchColor = profile.locked\n"
        "                  ? \"\"\n"
        "                  : valueColorFor(profile.currentLabel, idx, count, isMax, false, profile.isClaude) || \"\";\n"
        "                renderSplitEffortSpan(\n"
        "                  effortSpan,\n"
        "                  \" \" + profile.baseName + \" \",\n"
        "                  trigOrchLabel,\n"
        "                  trigOrchColor,\n"
        "                  \"trigger-orch-name\",\n"
        "                  \"trigger-orch-effort\"\n"
        "                );\n"
        "              }",
        "orch-trigger-localized",
    )
    # 2) Trigger button - normal model
    tuned = _must_rep(
        tuned,
        "                } else if (effortSpan.textContent !== nextEffortText) {\n"
        "                  effortSpan.textContent = nextEffortText;\n"
        "                }",
        "                } else {\n"
        "                  var wantTrigTxt = \" \" + resolveEffortDisplayForDom(profile.currentEffort, profile.currentLabel, effortSpan.textContent, doc);\n"
        "                  if (effortSpan.textContent !== wantTrigTxt) effortSpan.textContent = wantTrigTxt;\n"
        "                }",
        "normal-trigger-localized",
    )
    # 3) Main menu - Orchestrator row
    tuned = _must_rep(
        tuned,
        "          renderSplitEffortSpan(\n"
        "            orchModelSpan,\n"
        "            orchRowProf.baseName + \" \",\n"
        "            orchRowProf.currentLabel,\n"
        "            orchRowColor,\n"
        "            \"orch-model-name\",\n"
        "            \"orch-effort\"\n"
        "          );",
        "          var existingOrchRowEffEl = orchModelSpan.querySelector ? orchModelSpan.querySelector('[data-ces-part=\"orch-effort\"]') : null;\n"
        "          var curOrchRowEffTxt = String((existingOrchRowEffEl ? existingOrchRowEffEl.textContent : orchModelSpan.textContent) || \"\").trim();\n"
        "          if (curOrchRowEffTxt.indexOf(orchRowProf.baseName) === 0) curOrchRowEffTxt = curOrchRowEffTxt.slice(orchRowProf.baseName.length).trim();\n"
        "          var orchRowDispLabel = resolveEffortDisplayForDom(orchRowProf.currentEffort, orchRowProf.currentLabel, curOrchRowEffTxt, doc);\n"
        "          renderSplitEffortSpan(\n"
        "            orchModelSpan,\n"
        "            orchRowProf.baseName + \" \",\n"
        "            orchRowDispLabel,\n"
        "            orchRowColor,\n"
        "            \"orch-model-name\",\n"
        "            \"orch-effort\"\n"
        "          );",
        "orch-row-localized",
    )
    # 4) Main menu - normal model row
    tuned = _must_rep(
        tuned,
        "          if (sib.textContent !== displayEffort) {\n"
        "            sib.textContent = displayEffort;\n"
        "          }",
        "          var wantRowTxt = resolveEffortDisplayForDom(isSelectedModel ? profile.currentEffort : rowProf.currentEffort, displayEffort, sib.textContent, doc);\n"
        "          if (sib.textContent !== wantRowTxt) {\n"
        "            sib.textContent = wantRowTxt;\n"
        "          }",
        "normal-row-localized",
    )
    # 5) Orchestrator submenu - planner row
    tuned = _must_rep(
        tuned,
        "            if (effSpan.textContent !== dispLabel) {\n"
        "              effSpan.textContent = dispLabel;\n"
        "            }",
        "            var wantSubRowTxt = resolveEffortDisplayForDom(isRowSelected ? profile.currentEffort : rowProf.currentEffort, dispLabel, effSpan.textContent, doc);\n"
        "            if (effSpan.textContent !== wantSubRowTxt) {\n"
        "              effSpan.textContent = wantSubRowTxt;\n"
        "            }",
        "orch-submenu-row-localized",
    )

    # ── 性能优化包（消除拖动卡顿、渐变重绘、clip-path 重栅格化、:has 选择器风暴与 Claude 点阵冗余绘制）──
    # P0. 消除全局 body:has(.ces-ag-panel-enhanced) 与 9 处嵌套 :has() 选择器，改为轻量 body.ces-ag-has-panel 与 row data 属性标记
    tuned = tuned.replace(
        "body:has(.ces-ag-panel-enhanced) ",
        "body.ces-ag-has-panel ",
    )
    tuned = tuned.replace(
        ".ces-ag-panel-enhanced [role='menuitem']:has([data-testid='model-selector-effort-group'])",
        ".ces-ag-panel-enhanced [role='menuitem'][data-ces-has-effort-group='1']",
    )
    tuned = _must_rep(
        tuned,
        "      if (!panel.classList.contains(\"ces-ag-panel-enhanced\")) {\n"
        "        panel.classList.add(\"ces-ag-panel-enhanced\");\n"
        "      }",
        "      if (!panel.classList.contains(\"ces-ag-panel-enhanced\")) {\n"
        "        panel.classList.add(\"ces-ag-panel-enhanced\");\n"
        "      }\n"
        "      if (doc && doc.body && doc.body.classList && !doc.body.classList.contains(\"ces-ag-has-panel\")) {\n"
        "        doc.body.classList.add(\"ces-ag-has-panel\");\n"
        "      }\n"
        "      if (panel.querySelectorAll) {\n"
        "        var egList = panel.querySelectorAll('[data-testid=\"model-selector-effort-group\"]');\n"
        "        for (var egi = 0; egi < egList.length; egi += 1) {\n"
        "          var egItem = egList[egi] && egList[egi].closest ? egList[egi].closest('[role=\"menuitem\"]') : null;\n"
        "          if (egItem && egItem.getAttribute(\"data-ces-has-effort-group\") !== \"1\") {\n"
        "            egItem.setAttribute(\"data-ces-has-effort-group\", \"1\");\n"
        "          }\n"
        "        }\n"
        "      }",
        "perf-body-has-panel-add",
    )
    tuned = _must_rep(
        tuned,
        "      if (activePanel) {\n"
        "        clearPanelWidthLock(activePanel);\n"
        "      }",
        "      if (activePanel) {\n"
        "        clearPanelWidthLock(activePanel);\n"
        "      }\n"
        "      if (doc && doc.body && doc.body.classList && doc.body.classList.contains(\"ces-ag-has-panel\")) {\n"
        "        doc.body.classList.remove(\"ces-ag-has-panel\");\n"
        "      }",
        "perf-body-has-panel-remove",
    )
    tuned = _must_rep(
        tuned,
        "        if (menuItem) {\n"
        "          var nextSelectedAttr = isSelectedModel ? \"true\" : \"false\";",
        "        if (menuItem) {\n"
        "          if (menuItem.getAttribute(\"data-ces-has-effort-group\") !== \"1\") {\n"
        "            menuItem.setAttribute(\"data-ces-has-effort-group\", \"1\");\n"
        "          }\n"
        "          var nextSelectedAttr = isSelectedModel ? \"true\" : \"false\";",
        "perf-mark-effort-group-menuitem",
    )
    # P1. 纯 GPU translate3d 揭露遮罩 + 静态预烘焙渐变（彻底消除每帧 linear-gradient 贴图重建、clip-path 重栅格化与父级 CSS 变量级联重算）
    tuned = _must_rep(
        tuned,
        "    \".ces-fill {\",\n"
        "    \"  position: absolute;\",\n"
        "    \"  inset: 0;\",\n"
        "    \"  width: 100%;\",\n"
        "    \"  border-radius: \" + FILL_RADIUS_CSS + \";\",\n"
        "    \"  background: #4d93f8;\",\n"
        "    \"  clip-path: inset(0 calc(100% - var(--ces-fill, 14px)) 0 0);\",\n"
        "    \"  pointer-events: none;\",\n"
        "    \"  contain: layout style paint;\",\n"
        "    \"}\",",
        "    \".ces-reveal-clip {\",\n"
        "    \"  position: absolute;\",\n"
        "    \"  inset: 0;\",\n"
        "    \"  border-radius: 999px;\",\n"
        "    \"  overflow: hidden;\",\n"
        "    \"  pointer-events: none;\",\n"
        "    \"  contain: strict;\",\n"
        "    \"}\",\n"
        "    \".ces-reveal-mask {\",\n"
        "    \"  position: absolute;\",\n"
        "    \"  inset: 0;\",\n"
        "    \"  overflow: hidden;\",\n"
        "    \"  pointer-events: none;\",\n"
        "    \"  will-change: transform;\",\n"
        "    \"}\",\n"
        "    \".ces-reveal-inner {\",\n"
        "    \"  position: absolute;\",\n"
        "    \"  inset: 0;\",\n"
        "    \"  pointer-events: none;\",\n"
        "    \"  will-change: transform;\",\n"
        "    \"}\",\n"
        "    \".ces-root[data-ces-dragging='1'] .ces-track,\",\n"
        "    \".ces-root[data-ces-dragging='1'] .ces-track::after,\",\n"
        "    \".ces-root[data-ces-dragging='1'] .ces-track-glow,\",\n"
        "    \".ces-root[data-ces-dragging='1'] .ces-energy,\",\n"
        "    \".ces-root[data-ces-dragging='1'] .ces-stars,\",\n"
        "    \".ces-root[data-ces-dragging='1'] .ces-tick,\",\n"
        "    \".ces-root[data-ces-dragging='1'] .ces-ag-effort-row {\",\n"
        "    \"  transition: none !important;\",\n"
        "    \"}\",\n"
        "    \".ces-track-glow {\",\n"
        "    \"  position: absolute;\",\n"
        "    \"  inset: 0;\",\n"
        "    \"  border-radius: inherit;\",\n"
        "    \"  pointer-events: none;\",\n"
        "    \"  box-shadow: 0 0 16px rgba(168, 85, 247, 0.5);\",\n"
        "    \"  opacity: 0;\",\n"
        "    \"  will-change: opacity;\",\n"
        "    \"  transition: opacity 0.2s ease;\",\n"
        "    \"}\",\n"
        "    \".ces-root[data-theme='claude'] .ces-track-glow,\",\n"
        "    \".ces-inline[data-theme='claude'] .ces-track-glow {\",\n"
        "    \"  box-shadow: 0 0 16px rgba(167, 139, 250, 0.45);\",\n"
        "    \"}\",\n"
        "    \".ces-fill {\",\n"
        "    \"  position: absolute;\",\n"
        "    \"  inset: 0;\",\n"
        "    \"  width: 100%;\",\n"
        "    \"  background: #4d93f8;\",\n"
        "    \"  pointer-events: none;\",\n"
        "    \"}\",",
        "perf-gpu-reveal-css-fill",
    )
    tuned = _must_rep(
        tuned,
        "    \"  clip-path: inset(0 calc(100% - var(--ces-fill, 14px)) 0 0);\",\n"
        "    \"  overflow: hidden;\",\n"
        "    \"  pointer-events: none;\",\n"
        "    \"  opacity: var(--ces-energy, 0);\",\n"
        "    \"  transition: opacity 0.2s ease;\",\n"
        "    \"  contain: layout style paint;\",",
        "    \"  overflow: hidden;\",\n"
        "    \"  pointer-events: none;\",\n"
        "    \"  opacity: 0;\",\n"
        "    \"  will-change: opacity;\",\n"
        "    \"  transition: opacity 0.2s ease;\",",
        "perf-gpu-reveal-css-energy",
    )
    tuned = _must_rep(
        tuned,
        "    \".ces-energy__sweep {\",\n"
        "    \"  position: absolute;\",\n"
        "    \"  inset: 0;\",\n"
        "    \"  background: linear-gradient(100deg, transparent 18%, rgba(255, 255, 255, 0.30) 50%, transparent 82%);\",\n"
        "    \"  transform: translateX(100%);\",\n"
        "    \"  animation: ces-sweep 2.4s linear infinite;\",\n"
        "    \"  pointer-events: none;\",\n"
        "    \"}\",",
        "    \".ces-energy__sweep {\",\n"
        "    \"  position: absolute;\",\n"
        "    \"  inset: 0;\",\n"
        "    \"  background: linear-gradient(100deg, transparent 18%, rgba(255, 255, 255, 0.30) 50%, transparent 82%);\",\n"
        "    \"  transform: translate3d(100%, 0, 0);\",\n"
        "    \"  will-change: transform;\",\n"
        "    \"  animation: ces-sweep 2.4s linear infinite;\",\n"
        "    \"  pointer-events: none;\",\n"
        "    \"}\",",
        "perf-gpu-sweep-will-change",
    )
    tuned = _must_rep(
        tuned,
        "    \"  border-radius: \" + FILL_RADIUS_CSS + \";\",\n"
        "    \"  clip-path: inset(0 calc(100% - var(--ces-fill, 14px)) 0 0);\",\n"
        "    \"  opacity: 0;\",\n"
        "    \"  transition: opacity 0.2s ease;\",\n"
        "    \"  pointer-events: none;\",\n"
        "    \"  overflow: hidden;\",\n"
        "    \"  contain: layout style paint;\",",
        "    \"  opacity: 0;\",\n"
        "    \"  will-change: opacity;\",\n"
        "    \"  transition: opacity 0.2s ease;\",\n"
        "    \"  pointer-events: none;\",\n"
        "    \"  overflow: hidden;\",",
        "perf-gpu-reveal-css-stars",
    )
    tuned = _must_rep(
        tuned,
        "    \"  transform: translate3d(calc(var(--ces-fill, 14px) - 100%), 0, 0);\",\n"
        "    \"  will-change: transform;\",",
        "    \"  transform: translate3d(0, 0, 0);\",\n"
        "    \"  will-change: transform;\",",
        "perf-gpu-stars-stage",
    )
    tuned = _must_rep(
        tuned,
        "    \"  transform: translate3d(calc(var(--ces-p, 0) * 100%), 0, 0);\",\n"
        "    \"  will-change: transform;\",",
        "    \"  transform: translate3d(0, 0, 0);\",\n"
        "    \"  will-change: transform;\",",
        "perf-gpu-knob-carrier",
    )
    tuned = _must_rep(
        tuned,
        "    \".ces-claude-canvas {\",\n"
        "    \"  position: absolute;\",\n"
        "    \"  inset: 0;\",\n"
        "    \"  /* 固定全宽并通过 GPU clip-path 裁切至圆钮中心，避免拖动期间改变 canvas CSS width 与重建像素缓冲 */\",\n"
        "    \"  width: 100%;\",\n"
        "    \"  height: 100%;\",\n"
        "    \"  border-radius: 999px;\",\n"
        "    \"  clip-path: inset(0 calc(100% - var(--ces-fill, 14px)) 0 0);\",\n"
        "    \"  display: none;\",\n"
        "    \"  pointer-events: none;\",\n"
        "    \"  contain: layout style paint;\",\n"
        "    \"}\",",
        "    \".ces-claude-canvas {\",\n"
        "    \"  position: absolute;\",\n"
        "    \"  inset: 0;\",\n"
        "    \"  width: 100%;\",\n"
        "    \"  height: 100%;\",\n"
        "    \"  display: none;\",\n"
        "    \"  pointer-events: none;\",\n"
        "    \"}\",",
        "perf-gpu-claude-canvas-css",
    )
    # 挂载 revealClipEl > revealMaskEl > revealInnerEl 包裹 fill/energy/stars/claudeCanvas
    tuned = _must_rep(
        tuned,
        "    var fillEl = doc.createElement(\"div\");\n"
        "    fillEl.className = \"ces-fill\";\n"
        "    fillEl.setAttribute(\"data-ces-part\", \"fill\");\n"
        "    trackEl.appendChild(fillEl);",
        "    var glowEl = doc.createElement(\"div\");\n"
        "    glowEl.className = \"ces-track-glow\";\n"
        "    glowEl.setAttribute(\"aria-hidden\", \"true\");\n"
        "    trackEl.appendChild(glowEl);\n"
        "    var revealClipEl = doc.createElement(\"div\");\n"
        "    revealClipEl.className = \"ces-reveal-clip\";\n"
        "    var revealMaskEl = doc.createElement(\"div\");\n"
        "    revealMaskEl.className = \"ces-reveal-mask\";\n"
        "    var revealInnerEl = doc.createElement(\"div\");\n"
        "    revealInnerEl.className = \"ces-reveal-inner\";\n"
        "    revealMaskEl.appendChild(revealInnerEl);\n"
        "    revealClipEl.appendChild(revealMaskEl);\n"
        "    trackEl.appendChild(revealClipEl);\n"
        "    var fillEl = doc.createElement(\"div\");\n"
        "    fillEl.className = \"ces-fill\";\n"
        "    fillEl.setAttribute(\"data-ces-part\", \"fill\");\n"
        "    revealInnerEl.appendChild(fillEl);",
        "perf-gpu-dom-fill",
    )
    tuned = _must_rep(
        tuned,
        "    energyEl.appendChild(sweepEl);\n"
        "    trackEl.appendChild(energyEl);",
        "    energyEl.appendChild(sweepEl);\n"
        "    revealInnerEl.appendChild(energyEl);",
        "perf-gpu-dom-energy",
    )
    tuned = _must_rep(
        tuned,
        "    starsEl.appendChild(starsStageEl);\n"
        "    trackEl.appendChild(starsEl);",
        "    starsEl.appendChild(starsStageEl);\n"
        "    revealInnerEl.appendChild(starsEl);",
        "perf-gpu-dom-stars",
    )
    tuned = _must_rep(
        tuned,
        "    claudeCanvasEl.width = 280;\n"
        "    claudeCanvasEl.height = 28;\n"
        "    trackEl.appendChild(claudeCanvasEl);",
        "    claudeCanvasEl.width = 280;\n"
        "    claudeCanvasEl.height = 28;\n"
        "    revealInnerEl.appendChild(claudeCanvasEl);",
        "perf-gpu-dom-claude-canvas",
    )
    # applyVisualPct：JS 端记忆属性避免每帧 getAttribute；静态预烘焙渐变；纯 3 个 translate3d 写入
    tuned = _must_rep(
        tuned,
        "    var lastAppliedOffsetCss = null;\n"
        "    var lastAppliedFillBg = null;",
        "    var lastAppliedOffsetCss = null;\n"
        "    var lastAppliedFillBg = null;\n"
        "    var lastAppliedFillKey = \"\";\n"
        "    var lastAppliedTrackW = -1;\n"
        "    var lastAttrTheme = \"\";\n"
        "    var lastAttrMax = -1;\n"
        "    var lastAttrValNow = \"\";\n"
        "    var lastAttrValText = \"\";\n"
        "    var lastAttrLocked = null;\n"
        "    var lastAttrEnergyOn = \"\";\n"
        "    var lastBaseInitDone = false;",
        "perf-memo-state-decls",
    )
    tuned = _must_rep(
        tuned,
        "      var theme = snap.theme || \"codex\";\n"
        "      if (rootEl.getAttribute(\"data-theme\") !== theme) rootEl.setAttribute(\"data-theme\", theme);\n"
        "      if (trackEl.getAttribute(\"data-theme\") !== theme) trackEl.setAttribute(\"data-theme\", theme);\n"
        "      if (container && container.setAttribute && container.getAttribute(\"data-theme\") !== theme) {\n"
        "        container.setAttribute(\"data-theme\", theme);\n"
        "      }\n"
        "\n"
        "      // 设为 -1，防止 Radix/Base UI FocusScope 在重新打开菜单时将焦点自动抢到推理条上导致框选\n"
        "      var nextTabIndex = \"-1\";\n"
        "      if (rootEl.getAttribute(\"tabindex\") !== nextTabIndex) rootEl.setAttribute(\"tabindex\", nextTabIndex);\n"
        "      if (rootEl.getAttribute(\"aria-valuemin\") !== \"0\") rootEl.setAttribute(\"aria-valuemin\", \"0\");\n"
        "      var nextValMax = String(Math.max(0, count - 1));\n"
        "      if (rootEl.getAttribute(\"aria-valuemax\") !== nextValMax) rootEl.setAttribute(\"aria-valuemax\", nextValMax);\n"
        "      var nextValNow = String(safeIdx);\n"
        "      if (rootEl.getAttribute(\"aria-valuenow\") !== nextValNow) rootEl.setAttribute(\"aria-valuenow\", nextValNow);\n"
        "      if (rootEl.getAttribute(\"aria-valuetext\") !== label) rootEl.setAttribute(\"aria-valuetext\", label);\n"
        "      var nextDisabled = snap.locked ? \"true\" : \"false\";\n"
        "      if (rootEl.getAttribute(\"aria-disabled\") !== nextDisabled) rootEl.setAttribute(\"aria-disabled\", nextDisabled);\n"
        "\n"
        "      if (snap.locked) {\n"
        "        if (!trackEl.classList.contains(\"is-locked\")) trackEl.classList.add(\"is-locked\");\n"
        "      } else if (trackEl.classList.contains(\"is-locked\")) {\n"
        "        trackEl.classList.remove(\"is-locked\");\n"
        "      }\n"
        "\n"
        "      var offsetCss = knobOffsetOf(p, KNOB_RADIUS);\n"
        "      if (offsetCss !== lastAppliedOffsetCss) {\n"
        "        lastAppliedOffsetCss = offsetCss;\n"
        "        trackEl.style.setProperty(\"--ces-fill\", offsetCss);\n"
        "        trackEl.style.setProperty(\"--ces-p\", String(p));\n"
        "      }\n"
        "\n"
        "      var fillBg = fillBackgroundFor(p, snap.energyStart, snap.energyEnd, snap.isClaude);\n"
        "      if (fillBg !== lastAppliedFillBg) {\n"
        "        lastAppliedFillBg = fillBg;\n"
        "        fillEl.style.background = fillBg;\n"
        "      }",
        "      var theme = snap.theme || \"codex\";\n"
        "      if (theme !== lastAttrTheme) {\n"
        "        lastAttrTheme = theme;\n"
        "        rootEl.setAttribute(\"data-theme\", theme);\n"
        "        trackEl.setAttribute(\"data-theme\", theme);\n"
        "        if (container && container.setAttribute) container.setAttribute(\"data-theme\", theme);\n"
        "      }\n"
        "      if (!lastBaseInitDone) {\n"
        "        lastBaseInitDone = true;\n"
        "        rootEl.setAttribute(\"tabindex\", \"-1\");\n"
        "        rootEl.setAttribute(\"aria-valuemin\", \"0\");\n"
        "      }\n"
        "      var nextMaxNum = Math.max(0, count - 1);\n"
        "      if (nextMaxNum !== lastAttrMax) {\n"
        "        lastAttrMax = nextMaxNum;\n"
        "        rootEl.setAttribute(\"aria-valuemax\", String(nextMaxNum));\n"
        "      }\n"
        "      var nextValNow = String(safeIdx);\n"
        "      if (nextValNow !== lastAttrValNow) {\n"
        "        lastAttrValNow = nextValNow;\n"
        "        rootEl.setAttribute(\"aria-valuenow\", nextValNow);\n"
        "      }\n"
        "      if (label !== lastAttrValText) {\n"
        "        lastAttrValText = label;\n"
        "        rootEl.setAttribute(\"aria-valuetext\", label);\n"
        "      }\n"
        "      var lockedBool = Boolean(snap.locked);\n"
        "      if (lockedBool !== lastAttrLocked) {\n"
        "        lastAttrLocked = lockedBool;\n"
        "        rootEl.setAttribute(\"aria-disabled\", lockedBool ? \"true\" : \"false\");\n"
        "        if (trackEl.classList) {\n"
        "          if (lockedBool) trackEl.classList.add(\"is-locked\");\n"
        "          else trackEl.classList.remove(\"is-locked\");\n"
        "        }\n"
        "      }\n"
        "      // 仅在切换模型/能量区间时设置一次静态平滑渐变（拖动中零 gradient 解析与 GPU 贴图重建）\n"
        "      var sKey = (snap.isClaude ? \"C\" : \"X\") + \"|\" + snap.energyStart + \"|\" + snap.energyEnd;\n"
        "      if (sKey !== lastAppliedFillKey) {\n"
        "        lastAppliedFillKey = sKey;\n"
        "        var sPct = Math.round(clamp01(snap.energyStart) * 100);\n"
        "        var ePct = Math.round(clamp01(snap.energyEnd) * 100);\n"
        "        var midPct = ePct >= 100 ? (sPct > 0 ? Math.round((sPct + 100) / 2) : 60) : ePct;\n"
        "        var staticBg = snap.isClaude\n"
        "          ? (sPct > 0\n"
        "              ? \"linear-gradient(90deg, rgba(142, 118, 192, 0.18) 0%, #71717a \" + sPct + \"%, #a78bfa \" + midPct + \"%, #704ea2 100%)\"\n"
        "              : \"linear-gradient(90deg, rgba(142, 118, 192, 0.25) 0%, #a78bfa \" + midPct + \"%, #704ea2 100%)\")\n"
        "          : (sPct > 0\n"
        "              ? \"linear-gradient(90deg, #4d93f8 0%, #4d93f8 \" + sPct + \"%, #9333ea \" + midPct + \"%, #4c1d95 100%)\"\n"
        "              : \"linear-gradient(90deg, #4d93f8 0%, #9333ea \" + midPct + \"%, #4c1d95 100%)\");\n"
        "        lastAppliedFillBg = staticBg;\n"
        "        fillEl.style.background = staticBg;\n"
        "      }\n"
        "      var curTrackW = cachedCanvasTrackW > 0 ? cachedCanvasTrackW : 280;\n"
        "      var usableW = Math.max(1, curTrackW - KNOB_SIZE);\n"
        "      var offsetKey = p.toFixed(4) + \"|\" + curTrackW.toFixed(2);\n"
        "      if (offsetKey !== lastAppliedOffsetCss || Math.abs(curTrackW - lastAppliedTrackW) > 0.25) {\n"
        "        lastAppliedOffsetCss = offsetKey;\n"
        "        lastAppliedTrackW = curTrackW;\n"
        "        var maskTx = -((1 - p) * usableW + KNOB_RADIUS);\n"
        "        var maskTxStr = maskTx.toFixed(2);\n"
        "        var innerTxStr = (-maskTx).toFixed(2);\n"
        "        var knobTxStr = (p * usableW).toFixed(2);\n"
        "        revealMaskEl.style.transform = \"translate3d(\" + maskTxStr + \"px, 0, 0)\";\n"
        "        revealInnerEl.style.transform = \"translate3d(\" + innerTxStr + \"px, 0, 0)\";\n"
        "        knobCarrierEl.style.transform = \"translate3d(\" + knobTxStr + \"px, 0, 0)\";\n"
        "        if (starsStageEl) {\n"
        "          starsStageEl.style.transform = \"translate3d(\" + maskTxStr + \"px, 0, 0)\";\n"
        "        }\n"
        "      }",
        "perf-gpu-apply-visual-pct",
    )
    tuned = _must_rep(
        tuned,
        "        var energyOn = energy > 0 ? \"1\" : \"0\";\n"
        "        var energyStr = String(Math.round(energy * 50) / 50);\n"
        "        if (rootEl.getAttribute(\"data-energy\") !== energyOn) rootEl.setAttribute(\"data-energy\", energyOn);\n"
        "        if (container && container.setAttribute && container.getAttribute(\"data-energy\") !== energyOn) {\n"
        "          container.setAttribute(\"data-energy\", energyOn);\n"
        "        }\n"
        "        trackEl.style.setProperty(\"--ces-energy\", energyStr);\n"
        "        energyEl.style.opacity = energyStr;",
        "        var energyOn = energy > 0 ? \"1\" : \"0\";\n"
        "        var energyStr = String(Math.round(energy * 50) / 50);\n"
        "        if (energyOn !== lastAttrEnergyOn) {\n"
        "          lastAttrEnergyOn = energyOn;\n"
        "          rootEl.setAttribute(\"data-energy\", energyOn);\n"
        "          if (container && container.setAttribute) container.setAttribute(\"data-energy\", energyOn);\n"
        "        }\n"
        "        energyEl.style.opacity = energyStr;\n"
        "        if (glowEl && glowEl.style) glowEl.style.opacity = energyStr;",
        "perf-memo-energy-attr",
    )
    # P2. 拖动 pointermove 用 rAF 合帧，防止 120Hz/240Hz 触控板/鼠标一帧内重复执行多次视觉与 Fiber 同步，并标记 data-ces-dragging 关闭过渡动画
    tuned = _must_rep(
        tuned,
        "      notifyDraggingChange(true);\n"
        "      attachWinDragFallback();",
        "      if (rootEl && rootEl.setAttribute) rootEl.setAttribute(\"data-ces-dragging\", \"1\");\n"
        "      notifyDraggingChange(true);\n"
        "      attachWinDragFallback();",
        "perf-drag-attr-on",
    )
    tuned = _must_rep(
        tuned,
        "    function onPointerMove(ev) {\n"
        "      if (!dragging) return;\n"
        "      lastHandledPointerEv = ev || null;\n"
        "      if (ev && ev.buttons === 0 && !buttonDown) return;\n"
        "      swallowEvent(ev);\n"
        "      if (\n"
        "        !hasDragged &&\n"
        "        downClientX !== null &&\n"
        "        ev &&\n"
        "        typeof ev.clientX === \"number\" &&\n"
        "        Math.abs(ev.clientX - downClientX) < DRAG_THRESHOLD_PX\n"
        "      ) {\n"
        "        return;\n"
        "      }\n"
        "      hasDragged = true;\n"
        "      moveToClientX(ev.clientX, false);\n"
        "    }",
        "    var dragMoveRafId = null;\n"
        "    var pendingDragClientX = null;\n"
        "    function cancelPendingDragMove() {\n"
        "      if (dragMoveRafId !== null && win && typeof win.cancelAnimationFrame === \"function\") {\n"
        "        win.cancelAnimationFrame(dragMoveRafId);\n"
        "      }\n"
        "      dragMoveRafId = null;\n"
        "      pendingDragClientX = null;\n"
        "    }\n"
        "    function onPointerMove(ev) {\n"
        "      if (!dragging) return;\n"
        "      lastHandledPointerEv = ev || null;\n"
        "      if (ev && ev.buttons === 0 && !buttonDown) return;\n"
        "      swallowEvent(ev);\n"
        "      if (\n"
        "        !hasDragged &&\n"
        "        downClientX !== null &&\n"
        "        ev &&\n"
        "        typeof ev.clientX === \"number\" &&\n"
        "        Math.abs(ev.clientX - downClientX) < DRAG_THRESHOLD_PX\n"
        "      ) {\n"
        "        return;\n"
        "      }\n"
        "      hasDragged = true;\n"
        "      pendingDragClientX = ev.clientX;\n"
        "      if (win && typeof win.requestAnimationFrame === \"function\") {\n"
        "        if (dragMoveRafId === null) {\n"
        "          dragMoveRafId = win.requestAnimationFrame(function () {\n"
        "            dragMoveRafId = null;\n"
        "            if (dragging && pendingDragClientX !== null) {\n"
        "              var cx = pendingDragClientX;\n"
        "              pendingDragClientX = null;\n"
        "              moveToClientX(cx, false);\n"
        "            }\n"
        "          });\n"
        "        }\n"
        "      } else {\n"
        "        var cxSync = pendingDragClientX;\n"
        "        pendingDragClientX = null;\n"
        "        moveToClientX(cxSync, false);\n"
        "      }\n"
        "    }",
        "perf-raf-coalesce-pointermove",
    )
    tuned = _must_rep(
        tuned,
        "    function endDrag(clientX) {\n"
        "      if (!dragging) return;",
        "    function endDrag(clientX) {\n"
        "      if (!dragging) return;\n"
        "      cancelPendingDragMove();\n"
        "      if (rootEl && rootEl.removeAttribute) rootEl.removeAttribute(\"data-ces-dragging\");",
        "perf-cancel-move-raf-on-end",
    )
    tuned = _must_rep(
        tuned,
        "        notifyDraggingChange(false);\n"
        "        stopFrames();\n"
        "        stopClaudeCanvasAnimation();",
        "        cancelPendingDragMove();\n"
        "        notifyDraggingChange(false);\n"
        "        stopFrames();\n"
        "        stopClaudeCanvasAnimation();",
        "perf-cancel-move-raf-on-unmount",
    )
    # P3. 连续拖动未跨档位时跳过全量 React Fiber 遍历 (getLiveContext)，仅在跨档 commit 与松手时同步 DOM 装饰
    tuned = _must_rep(
        tuned,
        "        onDraggingChange: function (isNowDragging) {\n"
        "          isSliderDragging = Boolean(isNowDragging);\n"
        "          if (!isSliderDragging && deferredScanWhileDragging && !isStopped) {\n"
        "            deferredScanWhileDragging = false;\n"
        "            scheduleScan();\n"
        "          }\n"
        "        },\n"
        "        onVisualChange: function (vState) {\n"
        "          if (lastCommittedSyncKey) {\n"
        "            var expectedSuffix = \"|\" + (vState && vState.label ? vState.label : \"\");\n"
        "            if (lastCommittedSyncKey.slice(-expectedSuffix.length) === expectedSuffix) {\n"
        "              lastCommittedSyncKey = \"\";\n"
        "              return;\n"
        "            }\n"
        "            lastCommittedSyncKey = \"\";\n"
        "          }\n"
        "          runInternalMutation(function () {\n"
        "            var liveCtx = getLiveContext(observedTriggerEl || undefined, panel);\n",
        "        onDraggingChange: function (isNowDragging) {\n"
        "          isSliderDragging = Boolean(isNowDragging);\n"
        "          lastDragVisualIdx = -1;\n"
        "          if (!isSliderDragging && !isStopped) {\n"
        "            deferredScanWhileDragging = false;\n"
        "            scheduleScan();\n"
        "          }\n"
        "        },\n"
        "        onVisualChange: function (vState) {\n"
        "          if (lastCommittedSyncKey) {\n"
        "            var expectedSuffix = \"|\" + (vState && vState.label ? vState.label : \"\");\n"
        "            if (lastCommittedSyncKey.slice(-expectedSuffix.length) === expectedSuffix) {\n"
        "              lastCommittedSyncKey = \"\";\n"
        "              return;\n"
        "            }\n"
        "            lastCommittedSyncKey = \"\";\n"
        "          }\n"
        "          if (isSliderDragging) {\n"
        "            if (vState && vState.index === lastDragVisualIdx) return;\n"
        "            lastDragVisualIdx = vState ? vState.index : -1;\n"
        "          } else {\n"
        "            lastDragVisualIdx = -1;\n"
        "          }\n"
        "          runInternalMutation(function () {\n"
        "            var liveCtx = getLiveContext(observedTriggerEl || undefined, panel);",
        "perf-skip-fiber-walk-mid-drag",
    )
    tuned = _must_rep(
        tuned,
        "      activeMount = mountCodexEffortSlider({",
        "      var lastDragVisualIdx = -1;\n      activeMount = mountCodexEffortSlider({",
        "perf-decl-last-drag-visual-idx",
    )
    # P4. Claude 点阵画布优化：缓存 2D context、空闲 30fps / 拖动中 20fps 限帧、移除冗余 clearRect、行级波形参数外提
    tuned = _must_rep(
        tuned,
        "      var now = typeof nowTs === \"number\" && nowTs > 0 ? nowTs : nowMs();\n"
        "      var elapsed = Math.max(0, now - claudeAnimStart);\n"
        "      var progress = Math.min(1, elapsed / CLAUDE_SWEEP_MS);\n"
        "      // 相位按帧累加：dt 上限 50ms，防止切后台回来后一次性跳很远\n"
        "      var frameDt = claudeLastTs > 0 ? Math.min(0.05, Math.max(0, (now - claudeLastTs) / 1000)) : 0;\n"
        "      claudeLastTs = now;\n"
        "      claudeFlowTime += frameDt * claudeSpeed;\n"
        "      var isDark = resolveCachedIsDark();\n"
        "      if (!hasCachedCanvasRect) {\n"
        "        refreshTrackRectCache();\n"
        "        hasCachedCanvasRect = true;\n"
        "      }\n"
        "      var trackW = cachedCanvasTrackW > 0 ? cachedCanvasTrackW : 280;\n"
        "      var canvasW = Math.max(1, Math.round(trackW));\n"
        "      var th = cachedCanvasTrackH > 0 ? cachedCanvasTrackH : (claudeCanvasEl.height || 28);\n"
        "      // 画布像素总宽维持与轨道一致（仅 resize 时重分配），绘制范围按圆钮中心 tw 裁切，零 CSS 宽度重排\n"
        "      var curPct = motionState ? clamp01(motionState.x) : 0;\n"
        "      var tw = Math.max(1, Math.round(KNOB_RADIUS + (canvasW - KNOB_RADIUS * 2) * curPct));\n"
        "      if (claudeCanvasEl.width !== canvasW) claudeCanvasEl.width = canvasW;\n"
        "      if (claudeCanvasEl.height !== th) claudeCanvasEl.height = th;\n"
        "      var cctx = claudeCanvasEl.getContext && claudeCanvasEl.getContext(\"2d\");\n"
        "      if (cctx) {\n"
        "        if (tw < canvasW) {\n"
        "          cctx.clearRect(0, 0, canvasW, th);\n"
        "        }\n"
        "        paintDither(cctx, tw, th, isDark, progress, claudeFlowTime, claudeIntensity);\n"
        "      }",
        "      var now = typeof nowTs === \"number\" && nowTs > 0 ? nowTs : nowMs();\n"
        "      var minClaudeMs = dragging ? 48 : 32;\n"
        "      if (claudeLastTs > 0 && now - claudeLastTs < minClaudeMs) {\n"
        "        if (win && typeof win.requestAnimationFrame === \"function\") claudeRafId = win.requestAnimationFrame(stepClaudeCanvas);\n"
        "        return;\n"
        "      }\n"
        "      var elapsed = Math.max(0, now - claudeAnimStart);\n"
        "      var progress = Math.min(1, elapsed / CLAUDE_SWEEP_MS);\n"
        "      // 相位按帧累加：dt 上限 50ms，防止切后台回来后一次性跳很远\n"
        "      var frameDt = claudeLastTs > 0 ? Math.min(0.05, Math.max(0, (now - claudeLastTs) / 1000)) : 0;\n"
        "      claudeLastTs = now;\n"
        "      claudeFlowTime += frameDt * claudeSpeed;\n"
        "      var isDark = resolveCachedIsDark();\n"
        "      if (!hasCachedCanvasRect) {\n"
        "        refreshTrackRectCache();\n"
        "        hasCachedCanvasRect = true;\n"
        "      }\n"
        "      var trackW = cachedCanvasTrackW > 0 ? cachedCanvasTrackW : 280;\n"
        "      var canvasW = Math.max(1, Math.round(trackW));\n"
        "      var th = cachedCanvasTrackH > 0 ? cachedCanvasTrackH : (claudeCanvasEl.height || 28);\n"
        "      var curPct = motionState ? clamp01(motionState.x) : 0;\n"
        "      var tw = Math.max(1, Math.round(KNOB_RADIUS + (canvasW - KNOB_RADIUS * 2) * curPct));\n"
        "      if (claudeCanvasEl.width !== canvasW) { claudeCanvasEl.width = canvasW; claudeCtxCache = null; }\n"
        "      if (claudeCanvasEl.height !== th) { claudeCanvasEl.height = th; claudeCtxCache = null; }\n"
        "      var cctx = claudeCtxCache || (claudeCtxCache = (claudeCanvasEl.getContext && claudeCanvasEl.getContext(\"2d\")) || null);\n"
        "      if (cctx) {\n"
        "        paintDither(cctx, tw, th, isDark, progress, claudeFlowTime, claudeIntensity, canvasW);\n"
        "      }",
        "perf-claude-canvas-cache-throttle",
    )
    tuned = _must_rep(
        tuned,
        "    var claudeCanvasEl = doc.createElement(\"canvas\");",
        "    var claudeCtxCache = null;\n    var claudeCanvasEl = doc.createElement(\"canvas\");",
        "perf-claude-ctx-cache-decl",
    )
    tuned = _must_rep(
        tuned,
        "  function paintDither(ctx, w, h, dark, progress, timeSec, intensity) {\n"
        "    if (!ctx) return;\n"
        "    var strength = typeof intensity === \"number\" ? clamp01(intensity) : 1;\n"
        "    ctx.clearRect(0, 0, w, h);",
        "  var CLAUDE_ROW_CACHE = null;\n"
        "  function getClaudeRowCache(rows) {\n"
        "    if (CLAUDE_ROW_CACHE && CLAUDE_ROW_CACHE.length === rows) return CLAUDE_ROW_CACHE;\n"
        "    var arr = [];\n"
        "    for (var r = 0; r < rows; r += 1) {\n"
        "      var rw1 = 3 + Math.floor(hash01(0, r, 47) * 5);\n"
        "      var rs1 = 5.0 + 10.0 * hash01(0, r, 43);\n"
        "      var rp1 = hash01(0, r, 53) * Math.PI * 2;\n"
        "      var rw2 = 2 + Math.floor(hash01(0, r, 61) * 4);\n"
        "      arr.push({ rw1: rw1, rs1: rs1, rp1: rp1, rw2: rw2, rs2: rs1 * (rw2 / rw1), rp2: hash01(0, r, 71) * Math.PI * 2 });\n"
        "    }\n"
        "    CLAUDE_ROW_CACHE = arr;\n"
        "    return arr;\n"
        "  }\n"
        "  function paintDither(ctx, w, h, dark, progress, timeSec, intensity, clearW) {\n"
        "    if (!ctx) return;\n"
        "    var strength = typeof intensity === \"number\" ? clamp01(intensity) : 1;\n"
        "    ctx.clearRect(0, 0, clearW && clearW > w ? clearW : w, h);",
        "perf-paint-dither-row-cache-head",
    )
    tuned = _must_rep(
        tuned,
        "        var rowWaves = 3 + Math.floor(hash01(0, row, 47) * 5);\n"
        "        var rowSpeed = 5.0 + 10.0 * hash01(0, row, 43);\n"
        "        var rowPhase = hash01(0, row, 53) * Math.PI * 2;\n"
        "        var rowWaves2 = 2 + Math.floor(hash01(0, row, 61) * 4);\n"
        "        var rowSpeed2 = rowSpeed * (rowWaves2 / rowWaves);\n"
        "        var rowPhase2 = hash01(0, row, 71) * Math.PI * 2;\n"
        "\n"
        "        var u1 = ((t * rowWaves * Math.PI * 2 + timeSec * rowSpeed + rowPhase) / (Math.PI * 2)) % 1;\n"
        "        if (u1 < 0) u1 += 1;\n"
        "        var u2 = ((t * rowWaves2 * Math.PI * 2 + timeSec * rowSpeed2 + rowPhase2) / (Math.PI * 2)) % 1;",
        "        var rc = getClaudeRowCache(rows)[row];\n"
        "        var u1 = ((t * rc.rw1 * Math.PI * 2 + timeSec * rc.rs1 + rc.rp1) / (Math.PI * 2)) % 1;\n"
        "        if (u1 < 0) u1 += 1;\n"
        "        var u2 = ((t * rc.rw2 * Math.PI * 2 + timeSec * rc.rs2 + rc.rp2) / (Math.PI * 2)) % 1;",
        "perf-paint-dither-row-cache-use",
    )
    # P5. 减轻 GPU 合成压力（弹出层 blur(12px) -> blur(6px)，补齐 will-change）
    tuned = tuned.replace(
        "\"  backdrop-filter: blur(12px);\"",
        "\"  backdrop-filter: blur(6px);\"",
    )
    tuned = _must_rep(
        tuned,
        "    \".ces-track::after {\",\n"
        "    \"  content: '';\",\n"
        "    \"  position: absolute;\",\n"
        "    \"  inset: 0;\",\n"
        "    \"  border-radius: inherit;\",\n"
        "    \"  pointer-events: none;\",\n"
        "    \"  box-shadow: 0 0 16px rgba(168, 85, 247, 0.5);\",\n"
        "    \"  opacity: 0;\",\n"
        "    \"  transition: opacity 0.2s ease;\",\n"
        "    \"}\",",
        "    \".ces-track::after {\",\n"
        "    \"  content: none;\",\n"
        "    \"  display: none;\",\n"
        "    \"}\",",
        "perf-track-glow-replace-pseudo",
    )
    tuned = _must_rep(
        tuned,
        "    \".ces-inline[data-energy='1'] .ces-track::after,\",\n"
        "    \".ces-root[data-energy='1'] .ces-track::after {\",\n"
        "    \"  opacity: var(--ces-energy, 0);\",\n"
        "    \"}\",",
        "    \".ces-inline[data-energy='1'] .ces-track::after,\",\n"
        "    \".ces-root[data-energy='1'] .ces-track::after {\",\n"
        "    \"  opacity: 0;\",\n"
        "    \"}\",",
        "perf-track-glow-disable-codex-var",
    )
    tuned = _must_rep(
        tuned,
        "    \".ces-root[data-theme='claude'][data-energy='1'] .ces-track::after,\",\n"
        "    \".ces-inline[data-theme='claude'][data-energy='1'] .ces-track::after {\",\n"
        "    \"  box-shadow: 0 0 16px rgba(167, 139, 250, 0.45);\",\n"
        "    \"  opacity: var(--ces-energy, 0);\",\n"
        "    \"}\",",
        "    \".ces-root[data-theme='claude'][data-energy='1'] .ces-track::after,\",\n"
        "    \".ces-inline[data-theme='claude'][data-energy='1'] .ces-track::after {\",\n"
        "    \"  opacity: 0;\",\n"
        "    \"}\",",
        "perf-track-glow-disable-claude-var",
    )
    # P6. 首次挂载实测真实轨道宽度 + ResizeObserver/win.resize 变更宽度时立即重绘纯 GPU transform（避免非 280px 宽度首帧错位/越界）
    tuned = _must_rep(
        tuned,
        "          if (w > 0) {\n"
        "            cachedCanvasTrackW = w;\n"
        "            cachedCanvasTrackH = h > 0 ? Math.round(h) : cachedCanvasTrackH;\n"
        "            hasCachedCanvasRect = true;\n"
        "            if (dragging) {\n"
        "              cachedTrackRect = null;\n"
        "            }\n"
        "          }",
        "          if (w > 0) {\n"
        "            var prevW = cachedCanvasTrackW;\n"
        "            var nextH = h > 0 ? Math.round(h) : cachedCanvasTrackH;\n"
        "            var sizeChanged = Math.abs(w - prevW) > 0.25 || nextH !== cachedCanvasTrackH || !hasCachedCanvasRect;\n"
        "            cachedCanvasTrackW = w;\n"
        "            cachedCanvasTrackH = nextH;\n"
        "            hasCachedCanvasRect = true;\n"
        "            if (dragging) {\n"
        "              cachedTrackRect = null;\n"
        "            } else if (sizeChanged && motionState && typeof applyVisualPct === \"function\") {\n"
        "              var rSnap = readSeatSnapshot();\n"
        "              applyVisualPct(rSnap, motionState.x, currentShownIndex(rSnap), { skipExternalVisualCallback: true });\n"
        "            }\n"
        "          }",
        "perf-track-ro-repaints-transform",
    )
    tuned = _must_rep(
        tuned,
        "    function onWinResize() {\n"
        "      invalidateDarkCache();\n"
        "      cachedTrackRect = null;\n"
        "      hasCachedCanvasRect = false;\n"
        "    }",
        "    function onWinResize() {\n"
        "      invalidateDarkCache();\n"
        "      cachedTrackRect = null;\n"
        "      hasCachedCanvasRect = false;\n"
        "      if (!destroyed && !dragging && motionState && typeof applyVisualPct === \"function\") {\n"
        "        refreshTrackRectCache();\n"
        "        var wSnap = readSeatSnapshot();\n"
        "        applyVisualPct(wSnap, motionState.x, currentShownIndex(wSnap), { skipExternalVisualCallback: true });\n"
        "      }\n"
        "    }",
        "perf-win-resize-repaints-transform",
    )
    tuned = _must_rep(
        tuned,
        "    // 首次同步渲染\n"
        "    var initSnap = readSeatSnapshot();\n"
        "    lastCommittedIndex = initSnap.officialIndex;\n"
        "    var initMotion = ensureMotion(initSnap);\n"
        "    initMotion.x = pctFromIndex(initSnap.officialIndex, initSnap.count);\n"
        "    initMotion.target = initMotion.x;\n"
        "    applyVisualPct(initSnap, initMotion.x, initSnap.officialIndex);",
        "    // 首次同步渲染（先实测轨道真实像素宽度，避免菜单非 280px 时圆钮与填充条首帧偏移/越界）\n"
        "    refreshTrackRectCache();\n"
        "    var initSnap = readSeatSnapshot();\n"
        "    lastCommittedIndex = initSnap.officialIndex;\n"
        "    var initMotion = ensureMotion(initSnap);\n"
        "    initMotion.x = pctFromIndex(initSnap.officialIndex, initSnap.count);\n"
        "    initMotion.target = initMotion.x;\n"
        "    applyVisualPct(initSnap, initMotion.x, initSnap.officialIndex);",
        "perf-init-measure-track-width",
    )
    prefix = """((ctx) => {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  if (window.top !== window) return;
  if (window.location && String(window.location.protocol || '').startsWith('plugin:')) return;
  if (ctx?.config?.enabled === false) return;
  window.__agCodexEffortSliderDisableAutoBoot = true;
  window.__agCodexSliderAllowIdeProxy = false;
"""
    suffix = _read_plugin_asset("effort_slider_suffix.js")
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
        (
            "    const qbCard = qbThemeRow ? qbThemeRow.parentElement : null;\n    if (!qbCard) return false;",
            "    const qbOrigCard = qbThemeRow ? qbThemeRow.parentElement : null;\n    const qbDrawerCard = document.querySelector('[data-ag-patch-card=\"quota\"]');\n    const qbCard = qbDrawerCard || qbOrigCard;\n    if (!qbCard) return false;\n    if (qbDrawerCard) {\n      const qbSec = document.querySelector('[data-ag-patch-sec=\"quota\"]');\n      if (qbSec) qbSec.style.display = '';\n    }",
            "quota-rows-mount-drawer-card",
        ),
        (
            "if (/light|dark|system|浅色|深色|跟随系统|ライト|ダーク/i.test(joined)) return g;",
            "if (/light|dark|system|浅色|淺色|深色|跟随系统|跟隨系統|系統|ライト|ダーク|시스템|라이트|밝게|다크|어둡게/i.test(joined)) return g;",
            "quota-theme-group-zhtw",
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

    required_user_files = (cfg_path, custom_css_path, custom_js_path)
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
    css_path = os.path.join(ASSETS_DIR, "theme.css")
    tpl_path = os.path.join(ASSETS_DIR, "runtime_template.js")
    backend_path = os.path.join(ASSETS_DIR, "patch_backend.js")

    for p in (css_path, tpl_path, backend_path):
        if not os.path.exists(p):
            raise FileNotFoundError(f"缺少 {PATCH_DISPLAY} 资产文件: {p}（请先运行 build_assets.py）")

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
    }
    payload_json = json.dumps(boot_payload, ensure_ascii=False, separators=(",", ":"))
    compiled = runtime_tpl.replace("__AG_PATCH_BOOT_PAYLOAD__", payload_json, 1)
    return (
        f"// --- Antigravity Enhancement & Theme Engine {PATCH_DISPLAY} (Start) ---\n"
        + compiled.strip()
        + f"\n// --- Antigravity Enhancement & Theme Engine {PATCH_DISPLAY} (End) ---\n"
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
    for fn in RUNTIME_SRC_PLUGINS:
        required_files.append((os.path.join(SRC_PLUGINS_DIR, fn), os.path.join("src", "plugins", fn), False))
    for fn in RUNTIME_UPSTREAM_GHANG:
        required_files.append((os.path.join(UPSTREAM_GHANG_DIR, fn), os.path.join("upstream_ghang", fn), False))
    for fn in RUNTIME_UPSTREAM_PRISM:
        required_files.append((os.path.join(UPSTREAM_PRISM_DIR, fn), os.path.join("upstream_prism", fn), False))
    for fn in RUNTIME_UPSTREAM_EFFORT:
        required_files.append((os.path.join(UPSTREAM_EFFORT_DIR, fn), os.path.join("upstream_effort_slider", fn), False))
    for fn in RUNTIME_UPSTREAM_NEKO:
        required_files.append((os.path.join(UPSTREAM_NEKO_DIR, fn), os.path.join("upstream_neko", fn), False))
    if os.path.isdir(UPSTREAM_FILE_PREVIEW_DIR):
        for root_dir, dirnames, filenames in os.walk(UPSTREAM_FILE_PREVIEW_DIR):
            dirnames[:] = [d for d in dirnames if d not in ("__pycache__", ".git")]
            for fn in sorted(filenames):
                if fn == ".DS_Store":
                    continue
                src_fp = os.path.join(root_dir, fn)
                rel_fp = os.path.relpath(src_fp, UPSTREAM_FILE_PREVIEW_DIR)
                required_files.append((src_fp, os.path.join("upstream_file_preview", rel_fp), False))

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
    print("==========================================================")
    print(f"   Google Antigravity 2.0 深度增强整合包 {PATCH_DISPLAY}")
    print("   模式: 官方原生多语言 + 纯净增强整合包 | 默认外观: 原版")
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

    print(f"\n🎉 Antigravity 深度增强整合包 {PATCH_DISPLAY} 安装成功！")
    print("   - 默认外观：官方原版（设置 → 外观 可独立搭配字体与热切 [原版 / Claude / 莫兰迪 / 暖纸 / 宇宙双境] 及跟随系统）")
    print("   - 无 CDP 增强：实时指标胶囊 + 上下文圆环 + Token 统计 + 主题右键菜单 + 独立字体 + 常驻配额条 + 像素宠物/猫娘/推理滑块")
    print("   - 语言机制：全面交由官方语言包原生渲染（已退役旧 DOM 汉化），自绘增强界面保持中文")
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
            if "个智能体运行中" in code:
                print("❌ 3c. dist/tray.js 仍残留旧汉化替换")
                ok = False
            else:
                print("✔ 3c. dist/tray.js 保持官方原文: PASS")

        if fname == "updater.js":
            if 'MenuUpdateStep["CheckForUpdates"] = "检查更新"' in code:
                print("❌ 3d. dist/updater.js 仍残留旧汉化替换")
                ok = False
            else:
                print("✔ 3d. dist/updater.js 保持官方原文: PASS")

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
                "__ag_early_custom_js_ran",
                PATCH_BUILD_ID,
                "v10:metrics:subscribe",
                "v10:token-analytics:query",
                "v10:open-in-editor",
                "v10:user-config:read-sync",
                "ag-custom-context-menu",
                "ag-token-analytics-panel",
                "ensureMetricsPill",
                "ag-user-plugin-widgets",
                "data-ag-quota-ui",
                "#ag-titlebar-quota-pill",
                "__AG_QUOTA_BAR_GUARD_START__",
                "ag-v10-font-override",
                "data-ag-font-ui",
                "V10_FONT_CATALOG",
                "storage:update-items",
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
            ]
            for rm in required_markers:
                if rm not in code:
                    print(f"❌ 3. preload.js 缺失关键标记: {rm}")
                    ok = False

            forbidden_leaks = [
                "__ag_i18n_observer",
                "V9_DIGIT_REGEXES",
                "EXEMPT_LOWER_SET",
                "mkLangBtn",
                "setRuntimeUiLang",
                "极速免审核",
                "急速免审核",
            ]
            leaked = [b for b in forbidden_leaks if b in code]
            if leaked:
                print(f"❌ 3. preload.js 检测到已移除的旧汉化残留: {leaked}")
                ok = False
            else:
                print(f"✔ 3. preload.js {PATCH_DISPLAY} 全量增强标记与旧汉化零残留校验: PASS")

    # 校验 patch_user 个人定制层与配额条 + 可选扩展字体检测
    user_ok = True
    for uf in ("config.json", "custom.css", "custom.js"):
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
    mirror_required.extend(os.path.join(RUNTIME_DIR, "src", "plugins", fn) for fn in RUNTIME_SRC_PLUGINS)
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
        try:
            with open(IDE_ARGV_PATH, "r", encoding="utf-8") as f:
                ide_cfg = f.read()
            m_loc = re.search(r'"locale"\s*:\s*"([^"]+)"', ide_cfg)
            loc_val = m_loc.group(1) if m_loc else "默认/未指定"
            print(f"ℹ 6. Antigravity IDE locale 配置: {loc_val}（整合包不改动官方语言设置）")
        except Exception as exc:
            print(f"ℹ 6. 读取 ~/.antigravity-ide/argv.json 失败: {exc}")
    else:
        print("ℹ 6. 未检测到 ~/.antigravity-ide/argv.json（整合包不改动官方语言设置）")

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
        print(f"当前补丁状态    : 已安装 Antigravity 主题美化与增强整合包 {PATCH_DISPLAY if PATCH_BUILD_ID == installed_ver else ''} ({installed_ver or 'unknown'})".strip())
    elif "__antigravity_zh_v10_installed" in preload_code:
        print(f"当前补丁状态    : 已安装旧版补丁 ({installed_ver or 'v1.1/v1.0'})（可运行 install 升级至 {PATCH_DISPLAY}）")
    elif "__antigravity_zh_v9_installed" in preload_code:
        print(f"当前补丁状态    : 已安装旧版 V9/v0.9 补丁（可运行 install 升级至 {PATCH_DISPLAY}）")
    else:
        print("当前补丁状态    : 官方原版（未安装增强整合包）")
    cs_res = subprocess.run(["codesign", "-v", APP_PATH], capture_output=True, text=True)
    print(f"codesign 状态   : {'PASS' if cs_res.returncode == 0 else 'FAIL'}")


def main():
    parser = argparse.ArgumentParser(description=f"Antigravity 2.0 深度融合主题美化与功能增强补丁管理工具 ({PATCH_DISPLAY})")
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
