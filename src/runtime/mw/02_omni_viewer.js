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

