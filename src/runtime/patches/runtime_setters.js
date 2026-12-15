    function setRuntimeUiLang(nextUiLang, persist = true) {
      const normalized = !HAS_LOCALE_PACK || String(nextUiLang || '').trim().toLowerCase() === 'en' ? 'en' : 'target';
      const prev = isUiEnglish() ? 'en' : 'target';
      window.__ag_runtime_ui_lang = normalized;
      window.__ag_host_ui_lang = normalized;
      v10WriteStorage(V10_STORAGE_KEYS.uiLang.ls, normalized);
      if (document.documentElement) {
        document.documentElement.setAttribute('data-ag-lang', isUiEnglish() ? 'en' : INSTALLED_LOCALE);
      }
      hideThemeBtnTooltip(false);
      if (prev !== normalized && typeof window.__ag_apply_i18n_dom_state === 'function') {
        window.__ag_apply_i18n_dom_state();
      }
      refreshSelfOwnedUiLang();
      if (!IS_SWARM_PLUGIN_FRAME && V10_IPC && typeof V10_IPC.send === 'function') {
        try {
          V10_IPC.send('v10:ui-lang:set', normalized);
        } catch (e) {}
      }
      v10DispatchCustomEvent('__ag_v10_lang_changed', normalized);
      if (persist) {
        if (typeof window.__agSetUiLang === 'function') {
          try {
            window.__agSetUiLang(normalized);
          } catch (e) {}
        }
        schedulePresetPersist('uiLang', normalized);
      }
    }
    window.__ag_set_ui_lang_fn = setRuntimeUiLang;

    function setRuntimeDarkPreset(nextPreset, persist = true) {
      const normalized = resolveNormalizedDarkPreset(nextPreset);
      window.__ag_runtime_dark_preset = normalized;
      v10WriteStorage('theme-dark-flavor', normalized);
      syncChuanbanPreset();
      if (typeof window.__ag_sync_warm_night_btn_fn === 'function') {
        window.__ag_sync_warm_night_btn_fn();
      }
      if (persist) {
        if (typeof window.__agSetDarkPreset === 'function') {
          try {
            window.__agSetDarkPreset(normalized);
          } catch (e) {}
        }
        schedulePresetPersist('dark', normalized);
      }
    }

    function setRuntimeLightPreset(nextPreset, persist = true) {
      const normalized = resolveNormalizedLightPreset(nextPreset);
      window.__ag_runtime_light_preset = normalized;
      v10WriteStorage('theme-color-flavor', normalized);
      syncChuanbanPreset();
      if (typeof window.__ag_sync_warm_night_btn_fn === 'function') {
        window.__ag_sync_warm_night_btn_fn();
      }
      if (persist) {
        if (typeof window.__agSetLightPreset === 'function') {
          try {
            window.__agSetLightPreset(normalized);
          } catch (e) {}
        }
        schedulePresetPersist('light', normalized);
      }
    }