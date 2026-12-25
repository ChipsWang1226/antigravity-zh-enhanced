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
      return agDetectActiveConvId(true);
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
        if (txt && !/^(Select|Choose|Projects?|选择项目|切换项目|選擇專案|切換專案|專案)$/i.test(txt)) return txt.slice(0, 60);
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
        if (fVis('[data-testid="inline-card-submit"], [data-testid="inline-card-next"], [data-testid="inline-card-freeform-submit"], [data-testid^="inline-card-option-"]', card)) return mk('review', '审查需求待确认');
      }
      if (fVis('[data-testid="webview-prompt-card"], [data-testid="declared-permissions-modal"], [data-testid="computer-permissions-card"], [data-testid="external-link-confirm-modal"], [data-testid="toast-permission"]')) {
        return mk('permission', '操作权限待确认');
      }
      for (const box of qVisAll('[data-testid="artifact-card"], [data-testid="bubble-artifact-card"], [data-testid="changed-files-card"]')) {
        for (const btn of qVisAll('button', box)) {
          if (/^(Proceed|Approve|Allow|继续|批准|允许|确认|繼續|核准|允許|確認)(\s*•.*)?$/i.test(String(btn.textContent || '').trim())) {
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
      if (t.closest('[data-testid="inline-permission-allow"], [data-testid^="inline-permission-scope-"], [data-testid="inline-permission-deny"], [data-testid="inline-card-submit"], [data-testid="inline-card-skip"], [data-testid="inline-card-dismiss"], [data-testid="inline-card-freeform-submit"], [data-testid^="inline-card-option-"], [data-testid="subagent-approve"], [data-testid="subagent-deny"], [data-testid="interaction-continue-button"], [data-testid="interaction-skip-button"], [data-testid="ask-question-option"], [data-testid="ask-question-dismiss-button"], [data-testid="webview-prompt-ok"], [data-testid="webview-prompt-cancel"], [data-testid="declared-permissions-confirm"], [data-testid="declared-permissions-next"], [data-testid="computer-permissions-continue"], [data-testid="external-link-confirm-open"], [data-testid="external-link-confirm-cancel"]')) return true;
      const btn = t.closest('button');
      if (btn && btn.closest && btn.closest('[data-testid="artifact-card"], [data-testid="bubble-artifact-card"], [data-testid="changed-files-card"]')) {
        return /^(Proceed|Approve|Allow|Reject|Deny|Skip|继续|批准|允许|拒绝|跳过|确认|繼續|核准|允許|拒絕|略過|確認)(\s*•.*)?$/i.test(String(btn.textContent || '').trim());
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

    function syncThinkingTransition(cidOverride) {
      const thinking = isThinkingNow();
      const cid = cidOverride !== undefined ? cidOverride : detectConvId();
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

    function syncConvChanged(cidOverride) {
      const next = cidOverride !== undefined ? cidOverride : detectConvId();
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

    let nekoResizeRaf = 0;
    const onCompStart = () => { st.composing = true; };
    const onCompEnd = () => { st.composing = false; };
    const onVisChange = () => { if (document.hidden) suspendAudioNow(); else void refreshNekoState(false); };
    const onWinResize = () => {
      if (nekoResizeRaf) return;
      nekoResizeRaf = requestAnimationFrame(() => {
        nekoResizeRaf = 0;
        applyPosition();
      });
    };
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
      if (st.disposed || document.hidden || getPrefs().nekoAssistant === false) return;
      if (!document.getElementById(NEKO_ROOT_ID) && st.booted) mountNekoWidget();
      pollTick += 1;
      const cid = detectConvId();
      const switched = syncConvChanged(cid);
      syncReviewAlert();
      syncThinkingTransition(cid);
      updatePoseDom();
      if (!switched && pollTick % 4 === 0) {
        const busy = isThinkingNow();
        void refreshNekoState(busy);
      }
    }, 500);

    cleanups.push(() => {
      st.disposed = true;
      if (st.pollTimer) { clearInterval(st.pollTimer); st.pollTimer = null; }
      if (nekoResizeRaf) { cancelAnimationFrame(nekoResizeRaf); nekoResizeRaf = 0; }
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

