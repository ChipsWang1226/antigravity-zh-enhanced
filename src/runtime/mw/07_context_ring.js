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
      return agDetectActiveConvId(true);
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
          const isUsageHdr = /^(Usage|Quota|用量|配額|配额|模型配額|模型配额)$/i.test(txt);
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

    let ringPanelPresent = Boolean(document.querySelector('[data-testid="context-usage-panel"]'));
    const nodeHasRingPanel = (node) => {
      if (!node || node.nodeType !== 1) return false;
      if (node.getAttribute && node.getAttribute('data-testid') === 'context-usage-panel') return true;
      return Boolean(node.firstElementChild && node.querySelector && node.querySelector('[data-testid="context-usage-panel"]'));
    };
    const mo = new MutationObserver((muts) => {
      if (!isRingOn()) return;
      let sawPanel = false;
      let panelTouched = false;
      for (let i = 0; i < muts.length; i++) {
        const m = muts[i];
        const t = m.target;
        if (
          ringPanelPresent &&
          t &&
          t.nodeType === 1 &&
          typeof t.closest === 'function' &&
          !t.closest(`#${BOX_ID}`) &&
          t.closest('[data-ag-ctx-enhanced-popup="1"], [data-testid="context-usage-panel"]')
        ) {
          panelTouched = true;
        }
        const added = m.addedNodes;
        for (let j = 0; j < added.length; j++) {
          if (nodeHasRingPanel(added[j])) {
            ringPanelPresent = true;
            sawPanel = true;
            break;
          }
        }
        if (sawPanel) break;
        const removed = m.removedNodes;
        for (let k = 0; k < removed.length; k++) {
          if (nodeHasRingPanel(removed[k])) {
            ringPanelPresent = Boolean(document.querySelector('[data-testid="context-usage-panel"]'));
            break;
          }
        }
      }
      if (sawPanel || (ringPanelPresent && (panelTouched || !document.getElementById(BOX_ID)))) {
        if (sawPanel || document.querySelector('[data-testid="context-usage-panel"]')) {
          scheduleScan();
        } else {
          ringPanelPresent = false;
        }
      }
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

