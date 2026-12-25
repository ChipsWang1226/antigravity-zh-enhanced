    syncPreset: syncChuanbanPreset,
    ensureMetricsPill,
    onCleanup(fn) {
      if (typeof fn === 'function') {
        window.__ag_cleanup_fns.push(fn);
      }
    }
  };

  const V10_WEBFRAME =
    typeof electron_1 !== 'undefined' && electron_1 && electron_1.webFrame ? electron_1.webFrame : null;

  function runUserCustomJsInMainWorld(jsCode, jsHash) {
    if (IS_SWARM_PLUGIN_FRAME) return;
    if (typeof window !== 'undefined' && window.top !== undefined && window.top !== window) return;
    if (!ENABLED || MODULES.customJs === false) return;
    const codeStr = typeof jsCode === 'string' ? jsCode : '';
    if (!codeStr.trim()) return;
    window.__ag_v10_last_custom_js_hash = jsHash || '';

    const payloadArgs = [
      String(PATCH_VERSION || '__PATCH_BUILD_ID__'),
      Object.assign({}, boot.config || {}, {
        preset: window.__ag_runtime_light_preset || DEFAULT_PRESET,
        darkPreset: window.__ag_runtime_dark_preset || DEFAULT_DARK_PRESET,
        enabled: ENABLED
      }),
      MODULES,
      Array.isArray(boot.installedEditors) ? boot.installedEditors : [],
      codeStr
    ];
    const wrappedScript = `(function(patchVer, ctxConfig, ctxModules, ctxEditors, userCode) {
      try {
        if (Array.isArray(window.__ag_v10_main_cleanup_fns) && window.__ag_v10_main_cleanup_fns.length > 0) {
          var prevMainCleanups = window.__ag_v10_main_cleanup_fns.splice(0, window.__ag_v10_main_cleanup_fns.length);
          for (var i = 0; i < prevMainCleanups.length; i++) {
            try { if (typeof prevMainCleanups[i] === 'function') prevMainCleanups[i](); } catch (e) {}
          }
        }
        window.__ag_v10_main_cleanup_fns = [];
        if (!window.__ag_metrics_by_id || typeof window.__ag_metrics_by_id !== 'object') {
          window.__ag_metrics_by_id = Object.create(null);
        }
        if (!window.__ag_v10_main_bridges_installed) {
          window.__ag_v10_main_bridges_installed = true;
          if (typeof window.__ag_open_token_analytics_tab !== 'function') {
            window.__ag_open_token_analytics_tab = function () {
              try { document.dispatchEvent(new CustomEvent('__ag_v10_open_token_analytics')); } catch (e) {}
            };
          }
          if (typeof window.__ag_render_metrics !== 'function') {
            window.__ag_render_metrics = function (payload) {
              try {
                if (payload && typeof payload === 'object') {
                  document.dispatchEvent(new CustomEvent('__ag_v10_remote_metrics_push', { detail: payload }));
                }
              } catch (e) {}
            };
          }
          document.addEventListener('__ag_v10_metrics_sync', function (ev) {
            var d = ev && ev.detail;
            var p = d && d.payload ? d.payload : d;
            if (p && typeof p === 'object') {
              var cid = String(p.cascadeId || '').trim().toLowerCase();
              if (cid) window.__ag_metrics_by_id[cid] = p;
              if (d && d.primaryLastMetrics !== undefined) {
                window.__ag_last_metrics = d.primaryLastMetrics;
              } else {
                window.__ag_last_metrics = p;
              }
            }
          });
          document.addEventListener('__ag_v10_lang_changed', function () {
            if (typeof window.__ag_rerender_quota_bar_fn === 'function') {
              try { window.__ag_rerender_quota_bar_fn(); } catch (e) {}
            }
          });
          if (!window.__ag_v10_addon_pending) window.__ag_v10_addon_pending = Object.create(null);
          if (typeof window.__ag_v10_addon_seq !== 'number') window.__ag_v10_addon_seq = 0;
          if (!window.__ag_v10_native_res_bound) {
            window.__ag_v10_native_res_bound = true;
            document.addEventListener('__ag_v10_addon_res', function (ev) {
              try {
                var msg = typeof ev.detail === 'string' ? JSON.parse(ev.detail) : ev.detail;
                if (!msg || typeof msg !== 'object') return;
                var entry = window.__ag_v10_addon_pending && window.__ag_v10_addon_pending[msg.id];
                if (!entry) return;
                delete window.__ag_v10_addon_pending[msg.id];
                clearTimeout(entry.timer);
                entry.resolve(msg.ok ? msg.result : { ok: false, error: msg.error || 'addon-ipc-error' });
              } catch (e) {}
            });
          }
        }
        var mainCtx = {
          version: patchVer,
          preset: ctxConfig.preset || 'native',
          darkPreset: ctxConfig.darkPreset || 'onyx',
          config: ctxConfig,
          modules: ctxModules,
          features: ctxModules,
          installedEditors: ctxEditors,
          get metrics() { return window.__ag_last_metrics || null; },
          invokeAddon: function (channel, payload, timeoutMs) {
            return new Promise(function (resolve) {
              var ch = String(channel || '');
              if (ch !== 'v10:inline-diff:read' && ch !== 'v10:omni:rpc' && ch.indexOf('v10:addon:') !== 0) {
                resolve({ ok: false, error: 'invalid-addon-channel' });
                return;
              }
              var id = ++window.__ag_v10_addon_seq;
              var ms = Number(timeoutMs) > 0 ? Number(timeoutMs) : 8000;
              var timer = setTimeout(function () {
                if (window.__ag_v10_addon_pending) delete window.__ag_v10_addon_pending[id];
                resolve({ ok: false, error: 'timeout' });
              }, ms);
              window.__ag_v10_addon_pending[id] = { resolve: resolve, timer: timer };
              try {
                document.dispatchEvent(new CustomEvent('__ag_v10_addon_req', {
                  detail: JSON.stringify({ id: id, channel: ch, payload: payload === undefined ? null : payload })
                }));
              } catch (err) {
                delete window.__ag_v10_addon_pending[id];
                clearTimeout(timer);
                resolve({ ok: false, error: String(err && err.message || err) });
              }
            });
          },
          getAddonPrefs: function () {
            try {
              var raw = localStorage.getItem('ag-patch-addons-v1');
              if (raw) return Object.assign({ mascot: 'crab', mascotLastOn: 'crab', mascotDrag: 'default', nekoAssistant: true, contextObserver: true, contextRingEnhance: true, ambient: 'off', ambientLastOn: 'snow', ambientScope: 'column', effortSlider: true, inlineDiff: true, omniViewer: true }, window.__ag_v10_addon_prefs_cache || {}, JSON.parse(raw));
            } catch (e) {}
            return Object.assign({ mascot: 'crab', mascotLastOn: 'crab', mascotDrag: 'default', nekoAssistant: true, contextObserver: true, contextRingEnhance: true, ambient: 'off', ambientLastOn: 'snow', ambientScope: 'column', effortSlider: true, inlineDiff: true, omniViewer: true }, window.__ag_v10_addon_prefs_cache || {});
          },
          setAddonPrefs: function (patch) {
            try {
              document.dispatchEvent(new CustomEvent('__ag_v10_addon_prefs_set', { detail: JSON.stringify(patch || {}) }));
            } catch (e) {}
          },
          onCleanup: function (fn) {
            if (typeof fn === 'function') window.__ag_v10_main_cleanup_fns.push(fn);
          }
        };
        window.__ag_v10_invoke_native = mainCtx.invokeAddon;
        window.__ag_v10_get_addon_prefs = mainCtx.getAddonPrefs;
        window.__ag_v10_set_addon_prefs = mainCtx.setAddonPrefs;
        var userFn = new Function('ctx', 'boot', userCode);
        userFn(mainCtx, mainCtx);
      } catch (err) {
        if (typeof console !== 'undefined' && console.error) {
          console.error('[Antigravity Patch] Error in patch_user/custom.js:', err);
        }
      }
    }).apply(null, ${JSON.stringify(payloadArgs)});`;

    if (V10_WEBFRAME && typeof V10_WEBFRAME.executeJavaScript === 'function') {
      try {
        Promise.resolve(V10_WEBFRAME.executeJavaScript(wrappedScript)).catch(() => {});
        return;
      } catch (e) {}
    }
    try {
      new Function(wrappedScript)();
    } catch (err) {
      if (typeof console !== 'undefined' && console.error) {
        console.error('[Antigravity V10] Fallback custom.js error:', err);
      }
    }
  }
  window.__ag_run_user_custom_js_fn = runUserCustomJsInMainWorld;

  if (!IS_SWARM_PLUGIN_FRAME && typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
    const onOpenTaBridge = () => {
      if (typeof window.__ag_open_token_analytics_tab === 'function') {
        try {
          window.__ag_open_token_analytics_tab();
        } catch (e) {}
      }
    };
    const onRemoteMetricsBridge = (ev) => {
      const payload = ev && ev.detail;
      if (payload && typeof payload === 'object' && typeof window.__ag_render_metrics === 'function') {
        try {
          window.__ag_render_metrics(payload);
        } catch (e) {}
      }
    };
    const onAddonReqBridge = (ev) => {
      try {
        const req = typeof ev.detail === 'string' ? JSON.parse(ev.detail) : ev.detail;
        if (!req || typeof req !== 'object') return;
        const ch = String(req.channel || '');
        const reqId = req.id;
        if (ch !== 'v10:inline-diff:read' && ch !== 'v10:omni:rpc' && !ch.startsWith('v10:addon:') && !ch.startsWith('v10:patch-update:')) {
          v10DispatchCustomEvent('__ag_v10_addon_res', JSON.stringify({ id: reqId, ok: false, error: 'forbidden-channel' }));
          return;
        }
        if (!V10_IPC || typeof V10_IPC.invoke !== 'function') {
          v10DispatchCustomEvent('__ag_v10_addon_res', JSON.stringify({ id: reqId, ok: false, error: 'ipc-unavailable' }));
          return;
        }
        Promise.resolve(V10_IPC.invoke(ch, req.payload)).then(
          (result) => {
            v10DispatchCustomEvent('__ag_v10_addon_res', JSON.stringify({ id: reqId, ok: true, result }));
          },
          (err) => {
            v10DispatchCustomEvent('__ag_v10_addon_res', JSON.stringify({ id: reqId, ok: false, error: String((err && err.message) || err || 'ipc-error') }));
          }
        );
      } catch (e) {}
    };
    const onAddonPrefsSetBridge = (ev) => {
      try {
        const patch = typeof ev.detail === 'string' ? JSON.parse(ev.detail) : ev.detail;
        if (patch && typeof patch === 'object' && typeof window.__agSetAddonPrefs === 'function') {
          window.__agSetAddonPrefs(patch, true);
        }
      } catch (e) {}
    };
    const onPatchUpdatePrefsSetBridge = (ev) => {
      try {
        const patch = typeof ev.detail === 'string' ? JSON.parse(ev.detail) : ev.detail;
        if (patch && typeof patch === 'object' && typeof window.__agSetPatchUpdatePrefs === 'function') {
          window.__agSetPatchUpdatePrefs(patch, true);
        }
      } catch (e) {}
    };
    const onPatchUpdateStatusSyncBridge = (ev) => {
      try {
        const info = typeof ev.detail === 'string' ? JSON.parse(ev.detail) : ev.detail;
        if (info && typeof info === 'object') {
          window.__ag_v10_last_patch_update = info;
          if (typeof window.__ag_sync_font_rows_fn === 'function') {
            window.__ag_sync_font_rows_fn();
          }
        }
      } catch (e) {}
    };
    document.addEventListener('__ag_v10_open_token_analytics', onOpenTaBridge);
    document.addEventListener('__ag_v10_remote_metrics_push', onRemoteMetricsBridge);
    document.addEventListener('__ag_v10_addon_req', onAddonReqBridge);
    document.addEventListener('__ag_v10_addon_prefs_set', onAddonPrefsSetBridge);
    document.addEventListener('__ag_v10_patch_update_prefs_set', onPatchUpdatePrefsSetBridge);
    document.addEventListener('__ag_v10_patch_update_status', onPatchUpdateStatusSyncBridge);
    window.__ag_cleanup_fns.push(() => {
      try {
        document.removeEventListener('__ag_v10_open_token_analytics', onOpenTaBridge);
        document.removeEventListener('__ag_v10_remote_metrics_push', onRemoteMetricsBridge);
        document.removeEventListener('__ag_v10_addon_req', onAddonReqBridge);
        document.removeEventListener('__ag_v10_addon_prefs_set', onAddonPrefsSetBridge);
        document.removeEventListener('__ag_v10_patch_update_prefs_set', onPatchUpdatePrefsSetBridge);
        document.removeEventListener('__ag_v10_patch_update_status', onPatchUpdateStatusSyncBridge);
      } catch (e) {}
    });
  }

  if (!IS_SWARM_PLUGIN_FRAME && V10_IPC && typeof V10_IPC.on === 'function') {
    const onMetricsUpdateIpc = (_ev, payload) => {
      if (payload && typeof payload === 'object') {
        if (typeof window.__ag_render_metrics === 'function') {
          try {
            window.__ag_render_metrics(payload);
          } catch (e) {}
        }
        v10DispatchCustomEvent('__ag_v10_metrics_sync', {
          payload,
          primaryLastMetrics: window.__ag_last_metrics || null
        });
      }
    };
    const onUserConfigUpdatedIpc = (_ev, nextBundle) => {
      if (!nextBundle || typeof nextBundle !== 'object') return;
      try {
        if (nextBundle.enabled === false) {
          if (typeof window.__ag_set_next_prompt_enabled === 'function') {
            try { window.__ag_set_next_prompt_enabled(false, false); } catch (e) {}
          }
          window.__ag_v10_last_patch_update = null;
          v10DispatchCustomEvent('__ag_v10_patch_update_module_sync', JSON.stringify({ enabled: false }));
          const cleanupMainWorldScript = `(function() {
            try {
              if (typeof window.__ag_native_mw_cleanup === 'function') window.__ag_native_mw_cleanup();
            } catch (e) {}
            try {
              if (Array.isArray(window.__ag_v10_main_cleanup_fns)) {
                var list = window.__ag_v10_main_cleanup_fns.splice(0, window.__ag_v10_main_cleanup_fns.length);
                for (var i = 0; i < list.length; i++) {
                  try { if (typeof list[i] === 'function') list[i](); } catch (e) {}
                }
              }
            } catch (e) {}
          })();`;
          if (V10_WEBFRAME && typeof V10_WEBFRAME.executeJavaScript === 'function') {
            try { Promise.resolve(V10_WEBFRAME.executeJavaScript(cleanupMainWorldScript)).catch(() => {}); } catch (e) {}
          } else {
            try { new Function(cleanupMainWorldScript)(); } catch (e) {}
          }
          try {
            if (Array.isArray(window.__ag_cleanup_fns) && window.__ag_cleanup_fns.length > 0) {
              const fns = window.__ag_cleanup_fns.splice(0, window.__ag_cleanup_fns.length);
              for (let i = 0; i < fns.length; i++) {
                try { if (typeof fns[i] === 'function') fns[i](); } catch (e) {}
              }
            }
          } catch (e) {}
          try {
            ['ag-font-faces', 'ag-custom-fonts', 'ag-ui-widgets', 'ag-user-theme-vars', 'antigravity-user-custom-style', 'ag-v10-font-override', 'ag-live-metrics-tooltip', 'ag-theme-btn-tooltip', 'ag-np-ghost-bar', 'ag-swarm-google-fonts', 'ag-google-sans-flex-fonts'].forEach((id) => {
              const el = document.getElementById(id);
              if (el) el.remove();
            });
            document.querySelectorAll('[data-ag-patch-settings-drawer="1"], [data-ag-sys-follow-row="1"], [data-ag-lang-row="1"], button[data-ag-warm-night-btn], button[data-ag-morandi-btn], button[data-ag-cosmos-btn], button[data-ag-cosmos-dark-btn], #ag-live-metrics-pill, .ag-live-metrics-pill, [data-ag-metrics-pill], svg[data-ag-agy-logo="1"], svg[data-ag-claude-spark="1"]').forEach((el) => el.remove());
            if (document.documentElement) {
              ['data-ag-preset', 'data-ag-dark-preset', 'data-ag-theme-mode', 'data-ag-cosmos-active', 'data-ag-ctx-ring-enhance', 'data-ag-lang', 'data-ag-suppress-native-tt'].forEach((attr) => {
                document.documentElement.removeAttribute(attr);
              });
            }
          } catch (e) {}
          if (typeof restoreNativeSurfaces === 'function') {
            try { restoreNativeSurfaces(); } catch (e) {}
          }
          window.__ag_runtime_disabled_hot = true;
          return;
        }
        if (window.__ag_runtime_disabled_hot) return;
        if (nextBundle.modules && typeof nextBundle.modules === 'object') {
          Object.assign(MODULES, nextBundle.modules, {
            googleFonts: false,
            coldBootHealer: false,
            cdpAutoRelaunch: false
          });
        }
        if (Array.isArray(nextBundle.installedEditors)) {
          boot.installedEditors = nextBundle.installedEditors;
        }
        if (Array.isArray(nextBundle.customFonts)) {
          V10_CUSTOM_FONTS = nextBundle.customFonts;
        }
        if (nextBundle.config && typeof nextBundle.config === 'object') {
          boot.config = Object.assign({}, boot.config || {}, nextBundle.config, { modules: MODULES });
        }
        if (typeof nextBundle.defaultAmbient === 'string') {
          DEFAULT_AMBIENT = normalizeAmbientEffect(nextBundle.defaultAmbient);
          boot.defaultAmbient = DEFAULT_AMBIENT;
          v10DispatchCustomEvent('__ag_v10_addon_prefs_sync', JSON.stringify(window.__agReadAddonPrefs()));
        }
        if (typeof nextBundle.rehydrateEnabled === 'boolean') {
          boot.rehydrateEnabled = nextBundle.rehydrateEnabled;
        }
        if (typeof nextBundle.nextPromptHasApiKey === 'boolean') {
          boot.nextPromptHasApiKey = nextBundle.nextPromptHasApiKey;
        }
        if (typeof nextBundle.nextPromptModel === 'string' && nextBundle.nextPromptModel) {
          boot.nextPromptModel = nextBundle.nextPromptModel;
        }
        if (MODULES.nextPrompt === false && typeof window.__ag_set_next_prompt_enabled === 'function') {
          window.__ag_set_next_prompt_enabled(false, false);
        }
        THEME_VARS = nextBundle.themeVars && typeof nextBundle.themeVars === 'object' ? nextBundle.themeVars : {};
        DARK_THEME_VARS = nextBundle.darkThemeVars && typeof nextBundle.darkThemeVars === 'object' ? nextBundle.darkThemeVars : {};
        applyThemeVars(THEME_VARS, DARK_THEME_VARS);
        CUSTOM_CSS_TEXT = typeof nextBundle.customCss === 'string' ? nextBundle.customCss : '';
        applyUserCustomCss(CUSTOM_CSS_TEXT);
        syncChuanbanPreset();
        applyV10FontOverrideStyle(readV10FontPrefs());
        v10DispatchCustomEvent('__ag_v10_patch_update_module_sync', JSON.stringify({ enabled: MODULES.patchUpdateCheck !== false }));
        if (typeof window.__ag_sync_font_rows_fn === 'function') {
          try {
            window.__ag_sync_font_rows_fn();
          } catch (e) {}
        }

        if (typeof nextBundle.customJs === 'string') {
          USER_CUSTOM_JS_TEXT = nextBundle.customJs;
          const nextHash = String(nextBundle.customJsHash || '');
          if (nextHash !== String(window.__ag_v10_last_custom_js_hash || '') || USER_CUSTOM_JS_HASH !== nextHash) {
            USER_CUSTOM_JS_HASH = nextHash;
            runUserCustomJsInMainWorld(USER_CUSTOM_JS_TEXT, USER_CUSTOM_JS_HASH);
          }
        }
      } catch (e) {}
    };
    const onPatchUpdateAvailIpc = (_ev, payload) => {
      if (payload && typeof payload === 'object') {
        const updPrefs = typeof window.__agReadPatchUpdatePrefs === 'function' ? window.__agReadPatchUpdatePrefs() : { autoCheck: true };
        if (updPrefs && updPrefs.autoCheck === false) return;
        window.__ag_v10_last_patch_update = payload;
        if (typeof window.__ag_sync_font_rows_fn === 'function') {
          try { window.__ag_sync_font_rows_fn(); } catch (e) {}
        }
        v10DispatchCustomEvent('__ag_v10_patch_update_available', JSON.stringify(payload));
      }
    };
    const onPatchUpdateProgressIpc = (_ev, payload) => {
      if (payload && typeof payload === 'object') {
        v10DispatchCustomEvent('__ag_v10_patch_update_progress', JSON.stringify(payload));
      }
    };
    V10_IPC.on('v10:metrics:update', onMetricsUpdateIpc);
    V10_IPC.on('v10:user-config:updated', onUserConfigUpdatedIpc);
    V10_IPC.on('v10:patch-update:available', onPatchUpdateAvailIpc);
    V10_IPC.on('v10:patch-update:progress', onPatchUpdateProgressIpc);
    window.__ag_cleanup_fns.push(() => {
      try {
        if (typeof V10_IPC.removeListener === 'function') {
          V10_IPC.removeListener('v10:metrics:update', onMetricsUpdateIpc);
          V10_IPC.removeListener('v10:user-config:updated', onUserConfigUpdatedIpc);
          V10_IPC.removeListener('v10:patch-update:available', onPatchUpdateAvailIpc);
          V10_IPC.removeListener('v10:patch-update:progress', onPatchUpdateProgressIpc);
        }
      } catch (e) {}
    });
  }

  if (!IS_SWARM_PLUGIN_FRAME && ENABLED) {
    const runNativeMw = () => {
      const nativeCode = __AG_NATIVE_MW_ENHANCEMENTS__;
      const initPrefs = typeof window.__agReadAddonPrefs === 'function' ? window.__agReadAddonPrefs() : { mascot: 'crab', mascotLastOn: 'crab', mascotDrag: 'default', nekoAssistant: true, contextObserver: true, contextRingEnhance: true, ambient: DEFAULT_AMBIENT || 'off', ambientLastOn: 'snow', ambientScope: 'column', effortSlider: true, inlineDiff: true, omniViewer: true };
      const initUpdPrefs = typeof window.__agReadPatchUpdatePrefs === 'function' ? window.__agReadPatchUpdatePrefs() : { autoCheck: true, ignoredVersion: '' };
      const initUpdEnabled = MODULES.patchUpdateCheck !== false;
      const wrappedNative = `(function(initPrefs, initUpdPrefs, initUpdEnabled, codeStr) {
        try {
          if (typeof window.__ag_native_mw_cleanup === 'function') {
            try { window.__ag_native_mw_cleanup(); } catch (e) {}
          }
          if (!window.__ag_v10_addon_pending) window.__ag_v10_addon_pending = Object.create(null);
          if (typeof window.__ag_v10_addon_seq !== 'number') window.__ag_v10_addon_seq = 0;
          if (!window.__ag_v10_native_res_bound) {
            window.__ag_v10_native_res_bound = true;
            document.addEventListener('__ag_v10_addon_res', function (ev) {
              try {
                var msg = typeof ev.detail === 'string' ? JSON.parse(ev.detail) : ev.detail;
                if (!msg || typeof msg !== 'object') return;
                var entry = window.__ag_v10_addon_pending && window.__ag_v10_addon_pending[msg.id];
                if (!entry) return;
                delete window.__ag_v10_addon_pending[msg.id];
                clearTimeout(entry.timer);
                entry.resolve(msg.ok ? msg.result : { ok: false, error: msg.error || 'ipc-error' });
              } catch (e) {}
            });
          }
          window.__ag_v10_invoke_native = function (channel, payload, timeoutMs) {
            return new Promise(function (resolve) {
              var ch = String(channel || '');
              var id = ++window.__ag_v10_addon_seq;
              var ms = Number(timeoutMs) > 0 ? Number(timeoutMs) : 8000;
              var timer = setTimeout(function () {
                if (window.__ag_v10_addon_pending) delete window.__ag_v10_addon_pending[id];
                resolve({ ok: false, error: 'timeout' });
              }, ms);
              window.__ag_v10_addon_pending[id] = { resolve: resolve, timer: timer };
              try {
                document.dispatchEvent(new CustomEvent('__ag_v10_addon_req', {
                  detail: JSON.stringify({ id: id, channel: ch, payload: payload === undefined ? null : payload })
                }));
              } catch (err) {
                delete window.__ag_v10_addon_pending[id];
                clearTimeout(timer);
                resolve({ ok: false, error: String(err && err.message || err) });
              }
            });
          };
          window.__ag_v10_addon_prefs_cache = Object.assign({ mascot: 'crab', mascotLastOn: 'crab', mascotDrag: 'default', nekoAssistant: true, contextObserver: true, contextRingEnhance: true, ambient: 'off', ambientLastOn: 'snow', ambientScope: 'column', effortSlider: true, inlineDiff: true, omniViewer: true }, initPrefs || {});
          window.__ag_v10_get_addon_prefs = function () {
            try {
              var raw = localStorage.getItem('ag-patch-addons-v1');
              if (raw) return Object.assign({}, window.__ag_v10_addon_prefs_cache, JSON.parse(raw));
            } catch (e) {}
            return Object.assign({}, window.__ag_v10_addon_prefs_cache);
          };
          window.__ag_v10_set_addon_prefs = function (patch) {
            window.__ag_v10_addon_prefs_cache = Object.assign({}, window.__ag_v10_get_addon_prefs(), patch || {});
            try {
              document.dispatchEvent(new CustomEvent('__ag_v10_addon_prefs_set', { detail: JSON.stringify(patch || {}) }));
            } catch (e) {}
          };
          window.__ag_v10_patch_update_prefs_cache = Object.assign({ autoCheck: true, ignoredVersion: '' }, initUpdPrefs || {});
          window.__ag_v10_get_patch_update_prefs = function () {
            try {
              var raw = localStorage.getItem('ag-patch-update-prefs-v1');
              if (raw) return Object.assign({}, window.__ag_v10_patch_update_prefs_cache, JSON.parse(raw));
            } catch (e) {}
            return Object.assign({}, window.__ag_v10_patch_update_prefs_cache);
          };
          window.__ag_v10_set_patch_update_prefs = function (patch) {
            window.__ag_v10_patch_update_prefs_cache = Object.assign({}, window.__ag_v10_get_patch_update_prefs(), patch || {});
            try {
              document.dispatchEvent(new CustomEvent('__ag_v10_patch_update_prefs_set', { detail: JSON.stringify(patch || {}) }));
            } catch (e) {}
          };
          window.__ag_v10_enable_patch_update = initUpdEnabled !== false;
          new Function(codeStr)();
        } catch (err) {
          if (typeof console !== 'undefined' && console.error) console.error('[Antigravity Patch Native MW]', err);
        }
      }).apply(null, ${JSON.stringify([initPrefs, initUpdPrefs, initUpdEnabled, nativeCode])});`;
      if (V10_WEBFRAME && typeof V10_WEBFRAME.executeJavaScript === 'function') {
        try { Promise.resolve(V10_WEBFRAME.executeJavaScript(wrappedNative)).catch(() => {}); return; } catch (e) {}
      }
      try { new Function(wrappedNative)(); } catch (e) {}
    };
    if (typeof document !== 'undefined' && document.body) {
      runNativeMw();
    } else if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
      window.addEventListener('DOMContentLoaded', runNativeMw, { once: true });
    }
  }

  if (!IS_SWARM_PLUGIN_FRAME && MODULES.customJs !== false && USER_CUSTOM_JS_TEXT && USER_CUSTOM_JS_TEXT.trim()) {
    if (typeof document !== 'undefined' && document.body) {
      runUserCustomJsInMainWorld(USER_CUSTOM_JS_TEXT, USER_CUSTOM_JS_HASH);
    } else if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
      const runCustomOnDcl = () => {
        runUserCustomJsInMainWorld(USER_CUSTOM_JS_TEXT, USER_CUSTOM_JS_HASH);
      };
      window.addEventListener('DOMContentLoaded', runCustomOnDcl, { once: true });
      window.__ag_cleanup_fns.push(() => {
        try {
          window.removeEventListener('DOMContentLoaded', runCustomOnDcl);
        } catch (e) {}
      });
    }
  }

  window.__antigravity_zh_installed = true;
  window.__antigravity_zh_patch_version = PATCH_VERSION;
  if (!IS_SWARM_PLUGIN_FRAME) {
    return window.__ag_resolved_theme_mode || null;
  }
})(__AG_PATCH_BOOT_PAYLOAD__);