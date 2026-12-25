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