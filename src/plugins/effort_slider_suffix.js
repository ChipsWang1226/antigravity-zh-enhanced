
  window.__agCodexSliderAllowIdeProxy = false;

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
})(typeof ctx !== 'undefined' ? ctx : undefined);