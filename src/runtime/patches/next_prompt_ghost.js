        if (boxCid === cid) {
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
        return ta.value.replace(/[\u200b-\u200d\ufeff\s]/g, '');
      }
      const ed = box.matches && box.matches('[contenteditable="true"]') ? box : box.querySelector?.('[contenteditable="true"]');
      if (ed) {
        return String(ed.textContent || ed.innerText || '').replace(/[\u200b-\u200d\ufeff\s]/g, '');
      }
      return String(box.textContent || '').replace(/[\u200b-\u200d\ufeff\s]/g, '');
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
      if (
        conv.querySelector?.(
          'button[data-testid*="approve"], button[data-testid*="reject"], [data-testid*="tool-approval"], [data-testid*="command-approval"], ' +
          '[data-testid="inline-permission-card"], [data-testid="interaction-takeover-card"], [data-testid^="inline-permission-scope-"], ' +
          '[data-testid^="inline-card-option-"], [data-testid="ask-question-header-text"], [data-testid="ask-question-option"], [data-testid="subagent-approve"]'
        )
      ) {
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

  function computeNpSnippetHash(text) {
    let h = 2166136261;
    const s = String(text || '');
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return (h >>> 0).toString(36);
  }

  function computeConversationTurnSig(box, cid) {
    const m = metricsById && metricsById[cid] ? metricsById[cid] : null;
    const stepPart = m ? String(m.sig || m.stepCount || m.lastStepIdx || m.updatedAt || m.totalTokens || '') : '';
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
          tailSnippet = String(turns[domCount - 1]?.textContent || '').trim().slice(-80);
        }
      }
    } catch {}
    const tailHash = tailSnippet ? computeNpSnippetHash(tailSnippet) : '0';
    return `${stepPart}|${domCount}|${tailHash}`;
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
    computeConversationTurnSig,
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
      if (!npState.visible && !readNextPromptEnabled()) return;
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
  }