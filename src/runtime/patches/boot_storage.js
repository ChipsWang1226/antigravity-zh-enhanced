  const V10_IPC =
    typeof electron_1 !== 'undefined' && electron_1 && electron_1.ipcRenderer ? electron_1.ipcRenderer : null;
  let v10UserBundle = null;
  if (!IS_SWARM_PLUGIN_FRAME && V10_IPC && typeof V10_IPC.sendSync === 'function') {
    try {
      const b = V10_IPC.sendSync('v10:user-config:read-sync');
      if (b && typeof b === 'object') v10UserBundle = b;
    } catch (e) {}
  }
  if (!v10UserBundle && boot.userBundle && typeof boot.userBundle === 'object') {
    v10UserBundle = boot.userBundle;
  }

  const PATCH_VERSION = (v10UserBundle && v10UserBundle.version) || boot.version || '__PATCH_BUILD_ID__';
  const DETECTED_OS =
    boot.platform ||
    (typeof navigator !== 'undefined'
      ? /Win/i.test(navigator.platform || '')
        ? 'win32'
        : /Mac/i.test(navigator.platform || '')
          ? 'darwin'
          : 'linux'
      : 'darwin');
  const ENABLED = v10UserBundle && typeof v10UserBundle.enabled === 'boolean' ? v10UserBundle.enabled : boot.enabled !== false;
  const CSS_TEXT = boot.cssText || '';
  let CUSTOM_CSS_TEXT = (v10UserBundle && typeof v10UserBundle.customCss === 'string' ? v10UserBundle.customCss : boot.customCss) || '';
  let USER_CUSTOM_JS_TEXT = (v10UserBundle && typeof v10UserBundle.customJs === 'string' ? v10UserBundle.customJs : boot.customJs) || '';
  let USER_CUSTOM_JS_HASH = (v10UserBundle && v10UserBundle.customJsHash) || '';
  let THEME_VARS = Object.assign(
    {},
    boot.themeVars && typeof boot.themeVars === 'object' ? boot.themeVars : {},
    v10UserBundle && v10UserBundle.themeVars && typeof v10UserBundle.themeVars === 'object' ? v10UserBundle.themeVars : {}
  );
  let DARK_THEME_VARS = Object.assign(
    {},
    boot.darkThemeVars && typeof boot.darkThemeVars === 'object' ? boot.darkThemeVars : {},
    v10UserBundle && v10UserBundle.darkThemeVars && typeof v10UserBundle.darkThemeVars === 'object' ? v10UserBundle.darkThemeVars : {}
  );
  const MODULES = Object.assign(
    {
      i18n: true,
      metrics: true,
      tokenAnalytics: true,
      googleFonts: false,
      composerWaxSeal: true,
      contextMenu: true,
      deadlockHealer: true,
      coldBootHealer: false,
      zoomShortcuts: true,
      cdpAutoRelaunch: false,
      customCss: true,
      customJs: true,
      quotaBar: true,
      nextPrompt: true,
      patchUpdateCheck: true
    },
    boot.modules || {},
    (v10UserBundle && v10UserBundle.modules) || {}
  );
  MODULES.googleFonts = false;
  MODULES.coldBootHealer = false;
  MODULES.cdpAutoRelaunch = false;
  if (v10UserBundle && v10UserBundle.sqliteAvailable === false && !(boot.userBundle && boot.userBundle.sqliteAvailable)) {
    MODULES.metrics = false;
    MODULES.tokenAnalytics = false;
  }

  boot.rehydrateEnabled = Boolean(
    (v10UserBundle && typeof v10UserBundle.rehydrateEnabled === 'boolean' && v10UserBundle.rehydrateEnabled) ||
      (boot.userBundle && boot.userBundle.rehydrateEnabled)
  );
  boot.nextPromptHasApiKey = Boolean(
    (v10UserBundle && v10UserBundle.nextPromptHasApiKey) || (boot.userBundle && boot.userBundle.nextPromptHasApiKey)
  );
  boot.nextPromptModel = String(
    (v10UserBundle && v10UserBundle.nextPromptModel) || (boot.userBundle && boot.userBundle.nextPromptModel) || 'gemini-2.5-flash'
  );

  if (v10UserBundle) {
    if (Array.isArray(v10UserBundle.installedEditors)) {
      boot.installedEditors = v10UserBundle.installedEditors;
    }
    boot.config = Object.assign({}, boot.config || {}, v10UserBundle.config || {}, { modules: MODULES, enabled: ENABLED });
  } else {
    boot.config = Object.assign({}, boot.config || {}, { modules: MODULES, enabled: ENABLED });
  }

  const rawUserOverrideInit =
    (v10UserBundle && v10UserBundle.i18nOverride && typeof v10UserBundle.i18nOverride === 'object' ? v10UserBundle.i18nOverride : null) ||
    (boot.userI18nOverride && typeof boot.userI18nOverride === 'object' ? boot.userI18nOverride : {});
  boot.i18nOverrideKeys = Object.keys(rawUserOverrideInit);

  const DEFAULT_PRESET = (v10UserBundle && v10UserBundle.preset) || boot.preset || 'native';
  const DEFAULT_DARK_PRESET = (v10UserBundle && v10UserBundle.darkPreset) || boot.darkPreset || 'onyx';
  const V10_AMBIENT_MODES = new Set(['off', 'snow', 'stardust', 'sakura', 'autumn']);
  const V10_AMBIENT_SCOPES = new Set(['column', 'official', 'fullscreen']);
  const V10_MASCOT_DRAGS = new Set(['default', 'window']);
  const V10_COSMOS_MOTIONS = new Set(['static', 'balanced', 'immersive']);
  function normalizeAmbientEffect(val) {
    const s = String(val || '').trim().toLowerCase();
    return V10_AMBIENT_MODES.has(s) ? s : 'off';
  }
  let DEFAULT_AMBIENT = normalizeAmbientEffect(
    (v10UserBundle && v10UserBundle.defaultAmbient) ||
      (boot.config && boot.config.defaultAmbient) ||
      boot.defaultAmbient ||
      'off'
  );
  let V10_CUSTOM_FONTS = Array.isArray(v10UserBundle && v10UserBundle.customFonts)
    ? v10UserBundle.customFonts
    : Array.isArray(boot.customFonts)
      ? boot.customFonts
      : [];

  if (!IS_SWARM_PLUGIN_FRAME && V10_IPC) {
    window.__agRequestMetrics = (payloadStr) => {
      if (typeof V10_IPC.send === 'function') {
        try {
          V10_IPC.send('v10:metrics:subscribe', String(payloadStr || ''));
        } catch (e) {}
      }
    };
    window.__agRequestTokenAnalytics = (payloadStr) => {
      let reqId = '';
      try {
        const parsed = JSON.parse(String(payloadStr || '{}'));
        reqId = String(parsed.reqId || '');
      } catch (e) {}
      if (typeof V10_IPC.invoke !== 'function') {
        if (typeof window.__ag_on_token_analytics === 'function') {
          window.__ag_on_token_analytics(reqId, { ok: false, error: 'IPC unavailable' });
        }
        return;
      }
      Promise.resolve(V10_IPC.invoke('v10:token-analytics:query', String(payloadStr || '{}')))
        .then(
          (res) => {
            if (typeof window.__ag_on_token_analytics === 'function') {
              window.__ag_on_token_analytics(reqId, res || { ok: false, error: 'Empty response' });
            }
          },
          (err) => {
            if (typeof window.__ag_on_token_analytics === 'function') {
              window.__ag_on_token_analytics(reqId, { ok: false, error: (err && err.message) || String(err || 'IPC error') });
            }
          }
        )
        .catch(() => {});
    };
    window.__agOpenInBrowser = (payloadStr) => {
      if (typeof V10_IPC.send === 'function') {
        try {
          V10_IPC.send('v10:open-in-browser', String(payloadStr || ''));
        } catch (e) {}
      }
    };
    window.__agOpenInEditor = (payloadStr) => {
      if (typeof V10_IPC.send === 'function') {
        try {
          V10_IPC.send('v10:open-in-editor', String(payloadStr || ''));
        } catch (e) {}
      }
    };
    window.__agPredictNextPrompt = (payloadStr) => {
      if (typeof V10_IPC.invoke !== 'function') {
        return Promise.resolve({ ok: false, suggestion: '', source: 'unavailable' });
      }
      return Promise.resolve(V10_IPC.invoke('v10:next-prompt:predict', String(payloadStr || '{}'))).catch(() => ({
        ok: false,
        suggestion: '',
        source: 'error'
      }));
    };
    window.__agToggleRehydrate = (enabled) => {
      if (typeof V10_IPC.invoke !== 'function') {
        return Promise.resolve({ ok: false, enabled: Boolean(boot.rehydrateEnabled) });
      }
      return Promise.resolve(V10_IPC.invoke('v10:rehydrate:toggle', Boolean(enabled))).catch(() => ({
        ok: false,
        enabled: Boolean(boot.rehydrateEnabled)
      }));
    };
    window.__agReadInlineDiff = (payloadStr) => {
      if (typeof V10_IPC.invoke !== 'function') {
        return Promise.resolve({ ok: false, error: 'ipc-unavailable' });
      }
      return Promise.resolve(V10_IPC.invoke('v10:inline-diff:read', String(payloadStr || '{}'))).catch(() => ({
        ok: false,
        error: 'ipc-error'
      }));
    };
    window.__agOmniRpc = (payloadStr) => {
      if (typeof V10_IPC.invoke !== 'function') {
        return Promise.resolve({ ok: false, error: 'ipc-unavailable' });
      }
      return Promise.resolve(V10_IPC.invoke('v10:omni:rpc', String(payloadStr || '{}'))).catch(() => ({
        ok: false,
        error: 'ipc-error'
      }));
    };
  }

  const V10_STORAGE_KEYS = {
    light: { ls: 'theme-color-flavor', ipc: 'ag.patch.lightPreset', legacyIpc: 'ag.v10.lightPreset' },
    dark: { ls: 'theme-dark-flavor', ipc: 'ag.patch.darkPreset', legacyIpc: 'ag.v10.darkPreset' },
    uiLang: { ls: 'ag-patch-ui-lang', ipc: 'ag.patch.uiLang', legacyIpc: 'ag.v10.uiLang', legacyLs: 'ag-v10-ui-lang' },
    fonts: { ls: 'ag-patch-font-prefs', ipc: 'ag.patch.fontPrefs', legacyIpc: 'ag.v10.fontPrefs', legacyLs: 'ag-v10-font-prefs' },
    nextPrompt: { ls: 'ag-patch-next-prompt', ipc: 'ag.patch.nextPromptEnabled' },
    addons: { ls: 'ag-patch-addons-v1', ipc: 'ag.patch.addons' },
    patchUpdate: { ls: 'ag-patch-update-prefs-v1', ipc: 'ag.patch.updatePrefs' }
  };
  function v10ReadStorage(lsKey) {
    try {
      if (typeof Storage !== 'undefined' && Storage.prototype && typeof localStorage !== 'undefined') {
        return Storage.prototype.getItem.call(localStorage, lsKey);
      }
      if (typeof localStorage !== 'undefined' && typeof localStorage.getItem === 'function') {
        return localStorage.getItem(lsKey);
      }
    } catch (e) {}
    return null;
  }
  function v10WriteStorage(lsKey, val) {
    try {
      if (typeof Storage !== 'undefined' && Storage.prototype && typeof localStorage !== 'undefined') {
        Storage.prototype.setItem.call(localStorage, lsKey, val);
      } else if (typeof localStorage !== 'undefined' && typeof localStorage.setItem === 'function') {
        localStorage.setItem(lsKey, val);
      }
    } catch (e) {}
  }
  if (!IS_SWARM_PLUGIN_FRAME && V10_IPC && typeof V10_IPC.sendSync === 'function') {
    try {
      const diskItems = V10_IPC.sendSync('storage:get-items-sync');
      if (diskItems && typeof diskItems === 'object') {
        for (const kind of Object.keys(V10_STORAGE_KEYS)) {
          const cfg = V10_STORAGE_KEYS[kind];
          const diskVal =
            (typeof diskItems[cfg.ipc] === 'string' && diskItems[cfg.ipc]) ||
            (cfg.legacyIpc && typeof diskItems[cfg.legacyIpc] === 'string' && diskItems[cfg.legacyIpc]) ||
            '';
          if (diskVal) {
            v10WriteStorage(cfg.ls, diskVal);
          }
        }
      }
    } catch (e) {}
  }
  if (!IS_SWARM_PLUGIN_FRAME) {
    for (const kind of Object.keys(V10_STORAGE_KEYS)) {
      const cfg = V10_STORAGE_KEYS[kind];
      if (cfg.legacyLs && !v10ReadStorage(cfg.ls)) {
        const oldLsVal = v10ReadStorage(cfg.legacyLs);
        if (typeof oldLsVal === 'string' && oldLsVal) {
          v10WriteStorage(cfg.ls, oldLsVal);
        }
      }
    }
  }
  window.__agSetLightPreset = (val) => {
    v10WriteStorage(V10_STORAGE_KEYS.light.ls, val);
    if (V10_IPC && typeof V10_IPC.invoke === 'function') {
      Promise.resolve(V10_IPC.invoke('storage:update-items', { [V10_STORAGE_KEYS.light.ipc]: val })).catch(() => {});
    }
  };
  window.__agSetDarkPreset = (val) => {
    v10WriteStorage(V10_STORAGE_KEYS.dark.ls, val);
    if (V10_IPC && typeof V10_IPC.invoke === 'function') {
      Promise.resolve(V10_IPC.invoke('storage:update-items', { [V10_STORAGE_KEYS.dark.ipc]: val })).catch(() => {});
    }
  };
  window.__agSetUiLang = (val) => {
    v10WriteStorage(V10_STORAGE_KEYS.uiLang.ls, val);
    if (V10_IPC && typeof V10_IPC.invoke === 'function') {
      Promise.resolve(V10_IPC.invoke('storage:update-items', { [V10_STORAGE_KEYS.uiLang.ipc]: val })).catch(() => {});
    }
  };
  window.__agSetFontPrefs = (val) => {
    v10WriteStorage(V10_STORAGE_KEYS.fonts.ls, val);
    if (V10_IPC && typeof V10_IPC.invoke === 'function') {
      Promise.resolve(V10_IPC.invoke('storage:update-items', { [V10_STORAGE_KEYS.fonts.ipc]: val })).catch(() => {});
    }
  };
  window.__agSetNextPromptPref = (val) => {
    v10WriteStorage(V10_STORAGE_KEYS.nextPrompt.ls, val);
    if (V10_IPC && typeof V10_IPC.invoke === 'function') {
      Promise.resolve(V10_IPC.invoke('storage:update-items', { [V10_STORAGE_KEYS.nextPrompt.ipc]: val })).catch(() => {});
    }
  };
  const V10_ADDON_PREFS_DEFAULT = Object.freeze({
    mascot: 'crab',
    mascotLastOn: 'crab',
    mascotDrag: 'default',
    nekoAssistant: true,
    contextObserver: true,
    contextRingEnhance: true,
    ambient: 'off',
    ambientLastOn: 'snow',
    ambientScope: 'column',
    effortSlider: true,
    inlineDiff: true,
    omniViewer: true,
    splashEnabled: true,
    splashSound: true,
    cosmosMotion: 'balanced',
    cosmosCodeRain: true
  });
  function v10NormalizeAddonPrefs(raw) {
    const src = raw && typeof raw === 'object' ? raw : {};
    const m = typeof src.mascot === 'string' && src.mascot.trim() ? src.mascot.trim() : V10_ADDON_PREFS_DEFAULT.mascot;
    const mLast = typeof src.mascotLastOn === 'string' && src.mascotLastOn.trim() && src.mascotLastOn !== 'off'
      ? src.mascotLastOn.trim()
      : (m !== 'off' ? m : 'crab');
    const rawDrag = typeof src.mascotDrag === 'string' ? src.mascotDrag.trim().toLowerCase() : '';
    const mascotDrag = V10_MASCOT_DRAGS.has(rawDrag) ? rawDrag : V10_ADDON_PREFS_DEFAULT.mascotDrag;
    const fallbackAmbient = DEFAULT_AMBIENT || V10_ADDON_PREFS_DEFAULT.ambient;
    const rawAmbient = typeof src.ambient === 'string' ? src.ambient.trim().toLowerCase() : '';
    const ambient = V10_AMBIENT_MODES.has(rawAmbient) ? rawAmbient : fallbackAmbient;
    const rawAmbLast = typeof src.ambientLastOn === 'string' ? src.ambientLastOn.trim().toLowerCase() : '';
    const ambientLastOn = V10_AMBIENT_MODES.has(rawAmbLast) && rawAmbLast !== 'off'
      ? rawAmbLast
      : (ambient !== 'off' ? ambient : (fallbackAmbient !== 'off' ? fallbackAmbient : 'snow'));
    const rawScope = typeof src.ambientScope === 'string' ? src.ambientScope.trim().toLowerCase() : '';
    const ambientScope = V10_AMBIENT_SCOPES.has(rawScope) ? rawScope : V10_ADDON_PREFS_DEFAULT.ambientScope;
    const rawMotion = typeof src.cosmosMotion === 'string' ? src.cosmosMotion.trim().toLowerCase() : '';
    const cosmosMotion = V10_COSMOS_MOTIONS.has(rawMotion) ? rawMotion : V10_ADDON_PREFS_DEFAULT.cosmosMotion;
    return {
      mascot: m,
      mascotLastOn: mLast,
      mascotDrag,
      nekoAssistant: src.nekoAssistant !== false,
      contextObserver: src.contextObserver !== false,
      contextRingEnhance: src.contextRingEnhance !== false,
      ambient,
      ambientLastOn,
      ambientScope,
      effortSlider: src.effortSlider !== false,
      inlineDiff: src.inlineDiff !== false,
      omniViewer: src.omniViewer !== false,
      splashEnabled: src.splashEnabled !== false,
      splashSound: src.splashSound !== false,
      cosmosMotion,
      cosmosCodeRain: src.cosmosCodeRain !== false
    };
  }
  const v10SyncAddonDomAttrs = (prefs) => {
    try {
      const enhanced = !prefs || prefs.contextRingEnhance !== false;
      const docEl = typeof document !== 'undefined' ? document.documentElement : null;
      if (docEl && typeof docEl.setAttribute === 'function') {
        docEl.setAttribute('data-ag-ctx-ring-enhance', enhanced ? '1' : '0');
      }
      if (enhanced && typeof document !== 'undefined') {
        const tt = typeof document.getElementById === 'function' ? document.getElementById('ag-live-metrics-tooltip') : null;
        if (tt && tt.getAttribute && tt.getAttribute('data-visible') === '1') {
          tt.setAttribute('data-visible', '0');
        }
        if (typeof window !== 'undefined') window.__ag_active_tooltip_pill = null;
      }
    } catch (e) {}
  };
  window.__agReadAddonPrefs = () => {
    try {
      const raw = v10ReadStorage(V10_STORAGE_KEYS.addons.ls);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          const norm = v10NormalizeAddonPrefs(parsed);
          v10SyncAddonDomAttrs(norm);
          return norm;
        }
      }
    } catch (e) {}
    const defNorm = v10NormalizeAddonPrefs(null);
    v10SyncAddonDomAttrs(defNorm);
    return defNorm;
  };
  v10SyncAddonDomAttrs(window.__agReadAddonPrefs());
  window.__agSetAddonPrefs = (patch, persist = true) => {
    const cur = window.__agReadAddonPrefs();
    const next = v10NormalizeAddonPrefs(Object.assign({}, cur, patch || {}));
    if (next.mascot && next.mascot !== 'off') next.mascotLastOn = next.mascot;
    if (next.ambient && next.ambient !== 'off') next.ambientLastOn = next.ambient;
    v10SyncAddonDomAttrs(next);
    const serialized = JSON.stringify(next);
    if (persist) {
      v10WriteStorage(V10_STORAGE_KEYS.addons.ls, serialized);
      if (V10_IPC && typeof V10_IPC.invoke === 'function') {
        Promise.resolve(V10_IPC.invoke('storage:update-items', { [V10_STORAGE_KEYS.addons.ipc]: serialized })).catch(() => {});
      }
    }
    v10DispatchCustomEvent('__ag_v10_addon_prefs_sync', serialized);
    if (typeof window.__ag_sync_font_rows_fn === 'function') {
      try { window.__ag_sync_font_rows_fn(); } catch (e) {}
    }
    return next;
  };
  const V10_PATCH_UPDATE_PREFS_DEFAULT = Object.freeze({
    autoCheck: true,
    ignoredVersion: ''
  });
  function v10NormalizePatchUpdatePrefs(raw) {
    const src = raw && typeof raw === 'object' ? raw : {};
    return {
      autoCheck: src.autoCheck !== false,
      ignoredVersion: typeof src.ignoredVersion === 'string' ? src.ignoredVersion.trim().slice(0, 48) : ''
    };
  }
  window.__agReadPatchUpdatePrefs = () => {
    try {
      const raw = v10ReadStorage(V10_STORAGE_KEYS.patchUpdate.ls);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') return v10NormalizePatchUpdatePrefs(parsed);
      }
    } catch (e) {}
    return v10NormalizePatchUpdatePrefs(null);
  };
  window.__agSetPatchUpdatePrefs = (patch, persist = true) => {
    const cur = window.__agReadPatchUpdatePrefs();
    const next = v10NormalizePatchUpdatePrefs(Object.assign({}, cur, patch || {}));
    const serialized = JSON.stringify(next);
    if (persist) {
      v10WriteStorage(V10_STORAGE_KEYS.patchUpdate.ls, serialized);
      if (V10_IPC && typeof V10_IPC.invoke === 'function') {
        Promise.resolve(V10_IPC.invoke('storage:update-items', { [V10_STORAGE_KEYS.patchUpdate.ipc]: serialized })).catch(() => {});
      }
    }
    v10DispatchCustomEvent('__ag_v10_patch_update_prefs_sync', serialized);
    if (typeof window.__ag_sync_font_rows_fn === 'function') {
      try { window.__ag_sync_font_rows_fn(); } catch (e) {}
    }
    return next;
  };
  window.__agOpenOmniFile = (fsPath, title) => {
    if (!fsPath || typeof window.__agOmniRpc !== 'function') return;
    const theme = document.documentElement?.getAttribute?.('data-ag-theme-mode') === 'light' ? 'light' : 'dark';
    const lang = document.documentElement?.getAttribute?.('data-ag-lang') === 'en' ? 'en' : 'zh-CN';
    void window.__agOmniRpc(JSON.stringify({ action: 'inspectPath', path: fsPath, theme, lang })).then((res) => {
      if (res && res.ok && res.viewerUrl) {
        v10DispatchCustomEvent('__ag_v10_open_side_preview', JSON.stringify({
          url: res.viewerUrl,
          title: title || res.fileName || fsPath,
          filePath: res.absPath || fsPath
        }));
      }
    });
  };