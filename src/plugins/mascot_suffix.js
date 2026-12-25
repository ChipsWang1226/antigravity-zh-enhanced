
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
  let primaryComposerEl = null;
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
            const looksLikeQueue = /排队发送消息|Queued|智能体完成工作后发送|佇列|代理完成後傳送/i.test(txt) || Boolean(prev.querySelector?.('button, [role="button"], [data-testid*="queue" i]'));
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
    primaryComposerEl = null;
    try { document.documentElement.removeAttribute('data-ag-cs-has-crab'); } catch (_) {}
  }

  function syncMascot() {
    if (disposed) return;
    if (currentMode === 'off') { unmountRig(); return; }
    const card = findPrimaryCard();
    if (!card) { unmountRig(); return; }
    primaryComposerEl = card.closest('[data-testid="agent-input-box"], [id="antigravity.agentSidePanelInputBox"], .surface-composer') || card;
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
    syncTimer = setTimeout(() => { syncTimer = null; syncMascot(); }, 150);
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

  let hoverRectCache = null;
  let hoverRectCacheEl = null;
  let hoverRectCacheTs = 0;
  let hoverMoveRaf = 0;
  let lastPointerX = 0;
  let lastPointerY = 0;
  const onPointerMoveQueuedPass = (ev) => {
    if (!stageEl) return;
    const targetEl = anchorHoverEl;
    if (!targetEl || !targetEl.isConnected) {
      hoverRectCache = null;
      hoverRectCacheEl = null;
      if (stageEl.hasAttribute('data-ag-mascot-pass')) stageEl.removeAttribute('data-ag-mascot-pass');
      return;
    }
    lastPointerX = ev.clientX;
    lastPointerY = ev.clientY;
    if (hoverMoveRaf) return;
    hoverMoveRaf = requestAnimationFrame(() => {
      hoverMoveRaf = 0;
      if (!stageEl || !anchorHoverEl || !anchorHoverEl.isConnected) return;
      const now = Date.now();
      if (!hoverRectCache || hoverRectCacheEl !== anchorHoverEl || now - hoverRectCacheTs > 180) {
        hoverRectCacheEl = anchorHoverEl;
        hoverRectCache = anchorHoverEl.getBoundingClientRect();
        hoverRectCacheTs = now;
      }
      const r = hoverRectCache;
      const insideBody = lastPointerX >= r.left && lastPointerX <= r.right && lastPointerY >= r.top + 8 && lastPointerY <= r.bottom;
      stageEl.toggleAttribute('data-ag-mascot-pass', insideBody);
    });
  };
  document.addEventListener('pointermove', onPointerMoveQueuedPass, { passive: true });

  const MASCOT_SKIP_SEL = '.ag-cs-crab, [data-ag-owned="1"], [data-markdown-root], pre, code, .monaco-editor, .xterm';
  const MASCOT_INTEREST_SEL = '[data-testid="agent-input-box"], [id="antigravity.agentSidePanelInputBox"], .surface-composer, .surface-composer-card, [data-testid="model-selector-trigger"], [data-testid="input-cancel-button"], [data-testid="stop-button"], [data-testid="model-selector-panel"], [data-testid="slash-command-menu"], [data-testid="permissions-menu"], [data-testid="interaction-takeover-card"], [data-testid*="queue" i]';
  function isMascotRelevantNode(n) {
    if (!n || n.nodeType !== 1) return false;
    if (n.matches && n.matches(MASCOT_INTEREST_SEL)) return true;
    return Boolean(n.firstElementChild && n.querySelector && n.querySelector(MASCOT_INTEREST_SEL));
  }
  const onMascotVisChange = () => {
    if (!disposed && !document.hidden) {
      hoverRectCache = null;
      scheduleSync();
    }
  };
  document.addEventListener('visibilitychange', onMascotVisChange);
  function startMascotBoot() {
    if (disposed) return;
    if (typeof MutationObserver === 'function' && document.body && !observer) {
      observer = new MutationObserver((muts) => {
        if (document.hidden) return;
        let relevant = false;
        const compParent = primaryComposerEl && primaryComposerEl.isConnected ? primaryComposerEl.parentElement : null;
        for (let i = 0; i < muts.length; i++) {
          const m = muts[i];
          const t = m.target;
          if (t && typeof t.closest === 'function' && t.closest(MASCOT_SKIP_SEL)) continue;
          if (m.type === 'attributes') {
            if (t === document.documentElement || t === document.body || (t && t.matches && t.matches(MASCOT_INTEREST_SEL))) {
              relevant = true;
              break;
            }
            continue;
          }
          if (!anchorCard || !anchorCard.isConnected || !primaryComposerEl || !primaryComposerEl.isConnected) {
            relevant = true;
            break;
          }
          if (
            t &&
            t.nodeType === 1 &&
            (t === anchorCard ||
              anchorCard.contains(t) ||
              t === primaryComposerEl ||
              primaryComposerEl.contains(t) ||
              (compParent && t === compParent))
          ) {
            relevant = true;
            break;
          }
          const added = m.addedNodes;
          for (let j = 0; j < added.length; j++) {
            if (isMascotRelevantNode(added[j])) { relevant = true; break; }
          }
          if (relevant) break;
          const removed = m.removedNodes;
          for (let k = 0; k < removed.length; k++) {
            if (isMascotRelevantNode(removed[k])) { relevant = true; break; }
          }
          if (relevant) break;
        }
        if (relevant) {
          hoverRectCache = null;
          scheduleSync();
        }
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
    if (hoverMoveRaf) { cancelAnimationFrame(hoverMoveRaf); hoverMoveRaf = 0; }
    if (observer) { try { observer.disconnect(); } catch (_) {} observer = null; }
    document.removeEventListener('__ag_v10_addon_prefs_sync', onPrefsSync);
    document.removeEventListener('visibilitychange', onMascotVisChange);
    document.removeEventListener('contextmenu', onPetContext, true);
    document.removeEventListener('pointermove', onPointerMoveQueuedPass, true);
    document.removeEventListener('pointermove', onPointerMoveQueuedPass);
    unmountRig();
    try { window.__agDualMascotRig?.dispose?.(document); } catch (_) {}
    try { document.getElementById(STYLE_ID)?.remove?.(); } catch (_) {}
  });
})(typeof ctx !== 'undefined' ? ctx : undefined);