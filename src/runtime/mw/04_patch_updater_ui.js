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
    title.textContent = en ? 'Antigravity Theme Suite Update' : 'Antigravity 整合包增强更新';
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
      const targetUrl = state.info?.releasePageUrl || 'https://github.com/ChipsWang1226/antigravity-theme-suite/releases';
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
          const existingBadge = document.getElementById(SIDEBAR_BADGE_ID);
          const navAppearEl =
            document.querySelector('[data-testid="settings-nav-item-Appearance"]') ||
            document.querySelector('[data-testid="settings-nav-item-appearance"]');
          const navReady = !navAppearEl || Boolean(navAppearEl.querySelector('[data-ag-patch-nav-dot="1"]'));
          if (existingBadge && existingBadge.isConnected && navReady) return;
          badgeObsTimer = setTimeout(() => {
            badgeObsTimer = null;
            syncPatchUpdateBadges();
          }, 300);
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

