  function ensureStylesAtEndOfHead() {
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
  }