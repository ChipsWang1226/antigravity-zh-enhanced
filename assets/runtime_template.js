/**
 * chuanban-antigravity-theme-patch · Browser Runtime Engine (core/runtime.js)
 * 纯正浏览器端注入脚本（零模板字符串双重转义）。
 * 由 core/daemon.mjs 读取并将文件末尾的启动载荷占位符替换为实时配置与资源对象。
 */
(function runBoot(boot, fromDcl) {
  // 0. 顶层窗口隔离：仅允许主窗口与官方内置 Swarm 协作侧栏插件帧（绝不注入 Artifact / HTML 预览等子 iframe）
  const IS_SWARM_PLUGIN_FRAME = !!(
    window.location &&
    ((window.location.protocol === 'plugin:' && /^swarm--/i.test(window.location.hostname || '')) ||
      /^plugin:\/\/swarm--/i.test(String(window.location.href || '')))
  );
  if (typeof window !== 'undefined' && window.top !== undefined && window.top !== window && !IS_SWARM_PLUGIN_FRAME) return;
  if (!boot || typeof boot !== 'object') return;

  if (window.__ag_boot_dcl_handler) {
    try {
      window.removeEventListener('DOMContentLoaded', window.__ag_boot_dcl_handler);
    } catch (e) {}
    window.__ag_boot_dcl_handler = null;
  }
  if (window.__ag_boot_doc_observer) {
    try {
      window.__ag_boot_doc_observer.disconnect();
    } catch (e) {}
    window.__ag_boot_doc_observer = null;
  }

  const getNativeApi = () => {
    if (typeof window !== 'undefined' && window.electronNative) return window.electronNative;
    if (typeof electronNativeAPI !== 'undefined') return electronNativeAPI;
    return null;
  };
  const getWcvBrowserApi = () => {
    const nat = getNativeApi();
    if (nat && nat.wcvBrowser) return nat.wcvBrowser;
    if (typeof wcvBrowserAPI !== 'undefined') return wcvBrowserAPI;
    return null;
  };
  const getIdeApi = () => {
    if (typeof window !== 'undefined' && window.ide) return window.ide;
    if (typeof ideAPI !== 'undefined') return ideAPI;
    return null;
  };
  const isSshRemoteHost = () => {
    if (typeof window !== 'undefined' && window.sshRemote && window.sshRemote.kind === 'ssh') return true;
    if (typeof isRemoteWindow !== 'undefined' && isRemoteWindow) return true;
    return false;
  };
  const v10DispatchCustomEvent = (name, detail) => {
    try {
      if (typeof CustomEvent === 'function' && typeof document !== 'undefined' && typeof document.dispatchEvent === 'function') {
        document.dispatchEvent(new CustomEvent(name, detail === undefined ? undefined : { detail }));
      }
    } catch (e) {}
  };
  const isPreloadHost = () => {
    if (IS_SWARM_PLUGIN_FRAME) return true;
    if (typeof window === 'undefined') return false;
    if (window.top !== undefined && window.top !== window) return false;
    if (!window.location || !window.location.protocol) return true;
    if (window.location.protocol === 'about:') {
      return !!(typeof document !== 'undefined' && document.documentElement && document.documentElement.hasAttribute('data-ag-test'));
    }
    if (/^(?:vscode-file|app|file):$/i.test(window.location.protocol)) {
      return true;
    }
    if (/^(?:127\.0\.0\.1|localhost)$/i.test(window.location.hostname || '')) {
      return true;
    }
    if (window.__APP_CONFIG__ && window.__APP_CONFIG__.productName === 'antigravity') {
      return true;
    }
    return !!(getNativeApi() || typeof electronNativeAPI !== 'undefined');
  };

  const isAntigravityHost = () => {
    if (isPreloadHost()) return true;
    return !!(
      typeof document !== 'undefined' &&
      typeof document.querySelector === 'function' &&
      document.querySelector(
        'link[href*="/jetbox.css"], body[data-agy-theme], body[data-newux-theme], [id="antigravity.agentSidePanelInputBox"]'
      )
    );
  };

  const scheduleBootOnDcl = () => {
    if (typeof window.addEventListener !== 'function') return;
    window.__ag_boot_dcl_handler = () => {
      window.__ag_boot_dcl_handler = null;
      runBoot(boot, true);
    };
    window.addEventListener('DOMContentLoaded', window.__ag_boot_dcl_handler, { once: true });
  };

  if (typeof document === 'undefined' || !document.documentElement) {
    if (typeof document !== 'undefined') {
      // 主窗口 Preload 桥接已就绪但 <html> 尚未创建（NewDocument 0ms）：监听节点诞生微秒级瞬时挂载防闪白
      if (isPreloadHost() && typeof MutationObserver === 'function') {
        try {
          const obs = new MutationObserver(() => {
            if (document.documentElement) {
              try {
                obs.disconnect();
              } catch (e) {}
              window.__ag_boot_doc_observer = null;
              runBoot(boot, false);
            }
          });
          window.__ag_boot_doc_observer = obs;
          obs.observe(document, { childList: true });
        } catch (e) {}
      }
      if (!fromDcl && document.readyState === 'loading') {
        scheduleBootOnDcl();
      }
    }
    return;
  }

  if (!isAntigravityHost()) {
    if (!fromDcl && document.readyState === 'loading') {
      scheduleBootOnDcl();
      return;
    }
    window.__ag_skip_non_host = true;
    return;
  }

  if (window.__ag_skip_non_host) {
    try {
      delete window.__ag_skip_non_host;
    } catch (e) {
      window.__ag_skip_non_host = false;
    }
  }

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

  const PATCH_VERSION = (v10UserBundle && v10UserBundle.version) || boot.version || '20261221-v1.7.1';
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
  const RAW_INSTALLED_LOCALE = String(boot.installedLocale || 'zh-CN').trim() || 'zh-CN';
  // 当前第一阶段仅实装 zh-CN 词典与无词典 none；非法预留值统一回落至 zh-CN 防按钮与词典语言错配
  const INSTALLED_LOCALE = RAW_INSTALLED_LOCALE === 'none' || RAW_INSTALLED_LOCALE === 'zh-CN' ? RAW_INSTALLED_LOCALE : 'zh-CN';
  const HAS_LOCALE_PACK =
    INSTALLED_LOCALE !== 'none' &&
    !!(boot.i18nDict && typeof boot.i18nDict === 'object' && Object.keys(boot.i18nDict).length > 0);

  // 预留多语种单选扩展元数据表（当前阶段使用 zh-CN；下一版本支持安装期单选 ja 或 none）
  const LOCALE_META = {
    'zh-CN': {
      btnLabel: '中文',
      tooltip: '简体中文',
      rowLabel: '界面语言',
      enTooltip: '英文原版',
      themeTooltips: {
        native: '原版配色',
        absolutely: 'Absolutely！',
        morandi: '莫兰迪色',
        pureWhite: '素绢浅雾',
        vintageDeep: '敦煌古壁',
        warmDark: '暖纸深色',
        onyx: '深色',
        cosmos: '宇宙双境（星渊 / 星云）',
        cosmosLight: '白夜星云（浅色宇宙）',
        cosmosDark: '深空星渊（深色宇宙）'
      },
      extHeading: '本地扩展',
      tokenTab: 'Token 统计',
      claudePoolTitle: 'Claude 与 GPT-OSS 共享配额池',
      followSystemLabel: '跟随系统',
      followSystemLightPrefix: '浅色：',
      followSystemDarkPrefix: '深色：',
      followSystemPairSep: ' · ',
      followSystemNativeDesc: '原版浅色 · 原版深色',
      followSystemTooltip: '随操作系统自动切换浅色与深色预设（点击反极性预设将立即切换预览并退出跟随）'
    },
    ja: {
      btnLabel: '日本語',
      tooltip: '日本語',
      rowLabel: '表示言語',
      enTooltip: 'Original English',
      themeTooltips: {
        native: '純正テーマ',
        absolutely: 'Absolutely!',
        morandi: 'モランディ',
        pureWhite: 'ピュアホワイト',
        vintageDeep: 'ヴィンテージ',
        warmDark: '暖色ダーク',
        onyx: 'ダーク'
      },
      extHeading: 'ローカル拡張',
      tokenTab: 'Token 統計',
      claudePoolTitle: 'Claude と GPT-OSS の共有クォータプール',
      followSystemLabel: 'システムに合わせる',
      followSystemLightPrefix: 'ライト：',
      followSystemDarkPrefix: 'ダーク：',
      followSystemPairSep: ' · ',
      followSystemNativeDesc: '純正ライト · 純正ダーク',
      followSystemTooltip: 'OSの設定に合わせてライト／ダークを自動切替（反対極性のプリセットを選ぶと追従を解除して即時切替）'
    }
  };
  const EN_UI_STRINGS = {
    rowLabel: 'Language',
    enTooltip: 'Original English',
    themeTooltips: {
      native: 'Original Theme',
      absolutely: 'Absolutely!',
      morandi: 'Morandi',
      pureWhite: 'Pure White',
      vintageDeep: 'Vintage Deep',
      warmDark: 'Warm Dark',
      onyx: 'Dark',
      cosmos: 'Cosmo Dual (Cosmos / Nebula)',
      cosmosLight: 'Light Nebula (Cosmos Light)',
      cosmosDark: 'Dark Cosmos (Cosmos Dark)'
    },
    extHeading: 'Local Extensions',
    tokenTab: 'Token Analytics',
    claudePoolTitle: 'Shared quota pool for Claude & GPT-OSS',
    followSystemLabel: 'Follow System',
    followSystemLightPrefix: 'Light: ',
    followSystemDarkPrefix: 'Dark: ',
    followSystemPairSep: ' · ',
    followSystemNativeDesc: 'Original Light · Original Dark',
    followSystemTooltip: 'Auto-switch light/dark presets with OS (clicking an opposite-polarity preset previews immediately and exits follow mode)'
  };

  if (
    !window.__ag_persist_preset_timer &&
    !(window.__ag_pending_persist_map && window.__ag_pending_persist_map.uiLang !== undefined)
  ) {
    const persistedUiLang = v10ReadStorage(V10_STORAGE_KEYS.uiLang.ls);
    if (!HAS_LOCALE_PACK) {
      window.__ag_runtime_ui_lang = 'en';
    } else if (persistedUiLang === 'en' || persistedUiLang === 'target') {
      window.__ag_runtime_ui_lang = persistedUiLang;
    } else if (window.__ag_host_ui_lang === 'en' || window.__ag_host_ui_lang === 'target') {
      window.__ag_runtime_ui_lang = window.__ag_host_ui_lang;
    } else {
      window.__ag_runtime_ui_lang = MODULES.i18n === false ? 'en' : 'target';
    }
    if (!IS_SWARM_PLUGIN_FRAME && V10_IPC && typeof V10_IPC.send === 'function') {
      try {
        V10_IPC.send('v10:ui-lang:set', window.__ag_runtime_ui_lang);
      } catch (e) {}
    }
  } else if (!HAS_LOCALE_PACK) {
    window.__ag_runtime_ui_lang = 'en';
  }

  function isUiEnglish() {
    return !HAS_LOCALE_PACK || window.__ag_runtime_ui_lang === 'en';
  }

  function getSelfUiStrings() {
    return isUiEnglish() ? EN_UI_STRINGS : LOCALE_META[INSTALLED_LOCALE] || LOCALE_META['zh-CN'];
  }

  if (ENABLED && document.documentElement) {
    document.documentElement.setAttribute('data-ag-lang', isUiEnglish() ? 'en' : INSTALLED_LOCALE);
  }

  const DEFAULT_EXCLUDE_I18N =
    'code, pre, kbd, samp, textarea, input, style, script, noscript, [contenteditable="true"], [data-markdown-root], [data-testid="user-message-content"], .agy-user-bubble, .monaco-editor, .monaco-diff-editor, .xterm, [class*="onyx-key"], .prose, .markdown, [class*="chat-message"], [class*="group/file-title"], [data-uri^="file:"], [data-uri^="vscode-"], a.inline-pill[href^="file:"], a.inline-pill[href^="vscode-"], [data-testid="conversation-row-sidebar"] a[href^="/c/"], [data-testid="conversation-row-sidebar"] span.truncate, [data-testid="conversation-row-history"] a[href^="/c/"], [data-testid="conversation-row-history"] span.truncate, [data-testid^="conversation-group-"], [data-testid^="conversation-project-"], [data-testid^="sidebar-agent-row-"] span.truncate, [data-testid="sidebar-agent-hover-card-title"], [data-testid="coordinator-hover-card-title"], [data-testid="coordinator-card-title"], [data-testid="coordinator-card-latest-line"], [data-testid="context-provider-hover-card-title"], [data-testid="ask-question-header-text"], [data-testid="ask-question-option-text"], [data-testid="doc-row-title"], [data-testid="conversation-navigator-turn"], [data-testid="side-question-followup-user"], [data-testid="comment-card-text"], [data-testid="automation-name"], [data-testid="automation-instructions-text"], [data-testid="step-plan-item"], [data-testid="live-transcript"], [data-testid="voice-transcript-summary-lead"], [data-testid="voice-transcript-summary-point"], [data-testid="project-header"] span.truncate, .msg-body, #raw, [data-testid="swarm-raw"], #swarm-title, #ag-live-metrics-pill, .ag-live-metrics-pill, [data-ag-metrics-pill], #ag-live-metrics-tooltip, #ag-token-nav-section, #ag-token-analytics-panel, #ag-ta-tooltip, [data-ag-token-ui], [data-ag-lang-row="1"], [data-ag-sys-follow-row="1"], #ag-sidebar-quota-wrap, #ag-sidebar-quota-btn, #ag-titlebar-quota-pill, #ag-quota-tooltip, #ag-quota-bar-card, [data-ag-quota-bar], [data-ag-quota-ui], [data-ag-font-ui], [data-ag-next-prompt-ui], [data-ag-enhance-ui], [data-ag-no-i18n]';

  function cleanupTokenAnalyticsDom() {
    try {
      document.querySelectorAll('.settings-modal-container[data-ag-token-tab-active]').forEach((el) => {
        el.removeAttribute('data-ag-token-tab-active');
      });
      document.querySelectorAll('[data-ag-native-settings-scroll]').forEach((el) => {
        el.removeAttribute('data-ag-native-settings-scroll');
      });
      const navSec = document.getElementById('ag-token-nav-section');
      if (navSec) navSec.remove();
      const panelEl = document.getElementById('ag-token-analytics-panel') || window.__ag_ta_last_panel_el;
      if (panelEl) {
        if (panelEl._agTaResizeObs) {
          try {
            panelEl._agTaResizeObs.disconnect();
          } catch (e) {}
          panelEl._agTaResizeObs = null;
        }
        if (panelEl.parentNode) panelEl.remove();
      }
      window.__ag_ta_last_panel_el = null;
      const hmTip = document.getElementById('ag-ta-tooltip');
      if (hmTip) hmTip.remove();
    } catch (e) {}
    try {
      delete window.__ag_on_token_analytics;
      delete window.__ag_open_token_analytics_tab;
      delete window.__ag_sync_token_analytics_fn;
    } catch (e) {
      window.__ag_on_token_analytics = null;
      window.__ag_open_token_analytics_tab = null;
      window.__ag_sync_token_analytics_fn = null;
    }
  }

  function cleanupContextMenuDom() {
    try {
      const m = document.getElementById('ag-custom-context-menu');
      if (m) m.remove();
      const s = document.getElementById('ag-custom-context-submenu');
      if (s) s.remove();
      window.__ag_core_context_menu_active = false;
    } catch (e) {}
  }

  const SELECTORS = Object.assign(
    {
      inputBoxId: 'antigravity.agentSidePanelInputBox',
      branchPillInBox:
        '[data-testid="branch-pill-trigger"], [data-testid="project-branch-picker"], [data-testid="project-selector-trigger"], [data-testid="location-selector-trigger"], [aria-label^="Select project"], [aria-label^="选择项目"]',
      homeGreeting: '[data-testid="home-greeting"], [data-testid="home-splash-content"]',
      excludeI18n: DEFAULT_EXCLUDE_I18N
    },
    boot.selectors || {}
  );

  // 执行上一轮 user/custom.js 或内部注册的生命周期清理函数（防止热重载或卸载逃逸）
  if (Array.isArray(window.__ag_cleanup_fns) && window.__ag_cleanup_fns.length > 0) {
    const prevCleanups = window.__ag_cleanup_fns.splice(0, window.__ag_cleanup_fns.length);
    for (let i = 0; i < prevCleanups.length; i++) {
      try {
        if (typeof prevCleanups[i] === 'function') prevCleanups[i]();
      } catch (e) {}
    }
  }
  window.__ag_cleanup_fns = [];
  if (window.__ag_metrics_ro) {
    try {
      window.__ag_metrics_ro.disconnect();
    } catch (e) {}
    window.__ag_metrics_ro = null;
    window.__ag_metrics_ro_target = null;
    window.__ag_metrics_ro_observed = null;
    window.__ag_last_metrics_layout_sig = '';
  }
  if (window.__ag_metrics_raf) {
    try {
      cancelAnimationFrame(window.__ag_metrics_raf);
    } catch (e) {}
    window.__ag_metrics_raf = 0;
  }
  window.__ag_watched_cascade_sig = undefined;
  try {
    document.querySelectorAll('#ag-live-metrics-pill, .ag-live-metrics-pill, [data-ag-metrics-pill]').forEach((el) => {
      if (el.getAttribute('data-ag-pill-ver') !== PATCH_VERSION) {
        el.remove();
      }
    });
    const staleTt = document.getElementById('ag-live-metrics-tooltip');
    if (staleTt && staleTt.getAttribute('data-ag-tt-ver') !== PATCH_VERSION) {
      staleTt.remove();
    }
    cleanupTokenAnalyticsDom();
    cleanupContextMenuDom();
  } catch (e) {}
  if (window.__ag_dcl_handler) {
    try {
      window.removeEventListener('DOMContentLoaded', window.__ag_dcl_handler);
    } catch (e) {}
    window.__ag_dcl_handler = null;
  }
  if (window.__ag_user_231_observer) {
    try {
      window.__ag_user_231_observer.disconnect();
    } catch (e) {}
    window.__ag_user_231_observer = null;
  }
  if (window.__ag_coldboot_timer) {
    try {
      clearTimeout(window.__ag_coldboot_timer);
    } catch (e) {}
    window.__ag_coldboot_timer = null;
  }
  if (window.__ag_metrics_tt_hide_timer) {
    try {
      clearTimeout(window.__ag_metrics_tt_hide_timer);
    } catch (e) {}
    window.__ag_metrics_tt_hide_timer = null;
  }
  if (window.__ag_metrics_tt_show_timer) {
    try {
      clearTimeout(window.__ag_metrics_tt_show_timer);
    } catch (e) {}
    window.__ag_metrics_tt_show_timer = null;
  }
  window.__ag_metrics_tt_intent_pill = null;
  if (window.__ag_surface_settle_timer) {
    try {
      clearTimeout(window.__ag_surface_settle_timer);
    } catch (e) {}
    window.__ag_surface_settle_timer = null;
  }
  if (window.__ag_surface_sync_raf) {
    try {
      cancelAnimationFrame(window.__ag_surface_sync_raf);
    } catch (e) {}
    window.__ag_surface_sync_raf = null;
  }

  // 全局持久化的原始英文文本映射表（支持 i18n.override.json 热重载增删改与一键还原）
  if (!window.__ag_orig_text_map) {
    window.__ag_orig_text_map = new WeakMap();
  }
  const origTextMap = window.__ag_orig_text_map;

  function restoreAllTranslations(root = document.body) {
    if (!root) return;
    try {
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      while (walker.nextNode()) {
        const node = walker.currentNode;
        const rec = origTextMap.get(node);
        if (rec) {
          if (node.nodeValue === rec.lastVal) {
            node.nodeValue = rec.origRaw;
          }
          origTextMap.delete(node);
        }
      }
      const attrNames = ['title', 'placeholder', 'aria-label'];
      const attrEls = root.querySelectorAll
        ? root.querySelectorAll(
            '[data-ag-orig-title], [data-ag-orig-title-last], [data-ag-orig-placeholder], [data-ag-orig-placeholder-last], [data-ag-orig-aria-label], [data-ag-orig-aria-label-last]'
          )
        : [];
      for (let i = 0; i < attrEls.length; i++) {
        const el = attrEls[i];
        for (let j = 0; j < attrNames.length; j++) {
          const attr = attrNames[j];
          const origAttr = 'data-ag-orig-' + attr;
          const lastAttr = origAttr + '-last';
          if (el.hasAttribute(origAttr) || el.hasAttribute(lastAttr)) {
            const savedOrig = el.getAttribute(origAttr);
            const savedLast = el.getAttribute(lastAttr);
            const cur = el.getAttribute(attr);
            if (savedOrig !== null && (savedLast === null || cur === savedLast)) {
              el.setAttribute(attr, savedOrig);
            }
            el.removeAttribute(origAttr);
            el.removeAttribute(lastAttr);
            delete el['__ag_attr_ver_' + attr];
          }
        }
        delete el.__ag_attr_ver;
      }
    } catch (e) {}
  }

  function applyThemeVars(varsObj, darkVarsObj = {}) {
    // 清理早期版本遗留的内联 style 属性，避免压制 body.dark 或被原生 iY() 冲掉
    const prevKeys = Array.isArray(window.__ag_applied_theme_vars) ? window.__ag_applied_theme_vars : [];
    for (let i = 0; i < prevKeys.length; i++) {
      const k = prevKeys[i];
      document.documentElement.style.removeProperty(k);
      if (document.body) document.body.style.removeProperty(k);
    }
    window.__ag_applied_theme_vars = [];

    const keys = Object.keys(varsObj || {});
    const globalDecls = [];
    const lightDecls = [];
    const darkDecls = [];

    for (let i = 0; i < keys.length; i++) {
      const k = keys[i];
      const v = varsObj[k];
      if (!k.startsWith('--') || v === null || v === undefined || String(v).trim() === '') continue;
      const cleanVal = String(v).trim().replace(/[;{}]/g, '');
      if (k.startsWith('--ag-dark-')) {
        darkDecls.push(`${k}: ${cleanVal} !important;`);
      } else if (k.startsWith('--ag-')) {
        globalDecls.push(`${k}: ${cleanVal} !important;`);
      } else {
        lightDecls.push(`${k}: ${cleanVal} !important;`);
      }
    }

    const darkKeys = Object.keys(darkVarsObj || {});
    for (let i = 0; i < darkKeys.length; i++) {
      const k = darkKeys[i];
      const v = darkVarsObj[k];
      if (!k.startsWith('--') || v === null || v === undefined || String(v).trim() === '') continue;
      const cleanVal = String(v).trim().replace(/[;{}]/g, '');
      darkDecls.push(`${k}: ${cleanVal} !important;`);
    }

    let varStyle = document.getElementById('ag-user-theme-vars');
    if (globalDecls.length === 0 && lightDecls.length === 0 && darkDecls.length === 0) {
      if (varStyle) {
        varStyle.remove();
        window.__ag_style_rev = (window.__ag_style_rev || 0) + 1;
      }
    } else {
      const head = document.head || document.getElementsByTagName('head')[0] || document.documentElement;
      if (!varStyle) {
        varStyle = document.createElement('style');
        varStyle.id = 'ag-user-theme-vars';
      }
      if (head) {
        const customStyleEl = document.getElementById('antigravity-user-custom-style');
        if (customStyleEl && customStyleEl.parentNode === head) {
          head.insertBefore(varStyle, customStyleEl);
        } else if (varStyle.parentNode !== head) {
          head.appendChild(varStyle);
        }
      }
      const blocks = [];
      if (globalDecls.length > 0) {
        blocks.push(
          `:root, html[data-ag-os][data-ag-wax-seal]:not([data-ag-disabled]), html[data-ag-os][data-ag-wax-seal]:not([data-ag-disabled]) body { ${globalDecls.join(' ')} }`
        );
      }
      if (lightDecls.length > 0) {
        blocks.push(
          `html[data-ag-os][data-ag-wax-seal]:not([data-ag-theme-mode="dark"]), html[data-ag-os][data-ag-wax-seal]:not([data-ag-theme-mode="dark"]) body:not(.dark) { ${lightDecls.join(' ')} }`
        );
      }
      if (darkDecls.length > 0) {
        blocks.push(
          `html[data-ag-os][data-ag-wax-seal]:not([data-ag-disabled])[data-ag-theme-mode="dark"], html[data-ag-os][data-ag-wax-seal]:not([data-ag-disabled])[data-ag-theme-mode="dark"] body, html[data-ag-os][data-ag-wax-seal]:not([data-ag-disabled]) body.dark { ${darkDecls.join(' ')} }`
        );
      }
      const nextCss = blocks.join('\n');
      if (varStyle.textContent !== nextCss) {
        varStyle.textContent = nextCss;
        window.__ag_style_rev = (window.__ag_style_rev || 0) + 1;
      }
    }

    if (varsObj && varsObj['--ag-chat-font-size']) {
      document.documentElement.setAttribute('data-ag-custom-font-size', 'true');
    } else {
      document.documentElement.removeAttribute('data-ag-custom-font-size');
    }
  }

  // Antigravity 2.31.2+ BaseWindow + curtainView 底色同步与宿主内联色彩亮度解析
  function parseColorToRgb(rawColor, requireOpaque = false) {
    const s = String(rawColor || '').trim();
    if (!s) return null;
    if (/^#[0-9a-fA-F]{6}$/.test(s)) {
      return [parseInt(s.slice(1, 3), 16), parseInt(s.slice(3, 5), 16), parseInt(s.slice(5, 7), 16)];
    }
    if (/^#[0-9a-fA-F]{3}$/.test(s)) {
      return [parseInt(s[1] + s[1], 16), parseInt(s[2] + s[2], 16), parseInt(s[3] + s[3], 16)];
    }
    const mRgb = s.match(/^rgba?\(\s*([\d.]+%?)\s*[,\s]\s*([\d.]+%?)\s*[,\s]\s*([\d.]+%?)(?:\s*[,/]\s*([\d.%]+))?\s*\)$/i);
    if (mRgb) {
      if (mRgb[4] !== undefined) {
        const a = mRgb[4].endsWith('%') ? parseFloat(mRgb[4]) / 100 : parseFloat(mRgb[4]);
        if (!Number.isFinite(a) || (requireOpaque && a < 1)) return null;
      }
      const c255 = (v) =>
        Math.max(0, Math.min(255, Math.round(v.endsWith('%') ? parseFloat(v) * 2.55 : Number(v))));
      return [c255(mRgb[1]), c255(mRgb[2]), c255(mRgb[3])];
    }
    const mSrgb = s.match(/^color\(\s*srgb\s+([\d.]+%?)\s+([\d.]+%?)\s+([\d.]+%?)(?:\s*\/\s*([\d.%]+))?\s*\)$/i);
    if (mSrgb) {
      if (mSrgb[4] !== undefined) {
        const a = mSrgb[4].endsWith('%') ? parseFloat(mSrgb[4]) / 100 : parseFloat(mSrgb[4]);
        if (!Number.isFinite(a) || (requireOpaque && a < 1)) return null;
      }
      const f255 = (v) =>
        Math.max(0, Math.min(255, Math.round(v.endsWith('%') ? parseFloat(v) * 2.55 : parseFloat(v) * 255)));
      return [f255(mSrgb[1]), f255(mSrgb[2]), f255(mSrgb[3])];
    }
    return null;
  }

  function parseColorToHex6(rawColor) {
    const rgb = parseColorToRgb(rawColor, true);
    if (!rgb) return null;
    const h2 = (v) => v.toString(16).padStart(2, '0');
    return ('#' + h2(rgb[0]) + h2(rgb[1]) + h2(rgb[2])).toUpperCase();
  }

  function computeColorLuminance(rawColor) {
    const rgb = parseColorToRgb(rawColor, false);
    if (!rgb) return null;
    return (0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2]) / 255;
  }

  let colorProbeCanvasCtx = null;
  function parseCssColorViaCanvasHex6(rawColor) {
    if (!rawColor || typeof document === 'undefined') return null;
    try {
      if (!colorProbeCanvasCtx) {
        const c = document.createElement('canvas');
        c.width = 1;
        c.height = 1;
        colorProbeCanvasCtx = c.getContext('2d', { willReadFrequently: true });
      }
      if (!colorProbeCanvasCtx) return null;
      colorProbeCanvasCtx.clearRect(0, 0, 1, 1);
      colorProbeCanvasCtx.fillStyle = 'rgba(0, 0, 0, 0)';
      colorProbeCanvasCtx.fillStyle = rawColor;
      colorProbeCanvasCtx.fillRect(0, 0, 1, 1);
      const d = colorProbeCanvasCtx.getImageData(0, 0, 1, 1).data;
      if (!d || d[3] < 242) return null;
      const h2 = (v) => v.toString(16).padStart(2, '0');
      return ('#' + h2(d[0]) + h2(d[1]) + h2(d[2])).toUpperCase();
    } catch (e) {
      return null;
    }
  }

  function resolveCssColorToHex6(propName, targetEl, fallbackHex) {
    try {
      const el = targetEl || document.body || document.documentElement;
      if (!el || typeof getComputedStyle !== 'function') return fallbackHex;
      const cs = getComputedStyle(el);
      let cur = (cs.getPropertyValue(propName) || '').trim();
      let hex = parseColorToHex6(cur);
      for (let depth = 0; depth < 4 && !hex && cur && cur.includes('var('); depth++) {
        cur = cur
          .replace(/var\(\s*(--[A-Za-z0-9_-]+)(?:\s*,\s*([^)]+))?\s*\)/g, (_, vName, fb) => {
            return (cs.getPropertyValue(vName) || fb || '').trim();
          })
          .trim();
        hex = parseColorToHex6(cur);
      }
      if (!hex && cur && !cur.includes('var(')) {
        hex = parseCssColorViaCanvasHex6(cur);
      }
      if (!hex && cur) {
        const host = document.head || document.documentElement;
        if (host) {
          const probe = document.createElement('span');
          probe.style.cssText =
            'position:fixed!important;left:-9999px!important;top:-9999px!important;pointer-events:none!important;display:none!important;';
          probe.style.setProperty('color', cur.includes('var(') ? `var(${propName})` : cur, 'important');
          host.appendChild(probe);
          try {
            const resolved = getComputedStyle(probe).color;
            hex = parseColorToHex6(resolved) || parseCssColorViaCanvasHex6(resolved);
          } finally {
            probe.remove();
          }
        }
      }
      return hex || fallbackHex;
    } catch (e) {
      return fallbackHex;
    }
  }

  function syncWinTitleBarOverlay(isDark, force = false, customFallbacks = null) {
    if (IS_SWARM_PLUGIN_FRAME || DETECTED_OS !== 'win32') return;
    const _natWin = getNativeApi();
    if (_natWin?.customWindowControls === true) return;
    try {
      const setOverlay = _natWin?.setTitleBarOverlay;
      if (typeof setOverlay !== 'function') return;
      const targetEl = document.body || document.documentElement;
      if (!targetEl || typeof getComputedStyle !== 'function') return;
      const curPreset = document.documentElement ? document.documentElement.getAttribute('data-ag-preset') : '';
      const curDarkPreset = document.documentElement ? document.documentElement.getAttribute('data-ag-dark-preset') : '';
      const defaultLightBg =
        curPreset === 'native'
          ? '#FAFAFA'
          : curPreset === 'absolutely'
            ? '#F7F5F0'
            : curPreset === 'vintage-deep'
              ? '#E3D9C8'
              : curPreset === 'claude-desktop-purewhite'
                ? '#EFECE5'
                : '#E8E3D9';
      const defaultDarkBg =
        curPreset === 'native' ? '#18181A' : curDarkPreset === 'claude-warm' ? '#1B1A18' : '#101417';
      const defaultLightFg =
        curPreset === 'native'
          ? '#0A0A0C'
          : curPreset === 'absolutely' || curPreset === 'claude-desktop-purewhite'
            ? '#1F1E1D'
            : curPreset === 'vintage-deep'
              ? '#26221C'
              : '#24221F';
      const defaultDarkFg =
        curPreset === 'native' ? '#FAFAFA' : curDarkPreset === 'claude-warm' ? '#F3F0E4' : '#E4E8E9';
      const fbBg = (customFallbacks && customFallbacks.bg) || (isDark ? defaultDarkBg : defaultLightBg);
      const fbFg = (customFallbacks && customFallbacks.fg) || (isDark ? defaultDarkFg : defaultLightFg);
      // 优先读取不参与 CSS transition 插值的自定义属性 --sidebar / --foreground，从根源避开切换瞬间 2.4%~60% 半过渡色帧（Issue #42）
      const menuItem = document.querySelector('[data-testid="title-menu-bar-item"]');
      const titleBarEl = menuItem && menuItem.closest ? menuItem.closest('.bg-sidebar, header') : null;
      const sidebarEl = document.querySelector('[data-testid="conversation-list-sidebar"]');
      const varBgHex = resolveCssColorToHex6('--sidebar', targetEl, '');
      const varFgHex = resolveCssColorToHex6('--foreground', targetEl, '');
      const titleBarBgHex = titleBarEl ? parseColorToHex6(getComputedStyle(titleBarEl).backgroundColor) : null;
      const sidebarBgHex = sidebarEl ? parseColorToHex6(getComputedStyle(sidebarEl).backgroundColor) : null;
      const directFgHex = parseColorToHex6(getComputedStyle(targetEl).color);
      const rawBgHex = varBgHex || titleBarBgHex || sidebarBgHex || fbBg;
      const rawFgHex = varFgHex || directFgHex || fbFg;
      // 明暗极性 + 前后景对比度双守卫（Issue #42）：防止浅底浅字或中灰过渡帧锁死
      const bgLum = computeColorLuminance(rawBgHex);
      const fgLum = computeColorLuminance(rawFgHex);
      const bgPolarityOk = bgLum !== null && (isDark ? bgLum <= 0.45 : bgLum >= 0.45);
      const fgPolarityOk = fgLum !== null && (isDark ? fgLum >= 0.48 : fgLum <= 0.42);
      const bgHex = bgPolarityOk ? rawBgHex : fbBg;
      const finalBgLum = computeColorLuminance(bgHex);
      const contrastOk = finalBgLum !== null && fgLum !== null && Math.abs(finalBgLum - fgLum) >= 0.4;
      const fgHex = fgPolarityOk && contrastOk ? rawFgHex : fbFg;
      const sig = bgHex + '|' + fgHex;
      if (force || window.__ag_last_overlay_sig !== sig) {
        window.__ag_last_overlay_sig = sig;
        Promise.resolve(setOverlay({ color: bgHex, symbolColor: fgHex })).catch(() => {});
      }
    } catch (e) {}
  }

  function syncCurtainSurfaceColor(force = false) {
    if (IS_SWARM_PLUGIN_FRAME) return;
    try {
      const setThemeColor = getWcvBrowserApi()?.setThemeColor;
      if (typeof setThemeColor !== 'function') return;
      const targetEl = document.body || document.documentElement;
      if (!targetEl || typeof getComputedStyle !== 'function') return;
      const cs = getComputedStyle(targetEl);
      let hex = parseColorToHex6(cs.backgroundColor);
      if (!hex) {
        hex = resolveCssColorToHex6('--background', targetEl, null);
      }
      if (hex && (force || window.__ag_last_curtain_hex !== hex)) {
        window.__ag_last_curtain_hex = hex;
        Promise.resolve(setThemeColor(hex)).catch(() => {});
      }
    } catch (e) {}
  }

  // 若用户在 user/config.json 中将 enabled 设为 false，执行无损卸载还原
  if (!ENABLED) {
    const s0f = document.getElementById('ag-font-faces');
    if (s0f) s0f.remove();
    const s1 = document.getElementById('ag-custom-fonts');
    if (s1) s1.remove();
    const s1w = document.getElementById('ag-ui-widgets');
    if (s1w) s1w.remove();
    const s1v = document.getElementById('ag-user-theme-vars');
    if (s1v) s1v.remove();
    const s2 = document.getElementById('antigravity-user-custom-style');
    if (s2) s2.remove();
    const s2p = document.getElementById('ag-user-plugin-widgets');
    if (s2p) s2p.remove();
    const s2f = document.getElementById('ag-v10-font-override');
    if (s2f) s2f.remove();
    const sSwarmFont = document.getElementById('ag-swarm-google-fonts');
    if (sSwarmFont) sSwarmFont.remove();
    const sGsfFont = document.getElementById('ag-google-sans-flex-fonts');
    if (sGsfFont) sGsfFont.remove();
    try {
      document.querySelectorAll('#ag-live-metrics-pill, .ag-live-metrics-pill, [data-ag-metrics-pill]').forEach((el) => el.remove());
      document.querySelectorAll('[data-ag-row-mode]').forEach((el) => el.removeAttribute('data-ag-row-mode'));
    } catch (e) {}
    const tt = document.getElementById('ag-live-metrics-tooltip');
    if (tt) tt.remove();
    if (window.__ag_metrics_tt_hide_timer) {
      try {
        clearTimeout(window.__ag_metrics_tt_hide_timer);
      } catch (e) {}
      window.__ag_metrics_tt_hide_timer = null;
    }
    if (window.__ag_metrics_tt_show_timer) {
      try {
        clearTimeout(window.__ag_metrics_tt_show_timer);
      } catch (e) {}
      window.__ag_metrics_tt_show_timer = null;
    }
    window.__ag_metrics_tt_intent_pill = null;
    window.__ag_active_tooltip_pill = null;
    window.__ag_pill_tooltip_map = null;
    window.__ag_metrics_focusin_fn = null;
    window.__ag_metrics_click_fn = null;
    window.__ag_metrics_by_id = null;
    window.__ag_watched_cascade_ids = null;
    window.__ag_watched_cascade_id = '';
    window.__ag_watched_cascade_sig = '';
    window.__ag_last_metrics = null;
    cleanupTokenAnalyticsDom();
    cleanupContextMenuDom();
    const themeBtnTt = document.getElementById('ag-theme-btn-tooltip');
    if (themeBtnTt) themeBtnTt.remove();
    if (window.__ag_theme_btn_tt_timer) {
      try {
        clearTimeout(window.__ag_theme_btn_tt_timer);
      } catch (e) {}
      window.__ag_theme_btn_tt_timer = null;
    }
    if (window.__ag_appearance_toggle_observer) {
      try {
        window.__ag_appearance_toggle_observer.disconnect();
      } catch (e) {}
      window.__ag_appearance_toggle_observer = null;
    }
    if (window.__ag_appearance_btn_attr_observer) {
      try {
        window.__ag_appearance_btn_attr_observer.disconnect();
      } catch (e) {}
      window.__ag_appearance_btn_attr_observer = null;
    }
    try {
      document.querySelectorAll('[data-ag-sys-follow-row="1"]').forEach((el) => el.remove());
      document.querySelectorAll('[data-ag-lang-row="1"]').forEach((el) => el.remove());
      if (window.__ag_cm_translate_listener) {
        try {
          document.removeEventListener('__ag_cm_req', window.__ag_cm_translate_listener);
        } catch (e) {}
        window.__ag_cm_translate_listener = null;
      }
      window.__ag_translate_context_menu_items = null;
      window.__ag_lookup_user_override = null;
      if (document.documentElement) {
        document.documentElement.removeAttribute('data-ag-lang');
      }
      document.querySelectorAll('button[data-ag-warm-night-btn], button[data-ag-morandi-btn]').forEach((el) => el.remove());
      document.querySelectorAll('svg[data-ag-agy-logo="1"], svg[data-ag-claude-spark="1"]').forEach((el) => el.remove());
      document.querySelectorAll('button[data-ag-native-theme-slot="system"]').forEach((btn) => {
        btn.removeAttribute('data-ag-grad-id');
        if (typeof btn.__ag_orig_sys_aria === 'string') {
          if (btn.__ag_orig_sys_aria) btn.setAttribute('aria-label', btn.__ag_orig_sys_aria);
          else btn.removeAttribute('aria-label');
        }
      });
      document.querySelectorAll('button[data-ag-native-theme-slot="light"]').forEach((btn) => {
        if (typeof btn.__ag_orig_light_aria === 'string') {
          if (btn.__ag_orig_light_aria) btn.setAttribute('aria-label', btn.__ag_orig_light_aria);
          else btn.removeAttribute('aria-label');
        }
      });
      document.querySelectorAll('button[data-ag-native-theme-slot="dark"]').forEach((btn) => {
        if (typeof btn.__ag_orig_dark_aria === 'string') {
          if (btn.__ag_orig_dark_aria) btn.setAttribute('aria-label', btn.__ag_orig_dark_aria);
          else btn.removeAttribute('aria-label');
        }
      });
      document.querySelectorAll('[data-ag-theme-toggle-group]').forEach((g) => {
        g.removeAttribute('data-ag-theme-toggle-group');
        g.removeAttribute('data-ag-active-slot');
        g.removeAttribute('data-ag-active-night');
        g.removeAttribute('data-ag-active-light');
        g.removeAttribute('data-ag-active-native');
      });
      document.querySelectorAll('[data-ag-native-theme-slot]').forEach((b) => {
        b.removeAttribute('data-ag-native-theme-slot');
      });
    } catch (e) {}
    if (window.__ag_tt_guard_interval) {
      try {
        clearInterval(window.__ag_tt_guard_interval);
      } catch (e) {}
      window.__ag_tt_guard_interval = null;
    }
    window.__ag_tt_suppressed_btn = null;
    if (document.documentElement && document.documentElement.hasAttribute('data-ag-suppress-native-tt')) {
      document.documentElement.removeAttribute('data-ag-suppress-native-tt');
    }
    window.__ag_tt_global_dismiss_fn = null;
    window.__ag_tt_global_dismiss_v2_fn = null;
    if (window.__ag_surface_sync_raf) {
      try {
        cancelAnimationFrame(window.__ag_surface_sync_raf);
      } catch (e) {}
      window.__ag_surface_sync_raf = null;
    }
    if (window.__ag_surface_settle_timer) {
      try {
        clearTimeout(window.__ag_surface_settle_timer);
      } catch (e) {}
      window.__ag_surface_settle_timer = null;
    }
    if (window.__ag_mode_obs_raf) {
      try {
        cancelAnimationFrame(window.__ag_mode_obs_raf);
      } catch (e) {}
      window.__ag_mode_obs_raf = null;
    }
    if (window.__ag_mode_obs_timer) {
      try {
        clearTimeout(window.__ag_mode_obs_timer);
      } catch (e) {}
      window.__ag_mode_obs_timer = null;
    }
    if (window.__ag_appearance_scan_raf) {
      try {
        cancelAnimationFrame(window.__ag_appearance_scan_raf);
      } catch (e) {}
      window.__ag_appearance_scan_raf = null;
    }
    if (window.__ag_appearance_scan_timer) {
      try {
        clearTimeout(window.__ag_appearance_scan_timer);
      } catch (e) {}
      window.__ag_appearance_scan_timer = null;
    }
    if (window.__ag_persist_preset_timer) {
      try {
        clearTimeout(window.__ag_persist_preset_timer);
      } catch (e) {}
      window.__ag_persist_preset_timer = null;
    }
    window.__ag_pending_persist_map = null;
    window.__ag_set_dark_preset_fn = null;
    window.__ag_set_light_preset_fn = null;
    window.__ag_set_host_light_preset = null;
    window.__ag_handle_native_theme_btn_click = null;
    window.__ag_handle_native_theme_btn_hover = null;
    window.__ag_handle_custom_theme_btn_click = null;
    window.__ag_handle_sys_follow_toggle = null;
    window.__ag_sync_warm_night_btn_fn = null;
    window.__ag_ensure_warm_night_btn_fn = null;
    if (window.__ag_i18n_observer) {
      try {
        window.__ag_i18n_observer.disconnect();
      } catch (e) {}
      window.__ag_i18n_observer = null;
    }
    if (window.__ag_user_231_observer) {
      try {
        window.__ag_user_231_observer.disconnect();
      } catch (e) {}
      window.__ag_user_231_observer = null;
    }
    if (window.__ag_metrics_ro) {
      try {
        window.__ag_metrics_ro.disconnect();
      } catch (e) {}
      window.__ag_metrics_ro = null;
      window.__ag_metrics_ro_target = null;
      window.__ag_metrics_ro_observed = null;
      window.__ag_last_metrics_layout_sig = '';
    }
    if (window.__ag_metrics_route_watcher) {
      try {
        clearInterval(window.__ag_metrics_route_watcher);
      } catch (e) {}
      window.__ag_metrics_route_watcher = null;
    }
    if (window.__ag_theme_mode_observer) {
      try {
        window.__ag_theme_mode_observer.disconnect();
      } catch (e) {}
      window.__ag_theme_mode_observer = null;
    }
    if (window.__ag_mql_cleanup) {
      try {
        window.__ag_mql_cleanup();
      } catch (e) {}
      window.__ag_mql_cleanup = null;
    }
    if (window.__ag_zoom_timer) {
      try {
        clearTimeout(window.__ag_zoom_timer);
      } catch (e) {}
      window.__ag_zoom_timer = null;
    }
    if (window.__ag_self_zoom_timer) {
      try {
        clearTimeout(window.__ag_self_zoom_timer);
      } catch (e) {}
      window.__ag_self_zoom_timer = null;
    }
    window.__ag_self_zooming = false;
    window.__ag_zoom_keydown_fn = null;
    window.__ag_zoom_resize_fn = null;
    window.__ag_settings_click_fn = null;
    window.__ag_sync_preset_fn = null;
    window.__ag_host_theme_mode = null;
    window.__ag_host_dark_preset = null;
    window.__ag_host_light_preset = null;
    window.__ag_set_host_theme_mode = null;
    window.__ag_set_host_dark_preset = null;
    window.__ag_resolved_theme_mode = null;
    window.__ag_last_surface_sync_key = '';
    window.__ag_body_ready = false;
    applyThemeVars({}, {});
    document.documentElement.removeAttribute('data-ag-preset');
    document.documentElement.removeAttribute('data-ag-dark-preset');
    document.documentElement.removeAttribute('data-ag-theme-mode');
    document.documentElement.removeAttribute('data-ag-page-type');
    document.documentElement.removeAttribute('data-ag-wax-seal');
    document.documentElement.removeAttribute('data-ag-suppress-native-tt');
    document.documentElement.removeAttribute('data-ag-os');
    const restoreNativeSurfaces = () => {
      syncCurtainSurfaceColor(true);
      if (IS_SWARM_PLUGIN_FRAME) {
        if (typeof window.__ag_cleanup_swarm_dom_shields === 'function') {
          try {
            window.__ag_cleanup_swarm_dom_shields(true);
          } catch (e) {}
        }
        if (document.documentElement) {
          document.documentElement.style.removeProperty('--ag-swarm-theme-rev');
        }
        delete window.__ag_last_swarm_theme_sig;
        if (window.__ag_swarm_owned_cs && document.documentElement) {
          document.documentElement.style.removeProperty('color-scheme');
          window.__ag_swarm_owned_cs = false;
        }
        window.__ag_swarm_wrote_native_dark_vars = false;
        if (window.__ag_swarm_orig_data_theme !== undefined && document.documentElement) {
          if (window.__ag_swarm_orig_data_theme === null) {
            document.documentElement.removeAttribute('data-theme');
          } else {
            document.documentElement.setAttribute('data-theme', window.__ag_swarm_orig_data_theme);
          }
          delete window.__ag_swarm_orig_data_theme;
        }
      } else {
        const hEl = document.documentElement;
        const bEl = document.body;
        const sysDark = !!(
          typeof window.matchMedia === 'function' && window.matchMedia('(prefers-color-scheme: dark)').matches
        );
        const hDataTheme = hEl ? hEl.getAttribute('data-theme') : null;
        const bHydrated = !!(bEl && (bEl.hasAttribute('data-agy-theme') || bEl.hasAttribute('data-newux-theme')));
        let nativeDark = false;
        if (
          hDataTheme === 'dark' ||
          (bEl && (bEl.classList.contains('dark') || bEl.classList.contains('theme-dark') || bEl.classList.contains('dark-theme')))
        ) {
          nativeDark = true;
        } else if (
          hDataTheme === 'light' ||
          (bEl && (bEl.classList.contains('theme-light') || bEl.classList.contains('light-theme') || bEl.classList.contains('light')))
        ) {
          nativeDark = false;
        } else if (hEl && hEl.style.colorScheme === 'dark') {
          nativeDark = true;
        } else if (hEl && hEl.style.colorScheme === 'light') {
          nativeDark = false;
        } else if (bHydrated) {
          nativeDark = false;
        } else if (boot.hostThemeMode === 'dark') {
          nativeDark = true;
        } else if (boot.hostThemeMode === 'light') {
          nativeDark = false;
        } else {
          nativeDark = sysDark;
        }
        syncWinTitleBarOverlay(nativeDark, true, {
          bg: nativeDark ? '#18181A' : '#FAFAFA',
          fg: nativeDark ? '#FAFAFA' : '#0A0A0C'
        });
      }
    };
    restoreAllTranslations(document.body);
    restoreNativeSurfaces();
    if (!document.body && typeof document.addEventListener === 'function') {
      if (window.__ag_disabled_dcl_fn) {
        document.removeEventListener('DOMContentLoaded', window.__ag_disabled_dcl_fn);
      }
      window.__ag_disabled_dcl_fn = () => {
        window.__ag_disabled_dcl_fn = null;
        restoreAllTranslations(document.body);
        restoreNativeSurfaces();
      };
      document.addEventListener('DOMContentLoaded', window.__ag_disabled_dcl_fn, { once: true });
    }
    window.__ag_patch_version = PATCH_VERSION + '-disabled';
    return;
  }

  if (window.__ag_disabled_dcl_fn && typeof document.removeEventListener === 'function') {
    document.removeEventListener('DOMContentLoaded', window.__ag_disabled_dcl_fn);
    window.__ag_disabled_dcl_fn = null;
  }

  // ============================================================================
  // 1. 注入 Google Sans Flex 防脱靶保底样式表（兼容 settings.json font.family / hasEditor / Swarm 子帧）、更纱黑体与主题样式
  // ============================================================================
  const headTarget = document.head || document.getElementsByTagName('head')[0] || document.documentElement;

  const legacySwarmFont = document.getElementById('ag-swarm-google-fonts');
  if (legacySwarmFont) legacySwarmFont.remove();

  function hasNativeGoogleSansFlexStylesheet() {
    if (document.getElementById('agy-new-themes-fonts')) return true;
    if (!document.querySelectorAll) return false;
    const links = document.querySelectorAll('link[rel="stylesheet"][href*="fonts.googleapis.com"]');
    for (let i = 0; i < links.length; i++) {
      const lnk = links[i];
      if (lnk.id === 'ag-google-sans-flex-fonts') continue;
      const href = String(lnk.getAttribute('href') || '');
      if (href.includes('Google+Sans+Flex') || href.includes('Google%20Sans%20Flex')) {
        return true;
      }
    }
    return false;
  }

  function dedupFallbackGoogleFontsLink() {
    if (MODULES.googleFonts === false || hasNativeGoogleSansFlexStylesheet()) {
      const dupGsf = document.getElementById('ag-google-sans-flex-fonts');
      if (dupGsf) dupGsf.remove();
      return true;
    }
    return false;
  }

  dedupFallbackGoogleFontsLink();

  // 三段式物理隔离：
  // 1) #ag-font-faces（纯 @font-face 注册表，常驻永不 disabled，杜绝切换时销毁重建 CSSFontFace / Skia 字形纹理缓存引发的缺字空白）
  // 2) #ag-custom-fonts（纯主题色彩与字体选择器规则，点「原版配色」时一键 disabled=true 零开销退回原版）
  // 3) #ag-ui-widgets（五段式胶囊按钮、底部圆环小胶囊、Token 统计面板，常驻在线）
  const THEME_RULES_SPLIT_MARKER = '/* __AG_THEME_RULES_START__ */';
  const WIDGETS_CSS_SPLIT_MARKER = '/* __AG_WIDGETS_CSS_START__ */';
  const rulesSplitIdx = CSS_TEXT.indexOf(THEME_RULES_SPLIT_MARKER);
  const widgetsSplitIdx = CSS_TEXT.indexOf(WIDGETS_CSS_SPLIT_MARKER);
  const FONT_FACES_ONLY_CSS = rulesSplitIdx >= 0 ? CSS_TEXT.slice(0, rulesSplitIdx) : '';
  const THEME_ONLY_CSS =
    rulesSplitIdx >= 0
      ? widgetsSplitIdx >= 0
        ? CSS_TEXT.slice(rulesSplitIdx, widgetsSplitIdx)
        : CSS_TEXT.slice(rulesSplitIdx)
      : widgetsSplitIdx >= 0
        ? CSS_TEXT.slice(0, widgetsSplitIdx)
        : CSS_TEXT;
  const WIDGETS_ONLY_CSS = widgetsSplitIdx >= 0 ? CSS_TEXT.slice(widgetsSplitIdx) : '';

  if (FONT_FACES_ONLY_CSS) {
    let ffStyle = document.getElementById('ag-font-faces');
    if (!ffStyle) {
      ffStyle = document.createElement('style');
      ffStyle.id = 'ag-font-faces';
      if (headTarget) headTarget.appendChild(ffStyle);
    }
    if (ffStyle.textContent !== FONT_FACES_ONLY_CSS) {
      ffStyle.textContent = FONT_FACES_ONLY_CSS;
    }
    if (ffStyle.disabled) ffStyle.disabled = false;
  }

  let style = document.getElementById('ag-custom-fonts');
  if (!style) {
    style = document.createElement('style');
    style.id = 'ag-custom-fonts';
    if (headTarget) headTarget.appendChild(style);
  }
  if (style && style.textContent !== THEME_ONLY_CSS) {
    style.textContent = THEME_ONLY_CSS;
    window.__ag_style_rev = (window.__ag_style_rev || 0) + 1;
  }

  let widgetStyle = document.getElementById('ag-ui-widgets');
  if (WIDGETS_ONLY_CSS) {
    if (!widgetStyle) {
      widgetStyle = document.createElement('style');
      widgetStyle.id = 'ag-ui-widgets';
      if (headTarget) headTarget.appendChild(widgetStyle);
    }
    if (widgetStyle.textContent !== WIDGETS_ONLY_CSS) {
      widgetStyle.textContent = WIDGETS_ONLY_CSS;
      window.__ag_style_rev = (window.__ag_style_rev || 0) + 1;
    }
  } else if (widgetStyle) {
    widgetStyle.remove();
  }

  document.documentElement.setAttribute('data-ag-wax-seal', MODULES.composerWaxSeal === false ? 'off' : 'on');
  const detectedOs = DETECTED_OS;
  document.documentElement.setAttribute('data-ag-os', detectedOs);
  applyThemeVars(THEME_VARS, DARK_THEME_VARS);

  function splitUserCustomCss(rawCss) {
    const src = String(rawCss || '');
    const startMark = '/* __AG_PLUGIN_QUOTA_BAR_START__ */';
    const endMark = '/* __AG_PLUGIN_QUOTA_BAR_END__ */';
    const sIdx = src.indexOf(startMark);
    const eIdx = sIdx >= 0 ? src.indexOf(endMark, sIdx + startMark.length) : -1;
    if (sIdx >= 0 && eIdx > sIdx) {
      const endPos = eIdx + endMark.length;
      const pluginCss = src.slice(sIdx, endPos).trim();
      const restCss = (src.slice(0, sIdx) + src.slice(endPos)).trim();
      return { pluginCss, themeCss: restCss };
    }
    return { pluginCss: '', themeCss: src.trim() };
  }

  function normalizeQuotaCssBody(css, startMark, endMark) {
    const s = String(css || '');
    const si = s.indexOf(startMark);
    const ei = si >= 0 ? s.indexOf(endMark, si + startMark.length) : -1;
    const body = si >= 0 && ei > si ? s.slice(si + startMark.length, ei) : s;
    return body.replace(/\r\n/g, '\n').trim();
  }

  function dedupeBundledPluginCss(pluginCss) {
    if (!pluginCss) return '';
    try {
      const uiStyle = document.getElementById('ag-ui-widgets');
      const uiText = uiStyle && !uiStyle.disabled ? String(uiStyle.textContent || '') : '';
      const bStart = '/* __AG_BUNDLED_QUOTA_BAR_CSS_START__ */';
      const bEnd = '/* __AG_BUNDLED_QUOTA_BAR_CSS_END__ */';
      if (uiText && uiText.includes(bStart) && uiText.includes(bEnd)) {
        const bundledBody = normalizeQuotaCssBody(uiText, bStart, bEnd);
        const userBody = normalizeQuotaCssBody(
          pluginCss,
          '/* __AG_PLUGIN_QUOTA_BAR_START__ */',
          '/* __AG_PLUGIN_QUOTA_BAR_END__ */'
        ).replace(/\/\*\s*__AG_QUOTA_BAR_GUARD_START__\s*\*\/[\s\S]*?\/\*\s*__AG_QUOTA_BAR_GUARD_END__\s*\*\//g, '').trim();
        if (bundledBody && userBody && bundledBody === userBody) {
          return '/* __AG_PLUGIN_QUOTA_BAR_DEDUPED_TO_UI_WIDGETS__ */';
        }
      }
    } catch (_) {}
    return pluginCss;
  }

  function applyUserCustomCss(rawCss) {
    const h = document.head || document.getElementsByTagName('head')[0] || document.documentElement;
    const { pluginCss: rawPluginCss, themeCss } = MODULES.customCss ? splitUserCustomCss(rawCss) : { pluginCss: '', themeCss: '' };
    const pluginCss = dedupeBundledPluginCss(rawPluginCss);

    let pluginStyle = document.getElementById('ag-user-plugin-widgets');
    if (pluginCss) {
      if (!pluginStyle) {
        pluginStyle = document.createElement('style');
        pluginStyle.id = 'ag-user-plugin-widgets';
        if (h) h.appendChild(pluginStyle);
      }
      if (pluginStyle.textContent !== pluginCss) {
        pluginStyle.textContent = pluginCss;
        window.__ag_style_rev = (window.__ag_style_rev || 0) + 1;
      }
      if (pluginStyle.disabled) pluginStyle.disabled = false;
      if (pluginStyle.sheet && pluginStyle.sheet.disabled) {
        try {
          pluginStyle.sheet.disabled = false;
        } catch (e) {}
      }
    } else if (pluginStyle) {
      pluginStyle.remove();
      window.__ag_style_rev = (window.__ag_style_rev || 0) + 1;
    }

    let userStyle = document.getElementById('antigravity-user-custom-style');
    if (themeCss) {
      if (!userStyle) {
        userStyle = document.createElement('style');
        userStyle.id = 'antigravity-user-custom-style';
        if (h) h.appendChild(userStyle);
      }
      if (userStyle.textContent !== themeCss) {
        userStyle.textContent = themeCss;
        window.__ag_style_rev = (window.__ag_style_rev || 0) + 1;
      }
    } else if (userStyle) {
      userStyle.remove();
      window.__ag_style_rev = (window.__ag_style_rev || 0) + 1;
    }
  }
  applyUserCustomCss(CUSTOM_CSS_TEXT);

  // V10.2 独立混搭字体引擎 (#ag-v10-font-override 常驻启用，独立于配色主题，原版配色与各皮肤下均生效)
  const V10_FONT_PREFS_DEFAULT = { ui: 'default', chat: 'default', input: 'default', code: 'default', chatSize: 'default' };
  const V10_CHAT_SIZE_ALLOWED = new Set(['default', '14px', '15px', '16px', '17px', '18px']);
  const V10_FONT_CATALOG = {
    ui: [
      { id: 'default', zh: '默认（跟随主题/原版）', en: 'Default (Theme / Native)', stack: '', resetAxes: false },
      { id: 'pingfang', zh: '苹方 (PingFang SC)', en: 'PingFang SC (Apple)', stack: "-apple-system, BlinkMacSystemFont, 'PingFang SC', 'Hiragino Sans GB', sans-serif", resetAxes: true },
      { id: 'pingfang-gsf', zh: '官方西文 + 苹方中文', en: 'Google Sans + PingFang SC', stack: "'Google Sans Flex', 'Google Sans', 'PingFang SC', 'Hiragino Sans GB', sans-serif", resetAxes: false },
      { id: 'sarasa-ui', zh: '更纱黑体 UI', en: 'Sarasa UI SC', stack: "'AgSarasaUI', 'Sarasa UI SC', '更纱黑体 UI SC', 'PingFang SC', sans-serif", resetAxes: true },
      { id: 'sarasa-gsf', zh: '官方西文 + 更纱黑体 UI', en: 'Google Sans + Sarasa UI SC', stack: "'Google Sans Flex', 'Google Sans', 'AgSarasaUI', 'Sarasa UI SC', '更纱黑体 UI SC', 'PingFang SC', sans-serif", resetAxes: false },
      { id: 'hiragino', zh: '冬青黑体 (Hiragino Sans GB)', en: 'Hiragino Sans GB', stack: "-apple-system, 'Hiragino Sans GB', 'PingFang SC', sans-serif", resetAxes: true },
      { id: 'heiti', zh: '黑体-简 (Heiti SC)', en: 'Heiti SC', stack: "-apple-system, 'Heiti SC', 'PingFang SC', sans-serif", resetAxes: true },
      { id: 'songti', zh: '宋体-简 (Songti SC)', en: 'Songti SC', stack: "Georgia, 'Songti SC', 'PingFang SC', serif", resetAxes: true },
      { id: 'kaiti', zh: '楷体-简 (Kaiti SC)', en: 'Kaiti SC', stack: "Georgia, 'Kaiti SC', 'PingFang SC', serif", resetAxes: true },
      { id: 'native-stock', zh: '官方原版字体 (Google Sans)', en: 'Original Stock Font', stack: "'Google Sans Flex', 'Google Sans', 'Inter', -apple-system, BlinkMacSystemFont, 'PingFang SC', sans-serif", resetAxes: false }
    ],
    chat: [
      { id: 'default', zh: '默认（跟随主题/原版）', en: 'Default (Theme / Native)', stack: '' },
      { id: 'pingfang', zh: '苹方 (PingFang SC)', en: 'PingFang SC (Apple)', stack: "-apple-system, BlinkMacSystemFont, 'PingFang SC', 'Hiragino Sans GB', sans-serif" },
      { id: 'pingfang-gsf', zh: '官方西文 + 苹方中文', en: 'Google Sans + PingFang SC', stack: "'Google Sans Flex', 'Google Sans', 'PingFang SC', 'Hiragino Sans GB', sans-serif" },
      { id: 'anthropic-pingfang', zh: 'Anthropic 衬线 + 苹方', en: 'Anthropic Serif + PingFang SC', stack: "'Anthropic Serif', 'Anthropic Serif Web', 'PingFang SC', Georgia, serif" },
      { id: 'anthropic-sarasa', zh: 'Anthropic 衬线 + 更纱 Slab（船板原配）', en: 'Anthropic Serif + Sarasa Slab', stack: "'Anthropic Serif', 'Anthropic Serif Web', 'Sarasa Mono Slab SC', 'Sarasa UI SC', 'PingFang SC', Georgia, serif" },
      { id: 'anthropic-songti', zh: 'Anthropic 衬线 + 宋体书卷', en: 'Anthropic Serif + Songti SC', stack: "'Anthropic Serif', 'Anthropic Serif Web', 'Songti SC', 'PingFang SC', Georgia, serif" },
      { id: 'sarasa-ui', zh: '更纱黑体 UI', en: 'Sarasa UI SC', stack: "'AgSarasaUI', 'Sarasa UI SC', '更纱黑体 UI SC', 'PingFang SC', sans-serif" },
      { id: 'sarasa-slab', zh: '等距更纱黑体 Slab', en: 'Sarasa Mono Slab SC', stack: "'Sarasa Mono Slab SC', '等距更纱黑体 Slab SC', 'PingFang SC', serif" },
      { id: 'hiragino', zh: '冬青黑体 (Hiragino Sans GB)', en: 'Hiragino Sans GB', stack: "-apple-system, 'Hiragino Sans GB', 'PingFang SC', sans-serif" },
      { id: 'songti', zh: '宋体-简 (Songti SC)', en: 'Songti SC', stack: "Georgia, 'Songti SC', 'PingFang SC', serif" },
      { id: 'kaiti', zh: '楷体-简 (Kaiti SC)', en: 'Kaiti SC', stack: "Georgia, 'Kaiti SC', 'PingFang SC', serif" }
    ],
    input: [
      { id: 'default', zh: '默认（跟随主题/原版）', en: 'Default (Theme / Native)', stack: '' },
      { id: 'pingfang', zh: '苹方 (PingFang SC)', en: 'PingFang SC (Apple)', stack: "-apple-system, BlinkMacSystemFont, 'PingFang SC', 'Hiragino Sans GB', sans-serif" },
      { id: 'pingfang-gsf', zh: '官方西文 + 苹方中文', en: 'Google Sans + PingFang SC', stack: "'Google Sans Flex', 'Google Sans', 'PingFang SC', 'Hiragino Sans GB', sans-serif" },
      { id: 'sarasa-ui', zh: '更纱黑体 UI', en: 'Sarasa UI SC', stack: "'AgSarasaUI', 'Sarasa UI SC', '更纱黑体 UI SC', 'PingFang SC', sans-serif" },
      { id: 'sarasa-slab', zh: '等距更纱黑体 Slab（船板原配）', en: 'Sarasa Mono Slab SC', stack: "'Sarasa Mono Slab SC', '等距更纱黑体 Slab SC', 'Anthropic Mono', 'PingFang SC', monospace" },
      { id: 'sf-mono-pingfang', zh: 'SF Mono + 苹方', en: 'SF Mono + PingFang SC', stack: "ui-monospace, 'SF Mono', Menlo, 'PingFang SC', monospace" },
      { id: 'anthropic-mono-pingfang', zh: 'Anthropic Mono + 苹方', en: 'Anthropic Mono + PingFang SC', stack: "'Anthropic Mono', 'Anthropic Mono Web', 'PingFang SC', ui-monospace, monospace" },
      { id: 'hiragino', zh: '冬青黑体 (Hiragino Sans GB)', en: 'Hiragino Sans GB', stack: "-apple-system, 'Hiragino Sans GB', 'PingFang SC', sans-serif" }
    ],
    code: [
      { id: 'default', zh: '默认（跟随主题/原版）', en: 'Default (Theme / Native)', stack: '' },
      { id: 'sf-mono-pingfang', zh: 'SF Mono + 苹方', en: 'SF Mono + PingFang SC', stack: "ui-monospace, 'SF Mono', Menlo, 'PingFang SC', monospace" },
      { id: 'menlo-pingfang', zh: 'Menlo + 苹方', en: 'Menlo + PingFang SC', stack: "Menlo, Monaco, 'PingFang SC', monospace" },
      { id: 'monaco-pingfang', zh: 'Monaco + 苹方', en: 'Monaco + PingFang SC', stack: "Monaco, Menlo, 'PingFang SC', monospace" },
      { id: 'anthropic-mono-pingfang', zh: 'Anthropic Mono + 苹方', en: 'Anthropic Mono + PingFang SC', stack: "'Anthropic Mono', 'Anthropic Mono Web', 'PingFang SC', ui-monospace, monospace" },
      { id: 'anthropic-mono-sarasa', zh: 'Anthropic Mono + 更纱 Slab（船板原配）', en: 'Anthropic Mono + Sarasa Slab', stack: "'Anthropic Mono', 'Anthropic Mono Web', 'Sarasa Mono Slab SC', ui-monospace, monospace" },
      { id: 'sarasa-slab', zh: '等距更纱黑体 Slab', en: 'Sarasa Mono Slab SC', stack: "'Sarasa Mono Slab SC', '等距更纱黑体 Slab SC', ui-monospace, Menlo, monospace" },
      { id: 'pingfang', zh: '苹方 (PingFang SC)', en: 'PingFang SC (Apple)', stack: "'PingFang SC', 'Hiragino Sans GB', sans-serif" }
    ]
  };

  function sanitizeFontFamilyLiteral(name) {
    return String(name || '').replace(/['"\\;\r\n{}\u0000]/g, '').trim().slice(0, 96);
  }

  function normalizeSingleFontChoice(slot, rawVal) {
    const val = String(rawVal || 'default').trim();
    if (!val || val === 'default') return 'default';
    if (val.startsWith('custom:')) {
      const fam = sanitizeFontFamilyLiteral(val.slice(7));
      return fam ? 'custom:' + fam : 'default';
    }
    const list = V10_FONT_CATALOG[slot] || [];
    for (let i = 0; i < list.length; i++) {
      if (list[i].id === val) return val;
    }
    return 'default';
  }

  function normalizeV10FontPrefs(raw) {
    let obj = raw;
    if (typeof raw === 'string') {
      try {
        obj = JSON.parse(raw);
      } catch (e) {
        obj = {};
      }
    }
    if (!obj || typeof obj !== 'object') obj = {};
    const rawSize = String(obj.chatSize || 'default').trim();
    return {
      ui: normalizeSingleFontChoice('ui', obj.ui),
      chat: normalizeSingleFontChoice('chat', obj.chat),
      input: normalizeSingleFontChoice('input', obj.input),
      code: normalizeSingleFontChoice('code', obj.code),
      chatSize: V10_CHAT_SIZE_ALLOWED.has(rawSize) ? rawSize : 'default'
    };
  }

  function readV10FontPrefs() {
    const raw = v10ReadStorage(V10_STORAGE_KEYS.fonts.ls);
    return normalizeV10FontPrefs(raw);
  }

  function resolveFontStackInfo(slot, val) {
    if (!val || val === 'default') return null;
    if (val.startsWith('custom:')) {
      const fam = sanitizeFontFamilyLiteral(val.slice(7));
      if (!fam) return null;
      const fb = slot === 'code' ? "'PingFang SC', ui-monospace, monospace" : "'PingFang SC', sans-serif";
      return { stack: `'${fam}', ${fb}`, resetAxes: slot === 'ui' };
    }
    const list = V10_FONT_CATALOG[slot] || [];
    for (let i = 0; i < list.length; i++) {
      if (list[i].id === val && list[i].stack) return list[i];
    }
    return null;
  }

  function buildV10FontOverrideCss(prefs) {
    if (!prefs || typeof prefs !== 'object') return '';
    const rules = [];
    const uiInfo = resolveFontStackInfo('ui', prefs.ui);
    if (uiInfo) {
      rules.push(
        `:root, html, body, body[data-agy-theme], body[data-agy-theme] :where(.font-sans), body[data-agy-font], body[data-agy-font="google-sans"], body[data-agy-font="inter"], body[data-agy-font] :where(.font-sans), .pdf-sdk-root { --font-sans: ${uiInfo.stack} !important; --vscode-font-family: var(--font-sans) !important; --default-font-family: var(--font-sans) !important; --font-family: var(--font-sans) !important; --sdk-font-family: var(--font-sans) !important; --sdk-comment-font-family: var(--font-sans) !important; }`,
        `html, body, body[data-agy-font], button, select, nav, header, aside, .inline-pill:not([data-uri^="file:"]):not([data-uri^="vscode-"]):not([href^="file:"]):not([href^="vscode-"]), .inline-pill:not([data-uri^="file:"]):not([data-uri^="vscode-"]):not([href^="file:"]):not([href^="vscode-"]) .select-text { font-family: var(--font-sans) !important;${uiInfo.resetAxes ? ' font-variation-settings: normal !important;' : ''} }`
      );
    }

    const chatInfo = resolveFontStackInfo('chat', prefs.chat);
    if (chatInfo) {
      rules.push(
        `:is([data-markdown-root], [data-testid="user-message-content"], .agy-user-bubble, .select-text:not([role="dialog"] *), .prose, .markdown, article), :is([data-markdown-root], [data-testid="user-message-content"], .agy-user-bubble, .select-text:not([role="dialog"] *), .prose, .markdown, article) :is(p, li, blockquote, h1, h2, h3, h4, h5, h6, td, th, span, a):not(pre *, code *, kbd *, samp *, .font-mono, .codicon, .google-symbols, [data-uri^="file:"], [data-uri^="vscode-"], a.inline-pill[href^="file:"], a.inline-pill[href^="vscode-"]) { font-family: ${chatInfo.stack} !important; font-variation-settings: normal !important; }`
      );
    }

    const inputInfo = resolveFontStackInfo('input', prefs.input);
    if (inputInfo) {
      rules.push(
        `div[contenteditable="true"], textarea, div[contenteditable="true"] :is(p, span, div), [data-lexical-editor="true"], [data-lexical-editor="true"] :is(p, span, div), [data-lexical-editor="true"] ~ p.pointer-events-none, :is(#antigravity\\.agentSidePanelInputBox, [id="antigravity.agentSidePanelInputBox"]) div:has(> [data-lexical-editor="true"]) > p.pointer-events-none, [data-composer], .ProseMirror, .ProseMirror :is(p, span) { font-family: ${inputInfo.stack} !important; font-variation-settings: normal !important; }`
      );
    }

    const codeInfo = resolveFontStackInfo('code', prefs.code);
    if (codeInfo) {
      rules.push(
        `:root, html, body, body[data-agy-theme], body[data-agy-font] { --editor-font-family: ${codeInfo.stack} !important; --font-mono: ${codeInfo.stack} !important; --default-mono-font-family: ${codeInfo.stack} !important; --sdk-font-family-mono: ${codeInfo.stack} !important; }`,
        `code, pre, kbd, samp, .font-mono, [class*="language-"], .monaco-editor, .monaco-editor .view-line, .monaco-diff-editor, .xterm, .xterm-rows, pre .select-text, [class*="group/file-title"], [class*="group/file-title"] .select-text, [class*="file-title"], [class*="file-path"], [data-path], [data-file-path], [data-uri^="file:"], [data-uri^="vscode-"], a.inline-pill[href^="file:"], a.inline-pill[href^="vscode-"], :is([data-uri^="file:"], [data-uri^="vscode-"], a.inline-pill[href^="file:"], a.inline-pill[href^="vscode-"]) .select-text, :is([data-markdown-root], .select-text) :is(code, pre, kbd, samp, .font-mono) { font-family: ${codeInfo.stack} !important; font-variation-settings: normal !important; }`
      );
    }

    if (prefs.chatSize && prefs.chatSize !== 'default' && V10_CHAT_SIZE_ALLOWED.has(prefs.chatSize)) {
      rules.push(
        `:root { --ag-chat-font-size: ${prefs.chatSize}; }`,
        `:is([data-markdown-root], [data-testid="user-message-content"], [data-testid="user-message-content"] .select-text, .agy-user-bubble, .prose, .markdown, [class*="chat-message"]), :is([data-markdown-root], [data-testid="user-message-content"], .agy-user-bubble, .prose, .markdown) :is(p, li, blockquote, td) { font-size: ${prefs.chatSize} !important; }`
      );
    }
    return rules.join('\n');
  }

  function applyV10FontOverrideStyle(prefs) {
    const norm = normalizeV10FontPrefs(prefs);
    window.__ag_v10_font_prefs = norm;
    const h = document.head || document.getElementsByTagName('head')[0] || document.documentElement;
    const cssOut = buildV10FontOverrideCss(norm);
    let el = document.getElementById('ag-v10-font-override');
    if (cssOut) {
      if (!el) {
        el = document.createElement('style');
        el.id = 'ag-v10-font-override';
        if (h) h.appendChild(el);
      }
      if (el.textContent !== cssOut) {
        el.textContent = cssOut;
      }
      if (el.disabled) el.disabled = false;
      if (el.sheet && el.sheet.disabled) {
        try {
          el.sheet.disabled = false;
        } catch (e) {}
      }
    } else if (el) {
      el.remove();
    }
    if (typeof window.__ag_sync_font_rows_fn === 'function') {
      try {
        window.__ag_sync_font_rows_fn();
      } catch (e) {}
    }
  }

  function setV10FontPrefs(partial, persist = true) {
    const cur = window.__ag_v10_font_prefs || readV10FontPrefs();
    const next = normalizeV10FontPrefs(Object.assign({}, cur, partial || {}));
    applyV10FontOverrideStyle(next);
    if (persist) {
      const jsonStr = JSON.stringify(next);
      v10WriteStorage(V10_STORAGE_KEYS.fonts.ls, jsonStr);
      if (typeof window.__agSetFontPrefs === 'function') {
        try {
          window.__agSetFontPrefs(jsonStr);
        } catch (e) {}
      }
    }
    return next;
  }

  function resetV10FontPrefs(persist = true) {
    return setV10FontPrefs(V10_FONT_PREFS_DEFAULT, persist);
  }

  window.__ag_get_font_prefs_fn = () => window.__ag_v10_font_prefs || readV10FontPrefs();
  window.__ag_set_font_prefs_fn = setV10FontPrefs;
  window.__ag_reset_font_prefs_fn = resetV10FontPrefs;
  applyV10FontOverrideStyle(readV10FontPrefs());

  function syncThemeStyleSheetEnabled(isNative) {
    const off = !!isNative;
    const sheetIds = ['ag-custom-fonts', 'ag-user-theme-vars', 'antigravity-user-custom-style'];
    for (let i = 0; i < sheetIds.length; i++) {
      const el = document.getElementById(sheetIds[i]);
      if (!el) continue;
      if (el.disabled !== off) el.disabled = off;
      if (el.sheet && el.sheet.disabled !== off) {
        try {
          el.sheet.disabled = off;
        } catch (e) {}
      }
    }
    // 始终保持 Google Sans Flex 字体定义常驻，切勿翻转 @font-face 样式表的 disabled 状态以防清空 Skia 字形纹理缓存
    const gsfFallback = document.getElementById('ag-google-sans-flex-fonts');
    if (gsfFallback && gsfFallback.disabled) {
      gsfFallback.disabled = false;
    }
    if (off) {
      document.documentElement.setAttribute('data-ag-wax-seal', 'off');
      document.documentElement.removeAttribute('data-ag-custom-font-size');
    } else {
      document.documentElement.setAttribute('data-ag-wax-seal', MODULES.composerWaxSeal === false ? 'off' : 'on');
      if (THEME_VARS && THEME_VARS['--ag-chat-font-size']) {
        document.documentElement.setAttribute('data-ag-custom-font-size', 'true');
      }
    }
  }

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
  ensureStylesAtEndOfHead();

  // ============================================================================
  // 2. 防死锁守护：Antigravity 原生 TanStack Router 缺陷修复（支持热重载更新回调）
  // ============================================================================
  window.__ag_settings_click_fn = (e) => {
    if (IS_SWARM_PLUGIN_FRAME || MODULES.deadlockHealer === false) return;
    const btn = e.target && e.target.closest && e.target.closest('[data-testid="settings-button"]');
    if (!btn) return;

    const hasDialog = !!document.querySelector('[role="dialog"]');
    const urlHasSettings = window.location.search.includes('settingsOpen=true');

    if (!hasDialog && urlHasSettings) {
      const url = new URL(window.location.href);
      url.searchParams.delete('settingsOpen');
      url.searchParams.delete('settingsScreen');
      window.history.replaceState(window.history.state, '', url.toString());
    }
  };

  if (!IS_SWARM_PLUGIN_FRAME && !window.__ag_settings_guard_installed) {
    window.__ag_settings_guard_installed = true;
    document.addEventListener(
      'click',
      (e) => {
        if (typeof window.__ag_settings_click_fn === 'function') {
          window.__ag_settings_click_fn(e);
        }
      },
      true
    );
  }

  // ============================================================================
  // 2.1 缩放快捷键修复与 2.31.2 原生菜单快捷键防双倍缩放保护（兼容 Numpad、欧式键盘与 Windows BaseWindow）
  // ============================================================================
  try {
    const initZoom = getNativeApi()?.getZoomLevel?.();
    if (typeof initZoom === 'number' && typeof window.__ag_settled_zoom !== 'number') {
      window.__ag_settled_zoom = initZoom;
    }
  } catch (e) {}

  window.__ag_zoom_resize_fn = () => {
    const native = getNativeApi();
    if (!native || typeof native.getZoomLevel !== 'function') return;
    try {
      const cur = native.getZoomLevel();
      if (typeof cur === 'number') {
        if (window.__ag_self_zooming) {
          window.__ag_settled_zoom = cur;
          return;
        }
        if (typeof window.__ag_settled_zoom === 'number' && Math.abs(cur - window.__ag_settled_zoom) > 0.003) {
          window.__ag_last_ext_zoom_ts = typeof performance !== 'undefined' ? performance.now() : Date.now();
        }
        window.__ag_settled_zoom = cur;
      }
    } catch (e) {}
  };

  window.__ag_zoom_keydown_fn = (e) => {
    if (MODULES.zoomShortcuts === false || MODULES.deadlockHealer === false) return;
    if (e.isComposing) return;
    const isMac = detectedOs === 'darwin';
    const modKey = isMac ? e.metaKey && !e.ctrlKey : e.ctrlKey && !e.metaKey;
    if (!modKey || e.altKey) return;

    const k = String(e.key || '');
    const isCjkImeKey =
      k === 'Process' || k === 'Unidentified' || /[\uFF00-\uFFEF\u3000-\u303F]/.test(k);

    let action = null;
    if (
      k === '-' ||
      k === '_' ||
      e.code === 'NumpadSubtract' ||
      (!e.shiftKey && e.code === 'Minus' && isCjkImeKey)
    ) {
      action = 'out';
    } else if (
      k === '=' ||
      k === '+' ||
      e.code === 'NumpadAdd' ||
      (e.code === 'Equal' && isCjkImeKey)
    ) {
      action = 'in';
    } else if (!e.shiftKey && (k === '0' || e.code === 'Numpad0' || (e.code === 'Digit0' && isCjkImeKey))) {
      action = 'reset';
    }
    if (!action) return;

    // Swarm 子帧内：当 e.key 非宿主 sidecar-key-event 直接识别的 '+'/'='/'-'/'0'（如 Numpad0 'Insert'、'_'、中文输入法 'Process'/全角符号）时归一化转发
    if (IS_SWARM_PLUGIN_FRAME) {
      if (k !== '+' && k !== '=' && k !== '-' && k !== '0' && window.parent && window.parent !== window) {
        e.preventDefault();
        e.stopPropagation();
        try {
          window.parent.postMessage(
            {
              type: 'sidecar-key-event',
              payload: {
                eventType: 'keydown',
                key: action === 'in' ? '=' : action === 'out' ? '-' : '0',
                code: e.code,
                ctrlKey: !!e.ctrlKey,
                metaKey: !!e.metaKey,
                shiftKey: action === 'reset' ? false : !!e.shiftKey,
                altKey: false,
                repeat: !!e.repeat
              }
            },
            '*'
          );
        } catch (err) {}
      }
      return;
    }

    const native = getNativeApi();
    if (!native) return;

    const actionFn =
      action === 'out'
        ? native.zoomOut
        : action === 'in'
        ? native.zoomIn
        : typeof native.resetZoom === 'function'
        ? native.resetZoom
        : native.zoomReset;
    if (typeof actionFn !== 'function') return;

    const nowTs = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const curFactor = typeof native.getZoomLevel === 'function' ? native.getZoomLevel() : null;
    const settledBefore = typeof window.__ag_settled_zoom === 'number' ? window.__ag_settled_zoom : curFactor;

    e.preventDefault();
    e.stopPropagation();

    // 若原生菜单加速器已在 keydown 到达渲染进程前刚完成缩放（macOS NSMenu），直接同步状态并跳过补触发
    if (
      !window.__ag_self_zooming &&
      ((typeof curFactor === 'number' && typeof settledBefore === 'number' && Math.abs(curFactor - settledBefore) > 0.003) ||
        nowTs - (window.__ag_last_ext_zoom_ts || 0) < (isMac ? 80 : 40))
    ) {
      if (typeof curFactor === 'number') window.__ag_settled_zoom = curFactor;
      return;
    }

    // preload.js 中 getZoomLevel() 底层为 webFrame.getZoomFactor()，100% 原始大小恒为 1.0
    if (action === 'reset' && typeof curFactor === 'number' && Math.abs(curFactor - 1) < 0.005) {
      return;
    }

    const markSelfZoomWindow = (ms) => {
      window.__ag_self_zooming = true;
      if (window.__ag_self_zoom_timer) clearTimeout(window.__ag_self_zoom_timer);
      window.__ag_self_zoom_timer = setTimeout(() => {
        window.__ag_self_zoom_timer = null;
        try {
          const latest = typeof native.getZoomLevel === 'function' ? native.getZoomLevel() : null;
          if (typeof latest === 'number') window.__ag_settled_zoom = latest;
        } catch (err) {}
        window.__ag_self_zooming = false;
      }, ms);
    };

    const runZoomAction = () => {
      markSelfZoomWindow(250);
      try {
        const ret = actionFn.call(native);
        const syncNext = typeof native.getZoomLevel === 'function' ? native.getZoomLevel() : null;
        if (
          typeof syncNext === 'number' &&
          (typeof curFactor !== 'number' || Math.abs(syncNext - curFactor) > 0.003)
        ) {
          window.__ag_settled_zoom = syncNext;
        }
        if (ret && typeof ret.then === 'function') {
          ret.then(
            () => {
              try {
                const asyncNext = typeof native.getZoomLevel === 'function' ? native.getZoomLevel() : null;
                if (typeof asyncNext === 'number') window.__ag_settled_zoom = asyncNext;
              } catch (err) {}
              markSelfZoomWindow(80);
            },
            () => {
              markSelfZoomWindow(40);
            }
          );
        }
      } catch (err) {
        markSelfZoomWindow(40);
      }
    };

    // Windows / Linux 无 NSMenu 加速器竞态，且 macOS 原生菜单未绑定小键盘与 '_'：零延迟即时执行，确保长按连发 (e.repeat) 丝滑不吞键
    if (!isMac || String(e.code || '').startsWith('Numpad') || k === '_') {
      runZoomAction();
      return;
    }

    // macOS 保留 60ms NSMenu 防双倍缩放观察窗口
    if (window.__ag_zoom_timer) {
      clearTimeout(window.__ag_zoom_timer);
      window.__ag_zoom_timer = null;
    }

    window.__ag_zoom_timer = setTimeout(() => {
      window.__ag_zoom_timer = null;
      try {
        const afterFactor = typeof native.getZoomLevel === 'function' ? native.getZoomLevel() : null;
        if (
          !window.__ag_self_zooming &&
          ((typeof curFactor === 'number' && typeof afterFactor === 'number' && Math.abs(afterFactor - curFactor) > 0.003) ||
            (typeof performance !== 'undefined' ? performance.now() : Date.now()) - (window.__ag_last_ext_zoom_ts || 0) < 80)
        ) {
          if (typeof afterFactor === 'number') window.__ag_settled_zoom = afterFactor;
          return;
        }
        runZoomAction();
      } catch (err) {}
    }, 60);
  };

  if (!window.__ag_zoom_guard_installed) {
    window.__ag_zoom_guard_installed = true;
    if (!IS_SWARM_PLUGIN_FRAME) {
      window.addEventListener(
        'resize',
        () => {
          if (typeof window.__ag_zoom_resize_fn === 'function') {
            window.__ag_zoom_resize_fn();
          }
        },
        { passive: true }
      );
    }
    window.addEventListener(
      'keydown',
      (e) => {
        if (typeof window.__ag_zoom_keydown_fn === 'function') {
          window.__ag_zoom_keydown_fn(e);
        }
      },
      true
    );
  }

  // ============================================================================
  // 3. 专属色彩预设状态联动（支持 user/config.json 热重载切换）与防白屏崩溃保护
  // ============================================================================
  const PRESETS = {
    NATIVE: 'native',
    MORANDI: 'morandi',
    ABSOLUTELY: 'absolutely',
    COSMOS: 'cosmos',
    HIGH_CONTRAST: 'high-contrast',
    CLAUDE_PUREWHITE: 'claude-desktop-purewhite',
    VINTAGE_DEEP: 'vintage-deep',
    LEGACY_WARM_WHITE: 'chuanban-warm-white',
    LEGACY_OFFICIAL: 'claude-desktop-official',
    LEGACY_CHUANBAN: 'absoulutely-chuanban'
  };

  const DARK_PRESETS = {
    ONYX: 'onyx',
    CLAUDE_WARM: 'claude-warm',
    COSMOS: 'cosmos'
  };

  const ALL_CUSTOM_PRESET_NAMES = new Set(Object.values(PRESETS));

  function resolveNormalizedLightPreset(rawVal) {
    const s = String(rawVal || '').trim().toLowerCase();
    if (s === PRESETS.COSMOS || s === 'cosmic' || s === '宇宙双境' || s === '白夜星云' || s === '深空星渊') {
      return PRESETS.COSMOS;
    }
    if (s === PRESETS.MORANDI || s === '莫兰迪' || s === '莫兰迪色') {
      return PRESETS.MORANDI;
    }
    if (s === PRESETS.ABSOLUTELY || s === 'claude-orange' || s === 'absolutely!' || s === 'absolutely！') {
      return PRESETS.ABSOLUTELY;
    }
    if (s === PRESETS.CLAUDE_PUREWHITE || s === PRESETS.LEGACY_OFFICIAL || s === 'claudedesktop 净白') {
      return PRESETS.CLAUDE_PUREWHITE;
    }
    if (s === PRESETS.VINTAGE_DEEP || s === PRESETS.LEGACY_CHUANBAN || s === '复古深色') {
      return PRESETS.VINTAGE_DEEP;
    }
    if (s === PRESETS.NATIVE || s === 'stock' || s === 'original' || s === '原版配色') {
      return PRESETS.NATIVE;
    }
    return PRESETS.NATIVE;
  }

  if (!window.__ag_last_non_native_light) {
    try {
      const savedNonNative = Storage.prototype.getItem.call(localStorage, 'theme-last-non-native-light');
      if (savedNonNative) {
        const normSaved = resolveNormalizedLightPreset(savedNonNative);
        if (normSaved !== PRESETS.NATIVE) {
          window.__ag_last_non_native_light = normSaved;
        }
      }
    } catch (e) {}
  }

  // 读取本地持久化主题偏好，仅在无任何存储记录时回落到 DEFAULT_PRESET ('native')，绝不覆盖用户手动切换的选择
  const persistedLight = v10ReadStorage('theme-color-flavor');
  const persistedDark = v10ReadStorage('theme-dark-flavor');
  window.__ag_runtime_light_preset = resolveNormalizedLightPreset(
    (IS_SWARM_PLUGIN_FRAME && window.__ag_host_light_preset) || persistedLight || DEFAULT_PRESET
  );
  window.__ag_runtime_dark_preset = resolveNormalizedDarkPreset(
    (IS_SWARM_PLUGIN_FRAME && window.__ag_host_dark_preset) || persistedDark || DEFAULT_DARK_PRESET
  );
  if (window.__ag_runtime_light_preset !== PRESETS.NATIVE && !window.__ag_last_non_native_light) {
    window.__ag_last_non_native_light = window.__ag_runtime_light_preset;
  }

  function resolveNormalizedDarkPreset(rawVal) {
    const s = String(rawVal || '').trim().toLowerCase();
    if (s === DARK_PRESETS.COSMOS || s === 'cosmic' || s === '宇宙双境' || s === '深空星渊' || s === '白夜星云') {
      return DARK_PRESETS.COSMOS;
    }
    if (
      s === DARK_PRESETS.CLAUDE_WARM ||
      s === 'warm-paper-night' ||
      s === 'claude-night' ||
      s === '暖炭'
    ) {
      return DARK_PRESETS.CLAUDE_WARM;
    }
    return DARK_PRESETS.ONYX;
  }

  let lastSyncedHostMode = null;
  const darkColorSchemeMql =
    typeof window.matchMedia === 'function' ? window.matchMedia('(prefers-color-scheme: dark)') : null;

  function syncChuanbanPreset() {
    try {
      const storedLight = Storage.prototype.getItem.call(localStorage, 'theme-preset-light');
      if (ALL_CUSTOM_PRESET_NAMES.has(storedLight)) {
        try {
          Storage.prototype.setItem.call(localStorage, 'theme-preset-light', 'Default Light');
        } catch (e) {}
      }
      const storedDark = Storage.prototype.getItem.call(localStorage, 'theme-preset-dark');
      if (ALL_CUSTOM_PRESET_NAMES.has(storedDark)) {
        try {
          Storage.prototype.setItem.call(localStorage, 'theme-preset-dark', 'Default Dark');
        } catch (e) {}
      }

      const liveHostLightPreset =
        IS_SWARM_PLUGIN_FRAME && window.__ag_host_light_preset ? window.__ag_host_light_preset : null;
      const flavor =
        liveHostLightPreset ||
        window.__ag_runtime_light_preset ||
        Storage.prototype.getItem.call(localStorage, 'theme-color-flavor') ||
        DEFAULT_PRESET ||
        PRESETS.NATIVE;

      const targetPreset = resolveNormalizedLightPreset(flavor);

      const prevPreset = document.documentElement.getAttribute('data-ag-preset');
      const lightPresetChanged = prevPreset !== targetPreset;
      if (lightPresetChanged) {
        document.documentElement.setAttribute('data-ag-preset', targetPreset);
      }
      if (targetPreset !== PRESETS.NATIVE) {
        if (window.__ag_last_non_native_light !== targetPreset) {
          window.__ag_last_non_native_light = targetPreset;
          try {
            Storage.prototype.setItem.call(localStorage, 'theme-last-non-native-light', targetPreset);
          } catch (e) {}
        }
      }
      syncThemeStyleSheetEnabled(targetPreset === PRESETS.NATIVE);

      let storedDarkFlavor = null;
      try {
        storedDarkFlavor = Storage.prototype.getItem.call(localStorage, 'theme-dark-flavor');
      } catch (e) {}
      const liveHostDarkPreset =
        IS_SWARM_PLUGIN_FRAME &&
        (window.__ag_host_dark_preset === DARK_PRESETS.CLAUDE_WARM ||
          window.__ag_host_dark_preset === DARK_PRESETS.COSMOS ||
          window.__ag_host_dark_preset === DARK_PRESETS.ONYX)
          ? window.__ag_host_dark_preset
          : null;
      const targetDarkPreset = resolveNormalizedDarkPreset(
        liveHostDarkPreset || window.__ag_runtime_dark_preset || storedDarkFlavor || DEFAULT_DARK_PRESET
      );
      const prevDarkPreset = document.documentElement.getAttribute('data-ag-dark-preset');
      if (prevDarkPreset !== targetDarkPreset) {
        document.documentElement.setAttribute('data-ag-dark-preset', targetDarkPreset);
      }

      const htmlEl = document.documentElement;
      const bodyEl = document.body;
      const htmlDataTheme = htmlEl ? htmlEl.getAttribute('data-theme') : null;
      const hostThemeMode = boot.hostThemeMode || null;
      const systemPrefersDark = !!(darkColorSchemeMql && darkColorSchemeMql.matches);
      let isDark = false;
      if (IS_SWARM_PLUGIN_FRAME) {
        // 优先级：1) daemon 从宿主 page 实时同步的 __ag_host_theme_mode（解决系统跟随/隐藏预加载/陈旧内联样式不同步）；
        // 2) ~/.gemini/config/config.json 的显式 dark/light；3) 宿主内联 --background 亮度；4) Swarm data-theme="dark"；5) systemPrefersDark（不采信 Swarm 初始默认 data-theme="light"）
        const liveParentMode =
          window.__ag_host_theme_mode === 'dark' || window.__ag_host_theme_mode === 'light'
            ? window.__ag_host_theme_mode
            : null;
        const inlineHostBg = htmlEl ? (htmlEl.style.getPropertyValue('--background') || '').trim() : '';
        const hostLum = computeColorLuminance(inlineHostBg);
        if (liveParentMode) {
          isDark = liveParentMode === 'dark';
        } else if (hostThemeMode === 'dark') {
          isDark = true;
        } else if (hostThemeMode === 'light') {
          isDark = false;
        } else if (hostThemeMode === 'inherit') {
          isDark = systemPrefersDark;
        } else if (hostLum !== null) {
          isDark = hostLum < 0.5;
        } else if (htmlDataTheme === 'dark') {
          isDark = true;
        } else {
          isDark = systemPrefersDark;
        }
        const swarmMode = isDark ? 'dark' : 'light';
        if (htmlEl && htmlEl.getAttribute('data-theme') !== swarmMode) {
          if (window.__ag_swarm_orig_data_theme === undefined) {
            window.__ag_swarm_orig_data_theme = htmlEl.hasAttribute('data-theme')
              ? htmlEl.getAttribute('data-theme')
              : null;
          }
          htmlEl.setAttribute('data-theme', swarmMode);
        }
        if (htmlEl && htmlEl.style.colorScheme !== swarmMode) {
          htmlEl.style.colorScheme = swarmMode;
          window.__ag_swarm_owned_cs = true;
        }
        // 当 Swarm 看板在莫兰迪/自定义主题下首次挂载时，宿主会将父窗口补丁配色快照写入 iframe 的 html.style inline 变量；
        // 切回「原版配色 (native)」后若不清理这些被补丁污染的 inline 变量，Swarm 会卡死在莫兰迪底色无法回归原版。
        // 同样，在「原版配色 (native)」下开启「跟随系统」发生浅↔深切换时，若宿主未重推 theme-change 变量，
        // 需按目标极性写入或清理 nativeDarkVars，避免浅→深卡死纯白 (#fafafa) 或深→浅卡死纯黑 (#131313)（F-W603-1）。
        if (htmlEl && targetPreset === PRESETS.NATIVE) {
          const curInlineBg = (htmlEl.style.getPropertyValue('--background') || '').trim().toUpperCase();
          const curInlineFont = (htmlEl.style.getPropertyValue('--editor-font-family') || '').trim();
          const PATCH_SWARM_BGS = new Set([
            '#F4F1EA',
            '#FCFCFB',
            '#EFE8DC',
            '#F8F6F1',
            '#F3EAD8',
            '#F8F7F4',
            '#15191C',
            '#242320',
            '#21201D',
            '#1B1A18'
          ]);
          const hasPatchInlineVars = PATCH_SWARM_BGS.has(curInlineBg) || /Anthropic Mono/i.test(curInlineFont);
          const curInlineBgLum = curInlineBg ? computeColorLuminance(curInlineBg) : null;
          const needWriteNativeDark =
            isDark &&
            (hasPatchInlineVars ||
              !curInlineBg ||
              (curInlineBgLum !== null && curInlineBgLum >= 0.5));
          const needClearForNativeLight =
            !isDark &&
            (hasPatchInlineVars ||
              window.__ag_swarm_wrote_native_dark_vars === true ||
              (curInlineBgLum !== null && curInlineBgLum < 0.5));
          if (needWriteNativeDark || needClearForNativeLight) {
            const propsToClear = [];
            for (let i = 0; i < htmlEl.style.length; i++) {
              const prop = htmlEl.style[i];
              if (prop && prop.startsWith('--')) propsToClear.push(prop);
            }
            for (let i = 0; i < propsToClear.length; i++) {
              htmlEl.style.removeProperty(propsToClear[i]);
            }
            if (needWriteNativeDark) {
              const nativeDarkVars = {
                '--background': '#131313',
                '--foreground': '#FAFAFA',
                '--content': '#131313',
                '--card': '#1C1C1E',
                '--sidebar': '#18181A',
                '--border': 'rgba(255, 255, 255, 0.12)',
                '--card-border': 'rgba(255, 255, 255, 0.12)',
                '--secondary': 'rgba(255, 255, 255, 0.08)',
                '--secondary-foreground': '#E4E4E7',
                '--muted': 'rgba(255, 255, 255, 0.06)',
                '--muted-foreground': '#A1A1AA',
                '--primary': '#2F71E3',
                '--primary-foreground': '#FFFFFF',
                '--accent': '#2F71E3',
                '--vscode-editor-background': '#131313',
                '--vscode-foreground': '#FAFAFA'
              };
              for (const [k, v] of Object.entries(nativeDarkVars)) {
                htmlEl.style.setProperty(k, v);
              }
              window.__ag_swarm_wrote_native_dark_vars = true;
            } else {
              window.__ag_swarm_wrote_native_dark_vars = false;
            }
          }
        }
      } else {
        const bodyExplicitDark = !!(
          htmlDataTheme === 'dark' ||
          (bodyEl &&
            (bodyEl.classList.contains('dark') ||
              bodyEl.classList.contains('theme-dark') ||
              bodyEl.classList.contains('dark-theme')))
        );
        const bodyExplicitLight = !!(
          htmlDataTheme === 'light' ||
          (bodyEl &&
            (bodyEl.classList.contains('theme-light') ||
              bodyEl.classList.contains('light-theme') ||
              bodyEl.classList.contains('light')))
        );
        let storedThemeMode = null;
        try {
          storedThemeMode = Storage.prototype.getItem.call(localStorage, 'theme-mode');
        } catch (e) {}
        const hasColorSchemeDark = !!(htmlEl && htmlEl.style.colorScheme === 'dark');
        const hasColorSchemeLight = !!(htmlEl && htmlEl.style.colorScheme === 'light');
        const bodyHydrated = !!(
          bodyEl && (bodyEl.hasAttribute('data-agy-theme') || bodyEl.hasAttribute('data-newux-theme'))
        );
        if (bodyExplicitDark) {
          isDark = true;
        } else if (bodyExplicitLight) {
          isDark = false;
        } else if (hasColorSchemeDark) {
          isDark = true;
        } else if (hasColorSchemeLight) {
          isDark = false;
        } else if (bodyHydrated) {
          isDark = false;
        } else if (hostThemeMode === 'dark') {
          isDark = true;
        } else if (hostThemeMode === 'light') {
          isDark = false;
        } else if (hostThemeMode === 'inherit') {
          isDark = systemPrefersDark;
        } else if (storedThemeMode === 'dark') {
          isDark = true;
        } else if (storedThemeMode === 'light') {
          isDark = false;
        } else {
          isDark = systemPrefersDark;
        }
      }
      const targetMode = isDark ? 'dark' : 'light';
      const prevMode = document.documentElement.getAttribute('data-ag-theme-mode');
      const darkPresetChanged = prevDarkPreset !== targetDarkPreset;
      if (prevMode !== targetMode || prevPreset !== targetPreset || darkPresetChanged) {
        document.documentElement.setAttribute('data-ag-theme-mode', targetMode);
      }
      window.__ag_resolved_theme_mode = targetMode;
      dedupFallbackGoogleFontsLink();
      if (IS_SWARM_PLUGIN_FRAME && document.documentElement) {
        // 唤醒 swarm_app.js 监听 html[style] 的原生 MutationObserver，使沙盒纪要员 srcdoc iframe 同步接收最新预设变量（P1-6）
        const swarmThemeSig = `${targetMode}|${targetPreset}|${targetDarkPreset}`;
        if (window.__ag_last_swarm_theme_sig !== swarmThemeSig) {
          window.__ag_last_swarm_theme_sig = swarmThemeSig;
          const nextRev = (window.__ag_swarm_theme_rev || 0) + 1;
          window.__ag_swarm_theme_rev = nextRev;
          document.documentElement.style.setProperty('--ag-swarm-theme-rev', String(nextRev));
        }
      }
      if (!IS_SWARM_PLUGIN_FRAME && lastSyncedHostMode !== targetMode) {
        lastSyncedHostMode = targetMode;
        if (typeof window.__agSyncHostThemeMode === 'function') {
          try {
            window.__agSyncHostThemeMode(targetMode);
          } catch (e) {}
        }
      }
      const bodyStateFlag = bodyEl ? (bodyEl.hasAttribute('data-agy-theme') || bodyEl.hasAttribute('data-newux-theme') ? 2 : 1) : 0;
      const surfaceForce = darkPresetChanged || lightPresetChanged;
      const surfaceSyncKey = `${targetMode}|${targetPreset}|${targetDarkPreset}|${bodyStateFlag}|${window.__ag_style_rev || 0}`;
      if (surfaceForce || window.__ag_last_surface_sync_key !== surfaceSyncKey) {
        if (bodyEl) {
          window.__ag_last_surface_sync_key = surfaceSyncKey;
        }
        window.__ag_pending_surface_dark = isDark;
        window.__ag_pending_surface_force = !!(window.__ag_pending_surface_force || surfaceForce);
        if (!window.__ag_surface_sync_raf && typeof requestAnimationFrame === 'function') {
          window.__ag_surface_sync_raf = requestAnimationFrame(() => {
            window.__ag_surface_sync_raf = null;
            const dFlag = !!window.__ag_pending_surface_dark;
            const fFlag = !!window.__ag_pending_surface_force;
            window.__ag_pending_surface_force = false;
            syncWinTitleBarOverlay(dFlag, fFlag);
            syncCurtainSurfaceColor(fFlag);
          });
        } else if (typeof requestAnimationFrame !== 'function') {
          window.__ag_pending_surface_force = false;
          syncWinTitleBarOverlay(isDark, surfaceForce);
          syncCurtainSurfaceColor(surfaceForce);
        }
        // 二次收敛同步（Issue #42）：等待 CSS 颜色过渡与宿主异步 setTitleBarOverlay 调用落定后二次校准覆写
        if (window.__ag_surface_settle_timer) {
          clearTimeout(window.__ag_surface_settle_timer);
        }
        window.__ag_surface_settle_timer = setTimeout(() => {
          window.__ag_surface_settle_timer = null;
          const settledDark =
            document.documentElement.getAttribute('data-ag-theme-mode') === 'dark' ||
            !!(document.body && document.body.classList.contains('dark'));
          syncWinTitleBarOverlay(settledDark, true);
          syncCurtainSurfaceColor(false);
        }, 220);
      }
      if (typeof window.__ag_sync_warm_night_btn_fn === 'function') {
        window.__ag_sync_warm_night_btn_fn();
      }
    } catch (e) {}
  }

  window.__ag_sync_preset_fn = syncChuanbanPreset;
  window.__ag_set_host_theme_mode = (mode) => {
    if (mode !== 'dark' && mode !== 'light') return;
    window.__ag_host_theme_mode = mode;
    if (typeof window.__ag_sync_preset_fn === 'function') {
      window.__ag_sync_preset_fn();
    }
  };
  window.__ag_set_host_dark_preset = (nextDarkPreset) => {
    if (
      !IS_SWARM_PLUGIN_FRAME &&
      window.__ag_pending_persist_map &&
      window.__ag_pending_persist_map.dark !== undefined
    ) {
      return;
    }
    window.__ag_runtime_dark_preset = resolveNormalizedDarkPreset(nextDarkPreset);
    if (IS_SWARM_PLUGIN_FRAME) {
      window.__ag_host_dark_preset = window.__ag_runtime_dark_preset;
    }
    try {
      Storage.prototype.setItem.call(localStorage, 'theme-dark-flavor', window.__ag_runtime_dark_preset);
    } catch (e) {}
    if (typeof window.__ag_sync_preset_fn === 'function') {
      window.__ag_sync_preset_fn();
    }
  };
  window.__ag_set_host_light_preset = (nextLightPreset) => {
    if (
      !IS_SWARM_PLUGIN_FRAME &&
      window.__ag_pending_persist_map &&
      window.__ag_pending_persist_map.light !== undefined
    ) {
      return;
    }
    window.__ag_runtime_light_preset = resolveNormalizedLightPreset(nextLightPreset);
    if (IS_SWARM_PLUGIN_FRAME) {
      window.__ag_host_light_preset = window.__ag_runtime_light_preset;
    }
    try {
      Storage.prototype.setItem.call(localStorage, 'theme-color-flavor', window.__ag_runtime_light_preset);
    } catch (e) {}
    if (typeof window.__ag_sync_preset_fn === 'function') {
      window.__ag_sync_preset_fn();
    }
  };
  window.__ag_set_host_ui_lang = (nextUiLang) => {
    if (
      !IS_SWARM_PLUGIN_FRAME &&
      window.__ag_pending_persist_map &&
      window.__ag_pending_persist_map.uiLang !== undefined
    ) {
      return;
    }
    const norm = !HAS_LOCALE_PACK || String(nextUiLang || '').trim().toLowerCase() === 'en' ? 'en' : 'target';
    window.__ag_host_ui_lang = norm;
    if (typeof window.__ag_set_ui_lang_fn === 'function') {
      window.__ag_set_ui_lang_fn(norm, false);
    } else {
      window.__ag_runtime_ui_lang = norm;
      if (document.documentElement) {
        document.documentElement.setAttribute('data-ag-lang', isUiEnglish() ? 'en' : INSTALLED_LOCALE);
      }
      if (typeof window.__ag_apply_i18n_dom_state === 'function') {
        window.__ag_apply_i18n_dom_state();
      }
      if (typeof window.__ag_refresh_self_ui_lang === 'function') {
        window.__ag_refresh_self_ui_lang();
      }
    }
  };

  if (!window.__ag_preset_hook_installed) {
    window.__ag_preset_hook_installed = true;
    try {
      const origGetItem = localStorage.getItem.bind(localStorage);
      localStorage.getItem = function (key) {
        const val = origGetItem(key);
        if (key === 'theme-preset-light' && ALL_CUSTOM_PRESET_NAMES.has(val)) {
          return 'Default Light';
        }
        if (key === 'theme-preset-dark' && ALL_CUSTOM_PRESET_NAMES.has(val)) {
          return 'Default Dark';
        }
        return val;
      };

      const origSetItem = localStorage.setItem.bind(localStorage);
      localStorage.setItem = function (key, val) {
        if (key === 'theme-preset-light' && ALL_CUSTOM_PRESET_NAMES.has(val)) {
          val = 'Default Light';
        }
        if (key === 'theme-preset-dark' && ALL_CUSTOM_PRESET_NAMES.has(val)) {
          val = 'Default Dark';
        }
        origSetItem(key, val);
        if (
          key === 'theme-preset-light' ||
          key === 'theme-preset-dark' ||
          key === 'theme-mode' ||
          key === 'theme-color-flavor'
        ) {
          setTimeout(() => {
            if (typeof window.__ag_sync_preset_fn === 'function') window.__ag_sync_preset_fn();
          }, 50);
        }
      };
    } catch (e) {}
  }

  if (window.__ag_theme_mode_observer) {
    try {
      window.__ag_theme_mode_observer.disconnect();
    } catch (e) {}
    window.__ag_theme_mode_observer = null;
  }
  if (window.__ag_mode_obs_raf) {
    try {
      cancelAnimationFrame(window.__ag_mode_obs_raf);
    } catch (e) {}
    window.__ag_mode_obs_raf = null;
  }
  if (window.__ag_mode_obs_timer) {
    try {
      clearTimeout(window.__ag_mode_obs_timer);
    } catch (e) {}
    window.__ag_mode_obs_timer = null;
  }
  if (typeof MutationObserver !== 'undefined') {
    try {
      const scheduleModeSync = () => {
        if (document.hidden || typeof requestAnimationFrame !== 'function') {
          if (!window.__ag_mode_obs_timer) {
            window.__ag_mode_obs_timer = setTimeout(() => {
              window.__ag_mode_obs_timer = null;
              if (typeof window.__ag_sync_preset_fn === 'function') window.__ag_sync_preset_fn();
            }, 0);
          }
        } else if (!window.__ag_mode_obs_raf) {
          window.__ag_mode_obs_raf = requestAnimationFrame(() => {
            window.__ag_mode_obs_raf = null;
            if (typeof window.__ag_sync_preset_fn === 'function') window.__ag_sync_preset_fn();
          });
        }
      };
      const modeObs = new MutationObserver(scheduleModeSync);
      if (document.body) {
        modeObs.observe(document.body, { attributes: true, attributeFilter: ['class'] });
      }
      if (document.documentElement) {
        modeObs.observe(document.documentElement, { attributes: true, attributeFilter: ['class', 'style', 'data-theme'] });
      }
      window.__ag_theme_mode_observer = modeObs;
    } catch (e) {}
  }
  if (window.__ag_mql_cleanup) {
    try {
      window.__ag_mql_cleanup();
    } catch (e) {}
    window.__ag_mql_cleanup = null;
  }
  if (typeof window.matchMedia === 'function') {
    try {
      const mql = window.matchMedia('(prefers-color-scheme: dark)');
      const onSchemeChange = () => {
        if (typeof window.__ag_sync_preset_fn === 'function') window.__ag_sync_preset_fn();
      };
      mql.addEventListener?.('change', onSchemeChange);
      window.__ag_mql_cleanup = () => mql.removeEventListener?.('change', onSchemeChange);
    } catch (e) {}
  }

  syncChuanbanPreset();
  window.__ag_patch_version = PATCH_VERSION;

  // ============================================================================
  // 3.2 外观界面「主题模式」四段式胶囊：在浅色(☀️)与深色(🌙)间无损挂载「暖纸深色(📖)」书卷按钮
  // ============================================================================
  if (!IS_SWARM_PLUGIN_FRAME) {
    const MENU_BOOK_SVG_PATH =
      'M557.69-570.15v-52.61q32.62-15.15 68.27-22.73T700-653.08q24.08,0 46.77,3.42t45.54,9.04v50.15q-22.46-7.85-44.65-11.38T700-605.39q-38.38,0-74.35,9.12t-67.96,26.12Zm0,219.23v-53.38q31.85-15.15 68.08-22.73T700-434.61q24.08,0 46.77,3.42t45.54,9.04V-372q-22.46-7.85-44.65-11.38T700-386.92q-38.38,0-74.35,9.19t-67.96,26.81Zm0-109.23v-53.38q32.62-15.15 68.27-22.73T700-543.85q24.08,0 46.77,3.42t45.54,9.04v50.15q-22.46-7.85-44.65-11.38T700-496.15q-38.38,0-74.35,9.5t-67.96,26.5ZM260-319.23q49.69,0 96.69,11.27T450-272.61V-665.85q-42.15-27.46-91.23-41.19T260-720.77q-36,0-67.27,5.65t-64.27,18.5q-4.62,1.54-6.54,4.42T120-685.85v378.31q0,5.39 3.85,7.89t8.46,0.58q28.46-9.69 60.08-14.92T260-319.23Zm250,46.62q46.31-24.08 93.31-35.35T700-319.23q36,0 67.62,5.23t60.08,14.92q4.62,1.92 8.46-0.58t3.85-7.89V-685.85q0-3.46-1.92-6.15t-6.54-4.62q-33-12.85-64.27-18.5T700-720.77q-49.69,0-98.77,13.73T510-665.85v393.23Zm-30,88q-48.38-35.69-104.38-55.15T260-259.23q-36.61,0-71.92,8.12T120-227.23q-21.38,9.85-40.69-3.12T60-267.08v-434.3q0-12.92 6.65-24.27T85.85-742q40.61-19.77 84.65-29.27t89.5-9.5q58.38,0 114.08,15.96T480-717.69q50.23-31.15 105.92-47.12T700-780.77q45.46,0 89.5,9.5T874.15-742q12.54,5 19.19,16.35T900-701.38v434.3q0,23.77-20.08,36.35T837.69-228q-32.38-15.38-67.11-23.31T700-259.23q-59.62,0-115.62,19.46T480-184.62ZM285-496.69Z';

    function releaseNativeTooltipSuppress() {
      if (window.__ag_tt_guard_interval) {
        try {
          clearInterval(window.__ag_tt_guard_interval);
        } catch (e) {}
        window.__ag_tt_guard_interval = null;
      }
      window.__ag_tt_suppressed_btn = null;
      if (document.documentElement && document.documentElement.hasAttribute('data-ag-suppress-native-tt')) {
        document.documentElement.removeAttribute('data-ag-suppress-native-tt');
      }
    }

    function keepSuppressNativeTooltip(anchorBtn) {
      if (!anchorBtn || !document.documentElement) return;
      if (window.__ag_tt_guard_interval) {
        try {
          clearInterval(window.__ag_tt_guard_interval);
        } catch (e) {}
        window.__ag_tt_guard_interval = null;
      }
      window.__ag_tt_suppressed_btn = anchorBtn;
      document.documentElement.setAttribute('data-ag-suppress-native-tt', '1');
      window.__ag_tt_guard_interval = setInterval(() => {
        const btn = window.__ag_tt_suppressed_btn;
        const stillActive =
          !!(
            btn &&
            btn.isConnected &&
            typeof btn.matches === 'function' &&
            btn.matches(':hover, :focus-visible')
          );
        if (!stillActive) {
          hideThemeBtnTooltip(false);
        }
      }, 350);
    }

    function hideThemeBtnTooltip(keepSuppressIfHovered = false) {
      if (window.__ag_theme_btn_tt_timer) {
        try {
          clearTimeout(window.__ag_theme_btn_tt_timer);
        } catch (e) {}
        window.__ag_theme_btn_tt_timer = null;
      }
      const tt = document.getElementById('ag-theme-btn-tooltip');
      if (tt) {
        tt.removeAttribute('data-visible');
      }
      if (keepSuppressIfHovered === true) {
        const btn = window.__ag_tt_suppressed_btn;
        const stillActive =
          !!(
            btn &&
            btn.isConnected &&
            typeof btn.matches === 'function' &&
            (btn.matches(':hover, :focus-visible') || document.activeElement === btn)
          );
        if (stillActive) return;
      }
      releaseNativeTooltipSuppress();
    }

    // 废弃早期无参全局监听回调，交由带事件参数的 v2 监听统一分派，避免热重载后点击按钮提前解除原生气泡压制
    window.__ag_tt_global_dismiss_fn = null;
    window.__ag_tt_global_dismiss_v2_fn = (ev) => {
      if (ev && ev.type === 'pointerdown') {
        const target = ev.target;
        const slotBtn =
          target && typeof target.closest === 'function'
            ? target.closest('button[data-ag-native-theme-slot]')
            : null;
        if (slotBtn) {
          keepSuppressNativeTooltip(slotBtn);
          hideThemeBtnTooltip(true);
          return;
        }
      }
      hideThemeBtnTooltip(false);
    };
    if (!window.__ag_tt_global_listener_v2_installed && typeof window.addEventListener === 'function') {
      window.__ag_tt_global_listener_v2_installed = true;
      const onDismissV2 = (ev) => {
        if (typeof window.__ag_tt_global_dismiss_v2_fn === 'function') {
          window.__ag_tt_global_dismiss_v2_fn(ev);
        }
      };
      window.addEventListener('pointerdown', onDismissV2, true);
      window.addEventListener('keydown', onDismissV2, true);
      window.addEventListener('blur', onDismissV2);
    }

    function scheduleThemeBtnTooltip(anchorBtn, text, suppressNative = false) {
      hideThemeBtnTooltip(false);
      if (suppressNative && document.documentElement) {
        keepSuppressNativeTooltip(anchorBtn);
      }
      window.__ag_theme_btn_tt_timer = setTimeout(() => {
        window.__ag_theme_btn_tt_timer = null;
        if (!anchorBtn || !anchorBtn.isConnected || !document.body) {
          hideThemeBtnTooltip(false);
          return;
        }
        let tt = document.getElementById('ag-theme-btn-tooltip');
        if (!tt) {
          tt = document.createElement('div');
          tt.id = 'ag-theme-btn-tooltip';
          tt.setAttribute('role', 'tooltip');
          document.body.appendChild(tt);
        }
        tt.textContent = text;
        const r = anchorBtn.getBoundingClientRect();
        if (r.width <= 0 || r.height <= 0) return;
        tt.style.left = `${Math.round(r.left + r.width / 2)}px`;
        tt.style.top = `${Math.round(r.top - 7)}px`;
        tt.setAttribute('data-visible', '1');
      }, 260);
    }

    function schedulePresetPersist(kind, val) {
      if (!window.__ag_pending_persist_map) {
        window.__ag_pending_persist_map = {};
      }
      window.__ag_pending_persist_map[kind] = val;
      if (window.__ag_persist_preset_timer) {
        clearTimeout(window.__ag_persist_preset_timer);
      }
      window.__ag_persist_preset_timer = setTimeout(() => {
        window.__ag_persist_preset_timer = null;
        const map = window.__ag_pending_persist_map || {};
        window.__ag_pending_persist_map = {};
        if (map.light !== undefined && typeof window.__agSetLightPreset === 'function') {
          try {
            window.__agSetLightPreset(map.light);
          } catch (e) {}
        }
        if (map.dark !== undefined && typeof window.__agSetDarkPreset === 'function') {
          try {
            window.__agSetDarkPreset(map.dark);
          } catch (e) {}
        }
        if (map.uiLang !== undefined && typeof window.__agSetUiLang === 'function') {
          try {
            window.__agSetUiLang(map.uiLang);
          } catch (e) {}
        }
      }, 120);
    }

    function refreshSelfOwnedUiLang() {
      if (typeof window.__ag_sync_warm_night_btn_fn === 'function') {
        window.__ag_sync_warm_night_btn_fn();
      }
      if (typeof window.__ag_rerender_token_analytics_lang === 'function') {
        try {
          window.__ag_rerender_token_analytics_lang();
        } catch (e) {}
      }
      if (typeof window.__ag_check_route_fn === 'function') {
        try {
          window.__ag_check_route_fn();
        } catch (e) {}
      }
    }
    window.__ag_refresh_self_ui_lang = refreshSelfOwnedUiLang;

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

    // Antigravity 官方流线 A 形标志、仿 Claude 近似放射性星芒与 MO 徽标路径
    const AGY_BRAND_GLYPH_PATH =
      'M12 3.55C9.45 3.55 7.95 7.85 6.85 12.35C5.95 16.05 4.85 17.65 3.55 18.95C3.05 19.45 3.45 20.3 4.2 20.2C5.45 20.05 6.65 18.45 7.95 15.95C9.2 13.55 10.4 12.4 12 12.4C13.6 12.4 14.8 13.55 16.05 15.95C17.35 18.45 18.55 20.05 19.8 20.2C20.55 20.3 20.95 19.45 20.45 18.95C19.15 17.65 18.05 16.05 17.15 12.35C16.05 7.85 14.55 3.55 12 3.55Z';
    const CLAUDE_SPARK_RAYS_PATH =
      'M12 9.7L12 2.6M13.12 10.08L16.1 5.35M13.92 10.92L20.15 7.6M14.2 12.06L19.85 12.26M13.88 13.18L19.9 17.1M13.02 13.94L15.48 18.52M11.94 14.2L11.8 21.25M10.82 13.88L7.76 18.5M10.06 13.06L3.9 16.32M9.8 11.94L4.25 11.74M10.12 10.82L4.1 7.0M10.94 10.06L8.38 5.45';
    const MO_BADGE_PATH_M =
      'M1.35 12.45V3.55h1.9l2.75 5.35 2.75-5.35h1.9v8.9H9.0V6.5L6.52 11.3H5.48L3.0 6.5v5.95H1.35Z';
    const MO_BADGE_PATH_O =
      'M16.55 3.4c2.48 0 4.18 1.9 4.18 4.6s-1.7 4.6-4.18 4.6-4.18-1.9-4.18-4.6 1.7-4.6 4.18-4.6Zm0 1.6c-1.42 0-2.42 1.2-2.42 3.0s1.0 3.0 2.42 3.0 2.42-1.2 2.42-3.0-1.0-3.0-2.42-3.0Z';

    function identifyNativeThemeButtons(group) {
      if (!group || group.nodeType !== 1) return null;
      const nativeBtns = [];
      for (let i = 0; i < group.children.length; i++) {
        const ch = group.children[i];
        if (
          ch &&
          ch.tagName === 'BUTTON' &&
          !ch.hasAttribute('data-ag-warm-night-btn') &&
          !ch.hasAttribute('data-ag-morandi-btn') &&
          !ch.hasAttribute('data-ag-cosmos-btn') &&
          !ch.hasAttribute('data-ag-cosmos-dark-btn')
        ) {
          nativeBtns.push(ch);
        }
      }
      if (nativeBtns.length !== 3) return null;
      const classifyBtn = (btn) => {
        const tagged = btn.getAttribute('data-ag-native-theme-slot');
        if (tagged === 'system' || tagged === 'light' || tagged === 'dark') return tagged;
        const pathEl = btn.querySelector('svg path');
        const d = pathEl ? String(pathEl.getAttribute('d') || '') : '';
        const aria = String(btn.getAttribute('aria-label') || '').trim().toLowerCase();
        if (
          d.startsWith('M263.85-140') ||
          aria === 'system' ||
          aria === '跟随系统' ||
          aria === '原版配色' ||
          aria === 'original theme' ||
          aria === '純正テーマ'
        ) {
          return 'system';
        }
        if (
          d.startsWith('M565-395') ||
          aria === 'light' ||
          aria === '浅色' ||
          aria === '浅色主题' ||
          aria === 'absolutely！' ||
          aria === 'absolutely!'
        ) {
          return 'light';
        }
        if (
          d.startsWith('M481.15-140') ||
          aria === 'dark' ||
          aria === '深色' ||
          aria === '深色主题' ||
          aria === 'ダーク'
        ) {
          return 'dark';
        }
        return null;
      };
      const k0 = classifyBtn(nativeBtns[0]);
      const k1 = classifyBtn(nativeBtns[1]);
      const k2 = classifyBtn(nativeBtns[2]);
      if (k0 === 'system' && k1 === 'light' && k2 === 'dark') {
        return { sysBtn: nativeBtns[0], lightBtn: nativeBtns[1], darkBtn: nativeBtns[2] };
      }
      return null;
    }

    function isThemeBtnPressed(btn) {
      return !!(btn && (btn.hasAttribute('data-pressed') || btn.getAttribute('aria-pressed') === 'true'));
    }

    function isCurrentThemeModeDark() {
      if (document.body) {
        const cl = document.body.classList;
        if (cl.contains('dark') || cl.contains('theme-dark')) return true;
        if (cl.contains('light') || cl.contains('theme-light')) return false;
        return document.documentElement.getAttribute('data-ag-theme-mode') === 'dark';
      }
      return document.documentElement.getAttribute('data-ag-theme-mode') === 'dark';
    }

    function formatFollowSystemDesc(uiStr, currentPreset, currentDarkPreset) {
      if (currentPreset === PRESETS.NATIVE) {
        return uiStr.followSystemNativeDesc;
      }
      let lightName = uiStr.themeTooltips.morandi;
      if (currentPreset === PRESETS.ABSOLUTELY) {
        lightName = uiStr.themeTooltips.absolutely;
      } else if (currentPreset === PRESETS.CLAUDE_PUREWHITE) {
        lightName = uiStr.themeTooltips.pureWhite;
      } else if (currentPreset === PRESETS.COSMOS) {
        lightName = uiStr.themeTooltips.cosmosLight || uiStr.themeTooltips.cosmos;
      } else if (currentPreset === PRESETS.VINTAGE_DEEP) {
        lightName = uiStr.themeTooltips.vintageDeep;
      }
      const darkName =
        currentDarkPreset === DARK_PRESETS.COSMOS
          ? uiStr.themeTooltips.cosmosDark || uiStr.themeTooltips.cosmos
          : currentDarkPreset === DARK_PRESETS.CLAUDE_WARM
            ? uiStr.themeTooltips.warmDark
            : uiStr.themeTooltips.onyx;
      return `${uiStr.followSystemLightPrefix}${lightName}${uiStr.followSystemPairSep}${uiStr.followSystemDarkPrefix}${darkName}`;
    }

    function syncAppearanceWarmNightToggle() {
      const currentPreset = document.documentElement.getAttribute('data-ag-preset') || PRESETS.NATIVE;
      const currentDarkPreset = document.documentElement.getAttribute('data-ag-dark-preset') || DEFAULT_DARK_PRESET;
      const isNativePreset = currentPreset === PRESETS.NATIVE;
      const isWarmNight = currentDarkPreset === DARK_PRESETS.CLAUDE_WARM;
      const isDarkNow = isCurrentThemeModeDark();

      // 单一真值源：7 选 1 互斥穷举（原版 / 3 浅色 / 3 深色），从根源上消除双高亮或全灭
      let activeSlot = PRESETS.MORANDI;
      if (isNativePreset) {
        activeSlot = PRESETS.NATIVE;
      } else if (isDarkNow) {
        activeSlot =
          currentDarkPreset === DARK_PRESETS.COSMOS
            ? 'cosmos-dark'
            : isWarmNight
              ? DARK_PRESETS.CLAUDE_WARM
              : DARK_PRESETS.ONYX;
      } else {
        activeSlot =
          currentPreset === PRESETS.COSMOS
            ? PRESETS.COSMOS
            : currentPreset === PRESETS.ABSOLUTELY
              ? PRESETS.ABSOLUTELY
              : PRESETS.MORANDI;
      }

      const uiStr = getSelfUiStrings();
      let anyFollowSystem = false;
      const groups = document.querySelectorAll('[data-slot="toggle-group"][data-ag-theme-toggle-group="1"]');
      for (let i = 0; i < groups.length; i++) {
        const group = groups[i];
        if (group.getAttribute('data-ag-active-slot') !== activeSlot) {
          group.setAttribute('data-ag-active-slot', activeSlot);
        }
        const sysBtn = group.querySelector('button[data-ag-native-theme-slot="system"]');
        if (isThemeBtnPressed(sysBtn)) {
          anyFollowSystem = true;
        }
        const morandiBtn = group.querySelector('button[data-ag-morandi-btn="1"]');
        const bookBtn = group.querySelector('button[data-ag-warm-night-btn="1"]');
        const cosmosBtn = group.querySelector('button[data-ag-cosmos-btn="1"]');
        const cosmosDarkBtn = group.querySelector('button[data-ag-cosmos-dark-btn="1"]');

        if (morandiBtn) {
          const moOn = activeSlot === PRESETS.MORANDI;
          if (moOn) {
            if (!morandiBtn.hasAttribute('data-pressed')) morandiBtn.setAttribute('data-pressed', '');
            if (morandiBtn.getAttribute('aria-pressed') !== 'true') morandiBtn.setAttribute('aria-pressed', 'true');
          } else {
            if (morandiBtn.hasAttribute('data-pressed')) morandiBtn.removeAttribute('data-pressed');
            if (morandiBtn.getAttribute('aria-pressed') !== 'false') morandiBtn.setAttribute('aria-pressed', 'false');
          }
        }

        if (bookBtn) {
          const bookOn = activeSlot === DARK_PRESETS.CLAUDE_WARM;
          if (bookOn) {
            if (!bookBtn.hasAttribute('data-pressed')) bookBtn.setAttribute('data-pressed', '');
            if (bookBtn.getAttribute('aria-pressed') !== 'true') bookBtn.setAttribute('aria-pressed', 'true');
          } else {
            if (bookBtn.hasAttribute('data-pressed')) bookBtn.removeAttribute('data-pressed');
            if (bookBtn.getAttribute('aria-pressed') !== 'false') bookBtn.setAttribute('aria-pressed', 'false');
          }
        }

        if (sysBtn) {
          const wantSysAria = uiStr.themeTooltips.native;
          if (sysBtn.getAttribute('aria-label') !== wantSysAria) {
            sysBtn.setAttribute('aria-label', wantSysAria);
          }
          const agyGlyph = sysBtn.querySelector('path[data-ag-agy-glyph="1"]');
          const gradId = sysBtn.getAttribute('data-ag-grad-id');
          if (agyGlyph) {
            const wantFill = activeSlot === PRESETS.NATIVE && gradId ? `url(#${gradId})` : 'currentColor';
            if (agyGlyph.getAttribute('fill') !== wantFill) {
              agyGlyph.setAttribute('fill', wantFill);
            }
          }
        }
        const lightBtn = group.querySelector('button[data-ag-native-theme-slot="light"]');
        if (lightBtn) {
          const wantLightAria = uiStr.themeTooltips.absolutely;
          if (lightBtn.getAttribute('aria-label') !== wantLightAria) {
            lightBtn.setAttribute('aria-label', wantLightAria);
          }
        }
        if (morandiBtn) {
          const wantMoAria = uiStr.themeTooltips.morandi;
          if (morandiBtn.getAttribute('aria-label') !== wantMoAria) {
            morandiBtn.setAttribute('aria-label', wantMoAria);
          }
        }
        if (bookBtn) {
          const wantBookAria = uiStr.themeTooltips.warmDark;
          if (bookBtn.getAttribute('aria-label') !== wantBookAria) {
            bookBtn.setAttribute('aria-label', wantBookAria);
          }
        }
        if (cosmosBtn) {
          const cosmosLightOn = activeSlot === PRESETS.COSMOS;
          if (cosmosLightOn) {
            if (!cosmosBtn.hasAttribute('data-pressed')) cosmosBtn.setAttribute('data-pressed', '');
            if (cosmosBtn.getAttribute('aria-pressed') !== 'true') cosmosBtn.setAttribute('aria-pressed', 'true');
          } else {
            if (cosmosBtn.hasAttribute('data-pressed')) cosmosBtn.removeAttribute('data-pressed');
            if (cosmosBtn.getAttribute('aria-pressed') !== 'false') cosmosBtn.setAttribute('aria-pressed', 'false');
          }
          const wantCosLightAria = uiStr.themeTooltips.cosmosLight || uiStr.themeTooltips.cosmos || 'Light Nebula';
          if (cosmosBtn.getAttribute('aria-label') !== wantCosLightAria) {
            cosmosBtn.setAttribute('aria-label', wantCosLightAria);
          }
        }
        if (cosmosDarkBtn) {
          const cosmosDarkOn = activeSlot === 'cosmos-dark';
          if (cosmosDarkOn) {
            if (!cosmosDarkBtn.hasAttribute('data-pressed')) cosmosDarkBtn.setAttribute('data-pressed', '');
            if (cosmosDarkBtn.getAttribute('aria-pressed') !== 'true') cosmosDarkBtn.setAttribute('aria-pressed', 'true');
          } else {
            if (cosmosDarkBtn.hasAttribute('data-pressed')) cosmosDarkBtn.removeAttribute('data-pressed');
            if (cosmosDarkBtn.getAttribute('aria-pressed') !== 'false') cosmosDarkBtn.setAttribute('aria-pressed', 'false');
          }
          const wantCosDarkAria = uiStr.themeTooltips.cosmosDark || uiStr.themeTooltips.cosmos || 'Dark Cosmos';
          if (cosmosDarkBtn.getAttribute('aria-label') !== wantCosDarkAria) {
            cosmosDarkBtn.setAttribute('aria-label', wantCosDarkAria);
          }
        }
        const darkBtn = group.querySelector('button[data-ag-native-theme-slot="dark"]');
        if (darkBtn) {
          const wantDarkAria = uiStr.themeTooltips.onyx;
          if (darkBtn.getAttribute('aria-label') !== wantDarkAria) {
            darkBtn.setAttribute('aria-label', wantDarkAria);
          }
        }
      }

      const activeLangSlot = isUiEnglish() ? 'en' : 'target';
      const wantRowLabel = uiStr.rowLabel;
      const langRows = document.querySelectorAll('[data-ag-lang-row="1"]');
      for (let i = 0; i < langRows.length; i++) {
        const row = langRows[i];
        const lbl = row.querySelector('[data-ag-lang-row-label="1"]');
        if (lbl && lbl.textContent !== wantRowLabel) {
          lbl.textContent = wantRowLabel;
        }
        const lGroup = row.querySelector('[data-ag-lang-toggle-group="1"]');
        if (lGroup) {
          if (lGroup.getAttribute('data-ag-active-lang') !== activeLangSlot) {
            lGroup.setAttribute('data-ag-active-lang', activeLangSlot);
          }
          const enBtn = lGroup.querySelector('button[data-ag-lang-btn="en"]');
          const tgtBtn = lGroup.querySelector('button[data-ag-lang-btn="target"]');
          if (enBtn) {
            const enOn = activeLangSlot === 'en';
            const wantEnAria = uiStr.enTooltip;
            if (enBtn.getAttribute('aria-label') !== wantEnAria) enBtn.setAttribute('aria-label', wantEnAria);
            if (enBtn.getAttribute('aria-pressed') !== String(enOn)) enBtn.setAttribute('aria-pressed', String(enOn));
          }
          if (tgtBtn) {
            const tgtOn = activeLangSlot === 'target';
            if (tgtBtn.getAttribute('aria-pressed') !== String(tgtOn)) tgtBtn.setAttribute('aria-pressed', String(tgtOn));
          }
        }
      }

      const wantFollowDesc = formatFollowSystemDesc(uiStr, currentPreset, currentDarkPreset);
      const sysFollowRows = document.querySelectorAll('[data-ag-sys-follow-row="1"]');
      for (let i = 0; i < sysFollowRows.length; i++) {
        const row = sysFollowRows[i];
        const card = row.parentElement;
        const cardSysBtn = card ? card.querySelector('button[data-ag-native-theme-slot="system"]') : null;
        const isFollowSystem = cardSysBtn ? isThemeBtnPressed(cardSysBtn) : anyFollowSystem;
        const lbl = row.querySelector('[data-ag-sys-follow-label="1"]');
        if (lbl && lbl.textContent !== uiStr.followSystemLabel) {
          lbl.textContent = uiStr.followSystemLabel;
        }
        const desc = row.querySelector('[data-ag-sys-follow-desc="1"]');
        if (desc && desc.textContent !== wantFollowDesc) {
          desc.textContent = wantFollowDesc;
        }
        const sw = row.querySelector('[data-ag-sys-follow-switch="1"]');
        if (sw) {
          if (sw.getAttribute('aria-checked') !== String(isFollowSystem)) {
            sw.setAttribute('aria-checked', String(isFollowSystem));
          }
          if (sw.getAttribute('aria-label') !== uiStr.followSystemLabel) {
            sw.setAttribute('aria-label', uiStr.followSystemLabel);
          }
        }
      }
      if (typeof window.__ag_sync_font_rows_fn === 'function') {
        try {
          window.__ag_sync_font_rows_fn();
        } catch (e) {}
      }
    }

    window.__ag_handle_native_theme_btn_hover = (btn, slot, entering) => {
      if (!entering) {
        hideThemeBtnTooltip(false);
        return;
      }
      if (slot === 'system') {
        scheduleThemeBtnTooltip(btn, getSelfUiStrings().themeTooltips.native, true);
      } else if (slot === 'light') {
        scheduleThemeBtnTooltip(btn, getSelfUiStrings().themeTooltips.absolutely, true);
      } else if (slot === 'dark') {
        scheduleThemeBtnTooltip(btn, getSelfUiStrings().themeTooltips.onyx, true);
      }
    };

    window.__ag_handle_sys_follow_toggle = (ev, group) => {
      if (ev) {
        ev.preventDefault();
        ev.stopPropagation();
      }
      hideThemeBtnTooltip(false);
      const targetGroup =
        group && group.isConnected
          ? group
          : ev?.currentTarget?.closest?.('.agy-card')?.querySelector('[data-slot="toggle-group"][data-ag-theme-toggle-group="1"]');
      if (!targetGroup) return;
      const sysBtn = targetGroup.querySelector('button[data-ag-native-theme-slot="system"]');
      const lightBtn = targetGroup.querySelector('button[data-ag-native-theme-slot="light"]');
      const darkBtn = targetGroup.querySelector('button[data-ag-native-theme-slot="dark"]');
      if (!sysBtn) return;

      if (!isThemeBtnPressed(sysBtn)) {
        window.__ag_internal_sys_click = true;
        try {
          sysBtn.click();
        } finally {
          window.__ag_internal_sys_click = false;
        }
      } else if (isCurrentThemeModeDark() && darkBtn) {
        if (document.documentElement.getAttribute('data-ag-preset') === PRESETS.NATIVE) {
          setRuntimeLightPreset(window.__ag_last_non_native_light || PRESETS.MORANDI, true);
          setRuntimeDarkPreset(
            document.documentElement.getAttribute('data-ag-dark-preset') || DEFAULT_DARK_PRESET,
            true
          );
        }
        window.__ag_internal_moon_click = true;
        try {
          darkBtn.click();
        } finally {
          window.__ag_internal_moon_click = false;
        }
      } else if (lightBtn) {
        window.__ag_internal_sun_click = true;
        try {
          lightBtn.click();
        } finally {
          window.__ag_internal_sun_click = false;
        }
      }
      requestAnimationFrame(() => {
        if (typeof window.__ag_sync_warm_night_btn_fn === 'function') {
          window.__ag_sync_warm_night_btn_fn();
        }
      });
    };

    window.__ag_handle_native_theme_btn_click = (ev, btn, slot) => {
      if (typeof ev === 'string') {
        slot = ev;
        ev = null;
        btn = null;
      }
      if (slot === 'system' && window.__ag_internal_sys_click) return;
      if (slot === 'light' && window.__ag_internal_sun_click) return;
      if (slot === 'dark' && window.__ag_internal_moon_click) return;
      if (btn) {
        keepSuppressNativeTooltip(btn);
        hideThemeBtnTooltip(true);
      } else {
        hideThemeBtnTooltip(false);
      }

      const group = btn && btn.closest ? btn.closest('[data-slot="toggle-group"]') : null;
      const sysBtn = group ? group.querySelector('button[data-ag-native-theme-slot="system"]') : null;
      const isFollowSystem = isThemeBtnPressed(sysBtn);
      const isDarkNow = isCurrentThemeModeDark();

      // 若目标原生按钮已处于按下态，或在「跟随系统」开启时点击当前同极性预设，拦截多余 click 保持系统跟随不退出
      const alreadyPressed = isThemeBtnPressed(btn);
      const shouldIntercept =
        slot === 'system' ||
        alreadyPressed ||
        (slot === 'light' && isFollowSystem && !isDarkNow) ||
        (slot === 'dark' && isFollowSystem && isDarkNow);
      if (shouldIntercept && ev) {
        ev.preventDefault();
        ev.stopPropagation();
      }

      if (slot === 'system') {
        setRuntimeLightPreset(PRESETS.NATIVE, true);
        const liveLightBtn = group ? group.querySelector('button[data-ag-native-theme-slot="light"]') : null;
        const sunPressed = isThemeBtnPressed(liveLightBtn);
        if (liveLightBtn && !isFollowSystem && !sunPressed) {
          window.__ag_internal_sun_click = true;
          try {
            liveLightBtn.click();
          } finally {
            window.__ag_internal_sun_click = false;
          }
        }
      } else if (slot === 'light') {
        setRuntimeLightPreset(PRESETS.ABSOLUTELY, true);
      } else if (slot === 'dark') {
        if (document.documentElement.getAttribute('data-ag-preset') === PRESETS.NATIVE) {
          setRuntimeLightPreset(window.__ag_last_non_native_light || PRESETS.MORANDI, true);
        }
        setRuntimeDarkPreset(DARK_PRESETS.ONYX, true);
      }
      requestAnimationFrame(() => {
        if (typeof window.__ag_sync_warm_night_btn_fn === 'function') {
          window.__ag_sync_warm_night_btn_fn();
        }
      });
    };

    window.__ag_handle_custom_theme_btn_click = (ev, group, kind) => {
      if (ev) {
        ev.preventDefault();
        ev.stopPropagation();
      }
      hideThemeBtnTooltip();
      if (!group) return;
      const sysBtn = group.querySelector('button[data-ag-native-theme-slot="system"]');
      const isFollowSystem = isThemeBtnPressed(sysBtn);
      const isDarkNow = isCurrentThemeModeDark();

      if (kind === PRESETS.MORANDI) {
        setRuntimeLightPreset(PRESETS.MORANDI, true);
        const liveLightBtn = group.querySelector('button[data-ag-native-theme-slot="light"]');
        const sunPressed = isThemeBtnPressed(liveLightBtn);
        if (liveLightBtn && !sunPressed && !(isFollowSystem && !isDarkNow)) {
          window.__ag_internal_sun_click = true;
          try {
            liveLightBtn.click();
          } finally {
            window.__ag_internal_sun_click = false;
          }
        }
      } else if (kind === DARK_PRESETS.CLAUDE_WARM) {
        if (document.documentElement.getAttribute('data-ag-preset') === PRESETS.NATIVE) {
          setRuntimeLightPreset(window.__ag_last_non_native_light || PRESETS.MORANDI, true);
        }
        setRuntimeDarkPreset(DARK_PRESETS.CLAUDE_WARM, true);
        const liveDarkBtn = group.querySelector('button[data-ag-native-theme-slot="dark"]');
        const moonPressed = isThemeBtnPressed(liveDarkBtn);
        if (liveDarkBtn && !moonPressed && !(isFollowSystem && isDarkNow)) {
          window.__ag_internal_moon_click = true;
          try {
            liveDarkBtn.click();
          } finally {
            window.__ag_internal_moon_click = false;
          }
        }
      } else if (kind === PRESETS.COSMOS) {
        setRuntimeLightPreset(PRESETS.COSMOS, true);
        const liveLightBtn = group.querySelector('button[data-ag-native-theme-slot="light"]');
        const sunPressed = isThemeBtnPressed(liveLightBtn);
        if (liveLightBtn && !sunPressed && !(isFollowSystem && !isDarkNow)) {
          window.__ag_internal_sun_click = true;
          try {
            liveLightBtn.click();
          } finally {
            window.__ag_internal_sun_click = false;
          }
        }
      } else if (kind === 'cosmos-dark') {
        if (document.documentElement.getAttribute('data-ag-preset') === PRESETS.NATIVE) {
          setRuntimeLightPreset(window.__ag_last_non_native_light || PRESETS.COSMOS, true);
        }
        setRuntimeDarkPreset(DARK_PRESETS.COSMOS, true);
        const liveDarkBtn = group.querySelector('button[data-ag-native-theme-slot="dark"]');
        const moonPressed = isThemeBtnPressed(liveDarkBtn);
        if (liveDarkBtn && !moonPressed && !(isFollowSystem && isDarkNow)) {
          window.__ag_internal_moon_click = true;
          try {
            liveDarkBtn.click();
          } finally {
            window.__ag_internal_moon_click = false;
          }
        }
      }
      if (typeof window.__ag_sync_font_rows_fn === 'function') {
        requestAnimationFrame(() => { try { window.__ag_sync_font_rows_fn(); } catch (e) {} });
      }
      requestAnimationFrame(() => {
        if (typeof window.__ag_sync_warm_night_btn_fn === 'function') {
          window.__ag_sync_warm_night_btn_fn();
        }
      });
    };

    function getFontUiStrings() {
      const en = isUiEnglish();
      return en
        ? {
            sectionTitle: 'Custom Font Mix',
            sectionSub: 'Independent of color theme (works in Original too)',
            resetLabel: 'Reset Fonts',
            uiLabel: 'UI Font',
            chatLabel: 'Chat Prose',
            inputLabel: 'Input Box',
            codeLabel: 'Code & Terminal',
            sizeLabel: 'Chat Size',
            sizeDefault: 'Auto',
            customOptGroup: 'Installed in Fonts Folder'
          }
        : {
            sectionTitle: '独立字体搭配',
            sectionSub: '不捆绑主题配色，原版配色与各皮肤下均独立生效',
            resetLabel: '恢复默认',
            uiLabel: '界面字体',
            chatLabel: '对话正文',
            inputLabel: '输入框字体',
            codeLabel: '代码与终端',
            sizeLabel: '正文字号',
            sizeDefault: '默认',
            customOptGroup: '本机字体文件夹'
          };
    }

    function populateFontSelectOptions(sel, slot, curVal, en, customGroupLabel) {
      const list = V10_FONT_CATALOG[slot] || [];
      const customList = Array.isArray(V10_CUSTOM_FONTS) ? V10_CUSTOM_FONTS.slice() : [];
      if (curVal && curVal.startsWith('custom:')) {
        const curFam = sanitizeFontFamilyLiteral(curVal.slice(7));
        if (curFam && !customList.some((x) => String(x).toLowerCase() === curFam.toLowerCase())) {
          customList.push(curFam);
        }
      }
      const sig = (en ? 'en' : 'zh') + '|' + customList.join(',') + '|' + curVal;
      if (sel.getAttribute('data-ag-opt-sig') === sig) {
        if (sel.value !== curVal) sel.value = curVal;
        return;
      }
      sel.setAttribute('data-ag-opt-sig', sig);
      while (sel.childNodes && sel.childNodes.length > 0) {
        const last = sel.childNodes[sel.childNodes.length - 1];
        if (typeof last.remove === 'function') last.remove();
        else break;
      }
      for (let i = 0; i < list.length; i++) {
        const item = list[i];
        const opt = document.createElement('option');
        opt.value = item.id;
        opt.textContent = en ? item.en : item.zh;
        if (item.id === curVal) opt.selected = true;
        sel.appendChild(opt);
      }
      if (customList.length > 0) {
        const og = document.createElement('optgroup');
        og.label = customGroupLabel;
        for (let j = 0; j < customList.length; j++) {
          const fam = sanitizeFontFamilyLiteral(customList[j]);
          if (!fam) continue;
          const cVal = 'custom:' + fam;
          const opt = document.createElement('option');
          opt.value = cVal;
          opt.textContent = fam;
          if (cVal === curVal) opt.selected = true;
          og.appendChild(opt);
        }
        sel.appendChild(og);
      }
      sel.value = curVal;
    }

    function getEnhanceUiStrings() {
      const en = isUiEnglish();
      const hasApi = Boolean(boot.nextPromptHasApiKey);
      const npModel = String(boot.nextPromptModel || 'gemini-2.5-flash');
      return en
        ? {
            sectionTitle: 'Smart Enhancements',
            sectionSub: 'Post-compaction rehydration hook & next-prompt prediction',
            rehydrateLabel: 'Post-Compact Rehydration (Hook)',
            rehydrateSub: 'Restores task timeline & files after long-chat compaction (~/.gemini/config/hooks.json)',
            npLabel: 'Next-Prompt Prediction (Tab Fill)',
            npSub: hasApi ? `Official Gemini API (${npModel}) · Tab fills without sending` : 'Zero-cost local context engine · Tab fills without sending',
            mascotLabel: 'Desktop Pixel Pets',
            mascotCustomize: 'Customize…',
            nekoLabel: 'Gemini Neko Assistant',
            nekoSub: 'Interactive corner catgirl: 5-frame expressions, custom skins/lines/sounds & cross-project confirmation alerts',
            nekoSettingsBtn: 'Widget Settings…',
            ctxRingLabel: 'Context Ring Popup Enhance',
            ctxRingSub: 'Hide official Usage and merge live metrics & deep breakdown into the official ring popup',
            mascotDragLabel: 'Pet Drag Area',
            mascotDragSub: 'Default keeps pets on input bar; Full Screen lets you drag anywhere and spring back',
            mascotDragOptions: [
              { val: 'default', text: 'Default Area' },
              { val: 'window', text: 'Full Screen (Spring Back)' }
            ],
            ambientLabel: 'Ambient Seasonal Effects',
            ambientScopeLabel: 'Ambient Effect Area',
            ambientScopeSub: 'Choose bottom chat bar (101px), official tight input area, or full screen',
            ambientScopeOptions: [
              { val: 'column', text: 'Chat Bottom' },
              { val: 'official', text: 'Official Area' },
              { val: 'fullscreen', text: 'Full Screen' }
            ],
            ambientSubMap: {
              off: 'Off · Snow & Frost, Stardust, Sakura, or Autumn (with pet footprints)',
              snow: 'Winter Snow & Frost · Pixel pet snow footprints active',
              stardust: 'Stardust & Fireflies · Glowing pet step trails active',
              sakura: 'Sakura Petals · Blossom drift & petal trails active',
              autumn: 'Autumn Leaves · Warm embers & leaf trails active'
            },
            ambientOptions: [
              { val: 'snow', text: '❄️ Snow & Frost' },
              { val: 'stardust', text: '✨ Stardust' },
              { val: 'sakura', text: '🌸 Sakura' },
              { val: 'autumn', text: '🍁 Autumn' }
            ],
            sliderLabel: 'Reasoning Effort Slider (Codex / Claude)',
            sliderSub: 'Smooth effort slider in model selector (Right-click slider for settings)',
            diffLabel: 'Inline Diff Preview',
            diffSub: 'Click file change badges (+N -M) in chat to expand unified diff inline',
            omniLabel: 'Omni Side-Pane & Path Preview',
            omniSub: 'Preview local files & links in right side pane via context menu or ⌥ Option+Click',
            splashLabel: 'Cold-Boot Particle Splash',
            splashSub: '5s particle & ring convergence splash on cold start (click or Esc to skip)',
            splashReplayBtn: 'Preview',
            splashSoundOn: '🔊 Sound: On',
            splashSoundOff: '🔇 Sound: Off',
            cosmosMotionLabel: 'Cosmo Dual Motion & Code Rain',
            cosmosMotionSub: 'Active under 🪐 Cosmo Dual theme: tune starfield motion & background code rain',
            cosmosMotionOptions: [
              { val: 'static', text: 'Static' },
              { val: 'balanced', text: 'Balanced' },
              { val: 'immersive', text: 'Immersive' }
            ],
            cosmosRainOn: 'Code Rain: On',
            cosmosRainOff: 'Code Rain: Off',
            updateLabel: 'Patch Updates',
            updateSubOk: `Installed v1.7.1 · Unobtrusive sidebar badge on updates`,
            updateSubFound: (ver) => `Version ${ver} ready (installed v1.7.1)`,
            updatePillFound: (ver) => `New ${ver}`,
            updateSkipBtn: 'Skip',
            updateCheckBtn: 'Check Updates',
            updateOpenBtn: 'Update Now…',
            onText: 'On',
            offText: 'Off'
          }
        : {
            sectionTitle: '智能增强工具',
            sectionSub: '长对话防失忆、交互增强与本地只读预览（首次默认全开，升级保留设置）',
            rehydrateLabel: '压缩后防失忆（PreInvocation Hook）',
            rehydrateSub: '对话压缩后自动补回需求时间线与活跃文件（~/.gemini/config/hooks.json）',
            npLabel: '下一句提示词预测（Tab 填入）',
            npSub: hasApi ? `官方 Gemini API (${npModel}) · 按 Tab 仅填入不发送` : '零消耗本地上下文引擎（可在 config.json 配官方 Key）· 仅填不发',
            mascotLabel: '桌面像素宠物（Dual Mascot）',
            mascotCustomize: '自定义数量/种类…',
            nekoLabel: 'Gemini 猫娘（功能看板娘）',
            nekoSub: '独立于像素宠物：五帧状态差分、紫瞳/异瞳换肤、自定义立绘台词音效与跨项目确认提醒',
            nekoSettingsBtn: '挂件设置…',
            ctxRingLabel: '上下文圆环弹窗增强',
            ctxRingSub: '隐藏官方 Usage，将性能指标与深度拆解收敛进官方圆环弹窗',
            mascotDragLabel: '宠物可拖动区域',
            mascotDragSub: '默认仅在输入框附近活动；选「全屏可拖」可拖到全屏任意位置，松手弹回对话框',
            mascotDragOptions: [
              { val: 'default', text: '默认区域' },
              { val: 'window', text: '全屏可拖(弹回)' }
            ],
            ambientLabel: '桌面氛围特效（Ambient Effects）',
            ambientScopeLabel: '特效飘落范围',
            ambientScopeSub: '可切换「对话底栏（我们的范围）」「官方区域（紧贴输入框）」或「全屏幕」',
            ambientScopeOptions: [
              { val: 'column', text: '对话底栏' },
              { val: 'official', text: '官方区域' },
              { val: 'fullscreen', text: '全屏幕' }
            ],
            ambientSubMap: {
              off: '已关闭 · 支持初雪冰霜、萤火星尘、樱吹雪、秋枫余烬（含宠物脚印）',
              snow: '初雪冰霜 · 飘雪、积雪霜角与像素宠物踩雪脚印',
              stardust: '萤火星尘 · 微光粒子、极光顶边与星辉脚印',
              sakura: '樱吹雪 · 粉白落花与花瓣足迹',
              autumn: '秋枫余烬 · 暖橙秋叶与余烬足迹'
            },
            ambientOptions: [
              { val: 'snow', text: '❄️ 初雪冰霜' },
              { val: 'stardust', text: '✨ 萤火星尘' },
              { val: 'sakura', text: '🌸 樱吹雪' },
              { val: 'autumn', text: '🍁 秋枫余烬' }
            ],
            sliderLabel: '推理等级滑块（Codex / Claude）',
            sliderSub: '模型菜单底部平滑推理滑条（右键滑条可调动画与刻度样式）',
            diffLabel: '对话内联 Diff 预览',
            diffSub: '点击对话里的文件变更徽章（+N -M）原地展开红绿代码对比',
            omniLabel: 'Omni 侧边栏与路径预览',
            omniSub: '右键文件/链接或 ⌥ Option+点击文件胶囊在右侧边栏直接预览',
            splashLabel: '开屏粒子动效（冷启动）',
            splashSub: '冷启动时播放 5 秒星环粒子汇聚与字标动画（点击画面或按 Esc 可跳过）',
            splashReplayBtn: '预览',
            splashSoundOn: '🔊 音效：开',
            splashSoundOff: '🔇 音效：关',
            cosmosMotionLabel: '宇宙双境动态画质',
            cosmosMotionSub: '仅在「🪐 宇宙双境」主题下生效：调节星空画质预算与背景代码雨',
            cosmosMotionOptions: [
              { val: 'static', text: '静态' },
              { val: 'balanced', text: '均衡' },
              { val: 'immersive', text: '沉浸' }
            ],
            cosmosRainOn: '代码雨：开',
            cosmosRainOff: '代码雨：关',
            updateLabel: '汉化增强补丁更新',
            updateSubOk: `当前已安装 v1.7.1 · 有新版时仅在设置入口轻提示`,
            updateSubFound: (ver) => `发现新版本 ${ver}（当前 v1.7.1）`,
            updatePillFound: (ver) => `新版 ${ver}`,
            updateSkipBtn: '忽略',
            updateCheckBtn: '检查更新',
            updateOpenBtn: '立即更新…',
            onText: '开启',
            offText: '关闭'
          };
    }

    function summarizeMascotSpec(spec, en) {
      const s = String(spec || 'crab').trim();
      if (s === 'off') return en ? 'Hidden (⌥ Option+Right-Click pet to customize)' : '已关闭（可点击右侧按钮自定义）';
      const names = [];
      let minis = /minis$|\+m$/.test(s);
      if (s === 'crab' || s === 'dual' || s === 'minis') {
        names.push(en ? 'Cat' : '小猫', 'Clawd');
      } else if (s === 'quad' || s === 'quad-minis') {
        names.push(en ? 'Cat' : '小猫', 'Clawd', 'Codex', 'Deepy');
      } else if (s.startsWith('r:')) {
        if (/k[1-4]/.test(s)) names.push(en ? 'Cat' : '小猫');
        if (/c[1-4]/.test(s)) names.push('Clawd');
        if (/d[1-4]/.test(s)) names.push('Codex');
        if (/w[1-4]/.test(s)) names.push('Deepy');
      }
      if (!names.length && !minis) return en ? 'Hidden' : '已关闭';
      const base = names.length ? names.join(' + ') : (en ? 'Minis only' : '仅迷你蟹');
      if (minis) return en ? `${base} + 3 Minis` : `${base} + 3只迷你蟹`;
      return en ? `${names.length} Pet${names.length > 1 ? 's' : ''}: ${base}` : `${names.length} 只主宠：${base}`;
    }

    function readNextPromptPrefOn() {
      if (MODULES.nextPrompt === false) return false;
      const stored = String(v10ReadStorage(V10_STORAGE_KEYS.nextPrompt.ls) || '').trim().toLowerCase();
      if (stored === 'off' || stored === 'false' || stored === '0') return false;
      return true;
    }

    function syncAppearanceFontRows() {
      const prefs = window.__ag_v10_font_prefs || readV10FontPrefs();
      const en = isUiEnglish();
      const fsStr = getFontUiStrings();
      const enhStr = getEnhanceUiStrings();
      const anyCustom =
        prefs.ui !== 'default' ||
        prefs.chat !== 'default' ||
        prefs.input !== 'default' ||
        prefs.code !== 'default' ||
        prefs.chatSize !== 'default';

      const hdrs = document.querySelectorAll('[data-ag-font-section="1"]');
      for (let i = 0; i < hdrs.length; i++) {
        const h = hdrs[i];
        const tEl = h.querySelector('[data-ag-font-section-title="1"]');
        if (tEl && tEl.textContent !== fsStr.sectionTitle) tEl.textContent = fsStr.sectionTitle;
        const sEl = h.querySelector('[data-ag-font-section-sub="1"]');
        if (sEl && sEl.textContent !== fsStr.sectionSub) sEl.textContent = fsStr.sectionSub;
        const rBtn = h.querySelector('[data-ag-font-reset-btn="1"]');
        if (rBtn) {
          if (rBtn.textContent !== fsStr.resetLabel) rBtn.textContent = fsStr.resetLabel;
          rBtn.disabled = !anyCustom;
        }
      }

      const labelMap = {
        ui: fsStr.uiLabel,
        chat: fsStr.chatLabel,
        input: fsStr.inputLabel,
        code: fsStr.codeLabel
      };
      const slotRows = document.querySelectorAll('[data-ag-font-slot-row]');
      for (let i = 0; i < slotRows.length; i++) {
        const row = slotRows[i];
        const slot = row.getAttribute('data-ag-font-slot-row');
        if (!slot || !labelMap[slot]) continue;
        const lbl = row.querySelector('[data-ag-font-slot-label]');
        if (lbl && lbl.textContent !== labelMap[slot]) lbl.textContent = labelMap[slot];
        const sel = row.querySelector('select[data-ag-font-select]');
        if (sel) {
          populateFontSelectOptions(sel, slot, prefs[slot] || 'default', en, fsStr.customOptGroup);
        }
      }

      const sizeRows = document.querySelectorAll('[data-ag-font-size-row="1"]');
      for (let i = 0; i < sizeRows.length; i++) {
        const sRow = sizeRows[i];
        const sLbl = sRow.querySelector('[data-ag-font-size-label="1"]');
        if (sLbl && sLbl.textContent !== fsStr.sizeLabel) sLbl.textContent = fsStr.sizeLabel;
        const btns = sRow.querySelectorAll('button[data-ag-font-size-val]');
        for (let j = 0; j < btns.length; j++) {
          const b = btns[j];
          const bVal = b.getAttribute('data-ag-font-size-val');
          const active = (prefs.chatSize || 'default') === bVal;
          b.setAttribute('data-active', active ? 'true' : 'false');
          b.setAttribute('aria-pressed', active ? 'true' : 'false');
          if (bVal === 'default' && b.textContent !== fsStr.sizeDefault) {
            b.textContent = fsStr.sizeDefault;
          }
        }
      }

      const rehOn = Boolean(boot.rehydrateEnabled);
      const npOn = readNextPromptPrefOn();
      const enhHdrs = document.querySelectorAll('[data-ag-enhance-section="1"]');
      for (let i = 0; i < enhHdrs.length; i++) {
        const eh = enhHdrs[i];
        const et = eh.querySelector('[data-ag-enhance-section-title="1"]');
        if (et && et.textContent !== enhStr.sectionTitle) et.textContent = enhStr.sectionTitle;
        const es = eh.querySelector('[data-ag-enhance-section-sub="1"]');
        if (es && es.textContent !== enhStr.sectionSub) es.textContent = enhStr.sectionSub;
      }
      const rehRows = document.querySelectorAll('[data-ag-rehydrate-row="1"]');
      for (let i = 0; i < rehRows.length; i++) {
        const rr = rehRows[i];
        const rl = rr.querySelector('[data-ag-rehydrate-label="1"]');
        if (rl && rl.textContent !== enhStr.rehydrateLabel) rl.textContent = enhStr.rehydrateLabel;
        const rs = rr.querySelector('[data-ag-rehydrate-sub="1"]');
        if (rs && rs.textContent !== enhStr.rehydrateSub) rs.textContent = enhStr.rehydrateSub;
        const btns = rr.querySelectorAll('button[data-ag-rehydrate-val]');
        for (let j = 0; j < btns.length; j++) {
          const b = btns[j];
          const bv = b.getAttribute('data-ag-rehydrate-val') === 'on';
          const act = rehOn === bv;
          b.setAttribute('data-active', act ? 'true' : 'false');
          b.setAttribute('aria-pressed', act ? 'true' : 'false');
          const wantTxt = bv ? enhStr.onText : enhStr.offText;
          if (b.textContent !== wantTxt) b.textContent = wantTxt;
        }
      }
      const npRows = document.querySelectorAll('[data-ag-next-prompt-row="1"]');
      for (let i = 0; i < npRows.length; i++) {
        const nr = npRows[i];
        const nl = nr.querySelector('[data-ag-np-label="1"]');
        if (nl && nl.textContent !== enhStr.npLabel) nl.textContent = enhStr.npLabel;
        const ns = nr.querySelector('[data-ag-np-sub="1"]');
        if (ns && ns.textContent !== enhStr.npSub) ns.textContent = enhStr.npSub;
        const btns = nr.querySelectorAll('button[data-ag-np-val]');
        for (let j = 0; j < btns.length; j++) {
          const b = btns[j];
          const bv = b.getAttribute('data-ag-np-val') === 'on';
          const act = npOn === bv;
          b.setAttribute('data-active', act ? 'true' : 'false');
          b.setAttribute('aria-pressed', act ? 'true' : 'false');
          const wantTxt = bv ? enhStr.onText : enhStr.offText;
          if (b.textContent !== wantTxt) b.textContent = wantTxt;
        }
      }
      const addonPrefs = typeof window.__agReadAddonPrefs === 'function' ? window.__agReadAddonPrefs() : { mascot: 'crab', mascotDrag: 'default', nekoAssistant: true, contextObserver: true, contextRingEnhance: true, ambient: DEFAULT_AMBIENT || 'off', ambientLastOn: 'snow', ambientScope: 'column', effortSlider: true, inlineDiff: true, omniViewer: true, splashEnabled: true, splashSound: true, cosmosMotion: 'balanced', cosmosCodeRain: true };
      const ambCur = addonPrefs.ambient || 'off';
      const ambShowStyle = ambCur !== 'off' ? ambCur : (addonPrefs.ambientLastOn || 'snow');
      const ambScopeCur = addonPrefs.ambientScope || 'column';
      const dragCur = addonPrefs.mascotDrag || 'default';
      const cosmosMotionCur = addonPrefs.cosmosMotion || 'balanced';
      const isCosmosNow =
        document.documentElement.getAttribute('data-ag-cosmos-active') === '1' ||
        ((document.documentElement.getAttribute('data-ag-theme-mode') === 'dark'
          ? document.documentElement.getAttribute('data-ag-dark-preset')
          : document.documentElement.getAttribute('data-ag-preset')) === 'cosmos' &&
          document.documentElement.getAttribute('data-ag-preset') !== 'native');
      const subRowMetaMap = {
        mascotDrag: { label: enhStr.mascotDragLabel, sub: enhStr.mascotDragSub, val: dragCur, opts: enhStr.mascotDragOptions, parentOn: addonPrefs.mascot !== 'off' },
        ambientScope: { label: enhStr.ambientScopeLabel, sub: enhStr.ambientScopeSub, val: ambScopeCur, opts: enhStr.ambientScopeOptions, parentOn: ambCur !== 'off' },
        cosmosMotion: { label: enhStr.cosmosMotionLabel, sub: enhStr.cosmosMotionSub, val: cosmosMotionCur, opts: enhStr.cosmosMotionOptions, parentOn: isCosmosNow }
      };
      const subRows = document.querySelectorAll('[data-ag-addon-subrow]');
      for (let i = 0; i < subRows.length; i++) {
        const sr = subRows[i];
        const sk = sr.getAttribute('data-ag-addon-subrow');
        const info = subRowMetaMap[sk];
        if (!info) continue;
        sr.style.opacity = info.parentOn ? '' : '0.62';
        const sl = sr.querySelector('[data-ag-addon-subrow-label="1"]');
        if (sl && sl.textContent !== info.label) sl.textContent = info.label;
        const ss = sr.querySelector('[data-ag-addon-subrow-sub="1"]');
        if (ss && ss.textContent !== info.sub) ss.textContent = info.sub;
        const btns = sr.querySelectorAll('button[data-ag-subrow-val]');
        for (let j = 0; j < btns.length; j++) {
          const b = btns[j];
          const bv = b.getAttribute('data-ag-subrow-val');
          const act = info.val === bv;
          b.setAttribute('data-active', act ? 'true' : 'false');
          b.setAttribute('aria-pressed', act ? 'true' : 'false');
          const matchOpt = info.opts.find((o) => o.val === bv);
          if (matchOpt && b.textContent !== matchOpt.text) b.textContent = matchOpt.text;
        }
        const rainBtn = sr.querySelector('[data-ag-cosmos-rain-btn="1"]');
        if (rainBtn) {
          const rainOn = addonPrefs.cosmosCodeRain !== false;
          const wantRainTxt = rainOn ? enhStr.cosmosRainOn : enhStr.cosmosRainOff;
          if (rainBtn.textContent !== wantRainTxt) rainBtn.textContent = wantRainTxt;
          rainBtn.setAttribute('data-active', rainOn ? 'true' : 'false');
          rainBtn.setAttribute('aria-pressed', rainOn ? 'true' : 'false');
        }
      }
      const addonMetaMap = {
        mascot: { label: enhStr.mascotLabel, sub: summarizeMascotSpec(addonPrefs.mascot, en), on: addonPrefs.mascot !== 'off' },
        nekoAssistant: { label: enhStr.nekoLabel, sub: enhStr.nekoSub, on: addonPrefs.nekoAssistant !== false },
        contextRingEnhance: { label: enhStr.ctxRingLabel, sub: enhStr.ctxRingSub, on: addonPrefs.contextRingEnhance !== false },
        ambient: { label: enhStr.ambientLabel, sub: (enhStr.ambientSubMap && enhStr.ambientSubMap[ambCur]) || enhStr.ambientSubMap.off, on: ambCur !== 'off' },
        splashEnabled: { label: enhStr.splashLabel, sub: enhStr.splashSub, on: addonPrefs.splashEnabled !== false },
        effortSlider: { label: enhStr.sliderLabel, sub: enhStr.sliderSub, on: addonPrefs.effortSlider !== false },
        inlineDiff: { label: enhStr.diffLabel, sub: enhStr.diffSub, on: addonPrefs.inlineDiff !== false },
        omniViewer: { label: enhStr.omniLabel, sub: enhStr.omniSub, on: addonPrefs.omniViewer !== false }
      };
      const addonRows = document.querySelectorAll('[data-ag-addon-row]');
      for (let i = 0; i < addonRows.length; i++) {
        const ar = addonRows[i];
        const key = ar.getAttribute('data-ag-addon-row');
        const info = addonMetaMap[key];
        if (!info) continue;
        const al = ar.querySelector('[data-ag-addon-label="1"]');
        if (al && al.textContent !== info.label) al.textContent = info.label;
        const as = ar.querySelector('[data-ag-addon-sub="1"]');
        if (as && as.textContent !== info.sub) as.textContent = info.sub;
        const cb = ar.querySelector('[data-ag-mascot-custom-btn="1"]');
        if (cb && cb.textContent !== enhStr.mascotCustomize) cb.textContent = enhStr.mascotCustomize;
        const nb = ar.querySelector('[data-ag-neko-settings-btn="1"]');
        if (nb) {
          if (nb.textContent !== enhStr.nekoSettingsBtn) nb.textContent = enhStr.nekoSettingsBtn;
          nb.disabled = !info.on;
          nb.style.opacity = info.on ? '' : '0.45';
        }
        const spRep = ar.querySelector('[data-ag-splash-replay-btn="1"]');
        if (spRep && spRep.textContent !== enhStr.splashReplayBtn) spRep.textContent = enhStr.splashReplayBtn;
        const spSnd = ar.querySelector('[data-ag-splash-sound-btn="1"]');
        if (spSnd) {
          const sndOn = addonPrefs.splashSound !== false;
          const wantSndTxt = sndOn ? enhStr.splashSoundOn : enhStr.splashSoundOff;
          if (spSnd.textContent !== wantSndTxt) spSnd.textContent = wantSndTxt;
          spSnd.disabled = !info.on;
          spSnd.style.opacity = info.on ? '' : '0.45';
          spSnd.setAttribute('data-active', sndOn ? 'true' : 'false');
          spSnd.setAttribute('aria-pressed', sndOn ? 'true' : 'false');
        }
        const ambSel = ar.querySelector('[data-ag-ambient-select="1"]');
        if (ambSel) {
          if (ambSel.options && ambSel.options.length === enhStr.ambientOptions.length) {
            for (let oi = 0; oi < enhStr.ambientOptions.length; oi++) {
              const o = ambSel.options[oi];
              const optDef = enhStr.ambientOptions[oi];
              if (o.value !== optDef.val) o.value = optDef.val;
              if (o.textContent !== optDef.text) o.textContent = optDef.text;
            }
          }
          if (ambSel.value !== ambShowStyle) ambSel.value = ambShowStyle;
        }
        const btns = ar.querySelectorAll('button[data-ag-addon-val]');
        for (let j = 0; j < btns.length; j++) {
          const b = btns[j];
          const bv = b.getAttribute('data-ag-addon-val') === 'on';
          const act = info.on === bv;
          b.setAttribute('data-active', act ? 'true' : 'false');
          b.setAttribute('aria-pressed', act ? 'true' : 'false');
          const wantTxt = bv ? enhStr.onText : enhStr.offText;
          if (b.textContent !== wantTxt) b.textContent = wantTxt;
        }
      }
      const updPrefs = typeof window.__agReadPatchUpdatePrefs === 'function' ? window.__agReadPatchUpdatePrefs() : { autoCheck: true, ignoredVersion: '' };
      const lastUpdInfo = window.__ag_v10_last_patch_update || null;
      const updIgnored = Boolean(lastUpdInfo && updPrefs.ignoredVersion && (updPrefs.ignoredVersion === lastUpdInfo.latestVersion || updPrefs.ignoredVersion === lastUpdInfo.latestTag));
      const updHasNew = Boolean(lastUpdInfo && lastUpdInfo.ok && lastUpdInfo.hasUpdate && lastUpdInfo.latestDisplay && !updIgnored);
      const updRows = document.querySelectorAll('[data-ag-patch-update-row="1"]');
      const updModuleOn = MODULES.patchUpdateCheck !== false;
      for (let i = 0; i < updRows.length; i++) {
        const ur = updRows[i];
        ur.style.display = updModuleOn ? '' : 'none';
        if (!updModuleOn) continue;
        ur.setAttribute('data-has-update', updHasNew ? 'true' : 'false');
        const ul = ur.querySelector('[data-ag-patch-update-label="1"]');
        if (ul && ul.textContent !== enhStr.updateLabel) ul.textContent = enhStr.updateLabel;
        const uPill = ur.querySelector('[data-ag-patch-update-pill="1"]');
        if (uPill) {
          uPill.style.display = updHasNew ? 'inline-flex' : 'none';
          const wantPill = updHasNew ? enhStr.updatePillFound(lastUpdInfo.latestDisplay) : '';
          if (uPill.textContent !== wantPill) uPill.textContent = wantPill;
        }
        const us = ur.querySelector('[data-ag-patch-update-sub="1"]');
        const wantSub = updHasNew ? enhStr.updateSubFound(lastUpdInfo.latestDisplay) : enhStr.updateSubOk;
        if (us && us.textContent !== wantSub) us.textContent = wantSub;
        const uSkipBtn = ur.querySelector('[data-ag-patch-update-skip="1"]');
        if (uSkipBtn) {
          uSkipBtn.style.display = updHasNew ? '' : 'none';
          if (uSkipBtn.textContent !== enhStr.updateSkipBtn) uSkipBtn.textContent = enhStr.updateSkipBtn;
        }
        const uBtn = ur.querySelector('[data-ag-patch-update-btn="1"]');
        const wantBtn = updHasNew ? enhStr.updateOpenBtn : enhStr.updateCheckBtn;
        if (uBtn) {
          if (uBtn.textContent !== wantBtn) uBtn.textContent = wantBtn;
          uBtn.setAttribute('data-active', updHasNew ? 'true' : 'false');
        }
        const btns = ur.querySelectorAll('button[data-ag-patch-update-val]');
        for (let j = 0; j < btns.length; j++) {
          const b = btns[j];
          const bv = b.getAttribute('data-ag-patch-update-val') === 'on';
          const act = (updPrefs.autoCheck !== false) === bv;
          b.setAttribute('data-active', act ? 'true' : 'false');
          b.setAttribute('aria-pressed', act ? 'true' : 'false');
          const wantTxt = bv ? enhStr.onText : enhStr.offText;
          if (b.textContent !== wantTxt) b.textContent = wantTxt;
        }
      }
    }
    window.__ag_sync_font_rows_fn = syncAppearanceFontRows;

    function mountWarmNightBtnOnGroup(group) {
      const slots = identifyNativeThemeButtons(group);
      if (!slots) {
        group.setAttribute('data-ag-theme-toggle-group', '0');
        return false;
      }
      const { sysBtn, lightBtn, darkBtn } = slots;
      group.setAttribute('data-ag-theme-toggle-group', '1');
      sysBtn.setAttribute('data-ag-native-theme-slot', 'system');
      lightBtn.setAttribute('data-ag-native-theme-slot', 'light');
      darkBtn.setAttribute('data-ag-native-theme-slot', 'dark');

      const svgNS = 'http://www.w3.org/2000/svg';

      // 第 1 格：无损保留 React 原生 svg（由 CSS 隐藏），追加 Antigravity 官方流线 A 形标志
      if (!sysBtn.querySelector('svg[data-ag-agy-logo="1"]')) {
        const origSysSvg = sysBtn.querySelector('svg');
        if (origSysSvg && origSysSvg.parentNode) {
          if (sysBtn.__ag_orig_sys_aria === undefined) {
            sysBtn.__ag_orig_sys_aria = sysBtn.getAttribute('aria-label') || '';
          }
          const gradId = 'ag-agy-grad-' + Math.random().toString(36).slice(2, 9);
          sysBtn.setAttribute('data-ag-grad-id', gradId);
          const agySvg = document.createElementNS(svgNS, 'svg');
          agySvg.setAttribute('xmlns', svgNS);
          agySvg.setAttribute('data-ag-agy-logo', '1');
          agySvg.setAttribute('width', '16');
          agySvg.setAttribute('height', '16');
          agySvg.setAttribute('viewBox', '0 0 24 24');
          agySvg.setAttribute('fill', 'none');
          agySvg.setAttribute('aria-hidden', 'true');
          const defs = document.createElementNS(svgNS, 'defs');
          const grad = document.createElementNS(svgNS, 'linearGradient');
          grad.setAttribute('id', gradId);
          grad.setAttribute('x1', '4');
          grad.setAttribute('y1', '20');
          grad.setAttribute('x2', '18');
          grad.setAttribute('y2', '4');
          grad.setAttribute('gradientUnits', 'userSpaceOnUse');
          const stops = [
            ['0%', '#3B82F6'],
            ['46%', '#34A853'],
            ['78%', '#FBBC05'],
            ['100%', '#EA4335']
          ];
          for (let s = 0; s < stops.length; s++) {
            const st = document.createElementNS(svgNS, 'stop');
            st.setAttribute('offset', stops[s][0]);
            st.setAttribute('stop-color', stops[s][1]);
            grad.appendChild(st);
          }
          defs.appendChild(grad);
          const glyphPath = document.createElementNS(svgNS, 'path');
          glyphPath.setAttribute('data-ag-agy-glyph', '1');
          glyphPath.setAttribute('d', AGY_BRAND_GLYPH_PATH);
          glyphPath.setAttribute('fill', 'currentColor');
          agySvg.appendChild(defs);
          agySvg.appendChild(glyphPath);
          origSysSvg.parentNode.appendChild(agySvg);
        }
      }
      sysBtn.setAttribute('aria-label', getSelfUiStrings().themeTooltips.native);
      if (sysBtn.hasAttribute('title')) sysBtn.removeAttribute('title');

      // 第 2 格：无损保留 React 原生 svg（由 CSS 隐藏），追加「Absolutely！」仿 Claude 放射性星芒标志
      if (!lightBtn.querySelector('svg[data-ag-claude-spark="1"]')) {
        const origSvg = lightBtn.querySelector('svg');
        if (origSvg && origSvg.parentNode) {
          if (lightBtn.__ag_orig_light_aria === undefined) {
            lightBtn.__ag_orig_light_aria = lightBtn.getAttribute('aria-label') || '';
          }
          const sparkSvg = document.createElementNS(svgNS, 'svg');
          sparkSvg.setAttribute('xmlns', svgNS);
          sparkSvg.setAttribute('data-ag-claude-spark', '1');
          sparkSvg.setAttribute('width', '16');
          sparkSvg.setAttribute('height', '16');
          sparkSvg.setAttribute('viewBox', '0 0 24 24');
          sparkSvg.setAttribute('fill', 'none');
          sparkSvg.setAttribute('aria-hidden', 'true');
          const coreCircle = document.createElementNS(svgNS, 'circle');
          coreCircle.setAttribute('cx', '12');
          coreCircle.setAttribute('cy', '12');
          coreCircle.setAttribute('r', '2.3');
          coreCircle.setAttribute('fill', 'currentColor');
          const raysPath = document.createElementNS(svgNS, 'path');
          raysPath.setAttribute('d', CLAUDE_SPARK_RAYS_PATH);
          raysPath.setAttribute('stroke', 'currentColor');
          raysPath.setAttribute('stroke-width', '1.95');
          raysPath.setAttribute('stroke-linecap', 'round');
          sparkSvg.appendChild(coreCircle);
          sparkSvg.appendChild(raysPath);
          origSvg.parentNode.appendChild(sparkSvg);
        }
      }
      lightBtn.setAttribute('aria-label', getSelfUiStrings().themeTooltips.absolutely);
      if (lightBtn.hasAttribute('title')) lightBtn.removeAttribute('title');

      // 第 5 格：统一深色槽位多语无障碍标签与自定义提示气泡（兼容 EN / 目标语实时切换与卸载还原）
      if (darkBtn.__ag_orig_dark_aria === undefined) {
        darkBtn.__ag_orig_dark_aria = darkBtn.getAttribute('aria-label') || '';
      }
      darkBtn.setAttribute('aria-label', getSelfUiStrings().themeTooltips.onyx);
      if (darkBtn.hasAttribute('title')) darkBtn.removeAttribute('title');

      // 统一动态委托事件，杜绝热更新后旧闭包残留与重复绑定
      const bindNativeSlotOnce = (btn, slot) => {
        if (!btn.__ag_delegated_hover_v4 && (slot === 'system' || slot === 'light' || slot === 'dark')) {
          btn.__ag_delegated_hover_v4 = true;
          if (!btn.__ag_delegated_slot_v3 || slot === 'dark') {
            btn.addEventListener('mouseenter', () => {
              window.__ag_handle_native_theme_btn_hover?.(btn, slot, true);
            });
            btn.addEventListener('mouseleave', () => {
              window.__ag_handle_native_theme_btn_hover?.(btn, slot, false);
            });
            btn.addEventListener('focus', () => {
              window.__ag_handle_native_theme_btn_hover?.(btn, slot, true);
            });
            btn.addEventListener('blur', () => {
              window.__ag_handle_native_theme_btn_hover?.(btn, slot, false);
            });
          }
        }
        if (btn.__ag_delegated_slot_v3) return;
        btn.__ag_delegated_slot_v3 = true;
        btn.addEventListener(
          'click',
          (ev) => {
            window.__ag_handle_native_theme_btn_click?.(ev, btn, slot);
          },
          true
        );
      };
      bindNativeSlotOnce(sysBtn, 'system');
      bindNativeSlotOnce(lightBtn, 'light');
      bindNativeSlotOnce(darkBtn, 'dark');

      if (window.__ag_appearance_btn_attr_observer) {
        try {
          window.__ag_appearance_btn_attr_observer.observe(sysBtn, {
            attributes: true,
            attributeFilter: ['data-pressed', 'aria-pressed']
          });
          window.__ag_appearance_btn_attr_observer.observe(lightBtn, {
            attributes: true,
            attributeFilter: ['data-pressed', 'aria-pressed']
          });
          window.__ag_appearance_btn_attr_observer.observe(darkBtn, {
            attributes: true,
            attributeFilter: ['data-pressed', 'aria-pressed']
          });
        } catch (e) {}
      }

      // 第 3 格：在原本书卷的位置新添「MO」按钮（默认激活：莫兰迪色）
      let morandiBtn = group.querySelector('button[data-ag-morandi-btn="1"]');
      if (!morandiBtn) {
        morandiBtn = document.createElement('button');
        morandiBtn.type = 'button';
        morandiBtn.setAttribute('data-ag-morandi-btn', '1');
        morandiBtn.setAttribute('aria-label', getSelfUiStrings().themeTooltips.morandi);
        morandiBtn.setAttribute('aria-pressed', 'false');
        morandiBtn.className = lightBtn.className;

        const moSpan = document.createElement('span');
        moSpan.className = 'shrink-0 flex items-center';
        const moSvg = document.createElementNS(svgNS, 'svg');
        moSvg.setAttribute('xmlns', svgNS);
        moSvg.setAttribute('width', '18');
        moSvg.setAttribute('height', '16');
        moSvg.setAttribute('viewBox', '0 0 22 16');
        moSvg.setAttribute('fill', 'currentColor');
        moSvg.setAttribute('aria-hidden', 'true');
        const pathM = document.createElementNS(svgNS, 'path');
        pathM.setAttribute('d', MO_BADGE_PATH_M);
        const pathO = document.createElementNS(svgNS, 'path');
        pathO.setAttribute('d', MO_BADGE_PATH_O);
        pathO.setAttribute('fill-rule', 'evenodd');
        moSvg.appendChild(pathM);
        moSvg.appendChild(pathO);
        moSpan.appendChild(moSvg);
        morandiBtn.appendChild(moSpan);

        morandiBtn.addEventListener('mouseenter', () => {
          scheduleThemeBtnTooltip(morandiBtn, getSelfUiStrings().themeTooltips.morandi, false);
        });
        morandiBtn.addEventListener('mouseleave', hideThemeBtnTooltip);
        morandiBtn.addEventListener('focus', () => {
          scheduleThemeBtnTooltip(morandiBtn, getSelfUiStrings().themeTooltips.morandi, false);
        });
        morandiBtn.addEventListener('blur', hideThemeBtnTooltip);
        morandiBtn.addEventListener('click', (ev) => {
          window.__ag_handle_custom_theme_btn_click?.(ev, group, PRESETS.MORANDI);
        });

        group.appendChild(morandiBtn);
      }

      // 第 4 格：书卷「暖纸深色」按钮
      let bookBtn = group.querySelector('button[data-ag-warm-night-btn="1"]');
      if (!bookBtn) {
        bookBtn = document.createElement('button');
        bookBtn.type = 'button';
        bookBtn.setAttribute('data-ag-warm-night-btn', '1');
        bookBtn.setAttribute('aria-label', getSelfUiStrings().themeTooltips.warmDark);
        bookBtn.setAttribute('aria-pressed', 'false');
        bookBtn.className = lightBtn.className;

        const spanWrap = document.createElement('span');
        spanWrap.className = 'shrink-0 flex items-center';
        const svgEl = document.createElementNS(svgNS, 'svg');
        svgEl.setAttribute('xmlns', svgNS);
        svgEl.setAttribute('width', '16');
        svgEl.setAttribute('height', '16');
        svgEl.setAttribute('viewBox', '0 -960 960 960');
        svgEl.setAttribute('fill', 'currentColor');
        svgEl.setAttribute('aria-hidden', 'true');
        const pathEl = document.createElementNS(svgNS, 'path');
        pathEl.setAttribute('d', MENU_BOOK_SVG_PATH);
        svgEl.appendChild(pathEl);
        spanWrap.appendChild(svgEl);
        bookBtn.appendChild(spanWrap);

        bookBtn.addEventListener('mouseenter', () => {
          scheduleThemeBtnTooltip(bookBtn, getSelfUiStrings().themeTooltips.warmDark, false);
        });
        bookBtn.addEventListener('mouseleave', hideThemeBtnTooltip);
        bookBtn.addEventListener('focus', () => {
          scheduleThemeBtnTooltip(bookBtn, getSelfUiStrings().themeTooltips.warmDark, false);
        });
        bookBtn.addEventListener('blur', hideThemeBtnTooltip);
        bookBtn.addEventListener('click', (ev) => {
          window.__ag_handle_custom_theme_btn_click?.(ev, group, DARK_PRESETS.CLAUDE_WARM);
        });

        // 物理挂载在末尾（不干扰 React 前 3 个按钮的 nextSibling 链），由 CSS order 排位
        group.appendChild(bookBtn);
      }

      // 第 4 格：宇宙浅色「✦ 白夜星云（Light Nebula）」按钮
      let cosmosBtn = group.querySelector('button[data-ag-cosmos-btn="1"]');
      if (!cosmosBtn) {
        cosmosBtn = document.createElement('button');
        cosmosBtn.type = 'button';
        cosmosBtn.setAttribute('data-ag-cosmos-btn', '1');
        cosmosBtn.setAttribute('aria-label', getSelfUiStrings().themeTooltips.cosmosLight || 'Light Nebula');
        cosmosBtn.setAttribute('aria-pressed', 'false');
        cosmosBtn.className = lightBtn.className;

        const nebSpan = document.createElement('span');
        nebSpan.className = 'shrink-0 flex items-center';
        const nebSvg = document.createElementNS(svgNS, 'svg');
        nebSvg.setAttribute('xmlns', svgNS);
        nebSvg.setAttribute('width', '16');
        nebSvg.setAttribute('height', '16');
        nebSvg.setAttribute('viewBox', '0 0 24 24');
        nebSvg.setAttribute('fill', 'none');
        nebSvg.setAttribute('aria-hidden', 'true');
        const nebStar = document.createElementNS(svgNS, 'path');
        nebStar.setAttribute('d', 'M12 3.2L14.1 9.5L20.4 11.6L14.1 13.7L12 20L9.9 13.7L3.6 11.6L9.9 9.5Z');
        nebStar.setAttribute('stroke', 'currentColor');
        nebStar.setAttribute('stroke-width', '1.65');
        nebStar.setAttribute('stroke-linejoin', 'round');
        const nebOrb = document.createElementNS(svgNS, 'circle');
        nebOrb.setAttribute('cx', '18.2');
        nebOrb.setAttribute('cy', '5.8');
        nebOrb.setAttribute('r', '1.35');
        nebOrb.setAttribute('fill', 'currentColor');
        nebSvg.appendChild(nebStar);
        nebSvg.appendChild(nebOrb);
        nebSpan.appendChild(nebSvg);
        cosmosBtn.appendChild(nebSpan);

        cosmosBtn.addEventListener('mouseenter', () => {
          scheduleThemeBtnTooltip(cosmosBtn, getSelfUiStrings().themeTooltips.cosmosLight || 'Light Nebula', false);
        });
        cosmosBtn.addEventListener('mouseleave', hideThemeBtnTooltip);
        cosmosBtn.addEventListener('focus', () => {
          scheduleThemeBtnTooltip(cosmosBtn, getSelfUiStrings().themeTooltips.cosmosLight || 'Light Nebula', false);
        });
        cosmosBtn.addEventListener('blur', hideThemeBtnTooltip);
        cosmosBtn.addEventListener('click', (ev) => {
          window.__ag_handle_custom_theme_btn_click?.(ev, group, PRESETS.COSMOS);
        });

        group.appendChild(cosmosBtn);
      }

      // 第 7 格：宇宙深色「🪐 深空星渊（Dark Cosmos）」按钮
      let cosmosDarkBtn = group.querySelector('button[data-ag-cosmos-dark-btn="1"]');
      if (!cosmosDarkBtn) {
        cosmosDarkBtn = document.createElement('button');
        cosmosDarkBtn.type = 'button';
        cosmosDarkBtn.setAttribute('data-ag-cosmos-dark-btn', '1');
        cosmosDarkBtn.setAttribute('aria-label', getSelfUiStrings().themeTooltips.cosmosDark || 'Dark Cosmos');
        cosmosDarkBtn.setAttribute('aria-pressed', 'false');
        cosmosDarkBtn.className = lightBtn.className;

        const cosSpan = document.createElement('span');
        cosSpan.className = 'shrink-0 flex items-center';
        const cosSvg = document.createElementNS(svgNS, 'svg');
        cosSvg.setAttribute('xmlns', svgNS);
        cosSvg.setAttribute('width', '16');
        cosSvg.setAttribute('height', '16');
        cosSvg.setAttribute('viewBox', '0 0 24 24');
        cosSvg.setAttribute('fill', 'none');
        cosSvg.setAttribute('aria-hidden', 'true');
        const planetBody = document.createElementNS(svgNS, 'circle');
        planetBody.setAttribute('cx', '12');
        planetBody.setAttribute('cy', '12');
        planetBody.setAttribute('r', '5.2');
        planetBody.setAttribute('stroke', 'currentColor');
        planetBody.setAttribute('stroke-width', '1.75');
        const planetRing = document.createElementNS(svgNS, 'ellipse');
        planetRing.setAttribute('cx', '12');
        planetRing.setAttribute('cy', '12');
        planetRing.setAttribute('rx', '10.2');
        planetRing.setAttribute('ry', '3.3');
        planetRing.setAttribute('transform', 'rotate(-24 12 12)');
        planetRing.setAttribute('stroke', 'currentColor');
        planetRing.setAttribute('stroke-width', '1.5');
        cosSvg.appendChild(planetBody);
        cosSvg.appendChild(planetRing);
        cosSpan.appendChild(cosSvg);
        cosmosDarkBtn.appendChild(cosSpan);

        cosmosDarkBtn.addEventListener('mouseenter', () => {
          scheduleThemeBtnTooltip(cosmosDarkBtn, getSelfUiStrings().themeTooltips.cosmosDark || 'Dark Cosmos', false);
        });
        cosmosDarkBtn.addEventListener('mouseleave', hideThemeBtnTooltip);
        cosmosDarkBtn.addEventListener('focus', () => {
          scheduleThemeBtnTooltip(cosmosDarkBtn, getSelfUiStrings().themeTooltips.cosmosDark || 'Dark Cosmos', false);
        });
        cosmosDarkBtn.addEventListener('blur', hideThemeBtnTooltip);
        cosmosDarkBtn.addEventListener('click', (ev) => {
          window.__ag_handle_custom_theme_btn_click?.(ev, group, 'cosmos-dark');
        });

        group.appendChild(cosmosDarkBtn);
      }

      // 外观卡片独立「跟随系统 / Follow System」开关行（挂载在 .agy-card 末尾，复用预设记忆，不新增 config 字段）
      const themeRow = group.closest ? group.closest('.agy-card > div') : null;
      const card = themeRow ? themeRow.parentElement : null;
      if (card && !card.querySelector('[data-ag-sys-follow-row="1"]')) {
        const uiStr = getSelfUiStrings();
        const curPresetAttr = document.documentElement.getAttribute('data-ag-preset') || PRESETS.NATIVE;
        const curDarkAttr = document.documentElement.getAttribute('data-ag-dark-preset') || DEFAULT_DARK_PRESET;
        const isFollowInit = isThemeBtnPressed(sysBtn);

        const sysFollowRow = document.createElement('div');
        sysFollowRow.setAttribute('data-ag-sys-follow-row', '1');
        sysFollowRow.className =
          themeRow.className || 'py-2 px-3 w-full bg-transparent flex justify-between gap-4 items-center';

        const leftCol = document.createElement('div');
        leftCol.className = 'flex-1 flex flex-col gap-0.5';
        const labelInner = document.createElement('div');
        labelInner.className = 'flex items-center gap-1.5';
        const labelSpan = document.createElement('span');
        labelSpan.setAttribute('data-ag-sys-follow-label', '1');
        labelSpan.textContent = uiStr.followSystemLabel;
        labelInner.appendChild(labelSpan);
        const descSpan = document.createElement('span');
        descSpan.setAttribute('data-ag-sys-follow-desc', '1');
        descSpan.textContent = formatFollowSystemDesc(uiStr, curPresetAttr, curDarkAttr);
        leftCol.appendChild(labelInner);
        leftCol.appendChild(descSpan);

        const rightCol = document.createElement('div');
        rightCol.className = 'shrink-0 flex items-center';
        const swBtn = document.createElement('button');
        swBtn.type = 'button';
        swBtn.setAttribute('role', 'switch');
        swBtn.setAttribute('data-ag-sys-follow-switch', '1');
        swBtn.setAttribute('aria-checked', String(isFollowInit));
        swBtn.setAttribute('aria-label', uiStr.followSystemLabel);
        const thumb = document.createElement('span');
        thumb.className = 'ag-sys-follow-thumb';
        thumb.setAttribute('aria-hidden', 'true');
        swBtn.appendChild(thumb);
        swBtn.addEventListener('mouseenter', () => {
          scheduleThemeBtnTooltip(swBtn, getSelfUiStrings().followSystemTooltip, false);
        });
        swBtn.addEventListener('mouseleave', hideThemeBtnTooltip);
        swBtn.addEventListener('focus', () => {
          scheduleThemeBtnTooltip(swBtn, getSelfUiStrings().followSystemTooltip, false);
        });
        swBtn.addEventListener('blur', hideThemeBtnTooltip);
        swBtn.addEventListener('click', (ev) => {
          window.__ag_handle_sys_follow_toggle?.(ev, group);
        });
        rightCol.appendChild(swBtn);

        sysFollowRow.appendChild(leftCol);
        sysFollowRow.appendChild(rightCol);
        const existingLangRow = card.querySelector('[data-ag-lang-row="1"]');
        if (existingLangRow && existingLangRow.parentElement === card) {
          card.insertBefore(sysFollowRow, existingLangRow);
        } else {
          card.appendChild(sysFollowRow);
        }
      }

      // 外观卡片独立「界面语言 / Language」二元切换行（严格限定挂载在 .agy-card 内，零侵入 React 子节点顺序；预留 installedLocale 映射）
      if (HAS_LOCALE_PACK) {
        if (card && !card.querySelector('[data-ag-lang-row="1"]')) {
          const localeInfo = LOCALE_META[INSTALLED_LOCALE] || LOCALE_META['zh-CN'];
          const langRow = document.createElement('div');
          langRow.setAttribute('data-ag-lang-row', '1');
          langRow.className =
            themeRow.className || 'py-2 px-3 w-full bg-transparent flex justify-between gap-4 items-center';

          const leftCol = document.createElement('div');
          leftCol.className = 'flex-1 flex flex-col gap-0.5';
          const labelInner = document.createElement('div');
          labelInner.className = 'flex items-center gap-1.5';
          const labelSpan = document.createElement('span');
          labelSpan.setAttribute('data-ag-lang-row-label', '1');
          labelSpan.textContent = getSelfUiStrings().rowLabel;
          labelInner.appendChild(labelSpan);
          leftCol.appendChild(labelInner);

          const rightCol = document.createElement('div');
          rightCol.className = 'shrink-0';
          const langGroup = document.createElement('div');
          langGroup.setAttribute('data-orientation', 'horizontal');
          langGroup.setAttribute('aria-orientation', 'horizontal');
          langGroup.setAttribute('role', 'group');
          langGroup.setAttribute('data-slot', 'toggle-group');
          langGroup.setAttribute('data-ag-theme-toggle-group', '0');
          langGroup.setAttribute('data-ag-lang-toggle-group', '1');
          langGroup.setAttribute('data-ag-active-lang', isUiEnglish() ? 'en' : 'target');
          langGroup.className = group.className;

          const mkLangBtn = (slotVal, labelText, getTipFn) => {
            const b = document.createElement('button');
            b.type = 'button';
            b.setAttribute('data-ag-lang-btn', slotVal);
            b.setAttribute('aria-label', getTipFn());
            b.setAttribute('aria-pressed', String((isUiEnglish() ? 'en' : 'target') === slotVal));
            b.className = lightBtn.className;
            b.textContent = labelText;
            b.addEventListener('mouseenter', () => {
              scheduleThemeBtnTooltip(b, getTipFn(), false);
            });
            b.addEventListener('mouseleave', hideThemeBtnTooltip);
            b.addEventListener('focus', () => {
              scheduleThemeBtnTooltip(b, getTipFn(), false);
            });
            b.addEventListener('blur', hideThemeBtnTooltip);
            b.addEventListener('click', (ev) => {
              ev.preventDefault();
              ev.stopPropagation();
              window.__ag_set_ui_lang_fn?.(slotVal, true);
            });
            return b;
          };

          langGroup.appendChild(mkLangBtn('en', 'EN', () => getSelfUiStrings().enTooltip));
          langGroup.appendChild(mkLangBtn('target', localeInfo.btnLabel, () => localeInfo.tooltip));
          rightCol.appendChild(langGroup);
          langRow.appendChild(leftCol);
          langRow.appendChild(rightCol);
          card.appendChild(langRow);
        }
      }

      if (card && !card.querySelector('[data-ag-font-section="1"]')) {
        const fsStr = getFontUiStrings();
        const curPrefs = window.__ag_v10_font_prefs || readV10FontPrefs();
        const rowCls = themeRow.className || 'py-2 px-3 w-full bg-transparent flex justify-between gap-4 items-center';
        const anchorBeforeQuota = card.querySelector('[data-ag-quota-style-row="1"]') || null;
        const appendFontRow = (node) => {
          if (anchorBeforeQuota && anchorBeforeQuota.parentElement === card && typeof card.insertBefore === 'function') {
            card.insertBefore(node, anchorBeforeQuota);
          } else {
            card.appendChild(node);
          }
        };

        // Header + Reset row
        const hdrRow = document.createElement('div');
        hdrRow.setAttribute('data-ag-font-section', '1');
        hdrRow.setAttribute('data-ag-font-ui', '1');
        hdrRow.className = rowCls + ' ag-font-section-header';
        const hLeft = document.createElement('div');
        hLeft.className = 'flex-1 flex flex-col gap-0.5';
        const hTitle = document.createElement('span');
        hTitle.className = 'ag-font-section-title';
        hTitle.setAttribute('data-ag-font-section-title', '1');
        hTitle.textContent = fsStr.sectionTitle;
        const hSub = document.createElement('span');
        hSub.className = 'ag-font-section-sub';
        hSub.setAttribute('data-ag-font-section-sub', '1');
        hSub.textContent = fsStr.sectionSub;
        hLeft.appendChild(hTitle);
        hLeft.appendChild(hSub);
        const hRight = document.createElement('div');
        hRight.className = 'shrink-0 flex items-center';
        const resetBtn = document.createElement('button');
        resetBtn.type = 'button';
        resetBtn.className = 'ag-font-reset-btn';
        resetBtn.setAttribute('data-ag-font-reset-btn', '1');
        resetBtn.textContent = fsStr.resetLabel;
        resetBtn.addEventListener('click', (ev) => {
          ev.preventDefault();
          ev.stopPropagation();
          resetV10FontPrefs(true);
        });
        hRight.appendChild(resetBtn);
        hdrRow.appendChild(hLeft);
        hdrRow.appendChild(hRight);
        appendFontRow(hdrRow);

        const slotDefs = [
          { slot: 'ui', label: fsStr.uiLabel },
          { slot: 'chat', label: fsStr.chatLabel },
          { slot: 'input', label: fsStr.inputLabel },
          { slot: 'code', label: fsStr.codeLabel }
        ];
        for (let i = 0; i < slotDefs.length; i++) {
          const def = slotDefs[i];
          const fRow = document.createElement('div');
          fRow.setAttribute('data-ag-font-slot-row', def.slot);
          fRow.setAttribute('data-ag-font-ui', '1');
          fRow.className = rowCls;
          const fLeft = document.createElement('div');
          fLeft.className = 'flex-1 flex flex-col gap-0.5';
          const fLbl = document.createElement('span');
          fLbl.className = 'ag-font-row-label';
          fLbl.setAttribute('data-ag-font-slot-label', def.slot);
          fLbl.textContent = def.label;
          fLeft.appendChild(fLbl);
          const fRight = document.createElement('div');
          fRight.className = 'shrink-0';
          const sel = document.createElement('select');
          sel.className = 'ag-font-select';
          sel.setAttribute('data-ag-font-select', def.slot);
          sel.setAttribute('aria-label', def.label);
          populateFontSelectOptions(sel, def.slot, curPrefs[def.slot] || 'default', isUiEnglish(), fsStr.customOptGroup);
          sel.addEventListener('change', () => {
            setV10FontPrefs({ [def.slot]: sel.value }, true);
          });
          fRight.appendChild(sel);
          fRow.appendChild(fLeft);
          fRow.appendChild(fRight);
          appendFontRow(fRow);
        }

        // Chat font-size row
        const sRow = document.createElement('div');
        sRow.setAttribute('data-ag-font-size-row', '1');
        sRow.setAttribute('data-ag-font-ui', '1');
        sRow.className = rowCls;
        const sLeft = document.createElement('div');
        sLeft.className = 'flex-1 flex flex-col gap-0.5';
        const sLbl = document.createElement('span');
        sLbl.className = 'ag-font-row-label';
        sLbl.setAttribute('data-ag-font-size-label', '1');
        sLbl.textContent = fsStr.sizeLabel;
        sLeft.appendChild(sLbl);
        const sRight = document.createElement('div');
        sRight.className = 'shrink-0';
        const sGroup = document.createElement('div');
        sGroup.className = 'ag-font-size-group';
        sGroup.setAttribute('role', 'group');
        const sizeOpts = [
          { val: 'default', text: fsStr.sizeDefault },
          { val: '14px', text: '14' },
          { val: '15px', text: '15' },
          { val: '16px', text: '16' },
          { val: '17px', text: '17' },
          { val: '18px', text: '18' }
        ];
        for (let i = 0; i < sizeOpts.length; i++) {
          const so = sizeOpts[i];
          const b = document.createElement('button');
          b.type = 'button';
          b.className = 'ag-font-size-btn';
          b.setAttribute('data-ag-font-size-val', so.val);
          b.textContent = so.text;
          b.addEventListener('click', (ev) => {
            ev.preventDefault();
            ev.stopPropagation();
            setV10FontPrefs({ chatSize: so.val }, true);
          });
          sGroup.appendChild(b);
        }
        sRight.appendChild(sGroup);
        sRow.appendChild(sLeft);
        sRow.appendChild(sRight);
        appendFontRow(sRow);

        // v1.5 Smart Enhancements Section (#5 Rehydrate + #12 Next-Prompt)
        const enhStr = getEnhanceUiStrings();
        const enhHdr = document.createElement('div');
        enhHdr.setAttribute('data-ag-enhance-section', '1');
        enhHdr.setAttribute('data-ag-enhance-ui', '1');
        enhHdr.className = rowCls + ' ag-font-section-header';
        const ehLeft = document.createElement('div');
        ehLeft.className = 'flex-1 flex flex-col gap-0.5';
        const ehTitle = document.createElement('span');
        ehTitle.className = 'ag-font-section-title';
        ehTitle.setAttribute('data-ag-enhance-section-title', '1');
        ehTitle.textContent = enhStr.sectionTitle;
        const ehSub = document.createElement('span');
        ehSub.className = 'ag-font-section-sub';
        ehSub.setAttribute('data-ag-enhance-section-sub', '1');
        ehSub.textContent = enhStr.sectionSub;
        ehLeft.appendChild(ehTitle);
        ehLeft.appendChild(ehSub);
        enhHdr.appendChild(ehLeft);
        appendFontRow(enhHdr);

        // 置顶放置「汉化增强补丁更新」行（可通过 patch_user/config.json modules.patchUpdateCheck=false 完全隐藏）
        if (MODULES.patchUpdateCheck !== false) {
        const uRow = document.createElement('div');
        uRow.setAttribute('data-ag-patch-update-row', '1');
        uRow.setAttribute('data-ag-enhance-ui', '1');
        uRow.setAttribute('data-ag-no-i18n', '1');
        uRow.className = rowCls;
        const uLeft = document.createElement('div');
        uLeft.className = 'flex-1 flex flex-col gap-0.5';
        const uTitleLine = document.createElement('div');
        uTitleLine.className = 'flex items-center gap-1.5 flex-wrap';
        const uLbl = document.createElement('span');
        uLbl.className = 'ag-font-row-label';
        uLbl.setAttribute('data-ag-patch-update-label', '1');
        const uPill = document.createElement('span');
        uPill.className = 'ag-upd-inline-pill';
        uPill.setAttribute('data-ag-patch-update-pill', '1');
        uPill.style.display = 'none';
        uTitleLine.appendChild(uLbl);
        uTitleLine.appendChild(uPill);
        const uSub = document.createElement('span');
        uSub.className = 'ag-font-section-sub';
        uSub.setAttribute('data-ag-patch-update-sub', '1');
        uLeft.appendChild(uTitleLine);
        uLeft.appendChild(uSub);
        const uRight = document.createElement('div');
        uRight.className = 'shrink-0 flex items-center gap-1.5';
        const uSkipBtn = document.createElement('button');
        uSkipBtn.type = 'button';
        uSkipBtn.className = 'ag-font-reset-btn';
        uSkipBtn.setAttribute('data-ag-patch-update-skip', '1');
        uSkipBtn.style.display = 'none';
        uSkipBtn.textContent = enhStr.updateSkipBtn;
        uSkipBtn.addEventListener('click', (ev) => {
          ev.preventDefault();
          ev.stopPropagation();
          const info = window.__ag_v10_last_patch_update;
          const ver = String(info?.latestVersion || info?.latestTag || '').trim();
          if (ver && typeof window.__agSetPatchUpdatePrefs === 'function') {
            window.__agSetPatchUpdatePrefs({ ignoredVersion: ver }, true);
          }
        });
        const uCheckBtn = document.createElement('button');
        uCheckBtn.type = 'button';
        uCheckBtn.className = 'ag-font-reset-btn';
        uCheckBtn.setAttribute('data-ag-patch-update-btn', '1');
        uCheckBtn.textContent = enhStr.updateCheckBtn;
        uCheckBtn.addEventListener('click', (ev) => {
          ev.preventDefault();
          ev.stopPropagation();
          const prefs = typeof window.__agReadPatchUpdatePrefs === 'function' ? window.__agReadPatchUpdatePrefs() : { ignoredVersion: '' };
          const info = window.__ag_v10_last_patch_update;
          const ignored = Boolean(info && prefs.ignoredVersion && (prefs.ignoredVersion === info.latestVersion || prefs.ignoredVersion === info.latestTag));
          const hasReady = Boolean(info && info.ok && info.hasUpdate && !ignored);
          v10DispatchCustomEvent('__ag_v10_open_patch_update_modal', JSON.stringify({ manual: !hasReady }));
        });
        uRight.appendChild(uSkipBtn);
        uRight.appendChild(uCheckBtn);
        const uGroup = document.createElement('div');
        uGroup.className = 'ag-font-size-group';
        uGroup.setAttribute('role', 'group');
        for (const opt of [
          { val: 'on', bool: true, text: enhStr.onText },
          { val: 'off', bool: false, text: enhStr.offText }
        ]) {
          const b = document.createElement('button');
          b.type = 'button';
          b.className = 'ag-font-size-btn';
          b.setAttribute('data-ag-patch-update-val', opt.val);
          b.textContent = opt.text;
          b.addEventListener('click', (ev) => {
            ev.preventDefault();
            ev.stopPropagation();
            if (typeof window.__agSetPatchUpdatePrefs === 'function') {
              window.__agSetPatchUpdatePrefs({ autoCheck: opt.bool }, true);
            }
          });
          uGroup.appendChild(b);
        }
        uRight.appendChild(uGroup);
        uRow.appendChild(uLeft);
        uRow.appendChild(uRight);
        appendFontRow(uRow);
        }

        const rehRow = document.createElement('div');
        rehRow.setAttribute('data-ag-rehydrate-row', '1');
        rehRow.setAttribute('data-ag-enhance-ui', '1');
        rehRow.className = rowCls;
        const rehLeft = document.createElement('div');
        rehLeft.className = 'flex-1 flex flex-col gap-0.5';
        const rehLbl = document.createElement('span');
        rehLbl.className = 'ag-font-row-label';
        rehLbl.setAttribute('data-ag-rehydrate-label', '1');
        rehLbl.textContent = enhStr.rehydrateLabel;
        const rehSub = document.createElement('span');
        rehSub.className = 'ag-font-section-sub';
        rehSub.setAttribute('data-ag-rehydrate-sub', '1');
        rehSub.textContent = enhStr.rehydrateSub;
        rehLeft.appendChild(rehLbl);
        rehLeft.appendChild(rehSub);
        const rehRight = document.createElement('div');
        rehRight.className = 'shrink-0';
        const rehGroup = document.createElement('div');
        rehGroup.className = 'ag-font-size-group';
        rehGroup.setAttribute('role', 'group');
        for (const opt of [
          { val: 'on', bool: true, text: enhStr.onText },
          { val: 'off', bool: false, text: enhStr.offText }
        ]) {
          const b = document.createElement('button');
          b.type = 'button';
          b.className = 'ag-font-size-btn';
          b.setAttribute('data-ag-rehydrate-val', opt.val);
          b.textContent = opt.text;
          b.addEventListener('click', (ev) => {
            ev.preventDefault();
            ev.stopPropagation();
            boot.rehydrateEnabled = opt.bool;
            syncAppearanceFontRows();
            if (typeof window.__agToggleRehydrate === 'function') {
              void window.__agToggleRehydrate(opt.bool).then((res) => {
                if (res && typeof res.enabled === 'boolean') {
                  boot.rehydrateEnabled = res.enabled;
                  syncAppearanceFontRows();
                }
              });
            }
          });
          rehGroup.appendChild(b);
        }
        rehRight.appendChild(rehGroup);
        rehRow.appendChild(rehLeft);
        rehRow.appendChild(rehRight);
        appendFontRow(rehRow);

        const npRow = document.createElement('div');
        npRow.setAttribute('data-ag-next-prompt-row', '1');
        npRow.setAttribute('data-ag-enhance-ui', '1');
        npRow.className = rowCls;
        const npLeft = document.createElement('div');
        npLeft.className = 'flex-1 flex flex-col gap-0.5';
        const npLbl = document.createElement('span');
        npLbl.className = 'ag-font-row-label';
        npLbl.setAttribute('data-ag-np-label', '1');
        npLbl.textContent = enhStr.npLabel;
        const npSub = document.createElement('span');
        npSub.className = 'ag-font-section-sub';
        npSub.setAttribute('data-ag-np-sub', '1');
        npSub.textContent = enhStr.npSub;
        npLeft.appendChild(npLbl);
        npLeft.appendChild(npSub);
        const npRight = document.createElement('div');
        npRight.className = 'shrink-0';
        const npGroup = document.createElement('div');
        npGroup.className = 'ag-font-size-group';
        npGroup.setAttribute('role', 'group');
        for (const opt of [
          { val: 'on', bool: true, text: enhStr.onText },
          { val: 'off', bool: false, text: enhStr.offText }
        ]) {
          const b = document.createElement('button');
          b.type = 'button';
          b.className = 'ag-font-size-btn';
          b.setAttribute('data-ag-np-val', opt.val);
          b.textContent = opt.text;
          b.addEventListener('click', (ev) => {
            ev.preventDefault();
            ev.stopPropagation();
            if (typeof window.__ag_set_next_prompt_enabled === 'function') {
              window.__ag_set_next_prompt_enabled(opt.bool, true);
            } else if (typeof window.__agSetNextPromptPref === 'function') {
              window.__agSetNextPromptPref(opt.val);
            }
            syncAppearanceFontRows();
          });
          npGroup.appendChild(b);
        }
        npRight.appendChild(npGroup);
        npRow.appendChild(npLeft);
        npRow.appendChild(npRight);
        appendFontRow(npRow);

        // v1.6 Native Addon Switches (Mascot + Ambient Effects + Effort Slider + Inline Diff + Omni Preview)
        const addonDefs = [
          { key: 'mascot', isMascot: true },
          { key: 'nekoAssistant', isNeko: true },
          { key: 'contextRingEnhance' },
          { key: 'ambient', isAmbient: true },
          { key: 'splashEnabled', isSplash: true },
          { key: 'effortSlider' },
          { key: 'inlineDiff' },
          { key: 'omniViewer' }
        ];
        for (let ai = 0; ai < addonDefs.length; ai++) {
          const ad = addonDefs[ai];
          const aRow = document.createElement('div');
          aRow.setAttribute('data-ag-addon-row', ad.key);
          aRow.setAttribute('data-ag-enhance-ui', '1');
          aRow.setAttribute('data-ag-no-i18n', '1');
          aRow.className = rowCls;
          const aLeft = document.createElement('div');
          aLeft.className = 'flex-1 flex flex-col gap-0.5';
          const aLbl = document.createElement('span');
          aLbl.className = 'ag-font-row-label';
          aLbl.setAttribute('data-ag-addon-label', '1');
          const aSub = document.createElement('span');
          aSub.className = 'ag-font-section-sub';
          aSub.setAttribute('data-ag-addon-sub', '1');
          aLeft.appendChild(aLbl);
          aLeft.appendChild(aSub);
          const aRight = document.createElement('div');
          aRight.className = 'shrink-0 flex items-center gap-1.5';
          if (ad.isMascot) {
            const cBtn = document.createElement('button');
            cBtn.type = 'button';
            cBtn.className = 'ag-font-reset-btn';
            cBtn.setAttribute('data-ag-mascot-custom-btn', '1');
            cBtn.textContent = enhStr.mascotCustomize;
            cBtn.addEventListener('click', (ev) => {
              ev.preventDefault();
              ev.stopPropagation();
              v10DispatchCustomEvent('__ag_v10_open_mascot_modal');
            });
            aRight.appendChild(cBtn);
          } else if (ad.isNeko) {
            const nBtn = document.createElement('button');
            nBtn.type = 'button';
            nBtn.className = 'ag-font-reset-btn';
            nBtn.setAttribute('data-ag-neko-settings-btn', '1');
            nBtn.textContent = enhStr.nekoSettingsBtn;
            nBtn.addEventListener('click', (ev) => {
              ev.preventDefault();
              ev.stopPropagation();
              v10DispatchCustomEvent('__ag_v10_open_neko_settings');
            });
            aRight.appendChild(nBtn);
          } else if (ad.isAmbient) {
            const aSel = document.createElement('select');
            aSel.className = 'ag-font-select';
            aSel.style.width = 'auto';
            aSel.style.minWidth = '118px';
            aSel.setAttribute('data-ag-ambient-select', '1');
            for (const ao of enhStr.ambientOptions) {
              const oEl = document.createElement('option');
              oEl.value = ao.val;
              oEl.textContent = ao.text;
              aSel.appendChild(oEl);
            }
            aSel.addEventListener('change', (ev) => {
              ev.stopPropagation();
              const chosen = String(aSel.value || 'snow').trim().toLowerCase();
              if (typeof window.__agSetAddonPrefs === 'function') {
                window.__agSetAddonPrefs({ ambient: chosen, ambientLastOn: chosen }, true);
              }
            });
            aRight.appendChild(aSel);
          } else if (ad.isSplash) {
            const repBtn = document.createElement('button');
            repBtn.type = 'button';
            repBtn.className = 'ag-font-reset-btn';
            repBtn.setAttribute('data-ag-splash-replay-btn', '1');
            repBtn.textContent = enhStr.splashReplayBtn;
            repBtn.addEventListener('click', (ev) => {
              ev.preventDefault();
              ev.stopPropagation();
              v10DispatchCustomEvent('__ag_v10_replay_cosmos_splash');
            });
            aRight.appendChild(repBtn);
            const sndBtn = document.createElement('button');
            sndBtn.type = 'button';
            sndBtn.className = 'ag-font-reset-btn';
            sndBtn.setAttribute('data-ag-splash-sound-btn', '1');
            sndBtn.textContent = enhStr.splashSoundOn;
            sndBtn.addEventListener('click', (ev) => {
              ev.preventDefault();
              ev.stopPropagation();
              if (typeof window.__agReadAddonPrefs === 'function' && typeof window.__agSetAddonPrefs === 'function') {
                const cur = window.__agReadAddonPrefs();
                window.__agSetAddonPrefs({ splashSound: cur.splashSound === false }, true);
              }
            });
            aRight.appendChild(sndBtn);
          }
          const aGroup = document.createElement('div');
          aGroup.className = 'ag-font-size-group';
          aGroup.setAttribute('role', 'group');
          for (const opt of [
            { val: 'on', bool: true, text: enhStr.onText },
            { val: 'off', bool: false, text: enhStr.offText }
          ]) {
            const b = document.createElement('button');
            b.type = 'button';
            b.className = 'ag-font-size-btn';
            b.setAttribute('data-ag-addon-val', opt.val);
            b.textContent = opt.text;
            b.addEventListener('click', (ev) => {
              ev.preventDefault();
              ev.stopPropagation();
              if (typeof window.__agSetAddonPrefs === 'function') {
                if (ad.isMascot) {
                  const cur = window.__agReadAddonPrefs();
                  if (opt.bool) {
                    const restore = cur.mascotLastOn && cur.mascotLastOn !== 'off' ? cur.mascotLastOn : 'crab';
                    window.__agSetAddonPrefs({ mascot: restore }, true);
                  } else {
                    window.__agSetAddonPrefs({ mascot: 'off', mascotLastOn: cur.mascot !== 'off' ? cur.mascot : (cur.mascotLastOn || 'crab') }, true);
                  }
                } else if (ad.isAmbient) {
                  const cur = window.__agReadAddonPrefs();
                  if (opt.bool) {
                    const restore = cur.ambientLastOn && cur.ambientLastOn !== 'off' ? cur.ambientLastOn : 'snow';
                    window.__agSetAddonPrefs({ ambient: restore }, true);
                  } else {
                    window.__agSetAddonPrefs({ ambient: 'off', ambientLastOn: cur.ambient !== 'off' ? cur.ambient : (cur.ambientLastOn || 'snow') }, true);
                  }
                } else {
                  window.__agSetAddonPrefs({ [ad.key]: opt.bool }, true);
                }
              }
            });
            aGroup.appendChild(b);
          }
          aRight.appendChild(aGroup);
          aRow.appendChild(aLeft);
          aRow.appendChild(aRight);
          appendFontRow(aRow);

          if (ad.isMascot || ad.isAmbient) {
            const subKey = ad.isMascot ? 'mascotDrag' : 'ambientScope';
            const subOpts = ad.isMascot ? enhStr.mascotDragOptions : enhStr.ambientScopeOptions;
            const sRow2 = document.createElement('div');
            sRow2.setAttribute('data-ag-addon-subrow', subKey);
            sRow2.setAttribute('data-ag-enhance-ui', '1');
            sRow2.setAttribute('data-ag-no-i18n', '1');
            sRow2.className = rowCls;
            sRow2.style.paddingLeft = '14px';
            const sLeft2 = document.createElement('div');
            sLeft2.className = 'flex-1 flex flex-col gap-0.5';
            const sLbl2 = document.createElement('span');
            sLbl2.className = 'ag-font-row-label';
            sLbl2.setAttribute('data-ag-addon-subrow-label', '1');
            const sSub2 = document.createElement('span');
            sSub2.className = 'ag-font-section-sub';
            sSub2.setAttribute('data-ag-addon-subrow-sub', '1');
            sLeft2.appendChild(sLbl2);
            sLeft2.appendChild(sSub2);
            const sRight2 = document.createElement('div');
            sRight2.className = 'shrink-0 flex items-center';
            const tabGrp = document.createElement('div');
            tabGrp.className = 'ag-font-size-group';
            tabGrp.setAttribute('role', 'tablist');
            for (const o of subOpts) {
              const tb = document.createElement('button');
              tb.type = 'button';
              tb.className = 'ag-font-size-btn';
              tb.setAttribute('role', 'tab');
              tb.setAttribute('data-ag-subrow-val', o.val);
              tb.textContent = o.text;
              tb.addEventListener('click', (ev) => {
                ev.preventDefault();
                ev.stopPropagation();
                if (typeof window.__agSetAddonPrefs === 'function') {
                  window.__agSetAddonPrefs({ [subKey]: o.val }, true);
                }
              });
              tabGrp.appendChild(tb);
            }
            sRight2.appendChild(tabGrp);
            sRow2.appendChild(sLeft2);
            sRow2.appendChild(sRight2);
            appendFontRow(sRow2);

            if (ad.isAmbient) {
              const cmRow = document.createElement('div');
              cmRow.setAttribute('data-ag-addon-subrow', 'cosmosMotion');
              cmRow.setAttribute('data-ag-enhance-ui', '1');
              cmRow.setAttribute('data-ag-no-i18n', '1');
              cmRow.className = rowCls;
              cmRow.style.paddingLeft = '14px';
              const cmLeft = document.createElement('div');
              cmLeft.className = 'flex-1 flex flex-col gap-0.5';
              const cmLbl = document.createElement('span');
              cmLbl.className = 'ag-font-row-label';
              cmLbl.setAttribute('data-ag-addon-subrow-label', '1');
              const cmSub = document.createElement('span');
              cmSub.className = 'ag-font-section-sub';
              cmSub.setAttribute('data-ag-addon-subrow-sub', '1');
              cmLeft.appendChild(cmLbl);
              cmLeft.appendChild(cmSub);
              const cmRight = document.createElement('div');
              cmRight.className = 'shrink-0 flex items-center gap-1.5';
              const rainBtn = document.createElement('button');
              rainBtn.type = 'button';
              rainBtn.className = 'ag-font-reset-btn';
              rainBtn.setAttribute('data-ag-cosmos-rain-btn', '1');
              rainBtn.textContent = enhStr.cosmosRainOn;
              rainBtn.addEventListener('click', (ev) => {
                ev.preventDefault();
                ev.stopPropagation();
                if (typeof window.__agReadAddonPrefs === 'function' && typeof window.__agSetAddonPrefs === 'function') {
                  const cur = window.__agReadAddonPrefs();
                  window.__agSetAddonPrefs({ cosmosCodeRain: cur.cosmosCodeRain === false }, true);
                }
              });
              cmRight.appendChild(rainBtn);
              const cmTabGrp = document.createElement('div');
              cmTabGrp.className = 'ag-font-size-group';
              cmTabGrp.setAttribute('role', 'tablist');
              for (const o of enhStr.cosmosMotionOptions) {
                const tb = document.createElement('button');
                tb.type = 'button';
                tb.className = 'ag-font-size-btn';
                tb.setAttribute('role', 'tab');
                tb.setAttribute('data-ag-subrow-val', o.val);
                tb.textContent = o.text;
                tb.addEventListener('click', (ev) => {
                  ev.preventDefault();
                  ev.stopPropagation();
                  if (typeof window.__agSetAddonPrefs === 'function') {
                    window.__agSetAddonPrefs({ cosmosMotion: o.val }, true);
                  }
                });
                cmTabGrp.appendChild(tb);
              }
              cmRight.appendChild(cmTabGrp);
              cmRow.appendChild(cmLeft);
              cmRow.appendChild(cmRight);
              appendFontRow(cmRow);
            }
          }
        }

        syncAppearanceFontRows();
      }
      return true;
    }

    function ensureAppearanceWarmNightToggle(root, forceRemount = false) {
      if (!document.body) return;
      const scope = root && root.nodeType === 1 ? root : document;
      const selector = forceRemount
        ? '[data-slot="toggle-group"]:not([data-ag-theme-toggle-group="0"])'
        : '[data-slot="toggle-group"]:not([data-ag-theme-toggle-group])';
      let mountedAny = false;
      if (scope.matches && scope.matches(selector)) {
        if (mountWarmNightBtnOnGroup(scope)) mountedAny = true;
      }
      if (scope.querySelectorAll) {
        const groups = scope.querySelectorAll(selector);
        for (let i = 0; i < groups.length; i++) {
          if (mountWarmNightBtnOnGroup(groups[i])) mountedAny = true;
        }
      }
      if (mountedAny) {
        syncAppearanceWarmNightToggle();
      }
    }

    window.__ag_set_dark_preset_fn = setRuntimeDarkPreset;
    window.__ag_set_light_preset_fn = setRuntimeLightPreset;
    window.__ag_sync_warm_night_btn_fn = syncAppearanceWarmNightToggle;
    window.__ag_ensure_warm_night_btn_fn = ensureAppearanceWarmNightToggle;

    if (window.__ag_appearance_btn_attr_observer) {
      try {
        window.__ag_appearance_btn_attr_observer.disconnect();
      } catch (e) {}
    }
    if (window.__ag_appearance_scan_raf) {
      try {
        cancelAnimationFrame(window.__ag_appearance_scan_raf);
      } catch (e) {}
      window.__ag_appearance_scan_raf = null;
    }
    if (window.__ag_appearance_scan_timer) {
      try {
        clearTimeout(window.__ag_appearance_scan_timer);
      } catch (e) {}
      window.__ag_appearance_scan_timer = null;
    }
    if (typeof MutationObserver !== 'undefined') {
      window.__ag_appearance_btn_attr_observer = new MutationObserver(() => {
        syncAppearanceWarmNightToggle();
      });
      if (window.__ag_appearance_toggle_observer) {
        try {
          window.__ag_appearance_toggle_observer.disconnect();
        } catch (e) {}
      }
      const APPEARANCE_SKIP_SELECTOR =
        '[data-markdown-root], [data-testid="user-message-content"], .agy-user-bubble, .prose, .markdown, pre, code, .monaco-editor, .xterm, #ag-live-metrics-pill, .ag-live-metrics-pill, [data-ag-metrics-pill], [data-testid="conversation-list-sidebar"], [data-testid="conversation-row-sidebar"], [data-testid="conversation-row-history"], [data-testid^="sidebar-agent-row-"]';
      const scheduleAppearanceGroupScan = () => {
        if (document.hidden || typeof requestAnimationFrame !== 'function') {
          if (!window.__ag_appearance_scan_timer) {
            window.__ag_appearance_scan_timer = setTimeout(() => {
              window.__ag_appearance_scan_timer = null;
              ensureAppearanceWarmNightToggle(document);
            }, 0);
          }
        } else if (!window.__ag_appearance_scan_raf) {
          window.__ag_appearance_scan_raf = requestAnimationFrame(() => {
            window.__ag_appearance_scan_raf = null;
            ensureAppearanceWarmNightToggle(document);
          });
        }
      };
      window.__ag_appearance_toggle_observer = new MutationObserver((mutations) => {
        for (let i = 0; i < mutations.length; i++) {
          const m = mutations[i];
          if (m.type !== 'childList' || m.addedNodes.length === 0) continue;
          const targetEl = m.target && m.target.nodeType === 1 ? m.target : null;
          if (targetEl && targetEl.closest && targetEl.closest(APPEARANCE_SKIP_SELECTOR)) continue;
          for (let j = 0; j < m.addedNodes.length; j++) {
            const n = m.addedNodes[j];
            if (!n || n.nodeType !== 1) continue;
            if (n.matches && n.matches(APPEARANCE_SKIP_SELECTOR)) continue;
            scheduleAppearanceGroupScan();
            return;
          }
        }
      });
      if (document.body) {
        window.__ag_appearance_toggle_observer.observe(document.body, { childList: true, subtree: true });
      }
    }

    ensureAppearanceWarmNightToggle(document, true);
    syncAppearanceWarmNightToggle();
  }

  // ============================================================================
  // 3.5 模型名称同行实时指标胶囊 (Scheme C: TPS · TTFT · Ctx/256k · Out + Hover 详情卡)
  // 支持多窗格/多分屏与 /btw 独立挂载、动态宽度折行及标题外挂告警一键复制桥接。
  // ============================================================================
  const MIDDLE_ENTER_BOTTOM_PX = 165;
  const MIDDLE_EXIT_BOTTOM_PX = 180;
  const CASCADE_UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  const AUX_CONVO_TAB_RE =
    /^(?:side_question|subagent_convo)__([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i;
  function extractAuxConvoTabUuid(raw) {
    const m = String(raw || '').trim().match(AUX_CONVO_TAB_RE);
    return m ? m[1].toLowerCase() : '';
  }
  function isWeakMapInstance(v) {
    return (
      v instanceof WeakMap ||
      !!(
        v &&
        typeof v.get === 'function' &&
        typeof v.set === 'function' &&
        typeof v.delete === 'function' &&
        typeof v.has === 'function'
      )
    );
  }
  if (!isWeakMapInstance(window.__ag_pill_tooltip_map)) {
    window.__ag_pill_tooltip_map = new WeakMap();
  }
  const pillTooltipMap = window.__ag_pill_tooltip_map;
  const rowStateMap = new WeakMap();
  const activeMetricsObservers = new Set();
  const activeMetricsRafs = new Set();
  const metricsRouteTimers = new Set();
  const pendingPillLayoutBoxes = new Set();
  let pillLayoutRafId = 0;
  let routeCheckRafId = 0;

  function scheduleTrackedHandle(trackSet, schedulerFn, callback) {
    let settled = false;
    let handle = 0;
    handle = schedulerFn(() => {
      settled = true;
      if (handle) trackSet.delete(handle);
      callback();
    });
    if (!settled && handle) trackSet.add(handle);
    return settled ? 0 : handle;
  }

  function scheduleDeferredPillLayout(box) {
    if (!box || IS_SWARM_PLUGIN_FRAME || !MODULES.metrics) return;
    pendingPillLayoutBoxes.add(box);
    if (pillLayoutRafId) return;
    pillLayoutRafId = scheduleTrackedHandle(activeMetricsRafs, requestAnimationFrame, () => {
      pillLayoutRafId = 0;
      if (pendingPillLayoutBoxes.size === 0) return;
      const queued = Array.from(pendingPillLayoutBoxes);
      pendingPillLayoutBoxes.clear();
      for (let i = 0; i < queued.length; i++) {
        const b = queued[i];
        if (b && b.isConnected) {
          ensureMetricsPillForBox(b, true, false);
        }
      }
    });
  }

  if (!window.__ag_metrics_by_id || window.__ag_metrics_cache_ver !== PATCH_VERSION) {
    window.__ag_metrics_by_id = Object.create(null);
    window.__ag_metrics_cache_ver = PATCH_VERSION;
  }
  const metricsById = window.__ag_metrics_by_id;
  const pendingRunUntilByCid = Object.create(null);
  let lastMetricsReqAt = 0;
  let metricsDomCheckRafId = 0;
  let metricsDomObserverStarted = false;
  const PENDING_RING_SVG =
    '<svg class="ag-ctx-ring ag-ctx-ok" width="13" height="13" viewBox="0 0 16 16" aria-hidden="true"><circle class="ag-ctx-ring-track" cx="8" cy="8" r="5.8" fill="none" stroke-width="2.1"/><circle class="ag-ctx-ring-fill" cx="8" cy="8" r="5.8" fill="none" stroke-width="2.1" stroke-linecap="round" stroke-dasharray="36.44" stroke-dashoffset="32.80" transform="rotate(-90 8 8)"/></svg>';

  window.__ag_cleanup_fns.push(() => {
    for (const ro of activeMetricsObservers) {
      try {
        ro.disconnect();
      } catch (e) {}
    }
    activeMetricsObservers.clear();
    for (const rafId of activeMetricsRafs) {
      try {
        cancelAnimationFrame(rafId);
      } catch (e) {}
    }
    activeMetricsRafs.clear();
    pillLayoutRafId = 0;
    routeCheckRafId = 0;
    metricsDomCheckRafId = 0;
    metricsDomObserverStarted = false;
    pendingPillLayoutBoxes.clear();
    for (const tid of metricsRouteTimers) {
      try {
        clearTimeout(tid);
      } catch (e) {}
    }
    metricsRouteTimers.clear();
    window.__ag_metrics_focusin_fn = null;
    window.__ag_metrics_click_fn = null;
    window.__ag_trigger_route_check_fn = null;
  });

  function isPillNode(el) {
    return !!(
      el &&
      el.nodeType === 1 &&
      (el.id === 'ag-live-metrics-pill' ||
        el.hasAttribute('data-ag-metrics-pill') ||
        (el.classList && el.classList.contains('ag-live-metrics-pill')))
    );
  }

  function getPillTextEl(pill) {
    if (!pill || !pill.querySelector) return null;
    return pill.querySelector('[data-ag-metrics-text="1"], .ag-live-metrics-text, #ag-live-metrics-text');
  }

  function getAllInputBoxes() {
    try {
      const rawId = String(SELECTORS.inputBoxId || '').trim();
      if (!rawId || typeof document.querySelectorAll !== 'function') return [];
      const escId = rawId.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
      return Array.from(document.querySelectorAll('[id="' + escId + '"]'));
    } catch (e) {
      return [];
    }
  }

  function extractAllPathnameCascadeIds() {
    const out = [];
    const seen = new Set();
    try {
      let decoded = String(window.location.pathname || '');
      try {
        decoded = decodeURIComponent(decoded);
      } catch (e) {}
      const m = decoded.match(/\/c\/([^/?#]+)/i);
      if (m) {
        const parts = m[1].split(/\+|%2b/i);
        for (let i = 0; i < parts.length; i++) {
          const cid = String(parts[i] || '').trim().toLowerCase();
          if (CASCADE_UUID_RE.test(cid) && !seen.has(cid)) {
            seen.add(cid);
            out.push(cid);
          }
        }
      }
      const sp = new URLSearchParams(window.location.search || '');
      const tabs = sp.getAll('tab');
      for (let i = 0; i < tabs.length; i++) {
        const sideCid = extractAuxConvoTabUuid(tabs[i]);
        if (sideCid && !seen.has(sideCid)) {
          seen.add(sideCid);
          out.push(sideCid);
        }
      }
    } catch (e) {}
    return out;
  }

  function extractFocusedOrPrimaryCascadeId() {
    try {
      const sp = new URLSearchParams(window.location.search || '');
      const focused = String(sp.get('focused') || '').trim().toLowerCase();
      if (CASCADE_UUID_RE.test(focused)) return focused;
      const pathIds = extractAllPathnameCascadeIds();
      if (pathIds.length > 0) return pathIds[0];
      const q = String(sp.get('cascadeId') || '').trim().toLowerCase();
      if (CASCADE_UUID_RE.test(q)) return q;
      const selected = document.querySelector('[data-testid=conversation-row-sidebar][data-selected=true]');
      if (selected) {
        const cid = String(selected.getAttribute('data-cascade-id') || '').trim().toLowerCase();
        if (CASCADE_UUID_RE.test(cid)) return cid;
      }
    } catch (e) {}
    return '';
  }

  function extractCascadeId() {
    return extractFocusedOrPrimaryCascadeId();
  }

  function resolveBoxCascadeId(box, totalBoxes) {
    if (!box) return '';
    try {
      const sideContainer =
        box.closest &&
        box.closest(
          '[data-testid="side-question-tab-content"], [data-testid="side-question-tab-composer"], [data-side-panel-composer], [data-media-drop-scope="subpane"]'
        );
      if (sideContainer) {
        const tabContent =
          (sideContainer.matches &&
          sideContainer.matches('[data-testid="side-question-tab-content"], [data-media-drop-scope="subpane"]')
            ? sideContainer
            : sideContainer.closest &&
              sideContainer.closest('[data-testid="side-question-tab-content"], [data-media-drop-scope="subpane"]')) ||
          sideContainer;
        const sideConv =
          tabContent && tabContent.querySelector
            ? tabContent.querySelector(
                '[data-testid="side-question-tab-conversation"][data-cascade-id], [data-testid="subagent-tab-conversation"][data-cascade-id], [data-cascade-id]'
              )
            : null;
        if (sideConv) {
          const sideCid = String(sideConv.getAttribute('data-cascade-id') || '').trim().toLowerCase();
          if (CASCADE_UUID_RE.test(sideCid)) return sideCid;
        }
        const auxRoot =
          (box.closest && box.closest('[data-testid="aux-pane-split"], [data-pane-id]')) || document;
        const strip =
          auxRoot && auxRoot.querySelector
            ? auxRoot.querySelector('[data-active-tab-id^="side_question__"], [data-active-tab-id^="subagent_convo__"]')
            : null;
        if (strip) {
          const stripCid = extractAuxConvoTabUuid(strip.getAttribute('data-active-tab-id'));
          if (stripCid) return stripCid;
        }
        return '';
      }
      const convView =
        box.closest && box.closest('[data-testid="conversation-view"][data-cascade-id]');
      if (convView) {
        const cid = String(convView.getAttribute('data-cascade-id') || '').trim().toLowerCase();
        if (CASCADE_UUID_RE.test(cid)) return cid;
      }
      const view = box.closest && box.closest('[data-cascade-id]');
      if (view && view !== convView) {
        const cid = String(view.getAttribute('data-cascade-id') || '').trim().toLowerCase();
        if (CASCADE_UUID_RE.test(cid)) return cid;
      }
      if (totalBoxes === 1) {
        const paneScope =
          (box.closest && box.closest('[data-pane-id], [data-testid="overview-panel-host"], main')) || document;
        const hasHomeGreeting = !!(
          (box.closest && box.closest(SELECTORS.homeGreeting)) ||
          (paneScope && paneScope.querySelector && paneScope.querySelector(SELECTORS.homeGreeting))
        );
        const hasBranchTrigger = !!(box.querySelector && box.querySelector(SELECTORS.branchPillInBox));
        if (window.location.pathname !== '/' && !hasHomeGreeting && !hasBranchTrigger) {
          return extractFocusedOrPrimaryCascadeId();
        }
      }
    } catch (e) {}
    return '';
  }

  const METRICS_HOVER_INTENT_MS = 260;

  function clearMetricsTooltipShowTimer() {
    if (window.__ag_metrics_tt_show_timer) {
      try {
        clearTimeout(window.__ag_metrics_tt_show_timer);
      } catch (e) {}
      window.__ag_metrics_tt_show_timer = null;
    }
    window.__ag_metrics_tt_intent_pill = null;
  }

  function clearMetricsTooltipHideTimer() {
    if (window.__ag_metrics_tt_hide_timer) {
      try {
        clearTimeout(window.__ag_metrics_tt_hide_timer);
      } catch (e) {}
      window.__ag_metrics_tt_hide_timer = null;
    }
  }

  function scheduleMetricsTooltipHide(delayMs = 160) {
    clearMetricsTooltipHideTimer();
    window.__ag_metrics_tt_hide_timer = setTimeout(() => {
      window.__ag_metrics_tt_hide_timer = null;
      const tt = document.getElementById('ag-live-metrics-tooltip');
      if (tt) tt.removeAttribute('data-visible');
      window.__ag_active_tooltip_pill = null;
    }, delayMs);
  }

  function copyTextWithFallback(text) {
    if (!text) return Promise.resolve(false);
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      return navigator.clipboard
        .writeText(text)
        .then(() => true)
        .catch(() => fallbackExecCopy(text));
    }
    return Promise.resolve(fallbackExecCopy(text));
  }

  function fallbackExecCopy(text) {
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.cssText = 'position:fixed;left:-9999px;top:-9999px;opacity:0;pointer-events:none;';
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand('copy');
      ta.remove();
      return !!ok;
    } catch (e) {
      return false;
    }
  }

  function ensureMetricsTooltip() {
    let tt = document.getElementById('ag-live-metrics-tooltip');
    if (tt && tt.getAttribute('data-ag-tt-ver') !== PATCH_VERSION) {
      try {
        tt.remove();
      } catch (e) {}
      tt = null;
    }
    if (!tt && document.body) {
      tt = document.createElement('div');
      tt.id = 'ag-live-metrics-tooltip';
      tt.setAttribute('data-ag-tt-ver', PATCH_VERSION);
      document.body.appendChild(tt);
    } else if (tt && tt.parentElement !== document.body && document.body) {
      document.body.appendChild(tt);
    }
    if (tt && !tt.__ag_tt_interactive_bound) {
      tt.__ag_tt_interactive_bound = true;
      tt.addEventListener('mouseenter', () => {
        clearMetricsTooltipHideTimer();
      });
      tt.addEventListener('mouseleave', () => {
        scheduleMetricsTooltipHide(120);
      });
      tt.addEventListener('click', (ev) => {
        const btn = ev.target && ev.target.closest && ev.target.closest('.ag-tt-copy-btn');
        if (!btn) return;
        ev.preventDefault();
        ev.stopPropagation();
        const cmd = String(btn.getAttribute('data-ag-copy-cmd') || '').trim();
        if (!cmd) return;
        copyTextWithFallback(cmd).then((ok) => {
          const en = isUiEnglish();
          const label = ok ? (en ? '✓ Copied' : '✓ 已复制') : en ? 'Copy failed' : '复制失败';
          tt.__ag_copy_feedback_until = Date.now() + 1800;
          tt.__ag_copy_feedback_text = label;
          tt.__ag_copy_feedback_cmd = cmd;
          if (btn.isConnected) btn.textContent = label;
          if (tt.__ag_copy_reset_timer) clearTimeout(tt.__ag_copy_reset_timer);
          tt.__ag_copy_reset_timer = setTimeout(() => {
            tt.__ag_copy_reset_timer = null;
            tt.__ag_copy_feedback_until = 0;
            tt.__ag_copy_feedback_text = '';
            tt.__ag_copy_feedback_cmd = '';
            const curBtn = tt.querySelector && tt.querySelector('.ag-tt-copy-btn');
            if (curBtn) curBtn.textContent = isUiEnglish() ? 'Copy' : '复制命令';
          }, 1800);
        });
      });
    }
    return tt;
  }

  function hideMetricsTooltipIfOwner(pill) {
    if (!pill || window.__ag_metrics_tt_intent_pill === pill) {
      clearMetricsTooltipShowTimer();
    }
    if (!pill || window.__ag_active_tooltip_pill === pill) {
      clearMetricsTooltipHideTimer();
      const tt = document.getElementById('ag-live-metrics-tooltip');
      if (tt) tt.removeAttribute('data-visible');
      if (!pill || window.__ag_active_tooltip_pill === pill) {
        window.__ag_active_tooltip_pill = null;
      }
    }
  }

  function findFooterRow(box) {
    if (!box) return null;
    const directFooter = box.querySelector('.agy-composer-footer');
    if (directFooter && directFooter.children.length >= 2) {
      return directFooter;
    }
    const rows = box.querySelectorAll('div.flex.w-full.items-center.justify-between');
    for (let i = rows.length - 1; i >= 0; i--) {
      const r = rows[i];
      if (r.getAttribute('data-testid') === 'input-box-bottom-toolbar') continue;
      if (r.querySelector('[data-testid="model-selector-trigger"], [data-testid="send-button"]')) {
        return r;
      }
    }
    for (let i = rows.length - 1; i >= 0; i--) {
      const r = rows[i];
      if (r.getAttribute('data-testid') !== 'input-box-bottom-toolbar') return r;
    }
    return directFooter || null;
  }

  function findPillInBox(box) {
    if (!box || !box.querySelector) return null;
    return box.querySelector('[data-ag-metrics-pill="1"], .ag-live-metrics-pill, #ag-live-metrics-pill');
  }

  function measureNaturalLeftWidth(leftGroup) {
    let w = 0;
    for (let i = 0; i < leftGroup.children.length; i++) {
      const ch = leftGroup.children[i];
      if (isPillNode(ch)) continue;
      const cw = Math.max(ch.offsetWidth || 0, ch.scrollWidth || 0);
      if (cw > 0) w += cw;
    }
    return w;
  }

  function computeNeededPillWidth(pill) {
    if (!pill || pill.style.display === 'none') return 0;
    const textEl = getPillTextEl(pill);
    const textScrollW = textEl ? textEl.scrollWidth || 0 : 0;
    return textScrollW > 0 ? Math.ceil(textScrollW + 12) : 0;
  }

  function syncMetricsResizeObserver(box, bottomRow, leftGroup, rightGroup) {
    if (typeof ResizeObserver === 'undefined' || !bottomRow) return null;
    let state = rowStateMap.get(bottomRow);
    if (!state || state.ver !== PATCH_VERSION) {
      if (state && state.ro) {
        try {
          state.ro.disconnect();
        } catch (e) {}
        activeMetricsObservers.delete(state.ro);
      }
      if (state && state.rafId) {
        try {
          cancelAnimationFrame(state.rafId);
        } catch (e) {}
        activeMetricsRafs.delete(state.rafId);
      }
      state = {
        ver: PATCH_VERSION,
        observed: new WeakSet(),
        rafId: 0,
        lastSig: '',
        lastRowW: 0,
        ro: null
      };
      const ro = new ResizeObserver(() => {
        if (state.rafId) return;
        state.rafId = scheduleTrackedHandle(activeMetricsRafs, requestAnimationFrame, () => {
          state.rafId = 0;
          if (!bottomRow.isConnected || !box.isConnected) {
            try {
              ro.disconnect();
            } catch (e) {}
            activeMetricsObservers.delete(ro);
            return;
          }
          const curLeft = bottomRow.children[0];
          if (!curLeft) return;
          const curRight = bottomRow.children[1] || null;
          const rw = bottomRow.clientWidth || 0;
          if (rw <= 0) return;
          const lw = measureNaturalLeftWidth(curLeft);
          const rgw = curRight ? curRight.offsetWidth || 0 : 0;
          const curPill = findPillInBox(box);
          const nw = computeNeededPillWidth(curPill);
          const sig = rw + ':' + lw + ':' + rgw + ':' + nw;
          if (sig !== state.lastSig) {
            ensureMetricsPillForBox(box, true, false);
          }
        });
      });
      state.ro = ro;
      activeMetricsObservers.add(ro);
      rowStateMap.set(bottomRow, state);
    }
    const ro = state.ro;
    const seen = state.observed;
    const observeOnce = (el) => {
      if (el && el.nodeType === 1 && !seen.has(el)) {
        seen.add(el);
        try {
          ro.observe(el);
        } catch (e) {}
      }
    };
    observeOnce(bottomRow);
    if (rightGroup) observeOnce(rightGroup);
    if (leftGroup) {
      for (let i = 0; i < leftGroup.children.length; i++) {
        const ch = leftGroup.children[i];
        if (!isPillNode(ch)) observeOnce(ch);
      }
    }
    return state;
  }

  function isContextRingEnhanced() {
    try {
      if (typeof document !== 'undefined' && document.documentElement && typeof document.documentElement.getAttribute === 'function') {
        const attr = document.documentElement.getAttribute('data-ag-ctx-ring-enhance');
        if (attr === '0') return false;
        if (attr === '1') return true;
      }
      if (typeof window !== 'undefined' && typeof window.__agReadAddonPrefs === 'function') {
        return window.__agReadAddonPrefs().contextRingEnhance !== false;
      }
    } catch (e) {}
    return true;
  }

  function showMetricsTooltipForPill(pill) {
    if (!pill || !pill.isConnected) return;
    if (isContextRingEnhanced()) {
      try {
        const existingTt = typeof document !== 'undefined' && typeof document.getElementById === 'function' ? document.getElementById('ag-live-metrics-tooltip') : null;
        if (existingTt && existingTt.getAttribute && existingTt.getAttribute('data-visible') === '1') {
          existingTt.setAttribute('data-visible', '0');
        }
        if (typeof window !== 'undefined') window.__ag_active_tooltip_pill = null;
      } catch (e) {}
      return;
    }
    const map = isWeakMapInstance(window.__ag_pill_tooltip_map) ? window.__ag_pill_tooltip_map : pillTooltipMap;
    const ttHtml = map.get(pill);
    if (!ttHtml) return;
    const tt = ensureMetricsTooltip();
    if (!tt) return;
    if (tt.innerHTML !== ttHtml) {
      tt.innerHTML = ttHtml;
    }
    window.__ag_active_tooltip_pill = pill;
    const r = pill.getBoundingClientRect();
    const ttWidth = Math.min(450, Math.max(370, tt.offsetWidth || 400));
    const left = Math.max(12, Math.min(r.left, window.innerWidth - ttWidth - 16));
    const bottomPx = Math.min(window.innerHeight - r.top + 8, window.innerHeight - (tt.offsetHeight || 220) - 12);
    tt.style.left = left + 'px';
    tt.style.bottom = Math.max(8, bottomPx) + 'px';
    tt.setAttribute('data-visible', '1');
  }

  function createPillElement() {
    const pill = document.createElement('div');
    pill.className = 'ag-live-metrics-pill';
    pill.setAttribute('data-ag-metrics-pill', '1');
    pill.setAttribute('data-ag-pill-ver', PATCH_VERSION);
    const span = document.createElement('span');
    span.className = 'ag-live-metrics-text';
    span.setAttribute('data-ag-metrics-text', '1');
    pill.appendChild(span);
    pill.addEventListener('mouseenter', () => {
      const tt = document.getElementById('ag-live-metrics-tooltip');
      const ttVisible = !!(tt && tt.getAttribute('data-visible') === '1');
      if (ttVisible && window.__ag_active_tooltip_pill === pill) {
        clearMetricsTooltipHideTimer();
        showMetricsTooltipForPill(pill);
        return;
      }
      if (!ttVisible) {
        clearMetricsTooltipHideTimer();
      }
      if (window.__ag_metrics_tt_show_timer && window.__ag_metrics_tt_intent_pill === pill) {
        return;
      }
      clearMetricsTooltipShowTimer();
      window.__ag_metrics_tt_intent_pill = pill;
      window.__ag_metrics_tt_show_timer = setTimeout(() => {
        window.__ag_metrics_tt_show_timer = null;
        window.__ag_metrics_tt_intent_pill = null;
        if (!pill.isConnected) return;
        if (typeof pill.matches === 'function' && !pill.matches(':hover')) return;
        clearMetricsTooltipHideTimer();
        showMetricsTooltipForPill(pill);
      }, METRICS_HOVER_INTENT_MS);
    });
    pill.addEventListener('mouseleave', () => {
      if (window.__ag_metrics_tt_intent_pill === pill) {
        clearMetricsTooltipShowTimer();
      }
      if (window.__ag_active_tooltip_pill !== pill) {
        const tt = document.getElementById('ag-live-metrics-tooltip');
        if (
          tt &&
          tt.getAttribute('data-visible') === '1' &&
          !window.__ag_metrics_tt_hide_timer &&
          !(typeof tt.matches === 'function' && tt.matches(':hover'))
        ) {
          scheduleMetricsTooltipHide(160);
        }
        return;
      }
      const tt = document.getElementById('ag-live-metrics-tooltip');
      if (tt && tt.querySelector && tt.querySelector('.ag-tt-copy-btn')) {
        scheduleMetricsTooltipHide(160);
      } else {
        hideMetricsTooltipIfOwner(pill);
      }
    });
    return pill;
  }

  function ensureMetricsPillForBox(box, forceLayout = false, resetHysteresis = false) {
    if (!MODULES.metrics || !box) return null;
    const bottomRow = findFooterRow(box);
    if (!bottomRow || !bottomRow.children[0]) return null;
    const leftGroup = bottomRow.children[0];
    const rightGroup = bottomRow.children[1] || null;

    let pill = findPillInBox(box);
    let isNewPill = false;
    if (!pill) {
      isNewPill = true;
      pill = createPillElement();
    } else if (!pill.hasAttribute('data-ag-metrics-pill')) {
      pill.setAttribute('data-ag-metrics-pill', '1');
      pill.setAttribute('data-ag-pill-ver', PATCH_VERSION);
      if (pill.classList && !pill.classList.contains('ag-live-metrics-pill')) {
        pill.classList.add('ag-live-metrics-pill');
      }
      const textEl = getPillTextEl(pill);
      if (textEl) {
        if (textEl.classList && !textEl.classList.contains('ag-live-metrics-text')) {
          textEl.classList.add('ag-live-metrics-text');
        }
        textEl.setAttribute('data-ag-metrics-text', '1');
      }
    }

    const rowState = syncMetricsResizeObserver(box, bottomRow, leftGroup, rightGroup);

    const rowW = bottomRow.clientWidth || 0;
    if (rowW <= 0) {
      if (pill.parentElement !== leftGroup && !(bottomRow.parentElement && pill.parentElement === bottomRow.parentElement)) {
        leftGroup.appendChild(pill);
      }
      return pill;
    }
    const leftW = measureNaturalLeftWidth(leftGroup);
    const rightW = rightGroup ? rightGroup.offsetWidth || 0 : 0;
    const neededPillW = computeNeededPillWidth(pill);
    const curLayoutSig = rowW + ':' + leftW + ':' + rightW + ':' + neededPillW;

    const isMountedHere =
      pill.parentElement === leftGroup || (bottomRow.parentElement && pill.parentElement === bottomRow.parentElement);
    if (!forceLayout && !isNewPill && isMountedHere && rowState && rowState.lastSig === curLayoutSig) {
      return pill;
    }

    if (rowState) {
      rowState.lastSig = curLayoutSig;
      rowState.lastRowW = rowW;
    }
    const availMiddleW = rowW - leftW - rightW - 8;
    const enterBottomPx = Math.max(MIDDLE_ENTER_BOTTOM_PX, neededPillW);
    const exitBottomPx = Math.max(MIDDLE_EXIT_BOTTOM_PX, enterBottomPx + 16);

    const prevMode = resetHysteresis ? 'middle' : pill.getAttribute('data-ag-row-mode') || 'middle';
    const useBottomRow = prevMode === 'bottom' ? availMiddleW < exitBottomPx : availMiddleW < enterBottomPx;
    const rowMode = useBottomRow ? 'bottom' : 'middle';

    if (bottomRow.getAttribute('data-ag-row-mode') !== rowMode) {
      bottomRow.setAttribute('data-ag-row-mode', rowMode);
    }
    if (pill.getAttribute('data-ag-row-mode') !== rowMode) {
      pill.setAttribute('data-ag-row-mode', rowMode);
    }

    if (useBottomRow) {
      const cardParent = bottomRow.parentElement;
      if (cardParent && (pill.parentElement !== cardParent || pill.previousElementSibling !== bottomRow)) {
        bottomRow.after(pill);
      }
    } else {
      if (pill.parentElement !== leftGroup) {
        leftGroup.appendChild(pill);
      }
    }

    return pill;
  }

  function pruneOrphanedPills(activeBoxes) {
    const activeSet = new Set(activeBoxes || []);
    const allPills = document.querySelectorAll('[data-ag-metrics-pill="1"], .ag-live-metrics-pill, #ag-live-metrics-pill');
    const kept = [];
    for (let i = 0; i < allPills.length; i++) {
      const p = allPills[i];
      let ownerBox = null;
      for (let j = 0; j < activeBoxes.length; j++) {
        if (activeBoxes[j] && activeBoxes[j].contains && activeBoxes[j].contains(p)) {
          ownerBox = activeBoxes[j];
          break;
        }
      }
      if (!ownerBox || !activeSet.has(ownerBox)) {
        hideMetricsTooltipIfOwner(p);
        p.remove();
      } else {
        kept.push({ pill: p, box: ownerBox });
      }
    }
    if (window.__ag_active_tooltip_pill && !window.__ag_active_tooltip_pill.isConnected) {
      hideMetricsTooltipIfOwner(null);
    }
    return kept;
  }

  function assignPrimaryPillIds(mountedEntries, primaryCid) {
    if (!Array.isArray(mountedEntries) || mountedEntries.length === 0) return null;
    let primary = null;
    for (let i = 0; i < mountedEntries.length; i++) {
      const { pill, box } = mountedEntries[i];
      const focused = !(box.closest && box.closest('[data-pane-unfocused]'));
      if (focused && (!primaryCid || pill.getAttribute('data-ag-cascade-id') === primaryCid)) {
        primary = pill;
        break;
      }
    }
    if (!primary) {
      for (let i = 0; i < mountedEntries.length; i++) {
        const { pill, box } = mountedEntries[i];
        if (!(box.closest && box.closest('[data-pane-unfocused]'))) {
          primary = pill;
          break;
        }
      }
    }
    if (!primary && primaryCid) {
      for (let i = 0; i < mountedEntries.length; i++) {
        if (mountedEntries[i].pill.getAttribute('data-ag-cascade-id') === primaryCid) {
          primary = mountedEntries[i].pill;
          break;
        }
      }
    }
    if (!primary) primary = mountedEntries[0].pill;

    for (let i = 0; i < mountedEntries.length; i++) {
      const p = mountedEntries[i].pill;
      const t = getPillTextEl(p);
      if (p === primary) {
        if (p.id !== 'ag-live-metrics-pill') p.id = 'ag-live-metrics-pill';
        if (t && t.id !== 'ag-live-metrics-text') t.id = 'ag-live-metrics-text';
      } else {
        if (p.id) p.removeAttribute('id');
        if (t && t.id) t.removeAttribute('id');
      }
    }
    return primary;
  }

  function hasLocalMetricsDb(cached) {
    if (!cached || typeof cached !== 'object') return false;
    if (typeof cached.dbFound === 'boolean') return cached.dbFound;
    return Boolean(cached.hasData || cached.sig);
  }

  function isBoxActivelyRunning(box) {
    return !!(box && box.querySelector && box.querySelector('[data-testid="input-cancel-button"]'));
  }

  function shouldShowPendingForBox(box, cid) {
    if (!cid || !CASCADE_UUID_RE.test(cid)) return false;
    const cached = metricsById[cid];
    if (!hasLocalMetricsDb(cached)) {
      delete pendingRunUntilByCid[cid];
      return false;
    }
    if (isBoxActivelyRunning(box)) {
      pendingRunUntilByCid[cid] = Date.now() + 2500;
      return true;
    }
    return (pendingRunUntilByCid[cid] || 0) > Date.now();
  }

  function applyPendingStateToPill(box, pill) {
    if (!pill) return;
    const textEl = getPillTextEl(pill);
    const ttMap = isWeakMapInstance(window.__ag_pill_tooltip_map) ? window.__ag_pill_tooltip_map : pillTooltipMap;
    pill.removeAttribute('data-ag-rendered-cid');
    pill.setAttribute('data-ag-pending', '1');
    ttMap.delete(pill);
    hideMetricsTooltipIfOwner(pill);
    const pendingLabel = isUiEnglish() ? 'Measuring\u2026' : '采样中\u2026';
    const nextHtml = `${PENDING_RING_SVG}<span class="ag-ring-after">${pendingLabel}</span>`;
    const textChanged = !!(textEl && textEl.innerHTML !== nextHtml);
    if (textEl && textChanged) {
      textEl.innerHTML = nextHtml;
    }
    const wasHidden = pill.style.display !== 'inline-flex';
    if (wasHidden) {
      pill.style.display = 'inline-flex';
    }
    if (wasHidden || textChanged) {
      scheduleDeferredPillLayout(box);
    }
  }

  function applyPayloadToPill(box, pill, payload) {
    if (!pill) return;
    const textEl = getPillTextEl(pill);
    const ttMap = isWeakMapInstance(window.__ag_pill_tooltip_map) ? window.__ag_pill_tooltip_map : pillTooltipMap;
    if (!payload || !payload.hasData) {
      pill.removeAttribute('data-ag-rendered-cid');
      pill.removeAttribute('data-ag-pending');
      if (textEl && textEl.innerHTML !== '') {
        textEl.innerHTML = '';
      }
      if (pill.style.display !== 'none') pill.style.display = 'none';
      ttMap.delete(pill);
      hideMetricsTooltipIfOwner(pill);
      return;
    }
    pill.removeAttribute('data-ag-pending');
    const renderedCid = String(payload.cascadeId || pill.getAttribute('data-ag-cascade-id') || '').trim().toLowerCase();
    if (renderedCid) {
      delete pendingRunUntilByCid[renderedCid];
      if (pill.getAttribute('data-ag-rendered-cid') !== renderedCid) {
        pill.setAttribute('data-ag-rendered-cid', renderedCid);
      }
    } else {
      pill.removeAttribute('data-ag-rendered-cid');
    }
    const nextTooltip = payload.tooltipHtml || '';
    ttMap.set(pill, nextTooltip);
    if (window.__ag_active_tooltip_pill === pill) {
      const tt = document.getElementById('ag-live-metrics-tooltip');
      if (tt && tt.getAttribute('data-visible') === '1' && tt.innerHTML !== nextTooltip) {
        tt.innerHTML = nextTooltip;
        if (tt.__ag_copy_feedback_until > Date.now() && tt.__ag_copy_feedback_cmd) {
          const newBtn = tt.querySelector && tt.querySelector('.ag-tt-copy-btn');
          if (
            newBtn &&
            String(newBtn.getAttribute('data-ag-copy-cmd') || '').trim() === tt.__ag_copy_feedback_cmd
          ) {
            newBtn.textContent = tt.__ag_copy_feedback_text || (isUiEnglish() ? '✓ Copied' : '✓ 已复制');
          }
        }
      }
    }
    const nextHtml = payload.inlineHtml || '';
    const textChanged = !!(textEl && textEl.innerHTML !== nextHtml);
    if (textEl && textChanged) {
      textEl.innerHTML = nextHtml;
    }
    const wasHidden = pill.style.display !== 'inline-flex';
    if (wasHidden) {
      pill.style.display = 'inline-flex';
    }
    if (wasHidden || textChanged) {
      scheduleDeferredPillLayout(box);
    }
  }

  function syncPillForResolvedCascade(box, pill, cid) {
    if (!pill) return;
    if (!cid) {
      if (pill.hasAttribute('data-ag-cascade-id')) {
        pill.removeAttribute('data-ag-cascade-id');
      }
      applyPayloadToPill(box, pill, null);
      return;
    }
    if (pill.getAttribute('data-ag-cascade-id') !== cid) {
      pill.setAttribute('data-ag-cascade-id', cid);
    }
    const renderedCid = String(pill.getAttribute('data-ag-rendered-cid') || '').trim().toLowerCase();
    const cached = metricsById[cid];
    if (cached && cached.hasData) {
      if (renderedCid !== cid || pill.hasAttribute('data-ag-pending') || pill.style.display !== 'inline-flex') {
        applyPayloadToPill(box, pill, cached);
      }
    } else if (shouldShowPendingForBox(box, cid)) {
      applyPendingStateToPill(box, pill);
    } else if (renderedCid !== '' || pill.hasAttribute('data-ag-pending') || pill.style.display === 'inline-flex') {
      applyPayloadToPill(box, pill, null);
    }
  }

  function ensureMetricsPill(forceLayout = false, resetHysteresis = false) {
    if (IS_SWARM_PLUGIN_FRAME) return null;
    if (!MODULES.metrics) {
      document.querySelectorAll('#ag-live-metrics-pill, .ag-live-metrics-pill, [data-ag-metrics-pill]').forEach((el) => {
        el.style.display = 'none';
      });
      for (const ro of activeMetricsObservers) {
        try {
          ro.disconnect();
        } catch (e) {}
      }
      activeMetricsObservers.clear();
      metricsDomObserverStarted = false;
      hideMetricsTooltipIfOwner(null);
      return null;
    }
    const boxes = getAllInputBoxes();
    const totalBoxes = boxes.length;
    for (let i = 0; i < boxes.length; i++) {
      const box = boxes[i];
      const pill = ensureMetricsPillForBox(box, forceLayout, resetHysteresis);
      if (pill) {
        syncPillForResolvedCascade(box, pill, resolveBoxCascadeId(box, totalBoxes));
      }
    }
    const kept = pruneOrphanedPills(boxes);
    return assignPrimaryPillIds(kept, extractFocusedOrPrimaryCascadeId());
  }

  window.__ag_ensure_metrics_pill_fn = ensureMetricsPill;

  window.__ag_render_metrics = function (payload) {
    try {
      if (IS_SWARM_PLUGIN_FRAME || !MODULES.metrics || !payload || typeof payload !== 'object') return;
      const cid = String(payload.cascadeId || '').trim().toLowerCase();
      if (!CASCADE_UUID_RE.test(cid)) return;
      metricsById[cid] = payload;
      const primaryCid = window.__ag_watched_cascade_id || extractFocusedOrPrimaryCascadeId();
      if (!primaryCid || cid === primaryCid) {
        window.__ag_last_metrics = payload;
      }
      const boxes = getAllInputBoxes();
      const totalBoxes = boxes.length;
      if (totalBoxes === 0) return;
      let mountedNewPill = false;
      for (let i = 0; i < totalBoxes; i++) {
        const box = boxes[i];
        let pill = findPillInBox(box);
        if (!pill) {
          pill = ensureMetricsPillForBox(box, false, false);
          if (!pill) continue;
          mountedNewPill = true;
        }
        const boxCid =
          resolveBoxCascadeId(box, totalBoxes) ||
          String(pill.getAttribute('data-ag-cascade-id') || '').trim().toLowerCase();
        if (boxCid && pill.getAttribute('data-ag-cascade-id') !== boxCid) {
          pill.setAttribute('data-ag-cascade-id', boxCid);
        }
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
      if (conv.querySelector?.('button[data-testid*="approve"], button[data-testid*="reject"], [data-testid*="tool-approval"], [data-testid*="command-approval"]')) {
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

  function computeConversationTurnSig(box, cid) {
    const m = metricsById && metricsById[cid] ? metricsById[cid] : null;
    const stepPart = m ? String(m.stepCount || m.lastStepIdx || m.updatedAt || m.totalTokens || '') : '';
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
          tailSnippet = String(turns[domCount - 1]?.textContent || '').trim().slice(-40);
        }
      }
    } catch {}
    return `${stepPart}|${domCount}|${tailSnippet.length}`;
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

  function sendMetricsSubscription(watchedIds, watchedSig, forceRetry = false) {
    if (typeof window.__agRequestMetrics !== 'function') return false;
    if (!forceRetry && watchedSig === window.__ag_watched_cascade_sig) return true;
    try {
      window.__agRequestMetrics(JSON.stringify(watchedIds));
      window.__ag_watched_cascade_sig = watchedSig;
      lastMetricsReqAt = Date.now();
      return true;
    } catch (e) {
      return false;
    }
  }

  let composerTraySyncRafId = 0;
  let composerTraySyncTimerId = 0;

  function syncComposerTrayState() {
    try {
      if (typeof document === 'undefined' || typeof document.querySelectorAll !== 'function') return;
      const boxes = document.querySelectorAll('[id="antigravity.agentSidePanelInputBox"], .surface-composer');
      for (let i = 0; i < boxes.length; i++) {
        const box = boxes[i];
        const children = box && box.children;
        if (!children) continue;
        let card = null;
        for (let j = 0; j < children.length; j++) {
          const c = children[j];
          if (c.classList && c.classList.contains('surface-composer-card')) {
            card = c;
            break;
          }
        }
        let firstVisibleTray = null;
        if (card) {
          for (let j = 0; j < children.length; j++) {
            const c = children[j];
            if (c === card) break;
            if (c.tagName !== 'DIV') continue;
            if (c.classList && (c.classList.contains('surface-composer-card') || c.classList.contains('voice-glow-ring'))) continue;
            if ((c.getAttribute && c.getAttribute('aria-hidden') === 'true') || (c.hasAttribute && c.hasAttribute('hidden'))) continue;
            const rect = typeof c.getBoundingClientRect === 'function' ? c.getBoundingClientRect() : null;
            if (!rect || rect.height < 8 || rect.width < 16) continue;
            const cs = typeof window !== 'undefined' && typeof window.getComputedStyle === 'function' ? window.getComputedStyle(c) : null;
            if (cs) {
              if (cs.display === 'none' || cs.visibility === 'hidden' || cs.position === 'absolute' || cs.position === 'fixed') continue;
              if (parseFloat(cs.opacity || '1') <= 0.01) continue;
            }
            firstVisibleTray = c;
            break;
          }
        }
        for (let j = 0; j < children.length; j++) {
          const c = children[j];
          if (c === firstVisibleTray) {
            if (c.getAttribute('data-ag-composer-tray') !== '1') {
              c.setAttribute('data-ag-composer-tray', '1');
            }
          } else if (c.hasAttribute && c.hasAttribute('data-ag-composer-tray')) {
            c.removeAttribute('data-ag-composer-tray');
          }
        }
        const nextFlag = firstVisibleTray ? '1' : '0';
        if (box.getAttribute('data-ag-has-tray') !== nextFlag) {
          box.setAttribute('data-ag-has-tray', nextFlag);
        }
      }
    } catch (e) {}
  }

  function scheduleComposerTraySync(withDelay = false) {
    try {
      if (IS_SWARM_PLUGIN_FRAME || typeof document === 'undefined') return;
      if (!composerTraySyncRafId && typeof requestAnimationFrame === 'function') {
        composerTraySyncRafId = scheduleTrackedHandle(activeMetricsRafs, requestAnimationFrame, () => {
          composerTraySyncRafId = 0;
          syncComposerTrayState();
        });
      } else if (typeof requestAnimationFrame !== 'function') {
        syncComposerTrayState();
      }
      if (withDelay && typeof setTimeout === 'function') {
        if (composerTraySyncTimerId) {
          try {
            clearTimeout(composerTraySyncTimerId);
          } catch (e) {}
          composerTraySyncTimerId = 0;
        }
        composerTraySyncTimerId = scheduleTrackedHandle(
          metricsRouteTimers,
          (cb) => setTimeout(cb, 160),
          () => {
            composerTraySyncTimerId = 0;
            syncComposerTrayState();
          }
        );
      }
    } catch (e) {}
  }

  function checkRouteAndMountMetrics() {
    try {
      if (IS_SWARM_PLUGIN_FRAME) {
        if (document.documentElement.getAttribute('data-ag-page-type') !== 'plugin') {
          document.documentElement.setAttribute('data-ag-page-type', 'plugin');
        }
        return;
      }
      if (document.hidden) return;
      const boxes = getAllInputBoxes();
      const totalBoxes = boxes.length;
      const paneCids = [];
      const activeIds = [];
      const seenIds = new Set();
      for (let i = 0; i < boxes.length; i++) {
        const boxCid = resolveBoxCascadeId(boxes[i], totalBoxes);
        paneCids.push(boxCid);
        if (boxCid && !seenIds.has(boxCid)) {
          seenIds.add(boxCid);
          activeIds.push(boxCid);
        }
      }

      const pathname = window.location.pathname;
      const isChatRoute = pathname.startsWith('/c/');
      const primaryCid = extractFocusedOrPrimaryCascadeId() || activeIds[0] || '';
      const isHome =
        pathname === '/' ||
        (!isChatRoute && !primaryCid && activeIds.length === 0) ||
        (!isChatRoute && !!document.querySelector(SELECTORS.homeGreeting));
      const pageType = isHome ? 'home' : 'chat';
      if (document.documentElement.getAttribute('data-ag-page-type') !== pageType) {
        document.documentElement.setAttribute('data-ag-page-type', pageType);
      }
      syncComposerTrayState();

      if (!MODULES.metrics) {
        document.querySelectorAll('#ag-live-metrics-pill, .ag-live-metrics-pill, [data-ag-metrics-pill]').forEach((el) => {
          if (el.style.display !== 'none') el.style.display = 'none';
        });
        hideMetricsTooltipIfOwner(null);
        return;
      }

      for (let i = 0; i < boxes.length; i++) {
        const box = boxes[i];
        const pill = ensureMetricsPillForBox(box, false, false);
        if (pill) {
          syncPillForResolvedCascade(box, pill, paneCids[i]);
        }
      }

      const kept = pruneOrphanedPills(boxes);
      assignPrimaryPillIds(kept, primaryCid);

      const watchedIds = boxes.length === 0 && isChatRoute ? extractAllPathnameCascadeIds() : activeIds;
      const watchedSig = watchedIds.join(',');
      const primaryWatched = (primaryCid && seenIds.has(primaryCid) ? primaryCid : watchedIds[0]) || '';
      window.__ag_watched_cascade_ids = watchedIds;
      window.__ag_watched_cascade_id = primaryWatched;
      window.__ag_last_metrics = primaryWatched ? metricsById[primaryWatched] || null : null;

      let hasUnackedCid = false;
      for (let i = 0; i < watchedIds.length; i++) {
        if (!(watchedIds[i] in metricsById)) {
          hasUnackedCid = true;
          break;
        }
      }
      if (watchedSig !== window.__ag_watched_cascade_sig) {
        sendMetricsSubscription(watchedIds, watchedSig, false);
      } else if (hasUnackedCid && Date.now() - lastMetricsReqAt >= 1200) {
        sendMetricsSubscription(watchedIds, watchedSig, true);
      }
    } catch (e) {}
  }

  function scheduleRouteCheck() {
    if (IS_SWARM_PLUGIN_FRAME) return;
    if (routeCheckRafId) {
      try {
        cancelAnimationFrame(routeCheckRafId);
      } catch (e) {}
      activeMetricsRafs.delete(routeCheckRafId);
      routeCheckRafId = 0;
    }
    if (metricsRouteTimers.size > 0) {
      for (const tid of metricsRouteTimers) {
        try {
          clearTimeout(tid);
        } catch (e) {}
      }
      metricsRouteTimers.clear();
    }
    const runCheck = () => {
      if (typeof window.__ag_check_route_fn === 'function') window.__ag_check_route_fn();
    };
    routeCheckRafId = scheduleTrackedHandle(activeMetricsRafs, requestAnimationFrame, () => {
      routeCheckRafId = 0;
      scheduleTrackedHandle(metricsRouteTimers, (cb) => setTimeout(cb, 0), runCheck);
    });
    for (const delay of [120, 400]) {
      scheduleTrackedHandle(metricsRouteTimers, (cb) => setTimeout(cb, delay), runCheck);
    }
  }

  window.__ag_trigger_route_check_fn = scheduleRouteCheck;
  window.__ag_metrics_focusin_fn = (e) => {
    const t = e && e.target;
    if (!t || !t.closest) return;
    const rawId = String(SELECTORS.inputBoxId || '').trim().replace(/\\/g, '\\\\').replace(/"/g, '\\"');
    const baseSel =
      '[data-pane-id], [data-testid="conversation-view"], [data-testid="side-question-tab-content"], [data-media-drop-scope="subpane"], [data-side-panel-strip]';
    const matchSel = rawId ? `${baseSel}, [id="${rawId}"]` : baseSel;
    if (t.closest(matchSel)) {
      scheduleRouteCheck();
    }
  };
  window.__ag_metrics_click_fn = (e) => {
    const t = e && e.target;
    if (!t || !t.closest) return;
    if (t.closest('[data-tab-id], [data-side-panel-strip]')) {
      scheduleRouteCheck();
    }
  };

  if (!IS_SWARM_PLUGIN_FRAME && !window.__ag_metrics_focusin_installed) {
    window.__ag_metrics_focusin_installed = true;
    document.addEventListener(
      'focusin',
      (e) => {
        if (typeof window.__ag_metrics_focusin_fn === 'function') {
          window.__ag_metrics_focusin_fn(e);
        }
      },
      true
    );
  }
  if (!IS_SWARM_PLUGIN_FRAME && !window.__ag_metrics_click_installed) {
    window.__ag_metrics_click_installed = true;
    document.addEventListener(
      'click',
      (e) => {
        if (typeof window.__ag_metrics_click_fn === 'function') {
          window.__ag_metrics_click_fn(e);
        }
      },
      true
    );
  }

  if (!IS_SWARM_PLUGIN_FRAME && !window.__ag_history_hook_installed) {
    window.__ag_history_hook_installed = true;
    const triggerRouteCheck = () => {
      if (typeof window.__ag_trigger_route_check_fn === 'function') {
        window.__ag_trigger_route_check_fn();
        return;
      }
      requestAnimationFrame(() => {
        setTimeout(() => {
          if (typeof window.__ag_check_route_fn === 'function') window.__ag_check_route_fn();
        }, 0);
      });
      setTimeout(() => {
        if (typeof window.__ag_check_route_fn === 'function') window.__ag_check_route_fn();
      }, 120);
      setTimeout(() => {
        if (typeof window.__ag_check_route_fn === 'function') window.__ag_check_route_fn();
      }, 400);
    };
    const wrapHistory = (type) => {
      const orig = history[type];
      if (typeof orig !== 'function') return;
      history[type] = function (...args) {
        const ret = orig.apply(this, args);
        triggerRouteCheck();
        return ret;
      };
    };
    wrapHistory('pushState');
    wrapHistory('replaceState');
    window.addEventListener('popstate', triggerRouteCheck);
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden && typeof window.__ag_check_route_fn === 'function') {
        window.__ag_check_route_fn();
      }
    });
  }

  const METRICS_DOM_SKIP_SEL =
    '[data-markdown-root], [data-testid="user-message-content"], .agy-user-bubble, .prose, .markdown, pre, code, .monaco-editor, .monaco-diff-editor, .xterm, #ag-live-metrics-pill, .ag-live-metrics-pill, [data-ag-metrics-pill], #ag-live-metrics-tooltip, [data-testid="conversation-list-sidebar"]';

  function isMetricsRelevantNode(node, rawInputId, watchDescendantSel) {
    if (!node || node.nodeType !== 1) return 0;
    if (rawInputId && node.id === rawInputId) return 1;
    const tid = node.getAttribute && node.getAttribute('data-testid');
    if (tid === 'input-cancel-button') return 2;
    if (
      tid === 'send-button' ||
      tid === 'conversation-view' ||
      tid === 'side-question-tab-conversation' ||
      tid === 'subagent-tab-conversation'
    ) {
      return 1;
    }
    if (
      node.classList &&
      (node.classList.contains('agy-composer-footer') ||
        node.classList.contains('surface-composer') ||
        node.classList.contains('surface-composer-card'))
    ) {
      return 1;
    }
    if (node.firstElementChild && node.querySelector) {
      if (node.querySelector('[data-testid="input-cancel-button"]')) return 2;
      if (watchDescendantSel && node.querySelector(watchDescendantSel)) return 1;
    }
    return 0;
  }

  function scheduleMetricsDomSync(forceBackendRefresh = false) {
    if (IS_SWARM_PLUGIN_FRAME || !MODULES.metrics) return;
    if (!metricsDomCheckRafId) {
      metricsDomCheckRafId = scheduleTrackedHandle(activeMetricsRafs, requestAnimationFrame, () => {
        metricsDomCheckRafId = 0;
        checkRouteAndMountMetrics();
      });
    }
    if (forceBackendRefresh) {
      for (const delay of [100, 450]) {
        scheduleTrackedHandle(
          metricsRouteTimers,
          (cb) => setTimeout(cb, delay),
          () => {
            checkRouteAndMountMetrics();
            const curIds = Array.isArray(window.__ag_watched_cascade_ids) ? window.__ag_watched_cascade_ids : [];
            if (curIds.length > 0) {
              sendMetricsSubscription(curIds, curIds.join(','), true);
            }
          }
        );
      }
    }
  }

  function ensureMetricsDomObserver() {
    if (IS_SWARM_PLUGIN_FRAME || !MODULES.metrics || metricsDomObserverStarted) return;
    if (!document.body || typeof MutationObserver !== 'function') return;
    const rawId = String(SELECTORS.inputBoxId || '').trim();
    const escId = rawId.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
    const watchDescendantSel = escId
      ? `[id="${escId}"], .surface-composer, .surface-composer-card, .agy-composer-footer, [data-testid="conversation-view"], [data-testid="side-question-tab-conversation"], [data-testid="subagent-tab-conversation"]`
      : '.surface-composer, .surface-composer-card, .agy-composer-footer, [data-testid="conversation-view"], [data-testid="side-question-tab-conversation"], [data-testid="subagent-tab-conversation"]';
    try {
      const domObs = new MutationObserver((mutations) => {
        let shouldSync = false;
        let cancelRemoved = false;
        for (let i = 0; i < mutations.length; i++) {
          const m = mutations[i];
          const t = m.target;
          if (t && t.nodeType === 1 && t.closest && t.closest(METRICS_DOM_SKIP_SEL)) continue;
          const added = m.addedNodes;
          for (let j = 0; j < added.length; j++) {
            const hit = isMetricsRelevantNode(added[j], rawId, watchDescendantSel);
            if (hit > 0) {
              shouldSync = true;
              break;
            }
          }
          const removed = m.removedNodes;
          for (let k = 0; k < removed.length; k++) {
            const hit = isMetricsRelevantNode(removed[k], rawId, watchDescendantSel);
            if (hit === 2) {
              shouldSync = true;
              cancelRemoved = true;
              break;
            }
            if (hit === 1) {
              shouldSync = true;
            }
          }
          if (cancelRemoved) break;
        }
        if (shouldSync) {
          scheduleMetricsDomSync(cancelRemoved);
        }
      });
      domObs.observe(document.body, { childList: true, subtree: true });
      activeMetricsObservers.add(domObs);
      metricsDomObserverStarted = true;
    } catch (e) {}
  }

  window.__ag_check_route_fn = checkRouteAndMountMetrics;

  if (window.__ag_metrics_route_watcher) {
    try {
      clearInterval(window.__ag_metrics_route_watcher);
    } catch (e) {}
    window.__ag_metrics_route_watcher = null;
  }
  if (!IS_SWARM_PLUGIN_FRAME) {
    window.__ag_metrics_route_watcher = setInterval(checkRouteAndMountMetrics, 3000);
  }
  if (!IS_SWARM_PLUGIN_FRAME && typeof document !== 'undefined' && typeof document.addEventListener === 'function' && !window.__ag_composer_tray_listeners_bound) {
    window.__ag_composer_tray_listeners_bound = true;
    const onComposerInteraction = () => {
      if (document.querySelector('[id="antigravity.agentSidePanelInputBox"], .surface-composer')) {
        scheduleComposerTraySync(true);
      }
    };
    document.addEventListener('click', onComposerInteraction, { capture: true, passive: true });
    document.addEventListener('focusin', onComposerInteraction, { capture: true, passive: true });
    document.addEventListener('transitionend', onComposerInteraction, { capture: true, passive: true });
  }
  if (document.body || IS_SWARM_PLUGIN_FRAME) {
    ensureMetricsDomObserver();
    checkRouteAndMountMetrics();
  }

  // ============================================================================
  // 4. 高性能界面汉化引擎（无原型词典 + WeakMap O(1) 隔离缓存 + 单遍扫描 + 首字符分流）
  // ============================================================================
  if (window.__ag_i18n_observer) {
    try {
      window.__ag_i18n_observer.disconnect();
    } catch (e) {}
    window.__ag_i18n_observer = null;
  }

  const DICT = Object.assign(Object.create(null), boot.i18nDict || {});
  window.__ag_i18n_dict = DICT;

  // 大小写不敏感兜底索引与弯撇号 (\u2018/\u2019 -> ') 归一化（2.31.1+ 并存多种大小写与排版弯引号文案）
  // 仅对首字母大写的界面文案启用大小写兜底，避免误伤小写标识符；精确匹配始终优先。
  const EXEMPT_LOWER_SET = new Set(["and select", "anthropic", "antigravity", "applications", "auto", "auto (preview)", "bitbucket", "canva", "claude", "confluence", "desktop", "documents", "downloads", "drive", "extra", "extra high", "fast", "figma", "finder", "flash", "flash lite", "follow", "fork", "gemini", "github", "gitlab", "google", "google chat", "google chrome", "google docs", "google drive", "google sheets", "google slides", "gpt", "high", "hub", "icon", "image", "including", "jetski", "jira", "layout", "library", "linear", "low", "max", "medium", "minimal", "movies", "music", "notion", "open ide", "openai", "orchestrator", "orchestrator (argon)", "orchestrator (carbon)", "orchestrator (hydrogen)", "orchestrator (neon)", "pictures", "pid", "pro", "project 4k", "public", "radar", "readme", "source", "tab", "text", "this", "timed", "turbo", "user", "video", "xhigh"]);
  const RE_CURLY_APOS = /[\u2018\u2019]/g;
  const DICT_APOS = new Map();
  const DICT_CI = new Map();
  for (const k in DICT) {
    const v = DICT[k];
    if (typeof v !== 'string') continue;
    const kNorm = k.indexOf('\u2019') !== -1 || k.indexOf('\u2018') !== -1 ? k.replace(RE_CURLY_APOS, "'") : k;
    const lk = kNorm.toLowerCase();
    if (EXEMPT_LOWER_SET.has(lk)) {
      delete DICT[k];
      continue;
    }
    if (kNorm !== k && !(kNorm in DICT) && !DICT_APOS.has(kNorm)) {
      DICT_APOS.set(kNorm, v);
    }
    if (!DICT_CI.has(lk)) DICT_CI.set(lk, v);
  }

  // 用户额外覆盖词条（来自 ~/.gemini/antigravity/patch_user/i18n.override.json，支持热重载且优先级高于 DICT）
  let USER_OVERRIDE_EXACT = new Map();
  let USER_OVERRIDE_APOS = new Map();
  let USER_OVERRIDE_CI = new Map();
  let USER_EXEMPT_REGEXES = [];
  let USER_EXEMPT_POPUPS = new Set();
  function rebuildUserI18nOverride(rawObj) {
    USER_OVERRIDE_EXACT = new Map();
    USER_OVERRIDE_APOS = new Map();
    USER_OVERRIDE_CI = new Map();
    USER_EXEMPT_REGEXES = [];
    USER_EXEMPT_POPUPS = new Set();
    const keys = [];
    if (rawObj && typeof rawObj === 'object') {
      if (Array.isArray(rawObj._exemptRegexes)) {
        for (const pat of rawObj._exemptRegexes) {
          if (typeof pat !== 'string' || !pat) continue;
          try {
            USER_EXEMPT_REGEXES.push(new RegExp(pat, 'i'));
          } catch (e) {}
        }
      }
      if (Array.isArray(rawObj._exemptPopups)) {
        for (const p of rawObj._exemptPopups) {
          if (typeof p === 'string' && p.trim()) {
            USER_EXEMPT_POPUPS.add(p.trim().toLowerCase());
          }
        }
      }
      for (const k of Object.keys(rawObj)) {
        const v = rawObj[k];
        if (!k || k.startsWith('_') || typeof v !== 'string') continue;
        const kNorm = k.indexOf('\u2019') !== -1 || k.indexOf('\u2018') !== -1 ? k.replace(RE_CURLY_APOS, "'") : k;
        const lk = kNorm.toLowerCase();
        if (EXEMPT_LOWER_SET.has(lk)) continue;
        USER_OVERRIDE_EXACT.set(k, v);
        if (kNorm !== k && !USER_OVERRIDE_APOS.has(kNorm)) USER_OVERRIDE_APOS.set(kNorm, v);
        if (!USER_OVERRIDE_CI.has(lk)) USER_OVERRIDE_CI.set(lk, v);
        keys.push(k);
      }
    }
    boot.i18nOverrideKeys = keys;
  }
  rebuildUserI18nOverride(rawUserOverrideInit);

  // V10 融合：编译 V9 的 434 条首字符分桶安全动态正则模板
  const RAW_V9_DYNAMIC_PATTERNS = Array.isArray(boot.dynamicPatterns) ? boot.dynamicPatterns : [];
  const V9_DIGIT_REGEXES = [];
  const V9_REGEX_BUCKETS = Object.create(null);
  const V9_FALLBACK_REGEXES = [];
  for (let i = 0; i < RAW_V9_DYNAMIC_PATTERNS.length; i++) {
    const item = RAW_V9_DYNAMIC_PATTERNS[i];
    if (!Array.isArray(item) || item.length < 2) continue;
    const pat = item[0];
    const rep = item[1];
    let compiledRe = null;
    try {
      compiledRe = new RegExp(pat);
    } catch (e) {
      continue;
    }
    const entry = [compiledRe, rep];
    if (pat.startsWith('^([0-9]') || pat.startsWith('^\\d')) {
      V9_DIGIT_REGEXES.push(entry);
    } else if (pat.length >= 2 && pat[0] === '^') {
      const ch = pat[1];
      if (ch === '\\' && pat.length >= 3 && '+()[]?.$'.includes(pat[2])) {
        const bKey = pat[2];
        if (!V9_REGEX_BUCKETS[bKey]) V9_REGEX_BUCKETS[bKey] = [];
        V9_REGEX_BUCKETS[bKey].push(entry);
      } else if (/[A-Za-z0-9 @'"#%<>:,;-]/.test(ch)) {
        if (!V9_REGEX_BUCKETS[ch]) V9_REGEX_BUCKETS[ch] = [];
        V9_REGEX_BUCKETS[ch].push(entry);
      } else {
        V9_FALLBACK_REGEXES.push(entry);
      }
    } else {
      V9_FALLBACK_REGEXES.push(entry);
    }
  }
  function applyV9RegexBucket(trimmed, bucket) {
    if (!bucket) return null;
    for (let i = 0; i < bucket.length; i++) {
      const pair = bucket[i];
      if (pair[0].test(trimmed)) {
        return trimmed.replace(pair[0], pair[1]);
      }
    }
    return null;
  }
  const SWARM_FRAME_ONLY_DICT = IS_SWARM_PLUGIN_FRAME
    ? {
        Coordinator: '协调器',
        Goal: '目标',
        Threads: '工作流',
        Now: '当前',
        Progress: '进度',
        Stuck: '受阻停滞',
        Moving: '推进中',
        Waiting: '等待中',
        Resting: '休眠待命',
        'Standing by': '待命中',
        Blocked: '受阻',
        'Not started': '未开始',
        'In progress': '进行中',
        Reconnecting: '正在重连',
        'Nothing blocked': '无受阻项',
        'Needs you': '需您处理',
        'Planned next': '后续计划',
        Other: '其他',
        Tasks: '任务',
        Task: '任务',
        Active: '活跃中',
        Team: '团队',
        'The team': '团队成员',
        Retired: '已退役',
        Error: '错误',
        Killed: '已终止',
        Frames: '关键帧',
        Previous: '上一帧',
        Next: '下一帧',
        Hive: '蜂巢图谱',
        'Graph view': '图谱视图',
        'Close preview': '关闭预览',
        'Open in new tab': '在新标签页打开',
        updating: '更新中',
        watching: '监听中',
        stopped: '已停止',
        stale: '待刷新',
        running: '运行中',
        '(archived)': '（已归档）',
        '(empty)': '（空）',
        'tasks done': '项任务已完成',
        'Tasks done': '已完成任务',
        'Message just sent': '刚发送消息',
        'Waiting on': '等待响应',
        'Latest action': '最新动作',
        Zoom: '缩放',
        Done: '已完成',
        All: '全部',
        'All channels': '全部频道',
        'All workers': '全部协作者',
        'Filter by worker': '按协作者筛选',
        'Posts in every channel': '查看所有频道的发言',
        'Updates automatically': '自动实时更新',
        'Lost contact with the swarm sidecar; retrying': '与蜂群侧车断开连接，正在重试',
        Overview: '概览',
        "Narrator's page": '纪要员页面',
        "Retry narrator's page": '重试纪要员页面',
        "narrator's page · AI-generated": '纪要员页面 · AI 生成',
        'Narrator view (AI-generated)': '纪要员视图（AI 生成）',
        'Click to hide from the board': '点击在看板中隐藏',
        'Hidden from the board; click to show': '已在看板中隐藏；点击显示',
        'Nothing waiting': '无等待项',
        'Nothing stuck': '无停滞项',
        'Nothing needs you': '无需您处理项',
        'Nothing running': '无运行项',
        'Compare with now': '与当前对比',
        'Open full timeline': '打开完整时间轴'
      }
    : null;

  function isExemptKey(s) {
    if (!s) return false;
    const sNorm = (s.indexOf('\u2019') !== -1 || s.indexOf('\u2018') !== -1 ? s.replace(RE_CURLY_APOS, "'") : s).trim();
    const low = sNorm.toLowerCase();
    if (EXEMPT_LOWER_SET.has(low)) return true;
    const bare = low.replace(/[.:…]+$/, '').trim();
    return bare ? EXEMPT_LOWER_SET.has(bare) : false;
  }

  function userOverrideLookupCore(s) {
    if (USER_OVERRIDE_EXACT.size === 0 || !s) return undefined;
    const ovExact = USER_OVERRIDE_EXACT.get(s);
    if (typeof ovExact === 'string') return ovExact;
    const sNorm = s.indexOf('\u2019') !== -1 || s.indexOf('\u2018') !== -1 ? s.replace(RE_CURLY_APOS, "'") : s;
    if (sNorm !== s) {
      const ovNorm = USER_OVERRIDE_EXACT.get(sNorm);
      if (typeof ovNorm === 'string') return ovNorm;
    }
    const ovApos = USER_OVERRIDE_APOS.get(sNorm);
    if (typeof ovApos === 'string') return ovApos;
    const c0 = sNorm.charCodeAt(0);
    if (c0 >= 65 && c0 <= 90) {
      return USER_OVERRIDE_CI.get(sNorm.toLowerCase());
    }
    return undefined;
  }

  function dictLookupCore(s) {
    if (isExemptKey(s)) return undefined;
    const ovHit = userOverrideLookupCore(s);
    if (typeof ovHit === 'string') return ovHit;
    const exact = DICT[s];
    if (typeof exact === 'string') return exact;
    if (SWARM_FRAME_ONLY_DICT) {
      const swarmHit = SWARM_FRAME_ONLY_DICT[s];
      if (typeof swarmHit === 'string') return swarmHit;
    }
    const sNorm = s.indexOf('\u2019') !== -1 || s.indexOf('\u2018') !== -1 ? s.replace(RE_CURLY_APOS, "'") : s;
    if (sNorm !== s) {
      const exactNorm = DICT[sNorm];
      if (typeof exactNorm === 'string') return exactNorm;
      if (SWARM_FRAME_ONLY_DICT) {
        const swarmNorm = SWARM_FRAME_ONLY_DICT[sNorm];
        if (typeof swarmNorm === 'string') return swarmNorm;
      }
    }
    const aposAlias = DICT_APOS.get(sNorm);
    if (typeof aposAlias === 'string') return aposAlias;
    const c0 = sNorm.charCodeAt(0);
    if (c0 < 65 || c0 > 90) return undefined;
    return DICT_CI.get(sNorm.toLowerCase());
  }

  function dictLookup(s) {
    if (!s) return undefined;
    const hit = dictLookupCore(s);
    if (typeof hit === 'string') return hit;
    if (s.endsWith('\u2026')) {
      const swapHit = dictLookupCore(s.slice(0, -1) + '...');
      if (typeof swapHit === 'string') return swapHit;
      const bareHit = dictLookupCore(s.slice(0, -1));
      if (typeof bareHit === 'string') {
        return bareHit.endsWith('\u2026') || bareHit.endsWith('...') ? bareHit : bareHit + '\u2026';
      }
      return undefined;
    }
    if (s.endsWith('...')) {
      const swapHit = dictLookupCore(s.slice(0, -3) + '\u2026');
      if (typeof swapHit === 'string') return swapHit;
      const bareHit = dictLookupCore(s.slice(0, -3));
      if (typeof bareHit === 'string') {
        return bareHit.endsWith('...') || bareHit.endsWith('\u2026') ? bareHit : bareHit + '...';
      }
      return undefined;
    }
    if (s.length > 2 && s.endsWith(':')) {
      const bareColonHit = dictLookupCore(s.slice(0, -1));
      if (typeof bareColonHit === 'string') {
        return bareColonHit.endsWith('：') || bareColonHit.endsWith(':') ? bareColonHit : bareColonHit + '：';
      }
    }
    if (s.indexOf('\n') !== -1 || s.indexOf('  ') !== -1) {
      const wsNorm = s.replace(/\s+/g, ' ');
      if (wsNorm !== s) {
        const wsHit = dictLookupCore(wsNorm);
        if (typeof wsHit === 'string') return wsHit;
      }
    }
    return undefined;
  }

  let scanBodyFn = null;
  const I18N_OBS_OPTS = {
    childList: true,
    subtree: true,
    characterData: true,
    attributes: true,
    attributeFilter: ['title', 'aria-label', 'placeholder']
  };

  if (HAS_LOCALE_PACK) {
    function splitTopLevelSelectors(selStr) {
      const parts = [];
      let cur = '';
      let bracketDepth = 0;
      let parenDepth = 0;
      let quote = '';
      const s = String(selStr || '');
      for (let i = 0; i < s.length; i++) {
        const ch = s[i];
        if (quote) {
          cur += ch;
          if (ch === quote && s[i - 1] !== '\\') quote = '';
          continue;
        }
        if (ch === '"' || ch === "'") {
          quote = ch;
          cur += ch;
        } else if (ch === '[') {
          bracketDepth++;
          cur += ch;
        } else if (ch === ']') {
          if (bracketDepth > 0) bracketDepth--;
          cur += ch;
        } else if (ch === '(') {
          parenDepth++;
          cur += ch;
        } else if (ch === ')') {
          if (parenDepth > 0) parenDepth--;
          cur += ch;
        } else if (ch === ',' && bracketDepth === 0 && parenDepth === 0) {
          if (cur.trim()) parts.push(cur.trim());
          cur = '';
        } else {
          cur += ch;
        }
      }
      if (cur.trim()) parts.push(cur.trim());
      return parts;
    }

    const CONTAINER_IMMUTABLE_EXCLUDE_SELECTOR =
      'code, pre, kbd, samp, style, script, noscript, [data-markdown-root], [data-testid="user-message-content"], .agy-user-bubble, .monaco-editor, .monaco-diff-editor, .xterm, [data-uri^="file:"], [data-uri^="vscode-"], a.inline-pill[href^="file:"], a.inline-pill[href^="vscode-"], [data-testid="side-question-followup-user"], [data-testid="comment-card-text"], [data-testid="automation-name"], [data-testid="automation-instructions-text"], [data-testid="step-plan-item"], [data-testid="live-transcript"], [data-testid="voice-transcript-summary-lead"], [data-testid="voice-transcript-summary-point"], [data-testid="project-header"] span.truncate, #ag-live-metrics-pill, .ag-live-metrics-pill, [data-ag-metrics-pill], #ag-live-metrics-tooltip, #ag-token-nav-section, #ag-token-analytics-panel, #ag-ta-tooltip, [data-ag-token-ui], .msg-body, #raw, [data-testid="swarm-raw"], #swarm-title, #ag-sidebar-quota-wrap, #ag-sidebar-quota-btn, #ag-titlebar-quota-pill, #ag-quota-tooltip, #ag-quota-bar-card, [data-ag-quota-bar], [data-ag-quota-ui], [data-ag-font-ui], [data-ag-next-prompt-ui], [data-ag-enhance-ui], [data-ag-no-i18n]';
    const TEXT_IMMUTABLE_EXCLUDE_SELECTOR =
      'textarea, input, [contenteditable="true"], [data-testid="conversation-navigator-turn"], ' +
      CONTAINER_IMMUTABLE_EXCLUDE_SELECTOR;

    const immutableTextExclPartsSet = new Set(splitTopLevelSelectors(TEXT_IMMUTABLE_EXCLUDE_SELECTOR));
    const mergedExcludeParts = splitTopLevelSelectors(DEFAULT_EXCLUDE_I18N);
    const userExcludeParts = splitTopLevelSelectors(SELECTORS.excludeI18n);
    for (let i = 0; i < userExcludeParts.length; i++) {
      if (!mergedExcludeParts.includes(userExcludeParts[i])) {
        mergedExcludeParts.push(userExcludeParts[i]);
      }
    }
    const EXCLUDE_SELECTOR = mergedExcludeParts.join(', ');
    const DYNAMIC_TEXT_EXCLUDE_SELECTOR = mergedExcludeParts
      .filter((tok) => !immutableTextExclPartsSet.has(tok))
      .join(', ');
    const FORM_ATTR_EXCLUDE_SELECTOR = mergedExcludeParts
      .filter((tok) => {
        const low = tok.toLowerCase().replace(/\s+/g, '');
        return (
          low !== 'input' &&
          low !== 'textarea' &&
          low !== '[contenteditable="true"]' &&
          low !== "[contenteditable='true']" &&
          low !== '[contenteditable]' &&
          low !== '[data-testid="conversation-navigator-turn"]' &&
          low !== "[data-testid='conversation-navigator-turn']"
        );
      })
      .join(', ');

    function isFormAttrTarget(el) {
      return !!(
        el &&
        (el.tagName === 'INPUT' ||
          el.tagName === 'TEXTAREA' ||
          (el.getAttribute &&
            (el.getAttribute('contenteditable') === 'true' ||
              el.getAttribute('data-testid') === 'conversation-navigator-turn')))
      );
    }

    const immutableTextExclCache = new WeakMap();
    const immutableContainerExclCache = new WeakMap();

    // 预编译模块级正则常量，消除热路径重复编译与二次匹配
    const RE_HAS_CJK = /[\u4e00-\u9fa5]/;
    const RE_PURE_ALPHA = /^\s*[a-zA-Z]+\s*$/;
    const RE_HAS_ALPHA = /[a-zA-Z]/;
    const RE_REL_TIME = /^(\d+)\s*(s|sec|secs|m|min|mins|h|hr|hrs|d|w|mo|y|yr|yrs)\s+ago$/i;
    const REL_UNIT_MAP = {
      s: '秒',
      sec: '秒',
      secs: '秒',
      m: '分钟',
      min: '分钟',
      mins: '分钟',
      h: '小时',
      hr: '小时',
      hrs: '小时',
      d: '天',
      w: '周',
      mo: '个月',
      y: '年',
      yr: '年',
      yrs: '年'
    };
    const UNIT_MAP_SHORT = { s: '秒', m: '分钟', h: '小时', d: '天', w: '周', mo: '个月', y: '年', yr: '年' };
    const NAMED_PERIOD_MAP = { weekly: '每周', daily: '每日', monthly: '每月' };
    const MONTH_SHORT_MAP = {
      jan: 1,
      feb: 2,
      mar: 3,
      apr: 4,
      may: 5,
      jun: 6,
      jul: 7,
      aug: 8,
      sep: 9,
      oct: 10,
      nov: 11,
      dec: 12
    };
    // 客户端 main.js ($Q 权限编辑器) 在 onBlur 中硬编码判断 relatedTarget.getAttribute("aria-label") === "Cancel"
    const SKIP_ARIA_LABEL_VALUES = new Set([
      'Cancel',
      ...(Array.isArray(SELECTORS.skipAriaLabels) ? SELECTORS.skipAriaLabels.filter((x) => typeof x === 'string' && x) : [])
    ]);

    const RE_PCT_LEFT = /^(<?\d+(?:\.\d+)?)%\s*left$/i;
    const RE_WINDOW_LIMIT_COMBINED = /^(\d+)\s*([smhd])\s+limit,\s*resets in\s+(.+)$/i;
    const RE_WINDOW_LIMIT = /^(\d+)\s*([smhd])\s+limit$/i;
    const RE_NAMED_LIMIT_RESETS = /^(Weekly|Daily|Monthly)\s+limit,\s*resets in\s+(.+)$/i;
    const RE_RESETS_IN = /^Resets in\s+(.+)$/i;
    const RE_SEARCH_GOOGLE = /^Search Google for "(.+)"$/;
    const RE_UPDATED_AT =
      /^Updated\s+(?:((?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\s+\d{1,2}|\d{1,2}月\d{1,2}日),\s*)?((?:上午|下午)?\s*\d{1,2}:\d{2}(?:\s*[AP]M)?)$/;

    const RE_FILES_CHANGED = /^(\d+)\s+files?\s+changed$/i;
    const RE_TOOLS = /^(\d+)\s+tools?$/i;
    const RE_DEMOTED = /^(\d+)\s+demoted$/i;
    const RE_EXCLUDED = /^(\d+)\s+excluded$/i;
    const RE_TOOLS_EXCLUDED = /^(\d+)\s+tools?\s+excluded$/i;
    const RE_ACTIVE_CONVS = /^(\d+)\s+active\s+conversations?$/i;
    const RE_ARCHIVED_CONVS = /^(\d+)\s+archived\s+conversations?$/i;
    const RE_PINNED_COUNT = /^(\d+)\s+pinned(?:\s+tabs?)?$/i;
    const RE_MODELS_SELECTED = /^(\d+)\s+models?\s+selected$/i;
    const RE_BROWSER_STEPS = /^(\d+)\s+browser\s+steps?$/i;
    const RE_MEDIA_ATTACHMENTS = /^(\d+)\s+(image|audio|video)\s+attachments?$/i;
    const RE_ATTACHMENTS_COUNT = /^(\d+)\s+attachments?$/i;
    const RE_IMAGES_COUNT = /^(\d+)\s+images?$/i;
    const RE_COMMENTS_COUNT = /^(\d+)\s+comments?$/i;
    const RE_SIDE_QUESTIONS_COUNT = /^(\d+)\s+side\s+questions?$/i;
    const RE_RESUME_COMMENT_DRAFTS = /^Resume\s+(\d+)\s+comment\s+drafts?$/i;
    const RE_VIEW_SIDE_QUESTIONS = /^View\s+(\d+)\s+side\s+questions?$/i;
    const RE_SIDE_QUESTION_TITLE = /^Side\s+Question:\s*(.+)$/i;
    const RE_OPENS_EXT_LINK = /^Opens\s+external\s+link:\s*(.+)$/i;
    const RE_OPEN_CONV_ID = /^Open\s+conversation\s+([0-9a-f-]{8,36})$/i;
    const RE_OPEN_PLUGIN_NAME = /^Open\s+the\s+([^\r\n]{1,80}?)\s+plugin$/i;
    const RE_EDIT_SIDE_Q_TITLE = /^Edit\s+side\s+question\s+title:\s*(.+)$/i;
    const RE_CONNECTED_TO_HOST = /^Connected\s+to\s+([^\r\n]{1,120})$/;

    // Swarm 侧车专属动态规则（仅在 IS_SWARM_PLUGIN_FRAME 下生效，主窗口零开销零误伤）
    const RE_SWARM_NUM_OF_NUM = /^(\d+)\s+of\s+(\d+)$/i;
    const RE_SWARM_N_OF_M_DONE = /^(\d+)\s+of\s+(\d+)\s+done$/i;
    const RE_SWARM_OVER_DUR = /^over\s+([<0-9smhd]+(?:\s+\d+[smhd])*)$/i;
    const RE_SWARM_HIVE_COORD_DONE = /^Coordinator\s*·\s*(\d+)\s+of\s+(\d+)\s+done$/i;
    const RE_SWARM_HIVE_GROUP_TIP = /^(Working|Waiting|Resting|Blocked|Stuck|Done)\s*·\s*(\d+)\s*·\s*(.+)$/i;
    const RE_SWARM_HIVE_AGENT_TIP =
      /^(@[A-Za-z0-9._-]+)\s*·\s*(?:(Task)\s*·\s*)?(Resting|Working|Waiting|Blocked|Stuck|Done|Killed)$/i;
    const RE_SWARM_MSG_ARIA =
      /^([A-Za-z0-9._-]+)\s+to\s+([A-Za-z0-9._-]+(?:\s*,\s*[A-Za-z0-9._-]+)*),\s*(\d{1,2}:\d{2}(?:\s*[AP]M)?)$/i;
    const RE_SWARM_CHIP_TIP =
      /^([^\r\n]+?)\n(Click to hide from the board|Hidden from the board; click to show)$/;
    const RE_SWARM_WAITING_ON = /^Waiting\s+on\s+(@?\S+)$/i;
    const RE_SWARM_N_WAITING_ON = /^(\d+)\s+waiting\s+on\s+(@\S+)$/i;
    const RE_SWARM_N_STUCK = /^(\d+)\s+stuck$/i;
    const RE_SWARM_N_NEEDS_YOU = /^(\d+)\s+needs?\s+you$/i;
    const RE_SWARM_N_THREADS_OPEN = /^(\d+)\s+threads?\s+open$/i;
    const RE_SWARM_N_ACTIVE = /^(\d+)\s+active$/i;
    const RE_SWARM_LAST_SEEN = /^last\s+seen\s+(\d+)\s*(m|h|d)\s+ago$/i;
    const RE_SWARM_NOW_FRAC = /^Now\s*·\s*(\d+)\s*\/\s*(\d+)$/i;
    const RE_SWARM_READ_SEQ = /^read\s+#(\d+)(?:\s*·\s*updated\s+(.+))?$/i;
    const RE_SWARM_PAUSED_REASON = /^paused:\s*(quota|error)$/i;
    const RE_SWARM_OV_NOTES = /^overview\s*·\s*from\s+the\s+narrator['\u2019]s\s+notes(?:\s*·\s*(.+))?$/i;
    const RE_SWARM_YOU_SUFFIX = /^([A-Za-z0-9._-]+)\s+\(you\)$/;
    const RE_SWARM_FROM_OPT = /^From\s+([A-Za-z0-9._-]+)$/;
    const RE_SWARM_TO_OPT = /^To\s+(@?[A-Za-z0-9._-]+)$/;
    const RE_SWARM_LIVE_TIP = /^(Thinking|Latest action):\s*([\s\S]+)$/;
    const RE_SWARM_RUNS_ON = /^Runs\s+on\s+(.+)$/i;
    const RE_SWARM_NARRATOR_READ = /^Narrator\s+read\s+up\s+to\s+#(\d+)\s+of\s+(\d+)$/i;
    const RE_SWARM_POSTS_SINCE_UPD = /^(\d+)\s+posts?\s+since\s+the\s+view\s+was\s+updated$/i;
    const RE_SWARM_NARRATOR_FAILED_TIP = /^The\s+narrator['\u2019]s\s+last\s+step\s+failed:\s*(.+)$/i;
    const RE_SWARM_POSTED_IN_CH = /^Posted\s+in\s+#([^\s;]+);\s*click\s+to\s+show\s+only\s+#\1$/i;
    const RE_SWARM_GOTO_SEQ = /^Go\s+to\s+#(\d+)(?:\s*\((.+)\))?$/i;
    const RE_SWARM_TPROG_DONE = /^(.+?)\s+done$/i;
    const RE_INSTALLED_COUNT = /^(\d+)\s+installed$/i;
    const RE_ACCOUNTS_COUNT = /^(\d+)\s+accounts?$/i;
    const RE_UPDATES_COUNT = /^(\d+)\s+updates?$/i;
    const RE_PROJECTS_COUNT = /^(\d+)\s+projects?$/i;
    const RE_CALLS_MB = /^(\d+)\s+calls?\s*·\s*([\d.]+\s*MB)$/i;
    const RE_TASKS_DONE = /^(\d+)\s+of\s+(\d+)\s+tasks?\s+done$/i;
    const RE_POSTS_COUNT = /^(\d+)\s+posts?$/i;
    const RE_MEMBERS_COUNT = /^(\d+)\s+members?$/i;
    const RE_MCP_FAILED_START = /^(\d+)\s+MCP servers?\s+failed to start$/i;
    const RE_UP_NEXT_COUNT = /^Up next\s*·\s*(\d+)$/i;
    const RE_USES_LOCAL_CLONE = /^Uses your local clone,\s+([^\r\n]{1,100})$/;
    const RE_PLUS_ATTACHMENTS = /^\+(\d+)\s+attachments?$/i;
    const RE_PLUS_MORE = /^\+(\d+)\s+more(\s*\(Show all\))?$/i;
    const RE_SEE_ALL = /^See all\s*\((\d+)\)$/i;
    const RE_SHOW_BREAKDOWNS = /^Show\s+(\d+)\s+breakdowns?$/i;
    const RE_SHOW_MORE_SUBAGENTS = /^Show\s+(\d+)\s+more\s+subagents?$/i;
    const RE_SWARM_WORKER_ROLE = /^Swarm\s+Worker\s*\(([^()\r\n]{1,100})\)(?:\s*\(([^()\r\n]{1,40})\))?$/i;
    const RE_OPEN_SUBAGENT = /^Open\s+Subagent:\s*(.+)$/i;
    const RE_INVOKED_SUBAGENT = /^Invoked\s+subagent:\s*(.+)$/i;
    const RE_BROWSER_TASK = /^Browser\s+task:\s*(.+)$/i;
    const RE_SUBAGENTS_COUNT = /^(\d+)\s+subagents?$/i;
    const RE_ITEMS_RUNNING_BLOCKED = /^(\d+)\s+(?:(subagents\/tasks|subagents?|tasks?)\s+)?(running|blocked)$/i;
    const RE_STEP_PLAN_CHIP =
      /^(\d+\/\d+)\s+steps?(?:\s*·\s*(\d+)\s+failed)?(?:\s*·\s*(\d+)\s+skipped)?(?:\.\s*(Show|Hide)\s+plan)?$/i;
    const RE_ARIA_BREADCRUMB_ENTITY = /^(Project|Conversation):\s*(.+)$/i;
    const RE_TODAY_YESTERDAY_TIME = /^(Today|Yesterday)\s+(\d{1,2}:\d{2}(?:\s*[AP]M)?)$/i;
    const RE_PAREN_SUBAGENTS = /^\((\d+)\s+subagents?\)$/i;
    const RE_ARIA_PANE_HEADER = /^(.+?)\s+header$/i;
    const RE_SHOW_EARLIER_STEPS = /^Show\s+(\d+)\s+earlier\s+steps?$/i;
    const RE_SORT_FILTER_ACTIVE = /^Sort and filter conversations\s*\((\d+)\s+active\)$/i;
    const RE_STILL_THINKING_SEC = /^Still thinking,\s*(\d+)\s*seconds?$/i;
    const RE_MARKED_READ = /^Marked\s+(\d+)\s+conversations?\s+as\s+read$/i;
    const RE_ZIPPING_FOLDER = /^Zipping\s+(.+?)(?:…|\.\.\.)$/i;
    const RE_PERM_DELETE = /^Permanently delete\s+(.*)\s+including\s+(\d+)\s+active\s+conversations\.?$/i;
    const RE_WORKED_FOR_UPDATES = /^Worked for\s+([<0-9smhd\s]+?)\s*·\s*(\d+)\s+updates?$/i;
    const RE_WORKED_FOR = /^Worked for\s+([<0-9smhd]+(?:\s+\d+[smhd])*)$/i;
    const RE_WAITING_CMD_SEC = /^Waiting for command completion\s*\(up to\s+(\d+)\s+seconds?\)$/i;
    const RE_HOME_HEY_NAME = /^Hey\s+([^\r\n]{1,40}?),\s+what should we build today\?$/i;
    const RE_HOME_WELCOME_NAME = /^Welcome back,\s*([^\r\n]{1,40}?)\.\s+Where should we pick up\?$/i;
    const RE_HOME_GOOD_SEE_NAME = /^Good to see you,\s*([^\r\n]{1,40}?)\.\s+What['\u2019]s next\?$/i;
    const RE_WORK_LOCALLY_ON = /^Work locally on\s+([^\r\n]{1,80})$/;
    const RE_WORK_IN_TARGET = /^Work in\s+(?!a New Worktree$)([^\r\n]{1,80})$/;
    const RE_WORKTREE_FROM = /^Worktree from\s+([^\r\n,]{1,80}?)(?:,\s*and reuse\s+([^\r\n]{1,80}))?$/;
    const RE_AUTO_FIG_WORKSPACE =
      /^Automatically create a new\s+(Fig|Piper|JJ)\s+workspace when the conversation starts(?:,\s*Worktree from\s+([^\r\n,]{1,80}?))?(?:,\s*and reuse\s+([^\r\n]{1,80}))?$/;
    const RE_THOUGHT_FOR = /^Thought for\s+([<0-9smhd]+(?:\s+\d+[smhd])*)$/i;
    const RE_THINKING_FOR = /^Thinking for\s+([<0-9smhd]+(?:\s+\d+[smhd])*)$/i;
    const RE_USING_BROWSER_SEC = /^Using browser\s*\((\d+)s\)$/i;
    const RE_RUNNING_FOR = /^Running\s+for\s+([<0-9smhd]+(?:\s+\d+[smhd])*)$/i;
    const RE_KEY_QUEUES_AFTER = /^(\S+)\s+Queues after the turn$/i;
    const RE_KEY_SENDS_IMMEDIATELY = /^(\S+)\s+Sends immediately$/i;
    const RE_KEY_EMPTY_NEXT_QUEUE = /^(\S+)\s+On empty prompt,\s*sends next in queue$/i;
    const RE_EPHEMERAL_SUMMARY =
      /^(Explored(?:\s+(?:\d+\s+)?(?:files?|artifacts?)(?:\s+and\s+(?:\d+\s+)?(?:files?|artifacts?))?)?|Ran\s+(?:\d+\s+)?commands?|Edited(?:\s+(?:\d+\s+)?(?:files?|artifacts?)(?:\s+and\s+(?:\d+\s+)?(?:files?|artifacts?))?)?)(?:,\s*(explored(?:\s+(?:\d+\s+)?(?:files?|artifacts?)(?:\s+and\s+(?:\d+\s+)?(?:files?|artifacts?))?)?|ran\s+(?:\d+\s+)?commands?|edited(?:\s+(?:\d+\s+)?(?:files?|artifacts?)(?:\s+and\s+(?:\d+\s+)?(?:files?|artifacts?))?)?))*$/i;
    const EPHEMERAL_CLAUSE_MAP = {
      explored: '已探索',
      'explored file': '已探索文件',
      'explored files': '已探索文件',
      'explored artifact': '已探索 Artifact',
      'explored artifacts': '已探索 Artifact',
      'explored file and artifact': '已探索文件与 Artifact',
      'explored files and artifact': '已探索文件与 Artifact',
      'explored file and artifacts': '已探索文件与 Artifact',
      'explored files and artifacts': '已探索文件与 Artifact',
      'ran command': '已运行命令',
      'ran commands': '已运行命令',
      edited: '已编辑',
      'edited file': '已编辑文件',
      'edited files': '已编辑文件',
      'edited artifact': '已编辑 Artifact',
      'edited artifacts': '已编辑 Artifact',
      'edited file and artifact': '已编辑文件与 Artifact',
      'edited files and artifact': '已编辑文件与 Artifact',
      'edited file and artifacts': '已编辑文件与 Artifact',
      'edited files and artifacts': '已编辑文件与 Artifact'
    };
    const RE_EPHEMERAL_COUNT_CLAUSE = /^(explored|edited|ran)\s+(\d+)\s+(files?|artifacts?|commands?)$/i;
    function translateEphemeralClause(clause) {
      const low = clause.trim().toLowerCase();
      if (EPHEMERAL_CLAUSE_MAP[low]) return EPHEMERAL_CLAUSE_MAP[low];
      const mCount = low.match(RE_EPHEMERAL_COUNT_CLAUSE);
      if (mCount) {
        const vMap = { explored: '已探索', edited: '已编辑', ran: '已运行' };
        const nMap = {
          file: '个文件',
          files: '个文件',
          artifact: '个 Artifact',
          artifacts: '个 Artifact',
          command: '条命令',
          commands: '条命令'
        };
        return vMap[mCount[1]] + ' ' + mCount[2] + ' ' + nMap[mCount[3]];
      }
      return clause.trim();
    }
    const RE_EPHEMERAL_ACTIVE = /^(Editing|Reading|Listing|Searching)\s+(.+)$/;
    const EPHEMERAL_VERB_MAP = {
      Editing: '正在编辑',
      Reading: '正在读取',
      Listing: '正在列出',
      Searching: '正在搜索'
    };
    const EPHEMERAL_NOUN_MAP = {
      file: '文件',
      files: '文件',
      artifact: 'Artifact',
      artifacts: 'Artifact',
      'file and artifact': '文件与 Artifact',
      'files and artifact': '文件与 Artifact',
      'file and artifacts': '文件与 Artifact',
      'files and artifacts': '文件与 Artifact'
    };
    function joinZhVerbNoun(verbZh, nounZh) {
      return /^[A-Za-z0-9]/.test(nounZh) ? verbZh + ' ' + nounZh : verbZh + nounZh;
    }
    const RE_RUNNING_CMD = /^Running\s+(?!commands?\b|processes\b|for\b|\(Dev\b)(.+)$/;
    const RE_DELETED_RECORDINGS = /^Deleted\s+(\d+)\s+recordings?\s*\(([\d.]+\s*MB)\)$/i;
    const RE_DELETE_RECORDINGS_CONFIRM =
      /^This deletes\s+(\d+)\s+call recordings?\s*\(([\d.]+\s*MB)\)\s+from your machine\.\s*You can't undo this\.$/i;
    const RE_USED_LIMIT = /^You have used (some|all|most) of your (weekly|5-hour|five-hour|daily) limit,?\s*it will fully refresh in (.*)\.?$/i;
    const RE_NOT_USED_LIMIT = /^You have not used any of your (weekly|5-hour|five-hour|daily) limit\.?$/i;
    const RE_MODEL_OFFLOAD_DESC =
      /^([A-Za-z0-9 .+-]+?)\s+that may offload routine steps to\s+([A-Za-z0-9 .+-]+?)\.\s*Same\s+([A-Za-z0-9 .+-]+?)-level quality,\s*fewer tokens used\.?$/i;
    const RE_MODEL_REMOVED_ON = /^(.+?)\s+will be removed from Antigravity on\s+(.+?)\.?$/i;
    const RE_MODEL_PERIOD_LIMIT =
      /^(Gemini\b[\w .+-]*?|Claude\b[\w .+-]*?|GPT\b[\w .+-]*?|Orchestrator\b[\w .+()-]*?)\s+(Weekly|Daily|Monthly)\s+Limit$/i;
    const RE_YOUR_PLAN = /^Your plan:\s*([^\r\n]{1,80})$/i;
    const RE_BG_TASKS_COUNT = /^(\d+)\s+background\s+tasks?$/i;
    const RE_WAITING_ON_YOU_COUNT = /^(\d+)\s+waiting\s+on\s+you$/i;
    const RE_ALLOW_PLUGIN_TO = /^Allow (this plugin|the [^\r\n?]{1,80} plugin) to ([^\r\n?]{1,140})\?$/;
    const RE_DISMISS_COLON = /^Dismiss(ed)?:\s*(.+)$/;
    const RE_REVOKE_COLON = /^Revoke(\s+all)?:\s*(.+)$/;
    const RE_RESOLVED_QUOTED = /^Resolved\s+["\u201c](.+)["\u201d]$/;
    const RE_ARIA_PLUGIN_THEME_APPLY = /^(Applied|Apply)\s+([^\r\n]{1,80})$/;
    const RE_AVAILABLE_AI_CREDITS = /^Available AI Credits:\s*([^\r\n]{1,40})$/i;
    const RE_EXITED_CODE_ONLY = /^Exited with code\s+(-?\d+)(\.)?$/i;
    const RE_SUMMARY_EXITED_CODE = /^([^\r\n]{1,220}?)\s*·\s*Exited with code\s+(-?\d+)$/;
    const RE_QUOTA_RESET_SWITCH =
      /^Your quota for\s+(.+?)\s+will reset on\s+(.+?)\.\s*Switch to another available model to continue\.?$/i;
    const RE_QUOTA_REACHED_SWITCH =
      /^Your quota for\s+(.+?)\s+has been reached\.\s*Switch to another available model to continue\.?$/i;
    const RE_NEED_CREDITS_MODEL =
      /^You need\s+(?:at least\s+(\d+)|more)\s+AI Credits to send messages\.\s*To continue using\s+(.+?)\s+now,\s*purchase more AI Credits\.(?:\s*Your plan's baseline quota will refresh on\s+(.+?)\.)?(?:\s*To continue using this model now,\s*enable AI Credit overages\.)?$/i;
    const RE_BASELINE_QUOTA_REFRESH = /^Your plan's baseline quota will refresh on\s+(.+?)\.?$/i;
    const RE_ARIA_BRANCH = /^Branch, current:\s*(.*)$/i;
    const RE_ARIA_PROJECT = /^Select project(?:, current)?:\s*(.*)$/i;
    const RE_ARIA_LOCATION = /^(?:Where the agent runs, current|Select location(?:, current)?):\s*(.*)$/i;
    const RE_ARIA_VERSION = /^Version\s+(\d+(?:\.\d+)+(?:-[0-9A-Za-z.-]+)?(?:\s*·\s*[^\r\n]{1,32})?)$/i;
    const RE_ARIA_MODEL = /^(?:Select model|Model(?:\s+selector)?)(?:,\s*current)?:\s*(.*)$/i;
    const RE_ARIA_PERM_SEL =
      /^(?:(?:Permission mode|Agent permissions preset)\s+selector(?:,\s*current)?|(?:Permission mode|Agent permissions preset),\s*current):\s*(.*)$/i;
    const RE_ARIA_PERM_FIXED =
      /^(?:Permission mode|Agent permissions preset):\s*(.+?)(?:\s*,\s*(.+?)|\s+\((cannot be changed[^)]*)\))?$/i;
    const RE_ARIA_TURN = /^(?:Conversation turn\s+(\d+)\s+by\s+(User|Agent|Assistant)|Turn\s+(\d+)\s+of\s+(\d+))$/i;
    const RE_ARIA_GOTO_TURN = /^Go to turn\s+(\d+)\s+of\s+(\d+)$/i;
    const RE_ARIA_LOAD_OLDER = /^(?:Load\s+(\d+)\s+older\s+turns?.*|(Load|No more) older messages,\s*showing\s+(\d+)\s+of\s+(\d+))$/i;
    const RE_EFFORT_SUFFIX =
      /^(.*?)\s*(?:\((Extra\s+High|Minimal|Low|Medium|High|Extra|XHigh|Max)(?:\s+thinking)?\)|\b(Extra\s+High|Minimal|Low|Medium|High|Extra|XHigh|Max))(?:\s*·\s*(.+))?\s*$/i;
    const EFFORT_MAP = { minimal: '最低', low: '低', medium: '中', high: '高', extra: '超高', 'extra high': '超高', xhigh: '超高', max: '最高' };
    const MONTH_FULL_MAP = {
      january: 1,
      february: 2,
      march: 3,
      april: 4,
      may: 5,
      june: 6,
      july: 7,
      august: 8,
      september: 9,
      october: 10,
      november: 11,
      december: 12
    };

    function formatEnglishDateZh(dateStr) {
      const s = String(dateStr || '').trim().replace(/\.$/, '');
      const m = s.match(/^([A-Za-z]+)\s+(\d{1,2})(?:,\s*(\d{4}))?$/);
      if (m) {
        const mon = MONTH_FULL_MAP[m[1].toLowerCase()] || MONTH_SHORT_MAP[m[1].slice(0, 3).toLowerCase()];
        if (mon) return (m[3] ? m[3] + ' 年 ' : '') + mon + ' 月 ' + m[2] + ' 日';
      }
      return s + ' ';
    }

    function formatCompactDurationZh(str) {
      const s = String(str || '').trim();
      if (s === '<1m' || s === '< 1m') return '不到 1 分钟';
      return s
        .replace(/(\d+)\s*d\b/gi, '$1 天')
        .replace(/(\d+)\s*h\b/gi, '$1 小时')
        .replace(/(\d+)\s*m\b/gi, '$1 分钟')
        .replace(/(\d+)\s*s\b/gi, '$1 秒')
        .replace(/\s+/g, ' ')
        .trim();
    }

    function formatUpdatedAtZh(datePart, timePart) {
      if (!datePart) return '更新于 ' + timePart.trim();
      const mEnDate = datePart.trim().match(/^([A-Za-z]{3})\s+(\d{1,2})$/);
      if (mEnDate) {
        const mNum = MONTH_SHORT_MAP[mEnDate[1].toLowerCase()];
        if (mNum) {
          return '更新于 ' + mNum + '月' + mEnDate[2] + '日 ' + timePart.trim();
        }
      }
      return '更新于 ' + datePart.trim() + ' ' + timePart.trim();
    }

    const EXEMPT_POPUP_SELECTOR =
      '[role="menu"], [role="dialog"], [role="listbox"], [data-radix-popper-content-wrapper], [data-floating-ui-portal], [data-slot$="-content"], [data-base-ui-portal] > *, [data-hover-card-popup]';

    function isExemptSubtree(el) {
      if (USER_EXEMPT_POPUPS.size === 0 || !el || typeof el.closest !== 'function') return false;
      if (el.closest('[data-testid="model-quota-plan-footer"]') || el.closest('[data-testid="context-usage-panel"]')) {
        return false;
      }
      if (USER_EXEMPT_POPUPS.has('quota') && el.closest('[data-testid="model-quota-panel"]')) {
        return true;
      }
      const popup = el.closest(EXEMPT_POPUP_SELECTOR);
      if (!popup) return false;
      const txt = popup.textContent || '';
      if (
        USER_EXEMPT_POPUPS.has('addcontext') &&
        (txt.includes('Add Context') || txt.includes('添加上下文')) &&
        (txt.includes('Files') || txt.includes('Folders') || txt.includes('Mentions') || txt.includes('文件') || txt.includes('目录'))
      ) {
        return true;
      }
      if (
        USER_EXEMPT_POPUPS.has('quota') &&
        (txt.includes('Weekly limit') || txt.includes('5h limit') || txt.includes('每周限额') || txt.includes('5 小时限额')) &&
        !txt.includes('Appearance') &&
        !txt.includes('外观')
      ) {
        return true;
      }
      return false;
    }

    function isToastMarkdownRoot(el) {
      return !!(
        el &&
        el.nodeType === 1 &&
        el.matches &&
        el.matches('[data-markdown-root]') &&
        typeof el.closest === 'function' &&
        el.closest('[data-testid="toast-notification"]')
      );
    }

    function isExcludedElement(el, batchSafeSet) {
      if (!el || el.nodeType !== 1) return true;
      if (immutableTextExclCache.get(el) === true) return true;
      if (isExemptSubtree(el)) return true;
      if (batchSafeSet && batchSafeSet.has(el)) return false;
      if (typeof el.closest === 'function') {
        const immHit = el.closest(TEXT_IMMUTABLE_EXCLUDE_SELECTOR);
        if (immHit) {
          if (
            isToastMarkdownRoot(immHit) &&
            !(immHit.parentElement && immHit.parentElement.closest(TEXT_IMMUTABLE_EXCLUDE_SELECTOR))
          ) {
            // Toast 通知（isMarkdown: true）使用 [data-markdown-root] 包裹标题与正文，放行其文本汉化（仍保留内层 code/pre/style 排除）
          } else {
            if (el.isConnected) immutableTextExclCache.set(el, true);
            return true;
          }
        }
      }
      if (DYNAMIC_TEXT_EXCLUDE_SELECTOR && typeof el.closest === 'function' && el.closest(DYNAMIC_TEXT_EXCLUDE_SELECTOR)) {
        return true;
      }
      if (batchSafeSet) batchSafeSet.add(el);
      return false;
    }

    const MARKDOWN_UI_ATTR_SELECTOR =
      'button[aria-label], button[title], [role="region"][aria-label], span[aria-label^="Opens external link:"]';

    function isMarkdownChromeAttrTarget(el) {
      return !!(
        el &&
        el.nodeType === 1 &&
        el.matches &&
        el.matches(MARKDOWN_UI_ATTR_SELECTOR) &&
        el.closest('[data-markdown-root]') &&
        !el.closest('pre, code, .monaco-editor, .monaco-diff-editor, .xterm')
      );
    }

    function canTranslateElementAttrs(el, batchSafeSet) {
      if (!el || el.nodeType !== 1) return false;
      if (isExemptSubtree(el)) return false;
      if (isMarkdownChromeAttrTarget(el)) return true;
      if (isFormAttrTarget(el)) {
        if (immutableContainerExclCache.get(el) === true) return false;
        if (typeof el.closest === 'function' && el.closest(CONTAINER_IMMUTABLE_EXCLUDE_SELECTOR)) {
          if (el.isConnected) immutableContainerExclCache.set(el, true);
          return false;
        }
        return FORM_ATTR_EXCLUDE_SELECTOR && typeof el.closest === 'function' ? !el.closest(FORM_ATTR_EXCLUDE_SELECTOR) : true;
      }
      return !isExcludedElement(el, batchSafeSet);
    }

    function isInHeaderOrBreadcrumb(el) {
      return !!(el && el.closest && el.closest('header, [data-testid="breadcrumb-segment"]'));
    }

    const SUBAGENT_BUILTIN_LABEL_MAP = {
      subagent: '子 Agent',
      'browser subagent': '浏览器子 Agent',
      'browser task': '浏览器任务',
      'research subagent': '调研子 Agent',
      'swarm worker': '蜂群协作者'
    };

    function translateSubagentLabel(rawLabel) {
      const s = String(rawLabel || '').trim();
      if (!s) return s;
      const mapped = SUBAGENT_BUILTIN_LABEL_MAP[s.toLowerCase()];
      if (mapped) return mapped;
      if (RE_SWARM_WORKER_ROLE.test(s)) {
        return s.replace(RE_SWARM_WORKER_ROLE, (_, name, suffix) =>
          suffix ? '蜂群协作者 (' + name + ') (' + suffix + ')' : '蜂群协作者 (' + name + ')'
        );
      }
      return s;
    }

    function formatStepPlanChipZh(m) {
      let out = m[1] + ' 步';
      if (m[2]) out += ' · ' + m[2] + ' 失败';
      if (m[3]) out += ' · ' + m[3] + ' 跳过';
      if (m[4]) out += '。' + (/^hide$/i.test(m[4]) ? '隐藏计划' : '显示计划');
      return out;
    }

    function isUserEntityBreadcrumbText(el) {
      if (!el || !el.closest) return false;
      const seg = el.closest('[data-testid="breadcrumb-segment"]');
      if (!seg) return false;
      const rawAria = seg.getAttribute('data-ag-orig-aria-label') || seg.getAttribute('aria-label') || '';
      if (/^(?:Project|Conversation|项目|对话)[:：]/i.test(rawAria)) return true;
      const href = seg.getAttribute('href') || '';
      return href.startsWith('/c/') || href.startsWith('/p/');
    }

    function computeTextTranslation(raw, contextEl, textNode = null, skipExemptCheck = false) {
      if (!raw) return null;
      if (!skipExemptCheck && contextEl && isExemptSubtree(contextEl)) return null;
      const trimmed = raw.trim();
      if (!trimmed) return null;
      if (isUserEntityBreadcrumbText(contextEl)) return null;

      if (contextEl && typeof contextEl.closest === 'function' && contextEl.closest('[data-testid="context-usage-panel"]')) {
        if (trimmed === 'Conversation') return raw.replace(trimmed, () => '对话内容');
        if (trimmed === 'Free') return raw.replace(trimmed, () => '剩余可用');
        if (trimmed === '% used') return raw.replace(trimmed, () => '% 已用');
        if (trimmed === 'of') return raw.replace(trimmed, () => '/');
        if (trimmed === 'tokens') return raw.replace(trimmed, () => 'Token');
      }
      if (trimmed === 'Key' && contextEl && typeof contextEl.closest === 'function' && contextEl.closest('[data-testid="credential-modal"]')) {
        return raw.replace(trimmed, () => '变量名');
      }
      if (contextEl && typeof contextEl.closest === 'function' && contextEl.closest('[data-testid="toast-notification"]')) {
        if (trimmed === 'View archived in the sidebar (') return raw.replace(trimmed, () => '在侧边栏查看已归档内容（');
        if (trimmed === 'Customize Sidebar).') return raw.replace(trimmed, () => '自定义侧边栏）。');
        if (trimmed === 'menu).') return raw.replace(trimmed, () => '菜单）。');
      }

      // 1. 无原型静态词典 O(1) 精确/归一化匹配（附句尾句号自动回退；函数式 replace 防止 $&/$1 二次展开）
      let replacement = dictLookup(trimmed);
      if (typeof replacement !== 'string' && trimmed.endsWith('.')) {
        const withoutDot = dictLookup(trimmed.slice(0, -1));
        if (typeof withoutDot === 'string') {
          replacement = withoutDot.endsWith('。') ? withoutDot : withoutDot + '。';
        }
      }
      if (typeof replacement === 'string') {
        if (RE_HAS_CJK.test(replacement) && RE_PURE_ALPHA.test(raw)) {
          return replacement;
        }
        return raw.replace(trimmed, () => replacement);
      }

      // 2. 快速短路：不含任何英文字母或属全局豁免词直接跳过动态正则
      if (!RE_HAS_ALPHA.test(trimmed) || isExemptKey(trimmed)) return null;
      const trimmedForRe =
        trimmed.indexOf('\u2019') !== -1 || trimmed.indexOf('\u2018') !== -1
          ? trimmed.replace(RE_CURLY_APOS, "'")
          : trimmed;
      if (USER_EXEMPT_REGEXES.length > 0) {
        for (let i = 0; i < USER_EXEMPT_REGEXES.length; i++) {
          if (USER_EXEMPT_REGEXES[i].test(trimmedForRe)) return null;
        }
      }

      // 2.8 V10 融合：执行首字符分桶安全动态正则引擎（自动兼容弯撇号 ’/‘，保留 V9 原版动态时间如 5m 前）
      if (trimmedForRe.length <= 260 && !RE_HAS_CJK.test(trimmedForRe)) {
        const v9First = trimmedForRe[0];
        let v9Hit = null;
        if (v9First >= '0' && v9First <= '9') {
          v9Hit = applyV9RegexBucket(trimmedForRe, V9_DIGIT_REGEXES);
        }
        if (v9Hit === null && V9_REGEX_BUCKETS[v9First]) {
          v9Hit = applyV9RegexBucket(trimmedForRe, V9_REGEX_BUCKETS[v9First]);
        }
        if (v9Hit === null) {
          v9Hit = applyV9RegexBucket(trimmedForRe, V9_FALLBACK_REGEXES);
        }
        if (v9Hit !== null && v9Hit !== trimmedForRe) {
          return raw.replace(trimmed, () => v9Hit);
        }
      }

      // 3. 首字符 O(1) 分流动态正则匹配
      const c0 = trimmed.charCodeAt(0);
      if (c0 === 60) {
        // 以 '<' 开头（如 '<1% left'）
        if (RE_PCT_LEFT.test(trimmed)) return raw.replace(RE_PCT_LEFT, '$1% 剩余');
      } else if (c0 >= 48 && c0 <= 57) {
        // 以数字 '0'-'9' 开头
        if (RE_PCT_LEFT.test(trimmed)) return raw.replace(RE_PCT_LEFT, '$1% 剩余');
        const mWinComb = trimmed.match(RE_WINDOW_LIMIT_COMBINED);
        if (mWinComb) {
          const u = UNIT_MAP_SHORT[mWinComb[2].toLowerCase()] || mWinComb[2];
          return raw.replace(trimmed, () => mWinComb[1] + ' ' + u + '限额，' + formatCompactDurationZh(mWinComb[3]) + '后重置');
        }
        const mWin = trimmed.match(RE_WINDOW_LIMIT);
        if (mWin) {
          const u = UNIT_MAP_SHORT[mWin[2].toLowerCase()] || mWin[2];
          return raw.replace(trimmed, () => mWin[1] + ' ' + u + '限额');
        }
        if (RE_UPDATES_COUNT.test(trimmed)) return raw.replace(RE_UPDATES_COUNT, '$1 条进展');
        if (RE_FILES_CHANGED.test(trimmed)) return raw.replace(RE_FILES_CHANGED, '$1 个文件变更');
        if (RE_TOOLS.test(trimmed)) return raw.replace(RE_TOOLS, '$1 个工具');
        if (RE_DEMOTED.test(trimmed)) return raw.replace(RE_DEMOTED, '$1 项已降级');
        if (RE_EXCLUDED.test(trimmed)) return raw.replace(RE_EXCLUDED, '$1 项已排除');
        if (RE_TOOLS_EXCLUDED.test(trimmed)) return raw.replace(RE_TOOLS_EXCLUDED, '$1 个工具已排除');
        if (RE_ACTIVE_CONVS.test(trimmed)) return raw.replace(RE_ACTIVE_CONVS, '$1 个进行中的对话');
        if (RE_ARCHIVED_CONVS.test(trimmed)) return raw.replace(RE_ARCHIVED_CONVS, '$1 个已归档对话');
        if (RE_PINNED_COUNT.test(trimmed)) return raw.replace(RE_PINNED_COUNT, '$1 个已固定标签页');
        if (RE_MODELS_SELECTED.test(trimmed)) return raw.replace(RE_MODELS_SELECTED, '已选择 $1 个模型');
        if (RE_BROWSER_STEPS.test(trimmed)) return raw.replace(RE_BROWSER_STEPS, '$1 个浏览器步骤');
        const mStepPlan = trimmed.match(RE_STEP_PLAN_CHIP);
        if (mStepPlan) {
          return raw.replace(trimmed, () => formatStepPlanChipZh(mStepPlan));
        }
        const mRunBlk = trimmed.match(RE_ITEMS_RUNNING_BLOCKED);
        if (mRunBlk) {
          const kindRaw = (mRunBlk[2] || '').toLowerCase();
          const stateZh = mRunBlk[3].toLowerCase() === 'blocked' ? '受阻' : '运行中';
          const unitZh =
            kindRaw === 'subagents/tasks'
              ? ' 个子 Agent/任务'
              : kindRaw.startsWith('subagent')
                ? ' 个子 Agent '
                : kindRaw.startsWith('task')
                  ? ' 个任务'
                  : ' 项';
          return raw.replace(trimmed, () => mRunBlk[1] + unitZh + stateZh);
        }
        if (RE_SUBAGENTS_COUNT.test(trimmed)) return raw.replace(RE_SUBAGENTS_COUNT, '$1 个子 Agent');
        if (RE_BG_TASKS_COUNT.test(trimmed)) return raw.replace(RE_BG_TASKS_COUNT, '$1 个后台任务');
        if (RE_WAITING_ON_YOU_COUNT.test(trimmed)) return raw.replace(RE_WAITING_ON_YOU_COUNT, '$1 项等待您处理');
        const mMediaAtt = trimmed.match(RE_MEDIA_ATTACHMENTS);
        if (mMediaAtt) {
          const mediaMap = { image: '图片', audio: '音频', video: '视频' };
          const mediaZh = mediaMap[mMediaAtt[2].toLowerCase()] || mMediaAtt[2];
          return raw.replace(trimmed, () => mMediaAtt[1] + ' 个' + mediaZh + '附件');
        }
        if (RE_ATTACHMENTS_COUNT.test(trimmed)) return raw.replace(RE_ATTACHMENTS_COUNT, '$1 个附件');
        if (RE_IMAGES_COUNT.test(trimmed)) return raw.replace(RE_IMAGES_COUNT, '$1 张图片');
        if (RE_COMMENTS_COUNT.test(trimmed)) return raw.replace(RE_COMMENTS_COUNT, '$1 条评论');
        if (RE_SIDE_QUESTIONS_COUNT.test(trimmed)) return raw.replace(RE_SIDE_QUESTIONS_COUNT, '$1 个支线提问');
        if (RE_INSTALLED_COUNT.test(trimmed)) return raw.replace(RE_INSTALLED_COUNT, '已安装 $1 项');
        if (RE_ACCOUNTS_COUNT.test(trimmed)) return raw.replace(RE_ACCOUNTS_COUNT, '$1 个账号');
        if (RE_PROJECTS_COUNT.test(trimmed)) return raw.replace(RE_PROJECTS_COUNT, '$1 个项目');
        if (RE_CALLS_MB.test(trimmed)) return raw.replace(RE_CALLS_MB, '$1 次通话 · $2');
        if (RE_TASKS_DONE.test(trimmed)) return raw.replace(RE_TASKS_DONE, '已完成 $1 / $2 项任务');
        if (RE_POSTS_COUNT.test(trimmed)) return raw.replace(RE_POSTS_COUNT, '$1 条发言');
        if (RE_MEMBERS_COUNT.test(trimmed)) return raw.replace(RE_MEMBERS_COUNT, '$1 名成员');
        if (RE_MCP_FAILED_START.test(trimmed)) return raw.replace(RE_MCP_FAILED_START, '$1 个 MCP 服务器启动失败');
        if (IS_SWARM_PLUGIN_FRAME) {
          if (RE_SWARM_N_OF_M_DONE.test(trimmed)) return raw.replace(RE_SWARM_N_OF_M_DONE, '已完成 $1 / $2');
          if (RE_SWARM_N_WAITING_ON.test(trimmed)) return raw.replace(RE_SWARM_N_WAITING_ON, '$1 项等待 $2');
          if (RE_SWARM_N_STUCK.test(trimmed)) return raw.replace(RE_SWARM_N_STUCK, '$1 项受阻停滞');
          if (RE_SWARM_N_NEEDS_YOU.test(trimmed)) return raw.replace(RE_SWARM_N_NEEDS_YOU, '$1 项需要您处理');
          if (RE_SWARM_N_THREADS_OPEN.test(trimmed)) return raw.replace(RE_SWARM_N_THREADS_OPEN, '$1 个工作流进行中');
          if (RE_SWARM_N_ACTIVE.test(trimmed)) return raw.replace(RE_SWARM_N_ACTIVE, '$1 项活跃');
          if (contextEl && contextEl.closest && contextEl.closest('.o2-progt') && RE_SWARM_NUM_OF_NUM.test(trimmed)) {
            return raw.replace(RE_SWARM_NUM_OF_NUM, '$1 / $2');
          }
        }
        return null;
      }
      if (c0 === 43) {
        // 以 '+' 开头
        if (RE_PLUS_ATTACHMENTS.test(trimmed)) return raw.replace(RE_PLUS_ATTACHMENTS, '+$1 个附件');
        const mPlusMore = trimmed.match(RE_PLUS_MORE);
        if (mPlusMore) {
          return raw.replace(trimmed, () => (mPlusMore[2] ? '+' + mPlusMore[1] + ' 更多（显示全部）' : '+' + mPlusMore[1] + ' 更多'));
        }
        return null;
      }

      const firstUpper = trimmed[0].toUpperCase();
      if (IS_SWARM_PLUGIN_FRAME) {
        if (firstUpper === 'W' && RE_SWARM_WAITING_ON.test(trimmed)) {
          return raw.replace(RE_SWARM_WAITING_ON, '等待 $1');
        }
        if (firstUpper === 'L') {
          const mSeen = trimmed.match(RE_SWARM_LAST_SEEN);
          if (mSeen) {
            const u = UNIT_MAP_SHORT[mSeen[2].toLowerCase()] || mSeen[2];
            return raw.replace(trimmed, () => '上次活跃 ' + mSeen[1] + ' ' + u + '前');
          }
        }
        if (firstUpper === 'N' && RE_SWARM_NOW_FRAC.test(trimmed)) {
          return raw.replace(RE_SWARM_NOW_FRAC, '当前 · $1 / $2');
        }
        if (firstUpper === 'R') {
          const mRead = trimmed.match(RE_SWARM_READ_SEQ);
          if (mRead) {
            const updPart = mRead[2] ? ' · 更新于 ' + (computeTextTranslation(mRead[2].trim(), contextEl) || mRead[2].trim()) : '';
            return raw.replace(trimmed, () => '已读 #' + mRead[1] + updPart);
          }
        }
        if (firstUpper === 'P') {
          const mPaused = trimmed.match(RE_SWARM_PAUSED_REASON);
          if (mPaused) {
            return raw.replace(trimmed, () => '已暂停：' + (mPaused[1].toLowerCase() === 'quota' ? '配额耗尽' : '错误'));
          }
        }
        if (firstUpper === 'O') {
          const mOverDur = trimmed.match(RE_SWARM_OVER_DUR);
          if (mOverDur) {
            return raw.replace(trimmed, () => '历时 ' + formatCompactDurationZh(mOverDur[1]));
          }
          const mOvNotes = trimmed.match(RE_SWARM_OV_NOTES);
          if (mOvNotes) {
            const rRaw = mOvNotes[1] ? mOvNotes[1].trim() : '';
            const rZh = rRaw ? dictLookup(rRaw) || rRaw : '';
            return raw.replace(trimmed, () => '概览 · 来自纪要员笔记' + (rZh ? ' · ' + rZh : ''));
          }
        }
        if (firstUpper === 'C' && RE_SWARM_HIVE_COORD_DONE.test(trimmed)) {
          return raw.replace(RE_SWARM_HIVE_COORD_DONE, '协调器 · 已完成 $1 / $2');
        }
        const mHiveGrp = trimmed.match(RE_SWARM_HIVE_GROUP_TIP);
        if (mHiveGrp) {
          const stZh = dictLookup(mHiveGrp[1]) || mHiveGrp[1];
          return raw.replace(trimmed, () => stZh + ' · ' + mHiveGrp[2] + ' · ' + mHiveGrp[3]);
        }
        if (firstUpper === 'F' && contextEl && contextEl.tagName === 'OPTION' && RE_SWARM_FROM_OPT.test(trimmed)) {
          return raw.replace(RE_SWARM_FROM_OPT, '来自 $1');
        }
        if (firstUpper === 'T' && contextEl && contextEl.tagName === 'OPTION' && RE_SWARM_TO_OPT.test(trimmed)) {
          return raw.replace(RE_SWARM_TO_OPT, '发给 $1');
        }
        if (trimmed.endsWith('(you)') && RE_SWARM_YOU_SUFFIX.test(trimmed)) {
          return raw.replace(RE_SWARM_YOU_SUFFIX, '$1（您）');
        }
      }
      if (c0 === 40) {
        if (RE_PAREN_SUBAGENTS.test(trimmed)) {
          return raw.replace(RE_PAREN_SUBAGENTS, '（$1 个子 Agent）');
        }
      }
      if (
        (raw === ' subagent' || raw === 's') &&
        contextEl &&
        contextEl.closest &&
        contextEl.closest('[data-testid="subagent-node"]')
      ) {
        if (raw === ' subagent') return ' 个子 Agent';
        if (raw === 's') {
          if (textNode && textNode.previousSibling && textNode.previousSibling.nodeType === 3) {
            const prevNode = textNode.previousSibling;
            const prevOrig = (origTextMap.get(prevNode)?.origRaw || prevNode.nodeValue || '').trim();
            const prevCur = (prevNode.nodeValue || '').trim();
            if (/^subagent$/i.test(prevOrig) || /个子 Agent$/.test(prevCur)) return '';
          } else if (/\(\d+\s*(?:subagent|个子 Agent)s?\)/i.test(contextEl.textContent || '')) {
            return '';
          }
        }
      }
      if (firstUpper === 'S') {
        if (RE_SWARM_WORKER_ROLE.test(trimmed)) {
          return raw.replace(RE_SWARM_WORKER_ROLE, (_, name, suffix) =>
            suffix ? '蜂群协作者 (' + name + ') (' + suffix + ')' : '蜂群协作者 (' + name + ')'
          );
        }
        if (RE_SEE_ALL.test(trimmed)) return raw.replace(RE_SEE_ALL, '查看全部 ($1)');
        if (RE_SHOW_BREAKDOWNS.test(trimmed)) return raw.replace(RE_SHOW_BREAKDOWNS, '展开明细 ($1 项)');
        if (RE_SHOW_MORE_SUBAGENTS.test(trimmed)) return raw.replace(RE_SHOW_MORE_SUBAGENTS, '显示另外 $1 个子 Agent');
        if (RE_SHOW_EARLIER_STEPS.test(trimmed)) return raw.replace(RE_SHOW_EARLIER_STEPS, '展开前 $1 个步骤');
        if (RE_SORT_FILTER_ACTIVE.test(trimmed)) return raw.replace(RE_SORT_FILTER_ACTIVE, '排序与筛选对话（已启用 $1 项）');
        if (RE_STILL_THINKING_SEC.test(trimmed)) return raw.replace(RE_STILL_THINKING_SEC, '仍在思考（$1 秒）');
        if (RE_SIDE_QUESTION_TITLE.test(trimmed)) return raw.replace(RE_SIDE_QUESTION_TITLE, (_, q) => '支线提问：' + q);
        if (RE_SEARCH_GOOGLE.test(trimmed)) return raw.replace(RE_SEARCH_GOOGLE, (_, q) => '使用 Google 搜索“' + q + '”');
        if (!isInHeaderOrBreadcrumb(contextEl)) {
          const mSearch = trimmed.match(RE_EPHEMERAL_ACTIVE);
          if (mSearch) {
            const noun = EPHEMERAL_NOUN_MAP[mSearch[2].toLowerCase()];
            const out = noun ? joinZhVerbNoun(EPHEMERAL_VERB_MAP[mSearch[1]], noun) : EPHEMERAL_VERB_MAP[mSearch[1]] + ' ' + mSearch[2];
            return raw.replace(trimmed, () => out);
          }
        }
      } else if (firstUpper === 'P') {
        if (RE_PERM_DELETE.test(trimmed)) {
          return raw.replace(RE_PERM_DELETE, (_, target, cnt) => '永久删除 ' + target + ' 及 ' + cnt + ' 个进行中的对话。');
        }
      } else if (firstUpper === 'W' || firstUpper === 'M') {
        const mNamed = trimmed.match(RE_NAMED_LIMIT_RESETS);
        if (mNamed) {
          const pZh = NAMED_PERIOD_MAP[mNamed[1].toLowerCase()] || mNamed[1];
          return raw.replace(trimmed, () => pZh + '限额，' + formatCompactDurationZh(mNamed[2]) + '后重置');
        }
        if (firstUpper === 'W') {
          if (RE_WORKED_FOR_UPDATES.test(trimmed)) {
            return raw.replace(RE_WORKED_FOR_UPDATES, (_, dur, cnt) => '已工作 ' + dur.trim() + ' · ' + cnt + ' 条进展');
          }
          if (RE_WORKED_FOR.test(trimmed)) return raw.replace(RE_WORKED_FOR, '已工作 $1');
          if (RE_WAITING_CMD_SEC.test(trimmed)) {
            return raw.replace(RE_WAITING_CMD_SEC, '正在等待命令完成（最多 $1 秒）');
          }
          const mWel = trimmed.match(RE_HOME_WELCOME_NAME);
          if (mWel) {
            return raw.replace(trimmed, () => '欢迎回来，' + mWel[1].trim() + '。我们从哪里继续？');
          }
          const mWorkLocal = trimmed.match(RE_WORK_LOCALLY_ON);
          if (mWorkLocal) {
            return raw.replace(trimmed, () => '在本地 ' + mWorkLocal[1].trim() + ' 中工作');
          }
          const mWorkFrom = trimmed.match(RE_WORKTREE_FROM);
          if (mWorkFrom) {
            return raw.replace(
              trimmed,
              () =>
                mWorkFrom[2]
                  ? '从 ' + mWorkFrom[1].trim() + ' 创建 Worktree，并复用 ' + mWorkFrom[2].trim()
                  : '从 ' + mWorkFrom[1].trim() + ' 创建 Worktree'
            );
          }
          const mWorkIn = trimmed.match(RE_WORK_IN_TARGET);
          if (mWorkIn) {
            return raw.replace(trimmed, () => '在 ' + mWorkIn[1].trim() + ' 中工作');
          }
        } else if (RE_MARKED_READ.test(trimmed)) {
          return raw.replace(RE_MARKED_READ, '已将 $1 个对话标为已读');
        }
      } else if (firstUpper === 'T') {
        const mTodayTime = trimmed.match(RE_TODAY_YESTERDAY_TIME);
        if (mTodayTime) {
          return raw.replace(trimmed, () => '今天 ' + mTodayTime[2]);
        }
        if (RE_THOUGHT_FOR.test(trimmed)) return raw.replace(RE_THOUGHT_FOR, '已思考 $1');
        if (RE_THINKING_FOR.test(trimmed)) return raw.replace(RE_THINKING_FOR, '已思考 $1');
        if (RE_DELETE_RECORDINGS_CONFIRM.test(trimmed)) {
          return raw.replace(
            RE_DELETE_RECORDINGS_CONFIRM,
            '这将从您的设备中删除 $1 条通话录音（$2），此操作无法撤销。'
          );
        }
      } else if (firstUpper === 'E' || firstUpper === 'R' || firstUpper === 'L') {
        if (firstUpper === 'E') {
          const mExitOnly = trimmed.match(RE_EXITED_CODE_ONLY);
          if (mExitOnly) {
            return raw.replace(trimmed, () => '已退出，退出码 ' + mExitOnly[1] + (mExitOnly[2] ? '。' : ''));
          }
        }
        if (firstUpper === 'R') {
          if (RE_RESUME_COMMENT_DRAFTS.test(trimmed)) {
            return raw.replace(RE_RESUME_COMMENT_DRAFTS, '恢复 $1 条评论草稿');
          }
          const mResets = trimmed.match(RE_RESETS_IN);
          if (mResets) {
            return raw.replace(trimmed, () => formatCompactDurationZh(mResets[1]) + '后重置');
          }
          const mRevoke = trimmed.match(RE_REVOKE_COLON);
          if (mRevoke) {
            return raw.replace(trimmed, () => (mRevoke[1] ? '全部撤销：' : '撤销：') + mRevoke[2].trim());
          }
          const mResQuoted = trimmed.match(RE_RESOLVED_QUOTED);
          if (mResQuoted) {
            return raw.replace(trimmed, () => '已标为已处理“' + mResQuoted[1].trim() + '”');
          }
        }
        if (RE_EPHEMERAL_SUMMARY.test(trimmed)) {
          const translatedSummary = trimmed
            .split(/,\s*/)
            .map((part) => translateEphemeralClause(part))
            .join('、');
          return raw.replace(trimmed, () => translatedSummary);
        }
        const inHdr = isInHeaderOrBreadcrumb(contextEl);
        if (!inHdr) {
          const mActive = trimmed.match(RE_EPHEMERAL_ACTIVE);
          if (mActive) {
            const noun = EPHEMERAL_NOUN_MAP[mActive[2].toLowerCase()];
            const out = noun ? joinZhVerbNoun(EPHEMERAL_VERB_MAP[mActive[1]], noun) : EPHEMERAL_VERB_MAP[mActive[1]] + ' ' + mActive[2];
            return raw.replace(trimmed, () => out);
          }
        }
        if (firstUpper === 'R') {
          if (RE_RUNNING_FOR.test(trimmed)) {
            return raw.replace(RE_RUNNING_FOR, '已运行 $1');
          }
          if (!inHdr && RE_RUNNING_CMD.test(trimmed)) {
            return raw.replace(RE_RUNNING_CMD, (_, cmd) => '正在运行 ' + cmd);
          }
        }
      } else if (firstUpper === 'D') {
        const mNamedD = trimmed.match(RE_NAMED_LIMIT_RESETS);
        if (mNamedD) {
          const pZh = NAMED_PERIOD_MAP[mNamedD[1].toLowerCase()] || mNamedD[1];
          return raw.replace(trimmed, () => pZh + '限额，' + formatCompactDurationZh(mNamedD[2]) + '后重置');
        }
        if (RE_DELETED_RECORDINGS.test(trimmed)) {
          return raw.replace(RE_DELETED_RECORDINGS, '已删除 $1 条录音 ($2)');
        }
        const mDismiss = trimmed.match(RE_DISMISS_COLON);
        if (mDismiss) {
          return raw.replace(trimmed, () => (mDismiss[1] ? '已忽略：' : '忽略：') + mDismiss[2].trim());
        }
      } else if (firstUpper === 'U') {
        if (RE_USING_BROWSER_SEC.test(trimmed)) {
          return raw.replace(RE_USING_BROWSER_SEC, '正在操作浏览器 ($1s)');
        }
        if (RE_UP_NEXT_COUNT.test(trimmed)) {
          return raw.replace(RE_UP_NEXT_COUNT, '接下来 · $1');
        }
        const mLocalClone = trimmed.match(RE_USES_LOCAL_CLONE);
        if (mLocalClone) {
          return raw.replace(trimmed, () => '使用本地克隆：' + mLocalClone[1].trim());
        }
      } else if (firstUpper === 'V') {
        if (RE_VIEW_SIDE_QUESTIONS.test(trimmed)) {
          return raw.replace(RE_VIEW_SIDE_QUESTIONS, '查看 $1 个支线提问');
        }
        const mVer = trimmed.match(RE_ARIA_VERSION);
        if (mVer) {
          return raw.replace(trimmed, () => '版本 ' + mVer[1].trim());
        }
      } else if (firstUpper === 'Z') {
        if (RE_ZIPPING_FOLDER.test(trimmed)) {
          return raw.replace(RE_ZIPPING_FOLDER, (_, folder) => '正在打包 ' + folder + '…');
        }
      } else if (firstUpper === 'N') {
        if (trimmed === 'New' || trimmed === 'NEW') {
          const btn = contextEl && contextEl.closest && contextEl.closest('button');
          const isActionBtn = !!(
            btn &&
            !btn.hasAttribute('data-model-label') &&
            !(contextEl && contextEl.closest && contextEl.closest('[data-testid*="model-selector"]')) &&
            (btn.textContent || '').replace(/\badd\b|\+/gi, '').trim() === trimmed
          );
          return raw.replace(trimmed, () => (isActionBtn ? '新建' : '新'));
        }
      } else if (firstUpper === 'O') {
        const mOpenSub = trimmed.match(RE_OPEN_SUBAGENT);
        if (mOpenSub) {
          const innerZh = translateSubagentLabel(mOpenSub[1]);
          return raw.replace(trimmed, () => '打开子 Agent：' + innerZh);
        }
        if (
          contextEl &&
          contextEl.closest &&
          contextEl.closest('[data-testid="subagent-permission-source"]') &&
          /^Open\s+(.+)$/i.test(trimmed)
        ) {
          const inner = trimmed.replace(/^Open\s+/i, '').trim();
          const innerZh = translateSubagentLabel(inner);
          return raw.replace(trimmed, () => '打开 ' + innerZh);
        }
      } else if (firstUpper === 'I') {
        const mInvSub = trimmed.match(RE_INVOKED_SUBAGENT);
        if (mInvSub) {
          const innerZh = translateSubagentLabel(mInvSub[1]);
          return raw.replace(trimmed, () => '已调用子 Agent：' + innerZh);
        }
      } else if (firstUpper === 'B') {
        const mBrTask = trimmed.match(RE_BROWSER_TASK);
        if (mBrTask) {
          return raw.replace(trimmed, () => '浏览器任务：' + mBrTask[1].trim());
        }
      } else if (firstUpper === 'C') {
        if (
          trimmed === 'Comment' &&
          contextEl &&
          contextEl.closest &&
          contextEl.closest(
            'button, [role="button"], [role="menuitem"], .agy-selection-pill, .selection-popup, .inline-pill:not([data-uri^="file:"]):not([data-uri^="vscode-"])'
          )
        ) {
          return raw.replace(trimmed, () => '评论');
        }
        if (
          contextEl &&
          contextEl.closest &&
          contextEl.closest('[data-testid="ssh-machine-switcher-status"]') &&
          RE_CONNECTED_TO_HOST.test(trimmed)
        ) {
          return raw.replace(RE_CONNECTED_TO_HOST, '已连接到 $1');
        }
      } else if (firstUpper === 'Q') {
        if (
          trimmed === 'Quote' &&
          contextEl &&
          contextEl.closest &&
          contextEl.closest(
            'button, [role="button"], [role="menuitem"], .agy-selection-pill, .selection-popup, .inline-pill:not([data-uri^="file:"]):not([data-uri^="vscode-"])'
          )
        ) {
          return raw.replace(trimmed, () => '引用');
        }
      } else if (firstUpper === 'Y') {
        const mYestTime = trimmed.match(RE_TODAY_YESTERDAY_TIME);
        if (mYestTime) {
          return raw.replace(trimmed, () => '昨天 ' + mYestTime[2]);
        }
        const mYourPlan = trimmed.match(RE_YOUR_PLAN);
        if (mYourPlan) {
          return raw.replace(trimmed, () => '当前套餐：' + mYourPlan[1].trim());
        }
        const mUsed = trimmed.match(RE_USED_LIMIT);
        if (mUsed) {
          const degreeMap = { some: '部分', all: '全部', most: '大部分' };
          const typeMap = { weekly: '每周', '5-hour': '5 小时', 'five-hour': '5 小时', daily: '每日' };
          const degree = degreeMap[mUsed[1].toLowerCase()] || mUsed[1];
          const type = typeMap[mUsed[2].toLowerCase()] || mUsed[2];
          const timeStr = mUsed[3]
            .replace(/\.$/, '')
            .replace(/less than a minute/gi, '不到 1 分钟')
            .replace(/(\d+)\s*(?:days?|d)\b/gi, '$1 天')
            .replace(/(\d+)\s*(?:hours?|hrs?|h)\b/gi, '$1 小时')
            .replace(/(\d+)\s*(?:minutes?|mins?|m)\b/gi, '$1 分钟')
            .replace(/(\d+)\s*(?:seconds?|secs?|s)\b/gi, '$1 秒')
            .replace(/,\s*/g, ' ')
            .trim();
          return '您已消耗' + degree + type + '额度，将在 ' + timeStr + ' 后完全重置。';
        }
        const mNotUsed = trimmed.match(RE_NOT_USED_LIMIT);
        if (mNotUsed) {
          const typeMap = { weekly: '每周', '5-hour': '5 小时', 'five-hour': '5 小时', daily: '每日' };
          const type = typeMap[mNotUsed[1].toLowerCase()] || mNotUsed[1];
          return '您尚未消耗任何' + type + '额度。';
        }
        if (RE_QUOTA_RESET_SWITCH.test(trimmed)) {
          return raw.replace(
            RE_QUOTA_RESET_SWITCH,
            (_, m, dt) =>
              '您的 ' +
              (dictLookup(m.trim()) || computeTextTranslation(m.trim(), contextEl) || m.trim()) +
              ' 配额将于 ' +
              dt +
              ' 重置，请切换至其他可用模型以继续。'
          );
        }
        if (RE_QUOTA_REACHED_SWITCH.test(trimmed)) {
          return raw.replace(
            RE_QUOTA_REACHED_SWITCH,
            (_, m) =>
              '您的 ' +
              (dictLookup(m.trim()) || computeTextTranslation(m.trim(), contextEl) || m.trim()) +
              ' 配额已用尽，请切换至其他可用模型以继续。'
          );
        }
        const mNeedCred = trimmed.match(RE_NEED_CREDITS_MODEL);
        if (mNeedCred) {
          const amtPart = mNeedCred[1] ? '至少 ' + mNeedCred[1] + ' 点' : '更多';
          const modName =
            mNeedCred[2].trim() === 'this model'
              ? '该模型'
              : dictLookup(mNeedCred[2].trim()) || computeTextTranslation(mNeedCred[2].trim(), contextEl) || mNeedCred[2].trim();
          let out = '发送消息需要' + amtPart + ' AI 点数。若需立即继续使用 ' + modName + '，请购买更多 AI 点数。';
          if (mNeedCred[3]) out += ' 您套餐的基础配额将于 ' + mNeedCred[3] + ' 刷新。';
          if (/enable AI Credit overages/i.test(trimmed)) out += ' 若需立即继续使用该模型，请开启 AI 点数超额使用。';
          return out;
        }
        if (RE_BASELINE_QUOTA_REFRESH.test(trimmed)) {
          return raw.replace(RE_BASELINE_QUOTA_REFRESH, '您套餐的基础配额将于 $1 刷新。');
        }
      } else if (firstUpper === 'H') {
        const mHey = trimmed.match(RE_HOME_HEY_NAME);
        if (mHey) {
          return raw.replace(trimmed, () => '嗨，' + mHey[1].trim() + '，今天想做点什么？');
        }
      } else if (firstUpper === 'G') {
        const mGood = trimmed.match(RE_HOME_GOOD_SEE_NAME);
        if (mGood) {
          return raw.replace(trimmed, () => '很高兴见到你，' + mGood[1].trim() + '。接下来做什么？');
        }
      } else if (firstUpper === 'A') {
        const mAvailCred = trimmed.match(RE_AVAILABLE_AI_CREDITS);
        if (mAvailCred) {
          return raw.replace(trimmed, () => '可用 AI 点数：' + mAvailCred[1].trim());
        }
        if (trimmed.length <= 230) {
          const mAllowPlug = trimmed.match(RE_ALLOW_PLUGIN_TO);
          if (mAllowPlug) {
            const subjRaw = mAllowPlug[1].trim();
            const permRaw = mAllowPlug[2].trim();
            const permCap = permRaw ? permRaw.charAt(0).toUpperCase() + permRaw.slice(1) : '';
            const permZh =
              dictLookup(permRaw) ||
              dictLookup(permRaw + '.') ||
              (permCap && (dictLookup(permCap) || dictLookup(permCap + '.')));
            if (permZh) {
              const subjZh =
                subjRaw === 'this plugin'
                  ? '此插件'
                  : subjRaw.replace(/^the\s+/i, '').replace(/\s+plugin$/i, '').trim() + ' 插件';
              const cleanPermZh = permZh.replace(/[。.]+$/, '');
              return raw.replace(trimmed, () => '允许' + (subjZh === '此插件' ? '' : ' ') + subjZh + ' 获取“' + cleanPermZh + '”权限吗？');
            }
          }
        }
        const mAutoFig = trimmed.match(RE_AUTO_FIG_WORKSPACE);
        if (mAutoFig) {
          return raw.replace(
            trimmed,
            () =>
              '对话开始时自动新建 ' +
              mAutoFig[1] +
              ' 工作区' +
              (mAutoFig[2] ? '，从 ' + mAutoFig[2].trim() + ' 创建 Worktree' : '') +
              (mAutoFig[3] ? '，并复用 ' + mAutoFig[3].trim() : '')
          );
        }
      }

      // 跨首字母动态模型提示与限额规则（长度与特征子串前置门控，防止长文本回溯与普通英语短语误伤）
      if (trimmed.length < 220 && trimmed.includes('offload routine steps')) {
        const mOffload = trimmed.match(RE_MODEL_OFFLOAD_DESC);
        if (mOffload) {
          return raw.replace(
            trimmed,
            () =>
              '可将常规步骤分流至 ' +
              mOffload[2] +
              ' 执行的 ' +
              mOffload[1] +
              ' 编排模型。保持 ' +
              mOffload[3] +
              ' 同等质量，消耗更少 Token。'
          );
        }
      }
      if (trimmed.length < 160 && trimmed.includes('removed from Antigravity')) {
        const mRemoved = trimmed.match(RE_MODEL_REMOVED_ON);
        if (mRemoved) {
          return raw.replace(
            trimmed,
            () => mRemoved[1].trim() + ' 将于 ' + formatEnglishDateZh(mRemoved[2]) + '从 Antigravity 下线。'
          );
        }
      }
      if (trimmed.length < 200 && trimmed.includes('Leaving on ')) {
        const mLeaving = trimmed.match(/^(.+?)\.\s+Leaving on\s+([A-Za-z]+\s+\d{1,2}(?:,\s*\d{4})?)\.?$/);
        if (mLeaving && !mLeaving[1].includes('Leaving on ')) {
          const headRaw = mLeaving[1].trim();
          const headZh =
            dictLookup(headRaw) ||
            dictLookup(headRaw + '.') ||
            computeTextTranslation(headRaw + '.', contextEl);
          if (headZh) {
            return raw.replace(
              trimmed,
              () => headZh.replace(/[。.]$/, '') + '，将于 ' + formatEnglishDateZh(mLeaving[2]).trim() + '下线。'
            );
          }
        }
      }
      if (trimmed.length < 80 && (firstUpper === 'G' || firstUpper === 'C' || firstUpper === 'O')) {
        const mPeriodLim = trimmed.match(RE_MODEL_PERIOD_LIMIT);
        if (mPeriodLim) {
          const pZh = NAMED_PERIOD_MAP[mPeriodLim[2].toLowerCase()] || mPeriodLim[2];
          return raw.replace(trimmed, () => mPeriodLim[1].trim() + ' ' + pZh + '限额');
        }
      }
      if (trimmed.length < 240 && trimmed.includes('Exited with code')) {
        const mSumExit = trimmed.match(RE_SUMMARY_EXITED_CODE);
        if (mSumExit) {
          return raw.replace(trimmed, () => mSumExit[1].trim() + ' · 退出码 ' + mSumExit[2]);
        }
      }

      if (trimmed.length < 64) {
        if (RE_KEY_QUEUES_AFTER.test(trimmed)) {
          return raw.replace(RE_KEY_QUEUES_AFTER, '$1 当前轮次结束后排队发送');
        }
        if (RE_KEY_SENDS_IMMEDIATELY.test(trimmed)) {
          return raw.replace(RE_KEY_SENDS_IMMEDIATELY, '$1 立即发送');
        }
        if (RE_KEY_EMPTY_NEXT_QUEUE.test(trimmed)) {
          return raw.replace(RE_KEY_EMPTY_NEXT_QUEUE, '$1 输入为空时发送队列下一条');
        }
      }

      return null;
    }

    function translateTextNode(node, skipExemptCheck = false) {
      const currentVal = node.nodeValue;
      if (!currentVal) return;

      const rec = origTextMap.get(node);
      if (rec && rec.lastVal === currentVal && rec.ver === PATCH_VERSION) {
        return;
      }
      const origRaw = rec && rec.lastVal === currentVal ? rec.origRaw : currentVal;

      const nextVal = computeTextTranslation(origRaw, node.parentElement, node, skipExemptCheck);
      if (nextVal !== null) {
        origTextMap.set(node, { origRaw, lastVal: nextVal, ver: PATCH_VERSION });
        if (node.nodeValue !== nextVal) {
          node.nodeValue = nextVal;
        }
      } else if (rec && rec.lastVal === currentVal) {
        node.nodeValue = origRaw;
        origTextMap.delete(node);
      }
    }

    function translateSingleAttr(el, attrName, origDataAttr, customResolver) {
      const verProp = '__ag_attr_ver_' + attrName;
      const lastDataAttr = origDataAttr + '-last';
      const cur = el.getAttribute(attrName);
      if (!cur) {
        if (el.hasAttribute(origDataAttr)) el.removeAttribute(origDataAttr);
        if (el.hasAttribute(lastDataAttr)) el.removeAttribute(lastDataAttr);
        delete el[verProp];
        return;
      }
      const savedOrig = el.getAttribute(origDataAttr);
      const savedLast = el.getAttribute(lastDataAttr);
      if (savedOrig !== null && savedLast === cur && el[verProp] === PATCH_VERSION) {
        return;
      }
      const origVal = savedOrig !== null && savedLast === cur ? savedOrig : cur;
      const trimmed = origVal.trim();
      const shouldSkipAttr = attrName === 'aria-label' && SKIP_ARIA_LABEL_VALUES.has(trimmed);
      const nextVal = shouldSkipAttr
        ? null
        : customResolver
        ? customResolver(trimmed, el)
        : typeof dictLookup(trimmed) === 'string'
        ? dictLookup(trimmed)
        : null;
      if (typeof nextVal === 'string') {
        if (savedOrig !== origVal) el.setAttribute(origDataAttr, origVal);
        if (savedLast !== nextVal) el.setAttribute(lastDataAttr, nextVal);
        el[verProp] = PATCH_VERSION;
        if (cur !== nextVal) {
          el.setAttribute(attrName, nextVal);
        }
      } else {
        if (savedOrig !== null && savedLast === cur) {
          el.setAttribute(attrName, savedOrig);
        }
        if (savedOrig !== null) el.removeAttribute(origDataAttr);
        if (savedLast !== null) el.removeAttribute(lastDataAttr);
        el[verProp] = PATCH_VERSION;
      }
    }

    function resolveAttrTranslation(atrim, el) {
      const directHit = dictLookup(atrim);
      if (typeof directHit === 'string') return directHit;
      const mModel = atrim.match(RE_ARIA_MODEL);
      if (mModel) {
        let mName = mModel[1].trim();
        if (mName === 'Select model' || mName === 'Select Model') return '模型，当前：选择模型';
        let noteZh = '';
        const mNoteSplit = mName.match(
          /^(.+?)(?:\.\s+(Applies to\b.*)$|,\s+(Model cannot be changed\b.*)$)/i
        );
        if (mNoteSplit) {
          mName = mNoteSplit[1].trim();
          const rawTailNote = (mNoteSplit[2] || mNoteSplit[3] || '').trim().replace(/\.$/, '');
          if (rawTailNote) {
            noteZh = dictLookup(rawTailNote) || computeTextTranslation(rawTailNote, el) || rawTailNote;
          }
        }
        if (!isExemptKey(mName)) {
          const directModelZh = dictLookup(mName) || computeTextTranslation(mName, el);
          if (directModelZh) {
            mName = directModelZh;
          }
        }
        return '模型，当前：' + mName + (noteZh ? '（' + noteZh + '）' : '');
      }
      const lookupPerm = (s) =>
        dictLookup(s) || dictLookup(s.charAt(0).toUpperCase() + s.slice(1)) || s;
      const mPermSel = atrim.match(RE_ARIA_PERM_SEL);
      if (mPermSel) {
        const pMode = mPermSel[1].trim();
        return '权限模式，当前：' + lookupPerm(pMode);
      }
      const mPermFixed = atrim.match(RE_ARIA_PERM_FIXED);
      if (mPermFixed) {
        const pMode = mPermFixed[1].trim();
        const rawNote = (mPermFixed[2] || mPermFixed[3] || '').trim();
        if (!rawNote) {
          return '权限模式：' + lookupPerm(pMode);
        }
        const mappedNote =
          rawNote.toLowerCase() === 'cannot be changed mid-conversation'
            ? '对话中途无法更改'
            : dictLookup(rawNote) || computeTextTranslation(rawNote, el) || rawNote;
        return '权限模式：' + lookupPerm(pMode) + '（' + mappedNote + '）';
      }
      const mGoTurn = atrim.match(RE_ARIA_GOTO_TURN);
      if (mGoTurn) {
        return '跳转至第 ' + mGoTurn[1] + ' / ' + mGoTurn[2] + ' 轮对话';
      }
      const mTurn = atrim.match(RE_ARIA_TURN);
      if (mTurn) {
        if (mTurn[3] && mTurn[4]) {
          return '第 ' + mTurn[3] + ' / ' + mTurn[4] + ' 轮对话';
        }
        const roleZh = mTurn[2].toLowerCase() === 'user' ? '用户' : 'Agent';
        return '第 ' + mTurn[1] + ' 轮对话（' + roleZh + '）';
      }
      const mOlder = atrim.match(RE_ARIA_LOAD_OLDER);
      if (mOlder) {
        if (mOlder[3] && mOlder[4]) {
          return (/^no/i.test(mOlder[2]) ? '没有更早的消息' : '加载更早的消息') + '（当前显示 ' + mOlder[3] + ' / ' + mOlder[4] + '）';
        }
        return '加载更早的 ' + mOlder[1] + ' 轮对话';
      }
      const mBranch = atrim.match(RE_ARIA_BRANCH);
      if (mBranch) {
        const bName = mBranch[1].trim();
        return '分支，当前：' + (bName === 'Select branch' ? '选择分支' : bName);
      }
      const mProj = atrim.match(RE_ARIA_PROJECT);
      if (mProj) {
        const pName = mProj[1].trim();
        return '选择项目，当前：' + (pName === 'No project' || pName === 'No Project' ? '未关联项目' : pName);
      }
      const mBcEnt = atrim.match(RE_ARIA_BREADCRUMB_ENTITY);
      if (mBcEnt) {
        const prefixZh = /^project$/i.test(mBcEnt[1]) ? '项目：' : '对话：';
        return prefixZh + mBcEnt[2].trim();
      }
      const mStepPlanAttr = atrim.match(RE_STEP_PLAN_CHIP);
      if (mStepPlanAttr) {
        return formatStepPlanChipZh(mStepPlanAttr);
      }
      if (atrim === 'Send' && el && el.tagName === 'BUTTON') {
        return '发送';
      }
      const mLoc = atrim.match(RE_ARIA_LOCATION);
      if (mLoc) {
        const locName = mLoc[1].trim();
        const mappedLoc =
          locName === 'This Computer' ? '本机' : locName === 'Remote' ? '远程' : dictLookup(locName) || locName;
        return 'Agent 运行位置，当前：' + mappedLoc;
      }
      const mVer = atrim.match(RE_ARIA_VERSION);
      if (mVer) {
        return '版本 ' + mVer[1].trim();
      }
      const mExtLink = atrim.match(RE_OPENS_EXT_LINK);
      if (mExtLink) {
        return '打开外部链接：' + mExtLink[1].trim();
      }
      const mOpenConv = atrim.match(RE_OPEN_CONV_ID);
      if (mOpenConv) {
        return '打开对话 ' + mOpenConv[1];
      }
      const mOpenPlugin = atrim.match(RE_OPEN_PLUGIN_NAME);
      if (mOpenPlugin) {
        return '打开 ' + mOpenPlugin[1].trim() + ' 插件';
      }
      if (el && el.getAttribute && el.getAttribute('data-testid') === 'plugin-theme-apply') {
        const mPlugTheme = atrim.match(RE_ARIA_PLUGIN_THEME_APPLY);
        if (mPlugTheme) {
          return (/^Applied/i.test(mPlugTheme[1]) ? '已应用主题：' : '应用主题：') + mPlugTheme[2].trim();
        }
      }
      const mOpenSubAttr = atrim.match(RE_OPEN_SUBAGENT);
      if (mOpenSubAttr) {
        const innerZh = translateSubagentLabel(mOpenSubAttr[1]);
        return '打开子 Agent：' + innerZh;
      }
      const mPaneHdr = atrim.match(RE_ARIA_PANE_HEADER);
      if (
        mPaneHdr &&
        el &&
        el.closest &&
        el.closest('[data-testid*="pane"], [role="region"], header')
      ) {
        const baseZh = dictLookup(mPaneHdr[1].trim());
        if (typeof baseZh === 'string') {
          return baseZh + (/[A-Za-z0-9]$/.test(baseZh) ? ' 标题栏' : '标题栏');
        }
      }
      const mEditSq = atrim.match(RE_EDIT_SIDE_Q_TITLE);
      if (mEditSq) {
        return '编辑支线提问标题：' + mEditSq[1].trim();
      }
      if (IS_SWARM_PLUGIN_FRAME) {
        const mLiveTip = atrim.match(RE_SWARM_LIVE_TIP);
        if (mLiveTip) {
          return (mLiveTip[1] === 'Thinking' ? '思考中：' : '最新动作：') + mLiveTip[2];
        }
        const mRunsOn = atrim.match(RE_SWARM_RUNS_ON);
        if (mRunsOn) {
          return '运行于 ' + mRunsOn[1].trim();
        }
        const mNarRead = atrim.match(RE_SWARM_NARRATOR_READ);
        if (mNarRead) {
          return '纪要员已读至 #' + mNarRead[1] + ' / 共 ' + mNarRead[2] + ' 条';
        }
        const mPostsSince = atrim.match(RE_SWARM_POSTS_SINCE_UPD);
        if (mPostsSince) {
          return '视图更新后新增 ' + mPostsSince[1] + ' 条发言';
        }
        const mNarFail = atrim.match(RE_SWARM_NARRATOR_FAILED_TIP);
        if (mNarFail) {
          return '纪要员上一步失败：' + mNarFail[1].trim();
        }
        const mPostedCh = atrim.match(RE_SWARM_POSTED_IN_CH);
        if (mPostedCh) {
          return '发布于 #' + mPostedCh[1] + '；点击仅看 #' + mPostedCh[1];
        }
        const mGotoSeq = atrim.match(RE_SWARM_GOTO_SEQ);
        if (mGotoSeq) {
          return '跳至 #' + mGotoSeq[1] + (mGotoSeq[2] ? '（' + mGotoSeq[2].trim() + '）' : '');
        }
        const mHiveAgent = atrim.match(RE_SWARM_HIVE_AGENT_TIP);
        if (mHiveAgent) {
          const stZh = dictLookup(mHiveAgent[3]) || mHiveAgent[3];
          return mHiveAgent[1] + (mHiveAgent[2] ? ' · 任务 · ' : ' · ') + stZh;
        }
        const mMsgAria = atrim.match(RE_SWARM_MSG_ARIA);
        if (mMsgAria) {
          return mMsgAria[1] + ' 发给 ' + mMsgAria[2] + '，' + mMsgAria[3];
        }
        const mChipTip = atrim.match(RE_SWARM_CHIP_TIP);
        if (mChipTip) {
          const line1 = mChipTip[1]
            .split(' · ')
            .map((seg) => {
              const t = seg.trim();
              if (RE_SWARM_YOU_SUFFIX.test(t)) return t.replace(RE_SWARM_YOU_SUFFIX, '$1（您）');
              if (RE_POSTS_COUNT.test(t)) return t.replace(RE_POSTS_COUNT, '$1 条发言');
              return SWARM_FRAME_ONLY_DICT[t] || t;
            })
            .join(' · ');
          const line2 = SWARM_FRAME_ONLY_DICT[mChipTip[2]] || mChipTip[2];
          return line1 + '\n' + line2;
        }
        if (el && el.classList && el.classList.contains('o2-tprog')) {
          const mTpDone = atrim.match(RE_SWARM_TPROG_DONE);
          if (mTpDone) {
            return '已完成 ' + mTpDone[1].trim();
          }
        }
      }
      if (
        atrim === 'File' &&
        (IS_SWARM_PLUGIN_FRAME || (el && el.classList && el.classList.contains('segmented')))
      ) {
        return '文件';
      }
      if (
        el &&
        el.getAttribute &&
        el.getAttribute('data-testid') === 'running-row-stop' &&
        /^Stop\s+(.+)$/i.test(atrim)
      ) {
        return '停止 ' + atrim.replace(/^Stop\s+/i, '');
      }
      return computeTextTranslation(atrim, el);
    }

    function translateElementAttrs(el) {
      if (!el || el.nodeType !== 1) return;
      translateSingleAttr(el, 'title', 'data-ag-orig-title', resolveAttrTranslation);
      translateSingleAttr(el, 'placeholder', 'data-ag-orig-placeholder', resolveAttrTranslation);
      translateSingleAttr(el, 'aria-label', 'data-ag-orig-aria-label', resolveAttrTranslation);
    }

    function translateMarkdownChromeSubtree(container) {
      if (!container || container.nodeType !== 1) return;
      if (isMarkdownChromeAttrTarget(container)) {
        translateElementAttrs(container);
      }
      if (!container.querySelectorAll) return;
      const els = container.querySelectorAll(MARKDOWN_UI_ATTR_SELECTOR);
      for (let i = 0; i < els.length; i++) {
        const el = els[i];
        if (!el.closest('pre, code, .monaco-editor, .monaco-diff-editor, .xterm')) {
          translateElementAttrs(el);
        }
      }
    }

    const walkerFilter = {
      acceptNode(node) {
        if (node.nodeType === 3) {
          if (node.parentElement && isExemptSubtree(node.parentElement)) {
            return NodeFilter.FILTER_REJECT;
          }
          return NodeFilter.FILTER_ACCEPT;
        }
        if (node.nodeType === 1) {
          if (isExemptSubtree(node)) {
            if (node.querySelector && (node.querySelector('[data-testid="model-quota-plan-footer"]') || node.querySelector('[data-testid="context-usage-panel"]'))) {
              return NodeFilter.FILTER_SKIP;
            }
            return NodeFilter.FILTER_REJECT;
          }
          if (node.matches && node.matches(EXCLUDE_SELECTOR)) {
            if (isToastMarkdownRoot(node) && !isExcludedElement(node)) {
              if (
                node.hasAttribute &&
                (node.hasAttribute('title') || node.hasAttribute('aria-label') || node.hasAttribute('placeholder'))
              ) {
                translateElementAttrs(node);
              }
              return NodeFilter.FILTER_SKIP;
            }
            if (node.isConnected && node.matches(TEXT_IMMUTABLE_EXCLUDE_SELECTOR)) {
              immutableTextExclCache.set(node, true);
            }
            if (node.matches('[data-markdown-root]')) {
              translateMarkdownChromeSubtree(node);
              return NodeFilter.FILTER_REJECT;
            }
            if (
              isFormAttrTarget(node) &&
              canTranslateElementAttrs(node) &&
              (node.hasAttribute('title') || node.hasAttribute('aria-label') || node.hasAttribute('placeholder'))
            ) {
              translateElementAttrs(node);
            }
            return NodeFilter.FILTER_REJECT;
          }
          if (
            node.hasAttribute &&
            (node.hasAttribute('title') || node.hasAttribute('aria-label') || node.hasAttribute('placeholder'))
          ) {
            translateElementAttrs(node);
          }
          return NodeFilter.FILTER_SKIP;
        }
        return NodeFilter.FILTER_ACCEPT;
      }
    };

    function scanAndTranslate(root = document.body) {
      if (!root) return;
      if (root.nodeType === 3) {
        if (root.parentElement && !isExcludedElement(root.parentElement)) {
          translateTextNode(root);
        }
        return;
      }
      if (root.nodeType !== 1) return;
      if (isExcludedElement(root)) {
        if (root.querySelector) {
          const quotaFooter = root.querySelector('[data-testid="model-quota-plan-footer"]');
          if (quotaFooter) {
            scanAndTranslate(quotaFooter);
          }
          const ctxPanel = root.querySelector('[data-testid="context-usage-panel"]');
          if (ctxPanel) {
            scanAndTranslate(ctxPanel);
          }
        }
        if (root.closest && root.closest('[data-markdown-root]')) {
          translateMarkdownChromeSubtree(root);
          return;
        }
        if (
          isFormAttrTarget(root) &&
          canTranslateElementAttrs(root) &&
          (root.hasAttribute('title') || root.hasAttribute('aria-label') || root.hasAttribute('placeholder'))
        ) {
          translateElementAttrs(root);
        }
        return;
      }

      if (
        root.hasAttribute &&
        (root.hasAttribute('title') || root.hasAttribute('aria-label') || root.hasAttribute('placeholder'))
      ) {
        translateElementAttrs(root);
      }

      const walker = document.createTreeWalker(
        root,
        NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT,
        walkerFilter
      );
      while (walker.nextNode()) {
        translateTextNode(walker.currentNode, true);
      }
    }

    scanBodyFn = scanAndTranslate;

    const dirtyRoots = new Set();
    let pending = false;
    let fallbackTimer = null;
    let flushRafId = null;

    function flushTranslations() {
      pending = false;
      flushRafId = null;
      if (fallbackTimer) {
        clearTimeout(fallbackTimer);
        fallbackTimer = null;
      }
      if (isUiEnglish()) {
        dirtyRoots.clear();
        return;
      }
      if (dirtyRoots.size === 0) return;

      if (dirtyRoots.size > 1500) {
        dirtyRoots.clear();
        try {
          scanAndTranslate(document.body);
        } catch (e) {}
        return;
      }

      const roots = Array.from(dirtyRoots);
      const rootSet = new Set(roots);
      dirtyRoots.clear();

      const topRoots = [];
      for (let i = 0; i < roots.length; i++) {
        const r = roots[i];
        if (!r || !r.isConnected) continue;
        let covered = false;
        for (let p = r.parentNode; p; p = p.parentNode) {
          if (rootSet.has(p)) {
            covered = true;
            break;
          }
        }
        if (!covered) {
          topRoots.push(r);
        }
      }

      if (topRoots.length > 120) {
        try {
          scanAndTranslate(document.body);
        } catch (e) {}
        return;
      }

      for (let i = 0; i < topRoots.length; i++) {
        try {
          scanAndTranslate(topRoots[i]);
        } catch (e) {}
      }
    }

    let swarmMicrotaskBurst = 0;
    let swarmMicrotaskResetQueued = false;
    function scheduleFlush() {
      if (pending || isUiEnglish()) return;
      pending = true;
      if (IS_SWARM_PLUGIN_FRAME && typeof queueMicrotask === 'function' && swarmMicrotaskBurst < 4) {
        swarmMicrotaskBurst += 1;
        if (!swarmMicrotaskResetQueued) {
          swarmMicrotaskResetQueued = true;
          setTimeout(() => {
            swarmMicrotaskBurst = 0;
            swarmMicrotaskResetQueued = false;
          }, 50);
        }
        queueMicrotask(flushTranslations);
        return;
      }
      flushRafId = requestAnimationFrame(flushTranslations);
      fallbackTimer = setTimeout(flushTranslations, 80);
    }

    // Swarm 侧车 1.5s 轮询防乒乓闪烁护盾（P1-1）：对宿主反复 !== 比对或无条件重写的固定节点挂载可卸载实例级代理
    const swarmShieldCleanups = [];
    const swarmShieldRefreshers = [];
    function cleanupSwarmDomShields(restoreRaw = false) {
      while (swarmShieldCleanups.length > 0) {
        const fn = swarmShieldCleanups.pop();
        try {
          fn(restoreRaw);
        } catch (e) {}
      }
      swarmShieldRefreshers.length = 0;
    }
    function installSwarmDomShields() {
      if (!IS_SWARM_PLUGIN_FRAME || !document.body) return;
      if (typeof window.__ag_cleanup_swarm_dom_shields === 'function') {
        try {
          window.__ag_cleanup_swarm_dom_shields(false);
        } catch (e) {}
      }
      window.__ag_cleanup_swarm_dom_shields = cleanupSwarmDomShields;

      const htmlDesc = Object.getOwnPropertyDescriptor(Element.prototype, 'innerHTML');
      const textDesc = Object.getOwnPropertyDescriptor(Node.prototype, 'textContent');
      const titleDesc = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'title');

      if (htmlDesc && typeof htmlDesc.get === 'function' && typeof htmlDesc.set === 'function') {
        const htmlIds = ['ov-notice', 'ov-status', 'ov-system', 'ov-ack', 'channel-tabs', 'f-channel'];
        for (let i = 0; i < htmlIds.length; i++) {
          const el = document.getElementById(htmlIds[i]);
          if (!el) continue;
          const isSelectEl = el.tagName === 'SELECT';
          const st = { hasRaw: false, lastRaw: '', lastTranslated: '' };
          const initialOrig = el.getAttribute('data-ag-swarm-raw-html');
          const curHtml = htmlDesc.get.call(el);
          if (initialOrig !== null) {
            st.hasRaw = true;
            st.lastRaw = initialOrig;
          } else if (curHtml) {
            st.hasRaw = true;
            st.lastRaw = curHtml;
            el.setAttribute('data-ag-swarm-raw-html', curHtml);
          }
          Object.defineProperty(el, 'innerHTML', {
            configurable: true,
            get() {
              const nowHtml = htmlDesc.get.call(el);
              if (!isUiEnglish() && st.hasRaw && nowHtml === st.lastTranslated) {
                return st.lastRaw;
              }
              return nowHtml;
            },
            set(v) {
              const raw = String(v ?? '');
              if (!isUiEnglish() && st.hasRaw && raw === st.lastRaw && htmlDesc.get.call(el) === st.lastTranslated) {
                return;
              }
              const prevSelectVal = isSelectEl ? el.value : null;
              htmlDesc.set.call(el, raw);
              el.setAttribute('data-ag-swarm-raw-html', raw);
              if (!isUiEnglish() && raw) {
                try {
                  scanAndTranslate(el);
                } catch (e) {}
              }
              if (prevSelectVal !== null && el.value !== prevSelectVal) {
                try {
                  el.value = prevSelectVal;
                } catch (e) {}
              }
              st.lastRaw = raw;
              st.lastTranslated = htmlDesc.get.call(el);
              st.hasRaw = true;
            }
          });
          swarmShieldRefreshers.push(() => {
            if (!st.hasRaw) return;
            const prevSelectVal = isSelectEl ? el.value : null;
            htmlDesc.set.call(el, st.lastRaw);
            if (!isUiEnglish() && st.lastRaw) {
              try {
                scanAndTranslate(el);
              } catch (e) {}
            }
            if (prevSelectVal !== null && el.value !== prevSelectVal) {
              try {
                el.value = prevSelectVal;
              } catch (e) {}
            }
            st.lastTranslated = htmlDesc.get.call(el);
          });
          swarmShieldCleanups.push((restoreRaw) => {
            const prevSelectVal = isSelectEl ? el.value : null;
            try {
              delete el.innerHTML;
            } catch (e) {}
            if (restoreRaw && st.hasRaw) {
              htmlDesc.set.call(el, st.lastRaw);
              el.removeAttribute('data-ag-swarm-raw-html');
              if (prevSelectVal !== null && el.value !== prevSelectVal) {
                try {
                  el.value = prevSelectVal;
                } catch (e) {}
              }
            }
          });
        }
      }

      if (textDesc && typeof textDesc.get === 'function' && typeof textDesc.set === 'function') {
        const textTargets = [
          document.getElementById('live-label'),
          document.getElementById('ov-mode'),
          document.querySelector('#tab-overview .ov-label-text')
        ];
        for (let i = 0; i < textTargets.length; i++) {
          const el = textTargets[i];
          if (!el) continue;
          const st = { hasRaw: false, lastRaw: '', lastTranslated: '' };
          const savedRaw = el.getAttribute('data-ag-swarm-raw-text');
          const curTxt = textDesc.get.call(el) || '';
          if (savedRaw !== null) {
            st.hasRaw = true;
            st.lastRaw = savedRaw;
          } else if (curTxt) {
            const firstChild = el.firstChild;
            const origRec = firstChild && firstChild.nodeType === 3 ? origTextMap.get(firstChild) : null;
            st.hasRaw = true;
            st.lastRaw = origRec ? origRec.origRaw : curTxt;
            el.setAttribute('data-ag-swarm-raw-text', st.lastRaw);
          }
          Object.defineProperty(el, 'textContent', {
            configurable: true,
            get() {
              const nowTxt = textDesc.get.call(el);
              if (!isUiEnglish() && st.hasRaw && nowTxt === st.lastTranslated) {
                return st.lastRaw;
              }
              return nowTxt;
            },
            set(v) {
              const raw = String(v ?? '');
              if (!isUiEnglish() && st.hasRaw && raw === st.lastRaw && textDesc.get.call(el) === st.lastTranslated) {
                return;
              }
              const zh = !isUiEnglish() && raw ? computeTextTranslation(raw, el) || raw : raw;
              st.lastRaw = raw;
              st.lastTranslated = zh;
              st.hasRaw = true;
              el.setAttribute('data-ag-swarm-raw-text', raw);
              if (textDesc.get.call(el) !== zh) {
                textDesc.set.call(el, zh);
              }
            }
          });
          swarmShieldRefreshers.push(() => {
            if (!st.hasRaw) return;
            const zh = !isUiEnglish() && st.lastRaw ? computeTextTranslation(st.lastRaw, el) || st.lastRaw : st.lastRaw;
            st.lastTranslated = zh;
            if (textDesc.get.call(el) !== zh) textDesc.set.call(el, zh);
          });
          swarmShieldCleanups.push((restoreRaw) => {
            try {
              delete el.textContent;
            } catch (e) {}
            if (restoreRaw && st.hasRaw) {
              textDesc.set.call(el, st.lastRaw);
              el.removeAttribute('data-ag-swarm-raw-text');
            }
          });
        }

        const titleEl = document.getElementById('swarm-title');
        if (titleEl) {
          const st = { hasRaw: false, lastRaw: '', lastTranslated: '' };
          const savedRaw = titleEl.getAttribute('data-ag-swarm-raw-text');
          const curTxt = textDesc.get.call(titleEl) || '';
          st.hasRaw = true;
          st.lastRaw = savedRaw !== null ? savedRaw : curTxt === '未命名蜂群' ? 'Untitled swarm' : curTxt;
          titleEl.setAttribute('data-ag-swarm-raw-text', st.lastRaw);
          Object.defineProperty(titleEl, 'textContent', {
            configurable: true,
            get() {
              const nowTxt = textDesc.get.call(titleEl);
              if (!isUiEnglish() && st.hasRaw && nowTxt === st.lastTranslated) {
                return st.lastRaw;
              }
              return nowTxt;
            },
            set(v) {
              const raw = String(v ?? '');
              const zh = !isUiEnglish() && raw === 'Untitled swarm' ? '未命名蜂群' : raw;
              st.lastRaw = raw;
              st.lastTranslated = zh;
              st.hasRaw = true;
              titleEl.setAttribute('data-ag-swarm-raw-text', raw);
              if (textDesc.get.call(titleEl) !== zh) {
                textDesc.set.call(titleEl, zh);
              }
            }
          });
          swarmShieldRefreshers.push(() => {
            if (!st.hasRaw) return;
            const zh = !isUiEnglish() && st.lastRaw === 'Untitled swarm' ? '未命名蜂群' : st.lastRaw;
            st.lastTranslated = zh;
            if (textDesc.get.call(titleEl) !== zh) textDesc.set.call(titleEl, zh);
          });
          swarmShieldCleanups.push((restoreRaw) => {
            try {
              delete titleEl.textContent;
            } catch (e) {}
            if (restoreRaw && st.hasRaw) {
              textDesc.set.call(titleEl, st.lastRaw);
              titleEl.removeAttribute('data-ag-swarm-raw-text');
            }
          });
        }

        const countIds = ['tab-count-feed', 'tab-count-members', 'tab-badge-overview'];
        for (let i = 0; i < countIds.length; i++) {
          const cEl = document.getElementById(countIds[i]);
          if (!cEl) continue;
          Object.defineProperty(cEl, 'textContent', {
            configurable: true,
            get() {
              return textDesc.get.call(cEl);
            },
            set(v) {
              const next = String(v ?? '');
              if (textDesc.get.call(cEl) !== next) {
                textDesc.set.call(cEl, next);
              }
            }
          });
          swarmShieldCleanups.push(() => {
            try {
              delete cEl.textContent;
            } catch (e) {}
          });
        }
      }

      if (titleDesc && typeof titleDesc.get === 'function' && typeof titleDesc.set === 'function') {
        const liveEl = document.getElementById('live');
        if (liveEl) {
          const st = { hasRaw: false, lastRaw: '', lastTranslated: '' };
          const savedOrig = liveEl.getAttribute('data-ag-orig-title');
          const curTitle = titleDesc.get.call(liveEl) || '';
          if (savedOrig !== null || curTitle) {
            st.hasRaw = true;
            st.lastRaw = savedOrig !== null ? savedOrig : curTitle;
          }
          Object.defineProperty(liveEl, 'title', {
            configurable: true,
            get() {
              const nowT = titleDesc.get.call(liveEl);
              if (!isUiEnglish() && st.hasRaw && nowT === st.lastTranslated) return st.lastRaw;
              return nowT;
            },
            set(v) {
              const raw = String(v ?? '');
              if (!isUiEnglish() && st.hasRaw && raw === st.lastRaw && titleDesc.get.call(liveEl) === st.lastTranslated) {
                return;
              }
              const zh = !isUiEnglish() && raw ? resolveAttrTranslation(raw.trim(), liveEl) || raw : raw;
              st.lastRaw = raw;
              st.lastTranslated = zh;
              st.hasRaw = true;
              if (titleDesc.get.call(liveEl) !== zh) titleDesc.set.call(liveEl, zh);
            }
          });
          swarmShieldRefreshers.push(() => {
            if (!st.hasRaw) return;
            const zh = !isUiEnglish() && st.lastRaw ? resolveAttrTranslation(st.lastRaw.trim(), liveEl) || st.lastRaw : st.lastRaw;
            st.lastTranslated = zh;
            if (titleDesc.get.call(liveEl) !== zh) titleDesc.set.call(liveEl, zh);
          });
          swarmShieldCleanups.push((restoreRaw) => {
            try {
              delete liveEl.title;
            } catch (e) {}
            if (restoreRaw && st.hasRaw) titleDesc.set.call(liveEl, st.lastRaw);
          });
        }

        const swarmTitleEl = document.getElementById('swarm-title');
        if (swarmTitleEl) {
          const st = { hasRaw: false, lastRaw: '', lastTranslated: '' };
          const curTitle = titleDesc.get.call(swarmTitleEl) || '';
          if (curTitle) {
            st.hasRaw = true;
            st.lastRaw = curTitle.replace(/^未命名蜂群(?=\n|$)/, 'Untitled swarm');
          }
          Object.defineProperty(swarmTitleEl, 'title', {
            configurable: true,
            get() {
              const nowT = titleDesc.get.call(swarmTitleEl);
              if (!isUiEnglish() && st.hasRaw && nowT === st.lastTranslated) return st.lastRaw;
              return nowT;
            },
            set(v) {
              const raw = String(v ?? '');
              if (!isUiEnglish() && st.hasRaw && raw === st.lastRaw && titleDesc.get.call(swarmTitleEl) === st.lastTranslated) {
                return;
              }
              const zh = !isUiEnglish() ? raw.replace(/^Untitled swarm(?=\n|$)/, '未命名蜂群') : raw;
              st.lastRaw = raw;
              st.lastTranslated = zh;
              st.hasRaw = true;
              if (titleDesc.get.call(swarmTitleEl) !== zh) titleDesc.set.call(swarmTitleEl, zh);
            }
          });
          swarmShieldRefreshers.push(() => {
            if (!st.hasRaw) return;
            const zh = !isUiEnglish() ? st.lastRaw.replace(/^Untitled swarm(?=\n|$)/, '未命名蜂群') : st.lastRaw;
            st.lastTranslated = zh;
            if (titleDesc.get.call(swarmTitleEl) !== zh) titleDesc.set.call(swarmTitleEl, zh);
          });
          swarmShieldCleanups.push((restoreRaw) => {
            try {
              delete swarmTitleEl.title;
            } catch (e) {}
            if (restoreRaw && st.hasRaw) titleDesc.set.call(swarmTitleEl, st.lastRaw);
          });
        }
      }

      for (let i = 0; i < swarmShieldRefreshers.length; i++) {
        try {
          swarmShieldRefreshers[i]();
        } catch (e) {}
      }
    }

    window.__ag_i18n_observer = new MutationObserver((mutations) => {
      if (isUiEnglish()) return;
      const batchSafeSet = new Set();
      for (let i = 0; i < mutations.length; i++) {
        const m = mutations[i];
        if (m.type === 'characterData') {
          const t = m.target;
          if (!t) continue;
          const rec = origTextMap.get(t);
          if (rec && rec.lastVal === t.nodeValue && rec.ver === PATCH_VERSION) {
            continue;
          }
          if (t.parentElement && !isExcludedElement(t.parentElement, batchSafeSet)) {
            dirtyRoots.add(t);
          }
        } else if (m.type === 'attributes') {
          const el = m.target;
          const attr = m.attributeName;
          if (!el || el.nodeType !== 1 || !attr) continue;
          if (attr !== 'title' && attr !== 'placeholder' && attr !== 'aria-label') continue;
          const origDataAttr = 'data-ag-orig-' + attr;
          if (
            el['__ag_attr_ver_' + attr] === PATCH_VERSION &&
            el.getAttribute(origDataAttr + '-last') === el.getAttribute(attr)
          ) {
            continue;
          }
          if (canTranslateElementAttrs(el, batchSafeSet)) {
            try {
              translateSingleAttr(el, attr, origDataAttr, resolveAttrTranslation);
            } catch (e) {}
          }
        } else if (m.type === 'childList' && m.addedNodes.length > 0) {
          if (m.target && m.target.nodeType === 1 && isExcludedElement(m.target, batchSafeSet)) {
            if (isExemptSubtree(m.target)) {
              for (let j = 0; j < m.addedNodes.length; j++) {
                const n = m.addedNodes[j];
                if (n && n.nodeType === 1) {
                  if (n.matches && (n.matches('[data-testid="model-quota-plan-footer"]') || n.matches('[data-testid="context-usage-panel"]'))) {
                    dirtyRoots.add(n);
                  } else if (n.querySelector) {
                    const qf = n.querySelector('[data-testid="model-quota-plan-footer"]');
                    if (qf) dirtyRoots.add(qf);
                    const cp = n.querySelector('[data-testid="context-usage-panel"]');
                    if (cp) dirtyRoots.add(cp);
                  }
                }
              }
            }
            if (
              m.target.closest &&
              !m.target.closest('pre, code, .monaco-editor, .monaco-diff-editor, .xterm') &&
              m.target.closest('[data-markdown-root]')
            ) {
              for (let j = 0; j < m.addedNodes.length; j++) {
                const n = m.addedNodes[j];
                if (
                  n.nodeType === 1 &&
                  ((n.matches && n.matches(MARKDOWN_UI_ATTR_SELECTOR)) ||
                    (n.firstElementChild && n.querySelector && n.querySelector(MARKDOWN_UI_ATTR_SELECTOR)))
                ) {
                  dirtyRoots.add(n);
                }
              }
            }
            continue;
          }
          for (let j = 0; j < m.addedNodes.length; j++) {
            const n = m.addedNodes[j];
            if (n.nodeType === 1 || n.nodeType === 3) {
              dirtyRoots.add(n);
            }
          }
        }
      }
      if (dirtyRoots.size > 0) {
        scheduleFlush();
      }
    });

    function installNativeContextMenuTranslator() {
      if (IS_SWARM_PLUGIN_FRAME || typeof document === 'undefined') return;
      if (window.__ag_cm_translate_listener) {
        try {
          document.removeEventListener('__ag_cm_req', window.__ag_cm_translate_listener);
        } catch (e) {}
        window.__ag_cm_translate_listener = null;
      }

      const cmDummyBtn = document.createElement('button');
      cmDummyBtn.type = 'button';
      cmDummyBtn.setAttribute('role', 'menuitem');

      // 用户自定义词条键集（user/i18n.override.json 优先级高于 CM_SCOPED_DICT 与自绘右键卡片）
      const userOverrideExact = new Set();
      const userOverrideCi = new Set();
      if (Array.isArray(boot.i18nOverrideKeys)) {
        for (let i = 0; i < boot.i18nOverrideKeys.length; i++) {
          const ok = String(boot.i18nOverrideKeys[i] || '');
          if (!ok) continue;
          userOverrideExact.add(ok);
          userOverrideCi.add(ok.replace(RE_CURLY_APOS, "'").toLowerCase());
        }
      }
      function hasUserOverrideKey(s) {
        if (typeof userOverrideLookupCore(s) === 'string') return true;
        if (userOverrideExact.size === 0 || !s) return false;
        if (userOverrideExact.has(s)) return true;
        const norm = s.replace(RE_CURLY_APOS, "'");
        if (userOverrideExact.has(norm)) return true;
        const c0 = norm.charCodeAt(0);
        return c0 >= 65 && c0 <= 90 && userOverrideCi.has(norm.toLowerCase());
      }
      function lookupUserOverride(s) {
        const directOv = userOverrideLookupCore(s);
        if (typeof directOv === 'string') return directOv;
        if (!hasUserOverrideKey(s)) return null;
        const hit = dictLookup(s);
        return typeof hit === 'string' ? hit : null;
      }
      window.__ag_lookup_user_override = lookupUserOverride;

      // 仅作用于原生上下文菜单的限定词表（避免 Forward/Hide/Open In/Quote/Comment 污染主界面非菜单区域，并将菜单 Back 校准为“后退”）
      const CM_SCOPED_DICT = Object.assign(Object.create(null), {
        Back: '后退',
        Forward: '前进',
        Quote: '引用',
        Comment: '评论',
        Hide: '隐藏',
        Standalone: '独立对话',
        'Open In': '打开方式',
        'Open in': '打开方式'
      });

      const FIXED_SUBMENU_ACTION_IDS = new Set([
        'group-new',
        'group-remove',
        'group-outside',
        'group-outside-of-group',
        'project-new',
        'project-remove',
        'project-outside',
        'project-outside-of-project'
      ]);

      const RE_CM_DEFAULT_SUFFIX = /^(.+?)\s*\(Default\)$/i;
      const RE_CM_PIN_ENTIRE = /^(Pin Entire|Pin|Unpin)\s+(Project|Workspace|Repository|Repo)$/i;
      const RE_CM_ENTITY_OP = /^(New|Move to|Remove from)\s+(Project|Workspace|Group|Repository|Repo)(\.\.\.|\u2026)?$/i;
      const CM_ENTITY_NOUN_ZH = {
        project: '项目',
        workspace: '工作区',
        group: '分组',
        repository: '仓库',
        repo: '仓库'
      };

      function isUserNamedContextMenuItem(item, parentId) {
        const id = typeof item.id === 'string' ? item.id : '';
        if (
          (parentId === 'move-to-group' || parentId === 'move-to-project') &&
          !FIXED_SUBMENU_ACTION_IDS.has(id)
        ) {
          return true;
        }
        if (
          item.type === 'checkbox' &&
          id &&
          /^(?:group|project)-(?!new$|remove$|outside)/i.test(id)
        ) {
          return true;
        }
        return false;
      }

      function translateSingleContextMenuLabel(rawLabel) {
        if (typeof rawLabel !== 'string' || !rawLabel) return rawLabel;
        const trimmed = rawLabel.trim();
        if (!trimmed) return rawLabel;

        const userHit = lookupUserOverride(trimmed);
        if (typeof userHit === 'string') {
          return rawLabel.replace(trimmed, () => userHit);
        }

        const scopedHit = CM_SCOPED_DICT[trimmed];
        if (typeof scopedHit === 'string') {
          return rawLabel.replace(trimmed, () => scopedHit);
        }

        const direct = computeTextTranslation(rawLabel, cmDummyBtn);
        if (typeof direct === 'string' && direct !== rawLabel) return direct;

        const mDef = trimmed.match(RE_CM_DEFAULT_SUFFIX);
        if (mDef) {
          const baseRaw = mDef[1].trim();
          const baseZh =
            (hasUserOverrideKey(baseRaw) && dictLookup(baseRaw)) ||
            CM_SCOPED_DICT[baseRaw] ||
            dictLookup(baseRaw) ||
            computeTextTranslation(baseRaw, cmDummyBtn) ||
            baseRaw;
          return rawLabel.replace(trimmed, () => baseZh + '（默认）');
        }

        const mPin = trimmed.match(RE_CM_PIN_ENTIRE);
        if (mPin) {
          const nounZh = CM_ENTITY_NOUN_ZH[mPin[2].toLowerCase()] || mPin[2];
          const verbZh = /^pin\s+entire/i.test(mPin[1]) ? '置顶整个' : /^pin/i.test(mPin[1]) ? '置顶' : '取消置顶';
          return rawLabel.replace(trimmed, () => verbZh + nounZh);
        }

        const mOp = trimmed.match(RE_CM_ENTITY_OP);
        if (mOp) {
          const nounZh = CM_ENTITY_NOUN_ZH[mOp[2].toLowerCase()] || mOp[2];
          const actLower = mOp[1].toLowerCase();
          const dots = mOp[3] || '';
          const outZh =
            actLower === 'new'
              ? '新建' + nounZh + dots
              : actLower === 'move to'
                ? '移至' + nounZh + dots
                : '从' + nounZh + '移除' + dots;
          return rawLabel.replace(trimmed, () => outZh);
        }

        return rawLabel;
      }

      function translateContextMenuItems(items, parentId = '') {
        if (!ENABLED || isUiEnglish()) return items;
        if (!Array.isArray(items) || items.length === 0) return items;
        let anyChanged = false;
        const out = new Array(items.length);
        for (let i = 0; i < items.length; i++) {
          const it = items[i];
          if (!it || typeof it !== 'object' || it.type === 'separator') {
            out[i] = it;
            continue;
          }
          const curId = typeof it.id === 'string' ? it.id : '';
          let nextLabel = it.label;
          if (typeof it.label === 'string' && it.label && !isUserNamedContextMenuItem(it, parentId)) {
            nextLabel = translateSingleContextMenuLabel(it.label);
          }
          let nextSub = it.submenu;
          if (Array.isArray(it.submenu) && it.submenu.length > 0) {
            nextSub = translateContextMenuItems(it.submenu, curId);
          }
          if (nextLabel !== it.label || nextSub !== it.submenu) {
            anyChanged = true;
            const copy = Object.assign({}, it, { label: nextLabel });
            if (Array.isArray(it.submenu)) copy.submenu = nextSub;
            out[i] = copy;
          } else {
            out[i] = it;
          }
        }
        return anyChanged ? out : items;
      }

      const onTranslateContextMenuReq = (ev) => {
        if (!ENABLED || isUiEnglish()) return;
        const rawReq = ev && typeof ev.detail === 'string' ? ev.detail : '';
        if (!rawReq) return;
        try {
          const parsed = JSON.parse(rawReq);
          if (Array.isArray(parsed) && parsed.length > 0) {
            const translated = translateContextMenuItems(parsed, '');
            if (translated !== parsed) {
              document.dispatchEvent(new CustomEvent('__ag_cm_res', { detail: JSON.stringify(translated) }));
            }
            return;
          }
          if (
            parsed &&
            typeof parsed === 'object' &&
            typeof parsed.reqId === 'string' &&
            parsed.reqId &&
            Array.isArray(parsed.items) &&
            parsed.items.length > 0
          ) {
            const translated = translateContextMenuItems(parsed.items, '');
            if (translated !== parsed.items) {
              document.dispatchEvent(
                new CustomEvent('__ag_cm_res', {
                  detail: JSON.stringify({ reqId: parsed.reqId, items: translated })
                })
              );
            }
          }
        } catch (e) {}
      };

      document.addEventListener('__ag_cm_req', onTranslateContextMenuReq);
      window.__ag_cm_translate_listener = onTranslateContextMenuReq;
      window.__ag_translate_context_menu_items = translateContextMenuItems;
      window.__ag_cleanup_fns.push(() => {
        if (window.__ag_cm_translate_listener === onTranslateContextMenuReq) {
          try {
            document.removeEventListener('__ag_cm_req', onTranslateContextMenuReq);
          } catch (e) {}
          window.__ag_cm_translate_listener = null;
        }
        if (window.__ag_translate_context_menu_items === translateContextMenuItems) {
          window.__ag_translate_context_menu_items = null;
        }
        if (window.__ag_lookup_user_override === lookupUserOverride) {
          window.__ag_lookup_user_override = null;
        }
      });
    }

    installNativeContextMenuTranslator();

    function applyI18nDomState() {
      if (!document.body) return;
      if (isUiEnglish()) {
        dirtyRoots.clear();
        pending = false;
        if (flushRafId) {
          try {
            cancelAnimationFrame(flushRafId);
          } catch (e) {}
          flushRafId = null;
        }
        if (fallbackTimer) {
          clearTimeout(fallbackTimer);
          fallbackTimer = null;
        }
        if (window.__ag_i18n_observer) {
          try {
            window.__ag_i18n_observer.disconnect();
          } catch (e) {}
        }
        if (IS_SWARM_PLUGIN_FRAME) {
          if (swarmShieldCleanups.length === 0 && typeof window.__ag_cleanup_swarm_dom_shields === 'function') {
            try {
              window.__ag_cleanup_swarm_dom_shields(true);
            } catch (e) {}
          }
          for (let i = 0; i < swarmShieldRefreshers.length; i++) {
            try {
              swarmShieldRefreshers[i]();
            } catch (e) {}
          }
        }
        restoreAllTranslations(document.body);
      } else {
        if (IS_SWARM_PLUGIN_FRAME && swarmShieldCleanups.length === 0) {
          installSwarmDomShields();
        } else if (IS_SWARM_PLUGIN_FRAME) {
          for (let i = 0; i < swarmShieldRefreshers.length; i++) {
            try {
              swarmShieldRefreshers[i]();
            } catch (e) {}
          }
        }
        try {
          scanAndTranslate(document.body);
        } catch (e) {}
        if (window.__ag_i18n_observer) {
          try {
            window.__ag_i18n_observer.disconnect();
            window.__ag_i18n_observer.observe(document.body, I18N_OBS_OPTS);
          } catch (e) {}
        }
      }
      if (typeof window.__ag_sync_warm_night_btn_fn === 'function') {
        window.__ag_sync_warm_night_btn_fn();
      }
    }
    window.__ag_apply_i18n_dom_state = applyI18nDomState;

    if (document.body) {
      applyI18nDomState();
    }
  } else {
    if (window.__ag_cm_translate_listener) {
      try {
        document.removeEventListener('__ag_cm_req', window.__ag_cm_translate_listener);
      } catch (e) {}
      window.__ag_cm_translate_listener = null;
    }
    window.__ag_translate_context_menu_items = null;
    window.__ag_lookup_user_override = null;
    if (IS_SWARM_PLUGIN_FRAME && typeof window.__ag_cleanup_swarm_dom_shields === 'function') {
      try {
        window.__ag_cleanup_swarm_dom_shields(true);
      } catch (e) {}
    }
    window.__ag_apply_i18n_dom_state = () => {
      if (document.body) restoreAllTranslations(document.body);
    };
    if (document.body) {
      restoreAllTranslations(document.body);
    }
  }

  // 若由 Page.addScriptToEvaluateOnNewDocument 在 <head> 早期触发（此时 document.body === null），
  // 挂载单次 DOMContentLoaded 钩子，确保样式排在原生 <link> 之后，并在 body 就绪后完成监听挂载
  if (document.body) {
    window.__ag_body_ready = true;
  } else {
    window.__ag_body_ready = false;
    window.__ag_dcl_handler = () => {
      window.__ag_dcl_handler = null;
      if (MODULES.customCss && CUSTOM_CSS_TEXT && !document.getElementById('ag-user-plugin-widgets')) {
        applyUserCustomCss(CUSTOM_CSS_TEXT);
      }
      ensureStylesAtEndOfHead();
      if (document.body) {
        if (window.__ag_theme_mode_observer) {
          try {
            window.__ag_theme_mode_observer.observe(document.body, {
              attributes: true,
              attributeFilter: ['class']
            });
          } catch (e) {}
        } else if (typeof MutationObserver !== 'undefined') {
          try {
            const modeObs = new MutationObserver(() => {
              if (typeof window.__ag_sync_preset_fn === 'function') {
                window.__ag_sync_preset_fn();
              }
            });
            modeObs.observe(document.body, { attributes: true, attributeFilter: ['class'] });
            if (document.documentElement) {
              modeObs.observe(document.documentElement, {
                attributes: true,
                attributeFilter: ['class', 'style', 'data-theme']
              });
            }
            window.__ag_theme_mode_observer = modeObs;
          } catch (e) {}
        }
      }
      syncChuanbanPreset();
      if (typeof window.__ag_ensure_warm_night_btn_fn === 'function' && document.body) {
        if (window.__ag_appearance_toggle_observer) {
          try {
            window.__ag_appearance_toggle_observer.disconnect();
            window.__ag_appearance_toggle_observer.observe(document.body, { childList: true, subtree: true });
          } catch (e) {}
        }
        window.__ag_ensure_warm_night_btn_fn(document);
      }
      ensureMetricsDomObserver();
      checkRouteAndMountMetrics();
      if (typeof window.__ag_sync_token_analytics_fn === 'function' && document.body) {
        try {
          window.__ag_sync_token_analytics_fn();
        } catch (e) {}
      }
      if (typeof window.__ag_apply_i18n_dom_state === 'function' && document.body) {
        window.__ag_apply_i18n_dom_state();
      } else if (document.body) {
        restoreAllTranslations(document.body);
      }
      window.__ag_body_ready = true;
    };
    window.addEventListener('DOMContentLoaded', window.__ag_dcl_handler, { once: true });
  }

  /* __AG_TOKEN_ANALYTICS_JS_START__ */
  // ============================================================================
  // 4.5 系统设置弹窗「Token 统计」Tab（增量 SQLite 多维归因分析）
  // ============================================================================
  if (!IS_SWARM_PLUGIN_FRAME && ENABLED && MODULES.tokenAnalytics) {
    (() => {
      if (window.location && String(window.location.protocol || '').startsWith('plugin:')) return;

      const NAV_SECTION_ID = 'ag-token-nav-section';
      const NAV_BTN_ID = 'ag-token-nav-btn';
      const PANEL_ID = 'ag-token-analytics-panel';
      const HM_TOOLTIP_ID = 'ag-ta-tooltip';
      const CACHE_TTL_MS = 60000;
      const REQUEST_TIMEOUT_MS = 25000;

      /* TOKEN_ANALYTICS_LOGIC_START */
      const TA_SCENARIO_ORDER = ['tools', 'subagent', 'chat', 'planning', 'memory', 'internal'];
      const TA_SCENARIO_META = {
        tools: {
          label: '工具执行轮次',
          labelEn: 'Tool Execution',
          desc: '触发读/写/终端/检索工具的推理轮次',
          descEn: 'Turns invoking read/write/terminal/search tools',
          color: 'var(--ag-ta-c1)'
        },
        subagent: {
          label: '子 Agent',
          labelEn: 'Subagents',
          desc: 'research / self / browser 等独立子轨迹',
          descEn: 'Isolated trajectories (research / self / browser, etc.)',
          color: 'var(--ag-ta-c2)'
        },
        chat: {
          label: '纯对话与回复',
          labelEn: 'Direct Chat',
          desc: '无工具调用的直接问答与总结输出',
          descEn: 'Direct Q&A and synthesis without tool calls',
          color: 'var(--ag-ta-c3)'
        },
        planning: {
          label: '规划与编排',
          labelEn: 'Planning & Orchestration',
          desc: 'Orchestrator / Plan 架构规划轮次',
          descEn: 'Orchestrator & step-by-step architecture planning',
          color: 'var(--ag-ta-c4)'
        },
        memory: {
          label: '记忆与上下文压缩',
          labelEn: 'Memory & Compaction',
          desc: 'MEMORY.md 读写与上下文压缩检查点',
          descEn: 'MEMORY.md operations and context compaction checkpoints',
          color: 'var(--ag-ta-c5)'
        },
        internal: {
          label: 'CLI / 重试与内部',
          labelEn: 'CLI / Retries & Internal',
          desc: 'CLI 会话与无步关联重试/中止调用',
          descEn: 'Headless CLI sessions and unlinked retries/aborts',
          color: 'var(--ag-ta-c6)'
        }
      };
      function taGetScenarioLabel(key) {
        const m = TA_SCENARIO_META[key];
        if (!m) return key;
        return isUiEnglish() ? m.labelEn : m.label;
      }
      function taGetScenarioDesc(key) {
        const m = TA_SCENARIO_META[key];
        if (!m) return '';
        return isUiEnglish() ? m.descEn : m.desc;
      }

      function taCreateDefaultState() {
        return {
          metric: 'weighted',
          rangeDays: 30,
          dailyMode: 'heatmap',
          modelGroup: 'model',
          explorerMode: 'sessions',
          selectedDate: null,
          selectedProject: 'ALL',
          selectedModel: null,
          selectedScenario: null,
          search: '',
          sort: 'metric',
          onlyLowCache: false,
          expandedIds: new Set(),
          costCurrency: typeof localStorage !== 'undefined' && localStorage.getItem('ag-ta-currency') === 'CNY' ? 'CNY' : 'USD'
        };
      }

      const TA_USD_TO_CNY = 7.25;

      function taResolveModelPricing(modelName, dateStr) {
        const n = String(modelName || '').toLowerCase();
        const d = String(dateStr || '');
        if (n.includes('argon')) return { inPerM: 2.0, cachePerM: 0.2, outPerM: 12.0, estimated: false };
        if (n.includes('carbon')) {
          return d && d >= '2026-12-01'
            ? { inPerM: 1.5, cachePerM: 0.15, outPerM: 9.0, estimated: false }
            : { inPerM: 2.0, cachePerM: 0.2, outPerM: 12.0, estimated: false };
        }
        if (n.includes('hydrogen')) return { inPerM: 0.15, cachePerM: 0.015, outPerM: 0.8, estimated: true };
        if (n.includes('neon') || n.includes('orchestrator')) return { inPerM: 0.3, cachePerM: 0.03, outPerM: 2.5, estimated: false };
        if (n.includes('flash-lite') || n.includes('flash lite')) return { inPerM: 0.1, cachePerM: 0.01, outPerM: 0.4, estimated: false };
        if (n.includes('gemini') && n.includes('flash')) return { inPerM: 0.3, cachePerM: 0.03, outPerM: 2.5, estimated: false };
        if (n.includes('gemini') && n.includes('pro')) return { inPerM: 1.25, cachePerM: 0.125, outPerM: 10.0, estimated: false };
        if (n.includes('claude') && n.includes('opus')) return { inPerM: 5.0, cachePerM: 0.5, outPerM: 25.0, estimated: false };
        if (n.includes('claude') && n.includes('sonnet')) return { inPerM: 3.0, cachePerM: 0.3, outPerM: 15.0, estimated: false };
        if (n.includes('claude') && n.includes('haiku')) return { inPerM: 1.0, cachePerM: 0.1, outPerM: 5.0, estimated: false };
        if (n.includes('gpt')) return { inPerM: 2.5, cachePerM: 0.25, outPerM: 10.0, estimated: false };
        return { inPerM: 1.0, cachePerM: 0.1, outPerM: 4.0, estimated: true };
      }

      function taEstimateFactCost(f) {
        const p = taResolveModelPricing(f?.model || f?.pool || f?.key || '', f?.date || '');
        const inTok = Number(f?.inTok) || 0;
        const cacheTok = Number(f?.cacheRead) || 0;
        const outTok = Number(f?.outTok) || 0;
        const inUsd = (inTok / 1e6) * p.inPerM;
        const cacheUsd = (cacheTok / 1e6) * p.cachePerM;
        const outUsd = (outTok / 1e6) * p.outPerM;
        const costUsd = inUsd + cacheUsd + outUsd;
        const uncachedCacheEquiv = (cacheTok / 1e6) * p.inPerM;
        const cacheSavedUsd = Math.max(0, uncachedCacheEquiv - cacheUsd);
        return { costUsd, cacheSavedUsd, inUsd, cacheUsd, outUsd };
      }

      function taFormatCurrency(usdAmount, currency = 'USD', compact = false) {
        const isCny = String(currency || 'USD').toUpperCase() === 'CNY';
        const sym = isCny ? '¥' : '$';
        const raw = Number(usdAmount) || 0;
        const val = isCny ? raw * TA_USD_TO_CNY : raw;
        if (!Number.isFinite(val) || val <= 0) return `${sym}0.00`;
        if (val < 0.01) return `${sym}${val.toFixed(4)}`;
        if (compact && val >= 1000) return `${sym}${(val / 1000).toFixed(2)}k`;
        if (val >= 100) return `${sym}${val.toFixed(1)}`;
        return `${sym}${val.toFixed(2)}`;
      }

      function taFormatCompact(tokens) {
        if (typeof tokens !== 'number' || !Number.isFinite(tokens) || tokens <= 0) return '0';
        if (tokens >= 1e9) return `${(tokens / 1e9).toFixed(2)}B`;
        if (tokens >= 1e8) return `${Math.round(tokens / 1e6)}M`;
        if (tokens >= 1e6) return `${Number((tokens / 1e6).toFixed(1))}M`;
        if (tokens >= 1e3) return `${Math.round(tokens / 1e3)}k`;
        return `${Math.round(tokens)}`;
      }

      function taGetMetricVal(obj, metric = 'weighted') {
        if (!obj) return 0;
        if (metric === 'calls') return obj.calls || 0;
        if (metric === 'total') return obj.total ?? ((obj.inTok || 0) + (obj.cacheRead || 0) + (obj.outTok || 0));
        if (metric === 'billable') return obj.billable ?? ((obj.inTok || 0) + (obj.outTok || 0));
        return obj.weighted ?? Math.round((obj.inTok || 0) + 0.1 * (obj.cacheRead || 0) + 6 * (obj.outTok || 0));
      }

      function taFormatMetricVal(obj, metric = 'weighted') {
        const val = taGetMetricVal(obj, metric);
        if (metric === 'calls') return isUiEnglish() ? val.toLocaleString('en-US') : `${val.toLocaleString('en-US')} 次`;
        return taFormatCompact(val);
      }

      function taCalcCacheRate(obj) {
        const inp = (obj?.inTok || 0) + (obj?.cacheRead || 0);
        return inp > 0 ? obj.cacheRead / inp : null;
      }

      function taLocalDateStr(tsSec) {
        const d = new Date(tsSec * 1000);
        const y = d.getFullYear();
        const m = String(d.getMonth() + 1).padStart(2, '0');
        const day = String(d.getDate()).padStart(2, '0');
        return `${y}-${m}-${day}`;
      }

      function taCalcDateRangeBounds(rangeDays, nowSec) {
        if (!rangeDays || rangeDays >= 365) return null;
        const effectiveSec = Math.max(Number(nowSec) || 0, Math.floor(Date.now() / 1000));
        const end = new Date(effectiveSec * 1000);
        end.setHours(0, 0, 0, 0);
        const start = new Date(end.getTime() - (rangeDays - 1) * 86400000);
        return {
          minDate: taLocalDateStr(Math.floor(start.getTime() / 1000)),
          maxDate: taLocalDateStr(Math.floor(end.getTime() / 1000))
        };
      }

      function taIsDateInRange(dateStr, rangeDays, nowSec, precomputedBounds = undefined) {
        if (!rangeDays || rangeDays >= 365) return true;
        if (!dateStr) return false;
        const bounds = precomputedBounds !== undefined ? precomputedBounds : taCalcDateRangeBounds(rangeDays, nowSec);
        if (!bounds) return true;
        return dateStr >= bounds.minDate && dateStr <= bounds.maxDate;
      }

      function taFilterAndSortSessions(baseSessions, state) {
        if (!Array.isArray(baseSessions) || baseSessions.length === 0) return [];
        const metric = state?.metric || 'weighted';
        const searchKw = String(state?.search || '').trim().toLowerCase();
        const onlyLow = Boolean(state?.onlyLowCache);
        const sortBy = state?.sort || 'metric';
        const filtered =
          !onlyLow && !searchKw
            ? baseSessions.slice()
            : baseSessions.filter((s) => {
                if (onlyLow && !s.lowCacheWarning) return false;
                if (searchKw && !s._searchHay.includes(searchKw)) return false;
                return true;
              });
        return filtered.sort((a, b) => {
          if (sortBy === 'total') return b.total - a.total;
          if (sortBy === 'weighted') return b.weighted - a.weighted;
          if (sortBy === 'inTok') return b.inTok - a.inTok;
          if (sortBy === 'outTok') return b.outTok - a.outTok;
          if (sortBy === 'calls') return b.calls - a.calls;
          if (sortBy === 'lowCache') return (a.cacheRate ?? 1) - (b.cacheRate ?? 1);
          if (sortBy === 'recent') return (b.lastTs || 0) - (a.lastTs || 0);
          return taGetMetricVal(b, metric) - taGetMetricVal(a, metric);
        });
      }

      function taMakeEmptyTotals() {
        return {
          calls: 0,
          inTok: 0,
          cacheRead: 0,
          outTok: 0,
          thinkTok: 0,
          respTok: 0,
          total: 0,
          weighted: 0,
          billable: 0,
          costUsd: 0,
          cacheSavedUsd: 0,
          inUsd: 0,
          cacheUsd: 0,
          outUsd: 0
        };
      }

      function taAddTotals(acc, f) {
        acc.calls += f.calls || 0;
        acc.inTok += f.inTok || 0;
        acc.cacheRead += f.cacheRead || 0;
        acc.outTok += f.outTok || 0;
        acc.thinkTok += f.thinkTok || 0;
        acc.respTok += f.respTok || 0;
        acc.total += f.total || 0;
        acc.weighted += f.weighted || 0;
        acc.billable += f.billable || 0;
        const est = Number.isFinite(f?.costUsd)
          ? {
              costUsd: f.costUsd,
              cacheSavedUsd: Number(f.cacheSavedUsd) || 0,
              inUsd: Number(f.inUsd) || 0,
              cacheUsd: Number(f.cacheUsd) || 0,
              outUsd: Number(f.outUsd) || 0
            }
          : taEstimateFactCost(f);
        acc.costUsd += est.costUsd;
        acc.cacheSavedUsd += est.cacheSavedUsd;
        acc.inUsd += est.inUsd;
        acc.cacheUsd += est.cacheUsd;
        acc.outUsd += est.outUsd;
      }

      function taBuildHeatmapGrid(dailyMap, { weeks = 26, nowSec, metric = 'weighted', rangeDays = 30, selectedDate = null, rangeBounds = undefined } = {}) {
        const effectiveSec = Math.max(Number(nowSec) || 0, Math.floor(Date.now() / 1000));
        const bounds = rangeBounds !== undefined ? rangeBounds : taCalcDateRangeBounds(rangeDays, effectiveSec);
        const end = new Date(effectiveSec * 1000);
        end.setHours(0, 0, 0, 0);
        const endDow = (end.getDay() + 6) % 7;
        const endWeekMonday = new Date(end.getTime() - endDow * 86400000);
        const startMonday = new Date(endWeekMonday.getTime() - (weeks - 1) * 7 * 86400000);

        const gridDays = [];
        const weekCols = [];
        let curCol = [];

        for (let cursor = new Date(startMonday); cursor.getTime() <= end.getTime(); cursor = new Date(cursor.getTime() + 86400000)) {
          const date = `${cursor.getFullYear()}-${String(cursor.getMonth() + 1).padStart(2, '0')}-${String(cursor.getDate()).padStart(2, '0')}`;
          const dow = (cursor.getDay() + 6) % 7;
          if (dow === 0 && curCol.length > 0) {
            weekCols.push(curCol);
            curCol = [];
          }
          const rec = dailyMap instanceof Map ? dailyMap.get(date) : dailyMap?.[date];
          const dayObj = {
            date,
            month: cursor.getMonth() + 1,
            dayOfMonth: cursor.getDate(),
            dow,
            calls: rec?.calls || 0,
            inTok: rec?.inTok || 0,
            cacheRead: rec?.cacheRead || 0,
            outTok: rec?.outTok || 0,
            total: rec?.total || 0,
            weighted: rec?.weighted || 0,
            billable: rec?.billable || 0,
            costUsd: rec?.costUsd || 0,
            cacheSavedUsd: rec?.cacheSavedUsd || 0,
            topProject: rec?.topProject || '',
            inRange: taIsDateInRange(date, rangeDays, effectiveSec, bounds),
            selected: selectedDate === date,
            level: 0
          };
          gridDays.push(dayObj);
          curCol.push(dayObj);
        }
        if (curCol.length > 0) {
          while (curCol.length < 7) curCol.push(null);
          weekCols.push(curCol);
        }

        const posVals = gridDays
          .map((d) => taGetMetricVal(d, metric))
          .filter((v) => v > 0)
          .sort((a, b) => a - b);
        const quantile = (p) => (posVals.length ? posVals[Math.min(posVals.length - 1, Math.floor(posVals.length * p))] : 0);
        const t1 = quantile(0.25);
        const t2 = quantile(0.55);
        const t3 = quantile(0.82);

        for (const d of gridDays) {
          const val = taGetMetricVal(d, metric);
          if (val <= 0) d.level = 0;
          else if (val <= t1) d.level = 1;
          else if (val <= t2) d.level = 2;
          else if (val <= t3) d.level = 3;
          else d.level = 4;
        }

        let streak = 0;
        for (let i = gridDays.length - 1; i >= 0; i -= 1) {
          if (gridDays[i].total > 0) streak += 1;
          else break;
        }

        const last14 = gridDays.slice(-14);
        return { weeks: weekCols, days: gridDays, last14, streak };
      }

      function taComputeViewModel(payload, state, { heatmapWeeks = 26 } = {}) {
        const nowSec = Math.max(Number(payload?.nowSec) || 0, Math.floor(Date.now() / 1000));
        const facts = Array.isArray(payload?.facts) ? payload.facts : [];
        const conversations = payload?.conversations || {};
        const metric = state?.metric || 'weighted';
        const rangeDays = Number(state?.rangeDays || 30);
        const rangeBounds = taCalcDateRangeBounds(rangeDays, nowSec);

        function matchesFact(f, { ignoreDate = false, ignoreRange = false, ignoreProject = false, ignoreModel = false, ignoreScenario = false } = {}) {
          if (!ignoreDate && state?.selectedDate) {
            if (f.date !== state.selectedDate) return false;
          } else if (!ignoreRange && rangeBounds) {
            if (f.date < rangeBounds.minDate || f.date > rangeBounds.maxDate) return false;
          }
          const c = conversations[f.cid];
          if (!ignoreProject && state?.selectedProject && state.selectedProject !== 'ALL') {
            if (c?.projectKey !== state.selectedProject) return false;
          }
          if (!ignoreModel && state?.selectedModel) {
            const key = state?.modelGroup === 'pool' ? f.pool : f.model;
            if (key !== state.selectedModel) return false;
          }
          if (!ignoreScenario && state?.selectedScenario) {
            if (f.scenario !== state.selectedScenario) return false;
          }
          return true;
        }

        const kpiTotals = taMakeEmptyTotals();
        const kpiMainTotals = taMakeEmptyTotals();
        const kpiSubTotals = taMakeEmptyTotals();
        const activeDates = new Map();
        const kpiRootIds = new Set();
        const kpiSubIds = new Set();
        const kpiProjKeys = new Set();

        for (const f of facts) {
          if (!matchesFact(f)) continue;
          taAddTotals(kpiTotals, f);
          const c = conversations[f.cid];
          if (c?.isSubagent || f.scenario === 'subagent') taAddTotals(kpiSubTotals, f);
          else taAddTotals(kpiMainTotals, f);
          let dAcc = activeDates.get(f.date);
          if (!dAcc) {
            dAcc = { date: f.date, ...taMakeEmptyTotals() };
            activeDates.set(f.date, dAcc);
          }
          taAddTotals(dAcc, f);
          if (c) {
            const rId = c.rootId && conversations[c.rootId] ? c.rootId : c.id;
            kpiRootIds.add(rId);
            if (c.isSubagent) kpiSubIds.add(c.id);
            if (c.projectKey) kpiProjKeys.add(c.projectKey);
          }
        }

        const activeDayList = [...activeDates.values()];
        const peakDay = activeDayList.reduce(
          (best, d) => (!best || taGetMetricVal(d, metric) > taGetMetricVal(best, metric) ? d : best),
          null
        );
        const mainVal = taGetMetricVal(kpiMainTotals, metric);
        const subVal = taGetMetricVal(kpiSubTotals, metric);
        const msTotal = mainVal + subVal;
        const kpi = {
          ...kpiTotals,
          cacheRate: taCalcCacheRate(kpiTotals),
          activeDays: activeDayList.length,
          windowDays: state?.selectedDate ? 1 : rangeDays >= 365 ? Math.max(1, activeDayList.length) : rangeDays,
          peakDay,
          mainSessions: kpiRootIds.size,
          subagentCount: kpiSubIds.size,
          projectCount: kpiProjKeys.size,
          mainVal,
          subVal,
          mainRatio: msTotal > 0 ? mainVal / msTotal : null,
          subRatio: msTotal > 0 ? subVal / msTotal : null
        };

        const dailyMap = new Map();
        const dailyProjScores = new Map();
        for (const f of facts) {
          if (!matchesFact(f, { ignoreDate: true, ignoreRange: true })) continue;
          let dAcc = dailyMap.get(f.date);
          if (!dAcc) {
            dAcc = { date: f.date, ...taMakeEmptyTotals(), topProject: '' };
            dailyMap.set(f.date, dAcc);
            dailyProjScores.set(f.date, new Map());
          }
          taAddTotals(dAcc, f);
          const pName = conversations[f.cid]?.projectName || '';
          if (pName) {
            const pMap = dailyProjScores.get(f.date);
            pMap.set(pName, (pMap.get(pName) || 0) + taGetMetricVal(f, metric));
          }
        }
        for (const [dt, dAcc] of dailyMap.entries()) {
          const top = [...(dailyProjScores.get(dt)?.entries() || [])].sort((a, b) => b[1] - a[1])[0];
          if (top) dAcc.topProject = top[0];
        }

        const heatmap = taBuildHeatmapGrid(dailyMap, {
          weeks: heatmapWeeks,
          nowSec,
          metric,
          rangeDays,
          selectedDate: state?.selectedDate || null,
          rangeBounds
        });
        const inRangeActive = heatmap.days.filter((d) => d.inRange && d.total > 0);
        const avgDaily =
          inRangeActive.length > 0
            ? inRangeActive.reduce((sum, d) => sum + taGetMetricVal(d, metric), 0) / inRangeActive.length
            : 0;

        const modelMap = new Map();
        for (const f of facts) {
          if (!matchesFact(f, { ignoreModel: true })) continue;
          const key = state?.modelGroup === 'pool' ? f.pool : f.model;
          let mAcc = modelMap.get(key);
          if (!mAcc) {
            mAcc = { key, pool: f.pool, ...taMakeEmptyTotals() };
            modelMap.set(key, mAcc);
          }
          taAddTotals(mAcc, f);
        }
        const models = [...modelMap.values()]
          .map((m) => ({ ...m, cacheRate: taCalcCacheRate(m) }))
          .sort((a, b) => taGetMetricVal(b, metric) - taGetMetricVal(a, metric));

        const scenMap = new Map();
        for (const f of facts) {
          if (!matchesFact(f, { ignoreScenario: true })) continue;
          let sAcc = scenMap.get(f.scenario);
          if (!sAcc) {
            sAcc = { key: f.scenario, ...taMakeEmptyTotals(), subAgents: new Set() };
            scenMap.set(f.scenario, sAcc);
          }
          taAddTotals(sAcc, f);
          if (f.subagentType) {
            const cSub = conversations[f.cid];
            const subLabel =
              f.subagentType === 'worker' && cSub && cSub.agentName ? cSub.agentName : f.subagentType;
            sAcc.subAgents.add(subLabel);
          }
        }
        const scenarios = [...scenMap.values()]
          .map((s) => ({ ...s, subAgents: [...s.subAgents].sort() }))
          .sort((a, b) => taGetMetricVal(b, metric) - taGetMetricVal(a, metric));

        const rootGroups = new Map();
        for (const f of facts) {
          if (!matchesFact(f)) continue;
          const c = conversations[f.cid];
          if (!c) continue;
          const rootId = c.rootId && conversations[c.rootId] ? c.rootId : c.id;
          const rootInfo = conversations[rootId] || c;
          let g = rootGroups.get(rootId);
          if (!g) {
            g = {
              id: rootId,
              title: rootInfo.title,
              projectKey: rootInfo.projectKey,
              projectName: rootInfo.projectName,
              source: rootInfo.source,
              lastTs: rootInfo.lastTs || 0,
              isSubagentRoot: rootInfo.isSubagent,
              agentName: rootInfo.agentName || '',
              modelScores: new Map(),
              scenarioScores: new Map(),
              rolled: taMakeEmptyTotals(),
              childrenMap: new Map()
            };
            rootGroups.set(rootId, g);
          }
          taAddTotals(g.rolled, f);
          if (f.cid === rootId) {
            g.modelScores.set(f.model, (g.modelScores.get(f.model) || 0) + taGetMetricVal(f, metric));
            g.scenarioScores.set(f.scenario, (g.scenarioScores.get(f.scenario) || 0) + taGetMetricVal(f, metric));
          } else {
            let ch = g.childrenMap.get(f.cid);
            if (!ch) {
              ch = {
                id: f.cid,
                title: c.title,
                agentName: c.agentName || f.subagentType || 'subagent',
                lastTs: c.lastTs || 0,
                modelScores: new Map(),
                ...taMakeEmptyTotals()
              };
              g.childrenMap.set(f.cid, ch);
            }
            taAddTotals(ch, f);
            ch.modelScores.set(f.model, (ch.modelScores.get(f.model) || 0) + taGetMetricVal(f, metric));
            if (!g.modelScores.size) {
              g.modelScores.set(f.model, (g.modelScores.get(f.model) || 0) + taGetMetricVal(f, metric));
            }
            if (!g.scenarioScores.size) {
              g.scenarioScores.set(f.scenario, (g.scenarioScores.get(f.scenario) || 0) + taGetMetricVal(f, metric));
            }
          }
        }

        const baseSessions = [...rootGroups.values()].map((g) => {
          const cacheRate = taCalcCacheRate(g.rolled);
          const lowCacheWarning = cacheRate !== null && cacheRate < 0.8 && g.rolled.inTok >= 200000;
          const primaryModel = [...g.modelScores.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] || '';
          const primaryScenario = [...g.scenarioScores.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] || 'internal';
          const children = [...g.childrenMap.values()]
            .map((ch) => ({
              ...ch,
              primaryModel: [...ch.modelScores.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] || '',
              cacheRate: taCalcCacheRate(ch)
            }))
            .sort((a, b) => taGetMetricVal(b, metric) - taGetMetricVal(a, metric));
          const childHay = children.map((c) => `${c.title} ${c.agentName} ${c.id} ${c.primaryModel}`).join(' ');
          const _searchHay = `${g.title} ${g.projectName} ${g.id} ${primaryModel} ${childHay}`.toLowerCase();
          return {
            id: g.id,
            title: g.title,
            projectKey: g.projectKey,
            projectName: g.projectName,
            source: g.source,
            lastTs: g.lastTs,
            primaryModel,
            primaryScenario,
            ...g.rolled,
            cacheRate,
            lowCacheWarning,
            children,
            _searchHay
          };
        });
        const sessions = taFilterAndSortSessions(baseSessions, state);

        const projMap = new Map();
        for (const f of facts) {
          if (!matchesFact(f, { ignoreProject: true })) continue;
          const c = conversations[f.cid];
          if (!c) continue;
          let pAcc = projMap.get(c.projectKey);
          if (!pAcc) {
            pAcc = {
              key: c.projectKey,
              name: c.projectName,
              rootIds: new Set(),
              subIds: new Set(),
              modelScores: new Map(),
              ...taMakeEmptyTotals()
            };
            projMap.set(c.projectKey, pAcc);
          }
          taAddTotals(pAcc, f);
          const rId = c.rootId && conversations[c.rootId] ? c.rootId : c.id;
          pAcc.rootIds.add(rId);
          if (c.isSubagent) pAcc.subIds.add(c.id);
          pAcc.modelScores.set(f.model, (pAcc.modelScores.get(f.model) || 0) + taGetMetricVal(f, metric));
        }

        const projectsSummary = [...projMap.values()]
          .map((p) => ({
            key: p.key,
            name: p.name,
            sessionsCount: p.rootIds.size,
            subagentCount: p.subIds.size,
            topModel: [...p.modelScores.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] || '',
            cacheRate: taCalcCacheRate(p),
            ...taMakeEmptyTotals(),
            calls: p.calls,
            inTok: p.inTok,
            cacheRead: p.cacheRead,
            outTok: p.outTok,
            thinkTok: p.thinkTok,
            respTok: p.respTok,
            total: p.total,
            weighted: p.weighted,
            billable: p.billable,
            costUsd: p.costUsd || 0,
            cacheSavedUsd: p.cacheSavedUsd || 0
          }))
          .sort((a, b) => taGetMetricVal(b, metric) - taGetMetricVal(a, metric));

        return {
          kpi,
          heatmap,
          avgDaily,
          models,
          scenarios,
          baseSessions,
          sessions,
          projectsSummary
        };
      }
      window.__ag_ta_test = {
        taResolveModelPricing,
        taEstimateFactCost,
        taComputeViewModel,
        taFormatCurrency,
        taCreateDefaultState
      };
      /* TOKEN_ANALYTICS_LOGIC_END */

      const esc = (s) =>
        String(s ?? '')
          .replace(/&/g, '&amp;')
          .replace(/</g, '&lt;')
          .replace(/>/g, '&gt;')
          .replace(/"/g, '&quot;');

      const uiState = taCreateDefaultState();
      const dataState = {
        loading: false,
        error: null,
        fetchedAt: 0,
        lastMetricsSig: '',
        modalClosedSinceFetch: false,
        payload: null
      };
      let reqSeq = 0;
      const pendingRequests = new Map();
      let pendingOpenTokenTab = false;
      let pendingOpenTimer = null;
      let searchDebounceTimer = null;
      let cachedBaseVm = { key: '', payloadRef: null, vm: null };
      let tabActive = false;
      let syncRaf = null;
      let warmupPollTimer = null;
      let disposed = false;

      function clearWarmupPollTimer() {
        if (warmupPollTimer) {
          clearTimeout(warmupPollTimer);
          warmupPollTimer = null;
        }
      }
      let hmTooltipVisible = false;
      let hmGlobalListenersBound = false;
      let activeHmCell = null;
      const hmDayByDate = new Map();

      function getOrComputeViewModel() {
        if (!dataState.payload) return null;
        const minuteBucket = Math.floor(Date.now() / 60000);
        const key = `${minuteBucket}|${uiState.metric}|${uiState.rangeDays}|${uiState.selectedDate || ''}|${uiState.selectedProject || 'ALL'}|${uiState.modelGroup || 'model'}|${uiState.selectedModel || ''}|${uiState.selectedScenario || ''}`;
        if (cachedBaseVm.payloadRef === dataState.payload && cachedBaseVm.key === key && cachedBaseVm.vm) {
          return {
            ...cachedBaseVm.vm,
            sessions: taFilterAndSortSessions(cachedBaseVm.vm.baseSessions, uiState)
          };
        }
        const vm = taComputeViewModel(dataState.payload, uiState, { heatmapWeeks: 26 });
        cachedBaseVm = { key, payloadRef: dataState.payload, vm };
        return vm;
      }

      function fmtLastActive(tsSec) {
        if (!tsSec) return '--';
        const en = isUiEnglish();
        const d = new Date(tsSec * 1000);
        const now = new Date();
        const pad2 = (n) => String(n).padStart(2, '0');
        const hm = `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
        const sameDay =
          d.getFullYear() === now.getFullYear() &&
          d.getMonth() === now.getMonth() &&
          d.getDate() === now.getDate();
        if (sameDay) return en ? `Today ${hm}` : `今天 ${hm}`;
        const yest = new Date(now.getTime() - 86400000);
        const isYest =
          d.getFullYear() === yest.getFullYear() &&
          d.getMonth() === yest.getMonth() &&
          d.getDate() === yest.getDate();
        if (isYest) return en ? `Yesterday ${hm}` : `昨天 ${hm}`;
        return `${pad2(d.getMonth() + 1)}-${pad2(d.getDate())} ${hm}`;
      }

      window.__ag_on_token_analytics = (reqId, res) => {
        const entry = pendingRequests.get(String(reqId || ''));
        if (!entry) return;
        pendingRequests.delete(String(reqId || ''));
        clearTimeout(entry.timer);
        if (res && res.ok && res.data) {
          entry.resolve(res.data);
        } else {
          entry.reject(
            new Error(
              res?.error || (isUiEnglish() ? 'Failed to fetch local Token Analytics' : '本地 Token 统计数据获取失败')
            )
          );
        }
      };

      async function fetchTokenAnalytics(force = false, silent = false) {
        if (disposed) return;
        const now = Date.now();
        const curMetricsSig = String(window.__ag_last_metrics?.sig || '');
        const sigChanged = Boolean(curMetricsSig && curMetricsSig !== dataState.lastMetricsSig);
        const reopenedStale = Boolean(dataState.modalClosedSinceFetch && now - dataState.fetchedAt > 3000);
        if (!force && !silent && !sigChanged && !reopenedStale && dataState.payload && now - dataState.fetchedAt < CACHE_TTL_MS) {
          return;
        }
        if (typeof window.__agRequestTokenAnalytics !== 'function') {
          dataState.error = isUiEnglish()
            ? 'Local SQLite Token Analytics is disabled (requires Node.js >= 22.13 and modules.tokenAnalytics)'
            : '当前运行环境未启用本地 SQLite Token 统计（需要 Node.js >= 22.13 且启用 modules.tokenAnalytics）';
          dataState.loading = false;
          renderPanel();
          return;
        }
        if (dataState.loading && !force) return;
        clearWarmupPollTimer();

        dataState.loading = true;
        dataState.error = null;
        if (dataState.payload) {
          if (!silent) {
            const panel = document.getElementById(PANEL_ID);
            const refreshBtn = panel?.querySelector('#ag-ta-refresh-btn');
            if (refreshBtn) {
              refreshBtn.textContent = isUiEnglish() ? 'Refreshing…' : '刷新中…';
              refreshBtn.disabled = true;
            }
          }
        } else {
          renderPanel();
        }

        const reqId = `ta-${Date.now()}-${++reqSeq}`;
        try {
          const data = await new Promise((resolve, reject) => {
            const timer = setTimeout(() => {
              pendingRequests.delete(reqId);
              reject(new Error(isUiEnglish() ? 'Timed out reading local SQLite stats (25s)' : '读取本地 SQLite 统计超时 (25s)'));
            }, REQUEST_TIMEOUT_MS);
            pendingRequests.set(reqId, { resolve, reject, timer });
            try {
              window.__agRequestTokenAnalytics(JSON.stringify({ reqId, maxDays: 365, force, silent: Boolean(silent) }));
            } catch (err) {
              clearTimeout(timer);
              pendingRequests.delete(reqId);
              reject(err);
            }
          });
          if (disposed) return;
          dataState.payload = data;
          cachedBaseVm = { key: '', payloadRef: null, vm: null };
          dataState.fetchedAt = Date.now();
          dataState.lastMetricsSig = String(window.__ag_last_metrics?.sig || '');
          dataState.modalClosedSinceFetch = false;
          dataState.error = null;
          if (data?.stats?.warmupPending && tabActive) {
            warmupPollTimer = setTimeout(() => {
              warmupPollTimer = null;
              if (!disposed && tabActive) {
                void fetchTokenAnalytics(false, true);
              }
            }, 4000);
          }
        } catch (err) {
          if (disposed) return;
          dataState.error = String(
            err?.message || err || (isUiEnglish() ? 'Failed to fetch Token Analytics' : '获取 Token 统计失败')
          );
        } finally {
          if (!disposed) {
            dataState.loading = false;
            renderPanel();
          }
        }
      }

      function findActiveSettingsModal() {
        const containers = document.querySelectorAll('.settings-modal-container');
        for (const container of containers) {
          const backdrop = container.closest('.settings-modal-backdrop');
          if (backdrop && backdrop.getAttribute('aria-hidden') === 'true') continue;
          if (backdrop && backdrop.classList.contains('animate-modalFadeOut')) continue;
          if (container.classList.contains('animate-modalScaleOut')) continue;
          const r = container.getBoundingClientRect();
          if (r.width > 200 && r.height > 200) return container;
        }
        return null;
      }

      function findNavMountTarget(modal) {
        const sidebar = modal.querySelector('[data-testid="settings-sidebar"]');
        if (!sidebar) return null;
        const anchorBtn = sidebar.querySelector(
          '[data-testid="settings-nav-item-Models"], [data-testid="settings-nav-item-General"], [data-testid="settings-nav-item-Appearance"]'
        );
        const wrap = anchorBtn?.closest('.group\\/nav-item') || anchorBtn;
        if (wrap && wrap.parentElement) return { sidebar, container: wrap.parentElement };
        const scrollBody = sidebar.querySelector('.overflow-y-auto');
        if (scrollBody) return { sidebar, container: scrollBody };
        return null;
      }

      function findRightContentMountTarget(modal, sidebar) {
        const scrollEls = [...modal.querySelectorAll('div.overflow-auto')];
        const nativeScroll = scrollEls.find(
          (el) => !sidebar?.contains(el) && !el.closest('[data-ag-token-ui]')
        );
        if (!nativeScroll || !nativeScroll.parentElement) return null;
        return { nativeScroll, hostParent: nativeScroll.parentElement };
      }

      function ensureHmTooltip() {
        let tip = document.getElementById(HM_TOOLTIP_ID);
        if (!tip && document.body) {
          tip = document.createElement('div');
          tip.id = HM_TOOLTIP_ID;
          tip.setAttribute('data-ag-token-ui', '1');
          document.body.appendChild(tip);
        }
        return tip;
      }

      function onGlobalDismiss() {
        if (hmTooltipVisible) hideHmTooltip();
      }
      function onGlobalPointerMove(ev) {
        if (!hmTooltipVisible) return;
        if (!tabActive || !activeHmCell || !activeHmCell.isConnected) {
          hideHmTooltip();
          return;
        }
        const t = ev.target;
        if (!(t instanceof Element) || !t.closest('.ag-ta-hm-cell')) {
          hideHmTooltip();
        }
      }
      function onGlobalKeyDown(ev) {
        if (hmTooltipVisible && ev.key === 'Escape') {
          hideHmTooltip();
        }
      }
      function bindHmGlobalListeners() {
        if (hmGlobalListenersBound || disposed) return;
        hmGlobalListenersBound = true;
        window.addEventListener('scroll', onGlobalDismiss, { capture: true, passive: true });
        window.addEventListener('wheel', onGlobalDismiss, { capture: true, passive: true });
        window.addEventListener('resize', onGlobalDismiss, { passive: true });
        window.addEventListener('blur', onGlobalDismiss);
        document.addEventListener('pointermove', onGlobalPointerMove, { passive: true });
        document.addEventListener('keydown', onGlobalKeyDown, true);
      }
      function unbindHmGlobalListeners() {
        if (!hmGlobalListenersBound) return;
        hmGlobalListenersBound = false;
        window.removeEventListener('scroll', onGlobalDismiss, true);
        window.removeEventListener('wheel', onGlobalDismiss, true);
        window.removeEventListener('resize', onGlobalDismiss);
        window.removeEventListener('blur', onGlobalDismiss);
        document.removeEventListener('pointermove', onGlobalPointerMove);
        document.removeEventListener('keydown', onGlobalKeyDown, true);
      }

      function hideHmTooltip() {
        hmTooltipVisible = false;
        activeHmCell = null;
        unbindHmGlobalListeners();
        const tip = document.getElementById(HM_TOOLTIP_ID);
        if (tip && tip.getAttribute('data-visible') !== '0') {
          tip.setAttribute('data-visible', '0');
        }
      }

      function positionHmTooltip(tip, cell) {
        if (!tip || !cell || !cell.isConnected) {
          hideHmTooltip();
          return;
        }
        const rect = cell.getBoundingClientRect();
        if (rect.width === 0 && rect.height === 0) {
          hideHmTooltip();
          return;
        }
        const tipRect = tip.getBoundingClientRect();
        const tw = tipRect.width || 225;
        const th = tipRect.height || 120;
        const x = Math.max(8, Math.min(window.innerWidth - tw - 8, rect.left + rect.width / 2 - tw / 2));
        let y = rect.top - th - 8;
        if (y < 8) {
          y = Math.min(window.innerHeight - th - 8, rect.bottom + 8);
        }
        tip.style.left = `${Math.round(x)}px`;
        tip.style.top = `${Math.round(y)}px`;
      }

      function showHmTooltipForCell(cell) {
        if (!cell || !cell.isConnected || !tabActive) return;
        const dt = cell.getAttribute('data-hm-date') || '';
        const d = hmDayByDate.get(dt);
        if (!d) return;
        const tip = ensureHmTooltip();
        if (!tip) return;
        const en = isUiEnglish();
        const cRate = taCalcCacheRate(d);
        const cRateStr = cRate !== null ? `${(cRate * 100).toFixed(1)}%` : '--';
        tip.innerHTML =
          `<div class="ag-ta-tt-hdr ag-ta-mono">` +
          `  <span>${esc(d.date)}</span>` +
          `  <span style="color:var(--ag-ta-primary);">${esc(taFormatMetricVal(d, uiState.metric))}</span>` +
          `</div>` +
          (d.calls > 0
            ? `<div class="ag-ta-tt-row"><span>${en ? 'Weighted' : '加权等效'}</span><strong class="ag-ta-mono">${taFormatCompact(d.weighted)}</strong></div>` +
              `<div class="ag-ta-tt-row"><span>${en ? 'Total Tokens' : '总 Tokens'}</span><strong class="ag-ta-mono">${taFormatCompact(d.total)}</strong></div>` +
              `<div class="ag-ta-tt-row"><span>${en ? 'Uncached / Cache / Out' : '新入 / 缓读 / 出'}</span><strong class="ag-ta-mono">${taFormatCompact(d.inTok)} / ${taFormatCompact(d.cacheRead)} / ${taFormatCompact(d.outTok)}</strong></div>` +
              `<div class="ag-ta-tt-row"><span>${en ? 'Calls / Cache Hit' : '调用 / 缓存命中'}</span><strong class="ag-ta-mono">${en ? d.calls : `${d.calls} 次`} · ${cRateStr}</strong></div>` +
              (d.topProject
                ? `<div class="ag-ta-tt-row" style="margin-top:4px;padding-top:4px;border-top:1px solid var(--ag-ta-border);"><span>${en ? 'Top Project' : '主力项目'}</span><strong>${esc(d.topProject)}</strong></div>`
                : '')
            : `<div style="color:var(--ag-ta-muted);">${en ? 'No local usage recorded on this day' : '当日无本地调用记录'}</div>`);
        activeHmCell = cell;
        hmTooltipVisible = true;
        bindHmGlobalListeners();
        tip.setAttribute('data-visible', '1');
        positionHmTooltip(tip, cell);
      }

      function ensurePanelSkeleton(panel) {
        const en = isUiEnglish();
        const wantLang = en ? 'en' : 'zh';
        if (panel.dataset.agSkeletonReady === '1' && panel.dataset.agSkeletonLang === wantLang) return;
        panel.dataset.agSkeletonReady = '1';
        panel.dataset.agSkeletonLang = wantLang;
        panel.innerHTML = `
      <div class="ag-ta-wrap">
        <div class="ag-ta-hdr">
          <div>
            <div class="ag-ta-title-row">
              <h1 class="ag-ta-h1">${en ? 'Token Usage Analytics' : 'Token 消耗分析'}</h1>
              <span id="ag-ta-header-badge" class="ag-ta-pill-meta ag-ta-mono">${en ? 'Pending' : '待同步'}</span>
            </div>
            <p class="ag-ta-sub">${
              en
                ? 'Incremental attribution from local <span class="ag-ta-mono">conversations/*.db</span> &amp; <span class="ag-ta-mono">conversation_summaries.db</span> (default metric: Weighted)'
                : '基于本机 <span class="ag-ta-mono">conversations/*.db</span> 与 <span class="ag-ta-mono">conversation_summaries.db</span> 增量归因（默认主指标：加权等效）'
            }</p>
          </div>
          <div class="ag-ta-controls">
            <div class="ag-ta-seg" id="ag-ta-metric-sw">
              <button type="button" class="ag-ta-seg-btn active" data-metric="weighted">${en ? 'Weighted' : '加权等效'}</button>
              <button type="button" class="ag-ta-seg-btn" data-metric="total">${en ? 'Total' : '总 Tokens'}</button>
              <button type="button" class="ag-ta-seg-btn" data-metric="billable">${en ? 'Net New' : '净新消耗'}</button>
              <button type="button" class="ag-ta-seg-btn" data-metric="calls">${en ? 'Calls' : '调用次数'}</button>
            </div>
            <div class="ag-ta-seg" id="ag-ta-range-sw">
              <button type="button" class="ag-ta-seg-btn" data-range="1">${en ? 'Today' : '今日'}</button>
              <button type="button" class="ag-ta-seg-btn" data-range="7">${en ? '7D' : '7天'}</button>
              <button type="button" class="ag-ta-seg-btn active" data-range="30">${en ? '30D' : '30天'}</button>
              <button type="button" class="ag-ta-seg-btn" data-range="90">${en ? '90D' : '90天'}</button>
              <button type="button" class="ag-ta-seg-btn" data-range="365">${en ? 'All' : '全部'}</button>
            </div>
            <button type="button" id="ag-ta-refresh-btn" class="ag-ta-refresh" title="${
              en
                ? 'Click for incremental refresh; Shift+Click to rebuild full cache'
                : '点击增量刷新；按住 Shift 点击强制忽略磁盘缓存全量重算'
            }">${en ? 'Refresh' : '刷新'}</button>
          </div>
        </div>

        <div id="ag-ta-filters-bar" class="ag-ta-filters-bar" data-active="0">
          <span class="ag-ta-filters-lbl">${en ? 'Active Filters:' : '当前联动筛选：'}</span>
          <div id="ag-ta-filter-pills" class="ag-ta-filter-pills">
            <span class="ag-ta-filter-placeholder">${
              en
                ? 'No active filters (click any date, model, scenario, or project below to cross-filter)'
                : '暂无筛选条件（点击下方日期、模型、场景或项目即可联动过滤）'
            }</span>
          </div>
          <button type="button" id="ag-ta-clear-filters" class="ag-ta-clear-btn" disabled tabindex="-1">${en ? 'Clear All' : '清除全部'}</button>
        </div>

        <div id="ag-ta-status-banner" class="ag-ta-banner" hidden></div>

        <div id="ag-ta-cost-bar" class="ag-ta-card ag-ta-cost-bar" data-ag-token-ui="1"></div>
        <div id="ag-ta-kpi-grid" class="ag-ta-kpis"></div>

        <section class="ag-ta-card">
          <div class="ag-ta-card-head">
            <div>
              <h2 class="ag-ta-card-h2">${en ? 'Daily Activity' : '按日消耗记录'}</h2>
              <p class="ag-ta-card-desc">${
                en
                  ? 'Hover to inspect daily breakdown; click any day to cross-filter models, scenarios, and sessions'
                  : '悬停查看单日详情，点击任意日期格子可联动过滤下方模型、场景与会话'
              }</p>
            </div>
            <div class="ag-ta-controls">
              <div class="ag-ta-seg" id="ag-ta-daily-sw">
                <button type="button" class="ag-ta-seg-btn active" data-dmode="heatmap">${en ? 'Heatmap' : '贡献网格'}</button>
                <button type="button" class="ag-ta-seg-btn" data-dmode="bars">${en ? '14D Trend' : '近14日趋势'}</button>
              </div>
              <div id="ag-ta-hm-legend" class="ag-ta-hm-legend" data-hidden="0">
                <span>${en ? 'Less' : '少'}</span>
                <span class="ag-ta-hm-sw" data-lvl="0"></span>
                <span class="ag-ta-hm-sw" data-lvl="1"></span>
                <span class="ag-ta-hm-sw" data-lvl="2"></span>
                <span class="ag-ta-hm-sw" data-lvl="3"></span>
                <span class="ag-ta-hm-sw" data-lvl="4"></span>
                <span>${en ? 'More' : '多'}</span>
              </div>
            </div>
          </div>
          <div class="ag-ta-daily-stage">
            <div id="ag-ta-hm-wrap" class="ag-ta-hm-scroll">
              <div class="ag-ta-hm-inner">
                <div id="ag-ta-hm-months" class="ag-ta-hm-months"></div>
                <div class="ag-ta-hm-body">
                  <div class="ag-ta-hm-days">${
                    en
                      ? '<span>Mon</span><span>Wed</span><span>Fri</span><span>Sun</span>'
                      : '<span>一</span><span>三</span><span>五</span><span>日</span>'
                  }</div>
                  <div id="ag-ta-hm-grid" class="ag-ta-hm-grid"></div>
                </div>
              </div>
            </div>
            <div id="ag-ta-bars-wrap" hidden>
              <div id="ag-ta-bars-chart" class="ag-ta-bars-chart"></div>
              <div class="ag-ta-legend" style="justify-content:flex-end;border-top:none;margin-top:4px;padding-top:4px;">
                <span class="ag-ta-legend-item"><span class="ag-ta-swatch ag-ta-seg-in"></span>${en ? 'Uncached In' : '新输入'}</span>
                <span class="ag-ta-legend-item"><span class="ag-ta-swatch ag-ta-seg-cache"></span>${en ? 'Cache Read' : '缓存读取'}</span>
                <span class="ag-ta-legend-item"><span class="ag-ta-swatch ag-ta-seg-out"></span>${en ? 'Output (+Think)' : '输出（含思考）'}</span>
              </div>
            </div>
          </div>
          <div id="ag-ta-daily-footer" class="ag-ta-foot"></div>
        </section>

        <section class="ag-ta-split">
          <div class="ag-ta-card ag-ta-card-col">
            <div class="ag-ta-card-head">
              <div>
                <h2 class="ag-ta-card-h2">${en ? 'By Model' : '按模型统计'}</h2>
                <p id="ag-ta-model-desc" class="ag-ta-card-desc">${
                  en ? 'Calls / Cache Hit / Usage / Share / Quota Pool' : '调用次数/缓存命中/消耗量/占比/配额池'
                }</p>
              </div>
              <div class="ag-ta-seg" id="ag-ta-model-sw">
                <button type="button" class="ag-ta-seg-btn active" data-mg="model">${en ? 'Model' : '具体模型'}</button>
                <button type="button" class="ag-ta-seg-btn" data-mg="pool">${en ? 'Quota Pool' : '配额池'}</button>
              </div>
            </div>
            <div id="ag-ta-model-list" class="ag-ta-list ag-ta-list--model"></div>
            <div class="ag-ta-legend">
              <span class="ag-ta-legend-item"><span class="ag-ta-swatch ag-ta-seg-in"></span>${en ? 'Uncached In' : '新输入'}</span>
              <span class="ag-ta-legend-item"><span class="ag-ta-swatch ag-ta-seg-cache"></span>${en ? 'Cache Hit' : '缓存命中'}</span>
              <span class="ag-ta-legend-item"><span class="ag-ta-swatch ag-ta-seg-think"></span>${en ? 'Thinking' : '思考'}</span>
              <span class="ag-ta-legend-item"><span class="ag-ta-swatch ag-ta-seg-out"></span>${en ? 'Response' : '正文回复'}</span>
            </div>
          </div>

          <div class="ag-ta-card ag-ta-card-col">
            <div class="ag-ta-card-head">
              <div>
                <h2 class="ag-ta-card-h2">${en ? 'By Scenario' : '按场景统计'}</h2>
                <p class="ag-ta-card-desc">${
                  en ? 'Tools / Subagents / Chat / Planning / Compaction' : '工具执行/子 Agent/对话/规划/压缩'
                }</p>
              </div>
              <span class="ag-ta-seg ag-ta-seg--static" title="${
                en
                  ? 'Computed purely from local conversations/*.db files; excludes unpersisted cloud background tasks'
                  : '所有数字来自本机已落盘的 conversations/*.db，不含未落盘的云端静默后台任务'
              }">
                <span class="ag-ta-seg-chip">${en ? 'Local DB Scope' : '本地轨迹口径'}</span>
              </span>
            </div>
            <div id="ag-ta-scenario-list" class="ag-ta-list ag-ta-list--scen"></div>
            <div class="ag-ta-foot">
              <span>${
                en ? 'Counts persisted local trajectories only; click any row to filter' : '仅统计本地已落盘对话轨迹；点击场景行可联动筛选'
              }</span>
            </div>
          </div>
        </section>

        <section class="ag-ta-card">
          <div class="ag-ta-card-head">
            <div>
              <h2 class="ag-ta-card-h2">${en ? 'Sessions &amp; Projects' : '按会话与项目统计'}</h2>
              <p class="ag-ta-card-desc">${
                en
                  ? 'Case-normalized project grouping with <span class="ag-ta-mono">/tmp</span> folding and expandable subagent trees'
                  : '同名项目已合并大小写并折叠 <span class="ag-ta-mono">/tmp</span>，支持父会话展开子 Agent 轨迹'
              }</p>
            </div>
            <div class="ag-ta-seg" id="ag-ta-explorer-sw">
              <button type="button" class="ag-ta-seg-btn active" data-emode="sessions">${en ? 'Sessions' : '会话明细'}</button>
              <button type="button" class="ag-ta-seg-btn" data-emode="projects">${en ? 'Projects' : '项目汇总'}</button>
            </div>
          </div>

          <div id="ag-ta-project-chips" class="ag-ta-chips"></div>

          <div class="ag-ta-toolbar">
            <div class="ag-ta-search-wrap">
              <svg class="ag-ta-search-icon" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>
              <input id="ag-ta-search-input" class="ag-ta-input" type="text" placeholder="${
                en ? 'Search session title, project, or ID…' : '搜索会话标题、项目名或 ID…'
              }" />
            </div>
            <select id="ag-ta-sort-select" class="ag-ta-select">
              <option value="metric">${en ? 'Sort: Active Metric' : '排序：按当前指标'}</option>
              <option value="weighted">${en ? 'Sort: Weighted' : '排序：加权等效'}</option>
              <option value="total">${en ? 'Sort: Total Tokens' : '排序：总 Tokens'}</option>
              <option value="inTok">${en ? 'Sort: Uncached Input' : '排序：未缓存输入'}</option>
              <option value="outTok">${en ? 'Sort: Output Tokens' : '排序：输出 Tokens'}</option>
              <option value="calls">${en ? 'Sort: API Calls' : '排序：调用次数'}</option>
              <option value="lowCache">${en ? 'Sort: Low Cache Hit' : '排序：低缓存命中优先'}</option>
              <option value="recent">${en ? 'Sort: Most Recent' : '排序：最近活跃'}</option>
            </select>
            <label class="ag-ta-check-lbl">
              <input id="ag-ta-lowcache-cb" type="checkbox" />
              <span>${en ? 'Low Cache (&lt;80%)' : '仅低缓存预警 (&lt;80%)'}</span>
            </label>
          </div>

          <div id="ag-ta-sessions-wrap" class="ag-ta-table-wrap">
            <table class="ag-ta-table">
              <thead>
                <tr>
                  <th>${en ? 'Session / Project' : '会话 / 项目'}</th>
                  <th>${en ? 'Top Model &amp; Scenario' : '主力模型 &amp; 场景'}</th>
                  <th class="ag-ta-num">${en ? 'Calls' : '调用'}</th>
                  <th class="ag-ta-num">${en ? 'Usage &amp; Mix' : '消耗与构成'}</th>
                  <th class="ag-ta-num">${en ? 'Cache Hit' : '缓存命中'}</th>
                  <th class="ag-ta-num">${en ? 'Last Active' : '最近活跃'}</th>
                </tr>
              </thead>
              <tbody id="ag-ta-sessions-tbody"></tbody>
            </table>
          </div>

          <div id="ag-ta-projects-wrap" class="ag-ta-proj-grid" hidden></div>
        </section>
      </div>
    `;

        panel.querySelectorAll('#ag-ta-metric-sw .ag-ta-seg-btn').forEach((btn) => {
          btn.addEventListener('click', () => {
            uiState.metric = btn.getAttribute('data-metric') || 'weighted';
            renderPanel();
          });
        });
        panel.querySelectorAll('#ag-ta-range-sw .ag-ta-seg-btn').forEach((btn) => {
          btn.addEventListener('click', () => {
            const nextRange = Number(btn.getAttribute('data-range') || 30);
            uiState.rangeDays = nextRange;
            if (uiState.selectedDate && !taIsDateInRange(uiState.selectedDate, nextRange, dataState.payload?.nowSec)) {
              uiState.selectedDate = null;
            }
            renderPanel();
          });
        });
        panel.querySelectorAll('#ag-ta-daily-sw .ag-ta-seg-btn').forEach((btn) => {
          btn.addEventListener('click', () => {
            uiState.dailyMode = btn.getAttribute('data-dmode') || 'heatmap';
            renderPanel();
          });
        });
        panel.querySelectorAll('#ag-ta-model-sw .ag-ta-seg-btn').forEach((btn) => {
          btn.addEventListener('click', () => {
            uiState.modelGroup = btn.getAttribute('data-mg') || 'model';
            uiState.selectedModel = null;
            renderPanel();
          });
        });
        panel.querySelectorAll('#ag-ta-explorer-sw .ag-ta-seg-btn').forEach((btn) => {
          btn.addEventListener('click', () => {
            uiState.explorerMode = btn.getAttribute('data-emode') || 'sessions';
            renderPanel();
          });
        });
        panel.querySelector('#ag-ta-refresh-btn')?.addEventListener('click', (ev) => {
          void fetchTokenAnalytics(ev?.shiftKey ? 'hard' : true);
        });
        panel.querySelector('#ag-ta-clear-filters')?.addEventListener('click', () => {
          uiState.selectedDate = null;
          uiState.selectedProject = 'ALL';
          uiState.selectedModel = null;
          uiState.selectedScenario = null;
          renderPanel();
        });
        panel.querySelector('#ag-ta-search-input')?.addEventListener('input', (e) => {
          uiState.search = e.target.value || '';
          if (searchDebounceTimer) clearTimeout(searchDebounceTimer);
          searchDebounceTimer = setTimeout(() => {
            searchDebounceTimer = null;
            renderExplorerOnly();
          }, 80);
        });
        panel.querySelector('#ag-ta-sort-select')?.addEventListener('change', (e) => {
          uiState.sort = e.target.value || 'metric';
          renderExplorerOnly();
        });
        panel.querySelector('#ag-ta-lowcache-cb')?.addEventListener('change', (e) => {
          uiState.onlyLowCache = Boolean(e.target.checked);
          renderExplorerOnly();
        });
        panel.addEventListener('scroll', hideHmTooltip, { passive: true });
        panel.addEventListener('wheel', hideHmTooltip, { passive: true });
        panel.querySelector('#ag-ta-hm-wrap')?.addEventListener('scroll', hideHmTooltip, { passive: true });
        const hmGrid = panel.querySelector('#ag-ta-hm-grid');
        if (hmGrid) {
          hmGrid.addEventListener('pointerover', (ev) => {
            const cell = ev.target instanceof Element ? ev.target.closest('.ag-ta-hm-cell') : null;
            if (cell) showHmTooltipForCell(cell);
            else hideHmTooltip();
          });
          hmGrid.addEventListener('pointerleave', hideHmTooltip);
          hmGrid.addEventListener('mouseleave', hideHmTooltip);
          hmGrid.addEventListener('click', (ev) => {
            const cell = ev.target instanceof Element ? ev.target.closest('.ag-ta-hm-cell') : null;
            if (!cell) return;
            const dt = cell.getAttribute('data-hm-date');
            if (!dt) return;
            hideHmTooltip();
            uiState.selectedDate = uiState.selectedDate === dt ? null : dt;
            renderPanel();
          });
        }
        if (typeof ResizeObserver === 'function' && !panel._agTaResizeObs) {
          const ro = new ResizeObserver(() => scheduleTaFadeSync(panel));
          ro.observe(panel);
          panel._agTaResizeObs = ro;
        }
      }

      let fadeSyncRaf = null;
      function syncTaFadeOverflow(panel) {
        if (!panel || panel.hidden) return;
        const els = panel.querySelectorAll(
          '.ag-ta-row-name > span:first-child:not(.ag-ta-swatch), .ag-ta-row-label, .ag-ta-sess-title, .ag-ta-model-cell'
        );
        for (let i = 0; i < els.length; i += 1) {
          const el = els[i];
          const overflows = el.clientWidth > 0 && el.scrollWidth - el.clientWidth > 1;
          el.classList.toggle('is-overflowing', overflows);
        }
      }
      function scheduleTaFadeSync(panel) {
        if (disposed) return;
        if (fadeSyncRaf) cancelAnimationFrame(fadeSyncRaf);
        fadeSyncRaf = requestAnimationFrame(() => {
          fadeSyncRaf = null;
          if (!disposed) syncTaFadeOverflow(panel);
        });
      }

      function syncPanelSwitchers(panel) {
        panel.querySelectorAll('#ag-ta-metric-sw .ag-ta-seg-btn').forEach((b) => {
          b.classList.toggle('active', b.getAttribute('data-metric') === uiState.metric);
        });
        panel.querySelectorAll('#ag-ta-range-sw .ag-ta-seg-btn').forEach((b) => {
          b.classList.toggle('active', Number(b.getAttribute('data-range')) === uiState.rangeDays);
        });
        panel.querySelectorAll('#ag-ta-daily-sw .ag-ta-seg-btn').forEach((b) => {
          b.classList.toggle('active', b.getAttribute('data-dmode') === uiState.dailyMode);
        });
        panel.querySelectorAll('#ag-ta-model-sw .ag-ta-seg-btn').forEach((b) => {
          b.classList.toggle('active', b.getAttribute('data-mg') === uiState.modelGroup);
        });
        const modelDescEl = panel.querySelector('#ag-ta-model-desc');
        if (modelDescEl) {
          const en = isUiEnglish();
          modelDescEl.textContent =
            uiState.modelGroup === 'pool'
              ? en
                ? 'Calls / Cache Hit / Usage / Share'
                : '调用次数/缓存命中/消耗量/占比'
              : en
                ? 'Calls / Cache Hit / Usage / Share / Quota Pool'
                : '调用次数/缓存命中/消耗量/占比/配额池';
        }
        panel.querySelectorAll('#ag-ta-explorer-sw .ag-ta-seg-btn').forEach((b) => {
          b.classList.toggle('active', b.getAttribute('data-emode') === uiState.explorerMode);
        });
        const hmWrap = panel.querySelector('#ag-ta-hm-wrap');
        const hmLeg = panel.querySelector('#ag-ta-hm-legend');
        const barsWrap = panel.querySelector('#ag-ta-bars-wrap');
        if (hmWrap) hmWrap.hidden = uiState.dailyMode !== 'heatmap';
        if (hmLeg) hmLeg.setAttribute('data-hidden', uiState.dailyMode !== 'heatmap' ? '1' : '0');
        if (barsWrap) barsWrap.hidden = uiState.dailyMode !== 'bars';

        const sessWrap = panel.querySelector('#ag-ta-sessions-wrap');
        const projWrap = panel.querySelector('#ag-ta-projects-wrap');
        if (sessWrap) sessWrap.hidden = uiState.explorerMode !== 'sessions';
        if (projWrap) projWrap.hidden = uiState.explorerMode !== 'projects';

        const searchInput = panel.querySelector('#ag-ta-search-input');
        if (searchInput && searchInput.value !== uiState.search) searchInput.value = uiState.search;
        const sortSelect = panel.querySelector('#ag-ta-sort-select');
        if (sortSelect && sortSelect.value !== uiState.sort) sortSelect.value = uiState.sort;
        const lowCacheCb = panel.querySelector('#ag-ta-lowcache-cb');
        if (lowCacheCb && lowCacheCb.checked !== uiState.onlyLowCache) lowCacheCb.checked = uiState.onlyLowCache;
      }

      function renderExplorerSections(panel, vm) {
        const en = isUiEnglish();
        const projects = dataState.payload?.projects || [];
        const chipsEl = panel.querySelector('#ag-ta-project-chips');
        if (chipsEl) {
          const chipList = [{ key: 'ALL', name: en ? 'All Projects' : '全部项目' }, ...projects];
          chipsEl.innerHTML = chipList
            .map(
              (p) =>
                `<button type="button" class="ag-ta-chip ${uiState.selectedProject === p.key ? 'active' : ''}" data-proj-key="${esc(p.key)}">${esc(p.name)}</button>`
            )
            .join('');
          chipsEl.querySelectorAll('[data-proj-key]').forEach((btn) => {
            btn.addEventListener('click', () => {
              uiState.selectedProject = btn.getAttribute('data-proj-key') || 'ALL';
              renderPanel();
            });
          });
        }

        const tbody = panel.querySelector('#ag-ta-sessions-tbody');
        if (tbody) {
          if (!vm || vm.sessions.length === 0) {
            tbody.innerHTML = `<tr><td colspan="6" class="ag-ta-empty">${
              dataState.loading
                ? en
                  ? 'Scanning local conversation databases…'
                  : '正在扫描本地会话数据库…'
                : en
                  ? 'No matching sessions for current filters'
                  : '当前筛选条件下没有匹配的会话记录'
            }</td></tr>`;
          } else {
            const rowsHtml = [];
            for (const s of vm.sessions.slice(0, 80)) {
              const hasKids = s.children.length > 0;
              const isExp = uiState.expandedIds.has(s.id);
              const tot = Math.max(1, s.total);
              const inP = (s.inTok / tot) * 100;
              const cP = (s.cacheRead / tot) * 100;
              const oP = Math.max(0, 100 - inP - cP);
              const rateText = s.cacheRate !== null ? `${(s.cacheRate * 100).toFixed(1)}%` : '--';
              const scenLabel = taGetScenarioLabel(s.primaryScenario);

              rowsHtml.push(
                `<tr>` +
                  `<td class="ag-ta-sess-td"><div class="ag-ta-sess-cell">` +
                  (hasKids
                    ? `<button type="button" class="ag-ta-exp-btn" data-toggle-sub="${esc(s.id)}">${isExp ? '▾' : '▸'}</button>`
                    : `<span class="ag-ta-exp-pad"></span>`) +
                  `<div style="min-width:0;flex:1 1 auto;">` +
                  `<div class="ag-ta-sess-title" title="${esc(s.title)}">${esc(s.title)}</div>` +
                  `<div class="ag-ta-sess-tags">` +
                  `<span class="ag-ta-badge ag-ta-mono" title="${esc(s.projectName)}">${esc(s.projectName)}</span>` +
                  (s.source === 'cli' ? `<span class="ag-ta-badge ag-ta-mono">CLI</span>` : '') +
                  (hasKids
                    ? `<span class="ag-ta-sub-badge">${
                        en
                          ? `+${s.children.length} subagent${s.children.length > 1 ? 's' : ''}`
                          : `含 ${s.children.length} 个子 Agent`
                      }</span>`
                    : '') +
                  `<span class="ag-ta-mono" style="color:var(--ag-ta-muted);font-size:11px;">${esc(s.id.slice(0, 8))}</span>` +
                  `</div></div></div></td>` +
                  `<td class="ag-ta-model-td">` +
                  `<div class="ag-ta-model-cell" title="${esc(s.primaryModel || '--')}">${esc(s.primaryModel || '--')}</div>` +
                  `<div style="color:var(--ag-ta-muted);font-size:11px;margin-top:2px;">${esc(scenLabel)}</div>` +
                  `</td>` +
                  `<td class="ag-ta-num ag-ta-mono">${s.calls}</td>` +
                  `<td class="ag-ta-num">` +
                  `<div class="ag-ta-mono" style="font-weight:600;">${esc(taFormatMetricVal(s, uiState.metric))}</div>` +
                  `<div class="ag-ta-mini-bar" title="${
                    en
                      ? `In ${taFormatCompact(s.inTok)} · Cache ${taFormatCompact(s.cacheRead)} · Out ${taFormatCompact(s.outTok)}`
                      : `新入 ${taFormatCompact(s.inTok)} · 缓读 ${taFormatCompact(s.cacheRead)} · 出 ${taFormatCompact(s.outTok)}`
                  }">` +
                  `<div class="ag-ta-seg-in" style="width:${inP}%"></div>` +
                  `<div class="ag-ta-seg-cache" style="width:${cP}%"></div>` +
                  `<div class="ag-ta-seg-out" style="width:${oP}%"></div>` +
                  `</div>` +
                  `</td>` +
                  `<td class="ag-ta-num ag-ta-mono"><span class="${s.lowCacheWarning ? 'ag-ta-lowcache' : ''}">${rateText}</span></td>` +
                  `<td class="ag-ta-num ag-ta-mono" style="color:var(--ag-ta-muted);">${esc(fmtLastActive(s.lastTs))}</td>` +
                  `</tr>`
              );

              if (hasKids && isExp) {
                for (const c of s.children) {
                  const cRate = c.cacheRate !== null ? `${(c.cacheRate * 100).toFixed(1)}%` : '--';
                  rowsHtml.push(
                    `<tr class="ag-ta-subrow">` +
                      `<td class="ag-ta-sess-td" style="padding-left:24px;">` +
                      `<div style="display:flex;align-items:center;gap:6px;max-width:100%;min-width:0;">` +
                      `<span style="color:var(--ag-ta-muted);">↳</span>` +
                      `<span class="ag-ta-badge ag-ta-mono">${esc(c.agentName)}</span>` +
                      `<span style="color:var(--ag-ta-muted);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;" title="${esc(c.title)}">${esc(c.title)}</span>` +
                      `</div></td>` +
                      `<td class="ag-ta-model-td" style="color:var(--ag-ta-muted);"><div class="ag-ta-model-cell" title="${esc(c.primaryModel || '--')}">${esc(c.primaryModel || '--')}</div></td>` +
                      `<td class="ag-ta-num ag-ta-mono" style="color:var(--ag-ta-muted);">${c.calls}</td>` +
                      `<td class="ag-ta-num ag-ta-mono" style="color:var(--ag-ta-muted);">${esc(taFormatMetricVal(c, uiState.metric))}</td>` +
                      `<td class="ag-ta-num ag-ta-mono" style="color:var(--ag-ta-muted);">${cRate}</td>` +
                      `<td class="ag-ta-num ag-ta-mono" style="color:var(--ag-ta-muted);">${en ? 'Subagent' : '子轨迹'}</td>` +
                      `</tr>`
                  );
                }
              }
            }
            tbody.innerHTML = rowsHtml.join('');
            tbody.querySelectorAll('[data-toggle-sub]').forEach((btn) => {
              btn.addEventListener('click', () => {
                const id = btn.getAttribute('data-toggle-sub');
                if (!id) return;
                if (uiState.expandedIds.has(id)) uiState.expandedIds.delete(id);
                else uiState.expandedIds.add(id);
                renderExplorerOnly();
              });
            });
          }
        }

        const projWrap = panel.querySelector('#ag-ta-projects-wrap');
        if (projWrap) {
          if (!vm || vm.projectsSummary.length === 0) {
            projWrap.innerHTML = `<div class="ag-ta-empty" style="grid-column:1/-1;">${
              en ? 'No project data for current filters' : '当前筛选条件下无项目数据'
            }</div>`;
          } else {
            const projSum = Math.max(1, vm.projectsSummary.reduce((acc, p) => acc + taGetMetricVal(p, uiState.metric), 0));
            projWrap.innerHTML = vm.projectsSummary
              .map((p) => {
                const share = (taGetMetricVal(p, uiState.metric) / projSum) * 100;
                const rate = p.cacheRate !== null ? `${(p.cacheRate * 100).toFixed(1)}%` : '--';
                return (
                  `<div class="ag-ta-proj-card" data-proj-card="${esc(p.key)}">` +
                  `  <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">` +
                  `    <span class="ag-ta-mono" style="font-weight:600;font-size:13px;">${esc(p.name)}</span>` +
                  `    <span class="ag-ta-mono" style="font-weight:600;color:var(--ag-ta-primary);">${esc(taFormatMetricVal(p, uiState.metric))}</span>` +
                  `  </div>` +
                  `  <div class="ag-ta-track" style="margin:7px 0;"><div class="ag-ta-track-inner" style="width:${Math.max(4, share)}%;background-color:var(--ag-ta-primary);"></div></div>` +
                  `  <div class="ag-ta-mono" style="display:flex;justify-content:space-between;gap:8px;font-size:11.5px;color:var(--ag-ta-muted);">` +
                  `    <span>${
                    en
                      ? `${p.sessionsCount} sess · ${p.subagentCount} sub · ${p.calls} calls`
                      : `${p.sessionsCount} 会话 · ${p.subagentCount} 个子 Agent · ${p.calls} 次`
                  }</span>` +
                  `    <span>${en ? `Cache ${rate} · ${share.toFixed(1)}%` : `缓存 ${rate} · 占 ${share.toFixed(1)}%`}</span>` +
                  `  </div>` +
                  `  <div style="margin-top:5px;font-size:11.5px;color:var(--ag-ta-muted);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${
                    en ? `Top Model: ${esc(p.topModel || '--')}` : `主力模型：${esc(p.topModel || '--')}`
                  }</div>` +
                  `</div>`
                );
              })
              .join('');
            projWrap.querySelectorAll('[data-proj-card]').forEach((card) => {
              card.addEventListener('click', () => {
                uiState.selectedProject = card.getAttribute('data-proj-card') || 'ALL';
                uiState.explorerMode = 'sessions';
                renderPanel();
              });
            });
          }
        }
      }

      function renderExplorerOnly() {
        const panel = document.getElementById(PANEL_ID);
        if (!panel || !dataState.payload) return;
        const vm = getOrComputeViewModel();
        if (!vm) return;
        renderExplorerSections(panel, vm);
        scheduleTaFadeSync(panel);
      }

      function renderPanel() {
        const panel = document.getElementById(PANEL_ID);
        if (!panel || panel.hidden) return;
        const en = isUiEnglish();
        ensurePanelSkeleton(panel);
        syncPanelSwitchers(panel);

        const refreshBtn = panel.querySelector('#ag-ta-refresh-btn');
        if (refreshBtn) {
          refreshBtn.textContent = dataState.loading ? (en ? 'Refreshing…' : '刷新中…') : en ? 'Refresh' : '刷新';
          refreshBtn.disabled = Boolean(dataState.loading);
        }

        const banner = panel.querySelector('#ag-ta-status-banner');
        if (banner) {
          if (dataState.error) {
            banner.hidden = false;
            banner.setAttribute('data-kind', 'error');
            banner.textContent = dataState.error;
          } else if (dataState.loading && !dataState.payload) {
            banner.hidden = false;
            banner.removeAttribute('data-kind');
            banner.textContent = en
              ? 'Scanning all local SQLite conversation trajectories…'
              : '正在从本地 SQLite 增量统计全部会话消耗…';
          } else {
            banner.hidden = true;
          }
        }

        const badge = panel.querySelector('#ag-ta-header-badge');
        const st = dataState.payload?.stats;
        if (badge && st) {
          const warmupSuffix = st.warmupPending ? (en ? ' · warming…' : ' · 预热中…') : '';
          badge.textContent = en
            ? `${st.scannedDbs}/${st.dbCount} DBs · ${st.totalCalls} calls · ${dataState.payload.elapsedMs}ms${warmupSuffix}`
            : `${st.scannedDbs}/${st.dbCount} 会话库 · ${st.totalCalls} 次调用 · ${dataState.payload.elapsedMs}ms${warmupSuffix}`;
        }

        const filterPills = [];
        if (uiState.selectedDate) {
          filterPills.push({
            label: `${en ? 'Date' : '日期'}: ${uiState.selectedDate}`,
            clear: () => {
              uiState.selectedDate = null;
              renderPanel();
            }
          });
        }
        if (uiState.selectedProject !== 'ALL') {
          const pName = dataState.payload?.projects?.find((p) => p.key === uiState.selectedProject)?.name || uiState.selectedProject;
          filterPills.push({
            label: `${en ? 'Project' : '项目'}: ${pName}`,
            clear: () => {
              uiState.selectedProject = 'ALL';
              renderPanel();
            }
          });
        }
        if (uiState.selectedModel) {
          const isPoolSel = uiState.modelGroup === 'pool';
          const dispModelSel =
            isPoolSel && uiState.selectedModel === 'Claude' ? 'Claude & GPT' : uiState.selectedModel;
          filterPills.push({
            label: `${
              isPoolSel ? (en ? 'Quota Pool' : '配额池') : en ? 'Model' : '模型'
            }: ${dispModelSel}`,
            clear: () => {
              uiState.selectedModel = null;
              renderPanel();
            }
          });
        }
        if (uiState.selectedScenario) {
          filterPills.push({
            label: `${en ? 'Scenario' : '场景'}: ${taGetScenarioLabel(uiState.selectedScenario)}`,
            clear: () => {
              uiState.selectedScenario = null;
              renderPanel();
            }
          });
        }

        const fBar = panel.querySelector('#ag-ta-filters-bar');
        const fWrap = panel.querySelector('#ag-ta-filter-pills');
        const fClear = panel.querySelector('#ag-ta-clear-filters');
        if (fBar && fWrap) {
          const hasFilters = filterPills.length > 0;
          fBar.hidden = false;
          fBar.setAttribute('data-active', hasFilters ? '1' : '0');
          if (fClear) {
            fClear.disabled = !hasFilters;
            fClear.tabIndex = hasFilters ? 0 : -1;
          }
          fWrap.innerHTML = '';
          if (!hasFilters) {
            const ph = document.createElement('span');
            ph.className = 'ag-ta-filter-placeholder';
            ph.textContent = en
              ? 'No active filters (click any date, model, scenario, or project below to cross-filter)'
              : '暂无筛选条件（点击下方日期、模型、场景或项目即可联动过滤）';
            fWrap.appendChild(ph);
          } else {
            for (const fp of filterPills) {
              const b = document.createElement('button');
              b.type = 'button';
              b.className = 'ag-ta-filter-pill';
              b.innerHTML = `<span>${esc(fp.label)}</span><span style="opacity:0.65;">×</span>`;
              b.addEventListener('click', fp.clear);
              fWrap.appendChild(b);
            }
          }
        }

        if (!dataState.payload) return;

        const vm = getOrComputeViewModel();
        if (!vm) return;
        const kpi = vm.kpi;
        const metricLabels = en
          ? {
              weighted: 'Weighted Equivalent (Primary)',
              total: 'Total Tokens',
              billable: 'Net Uncached Tokens',
              calls: 'Total API Calls'
            }
          : {
              weighted: '加权等效消耗（主指标）',
              total: '总消耗 Tokens',
              billable: '净新消耗（非缓存）',
              calls: 'LLM 总调用次数'
            };
        const ratePct = kpi.cacheRate !== null ? (kpi.cacheRate * 100).toFixed(1) : '--';
        const rateTone = kpi.cacheRate !== null ? (kpi.cacheRate >= 0.8 ? 'ok' : 'warn') : '';
        const peakText = kpi.peakDay
          ? `${kpi.peakDay.date.slice(5)} (${taFormatMetricVal(kpi.peakDay, uiState.metric)})`
          : '--';

        const kpiEl = panel.querySelector('#ag-ta-kpi-grid');
        if (kpiEl) {
          kpiEl.innerHTML =
            `<div class="ag-ta-card">` +
            `  <div class="ag-ta-kpi-lbl">${esc(metricLabels[uiState.metric])}</div>` +
            `  <div class="ag-ta-kpi-val ag-ta-mono">${esc(taFormatMetricVal(kpi, uiState.metric))}</div>` +
            `  <div class="ag-ta-kpi-sub ag-ta-mono">${
              en
                ? `In ${taFormatCompact(kpi.inTok)} · Cache ${taFormatCompact(kpi.cacheRead)} · Out ${taFormatCompact(kpi.outTok)}`
                : `新入 ${taFormatCompact(kpi.inTok)} · 缓读 ${taFormatCompact(kpi.cacheRead)} · 出 ${taFormatCompact(kpi.outTok)}`
            }</div>` +
            `</div>` +
            `<div class="ag-ta-card">` +
            `  <div class="ag-ta-kpi-lbl">${en ? 'Avg Cache Hit Rate' : '平均缓存命中率'}</div>` +
            `  <div class="ag-ta-kpi-val ag-ta-mono" data-tone="${rateTone}">${ratePct === '--' ? '--' : `${ratePct}%`}</div>` +
            `  <div class="ag-ta-kpi-sub">${
              en
                ? `Total In <span class="ag-ta-mono">${taFormatCompact(kpi.inTok + kpi.cacheRead)}</span> · Think <span class="ag-ta-mono">${taFormatCompact(kpi.thinkTok)}</span>`
                : `总输入 <span class="ag-ta-mono">${taFormatCompact(kpi.inTok + kpi.cacheRead)}</span> · 思考 <span class="ag-ta-mono">${taFormatCompact(kpi.thinkTok)}</span>`
            }</div>` +
            `</div>` +
            `<div class="ag-ta-card">` +
            `  <div class="ag-ta-kpi-lbl">${en ? 'Active Days &amp; Peak' : '活跃天数 &amp; 单日峰值'}</div>` +
            `  <div class="ag-ta-kpi-val ag-ta-mono">${kpi.activeDays} <span style="font-size:12px;font-weight:400;color:var(--ag-ta-muted);">/ ${
              en ? `${kpi.windowDays}d` : `${kpi.windowDays} 天`
            }</span></div>` +
            `  <div class="ag-ta-kpi-sub ag-ta-mono">${en ? `Peak ${esc(peakText)}` : `峰值 ${esc(peakText)}`}</div>` +
            `</div>` +
            `<div class="ag-ta-card">` +
            `  <div class="ag-ta-kpi-lbl">${en ? 'Attribution Scope' : '归因覆盖范围'}</div>` +
            `  <div class="ag-ta-kpi-val ag-ta-mono">${kpi.mainSessions} <span style="font-size:12px;font-weight:400;color:var(--ag-ta-muted);">${
              en ? 'sessions' : '主会话'
            }</span></div>` +
            `  <div class="ag-ta-kpi-sub">${
              en
                ? `<span class="ag-ta-mono">${kpi.projectCount}</span> projects · <span class="ag-ta-mono">${kpi.subagentCount}</span> subagents`
                : `覆盖 <span class="ag-ta-mono">${kpi.projectCount}</span> 个项目 · 含 <span class="ag-ta-mono">${kpi.subagentCount}</span> 个子 Agent`
            }</div>` +
            (kpi.mainRatio !== null
              ? `  <div class="ag-ta-ms-row ag-ta-mono">` +
                `    <span>${en ? `Main ${(kpi.mainRatio * 100).toFixed(1)}%` : `主对话 ${(kpi.mainRatio * 100).toFixed(1)}%`}</span>` +
                `    <span>${en ? `Sub ${(kpi.subRatio * 100).toFixed(1)}%` : `子代理 ${(kpi.subRatio * 100).toFixed(1)}%`}</span>` +
                `  </div>` +
                `  <div class="ag-ta-ms-bar" title="${
                  en
                    ? `Main ${taFormatMetricVal({ weighted: kpi.mainVal, total: kpi.mainVal, billable: kpi.mainVal, calls: kpi.mainVal }, uiState.metric)} · Subagent ${taFormatMetricVal({ weighted: kpi.subVal, total: kpi.subVal, billable: kpi.subVal, calls: kpi.subVal }, uiState.metric)}`
                    : `主对话 ${taFormatMetricVal({ weighted: kpi.mainVal, total: kpi.mainVal, billable: kpi.mainVal, calls: kpi.mainVal }, uiState.metric)} · 子代理 ${taFormatMetricVal({ weighted: kpi.subVal, total: kpi.subVal, billable: kpi.subVal, calls: kpi.subVal }, uiState.metric)}`
                }">` +
                `    <div class="ag-ta-ms-main" style="width:${(kpi.mainRatio * 100).toFixed(2)}%"></div>` +
                `    <div class="ag-ta-ms-sub" style="width:${(kpi.subRatio * 100).toFixed(2)}%"></div>` +
                `  </div>`
              : '') +
            `</div>`;
        }

        const costBar = panel.querySelector('#ag-ta-cost-bar');
        if (costBar) {
          const cur = uiState.costCurrency === 'CNY' ? 'CNY' : 'USD';
          const altCur = cur === 'CNY' ? 'USD' : 'CNY';
          const primaryStr = taFormatCurrency(kpi.costUsd || 0, cur);
          const altStr = taFormatCurrency(kpi.costUsd || 0, altCur);
          const inCostStr = taFormatCurrency(kpi.inUsd || 0, cur);
          const cacheCostStr = taFormatCurrency(kpi.cacheUsd || 0, cur);
          const outCostStr = taFormatCurrency(kpi.outUsd || 0, cur);
          const savedStr = taFormatCurrency(kpi.cacheSavedUsd || 0, cur);
          costBar.innerHTML =
            `<div class="ag-ta-cost-left">` +
            `  <div class="ag-ta-cost-head">` +
            `    <span class="ag-ta-kpi-lbl">${en ? 'API Reference Cost' : 'API 参考成本估算'}</span>` +
            `    <div class="ag-ta-seg" data-ag-ta-cur-sw="1">` +
            `      <button type="button" class="ag-ta-seg-btn ${cur === 'USD' ? 'active' : ''}" data-ta-cur="USD">USD $</button>` +
            `      <button type="button" class="ag-ta-seg-btn ${cur === 'CNY' ? 'active' : ''}" data-ta-cur="CNY">CNY ¥</button>` +
            `    </div>` +
            `  </div>` +
            `  <div class="ag-ta-cost-main">` +
            `    <span class="ag-ta-cost-primary ag-ta-mono">${esc(primaryStr)}</span>` +
            `    <span class="ag-ta-cost-sec ag-ta-mono">≈ ${esc(altStr)}</span>` +
            `  </div>` +
            `</div>` +
            `<div class="ag-ta-cost-right">` +
            `  <div class="ag-ta-cost-pills ag-ta-mono">` +
            `    <span class="ag-ta-cost-pill">${en ? `In ${inCostStr}` : `新输入 ${inCostStr}`}</span>` +
            `    <span class="ag-ta-cost-pill">${en ? `Cache ${cacheCostStr}` : `缓存读 ${cacheCostStr}`}</span>` +
            `    <span class="ag-ta-cost-pill">${en ? `Out ${outCostStr}` : `输出 ${outCostStr}`}</span>` +
            `    <span class="ag-ta-cost-saved">${en ? `Cache Saved ${savedStr}` : `缓存已省 ${savedStr}`}</span>` +
            `  </div>` +
            `  <div class="ag-ta-cost-note">${
              en
                ? 'Estimated via public API list prices (1 USD ≈ ¥7.25); actual Antigravity billing uses credit pools.'
                : '按公开 API 定价估算（1 USD ≈ ¥7.25）；实际 Antigravity 配额按积分池结算，仅供参考。'
            }</div>` +
            `</div>`;
          costBar.querySelectorAll('[data-ta-cur]').forEach((btn) => {
            btn.addEventListener('click', () => {
              const nextCur = btn.getAttribute('data-ta-cur') === 'CNY' ? 'CNY' : 'USD';
              if (uiState.costCurrency === nextCur) return;
              uiState.costCurrency = nextCur;
              try {
                if (typeof localStorage !== 'undefined') localStorage.setItem('ag-ta-currency', nextCur);
              } catch {}
              renderPanel();
            });
          });
        }

        const monthsBar = panel.querySelector('#ag-ta-hm-months');
        const gridEl = panel.querySelector('#ag-ta-hm-grid');
        if (monthsBar && gridEl) {
          hideHmTooltip();
          hmDayByDate.clear();
          monthsBar.innerHTML = '';
          gridEl.innerHTML = '';
          let lastMonth = -1;
          for (const wk of vm.heatmap.weeks) {
            const firstDay = wk.find(Boolean);
            const mLbl = document.createElement('div');
            mLbl.className = 'ag-ta-hm-mlbl';
            if (firstDay && firstDay.month !== lastMonth) {
              mLbl.textContent = en
                ? ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][(firstDay.month - 1) % 12] ||
                  `M${firstDay.month}`
                : `${firstDay.month}月`;
              lastMonth = firstDay.month;
            }
            monthsBar.appendChild(mLbl);

            const col = document.createElement('div');
            col.className = 'ag-ta-hm-col';
            for (const d of wk) {
              if (!d) {
                const pad = document.createElement('div');
                pad.className = 'ag-ta-hm-pad';
                col.appendChild(pad);
                continue;
              }
              const cell = document.createElement('div');
              cell.className =
                'ag-ta-hm-cell' +
                (d.selected ? ' selected' : '') +
                (!d.inRange && !uiState.selectedDate ? ' out-range' : '');
              cell.setAttribute('data-lvl', String(d.level));
              cell.setAttribute('data-hm-date', d.date);
              hmDayByDate.set(d.date, d);
              col.appendChild(cell);
            }
            gridEl.appendChild(col);
          }
        }

        const barsEl = panel.querySelector('#ag-ta-bars-chart');
        if (barsEl) {
          const last14 = vm.heatmap.last14;
          const max14 = Math.max(1, ...last14.map((d) => taGetMetricVal(d, uiState.metric)));
          barsEl.innerHTML = last14
            .map((d) => {
              const val = taGetMetricVal(d, uiState.metric);
              const hPct = Math.max(val > 0 ? 6 : 2, Math.round((val / max14) * 100));
              const sum = Math.max(1, d.total);
              const inP = (d.inTok / sum) * 100;
              const cP = (d.cacheRead / sum) * 100;
              const oP = Math.max(0, 100 - inP - cP);
              return (
                `<div class="ag-ta-bar-col ${d.selected ? 'selected' : ''}" data-bar-date="${esc(d.date)}" title="${esc(d.date)}: ${esc(taFormatMetricVal(d, uiState.metric))}">` +
                `  <div class="ag-ta-bar-val ag-ta-mono">${esc(taFormatMetricVal(d, uiState.metric))}</div>` +
                `  <div class="ag-ta-bar-stack" style="height:${hPct}%;">` +
                `    <div class="ag-ta-seg-out" style="height:${oP}%;"></div>` +
                `    <div class="ag-ta-seg-cache" style="height:${cP}%;"></div>` +
                `    <div class="ag-ta-seg-in" style="height:${inP}%;"></div>` +
                `  </div>` +
                `  <div class="ag-ta-bar-dt ag-ta-mono">${esc(d.date.slice(8))}</div>` +
                `</div>`
              );
            })
            .join('');
          barsEl.querySelectorAll('[data-bar-date]').forEach((col) => {
            col.addEventListener('click', () => {
              const dt = col.getAttribute('data-bar-date');
              uiState.selectedDate = uiState.selectedDate === dt ? null : dt;
              renderPanel();
            });
          });
        }

        const dailyFoot = panel.querySelector('#ag-ta-daily-footer');
        if (dailyFoot) {
          const avgStr =
            uiState.metric === 'calls'
              ? en
                ? `${Math.round(vm.avgDaily)} calls/d`
                : `${Math.round(vm.avgDaily)} 次/日`
              : en
                ? `${taFormatCompact(vm.avgDaily)}/d`
                : `${taFormatCompact(vm.avgDaily)}/日`;
          dailyFoot.innerHTML =
            `<div style="display:flex;flex-wrap:wrap;gap:14px;">` +
            `  <span>${en ? 'Current streak: ' : '当前连续活跃：'}<strong class="ag-ta-mono" style="color:var(--ag-ta-fg);">${
              en ? `${vm.heatmap.streak}d` : `${vm.heatmap.streak} 天`
            }</strong></span>` +
            `  <span>${en ? 'Active daily avg: ' : '窗口内活跃日均：'}<strong class="ag-ta-mono" style="color:var(--ag-ta-fg);">${avgStr}</strong></span>` +
            `</div>` +
            `<span>${
              uiState.selectedDate
                ? en
                  ? `Pinned date: ${esc(uiState.selectedDate)} (click again to clear)`
                  : `已锁定单日：${esc(uiState.selectedDate)}（再次点击取消）`
                : en
                  ? 'Last 26 weeks (active window highlighted)'
                  : '展示近 26 周（高亮当前时间窗）'
            }</span>`;
        }

        const modelListEl = panel.querySelector('#ag-ta-model-list');
        if (modelListEl) {
          modelListEl.classList.toggle('ag-ta-list--model', uiState.modelGroup === 'model');
          modelListEl.classList.toggle('ag-ta-list--pool', uiState.modelGroup !== 'model');
          if (vm.models.length === 0) {
            modelListEl.innerHTML = `<div class="ag-ta-empty">${
              en ? 'No model records for current filters' : '当前筛选下无模型记录'
            }</div>`;
          } else {
            const modelSum = Math.max(1, vm.models.reduce((acc, m) => acc + taGetMetricVal(m, uiState.metric), 0));
            const modelMax = Math.max(1, ...vm.models.map((m) => taGetMetricVal(m, uiState.metric)));
            modelListEl.innerHTML = vm.models
              .map((m) => {
                const val = taGetMetricVal(m, uiState.metric);
                const share = (val / modelSum) * 100;
                const barW = Math.max(4, (val / modelMax) * 100);
                const tot = Math.max(1, m.total);
                const inW = (m.inTok / tot) * 100;
                const cacheW = (m.cacheRead / tot) * 100;
                const thinkW = (m.thinkTok / tot) * 100;
                const respW = Math.max(0, 100 - inW - cacheW - thinkW);
                const rateStr = m.cacheRate !== null ? `${Math.round(m.cacheRate * 100)}%` : '--';
                const isSel = uiState.selectedModel === m.key;
                const isModelGroup = uiState.modelGroup === 'model';
                const claudePoolTip = getSelfUiStrings().claudePoolTitle || 'Claude & GPT';
                const rowTitleText = !isModelGroup && m.key === 'Claude' ? 'Claude & GPT' : m.key;
                const rowHoverTip = !isModelGroup && m.key === 'Claude' ? claudePoolTip : m.key;
                const poolBadgeLabel = m.pool === 'Claude' ? 'Claude/GPT' : m.pool;
                const poolBadgeTip = m.pool === 'Claude' ? claudePoolTip : m.pool;
                return (
                  `<div class="ag-ta-row-btn ${isSel ? 'active' : ''}" data-model-key="${esc(m.key)}">` +
                  `  <div class="ag-ta-row-top">` +
                  `    <div class="ag-ta-row-lead">` +
                  `      <div class="ag-ta-row-name">` +
                  `        <span title="${esc(rowHoverTip)}">${esc(rowTitleText)}</span>` +
                  `      </div>` +
                  `      <span class="ag-ta-num-cell ag-ta-mono ag-ta-row-cost">${esc(taFormatCurrency(m.costUsd || 0, uiState.costCurrency || 'USD'))}</span>` +
                  `      <span class="ag-ta-num-cell ag-ta-mono ag-ta-num-muted ag-ta-row-calls">${en ? m.calls : `${m.calls}次`}</span>` +
                  `    </div>` +
                  `    <div class="ag-ta-row-nums ${isModelGroup ? 'ag-ta-row-nums--model' : 'ag-ta-row-nums--pool'}">` +
                  `      <span class="ag-ta-num-cell ag-ta-mono ag-ta-num-muted">${rateStr}</span>` +
                  `      <span class="ag-ta-num-cell ag-ta-mono ag-ta-num-strong">${esc(taFormatMetricVal(m, uiState.metric))}</span>` +
                  `      <span class="ag-ta-num-cell ag-ta-mono ag-ta-num-muted">${share.toFixed(1)}%</span>` +
                  (isModelGroup
                    ? `<span class="ag-ta-badge ag-ta-pool-badge" title="${esc(poolBadgeTip)}">${esc(poolBadgeLabel)}</span>`
                    : '') +
                  `    </div>` +
                  `  </div>` +
                  `  <div class="ag-ta-track">` +
                  `    <div class="ag-ta-track-inner" style="width:${barW}%;">` +
                  `      <div class="ag-ta-seg-in" style="width:${inW}%;"></div>` +
                  `      <div class="ag-ta-seg-cache" style="width:${cacheW}%;"></div>` +
                  `      <div class="ag-ta-seg-think" style="width:${thinkW}%;"></div>` +
                  `      <div class="ag-ta-seg-out" style="width:${respW}%;"></div>` +
                  `    </div>` +
                  `  </div>` +
                  `</div>`
                );
              })
              .join('');
            modelListEl.querySelectorAll('[data-model-key]').forEach((row) => {
              row.addEventListener('click', () => {
                const k = row.getAttribute('data-model-key');
                uiState.selectedModel = uiState.selectedModel === k ? null : k;
                renderPanel();
              });
            });
          }
        }

        const scenListEl = panel.querySelector('#ag-ta-scenario-list');
        if (scenListEl) {
          if (vm.scenarios.length === 0) {
            scenListEl.innerHTML = `<div class="ag-ta-empty">${
              en ? 'No scenario records for current filters' : '当前筛选下无场景记录'
            }</div>`;
          } else {
            const scenSum = Math.max(1, vm.scenarios.reduce((acc, s) => acc + taGetMetricVal(s, uiState.metric), 0));
            const scenMax = Math.max(1, ...vm.scenarios.map((s) => taGetMetricVal(s, uiState.metric)));
            scenListEl.innerHTML = vm.scenarios
              .map((s) => {
                const meta = TA_SCENARIO_META[s.key] || { color: 'var(--ag-ta-c6)' };
                const scenLabel = taGetScenarioLabel(s.key);
                const scenDesc = taGetScenarioDesc(s.key);
                const val = taGetMetricVal(s, uiState.metric);
                const share = (val / scenSum) * 100;
                const barW = Math.max(4, (val / scenMax) * 100);
                const isSel = uiState.selectedScenario === s.key;
                const extra = s.subAgents.length > 0 ? ` (${s.subAgents.join(', ')})` : '';
                return (
                  `<div class="ag-ta-row-btn ${isSel ? 'active' : ''}" data-scen-key="${esc(s.key)}">` +
                  `  <div class="ag-ta-row-top">` +
                  `    <div class="ag-ta-row-lead">` +
                  `      <div class="ag-ta-row-name">` +
                  `        <span class="ag-ta-swatch" style="background-color:${meta.color};"></span>` +
                  `        <span class="ag-ta-row-label" title="${esc(scenLabel + extra)}">${esc(scenLabel + extra)}</span>` +
                  `      </div>` +
                  `      <span class="ag-ta-num-cell ag-ta-mono ag-ta-num-muted ag-ta-row-calls">${en ? s.calls : `${s.calls}次`}</span>` +
                  `    </div>` +
                  `    <div class="ag-ta-row-nums ag-ta-row-nums--scen">` +
                  `      <span class="ag-ta-num-cell ag-ta-mono ag-ta-num-strong">${esc(taFormatMetricVal(s, uiState.metric))}</span>` +
                  `      <span class="ag-ta-num-cell ag-ta-mono ag-ta-num-muted">${share.toFixed(1)}%</span>` +
                  `    </div>` +
                  `  </div>` +
                  `  <div class="ag-ta-track"><div class="ag-ta-track-inner" style="width:${barW}%;background-color:${meta.color};"></div></div>` +
                  `  <div class="ag-ta-row-desc">${esc(scenDesc)}</div>` +
                  `</div>`
                );
              })
              .join('');
            scenListEl.querySelectorAll('[data-scen-key]').forEach((row) => {
              row.addEventListener('click', () => {
                const k = row.getAttribute('data-scen-key');
                uiState.selectedScenario = uiState.selectedScenario === k ? null : k;
                renderPanel();
              });
            });
          }
        }

        renderExplorerSections(panel, vm);
        scheduleTaFadeSync(panel);
      }

      function setTokenTabActive(modal, active) {
        if (!modal) return;
        tabActive = Boolean(active);
        if (tabActive) {
          modal.setAttribute('data-ag-token-tab-active', '1');
        } else {
          modal.removeAttribute('data-ag-token-tab-active');
          clearWarmupPollTimer();
          hideHmTooltip();
        }
        const navBtn = document.getElementById(NAV_BTN_ID);
        if (navBtn) navBtn.setAttribute('data-active', tabActive ? '1' : '0');
        const panel = document.getElementById(PANEL_ID);
        if (panel) {
          panel.hidden = !tabActive;
          if (tabActive) {
            renderPanel();
            void fetchTokenAnalytics(false);
          }
        }
      }

      function syncSettingsModal() {
        if (disposed || !document.body) return;
        const modal = findActiveSettingsModal();
        if (!modal) {
          clearWarmupPollTimer();
          if (hmTooltipVisible) hideHmTooltip();
          if (dataState.fetchedAt > 0) dataState.modalClosedSinceFetch = true;
          if (tabActive) {
            tabActive = false;
          }
          if (fadeSyncRaf) {
            cancelAnimationFrame(fadeSyncRaf);
            fadeSyncRaf = null;
          }
          if (window.__ag_ta_last_panel_el && !window.__ag_ta_last_panel_el.isConnected) {
            if (window.__ag_ta_last_panel_el._agTaResizeObs) {
              try {
                window.__ag_ta_last_panel_el._agTaResizeObs.disconnect();
              } catch (e) {}
              window.__ag_ta_last_panel_el._agTaResizeObs = null;
            }
            window.__ag_ta_last_panel_el = null;
          }
          return;
        }

        observeModalStateAttrs(modal);
        const navTarget = findNavMountTarget(modal);
        const contentTarget = findRightContentMountTarget(modal, navTarget?.sidebar);
        if (!navTarget || !contentTarget) return;

        const { sidebar, container: navContainer } = navTarget;
        const { nativeScroll, hostParent } = contentTarget;

        if (nativeScroll.getAttribute('data-ag-native-settings-scroll') !== '1') {
          nativeScroll.setAttribute('data-ag-native-settings-scroll', '1');
        }

        let navSection = document.getElementById(NAV_SECTION_ID);
        if (!navSection) {
          const uiStr = getSelfUiStrings();
          navSection = document.createElement('div');
          navSection.id = NAV_SECTION_ID;
          navSection.setAttribute('data-ag-token-ui', '1');
          navSection.innerHTML =
            `<div class="ag-ta-nav-divider"></div>` +
            `<div class="ag-ta-nav-heading" data-ag-ta-nav-heading="1">${uiStr.extHeading}</div>` +
            `<div class="relative mx-2">` +
            `  <button type="button" id="${NAV_BTN_ID}" data-ag-token-tab="1" data-active="0">` +
            `    <svg class="ag-ta-nav-icon" fill="none" stroke="currentColor" stroke-width="1.8" viewBox="0 0 24 24">` +
            `      <path d="M3 3v18h18"/><rect x="7" y="10" width="3" height="7" rx="1"/>` +
            `      <rect x="12" y="6" width="3" height="11" rx="1"/><rect x="17" y="13" width="3" height="4" rx="1"/>` +
            `    </svg>` +
            `    <span data-ag-ta-nav-btn-label="1">${uiStr.tokenTab}</span>` +
            `  </button>` +
            `</div>`;
          navSection.querySelector(`#${NAV_BTN_ID}`)?.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            if (tabActive && modal.getAttribute('data-ag-token-tab-active') === '1') return;
            setTokenTabActive(modal, true);
          });
        } else {
          const uiStr = getSelfUiStrings();
          const hEl = navSection.querySelector('[data-ag-ta-nav-heading="1"], .ag-ta-nav-heading');
          const bEl = navSection.querySelector('[data-ag-ta-nav-btn-label="1"], #ag-token-nav-btn span');
          if (hEl && hEl.textContent !== uiStr.extHeading) hEl.textContent = uiStr.extHeading;
          if (bEl && bEl.textContent !== uiStr.tokenTab) bEl.textContent = uiStr.tokenTab;
        }
        window.__ag_rerender_token_analytics_lang = () => {
          const sec = document.getElementById(NAV_SECTION_ID);
          if (sec) {
            const uiStr = getSelfUiStrings();
            const hEl = sec.querySelector('[data-ag-ta-nav-heading="1"], .ag-ta-nav-heading');
            const bEl = sec.querySelector('[data-ag-ta-nav-btn-label="1"], #ag-token-nav-btn span');
            if (hEl && hEl.textContent !== uiStr.extHeading) hEl.textContent = uiStr.extHeading;
            if (bEl && bEl.textContent !== uiStr.tokenTab) bEl.textContent = uiStr.tokenTab;
          }
          const curPanel = document.getElementById(PANEL_ID);
          if (curPanel && curPanel.dataset.agSkeletonReady === '1') {
            const wantLang = isUiEnglish() ? 'en' : 'zh';
            if (curPanel.dataset.agSkeletonLang !== wantLang) {
              if (!curPanel.hidden) {
                renderPanel();
              } else {
                delete curPanel.dataset.agSkeletonReady;
              }
            }
          }
        };
        if (navSection.parentElement !== navContainer) {
          navContainer.appendChild(navSection);
        }

        let panel = document.getElementById(PANEL_ID);
        if (!panel) {
          if (window.__ag_ta_last_panel_el && window.__ag_ta_last_panel_el._agTaResizeObs) {
            try {
              window.__ag_ta_last_panel_el._agTaResizeObs.disconnect();
            } catch (e) {}
            window.__ag_ta_last_panel_el._agTaResizeObs = null;
          }
          panel = document.createElement('div');
          panel.id = PANEL_ID;
          panel.setAttribute('data-ag-token-ui', '1');
          panel.hidden = true;
          window.__ag_ta_last_panel_el = panel;
        } else {
          window.__ag_ta_last_panel_el = panel;
        }
        if (panel.parentElement !== hostParent) {
          hostParent.appendChild(panel);
        }

        if (!modal.__ag_token_click_bound) {
          modal.__ag_token_click_bound = true;
          modal.addEventListener(
            'click',
            (e) => {
              const t = e.target;
              if (!(t instanceof Element) || t.closest('[data-ag-token-ui]')) return;
              const clickedNav =
                t.closest('[data-testid^="settings-nav-item-"]') ||
                (sidebar && sidebar.contains(t) && t.closest('.group\\/nav-item, button'));
              if (
                clickedNav &&
                !t.closest(
                  '[data-testid="settings-app-version-copy"], [data-testid="settings-app-version-caption"], [data-testid="settings-upload-debug-bundle-button"]'
                )
              ) {
                if (modal.getAttribute('data-ag-token-tab-active') === '1') {
                  setTokenTabActive(modal, false);
                }
              }
            },
            true
          );
        }

        if (pendingOpenTokenTab) {
          pendingOpenTokenTab = false;
          if (pendingOpenTimer) {
            clearTimeout(pendingOpenTimer);
            pendingOpenTimer = null;
          }
          setTokenTabActive(modal, true);
        } else {
          const btn = document.getElementById(NAV_BTN_ID);
          if (btn) btn.setAttribute('data-active', tabActive ? '1' : '0');
          panel.hidden = !tabActive;
          if (tabActive) modal.setAttribute('data-ag-token-tab-active', '1');
          else modal.removeAttribute('data-ag-token-tab-active');
        }
      }

      window.__ag_open_token_analytics_tab = () => {
        const modal = findActiveSettingsModal();
        if (modal) {
          syncSettingsModal();
          setTokenTabActive(modal, true);
          return;
        }
        pendingOpenTokenTab = true;
        if (pendingOpenTimer) clearTimeout(pendingOpenTimer);
        pendingOpenTimer = setTimeout(() => {
          pendingOpenTokenTab = false;
          pendingOpenTimer = null;
        }, 3500);
        const settingsBtn = document.querySelector('[data-testid="settings-button"]');
        if (settingsBtn) settingsBtn.click();
      };

      const OWN_TOKEN_SEL = '[data-ag-token-ui], [data-ag-metrics-pill], #ag-live-metrics-pill, #ag-live-metrics-tooltip';
      function isOwnTokenNode(n) {
        return (
          n instanceof Element &&
          (n.id?.startsWith('ag-') || Boolean(n.closest?.(OWN_TOKEN_SEL)))
        );
      }
      function isOwnTokenMutation(m) {
        if (m.target instanceof Element && m.target.closest?.(OWN_TOKEN_SEL)) {
          return true;
        }
        if (m.type === 'childList') {
          const addedLen = m.addedNodes.length;
          const removedLen = m.removedNodes.length;
          if (addedLen + removedLen > 0) {
            for (let i = 0; i < addedLen; i++) {
              if (!isOwnTokenNode(m.addedNodes[i])) return false;
            }
            for (let i = 0; i < removedLen; i++) {
              if (!isOwnTokenNode(m.removedNodes[i])) return false;
            }
            return true;
          }
        }
        return false;
      }

      function scheduleModalSync() {
        if (disposed || syncRaf) return;
        syncRaf = requestAnimationFrame(() => {
          syncRaf = null;
          syncSettingsModal();
        });
      }

      const MODAL_FAST_SKIP_SEL =
        '[data-markdown-root], [data-testid="conversation-view"], [id="antigravity.agentSidePanelInputBox"], .monaco-editor, .monaco-diff-editor, .xterm, [data-ag-token-ui], [data-ag-metrics-pill], #ag-live-metrics-pill, #ag-live-metrics-tooltip';
      const MODAL_RELEVANT_SEL =
        '.settings-modal-container, .settings-modal-backdrop, [data-testid="settings-sidebar"], [role="dialog"]';
      const observedModalEls = typeof WeakSet !== 'undefined' ? new WeakSet() : null;
      const backdropObs =
        typeof MutationObserver !== 'undefined'
          ? new MutationObserver(() => {
              scheduleModalSync();
            })
          : null;

      function observeModalStateAttrs(modal) {
        if (!backdropObs || !observedModalEls || !modal) return;
        if (!observedModalEls.has(modal)) {
          observedModalEls.add(modal);
          backdropObs.observe(modal, { attributes: true, attributeFilter: ['aria-hidden', 'class'] });
        }
        const backdrop = modal.closest?.('.settings-modal-backdrop');
        if (backdrop && !observedModalEls.has(backdrop)) {
          observedModalEls.add(backdrop);
          backdropObs.observe(backdrop, { attributes: true, attributeFilter: ['aria-hidden', 'class'] });
        }
      }

      function nodeTouchesSettingsModal(n) {
        if (!(n instanceof Element)) return false;
        if (n.matches?.(MODAL_RELEVANT_SEL)) return true;
        return Boolean(n.firstElementChild && n.querySelector?.(MODAL_RELEVANT_SEL));
      }

      function isSettingsModalRelevantMutation(m) {
        const t = m.target;
        if (t instanceof Element && t.closest?.(MODAL_FAST_SKIP_SEL)) return false;
        if (isOwnTokenMutation(m)) return false;
        if (pendingOpenTokenTab || (tabActive && !document.getElementById(PANEL_ID)?.isConnected)) return true;
        if (t instanceof Element && t.closest?.(MODAL_RELEVANT_SEL)) return true;
        if (m.type === 'childList') {
          for (let i = 0; i < m.addedNodes.length; i++) {
            if (nodeTouchesSettingsModal(m.addedNodes[i])) return true;
          }
          for (let i = 0; i < m.removedNodes.length; i++) {
            if (nodeTouchesSettingsModal(m.removedNodes[i])) return true;
          }
        }
        return false;
      }

      let modalObserverStarted = false;
      const modalObs =
        typeof MutationObserver !== 'undefined'
          ? new MutationObserver((mutations) => {
              for (let i = 0; i < mutations.length; i++) {
                if (isSettingsModalRelevantMutation(mutations[i])) {
                  scheduleModalSync();
                  break;
                }
              }
            })
          : null;

      function ensureObserverStarted() {
        if (disposed || modalObserverStarted || !modalObs || !document.body) return;
        modalObserverStarted = true;
        modalObs.observe(document.body, {
          childList: true,
          subtree: true
        });
      }

      window.__ag_sync_token_analytics_fn = () => {
        if (disposed) return;
        ensureObserverStarted();
        syncSettingsModal();
      };

      ensureObserverStarted();
      syncSettingsModal();

      window.__ag_cleanup_fns.push(() => {
        disposed = true;
        clearWarmupPollTimer();
        unbindHmGlobalListeners();
        hmDayByDate.clear();
        activeHmCell = null;
        hmTooltipVisible = false;
        cachedBaseVm = { key: '', payloadRef: null, vm: null };
        if (modalObs) modalObs.disconnect();
        if (backdropObs) backdropObs.disconnect();
        const curPanel = document.getElementById(PANEL_ID) || window.__ag_ta_last_panel_el;
        if (curPanel && curPanel._agTaResizeObs) {
          try {
            curPanel._agTaResizeObs.disconnect();
          } catch (e) {}
          curPanel._agTaResizeObs = null;
        }
        window.__ag_ta_last_panel_el = null;
        if (fadeSyncRaf) {
          cancelAnimationFrame(fadeSyncRaf);
          fadeSyncRaf = null;
        }
        if (syncRaf) cancelAnimationFrame(syncRaf);
        if (pendingOpenTimer) clearTimeout(pendingOpenTimer);
        if (searchDebounceTimer) clearTimeout(searchDebounceTimer);
        for (const entry of pendingRequests.values()) {
          clearTimeout(entry.timer);
        }
        pendingRequests.clear();
        cleanupTokenAnalyticsDom();
      });
    })();
  } else {
    cleanupTokenAnalyticsDom();
  }
  /* __AG_TOKEN_ANALYTICS_JS_END__ */

  /* __AG_CONTEXT_MENU_JS_START__ */
  if (!IS_SWARM_PLUGIN_FRAME && window.top === window && ENABLED && MODULES.contextMenu !== false) {
    (() => {
      cleanupContextMenuDom();
      window.__ag_core_context_menu_active = true;

      const MENU_ID = 'ag-custom-context-menu';
      const SUBMENU_ID = 'ag-custom-context-submenu';
      const IS_MAC = DETECTED_OS === 'darwin';
      const IS_WIN = DETECTED_OS === 'win32';
      const MOD = IS_MAC ? '⌘' : 'Ctrl+';

      let ideInstalled = false;
      try {
        getIdeApi()?.isInstalled?.().then((v) => {
          ideInstalled = Boolean(v);
        }).catch(() => {});
      } catch (e) {}

      const PASS_THROUGH_SEL = [
        '.monaco-editor',
        '.monaco-diff-editor',
        '.xterm',
        '[data-testid="conversation-list-sidebar"]',
        '[data-testid="conversation-row-sidebar"]',
        '[data-testid="conversation-row-history"]',
        '[data-testid^="sidebar-agent-row-"]',
        '.agy-titlebar',
        'header',
        'nav',
        '[role="menubar"]',
        '[role="tablist"]',
        '[role="tab"]'
      ].join(', ');

      const EDITABLE_SEL = [
        '[data-lexical-editor="true"]',
        '[contenteditable="true"]',
        'textarea',
        'input:not([type="hidden"]):not([type="checkbox"]):not([type="radio"]):not([type="range"]):not([type="color"]):not([type="button"]):not([type="submit"]):not([type="reset"]):not([type="file"])'
      ].join(', ');

      const COMPOSER_SEL = [
        '[id="antigravity.agentSidePanelInputBox"]',
        '[data-testid="side-question-tab-composer"]',
        '[data-side-panel-composer]',
        '.surface-composer'
      ].join(', ');

      const CHAT_ZONE_SEL = [
        '[data-markdown-root]',
        '[data-testid="conversation-view"]',
        '[data-testid="user-message-content"]',
        '[data-testid="side-question-tab-content"]',
        '[data-testid="side-question-tab-conversation"]',
        '[data-testid="subagent-tab-conversation"]',
        '[data-main-content-body]',
        '.agy-user-bubble',
        '.prose',
        '.markdown',
        'article'
      ].join(', ');

      const FILE_HINT_SEL = [
        '.inline-pill',
        '[class*="file-title"]',
        '[class*="file-path"]',
        '[data-testid="doc-row-title"]',
        '[data-testid="overview-panel-host"]',
        '[data-side-panel-body]'
      ].join(', ');

      const FILE_CLICKABLE_SEL =
        'a, button, [role="button"], [role="listitem"], [role="treeitem"], .inline-pill, [class*="file-title"], [class*="cursor-pointer"]';

      const WIN_ABS_RE = /^[A-Za-z]:[\\/]/;
      const UNC_ABS_RE = /^\\\\[^\\]+\\[^\\]+/;
      const POSIX_ABS_RE =
        /^\/(?:(?:Users|Volumes|Applications|Library|System|Network|Developer|private|home|root|var|tmp|opt|etc|mnt|media|srv|usr|run|nix|proc|sys|boot|bin|sbin|lib|lib64|snap|workspaces?|app|apps|data|code|projects?|repos?|work|src|scratch|storage|kaggle|content|nfs|afs|gpfs|lustre|host)\/[^\0\r\n]+|(?!(?:\/|[A-Za-z]:[\\/]|c\/[0-9a-fA-F-]{8,}(?:\/|$)|api\/))[A-Za-z0-9._-]+\/(?:[^\0\r\n/]+\/)*[^\0\r\n/]+\.[A-Za-z0-9]{1,16}(?::\d+(?::\d+)?|#[Ll]\d+(?:-[Ll]?\d+)?)?)/;

      function isAbsolutePath(str) {
        if (typeof str !== 'string') return false;
        const s = str.trim();
        return WIN_ABS_RE.test(s) || UNC_ABS_RE.test(s) || POSIX_ABS_RE.test(s);
      }

      function isFileOrUri(str) {
        if (typeof str !== 'string') return false;
        const s = str.trim();
        return /^(?:file|vscode-file):\/\//i.test(s) || isAbsolutePath(s);
      }

      function parseLineAnchor(hashStr) {
        if (!hashStr) return { lineStart: null, lineEnd: null };
        const m = String(hashStr).match(/^#?L(\d+)(?:-L?(\d+))?/i);
        if (!m) return { lineStart: null, lineEnd: null };
        const lineStart = Number(m[1]);
        const lineEnd = m[2] ? Number(m[2]) : null;
        return {
          lineStart: Number.isFinite(lineStart) ? lineStart : null,
          lineEnd: Number.isFinite(lineEnd) ? lineEnd : null
        };
      }

      function formatLineLabel(lineStart, lineEnd) {
        if (!lineStart) return '';
        return lineEnd && lineEnd !== lineStart ? `L${lineStart}-${lineEnd}` : `L${lineStart}`;
      }

      function normalizeFileInput(rawInput) {
        if (typeof rawInput !== 'string') return null;
        let raw = rawInput.trim();
        if (!raw) return null;

        let lineStart = null;
        let lineEnd = null;
        let cleanFileUrl = '';
        let fsPath = '';

        if (/^(?:file|vscode-file):\/\//i.test(raw)) {
          let u;
          try {
            u = new URL(raw);
          } catch (e) {
            return null;
          }
          if (u.hash) {
            const parsedLine = parseLineAnchor(u.hash);
            lineStart = parsedLine.lineStart;
            lineEnd = parsedLine.lineEnd;
          }
          let pathname = u.pathname || '';
          if (u.protocol.toLowerCase() === 'vscode-file:') {
            pathname = pathname.replace(/^\/vscode-app(?=\/)/i, '');
          }
          pathname = pathname.replace(/^\/([A-Za-z])%3A(\/|$)/i, '/$1:$2');
          if (!pathname || pathname === '/') return null;

          let decodedPath;
          try {
            decodedPath = decodeURIComponent(pathname);
          } catch (e) {
            decodedPath = pathname;
          }

          if (u.protocol.toLowerCase() === 'file:' && u.hostname && u.hostname.toLowerCase() !== 'localhost') {
            cleanFileUrl = `file://${u.hostname}${pathname}`;
            fsPath = `\\\\${u.hostname}${decodedPath.replace(/\//g, '\\')}`;
          } else {
            cleanFileUrl = `file://${pathname}`;
            if (/^\/[A-Za-z]:(?:\/|$)/.test(decodedPath)) {
              fsPath = decodedPath.slice(1).replace(/\//g, '\\');
            } else {
              fsPath = decodedPath;
            }
          }
        } else if (isAbsolutePath(raw)) {
          const hashMatch = raw.match(/^(.*?\S)(#L\d+(?:-L?\d+)?)$/i);
          if (hashMatch && isAbsolutePath(hashMatch[1])) {
            const parsedHash = parseLineAnchor(hashMatch[2]);
            if (parsedHash.lineStart) {
              raw = hashMatch[1];
              lineStart = parsedHash.lineStart;
              lineEnd = parsedHash.lineEnd;
            }
          } else {
            const lineMatch = raw.match(/^(.*?\S):(\d+)(?::\d+)?$/);
            if (lineMatch && isAbsolutePath(lineMatch[1])) {
              raw = lineMatch[1];
              const parsedLine = Number(lineMatch[2]);
              if (Number.isFinite(parsedLine)) lineStart = parsedLine;
            }
          }

          if (WIN_ABS_RE.test(raw)) {
            const drive = `${raw[0].toUpperCase()}:`;
            const rest = raw.slice(2).replace(/\\/g, '/').replace(/^\/+/, '');
            const encodedRest = rest
              .split('/')
              .filter((s) => s.length > 0)
              .map((seg) => encodeURIComponent(seg))
              .join('/');
            cleanFileUrl = `file:///${drive}/${encodedRest}`;
            fsPath = `${drive}\\${rest.replace(/\//g, '\\')}`;
          } else if (UNC_ABS_RE.test(raw)) {
            const uncParts = raw.replace(/^\\\\+/, '').split(/[\\/]+/);
            const host = uncParts.shift() || '';
            const encodedRest = uncParts.map((seg) => encodeURIComponent(seg)).join('/');
            cleanFileUrl = `file://${host}/${encodedRest}`;
            fsPath = `\\\\${host}\\${uncParts.join('\\')}`;
          } else {
            const cleanPosix = raw.replace(/\/+/g, '/');
            const encoded = cleanPosix
              .split('/')
              .map((seg) => encodeURIComponent(seg))
              .join('/');
            cleanFileUrl = `file://${encoded}`;
            fsPath = cleanPosix;
          }
        } else {
          return null;
        }

        const baseParts = fsPath.split(/[\\/]+/).filter(Boolean);
        const fileName = baseParts.length > 0 ? baseParts[baseParts.length - 1] : fsPath;
        if (!fileName) return null;

        return {
          fsPath,
          cleanFileUrl,
          fileName,
          lineStart,
          lineEnd,
          lineLabel: formatLineLabel(lineStart, lineEnd)
        };
      }

      function buildEditorUri(scheme, fsPath, line) {
        const slash = String(fsPath || '').replace(/\\/g, '/');
        const parts = slash.split('/');
        const encoded = parts
          .map((seg, i) => (i === 0 && /^[A-Za-z]:$/.test(seg) ? seg : encodeURIComponent(seg)))
          .join('/');
        const normalized = encoded.startsWith('/') ? encoded : `/${encoded}`;
        return `${scheme}://file${normalized}${line ? `:${line}:1` : ''}`;
      }

      function extractCandidateFromValue(val, depth = 0) {
        if (!val || depth > 2) return null;
        if (typeof val === 'string') {
          return isFileOrUri(val) ? val : null;
        }
        if (typeof val === 'object') {
          if (val.scheme === 'file' || val.scheme === 'vscode-file') {
            if (typeof val.fsPath === 'string' && isAbsolutePath(val.fsPath)) return val.fsPath;
            if (typeof val.path === 'string' && isAbsolutePath(val.path)) return val.path;
          }
          const keys = ['uri', 'fileUri', 'href', 'filePath', 'fullPath', 'absPath', 'absolutePath', 'fsPath', 'path'];
          for (const k of keys) {
            if (k === 'href' && typeof val[k] === 'string' && !/^(?:file|vscode-file):\/\//i.test(val[k].trim())) {
              continue;
            }
            const hit = extractCandidateFromValue(val[k], depth + 1);
            if (hit) return hit;
          }
          for (const nestedKey of ['file', 'item', 'node', 'entry']) {
            if (val[nestedKey] && typeof val[nestedKey] === 'object') {
              const hit = extractCandidateFromValue(val[nestedKey], depth + 1);
              if (hit) return hit;
            }
          }
        }
        return null;
      }

      function findFiberKey(el) {
        if (!el || typeof el !== 'object') return null;
        const keys = Object.keys(el);
        for (let i = 0; i < keys.length; i++) {
          if (keys[i].startsWith('__reactFiber$') || keys[i].startsWith('__reactInternalInstance$')) {
            return keys[i];
          }
        }
        return null;
      }

      function resolveFileFromDom(target) {
        let el = target;
        for (let i = 0; i < 6 && el && el instanceof Element; i++) {
          if (
            el === document.body ||
            el.matches('[data-testid="conversation-view"], [data-main-content-body], [data-side-panel-body]')
          ) {
            break;
          }
          const rawHref = el.tagName === 'A' ? el.getAttribute('href') : null;
          const safeHref = rawHref && /^(?:file|vscode-file):\/\//i.test(rawHref.trim()) ? rawHref : null;
          const candidates = [
            el.getAttribute('data-uri'),
            safeHref,
            el.getAttribute('data-file-path'),
            el.getAttribute('data-path')
          ];
          if (el.matches('.inline-pill, [class*="file-title"], [class*="file-path"], [data-testid="doc-row-title"]')) {
            const title = el.getAttribute('title');
            if (isAbsolutePath(title)) candidates.push(title);
          }
          for (const c of candidates) {
            const parsed = normalizeFileInput(c);
            if (parsed) {
              return {
                ...parsed,
                clickableEl: el.closest(FILE_CLICKABLE_SEL) || el
              };
            }
          }
          el = el.parentElement;
        }
        return null;
      }

      function resolveFileFromFiber(target) {
        if (!target.closest(FILE_HINT_SEL)) return null;
        if (!target.closest('.inline-pill, [class*="file-title"], [class*="file-path"], [data-testid="doc-row-title"], button, a, [role="button"], [role="listitem"], [role="treeitem"], li, [class*="cursor-pointer"]')) {
          return null;
        }
        let el = target;
        for (let d = 0; d < 5 && el && el instanceof Element; d++) {
          if (
            el === document.body ||
            el.matches('[data-testid="overview-panel-host"], [data-side-panel-body], [data-testid="conversation-view"], [data-main-content-body]')
          ) {
            break;
          }
          const fKey = findFiberKey(el);
          if (fKey) {
            let fiber = el[fKey];
            for (let f = 0; f < 6 && fiber; f++) {
              const props = fiber.memoizedProps;
              if (props && typeof props === 'object') {
                const cand = extractCandidateFromValue(props, 0);
                const parsed = normalizeFileInput(cand);
                if (parsed) {
                  return {
                    ...parsed,
                    clickableEl: el.closest(FILE_CLICKABLE_SEL) || el
                  };
                }
              }
              fiber = fiber.return;
            }
          }
          el = el.parentElement;
        }
        return null;
      }

      function resolveFileTarget(target) {
        return resolveFileFromDom(target) || resolveFileFromFiber(target);
      }

      const ICONS = {
        fileOpen:
          '<path d="M14.5 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7.5L14.5 2z"/><polyline points="14 2 14 8 20 8"/>',
        openIn:
          '<path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/>',
        folder:
          '<path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/>',
        path:
          '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/><path d="M9.5 16.5 14.5 11.5"/>',
        copy:
          '<rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
        globe:
          '<circle cx="12" cy="12" r="10"/><line x1="2" y1="12" x2="22" y2="12"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/>',
        link:
          '<path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/>',
        code:
          '<polyline points="16 18 22 12 16 6"/><polyline points="8 6 2 12 8 18"/>',
        cut:
          '<circle cx="6" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><line x1="20" y1="4" x2="8.12" y2="15.88"/><line x1="14.47" y1="14.48" x2="20" y2="20"/><line x1="8.12" y1="8.12" x2="12" y2="12"/>',
        paste:
          '<rect x="8" y="2" width="8" height="4" rx="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/>',
        selectAll:
          '<path d="M8 3H5a2 2 0 0 0-2 2v3m18 0V5a2 2 0 0 0-2-2h-3m0 18h3a2 2 0 0 0 2-2v-3M3 16v3a2 2 0 0 0 2 2h3"/><line x1="8" y1="12" x2="16" y2="12"/>',
        image:
          '<rect x="3" y="3" width="18" height="18" rx="2" ry="2"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/>',
        download:
          '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/>'
      };

      function createIconSvg(name) {
        const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        svg.setAttribute('class', 'ag-ctx-icon');
        svg.setAttribute('viewBox', '0 0 24 24');
        svg.setAttribute('fill', 'none');
        svg.setAttribute('stroke', 'currentColor');
        svg.setAttribute('stroke-width', '1.65');
        svg.setAttribute('stroke-linecap', 'round');
        svg.setAttribute('stroke-linejoin', 'round');
        svg.setAttribute('aria-hidden', 'true');
        svg.innerHTML = ICONS[name] || ICONS.copy;
        return svg;
      }

      function getDetectedExternalEditors(isSsh) {
        const list = [];
        const seen = new Set();
        const addEditor = (item, viaUri) => {
          if (!item || typeof item !== 'object') return;
          const label = typeof item.label === 'string' ? item.label.trim() : '';
          const rawId = typeof item.id === 'string' ? item.id.trim().toLowerCase() : '';
          const rawScheme = typeof item.scheme === 'string' ? item.scheme.trim() : '';
          const validScheme = /^[a-z][a-z0-9+.-]*$/i.test(rawScheme) ? rawScheme : '';
          const key = rawId || validScheme.toLowerCase();
          if (!label || !key || seen.has(key)) return;
          if (viaUri && !validScheme) return;
          seen.add(key);
          list.push({ id: key, label, scheme: validScheme, viaUri: Boolean(viaUri) });
        };

        if (ideInstalled) {
          addEditor({ id: 'antigravity', label: 'Antigravity IDE', scheme: 'antigravity' }, true);
        }

        if (!isSsh) {
          const daemonEditors = Array.isArray(boot.installedEditors) ? boot.installedEditors : [];
          for (let i = 0; i < daemonEditors.length; i++) {
            addEditor(daemonEditors[i], false);
          }
          const customEditors = Array.isArray(boot.config?.installedEditors) ? boot.config.installedEditors : [];
          for (let i = 0; i < customEditors.length; i++) {
            addEditor(customEditors[i], true);
          }
        }
        return list;
      }

      function openInExternalEditor(ed, file, isSsh) {
        if (!ed || !file) return;
        if (!ed.viaUri && !isSsh && typeof window.__agOpenInEditor === 'function') {
          return window.__agOpenInEditor(
            JSON.stringify({
              id: ed.id,
              fileUrl: file.cleanFileUrl,
              line: file.lineStart || 0
            })
          );
        }
        if (ed.scheme) {
          return openExternalUri(buildEditorUri(ed.scheme, file.fsPath, file.lineStart));
        }
      }

      function contextStrings() {
        const en = isUiEnglish();
        const tr = (enStr, zhStr) => {
          if (en) return enStr;
          const ov =
            typeof window.__ag_lookup_user_override === 'function' ? window.__ag_lookup_user_override(enStr) : null;
          return typeof ov === 'string' && ov ? ov : zhStr;
        };
        const revealInOs = IS_MAC
          ? tr('Reveal in Finder', '在访达中显示')
          : IS_WIN
          ? tr('Show in File Explorer', '在文件资源管理器中显示')
          : tr('Show in File Manager', '在文件管理器中显示');

        return {
          openInEditor: tr('Open in Editor', '在编辑器中打开'),
          openPreview: tr('Open Preview', '在预览面板中打开'),
          openIn: tr('Open In', '打开方式'),
          openInSingle: (label) => (en ? `Open in ${label}` : `在 ${label} 中打开`),
          revealInOs,
          copyPath: tr('Copy Path', '复制路径'),
          copyFileName: tr('Copy File Name', '复制文件名'),
          copyBrowserUrl: tr('Copy Browser URL', '复制浏览器地址'),
          openInBrowser: tr('Open in Browser', '在浏览器中打开'),
          copyLink: tr('Copy Link', '复制链接'),
          copySelection: tr('Copy Selection', '复制选中文本'),
          copyLinkText: tr('Copy Link Text', '复制链接文字'),
          copy: tr('Copy', '复制'),
          copyCodeBlock: tr('Copy Code Block', '复制代码块'),
          copyImage: tr('Copy Image', '复制图片'),
          saveImage: tr('Save Image', '另存图片'),
          openImageInBrowser: tr('Open Image in Browser', '在浏览器中打开图片'),
          copyImageUrl: tr('Copy Image Address', '复制图片地址'),
          cut: tr('Cut', '剪切'),
          paste: tr('Paste', '粘贴'),
          selectAll: tr('Select All', '全选')
        };
      }

      function createChevronSvg() {
        const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        svg.setAttribute('class', 'ag-ctx-chevron');
        svg.setAttribute('viewBox', '0 0 24 24');
        svg.setAttribute('fill', 'none');
        svg.setAttribute('stroke', 'currentColor');
        svg.setAttribute('stroke-width', '2');
        svg.setAttribute('stroke-linecap', 'round');
        svg.setAttribute('stroke-linejoin', 'round');
        svg.setAttribute('aria-hidden', 'true');
        svg.innerHTML = '<polyline points="9 18 15 12 9 6"/>';
        return svg;
      }

      function openExternalUri(uri) {
        if (!uri) return;
        const _natOpen = getNativeApi();
        if (_natOpen && typeof _natOpen.openExternal === 'function') {
          return _natOpen.openExternal(uri);
        }
        window.open(uri, '_blank', 'noopener,noreferrer');
      }

      async function copyText(text) {
        if (!text) return false;
        try {
          if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
            await navigator.clipboard.writeText(text);
            return true;
          }
        } catch (e) {}
        try {
          const ta = document.createElement('textarea');
          ta.value = text;
          ta.style.position = 'fixed';
          ta.style.left = '-9999px';
          ta.style.top = '-9999px';
          ta.style.opacity = '0';
          document.body.appendChild(ta);
          ta.focus({ preventScroll: true });
          ta.select();
          const ok = document.execCommand('copy');
          ta.remove();
          return ok;
        } catch (e) {
          return false;
        }
      }

      function resolveChatImageTarget(target) {
        const img = target && target.closest ? target.closest('img') : null;
        if (!img) return null;
        if (img.closest('[aria-hidden="true"], .inline-pill, [data-ag-metrics-pill], #ag-live-metrics-pill')) {
          return null;
        }
        const rawSrc = String(img.currentSrc || img.getAttribute('src') || '').trim();
        if (!rawSrc) return null;
        if (img.closest('button, [role="button"], summary, select')) {
          const rect = typeof img.getBoundingClientRect === 'function' ? img.getBoundingClientRect() : { width: 0, height: 0 };
          const w = Math.max(rect.width || 0, img.naturalWidth || 0);
          const h = Math.max(rect.height || 0, img.naturalHeight || 0);
          if (w < 32 || h < 32) return null;
        }
        return {
          img,
          src: rawSrc,
          localFile: normalizeFileInput(rawSrc)
        };
      }

      function deriveImageDownloadName(rawSrc, mimeType = '') {
        const mimeLow = String(mimeType || '').toLowerCase();
        const extFromMime = mimeLow.includes('jpeg') || mimeLow.includes('jpg')
          ? 'jpg'
          : mimeLow.includes('webp')
          ? 'webp'
          : mimeLow.includes('gif')
          ? 'gif'
          : mimeLow.includes('svg')
          ? 'svg'
          : 'png';
        const local = normalizeFileInput(rawSrc);
        if (local && local.fileName) {
          return local.fileName.replace(/[\\/:*?"<>|\0]+/g, '_');
        }
        const dataMatch = String(rawSrc || '').match(/^data:image\/([a-z0-9+.-]+)/i);
        if (dataMatch) {
          let sub = dataMatch[1].toLowerCase().split('+')[0];
          if (sub === 'jpeg') sub = 'jpg';
          return `image.${sub || extFromMime}`;
        }
        try {
          const u = new URL(rawSrc, (window.location && window.location.href) || 'https://localhost');
          const segs = String(u.pathname || '').split('/').filter(Boolean);
          const last = segs.length > 0 ? decodeURIComponent(segs[segs.length - 1]) : '';
          const clean = last.replace(/[\\/:*?"<>|\0]+/g, '_');
          if (clean) {
            return /\.[a-z0-9]{2,5}$/i.test(clean) ? clean : `${clean}.${extFromMime}`;
          }
        } catch (e) {}
        return `image.${extFromMime}`;
      }

      function renderImgElementToPngBlob(imgEl) {
        if (!imgEl || !imgEl.complete || !(imgEl.naturalWidth > 0) || !(imgEl.naturalHeight > 0)) {
          return Promise.resolve(null);
        }
        try {
          const canvas = document.createElement('canvas');
          canvas.width = imgEl.naturalWidth;
          canvas.height = imgEl.naturalHeight;
          const ctx = canvas.getContext('2d');
          if (!ctx) return Promise.resolve(null);
          ctx.drawImage(imgEl, 0, 0);
          return new Promise((resolve) => {
            try {
              canvas.toBlob((blob) => resolve(blob || null), 'image/png');
            } catch (e) {
              resolve(null);
            }
          });
        } catch (e) {
          return Promise.resolve(null);
        }
      }

      async function copyImageToClipboard(imgEl, rawSrc) {
        if (navigator.clipboard && typeof navigator.clipboard.write === 'function' && typeof ClipboardItem === 'function') {
          try {
            let pngBlob = await renderImgElementToPngBlob(imgEl);
            if (!pngBlob && rawSrc && typeof fetch === 'function') {
              try {
                const resp = await fetch(rawSrc);
                if (resp.ok) {
                  const blob = await resp.blob();
                  if (blob.type === 'image/png') {
                    pngBlob = blob;
                  } else if (typeof createImageBitmap === 'function') {
                    const bmp = await createImageBitmap(blob);
                    const c = document.createElement('canvas');
                    c.width = bmp.width;
                    c.height = bmp.height;
                    const ctx = c.getContext('2d');
                    if (ctx) {
                      ctx.drawImage(bmp, 0, 0);
                      pngBlob = await new Promise((res) => c.toBlob((b) => res(b || null), 'image/png'));
                    }
                    if (typeof bmp.close === 'function') bmp.close();
                  }
                }
              } catch (e) {}
            }
            if (pngBlob) {
              await navigator.clipboard.write([new ClipboardItem({ 'image/png': pngBlob })]);
              return true;
            }
          } catch (e) {}
        }

        if (imgEl && window.getSelection && document.createRange) {
          const sel = window.getSelection();
          const savedRanges = [];
          if (sel) {
            for (let i = 0; i < sel.rangeCount; i++) {
              savedRanges.push(sel.getRangeAt(i).cloneRange());
            }
            try {
              const range = document.createRange();
              range.selectNode(imgEl);
              sel.removeAllRanges();
              sel.addRange(range);
              if (document.execCommand('copy')) {
                return true;
              }
            } catch (e) {
            } finally {
              try {
                sel.removeAllRanges();
                for (const r of savedRanges) sel.addRange(r);
              } catch (e) {}
            }
          }
        }
        return false;
      }

      async function saveImageTarget(imgEl, rawSrc) {
        let blob = null;
        if (rawSrc && typeof fetch === 'function') {
          try {
            const resp = await fetch(rawSrc);
            if (resp.ok) blob = await resp.blob();
          } catch (e) {}
        }
        if (!blob) {
          blob = await renderImgElementToPngBlob(imgEl);
        }
        if (blob && typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function' && document.body) {
          const objUrl = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = objUrl;
          a.download = deriveImageDownloadName(rawSrc, blob.type);
          a.style.display = 'none';
          document.body.appendChild(a);
          a.click();
          a.remove();
          setTimeout(() => {
            try {
              URL.revokeObjectURL(objUrl);
            } catch (e) {}
          }, 15000);
          return true;
        }
        if (/^https?:/i.test(rawSrc)) {
          openExternalUri(rawSrc);
          return true;
        }
        return false;
      }

      function buildImageActionItems(imgTarget, t, opts = {}) {
        const { img, src, localFile } = imgTarget;
        const isSsh = isSshRemoteHost();
        const items = [
          {
            label: t.copyImage,
            icon: 'image',
            onSelect: () => copyImageToClipboard(img, src)
          },
          {
            label: t.saveImage,
            icon: 'download',
            onSelect: () => saveImageTarget(img, src)
          }
        ];

        if (localFile) {
          if (!isSsh && /\.svg$/i.test(localFile.fileName) && typeof window.__agOpenInBrowser === 'function') {
            items.push({
              label: t.openInBrowser,
              icon: 'globe',
              onSelect: () => window.__agOpenInBrowser(localFile.cleanFileUrl)
            });
          }
          const _natImg = getNativeApi();
          if (!isSsh && _natImg && typeof _natImg.revealInFilePicker === 'function') {
            items.push({
              label: t.revealInOs,
              icon: 'folder',
              onSelect: () => _natImg.revealInFilePicker(localFile.cleanFileUrl)
            });
          }
          items.push(
            { type: 'separator' },
            {
              label: t.copyPath,
              icon: 'path',
              onSelect: () => copyText(localFile.fsPath)
            }
          );
        } else {
          if (/^https?:/i.test(src)) {
            items.push({
              label: t.openImageInBrowser,
              icon: 'globe',
              onSelect: () => openExternalUri(src)
            });
          }
          if (/^(?:https?:|data:)/i.test(src) && src !== opts.skipDuplicateHref) {
            items.push(
              { type: 'separator' },
              {
                label: t.copyImageUrl,
                icon: 'link',
                onSelect: () => copyText(src)
              }
            );
          }
        }
        return items;
      }

      function extractPreCodeText(pre) {
        if (!pre) return '';
        const codeEl = pre.querySelector('code');
        if (codeEl) return (codeEl.innerText || codeEl.textContent || '').replace(/\n$/, '');
        const clone = pre.cloneNode(true);
        clone.querySelectorAll('button, [role="button"]').forEach((b) => b.remove());
        return (clone.innerText || clone.textContent || '').replace(/\n$/, '');
      }

      function getSelectionInside(root) {
        const sel = window.getSelection ? window.getSelection() : null;
        if (!sel || sel.rangeCount === 0) return { text: '', range: null };
        const range = sel.getRangeAt(0);
        if (root) {
          const common = range.commonAncestorContainer;
          if (!root.contains(common)) {
            return { text: '', range: null };
          }
        }
        return { text: sel.toString(), range: range.cloneRange() };
      }

      function captureEditableSnapshot(editable) {
        const isInput = editable.tagName === 'TEXTAREA' || editable.tagName === 'INPUT';
        if (isInput) {
          const start = typeof editable.selectionStart === 'number' ? editable.selectionStart : editable.value.length;
          const end = typeof editable.selectionEnd === 'number' ? editable.selectionEnd : start;
          const selectedText = editable.value.slice(start, end);
          const readOnly = Boolean(editable.readOnly || editable.disabled);
          const hasContent = editable.value.length > 0;
          return { editable, isInput: true, start, end, selectedText, readOnly, hasContent, range: null };
        }

        if (document.activeElement !== editable) {
          try {
            editable.focus({ preventScroll: true });
          } catch (e) {}
        }
        const { text, range } = getSelectionInside(editable);
        const readOnly = editable.getAttribute('contenteditable') === 'false';
        const hasContent =
          Boolean((editable.innerText || editable.textContent || '').trim()) ||
          Boolean(editable.querySelector('[data-lexical-decorator="true"], img, span[data-lexical-text="true"]'));
        return {
          editable,
          isInput: false,
          start: 0,
          end: 0,
          selectedText: text,
          readOnly,
          hasContent,
          range
        };
      }

      function restoreEditableSelection(snap) {
        const { editable, isInput, start, end, range } = snap;
        try {
          editable.focus({ preventScroll: true });
        } catch (e) {}
        if (isInput) {
          try {
            editable.setSelectionRange(start, end);
          } catch (e) {}
          return;
        }
        if (range && window.getSelection) {
          const sel = window.getSelection();
          if (sel) {
            try {
              sel.removeAllRanges();
              sel.addRange(range);
            } catch (e) {}
          }
        }
      }

      function setNativeInputText(el, start, end, text) {
        const proto = el.tagName === 'TEXTAREA' ? window.HTMLTextAreaElement?.prototype : window.HTMLInputElement?.prototype;
        const setter = proto ? Object.getOwnPropertyDescriptor(proto, 'value')?.set : null;
        const nextVal = el.value.slice(0, start) + text + el.value.slice(end);
        if (setter) setter.call(el, nextVal);
        else el.value = nextVal;
        const caret = start + text.length;
        try {
          el.setSelectionRange(caret, caret);
        } catch (e) {}
        el.dispatchEvent(new Event('input', { bubbles: true }));
      }

      async function performCut(snap) {
        if (snap.readOnly || !snap.selectedText) return;
        restoreEditableSelection(snap);
        let ok = false;
        try {
          ok = document.execCommand('cut');
        } catch (e) {}
        if (!ok) {
          await copyText(snap.selectedText);
          if (snap.isInput) {
            let deleted = false;
            try {
              deleted = document.execCommand('insertText', false, '');
            } catch (e) {}
            if (!deleted) setNativeInputText(snap.editable, snap.start, snap.end, '');
          } else {
            try {
              document.execCommand('delete');
            } catch (e) {}
          }
        }
      }

      async function performCopy(snap) {
        if (!snap.selectedText) return;
        restoreEditableSelection(snap);
        let ok = false;
        try {
          ok = document.execCommand('copy');
        } catch (e) {}
        if (!ok) {
          await copyText(snap.selectedText);
        }
      }

      async function performPaste(snap) {
        if (snap.readOnly) return;
        restoreEditableSelection(snap);

        if (navigator.clipboard && typeof navigator.clipboard.read === 'function') {
          try {
            const items = await navigator.clipboard.read();
            for (const item of items) {
              const imgType = item.types.find((t) => t.startsWith('image/'));
              if (imgType) {
                const blob = await item.getType(imgType);
                const ext = imgType.split('/')[1]?.split('+')[0] || 'png';
                const file = new File([blob], `clipboard.${ext}`, { type: imgType });
                const dt = new DataTransfer();
                dt.items.add(file);
                const ev = new ClipboardEvent('paste', {
                  clipboardData: dt,
                  bubbles: true,
                  cancelable: true
                });
                snap.editable.dispatchEvent(ev);
                return;
              }
            }
          } catch (e) {}
        }

        let text = '';
        if (navigator.clipboard && typeof navigator.clipboard.readText === 'function') {
          try {
            text = await navigator.clipboard.readText();
          } catch (e) {}
        }
        if (!text) return;

        restoreEditableSelection(snap);
        if (snap.isInput) {
          let inserted = false;
          try {
            inserted = document.execCommand('insertText', false, text);
          } catch (e) {}
          if (!inserted) setNativeInputText(snap.editable, snap.start, snap.end, text);
          return;
        }

        let handled = false;
        try {
          const dt = new DataTransfer();
          dt.setData('text/plain', text);
          const ev = new ClipboardEvent('paste', {
            clipboardData: dt,
            bubbles: true,
            cancelable: true
          });
          handled = !snap.editable.dispatchEvent(ev) || ev.defaultPrevented;
        } catch (e) {}
        if (!handled) {
          try {
            document.execCommand('insertText', false, text);
          } catch (e) {}
        }
      }

      function performSelectAll(snap) {
        try {
          snap.editable.focus({ preventScroll: true });
        } catch (e) {}
        if (snap.isInput) {
          try {
            snap.editable.select();
          } catch (e) {}
          return;
        }
        let ok = false;
        try {
          ok = document.execCommand('selectAll');
        } catch (e) {}
        if (!ok && window.getSelection) {
          try {
            const range = document.createRange();
            range.selectNodeContents(snap.editable);
            const sel = window.getSelection();
            if (sel) {
              sel.removeAllRanges();
              sel.addRange(range);
            }
          } catch (e) {}
        }
      }

      let menuEl = null;
      let subMenuEl = null;
      let subOwnerBtn = null;
      let activeIndex = -1;
      let subActiveIndex = -1;
      let inSubmenu = false;
      let itemButtons = [];
      let subItemButtons = [];
      let dismissListenersBound = false;
      const SCROLL_DISMISS_OPTS = { capture: true, passive: true };

      function bindMenuDismissListeners() {
        if (dismissListenersBound) return;
        dismissListenersBound = true;
        window.addEventListener('pointerdown', onPointerDown, true);
        window.addEventListener('keydown', onKeyDown, true);
        window.addEventListener('blur', onDismiss);
        window.addEventListener('resize', onDismiss);
        window.addEventListener('scroll', onDismiss, SCROLL_DISMISS_OPTS);
      }

      function unbindMenuDismissListeners() {
        if (!dismissListenersBound) return;
        dismissListenersBound = false;
        window.removeEventListener('pointerdown', onPointerDown, true);
        window.removeEventListener('keydown', onKeyDown, true);
        window.removeEventListener('blur', onDismiss);
        window.removeEventListener('resize', onDismiss);
        window.removeEventListener('scroll', onDismiss, SCROLL_DISMISS_OPTS);
      }

      function closeSubmenu() {
        if (subMenuEl) {
          subMenuEl.remove();
          subMenuEl = null;
        }
        if (subOwnerBtn) {
          subOwnerBtn.removeAttribute('data-sub-open');
          subOwnerBtn = null;
        }
        subItemButtons = [];
        subActiveIndex = -1;
        inSubmenu = false;
      }

      function closeMenu() {
        closeSubmenu();
        if (menuEl) {
          menuEl.remove();
          menuEl = null;
        }
        activeIndex = -1;
        itemButtons = [];
        unbindMenuDismissListeners();
      }

      function setMainActive(nextIdx) {
        if (!itemButtons.length) return;
        itemButtons.forEach((btn, idx) => {
          if (idx === nextIdx) btn.setAttribute('data-active', '1');
          else btn.removeAttribute('data-active');
        });
        activeIndex = nextIdx;
      }

      function setSubActive(nextIdx) {
        if (!subItemButtons.length) return;
        subItemButtons.forEach((btn, idx) => {
          if (idx === nextIdx) btn.setAttribute('data-active', '1');
          else btn.removeAttribute('data-active');
        });
        subActiveIndex = nextIdx;
      }

      function moveInList(buttons, curIdx, delta, setter) {
        if (!buttons.length) return -1;
        const len = buttons.length;
        let idx = curIdx;
        for (let step = 0; step < len; step++) {
          idx = idx === -1 ? (delta > 0 ? 0 : len - 1) : (idx + delta + len) % len;
          if (buttons[idx].getAttribute('aria-disabled') !== 'true') {
            setter(idx);
            return idx;
          }
        }
        return -1;
      }

      function buildCardDom(id, items, isSubmenu) {
        const card = document.createElement('div');
        card.id = id;
        card.className = 'ag-ctx-card';
        card.setAttribute('role', 'menu');
        card.setAttribute('data-ag-token-ui', '1');
        card.style.visibility = 'hidden';
        card.style.left = '0px';
        card.style.top = '0px';

        card.addEventListener('mousedown', (ev) => {
          ev.preventDefault();
        });

        const buttons = [];
        for (const item of items) {
          if (item.type === 'header') {
            const hdr = document.createElement('div');
            hdr.className = 'ag-ctx-header';
            hdr.textContent = item.label;
            hdr.title = item.title || item.label;
            card.appendChild(hdr);
            continue;
          }
          if (item.type === 'separator') {
            const sep = document.createElement('div');
            sep.className = 'ag-ctx-sep';
            sep.setAttribute('role', 'separator');
            card.appendChild(sep);
            continue;
          }

          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'ag-ctx-item';
          btn.setAttribute('role', 'menuitem');
          if (item.disabled) btn.setAttribute('aria-disabled', 'true');
          if (Array.isArray(item.submenu) && item.submenu.length > 0) {
            btn.setAttribute('aria-haspopup', 'menu');
          }

          const lead = document.createElement('span');
          lead.className = 'ag-ctx-lead';
          if (item.icon) {
            lead.appendChild(createIconSvg(item.icon));
          }

          const label = document.createElement('span');
          label.className = 'ag-ctx-label';
          label.textContent = item.label;
          lead.appendChild(label);
          btn.appendChild(lead);

          if (Array.isArray(item.submenu) && item.submenu.length > 0) {
            btn.appendChild(createChevronSvg());
          } else if (item.kbd) {
            const kbd = document.createElement('span');
            kbd.className = 'ag-ctx-kbd';
            kbd.textContent = item.kbd;
            btn.appendChild(kbd);
          }

          btn.__agOnSelect = item.onSelect;
          btn.__agSubmenu = Array.isArray(item.submenu) && item.submenu.length > 0 ? item.submenu : null;

          btn.addEventListener('mousedown', (ev) => {
            ev.preventDefault();
          });

          btn.addEventListener('mouseenter', () => {
            if (isSubmenu) {
              inSubmenu = true;
              if (!item.disabled) {
                const idx = buttons.indexOf(btn);
                if (idx !== -1) setSubActive(idx);
              }
              return;
            }
            inSubmenu = false;
            const idx = buttons.indexOf(btn);
            if (!item.disabled && idx !== -1) setMainActive(idx);
            if (btn.__agSubmenu && !item.disabled) {
              openSubmenu(btn, btn.__agSubmenu, false);
            } else {
              closeSubmenu();
            }
          });

          btn.addEventListener('click', (ev) => {
            ev.preventDefault();
            ev.stopPropagation();
            if (item.disabled) return;
            if (btn.__agSubmenu) {
              openSubmenu(btn, btn.__agSubmenu, true);
              return;
            }
            closeMenu();
            try {
              const res = item.onSelect?.();
              if (res && typeof res.catch === 'function') res.catch(() => {});
            } catch (err) {}
          });

          buttons.push(btn);
          card.appendChild(btn);
        }

        return { card, buttons };
      }

      function openSubmenu(ownerBtn, subItems, focusFirst) {
        if (subOwnerBtn === ownerBtn && subMenuEl) {
          if (focusFirst) {
            inSubmenu = true;
            moveInList(subItemButtons, -1, 1, setSubActive);
          }
          return;
        }
        closeSubmenu();
        if (!subItems || subItems.length === 0 || !document.body) return;

        const { card, buttons } = buildCardDom(SUBMENU_ID, subItems, true);
        document.body.appendChild(card);
        subMenuEl = card;
        subOwnerBtn = ownerBtn;
        subItemButtons = buttons;
        ownerBtn.setAttribute('data-sub-open', '1');

        const parentRect = ownerBtn.getBoundingClientRect();
        const subRect = card.getBoundingClientRect();
        const vw = window.innerWidth || document.documentElement.clientWidth || 1200;
        const vh = window.innerHeight || document.documentElement.clientHeight || 800;

        let left = parentRect.right + 4;
        if (left + subRect.width > vw - 8) {
          left = Math.max(8, parentRect.left - subRect.width - 4);
        }
        let top = parentRect.top - 4;
        if (top + subRect.height > vh - 8) {
          top = Math.max(8, vh - subRect.height - 8);
        }
        card.style.left = `${Math.round(left)}px`;
        card.style.top = `${Math.round(Math.max(8, top))}px`;
        card.style.visibility = '';

        if (focusFirst) {
          inSubmenu = true;
          moveInList(subItemButtons, -1, 1, setSubActive);
        }

        requestAnimationFrame(() => {
          if (subMenuEl === card) card.setAttribute('data-open', '1');
        });
      }

      function openMenu(items, clientX, clientY) {
        closeMenu();
        if (!items || items.length === 0 || !document.body) return;

        const { card, buttons } = buildCardDom(MENU_ID, items, false);
        document.body.appendChild(card);
        menuEl = card;
        itemButtons = buttons;
        bindMenuDismissListeners();

        const rect = card.getBoundingClientRect();
        const vw = window.innerWidth || document.documentElement.clientWidth || 1200;
        const vh = window.innerHeight || document.documentElement.clientHeight || 800;
        const left = clientX + rect.width > vw - 8 ? Math.max(8, clientX - rect.width) : Math.max(8, clientX);
        const top = clientY + rect.height > vh - 8 ? Math.max(8, clientY - rect.height) : Math.max(8, clientY);
        card.style.left = `${Math.round(left)}px`;
        card.style.top = `${Math.round(top)}px`;
        card.style.visibility = '';

        requestAnimationFrame(() => {
          if (menuEl === card) card.setAttribute('data-open', '1');
        });
      }

      function buildFileMenuItems(file, t) {
        const isHtml = /\.html?$/i.test(file.fileName);
        const isBrowserPreviewable = /\.(html?|pdf|svg)$/i.test(file.fileName);
        const isSsh = isSshRemoteHost();
        const canDaemonOpenInBrowser = !isSsh && isBrowserPreviewable && typeof window.__agOpenInBrowser === 'function';
        const items = [
          {
            type: 'header',
            label: file.lineLabel ? `${file.fileName} · ${file.lineLabel}` : file.fileName,
            title: file.fsPath
          },
          { type: 'separator' }
        ];

        if (!isSsh && typeof window.__agReadAddonPrefs === 'function' && window.__agReadAddonPrefs().omniViewer !== false) {
          items.push(
            {
              label: isUiEnglish() ? 'Preview in Side Pane' : '在右侧边栏预览',
              icon: 'globe',
              onSelect: () => {
                if (typeof window.__agOpenOmniFile === 'function') window.__agOpenOmniFile(file.fsPath, file.fileName);
              }
            },
            {
              label: isUiEnglish() ? 'Insert as @Mention' : '作为 @引用 填入输入框',
              icon: 'copy',
              onSelect: () => v10DispatchCustomEvent('__ag_v10_insert_mention', file.fsPath)
            }
          );
        }
        if (file.clickableEl && typeof file.clickableEl.click === 'function') {
          items.push({
            label: isHtml ? t.openPreview : t.openInEditor,
            icon: 'fileOpen',
            onSelect: () => {
              file.clickableEl.click();
            }
          });
        }

        if (canDaemonOpenInBrowser) {
          items.push({
            label: t.openInBrowser,
            icon: 'globe',
            onSelect: () => window.__agOpenInBrowser(file.cleanFileUrl)
          });
        }

        const extEditors = getDetectedExternalEditors(isSsh);
        if (extEditors.length === 1) {
          const ed = extEditors[0];
          items.push({
            label: t.openInSingle(ed.label),
            icon: 'openIn',
            onSelect: () => openInExternalEditor(ed, file, isSsh)
          });
        } else if (extEditors.length > 1) {
          items.push({
            label: t.openIn,
            icon: 'openIn',
            submenu: extEditors.map((ed) => ({
              label: ed.label,
              icon: 'openIn',
              onSelect: () => openInExternalEditor(ed, file, isSsh)
            }))
          });
        }

        const _natFile = getNativeApi();
        if (!isSsh && _natFile && typeof _natFile.revealInFilePicker === 'function') {
          items.push({
            label: t.revealInOs,
            icon: 'folder',
            onSelect: () => _natFile.revealInFilePicker(file.cleanFileUrl)
          });
        }

        items.push(
          { type: 'separator' },
          {
            label: t.copyPath,
            icon: 'path',
            onSelect: () => copyText(file.fsPath)
          },
          {
            label: t.copyFileName,
            icon: 'copy',
            onSelect: () => copyText(file.fileName)
          }
        );

        if (isHtml && (isSsh || typeof window.__agOpenInBrowser !== 'function')) {
          items.push({
            label: t.copyBrowserUrl,
            icon: 'link',
            onSelect: () => copyText(file.cleanFileUrl)
          });
        }

        return items;
      }

      function onContextMenu(e) {
        if (e.shiftKey) return;
        const target =
          e.target instanceof Element
            ? e.target
            : e.target && e.target.parentElement instanceof Element
            ? e.target.parentElement
            : null;
        if (!target) return;

        if (target.closest(`#${MENU_ID}, #${SUBMENU_ID}`)) {
          e.preventDefault();
          return;
        }

        if (target.closest(PASS_THROUGH_SEL)) return;

        const t = contextStrings();
        const insidePureEditor = Boolean(target.closest('[data-lexical-editor="true"], textarea, input'));
        const isFilePillInsideEditor = Boolean(target.closest('.inline-pill, [data-uri], a[href^="file:"], a[href^="vscode-"]'));

        if (!insidePureEditor || isFilePillInsideEditor) {
          const fileTarget = resolveFileTarget(target);
          if (fileTarget) {
            e.preventDefault();
            e.stopImmediatePropagation();
            openMenu(buildFileMenuItems(fileTarget, t), e.clientX, e.clientY);
            return;
          }
        }

        let editable = target.closest(EDITABLE_SEL);
        if (!editable) {
          const composer = target.closest(COMPOSER_SEL);
          if (composer && !target.closest('button, [role="button"], a, [data-ag-metrics-pill], #ag-live-metrics-pill, .ag-cs-crab, .ag-v2-mascot-actor, .ag-v2-mini-pile, [data-ag-no-ctx]')) {
            editable = composer.querySelector('[data-lexical-editor="true"], [contenteditable="true"], textarea');
          }
        }

        if (editable) {
          if (isSshRemoteHost()) return;
          e.preventDefault();
          e.stopImmediatePropagation();

          const snap = captureEditableSnapshot(editable);
          const hasSel = Boolean(snap.selectedText);
          const items = [
            {
              label: t.cut,
              icon: 'cut',
              kbd: `${MOD}X`,
              disabled: snap.readOnly || !hasSel,
              onSelect: () => performCut(snap)
            },
            {
              label: t.copy,
              icon: 'copy',
              kbd: `${MOD}C`,
              disabled: !hasSel,
              onSelect: () => performCopy(snap)
            },
            {
              label: t.paste,
              icon: 'paste',
              kbd: `${MOD}V`,
              disabled: snap.readOnly,
              onSelect: () => performPaste(snap)
            },
            { type: 'separator' },
            {
              label: t.selectAll,
              icon: 'selectAll',
              kbd: `${MOD}A`,
              disabled: !snap.hasContent,
              onSelect: () => performSelectAll(snap)
            }
          ];
          openMenu(items, e.clientX, e.clientY);
          return;
        }

        const chatZone = target.closest(CHAT_ZONE_SEL);
        if (!chatZone) return;
        if (target.closest('[data-ag-no-ctx], .ag-cs-crab, .ag-v2-mascot-actor, .ces-ag-effort-row, .ces-set, .ag-native-diff-box, .ag-omni-drawer, .ag-mascot-modal-backdrop')) {
          return;
        }

        const inDialog = target.closest('[role="dialog"]');
        if (inDialog && !target.closest('[data-markdown-root], .prose, .markdown')) return;

        const linkRaw = target.closest('a[href]');
        const linkEl = linkRaw && /^(https?:|mailto:)/i.test(linkRaw.href || '') ? linkRaw : null;
        const imgTarget = resolveChatImageTarget(target);
        const { text: selectedText } = getSelectionInside(null);

        if (!linkEl && !imgTarget && !selectedText && target.closest('video, audio, canvas, button, [role="button"], summary, select')) {
          return;
        }

        if (typeof CustomEvent === 'function' && typeof target.dispatchEvent === 'function') {
          const claimEv = new CustomEvent('__ag_v10_ctx_claim', {
            bubbles: true,
            cancelable: true,
            detail: JSON.stringify({ x: e.clientX || 0, y: e.clientY || 0 })
          });
          target.dispatchEvent(claimEv);
          if (claimEv.defaultPrevented) return;
        }

        e.preventDefault();
        e.stopImmediatePropagation();

        const items = [];
        if (linkEl) {
          const href = linkEl.href;
          const linkText = (linkEl.innerText || linkEl.textContent || '').trim();
          if (typeof window.__agReadAddonPrefs === 'function' && window.__agReadAddonPrefs().omniViewer !== false && /^https?:/i.test(href)) {
            items.push({
              label: isUiEnglish() ? 'Open in Side Pane' : '在右侧边栏打开',
              icon: 'globe',
              onSelect: () => v10DispatchCustomEvent('__ag_v10_open_side_preview', JSON.stringify({ url: href, title: linkText || href }))
            });
          }
          items.push(
            {
              label: t.openInBrowser,
              icon: 'globe',
              onSelect: () => openExternalUri(href)
            },
            {
              label: t.copyLink,
              icon: 'link',
              onSelect: () => copyText(href)
            }
          );

          if (selectedText) {
            items.push(
              { type: 'separator' },
              {
                label: t.copySelection,
                icon: 'copy',
                kbd: `${MOD}C`,
                onSelect: () => copyText(selectedText)
              }
            );
          } else if (linkText && linkText !== href) {
            items.push({
              label: t.copyLinkText,
              icon: 'copy',
              onSelect: () => copyText(linkText)
            });
          }
          if (imgTarget) {
            items.push({ type: 'separator' }, ...buildImageActionItems(imgTarget, t, { skipDuplicateHref: href }));
          }
        } else if (imgTarget) {
          items.push(...buildImageActionItems(imgTarget, t));
          if (selectedText) {
            items.push(
              { type: 'separator' },
              {
                label: t.copySelection,
                icon: 'copy',
                kbd: `${MOD}C`,
                onSelect: () => copyText(selectedText)
              }
            );
          }
        } else {
          items.push({
            label: t.copy,
            icon: 'copy',
            kbd: `${MOD}C`,
            disabled: !selectedText,
            onSelect: () => copyText(selectedText)
          });

          const preEl = target.closest('pre');
          if (preEl) {
            const codeText = extractPreCodeText(preEl);
            if (codeText) {
              items.push({
                label: t.copyCodeBlock,
                icon: 'code',
                onSelect: () => copyText(codeText)
              });
            }
          }
        }

        openMenu(items, e.clientX, e.clientY);
      }

      function onPointerDown(e) {
        if (!menuEl) return;
        if (e.target instanceof Node && (menuEl.contains(e.target) || (subMenuEl && subMenuEl.contains(e.target)))) {
          return;
        }
        closeMenu();
      }

      function onKeyDown(e) {
        if (!menuEl) return;
        if (e.key === 'Escape') {
          e.preventDefault();
          e.stopPropagation();
          closeMenu();
          return;
        }

        if (inSubmenu && subMenuEl && subItemButtons.length > 0) {
          if (e.key === 'ArrowDown') {
            e.preventDefault();
            e.stopPropagation();
            moveInList(subItemButtons, subActiveIndex, 1, setSubActive);
          } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            e.stopPropagation();
            moveInList(subItemButtons, subActiveIndex, -1, setSubActive);
          } else if (e.key === 'ArrowLeft') {
            e.preventDefault();
            e.stopPropagation();
            closeSubmenu();
          } else if (e.key === 'Enter' && subActiveIndex >= 0 && subItemButtons[subActiveIndex]) {
            const btn = subItemButtons[subActiveIndex];
            if (btn.getAttribute('aria-disabled') !== 'true') {
              e.preventDefault();
              e.stopPropagation();
              closeMenu();
              try {
                const res = btn.__agOnSelect?.();
                if (res && typeof res.catch === 'function') res.catch(() => {});
              } catch (err) {}
            }
          }
          return;
        }

        if (e.key === 'ArrowDown') {
          e.preventDefault();
          e.stopPropagation();
          closeSubmenu();
          moveInList(itemButtons, activeIndex, 1, setMainActive);
        } else if (e.key === 'ArrowUp') {
          e.preventDefault();
          e.stopPropagation();
          closeSubmenu();
          moveInList(itemButtons, activeIndex, -1, setMainActive);
        } else if (e.key === 'ArrowRight' && activeIndex >= 0 && itemButtons[activeIndex]) {
          const btn = itemButtons[activeIndex];
          if (btn.__agSubmenu && btn.getAttribute('aria-disabled') !== 'true') {
            e.preventDefault();
            e.stopPropagation();
            openSubmenu(btn, btn.__agSubmenu, true);
          }
        } else if (e.key === 'Enter' && activeIndex >= 0 && itemButtons[activeIndex]) {
          const btn = itemButtons[activeIndex];
          if (btn.getAttribute('aria-disabled') !== 'true') {
            e.preventDefault();
            e.stopPropagation();
            if (btn.__agSubmenu) {
              openSubmenu(btn, btn.__agSubmenu, true);
              return;
            }
            closeMenu();
            try {
              const res = btn.__agOnSelect?.();
              if (res && typeof res.catch === 'function') res.catch(() => {});
            } catch (err) {}
          }
        }
      }

      function onDismiss() {
        if (menuEl) closeMenu();
      }

      // 平时全局仅保留 contextmenu 单一捕获监听；关闭类监听在 openMenu 时按需挂载、closeMenu 时立即解绑
      window.addEventListener('contextmenu', onContextMenu, true);

      window.__ag_cleanup_fns.push(() => {
        closeMenu();
        unbindMenuDismissListeners();
        window.removeEventListener('contextmenu', onContextMenu, true);
        cleanupContextMenuDom();
      });
    })();
  } else {
    cleanupContextMenuDom();
  }
  /* __AG_CONTEXT_MENU_JS_END__ */

  // ============================================================================
  // 5. 开放用户自定义前端脚本钩子 (user/custom.js，沙箱异常隔离，同时提供 ctx 与 boot)
  // ============================================================================
  window.__AG_PATCH_CTX__ = {
    version: PATCH_VERSION,
    preset: DEFAULT_PRESET,
    darkPreset: DEFAULT_DARK_PRESET,
    config: boot.config || {},
    modules: MODULES,
    features: MODULES,
    installedEditors: Array.isArray(boot.installedEditors) ? boot.installedEditors : [],
    themeVars: THEME_VARS,
    darkThemeVars: DARK_THEME_VARS,
    dict: DICT,
    get metrics() {
      return window.__ag_last_metrics || null;
    },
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
      String(PATCH_VERSION || '20261221-v1.7.1'),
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

        if (nextBundle.i18nOverride && typeof nextBundle.i18nOverride === 'object') {
          rebuildUserI18nOverride(nextBundle.i18nOverride);
          if (typeof document !== 'undefined' && document.body && typeof restoreAllTranslations === 'function') {
            restoreAllTranslations(document.body);
            if (typeof window.__ag_apply_i18n_dom_state === 'function') {
              window.__ag_apply_i18n_dom_state();
            }
          }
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
      const nativeCode = "\n(function () {\n  if (typeof window === 'undefined' || typeof document === 'undefined' || window.top !== window) return;\n  const cleanups = [];\n  const STYLE_ID = 'ag-native-enhancements-css';\n  const DRAWER_ID = 'ag-omni-drawer';\n  const MODAL_ID = 'ag-mascot-customizer-modal';\n\n  const CSS = `\n.ag-native-diff-box{margin:6px 0 8px;border-radius:10px;border:1px solid var(--border,rgba(148,163,184,.22));background:var(--card,rgba(22,24,30,.92));color:var(--foreground,#e6edf3);overflow:hidden;font-family:var(--font-sans,-apple-system,BlinkMacSystemFont,\"PingFang SC\",sans-serif);box-shadow:0 4px 16px rgba(0,0,0,.16);}\n.ag-native-diff-hd{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:6px 10px;border-bottom:1px solid var(--border,rgba(148,163,184,.16));background:color-mix(in srgb,var(--foreground,#fff) 4%,transparent);font-size:12px;}\n.ag-native-diff-title{display:flex;align-items:center;gap:8px;min-width:0;font-weight:500;}\n.ag-native-diff-fname{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}\n.ag-native-diff-stat{font:500 11px/1 ui-monospace,SFMono-Regular,Menlo,monospace;display:inline-flex;gap:5px;flex-shrink:0;}\n.ag-native-diff-stat .add{color:#3fb950;}.ag-native-diff-stat .del{color:#f85149;}\n.ag-native-diff-tools{display:flex;align-items:center;gap:4px;flex-shrink:0;}\n.ag-native-diff-btn{height:22px;padding:0 7px;border-radius:5px;border:1px solid var(--border,rgba(148,163,184,.22));background:transparent;color:var(--muted-foreground,#8b949e);font-size:11px;cursor:pointer;}\n.ag-native-diff-btn:hover{background:color-mix(in srgb,var(--foreground,#fff) 8%,transparent);color:var(--foreground,#fff);}\n.ag-native-diff-body{max-height:360px;overflow:auto;font:12px/1.55 ui-monospace,SFMono-Regular,Menlo,Monaco,monospace;padding:4px 0;}\n.ag-native-diff-row{display:flex;padding:0 10px 0 0;white-space:pre;}\n.ag-native-diff-row.add{background:rgba(46,160,67,.16);}.ag-native-diff-row.del{background:rgba(248,81,73,.16);}.ag-native-diff-row.hunk{background:rgba(56,139,253,.12);color:var(--muted-foreground,#8b949e);}\n.ag-native-diff-ln{width:38px;padding-right:6px;text-align:right;color:var(--muted-foreground,#8b949e);opacity:.65;user-select:none;flex-shrink:0;}\n.ag-native-diff-sig{width:14px;text-align:center;user-select:none;flex-shrink:0;opacity:.85;}\n.ag-native-diff-row.add .ag-native-diff-sig{color:#3fb950;}.ag-native-diff-row.del .ag-native-diff-sig{color:#f85149;}\n.ag-native-diff-txt{flex:1;min-width:0;}\n.ag-native-diff-msg{padding:12px;font-size:12px;color:var(--muted-foreground,#8b949e);text-align:center;}\nhtml:not([data-ag-theme-mode=\"dark\"]) body:not(.dark):not(.theme-dark) .ag-native-diff-row.add{background:rgba(46,160,67,.12);}\nhtml:not([data-ag-theme-mode=\"dark\"]) body:not(.dark):not(.theme-dark) .ag-native-diff-row.del{background:rgba(248,81,73,.11);}\nhtml:not([data-ag-theme-mode=\"dark\"]) body:not(.dark):not(.theme-dark) .ag-native-diff-stat .add,html:not([data-ag-theme-mode=\"dark\"]) body:not(.dark):not(.theme-dark) .ag-native-diff-row.add .ag-native-diff-sig{color:#1a7f37;}\nhtml:not([data-ag-theme-mode=\"dark\"]) body:not(.dark):not(.theme-dark) .ag-native-diff-stat .del,html:not([data-ag-theme-mode=\"dark\"]) body:not(.dark):not(.theme-dark) .ag-native-diff-row.del .ag-native-diff-sig{color:#cf222e;}\n[data-testid=\"diff-line-count\"]{cursor:pointer;}\n.ag-omni-drawer{position:fixed;top:38px;right:0;bottom:0;width:min(48vw,680px);min-width:340px;z-index:2147483630;display:flex;flex-direction:column;background:var(--background,#121316);color:var(--foreground,#e6edf3);border-left:1px solid var(--border,rgba(148,163,184,.22));box-shadow:-12px 0 36px rgba(0,0,0,.32);}\n.ag-omni-drawer-hd{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:7px 10px;background:var(--card,#191b20);border-bottom:1px solid var(--border,rgba(148,163,184,.18));font-size:12px;}\n.ag-omni-drawer-title{font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0;}\n.ag-omni-drawer-frame{flex:1;width:100%;border:0;display:block;background:var(--background,#121316);}\n.ag-mascot-modal-backdrop{position:fixed;inset:0;z-index:2147483646;display:flex;align-items:center;justify-content:center;background:rgba(0,0,0,.46);backdrop-filter:blur(4px);}\n.ag-mascot-modal{width:388px;max-width:calc(100vw - 24px);border-radius:14px;padding:16px;background:var(--popover,var(--card,#1b1d23));color:var(--foreground,#f2f2f5);border:1px solid var(--border,rgba(255,255,255,.14));box-shadow:0 20px 50px rgba(0,0,0,.5);font-family:var(--font-sans,-apple-system,BlinkMacSystemFont,\"PingFang SC\",sans-serif);}\n.ag-mascot-modal-hd{display:flex;align-items:center;justify-content:space-between;margin-bottom:10px;}\n.ag-mascot-modal-title{font-size:14px;font-weight:600;}\n.ag-mascot-modal-close{border:0;background:transparent;color:var(--muted-foreground,#94a3b8);cursor:pointer;font-size:16px;padding:2px 6px;border-radius:6px;}\n.ag-mascot-modal-close:hover{background:color-mix(in srgb,var(--foreground,#fff) 10%,transparent);color:var(--foreground,#fff);}\n.ag-mascot-presets{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:12px;}\n.ag-mascot-chip{height:26px;padding:0 10px;border-radius:999px;border:1px solid var(--border,rgba(148,163,184,.28));background:transparent;color:inherit;font-size:11.5px;font-weight:500;cursor:pointer;}\n.ag-mascot-chip:hover{background:color-mix(in srgb,var(--foreground,#fff) 8%,transparent);}\n.ag-mascot-chip[data-active=\"true\"]{background:var(--primary,#2563eb);border-color:transparent;color:#fff;}\n.ag-mascot-list{display:flex;flex-direction:column;gap:6px;margin-bottom:12px;}\n.ag-mascot-item{display:flex;align-items:center;justify-content:space-between;padding:8px 10px;border-radius:10px;border:1px solid var(--border,rgba(148,163,184,.18));background:color-mix(in srgb,var(--foreground,#fff) 3%,transparent);cursor:pointer;}\n.ag-mascot-item:hover{background:color-mix(in srgb,var(--foreground,#fff) 7%,transparent);}\n.ag-mascot-item-left{display:flex;align-items:center;gap:9px;}\n.ag-mascot-item-icon{font-size:16px;line-height:1;}\n.ag-mascot-item-name{font-size:12.5px;font-weight:500;}\n.ag-mascot-item-sub{font-size:11px;color:var(--muted-foreground,#94a3b8);}\n.ag-mascot-footer{display:flex;align-items:center;justify-content:space-between;font-size:11.5px;color:var(--muted-foreground,#94a3b8);}\n#ag-ambient-bg-canvas{position:fixed;left:0;top:0;width:0;height:0;pointer-events:none;z-index:12;display:none;}\n[data-ag-ambient-anchor=\"1\"]{position:relative !important;overflow:visible !important;}\n.surface-composer-card[data-ag-ambient-anchor=\"1\"]{isolation:isolate;}\n#ag-ambient-top-edge{position:absolute;top:-7px;left:10px;right:10px;height:14px;pointer-events:none;z-index:19;overflow:visible;contain:layout style;}\n#ag-ambient-top-edge[data-mode=\"snow\"]{inset:0;top:0;left:0;right:0;height:auto;z-index:2;contain:layout;}\n#ag-ambient-snow-drift-canvas{position:absolute;left:-16px;top:-101px;display:block;pointer-events:none;}\n#ag-ambient-footprints-canvas{position:absolute;top:-16px;left:0;width:100%;height:26px;pointer-events:none;z-index:20;image-rendering:pixelated;}\n#ag-ambient-corners{position:absolute;inset:0;border-radius:inherit;overflow:hidden;pointer-events:none;z-index:2;contain:layout style;}\n#ag-ambient-corners[data-mode=\"snow\"]{z-index:-1;}\n#ag-ambient-frost-canvas{position:absolute;left:0;top:0;display:block;pointer-events:none;}\n.ag-ambient-corner-l{position:absolute;left:0;bottom:0;width:124px;height:82px;pointer-events:none;}\n.ag-ambient-corner-r{position:absolute;right:0;bottom:0;width:132px;height:82px;pointer-events:none;}\nhtml[data-ag-ambient-active] [data-testid=\"holiday-snow-overlay\"],html[data-ag-ambient-active] [data-testid=\"holiday-frost-overlay\"],html[data-ag-ambient-active] [data-testid=\"holiday-frost-dismiss-button\"]{display:none !important;}\n@keyframes agAmbientAurora{0%,100%{opacity:.42}50%{opacity:.88}}\n.ag-ambient-aurora{width:100%;height:3px;margin-top:6px;border-radius:999px;animation:agAmbientAurora 3.6s ease-in-out infinite;}\n.ag-update-modal{width:468px;max-width:calc(100vw - 24px);}\n.ag-update-ver-row{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:10px;padding:8px 10px;border-radius:10px;border:1px solid var(--border,rgba(148,163,184,.18));background:color-mix(in srgb,var(--foreground,#fff) 3%,transparent);font-size:12px;}\n.ag-update-pill{display:inline-flex;align-items:center;gap:5px;padding:2px 8px;border-radius:999px;font-size:11.5px;font-weight:600;background:var(--ag-upd-bg,color-mix(in srgb,var(--primary,#2563eb) 16%,transparent));border:1px solid var(--ag-upd-border,transparent);color:var(--ag-upd-fg,var(--foreground,#f8fafc));}\n.ag-update-notes{max-height:210px;overflow:auto;padding:10px 12px;margin-bottom:12px;border-radius:10px;border:1px solid var(--border,rgba(148,163,184,.18));background:color-mix(in srgb,var(--background,#0f1115) 65%,transparent);font-size:12px;line-height:1.55;white-space:pre-wrap;word-break:break-word;color:var(--foreground,#e2e8f0);}\n.ag-update-prog-wrap{margin-bottom:12px;}\n.ag-update-prog-bar{height:6px;border-radius:999px;overflow:hidden;background:color-mix(in srgb,var(--foreground,#fff) 10%,transparent);margin-bottom:6px;}\n.ag-update-prog-fill{height:100%;width:0%;border-radius:999px;background:var(--ag-upd-accent,var(--primary,#2563eb));transition:width .24s ease;}\n.ag-update-prog-text{font-size:11.5px;color:var(--muted-foreground,#94a3b8);}\n.ag-update-err{margin-bottom:10px;padding:8px 10px;border-radius:8px;border:1px solid rgba(248,81,73,.38);background:rgba(248,81,73,.12);color:#fca5a5;font-size:11.5px;}\nhtml:not([data-ag-theme-mode=\"dark\"]) body:not(.dark):not(.theme-dark) .ag-update-err{color:#b91c1c;}\n.ag-update-actions{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;}\n.ag-update-actions-group{display:flex;align-items:center;gap:6px;flex-wrap:wrap;}\n.ag-update-btn{height:30px;padding:0 12px;border-radius:8px;border:1px solid var(--border,rgba(148,163,184,.28));background:transparent;color:inherit;font-size:12px;font-weight:500;cursor:pointer;}\n.ag-update-btn:hover:not(:disabled){background:color-mix(in srgb,var(--foreground,#fff) 8%,transparent);}\n.ag-update-btn:disabled{opacity:.5;cursor:not-allowed;}\n.ag-update-btn-primary{background:var(--ag-upd-accent,var(--primary,#2563eb));border-color:transparent;color:var(--ag-upd-btn-fg,#fff);}\n.ag-update-btn-primary:hover:not(:disabled){filter:brightness(1.08);background:var(--ag-upd-accent,var(--primary,#2563eb));}\n@keyframes agUpdPulse{0%,100%{transform:scale(1);opacity:1}50%{transform:scale(1.22);opacity:.72}}\n.ag-sidebar-update-badge{margin-left:auto;display:inline-flex;align-items:center;gap:4px;padding:1px 6px;border-radius:999px;font-size:10.5px;font-weight:600;line-height:1.35;color:var(--ag-upd-fg,#1d4ed8);background:var(--ag-upd-bg,rgba(37,99,235,.12));border:1px solid var(--ag-upd-border,rgba(37,99,235,.3));flex-shrink:0;pointer-events:none;}\n.ag-sidebar-update-badge[data-compact=\"1\"]{padding:3px;border-radius:999px;}\n.ag-sidebar-update-badge[data-compact=\"1\"] .ag-upd-badge-txt{display:none;}\n.ag-upd-dot{width:6px;height:6px;border-radius:999px;background:var(--ag-upd-accent,#2563eb);flex-shrink:0;animation:agUpdPulse 2.2s ease-in-out infinite;}\n.ag-nav-upd-dot{margin-left:auto;display:inline-block;pointer-events:none;}\nhtml[data-ag-ctx-ring-enhance=\"1\"] [data-ag-ctx-enhanced-popup=\"1\"] [data-testid=\"model-quota-panel\"],\nhtml[data-ag-ctx-ring-enhance=\"1\"] [data-ag-ctx-enhanced-popup=\"1\"] [data-testid=\"model-quota-plan-footer\"],\nhtml[data-ag-ctx-ring-enhance=\"1\"] [data-ag-ctx-enhanced-popup=\"1\"] [data-ag-ctx-hidden-usage=\"1\"]{display:none !important;}\nhtml[data-ag-ctx-ring-enhance=\"1\"] [data-ag-ctx-enhanced-surface=\"1\"]{min-width:min(370px,92vw) !important;max-width:min(440px,94vw) !important;max-height:min(80vh,680px) !important;overflow-y:auto !important;overscroll-behavior:contain;}\nhtml:not([data-ag-ctx-ring-enhance=\"1\"]) #ag-ctx-ring-converged-box{display:none !important;}\n#ag-ctx-ring-converged-box{margin-top:12px;padding-top:12px;border-top:1px solid var(--border,rgba(148,163,184,.2));font-family:var(--font-sans,-apple-system,BlinkMacSystemFont,\"PingFang SC\",sans-serif);}\n#ag-ctx-ring-converged-box *{box-sizing:border-box;}\n#ag-ctx-ring-metrics{font-family:var(--font-sans,-apple-system,BlinkMacSystemFont,\"PingFang SC\",sans-serif);font-variant-numeric:tabular-nums;font-size:12px;line-height:1.6;}\n#ag-ctx-ring-metrics .ag-tt-empty{font-family:var(--font-sans,-apple-system,BlinkMacSystemFont,\"PingFang SC\",sans-serif);font-size:12px;color:var(--muted-foreground,#8b949e);padding:2px 0;}\n#ag-ctx-ring-bd-sec{margin-top:12px;padding-top:10px;border-top:1px solid var(--border,rgba(148,163,184,.2));}\n#ag-ctx-ring-bd-toggle{width:100%;display:flex;align-items:center;justify-content:space-between;gap:8px;padding:3px 2px;border-radius:6px;border:1px solid transparent;background:transparent;color:var(--foreground,inherit);font-size:12.5px;font-weight:500;cursor:pointer;text-align:left;transition:opacity 120ms ease,background-color 120ms ease;}\n#ag-ctx-ring-bd-toggle:hover{background:color-mix(in srgb,var(--foreground,#888) 5%,transparent);}\n#ag-ctx-ring-bd-meta{font-size:11.5px;font-weight:400;color:var(--muted-foreground,#8b949e);font-variant-numeric:tabular-nums;margin-left:auto;}\n#ag-ctx-ring-bd-body{margin-top:8px;display:flex;flex-direction:column;gap:8px;max-height:260px;overflow-y:auto;overscroll-behavior:contain;padding-right:2px;}\n#ag-ctx-ring-bd-body[hidden]{display:none !important;}\n.ag-cr-card{padding:8px 10px;border-radius:8px;border:1px solid var(--border,rgba(148,163,184,.18));background:color-mix(in srgb,var(--foreground,#888) 3%,transparent);}\n.ag-cr-card-hd{display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:12px;font-weight:500;margin-bottom:4px;}\n.ag-cr-row{display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:11.5px;line-height:1.5;padding:1.5px 0;}\n.ag-cr-mono{font-variant-numeric:tabular-nums;}\n.ag-cr-trunc{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}\n.ag-cr-muted{font-size:11.5px;color:var(--muted-foreground,#8b949e);}\n`;\n\n  let styleEl = document.getElementById(STYLE_ID);\n  if (!styleEl) {\n    styleEl = document.createElement('style');\n    styleEl.id = STYLE_ID;\n    (document.head || document.documentElement).appendChild(styleEl);\n  }\n  styleEl.textContent = CSS;\n  cleanups.push(() => { try { document.getElementById(STYLE_ID)?.remove?.(); } catch (_) {} });\n\n  const isEn = () => document.documentElement.getAttribute('data-ag-lang') === 'en';\n  const getTheme = () => document.documentElement.getAttribute('data-ag-theme-mode') === 'light' ? 'light' : 'dark';\n  const getPrefs = () => (typeof window.__ag_v10_get_addon_prefs === 'function' ? window.__ag_v10_get_addon_prefs() : { mascot: 'crab', nekoAssistant: true, contextObserver: true, contextRingEnhance: true, effortSlider: true, inlineDiff: true, omniViewer: true, splashEnabled: true, splashSound: true, cosmosMotion: 'balanced', cosmosCodeRain: true });\n  const setPrefs = (p) => { if (typeof window.__ag_v10_set_addon_prefs === 'function') window.__ag_v10_set_addon_prefs(p); };\n\n  const agIsVisibleEl = (el) => {\n    if (!el || typeof el.getBoundingClientRect !== 'function') return false;\n    try {\n      const r = el.getBoundingClientRect();\n      return r.width > 0 && r.height > 0;\n    } catch (_) {\n      return false;\n    }\n  };\n  const agDetectActiveConvId = (includeComposerFallback = true) => {\n    try {\n      const lp = (window.location && window.location.pathname) || '';\n      const lh = (window.location && window.location.hash) || '';\n      const um = (`${lp} ${lh}`).match(/\\/c\\/([0-9a-f-]{8,})/i);\n      const urlId = um ? um[1].toLowerCase() : '';\n      const views = Array.from(document.querySelectorAll('[data-testid=\"conversation-view\"]')).filter(agIsVisibleEl);\n      const av = views.length > 0\n        ? ((urlId && views.find((v) => String(v.getAttribute('data-cascade-id') || '').trim().toLowerCase() === urlId)) || views[views.length - 1])\n        : null;\n      if (av) {\n        const attr = String(av.getAttribute('data-cascade-id') || '').trim();\n        if (/^[0-9a-f-]{8,}$/i.test(attr)) return attr.toLowerCase();\n      }\n      if (includeComposerFallback) {\n        const ibs = Array.from(document.querySelectorAll('[data-testid=\"agent-input-box\"], [id=\"antigravity.agentSidePanelInputBox\"], .surface-composer'));\n        const ib = ibs.find(agIsVisibleEl) || ibs[0] || null;\n        const anc = ib && ib.closest ? ib.closest('[data-cascade-id]') : null;\n        if (anc && agIsVisibleEl(anc)) {\n          const a = String(anc.getAttribute('data-cascade-id') || '').trim();\n          if (/^[0-9a-f-]{8,}$/i.test(a)) return a.toLowerCase();\n        }\n      }\n      return urlId;\n    } catch (_) {\n      return '';\n    }\n  };\n\n\n  // \u2500\u2500 1. Native Inline Diff UI \u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\n  function extractUriFromNodeOrFiber(el) {\n    if (!el) return '';\n    const checkEl = (n) => {\n      if (!n || typeof n.getAttribute !== 'function') return '';\n      for (const attr of ['data-uri', 'data-file-uri', 'data-file-path', 'href']) {\n        const v = String(n.getAttribute(attr) || '').trim();\n        if (v && (v.startsWith('file://') || v.startsWith('/'))) return v;\n      }\n      return '';\n    };\n    const row = el.closest('[data-testid=\"tool-call-row\"], button, [role=\"button\"], li, div') || el;\n    let found = checkEl(el) || checkEl(row);\n    if (found) return found;\n    const link = row.querySelector && row.querySelector('a[href^=\"file:\"], [data-uri^=\"file:\"], [data-file-path]');\n    if (link) {\n      found = checkEl(link);\n      if (found) return found;\n    }\n    try {\n      const scanObj = (obj, depth) => {\n        if (!obj || typeof obj !== 'object' || depth > 3) return '';\n        for (const k of ['uri', 'fileUri', 'absolutePath', 'filePath', 'path', 'targetFile', 'TargetFile']) {\n          const v = obj[k];\n          if (typeof v === 'string' && (v.startsWith('file://') || v.startsWith('/'))) return v;\n        }\n        for (const k of ['file', 'item', 'step', 'diff', 'metadata', 'args', 'payload']) {\n          if (obj[k] && typeof obj[k] === 'object') {\n            const sub = scanObj(obj[k], depth + 1);\n            if (sub) return sub;\n          }\n        }\n        return '';\n      };\n      for (const startNode of [el, row]) {\n        const fk = Object.keys(startNode).find((k) => k.startsWith('__reactFiber'));\n        let cur = fk ? startNode[fk] : null;\n        for (let step = 0; cur && step < 16; step++, cur = cur.return) {\n          const hit = scanObj(cur.memoizedProps, 0);\n          if (hit) return hit;\n        }\n      }\n    } catch (_) {}\n    return '';\n  }\n\n  function renderDiffBox(box, res, uri, onReloadFull) {\n    const en = isEn();\n    box.innerHTML = '';\n    const hd = document.createElement('div');\n    hd.className = 'ag-native-diff-hd';\n    const title = document.createElement('div');\n    title.className = 'ag-native-diff-title';\n    const fn = document.createElement('span');\n    fn.className = 'ag-native-diff-fname';\n    fn.textContent = (res && res.fileName) || uri.split('/').pop() || 'Diff';\n    fn.title = (res && res.absPath) || uri;\n    title.appendChild(fn);\n    if (res && res.ok) {\n      const st = document.createElement('span');\n      st.className = 'ag-native-diff-stat';\n      const a = document.createElement('span'); a.className = 'add'; a.textContent = '+' + (res.additions || 0);\n      const d = document.createElement('span'); d.className = 'del'; d.textContent = '-' + (res.deletions || 0);\n      st.appendChild(a); st.appendChild(d);\n      title.appendChild(st);\n    }\n    const tools = document.createElement('div');\n    tools.className = 'ag-native-diff-tools';\n    const mkBtn = (txt, fnClick) => {\n      const b = document.createElement('button');\n      b.type = 'button'; b.className = 'ag-native-diff-btn'; b.textContent = txt;\n      b.onclick = (e) => { e.preventDefault(); e.stopPropagation(); fnClick(b); };\n      tools.appendChild(b);\n      return b;\n    };\n    if (res && res.ok && res.truncated && typeof onReloadFull === 'function') {\n      mkBtn(en ? 'Expand All' : '\u5c55\u5f00\u5168\u90e8', () => onReloadFull());\n    }\n    if (res && res.ok && res.absPath && getPrefs().omniViewer !== false) {\n      mkBtn(en ? 'Preview' : '\u4fa7\u8fb9\u680f\u9884\u89c8', () => openFileInOmni(res.absPath, res.fileName));\n    }\n    if (res && res.ok && Array.isArray(res.lines)) {\n      mkBtn(en ? 'Copy' : '\u590d\u5236', (btn) => {\n        const plain = res.lines.map((l) => (l.kind === 'add' ? '+' : l.kind === 'del' ? '-' : l.kind === 'ctx' ? ' ' : '') + l.text).join('\\n');\n        try { navigator.clipboard?.writeText(plain); btn.textContent = en ? 'Copied' : '\u5df2\u590d\u5236'; setTimeout(() => { btn.textContent = en ? 'Copy' : '\u590d\u5236'; }, 1200); } catch (_) {}\n      });\n    }\n    mkBtn('\u2715', () => box.remove());\n    hd.appendChild(title); hd.appendChild(tools);\n    box.appendChild(hd);\n\n    const body = document.createElement('div');\n    body.className = 'ag-native-diff-body';\n    if (!res || !res.ok || !Array.isArray(res.lines) || !res.lines.length) {\n      const msg = document.createElement('div');\n      msg.className = 'ag-native-diff-msg';\n      const errMap = en\n        ? { blocked_sensitive: 'Blocked sensitive file', binary: 'Binary file cannot be previewed', not_found: 'File not found on disk' }\n        : { blocked_sensitive: '\u51fa\u4e8e\u5b89\u5168\u7b56\u7565\uff0c\u5df2\u62e6\u622a\u654f\u611f\u6587\u4ef6\u9884\u89c8', binary: '\u4e8c\u8fdb\u5236\u6587\u4ef6\u6682\u4e0d\u652f\u6301\u6587\u672c Diff', not_found: '\u672c\u5730\u6587\u4ef6\u4e0d\u5b58\u5728\u6216\u5df2\u88ab\u79fb\u9664' };\n      msg.textContent = errMap[res && res.error] || (en ? 'No diff content available' : '\u6682\u65e0\u53ef\u5c55\u793a\u7684\u4ee3\u7801\u5dee\u5f02');\n      body.appendChild(msg);\n    } else {\n      const frag = document.createDocumentFragment();\n      for (let i = 0; i < res.lines.length; i++) {\n        const ln = res.lines[i];\n        const row = document.createElement('div');\n        row.className = 'ag-native-diff-row ' + (ln.kind || 'ctx');\n        const oldN = document.createElement('span'); oldN.className = 'ag-native-diff-ln'; oldN.textContent = ln.oldLine != null ? String(ln.oldLine) : '';\n        const newN = document.createElement('span'); newN.className = 'ag-native-diff-ln'; newN.textContent = ln.newLine != null ? String(ln.newLine) : '';\n        const sig = document.createElement('span'); sig.className = 'ag-native-diff-sig'; sig.textContent = ln.kind === 'add' ? '+' : ln.kind === 'del' ? '-' : ln.kind === 'hunk' ? '@' : ' ';\n        const txt = document.createElement('span'); txt.className = 'ag-native-diff-txt'; txt.textContent = ln.text || '';\n        row.appendChild(oldN); row.appendChild(newN); row.appendChild(sig); row.appendChild(txt);\n        frag.appendChild(row);\n      }\n      body.appendChild(frag);\n    }\n    box.appendChild(body);\n  }\n\n  function onDiffClick(ev) {\n    if (getPrefs().inlineDiff === false) return;\n    const t = ev.target && ev.target.nodeType === 1 ? ev.target : ev.target?.parentElement;\n    if (!t || typeof t.closest !== 'function' || t.closest('.ag-native-diff-box')) return;\n    const badge = t.closest('[data-testid=\"diff-line-count\"]');\n    if (!badge || badge.closest('[data-testid=\"changed-files-card\"]')) return;\n    const uri = extractUriFromNodeOrFiber(badge);\n    if (!uri) return;\n    ev.preventDefault();\n    ev.stopPropagation();\n    const hostRow = badge.closest('[data-testid=\"tool-call-row\"], button, [role=\"button\"]') || badge.parentElement;\n    if (!hostRow || !hostRow.parentNode) return;\n    const existing = hostRow.nextElementSibling;\n    if (existing && existing.classList && existing.classList.contains('ag-native-diff-box')) {\n      existing.remove();\n      return;\n    }\n    const box = document.createElement('div');\n    box.className = 'ag-native-diff-box';\n    box.setAttribute('data-ag-no-i18n', '1');\n    box.setAttribute('data-ag-no-ctx', '1');\n    box.innerHTML = `<div class=\"ag-native-diff-msg\">${isEn() ? 'Loading diff\u2026' : '\u6b63\u5728\u52a0\u8f7d\u4ee3\u7801\u5dee\u5f02\u2026'}</div>`;\n    hostRow.parentNode.insertBefore(box, hostRow.nextSibling);\n    const loadDiff = (expand) => {\n      window.__ag_v10_invoke_native('v10:inline-diff:read', JSON.stringify({ uri, expand: Boolean(expand) }), 7000).then((res) => {\n        if (box.isConnected) renderDiffBox(box, res, uri, expand ? null : () => loadDiff(true));\n      });\n    };\n    loadDiff(false);\n  }\n  document.addEventListener('click', onDiffClick, true);\n  cleanups.push(() => {\n    document.removeEventListener('click', onDiffClick, true);\n    document.querySelectorAll('.ag-native-diff-box').forEach((n) => n.remove());\n  });\n  window.__agNativeInlineDiff = { extractUriFromNodeOrFiber };\n\n  // \u2500\u2500 2. Native Omni Side-Pane Router + Drawer Fallback \u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\n  function tryOpenHostBrowserPane(url, title) {\n    try {\n      const queue = [];\n      for (const rootNode of [document.getElementById('root'), document.body].filter(Boolean)) {\n        for (const k of Object.keys(rootNode)) {\n          if ((k.startsWith('__reactContainer') || k.startsWith('__reactFiber')) && rootNode[k]) queue.push(rootNode[k]);\n        }\n      }\n      let browserCtx = null;\n      let reduxStore = null;\n      const seen = new Set();\n      let steps = 0;\n      while (queue.length && steps++ < 1800 && (!browserCtx || !reduxStore)) {\n        const n = queue.shift();\n        if (!n || seen.has(n)) continue;\n        seen.add(n);\n        const mp = n.memoizedProps;\n        if (mp && typeof mp === 'object') {\n          if (!reduxStore && typeof mp.store?.getState === 'function' && typeof mp.store?.dispatch === 'function') reduxStore = mp.store;\n          const ctxVal = typeof mp.openUrlInBrowserPane === 'function' ? mp : (typeof mp.value?.openUrlInBrowserPane === 'function' ? mp.value : null);\n          if (!browserCtx && ctxVal && ctxVal.isBrowserPaneAvailable !== false) browserCtx = ctxVal;\n        }\n        if (n.child) queue.push(n.child);\n        if (n.sibling) queue.push(n.sibling);\n      }\n      if (browserCtx && typeof browserCtx.openUrlInBrowserPane === 'function') {\n        browserCtx.openUrlInBrowserPane(url);\n        return true;\n      }\n      if (reduxStore) {\n        const st = reduxStore.getState() || {};\n        const hasV2 = Boolean(st.sidePanelV2);\n        const treeId = st.sidePanelV2?.activeScope || st.sidePanel?.activeTreeId || null;\n        if (treeId) {\n          const tabId = 'omni_' + Date.now().toString(36);\n          const serializedInputs = JSON.stringify({ tabId, initialUrl: url, entryUrl: url, pageTitle: title || url });\n          reduxStore.dispatch({ type: 'sidePanel/setSidePanelOpen', payload: { treeId, isOpen: true } });\n          reduxStore.dispatch({\n            type: hasV2 ? 'sidePanelV2/setContent' : 'sidePanel/setContent',\n            payload: hasV2\n              ? { panelScope: treeId, treeId, tabId, content: { type: 'customView', customView: { customPaneKey: 'browser', serializedInputs } } }\n              : { treeId, tabId, content: { type: 'customView', customView: { customPaneKey: 'browser', serializedInputs } } }\n          });\n          return true;\n        }\n      }\n    } catch (_) {}\n    return false;\n  }\n\n  function openFallbackDrawer(url, title, filePath) {\n    document.getElementById(DRAWER_ID)?.remove?.();\n    const en = isEn();\n    const drawer = document.createElement('div');\n    drawer.id = DRAWER_ID;\n    drawer.className = 'ag-omni-drawer';\n    drawer.setAttribute('data-ag-no-i18n', '1');\n    drawer.setAttribute('data-ag-no-ctx', '1');\n    const hd = document.createElement('div');\n    hd.className = 'ag-omni-drawer-hd';\n    const tEl = document.createElement('span');\n    tEl.className = 'ag-omni-drawer-title';\n    tEl.textContent = title || url;\n    tEl.title = filePath || url;\n    const tools = document.createElement('div');\n    tools.className = 'ag-native-diff-tools';\n    if (filePath) {\n      const rev = document.createElement('button');\n      rev.type = 'button'; rev.className = 'ag-native-diff-btn'; rev.textContent = en ? 'Finder' : 'Finder \u663e\u793a';\n      rev.onclick = () => void window.__ag_v10_invoke_native('v10:omni:rpc', JSON.stringify({ action: 'revealInFolder', path: filePath }));\n      tools.appendChild(rev);\n    }\n    const ext = document.createElement('button');\n    ext.type = 'button'; ext.className = 'ag-native-diff-btn'; ext.textContent = en ? 'Open External' : '\u5916\u90e8\u6253\u5f00';\n    ext.onclick = () => void window.__ag_v10_invoke_native('v10:omni:rpc', JSON.stringify({ action: 'openExternal', target: filePath || url }));\n    tools.appendChild(ext);\n    const cls = document.createElement('button');\n    cls.type = 'button'; cls.className = 'ag-native-diff-btn'; cls.textContent = '\u2715';\n    cls.onclick = () => drawer.remove();\n    tools.appendChild(cls);\n    hd.appendChild(tEl); hd.appendChild(tools);\n    const ifr = document.createElement('iframe');\n    ifr.className = 'ag-omni-drawer-frame';\n    ifr.src = url;\n    drawer.appendChild(hd); drawer.appendChild(ifr);\n    document.body.appendChild(drawer);\n  }\n\n  function openSidePreview(url, title, filePath) {\n    if (!url) return;\n    if (!tryOpenHostBrowserPane(url, title)) {\n      openFallbackDrawer(url, title, filePath);\n    }\n  }\n\n  function openFileInOmni(fsPath, title) {\n    if (!fsPath || getPrefs().omniViewer === false) return;\n    window.__ag_v10_invoke_native('v10:omni:rpc', JSON.stringify({ action: 'inspectPath', path: fsPath, theme: getTheme(), lang: isEn() ? 'en' : 'zh-CN' }), 7000)\n      .then((res) => {\n        if (res && res.ok && res.viewerUrl) openSidePreview(res.viewerUrl, title || res.fileName, res.absPath);\n      });\n  }\n\n  const onSidePreviewEvent = (ev) => {\n    try {\n      const p = typeof ev.detail === 'string' ? JSON.parse(ev.detail) : ev.detail;\n      if (p && p.url) openSidePreview(p.url, p.title || '', p.filePath || '');\n    } catch (_) {}\n  };\n  const onInsertMentionEvent = (ev) => {\n    const raw = String(ev && ev.detail || '').trim();\n    if (!raw) return;\n    const ed = document.querySelector('[data-testid=\"agent-input-box\"] [data-lexical-editor=\"true\"], [id=\"antigravity.agentSidePanelInputBox\"] [data-lexical-editor=\"true\"], [contenteditable=\"true\"]');\n    if (!ed) return;\n    try {\n      ed.focus();\n      document.execCommand('insertText', false, '@' + raw + ' ');\n    } catch (_) {}\n  };\n  const onAltClickFile = (ev) => {\n    if (!ev.altKey || getPrefs().omniViewer === false) return;\n    const t = ev.target && ev.target.nodeType === 1 ? ev.target : ev.target?.parentElement;\n    if (!t || typeof t.closest !== 'function') return;\n    const pill = t.closest('a.inline-pill[href^=\"file:\"], [data-uri^=\"file:\"], [data-file-path]');\n    if (!pill) return;\n    const uri = pill.getAttribute('href') || pill.getAttribute('data-uri') || pill.getAttribute('data-file-path') || '';\n    if (!uri) return;\n    ev.preventDefault();\n    ev.stopPropagation();\n    openFileInOmni(uri, (pill.textContent || '').trim());\n  };\n  document.addEventListener('__ag_v10_open_side_preview', onSidePreviewEvent);\n  document.addEventListener('__ag_v10_insert_mention', onInsertMentionEvent);\n  document.addEventListener('click', onAltClickFile, true);\n  cleanups.push(() => {\n    document.removeEventListener('__ag_v10_open_side_preview', onSidePreviewEvent);\n    document.removeEventListener('__ag_v10_insert_mention', onInsertMentionEvent);\n    document.removeEventListener('click', onAltClickFile, true);\n    document.getElementById(DRAWER_ID)?.remove?.();\n  });\n  window.__agNativeOmni = { openSidePreview, openFileInOmni };\n\n  // \u2500\u2500 3. Native Mascot Customizer Modal \u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\n  function parseRoster(spec) {\n    const s = String(spec || 'crab').trim();\n    if (s === 'off') return { c: 0, k: 0, d: 0, w: 0, minis: false };\n    if (s === 'crab' || s === 'dual') return { c: 1, k: 1, d: 0, w: 0, minis: false };\n    if (s === 'minis') return { c: 1, k: 1, d: 0, w: 0, minis: true };\n    if (s === 'quad') return { c: 1, k: 1, d: 1, w: 1, minis: false };\n    if (s === 'quad-minis') return { c: 1, k: 1, d: 1, w: 1, minis: true };\n    return {\n      c: /c[1-4]/.test(s) ? 1 : 0,\n      k: /k[1-4]/.test(s) ? 1 : 0,\n      d: /d[1-4]/.test(s) ? 1 : 0,\n      w: /w[1-4]/.test(s) ? 1 : 0,\n      minis: /\\+m$/.test(s),\n    };\n  }\n  function encodeRoster(r) {\n    const c = r.c ? 1 : 0, k = r.k ? 1 : 0, d = r.d ? 1 : 0, w = r.w ? 1 : 0, m = Boolean(r.minis);\n    const total = c + k + d + w;\n    if (total === 0 && !m) return 'off';\n    if (c && k && !d && !w) return m ? 'minis' : 'crab';\n    if (c && k && d && w) return m ? 'quad-minis' : 'quad';\n    const parts = [];\n    if (c) parts.push('c1');\n    if (k) parts.push('k1');\n    if (d) parts.push('d1');\n    if (w) parts.push('w1');\n    return 'r:' + parts.join(',') + (m ? '+m' : '');\n  }\n  function closeMascotModal() { document.getElementById(MODAL_ID)?.remove?.(); }\n  function openMascotModal() {\n    closeMascotModal();\n    const en = isEn();\n    const backdrop = document.createElement('div');\n    backdrop.id = MODAL_ID;\n    backdrop.className = 'ag-mascot-modal-backdrop';\n    backdrop.setAttribute('data-ag-no-i18n', '1');\n    backdrop.setAttribute('data-ag-no-ctx', '1');\n\n    const modal = document.createElement('div');\n    modal.className = 'ag-mascot-modal';\n    modal.setAttribute('role', 'dialog');\n\n    const hd = document.createElement('div');\n    hd.className = 'ag-mascot-modal-hd';\n    const title = document.createElement('span');\n    title.className = 'ag-mascot-modal-title';\n    title.textContent = en ? 'Desktop Pets Customizer' : '\u684c\u9762\u5ba0\u7269\u81ea\u5b9a\u4e49\uff08\u81ea\u7531\u70b9\u9009\u6570\u91cf\u4e0e\u4f19\u4f34\uff09';\n    const closeBtn = document.createElement('button');\n    closeBtn.type = 'button'; closeBtn.className = 'ag-mascot-modal-close'; closeBtn.textContent = '\u2715';\n    closeBtn.onclick = closeMascotModal;\n    hd.appendChild(title); hd.appendChild(closeBtn);\n    modal.appendChild(hd);\n\n    const presetsEl = document.createElement('div');\n    presetsEl.className = 'ag-mascot-presets';\n    const presets = [\n      { spec: 'r:k1', zh: '\u4ec5\u5c0f\u732b (1\u53ea)', en: 'Cat Only (1)' },\n      { spec: 'crab', zh: '\u7ecf\u5178\u53cc\u5ba0 (2\u53ea)', en: 'Dual (2)' },\n      { spec: 'quad', zh: '\u56db\u5ba0\u5168\u5458 (4\u53ea)', en: 'Quad (4)' },\n      { spec: 'quad-minis', zh: '\u56db\u5ba0 + \u8ff7\u4f60\u87f9', en: 'All + Minis' },\n      { spec: 'off', zh: '\u5168\u90e8\u5173\u95ed', en: 'Off' },\n    ];\n    const presetBtns = [];\n    for (const p of presets) {\n      const b = document.createElement('button');\n      b.type = 'button'; b.className = 'ag-mascot-chip'; b.textContent = en ? p.en : p.zh;\n      b.onclick = () => { setPrefs({ mascot: p.spec }); renderModal(); };\n      presetsEl.appendChild(b);\n      presetBtns.push({ btn: b, spec: p.spec });\n    }\n    modal.appendChild(presetsEl);\n\n    const listEl = document.createElement('div');\n    listEl.className = 'ag-mascot-list';\n    const species = [\n      { key: 'k', icon: '\ud83d\udc31', zh: '\u5c0f\u732b (Gemini Cat)', en: 'Gemini Cat', subZh: '\u9ed8\u8ba4\u6e29\u67d4\u4f19\u4f34\uff0c\u968f Gemini \u8054\u52a8', subEn: 'Gemini companion' },\n      { key: 'c', icon: '\ud83e\udd80', zh: 'Clawd (Claude \u6a59\u87f9)', en: 'Claude Clawd', subZh: '\u7ecf\u5178\u50cf\u7d20\u8783\u87f9\uff0c\u968f Claude \u8054\u52a8', subEn: 'Claude mascot' },\n      { key: 'd', icon: '\ud83e\udd16', zh: 'Codex (OpenAI \u4f19\u4f34)', en: 'Codex Bot', subZh: '\u968f GPT / Codex \u6a21\u578b\u8054\u52a8', subEn: 'OpenAI / Codex companion' },\n      { key: 'w', icon: '\ud83d\udc33', zh: 'Deepy (DeepSeek \u9cb8\u9c7c)', en: 'Deepy Whale', subZh: '\u55b7\u6c34\u50cf\u7d20\u5c0f\u9cb8\u9c7c', subEn: 'Pixel whale' },\n      { key: 'minis', icon: '\ud83d\udc3e', zh: '\u8ff7\u4f60\u5c0f\u87f9\u7fa4 (3 \u53ea)', en: 'Mini Crabs (3)', subZh: '\u8f93\u5165\u6846\u5de6\u4e0b\u89d2\u5de1\u903b\u5c0f\u87f9\u5806', subEn: '3 small roaming crabs' },\n    ];\n    const cbs = {};\n    for (const sp of species) {\n      const row = document.createElement('label');\n      row.className = 'ag-mascot-item';\n      const left = document.createElement('div');\n      left.className = 'ag-mascot-item-left';\n      const ic = document.createElement('span'); ic.className = 'ag-mascot-item-icon'; ic.textContent = sp.icon;\n      const info = document.createElement('div');\n      const nm = document.createElement('div'); nm.className = 'ag-mascot-item-name'; nm.textContent = en ? sp.en : sp.zh;\n      const sb = document.createElement('div'); sb.className = 'ag-mascot-item-sub'; sb.textContent = en ? sp.subEn : sp.subZh;\n      info.appendChild(nm); info.appendChild(sb);\n      left.appendChild(ic); left.appendChild(info);\n      const cb = document.createElement('input');\n      cb.type = 'checkbox';\n      cb.onchange = () => {\n        const cur = parseRoster(getPrefs().mascot);\n        cur[sp.key] = sp.key === 'minis' ? cb.checked : (cb.checked ? 1 : 0);\n        setPrefs({ mascot: encodeRoster(cur) });\n        renderModal();\n      };\n      row.appendChild(left); row.appendChild(cb);\n      listEl.appendChild(row);\n      cbs[sp.key] = cb;\n    }\n    modal.appendChild(listEl);\n\n    const dragBar = document.createElement('div');\n    dragBar.className = 'ag-mascot-presets';\n    dragBar.style.alignItems = 'center';\n    const dragTitle = document.createElement('span');\n    dragTitle.style.fontSize = '11.5px';\n    dragTitle.style.opacity = '0.8';\n    dragTitle.textContent = en ? 'Drag Area:' : '\u62d6\u52a8\u8303\u56f4\uff1a';\n    dragBar.appendChild(dragTitle);\n    const dragBtns = [];\n    for (const dOpt of [\n      { val: 'default', zh: '\u9ed8\u8ba4\u533a\u57df', en: 'Default' },\n      { val: 'window', zh: '\u5168\u5c4f\u53ef\u62d6 (\u677e\u624b\u5f39\u56de)', en: 'Full Screen (Spring Back)' }\n    ]) {\n      const db = document.createElement('button');\n      db.type = 'button'; db.className = 'ag-mascot-chip'; db.textContent = en ? dOpt.en : dOpt.zh;\n      db.onclick = () => { setPrefs({ mascotDrag: dOpt.val }); renderModal(); };\n      dragBar.appendChild(db);\n      dragBtns.push({ btn: db, val: dOpt.val });\n    }\n    modal.appendChild(dragBar);\n\n    const footer = document.createElement('div');\n    footer.className = 'ag-mascot-footer';\n    const sumEl = document.createElement('span');\n    const tipEl = document.createElement('span');\n    tipEl.textContent = en ? 'Tip: \u2325 Option+Right-Click pet to open' : '\u63d0\u793a\uff1a\u2325 Option+\u53f3\u952e\u5ba0\u7269\u4e5f\u53ef\u5feb\u901f\u6253\u5f00';\n    footer.appendChild(sumEl); footer.appendChild(tipEl);\n    modal.appendChild(footer);\n\n    function renderModal() {\n      const pAll = getPrefs();\n      const curSpec = pAll.mascot || 'crab';\n      const curDrag = pAll.mascotDrag === 'window' ? 'window' : 'default';\n      const r = parseRoster(curSpec);\n      for (const sp of species) cbs[sp.key].checked = sp.key === 'minis' ? Boolean(r.minis) : r[sp.key] > 0;\n      for (const pb of presetBtns) pb.btn.setAttribute('data-active', curSpec === pb.spec ? 'true' : 'false');\n      for (const db of dragBtns) db.btn.setAttribute('data-active', curDrag === db.val ? 'true' : 'false');\n      const cnt = r.c + r.k + r.d + r.w;\n      sumEl.textContent = cnt === 0 && !r.minis\n        ? (en ? 'Hidden' : '\u5df2\u5173\u95ed')\n        : (en ? `${cnt} Pet${cnt > 1 ? 's' : ''}${r.minis ? ' + 3 Minis' : ''}` : `\u5df2\u9009 ${cnt} \u53ea\u4e3b\u5ba0${r.minis ? ' + 3 \u53ea\u8ff7\u4f60\u87f9' : ''}`);\n    }\n\n    backdrop.onclick = (ev) => { if (ev.target === backdrop) closeMascotModal(); };\n    backdrop.appendChild(modal);\n    document.body.appendChild(backdrop);\n    renderModal();\n  }\n  const onOpenMascotModal = () => openMascotModal();\n  document.addEventListener('__ag_v10_open_mascot_modal', onOpenMascotModal);\n  cleanups.push(() => {\n    document.removeEventListener('__ag_v10_open_mascot_modal', onOpenMascotModal);\n    closeMascotModal();\n  });\n  window.__agOpenMascotModal = openMascotModal;\n\n  // \u2500\u2500 4. Native Patch Update Window \u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\n  const UPDATE_MODAL_ID = 'ag-patch-update-modal';\n  function getPatchUpdPrefs() {\n    return typeof window.__ag_v10_get_patch_update_prefs === 'function'\n      ? window.__ag_v10_get_patch_update_prefs()\n      : { autoCheck: true, ignoredVersion: '' };\n  }\n  function setPatchUpdPrefs(p) {\n    if (typeof window.__ag_v10_set_patch_update_prefs === 'function') {\n      window.__ag_v10_set_patch_update_prefs(p);\n    }\n  }\n  function invokePatchUpd(ch, payload, timeoutMs) {\n    return typeof window.__ag_v10_invoke_native === 'function'\n      ? window.__ag_v10_invoke_native(ch, payload, timeoutMs || 15000)\n      : Promise.resolve({ ok: false, error: 'bridge-unavailable' });\n  }\n  function closePatchUpdateModal() { document.getElementById(UPDATE_MODAL_ID)?.remove?.(); }\n  function cleanReleaseNotesText(rawNotes) {\n    const s = String(rawNotes || '').trim();\n    if (!s) return '';\n    return s\n      .replace(/\\r\\n/g, '\\n')\n      .replace(/```[\\s\\S]*?```/g, (m) => m.replace(/```\\w*\\n?/g, '').trim())\n      .replace(/^#{1,6}\\s*/gm, '')\n      .replace(/\\*\\*([^*]+)\\*\\*/g, '$1')\n      .replace(/`([^`]+)`/g, '$1')\n      .slice(0, 2200);\n  }\n  function formatPubDate(raw) {\n    if (!raw) return '';\n    try {\n      const d = new Date(raw);\n      return Number.isNaN(d.getTime()) ? '' : d.toISOString().slice(0, 10);\n    } catch { return ''; }\n  }\n\n  let activeUpdateModalControls = null;\n  function openPatchUpdateModal(initialInfo, opts = {}) {\n    closePatchUpdateModal();\n    const en = isEn();\n    const backdrop = document.createElement('div');\n    backdrop.id = UPDATE_MODAL_ID;\n    backdrop.className = 'ag-mascot-modal-backdrop';\n    backdrop.setAttribute('data-ag-no-i18n', '1');\n    backdrop.setAttribute('data-ag-no-ctx', '1');\n\n    const modal = document.createElement('div');\n    modal.className = 'ag-mascot-modal ag-update-modal';\n    modal.setAttribute('role', 'dialog');\n\n    const hd = document.createElement('div');\n    hd.className = 'ag-mascot-modal-hd';\n    const title = document.createElement('span');\n    title.className = 'ag-mascot-modal-title';\n    title.textContent = en ? 'Antigravity Patch Update' : 'Antigravity \u6c49\u5316\u589e\u5f3a\u8865\u4e01\u66f4\u65b0';\n    const closeBtn = document.createElement('button');\n    closeBtn.type = 'button'; closeBtn.className = 'ag-mascot-modal-close'; closeBtn.textContent = '\u2715';\n    hd.appendChild(title); hd.appendChild(closeBtn);\n    modal.appendChild(hd);\n\n    const verRow = document.createElement('div');\n    verRow.className = 'ag-update-ver-row';\n    const verLeft = document.createElement('span');\n    const verPill = document.createElement('span');\n    verPill.className = 'ag-update-pill';\n    verRow.appendChild(verLeft); verRow.appendChild(verPill);\n    modal.appendChild(verRow);\n\n    const notesEl = document.createElement('div');\n    notesEl.className = 'ag-update-notes';\n    modal.appendChild(notesEl);\n\n    const progWrap = document.createElement('div');\n    progWrap.className = 'ag-update-prog-wrap';\n    progWrap.style.display = 'none';\n    const progBar = document.createElement('div');\n    progBar.className = 'ag-update-prog-bar';\n    const progFill = document.createElement('div');\n    progFill.className = 'ag-update-prog-fill';\n    progBar.appendChild(progFill);\n    const progText = document.createElement('div');\n    progText.className = 'ag-update-prog-text';\n    progWrap.appendChild(progBar); progWrap.appendChild(progText);\n    modal.appendChild(progWrap);\n\n    const errEl = document.createElement('div');\n    errEl.className = 'ag-update-err';\n    errEl.style.display = 'none';\n    modal.appendChild(errEl);\n\n    const actionsEl = document.createElement('div');\n    actionsEl.className = 'ag-update-actions';\n    const leftActs = document.createElement('div');\n    leftActs.className = 'ag-update-actions-group';\n    const rightActs = document.createElement('div');\n    rightActs.className = 'ag-update-actions-group';\n\n    const skipBtn = document.createElement('button');\n    skipBtn.type = 'button'; skipBtn.className = 'ag-update-btn';\n    skipBtn.textContent = en ? 'Skip Version' : '\u5ffd\u7565\u6b64\u7248\u672c';\n    const ghBtn = document.createElement('button');\n    ghBtn.type = 'button'; ghBtn.className = 'ag-update-btn';\n    ghBtn.textContent = en ? 'GitHub Release' : '\u67e5\u770b GitHub';\n    leftActs.appendChild(skipBtn); leftActs.appendChild(ghBtn);\n\n    const laterBtn = document.createElement('button');\n    laterBtn.type = 'button'; laterBtn.className = 'ag-update-btn';\n    laterBtn.textContent = en ? 'Close' : '\u7a0d\u540e\u63d0\u9192';\n    const mainBtn = document.createElement('button');\n    mainBtn.type = 'button'; mainBtn.className = 'ag-update-btn ag-update-btn-primary';\n    rightActs.appendChild(laterBtn); rightActs.appendChild(mainBtn);\n    actionsEl.appendChild(leftActs); actionsEl.appendChild(rightActs);\n    modal.appendChild(actionsEl);\n\n    backdrop.appendChild(modal);\n    document.body.appendChild(backdrop);\n\n    let state = {\n      phase: initialInfo ? 'loaded' : 'checking',\n      info: initialInfo || null,\n      pct: 0,\n      error: ''\n    };\n\n    const canDismiss = () => state.phase !== 'downloading' && state.phase !== 'extracting' && state.phase !== 'verifying';\n    const doClose = () => {\n      if (!canDismiss()) return;\n      activeUpdateModalControls = null;\n      closePatchUpdateModal();\n    };\n    closeBtn.onclick = doClose;\n    laterBtn.onclick = doClose;\n    backdrop.onclick = (ev) => { if (ev.target === backdrop) doClose(); };\n\n    ghBtn.onclick = () => {\n      const targetUrl = state.info?.releasePageUrl || 'https://github.com/ChipsWang1226/antigravity-zh-enhanced/releases';\n      void invokePatchUpd('v10:patch-update:open-url', { url: targetUrl }, 5000);\n    };\n\n    skipBtn.onclick = () => {\n      const verToSkip = String(state.info?.latestVersion || state.info?.latestTag || '').trim();\n      if (verToSkip) setPatchUpdPrefs({ ignoredVersion: verToSkip });\n      doClose();\n    };\n\n    function render() {\n      const info = state.info;\n      const busy = !canDismiss();\n      closeBtn.disabled = busy;\n      laterBtn.disabled = busy;\n      laterBtn.textContent = state.phase === 'ready'\n        ? (en ? 'Later' : '\u7a0d\u540e\u624b\u52a8\u91cd\u542f')\n        : (info && !info.hasUpdate ? (en ? 'Close' : '\u5173\u95ed') : (en ? 'Later' : '\u7a0d\u540e\u63d0\u9192'));\n\n      if (state.error) {\n        errEl.style.display = 'block';\n        errEl.textContent = state.error;\n      } else {\n        errEl.style.display = 'none';\n      }\n\n      if (state.phase === 'checking') {\n        verLeft.textContent = en ? 'Checking GitHub Releases\u2026' : '\u6b63\u5728\u68c0\u67e5 GitHub \u6700\u65b0\u7248\u672c\u2026';\n        verPill.textContent = 'v1.7.1';\n        notesEl.textContent = en ? 'Fetching latest release notes\u2026' : '\u6b63\u5728\u83b7\u53d6\u7248\u672c\u4fe1\u606f\u4e0e\u66f4\u65b0\u8bf4\u660e\uff0c\u8bf7\u7a0d\u5019\u2026';\n        progWrap.style.display = 'none';\n        skipBtn.style.display = 'none';\n        mainBtn.disabled = true;\n        mainBtn.textContent = en ? 'Checking\u2026' : '\u68c0\u67e5\u4e2d\u2026';\n        return;\n      }\n\n      if (!info || !info.ok) {\n        verLeft.textContent = en ? 'Could not reach GitHub Releases' : '\u68c0\u67e5\u66f4\u65b0\u5931\u8d25\uff08\u7f51\u7edc\u6216\u8bbf\u95ee\u53d7\u9650\uff09';\n        verPill.textContent = 'v1.7.1';\n        notesEl.textContent = en\n          ? 'Please check your internet connection or open the GitHub Releases page directly.'\n          : '\u65e0\u6cd5\u8fde\u63a5\u5230 GitHub \u68c0\u67e5\u66f4\u65b0\uff0c\u8bf7\u68c0\u67e5\u7f51\u7edc\u6216\u70b9\u51fb\u5de6\u4fa7\u300c\u67e5\u770b GitHub\u300d\u624b\u52a8\u67e5\u770b\u6700\u65b0\u7248\u3002';\n        progWrap.style.display = 'none';\n        skipBtn.style.display = 'none';\n        mainBtn.disabled = false;\n        mainBtn.textContent = en ? 'Retry' : '\u91cd\u65b0\u68c0\u67e5';\n        return;\n      }\n\n      const curDisp = info.currentDisplay || 'v1.7.1';\n      const newDisp = info.latestDisplay || '';\n      const pubDate = formatPubDate(info.publishedAt);\n      if (info.hasUpdate) {\n        verLeft.textContent = (en ? 'New version available' : '\u53d1\u73b0\u65b0\u7248\u672c') + (pubDate ? ` (${pubDate})` : '');\n        verPill.textContent = `${curDisp} \u2192 ${newDisp}`;\n        notesEl.textContent = cleanReleaseNotesText(info.notes) || (en ? 'Visit GitHub Release for details.' : '\u8bf7\u70b9\u51fb\u300c\u67e5\u770b GitHub\u300d\u6d4f\u89c8\u5b8c\u6574\u66f4\u65b0\u65e5\u5fd7\u3002');\n        skipBtn.style.display = state.phase === 'loaded' ? '' : 'none';\n      } else {\n        verLeft.textContent = en ? 'You are up to date' : '\u5f53\u524d\u5df2\u662f\u6700\u65b0\u7248\u672c';\n        verPill.textContent = curDisp;\n        notesEl.textContent = (newDisp ? (en ? `Latest release on GitHub: ${newDisp}\\n\\n` : `GitHub \u6700\u65b0\u53d1\u5e03\u7248\u672c\uff1a${newDisp}\\n\\n`) : '') + (cleanReleaseNotesText(info.notes) || '');\n        skipBtn.style.display = 'none';\n      }\n\n      if (state.phase === 'downloading' || state.phase === 'extracting' || state.phase === 'verifying' || state.phase === 'ready' || state.phase === 'restarting') {\n        progWrap.style.display = 'block';\n        progFill.style.width = `${Math.max(8, Math.min(100, Number(state.pct) || 15))}%`;\n        const phaseLabels = {\n          downloading: en ? 'Downloading release archive from GitHub\u2026' : '\u6b63\u5728\u4ece GitHub \u4e0b\u8f7d\u66f4\u65b0\u538b\u7f29\u5305\u2026',\n          extracting: en ? 'Extracting archive & checking files\u2026' : '\u6b63\u5728\u89e3\u538b\u66f4\u65b0\u5305\u5e76\u68c0\u67e5\u6587\u4ef6\u7ed3\u6784\u2026',\n          verifying: en ? 'Verifying Python patcher integrity\u2026' : '\u6b63\u5728\u6821\u9a8c\u66f4\u65b0\u811a\u672c\u5b8c\u6574\u6027\u2026',\n          ready: en ? 'Ready! Click Restart & Install to apply the new patch and reopen Antigravity.' : '\u66f4\u65b0\u5305\u5df2\u5c31\u7eea\uff01\u70b9\u51fb\u300c\u7acb\u5373\u91cd\u542f\u5e76\u5b8c\u6210\u66f4\u65b0\u300d\u5c06\u81ea\u52a8\u5b89\u88c5\u5e76\u91cd\u65b0\u6253\u5f00\u5ba2\u6237\u7aef\u3002',\n          restarting: en ? 'Closing Antigravity and applying patch\u2026' : '\u6b63\u5728\u9000\u51fa\u5e76\u81ea\u52a8\u5e94\u7528\u65b0\u7248\u672c\u8865\u4e01\u2026'\n        };\n        progText.textContent = phaseLabels[state.phase] || '';\n      } else {\n        progWrap.style.display = 'none';\n      }\n\n      if (state.phase === 'ready') {\n        mainBtn.disabled = false;\n        mainBtn.textContent = en ? 'Restart & Install Now' : '\u7acb\u5373\u91cd\u542f\u5e76\u5b8c\u6210\u66f4\u65b0';\n      } else if (state.phase === 'restarting') {\n        mainBtn.disabled = true;\n        mainBtn.textContent = en ? 'Restarting\u2026' : '\u6b63\u5728\u91cd\u542f\u2026';\n      } else if (busy) {\n        mainBtn.disabled = true;\n        mainBtn.textContent = en ? 'Updating\u2026' : '\u6b63\u5728\u66f4\u65b0\u2026';\n      } else if (info.hasUpdate) {\n        mainBtn.disabled = false;\n        mainBtn.textContent = en ? 'Download & Update' : '\u4e00\u952e\u4e0b\u8f7d\u5e76\u66f4\u65b0';\n      } else {\n        mainBtn.disabled = false;\n        mainBtn.textContent = en ? 'Check Again' : '\u91cd\u65b0\u68c0\u67e5';\n      }\n    }\n\n    async function doCheck(forceCheck) {\n      state.phase = 'checking';\n      state.error = '';\n      render();\n      const res = await invokePatchUpd('v10:patch-update:check', { force: Boolean(forceCheck) }, 15000);\n      state.info = res;\n      state.phase = 'loaded';\n      if (res && res.ok) {\n        window.__ag_v10_last_patch_update = res;\n        document.dispatchEvent(new CustomEvent('__ag_v10_patch_update_status', { detail: JSON.stringify(res) }));\n      } else {\n        state.error = String((res && res.error) || 'network_error');\n      }\n      render();\n    }\n\n    mainBtn.onclick = async () => {\n      if (state.phase === 'ready') {\n        state.phase = 'restarting';\n        state.error = '';\n        render();\n        const r = await invokePatchUpd('v10:patch-update:apply-restart', {}, 8000);\n        if (!r || !r.ok) {\n          state.phase = 'ready';\n          state.error = String((r && r.error) || 'Failed to restart');\n          render();\n        }\n        return;\n      }\n      if (!state.info || !state.info.ok || !state.info.hasUpdate) {\n        void doCheck(true);\n        return;\n      }\n      state.phase = 'downloading';\n      state.pct = 15;\n      state.error = '';\n      render();\n      const stRes = await invokePatchUpd('v10:patch-update:stage', {\n        latestTag: state.info.latestTag,\n        latestVersion: state.info.latestVersion,\n        downloadUrl: state.info.downloadUrl\n      }, 65000);\n      if (stRes && stRes.ok && stRes.ready) {\n        state.phase = 'ready';\n        state.pct = 100;\n        render();\n      } else {\n        state.phase = 'loaded';\n        state.pct = 0;\n        state.error = String((stRes && stRes.error) || (en ? 'Download failed' : '\u4e0b\u8f7d\u6216\u6821\u9a8c\u5931\u8d25'));\n        render();\n      }\n    };\n\n    activeUpdateModalControls = {\n      onProgress(p) {\n        if (!p || typeof p !== 'object') return;\n        if (p.phase && ['downloading', 'extracting', 'verifying', 'ready'].includes(p.phase)) {\n          state.phase = p.phase;\n        }\n        if (typeof p.pct === 'number') state.pct = p.pct;\n        render();\n      }\n    };\n\n    if (!initialInfo || opts.manual) {\n      void doCheck(Boolean(opts.manual));\n    } else {\n      render();\n    }\n  }\n\n  const SIDEBAR_BADGE_ID = 'ag-sidebar-update-badge';\n  let badgeObs = null;\n  let badgeObsTimer = null;\n\n  function shouldShowPatchUpdateBadge(info) {\n    if (window.__ag_v10_enable_patch_update === false) return false;\n    const upd = info || window.__ag_v10_last_patch_update;\n    if (!upd || !upd.ok || !upd.hasUpdate) return false;\n    const prefs = getPatchUpdPrefs();\n    if (prefs.autoCheck === false) return false;\n    if (prefs.ignoredVersion && (prefs.ignoredVersion === upd.latestVersion || prefs.ignoredVersion === upd.latestTag)) {\n      return false;\n    }\n    return true;\n  }\n\n  function syncPatchUpdateBadges() {\n    const show = shouldShowPatchUpdateBadge();\n    const en = isEn();\n\n    const settingsBtn = document.querySelector('[data-testid=\"settings-button\"]');\n    if (settingsBtn) {\n      let badge = document.getElementById(SIDEBAR_BADGE_ID);\n      if (show) {\n        if (!badge) {\n          badge = document.createElement('span');\n          badge.id = SIDEBAR_BADGE_ID;\n          badge.className = 'ag-sidebar-update-badge';\n          badge.setAttribute('data-ag-no-i18n', '1');\n          const dot = document.createElement('span');\n          dot.className = 'ag-upd-dot';\n          const txt = document.createElement('span');\n          txt.className = 'ag-upd-badge-txt';\n          badge.appendChild(dot);\n          badge.appendChild(txt);\n        }\n        const txtEl = badge.querySelector('.ag-upd-badge-txt');\n        const wantTxt = en ? 'New' : '\u65b0\u7248';\n        if (txtEl && txtEl.textContent !== wantTxt) txtEl.textContent = wantTxt;\n        let isCompact = false;\n        try {\n          const w = settingsBtn.getBoundingClientRect?.().width || 0;\n          if (w > 0 && w < 120) isCompact = true;\n        } catch (_) {}\n        if (isCompact) badge.setAttribute('data-compact', '1');\n        else badge.removeAttribute('data-compact');\n        if (badge.parentElement !== settingsBtn) settingsBtn.appendChild(badge);\n      } else if (badge) {\n        badge.remove();\n      }\n    } else if (!show) {\n      document.getElementById(SIDEBAR_BADGE_ID)?.remove?.();\n    }\n\n    const navAppear =\n      document.querySelector('[data-testid=\"settings-nav-item-Appearance\"]') ||\n      document.querySelector('[data-testid=\"settings-nav-item-appearance\"]');\n    if (navAppear) {\n      let navDot = navAppear.querySelector('[data-ag-patch-nav-dot=\"1\"]');\n      if (show) {\n        if (!navDot) {\n          navDot = document.createElement('span');\n          navDot.className = 'ag-upd-dot ag-nav-upd-dot';\n          navDot.setAttribute('data-ag-patch-nav-dot', '1');\n          navDot.setAttribute('data-ag-no-i18n', '1');\n          navAppear.appendChild(navDot);\n        }\n      } else if (navDot) {\n        navDot.remove();\n      }\n    }\n\n    if (show) {\n      if (!badgeObs && typeof MutationObserver === 'function' && document.body) {\n        badgeObs = new MutationObserver(() => {\n          if (badgeObsTimer) return;\n          badgeObsTimer = setTimeout(() => {\n            badgeObsTimer = null;\n            syncPatchUpdateBadges();\n          }, 120);\n        });\n        badgeObs.observe(document.body, { childList: true, subtree: true });\n      }\n    } else if (badgeObs) {\n      try { badgeObs.disconnect(); } catch (_) {}\n      badgeObs = null;\n      if (badgeObsTimer) { clearTimeout(badgeObsTimer); badgeObsTimer = null; }\n    }\n  }\n\n  function handleIncomingPatchUpdate(info) {\n    if (!info || !info.ok) return;\n    window.__ag_v10_last_patch_update = info;\n    document.dispatchEvent(new CustomEvent('__ag_v10_patch_update_status', { detail: JSON.stringify(info) }));\n    syncPatchUpdateBadges();\n  }\n\n  const onOpenPatchUpdateModal = (ev) => {\n    let manual = false;\n    try {\n      const d = typeof ev.detail === 'string' ? JSON.parse(ev.detail) : ev.detail;\n      manual = Boolean(d && d.manual);\n    } catch (_) {}\n    openPatchUpdateModal(manual ? null : (window.__ag_v10_last_patch_update || null), { manual });\n  };\n  const onPatchUpdateAvailableEv = (ev) => {\n    try {\n      const d = typeof ev.detail === 'string' ? JSON.parse(ev.detail) : ev.detail;\n      handleIncomingPatchUpdate(d);\n    } catch (_) {}\n  };\n  const onPatchUpdatePrefsSyncEv = () => {\n    syncPatchUpdateBadges();\n  };\n  const onPatchUpdateProgressEv = (ev) => {\n    try {\n      const d = typeof ev.detail === 'string' ? JSON.parse(ev.detail) : ev.detail;\n      if (activeUpdateModalControls) activeUpdateModalControls.onProgress(d);\n    } catch (_) {}\n  };\n  const onPatchUpdateModuleSyncEv = (ev) => {\n    try {\n      const d = typeof ev.detail === 'string' ? JSON.parse(ev.detail) : ev.detail;\n      if (d && typeof d.enabled === 'boolean') {\n        window.__ag_v10_enable_patch_update = d.enabled;\n        if (!d.enabled) closePatchUpdateModal();\n        syncPatchUpdateBadges();\n      }\n    } catch (_) {}\n  };\n  document.addEventListener('__ag_v10_open_patch_update_modal', onOpenPatchUpdateModal);\n  document.addEventListener('__ag_v10_patch_update_available', onPatchUpdateAvailableEv);\n  document.addEventListener('__ag_v10_patch_update_prefs_sync', onPatchUpdatePrefsSyncEv);\n  document.addEventListener('__ag_v10_lang_changed', onPatchUpdatePrefsSyncEv);\n  document.addEventListener('__ag_v10_patch_update_module_sync', onPatchUpdateModuleSyncEv);\n  document.addEventListener('__ag_v10_patch_update_progress', onPatchUpdateProgressEv);\n  const patchCheckBootTimer = setTimeout(() => {\n    if (window.__ag_v10_enable_patch_update === false) return;\n    const prefs = getPatchUpdPrefs();\n    if (prefs.autoCheck === false) return;\n    void invokePatchUpd('v10:patch-update:check', { force: false }, 15000).then((res) => {\n      handleIncomingPatchUpdate(res);\n    });\n  }, 5500);\n  cleanups.push(() => {\n    clearTimeout(patchCheckBootTimer);\n    if (badgeObsTimer) { clearTimeout(badgeObsTimer); badgeObsTimer = null; }\n    if (badgeObs) { try { badgeObs.disconnect(); } catch (_) {} badgeObs = null; }\n    document.removeEventListener('__ag_v10_open_patch_update_modal', onOpenPatchUpdateModal);\n    document.removeEventListener('__ag_v10_patch_update_available', onPatchUpdateAvailableEv);\n    document.removeEventListener('__ag_v10_patch_update_prefs_sync', onPatchUpdatePrefsSyncEv);\n    document.removeEventListener('__ag_v10_lang_changed', onPatchUpdatePrefsSyncEv);\n    document.removeEventListener('__ag_v10_patch_update_module_sync', onPatchUpdateModuleSyncEv);\n    document.removeEventListener('__ag_v10_patch_update_progress', onPatchUpdateProgressEv);\n    document.getElementById(SIDEBAR_BADGE_ID)?.remove?.();\n    document.querySelectorAll('[data-ag-patch-nav-dot=\"1\"]').forEach((n) => n.remove());\n    closePatchUpdateModal();\n  });\n  window.__agOpenPatchUpdateModal = openPatchUpdateModal;\n  window.__agSyncPatchUpdateBadges = syncPatchUpdateBadges;\n\n  // \u2500\u2500 5. Native Ambient Seasonal Effects & Pet Footprints (1:1 Official Snow & Frost Replica) \u2500\u2500\u2500\n  const VALID_AMBIENT_SET = { off: 1, snow: 1, stardust: 1, sakura: 1, autumn: 1 };\n  const VALID_SCOPE_SET = { column: 1, official: 1, fullscreen: 1 };\n  const AMBIENT_COUNTS = { snow: 44, stardust: 28, sakura: 22, autumn: 22 };\n  const normalizeAmbient = (v) => {\n    const s = String(v || '').trim().toLowerCase();\n    return VALID_AMBIENT_SET[s] ? s : 'off';\n  };\n  const normalizeAmbientScope = (v) => {\n    const s = String(v || '').trim().toLowerCase();\n    return VALID_SCOPE_SET[s] ? s : 'column';\n  };\n  const clamp01 = (v) => Math.max(0, Math.min(1, v));\n  const mulberry32 = (seed) => {\n    let b = seed | 0;\n    return () => {\n      b = (b + 1831565813) | 0;\n      let c = Math.imul(b ^ (b >>> 15), 1 | b);\n      c ^= c + Math.imul(c ^ (c >>> 7), 61 | c);\n      return ((c ^ (c >>> 14)) >>> 0) / 4294967296;\n    };\n  };\n  const setupHiDpiCanvas = (canvas, w, h) => {\n    const dpr = Math.min(2, window.devicePixelRatio || 1);\n    const cw = Math.max(0, w);\n    const ch = Math.max(0, h);\n    const pw = Math.max(1, Math.round(cw * dpr));\n    const ph = Math.max(1, Math.round(ch * dpr));\n    if (canvas.width !== pw) canvas.width = pw;\n    if (canvas.height !== ph) canvas.height = ph;\n    const wPx = `${cw}px`;\n    const hPx = `${ch}px`;\n    if (canvas.style.width !== wPx) canvas.style.width = wPx;\n    if (canvas.style.height !== hPx) canvas.style.height = hPx;\n    const ctx = typeof canvas.getContext === 'function' ? canvas.getContext('2d') : null;\n    if (!ctx) return null;\n    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);\n    return ctx;\n  };\n\n  // Official Holiday Frost procedural crystal engine (top-right + bottom-left haze, specks, fractal ferns, rim arc)\n  const OFFICIAL_FROST_DENOM = 175 * (1 + 0.36);\n  const OFFICIAL_FROST_DARK = {\n    hazeRgb: '196,224,255',\n    hazeAlpha0: 0.13,\n    hazeAlpha1: 0.05,\n    speckRgb: '230,242,255',\n    speckAlphaScale: 1,\n    fernRgb: '226,240,255',\n    fernAlphaScale: 1,\n    rimRgb: '235,246,255',\n    rimAlpha: 0.42\n  };\n  const OFFICIAL_FROST_LIGHT = {\n    hazeRgb: '110,162,218',\n    hazeAlpha0: 0.14,\n    hazeAlpha1: 0.055,\n    speckRgb: '74,128,188',\n    speckAlphaScale: 0.85,\n    fernRgb: '62,118,182',\n    fernAlphaScale: 1.05,\n    rimRgb: '92,152,216',\n    rimAlpha: 0.42\n  };\n  const OFFICIAL_SNOW_DARK = {\n    flakeRgb: '255,255,255',\n    flakeAlphaScale: 1,\n    puffRgb: '255,255,255',\n    puffAlphaScale: 0.85,\n    driftTopRgba: 'rgba(255,255,255,0.98)',\n    driftBottomRgba: 'rgba(206,224,246,0.95)',\n    driftStrokeRgba: ''\n  };\n  const OFFICIAL_SNOW_LIGHT = {\n    flakeRgb: '110,162,218',\n    flakeAlphaScale: 0.85,\n    puffRgb: '92,152,216',\n    puffAlphaScale: 0.78,\n    driftTopRgba: 'rgba(235,245,255,0.98)',\n    driftBottomRgba: 'rgba(168,204,240,0.92)',\n    driftStrokeRgba: 'rgba(92,152,216,0.38)'\n  };\n  const frostSpeckCache = new Map();\n  const frostFernCache = new Map();\n  const lruGet = (map, key) => {\n    const val = map.get(key);\n    if (val !== undefined) {\n      map.delete(key);\n      map.set(key, val);\n    }\n    return val;\n  };\n  const lruSet = (map, key, val) => {\n    if (map.size >= 16) {\n      const oldest = map.keys().next().value;\n      if (oldest !== undefined) map.delete(oldest);\n    }\n    map.set(key, val);\n  };\n  const frostTargetFromTextLen = (len) => 1 - Math.min(1, Math.max(0, Number(len) || 0) / 24) * 0.94;\n  const parseCornerRadius = (cs, prop) => {\n    const v = cs ? Number.parseFloat(cs[prop]) : NaN;\n    return Number.isFinite(v) && v > 0 ? v : 20;\n  };\n  function getFrostGeometry(seed, scale, cornerR) {\n    const baseKey = `${seed}:${scale.toFixed(3)}`;\n    let specks = lruGet(frostSpeckCache, baseKey);\n    if (!specks) {\n      const maxR = 175 * scale;\n      const rng = mulberry32(seed);\n      const count = Math.round(1300 * scale);\n      specks = [];\n      for (let i = 0; i < count; i++) {\n        const d = Math.pow(rng(), 1.7) * maxR;\n        const ang = (rng() * Math.PI) / 2;\n        const p = rng();\n        const big = rng() < 0.08;\n        specks.push({\n          x: Math.cos(ang) * d,\n          y: Math.sin(ang) * d,\n          d,\n          baseAlpha: 0.05 + p * 0.3,\n          size: big ? 1.4 : 0.8\n        });\n      }\n      lruSet(frostSpeckCache, baseKey, specks);\n    }\n    const fernKey = `${baseKey}:${cornerR.toFixed(1)}`;\n    let ferns = lruGet(frostFernCache, fernKey);\n    if (!ferns) {\n      const rng = mulberry32(seed + 99);\n      const raw = [];\n      for (let h = cornerR - 2; h < 150 * scale; h += 9 + rng() * 7) {\n        raw.push({ x: h, y: 0, a: Math.PI / 2 + (rng() - 0.5) * 0.9, d: h });\n      }\n      for (let h = cornerR - 2; h < 84 * scale + 12; h += 9 + rng() * 7) {\n        raw.push({ x: 0, y: h, a: (rng() - 0.5) * 0.9, d: h * 1.7 });\n      }\n      for (let h = 0; h < 2; h++) {\n        const k = Math.PI + ((h + 0.5) / 2) * (Math.PI / 2);\n        raw.push({\n          x: cornerR + Math.cos(k) * cornerR,\n          y: cornerR + Math.sin(k) * cornerR,\n          a: k + Math.PI + (rng() - 0.5) * 0.4,\n          d: 30 * scale\n        });\n      }\n      ferns = raw.map((m, idx) => {\n        const near = 1 - clamp01(m.d / (150 * scale));\n        const len = (5 + 24 * Math.pow(near, 1.3)) * Math.pow(scale, 0.5) * (0.6 + rng() * 0.7);\n        return {\n          seed: seed * 13 + idx * 101,\n          x: m.x,\n          y: m.y,\n          a: m.a,\n          len,\n          near,\n          baseAlpha: 0.1 + 0.3 * near\n        };\n      });\n      lruSet(frostFernCache, fernKey, ferns);\n    }\n    return { specks, ferns };\n  }\n  function drawFrostFern(ctx, seed, x0, y0, angle, len, depth, baseAlpha, progress) {\n    if (progress <= 0 || len < 2.5) return;\n    const rng = mulberry32(seed);\n    const steps = Math.max(3, Math.round(len / 4.5));\n    const stepLen = len / steps;\n    let qx = x0;\n    let qy = y0;\n    let ang = angle;\n    for (let d = 1; d <= steps; d++) {\n      ang += (rng() - 0.5) * 0.16;\n      const t = d / steps;\n      const prevT = (d - 1) / steps;\n      const u = rng();\n      const c = rng();\n      const nx = qx + Math.cos(ang) * stepLen;\n      const ny = qy + Math.sin(ang) * stepLen;\n      if (prevT < progress) {\n        const segFrac = clamp01((progress - prevT) * steps);\n        ctx.globalAlpha = clamp01(baseAlpha * (1 - t * 0.7));\n        ctx.lineWidth = Math.max(0.45, (1.05 - depth * 0.28) * (1 - t * 0.45));\n        ctx.beginPath();\n        ctx.moveTo(qx, qy);\n        ctx.lineTo(qx + (nx - qx) * segFrac, qy + (ny - qy) * segFrac);\n        ctx.stroke();\n        if ((depth < 1 || (depth < 2 && len > 13)) && d < steps && segFrac >= 1) {\n          const subLen = len * 0.36 * (1 - t * 0.8) * (0.7 + u * 0.6);\n          const subProg = clamp01(((progress - t) / (1 - t + 0.001)) * 1.15);\n          const subSeed = (seed * 31 + d * 7) % 2147483000;\n          drawFrostFern(ctx, subSeed + 1, nx, ny, ang + 0.95, subLen, depth + 1, baseAlpha * 0.8, subProg);\n          drawFrostFern(ctx, subSeed + 2, nx, ny, ang - 0.95, subLen * (0.6 + c * 0.6), depth + 1, baseAlpha * 0.8, subProg);\n        }\n      }\n      qx = nx;\n      qy = ny;\n    }\n  }\n  function drawFrostCorner(ctx, tx, ty, sx, sy, scale, seed, grow, cornerR, pal) {\n    const rad = 175 * scale * (0.25 + 0.75 * grow);\n    if (rad <= 1) return;\n    const r = Math.max(1, Math.min(cornerR, rad));\n    const geom = getFrostGeometry(seed, scale, r);\n    ctx.save();\n    ctx.translate(tx, ty);\n    ctx.scale(sx, sy);\n    const haze = ctx.createRadialGradient(0, 0, 0, 0, 0, rad);\n    haze.addColorStop(0, `rgba(${pal.hazeRgb},${pal.hazeAlpha0 * grow})`);\n    haze.addColorStop(0.45, `rgba(${pal.hazeRgb},${pal.hazeAlpha1 * grow})`);\n    haze.addColorStop(1, `rgba(${pal.hazeRgb},0)`);\n    ctx.fillStyle = haze;\n    ctx.fillRect(0, 0, rad, rad);\n\n    const maxSpeckA = 0.35 * pal.speckAlphaScale * grow;\n    if (maxSpeckA > 0.002) {\n      const buckets = [[], [], [], [], [], [], [], []];\n      for (let i = 0; i < geom.specks.length; i++) {\n        const sp = geom.specks[i];\n        if (sp.d > rad) continue;\n        const idx = Math.min(7, Math.floor((((1 - sp.d / rad) * sp.baseAlpha * pal.speckAlphaScale * grow) / maxSpeckA) * 8));\n        if (idx >= 0) buckets[idx].push(sp);\n      }\n      ctx.fillStyle = `rgb(${pal.speckRgb})`;\n      for (let b = 0; b < 8; b++) {\n        const list = buckets[b];\n        if (!list.length) continue;\n        ctx.globalAlpha = clamp01(((b + 0.5) / 8) * maxSpeckA);\n        for (let i = 0; i < list.length; i++) {\n          const sp = list[i];\n          ctx.fillRect(sp.x, sp.y, sp.size, sp.size);\n        }\n      }\n    }\n\n    ctx.strokeStyle = `rgb(${pal.fernRgb})`;\n    for (let i = 0; i < geom.ferns.length; i++) {\n      const f = geom.ferns[i];\n      drawFrostFern(ctx, f.seed, f.x, f.y, f.a, f.len, 0, f.baseAlpha * pal.fernAlphaScale, clamp01(grow * 1.7 - (1 - f.near) * 0.7));\n    }\n\n    ctx.globalAlpha = 1;\n    const rim = ctx.createRadialGradient(0, 0, 0, 0, 0, rad * 0.9);\n    rim.addColorStop(0, `rgba(${pal.rimRgb},${pal.rimAlpha * grow})`);\n    rim.addColorStop(1, `rgba(${pal.rimRgb},0)`);\n    ctx.strokeStyle = rim;\n    ctx.lineWidth = 1;\n    ctx.beginPath();\n    ctx.moveTo(rad, 0.5);\n    ctx.lineTo(r, 0.5);\n    ctx.arc(r, r, Math.max(0.5, r - 0.5), -Math.PI / 2, Math.PI, true);\n    ctx.lineTo(0.5, rad);\n    ctx.stroke();\n    ctx.restore();\n  }\n  function drawOfficialFrost(ctx, width, height, grow, topRightR, bottomLeftR, pal) {\n    ctx.clearRect(0, 0, width, height);\n    if (grow < 0.01 || width <= 0 || height <= 0) return;\n    const scale = Math.min(1, (width * 0.92) / OFFICIAL_FROST_DENOM);\n    if (scale <= 0) return;\n    drawFrostCorner(ctx, width, 0, -1, 1, scale, 7, grow, topRightR, pal);\n    drawFrostCorner(ctx, 0, height, 1, -1, 0.36 * scale, 23, grow, bottomLeftR, pal);\n  }\n\n  // Official Holiday Snow simulation (accumulating multi-sine ridge + R=26 rounded corner hug + flakes + puffs)\n  function createOfficialSnowSim() {\n    const rng = mulberry32(5);\n    const flakes = [];\n    const puffs = [];\n    let width = 0;\n    let height = 0;\n    let ridge = { x: 0, y: 0, w: 0 };\n    let ctxFrac = 0;\n    let curH = new Float32Array(0);\n    let targetH = new Float32Array(0);\n    let cornerDrop = new Float32Array(0);\n    let pathDirty = true;\n    let cachedPath = null;\n    let cachedGrad = null;\n    let cachedGradCtx = null;\n    let cachedGradPal = null;\n    let cachedGradY = -1;\n\n    const rebuildTargets = (len) => {\n      const amp = 3.2 + 8.8 * Math.pow(clamp01(ctxFrac), 1.8);\n      for (let i = 0; i < len; i++) {\n        const taper = clamp01((Math.min(i, len - 1 - i) - 16) / 22);\n        targetH[i] = Math.max(0.3, amp * (0.72 + 0.16 * Math.sin(i * 0.045 + 1) + 0.08 * Math.sin(i * 0.13 + 4) + 0.04 * Math.sin(i * 0.31))) * taper;\n      }\n    };\n    const resetFlake = (fl, fromTop) => {\n      fl.x = rng() * width;\n      fl.y = fromTop ? -4 : rng() * Math.max(1, ridge.y);\n      fl.vy = 13 + rng() * 16;\n      fl.r = 0.6 + rng();\n      fl.a = 0.35 + rng() * 0.5;\n      fl.sw = 0.6 + rng() * 1.2;\n      fl.ph = rng() * 6.28;\n      return fl;\n    };\n    const spawnPuffs = (count, retain, scaleAll = false) => {\n      const len = curH.length;\n      if (len <= 24) return;\n      for (let i = 0; i < len; i++) {\n        if (scaleAll) {\n          curH[i] *= retain;\n        } else {\n          const tgt = targetH[i];\n          if (curH[i] > tgt) curH[i] = tgt + (curH[i] - tgt) * retain;\n        }\n      }\n      pathDirty = true;\n      for (let i = 0; i < count; i++) {\n        const idx = 12 + Math.floor(rng() * (len - 24));\n        puffs.push({\n          x: ridge.x + idx,\n          y: ridge.y + cornerDrop[idx] - curH[idx] - 1,\n          vx: (rng() - 0.5) * 46,\n          vy: -(8 + rng() * 30),\n          life: 0,\n          max: 0.7 + rng() * 0.6,\n          r: 0.7 + rng() * 0.9\n        });\n      }\n    };\n    const depositAt = (idx, radius) => {\n      const len = curH.length;\n      if (len <= 32 || idx <= 8 || idx >= len - 8) return false;\n      let changed = false;\n      for (let d = -5; d <= 5; d++) {\n        const n = idx + d;\n        if (n >= 0 && n < len) {\n          const cap = targetH[n] + 2.4 * clamp01((Math.min(n, len - 1 - n) - 16) / 22);\n          const next = Math.min(cap, curH[n] + 0.3 * radius * Math.exp((-d * d) / 8));\n          if (next > curH[n]) {\n            curH[n] = next;\n            changed = true;\n          }\n        }\n      }\n      if (changed) pathDirty = true;\n      return changed;\n    };\n\n    return {\n      resize(w, h, nextRidge) {\n        width = w;\n        height = h;\n        ridge = nextRidge;\n        const len = Math.max(2, Math.round(ridge.w));\n        if (len !== curH.length) {\n          curH = new Float32Array(len);\n          targetH = new Float32Array(len);\n          cornerDrop = new Float32Array(len);\n          rebuildTargets(len);\n          for (let i = 0; i < len; i++) {\n            curH[i] = targetH[i];\n            const edge = Math.min(i, len - 1 - i);\n            if (edge >= 26) {\n              cornerDrop[i] = 0;\n            } else {\n              const dx = 26 - edge;\n              cornerDrop[i] = 26 - Math.sqrt(Math.max(0, 676 - dx * dx));\n            }\n          }\n        }\n        pathDirty = true;\n        if (flakes.length === 0 && width > 0 && height > 0) {\n          for (let i = 0; i < 44; i++) {\n            flakes.push(resetFlake({ x: 0, y: 0, vy: 0, r: 0, a: 0, sw: 0, ph: 0 }, false));\n          }\n        }\n      },\n      setContextFraction(frac, opts) {\n        const next = clamp01(frac);\n        const prev = ctxFrac;\n        const compacted = Boolean(opts && opts.compacted) || prev - next >= 0.15;\n        ctxFrac = next;\n        const len = curH.length;\n        if (len > 0) {\n          rebuildTargets(len);\n          if (opts && opts.snap) {\n            for (let i = 0; i < len; i++) curH[i] = targetH[i];\n            pathDirty = true;\n          } else if (compacted) {\n            spawnPuffs(28, 0.15, true);\n          }\n        }\n      },\n      getContextFraction() { return ctxFrac; },\n      getRidgeSurfaceOffset(hostRelX) {\n        const len = curH.length;\n        if (len <= 32) return { valid: false, drop: 0, height: 3.2 };\n        const idx = Math.round(hostRelX + 5);\n        if (idx < 16 || idx >= len - 16) return { valid: false, drop: 0, height: 3.2 };\n        return { valid: true, drop: cornerDrop[idx], height: curH[idx], idx };\n      },\n      depositAtHostX(hostRelX, radius) {\n        const idx = Math.round(hostRelX + 5);\n        return depositAt(idx, radius);\n      },\n      puff(count, retain, scaleAll = false) { spawnPuffs(count, retain, scaleAll); },\n      spawnPetKick(hostRelX, dir) {\n        const len = curH.length;\n        if (len <= 32) return;\n        const idx = Math.max(16, Math.min(len - 17, Math.round(hostRelX + 5)));\n        puffs.push({\n          x: ridge.x + idx,\n          y: ridge.y + cornerDrop[idx] - curH[idx] - 0.5,\n          vx: -dir * (10 + rng() * 18) + (rng() - 0.5) * 10,\n          vy: -(8 + rng() * 16),\n          life: 0,\n          max: 0.45 + rng() * 0.35,\n          r: 0.65 + rng() * 0.65\n        });\n      },\n      clearPuffs() { puffs.length = 0; },\n      hasActivePuffs() { return puffs.length > 0; },\n      stepAndDraw(ctx, timeSec, dt, pal, drawFlakes = true) {\n        const len = curH.length;\n        ctx.clearRect(0, 0, width, height);\n        if (width <= 0 || height <= 0 || len <= 32) return;\n        if (dt > 0) {\n          const relax = Math.min(1, dt * 4);\n          let moved = false;\n          for (let i = 16; i < len - 16; i++) {\n            const tgt = targetH[i];\n            const maxH = tgt + 2.4 * clamp01((Math.min(i, len - 1 - i) - 16) / 22);\n            if (curH[i] < tgt - 0.02) {\n              curH[i] += (tgt - curH[i]) * relax;\n              moved = true;\n            } else if (curH[i] > maxH + 0.02) {\n              curH[i] += (maxH - curH[i]) * relax;\n              moved = true;\n            }\n          }\n          if (moved) pathDirty = true;\n\n          if (drawFlakes) {\n            const activeCount = Math.min(flakes.length, Math.round(20 + 24 * Math.pow(clamp01(ctxFrac), 1.5)));\n            ctx.fillStyle = `rgb(${pal.flakeRgb})`;\n            for (let i = 0; i < activeCount; i++) {\n              const fl = flakes[i];\n              const prevY = fl.y;\n              fl.y += fl.vy * dt;\n              fl.x += Math.sin(timeSec * fl.sw + fl.ph) * 7 * dt;\n              const j = Math.round(fl.x - ridge.x);\n              if (j > 8 && j < len - 8) {\n                const surfY = ridge.y + cornerDrop[j] - curH[j];\n                if (prevY < surfY && fl.y >= surfY) {\n                  depositAt(j, fl.r);\n                  resetFlake(fl, true);\n                  continue;\n                }\n              }\n              if (fl.y > height + 4) resetFlake(fl, true);\n              const alpha = fl.a * pal.flakeAlphaScale * clamp01(fl.y / 22) * (fl.y > ridge.y + 4 ? clamp01(1 - (fl.y - (ridge.y + 4)) / 18) : 1);\n              if (alpha > 0.01) {\n                ctx.globalAlpha = clamp01(alpha);\n                ctx.beginPath();\n                ctx.arc(fl.x, fl.y, fl.r, 0, Math.PI * 2);\n                ctx.fill();\n              }\n            }\n          }\n        }\n\n        if (dt > 0 && puffs.length > 0) {\n          ctx.fillStyle = `rgb(${pal.puffRgb})`;\n          for (let i = puffs.length - 1; i >= 0; i--) {\n            const pf = puffs[i];\n            pf.life += dt;\n            if (pf.life > pf.max) {\n              puffs.splice(i, 1);\n              continue;\n            }\n            pf.vy += 70 * dt;\n            pf.x += pf.vx * dt;\n            pf.y += pf.vy * dt;\n            ctx.globalAlpha = clamp01(pal.puffAlphaScale * (1 - pf.life / pf.max));\n            ctx.beginPath();\n            ctx.arc(pf.x, pf.y, pf.r, 0, Math.PI * 2);\n            ctx.fill();\n          }\n        }\n\n        ctx.globalAlpha = 1;\n        if (pathDirty || !cachedPath) {\n          const path = typeof Path2D === 'function' ? new Path2D() : null;\n          if (path) {\n            path.moveTo(ridge.x + 16, ridge.y + cornerDrop[16] + 0.6);\n            for (let i = 16; i < len - 16; i++) {\n              path.lineTo(ridge.x + i, ridge.y + cornerDrop[i] - curH[i]);\n            }\n            for (let i = len - 16 - 1; i >= 16; i--) {\n              path.lineTo(ridge.x + i, ridge.y + cornerDrop[i] + 0.6);\n            }\n            path.closePath();\n            cachedPath = path;\n          }\n          pathDirty = false;\n        }\n        if (!cachedGrad || cachedGradCtx !== ctx || cachedGradPal !== pal || cachedGradY !== ridge.y) {\n          const grad = ctx.createLinearGradient(0, ridge.y - 12 - 2.4, 0, ridge.y + 3);\n          grad.addColorStop(0, pal.driftTopRgba);\n          grad.addColorStop(1, pal.driftBottomRgba);\n          cachedGrad = grad;\n          cachedGradCtx = ctx;\n          cachedGradPal = pal;\n          cachedGradY = ridge.y;\n        }\n        ctx.fillStyle = cachedGrad;\n        if (cachedPath) {\n          ctx.fill(cachedPath);\n          if (pal.driftStrokeRgba) {\n            ctx.strokeStyle = pal.driftStrokeRgba;\n            ctx.lineWidth = 0.75;\n            ctx.stroke(cachedPath);\n          }\n        } else {\n          ctx.beginPath();\n          ctx.moveTo(ridge.x + 16, ridge.y + cornerDrop[16] + 0.6);\n          for (let i = 16; i < len - 16; i++) ctx.lineTo(ridge.x + i, ridge.y + cornerDrop[i] - curH[i]);\n          for (let i = len - 16 - 1; i >= 16; i--) ctx.lineTo(ridge.x + i, ridge.y + cornerDrop[i] + 0.6);\n          ctx.closePath();\n          ctx.fill();\n          if (pal.driftStrokeRgba) {\n            ctx.strokeStyle = pal.driftStrokeRgba;\n            ctx.lineWidth = 0.75;\n            ctx.stroke();\n          }\n        }\n      }\n    };\n  }\n\n  let ambientMode = normalizeAmbient(getPrefs().ambient);\n  let ambientScope = normalizeAmbientScope(getPrefs().ambientScope);\n  let ambientBgCanvas = null;\n  let ambientBgCtx = null;\n  let ambientAnchorCard = null;\n  let ambientTopHost = null;\n  let ambientTopEdgeEl = null;\n  let ambientCornersEl = null;\n  let ambientFpCanvas = null;\n  let ambientFpCtx = null;\n  let ambientSnowCanvas = null;\n  let ambientSnowCtx = null;\n  let ambientSnowSim = null;\n  let ambientSnowLastHostW = 0;\n  let ambientFrostCanvas = null;\n  let ambientFrostCtx = null;\n  let ambientFrostW = 0;\n  let ambientFrostH = 0;\n  let ambientFrostTopRightR = 20;\n  let ambientFrostBottomLeftR = 20;\n  let ambientFrostGrow = 1;\n  let ambientFrostTarget = 1;\n  let ambientFrostDirty = true;\n  let ambientLastTextLen = 0;\n  let ambientLastTypePuffTs = 0;\n  let ambientLastConvId = '';\n  let ambientInputCleanups = [];\n  let ambientParticles = [];\n  let ambientFootprints = [];\n  let ambientSparks = [];\n  let ambientRafId = 0;\n  let ambientLastTs = 0;\n  let ambientObs = null;\n  let ambientResizeObs = null;\n  let ambientSyncTimer = null;\n  let ambientDisposed = false;\n  let ambientLastPaletteKey = '';\n  let ambientZoneRect = { left: 0, top: 0, width: 0, height: 0, horizonY: 101, fullscreen: false };\n  const petTrackMap = new WeakMap();\n\n  function syncAmbientActiveAttr() {\n    try {\n      const html = document.documentElement;\n      if (!html) return;\n      if (ambientMode && ambientMode !== 'off') {\n        if (html.getAttribute('data-ag-ambient-active') !== ambientMode) {\n          html.setAttribute('data-ag-ambient-active', ambientMode);\n        }\n      } else if (html.hasAttribute('data-ag-ambient-active')) {\n        html.removeAttribute('data-ag-ambient-active');\n      }\n    } catch (_) {}\n  }\n\n  function detectAmbientConvId() {\n    return agDetectActiveConvId(false);\n  }\n\n  function readAmbientContextFraction() {\n    const cid = detectAmbientConvId();\n    try {\n      const byId = window.__ag_metrics_by_id && typeof window.__ag_metrics_by_id === 'object' ? window.__ag_metrics_by_id : null;\n      const last = window.__ag_last_metrics && typeof window.__ag_last_metrics === 'object' ? window.__ag_last_metrics : null;\n      const p = (cid && byId && byId[cid]) || (last && (!cid || !last.cascadeId || String(last.cascadeId).toLowerCase() === cid) ? last : null);\n      if (p) {\n        if (typeof p.contextFraction === 'number' && Number.isFinite(p.contextFraction)) {\n          return { cid, frac: clamp01(p.contextFraction) };\n        }\n        const m = String(p.tooltipHtml || p.inlineHtml || '').match(/\\((\\d{1,3})%\\)/);\n        if (m) return { cid, frac: clamp01(Number(m[1]) / 100) };\n      }\n      const nativeOv = document.querySelector('[data-testid=\"holiday-snow-overlay\"][data-context-fraction]');\n      if (nativeOv) {\n        const nf = Number.parseFloat(nativeOv.getAttribute('data-context-fraction'));\n        if (Number.isFinite(nf)) return { cid, frac: clamp01(nf) };\n      }\n    } catch (_) {}\n    return { cid, frac: 0 };\n  }\n\n  function readComposerTextLength() {\n    if (!ambientAnchorCard || !ambientAnchorCard.isConnected) return 0;\n    try {\n      const ed = ambientAnchorCard.querySelector('[data-lexical-editor=\"true\"], [contenteditable=\"true\"], textarea');\n      if (!ed) return 0;\n      if (ed.tagName === 'TEXTAREA' || ed.tagName === 'INPUT') return String(ed.value || '').length;\n      const txt = String(ed.innerText || ed.textContent || '').replace(/[\\u200B\\uFEFF\\r\\n]/g, '');\n      return txt.length;\n    } catch (_) {\n      return 0;\n    }\n  }\n\n  function handleComposerTextCheck() {\n    if (ambientMode !== 'snow' || !ambientAnchorCard || !ambientAnchorCard.isConnected) return;\n    const len = readComposerTextLength();\n    if (len === ambientLastTextLen) return;\n    const prev = ambientLastTextLen;\n    ambientLastTextLen = len;\n    const nextTarget = frostTargetFromTextLen(len);\n    if (Math.abs(nextTarget - ambientFrostTarget) > 0.001) {\n      ambientFrostTarget = nextTarget;\n      const reduced = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;\n      if (reduced && ambientFrostCanvas) {\n        ambientFrostCanvas.style.transition = 'opacity 220ms ease';\n        ambientFrostCanvas.style.opacity = ambientFrostTarget.toFixed(3);\n      } else {\n        ambientFrostDirty = true;\n      }\n    }\n    const reduced = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;\n    if (!reduced && ambientSnowSim && !document.hidden) {\n      const now = performance.now();\n      if (len === 0 && prev >= 2) {\n        ambientSnowSim.puff(22, 0.04);\n      } else if (len > 0 && now - ambientLastTypePuffTs > 90) {\n        ambientLastTypePuffTs = now;\n        ambientSnowSim.puff(5, 0.74);\n      }\n    }\n  }\n\n  function detachComposerInputListeners() {\n    while (ambientInputCleanups.length) {\n      const fn = ambientInputCleanups.pop();\n      try { fn(); } catch (_) {}\n    }\n  }\n\n  function attachComposerInputListeners(card) {\n    detachComposerInputListeners();\n    if (!card || !card.isConnected) return;\n    const onInput = () => handleComposerTextCheck();\n    const onKeyUp = () => handleComposerTextCheck();\n    card.addEventListener('input', onInput, true);\n    card.addEventListener('keyup', onKeyUp, true);\n    card.addEventListener('compositionend', onInput, true);\n    ambientInputCleanups.push(() => {\n      card.removeEventListener('input', onInput, true);\n      card.removeEventListener('keyup', onKeyUp, true);\n      card.removeEventListener('compositionend', onInput, true);\n    });\n  }\n\n  function syncAmbientSnowContext(forceSnap = false) {\n    if (!ambientSnowSim || ambientMode !== 'snow') return;\n    const { cid, frac } = readAmbientContextFraction();\n    const convChanged = Boolean(cid && ambientLastConvId && cid !== ambientLastConvId) || (!ambientLastConvId && Boolean(cid));\n    ambientLastConvId = cid || ambientLastConvId;\n    const reduced = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;\n    ambientSnowSim.setContextFraction(frac, { snap: forceSnap || reduced || convChanged || document.hidden });\n    if (reduced && ambientSnowCtx) {\n      const t = getAmbientPalette();\n      ambientSnowSim.stepAndDraw(ambientSnowCtx, 0, 0, t.snowOfficial, ambientScope === 'official');\n    }\n  }\n\n  function computeAmbientZoneRect() {\n    if (ambientScope === 'fullscreen') {\n      const vw = window.innerWidth || 1200;\n      const vh = window.innerHeight || 800;\n      return { left: 0, top: 0, width: Math.max(1, vw), height: Math.max(1, vh), horizonY: vh, fullscreen: true };\n    }\n    if (!ambientAnchorCard || !ambientAnchorCard.isConnected) {\n      return { left: 0, top: 0, width: 0, height: 0, horizonY: 101, fullscreen: false };\n    }\n    const cardRect = ambientAnchorCard.getBoundingClientRect();\n    const topRef = (ambientTopHost && ambientTopHost.isConnected) ? ambientTopHost : ambientAnchorCard;\n    const topRect = topRef.getBoundingClientRect();\n    if (!cardRect || cardRect.width < 80 || !topRect || topRect.height < 8) {\n      return { left: 0, top: 0, width: 0, height: 0, horizonY: 101, fullscreen: false };\n    }\n    let colLeft = 0;\n    let colWidth = window.innerWidth || 1200;\n    if (ambientScope === 'official') {\n      colLeft = Math.max(0, Math.round(topRect.left - 16));\n      colWidth = Math.round(topRect.width + 32);\n    } else {\n      let cur = topRef.parentElement;\n      while (cur && cur !== document.body && cur !== document.documentElement) {\n        const cr = cur.getBoundingClientRect();\n        const parent = cur.parentElement;\n        if (parent && cr && cr.width >= cardRect.width && cr.height >= 180) {\n          let hasHorizSib = false;\n          const sibs = parent.children || [];\n          for (let i = 0; i < sibs.length; i++) {\n            const sib = sibs[i];\n            if (sib === cur || sib.nodeType !== 1) continue;\n            const sr = sib.getBoundingClientRect();\n            if (sr && sr.width >= 80 && sr.height >= 200 && (sr.right <= cr.left + 12 || sr.left >= cr.right - 12)) {\n              hasHorizSib = true;\n              break;\n            }\n          }\n          if (hasHorizSib) {\n            colLeft = Math.round(cr.left);\n            colWidth = Math.round(cr.width);\n            break;\n          }\n        }\n        cur = parent;\n      }\n    }\n    const zoneTop = Math.max(0, Math.round(topRect.top - 101));\n    const horizonY = Math.max(24, Math.round(topRect.top - zoneTop));\n    const zoneBottom = Math.min(window.innerHeight || 900, Math.round(cardRect.bottom + 8));\n    const zoneHeight = Math.max(horizonY + 23, zoneBottom - zoneTop);\n    return { left: colLeft, top: zoneTop, width: Math.max(1, colWidth), height: Math.max(124, zoneHeight), horizonY, fullscreen: false };\n  }\n\n  function getAmbientPalette() {\n    const html = document.documentElement;\n    const rawMode = html?.getAttribute?.('data-ag-theme-mode');\n    const isLight = rawMode === 'light' || (rawMode !== 'dark' && !html?.classList?.contains?.('dark') && !document.body?.classList?.contains?.('dark'));\n    const preset = html?.getAttribute?.('data-ag-preset') || 'native';\n    const darkPreset = html?.getAttribute?.('data-ag-dark-preset') || 'onyx';\n    if (isLight) {\n      return {\n        key: `light:${preset}`,\n        mode: 'light',\n        snowOfficial: OFFICIAL_SNOW_LIGHT,\n        frostOfficial: OFFICIAL_FROST_LIGHT,\n        snowColor: 'rgb(110,162,218)',\n        snowCap: '#ebf5ff',\n        snowShade: 'rgba(92,152,216,0.38)',\n        frostStroke: 'rgba(62,118,182,0.42)',\n        footprintMain: '#5e8fc2',\n        accent: preset === 'morandi' ? '#C86D51' : (preset === 'absolutely' ? '#D97757' : '#3b82f6'),\n        gold: '#f59e0b'\n      };\n    }\n    return {\n      key: `dark:${darkPreset}`,\n      mode: 'dark',\n      snowOfficial: OFFICIAL_SNOW_DARK,\n      frostOfficial: OFFICIAL_FROST_DARK,\n      snowColor: 'rgb(255,255,255)',\n      snowCap: '#ffffff',\n      snowShade: 'rgba(206,224,246,0.95)',\n      frostStroke: 'rgba(226,240,255,0.42)',\n      footprintMain: '#6d90b8',\n      accent: darkPreset === 'onyx' ? '#76A7B5' : '#E28566',\n      gold: '#fde68a'\n    };\n  }\n\n  function findAmbientComposerCard() {\n    const cards = document.querySelectorAll('[data-testid=\"agent-input-box\"] .surface-composer-card, [id=\"antigravity.agentSidePanelInputBox\"] .surface-composer-card, .surface-composer > .surface-composer-card');\n    for (let i = 0; i < cards.length; i++) {\n      const c = cards[i];\n      if (!c || !c.isConnected) continue;\n      if (c.closest('[data-testid=\"subagent-tab-conversation\"], [data-testid=\"side-question-tab-conversation\"]')) continue;\n      const r = c.getBoundingClientRect();\n      if (r && r.width > 80 && r.height > 20) return c;\n    }\n    return null;\n  }\n\n  function findAmbientTopHost(card) {\n    if (!card || !card.isConnected) return card;\n    const cardRect = card.getBoundingClientRect();\n    if (!cardRect || cardRect.width < 80) return card;\n    const composer = card.closest('[data-testid=\"agent-input-box\"], [id=\"antigravity.agentSidePanelInputBox\"], .surface-composer') || card.parentElement;\n    const composerRect = (composer && composer.getBoundingClientRect) ? composer.getBoundingClientRect() : cardRect;\n    const isValidTray = (el, refTop) => {\n      if (!el || !el.isConnected || el === card || el.nodeType !== 1) return false;\n      if (el.hasAttribute('hidden') || el.getAttribute('aria-hidden') === 'true') return false;\n      if (el.classList && (el.classList.contains('surface-composer-card') || el.classList.contains('voice-glow-ring') || el.classList.contains('ag-cs-crab'))) return false;\n      if (el.matches?.('[data-testid=\"autoscroll-viewport\"], [data-testid=\"conversation-view\"]') || el.querySelector?.('[data-testid=\"autoscroll-viewport\"]')) return false;\n      const r = el.getBoundingClientRect();\n      if (!r || r.width < Math.max(120, cardRect.width * 0.45) || r.height < 22 || r.height > 260) return false;\n      const cs = window.getComputedStyle ? window.getComputedStyle(el) : null;\n      if (cs && (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity || '1') <= 0.01)) return false;\n      if (r.bottom > refTop + 10 || refTop - r.bottom > 22) return false;\n      if (Math.abs(r.left - cardRect.left) > 48) return false;\n      return true;\n    };\n    let cur = composer;\n    for (let depth = 0; cur && depth < 3; depth++) {\n      let prev = cur.previousElementSibling;\n      while (prev) {\n        const pr = prev.getBoundingClientRect ? prev.getBoundingClientRect() : null;\n        if (pr && pr.height >= 2) {\n          if (isValidTray(prev, composerRect.top)) {\n            const txt = String(prev.textContent || '');\n            const looksLikeQueue = /\u6392\u961f\u53d1\u9001\u6d88\u606f|Queued|\u667a\u80fd\u4f53\u5b8c\u6210\u5de5\u4f5c\u540e\u53d1\u9001/i.test(txt) || Boolean(prev.querySelector?.('button, [role=\"button\"], [data-testid*=\"queue\" i]'));\n            if (looksLikeQueue) return prev;\n          }\n          break;\n        }\n        prev = prev.previousElementSibling;\n      }\n      cur = cur.parentElement;\n    }\n    if (composer && composer.children) {\n      for (let i = 0; i < composer.children.length; i++) {\n        const ch = composer.children[i];\n        if (ch === card) break;\n        if (isValidTray(ch, cardRect.top)) return composer;\n      }\n    }\n    return card;\n  }\n\n  function makeAmbientParticle(eff, w, horizonY, randomY) {\n    const maxFall = Math.max(120, (horizonY || 101) + 22);\n    if (eff === 'snow') {\n      return {\n        x: Math.random() * (w || 900),\n        y: randomY ? Math.random() * Math.max(1, (horizonY || 101) - 5) : -4,\n        r: 0.6 + Math.random(),\n        vy: 13 + Math.random() * 16,\n        sw: 0.6 + Math.random() * 1.2,\n        ph: Math.random() * 6.28,\n        alpha: 0.35 + Math.random() * 0.5\n      };\n    }\n    return {\n      x: Math.random() * (w || 900),\n      y: randomY ? Math.random() * maxFall : (eff === 'stardust' ? maxFall - 4 : -6),\n      r: 2.1 + Math.random() * 2.1,\n      vy: eff === 'stardust' ? -(0.22 + Math.random() * 0.34) : (0.32 + Math.random() * 0.54),\n      vx: eff === 'sakura' ? (0.24 + Math.random() * 0.38) : (Math.random() - 0.5) * 0.28,\n      phase: Math.random() * Math.PI * 2,\n      rot: Math.random() * Math.PI * 2,\n      vrot: (Math.random() - 0.5) * 0.032,\n      alpha: 0.38 + Math.random() * 0.54,\n      hue: Math.random()\n    };\n  }\n\n  function resizeOfficialSnowAndFrost(forceRedraw = false) {\n    if (ambientMode !== 'snow') return;\n    const t = getAmbientPalette();\n    const reduced = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;\n    if (ambientTopHost && ambientTopHost.isConnected && ambientSnowCanvas) {\n      const hostW = Math.round(ambientTopHost.clientWidth || ambientTopHost.getBoundingClientRect().width || 0);\n      if (hostW > 0 && (hostW !== ambientSnowLastHostW || !ambientSnowCtx || forceRedraw)) {\n        ambientSnowLastHostW = hostW;\n        const cw = hostW + 32;\n        ambientSnowCanvas.style.left = '-16px';\n        ambientSnowCanvas.style.top = '-101px';\n        ambientSnowCtx = setupHiDpiCanvas(ambientSnowCanvas, cw, 124);\n        if (!ambientSnowSim) ambientSnowSim = createOfficialSnowSim();\n        ambientSnowSim.resize(cw, 124, { x: 11, y: 96, w: hostW + 10 });\n        syncAmbientSnowContext(true);\n        if (ambientSnowCtx) {\n          ambientSnowSim.stepAndDraw(ambientSnowCtx, 0, 0, t.snowOfficial, ambientScope === 'official');\n        }\n      }\n    }\n    if (ambientAnchorCard && ambientAnchorCard.isConnected && ambientFrostCanvas && ambientCornersEl) {\n      const fw = Math.round(ambientCornersEl.clientWidth || ambientAnchorCard.clientWidth || 0);\n      const fh = Math.round(ambientCornersEl.clientHeight || ambientAnchorCard.clientHeight || 0);\n      if (fw > 0 && fh > 0) {\n        const cs = typeof window.getComputedStyle === 'function' ? window.getComputedStyle(ambientAnchorCard) : null;\n        const tr = parseCornerRadius(cs, 'borderTopRightRadius');\n        const bl = parseCornerRadius(cs, 'borderBottomLeftRadius');\n        if (fw !== ambientFrostW || fh !== ambientFrostH || tr !== ambientFrostTopRightR || bl !== ambientFrostBottomLeftR || !ambientFrostCtx || forceRedraw) {\n          ambientFrostW = fw;\n          ambientFrostH = fh;\n          ambientFrostTopRightR = tr;\n          ambientFrostBottomLeftR = bl;\n          ambientFrostCtx = setupHiDpiCanvas(ambientFrostCanvas, fw, fh);\n          ambientFrostDirty = true;\n          if (ambientFrostCtx) {\n            if (reduced) {\n              ambientFrostCanvas.style.transition = 'opacity 220ms ease';\n              ambientFrostCanvas.style.opacity = ambientFrostTarget.toFixed(3);\n              drawOfficialFrost(ambientFrostCtx, fw, fh, 1, tr, bl, t.frostOfficial);\n            } else {\n              ambientFrostCanvas.style.transition = '';\n              ambientFrostCanvas.style.opacity = '1';\n              drawOfficialFrost(ambientFrostCtx, fw, fh, ambientFrostGrow, tr, bl, t.frostOfficial);\n            }\n            ambientFrostDirty = false;\n          }\n        }\n      }\n    }\n  }\n\n  function renderAmbientComposerDeco() {\n    if (!ambientTopEdgeEl || !ambientCornersEl) return;\n    const t = getAmbientPalette();\n    ambientLastPaletteKey = t.key;\n    const eff = ambientMode;\n    ambientTopEdgeEl.setAttribute('data-mode', eff);\n    ambientCornersEl.setAttribute('data-mode', eff);\n    if (eff === 'snow') {\n      if (!ambientSnowCanvas || !ambientSnowCanvas.isConnected) {\n        ambientTopEdgeEl.innerHTML = '';\n        ambientSnowCanvas = document.createElement('canvas');\n        ambientSnowCanvas.id = 'ag-ambient-snow-drift-canvas';\n        ambientSnowCanvas.setAttribute('aria-hidden', 'true');\n        ambientSnowCanvas.setAttribute('data-ag-no-i18n', '1');\n        ambientSnowCanvas.setAttribute('data-ag-no-ctx', '1');\n        ambientSnowCanvas.setAttribute('data-ag-owned', '1');\n        ambientTopEdgeEl.appendChild(ambientSnowCanvas);\n        ambientSnowCtx = null;\n        ambientSnowLastHostW = 0;\n        if (!ambientSnowSim) ambientSnowSim = createOfficialSnowSim();\n      }\n      if (!ambientFrostCanvas || !ambientFrostCanvas.isConnected) {\n        ambientCornersEl.innerHTML = '';\n        ambientFrostCanvas = document.createElement('canvas');\n        ambientFrostCanvas.id = 'ag-ambient-frost-canvas';\n        ambientFrostCanvas.setAttribute('aria-hidden', 'true');\n        ambientFrostCanvas.setAttribute('data-ag-no-i18n', '1');\n        ambientFrostCanvas.setAttribute('data-ag-no-ctx', '1');\n        ambientFrostCanvas.setAttribute('data-ag-owned', '1');\n        ambientCornersEl.appendChild(ambientFrostCanvas);\n        ambientFrostCtx = null;\n        ambientFrostW = 0;\n        ambientFrostH = 0;\n        ambientLastTextLen = readComposerTextLength();\n        ambientFrostTarget = frostTargetFromTextLen(ambientLastTextLen);\n        ambientFrostGrow = ambientFrostTarget;\n      }\n      ambientFrostDirty = true;\n      resizeOfficialSnowAndFrost(true);\n    } else {\n      ambientSnowCanvas = null;\n      ambientSnowCtx = null;\n      ambientSnowSim = null;\n      ambientSnowLastHostW = 0;\n      ambientFrostCanvas = null;\n      ambientFrostCtx = null;\n      ambientFrostW = 0;\n      ambientFrostH = 0;\n      if (eff === 'stardust') {\n        ambientTopEdgeEl.innerHTML = `<div class=\"ag-ambient-aurora\" style=\"background:linear-gradient(90deg,transparent 3%,${t.accent} 28%,${t.gold} 55%,${t.accent} 82%,transparent 97%);filter:blur(0.6px);\"></div>`;\n        const mkStar = (flip) => `<svg viewBox=\"0 0 120 80\" style=\"width:100%;height:100%;display:block;${flip ? 'transform:scaleX(-1)' : ''}\"><defs><radialGradient id=\"agAmbSg${flip}\" cx=\"0%\" cy=\"100%\" r=\"80%\"><stop offset=\"0%\" stop-color=\"${t.accent}\" stop-opacity=\"0.22\"/><stop offset=\"100%\" stop-color=\"${t.accent}\" stop-opacity=\"0\"/></radialGradient></defs><rect width=\"120\" height=\"80\" fill=\"url(#agAmbSg${flip})\"/><circle cx=\"14\" cy=\"64\" r=\"1.4\" fill=\"${t.gold}\" opacity=\"0.8\"/><circle cx=\"28\" cy=\"54\" r=\"1\" fill=\"${t.accent}\" opacity=\"0.75\"/><circle cx=\"42\" cy=\"70\" r=\"1.2\" fill=\"${t.gold}\" opacity=\"0.65\"/><path d=\"M22,67 L24,63 L26,67 Z\" fill=\"${t.gold}\" opacity=\"0.75\"/></svg>`;\n        ambientCornersEl.innerHTML = `<div class=\"ag-ambient-corner-l\">${mkStar(0)}</div><div class=\"ag-ambient-corner-r\">${mkStar(1)}</div>`;\n      } else if (eff === 'sakura') {\n        ambientTopEdgeEl.innerHTML = `<svg viewBox=\"0 0 640 16\" preserveAspectRatio=\"none\" style=\"width:100%;height:100%;display:block\"><ellipse cx=\"48\" cy=\"8\" rx=\"6\" ry=\"2.6\" transform=\"rotate(-12 48 8)\" fill=\"#f9a8d4\" opacity=\"0.9\"/><ellipse cx=\"140\" cy=\"8.5\" rx=\"5.5\" ry=\"2.3\" transform=\"rotate(14 140 8.5)\" fill=\"#fbcfe8\" opacity=\"0.88\"/><ellipse cx=\"268\" cy=\"8\" rx=\"6.5\" ry=\"2.5\" transform=\"rotate(-8 268 8)\" fill=\"#f472b6\" opacity=\"0.75\"/><ellipse cx=\"410\" cy=\"8.5\" rx=\"5\" ry=\"2.2\" transform=\"rotate(18 410 8.5)\" fill=\"#f9a8d4\" opacity=\"0.9\"/><ellipse cx=\"536\" cy=\"8\" rx=\"6\" ry=\"2.4\" transform=\"rotate(-15 536 8)\" fill=\"#fbcfe8\" opacity=\"0.85\"/></svg>`;\n        const mkSak = (flip) => `<svg viewBox=\"0 0 120 80\" style=\"width:100%;height:100%;display:block;${flip ? 'transform:scaleX(-1)' : ''}\"><defs><radialGradient id=\"agAmbPkg${flip}\" cx=\"0%\" cy=\"100%\" r=\"80%\"><stop offset=\"0%\" stop-color=\"#f472b6\" stop-opacity=\"0.20\"/><stop offset=\"100%\" stop-color=\"#f472b6\" stop-opacity=\"0\"/></radialGradient></defs><rect width=\"120\" height=\"80\" fill=\"url(#agAmbPkg${flip})\"/><ellipse cx=\"16\" cy=\"66\" rx=\"5\" ry=\"2.5\" transform=\"rotate(-24 16 66)\" fill=\"#f9a8d4\" opacity=\"0.65\"/><ellipse cx=\"32\" cy=\"72\" rx=\"4\" ry=\"2\" transform=\"rotate(18 32 72)\" fill=\"#fbcfe8\" opacity=\"0.7\"/></svg>`;\n        ambientCornersEl.innerHTML = `<div class=\"ag-ambient-corner-l\">${mkSak(0)}</div><div class=\"ag-ambient-corner-r\">${mkSak(1)}</div>`;\n      } else if (eff === 'autumn') {\n        ambientTopEdgeEl.innerHTML = `<svg viewBox=\"0 0 640 16\" preserveAspectRatio=\"none\" style=\"width:100%;height:100%;display:block\"><ellipse cx=\"72\" cy=\"8.5\" rx=\"6.5\" ry=\"2.6\" transform=\"rotate(-10 72 8.5)\" fill=\"#e06d44\" opacity=\"0.9\"/><ellipse cx=\"196\" cy=\"8\" rx=\"5.5\" ry=\"2.4\" transform=\"rotate(16 196 8)\" fill=\"#f59e0b\" opacity=\"0.88\"/><ellipse cx=\"352\" cy=\"8.5\" rx=\"6\" ry=\"2.5\" transform=\"rotate(-14 352 8.5)\" fill=\"#d97757\" opacity=\"0.88\"/><ellipse cx=\"512\" cy=\"8\" rx=\"6.5\" ry=\"2.4\" transform=\"rotate(11 512 8)\" fill=\"#f59e0b\" opacity=\"0.82\"/></svg>`;\n        const mkAut = (flip) => `<svg viewBox=\"0 0 120 80\" style=\"width:100%;height:100%;display:block;${flip ? 'transform:scaleX(-1)' : ''}\"><defs><radialGradient id=\"agAmbAg${flip}\" cx=\"0%\" cy=\"100%\" r=\"80%\"><stop offset=\"0%\" stop-color=\"#D97757\" stop-opacity=\"0.22\"/><stop offset=\"100%\" stop-color=\"#D97757\" stop-opacity=\"0\"/></radialGradient></defs><rect width=\"120\" height=\"80\" fill=\"url(#agAmbAg${flip})\"/><ellipse cx=\"18\" cy=\"68\" rx=\"5.5\" ry=\"2.6\" transform=\"rotate(-22 18 68)\" fill=\"#e06d44\" opacity=\"0.65\"/><circle cx=\"38\" cy=\"60\" r=\"1.4\" fill=\"#fbbf24\" opacity=\"0.75\"/></svg>`;\n        ambientCornersEl.innerHTML = `<div class=\"ag-ambient-corner-l\">${mkAut(0)}</div><div class=\"ag-ambient-corner-r\">${mkAut(1)}</div>`;\n      }\n    }\n  }\n\n  function unmountAmbientComposer() {\n    detachComposerInputListeners();\n    if (ambientResizeObs) { try { ambientResizeObs.disconnect(); } catch (_) {} ambientResizeObs = null; }\n    if (ambientBgCanvas && ambientScope !== 'fullscreen') { try { ambientBgCanvas.style.display = 'none'; } catch (_) {} }\n    if (ambientTopEdgeEl) { try { ambientTopEdgeEl.remove(); } catch (_) {} ambientTopEdgeEl = null; }\n    if (ambientCornersEl) { try { ambientCornersEl.remove(); } catch (_) {} ambientCornersEl = null; }\n    if (ambientFpCanvas) { try { ambientFpCanvas.remove(); } catch (_) {} ambientFpCanvas = null; ambientFpCtx = null; }\n    ambientSnowCanvas = null;\n    ambientSnowCtx = null;\n    ambientSnowSim = null;\n    ambientSnowLastHostW = 0;\n    ambientFrostCanvas = null;\n    ambientFrostCtx = null;\n    ambientFrostW = 0;\n    ambientFrostH = 0;\n    if (ambientTopHost && ambientTopHost !== ambientAnchorCard) {\n      try { ambientTopHost.removeAttribute('data-ag-ambient-anchor'); } catch (_) {}\n    }\n    if (ambientAnchorCard) {\n      try { ambientAnchorCard.removeAttribute('data-ag-ambient-anchor'); } catch (_) {}\n      ambientAnchorCard = null;\n    }\n    ambientTopHost = null;\n    ambientFootprints = [];\n    ambientSparks = [];\n  }\n\n  function unmountAllAmbient() {\n    if (ambientRafId) { cancelAnimationFrame(ambientRafId); ambientRafId = 0; }\n    if (ambientBgCanvas) { try { ambientBgCanvas.remove(); } catch (_) {} ambientBgCanvas = null; ambientBgCtx = null; }\n    unmountAmbientComposer();\n    ambientParticles = [];\n    try { document.documentElement?.removeAttribute?.('data-ag-ambient-active'); } catch (_) {}\n  }\n\n  function resizeAmbientCanvases() {\n    const dpr = Math.min(window.devicePixelRatio || 1, 2);\n    const hideBgForOfficialSnow = ambientMode === 'snow' && ambientScope === 'official';\n    if (ambientBgCanvas && ambientBgCtx) {\n      if (hideBgForOfficialSnow) {\n        if (ambientBgCanvas.style.display !== 'none') ambientBgCanvas.style.display = 'none';\n      } else {\n        const zr = computeAmbientZoneRect();\n        ambientZoneRect = zr;\n        if (zr.width <= 0 || zr.height <= 0) {\n          if (ambientBgCanvas.style.display !== 'none') ambientBgCanvas.style.display = 'none';\n        } else {\n          if (ambientBgCanvas.style.display !== 'block') ambientBgCanvas.style.display = 'block';\n          const lPx = zr.left + 'px', tPx = zr.top + 'px', wPx = zr.width + 'px', hPx = zr.height + 'px';\n          if (ambientBgCanvas.style.left !== lPx) ambientBgCanvas.style.left = lPx;\n          if (ambientBgCanvas.style.top !== tPx) ambientBgCanvas.style.top = tPx;\n          if (ambientBgCanvas.style.width !== wPx) ambientBgCanvas.style.width = wPx;\n          if (ambientBgCanvas.style.height !== hPx) ambientBgCanvas.style.height = hPx;\n          if (ambientBgCanvas.width !== Math.floor(zr.width * dpr) || ambientBgCanvas.height !== Math.floor(zr.height * dpr)) {\n            ambientBgCanvas.width = Math.max(1, Math.floor(zr.width * dpr));\n            ambientBgCanvas.height = Math.max(1, Math.floor(zr.height * dpr));\n            ambientBgCtx.setTransform(dpr, 0, 0, dpr, 0, 0);\n          }\n        }\n      }\n    }\n    if (ambientMode === 'snow') {\n      resizeOfficialSnowAndFrost(false);\n    }\n    if (ambientFpCanvas && ambientFpCtx && ambientTopHost && ambientTopHost.isConnected) {\n      const r = ambientTopHost.getBoundingClientRect();\n      const fw = Math.max(1, Math.floor(r.width));\n      const fh = 26;\n      if (ambientFpCanvas.width !== Math.floor(fw * dpr) || ambientFpCanvas.height !== Math.floor(fh * dpr)) {\n        ambientFpCanvas.width = Math.max(1, Math.floor(fw * dpr));\n        ambientFpCanvas.height = Math.max(1, Math.floor(fh * dpr));\n        ambientFpCtx.setTransform(dpr, 0, 0, dpr, 0, 0);\n      }\n    }\n  }\n\n  function mountAmbientComposer() {\n    const card = findAmbientComposerCard();\n    if (!card) { unmountAmbientComposer(); return; }\n    const nextTopHost = findAmbientTopHost(card) || card;\n    let needsResizeObserve = false;\n    if (ambientAnchorCard !== card || !ambientCornersEl?.isConnected) {\n      unmountAmbientComposer();\n      ambientAnchorCard = card;\n      card.setAttribute('data-ag-ambient-anchor', '1');\n      ambientCornersEl = document.createElement('div');\n      ambientCornersEl.id = 'ag-ambient-corners';\n      ambientCornersEl.setAttribute('aria-hidden', 'true');\n      ambientCornersEl.setAttribute('data-ag-no-i18n', '1');\n      ambientCornersEl.setAttribute('data-ag-no-ctx', '1');\n      ambientCornersEl.setAttribute('data-ag-owned', '1');\n      card.appendChild(ambientCornersEl);\n      attachComposerInputListeners(card);\n      needsResizeObserve = true;\n    }\n    if (ambientTopHost !== nextTopHost || !ambientTopEdgeEl?.isConnected || !ambientFpCanvas?.isConnected) {\n      if (ambientTopEdgeEl) { try { ambientTopEdgeEl.remove(); } catch (_) {} ambientTopEdgeEl = null; }\n      if (ambientFpCanvas) { try { ambientFpCanvas.remove(); } catch (_) {} ambientFpCanvas = null; ambientFpCtx = null; }\n      ambientSnowCanvas = null;\n      ambientSnowCtx = null;\n      ambientSnowLastHostW = 0;\n      if (ambientTopHost && ambientTopHost !== ambientAnchorCard) {\n        try { ambientTopHost.removeAttribute('data-ag-ambient-anchor'); } catch (_) {}\n      }\n      ambientTopHost = nextTopHost;\n      ambientTopHost.setAttribute('data-ag-ambient-anchor', '1');\n\n      ambientTopEdgeEl = document.createElement('div');\n      ambientTopEdgeEl.id = 'ag-ambient-top-edge';\n      ambientTopEdgeEl.setAttribute('aria-hidden', 'true');\n      ambientTopEdgeEl.setAttribute('data-ag-no-i18n', '1');\n      ambientTopEdgeEl.setAttribute('data-ag-no-ctx', '1');\n      ambientTopEdgeEl.setAttribute('data-ag-owned', '1');\n      ambientTopHost.appendChild(ambientTopEdgeEl);\n\n      ambientFpCanvas = document.createElement('canvas');\n      ambientFpCanvas.id = 'ag-ambient-footprints-canvas';\n      ambientFpCanvas.setAttribute('aria-hidden', 'true');\n      ambientFpCanvas.setAttribute('data-ag-no-i18n', '1');\n      ambientFpCanvas.setAttribute('data-ag-no-ctx', '1');\n      ambientFpCanvas.setAttribute('data-ag-owned', '1');\n      ambientTopHost.appendChild(ambientFpCanvas);\n      ambientFpCtx = typeof ambientFpCanvas.getContext === 'function' ? ambientFpCanvas.getContext('2d') : null;\n      ambientFootprints = [];\n      ambientSparks = [];\n      needsResizeObserve = true;\n      renderAmbientComposerDeco();\n      resizeAmbientCanvases();\n    }\n    if (needsResizeObserve && typeof ResizeObserver === 'function') {\n      if (ambientResizeObs) { try { ambientResizeObs.disconnect(); } catch (_) {} }\n      ambientResizeObs = new ResizeObserver(() => {\n        if (!ambientDisposed && ambientMode !== 'off') resizeAmbientCanvases();\n      });\n      if (ambientAnchorCard) ambientResizeObs.observe(ambientAnchorCard);\n      if (ambientTopHost && ambientTopHost !== ambientAnchorCard) ambientResizeObs.observe(ambientTopHost);\n    }\n  }\n\n  function tickAmbient(ts) {\n    ambientRafId = 0;\n    if (ambientDisposed || ambientMode === 'off' || document.hidden) return;\n    const dtMs = ambientLastTs > 0 ? Math.min(100, ts - ambientLastTs) : 16;\n    const dtSec = dtMs / 1000;\n    ambientLastTs = ts;\n    const t = getAmbientPalette();\n    if (t.key !== ambientLastPaletteKey) renderAmbientComposerDeco();\n\n    const eff = ambientMode;\n    resizeAmbientCanvases();\n\n    if (eff === 'snow') {\n      // Check input text length (catches programmatic clears / send resets even without keyup)\n      handleComposerTextCheck();\n\n      // 1. Official Procedural Corner Frost melt / regrow interpolation\n      if (ambientFrostCtx && ambientFrostW > 0 && ambientFrostH > 0) {\n        const diff = ambientFrostTarget - ambientFrostGrow;\n        if (Math.abs(diff) > 0.003) {\n          ambientFrostGrow += diff * Math.min(1, Math.min(0.05, dtSec) * (diff > 0 ? 1.1 : 3.4));\n          drawOfficialFrost(ambientFrostCtx, ambientFrostW, ambientFrostH, ambientFrostGrow, ambientFrostTopRightR, ambientFrostBottomLeftR, t.frostOfficial);\n          ambientFrostDirty = false;\n        } else if (ambientFrostDirty || ambientFrostGrow !== ambientFrostTarget) {\n          ambientFrostGrow = ambientFrostTarget;\n          drawOfficialFrost(ambientFrostCtx, ambientFrostW, ambientFrostH, ambientFrostGrow, ambientFrostTopRightR, ambientFrostBottomLeftR, t.frostOfficial);\n          ambientFrostDirty = false;\n        }\n      }\n\n      // 2. Official Snow Drift + Snowflakes (official scope draws flakes directly on drift canvas; column/fullscreen draws flakes on bg canvas and deposits onto drift)\n      const useOfficialSingleCanvas = ambientScope === 'official';\n      if (ambientSnowSim && ambientSnowCtx) {\n        ambientSnowSim.stepAndDraw(ambientSnowCtx, ts / 1000, dtSec, t.snowOfficial, useOfficialSingleCanvas);\n      }\n      if (!useOfficialSingleCanvas && ambientBgCanvas && ambientBgCtx) {\n        const zr = ambientZoneRect;\n        const w = zr.width || 0;\n        const h = zr.height || 0;\n        const hy = zr.horizonY || 101;\n        if (w > 0 && h > 0) {\n          ambientBgCtx.clearRect(0, 0, w, h);\n          const sp = t.snowOfficial;\n          const ctxFrac = ambientSnowSim ? ambientSnowSim.getContextFraction() : 0;\n          const baseCount = Math.round(20 + 24 * Math.pow(clamp01(ctxFrac), 1.5));\n          const hostRect = (ambientTopHost && ambientTopHost.isConnected) ? ambientTopHost.getBoundingClientRect() : null;\n          const refW = hostRect && hostRect.width > 80 ? (hostRect.width + 32) : 640;\n          const areaScale = zr.fullscreen\n            ? Math.min(2.6, Math.max(1.2, (w * h) / (refW * 320)))\n            : Math.min(1.8, Math.max(1.0, w / refW));\n          const activeCount = Math.min(ambientParticles.length, Math.max(18, Math.round(baseCount * areaScale)));\n          const timeSec = ts / 1000;\n          const maxFall = zr.fullscreen ? h + 14 : (hy + 23);\n          ambientBgCtx.fillStyle = `rgb(${sp.flakeRgb})`;\n          for (let i = 0; i < activeCount; i++) {\n            const p = ambientParticles[i];\n            const prevY = p.y;\n            p.y += p.vy * dtSec;\n            p.x += Math.sin(timeSec * p.sw + p.ph) * 7 * dtSec;\n            // Deposit onto official snow drift when crossing top of composer\n            if (hostRect && ambientSnowSim) {\n              const sx = zr.left + p.x;\n              const sy = zr.top + p.y;\n              const prevSy = zr.top + prevY;\n              const relHostX = sx - hostRect.left;\n              if (relHostX > 3 && relHostX < hostRect.width - 3) {\n                const surf = ambientSnowSim.getRidgeSurfaceOffset(relHostX);\n                if (surf.valid) {\n                  const surfScreenY = hostRect.top - 5 + surf.drop - surf.height;\n                  if (prevSy < surfScreenY && sy >= surfScreenY) {\n                    ambientSnowSim.depositAtHostX(relHostX, p.r);\n                    ambientParticles[i] = makeAmbientParticle('snow', w, hy, false);\n                    continue;\n                  }\n                }\n              }\n            }\n            if (p.y > maxFall || p.x > w + 12 || p.x < -12) {\n              ambientParticles[i] = makeAmbientParticle('snow', w, hy, false);\n              continue;\n            }\n            const fadeTop = clamp01(p.y / 22);\n            const fadeBot = zr.fullscreen ? 1 : (p.y > hy - 1 ? clamp01(1 - (p.y - (hy - 1)) / 18) : 1);\n            const alpha = p.alpha * sp.flakeAlphaScale * fadeTop * fadeBot;\n            if (alpha > 0.01) {\n              ambientBgCtx.globalAlpha = clamp01(alpha);\n              ambientBgCtx.beginPath();\n              ambientBgCtx.arc(p.x, p.y, p.r, 0, Math.PI * 2);\n              ambientBgCtx.fill();\n            }\n          }\n          ambientBgCtx.globalAlpha = 1;\n        }\n      }\n    } else if (ambientBgCanvas && ambientBgCtx) {\n      const zr = ambientZoneRect;\n      const w = zr.width || 0;\n      const h = zr.height || 0;\n      const hy = zr.horizonY || 101;\n      if (w > 0 && h > 0) {\n        ambientBgCtx.clearRect(0, 0, w, h);\n        const maxFall = zr.fullscreen ? h + 14 : (hy + 23);\n        for (let i = 0; i < ambientParticles.length; i++) {\n          const p = ambientParticles[i];\n          p.phase += 0.018;\n          p.x += p.vx + Math.sin(p.phase) * 0.24;\n          p.y += p.vy;\n          p.rot += p.vrot;\n          if (eff === 'stardust' && p.y < -8) ambientParticles[i] = makeAmbientParticle(eff, w, hy, false);\n          else if (eff !== 'stardust' && (p.y > maxFall || p.x > w + 16 || p.x < -16)) ambientParticles[i] = makeAmbientParticle(eff, w, hy, false);\n\n          const edgeFade = zr.fullscreen\n            ? Math.min(1, Math.max(0, p.y / 22))\n            : (Math.min(1, Math.max(0, p.y / 22)) * (p.y > hy + 4 ? Math.max(0, 1 - (p.y - (hy + 4)) / 18) : 1));\n          if (edgeFade <= 0.01) continue;\n          ambientBgCtx.save();\n          if (eff === 'stardust') {\n            const pulse = 0.45 + 0.55 * Math.abs(Math.sin(p.phase * 1.3));\n            const col = p.hue > 0.45 ? t.gold : t.accent;\n            ambientBgCtx.fillStyle = col;\n            ambientBgCtx.globalAlpha = p.alpha * pulse * edgeFade;\n            ambientBgCtx.beginPath();\n            ambientBgCtx.arc(p.x, p.y, p.r * 0.65, 0, Math.PI * 2);\n            ambientBgCtx.fill();\n            ambientBgCtx.globalAlpha = p.alpha * pulse * edgeFade * 0.24;\n            ambientBgCtx.beginPath();\n            ambientBgCtx.arc(p.x, p.y, p.r * 1.85, 0, Math.PI * 2);\n            ambientBgCtx.fill();\n          } else if (eff === 'sakura') {\n            ambientBgCtx.translate(p.x, p.y);\n            ambientBgCtx.rotate(p.rot);\n            ambientBgCtx.fillStyle = p.hue > 0.5 ? '#f9a8d4' : '#fbcfe8';\n            ambientBgCtx.globalAlpha = p.alpha * edgeFade * 0.9;\n            const sz = p.r * 1.35;\n            ambientBgCtx.beginPath();\n            ambientBgCtx.moveTo(0, -sz * 0.55);\n            ambientBgCtx.quadraticCurveTo(sz, -sz * 0.65, sz, 0);\n            ambientBgCtx.quadraticCurveTo(sz, sz * 0.65, 0, sz * 0.55);\n            ambientBgCtx.quadraticCurveTo(-sz * 0.9, sz * 0.5, -sz * 0.7, 0);\n            ambientBgCtx.quadraticCurveTo(-sz * 0.9, -sz * 0.5, 0, -sz * 0.55);\n            ambientBgCtx.fill();\n          } else if (eff === 'autumn') {\n            ambientBgCtx.translate(p.x, p.y);\n            ambientBgCtx.rotate(p.rot);\n            ambientBgCtx.fillStyle = p.hue > 0.6 ? '#f59e0b' : (p.hue > 0.25 ? '#e06d44' : '#D97757');\n            ambientBgCtx.globalAlpha = p.alpha * edgeFade * 0.9;\n            const sz = p.r * 1.4;\n            ambientBgCtx.beginPath();\n            ambientBgCtx.moveTo(-sz, 0);\n            ambientBgCtx.quadraticCurveTo(0, -sz * 0.85, sz, 0);\n            ambientBgCtx.quadraticCurveTo(0, sz * 0.85, -sz, 0);\n            ambientBgCtx.fill();\n          }\n          ambientBgCtx.restore();\n        }\n      }\n    }\n\n    // Track real pixel pets (.ag-v2-mascot-actor & mini crabs) and stamp footprints on ambientTopHost\n    if (ambientTopHost && ambientTopHost.isConnected && ambientFpCanvas && ambientFpCtx) {\n      const cardRect = ambientTopHost.getBoundingClientRect();\n      const fw = Math.max(1, cardRect.width);\n      ambientFpCtx.clearRect(0, 0, fw, 26);\n      const actors = ambientTopHost.querySelectorAll('.ag-cs-dual-stage .ag-v2-mascot-actor, .ag-cs-dual-stage .ag-v2-mini-crab-canvas');\n      for (let i = 0; i < actors.length; i++) {\n        const act = actors[i];\n        const ar = act.getBoundingClientRect();\n        if (!ar || ar.width < 12 || Math.abs(ar.bottom - cardRect.top) > 30) continue;\n        const relX = ar.left + ar.width * 0.5 - cardRect.left;\n        if (relX < 6 || relX > fw - 6) continue;\n        let tr = petTrackMap.get(act);\n        if (!tr) {\n          tr = { lastX: relX, parity: 0 };\n          petTrackMap.set(act, tr);\n        } else if (Math.abs(relX - tr.lastX) >= 11) {\n          const dir = relX >= tr.lastX ? 1 : -1;\n          tr.lastX = relX;\n          tr.parity = 1 - tr.parity;\n          let fy = 15 + tr.parity * 2;\n          if (eff === 'snow' && ambientSnowSim) {\n            const surf = ambientSnowSim.getRidgeSurfaceOffset(relX);\n            if (surf.valid) {\n              fy = Math.max(3, Math.min(20, Math.round(11 + surf.drop - surf.height * 0.55) + tr.parity));\n              if (Math.random() < 0.65) ambientSnowSim.spawnPetKick(relX, dir);\n            }\n          }\n          ambientFootprints.push({ x: relX, y: fy, dir, life: 1.0 });\n          if (eff !== 'snow' && Math.random() < 0.6) {\n            ambientSparks.push({\n              x: relX,\n              y: fy,\n              vx: -dir * (0.25 + Math.random() * 0.5),\n              vy: -(0.3 + Math.random() * 0.55),\n              life: 1.0,\n              color: eff === 'sakura' ? '#f9a8d4' : (eff === 'stardust' ? t.gold : '#f59e0b')\n            });\n          }\n        }\n      }\n\n      for (let i = ambientFootprints.length - 1; i >= 0; i--) {\n        const fp = ambientFootprints[i];\n        fp.life -= dtMs / 3600;\n        if (fp.life <= 0) { ambientFootprints.splice(i, 1); continue; }\n        const a = Math.min(1, fp.life * 1.25);\n        ambientFpCtx.save();\n        if (eff === 'snow') {\n          ambientFpCtx.globalAlpha = a * 0.72;\n          ambientFpCtx.fillStyle = t.footprintMain;\n          ambientFpCtx.fillRect(Math.round(fp.x), Math.round(fp.y), 3, 2);\n          ambientFpCtx.fillRect(Math.round(fp.x + (fp.dir > 0 ? 3 : -2)), Math.round(fp.y - 1), 2, 1);\n          ambientFpCtx.fillStyle = '#ffffff';\n          ambientFpCtx.globalAlpha = a * 0.42;\n          ambientFpCtx.fillRect(Math.round(fp.x), Math.round(fp.y + 2), 3, 1);\n        } else if (eff === 'stardust') {\n          ambientFpCtx.globalAlpha = a * 0.85;\n          ambientFpCtx.fillStyle = t.gold;\n          ambientFpCtx.fillRect(Math.round(fp.x), Math.round(fp.y), 3, 2);\n          ambientFpCtx.globalAlpha = a * 0.45;\n          ambientFpCtx.fillStyle = t.accent;\n          ambientFpCtx.fillRect(Math.round(fp.x - 1), Math.round(fp.y - 1), 5, 1);\n        } else if (eff === 'sakura') {\n          ambientFpCtx.globalAlpha = a * 0.82;\n          ambientFpCtx.fillStyle = '#f472b6';\n          ambientFpCtx.fillRect(Math.round(fp.x), Math.round(fp.y), 3, 2);\n          ambientFpCtx.fillStyle = '#fbcfe8';\n          ambientFpCtx.fillRect(Math.round(fp.x + 2), Math.round(fp.y - 1), 2, 1);\n        } else {\n          ambientFpCtx.globalAlpha = a * 0.85;\n          ambientFpCtx.fillStyle = '#f59e0b';\n          ambientFpCtx.fillRect(Math.round(fp.x), Math.round(fp.y), 3, 2);\n          ambientFpCtx.fillStyle = '#D97757';\n          ambientFpCtx.fillRect(Math.round(fp.x - 1), Math.round(fp.y + 1), 2, 1);\n        }\n        ambientFpCtx.restore();\n      }\n\n      for (let i = ambientSparks.length - 1; i >= 0; i--) {\n        const s = ambientSparks[i];\n        s.x += s.vx;\n        s.y += s.vy;\n        s.life -= 0.036;\n        if (s.life <= 0) { ambientSparks.splice(i, 1); continue; }\n        ambientFpCtx.globalAlpha = s.life * 0.85;\n        ambientFpCtx.fillStyle = s.color;\n        ambientFpCtx.fillRect(Math.round(s.x), Math.round(s.y), 2, 2);\n      }\n      ambientFpCtx.globalAlpha = 1;\n    }\n\n    ambientRafId = requestAnimationFrame(tickAmbient);\n  }\n\n  function syncAmbientEffect(forceReinit = false) {\n    if (ambientDisposed) return;\n    const eff = ambientMode;\n    syncAmbientActiveAttr();\n    if (eff === 'off') {\n      unmountAllAmbient();\n      return;\n    }\n    if (!ambientBgCanvas && document.body) {\n      ambientBgCanvas = document.createElement('canvas');\n      ambientBgCanvas.id = 'ag-ambient-bg-canvas';\n      ambientBgCanvas.setAttribute('aria-hidden', 'true');\n      ambientBgCanvas.setAttribute('data-ag-no-i18n', '1');\n      ambientBgCanvas.setAttribute('data-ag-no-ctx', '1');\n      ambientBgCanvas.setAttribute('data-ag-owned', '1');\n      document.body.appendChild(ambientBgCanvas);\n      ambientBgCtx = typeof ambientBgCanvas.getContext === 'function' ? ambientBgCanvas.getContext('2d') : null;\n      resizeAmbientCanvases();\n      forceReinit = true;\n    }\n    mountAmbientComposer();\n    renderAmbientComposerDeco();\n    resizeAmbientCanvases();\n    if (eff === 'snow') syncAmbientSnowContext(forceReinit);\n    if (forceReinit || !ambientParticles.length) {\n      const cnt = eff === 'snow' ? 110 : (AMBIENT_COUNTS[eff] || 28);\n      const w = ambientZoneRect.width || window.innerWidth || 900;\n      const hy = ambientZoneRect.horizonY || 101;\n      ambientParticles = Array.from({ length: cnt }, () => makeAmbientParticle(eff, w, hy, true));\n      ambientFootprints = [];\n      ambientSparks = [];\n    }\n    const reduced = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;\n    if (!reduced && !ambientRafId && !document.hidden) {\n      ambientLastTs = 0;\n      ambientRafId = requestAnimationFrame(tickAmbient);\n    }\n  }\n\n  function scheduleAmbientSync() {\n    if (ambientDisposed || ambientSyncTimer || ambientMode === 'off') return;\n    ambientSyncTimer = setTimeout(() => {\n      ambientSyncTimer = null;\n      mountAmbientComposer();\n      if (ambientMode === 'snow') syncAmbientSnowContext(false);\n    }, 120);\n  }\n\n  const onAmbientPrefsSync = (ev) => {\n    try {\n      const p = typeof ev.detail === 'string' ? JSON.parse(ev.detail) : ev.detail;\n      const cur = getPrefs();\n      const next = normalizeAmbient(p && typeof p.ambient === 'string' ? p.ambient : cur.ambient);\n      const nextScope = normalizeAmbientScope(p && typeof p.ambientScope === 'string' ? p.ambientScope : cur.ambientScope);\n      if (next !== ambientMode || nextScope !== ambientScope) {\n        ambientMode = next;\n        ambientScope = nextScope;\n        syncAmbientEffect(true);\n      }\n    } catch (_) {}\n  };\n  const onAmbientMetricsSync = () => {\n    if (ambientMode === 'snow' && !ambientDisposed) {\n      syncAmbientSnowContext(false);\n    }\n  };\n  const onAmbientVisibility = () => {\n    if (!document.hidden && ambientMode !== 'off' && !ambientRafId && !ambientDisposed) {\n      ambientLastTs = 0;\n      const reduced = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;\n      if (!reduced) ambientRafId = requestAnimationFrame(tickAmbient);\n    } else if (document.hidden && ambientSnowSim) {\n      ambientSnowSim.clearPuffs();\n    }\n  };\n  const onAmbientResize = () => {\n    if (ambientMode !== 'off') resizeAmbientCanvases();\n  };\n  document.addEventListener('__ag_v10_addon_prefs_sync', onAmbientPrefsSync);\n  document.addEventListener('__ag_v10_metrics_sync', onAmbientMetricsSync);\n  document.addEventListener('visibilitychange', onAmbientVisibility);\n  window.addEventListener('resize', onAmbientResize);\n\n  if (typeof MutationObserver === 'function' && document.body) {\n    ambientObs = new MutationObserver((muts) => {\n      if (ambientMode === 'off') return;\n      for (let i = 0; i < muts.length; i++) {\n        const m = muts[i];\n        if (m.type === 'attributes') {\n          if (m.target === document.documentElement || m.target === document.body) {\n            renderAmbientComposerDeco();\n            return;\n          }\n        }\n        const t = m.target;\n        if (t && typeof t.closest === 'function' && t.closest('#ag-ambient-top-edge, #ag-ambient-corners, #ag-ambient-footprints-canvas, .ag-cs-crab, [data-testid=\"autoscroll-viewport\"]')) continue;\n        scheduleAmbientSync();\n        return;\n      }\n    });\n    ambientObs.observe(document.documentElement, { attributes: true, attributeFilter: ['class', 'data-ag-theme-mode', 'data-ag-preset', 'data-ag-dark-preset'] });\n    ambientObs.observe(document.body, { childList: true, subtree: true });\n  }\n  syncAmbientEffect(true);\n  cleanups.push(() => {\n    ambientDisposed = true;\n    if (ambientSyncTimer) { clearTimeout(ambientSyncTimer); ambientSyncTimer = null; }\n    if (ambientObs) { try { ambientObs.disconnect(); } catch (_) {} ambientObs = null; }\n    document.removeEventListener('__ag_v10_addon_prefs_sync', onAmbientPrefsSync);\n    document.removeEventListener('__ag_v10_metrics_sync', onAmbientMetricsSync);\n    document.removeEventListener('visibilitychange', onAmbientVisibility);\n    window.removeEventListener('resize', onAmbientResize);\n    unmountAllAmbient();\n  });\n\n  // \u2500\u2500 6. Gemini Neko Assistant & Context Deep Observer (MIT Rewrite) \u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\n  (function initNekoAndObserver() {\n    const NEKO_STYLE_ID = 'ag-neko-observer-css';\n    const NEKO_ROOT_ID = 'ag-neko-pet-root';\n    const OBS_MODAL_ID = 'ag-context-observer-modal';\n    const REVIEW_AUTO_HIDE_MS = 4000;\n    const AUDIO_IDLE_MS = 60000;\n    const RELEASE_LEAD_MS = 28;\n    const FRAME_KEYS = ['idle', 'eat', 'grin', 'xd', 'wait'];\n\n    const BUILTIN_DIALOGUES = [\n      '\u597d\u732b\u732b... \u2665',\n      '\u4eca\u5929\u4e5f\u8981\u4e00\u8d77\u5199\u5389\u5bb3\u7684\u4ee3\u7801\u55b5\uff01',\n      '\u4e0a\u4e0b\u6587\u624d\u5360 {ctx_pct}%\uff0c\u672c\u55b5\u8fd8\u5f88\u6709\u7cbe\u795e\u55b5\uff01',\n      '\u5f53\u524d\u5728\u7528 {model}\uff0c\u6709\u9700\u8981\u968f\u65f6\u53eb\u672c\u55b5\uff5e',\n      '\u5403\u9971\u5927\u7c73\u5c31\u7ee7\u7eed\u5e72\u6d3b\u55b5\uff01',\n      '\u4e0d\u77e5\u9053\u7528\u6237\u6709\u4ec0\u4e48\u7528\u2026\u53cd\u6b63\u672c\u55b5\u5f88\u53ef\u7231\u55b5\uff01',\n      '\u522b\u6233\u592a\u7528\u529b\u5566\u2026\u2026\u4f1a\u53d8\u7b28\u7684\u55b5 ><',\n      '\u53f3\u952e\u70b9\u6211\u53ef\u4ee5\u6253\u5f00\u300c\u4e0a\u4e0b\u6587\u6df1\u5ea6\u89c2\u5bdf\u7a97\u300d\u548c\u6302\u4ef6\u8bbe\u7f6e\u55b5\uff5e'\n    ];\n\n    const NEKO_CSS = `\n#${NEKO_ROOT_ID} {\n  position: fixed;\n  right: 0;\n  bottom: 0;\n  width: var(--gn-size, 112px);\n  height: var(--gn-size, 112px);\n  z-index: 2147483643;\n  pointer-events: none;\n  user-select: none;\n  -webkit-app-region: no-drag;\n  transition: left 0.28s cubic-bezier(0.22, 1, 0.36, 1), top 0.28s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.2s ease;\n  font-family: var(--font-sans, -apple-system, BlinkMacSystemFont, \"PingFang SC\", sans-serif);\n}\n#${NEKO_ROOT_ID}.is-panel-open { z-index: 2147483647; }\n#${NEKO_ROOT_ID}.is-dragging, #${NEKO_ROOT_ID}.is-resizing { transition: none !important; }\n#${NEKO_ROOT_ID} * { box-sizing: border-box; -webkit-app-region: no-drag; }\n#${NEKO_ROOT_ID} .gn-stage { position: relative; width: 100%; height: 100%; pointer-events: none; }\n#${NEKO_ROOT_ID} .gn-avatar-btn {\n  position: relative; width: 100%; height: 100%; padding: 0; border: 0; background: transparent;\n  pointer-events: auto; cursor: grab; outline: none !important; -webkit-tap-highlight-color: transparent;\n}\n#${NEKO_ROOT_ID} .gn-avatar-btn:focus, #${NEKO_ROOT_ID} .gn-avatar-btn:focus-visible { outline: none !important; box-shadow: none !important; }\n#${NEKO_ROOT_ID}.is-dragging .gn-avatar-btn { cursor: grabbing; }\n#${NEKO_ROOT_ID} .gn-avatar-flip {\n  width: 100%; height: 100%; transform-origin: 50% 100%;\n  transition: transform 0.24s cubic-bezier(0.34, 1.56, 0.64, 1); pointer-events: none;\n}\n#${NEKO_ROOT_ID}.is-top .gn-avatar-flip { transform-origin: 50% 0%; }\n#${NEKO_ROOT_ID}.is-left .gn-avatar-flip { transform: scaleX(-1); }\n#${NEKO_ROOT_ID} .gn-avatar-btn.is-pressed .gn-avatar-flip {\n  transform: scaleX(1.06) scaleY(0.87) !important; transition: transform 0.07s ease-out !important;\n}\n#${NEKO_ROOT_ID}.is-left .gn-avatar-btn.is-pressed .gn-avatar-flip {\n  transform: scaleX(-1.06) scaleY(0.87) !important;\n}\n#${NEKO_ROOT_ID} .gn-avatar-anim { width: 100%; height: 100%; position: relative; pointer-events: none; animation: agGnFloat 4.4s ease-in-out infinite; }\n#${NEKO_ROOT_ID}[data-pose=\"eat\"] .gn-avatar-anim { animation: agGnEat 0.68s ease-in-out infinite; }\n#${NEKO_ROOT_ID}[data-pose=\"xd\"] .gn-avatar-anim { animation: agGnPoke 0.38s ease-out; }\n#${NEKO_ROOT_ID}[data-pose=\"grin\"] .gn-avatar-anim { animation: agGnGrin 0.55s ease-in-out infinite; }\n#${NEKO_ROOT_ID}[data-pose=\"wait\"] .gn-avatar-anim { animation: agGnWait 0.9s ease-in-out infinite; }\n@keyframes agGnFloat { 0%,100%{transform:translateY(0)} 50%{transform:translateY(-2.5px)} }\n@keyframes agGnEat { 0%,100%{transform:translateY(0) scale(1,1)} 35%{transform:translateY(1px) scale(1.02,0.98)} 70%{transform:translateY(-2px) scale(0.99,1.02)} }\n@keyframes agGnPoke { 0%{transform:scale(1.04,0.94) rotate(-2deg)} 45%{transform:scale(0.97,1.04) rotate(2deg)} 100%{transform:scale(1,1) rotate(0)} }\n@keyframes agGnGrin { 0%,100%{transform:translateY(0) rotate(-1deg)} 50%{transform:translateY(-3px) rotate(1.5deg)} }\n@keyframes agGnWait { 0%,100%{transform:translateY(0) rotate(0)} 25%{transform:translateY(-3.5px) rotate(-1.6deg)} 50%{transform:translateY(0) rotate(0)} 75%{transform:translateY(-2.5px) rotate(1.6deg)} }\n#${NEKO_ROOT_ID} .gn-frame {\n  position: absolute; inset: 0; width: 100%; height: 100%; object-fit: contain; object-position: bottom right;\n  opacity: 0; pointer-events: none; -webkit-user-drag: none; user-select: none;\n}\n#${NEKO_ROOT_ID} .gn-frame.is-active { opacity: 1; }\n\n#${NEKO_ROOT_ID} .gn-thought-wrap {\n  position: absolute; bottom: calc(100% - 4px); right: 12px;\n  width: min(calc(222px * var(--gn-bubble-scale, 1)), calc(100vw - 24px));\n  height: calc(152px * var(--gn-bubble-scale, 1));\n  pointer-events: none; opacity: 0; transform: translateY(8px) scale(0.92); transform-origin: 76% 96%;\n  transition: opacity 0.2s ease, transform 0.22s cubic-bezier(0.34, 1.4, 0.64, 1), width 0.16s ease, height 0.16s ease;\n  z-index: 9;\n}\n#${NEKO_ROOT_ID}.is-left .gn-thought-wrap { right: auto; left: 12px; transform-origin: 24% 96%; }\n#${NEKO_ROOT_ID}.is-top .gn-thought-wrap { bottom: auto; top: calc(100% - 4px); transform: translateY(-8px) scale(0.92); transform-origin: 76% 4%; }\n#${NEKO_ROOT_ID}.is-top.is-left .gn-thought-wrap { transform-origin: 24% 4%; }\n#${NEKO_ROOT_ID}.is-bubble-open .gn-thought-wrap { opacity: 1; transform: translateY(0) scale(1); }\n#${NEKO_ROOT_ID}.is-panel-open .gn-thought-wrap,\n#${NEKO_ROOT_ID}.is-panel-open .gn-thought-hit { opacity: 0 !important; pointer-events: none !important; }\n#${NEKO_ROOT_ID}.is-bubble-passthrough .gn-thought-wrap,\n#${NEKO_ROOT_ID}.is-bubble-passthrough .gn-thought-wrap *,\n#${NEKO_ROOT_ID}.is-bubble-passthrough .gn-thought-hit { pointer-events: none !important; cursor: default !important; }\n#${NEKO_ROOT_ID} .gn-thought-svg {\n  width: 100%; height: 100%; display: block; overflow: visible; pointer-events: none;\n  filter: drop-shadow(0 8px 20px rgba(15, 23, 42, 0.22)); transition: transform 0.25s ease;\n}\n#${NEKO_ROOT_ID}.is-left .gn-thought-svg { transform: scaleX(-1); }\n#${NEKO_ROOT_ID}.is-top .gn-thought-svg { transform: scaleY(-1); }\n#${NEKO_ROOT_ID}.is-top.is-left .gn-thought-svg { transform: scale(-1, -1); }\n#${NEKO_ROOT_ID}.is-review-alert .gn-thought-svg ellipse { stroke: #d97706; }\n#${NEKO_ROOT_ID} .gn-thought-hit {\n  position: absolute; left: 8%; top: 5%; width: 84%; height: 65%; border-radius: 999px;\n  pointer-events: none; cursor: pointer; display: flex; flex-direction: column;\n  align-items: center; justify-content: center; text-align: center;\n  padding: calc(14px * var(--gn-bubble-scale, 1)) calc(12px * var(--gn-bubble-scale, 1)) calc(2px * var(--gn-bubble-scale, 1));\n  overflow: hidden; transition: opacity 0.12s ease;\n}\n#${NEKO_ROOT_ID}.is-bubble-open .gn-thought-hit { pointer-events: auto; }\n#${NEKO_ROOT_ID}.is-top .gn-thought-hit { top: 30%; }\n#${NEKO_ROOT_ID} .gn-thought-hit.is-fading { opacity: 0; }\n.gn-th-label { font-size: calc(11px * var(--gn-bubble-scale, 1) * var(--gn-bubble-font-scale, 1)); font-weight: 700; color: #3b4b8c; line-height: 1.2; }\n.gn-th-proj { font-size: calc(14px * var(--gn-bubble-scale, 1) * var(--gn-bubble-font-scale, 1)); font-weight: 900; color: #b45309; line-height: 1.25; max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }\n.gn-th-sub { font-size: calc(10px * var(--gn-bubble-scale, 1) * var(--gn-bubble-font-scale, 1)); font-weight: 600; color: #5b6b88; line-height: 1.25; }\n.gn-th-line {\n  font-size: calc(13px * var(--gn-bubble-scale, 1) * var(--gn-bubble-font-scale, 1)); font-weight: 800; color: #33418c; line-height: 1.35;\n  word-break: break-word; max-width: 100%; display: -webkit-box; -webkit-line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden;\n}\n.gn-th-hint { margin-top: 3px; font-size: calc(9px * var(--gn-bubble-scale, 1) * var(--gn-bubble-font-scale, 1)); color: #94a3b8; font-weight: 600; }\n\n#${NEKO_ROOT_ID} .gn-panel {\n  position: absolute; bottom: calc(100% + 6px); right: 8px; width: 304px; max-width: calc(100vw - 20px);\n  max-height: min(76vh, 540px); overflow-y: auto; padding: 11px 12px; border-radius: 14px;\n  background: var(--popover, var(--card, #181a24)); color: var(--foreground, #f8fafc);\n  border: 1px solid color-mix(in srgb, var(--border, rgba(167, 139, 250, 0.35)) 80%, #8b5cf6 20%);\n  box-shadow: 0 18px 44px rgba(0, 0, 0, 0.44); backdrop-filter: blur(16px); z-index: 12;\n  opacity: 0; visibility: hidden; pointer-events: none; transform: translateY(8px) scale(0.97);\n  transition: opacity 0.18s ease, transform 0.18s ease, visibility 0.18s ease;\n}\n#${NEKO_ROOT_ID}.is-left .gn-panel { right: auto; left: 8px; }\n#${NEKO_ROOT_ID}.is-top .gn-panel { bottom: auto; top: calc(100% + 6px); transform: translateY(-8px) scale(0.97); }\n#${NEKO_ROOT_ID}.is-panel-open .gn-panel { opacity: 1; visibility: visible; pointer-events: auto; transform: translateY(0) scale(1); }\n.gn-card-head { display: flex; align-items: center; justify-content: space-between; gap: 6px; padding-bottom: 8px; border-bottom: 1px solid color-mix(in srgb, var(--border, rgba(255,255,255,0.12)) 85%, transparent); }\n.gn-card-title { display: flex; align-items: center; gap: 6px; font-size: 12.5px; font-weight: 800; min-width: 0; }\n.gn-state-tag { font-size: 10px; font-weight: 700; padding: 1px 6px; border-radius: 999px; background: rgba(139,92,246,0.18); color: color-mix(in srgb, #8b5cf6 60%, var(--foreground, #e9d5ff)); border: 1px solid rgba(139,92,246,0.38); white-space: nowrap; }\n.gn-state-tag.is-eat { background: rgba(245,158,11,0.18); color: color-mix(in srgb, #f59e0b 68%, var(--foreground, #fef3c7)); border-color: rgba(245,158,11,0.42); }\n.gn-state-tag.is-xd { background: rgba(236,72,153,0.18); color: color-mix(in srgb, #ec4899 68%, var(--foreground, #fce7f3)); border-color: rgba(236,72,153,0.42); }\n.gn-state-tag.is-grin { background: rgba(16,185,129,0.18); color: color-mix(in srgb, #10b981 68%, var(--foreground, #d1fae5)); border-color: rgba(16,185,129,0.42); }\n.gn-state-tag.is-wait { background: rgba(245,158,11,0.22); color: color-mix(in srgb, #d97706 72%, var(--foreground, #fef3c7)); border-color: rgba(217,119,6,0.5); }\n.gn-card-sec { margin-top: 9px; }\n.gn-kv { padding: 7px 9px; border-radius: 8px; background: color-mix(in srgb, var(--foreground, #fff) 4%, transparent); border: 1px solid color-mix(in srgb, var(--border, rgba(255,255,255,0.1)) 85%, transparent); font-size: 11px; }\n.gn-card-actions { display: flex; gap: 6px; margin-top: 10px; flex-wrap: wrap; }\n.gn-btn {\n  flex: 1 1 auto; padding: 6px 8px; border-radius: 8px;\n  border: 1px solid color-mix(in srgb, var(--border, rgba(255,255,255,0.18)) 90%, transparent);\n  background: color-mix(in srgb, var(--foreground, #fff) 6%, transparent); color: inherit;\n  font-size: 11.5px; font-weight: 600; cursor: pointer; text-align: center; white-space: nowrap;\n  transition: border-color 0.14s ease, background 0.14s ease;\n}\n.gn-btn:hover { border-color: #8b5cf6; background: rgba(139, 92, 246, 0.15); }\n.gn-btn-primary { background: linear-gradient(135deg, #7c3aed, #2563eb); color: #fff; border-color: transparent; }\n.gn-btn-primary:hover { filter: brightness(1.08); background: linear-gradient(135deg, #7c3aed, #2563eb); }\n.gn-chip {\n  padding: 3px 8px; border-radius: 999px;\n  border: 1px solid color-mix(in srgb, var(--border, rgba(148,163,184,0.3)) 85%, transparent);\n  background: color-mix(in srgb, var(--foreground, #fff) 5%, transparent); color: inherit;\n  font-size: 10.5px; font-weight: 600; cursor: pointer; white-space: nowrap;\n}\n.gn-chip:hover { border-color: #8b5cf6; }\n.gn-chip.is-active { background: var(--primary, #7c3aed); color: #fff; border-color: transparent; }\n.gn-set-row { margin-top: 8px; padding-top: 8px; border-top: 1px solid color-mix(in srgb, var(--border, rgba(255,255,255,0.08)) 85%, transparent); }\n.gn-set-label { display: flex; justify-content: space-between; align-items: center; font-size: 11.5px; font-weight: 600; margin-bottom: 5px; }\n.gn-range { width: 100%; accent-color: #8b5cf6; cursor: pointer; }\n.gn-chip-row { display: flex; flex-wrap: wrap; gap: 4px; }\n.gn-input-row { display: flex; gap: 6px; align-items: center; }\n.gn-text-input {\n  flex: 1; min-width: 0; padding: 5px 8px; border-radius: 7px;\n  border: 1px solid color-mix(in srgb, var(--border, rgba(255,255,255,0.22)) 90%, transparent);\n  background: color-mix(in srgb, var(--foreground, #fff) 5%, transparent); color: inherit; font-size: 11px; outline: none;\n}\n.gn-text-input:focus { border-color: #8b5cf6; }\n.gn-dialogue-list { margin-top: 6px; max-height: 92px; overflow-y: auto; display: flex; flex-direction: column; gap: 3px; }\n.gn-dialogue-item { display: flex; align-items: center; justify-content: space-between; gap: 6px; padding: 3px 6px; border-radius: 6px; background: color-mix(in srgb, var(--foreground, #fff) 5%, transparent); font-size: 10.5px; }\n.gn-dialogue-item span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }\n.gn-del-btn { border: 0; background: transparent; color: var(--muted-foreground, #94a3b8); cursor: pointer; font-size: 12px; padding: 0 3px; line-height: 1; }\n.gn-del-btn:hover { color: #ef4444; }\n.gn-particle { position: fixed; z-index: 2147483645; pointer-events: none; font-size: 14px; font-weight: 700; animation: agGnParticleRise 0.92s cubic-bezier(0.22, 1, 0.36, 1) forwards; }\n@keyframes agGnParticleRise { 0%{opacity:0;transform:translate(-50%,0) scale(0.6)} 20%{opacity:1;transform:translate(-50%,-10px) scale(1.12)} 100%{opacity:0;transform:translate(-50%,-48px) scale(0.88)} }\n@media (prefers-reduced-motion: reduce) { #${NEKO_ROOT_ID} .gn-avatar-anim { animation: none !important; } }\n\n#${OBS_MODAL_ID} {\n  position: fixed; inset: 0; z-index: 2147483647; background: rgba(9, 11, 20, 0.56); backdrop-filter: blur(6px);\n  display: none; align-items: center; justify-content: center; padding: 20px; -webkit-app-region: no-drag;\n  font-family: var(--font-sans, -apple-system, BlinkMacSystemFont, \"PingFang SC\", sans-serif);\n}\n#${OBS_MODAL_ID}.is-open { display: flex; }\n#${OBS_MODAL_ID} * { box-sizing: border-box; -webkit-app-region: no-drag; }\n.ag-obs-card {\n  width: min(760px, 95vw); max-height: 86vh; display: flex; flex-direction: column; border-radius: 16px;\n  background: var(--popover, var(--card, #141722)); color: var(--foreground, #f8fafc);\n  border: 1px solid color-mix(in srgb, var(--border, rgba(139,92,246,0.35)) 75%, #8b5cf6 25%);\n  box-shadow: 0 24px 64px rgba(0, 0, 0, 0.52); overflow: hidden; pointer-events: auto;\n}\n.ag-obs-head { flex-shrink: 0; padding: 13px 18px; display: flex; align-items: center; justify-content: space-between; gap: 10px; border-bottom: 1px solid color-mix(in srgb, var(--border, rgba(255,255,255,0.12)) 85%, transparent); }\n.ag-obs-select { max-width: 300px; padding: 4px 8px; border-radius: 8px; border: 1px solid var(--border, rgba(148,163,184,.35)); background: var(--card, transparent); color: inherit; font-size: 12px; }\n.ag-obs-body { flex: 1 1 auto; min-height: 0; padding: 15px 18px 20px; overflow-y: auto; overscroll-behavior: contain; }\n.ag-obs-body > * + * { margin-top: 12px; }\n.ag-obs-cards { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 8px; }\n@media (max-width: 640px) { .ag-obs-cards { grid-template-columns: repeat(2, minmax(0, 1fr)); } }\n.ag-obs-box { padding: 11px 13px; border-radius: 11px; background: color-mix(in srgb, var(--foreground, #fff) 4%, transparent); border: 1px solid color-mix(in srgb, var(--border, rgba(255,255,255,0.1)) 90%, transparent); }\n.ag-obs-box-title { font-size: 12px; font-weight: 700; margin-bottom: 8px; display: flex; justify-content: space-between; align-items: center; gap: 8px; }\n.ag-obs-kv-k { font-size: 10.5px; color: var(--muted-foreground, #94a3b8); margin-bottom: 3px; }\n.ag-obs-kv-v { font-size: 14px; font-weight: 800; }\n.ag-obs-row { display: flex; justify-content: space-between; align-items: center; gap: 10px; font-size: 12px; padding: 3px 0; }\n.ag-obs-bar-row { margin-bottom: 7px; }\n.ag-obs-bar-meta { display: flex; justify-content: space-between; align-items: center; gap: 8px; font-size: 11.5px; margin-bottom: 3px; }\n.ag-obs-bar-track { height: 6px; border-radius: 999px; background: color-mix(in srgb, var(--foreground, #fff) 10%, transparent); overflow: hidden; }\n.ag-obs-bar-fill { height: 100%; border-radius: 999px; transition: width 0.25s ease; }\n.ag-obs-mono { font-variant-numeric: tabular-nums; font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; }\n`;\n\n    let nekoStyleEl = document.getElementById(NEKO_STYLE_ID);\n    if (!nekoStyleEl) {\n      nekoStyleEl = document.createElement('style');\n      nekoStyleEl.id = NEKO_STYLE_ID;\n      (document.head || document.documentElement).appendChild(nekoStyleEl);\n    }\n    nekoStyleEl.textContent = NEKO_CSS;\n\n    const st = {\n      booted: false,\n      disposed: false,\n      prefs: {\n        size: 112, bubbleScale: 1, bubbleFontScale: 1, bubbleAutoHideSec: 8, opacity: 1,\n        soundEnabled: true, soundSet: 'boing', volume: 0.78, customAudioPath: '',\n        completionEasterEgg: true, completionSound: false, reviewAlertEnabled: true, reviewAlertSound: true,\n        skin: 'purple', anchor: { v: 2, hAnchor: 'right', hDist: 0, vAnchor: 'bottom', vDist: 0 },\n        patCount: 0, customDialogues: [], customFrames: { idle: '', eat: '', grin: '', xd: '', wait: '' },\n      },\n      frames: {},\n      defaultFrames: {},\n      builtinSkins: { purple: {}, heterochromia: {} },\n      soundsB64: {},\n      customAudio: null,\n      activeConvId: '__init__',\n      refreshSeq: 0,\n      convState: null,\n      waitingProjects: [],\n      panelMode: '',\n      bubbleStage: 0, // 0 closed, 2 dialogue, 4 review alert\n      currentDialogue: '',\n      lastDialogueText: '',\n      pokeUntil: 0,\n      pokeTimer: null,\n      celebrateUntil: 0,\n      celebrateTimer: null,\n      pokeCombo: 0,\n      lastPokeAt: 0,\n      wasThinking: false,\n      pokeBubbleTimer: null,\n      reviewBubbleTimer: null,\n      bubbleHovered: false,\n      activeReview: null,\n      alertedReviewKeys: new Set(),\n      dismissedReviewKeys: new Set(),\n      reviewClearGrace: new Map(),\n      curPose: 'idle',\n      composing: false,\n      pollTimer: null,\n      obsModalOpen: false,\n      obsConvId: '',\n      obsConvList: [],\n      obsBreakdown: null,\n      obsLoading: false,\n    };\n\n    const esc = (v) => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\"/g, '&quot;');\n    const fmtTok = (n) => {\n      const v = Number(n) || 0;\n      if (v >= 1e6) return `${(v / 1e6).toFixed(2)}M`;\n      if (v >= 1000) return `${(v / 1000).toFixed(1)}K`;\n      return String(Math.round(v));\n    };\n    const pctCol = (p) => (p >= 85 ? '#ef4444' : (p >= 60 ? '#f59e0b' : '#3b82f6'));\n    const isVis = (el) => {\n      if (!el || typeof el.getBoundingClientRect !== 'function') return false;\n      const r = el.getBoundingClientRect();\n      return r.width > 0 && r.height > 0;\n    };\n    const qVisAll = (sel, root = document) => Array.from((root || document).querySelectorAll(sel)).filter(isVis);\n    const fVis = (sel, root = document) => qVisAll(sel, root)[0] || null;\n\n    function detectConvId() {\n      return agDetectActiveConvId(true);\n    }\n\n    const detectDomBusy = () => Boolean(document.querySelector('[data-tooltip-id=\"input-send-button-cancel-tooltip\"]'));\n    const isThinkingNow = () => detectDomBusy() || Boolean(st.convState && st.convState.isThinking);\n\n    // Web Audio engine (idle suspend + IME safe)\n    let audioCtx = null;\n    let audioSuspendTimer = null;\n    const decodedAudio = Object.create(null);\n    const decodingAudio = Object.create(null);\n    let lastPressPlay = { startedAt: 0, duration: 0 };\n\n    function suspendAudioNow() {\n      if (audioSuspendTimer) { clearTimeout(audioSuspendTimer); audioSuspendTimer = null; }\n      if (audioCtx && audioCtx.state === 'running') { try { audioCtx.suspend(); } catch {} }\n    }\n    function armAudioIdle() {\n      if (audioSuspendTimer) clearTimeout(audioSuspendTimer);\n      audioSuspendTimer = setTimeout(() => { audioSuspendTimer = null; suspendAudioNow(); }, AUDIO_IDLE_MS);\n    }\n    function getAudioCtx(create = true) {\n      if (!st.prefs.soundEnabled) return null;\n      if (!audioCtx && create) {\n        const AC = window.AudioContext || window.webkitAudioContext;\n        if (!AC) return null;\n        try { audioCtx = new AC({ latencyHint: 'interactive' }); } catch { return null; }\n      }\n      if (audioCtx && audioCtx.state === 'suspended') { try { audioCtx.resume(); } catch {} }\n      if (audioCtx) armAudioIdle();\n      return audioCtx;\n    }\n    function decodeSoundKey(key, b64) {\n      if (!key || !b64) return Promise.resolve(null);\n      if (decodedAudio[key]) return Promise.resolve(decodedAudio[key]);\n      if (decodingAudio[key]) return decodingAudio[key];\n      const ctx = getAudioCtx(true);\n      if (!ctx) return Promise.resolve(null);\n      try {\n        const bin = atob(b64);\n        const bytes = new Uint8Array(bin.length);\n        for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);\n        decodingAudio[key] = new Promise((resolve) => {\n          ctx.decodeAudioData(bytes.buffer, (buf) => { decodedAudio[key] = buf; delete decodingAudio[key]; resolve(buf); }, () => { delete decodingAudio[key]; resolve(null); });\n        });\n        return decodingAudio[key];\n      } catch { return Promise.resolve(null); }\n    }\n    function warmSounds() {\n      if (!st.prefs.soundEnabled || st.composing) return;\n      const set = st.prefs.soundSet || 'boing';\n      if (set === 'custom' && st.customAudio && st.customAudio.b64) void decodeSoundKey('custom', st.customAudio.b64);\n      else {\n        const s = ['boing', 'nya', 'duck'].includes(set) ? set : 'boing';\n        if (st.soundsB64[`${s}_press`]) void decodeSoundKey(`${s}_press`, st.soundsB64[`${s}_press`]);\n        if (st.soundsB64[`${s}_release`]) void decodeSoundKey(`${s}_release`, st.soundsB64[`${s}_release`]);\n      }\n      if (st.soundsB64.combo_chime) void decodeSoundKey('combo_chime', st.soundsB64.combo_chime);\n      if (st.soundsB64.review_alert) void decodeSoundKey('review_alert', st.soundsB64.review_alert);\n    }\n    function playBuffer(buf, delaySec = 0) {\n      const ctx = getAudioCtx(true);\n      if (!ctx || !buf) return false;\n      const vol = Math.max(0, Math.min(1, Number(st.prefs.volume) ?? 0.78));\n      if (vol <= 0.001) return true;\n      try {\n        const g = ctx.createGain();\n        g.gain.value = vol;\n        g.connect(ctx.destination);\n        const src = ctx.createBufferSource();\n        src.buffer = buf;\n        src.connect(g);\n        src.start(delaySec > 0 ? ctx.currentTime + delaySec : 0);\n        return true;\n      } catch { return false; }\n    }\n    function playOsc(kind) {\n      const ctx = getAudioCtx(true);\n      if (!ctx) return;\n      try {\n        const now = ctx.currentTime;\n        const vol = Math.max(0, Math.min(1, Number(st.prefs.volume) ?? 0.78)) * 0.22;\n        if (vol <= 0.001) return;\n        const notes = kind === 'alert' ? [880, 1108.73, 1318.51] : [kind === 'press' ? 340 : 520];\n        notes.forEach((freq, idx) => {\n          const t0 = now + idx * 0.095;\n          const osc = ctx.createOscillator();\n          const gain = ctx.createGain();\n          osc.type = 'sine';\n          osc.frequency.setValueAtTime(freq, t0);\n          if (kind !== 'alert') osc.frequency.exponentialRampToValueAtTime(kind === 'press' ? 240 : 860, t0 + 0.08);\n          gain.gain.setValueAtTime(0.001, t0);\n          gain.gain.linearRampToValueAtTime(vol, t0 + 0.01);\n          gain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.13);\n          osc.connect(gain); gain.connect(ctx.destination);\n          osc.start(t0); osc.stop(t0 + 0.14);\n        });\n      } catch {}\n    }\n    function playSoundKey(key, b64, delaySec = 0, fallback = 'release') {\n      if (!st.prefs.soundEnabled) return;\n      const vol = Math.max(0, Math.min(1, Number(st.prefs.volume) ?? 0.78));\n      if (vol <= 0.001) return;\n      if (decodedAudio[key]) { playBuffer(decodedAudio[key], delaySec); return; }\n      if (b64) {\n        decodeSoundKey(key, b64).then((buf) => { if (buf) playBuffer(buf, 0); else playOsc(fallback); });\n        return;\n      }\n      playOsc(fallback);\n    }\n    function playPressSound() {\n      if (!st.prefs.soundEnabled) return;\n      const set = st.prefs.soundSet || 'boing';\n      if (set === 'custom') return;\n      const key = `${set}_press`;\n      const buf = decodedAudio[key];\n      if (buf) {\n        lastPressPlay = { startedAt: performance.now(), duration: buf.duration };\n        playBuffer(buf, 0);\n      } else {\n        lastPressPlay = { startedAt: performance.now(), duration: 0.06 };\n        playSoundKey(key, st.soundsB64[key], 0, 'press');\n      }\n    }\n    function playPokeSound(isCombo) {\n      if (!st.prefs.soundEnabled) return;\n      if (isCombo && st.soundsB64.combo_chime) { playSoundKey('combo_chime', st.soundsB64.combo_chime, 0.02, 'release'); return; }\n      const set = st.prefs.soundSet || 'boing';\n      if (set === 'custom' && st.customAudio && st.customAudio.b64) { playSoundKey('custom', st.customAudio.b64, 0, 'release'); return; }\n      const s = ['boing', 'nya', 'duck'].includes(set) ? set : 'boing';\n      const key = `${s}_release`;\n      let delay = 0;\n      if (lastPressPlay.startedAt > 0 && lastPressPlay.duration > 0) {\n        const rem = lastPressPlay.duration - (performance.now() - lastPressPlay.startedAt) / 1000;\n        if (rem > 0.005) delay = Math.max(0, rem - RELEASE_LEAD_MS / 1000);\n      }\n      playSoundKey(key, st.soundsB64[key], delay, 'release');\n    }\n\n    function saveNekoPrefsPatch(patch) {\n      st.prefs = Object.assign({}, st.prefs, patch || {});\n      applyPosition();\n      updateNekoWidget();\n      return window.__ag_v10_invoke_native('v10:addon:neko:save-prefs', JSON.stringify(patch || {})).then((res) => {\n        if (res && res.ok && res.prefs) st.prefs = Object.assign({}, st.prefs, res.prefs);\n        return st.prefs;\n      }).catch(() => st.prefs);\n    }\n\n    function computeAnchorFromRect(left, top, size) {\n      const vw = Math.max(200, window.innerWidth || 1280);\n      const vh = Math.max(200, window.innerHeight || 800);\n      const ld = Math.max(0, left), rd = Math.max(0, vw - (left + size));\n      const td = Math.max(0, top), bd = Math.max(0, vh - (top + size));\n      return { v: 2, hAnchor: ld <= rd ? 'left' : 'right', hDist: Math.round(Math.min(ld, rd)), vAnchor: td <= bd ? 'top' : 'bottom', vDist: Math.round(Math.min(td, bd)) };\n    }\n    function setPetLeftTop(left, top) {\n      const root = document.getElementById(NEKO_ROOT_ID);\n      if (!root) return null;\n      const sz = st.prefs.size || 112;\n      const vw = Math.max(200, window.innerWidth || 1280);\n      const vh = Math.max(200, window.innerHeight || 800);\n      const cl = Math.min(Math.max(0, Math.round(left)), Math.max(0, vw - sz));\n      const ct = Math.min(Math.max(0, Math.round(top)), Math.max(0, vh - sz));\n      root.style.left = `${cl}px`;\n      root.style.top = `${ct}px`;\n      root.style.right = 'auto';\n      root.style.bottom = 'auto';\n      root.classList.toggle('is-left', cl + sz / 2 < vw * 0.5);\n      root.classList.toggle('is-top', ct + sz / 2 < vh * 0.42);\n      return { left: cl, top: ct };\n    }\n    function applyPosition() {\n      const root = document.getElementById(NEKO_ROOT_ID);\n      if (!root) return;\n      const sz = Math.max(64, Math.min(180, Number(st.prefs.size) || 112));\n      const bs = Math.max(0.65, Math.min(1.6, Number(st.prefs.bubbleScale) || 1));\n      const bfs = Math.max(0.75, Math.min(1.6, Number(st.prefs.bubbleFontScale) || 1));\n      root.style.setProperty('--gn-size', `${sz}px`);\n      root.style.setProperty('--gn-bubble-scale', String(bs));\n      root.style.setProperty('--gn-bubble-font-scale', String(bfs));\n      root.style.opacity = String(Math.max(0.35, Math.min(1, Number(st.prefs.opacity) ?? 1)));\n      const a = st.prefs.anchor || { hAnchor: 'right', hDist: 0, vAnchor: 'bottom', vDist: 0 };\n      const vw = Math.max(200, window.innerWidth || 1280);\n      const vh = Math.max(200, window.innerHeight || 800);\n      const hDist = Math.min(Math.max(0, Number(a.hDist) || 0), Math.max(0, vw - sz));\n      const vDist = Math.min(Math.max(0, Number(a.vDist) || 0), Math.max(0, vh - sz));\n      setPetLeftTop(a.hAnchor === 'left' ? hDist : Math.max(0, vw - sz - hDist), a.vAnchor === 'top' ? vDist : Math.max(0, vh - sz - vDist));\n    }\n\n    function detectDomProjectName() {\n      for (const sel of ['[data-testid=\"project-header\"]', '[data-testid=\"project-selector-trigger\"]']) {\n        const el = fVis(sel);\n        const txt = el ? String(el.textContent || '').replace(/\\s+/g, ' ').trim() : '';\n        if (txt && !/^(Select|Choose|Projects?|\u9009\u62e9\u9879\u76ee|\u5207\u6362\u9879\u76ee)$/i.test(txt)) return txt.slice(0, 60);\n      }\n      if (st.convState && st.convState.projectName) return String(st.convState.projectName).trim();\n      if (st.convState && st.convState.title) return String(st.convState.title).trim();\n      const dt = typeof document.title === 'string' ? document.title.replace(/\\s*[-\u2014\u2013|\u00b7]\\s*Antigravity.*$/i, '').trim() : '';\n      return (dt && !/^Antigravity$/i.test(dt)) ? dt : '\u5f53\u524d\u9879\u76ee';\n    }\n\n    function detectDomPendingReview() {\n      const cid = detectConvId();\n      const mk = (kind, label) => ({\n        key: `dom:${cid || 'win'}:${kind}`,\n        convId: cid || '',\n        projectName: detectDomProjectName(),\n        convTitle: (st.convState && st.convState.title) || '',\n        kind, label, source: 'dom', extraCount: 0,\n      });\n      if (fVis('[data-testid=\"inline-permission-card\"]')) return mk('permission', '\u6743\u9650/\u547d\u4ee4\u5f85\u786e\u8ba4');\n      if (fVis('[data-testid=\"ask-question-header-text\"], [data-testid=\"ask-question-option\"]')) return mk('question', '\u63d0\u95ee\u7b49\u5f85\u4e3b\u4eba\u56de\u7b54');\n      if (fVis('[data-testid=\"subagent-approve\"]')) return mk('permission', '\u5b50\u4ee3\u7406\u8bf7\u6c42\u6279\u51c6');\n      if (fVis('[data-testid=\"interaction-takeover-card\"]')) return mk('review', '\u9700\u8981\u4e3b\u4eba\u63a5\u7ba1\u786e\u8ba4');\n      for (const card of qVisAll('[data-testid=\"inline-card\"]')) {\n        if (fVis('[data-testid=\"inline-card-submit\"], [data-testid=\"inline-card-next\"], [data-testid=\"inline-card-freeform-submit\"], [data-testid^=\"inline-card-option-\"]', card)) return mk('review', '\u5ba1\u67e5\u9700\u6c42\u5f85\u786e\u8ba4');\n      }\n      if (fVis('[data-testid=\"webview-prompt-card\"], [data-testid=\"declared-permissions-modal\"], [data-testid=\"computer-permissions-card\"], [data-testid=\"external-link-confirm-modal\"], [data-testid=\"toast-permission\"]')) {\n        return mk('permission', '\u64cd\u4f5c\u6743\u9650\u5f85\u786e\u8ba4');\n      }\n      for (const box of qVisAll('[data-testid=\"artifact-card\"], [data-testid=\"bubble-artifact-card\"], [data-testid=\"changed-files-card\"]')) {\n        for (const btn of qVisAll('button', box)) {\n          if (/^(Proceed|Approve|Allow|\u7ee7\u7eed|\u6279\u51c6|\u5141\u8bb8|\u786e\u8ba4)(\\s*\u2022.*)?$/i.test(String(btn.textContent || '').trim())) {\n            return mk('review', '\u65b9\u6848/\u6539\u52a8\u5f85\u5ba1\u67e5\u786e\u8ba4');\n          }\n        }\n      }\n      return null;\n    }\n\n    function isGraceSuppressed(item) {\n      if (!item) return false;\n      const now = Date.now();\n      for (const [k, exp] of st.reviewClearGrace.entries()) if (exp <= now) st.reviewClearGrace.delete(k);\n      if (item.key && (st.reviewClearGrace.get(item.key) || 0) > now) return true;\n      if (item.convId && (st.reviewClearGrace.get(`conv:${item.convId}`) || 0) > now) return true;\n      return false;\n    }\n\n    function resolveActiveReview() {\n      if (st.prefs.reviewAlertEnabled === false) return null;\n      const activeCid = detectConvId();\n      const domHit = detectDomPendingReview();\n      const byConv = new Map();\n      for (const raw of (st.waitingProjects || [])) {\n        if (!raw || !raw.convId) continue;\n        const item = {\n          key: raw.key || `${raw.convId}:${raw.stepIndex ?? 0}`,\n          convId: String(raw.convId).trim().toLowerCase(),\n          projectName: String(raw.projectName || raw.convTitle || '\u5f53\u524d\u9879\u76ee').trim(),\n          convTitle: String(raw.convTitle || '').trim(),\n          kind: raw.kind || 'review',\n          label: raw.label || '\u5ba1\u67e5\u9700\u6c42\u5f85\u786e\u8ba4',\n          extraCount: 0,\n        };\n        if (!isGraceSuppressed(item)) byConv.set(item.convId, item);\n      }\n      if (domHit && !isGraceSuppressed(domHit)) {\n        const kId = domHit.convId || '__dom__';\n        const ex = domHit.convId ? byConv.get(domHit.convId) : null;\n        byConv.set(kId, ex ? { ...ex, kind: domHit.kind || ex.kind, label: domHit.label || ex.label, projectName: ex.projectName || domHit.projectName } : domHit);\n      }\n      const list = Array.from(byConv.values());\n      if (list.length === 0) return null;\n      const chosen = (activeCid && byConv.get(activeCid)) || byConv.get('__dom__') || list[0];\n      return {\n        ...chosen,\n        extraCount: Math.max(0, list.length - 1),\n        _allKeys: list.map((x) => x.key),\n        _allConvTags: list.filter((x) => x.convId).map((x) => `conv:${x.convId}`),\n      };\n    }\n\n    function spawnParticles(cx, cy, isCombo) {\n      if (!document.body) return;\n      const glyphs = isCombo ? ['\u2726', '\u2665', '\u2728', '\u266a', '\u2605'] : ['><', '\u2726', '\u2665'];\n      const colors = ['#a78bfa', '#f472b6', '#60a5fa', '#fbbf24'];\n      const count = isCombo ? 6 : 3;\n      for (let i = 0; i < count; i++) {\n        const el = document.createElement('span');\n        el.className = 'gn-particle';\n        el.textContent = glyphs[(i + Math.floor(Math.random() * glyphs.length)) % glyphs.length];\n        el.style.color = colors[(i + Math.floor(Math.random() * colors.length)) % colors.length];\n        el.style.left = `${Math.round(cx + (Math.random() - 0.5) * 44)}px`;\n        el.style.top = `${Math.round(cy - 12 + (Math.random() - 0.5) * 20)}px`;\n        document.body.appendChild(el);\n        setTimeout(() => { try { el.remove(); } catch {} }, 950);\n      }\n    }\n\n    function clearReviewTimer() { if (st.reviewBubbleTimer) { clearTimeout(st.reviewBubbleTimer); st.reviewBubbleTimer = null; } }\n    function clearPokeBubbleTimer() { if (st.pokeBubbleTimer) { clearTimeout(st.pokeBubbleTimer); st.pokeBubbleTimer = null; } }\n\n    function schedulePokeBubbleAutoHide() {\n      clearPokeBubbleTimer();\n      const rawSec = Number(st.prefs.bubbleAutoHideSec);\n      const sec = Number.isFinite(rawSec) ? rawSec : 8;\n      if (sec <= 0 || st.bubbleHovered || st.bubbleStage !== 2) return;\n      st.pokeBubbleTimer = setTimeout(() => {\n        st.pokeBubbleTimer = null;\n        if (st.bubbleHovered || st.bubbleStage !== 2) return;\n        st.bubbleStage = 0;\n        st.currentDialogue = '';\n        renderBubble();\n      }, sec * 1000);\n    }\n\n    function syncReviewAlert() {\n      const root = document.getElementById(NEKO_ROOT_ID);\n      const next = resolveActiveReview();\n      st.activeReview = next;\n      if (!next) {\n        clearReviewTimer();\n        st.alertedReviewKeys.clear();\n        st.dismissedReviewKeys.clear();\n        if (root) root.classList.remove('is-review-alert');\n        if (st.bubbleStage === 4) { st.bubbleStage = 0; renderBubble(); }\n        return;\n      }\n      const liveSet = new Set([...(next._allKeys || []), ...(next._allConvTags || [])]);\n      for (const k of Array.from(st.alertedReviewKeys)) if (!liveSet.has(k)) st.alertedReviewKeys.delete(k);\n      if (root) root.classList.add('is-review-alert');\n      const convTag = next.convId ? `conv:${next.convId}` : '';\n      const already = st.alertedReviewKeys.has(next.key) || (convTag && st.alertedReviewKeys.has(convTag));\n      const dismissed = st.dismissedReviewKeys.has(next.key) || (convTag && st.dismissedReviewKeys.has(convTag));\n      if (!already) {\n        st.alertedReviewKeys.add(next.key);\n        if (convTag) st.alertedReviewKeys.add(convTag);\n        clearReviewTimer();\n        clearPokeBubbleTimer();\n        if (st.panelMode !== 'settings') {\n          st.bubbleStage = 4;\n          renderBubble();\n          const ak = next.key, act = convTag;\n          st.reviewBubbleTimer = setTimeout(() => {\n            st.reviewBubbleTimer = null;\n            if (ak) st.dismissedReviewKeys.add(ak);\n            if (act) st.dismissedReviewKeys.add(act);\n            if (st.bubbleStage === 4) { st.bubbleStage = 0; renderBubble(); }\n          }, REVIEW_AUTO_HIDE_MS);\n        }\n        if (st.prefs.soundEnabled && st.prefs.reviewAlertSound !== false) {\n          playSoundKey('review_alert', st.soundsB64.review_alert, 0, 'alert');\n        }\n        if (root && root.getBoundingClientRect) {\n          const r = root.getBoundingClientRect();\n          spawnParticles(r.left + (r.width || 112) * 0.48, r.top + (r.height || 112) * 0.25, true);\n        }\n      } else if (st.bubbleStage === 4 && !dismissed) {\n        renderBubble();\n      }\n    }\n\n    function markReviewConfirmed() {\n      if (!st.activeReview) return;\n      clearReviewTimer();\n      const exp = Date.now() + 2500;\n      const curCid = detectConvId();\n      if (st.activeReview.key) st.reviewClearGrace.set(st.activeReview.key, exp);\n      const targetConv = st.activeReview.convId || curCid;\n      if (targetConv) {\n        st.reviewClearGrace.set(`conv:${targetConv}`, exp);\n        st.reviewClearGrace.set(`dom:${targetConv}:${st.activeReview.kind || 'review'}`, exp);\n      } else {\n        st.reviewClearGrace.set(`dom:win:${st.activeReview.kind || 'review'}`, exp);\n      }\n      if (!st.activeReview.convId || !curCid || st.activeReview.convId === curCid) {\n        st.activeReview = null;\n        const root = document.getElementById(NEKO_ROOT_ID);\n        if (root) root.classList.remove('is-review-alert');\n        if (st.bubbleStage === 4) { st.bubbleStage = 0; renderBubble(); }\n      }\n      syncReviewAlert();\n      updatePoseDom();\n      setTimeout(() => { void refreshNekoState(true); }, 450);\n    }\n\n    function isConfirmTarget(t) {\n      if (!t || !t.closest) return false;\n      if (t.closest('[data-testid=\"inline-permission-allow\"], [data-testid^=\"inline-permission-scope-\"], [data-testid=\"inline-permission-deny\"], [data-testid=\"inline-card-submit\"], [data-testid=\"inline-card-skip\"], [data-testid=\"inline-card-dismiss\"], [data-testid=\"inline-card-freeform-submit\"], [data-testid^=\"inline-card-option-\"], [data-testid=\"subagent-approve\"], [data-testid=\"subagent-deny\"], [data-testid=\"interaction-continue-button\"], [data-testid=\"interaction-skip-button\"], [data-testid=\"ask-question-option\"], [data-testid=\"ask-question-dismiss-button\"], [data-testid=\"webview-prompt-ok\"], [data-testid=\"webview-prompt-cancel\"], [data-testid=\"declared-permissions-confirm\"], [data-testid=\"declared-permissions-next\"], [data-testid=\"computer-permissions-continue\"], [data-testid=\"external-link-confirm-open\"], [data-testid=\"external-link-confirm-cancel\"]')) return true;\n      const btn = t.closest('button');\n      if (btn && btn.closest && btn.closest('[data-testid=\"artifact-card\"], [data-testid=\"bubble-artifact-card\"], [data-testid=\"changed-files-card\"]')) {\n        return /^(Proceed|Approve|Allow|Reject|Deny|Skip|\u7ee7\u7eed|\u6279\u51c6|\u5141\u8bb8|\u62d2\u7edd|\u8df3\u8fc7|\u786e\u8ba4)(\\s*\u2022.*)?$/i.test(String(btn.textContent || '').trim());\n      }\n      return false;\n    }\n\n    function triggerCelebrate(ms = 2200) {\n      st.celebrateUntil = Date.now() + ms;\n      if (st.celebrateTimer) clearTimeout(st.celebrateTimer);\n      st.celebrateTimer = setTimeout(() => { st.celebrateTimer = null; updatePoseDom(); }, ms + 30);\n      updatePoseDom();\n    }\n\n    function computePose() {\n      const now = Date.now();\n      if (now < st.pokeUntil) return 'xd';\n      if (st.activeReview && st.prefs.reviewAlertEnabled !== false) return 'wait';\n      if (now < st.celebrateUntil) return 'grin';\n      if (isThinkingNow()) return 'eat';\n      return 'idle';\n    }\n\n    function updatePoseDom() {\n      const root = document.getElementById(NEKO_ROOT_ID);\n      if (!root) return;\n      const pose = computePose();\n      if (st.curPose !== pose || root.getAttribute('data-pose') !== pose) {\n        st.curPose = pose;\n        root.setAttribute('data-pose', pose);\n        for (const img of root.querySelectorAll('.gn-frame')) {\n          img.classList.toggle('is-active', img.getAttribute('data-frame') === pose);\n        }\n      }\n    }\n\n    function syncThinkingTransition() {\n      const thinking = isThinkingNow();\n      const cid = detectConvId();\n      if (st.wasThinking && !thinking) {\n        if (st.activeReview && (!st.activeReview.convId || st.activeReview.convId === cid)) {\n          st.wasThinking = false;\n          return;\n        }\n        if (st.prefs.completionEasterEgg !== false) {\n          triggerCelebrate(2200);\n          if (st.prefs.soundEnabled && st.prefs.completionSound && st.soundsB64.combo_chime) {\n            playSoundKey('combo_chime', st.soundsB64.combo_chime, 0, 'release');\n          }\n        }\n      }\n      st.wasThinking = thinking;\n    }\n\n    function pickDialogue() {\n      const custom = Array.isArray(st.prefs.customDialogues) ? st.prefs.customDialogues : [];\n      const pool = [...custom, ...BUILTIN_DIALOGUES];\n      let chosen = pool[Math.floor(Math.random() * pool.length)] || '\u597d\u732b\u732b... \u2665';\n      if (pool.length > 1 && chosen === st.lastDialogueText) {\n        chosen = pool[(pool.indexOf(chosen) + 1) % pool.length];\n      }\n      st.lastDialogueText = chosen;\n      const c = st.convState;\n      const ctxPct = c && c.contextPct !== null && c.contextPct !== undefined ? String(c.contextPct) : '0';\n      return String(chosen)\n        .replace(/\\{ctx_pct\\}/g, ctxPct)\n        .replace(/\\{ctx_used\\}/g, c ? fmtTok(c.contextTokens) : '0')\n        .replace(/\\{ctx_max\\}/g, c && c.contextMaxTokens ? fmtTok(c.contextMaxTokens) : '?')\n        .replace(/\\{model\\}/g, (c && c.modelLabel) || 'Gemini');\n    }\n\n    function renderBubble(withFade = false) {\n      const root = document.getElementById(NEKO_ROOT_ID);\n      if (!root) return;\n      root.classList.toggle('is-bubble-open', st.bubbleStage > 0);\n      root.classList.toggle('is-bubble-passthrough', st.bubbleStage === 4);\n      const hit = root.querySelector('.gn-thought-hit');\n      if (!hit || st.bubbleStage === 0) return;\n      let html = '';\n      if (st.bubbleStage === 4 && st.activeReview) {\n        const r = st.activeReview;\n        const headText = r.extraCount > 0 ? `\u26a0\ufe0f \u5f85\u786e\u8ba4 (${r.extraCount + 1}\u4e2a\u9879\u76ee)` : '\u26a0\ufe0f \u5ba1\u67e5\u786e\u8ba4\u63d0\u9192';\n        const parts = [r.label || '\u5ba1\u67e5\u9700\u6c42\u5f85\u786e\u8ba4'];\n        if (r.convTitle && r.convTitle !== r.projectName) parts.push(r.convTitle.slice(0, 18));\n        html = `\n          <div class=\"gn-th-label\" style=\"color:#d97706;\">${esc(headText)}</div>\n          <div class=\"gn-th-proj\" title=\"${esc(r.projectName)}\">\u3010${esc(r.projectName || '\u5f53\u524d\u9879\u76ee')}\u3011</div>\n          <div class=\"gn-th-sub\" style=\"color:#1e293b;font-weight:800;\">\u8bf7\u6c42\u4e3b\u4eba\u786e\u8ba4\u5566\uff01</div>\n          <div class=\"gn-th-sub\">${esc(parts.join(' \u00b7 '))}</div>\n          <div class=\"gn-th-hint\">4\u79d2\u540e\u81ea\u52a8\u6536\u8d77 \u00b7 \u4e0d\u906e\u6321\u70b9\u51fb</div>`;\n      } else {\n        const txt = st.currentDialogue || pickDialogue();\n        st.currentDialogue = txt;\n        html = `<div class=\"gn-th-line\">${esc(txt)}</div>`;\n      }\n      if (hit.__gnHtml !== html) {\n        hit.__gnHtml = html;\n        hit.innerHTML = html;\n        if (withFade) { hit.classList.add('is-fading'); void hit.offsetWidth; hit.classList.remove('is-fading'); }\n      }\n    }\n\n    function renderControlCard() {\n      const root = document.getElementById(NEKO_ROOT_ID);\n      if (!root || st.panelMode !== 'card') return;\n      const panel = root.querySelector('.gn-panel');\n      if (!panel) return;\n      const pose = computePose();\n      const poseMap = {\n        wait: { cls: 'is-wait', txt: '\u8bf7\u6c42\u4e3b\u4eba\u786e\u8ba4\u4e2d\u2026' },\n        eat: { cls: 'is-eat', txt: '\u5403\u5927\u7c73\u601d\u8003\u4e2d\u2026' },\n        xd: { cls: 'is-xd', txt: '\u88ab\u6233\u5566 ><' },\n        grin: { cls: 'is-grin', txt: '\u5472\u7259\u5f97\u610f\u4e2d' },\n        idle: { cls: '', txt: '\u5f85\u673a\u4e2d' },\n      };\n      const pi = poseMap[pose] || poseMap.idle;\n      const c = st.convState;\n      const obsOn = getPrefs().contextObserver !== false;\n      const html = `\n        <div class=\"gn-card-head\">\n          <div class=\"gn-card-title\">\n            <span>\u2726 Gemini \u732b\u5a18</span>\n            <span class=\"gn-state-tag ${pi.cls}\">${pi.txt}</span>\n          </div>\n          <button type=\"button\" class=\"gn-chip\" data-gn-act=\"close-panel\" title=\"\u5173\u95ed\">\u00d7</button>\n        </div>\n        <div class=\"gn-card-sec\">\n          <div class=\"gn-kv\">\n            <div style=\"display:flex;justify-content:space-between;gap:8px;\">\n              <span style=\"opacity:.72;\">\u5f53\u524d\u9879\u76ee</span>\n              <span style=\"font-weight:700;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:170px;\">${esc((c && c.projectName) || detectDomProjectName())}</span>\n            </div>\n            <div style=\"display:flex;justify-content:space-between;gap:8px;margin-top:4px;\">\n              <span style=\"opacity:.72;\">\u5f53\u524d\u6a21\u578b</span>\n              <span style=\"font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:170px;\">${esc((c && c.modelLabel) || '\u5f85\u547d')}</span>\n            </div>\n            <div style=\"display:flex;justify-content:space-between;gap:8px;margin-top:4px;\">\n              <span style=\"opacity:.72;\">\u6478\u5934\u4e92\u52a8</span>\n              <span>\u5df2\u6233 ${st.prefs.patCount || 0} \u6b21</span>\n            </div>\n          </div>\n        </div>\n        <div class=\"gn-card-actions\">\n          ${obsOn ? `<button type=\"button\" class=\"gn-btn gn-btn-primary\" style=\"flex:0 0 100%;\" data-gn-act=\"open-observer\">\ud83d\udd0d \u4e0a\u4e0b\u6587\u6df1\u5ea6\u89c2\u5bdf\u7a97</button>` : ''}\n          <button type=\"button\" class=\"gn-btn\" data-gn-act=\"say-line\">\ud83d\udcac \u6362\u53e5\u53f0\u8bcd</button>\n          <button type=\"button\" class=\"gn-btn\" data-gn-act=\"open-settings\">\u2699\ufe0f \u6302\u4ef6\u8bbe\u7f6e</button>\n          <button type=\"button\" class=\"gn-btn\" data-gn-act=\"refresh\">\ud83d\udd04 \u5237\u65b0</button>\n        </div>\n      `;\n      if (panel.__gnHtml !== html || panel.getAttribute('data-mode') !== 'card') {\n        panel.setAttribute('data-mode', 'card');\n        panel.__gnHtml = html;\n        panel.innerHTML = html;\n      }\n    }\n\n    function renderSettingsPanel() {\n      const root = document.getElementById(NEKO_ROOT_ID);\n      if (!root || st.panelMode !== 'settings') return;\n      const panel = root.querySelector('.gn-panel');\n      if (!panel) return;\n      const curSize = st.prefs.size || 112;\n      const bs = Math.max(0.65, Math.min(1.6, Number(st.prefs.bubbleScale) || 1));\n      const bfs = Math.max(0.75, Math.min(1.6, Number(st.prefs.bubbleFontScale) || 1));\n      const autoHide = Number.isFinite(Number(st.prefs.bubbleAutoHideSec)) ? Number(st.prefs.bubbleAutoHideSec) : 8;\n      const curOpacity = Math.round((st.prefs.opacity ?? 1) * 100);\n      const curVol = Math.round((st.prefs.volume ?? 0.78) * 100);\n      const curSet = st.prefs.soundSet || 'boing';\n      const a = st.prefs.anchor || { hAnchor: 'right', vAnchor: 'bottom' };\n      const curCorner = `${a.vAnchor}-${a.hAnchor}`;\n      const customLabel = (st.customAudio && st.customAudio.name) || (st.prefs.customAudioPath ? st.prefs.customAudioPath.split(/[\\\\/]/).pop() : '\u672a\u9009\u62e9');\n      const customDlgs = Array.isArray(st.prefs.customDialogues) ? st.prefs.customDialogues : [];\n      const cf = st.prefs.customFrames || {};\n      const hasCustomFrame = Boolean(cf.idle || cf.eat || cf.xd || cf.grin || cf.wait);\n      const curSkin = st.prefs.skin === 'heterochromia' ? 'heterochromia' : 'purple';\n\n      panel.setAttribute('data-mode', 'settings');\n      panel.__gnHtml = '';\n      panel.innerHTML = `\n        <div class=\"gn-card-head\">\n          <div style=\"display:flex;align-items:center;gap:6px;\">\n            <button type=\"button\" class=\"gn-chip\" data-gn-act=\"back-card\">\u2190 \u8fd4\u56de</button>\n            <span class=\"gn-card-title\">\u2726 \u732b\u5a18\u6302\u4ef6\u8bbe\u7f6e</span>\n          </div>\n          <button type=\"button\" class=\"gn-chip\" data-gn-act=\"close-panel\">\u00d7</button>\n        </div>\n\n        <div class=\"gn-set-row\" style=\"border-top:0;padding-top:4px;\">\n          <div class=\"gn-set-label\"><span>\ud83d\udccf \u6302\u4ef6\u5927\u5c0f</span><span class=\"ag-obs-mono\" data-gn-val=\"size\">${curSize}px</span></div>\n          <input type=\"range\" class=\"gn-range\" min=\"64\" max=\"180\" step=\"2\" value=\"${curSize}\" data-gn-range=\"size\" />\n        </div>\n\n        <div class=\"gn-set-row\">\n          <div class=\"gn-set-label\"><span>\ud83d\udcad \u6c14\u6ce1\u5927\u5c0f</span><span class=\"ag-obs-mono\">${Math.round(bs * 100)}%</span></div>\n          <div class=\"gn-chip-row\">\n            <button type=\"button\" class=\"gn-chip\" data-gn-bsize-step=\"-0.1\">\uff0d</button>\n            ${[[0.8, '\u5c0f'], [1, '\u9ed8\u8ba4'], [1.2, '\u5927'], [1.45, '\u8d85\u5927']].map(([v, l]) => `<button type=\"button\" class=\"gn-chip ${Math.abs(bs - v) < 0.03 ? 'is-active' : ''}\" data-gn-bsize=\"${v}\">${l}</button>`).join('')}\n            <button type=\"button\" class=\"gn-chip\" data-gn-bsize-step=\"0.1\">\uff0b</button>\n          </div>\n        </div>\n\n        <div class=\"gn-set-row\">\n          <div class=\"gn-set-label\"><span>\ud83d\udd20 \u6c14\u6ce1\u5185\u5b57\u4f53</span><span class=\"ag-obs-mono\">${Math.round(bfs * 100)}%</span></div>\n          <div class=\"gn-chip-row\">\n            <button type=\"button\" class=\"gn-chip\" data-gn-bfont-step=\"-0.1\">\uff0d</button>\n            ${[[0.85, '\u5c0f'], [1, '\u9ed8\u8ba4'], [1.15, '\u4e2d'], [1.3, '\u5927'], [1.45, '\u8d85\u5927']].map(([v, l]) => `<button type=\"button\" class=\"gn-chip ${Math.abs(bfs - v) < 0.03 ? 'is-active' : ''}\" data-gn-bfont=\"${v}\">${l}</button>`).join('')}\n            <button type=\"button\" class=\"gn-chip\" data-gn-bfont-step=\"0.1\">\uff0b</button>\n          </div>\n        </div>\n\n        <div class=\"gn-set-row\">\n          <div class=\"gn-set-label\"><span>\u23f1\ufe0f \u6c14\u6ce1\u81ea\u52a8\u6536\u8d77</span><span class=\"ag-obs-mono\">${autoHide <= 0 ? '\u624b\u52a8\u5173\u95ed' : `${autoHide} \u79d2`}</span></div>\n          <div class=\"gn-chip-row\">\n            ${[[0, '\u5173\u95ed'], [5, '5\u79d2'], [8, '8\u79d2'], [15, '15\u79d2'], [30, '30\u79d2']].map(([v, l]) => `<button type=\"button\" class=\"gn-chip ${autoHide === v ? 'is-active' : ''}\" data-gn-autohide=\"${v}\">${l}</button>`).join('')}\n          </div>\n        </div>\n\n        <div class=\"gn-set-row\">\n          <div class=\"gn-set-label\"><span>\ud83d\udc41 \u4e0d\u900f\u660e\u5ea6</span><span class=\"ag-obs-mono\" data-gn-val=\"opacity\">${curOpacity}%</span></div>\n          <input type=\"range\" class=\"gn-range\" min=\"35\" max=\"100\" step=\"5\" value=\"${curOpacity}\" data-gn-range=\"opacity\" />\n        </div>\n\n        <div class=\"gn-set-row\">\n          <div class=\"gn-set-label\"><span>\ud83c\udfa8 \u9ed8\u8ba4\u76ae\u80a4</span><span style=\"font-size:10px;opacity:.65;\">${curSkin === 'heterochromia' ? '\u7c89\u91d1\u5f02\u77b3' : '\u7ecf\u5178\u7d2b\u77b3'}</span></div>\n          <div class=\"gn-chip-row\">\n            <button type=\"button\" class=\"gn-chip ${curSkin === 'purple' ? 'is-active' : ''}\" data-gn-skin=\"purple\">\ud83d\udc9c \u7ecf\u5178\u7d2b\u77b3</button>\n            <button type=\"button\" class=\"gn-chip ${curSkin === 'heterochromia' ? 'is-active' : ''}\" data-gn-skin=\"heterochromia\">\ud83d\udc97\ud83d\udc9b \u7c89\u91d1\u5f02\u77b3</button>\n          </div>\n        </div>\n\n        <div class=\"gn-set-row\">\n          <div class=\"gn-set-label\">\n            <span>\ud83d\uddbc\ufe0f \u81ea\u5b9a\u4e49\u5f62\u8c61</span>\n            ${hasCustomFrame ? `<button type=\"button\" class=\"gn-chip\" data-gn-act=\"reset-frames\">\u21ba \u6062\u590d\u9ed8\u8ba4</button>` : `<span style=\"font-size:10px;opacity:.65;\">\u9ed8\u8ba4\u4e94\u5e27\u7acb\u7ed8</span>`}\n          </div>\n          <div class=\"gn-chip-row\">\n            <button type=\"button\" class=\"gn-chip ${cf.idle ? 'is-active' : ''}\" data-gn-pick-frame=\"idle\">\u4e3b\u5f62\u8c61${cf.idle ? ' \u2713' : ''}</button>\n            <button type=\"button\" class=\"gn-chip ${cf.eat ? 'is-active' : ''}\" data-gn-pick-frame=\"eat\">\u601d\u8003${cf.eat ? ' \u2713' : ''}</button>\n            <button type=\"button\" class=\"gn-chip ${cf.xd ? 'is-active' : ''}\" data-gn-pick-frame=\"xd\">\u6233\u4e00\u6233${cf.xd ? ' \u2713' : ''}</button>\n            <button type=\"button\" class=\"gn-chip ${cf.grin ? 'is-active' : ''}\" data-gn-pick-frame=\"grin\">\u5f69\u86cb${cf.grin ? ' \u2713' : ''}</button>\n            <button type=\"button\" class=\"gn-chip ${cf.wait ? 'is-active' : ''}\" data-gn-pick-frame=\"wait\">\u786e\u8ba4${cf.wait ? ' \u2713' : ''}</button>\n          </div>\n        </div>\n\n        <div class=\"gn-set-row\">\n          <div class=\"gn-set-label\"><span>\ud83d\udcac \u81ea\u5b9a\u4e49\u6c14\u6ce1\u53f0\u8bcd</span><span style=\"font-size:10px;opacity:.65;\">${customDlgs.length} \u6761</span></div>\n          <div class=\"gn-input-row\">\n            <input id=\"ag-neko-dlg-input\" type=\"text\" class=\"gn-text-input\" maxlength=\"120\" placeholder=\"\u8f93\u5165\u53f0\u8bcd\uff08\u652f\u6301 {ctx_pct} {model}\uff09\" />\n            <button type=\"button\" class=\"gn-chip is-active\" data-gn-act=\"add-dlg\">+ \u6dfb\u52a0</button>\n          </div>\n          ${customDlgs.length > 0 ? `<div class=\"gn-dialogue-list\">${customDlgs.map((line, i) => `<div class=\"gn-dialogue-item\"><span title=\"${esc(line)}\">${esc(line)}</span><button type=\"button\" class=\"gn-del-btn\" data-gn-del-dlg=\"${i}\">\u00d7</button></div>`).join('')}</div>` : ''}\n        </div>\n\n        <div class=\"gn-set-row\">\n          <div class=\"gn-set-label\">\n            <span>\ud83d\udd0a \u6233\u4e00\u4e0b\u97f3\u6548</span>\n            <button type=\"button\" class=\"gn-chip ${st.prefs.soundEnabled ? 'is-active' : ''}\" data-gn-act=\"toggle-sound\">${st.prefs.soundEnabled ? '\u5df2\u5f00\u542f' : '\u5df2\u9759\u97f3'}</button>\n          </div>\n          <div class=\"gn-chip-row\" style=\"margin-bottom:6px;\">\n            ${[['boing', 'Q\u5f39\u53ee\u549a'], ['nya', '\u8f6f\u840c\u55b5\u545c'], ['duck', '\u5c0f\u9ec4\u9e2d'], ['custom', '\u81ea\u5b9a\u4e49']].map(([id, lbl]) => `<button type=\"button\" class=\"gn-chip ${curSet === id ? 'is-active' : ''}\" data-gn-sound=\"${id}\">${lbl}</button>`).join('')}\n          </div>\n          <div class=\"gn-set-label\"><span style=\"font-size:10.5px;opacity:.8;\">\u97f3\u91cf</span><span class=\"ag-obs-mono\" data-gn-val=\"volume\">${curVol}%</span></div>\n          <input type=\"range\" class=\"gn-range\" min=\"0\" max=\"100\" step=\"5\" value=\"${curVol}\" data-gn-range=\"volume\" />\n          <div class=\"gn-card-actions\" style=\"margin-top:6px;\">\n            <button type=\"button\" class=\"gn-btn\" data-gn-act=\"test-sound\">\u25b6 \u8bd5\u542c</button>\n            <button type=\"button\" class=\"gn-btn\" data-gn-act=\"pick-audio\">\ud83c\udfb5 \u9009\u672c\u5730\u97f3\u9891</button>\n          </div>\n          ${curSet === 'custom' ? `<div style=\"font-size:10px;opacity:.75;margin-top:4px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;\">\u5f53\u524d\u81ea\u5b9a\u4e49: ${esc(customLabel)}</div>` : ''}\n        </div>\n\n        <div class=\"gn-set-row\">\n          <div class=\"gn-set-label\"><span>\u26a0\ufe0f \u5ba1\u67e5/\u786e\u8ba4\u63d0\u9192</span><button type=\"button\" class=\"gn-chip ${st.prefs.reviewAlertEnabled !== false ? 'is-active' : ''}\" data-gn-act=\"toggle-review\">${st.prefs.reviewAlertEnabled !== false ? '\u5df2\u5f00\u542f' : '\u5df2\u5173\u95ed'}</button></div>\n          <div class=\"gn-set-label\"><span>\ud83d\udd14 \u786e\u8ba4\u63d0\u9192\u97f3\u6548</span><button type=\"button\" class=\"gn-chip ${st.prefs.reviewAlertSound !== false ? 'is-active' : ''}\" data-gn-act=\"toggle-review-sound\">${st.prefs.reviewAlertSound !== false ? '\u5df2\u5f00\u542f' : '\u5df2\u5173\u95ed'}</button></div>\n          <div class=\"gn-set-label\"><span>\ud83d\ude04 \u601d\u8003\u5b8c\u5472\u7259\u7b11\u5f69\u86cb</span><button type=\"button\" class=\"gn-chip ${st.prefs.completionEasterEgg !== false ? 'is-active' : ''}\" data-gn-act=\"toggle-easter\">${st.prefs.completionEasterEgg !== false ? '\u5df2\u5f00\u542f' : '\u5df2\u5173\u95ed'}</button></div>\n          <div class=\"gn-set-label\" style=\"margin-bottom:0;\"><span>\ud83d\udd14 \u601d\u8003\u5b8c\u63d0\u793a\u97f3</span><button type=\"button\" class=\"gn-chip ${st.prefs.completionSound ? 'is-active' : ''}\" data-gn-act=\"toggle-done-sound\">${st.prefs.completionSound ? '\u5df2\u5f00\u542f' : '\u5df2\u5173\u95ed'}</button></div>\n        </div>\n\n        <div class=\"gn-set-row\">\n          <div class=\"gn-set-label\"><span>\ud83d\udccd \u8d34\u8fb9\u505c\u9760\u89d2\u843d (\u652f\u6301\u76f4\u63a5\u62d6\u62fd)</span></div>\n          <div class=\"gn-chip-row\">\n            ${[['bottom-right', '\u53f3\u4e0b\u89d2'], ['bottom-left', '\u5de6\u4e0b\u89d2'], ['top-right', '\u53f3\u4e0a\u89d2'], ['top-left', '\u5de6\u4e0a\u89d2']].map(([k, lbl]) => `<button type=\"button\" class=\"gn-chip ${curCorner === k ? 'is-active' : ''}\" data-gn-corner=\"${k}\">${lbl}</button>`).join('')}\n          </div>\n        </div>\n      `;\n    }\n\n    function syncPanelVisibility() {\n      const root = document.getElementById(NEKO_ROOT_ID);\n      if (!root) return;\n      root.classList.toggle('is-panel-open', Boolean(st.panelMode));\n      if (st.panelMode === 'card') renderControlCard();\n      else if (st.panelMode === 'settings') renderSettingsPanel();\n      renderBubble();\n    }\n\n    function updateFrameSrcs() {\n      const root = document.getElementById(NEKO_ROOT_ID);\n      if (!root) return;\n      for (const img of root.querySelectorAll('.gn-frame')) {\n        const k = img.getAttribute('data-frame');\n        const src = st.frames[k] || st.frames.idle || st.defaultFrames[k] || st.defaultFrames.idle || '';\n        if (src && img.getAttribute('src') !== src) img.setAttribute('src', src);\n      }\n    }\n\n    function applyBuiltinSkin(skinId) {\n      const skin = skinId === 'heterochromia' ? 'heterochromia' : 'purple';\n      const skinMap = (st.builtinSkins && st.builtinSkins[skin]) || {};\n      const fbMap = (st.builtinSkins && st.builtinSkins.purple) || {};\n      const cf = st.prefs.customFrames || {};\n      for (const k of FRAME_KEYS) {\n        const defSrc = skinMap[k] || fbMap[k] || st.defaultFrames[k] || '';\n        if (defSrc) st.defaultFrames[k] = defSrc;\n        if (!cf[k] && defSrc) st.frames[k] = defSrc;\n      }\n      updateFrameSrcs();\n    }\n\n    function updateNekoWidget() {\n      const root = document.getElementById(NEKO_ROOT_ID);\n      if (!root) return;\n      syncReviewAlert();\n      syncThinkingTransition();\n      updatePoseDom();\n      if (st.bubbleStage > 0) renderBubble();\n      if (st.panelMode === 'card') renderControlCard();\n    }\n\n    function handleCharacterPoke(e) {\n      const now = Date.now();\n      st.pokeCombo = now - st.lastPokeAt <= 1600 ? st.pokeCombo + 1 : 1;\n      st.lastPokeAt = now;\n      const isCombo = st.pokeCombo >= 3;\n      if (isCombo) {\n        st.pokeCombo = 0;\n        st.pokeUntil = 0;\n        triggerCelebrate(2200);\n      } else {\n        st.pokeUntil = now + 1150;\n        if (st.pokeTimer) clearTimeout(st.pokeTimer);\n        st.pokeTimer = setTimeout(() => { st.pokeTimer = null; updatePoseDom(); }, 1170);\n      }\n      playPokeSound(isCombo);\n      const nextPat = (st.prefs.patCount || 0) + 1;\n      st.prefs.patCount = nextPat;\n      void window.__ag_v10_invoke_native('v10:addon:neko:save-prefs', JSON.stringify({ patCount: nextPat })).catch(() => {});\n      const root = document.getElementById(NEKO_ROOT_ID);\n      const rect = root ? root.getBoundingClientRect() : null;\n      const px = e && Number.isFinite(e.clientX) ? e.clientX : (rect ? rect.left + rect.width * 0.5 : window.innerWidth - 60);\n      const py = e && Number.isFinite(e.clientY) ? e.clientY : (rect ? rect.top + rect.height * 0.3 : window.innerHeight - 90);\n      spawnParticles(px, py, isCombo);\n\n      clearReviewTimer();\n      clearPokeBubbleTimer();\n      if (st.panelMode) { st.panelMode = ''; syncPanelVisibility(); }\n      if (st.bubbleStage === 2) {\n        st.bubbleStage = 0;\n        st.currentDialogue = '';\n      } else {\n        st.bubbleStage = 2;\n        st.currentDialogue = pickDialogue();\n        schedulePokeBubbleAutoHide();\n      }\n      updatePoseDom();\n      renderBubble(true);\n    }\n\n    function mountNekoWidget() {\n      if (getPrefs().nekoAssistant === false || !st.booted || st.disposed) {\n        const old = document.getElementById(NEKO_ROOT_ID);\n        if (old) old.remove();\n        return;\n      }\n      if (document.getElementById(NEKO_ROOT_ID) || !document.body) return;\n      const root = document.createElement('div');\n      root.id = NEKO_ROOT_ID;\n      root.setAttribute('data-ag-no-i18n', '1');\n      root.setAttribute('data-ag-no-ctx', '1');\n      root.setAttribute('data-pose', 'idle');\n\n      const framesHtml = FRAME_KEYS.map((k) => {\n        const src = st.frames[k] || st.frames.idle || st.defaultFrames[k] || st.defaultFrames.idle || '';\n        return `<img class=\"gn-frame ${k === 'idle' ? 'is-active' : ''}\" data-frame=\"${k}\" alt=\"Gemini Neko ${k}\" draggable=\"false\" ${src ? `src=\"${src}\"` : ''} />`;\n      }).join('');\n\n      root.innerHTML = `\n        <div class=\"gn-stage\">\n          <div class=\"gn-thought-wrap\">\n            <svg class=\"gn-thought-svg\" viewBox=\"0 0 222 152\" xmlns=\"http://www.w3.org/2000/svg\" aria-hidden=\"true\">\n              <ellipse cx=\"111\" cy=\"57\" rx=\"102\" ry=\"50\" fill=\"#ffffff\" fill-opacity=\"0.96\" stroke=\"#293978\" stroke-width=\"2\" />\n              <ellipse cx=\"150\" cy=\"116\" rx=\"11\" ry=\"7.5\" fill=\"#ffffff\" fill-opacity=\"0.96\" stroke=\"#293978\" stroke-width=\"1.6\" />\n              <ellipse cx=\"168\" cy=\"134\" rx=\"7\" ry=\"5\" fill=\"#ffffff\" fill-opacity=\"0.96\" stroke=\"#293978\" stroke-width=\"1.5\" />\n            </svg>\n            <div class=\"gn-thought-hit\"></div>\n          </div>\n          <div class=\"gn-panel\"></div>\n          <div class=\"gn-avatar-btn\" role=\"button\" aria-label=\"Gemini \u732b\u5a18\u6302\u4ef6\">\n            <div class=\"gn-avatar-flip\"><div class=\"gn-avatar-anim\">${framesHtml}</div></div>\n          </div>\n        </div>`;\n\n      document.body.appendChild(root);\n      applyPosition();\n\n      const avatarBtn = root.querySelector('.gn-avatar-btn');\n      const thoughtHit = root.querySelector('.gn-thought-hit');\n\n      avatarBtn.addEventListener('contextmenu', (e) => {\n        e.preventDefault();\n        e.stopPropagation();\n        if (st.panelMode) st.panelMode = '';\n        else {\n          st.panelMode = 'card';\n          if (st.bubbleStage > 0 && st.bubbleStage !== 4) { clearPokeBubbleTimer(); st.bubbleStage = 0; }\n          void refreshNekoState(true);\n        }\n        syncPanelVisibility();\n      });\n\n      if (thoughtHit) {\n        thoughtHit.addEventListener('click', (e) => {\n          e.stopPropagation();\n          if (st.bubbleStage === 4) return;\n          clearPokeBubbleTimer();\n          st.bubbleStage = 2;\n          st.currentDialogue = pickDialogue();\n          renderBubble(true);\n          schedulePokeBubbleAutoHide();\n        });\n        thoughtHit.addEventListener('mouseenter', () => { st.bubbleHovered = true; clearPokeBubbleTimer(); });\n        thoughtHit.addEventListener('mouseleave', () => { st.bubbleHovered = false; schedulePokeBubbleAutoHide(); });\n      }\n\n      let drag = null;\n      avatarBtn.addEventListener('focus', () => { try { avatarBtn.blur(); } catch {} });\n      avatarBtn.addEventListener('pointerdown', (e) => {\n        if (e.pointerType === 'mouse' && e.button !== 0) return;\n        e.preventDefault();\n        e.stopPropagation();\n        const r = root.getBoundingClientRect();\n        drag = { id: e.pointerId, sx: e.clientX, sy: e.clientY, ox: r.left, oy: r.top, moved: false, t: Date.now() };\n        avatarBtn.classList.add('is-pressed');\n        try { avatarBtn.setPointerCapture(e.pointerId); } catch {}\n        playPressSound();\n      });\n      avatarBtn.addEventListener('pointermove', (e) => {\n        if (!drag || e.pointerId !== drag.id) return;\n        const dx = e.clientX - drag.sx, dy = e.clientY - drag.sy;\n        if (!drag.moved && dx * dx + dy * dy >= 81) {\n          drag.moved = true;\n          avatarBtn.classList.remove('is-pressed');\n          root.classList.add('is-dragging');\n        }\n        if (drag.moved) setPetLeftTop(drag.ox + dx, drag.oy + dy);\n      });\n      const finishDrag = (e, canceled) => {\n        if (!drag || e.pointerId !== drag.id) return;\n        const cd = drag;\n        drag = null;\n        avatarBtn.classList.remove('is-pressed');\n        root.classList.remove('is-dragging');\n        try { avatarBtn.releasePointerCapture(e.pointerId); } catch {}\n        if (canceled) return;\n        if (!cd.moved && Date.now() - cd.t < 750) { handleCharacterPoke(e); return; }\n        const vw = Math.max(200, window.innerWidth || 1280);\n        const vh = Math.max(200, window.innerHeight || 800);\n        const sz = st.prefs.size || 112;\n        const r = root.getBoundingClientRect();\n        const cx = r.left + sz / 2, cy = r.top + sz / 2;\n        let tl = r.left, tt = r.top;\n        if (cx < vw * 0.25) tl = 0; else if (cx > vw * 0.75) tl = vw - sz;\n        if (cy < vh * 0.25) tt = 36; else if (cy > vh * 0.75) tt = vh - sz;\n        const fp = setPetLeftTop(tl, tt) || { left: tl, top: tt };\n        void saveNekoPrefsPatch({ anchor: computeAnchorFromRect(fp.left, fp.top, sz) });\n      };\n      avatarBtn.addEventListener('pointerup', (e) => finishDrag(e, false));\n      avatarBtn.addEventListener('pointercancel', (e) => finishDrag(e, true));\n\n      const addDlgFromInput = () => {\n        const inp = root.querySelector('#ag-neko-dlg-input');\n        if (!inp) return;\n        const text = String(inp.value || '').trim().slice(0, 120);\n        if (!text) return;\n        const prev = Array.isArray(st.prefs.customDialogues) ? st.prefs.customDialogues : [];\n        if (prev.includes(text)) { inp.value = ''; return; }\n        void saveNekoPrefsPatch({ customDialogues: [text, ...prev].slice(0, 60) }).then(() => renderSettingsPanel());\n      };\n\n      root.addEventListener('click', (e) => {\n        const actEl = e.target && e.target.closest ? e.target.closest('[data-gn-act]') : null;\n        if (actEl) {\n          e.stopPropagation();\n          const act = actEl.getAttribute('data-gn-act');\n          if (act === 'close-panel') { st.panelMode = ''; syncPanelVisibility(); }\n          else if (act === 'open-settings') { st.panelMode = 'settings'; syncPanelVisibility(); }\n          else if (act === 'back-card') { st.panelMode = 'card'; syncPanelVisibility(); }\n          else if (act === 'open-observer') { st.panelMode = ''; syncPanelVisibility(); void openObserverModal(); }\n          else if (act === 'say-line') {\n            st.panelMode = ''; syncPanelVisibility();\n            clearPokeBubbleTimer();\n            st.bubbleStage = 2; st.currentDialogue = pickDialogue();\n            renderBubble(true); schedulePokeBubbleAutoHide();\n          } else if (act === 'refresh') { void refreshNekoState(true); }\n          else if (act === 'add-dlg') { addDlgFromInput(); }\n          else if (act === 'reset-frames') {\n            void window.__ag_v10_invoke_native('v10:addon:neko:reset-frames', JSON.stringify({ frameKey: '' })).then((res) => {\n              if (res && res.ok) {\n                if (res.prefs) st.prefs = Object.assign({}, st.prefs, res.prefs);\n                if (res.defaultFrames) st.defaultFrames = res.defaultFrames;\n                if (res.builtinSkins) st.builtinSkins = res.builtinSkins;\n                if (res.frames) st.frames = res.frames;\n                updateFrameSrcs(); renderSettingsPanel();\n              }\n            });\n          } else if (act === 'toggle-sound') {\n            const nxt = !st.prefs.soundEnabled;\n            void saveNekoPrefsPatch({ soundEnabled: nxt });\n            if (nxt) warmSounds(); else suspendAudioNow();\n            renderSettingsPanel();\n          } else if (act === 'test-sound') {\n            if (!st.prefs.soundEnabled) void saveNekoPrefsPatch({ soundEnabled: true });\n            warmSounds(); playPokeSound(false);\n          } else if (act === 'pick-audio') {\n            void window.__ag_v10_invoke_native('v10:addon:neko:pick-audio', '{}', 60000).then((res) => {\n              if (res && res.ok) {\n                if (res.prefs) st.prefs = Object.assign({}, st.prefs, res.prefs);\n                if (res.customAudio) {\n                  st.customAudio = res.customAudio;\n                  delete decodedAudio.custom; delete decodingAudio.custom;\n                  warmSounds(); playPokeSound(false);\n                }\n                renderSettingsPanel();\n              }\n            });\n          } else if (act === 'toggle-review') {\n            void saveNekoPrefsPatch({ reviewAlertEnabled: st.prefs.reviewAlertEnabled === false });\n            syncReviewAlert(); updatePoseDom(); renderSettingsPanel();\n          } else if (act === 'toggle-review-sound') {\n            const nxt = st.prefs.reviewAlertSound === false;\n            void saveNekoPrefsPatch({ reviewAlertSound: nxt });\n            if (nxt) { warmSounds(); playSoundKey('review_alert', st.soundsB64.review_alert, 0, 'alert'); }\n            renderSettingsPanel();\n          } else if (act === 'toggle-easter') {\n            void saveNekoPrefsPatch({ completionEasterEgg: st.prefs.completionEasterEgg === false });\n            renderSettingsPanel();\n          } else if (act === 'toggle-done-sound') {\n            void saveNekoPrefsPatch({ completionSound: !st.prefs.completionSound });\n            renderSettingsPanel();\n          }\n          return;\n        }\n        const bsz = e.target.closest && e.target.closest('[data-gn-bsize]');\n        if (bsz) { e.stopPropagation(); void saveNekoPrefsPatch({ bubbleScale: Number(bsz.getAttribute('data-gn-bsize')) }); renderSettingsPanel(); return; }\n        const bszStep = e.target.closest && e.target.closest('[data-gn-bsize-step]');\n        if (bszStep) { e.stopPropagation(); void saveNekoPrefsPatch({ bubbleScale: Math.max(0.65, Math.min(1.6, Math.round(((Number(st.prefs.bubbleScale) || 1) + Number(bszStep.getAttribute('data-gn-bsize-step'))) * 100) / 100)) }); renderSettingsPanel(); return; }\n        const bfn = e.target.closest && e.target.closest('[data-gn-bfont]');\n        if (bfn) { e.stopPropagation(); void saveNekoPrefsPatch({ bubbleFontScale: Number(bfn.getAttribute('data-gn-bfont')) }); renderSettingsPanel(); return; }\n        const bfnStep = e.target.closest && e.target.closest('[data-gn-bfont-step]');\n        if (bfnStep) { e.stopPropagation(); void saveNekoPrefsPatch({ bubbleFontScale: Math.max(0.75, Math.min(1.6, Math.round(((Number(st.prefs.bubbleFontScale) || 1) + Number(bfnStep.getAttribute('data-gn-bfont-step'))) * 100) / 100)) }); renderSettingsPanel(); return; }\n        const ah = e.target.closest && e.target.closest('[data-gn-autohide]');\n        if (ah) { e.stopPropagation(); const sec = Number(ah.getAttribute('data-gn-autohide')); void saveNekoPrefsPatch({ bubbleAutoHideSec: sec }); if (st.bubbleStage === 2) { if (sec <= 0) clearPokeBubbleTimer(); else schedulePokeBubbleAutoHide(); } renderSettingsPanel(); return; }\n        const pf = e.target.closest && e.target.closest('[data-gn-pick-frame]');\n        if (pf) {\n          e.stopPropagation();\n          void window.__ag_v10_invoke_native('v10:addon:neko:pick-frame', JSON.stringify({ frameKey: pf.getAttribute('data-gn-pick-frame') }), 60000).then((res) => {\n            if (res && res.ok) {\n              if (res.prefs) st.prefs = Object.assign({}, st.prefs, res.prefs);\n              if (res.frameKey && res.dataUrl) { st.frames[res.frameKey] = res.dataUrl; updateFrameSrcs(); }\n              renderSettingsPanel();\n            }\n          });\n          return;\n        }\n        const dd = e.target.closest && e.target.closest('[data-gn-del-dlg]');\n        if (dd) {\n          e.stopPropagation();\n          const idx = Number(dd.getAttribute('data-gn-del-dlg'));\n          const prev = Array.isArray(st.prefs.customDialogues) ? st.prefs.customDialogues : [];\n          void saveNekoPrefsPatch({ customDialogues: prev.filter((_, i) => i !== idx) }).then(() => renderSettingsPanel());\n          return;\n        }\n        const sk = e.target.closest && e.target.closest('[data-gn-skin]');\n        if (sk) {\n          e.stopPropagation();\n          const nextSkin = sk.getAttribute('data-gn-skin') === 'heterochromia' ? 'heterochromia' : 'purple';\n          st.prefs.skin = nextSkin; applyBuiltinSkin(nextSkin);\n          void saveNekoPrefsPatch({ skin: nextSkin }); renderSettingsPanel();\n          return;\n        }\n        const ss = e.target.closest && e.target.closest('[data-gn-sound]');\n        if (ss) {\n          e.stopPropagation();\n          void saveNekoPrefsPatch({ soundSet: ss.getAttribute('data-gn-sound'), soundEnabled: true });\n          warmSounds(); playPokeSound(false); renderSettingsPanel();\n          return;\n        }\n        const cn = e.target.closest && e.target.closest('[data-gn-corner]');\n        if (cn) {\n          e.stopPropagation();\n          const [va, ha] = cn.getAttribute('data-gn-corner').split('-');\n          void saveNekoPrefsPatch({ anchor: { v: 2, hAnchor: ha === 'left' ? 'left' : 'right', hDist: 0, vAnchor: va === 'top' ? 'top' : 'bottom', vDist: va === 'top' ? 36 : 0 } });\n          renderSettingsPanel();\n        }\n      });\n\n      root.addEventListener('keydown', (e) => {\n        if (e.target && e.target.id === 'ag-neko-dlg-input') {\n          e.stopPropagation();\n          if (e.key === 'Enter') { e.preventDefault(); addDlgFromInput(); }\n          else if (e.key === 'Escape') { e.preventDefault(); st.panelMode = ''; syncPanelVisibility(); }\n        }\n      });\n      root.addEventListener('input', (e) => {\n        const rg = e.target && e.target.closest ? e.target.closest('[data-gn-range]') : null;\n        if (!rg) return;\n        const k = rg.getAttribute('data-gn-range'), v = Number(rg.value);\n        if (k === 'size') { root.classList.add('is-resizing'); st.prefs.size = v; const l = root.querySelector('[data-gn-val=\"size\"]'); if (l) l.textContent = `${v}px`; applyPosition(); }\n        else if (k === 'opacity') { st.prefs.opacity = Math.round(v) / 100; const l = root.querySelector('[data-gn-val=\"opacity\"]'); if (l) l.textContent = `${v}%`; applyPosition(); }\n        else if (k === 'volume') { st.prefs.volume = Math.round(v) / 100; const l = root.querySelector('[data-gn-val=\"volume\"]'); if (l) l.textContent = `${v}%`; }\n      });\n      root.addEventListener('change', (e) => {\n        const rg = e.target && e.target.closest ? e.target.closest('[data-gn-range]') : null;\n        if (!rg) return;\n        root.classList.remove('is-resizing');\n        const k = rg.getAttribute('data-gn-range'), v = Number(rg.value);\n        if (k === 'size') void saveNekoPrefsPatch({ size: v });\n        else if (k === 'opacity') void saveNekoPrefsPatch({ opacity: Math.round(v) / 100 });\n        else if (k === 'volume') void saveNekoPrefsPatch({ volume: Math.round(v) / 100 });\n      });\n\n      updateNekoWidget();\n    }\n\n    // \u2500\u2500 Context Deep Observer Modal \u2500\u2500\n    function ensureObserverModal() {\n      let modal = document.getElementById(OBS_MODAL_ID);\n      if (modal || !document.body) return modal;\n      modal = document.createElement('div');\n      modal.id = OBS_MODAL_ID;\n      modal.setAttribute('data-ag-no-i18n', '1');\n      modal.setAttribute('data-ag-no-ctx', '1');\n      modal.innerHTML = `\n        <div class=\"ag-obs-card\">\n          <div class=\"ag-obs-head\">\n            <div style=\"display:flex;align-items:center;gap:10px;min-width:0;flex:1;\">\n              <span data-ag-obs-title=\"1\" style=\"font-size:15px;font-weight:800;white-space:nowrap;\"></span>\n              <select class=\"ag-obs-select\" id=\"ag-obs-conv-select\"></select>\n            </div>\n            <div style=\"display:flex;align-items:center;gap:6px;\">\n              <button type=\"button\" class=\"gn-chip\" data-ag-obs-refresh=\"1\">\ud83d\udd04</button>\n              <button type=\"button\" class=\"gn-chip\" data-ag-obs-close=\"1\" style=\"font-size:13px;padding:4px 10px;\">\u00d7</button>\n            </div>\n          </div>\n          <div class=\"ag-obs-body\" id=\"ag-obs-body\"></div>\n        </div>`;\n      modal.addEventListener('click', (e) => {\n        if (e.target === modal || (e.target.closest && e.target.closest('[data-ag-obs-close]'))) {\n          closeObserverModal();\n          return;\n        }\n        if (e.target.closest && e.target.closest('[data-ag-obs-refresh]') && st.obsConvId) {\n          void loadObserverBreakdown(st.obsConvId);\n        }\n      });\n      modal.addEventListener('change', (e) => {\n        const sel = e.target.closest && e.target.closest('#ag-obs-conv-select');\n        if (sel) {\n          st.obsConvId = sel.value || '';\n          if (st.obsConvId) void loadObserverBreakdown(st.obsConvId);\n          else { st.obsBreakdown = null; renderObserverModal(); }\n        }\n      });\n      document.body.appendChild(modal);\n      return modal;\n    }\n\n    async function loadObserverBreakdown(convId) {\n      if (!convId) { st.obsBreakdown = null; renderObserverModal(); return; }\n      st.obsLoading = true;\n      renderObserverModal();\n      try {\n        const bd = await window.__ag_v10_invoke_native('v10:addon:neko:get-breakdown', JSON.stringify({ convId }), 8000);\n        if (st.obsConvId === convId && bd && bd.ok) st.obsBreakdown = bd;\n      } catch {}\n      st.obsLoading = false;\n      renderObserverModal();\n    }\n\n    async function openObserverModal() {\n      if (getPrefs().contextObserver === false) return;\n      const modal = ensureObserverModal();\n      if (!modal) return;\n      st.obsModalOpen = true;\n      modal.classList.add('is-open');\n      st.obsConvId = detectConvId();\n      st.obsBreakdown = null;\n      renderObserverModal();\n      try {\n        const listRes = await window.__ag_v10_invoke_native('v10:addon:neko:list-conversations', '{}', 6000);\n        st.obsConvList = listRes && Array.isArray(listRes.conversations) ? listRes.conversations : [];\n      } catch { st.obsConvList = []; }\n      if (!st.obsConvId && st.obsConvList.length > 0) st.obsConvId = st.obsConvList[0].id;\n      if (st.obsConvId) await loadObserverBreakdown(st.obsConvId);\n      else renderObserverModal();\n    }\n\n    function closeObserverModal() {\n      st.obsModalOpen = false;\n      const modal = document.getElementById(OBS_MODAL_ID);\n      if (modal) modal.classList.remove('is-open');\n    }\n\n    function renderObserverModal() {\n      const modal = document.getElementById(OBS_MODAL_ID);\n      if (!modal || !st.obsModalOpen) return;\n      const en = isEn();\n      const titleEl = modal.querySelector('[data-ag-obs-title=\"1\"]');\n      if (titleEl) titleEl.textContent = en ? '\u2726 Context Deep Observer' : '\u2726 \u4e0a\u4e0b\u6587\u6df1\u5ea6\u89c2\u5bdf\u7a97\u53e3';\n      const selEl = modal.querySelector('#ag-obs-conv-select');\n      if (selEl) {\n        const opts = [];\n        const hasMatch = Boolean(st.obsConvId && st.obsConvList.some((c) => c.id === st.obsConvId));\n        if (!st.obsConvId) opts.push(`<option value=\"\" selected>${en ? 'New Conversation (No Data)' : '\u5f53\u524d\u65b0\u5bf9\u8bdd (\u6682\u65e0\u8bb0\u5f55)'}</option>`);\n        else if (!hasMatch) opts.push(`<option value=\"${esc(st.obsConvId)}\" selected>${en ? 'Current' : '\u5f53\u524d\u5bf9\u8bdd'} (${esc(st.obsConvId.slice(0, 8))})</option>`);\n        for (const c of st.obsConvList) {\n          opts.push(`<option value=\"${esc(c.id)}\" ${c.id === st.obsConvId ? 'selected' : ''}>${esc(c.title)} (${c.rounds}${en ? 'r' : '\u8f6e'} ${c.steps}${en ? 's' : '\u6b65'})</option>`);\n        }\n        const optsHtml = opts.join('');\n        if (selEl.__obsOptsHtml !== optsHtml) { selEl.__obsOptsHtml = optsHtml; selEl.innerHTML = optsHtml; }\n        if (selEl.value !== (st.obsConvId || '')) selEl.value = st.obsConvId || '';\n      }\n\n      const bodyEl = modal.querySelector('#ag-obs-body');\n      if (!bodyEl) return;\n      const bd = st.obsBreakdown;\n      if (!bd && st.obsLoading) {\n        bodyEl.innerHTML = `<div class=\"ag-obs-box\" style=\"text-align:center;padding:24px;opacity:.75;\">${en ? 'Analyzing conversation context\u2026' : '\u6b63\u5728\u89e3\u6790\u4f1a\u8bdd\u4e0a\u4e0b\u6587\u4e0e\u5de5\u5177\u6784\u6210\u2026'}</div>`;\n        return;\n      }\n      const curTok = (bd && bd.currentTokens) || 0;\n      const maxTok = (bd && bd.observedCeiling) || 0;\n      const pct = maxTok > 0 ? Math.min(100, Math.round((curTok / maxTok) * 1000) / 10) : 0;\n      const srvGroups = (bd && bd.serverTokenBreakdown && bd.serverTokenBreakdown.groups) || [];\n      const cats = (bd && Array.isArray(bd.categories)) ? bd.categories : [];\n      const skills = (bd && Array.isArray(bd.activeSkills)) ? bd.activeSkills : [];\n      const heavy = (bd && Array.isArray(bd.heaviestSteps)) ? bd.heaviestSteps : [];\n      const topFiles = (bd && Array.isArray(bd.topFiles)) ? bd.topFiles : [];\n      const hitStr = bd && bd.cacheHitPct !== null && bd.cacheHitPct !== undefined ? `${bd.cacheHitPct}%` : '\u2014';\n      const ttftSec = bd && bd.ttftMs > 0 ? `${(bd.ttftMs / 1000).toFixed(2)}s` : '';\n\n      bodyEl.innerHTML = `\n        <div class=\"ag-obs-cards\">\n          <div class=\"ag-obs-box\">\n            <div class=\"ag-obs-kv-k\">${en ? 'Turns / Steps' : '\u8f6e\u6b21 / \u6b65\u6570'}</div>\n            <div class=\"ag-obs-kv-v ag-obs-mono\">${(bd && bd.rounds) || 0}${en ? 'r' : '\u8f6e'} ${(bd && bd.steps) || 0}${en ? 's' : '\u6b65'}</div>\n          </div>\n          <div class=\"ag-obs-box\">\n            <div class=\"ag-obs-kv-k\">${en ? 'Context Window' : '\u4e0a\u4e0b\u6587\u5360\u7528'}</div>\n            <div class=\"ag-obs-kv-v ag-obs-mono\" style=\"color:${pctCol(pct)};\">${fmtTok(curTok)} / ${maxTok ? fmtTok(maxTok) : '?'} (${pct}%)</div>\n          </div>\n          <div class=\"ag-obs-box\">\n            <div class=\"ag-obs-kv-k\">${en ? 'Cache Hit Rate' : '\u7cbe\u51c6\u7f13\u5b58\u547d\u4e2d\u7387'}</div>\n            <div class=\"ag-obs-kv-v ag-obs-mono\" style=\"color:#38bdf8;\">${hitStr}</div>\n          </div>\n          <div class=\"ag-obs-box\">\n            <div class=\"ag-obs-kv-k\">${en ? 'Output Speed' : '\u5b9e\u65f6\u751f\u6210\u901f\u5ea6'}</div>\n            <div class=\"ag-obs-kv-v ag-obs-mono\">${(bd && bd.tokPerSec) || 0} tok/s${ttftSec ? ` <span style=\"font-size:10.5px;opacity:.65;\">(${ttftSec})</span>` : ''}</div>\n          </div>\n        </div>\n\n        ${srvGroups.length > 0 ? `\n          <div class=\"ag-obs-box\">\n            <div class=\"ag-obs-box-title\">\n              <span>\ud83e\udde0 ${en ? 'Server Context Breakdown (System / Tools / Chat)' : '\u670d\u52a1\u7aef\u4e0a\u4e0b\u6587\u7cbe\u51c6\u6784\u6210 (System / Tools / Chat)'}</span>\n              <span class=\"ag-obs-mono\">${fmtTok(curTok)} tok${bd && bd.modelLabel ? ` \u00b7 ${esc(bd.modelLabel)}` : ''}</span>\n            </div>\n            ${srvGroups.map((g) => {\n              const gp = curTok > 0 ? Math.min(100, Math.round((g.numTokens / curTok) * 1000) / 10) : 0;\n              return `\n                <div class=\"ag-obs-bar-row\">\n                  <div class=\"ag-obs-bar-meta\"><span>${esc(g.name)}</span><span class=\"ag-obs-mono\">${fmtTok(g.numTokens)} tok (${gp}%)</span></div>\n                  <div class=\"ag-obs-bar-track\"><div class=\"ag-obs-bar-fill\" style=\"width:${Math.max(2, gp)}%;background:#8b5cf6;\"></div></div>\n                </div>`;\n            }).join('')}\n          </div>` : ''}\n\n        <div style=\"display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:10px;\">\n          <div class=\"ag-obs-box\">\n            <div class=\"ag-obs-box-title\"><span>\ud83d\udee0 ${en ? 'Active Window Tool Usage' : '\u6d3b\u8dc3\u7a97\u53e3\u5de5\u5177\u6d88\u8017\u4f30\u7b97'}</span><span class=\"ag-obs-mono\">${(bd && bd.activeToolCallsCount) || 0} ${en ? 'calls' : '\u6b21'}</span></div>\n            ${cats.length > 0 ? cats.map((c) => `\n              <div class=\"ag-obs-row\">\n                <span>${esc(en ? (c.labelEn || c.label) : c.label)} (${c.count})</span>\n                <span class=\"ag-obs-mono\" style=\"opacity:.85;\">~${fmtTok(c.estTokens)} tok</span>\n              </div>`).join('') : `<div style=\"font-size:11.5px;opacity:.6;\">${en ? 'No tool calls in active window' : '\u5f53\u524d\u7a97\u53e3\u6682\u65e0\u5de5\u5177\u8c03\u7528'}</div>`}\n          </div>\n\n          <div class=\"ag-obs-box\">\n            <div class=\"ag-obs-box-title\"><span>\ud83d\udcda ${en ? 'Loaded Skills & Compactions' : '\u5df2\u52a0\u8f7d\u6280\u80fd\u4e0e\u538b\u7f29\u72b6\u6001'}</span><span>${en ? 'Compacts' : '\u538b\u7f29'} ${(bd && bd.compactCount) || 0}</span></div>\n            ${skills.length > 0 ? skills.map((s) => `\n              <div class=\"ag-obs-row\"><span>${esc(s.name)}</span><span class=\"ag-obs-mono\">~${fmtTok(s.estTokens)} tok</span></div>\n            `).join('') : `<div style=\"font-size:11.5px;opacity:.6;\">${en ? 'No extra SKILL.md loaded in active window' : '\u5f53\u524d\u7a97\u53e3\u672a\u989d\u5916\u52a0\u8f7d SKILL.md'}</div>`}\n            ${bd && bd.checkpointSummaryEstTokens > 0 ? `<div class=\"ag-obs-row\" style=\"margin-top:6px;opacity:.78;border-top:1px dashed var(--border,rgba(148,163,184,.2));padding-top:6px;\"><span>${en ? 'Compaction Summary' : '\u538b\u7f29\u6458\u8981\u5360\u7528'}</span><span class=\"ag-obs-mono\">~${fmtTok(bd.checkpointSummaryEstTokens)} tok</span></div>` : ''}\n          </div>\n        </div>\n\n        ${heavy.length > 0 ? `\n          <div class=\"ag-obs-box\">\n            <div class=\"ag-obs-box-title\"><span>\ud83c\udfcb ${en ? 'Heaviest Steps Top 5' : '\u6700\u91cd\u6b65\u9aa4 Top 5'}</span></div>\n            ${heavy.map((s, i) => `\n              <div class=\"ag-obs-row\">\n                <span style=\"overflow:hidden;text-overflow:ellipsis;white-space:nowrap;\">#${i + 1} [${esc(s.tool)}] ${esc(s.target)}</span>\n                <span class=\"ag-obs-mono\" style=\"flex-shrink:0;\">~${fmtTok(s.estTokens)} tok</span>\n              </div>`).join('')}\n          </div>` : ''}\n\n        ${topFiles.length > 0 ? `\n          <div class=\"ag-obs-box\">\n            <div class=\"ag-obs-box-title\"><span>\ud83d\udcc4 ${en ? 'Frequent Read / Edited Files' : '\u9ad8\u9891\u8bfb\u5199\u6587\u4ef6 Top 5'}</span></div>\n            ${topFiles.map((f) => `\n              <div class=\"ag-obs-row\">\n                <span class=\"ag-obs-mono\" style=\"overflow:hidden;text-overflow:ellipsis;white-space:nowrap;\">${esc(f.label)} (${en ? 'R' : '\u8bfb'}${f.readCount}/${en ? 'W' : '\u5199'}${f.editCount})</span>\n                <span class=\"ag-obs-mono\" style=\"flex-shrink:0;\">~${fmtTok(f.estTokens)} tok</span>\n              </div>`).join('')}\n          </div>` : ''}\n\n        <div style=\"font-size:11px;opacity:.68;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px;\">\n          <span>${en ? 'Press Esc to close' : '\u6309 Esc \u6216\u70b9\u51fb\u906e\u7f69\u5173\u95ed\u672c\u89c2\u5bdf\u7a97'}</span>\n          <span class=\"ag-obs-mono\">${en ? 'In' : '\u65b0\u8f93\u5165'} ${fmtTok(bd && bd.totalInputTokens)} \u00b7 ${en ? 'Cache' : '\u7f13\u5b58'} ${fmtTok(bd && bd.totalCacheReadTokens)} \u00b7 ${en ? 'Out' : '\u8f93\u51fa'} ${fmtTok(bd && bd.totalOutputTokens)}</span>\n        </div>`;\n    }\n\n    let refreshBusy = false;\n    async function refreshNekoState(force = false) {\n      if (st.disposed || getPrefs().nekoAssistant === false) return;\n      if (refreshBusy && !force) return;\n      refreshBusy = true;\n      const cid = detectConvId();\n      const seq = st.refreshSeq;\n      try {\n        const res = await window.__ag_v10_invoke_native('v10:addon:neko:get-state', JSON.stringify({ convId: cid, force: Boolean(force) }), 6000);\n        if (seq !== st.refreshSeq || detectConvId() !== cid) return;\n        if (res && res.ok) {\n          st.convState = res.conv || null;\n          st.waitingProjects = Array.isArray(res.waitingProjects) ? res.waitingProjects : [];\n          updateNekoWidget();\n        }\n      } catch {} finally { refreshBusy = false; }\n    }\n\n    function syncConvChanged() {\n      const next = detectConvId();\n      if (next === st.activeConvId) return false;\n      const prev = st.activeConvId;\n      st.activeConvId = next;\n      st.refreshSeq += 1;\n      st.convState = null;\n      st.wasThinking = false;\n      updateNekoWidget();\n      if (prev !== '__init__') void refreshNekoState(true);\n      return true;\n    }\n\n    const onCompStart = () => { st.composing = true; };\n    const onCompEnd = () => { st.composing = false; };\n    const onVisChange = () => { if (document.hidden) suspendAudioNow(); else void refreshNekoState(false); };\n    const onWinResize = () => { requestAnimationFrame(applyPosition); };\n    const onDocClick = (e) => {\n      const root = document.getElementById(NEKO_ROOT_ID);\n      if (st.panelMode && root && !root.contains(e.target)) { st.panelMode = ''; syncPanelVisibility(); }\n      if (root && root.contains(e.target)) return;\n      if (st.activeReview && isConfirmTarget(e.target)) markReviewConfirmed();\n    };\n    const onDocKeydown = (e) => {\n      if (e.target && e.target.id === 'ag-neko-dlg-input') return;\n      if (e.key === 'Escape') {\n        if (st.obsModalOpen) { closeObserverModal(); return; }\n        if (st.panelMode) { st.panelMode = ''; syncPanelVisibility(); return; }\n        if (st.bubbleStage > 0) { clearReviewTimer(); clearPokeBubbleTimer(); st.bubbleStage = 0; renderBubble(); }\n      }\n    };\n    const onAddonPrefsSync = () => {\n      if (getPrefs().nekoAssistant !== false) {\n        if (st.booted) mountNekoWidget();\n      } else {\n        st.panelMode = '';\n        st.bubbleStage = 0;\n        const old = document.getElementById(NEKO_ROOT_ID);\n        if (old) old.remove();\n      }\n      if (getPrefs().contextObserver === false && st.obsModalOpen) closeObserverModal();\n    };\n    const onOpenNekoSettings = () => {\n      if (getPrefs().nekoAssistant === false) return;\n      if (!document.getElementById(NEKO_ROOT_ID)) mountNekoWidget();\n      st.panelMode = 'settings';\n      syncPanelVisibility();\n    };\n    const onOpenObserver = () => { void openObserverModal(); };\n\n    document.addEventListener('compositionstart', onCompStart, true);\n    document.addEventListener('compositionend', onCompEnd, true);\n    document.addEventListener('visibilitychange', onVisChange);\n    window.addEventListener('resize', onWinResize);\n    document.addEventListener('click', onDocClick, true);\n    document.addEventListener('keydown', onDocKeydown, true);\n    document.addEventListener('__ag_v10_addon_prefs_sync', onAddonPrefsSync);\n    document.addEventListener('__ag_v10_open_neko_settings', onOpenNekoSettings);\n    document.addEventListener('__ag_v10_open_context_observer', onOpenObserver);\n\n    let pollTick = 0;\n    let bootRetryTimer = null;\n    function bootNekoAssets(attempt = 0) {\n      if (st.disposed) return;\n      void window.__ag_v10_invoke_native('v10:addon:neko:boot', '{}', 8000).then((boot) => {\n        if (st.disposed) return;\n        if (boot && boot.ok && boot.frames && boot.frames.idle) {\n          if (boot.prefs) st.prefs = Object.assign({}, st.prefs, boot.prefs);\n          st.frames = boot.frames;\n          if (boot.defaultFrames) st.defaultFrames = boot.defaultFrames;\n          if (boot.builtinSkins) st.builtinSkins = boot.builtinSkins;\n          if (boot.sounds) st.soundsB64 = boot.sounds;\n          if (boot.customAudio) st.customAudio = boot.customAudio;\n          st.booted = true;\n          mountNekoWidget();\n          updateFrameSrcs();\n          applyPosition();\n          void refreshNekoState(true);\n          return;\n        }\n        if (attempt < 5) {\n          bootRetryTimer = setTimeout(() => { bootRetryTimer = null; bootNekoAssets(attempt + 1); }, 600 * (attempt + 1));\n        } else {\n          st.booted = true;\n          mountNekoWidget();\n        }\n      }).catch(() => {\n        if (!st.disposed && attempt < 5) {\n          bootRetryTimer = setTimeout(() => { bootRetryTimer = null; bootNekoAssets(attempt + 1); }, 800 * (attempt + 1));\n        }\n      });\n    }\n    bootNekoAssets(0);\n\n    st.pollTimer = setInterval(() => {\n      if (st.disposed || getPrefs().nekoAssistant === false) return;\n      if (!document.getElementById(NEKO_ROOT_ID) && st.booted) mountNekoWidget();\n      pollTick += 1;\n      const switched = syncConvChanged();\n      syncReviewAlert();\n      syncThinkingTransition();\n      updatePoseDom();\n      if (!switched && pollTick % 6 === 0) {\n        void refreshNekoState(isThinkingNow() || Boolean(st.activeReview));\n      }\n    }, 280);\n\n    cleanups.push(() => {\n      st.disposed = true;\n      if (st.pollTimer) { clearInterval(st.pollTimer); st.pollTimer = null; }\n      if (bootRetryTimer) { clearTimeout(bootRetryTimer); bootRetryTimer = null; }\n      clearReviewTimer();\n      clearPokeBubbleTimer();\n      if (st.pokeTimer) clearTimeout(st.pokeTimer);\n      if (st.celebrateTimer) clearTimeout(st.celebrateTimer);\n      suspendAudioNow();\n      document.removeEventListener('compositionstart', onCompStart, true);\n      document.removeEventListener('compositionend', onCompEnd, true);\n      document.removeEventListener('visibilitychange', onVisChange);\n      window.removeEventListener('resize', onWinResize);\n      document.removeEventListener('click', onDocClick, true);\n      document.removeEventListener('keydown', onDocKeydown, true);\n      document.removeEventListener('__ag_v10_addon_prefs_sync', onAddonPrefsSync);\n      document.removeEventListener('__ag_v10_open_neko_settings', onOpenNekoSettings);\n      document.removeEventListener('__ag_v10_open_context_observer', onOpenObserver);\n      try { document.getElementById(NEKO_ROOT_ID)?.remove?.(); } catch {}\n      try { document.getElementById(OBS_MODAL_ID)?.remove?.(); } catch {}\n      try { document.getElementById(NEKO_STYLE_ID)?.remove?.(); } catch {}\n    });\n  })();\n\n  // \u2500\u2500 7. Official Context Ring Popup Enhancer \u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\n  (function initContextRingEnhancer() {\n    const BOX_ID = 'ag-ctx-ring-converged-box';\n    const POPUP_SURFACE_SEL = '[role=\"dialog\"], [role=\"menu\"], [data-slot$=\"-content\"], [data-hover-card-popup]';\n    const isRingOn = () => getPrefs().contextRingEnhance !== false;\n    const syncRingEnhanceAttr = () => {\n      try {\n        document.documentElement.setAttribute('data-ag-ctx-ring-enhance', isRingOn() ? '1' : '0');\n      } catch {}\n    };\n    syncRingEnhanceAttr();\n\n    const escHtml = (v) => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\"/g, '&quot;');\n    const fmtTok = (n) => {\n      const v = Number(n) || 0;\n      if (v >= 1e6) return `${(v / 1e6).toFixed(2)}M`;\n      if (v >= 1000) return `${(v / 1000).toFixed(1)}K`;\n      return String(Math.round(v));\n    };\n    const isVisibleEl = (el) => {\n      if (!el || typeof el.getBoundingClientRect !== 'function') return false;\n      const r = el.getBoundingClientRect();\n      return r.width > 0 && r.height > 0;\n    };\n\n    function detectActiveConvId() {\n      return agDetectActiveConvId(true);\n    }\n\n    function resolveMetricsPayload(cid) {\n      const byId = window.__ag_metrics_by_id && typeof window.__ag_metrics_by_id === 'object' ? window.__ag_metrics_by_id : {};\n      if (cid && byId[cid]) return byId[cid];\n      const last = window.__ag_last_metrics && typeof window.__ag_last_metrics === 'object' ? window.__ag_last_metrics : null;\n      if (last) {\n        const lastCid = String(last.cascadeId || '').trim().toLowerCase();\n        if (!cid || !lastCid || lastCid === cid) return last;\n      }\n      return null;\n    }\n\n    function resolvePopupHierarchy(ctxPanel) {\n      let cur = ctxPanel.parentElement;\n      let lca = null;\n      for (let i = 0; i < 6 && cur && cur !== document.body && cur !== document.documentElement; i++) {\n        if (cur.querySelector && cur.querySelector('[data-testid=\"model-quota-panel\"]')) {\n          lca = cur;\n          break;\n        }\n        cur = cur.parentElement;\n      }\n      const surface = (ctxPanel.closest && ctxPanel.closest(POPUP_SURFACE_SEL)) || lca || ctxPanel.parentElement;\n      if (!lca) lca = surface || ctxPanel.parentElement;\n      return { lca, surface };\n    }\n\n    function directChildContaining(parent, target) {\n      let n = target;\n      while (n && n.parentElement && n.parentElement !== parent) n = n.parentElement;\n      return n && n.parentElement === parent ? n : null;\n    }\n\n    function markHiddenUsageNodes(lca, ctxPanel) {\n      if (!lca || !ctxPanel) return;\n      const ctxBranch = directChildContaining(lca, ctxPanel) || ctxPanel;\n      const quotaPanel = lca.querySelector ? lca.querySelector('[data-testid=\"model-quota-panel\"]') : null;\n      const footerPanel = lca.querySelector ? lca.querySelector('[data-testid=\"model-quota-plan-footer\"]') : null;\n      const quotaBranch = quotaPanel ? directChildContaining(lca, quotaPanel) : null;\n      const footerBranch = footerPanel ? directChildContaining(lca, footerPanel) : null;\n      if (quotaBranch && quotaBranch !== ctxBranch && !quotaBranch.contains(ctxPanel)) {\n        quotaBranch.setAttribute('data-ag-ctx-hidden-usage', '1');\n        let prev = quotaBranch.previousElementSibling;\n        while (prev && prev !== ctxBranch && !prev.contains(ctxPanel)) {\n          const txt = String(prev.textContent || '').trim();\n          const h = prev.getBoundingClientRect ? prev.getBoundingClientRect().height : 99;\n          const isSep = prev.tagName === 'HR' || prev.getAttribute('role') === 'separator' || (!txt && h <= 6);\n          const isUsageHdr = /^(Usage|Quota)$/i.test(txt);\n          if (!isSep && !isUsageHdr) break;\n          prev.setAttribute('data-ag-ctx-hidden-usage', '1');\n          prev = prev.previousElementSibling;\n        }\n      }\n      if (footerBranch && footerBranch !== ctxBranch && !footerBranch.contains(ctxPanel)) {\n        footerBranch.setAttribute('data-ag-ctx-hidden-usage', '1');\n      }\n    }\n\n    function renderMetricsHtml(box, cid) {\n      const mEl = box.querySelector('#ag-ctx-ring-metrics');\n      if (!mEl) return;\n      const en = isEn();\n      const payload = resolveMetricsPayload(cid);\n      const rawRingHtml = payload && payload.hasData ? (payload.ringTooltipHtml || payload.tooltipHtml) : '';\n      const html = rawRingHtml\n        ? String(rawRingHtml)\n        : `<div class=\"ag-tt-empty\">${en ? 'Turn performance metrics will appear after a response.' : '\u672c\u8f6e\u54cd\u5e94\u5b8c\u6210\u540e\u5c06\u5728\u6b64\u663e\u793a\u5b9e\u65f6\u6027\u80fd\u6307\u6807\u3002'}</div>`;\n      if (mEl.__agRenderedHtml !== html) {\n        mEl.__agRenderedHtml = html;\n        mEl.innerHTML = html;\n      }\n    }\n\n    function renderBreakdownBody(box) {\n      const state = box.__agRingBdState;\n      const toggleBtn = box.querySelector('#ag-ctx-ring-bd-toggle');\n      const titleEl = box.querySelector('#ag-ctx-ring-bd-title');\n      const metaEl = box.querySelector('#ag-ctx-ring-bd-meta');\n      const chevEl = box.querySelector('#ag-ctx-ring-bd-chev');\n      const bodyEl = box.querySelector('#ag-ctx-ring-bd-body');\n      if (!state || !toggleBtn || !bodyEl) return;\n      const en = isEn();\n      if (titleEl) titleEl.textContent = en ? 'Deep Breakdown' : '\u6df1\u5ea6\u62c6\u89e3';\n      if (chevEl) chevEl.textContent = state.expanded ? '\u25b4' : '\u25be';\n      toggleBtn.setAttribute('aria-expanded', state.expanded ? 'true' : 'false');\n      bodyEl.hidden = !state.expanded;\n\n      const bd = state.data;\n      if (metaEl) {\n        if (bd && bd.ok) {\n          const skillsN = Array.isArray(bd.activeSkills) ? bd.activeSkills.length : 0;\n          const callsN = Number(bd.activeToolCallsCount) || 0;\n          metaEl.textContent = en\n            ? `${callsN} calls \u00b7 ${skillsN} skills`\n            : `${callsN}\u6b21\u5de5\u5177 \u00b7 ${skillsN}\u6280\u80fd`;\n        } else {\n          metaEl.textContent = state.loading ? (en ? 'Loading\u2026' : '\u52a0\u8f7d\u4e2d\u2026') : '';\n        }\n      }\n      if (!state.expanded) return;\n\n      if (state.loading && !bd) {\n        const loadingHtml = `<div class=\"ag-cr-card\"><div class=\"ag-cr-muted\">${en ? 'Analyzing tools, skills & heavy steps\u2026' : '\u6b63\u5728\u89e3\u6790\u5de5\u5177\u6d88\u8017\u3001\u5df2\u52a0\u8f7d\u6280\u80fd\u4e0e\u6700\u91cd\u6b65\u9aa4\u2026'}</div></div>`;\n        if (bodyEl.__agBdHtml !== loadingHtml) {\n          bodyEl.__agBdHtml = loadingHtml;\n          bodyEl.innerHTML = loadingHtml;\n        }\n        return;\n      }\n      if (!bd || !bd.ok) {\n        const emptyHtml = `<div class=\"ag-cr-card\"><div class=\"ag-cr-muted\">${en ? 'No transcript breakdown available yet.' : '\u5f53\u524d\u4f1a\u8bdd\u6682\u65e0\u53ef\u62c6\u89e3\u7684\u4e0a\u4e0b\u6587\u8bb0\u5f55\u3002'}</div></div>`;\n        if (bodyEl.__agBdHtml !== emptyHtml) {\n          bodyEl.__agBdHtml = emptyHtml;\n          bodyEl.innerHTML = emptyHtml;\n        }\n        return;\n      }\n\n      const cats = (Array.isArray(bd.categories) ? bd.categories : []).filter((c) => Number(c.count) > 0 || Number(c.estTokens) > 0);\n      const skills = Array.isArray(bd.activeSkills) ? bd.activeSkills : [];\n      const heavy = Array.isArray(bd.heaviestSteps) ? bd.heaviestSteps : [];\n      const topFiles = Array.isArray(bd.topFiles) ? bd.topFiles : [];\n\n      const nextHtml = `\n        <div class=\"ag-cr-card\">\n          <div class=\"ag-cr-card-hd\">\n            <span>${en ? 'Active Window Tool Usage' : '\u6d3b\u8dc3\u7a97\u53e3\u5de5\u5177\u6d88\u8017'}</span>\n            <span class=\"ag-cr-mono ag-cr-muted\">${Number(bd.activeToolCallsCount) || 0} ${en ? 'calls' : '\u6b21'}</span>\n          </div>\n          ${cats.length > 0\n            ? cats.map((c) => `<div class=\"ag-cr-row\"><span>${escHtml(en ? (c.labelEn || c.label) : c.label)} (${c.count})</span><span class=\"ag-cr-mono ag-cr-muted\">~${fmtTok(c.estTokens)} tok</span></div>`).join('')\n            : `<div class=\"ag-cr-muted\">${en ? 'No tool calls in active window' : '\u5f53\u524d\u7a97\u53e3\u6682\u65e0\u5de5\u5177\u8c03\u7528'}</div>`}\n        </div>\n        <div class=\"ag-cr-card\">\n          <div class=\"ag-cr-card-hd\">\n            <span>${en ? 'Loaded Skills & Compactions' : '\u5df2\u52a0\u8f7d\u6280\u80fd\u4e0e\u538b\u7f29\u6458\u8981'}</span>\n            <span class=\"ag-cr-mono ag-cr-muted\">${en ? 'Compacts' : '\u538b\u7f29'} ${Number(bd.compactCount) || 0}</span>\n          </div>\n          ${skills.length > 0\n            ? skills.map((s) => `<div class=\"ag-cr-row\"><span class=\"ag-cr-trunc\">${escHtml(s.name)}</span><span class=\"ag-cr-mono ag-cr-muted\">~${fmtTok(s.estTokens)} tok</span></div>`).join('')\n            : `<div class=\"ag-cr-muted\">${en ? 'No SKILL.md loaded in active window' : '\u5f53\u524d\u7a97\u53e3\u672a\u52a0\u8f7d\u989d\u5916 SKILL.md'}</div>`}\n          ${bd.checkpointSummaryEstTokens > 0\n            ? `<div class=\"ag-cr-row\" style=\"margin-top:4px;padding-top:4px;border-top:1px dashed var(--border,rgba(148,163,184,.2));\"><span>${en ? 'Compaction Summary' : '\u538b\u7f29\u6458\u8981\u4f30\u7b97'}</span><span class=\"ag-cr-mono ag-cr-muted\">~${fmtTok(bd.checkpointSummaryEstTokens)} tok</span></div>`\n            : ''}\n        </div>\n        ${heavy.length > 0 ? `\n          <div class=\"ag-cr-card\">\n            <div class=\"ag-cr-card-hd\"><span>${en ? 'Heaviest Steps Top 5' : '\u6700\u91cd\u6b65\u9aa4 Top 5'}</span></div>\n            ${heavy.map((s, i) => `<div class=\"ag-cr-row\"><span class=\"ag-cr-trunc\">#${i + 1} [${escHtml(s.tool)}] ${escHtml(s.target)}</span><span class=\"ag-cr-mono ag-cr-muted\" style=\"flex-shrink:0;\">~${fmtTok(s.estTokens)} tok</span></div>`).join('')}\n          </div>` : ''}\n        ${topFiles.length > 0 ? `\n          <div class=\"ag-cr-card\">\n            <div class=\"ag-cr-card-hd\"><span>${en ? 'Frequent Read / Edited Files' : '\u9ad8\u9891\u8bfb\u5199\u6587\u4ef6 Top 5'}</span></div>\n            ${topFiles.map((f) => `<div class=\"ag-cr-row\"><span class=\"ag-cr-mono ag-cr-trunc\">${escHtml(f.label)} (${en ? 'R' : '\u8bfb'}${f.readCount}/${en ? 'W' : '\u5199'}${f.editCount})</span><span class=\"ag-cr-mono ag-cr-muted\" style=\"flex-shrink:0;\">~${fmtTok(f.estTokens)} tok</span></div>`).join('')}\n          </div>` : ''}\n      `;\n      if (bodyEl.__agBdHtml !== nextHtml) {\n        bodyEl.__agBdHtml = nextHtml;\n        bodyEl.innerHTML = nextHtml;\n      }\n    }\n\n    async function fetchBreakdownIntoBox(box, cidHint) {\n      const state = box.__agRingBdState;\n      if (!state || state.loading || typeof window.__ag_v10_invoke_native !== 'function') return;\n      state.loading = true;\n      renderBreakdownBody(box);\n      try {\n        let targetCid = cidHint || detectActiveConvId();\n        if (!targetCid) {\n          try {\n            const listRes = await window.__ag_v10_invoke_native('v10:addon:neko:list-conversations', '{}', 6000);\n            if (listRes && Array.isArray(listRes.conversations) && listRes.conversations.length > 0) {\n              targetCid = String(listRes.conversations[0].id || '').trim().toLowerCase();\n            }\n          } catch {}\n        }\n        if (targetCid) {\n          const bd = await window.__ag_v10_invoke_native('v10:addon:neko:get-breakdown', JSON.stringify({ convId: targetCid }), 8000);\n          if (box.isConnected && bd) {\n            state.cid = targetCid;\n            state.data = bd;\n          }\n        }\n      } catch {}\n      state.loading = false;\n      if (box.isConnected) renderBreakdownBody(box);\n    }\n\n    function ensureConvergedBox(ctxPanel) {\n      const { lca, surface } = resolvePopupHierarchy(ctxPanel);\n      if (!lca || !surface) return;\n      lca.setAttribute('data-ag-ctx-enhanced-popup', '1');\n      surface.setAttribute('data-ag-ctx-enhanced-surface', '1');\n      markHiddenUsageNodes(lca, ctxPanel);\n\n      const cid = detectActiveConvId();\n      let box = lca.querySelector(`#${BOX_ID}`);\n      if (!box) {\n        box = document.createElement('div');\n        box.id = BOX_ID;\n        box.setAttribute('data-ag-no-i18n', '1');\n        box.setAttribute('data-ag-no-ctx', '1');\n        box.__agRingBdState = { expanded: false, loading: false, cid: '', data: null };\n        box.innerHTML = `\n          <div id=\"ag-ctx-ring-metrics\"></div>\n          <div id=\"ag-ctx-ring-bd-sec\">\n            <button type=\"button\" id=\"ag-ctx-ring-bd-toggle\" aria-expanded=\"false\">\n              <span id=\"ag-ctx-ring-bd-title\"></span>\n              <span id=\"ag-ctx-ring-bd-meta\"></span>\n              <span id=\"ag-ctx-ring-bd-chev\">\u25be</span>\n            </button>\n            <div id=\"ag-ctx-ring-bd-body\" hidden></div>\n          </div>`;\n        try {\n          const csLca = getComputedStyle(lca);\n          const csCtx = getComputedStyle(ctxPanel);\n          if (parseFloat(csLca.paddingLeft) < 6 && parseFloat(csCtx.paddingLeft) >= 6) {\n            box.style.paddingLeft = csCtx.paddingLeft;\n            box.style.paddingRight = csCtx.paddingRight;\n            box.style.paddingBottom = parseFloat(csCtx.paddingBottom) >= 6 ? csCtx.paddingBottom : '12px';\n          }\n        } catch {}\n        box.addEventListener('click', (e) => {\n          e.stopPropagation();\n          const copyBtn = e.target && e.target.closest ? e.target.closest('.ag-tt-copy-btn') : null;\n          if (copyBtn) {\n            const cmd = String(copyBtn.getAttribute('data-ag-copy-cmd') || '').trim();\n            if (cmd && navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {\n              void navigator.clipboard.writeText(cmd).then(() => {\n                copyBtn.textContent = isEn() ? '\u2713 Copied' : '\u2713 \u5df2\u590d\u5236';\n              }).catch(() => {});\n            }\n            return;\n          }\n          const tog = e.target && e.target.closest ? e.target.closest('#ag-ctx-ring-bd-toggle') : null;\n          if (!tog) return;\n          e.preventDefault();\n          const state = box.__agRingBdState;\n          state.expanded = !state.expanded;\n          const liveCid = detectActiveConvId();\n          if (state.expanded && (!state.data || (liveCid && state.cid && state.cid !== liveCid))) {\n            if (liveCid && state.cid && state.cid !== liveCid) state.data = null;\n            void fetchBreakdownIntoBox(box, liveCid);\n          } else {\n            renderBreakdownBody(box);\n          }\n        });\n        lca.appendChild(box);\n      }\n\n      renderMetricsHtml(box, cid);\n      renderBreakdownBody(box);\n    }\n\n    function scanRingPopups() {\n      syncRingEnhanceAttr();\n      if (!isRingOn()) return;\n      const panels = Array.from(document.querySelectorAll('[data-testid=\"context-usage-panel\"]')).filter(isVisibleEl);\n      for (let i = 0; i < panels.length; i++) {\n        ensureConvergedBox(panels[i]);\n      }\n    }\n\n    let rafId = null;\n    const scheduleScan = () => {\n      if (rafId !== null) return;\n      rafId = requestAnimationFrame(() => {\n        rafId = null;\n        scanRingPopups();\n      });\n    };\n\n    const mo = new MutationObserver(() => {\n      if (!isRingOn()) return;\n      if (document.querySelector('[data-testid=\"context-usage-panel\"]')) scheduleScan();\n    });\n    if (document.body) {\n      mo.observe(document.body, { childList: true, subtree: true });\n    }\n    const onMetricsSync = () => { if (document.getElementById(BOX_ID)) scheduleScan(); };\n    const onPrefsSync = () => { syncRingEnhanceAttr(); if (isRingOn()) scheduleScan(); };\n    const onLangChanged = () => { if (document.getElementById(BOX_ID)) scheduleScan(); };\n\n    document.addEventListener('__ag_v10_metrics_sync', onMetricsSync);\n    document.addEventListener('__ag_v10_addon_prefs_sync', onPrefsSync);\n    document.addEventListener('__ag_v10_lang_changed', onLangChanged);\n    scheduleScan();\n\n    cleanups.push(() => {\n      try { mo.disconnect(); } catch {}\n      if (rafId !== null) { cancelAnimationFrame(rafId); rafId = null; }\n      document.removeEventListener('__ag_v10_metrics_sync', onMetricsSync);\n      document.removeEventListener('__ag_v10_addon_prefs_sync', onPrefsSync);\n      document.removeEventListener('__ag_v10_lang_changed', onLangChanged);\n      try { document.getElementById(BOX_ID)?.remove?.(); } catch {}\n    });\n  })();\n\n  // \u2500\u2500 8. Cold-Boot Cosmic Particle Splash & Synthesized Sound (cosmo-dual MIT) \u2500\u2500\u2500\n  (function initCosmosSplash() {\n    if (typeof requestAnimationFrame !== 'function' || typeof document.createElementNS !== 'function' || typeof SVGPathElement === 'undefined') return;\n    const SPLASH_ID = 'ag-cosmos-splash';\n    const SESSION_KEY = 'ag-v10-splash-played';\n    const DURATION_SEC = 5;\n    const VIEW = { x: 35, y: 31, width: 368, height: 243 };\n\n    function ease(start, end, t) {\n      const p = Math.max(0, Math.min(1, (t - start) / (end - start)));\n      return p * p * (3 - 2 * p);\n    }\n\n    function scheduleSound(context, output, start) {\n      function voice(source, at, attack, decay, level, pan = 0) {\n        const gain = context.createGain();\n        const stereo = typeof context.createStereoPanner === 'function' ? context.createStereoPanner() : null;\n        const begin = start + at;\n        gain.gain.setValueAtTime(0, begin);\n        gain.gain.linearRampToValueAtTime(level, begin + attack * 0.6);\n        gain.gain.linearRampToValueAtTime(level * 0.88, begin + attack);\n        gain.gain.exponentialRampToValueAtTime(0.0001, begin + attack + decay);\n        gain.gain.linearRampToValueAtTime(0, begin + attack + decay + 0.02);\n        if (stereo) {\n          stereo.pan.value = pan;\n          source.connect(gain).connect(stereo).connect(output);\n        } else {\n          source.connect(gain).connect(output);\n        }\n        return begin;\n      }\n      function tone(at, attack, decay, level, from, to, pan) {\n        const osc = context.createOscillator();\n        const begin = voice(osc, at, attack, decay, level, pan);\n        osc.frequency.setValueAtTime(from, begin);\n        osc.frequency.exponentialRampToValueAtTime(to, begin + attack + decay);\n        osc.start(begin);\n        osc.stop(begin + attack + decay + 0.022);\n      }\n      function glass(at, pitch, level, pan) {\n        tone(at, 0.036, 0.57, level, pitch * 1.003, pitch, pan);\n        tone(at + 0.006, 0.018, 0.32, level * 0.24, pitch * 2.03, pitch * 2.02, pan);\n        tone(at + 0.011, 0.012, 0.19, level * 0.11, pitch * 2.78, pitch * 2.77, pan);\n        tone(at + 0.118, 0.075, 0.36, level * 0.15, pitch, pitch, -pan);\n      }\n      glass(0.45, 493.88, 0.091, -0.14);\n      glass(1.22, 659.25, 0.106, 0.16);\n      tone(2.39, 0.075, 0.76, 0.066, 154, 101, 0.04);\n      tone(2.52, 0.12, 1.12, 0.049, 220, 220, -0.16);\n      tone(2.63, 0.10, 1.08, 0.032, 329.63, 329.63, 0.24);\n      tone(2.77, 0.13, 1.1, 0.022, 493.88, 493.88, -0.24);\n      tone(2.93, 0.10, 1.04, 0.012, 659.25, 659.25, 0.34);\n    }\n\n    function playSound() {\n      const AC = window.AudioContext || window.webkitAudioContext;\n      if (typeof AC !== 'function') return null;\n      let context;\n      try { context = new AC({ latencyHint: 'interactive' }); } catch { return null; }\n      let bus = null;\n      let timer = 0;\n      let stopped = false;\n      const close = () => {\n        stopped = true;\n        clearTimeout(timer);\n        if (context.state !== 'closed') {\n          try { void context.close().catch(() => {}); } catch {}\n        }\n      };\n      timer = setTimeout(close, 1200);\n      Promise.resolve(context.resume()).then(() => {\n        if (stopped) return;\n        clearTimeout(timer);\n        bus = context.createGain();\n        bus.gain.value = 0.78;\n        bus.connect(context.destination);\n        scheduleSound(context, bus, context.currentTime + 0.025);\n        timer = setTimeout(close, 4300);\n      }).catch(close);\n      return () => {\n        if (stopped) return;\n        if (!bus) { close(); return; }\n        stopped = true;\n        clearTimeout(timer);\n        try { bus.gain.setTargetAtTime(0, context.currentTime, 0.035); } catch {}\n        timer = setTimeout(close, 160);\n      };\n    }\n\n    function makeBrand(initialDawn) {\n      const svgNS = 'http://www.w3.org/2000/svg';\n      const svg = (name, attrs, parent) => {\n        const node = document.createElementNS(svgNS, name);\n        for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, String(v));\n        if (parent) parent.appendChild(node);\n        return node;\n      };\n      const setStops = (node, stops) => {\n        const existing = Array.from(node.children || []);\n        for (let i = 0; i < stops.length; i++) {\n          const [offset, color, opacity = 1] = stops[i];\n          const stop = existing[i] || svg('stop', {}, node);\n          stop.setAttribute('offset', String(offset));\n          stop.setAttribute('stop-color', color);\n          stop.setAttribute('stop-opacity', String(opacity));\n        }\n        for (let i = existing.length - 1; i >= stops.length; i--) existing[i].remove();\n      };\n      const gradient = (parent, name, attrs, stops) => {\n        const node = svg(name, attrs, parent);\n        setStops(node, stops);\n        return node;\n      };\n\n      const art = svg('svg', { viewBox: `${VIEW.x} ${VIEW.y} ${VIEW.width} ${VIEW.height}`, 'aria-hidden': 'true' });\n      const defs = svg('defs', {}, art);\n      const inkGrad = gradient(defs, 'linearGradient', { id: 'ag-cosmic-splash-ink', x1: '.18', y1: '0', x2: '.82', y2: '1' }, []);\n      const rimGrad = gradient(defs, 'linearGradient', { id: 'ag-cosmic-splash-rim', x1: '0', y1: '0', x2: '1', y2: '1' }, [\n        [0, '#ffffff', 0.76], [0.48, '#b9dcff', 0.34], [1, '#ffffff', 0.64]\n      ]);\n      const orbitGrad = gradient(defs, 'linearGradient', { id: 'ag-cosmic-splash-orbit', x1: '0', x2: '1', y1: '0', y2: '0' }, []);\n      const typeGrad = gradient(defs, 'linearGradient', { id: 'ag-cosmic-splash-type', x1: '0', x2: '1' }, []);\n      const haloGrad = gradient(defs, 'radialGradient', { id: 'ag-cosmic-splash-halo' }, []);\n      const sparkGrad = gradient(defs, 'radialGradient', { id: 'ag-cosmic-splash-spark' }, []);\n\n      const floating = svg('g', {}, art);\n      const halo = svg('ellipse', { cx: 219, cy: 106, rx: 157, ry: 101, fill: 'url(#ag-cosmic-splash-halo)' }, floating);\n      const orbital = svg('g', { transform: 'rotate(-26 219 102)' }, floating);\n      const orbit = svg('path', {\n        d: 'M83 102 A136 28 0 1 1 355 102 A136 28 0 1 1 83 102',\n        pathLength: 1, fill: 'none', stroke: 'url(#ag-cosmic-splash-orbit)', 'stroke-width': 1.45,\n        'stroke-dasharray': '1 1', 'stroke-dashoffset': 1, 'stroke-linecap': 'round'\n      }, orbital);\n      const orbitBloom = svg('path', {\n        d: orbit.getAttribute('d'), fill: 'none', pathLength: 1, stroke: '#c9bdff',\n        'stroke-width': 4.8, 'stroke-dasharray': '1 1', 'stroke-dashoffset': 1,\n        'stroke-linecap': 'round', class: 'cosmic-splash-orbit-bloom'\n      }, orbital);\n      const spark = svg('g', { opacity: 0 }, orbital);\n      const trail = Array.from({ length: 6 }, (_, idx) => svg('circle', {\n        r: 1.05 * (1 - idx / 7), fill: '#ecdfff', opacity: 0.72 * Math.pow(1 - idx / 6, 2)\n      }, spark));\n      const sparkGlow = svg('ellipse', { rx: 15, ry: 6, fill: 'url(#ag-cosmic-splash-spark)' }, spark);\n      const mark = svg('path', {\n        d: 'M173 147 C185 133 190 108 195 91 C200 74 206 66 218 66 C231 66 237 79 242 96 C247 116 252 133 264 147 C267 151 264 155 259 152 C243 144 232 113 218 113 C202 112 193 142 178 152 C174 155 169 152 173 147 Z',\n        fill: 'url(#ag-cosmic-splash-ink)', stroke: '#d8c7fc', 'stroke-width': 0.65, 'stroke-opacity': 0\n      }, floating);\n      const scanGradient = gradient(defs, 'linearGradient', {\n        id: 'ag-cosmic-splash-scan', gradientUnits: 'userSpaceOnUse', x1: 171, y1: 78, x2: 230, y2: 140\n      }, [[0, '#fbf5ff', 0], [0.48, '#fbf5ff', 0.57], [0.55, '#e5dcff', 0.22], [1, '#d4dcff', 0]]);\n      const scan = svg('path', { d: mark.getAttribute('d'), fill: 'url(#ag-cosmic-splash-scan)' }, floating);\n      const word = svg('text', {\n        x: 219, y: 256, 'text-anchor': 'middle', 'font-size': 72, 'font-weight': 430,\n        'font-family': 'system-ui, sans-serif', textLength: 344, lengthAdjust: 'spacingAndGlyphs',\n        fill: 'url(#ag-cosmic-splash-type)', class: 'cosmic-splash-wordmark'\n      }, art);\n      word.textContent = 'Antigravity';\n\n      let dawnMode = Boolean(initialDawn);\n      function setTheme(dawn) {\n        dawnMode = Boolean(dawn);\n        setStops(inkGrad, dawnMode\n          ? [[0, '#7668E8'], [0.48, '#5146A8'], [1, '#70C9FF']]\n          : [[0, '#f4ecff'], [0.38, '#e3d7fa'], [1, '#8f79bf']]);\n        setStops(orbitGrad, dawnMode\n          ? [[0, '#A99BFF', 0.24], [0.36, '#A99BFF', 0.68], [0.70, '#B9DCFF', 0.88], [0.90, '#FFFFFF', 0.96], [1, '#B9DCFF', 0.72]]\n          : [[0, '#b9a5e8', 0.13], [0.54, '#b9a5e8', 0.42], [1, '#e5d6ff', 0.78]]);\n        setStops(typeGrad, dawnMode\n          ? [[0, '#5146A8'], [0.50, '#7668E8'], [1, '#6289ED']]\n          : [[0, '#f1e8ff'], [1, '#b7a4e0']]);\n        setStops(haloGrad, dawnMode\n          ? [[0, '#ffffff', 0.68], [0.34, '#ebf6ff', 0.36], [0.68, '#dfdafa', 0.12], [1, '#d6e6fb', 0]]\n          : [[0, '#dfceff', 0.49], [0.26, '#b39aef', 0.26], [0.65, '#8896ef', 0.075], [1, '#8896ef', 0]]);\n        setStops(sparkGrad, dawnMode\n          ? [[0, '#ffffff', 0.98], [0.24, '#d8f0ff', 0.72], [0.58, '#b9dcff', 0.32], [1, '#a99bff', 0]]\n          : [[0, '#fff3ff', 0.95], [0.24, '#dbc7ff', 0.56], [1, '#c0a4ff', 0]]);\n        orbitBloom.setAttribute('stroke', dawnMode ? '#B9DCFF' : '#c9bdff');\n        mark.setAttribute('stroke', dawnMode ? 'url(#ag-cosmic-splash-rim)' : '#d8c7fc');\n        mark.setAttribute('stroke-width', dawnMode ? '1.05' : '.65');\n        for (const dot of trail) dot.setAttribute('fill', dawnMode ? '#B9DCFF' : '#ecdfff');\n      }\n      setTheme(initialDawn);\n\n      const orbitLength = typeof orbit.getTotalLength === 'function' ? orbit.getTotalLength() : 0;\n      const positions = orbitLength > 0\n        ? Array.from({ length: 360 }, (_, idx) => orbit.getPointAtLength(idx / 360 * orbitLength))\n        : [{ x: 219, y: 102 }];\n      const outlineLength = typeof mark.getTotalLength === 'function' ? mark.getTotalLength() : 0;\n      const outline = outlineLength > 0\n        ? Array.from({ length: 96 }, (_, idx) => mark.getPointAtLength(idx / 96 * outlineLength))\n        : [{ x: 218, y: 66 }];\n\n      let lastLift = '', lastHalo = '', lastSolid = -1, lastMarkStroke = -1, lastOrbitOpacity = -1;\n      let lastOrbitDash = -1, lastBloomOpacity = -1, lastScanOpacity = -1, lastSparkOpacity = -1, lastLettering = -1;\n\n      function draw(t) {\n        const outlineAlpha = ease(1.86, 2.23, t);\n        const solidAlpha = ease(2.25, 3.01, t);\n        const orbitProgress = ease(1.89, 2.98, t);\n        const lift = t >= 2.9 ? ease(2.9, 3.5, t) * 4.3 * Math.sin((t - 2.75) * 2.3) : 0;\n        const pulse = t >= 1.8 && t <= 3.6 ? Math.exp(-Math.pow(t - 2.66, 2) / 0.14) * outlineAlpha : 0;\n        const liftStr = (Math.round(lift * 5) / 5).toFixed(1);\n        if (liftStr !== lastLift) { lastLift = liftStr; floating.setAttribute('transform', 'translate(0 ' + liftStr + ')'); }\n        const haloStr = (0.67 * pulse + solidAlpha * (0.22 + 0.08 * Math.sin(t * 2.1))).toFixed(2);\n        if (haloStr !== lastHalo) { lastHalo = haloStr; halo.style.opacity = haloStr; }\n        if (solidAlpha !== lastSolid) { lastSolid = solidAlpha; mark.style.fillOpacity = String(solidAlpha); }\n        const strokeOpacity = 0.82 * outlineAlpha * (1 - solidAlpha) + (dawnMode ? 0.62 : 0.10) * solidAlpha;\n        if (Math.abs(strokeOpacity - lastMarkStroke) > 0.002) {\n          lastMarkStroke = strokeOpacity;\n          mark.setAttribute('stroke-opacity', strokeOpacity.toFixed(3));\n        }\n        const orbitOpacity = ease(1.89, 2.1, t);\n        if (orbitOpacity !== lastOrbitOpacity) { lastOrbitOpacity = orbitOpacity; orbit.style.opacity = String(orbitOpacity); }\n        const dashOffset = 1 - orbitProgress;\n        if (dashOffset !== lastOrbitDash) {\n          lastOrbitDash = dashOffset;\n          orbit.setAttribute('stroke-dashoffset', String(dashOffset));\n          orbitBloom.setAttribute('stroke-dashoffset', String(dashOffset));\n        }\n        const bloomOpacity = 0.34 * pulse + 0.09 * solidAlpha;\n        if (Math.abs(bloomOpacity - lastBloomOpacity) > 0.002) {\n          lastBloomOpacity = bloomOpacity;\n          orbitBloom.style.opacity = bloomOpacity.toFixed(3);\n        }\n        const scanOpacity = t <= 3.6 ? solidAlpha * (1 - ease(3.22, 3.57, t)) : 0;\n        if (scanOpacity > 0.001) {\n          scanGradient.setAttribute('gradientTransform', 'translate(' + (-74 + 161 * ease(2.63, 3.57, t)).toFixed(1) + ' 0)');\n        }\n        if (scanOpacity !== lastScanOpacity) { lastScanOpacity = scanOpacity; scan.style.opacity = String(scanOpacity); }\n        const sparkOpacity = ease(2.02, 2.30, t);\n        if (sparkOpacity !== lastSparkOpacity) { lastSparkOpacity = sparkOpacity; spark.setAttribute('opacity', String(sparkOpacity)); }\n        if (sparkOpacity > 0.001) {\n          const distance = orbitProgress * 0.92 + Math.max(0, t - 2.98) * 0.15;\n          for (let i = 0; i < trail.length; i++) {\n            const offset = distance - i * 0.0031;\n            const sample = ((offset % 1 + 1) % 1) * positions.length;\n            const index = Math.floor(sample);\n            const point = positions[index];\n            const next = positions[(index + 1) % positions.length];\n            const frac = sample - index;\n            const px = point.x + (next.x - point.x) * frac;\n            const py = point.y + (next.y - point.y) * frac;\n            trail[i].setAttribute('cx', px.toFixed(1));\n            trail[i].setAttribute('cy', py.toFixed(1));\n            if (i === 0) {\n              const angle = Math.atan2(next.y - point.y, next.x - point.x) * 180 / Math.PI;\n              sparkGlow.setAttribute('transform', 'translate(' + px.toFixed(1) + ' ' + py.toFixed(1) + ') rotate(' + angle.toFixed(1) + ')');\n            }\n          }\n        }\n        const lettering = ease(2.85, 3.46, t);\n        if (lettering !== lastLettering) {\n          lastLettering = lettering;\n          word.style.opacity = String(lettering);\n          word.setAttribute('transform', 'translate(0 ' + (10 * (1 - lettering)).toFixed(2) + ')');\n        }\n      }\n      draw(0);\n      return { art, outline, draw, setTheme };\n    }\n\n    function makeEnergy(outline, initialDawn) {\n      let dawn = Boolean(initialDawn);\n      const tau = 2 * Math.PI;\n      const tilt = -26 * Math.PI / 180;\n      const ribbons = [\n        { start: 0.46, end: 2.72, from: -0.08, bend: 0.25, angle: 3.6, turn: 4.9, dark: '#a7a9ff', dawn: '#5146A8' },\n        { start: 0.63, end: 2.66, from: 0.92, bend: -0.24, angle: 0.15, turn: -4.5, dark: '#c5adfb', dawn: '#7668E8' },\n        { start: 0.77, end: 2.80, from: 0.39, bend: 0.25, angle: 4.56, turn: 4.15, dark: '#e3b3dd', dawn: '#70C9FF' },\n        { start: 0.88, end: 2.92, from: 0.18, bend: 0.19, angle: 1.84, turn: -4.8, dark: '#a1b4fb', dawn: '#6289ED' },\n        { start: 0.99, end: 2.88, from: 1.03, bend: -0.34, angle: 5.15, turn: 4.3, dark: '#c2a6f1', dawn: '#A99BFF' }\n      ];\n      const strokes = [\n        { width: 20, reach: 1, alpha: 0.07, step: 3 },\n        { width: 8.5, reach: 0.82, alpha: 0.18, step: 2 },\n        { width: 1.8, reach: 0.58, alpha: 0.85, step: 1 }\n      ];\n      let scale = 1;\n      const headSprites = new Map();\n      function headGlow(ink) {\n        const key = (dawn ? 'd:' : 'n:') + ink;\n        let sprite = headSprites.get(key);\n        if (sprite) return sprite;\n        sprite = document.createElement('canvas');\n        sprite.width = 32;\n        sprite.height = 32;\n        const gctx = sprite.getContext('2d');\n        if (!gctx) return null;\n        const grad = gctx.createRadialGradient(16, 16, 0, 16, 16, 15);\n        grad.addColorStop(0, dawn ? '#ffffff' : '#ffefff');\n        grad.addColorStop(0.24, ink + 'a5');\n        grad.addColorStop(1, ink + '00');\n        gctx.fillStyle = grad;\n        gctx.fillRect(0, 0, 32, 32);\n        headSprites.set(key, sprite);\n        return sprite;\n      }\n      const particles = Array.from({ length: 108 }, (_, i) => ({\n        point: outline[Math.floor(Math.random() * outline.length)],\n        start: 1.36 + Math.random() * 0.58,\n        duration: 0.7 + Math.random() * 0.51,\n        x: 0.12 + Math.random() * 0.76,\n        y: 0.87 + Math.random() * 0.13,\n        bend: (Math.random() - 0.5) * 0.42,\n        size: 0.43 + Math.random() * 1.05,\n        opacity: 0.30 + Math.random() * 0.52,\n        gold: i % 4 === 0,\n        fromX: 0, fromY: 0, dx: 0, dy: 0, bendPx: 0, liftPx: 0\n      }));\n      function resize(width, height, box) {\n        scale = box.width / VIEW.width;\n        const axisX = box.left + (219 - VIEW.x) * scale;\n        const axisY = box.top + (102 - VIEW.y) * scale;\n        const cosTilt = Math.cos(tilt), sinTilt = Math.sin(tilt);\n        const orbitPoint = (angle, radius) => {\n          const x = Math.cos(angle) * 144 * scale * radius;\n          const y = Math.sin(angle) * 35 * scale * radius;\n          return { x: axisX + x * cosTilt - y * sinTilt, y: axisY + x * sinTilt + y * cosTilt };\n        };\n        const join = 0.57;\n        for (const ribbon of ribbons) {\n          const origin = { x: ribbon.from * width, y: height * 1.02 };\n          const first = { x: (ribbon.from + ribbon.bend) * width, y: height * 0.60 };\n          const entry = orbitPoint(ribbon.angle, 1.29);\n          const before = orbitPoint(ribbon.angle - Math.sign(ribbon.turn) * 0.52, 1.40);\n          const approach = { x: entry.x + (before.x - entry.x) * 2.3, y: entry.y + (before.y - entry.y) * 2.3 };\n          ribbon.points = Array.from({ length: 113 }, (_, i) => {\n            const dist = i / 112;\n            if (dist >= join) {\n              const arc = (dist - join) / (1 - join);\n              return orbitPoint(ribbon.angle + ribbon.turn * arc, 1.29 - 0.32 * arc);\n            }\n            const t = dist / join, u = 1 - t;\n            return {\n              x: u * u * u * origin.x + 3 * u * u * t * first.x + 3 * u * t * t * approach.x + t * t * t * entry.x,\n              y: u * u * u * origin.y + 3 * u * u * t * first.y + 3 * u * t * t * approach.y + t * t * t * entry.y\n            };\n          });\n        }\n        for (const ribbon of ribbons) headGlow(dawn ? ribbon.dawn : ribbon.dark);\n        const minDim = Math.min(width, height), liftPx = height * 0.07;\n        for (const p of particles) {\n          p.fromX = p.x * width;\n          p.fromY = p.y * height;\n          const toX = box.left + (p.point.x - VIEW.x) * scale;\n          const toY = box.top + (p.point.y - VIEW.y) * scale;\n          p.dx = toX - p.fromX;\n          p.dy = toY - p.fromY;\n          p.bendPx = p.bend * minDim;\n          p.liftPx = liftPx;\n        }\n      }\n      function drawRibbons(ctx, time) {\n        ctx.lineCap = 'round';\n        const clampedScale = Math.max(0.7, scale), glowRadius = 13 * clampedScale;\n        for (let i = 0; i < ribbons.length; i++) {\n          const ribbon = ribbons[i];\n          if (time <= ribbon.start || time >= ribbon.end + 0.51) continue;\n          const points = ribbon.points;\n          if (!points) continue;\n          const age = Math.min(1, (time - ribbon.start) / (ribbon.end - ribbon.start));\n          const head = Math.min(112, 112 * (0.6 * age + 0.4 * ease(0, 1, age)));\n          const tail = 27 + 31 * age;\n          const power = ease(0, 0.20, age) * (1 - ease(ribbon.end - 0.12, ribbon.end + 0.51, time));\n          const end = Math.floor(head);\n          const a = points[end], b = points[Math.min(112, end + 1)];\n          const x = a.x + (b.x - a.x) * (head - end), y = a.y + (b.y - a.y) * (head - end);\n          const ribbonInk = dawn ? ribbon.dawn : ribbon.dark;\n          for (let pass = 0; pass < strokes.length; pass++) {\n            const stroke = strokes[pass];\n            const start = Math.max(0, Math.ceil(head - tail * stroke.reach));\n            if (start > end) continue;\n            ctx.lineJoin = stroke.step > 1 ? 'bevel' : 'round';\n            ctx.strokeStyle = pass === strokes.length - 1 ? (dawn ? '#ffffff' : '#f6edff') : ribbonInk;\n            ctx.globalAlpha = power * stroke.alpha * (dawn && pass < 2 ? 1.35 : 1);\n            ctx.lineWidth = stroke.width * clampedScale;\n            ctx.beginPath();\n            ctx.moveTo(points[start].x, points[start].y);\n            for (let j = start + stroke.step; j <= end; j += stroke.step) ctx.lineTo(points[j].x, points[j].y);\n            ctx.lineTo(x, y);\n            ctx.stroke();\n          }\n          const sprite = headGlow(ribbonInk);\n          ctx.globalAlpha = power * 0.83;\n          if (sprite) ctx.drawImage(sprite, x - glowRadius, y - glowRadius, glowRadius * 2, glowRadius * 2);\n        }\n      }\n      const bucketAlphas = [0.26, 0.56, 0.86];\n      const buckets = Array.from({ length: 6 }, () => []);\n      function draw(ctx, time, width, height, box) {\n        if (!ctx || !box?.width || time < 0.46 || time > 3.43) return;\n        ctx.save();\n        ctx.globalCompositeOperation = dawn ? 'source-over' : 'lighter';\n        drawRibbons(ctx, time);\n        if (time >= 1.36) {\n          const primaryInk = dawn ? '#7668E8' : '#b9a5e8', goldInk = dawn ? '#70C9FF' : '#9d9fda';\n          for (let b = 0; b < 6; b++) buckets[b].length = 0;\n          for (let i = 0; i < particles.length; i++) {\n            const p = particles[i], age = (time - p.start) / p.duration;\n            if (age <= 0 || age >= 1.16) continue;\n            const progress = ease(0, 1, age), previous = ease(0, 1, age - 0.044);\n            const arc = Math.sin(Math.PI * progress), prevArc = Math.sin(Math.PI * previous);\n            const x = p.fromX + p.dx * progress + p.bendPx * arc, y = p.fromY + p.dy * progress - p.liftPx * arc;\n            const px = p.fromX + p.dx * previous + p.bendPx * prevArc, py = p.fromY + p.dy * previous - p.liftPx * prevArc;\n            const opacity = p.opacity * ease(0, 0.19, age) * (1 - ease(0.81, 1.16, age));\n            if (opacity <= 0.02) continue;\n            buckets[(p.gold ? 3 : 0) + (opacity < 0.36 ? 0 : opacity < 0.66 ? 1 : 2)].push(px, py, x, y, p.size);\n          }\n          ctx.lineWidth = 1.15;\n          for (let b = 0; b < 6; b++) {\n            const list = buckets[b];\n            if (!list.length) continue;\n            const ink = b < 3 ? primaryInk : goldInk, alpha = bucketAlphas[b % 3];\n            ctx.strokeStyle = ink;\n            ctx.fillStyle = ink;\n            ctx.globalAlpha = alpha * 0.39;\n            ctx.beginPath();\n            for (let k = 0; k < list.length; k += 5) { ctx.moveTo(list[k], list[k + 1]); ctx.lineTo(list[k + 2], list[k + 3]); }\n            ctx.stroke();\n            ctx.globalAlpha = alpha;\n            ctx.beginPath();\n            for (let k = 0; k < list.length; k += 5) {\n              const x = list[k + 2], y = list[k + 3], r = list[k + 4];\n              ctx.moveTo(x + r, y);\n              ctx.arc(x, y, r, 0, tau);\n            }\n            ctx.fill();\n          }\n        }\n        ctx.restore();\n      }\n      return { resize, draw, setTheme(next) { dawn = Boolean(next); } };\n    }\n\n    let activeStop = null;\n    function launchSplash(withSound) {\n      if (activeStop) { try { activeStop(); } catch {} activeStop = null; }\n      if (!document.body || document.hidden) return;\n      const html = document.documentElement;\n      const isDawn = getTheme() === 'light';\n      const overlay = document.createElement('div');\n      overlay.id = SPLASH_ID;\n      overlay.setAttribute('aria-hidden', 'true');\n      overlay.setAttribute('data-ag-no-i18n', '1');\n      const canvas = document.createElement('canvas');\n      const brand = makeBrand(isDawn);\n      const energy = makeEnergy(brand.outline, isDawn);\n      overlay.appendChild(canvas);\n      overlay.appendChild(brand.art);\n      html.setAttribute('data-ag-splash-state', 'playing');\n      document.body.appendChild(overlay);\n\n      const stars = Array.from({ length: 120 }, () => ({\n        x: Math.random(), y: Math.random(), r: 0.4 + Math.random() * 1.1,\n        a: 0.15 + Math.random() * 0.52, p: Math.random() * Math.PI * 2\n      }));\n      let state = 'playing', clock = 0, lastTs = performance.now(), rafId = 0, timerId = 0;\n      let box = null, stopSound = null, soundAttempted = false;\n      const focusBefore = document.activeElement;\n      const ac = new AbortController();\n\n      const updateBox = () => {\n        const dpr = Math.min(2, window.devicePixelRatio || 1);\n        const w = Math.max(1, window.innerWidth), h = Math.max(1, window.innerHeight);\n        canvas.width = Math.max(1, Math.round(w * dpr));\n        canvas.height = Math.max(1, Math.round(h * dpr));\n        box = brand.art.getBoundingClientRect();\n        if (box.width > 0) energy.resize(w, h, box);\n      };\n      updateBox();\n\n      const finish = () => {\n        if (state === 'done') return;\n        state = 'done';\n        clearTimeout(timerId);\n        if (rafId) cancelAnimationFrame(rafId);\n        ac.abort();\n        try { stopSound?.(); } catch {}\n        overlay.remove();\n        html.removeAttribute('data-ag-splash-state');\n        if (document.activeElement === document.body && focusBefore?.isConnected) {\n          try { focusBefore.focus({ preventScroll: true }); } catch {}\n        }\n        if (activeStop === finish) activeStop = null;\n      };\n\n      const leave = () => {\n        if (state !== 'playing') return;\n        state = 'leaving';\n        ac.abort();\n        try { stopSound?.(); } catch {}\n        html.setAttribute('data-ag-splash-state', 'leaving');\n        timerId = setTimeout(finish, 680);\n      };\n\n      activeStop = finish;\n      overlay.addEventListener('click', leave, { capture: true, signal: ac.signal });\n      window.addEventListener('resize', updateBox, { signal: ac.signal });\n      document.addEventListener('visibilitychange', () => {\n        if (document.hidden) { try { stopSound?.(); } catch {} }\n      }, { signal: ac.signal });\n      document.addEventListener('keydown', (ev) => {\n        if (ev.key === 'Escape' && state === 'playing') {\n          ev.preventDefault();\n          ev.stopImmediatePropagation();\n          leave();\n        }\n      }, { capture: true, signal: ac.signal });\n\n      function tick(now) {\n        if (state === 'done') return;\n        const dt = Math.min(0.05, Math.max(0, (now - lastTs) / 1000));\n        lastTs = now;\n        if (state === 'playing') {\n          clock += dt;\n          if (clock >= 1.8) brand.draw(clock);\n          if (withSound && !soundAttempted) {\n            soundAttempted = true;\n            stopSound = playSound();\n          }\n          if (clock >= DURATION_SEC) leave();\n        }\n        const ctx = canvas.getContext('2d');\n        if (ctx) {\n          const dpr = Math.min(2, window.devicePixelRatio || 1);\n          const w = Math.max(1, window.innerWidth), h = Math.max(1, window.innerHeight);\n          ctx.setTransform(dpr, 0, 0, dpr, 0, 0);\n          const ascent = ease(0.61, 2.96, clock);\n          const dawnNow = getTheme() === 'light';\n          if (dawnNow !== isDawn) { /* keep theme consistent during 5s splash */ }\n          if (isDawn) {\n            const bg = ctx.createLinearGradient(0, 0, w, h);\n            bg.addColorStop(0, '#cec6f7'); bg.addColorStop(0.5, '#eeeefe'); bg.addColorStop(1, '#c1dbfa');\n            ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h);\n            const blush = ctx.createRadialGradient(w * 0.22, h * 0.66, 0, w * 0.22, h * 0.66, w * 0.48);\n            blush.addColorStop(0, 'rgba(242,218,239,0.82)'); blush.addColorStop(1, 'transparent');\n            ctx.fillStyle = blush; ctx.fillRect(0, 0, w, h);\n          } else {\n            ctx.fillStyle = '#090a10';\n            ctx.fillRect(0, 0, w, h);\n            const neb = ctx.createRadialGradient(w * 0.3, h * (0.42 + 0.24 * ascent), 0, w * 0.3, h * (0.42 + 0.24 * ascent), h * 0.45);\n            neb.addColorStop(0, 'rgba(164, 137, 218, 0.24)'); neb.addColorStop(1, 'transparent');\n            ctx.fillStyle = neb; ctx.fillRect(0, 0, w, h);\n          }\n          const hx = w * 0.55, hy = h * (1.885 + (0.752 + 0.17 * ascent)), hr = h * 1.885;\n          ctx.beginPath(); ctx.arc(hx, hy, hr, 0, Math.PI * 2);\n          ctx.fillStyle = isDawn ? 'rgba(216,223,248,0.45)' : '#10131c'; ctx.fill();\n          ctx.beginPath(); ctx.arc(hx, hy, hr, 4.2, 5.2);\n          ctx.strokeStyle = isDawn ? 'rgba(253,230,184,0.85)' : 'rgba(181,168,222,0.55)';\n          ctx.lineWidth = 3.2; ctx.stroke();\n\n          for (const s of stars) {\n            const a = s.a * (0.6 + 0.4 * Math.sin(now / 800 + s.p));\n            ctx.fillStyle = isDawn ? `rgba(255,255,255,${a})` : `rgba(210,198,245,${a})`;\n            ctx.beginPath(); ctx.arc(s.x * w, s.y * h, s.r, 0, Math.PI * 2); ctx.fill();\n          }\n          if (state === 'playing' && box && box.width > 0) {\n            energy.draw(ctx, clock, w, h, box);\n          }\n        }\n        rafId = requestAnimationFrame(tick);\n      }\n      rafId = requestAnimationFrame(tick);\n    }\n\n    function maybeColdBootSplash() {\n      let alreadyPlayed = false;\n      try {\n        alreadyPlayed = sessionStorage.getItem(SESSION_KEY) === '1';\n        if (!alreadyPlayed) sessionStorage.setItem(SESSION_KEY, '1');\n      } catch {}\n      if (alreadyPlayed) return;\n      const prefs = getPrefs();\n      if (prefs.splashEnabled === false) return;\n      launchSplash(prefs.splashSound !== false);\n    }\n\n    const onReplay = () => {\n      const prefs = getPrefs();\n      launchSplash(prefs.splashSound !== false);\n    };\n    document.addEventListener('__ag_v10_replay_cosmos_splash', onReplay);\n\n    if (document.body) {\n      maybeColdBootSplash();\n    } else {\n      document.addEventListener('DOMContentLoaded', maybeColdBootSplash, { once: true });\n    }\n\n    cleanups.push(() => {\n      document.removeEventListener('__ag_v10_replay_cosmos_splash', onReplay);\n      if (activeStop) { try { activeStop(); } catch {} }\n    });\n  })();\n  // \u2500\u2500 9. Dual Cosmos WebGL/2D Scene & Code Rain (cosmo-dual MIT) \u2500\u2500\u2500\n  (function initCosmosScene() {\n    if (typeof requestAnimationFrame !== 'function') return;\n    const SCENE_ID = 'ag-cosmos-scene';\n    const SPACE_GLSL = `\nprecision highp float;\nuniform vec2 u_size;\nuniform vec2 u_pointer;\nuniform float u_sidebar;\nuniform float u_time;\nuniform float u_page;\nuniform float u_dawn;\nuniform vec2 u_splash;\nuniform sampler2D u_relief;\nuniform sampler2D u_sky;\nuniform sampler2D u_code;\nuniform vec2 u_texel;\n\nfloat hash(vec2 p) {\n  vec3 v = fract(vec3(p.xyx) * .1031);\n  v += dot(v, v.yzx + 33.33);\n  return fract((v.x + v.y) * v.z);\n}\nfloat square(float x) { return x*x; }\nfloat noise(vec2 p) {\n  vec2 i = floor(p), f = fract(p);\n  f = f*f*(3.0-2.0*f);\n  return mix(mix(hash(i), hash(i+vec2(1,0)), f.x),\n             mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y);\n}\nfloat cloud(vec2 p) {\n  return .54*noise(p) + .29*noise(p*2.17+5.3) + .12*noise(p*4.5-7.2) + .05*noise(p*9.5);\n}\n\n#ifdef RELIEF\nvec2 craters(vec2 p, float period, float density) {\n  vec2 cell = floor(p);\n  vec2 relief = vec2(0);\n  for (int j = -1; j <= 1; ++j) {\n    for (int i = -1; i <= 1; ++i) {\n      vec2 neighbor = cell + vec2(float(i),float(j));\n      vec2 key = vec2(mod(neighbor.x, period),neighbor.y);\n      if (hash(key+7.19) > density) continue;\n      float size = hash(key+2.19);\n      float radius = mix(.13,.48,size*size);\n      vec2 offset = vec2(hash(key+12.7),hash(key+23.47))*.68+.16;\n      vec2 delta = (p-neighbor-offset)/radius;\n      float d = length(delta*vec2(mix(.91,1.13,hash(key+9.2)),1));\n      if (d > 1.73) continue;\n      float age = hash(key+18.23);\n      float bearing = length(delta) > 1e-5 ? atan(delta.y, delta.x) : 0.0;\n      float seed = size*6.2831853;\n      float shape = sin(bearing*3.0+seed)*.019 + sin(bearing*7.0-seed*2.0)*.010;\n      d *= 1.0+shape;\n      float width = mix(8.4,14.7,age);\n      float pit = -(1.0-smoothstep(.30,.99,d))*mix(.36,.59,age);\n      float slumped = .78+.22*sin(bearing*4.0+seed);\n      float wall = exp(-square((d-.73)*8.0))*.052;\n      float rim = exp(-square((d-1.0)*width))*mix(.15,.30,age)*slumped;\n      float apron = exp(-square((d-1.19)*4.8))*.059;\n      float rays = smoothstep(1.0,1.1,d)*(1.0-smoothstep(1.13,1.65,d));\n      float broken = .5+.5*sin(bearing*9.0+seed);\n      relief.x += (pit+wall+rim+apron)*radius;\n      relief.y += (rim*.91+rays*broken*.085+pit*.16)*radius;\n    }\n  }\n  return relief;\n}\nvoid main() {\n  vec2 uv = gl_FragCoord.xy/u_size;\n  vec2 p = uv*vec2(2,1);\n  float fields = cloud(p*38.0);\n  float crust = cloud(p*112.0);\n  vec2 distortion = vec2(noise(p*89.0+4.3),noise(p*97.0-7.1))-.5;\n  float grain = noise(p*340.0);\n  vec2 basins = craters(p*7.0+distortion*.024,14.0,.48);\n  vec2 impact = craters(p*19.0+distortion*.045,38.0,.86);\n  vec2 pits = craters(p*54.0+distortion*.059+vec2(0,33),108.0,.76);\n  vec2 terrain = basins*1.0 + impact*1.12 + pits*.43;\n  float height = .47+fields*.16+crust*.077+terrain.x+grain*.013;\n  float rock = .19+fields*.32+cloud(p*8.0)*.20+crust*.18+terrain.x*.30+grain*.048;\n  float scaled = clamp(height,0.0,1.0)*255.0;\n  gl_FragColor = vec4(floor(scaled)/255.0,fract(scaled),rock,clamp(.32+terrain.y*3.2,0.0,1.0));\n}\n#else\nconst float PI = 3.14159265359;\nconst float TAU = 6.28318530718;\nvec2 rotate(vec2 p, float a) { float s = sin(a), c = cos(a); return mat2(c,s,-s,c)*p; }\n#ifdef SKY\nuniform float u_galaxy_light;\nvec3 spiral(vec2 p, vec3 tint) {\n  float tilt = mix(mix(.51,.63,u_page),.27,u_splash.x);\n  vec2 q = rotate(p,tilt)/mix(vec2(.153,.062),vec2(.282,.047),u_splash.x);\n  float r = length(q);\n  if (r > 2.95) return vec3(0);\n  float theta = (r > 1e-5 ? atan(q.y,q.x) : 0.0) + u_time*.010;\n  float n = cloud(q*7.7);\n  float ridge = theta-2.58*log(r+.085);\n  float arm = .5+.5*cos(2.0*ridge+n*.63);\n  float offArm = .5+.5*cos(2.0*ridge+1.45+n*.47);\n  float filaments = .43 + .57*noise(vec2(r*64.0,theta*15.0));\n  float body = (pow(max(0.0,arm),5.0)+pow(max(0.0,offArm),13.0)*.22)*exp(-r*2.02)*(.18+n*.94)*filaments;\n  float dust = exp(-r*1.95)*n*n*.082;\n  float bulge = exp(-r*r*44.0)*.73+exp(-r*r*9.7)*.20;\n  float gutter = 1.0-smoothstep(2.3,2.92,r);\n  vec3 core = mix(vec3(.89,.81,.80),vec3(.97,.83,.78),u_splash.x);\n  vec3 glow = tint*(body*1.18 + dust) + core*bulge;\n  return glow*gutter*u_galaxy_light;\n}\nvec3 dawnSpiral(vec3 sky, vec2 p) {\n  float tilt = mix(mix(.51,.63,u_page),.27,u_splash.x);\n  vec2 q = rotate(p,tilt)/mix(vec2(.153,.062),vec2(.282,.047),u_splash.x);\n  float r = length(q);\n  if (r > 2.95) return sky;\n  float theta = (r > 1e-5 ? atan(q.y,q.x) : 0.0) + u_time*.010;\n  float n = cloud(q*7.7);\n  float ridge = theta-2.58*log(r+.085);\n  float arm = .5+.5*cos(2.0*ridge+n*.63);\n  float offArm = .5+.5*cos(2.0*ridge+1.45+n*.47);\n  float filaments = .40 + .60*noise(vec2(r*64.0,theta*15.0));\n  float body = (pow(max(0.0,arm),3.4)+pow(max(0.0,offArm),9.5)*.28)*exp(-r*1.78)*(.24+n*.92)*filaments;\n  float dust = exp(-r*1.68)*n*n*.14;\n  float haloRing = exp(-square((r-.42)*3.1))*.30;\n  float bulge = exp(-r*r*40.0)*.86+exp(-r*r*10.5)*.28;\n  float gutter = 1.0-smoothstep(2.3,2.92,r);\n  vec3 armColor = mix(vec3(.36,.33,.76),vec3(.42,.60,.92),clamp(r*.52,0.0,1.0));\n  float armMask = clamp((body*1.28 + dust*1.55 + haloRing)*gutter*u_galaxy_light,0.0,0.82);\n  sky = mix(sky,armColor,armMask*.72);\n  sky = mix(sky,vec3(.95,.94,1.0),clamp(exp(-r*r*6.2)*gutter*.44,0.0,0.48));\n  vec3 core = mix(vec3(1.0,.992,.976),vec3(1.0,.972,.936),u_splash.x);\n  sky = mix(sky,core,clamp(bulge*gutter*u_galaxy_light*1.18,0.0,0.96));\n  return sky;\n}\nvoid main() {\n  vec2 uv = vec2(gl_FragCoord.x, u_size.y-gl_FragCoord.y)/u_size;\n  vec2 aspect = vec2(u_size.x/u_size.y,1);\n  vec2 parallax = u_pointer/vec2(210,170);\n  vec2 galaxy = mix(vec2(u_sidebar+mix(.117,.083,u_page),mix(.138,.115,u_page)),\n    vec2(.29,.42)+u_splash.y*vec2(.05,.24),u_splash.x);\n  vec2 g = (uv-galaxy)*aspect + parallax*.33;\n  float arc = uv.x - (u_sidebar+.055+.078*cos(uv.y*4.8));\n  float arc2 = uv.x - (.83+.15*sin(uv.y*2.3+.18));\n  float left = exp(-arc*arc*131.0)*(.40+.60*sin(uv.y*4.3+.68)*sin(uv.y*4.3+.68));\n  float right = exp(-arc2*arc2*70.0)*smoothstep(.12,.91,uv.y);\n  float fog = cloud((uv+parallax*.35)*vec2(10.5,6.2)+4.7);\n  float threads = pow(max(0.0,fog-.27)*1.36,2.75);\n  float mottling = .87+.13*sin(u_time*.095+uv.y*7.5+uv.x*3.0);\n  float field = (left*.66+right*.34)*threads*mottling;\n  if (u_dawn > .5) {\n    vec3 lavender = vec3(.806,.776,.968);\n    vec3 auroraBlue = vec3(.756,.856,.982);\n    vec3 blush = vec3(.946,.852,.936);\n    vec3 mistWhite = vec3(.964,.964,.994);\n    vec3 sky = mix(lavender,auroraBlue,smoothstep(.02,.96,uv.x*.82+uv.y*.18));\n    float centerMist = exp(-square((uv.x-.51)*2.42)-square((uv.y-.44)*2.50));\n    sky = mix(sky,mistWhite,centerMist*.48);\n    float stardust = exp(-square((uv.x-.20)*2.25)-square((uv.y-.66)*2.40))*.78\n      + exp(-square((uv.x-.70)*2.45)-square((uv.y-.24)*2.65))*.62;\n    sky = mix(sky,blush,clamp(stardust,0.0,0.84));\n    vec3 nebulaRibbon = mix(vec3(.715,.686,.954),vec3(.686,.826,.986),smoothstep(.16,.84,uv.x));\n    sky = mix(sky,nebulaRibbon,clamp(field*mix(.66,.78,u_page),0.0,0.62));\n    sky = mix(sky,vec3(.992,.990,1.0),smoothstep(.48,.88,fog)*mottling*.20);\n    if (u_page > .001) {\n      vec2 stream = (uv+parallax*.23)*vec2(15.4,8.2);\n      float twist = noise(stream*.64);\n      float wisps = cloud(stream*1.46+vec2(twist*3.4,fog*2.6));\n      float drift = smoothstep(.33,.79,wisps)*(.24+.76*threads);\n      float nearLeft = exp(-square((arc+.012)*12.3)) * smoothstep(.08,.27,uv.y);\n      float nearRight = exp(-square((arc2+.09)*11.0)) * smoothstep(.16,.79,uv.y);\n      vec3 chatMist = mix(vec3(.742,.714,.956),vec3(.698,.842,.984),smoothstep(.35,.80,uv.x));\n      sky = mix(sky,chatMist,clamp(u_page*mottling*drift*(nearLeft*.50+nearRight*.46),0.0,0.52));\n    }\n    sky = dawnSpiral(sky,g);\n    gl_FragColor = vec4(sky,1);\n    return;\n  }\n  vec3 dusk = mix(vec3(.061,.062,.080),vec3(.041,.062,.09),u_page);\n  vec3 tint = mix(vec3(.62,.59,.76),vec3(.59,.78,.91),u_page);\n  vec3 silver = mix(vec3(.68,.65,.80),vec3(.57,.80,.93),u_page);\n  float centerFade = 1.0 - .34*exp(-square((uv.x-.58)*5.6)-square((uv.y-.44)*2.7));\n  vec3 sky = dusk*(.84+.25*noise(uv*3.1+4.2))*centerFade;\n  sky += mix(silver,tint,.47)*field*mix(.43,.66,u_page);\n  if (u_page > .001) {\n    vec2 stream = (uv+parallax*.23)*vec2(15.4,8.2);\n    float twist = noise(stream*.64);\n    float wisps = cloud(stream*1.46+vec2(twist*3.4,fog*2.6));\n    float drift = smoothstep(.33,.79,wisps)*(.24+.76*threads);\n    float nearLeft = exp(-square((arc+.012)*12.3)) * smoothstep(.08,.27,uv.y);\n    float nearRight = exp(-square((arc2+.09)*11.0)) * smoothstep(.16,.79,uv.y);\n    sky += u_page*mottling*drift*(vec3(.34,.31,.60)*nearLeft*.47+vec3(.26,.51,.65)*nearRight*.42);\n  }\n  sky += spiral(g,mix(vec3(.51,.47,.69),vec3(.46,.47,.78),u_page));\n  gl_FragColor = vec4(sky,1);\n}\n#else\nvec2 earthUV(vec3 n, float turn) {\n  float lon = length(n.xz) > 1e-5 ? atan(n.x,n.z) : 0.0;\n  return vec2(lon/TAU+.5+turn, asin(clamp(n.y,-.99999,.99999))/PI+.5);\n}\nvec3 keyLight(float phase) {\n  float shift = TAU*u_time/94.0+phase;\n  return normalize(vec3(-.53+.37*cos(shift),.70+.14*sin(shift),-.13+.45*cos(shift-.81)));\n}\nfloat heightAt(vec2 uv) { return dot(texture2D(u_relief,uv).rg,vec2(1.0,1.0/255.0)); }\nvec3 sphere(vec3 sky, vec2 q, float radius, float turn, float phase, float banded, float horizon, vec3 tint) {\n  vec2 d = vec2(q.x,-q.y)/radius;\n  float r = length(d);\n  if (r > 1.062) return sky;\n  vec3 light = keyLight(phase);\n  if (phase > 2.0) light = normalize(vec3(-light.x*.88,light.y*.54,light.z));\n  vec3 rimNormal = vec3(d/max(r,.001),0);\n  float rimLight = pow(max(0.0,dot(rimNormal,light)*.72+.29),1.35);\n  float breathing = 1.0+.11*sin(u_time*TAU/(16.2+phase)+phase*3.0);\n  float dist = r-1.0;\n  float edgePixels = dist*u_size.y*radius;\n  float outside = max(0.0,dist);\n  if (u_dawn > .5) {\n    if (horizon > .5) {\n      vec3 champagne = vec3(.988,.878,.665);\n      vec3 warmGold = vec3(.996,.925,.760);\n      float goldBand = exp(-outside*390.0)*(.72+.28*rimLight)*breathing;\n      float warmHalo = exp(-outside*155.0)*(.52+.36*rimLight)*breathing;\n      float auroraBand = exp(-outside*78.0)*(.42+.34*rimLight)*breathing;\n      sky = mix(sky,tint,clamp(auroraBand*.46,0.0,0.44));\n      sky = mix(sky,warmGold,clamp(warmHalo*.64,0.0,0.60));\n      sky = mix(sky,champagne,clamp(goldBand*.86,0.0,0.82));\n      sky = mix(sky,vec3(1.0,.996,.976),clamp(exp(-outside*880.0)*(.76+.24*rimLight)*breathing,0.0,0.94));\n      if (u_splash.x > .0) sky = mix(sky,vec3(1.0,.96,.88),clamp(u_splash.x*exp(-outside*240.0)*.48,0.0,0.52));\n    } else {\n      float halo = banded > .5\n        ? (exp(-outside*62.0)*.62+exp(-outside*18.0)*.26)*(.62+.38*rimLight)*breathing\n        : (exp(-outside*96.0)*.40+exp(-outside*28.0)*.16)*rimLight*breathing;\n      sky = mix(sky,vec3(1.0,.996,1.0),clamp(halo,0.0,banded>.5 ? 0.84 : 0.56));\n    }\n  } else {\n    sky += tint*(exp(-outside*(horizon>.5?610.0:125.0))*.27+\n                exp(-outside*(horizon>.5?185.0:37.0))*.108)*rimLight*breathing;\n    if (horizon > .5) {\n      sky += tint*exp(-outside*89.0)*rimLight*breathing*u_page*.045;\n      if (u_splash.x > .0) sky += vec3(.55,.66,1.0)*u_splash.x*rimLight*breathing*(exp(-outside*780.0)*.46+exp(-outside*260.0)*.21+exp(-outside*96.0)*.075);\n    }\n  }\n  float coverage = 1.0-smoothstep(-.72,.72,edgePixels);\n  if (coverage < .001) return sky;\n  vec3 n = vec3(d, sqrt(max(0.0,1.0-dot(d,d))));\n  float spin = turn*TAU;\n  vec2 polar = rotate(vec2(n.x,n.z),spin);\n  vec2 uv = horizon>.5 ? vec2(.49,.51)+polar*vec2(.72,.91) : earthUV(n,turn);\n  vec4 surface = texture2D(u_relief,uv);\n  vec2 sampleStep = u_texel*1.05;\n  float hx = (heightAt(uv+vec2(sampleStep.x,0))-heightAt(uv-vec2(sampleStep.x,0)))/(2.0*sampleStep.x);\n  float hy = (heightAt(uv+vec2(0,sampleStep.y))-heightAt(uv-vec2(0,sampleStep.y)))/(2.0*sampleStep.y);\n  vec2 gradient = vec2(hx,hy)/(1.0+abs(vec2(hx,hy))/72.0);\n  vec3 slope;\n  if (horizon > .5) {\n    float c = cos(spin), s = sin(spin);\n    slope = vec3(c,0,-s)*(gradient.x*.72)+vec3(s,0,c)*(gradient.y*.91);\n    slope -= n*dot(slope,n);\n  } else {\n    vec3 east = normalize(vec3(n.z,0,-n.x)+vec3(.00001,0,0));\n    vec3 north = normalize(cross(n,east));\n    slope = east*(gradient.x/(TAU*max(.25,length(n.xz))))+north*(gradient.y/PI);\n  }\n  vec3 bump = normalize(n-slope*mix(.061,.027,horizon));\n  float incidence = dot(bump,light);\n  float direct = smoothstep(-.13,.87,incidence);\n  float basin = clamp((surface.r+surface.g/255.0-.57)*3.5,-.50,.50);\n  float lip = clamp((surface.a-.32)*2.5,-.27,.38);\n  float falloff = horizon>.5 ? exp(-max(0.0,-dist)*17.5) : .96;\n  float reliefLight = clamp(dot(bump-n,light),-.45,.52);\n  if (u_dawn > .5) {\n    if (horizon > .5) {\n      vec3 champagne = vec3(.988,.878,.665);\n      float depth = clamp(-dist*21.0,0.0,1.0);\n      vec3 pearlCrest = vec3(.948,.942,.988);\n      vec3 pearlMid = mix(vec3(.768,.772,.936),vec3(.708,.768,.936),smoothstep(-.45,.45,n.x));\n      vec3 pearlDeep = mix(vec3(.682,.692,.892),vec3(.636,.712,.898),smoothstep(-.45,.45,n.x));\n      vec3 land = mix(pearlCrest,pearlMid,smoothstep(0.0,.52,depth));\n      land = mix(land,pearlDeep,smoothstep(.40,1.0,depth));\n      float textureDelta = clamp(basin*.20+reliefLight*.26+lip*.12,-.24,.28);\n      land += vec3(.034,.032,.048)*textureDelta*(.24+.54*falloff);\n      land = mix(land,vec3(.640,.660,.868),(1.0-direct)*depth*.24);\n      float innerAtmo = exp(-max(0.0,-dist)*175.0);\n      land = mix(land,mix(champagne,tint,.34),innerAtmo*(.56+.32*rimLight));\n      float width = mix(.00060,.00145,u_splash.x);\n      float thinRim = exp(-abs(dist)/max(width,.75/(u_size.y*radius)));\n      land = mix(land,mix(champagne,vec3(1.0,.996,.978),.66),clamp(thinRim*(.84+.16*rimLight)*breathing,0.0,0.99));\n      return mix(sky,land,coverage);\n    }\n    vec3 shadowTone = mix(vec3(.62,.64,.84),tint*.82,.32);\n    vec3 midTone = mix(vec3(.80,.79,.95),vec3(.76,.85,.97),clamp(surface.b*.68+basin*.22,0.0,1.0));\n    if (banded > .5) {\n      float bands = .5+.5*sin(n.y*46.0 + surface.b*3.0+.7*sin(n.y*9.0));\n      midTone = mix(midTone,vec3(.93,.92,.99),bands*.32);\n    }\n    float lit = clamp(direct*.78+reliefLight*.20+lip*max(0.0,incidence+.22)*.18,0.0,1.0);\n    vec3 land = mix(shadowTone,midTone,smoothstep(0.0,.56,lit));\n    land = mix(land,vec3(.992,.988,1.0),smoothstep(.42,1.0,lit)*.86);\n    float fresnel = pow(max(0.0,1.0-n.z),3.4)*rimLight;\n    land = mix(land,vec3(1.0,.992,1.0),clamp(fresnel*.62,0.0,0.72));\n    float thinRim = exp(-abs(dist)/max(banded>.5 ? .0085 : .0065,.7/(u_size.y*radius)));\n    land = mix(land,vec3(1.0,.996,1.0),clamp(thinRim*(banded>.5 ? (.72+.28*rimLight) : (.46+.42*rimLight))*breathing,0.0,banded>.5 ? 0.96 : 0.88));\n    return mix(sky,land,coverage);\n  }\n  vec3 rock = mix(vec3(.033,.037,.054),tint*.65,clamp(surface.b+basin*.19,0.0,1.0));\n  if (banded > .5) {\n    float bands = .5+.5*sin(n.y*46.0 + surface.b*3.0+.7*sin(n.y*9.0));\n    rock = mix(rock, tint*surface.b*.86, bands*.20);\n  }\n  float illumination = max(.035, direct*.76+reliefLight*.30+lip*max(0.0,incidence+.26)*.53);\n  vec3 land = rock*(.067 + illumination*falloff*breathing);\n  land += tint * (max(0.0, lip)*.15 + pow(max(0.0,1.0-n.z),5.0)*rimLight*.19)*falloff*direct;\n  float width = horizon>.5 ? mix(.00064,.00145,u_splash.x) : .0062;\n  float thinRim = exp(-abs(dist)/max(width,.65/(u_size.y*radius)));\n  land += mix(tint,vec3(.85,.91,1),.62)*thinRim*rimLight*breathing*1.04;\n  return mix(sky,land,coverage);\n}\nfloat ringTilt() { return .31+sin(u_time*.016)*.019; }\nvec4 ring(vec2 p, float radius, vec3 tint) {\n  vec2 q = rotate(p,ringTilt())/radius;\n  const float flatten = 5.43;\n  q.y *= flatten;\n  float r = length(q);\n  if (r < 1.16 || r > 3.16) return vec4(0);\n  float footprint = length(vec2(q.x,q.y*flatten))/(r*u_size.y*radius);\n  vec3 damp = exp(-square(footprint)*vec3(240.0,1150.0,4300.0));\n  float stripes = .51 + dot(damp,vec3(.17,.12,.054) * sin(r*vec3(44.0,94.0,181.0)+vec3(0,.8,2.1)));\n  float gap = mix(.18,1.0,smoothstep(.018,.054+footprint,abs(r-1.93)));\n  float outer = 1.0-smoothstep(2.98-footprint,3.13+footprint,r);\n  float density = (1.0-smoothstep(1.87,2.77,r))*.65 + exp(-square((r-2.53)*11.0))*.21 + exp(-square((r-2.91)*20.0))*.21;\n  float theta = atan(q.y,q.x);\n  float light = .64+.25*cos(theta+TAU*u_time/94.0+.55);\n  float material = .91+.09*sin(theta*5.0-u_time*.021);\n  float alpha = smoothstep(1.17-footprint,1.32+footprint,r)*outer*stripes*gap*density*material;\n  if (u_dawn > .5) {\n    float ridge = smoothstep(.24,.82,stripes)*gap;\n    float sheen = clamp((light-.34)*1.32,0.0,1.0);\n    float ringBloom = smoothstep(1.12,1.38,r)*(1.0-smoothstep(2.72,3.16,r))*exp(-square((r-1.88)*.88))*.24;\n    vec3 iceTint = mix(vec3(.82,.91,1.0),vec3(.96,.97,1.0),sheen);\n    vec3 ringColor = mix(iceTint,vec3(1.0,.998,1.0),clamp(ridge*.78 + sheen*.34,0.0,1.0));\n    float ringAlpha = clamp(alpha*1.52 + ringBloom*(.65+.35*sheen),0.0,0.94);\n    return vec4(ringColor,ringAlpha);\n  }\n  return vec4(tint*light,alpha);\n}\nvoid main() {\n  vec2 sampleUV = gl_FragCoord.xy/u_size;\n  vec2 uv = vec2(sampleUV.x,1.0-sampleUV.y);\n  vec2 aspect = vec2(u_size.x/u_size.y,1);\n  vec2 parallax = u_pointer/vec2(210,170);\n  vec3 sky = texture2D(u_sky,sampleUV).rgb;\n  vec3 tint = u_dawn > .5 ? mix(vec3(.66,.63,.93),vec3(.60,.79,.96),u_page) : mix(vec3(.62,.59,.76),vec3(.59,.78,.91),u_page);\n  vec3 silver = u_dawn > .5 ? mix(vec3(.74,.73,.95),vec3(.68,.84,.97),u_page) : mix(vec3(.68,.65,.80),vec3(.57,.80,.93),u_page);\n  vec2 ringCenter = mix(vec2(.973,mix(.162,.152,u_page)), vec2(.965,.08)+u_splash.y*vec2(.028,.25),u_splash.x);\n  vec2 saturn = (uv-ringCenter)*aspect+parallax*.52;\n  float satR = mix(mix(.080,.091,u_page),min(.217,.24*aspect.x),u_splash.x);\n  vec4 band = ring(saturn,satR,mix(tint,silver,.54));\n  band.a *= 1.0 + .42*u_splash.x;\n  vec4 code = texture2D(u_code,uv) * (1.0 - smoothstep(.02,.15,band.a));\n  sky = sky * (1.0 - code.a) + code.rgb;\n  vec2 orbitSize = vec2(satR*3.45,satR*3.45/5.43);\n  vec2 orbital = rotate(saturn,ringTilt())/orbitSize;\n  float orbitLength = max(length(orbital),.001);\n  float orbitDistance = abs(orbitLength-1.0)/length(orbital/(orbitSize*orbitLength));\n  float orbitAngle = length(orbital) > 1e-5 ? atan(orbital.y,orbital.x) : 0.0;\n  float orbitLight = .15+.10*cos(orbitAngle+.7);\n  float pixel = 1.0/u_size.y;\n  if (u_dawn > .5) {\n    float trackGlow = .64+.36*cos(orbitAngle+.7);\n    float coreTrack = exp(-square(orbitDistance/(pixel*1.15)));\n    float haloTrack = exp(-square(orbitDistance/(pixel*5.4)));\n    sky = mix(sky,vec3(.84,.93,1.0),clamp(haloTrack*trackGlow*.52,0.0,0.58));\n    sky = mix(sky,vec3(1.0,1.0,1.0),clamp(coreTrack*trackGlow*.96,0.0,0.96));\n  } else {\n    sky += silver*orbitLight*(exp(-square(orbitDistance/(pixel*.58)))+exp(-square(orbitDistance/(pixel*2.8)))*.13);\n  }\n  vec2 plane = rotate(saturn,ringTilt());\n  if (plane.y < 0.0) sky = mix(sky,band.rgb,band.a);\n  sky = sphere(sky,saturn,satR,u_time/278.0+.26,.34,1.0,0.0,tint);\n  if (plane.y >= 0.0) sky = mix(sky,band.rgb,band.a);\n  vec2 moonCenter = vec2(mix(u_sidebar-.029,u_sidebar*.375,u_page)-.19*u_splash.x,mix(.681,.714,u_page));\n  vec2 moon = (uv-moonCenter)*aspect+parallax*.58;\n  sky = sphere(sky,moon,.069,-u_time/301.0+.56,2.1,0.0,0.0,silver);\n  float moonAngle = 2.55+.32*sin(u_time*TAU/225.0);\n  vec2 satellite = rotate(orbitSize*vec2(cos(moonAngle),sin(moonAngle)),-ringTilt());\n  vec2 minor = saturn-satellite;\n  if (u_dawn > .5) {\n    float satDist = length(minor);\n    float satGlow = exp(-square(satDist/.032))*.52 + exp(-square(satDist/.016))*.78;\n    sky = mix(sky,vec3(1.0,1.0,1.0),clamp(satGlow,0.0,0.92));\n  }\n  sky = sphere(sky,minor,.016,u_time/233.0+.11,.39,0.0,0.0,silver*.96);\n  float horizonY = mix(mix(.784,.731,u_page),.752+.17*u_splash.y,u_splash.x);\n  vec2 horizon = (uv-vec2(mix(.548,.552,u_page),1.885+horizonY))*aspect+parallax*.42;\n  vec3 rim = u_dawn > .5\n    ? mix(vec3(.65,.62,.97),vec3(.56,.80,.98),smoothstep(.26,.84,uv.x))\n    : mix(vec3(.74,.70,.87), mix(vec3(.65,.91,.97),vec3(.77,.65,.97),smoothstep(.43,.88,uv.x)),u_page);\n  sky = sphere(sky,horizon,1.885,u_time/322.0+.08,.18,0.0,1.0,rim);\n  sky += (hash(gl_FragCoord.xy)-.5)*.0038;\n  gl_FragColor = vec4(sky,1);\n}\n#endif\n#endif\n`;\n\n    function createCodeRain() {\n      const cfg = {\n        baseOpacity: 0.18, dawnBaseOpacity: 0.15,\n        breathing: { minPeriod: 11, periodRange: 16, duration: 2.2, probability: 0.72, peakOpacity: 0.58, dawnPeakOpacity: 0.68, minLength: 3, maxLength: 7, stepDelay: 0.24 },\n        layers: [\n          { columnGap: 30, rowGap: 22, font: 8, maxColumns: 76, maxGlyphs: 1280, speed: 19, ink: '#8176a1', glow: '#d5c8f4', dawnInk: '#58628a', dawnGlow: '#ffffff', dawnGlowShadow: '#ffffff', blur: 1.2, dawnBlur: 0.35, opacity: 0.87, dawnOpacity: 1, onRows: 11, cycle: 19 },\n          { columnGap: 61, rowGap: 30, font: 11, maxColumns: 38, maxGlyphs: 480, speed: 27, ink: '#7393aa', glow: '#bce3f0', dawnInk: '#58628a', dawnGlow: '#ffffff', dawnGlowShadow: '#ffffff', blur: 0, dawnBlur: 0, opacity: 1.08, dawnOpacity: 1, onRows: 8, cycle: 16 }\n        ],\n        ripple: { durationMs: 660, intervalMs: 126, spacing: 23, maxWaves: 4, maxRadius: 148, fadeFrom: 82, aspect: 0.67, bandWidth: 34, peakOpacity: 0.74, dawnPeakOpacity: 0.92, stiffness: 196, damping: 17 }\n      };\n      const ripple = cfg.ripple, glyphs = '01A3456789BCDEFHJKLMNPQRSUVWXYZ.:;{}+*', tile = 18;\n      const atlas = document.createElement('canvas'), ink = atlas.getContext('2d');\n      let atlasScale = 0, dawnMode = false, layers = [], cursor = null, lastTick = 0;\n      const waves = [];\n      const unit = seed => {\n        seed = Math.imul(seed ^ (seed >>> 15), 0x2c1b3c6d);\n        return ((Math.imul(seed ^ (seed >>> 12), 0x297a2d39) ^ (seed >>> 15)) >>> 0) / 4294967296;\n      };\n      function buildAtlas(scale) {\n        if (!ink) return;\n        atlasScale = scale;\n        atlas.width = glyphs.length * tile * scale;\n        atlas.height = cfg.layers.length * 2 * tile * scale;\n        ink.setTransform(scale, 0, 0, scale, 0, 0);\n        ink.textAlign = 'center';\n        ink.textBaseline = 'middle';\n        for (let i = 0; i < cfg.layers.length; i++) {\n          const style = cfg.layers[i], y = (i * 2 + 0.5) * tile;\n          const baseColor = dawnMode ? style.dawnInk : style.ink;\n          const glowColor = dawnMode ? style.dawnGlow : style.glow;\n          ink.font = style.font + 'px SFMono-Regular, Menlo, Consolas, monospace';\n          ink.shadowColor = baseColor;\n          ink.shadowBlur = (dawnMode ? style.dawnBlur : style.blur) * scale;\n          ink.fillStyle = baseColor;\n          for (let j = 0; j < glyphs.length; j++) ink.fillText(glyphs[j], (j + 0.5) * tile, y);\n          ink.fillStyle = glowColor;\n          ink.shadowColor = dawnMode ? style.dawnGlowShadow : style.glow;\n          ink.shadowBlur = (dawnMode ? 4.2 : 2.5) * scale;\n          for (let j = 0; j < glyphs.length; j++) ink.fillText(glyphs[j], (j + 0.5) * tile, y + tile);\n        }\n      }\n      function resize(width, height, ratio) {\n        const scale = Math.ceil(ratio || 1);\n        if (scale !== atlasScale) buildAtlas(scale);\n        layers = cfg.layers.map((style, layer) => {\n          const count = Math.min(style.maxColumns, Math.max(1, Math.round(width / style.columnGap)));\n          const columnGap = width / count, visible = style.onRows / style.cycle;\n          const rowGap = Math.max(style.rowGap, height * count * visible / (style.maxGlyphs * 0.88));\n          const columns = Array.from({ length: count }, (_, idx) => {\n            const seed = (layer + 1) * 65537 + idx * 127;\n            return { seed, x: (idx + 0.5 + (unit(seed) - 0.5) * 0.64) * columnGap, speed: style.speed * (0.70 + unit(seed + 5) * 0.52), phase: unit(seed + 17) * style.cycle, variance: 0.90 + unit(seed + 27) * 0.20 };\n          });\n          return { style, columns, rowGap, height };\n        });\n      }\n      function emit(now) {\n        const speed = Math.hypot(cursor.vx, cursor.vy), angle = speed > 12 ? Math.atan2(cursor.vy, cursor.vx) * 0.78 : 0;\n        waves.push({ x: cursor.x, y: cursor.y, at: now, aspect: ripple.aspect / (1 + Math.min(0.26, speed / 2100)), sin: Math.sin(angle), cos: Math.cos(angle), front: 0, reach: 0, energy: 0 });\n        if (waves.length > ripple.maxWaves) waves.shift();\n        cursor.emittedX = cursor.x; cursor.emittedY = cursor.y; cursor.emittedAt = now;\n      }\n      function move(x, y, now) {\n        if (!cursor?.inside) { cursor = { x, y, tx: x, ty: y, vx: 0, vy: 0, inside: true }; lastTick = now; emit(now); }\n        else { cursor.tx = x; cursor.ty = y; }\n      }\n      function advance(now) {\n        if (!cursor) return;\n        const elapsed = Math.min(0.12, Math.max(0, (now - lastTick) / 1000)), steps = Math.max(1, Math.ceil(elapsed / 0.016)), dt = elapsed / steps, drag = Math.exp(-ripple.damping * dt);\n        for (let i = 0; i < steps; i++) {\n          cursor.vx = (cursor.vx + (cursor.tx - cursor.x) * ripple.stiffness * dt) * drag;\n          cursor.vy = (cursor.vy + (cursor.ty - cursor.y) * ripple.stiffness * dt) * drag;\n          cursor.x += cursor.vx * dt; cursor.y += cursor.vy * dt;\n        }\n        lastTick = now;\n        if (cursor.inside && now - cursor.emittedAt >= ripple.intervalMs && Math.hypot(cursor.x - cursor.emittedX, cursor.y - cursor.emittedY) >= ripple.spacing) emit(now);\n        while (waves.length && now - waves[0].at >= ripple.durationMs) waves.shift();\n        for (const w of waves) {\n          const p = Math.min(1, Math.max(0, (now - w.at) / ripple.durationMs));\n          w.front = (ripple.maxRadius + ripple.bandWidth) * (1 - Math.pow(1 - p, 1.4));\n          w.reach = Math.min(ripple.maxRadius, w.front + ripple.bandWidth);\n          w.energy = Math.min(1, 0.3 + p * 12);\n        }\n        if (!cursor.inside && !waves.length) cursor = null;\n      }\n      function glowAt(x, y) {\n        let glow = 0;\n        for (const w of waves) {\n          const dx = x - w.x, dy = y - w.y;\n          if (Math.abs(dx) >= w.reach || Math.abs(dy) >= w.reach) continue;\n          const dist = Math.hypot(dx * w.cos + dy * w.sin, (-dx * w.sin + dy * w.cos) / w.aspect);\n          if (dist >= w.reach) continue;\n          const band = 1 - Math.abs(dist - w.front) / ripple.bandWidth;\n          if (band <= 0) continue;\n          const t = Math.min(1, (ripple.maxRadius - dist) / (ripple.maxRadius - ripple.fadeFrom)), falloff = t * t * (3 - 2 * t);\n          glow = Math.max(glow, w.energy * falloff * band * band * (3 - 2 * band));\n        }\n        return glow;\n      }\n      function draw(ctx, now, time, attenuation, reducedQuality) {\n        advance(now);\n        const sprite = tile * atlasScale, breathing = cfg.breathing;\n        const baseOpacity = dawnMode ? cfg.dawnBaseOpacity : cfg.baseOpacity;\n        const breathingPeak = dawnMode ? breathing.dawnPeakOpacity : breathing.peakOpacity;\n        const ripplePeak = dawnMode ? ripple.dawnPeakOpacity : ripple.peakOpacity;\n        for (let i = 0; i < layers.length; i++) {\n          const { style, columns, rowGap, height } = layers[i], layerOpacity = dawnMode ? style.dawnOpacity : style.opacity, atlasY = i * 2 * sprite;\n          let drawn = 0;\n          for (let index = 0; index < columns.length; index += reducedQuality ? 2 : 1) {\n            const column = columns[index], colAlpha = baseOpacity * layerOpacity * column.variance;\n            const offset = -time * column.speed / rowGap + column.phase, first = Math.floor(offset), yStart = (offset - first) * rowGap;\n            const x = column.x + Math.sin(time * 0.19 + column.phase) * (i + 2);\n            let lastGroup, flowStart = 0, flowLength = 0, flowAge = 0, flowDelay = 0;\n            for (let y = yStart, row = -first; y < height; y += rowGap, row++) {\n              const trail = ((row % style.cycle) + style.cycle) % style.cycle;\n              if (trail >= style.onRows) continue;\n              const group = Math.floor(row / style.cycle);\n              if (group !== lastGroup) {\n                lastGroup = group;\n                const gs = column.seed + Math.imul(group, 3571), period = breathing.minPeriod + unit(gs + 227) * breathing.periodRange;\n                const clk = time + unit(gs + 431) * period, cyc = Math.floor(clk / period), es = gs + Math.imul(cyc, 719);\n                const maxL = Math.min(style.onRows, breathing.maxLength);\n                flowLength = breathing.minLength + Math.floor(unit(es + 97) * (maxL - breathing.minLength + 1));\n                flowStart = Math.floor(unit(es + 193) * (style.onRows - flowLength + 1));\n                flowAge = unit(es + 631) < breathing.probability ? clk % period : -1;\n                flowDelay = breathing.stepDelay * (0.8 + unit(es + 317) * 0.6);\n              }\n              const seed = column.seed + Math.imul(row, 3571), life = 2.4 + 7 * unit(seed + 83), clk = time / life + unit(seed + 79), cyc = Math.floor(clk);\n              const fade = Math.pow(Math.sin((clk - cyc) * Math.PI), 1.4);\n              const atlasX = Math.floor(unit(seed + Math.imul(cyc, 109)) * glyphs.length) * sprite;\n              const opacity = attenuation(x, y) * fade * Math.min(1, y / 24, (height - y) / 24);\n              ctx.globalAlpha = colAlpha * Math.max(0, opacity);\n              ctx.drawImage(atlas, atlasX, atlasY, sprite, sprite, x - tile / 2, y - tile / 2, tile, tile);\n              const glow = waves.length && glowAt(x, y), position = trail - flowStart, phase = (flowAge - position * flowDelay) / breathing.duration;\n              const pulse = position >= 0 && position < flowLength && phase > 0 && phase < 1 ? Math.pow(Math.sin(phase * Math.PI), 2) : 0;\n              const highlight = Math.max((breathingPeak - colAlpha) * pulse, (ripplePeak - colAlpha) * glow);\n              if (highlight > 0.002) {\n                ctx.globalAlpha = highlight / (1 - colAlpha) * opacity;\n                ctx.drawImage(atlas, atlasX, atlasY + sprite, sprite, sprite, x - tile / 2, y - tile / 2, tile, tile);\n              }\n              if (++drawn >= style.maxGlyphs) break;\n            }\n            if (drawn >= style.maxGlyphs) break;\n          }\n        }\n        ctx.globalAlpha = 1;\n      }\n      return {\n        resize, draw, move,\n        setTheme(dawn) { dawn = Boolean(dawn); if (dawn !== dawnMode) { dawnMode = dawn; if (atlasScale > 0) buildAtlas(atlasScale); } },\n        leave() { if (cursor) cursor.inside = false; },\n        clear() { cursor = null; waves.length = 0; }\n      };\n    }\n\n    function isCosmosThemeActive() {\n      const html = document.documentElement;\n      if (!html) return false;\n      const lp = html.getAttribute('data-ag-preset') || '';\n      if (lp === 'native') return false;\n      const isDark = getTheme() === 'dark';\n      const dp = html.getAttribute('data-ag-dark-preset') || '';\n      return isDark ? dp === 'cosmos' : lp === 'cosmos';\n    }\n\n    let destroyScene = null;\n\n    function mountScene() {\n      if (destroyScene || !document.body) return;\n      const html = document.documentElement;\n      html.setAttribute('data-ag-cosmos-active', '1');\n\n      const layer = document.createElement('div');\n      layer.id = SCENE_ID;\n      layer.setAttribute('aria-hidden', 'true');\n      layer.setAttribute('data-ag-no-i18n', '1');\n      let space = document.createElement('canvas');\n      const details = document.createElement('canvas');\n      layer.appendChild(space);\n      layer.appendChild(details);\n      document.body.prepend(layer);\n\n      const ctx = details.getContext('2d');\n      const codeSurface = document.createElement('canvas');\n      const code = codeSurface.getContext('2d');\n      const rain = createCodeRain();\n\n      let prefs = getPrefs();\n      let mode = prefs.cosmosMotion === 'static' || prefs.cosmosMotion === 'immersive' ? prefs.cosmosMotion : 'balanced';\n      let codeRainOn = prefs.cosmosCodeRain !== false;\n      let isDawn = getTheme() === 'light';\n      rain.setTheme(isDawn);\n\n      let width = 1, height = 1, sidebarWidth = 0, sidebarTarget = 0, mask = [0.28, 0.89], ratio = 1;\n      let passage = 0, time = 8.35, codeTime = 3.2, last = 0, codeAt = -Infinity, skyAt = -Infinity, webglAt = -Infinity;\n      let awakeUntil = 0, pointerX = 0, pointerY = 0, driftX = 0, driftY = 0;\n      let needsSize = true, dirty = true, reducedQuality = false, slowFrames = 0;\n      let rafId = 0, waitTimer = 0, drawing = null, stopped = false, activeGlowCard = null;\n      const ac = new AbortController();\n\n      const rand = (a, b) => a + Math.random() * (b - a);\n      const wrap = (n, max) => ((n % max) + max) % max;\n      const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));\n      const mix = (a, b, t) => a + (b - a) * t;\n      const smooth = (min, max, n) => { const p = clamp((n - min) / (max - min), 0, 1); return p * p * (3 - 2 * p); };\n      const tau = Math.PI * 2;\n      const galaxyBrightness = () => 0.89 + 0.11 * Math.sin(time * tau / 36);\n      const lowMotion = () => mode === 'static';\n      const color = (from, to, alpha) => 'rgba(' + from.map((v, i) => Math.round(mix(v, to[i], passage))).join(',') + ',' + clamp(alpha, 0, 1) + ')';\n\n      const glowSprites = new Map();\n      function drawGlow(x, y, radius, rgb, alpha) {\n        if (!ctx) return;\n        const a = clamp(alpha, 0, 1);\n        if (a <= 0.005) return;\n        let sprite = glowSprites.get(rgb);\n        if (!sprite) {\n          sprite = document.createElement('canvas'); sprite.width = 32; sprite.height = 32;\n          const gctx = sprite.getContext('2d');\n          if (!gctx) return;\n          const grad = gctx.createRadialGradient(16, 16, 0, 16, 16, 16);\n          grad.addColorStop(0, `rgba(${rgb},1)`); grad.addColorStop(0.24, `rgba(${rgb},0.68)`);\n          grad.addColorStop(0.55, `rgba(${rgb},0.22)`); grad.addColorStop(1, `rgba(${rgb},0)`);\n          gctx.fillStyle = grad; gctx.fillRect(0, 0, 32, 32); glowSprites.set(rgb, sprite);\n        }\n        const prev = ctx.globalAlpha; ctx.globalAlpha = prev * a;\n        ctx.drawImage(sprite, x - radius, y - radius, radius * 2, radius * 2); ctx.globalAlpha = prev;\n      }\n\n      const dots = Array.from({ length: 410 }, () => ({ x: Math.random(), y: Math.random(), radius: rand(0.35, 1.22), light: rand(0.12, 0.57), phase: rand(0, tau), beat: rand(0.1, 0.96) }));\n      const dust = Array.from({ length: 108 }, (_, i) => ({ arm: (i % 2) * Math.PI + rand(-0.42, 0.30), outer: rand(1.25, 2.22), period: rand(18, 32), delay: Math.random(), alpha: rand(0.24, 0.80), phase: rand(0, tau), radius: rand(0.42, 1.24), beat: rand(0.6, 1.45) }));\n      const glints = Array.from({ length: 17 }, (_, i) => ({ x: [0.25, 0.18, 0.90, 0.74, 0.96, 0.05, 0.34, 0.80, 0.15, 0.66, 0.93, 0.43, 0.29, 0.86, 0.09, 0.55, 0.76][i], y: [0.15, 0.34, 0.56, 0.72, 0.40, 0.86, 0.64, 0.09, 0.58, 0.20, 0.83, 0.07, 0.46, 0.66, 0.29, 0.78, 0.48][i], period: rand(7, 17), phase: rand(0, tau) }));\n      const dawnDust = Array.from({ length: 36 }, (_, i) => ({ x: 0.06 + (i + rand(0.15, 0.85)) / 36 * 0.88, lift: i % 4 === 0 ? rand(-0.022, 0.006) : rand(0.004, 0.078), radius: rand(0.8, 2.0), phase: rand(0, tau), speed: rand(0.10, 0.30), drift: rand(10, 26), sparkle: i % 6 === 0 }));\n      const chatOrbits = [[-0.03, 0.27, 0.08, 0.10, 0.26, 0.065, 0.58, 0.038], [-0.075, 0.66, 0.065, 0.39, 0.27, 0.34, 0.65, 0.31], [0.51, 0.81, 0.69, 0.59, 0.86, 0.70, 1.03, 0.85]];\n      const scope = [\n        [['// Cosmo Dual Runtime', 0], ['const light = orbit.tick();', 1], ['', 0], ['function illuminate(scene) {', 2], ['  scene.apply(light.normal);', 1], ['  return scene.render();', 2], ['}', 0]],\n        [['# Deep-field observer', 0], ['def sample(field, phase):', 2], ['    return field.trace(phase)', 1], ['', 0], ['> orbit initialized', 1]]\n      ];\n\n      function initGpu(canvas) {\n        const gl = canvas.getContext('webgl', { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'low-power' });\n        if (!gl) return null;\n        const shaders = [], programs = [];\n        let vertices = null, relief = null, skyTexture = null, codeTexture = null, buffer = null;\n        function dispose() {\n          shaders.forEach(s => gl.deleteShader(s));\n          programs.forEach(p => gl.deleteProgram(p));\n          if (vertices) gl.deleteBuffer(vertices);\n          if (relief) gl.deleteTexture(relief);\n          if (skyTexture) gl.deleteTexture(skyTexture);\n          if (codeTexture) gl.deleteTexture(codeTexture);\n          if (buffer) gl.deleteFramebuffer(buffer);\n        }\n        function compile(kind, source) {\n          const s = gl.createShader(kind); shaders.push(s);\n          gl.shaderSource(s, source); gl.compileShader(s);\n          if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(s));\n          return s;\n        }\n        try {\n          const vertex = compile(gl.VERTEX_SHADER, 'attribute vec2 a_point; void main() { gl_Position = vec4(a_point, 0.0, 1.0); }');\n          function program(source) {\n            const compiled = compile(gl.FRAGMENT_SHADER, source), p = gl.createProgram(); programs.push(p);\n            gl.attachShader(p, vertex); gl.attachShader(p, compiled); gl.bindAttribLocation(p, 0, 'a_point'); gl.linkProgram(p);\n            if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(p));\n            return p;\n          }\n          const terrain = program('#define RELIEF\\n' + SPACE_GLSL);\n          const sky = program('#define SKY\\n' + SPACE_GLSL);\n          const planets = program(SPACE_GLSL);\n          vertices = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, vertices);\n          gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);\n          gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);\n          const maxDim = Math.min(gl.getParameter(gl.MAX_TEXTURE_SIZE), ...gl.getParameter(gl.MAX_VIEWPORT_DIMS));\n          const rw = Math.min(512, maxDim), rh = rw / 2;\n          relief = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, relief);\n          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);\n          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);\n          gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, rw, rh, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);\n          buffer = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, buffer);\n          gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, relief, 0);\n          if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) throw Error('Relief FBO');\n          gl.viewport(0, 0, rw, rh); gl.useProgram(terrain);\n          gl.uniform2f(gl.getUniformLocation(terrain, 'u_size'), rw, rh);\n          gl.disable(gl.DITHER); gl.drawArrays(gl.TRIANGLES, 0, 3);\n          gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.generateMipmap(gl.TEXTURE_2D);\n\n          skyTexture = gl.createTexture(); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, skyTexture);\n          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);\n          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);\n          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);\n          codeTexture = gl.createTexture(); gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, codeTexture);\n          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);\n          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);\n          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);\n          gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);\n          gl.useProgram(planets);\n          gl.uniform1i(gl.getUniformLocation(planets, 'u_relief'), 0);\n          gl.uniform1i(gl.getUniformLocation(planets, 'u_sky'), 1);\n          gl.uniform1i(gl.getUniformLocation(planets, 'u_code'), 2);\n          gl.uniform2f(gl.getUniformLocation(planets, 'u_texel'), 1 / rw, 1 / rh);\n\n          function makePass(prog) {\n            const uSize = gl.getUniformLocation(prog, 'u_size'), uSide = gl.getUniformLocation(prog, 'u_sidebar'), uPage = gl.getUniformLocation(prog, 'u_page');\n            const uDawn = gl.getUniformLocation(prog, 'u_dawn'), uTime = gl.getUniformLocation(prog, 'u_time'), uPtr = gl.getUniformLocation(prog, 'u_pointer');\n            const uLight = gl.getUniformLocation(prog, 'u_galaxy_light'), uSplash = gl.getUniformLocation(prog, 'u_splash');\n            return (w, h) => {\n              gl.useProgram(prog); gl.viewport(0, 0, w, h); gl.uniform2f(uSize, w, h);\n              gl.uniform1f(uSide, sidebarWidth / Math.max(1, width)); gl.uniform1f(uPage, passage);\n              if (uDawn) gl.uniform1f(uDawn, isDawn ? 1 : 0);\n              gl.uniform1f(uTime, time); gl.uniform2f(uPtr, driftX, driftY); gl.uniform2f(uSplash, 0, 0);\n              if (uLight) gl.uniform1f(uLight, galaxyBrightness());\n              gl.drawArrays(gl.TRIANGLES, 0, 3);\n            };\n          }\n          const drawSky = makePass(sky), drawPlanets = makePass(planets);\n          let sw = 0, sh = 0, cw = 0, ch = 0;\n          return {\n            maxDimension: maxDim,\n            resizeSky(w, h) {\n              if (w === sw && h === sh) return true;\n              sw = w; sh = h; gl.activeTexture(gl.TEXTURE1);\n              gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);\n              gl.bindFramebuffer(gl.FRAMEBUFFER, buffer);\n              gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, skyTexture, 0);\n              const ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;\n              gl.bindFramebuffer(gl.FRAMEBUFFER, null);\n              return ok;\n            },\n            draw(refreshCode, refreshSky) {\n              if (refreshCode) {\n                gl.activeTexture(gl.TEXTURE2);\n                if (cw !== codeSurface.width || ch !== codeSurface.height) {\n                  cw = codeSurface.width; ch = codeSurface.height;\n                  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, codeSurface);\n                } else {\n                  gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, codeSurface);\n                }\n              }\n              if (refreshSky) { gl.bindFramebuffer(gl.FRAMEBUFFER, buffer); drawSky(sw, sh); gl.bindFramebuffer(gl.FRAMEBUFFER, null); }\n              drawPlanets(canvas.width, canvas.height);\n            },\n            dispose\n          };\n        } catch { dispose(); return null; }\n      }\n\n      drawing = initGpu(space);\n      if (!drawing) {\n        const fb = document.createElement('canvas');\n        space.replaceWith(fb);\n        space = fb;\n      }\n\n      function useFallback() {\n        drawing?.dispose(); drawing = null;\n        const fb = document.createElement('canvas');\n        space.replaceWith(fb);\n        space = fb;\n      }\n\n      function drawFallback() {\n        const c = space.getContext('2d');\n        if (!c) return;\n        const sw = space.width, sh = space.height;\n        if (isDawn) {\n          const bg = c.createLinearGradient(0, 0, sw, sh);\n          bg.addColorStop(0, '#cec6f7'); bg.addColorStop(0.5, '#eeeefe'); bg.addColorStop(1, '#c1dbfa');\n          c.fillStyle = bg; c.fillRect(0, 0, sw, sh);\n        } else {\n          c.fillStyle = color([13, 14, 21], [11, 16, 23], 1); c.fillRect(0, 0, sw, sh);\n        }\n        const sx = sidebarWidth / Math.max(1, width);\n        c.save();\n        c.translate((sx + mix(0.117, 0.083, passage)) * sw - driftX * sw * 0.025, (mix(0.138, 0.115, passage) - driftY * 0.025) * sh);\n        c.rotate(-0.51); c.scale(1, 0.42); c.globalAlpha = galaxyBrightness();\n        const core = c.createRadialGradient(0, 0, 0, 0, 0, sh * 0.25);\n        core.addColorStop(0, isDawn ? '#ffffff' : '#dfd6e6');\n        core.addColorStop(0.14, isDawn ? 'rgba(146,134,234,0.44)' : color([164, 137, 218], [151, 161, 213], 0.68));\n        core.addColorStop(1, 'transparent');\n        c.fillStyle = core; c.fillRect(-sh * 0.25, -sh * 0.25, sh * 0.5, sh * 0.5);\n        c.restore();\n        c.drawImage(codeSurface, 0, 0, sw, sh);\n      }\n\n      function readLayoutAnchors() {\n        const sb = document.querySelector('[data-testid=\"sidebar-split\"] > :first-child');\n        sidebarTarget = sb ? sb.getBoundingClientRect().width : 0;\n        const ib = document.querySelector('.surface-composer-card');\n        if (ib) {\n          const b = ib.getBoundingClientRect();\n          if (b.width > 0) mask = [b.left / Math.max(1, width), b.right / Math.max(1, width)];\n        }\n      }\n\n      function resize() {\n        const rect = layer.getBoundingClientRect();\n        width = Math.max(1, rect.width || window.innerWidth);\n        height = Math.max(1, rect.height || window.innerHeight);\n        readLayoutAnchors();\n        if (!last || lowMotion()) sidebarWidth = sidebarTarget;\n        const rich = mode === 'immersive' && !reducedQuality;\n        const budget = reducedQuality ? 720 : rich ? 1200 : 960;\n        const skyScale = Math.min(1, budget / Math.max(width, height), Math.sqrt(760000 / (width * height)));\n        if (drawing && !drawing.resizeSky(Math.max(1, Math.round(width * skyScale)), Math.max(1, Math.round(height * skyScale)))) {\n          useFallback();\n        }\n        const scale = drawing ? Math.min(window.devicePixelRatio || 1, reducedQuality ? 1 : rich ? 1.75 : 1.5, drawing.maxDimension / Math.max(width, height), Math.sqrt((reducedQuality ? 1500000 : rich ? 5400000 : 3800000) / (width * height))) : skyScale;\n        ratio = Math.min(window.devicePixelRatio || 1, reducedQuality ? 1 : 1.5, Math.sqrt(2600000 / (width * height)));\n        space.width = Math.max(1, Math.round(width * scale));\n        space.height = Math.max(1, Math.round(height * scale));\n        details.width = Math.max(1, Math.round(width * ratio));\n        details.height = Math.max(1, Math.round(height * ratio));\n        const codeRatio = Math.min(1, Math.sqrt((reducedQuality ? 380000 : 720000) / (width * height)));\n        codeSurface.width = Math.max(1, Math.round(width * codeRatio));\n        codeSurface.height = Math.max(1, Math.round(height * codeRatio));\n        rain.resize(width, height, ratio);\n        needsSize = false;\n      }\n\n      function decorOpacity(x, y) {\n        const fade = smooth(mask[0] - 0.04, mask[0] + 0.05, x) * (1 - smooth(mask[1] - 0.05, mask[1] + 0.035, x));\n        return (1 - fade * mix(0.62, 0.92, passage)) * (y > 0.78 ? 0.48 : 1);\n      }\n\n      function drawCodeRain(now) {\n        if (!code) return;\n        code.setTransform(codeSurface.width / width, 0, 0, codeSurface.height / height, 0, 0);\n        code.clearRect(0, 0, width, height);\n        if (!codeRainOn) return;\n        rain.draw(code, now, codeTime, (x, y) => decorOpacity(x / width, y / height), reducedQuality);\n        if (width > 850) {\n          const step = codeTime + 3, cycle = Math.floor(step / 24), fragment = scope[cycle % scope.length];\n          const len = fragment.reduce((s, e) => s + e[0].length + 4, 0), t = wrap(step, 24);\n          let left = Math.floor(len * Math.min(1, t / 8, (24 - t) / 4));\n          code.save();\n          code.font = (width > 1100 ? 10 : 8) + 'px SFMono-Regular, Menlo, Consolas, monospace';\n          code.translate(Math.max(width * 0.81, mask[1] * width + 15), height * 0.36);\n          code.rotate(-0.035 * (1 - passage));\n          for (const [text, type] of fragment) {\n            if (left < 0) break;\n            const alpha = mix(isDawn ? 0.28 : 0.18, isDawn ? 0.50 : 0.68, passage);\n            code.fillStyle = isDawn ? color([88, 98, 138], [[83, 93, 122], [74, 91, 184], [102, 82, 214]][type], alpha) : color([168, 152, 213], [[180, 191, 221], [149, 210, 223], [209, 182, 231]][type], alpha);\n            code.fillText(text.slice(0, left), 0, 0);\n            left -= text.length + 4;\n            code.translate(0, 14);\n          }\n          code.restore();\n        }\n      }\n\n      function drawDetails() {\n        if (!ctx) return;\n        ctx.setTransform(ratio, 0, 0, ratio, 0, 0);\n        ctx.clearRect(0, 0, width, height);\n        const rich = !reducedQuality && mode === 'immersive';\n        const sx = sidebarWidth / Math.max(1, width);\n        const count = Math.floor((reducedQuality ? 158 : rich ? dots.length : 277) * (width < 680 ? 0.65 : 1));\n        for (let i = 0; i < count; i++) {\n          const s = dots[i], x = s.x * width + Math.sin(time * 0.08 + s.phase) * 4 + driftX * 4, y = s.y * height + Math.sin(time * 0.049 + s.phase) * 6;\n          const terrain = mix(0.784, 0.731, passage) + Math.pow(s.x - 0.55, 2) * width / height * 0.53;\n          if (s.y > terrain - 0.006 && i % 4 !== 0) continue;\n          const vis = s.light * (0.60 + 0.32 * Math.sin(time * s.beat + s.phase)) * (s.x < sx ? 0.63 : 1) * (0.36 + 0.64 * decorOpacity(s.x, s.y));\n          ctx.fillStyle = isDawn ? `rgba(255,255,255,${clamp(vis * 1.45, 0, 1)})` : color([196, 181, 237], [183, 214, 240], vis);\n          ctx.beginPath(); ctx.arc(x, y, s.radius, 0, tau); ctx.fill();\n        }\n        const glintRgb = isDawn ? '255,255,255' : (passage > 0.5 ? '146,214,255' : '175,142,246');\n        for (const star of glints) {\n          const x = star.x * width, y = star.y * height, pulse = Math.pow(0.5 + 0.5 * Math.sin(time * tau / star.period + star.phase), 3);\n          const alpha = (0.13 + pulse * 0.73) * decorOpacity(star.x, star.y);\n          drawGlow(x, y, 7 + pulse * 8.5, glintRgb, isDawn ? alpha * 0.95 : alpha * 0.82);\n          ctx.fillStyle = isDawn ? `rgba(255,255,255,${clamp(alpha * 1.25, 0, 1)})` : color([211, 191, 255], [194, 230, 255], alpha);\n          ctx.beginPath(); ctx.arc(x, y, 0.65 + pulse * 0.8, 0, tau); ctx.fill();\n        }\n        ctx.save();\n        ctx.translate((sx + mix(0.117, 0.083, passage)) * width - (drawing ? 0.33 : 0) * driftX * height / 210, mix(0.138, 0.115, passage) * height - (drawing ? 0.33 : 0) * driftY * height / 170);\n        ctx.rotate(drawing ? mix(-0.51, -0.63, passage) : -0.51);\n        const galaxyLight = galaxyBrightness();\n        for (let i = 0; i < (rich ? dust.length : 76); i++) {\n          const star = dust[i], progress = wrap(time / star.period + star.delay, 1), radius = mix(star.outer, 0.14, progress);\n          const angle = star.arm + 2.58 * Math.log(radius + 0.085) - time * 0.010;\n          const x = Math.cos(angle) * radius * 0.153 * height, y = Math.sin(angle) * radius * 0.062 * height;\n          const shine = galaxyLight * star.alpha * smooth(0, 0.17, progress) * (1 - smooth(0.80, 1, progress)) * (0.82 + 0.18 * Math.sin(time * star.beat + star.phase));\n          ctx.fillStyle = isDawn ? `rgba(255,255,255,${clamp(shine * 1.05, 0, 1)})` : color([225, 201, 255], [194, 224, 255], shine);\n          ctx.beginPath(); ctx.arc(x, y, star.radius, 0, tau); ctx.fill();\n        }\n        ctx.restore();\n        for (let i = 0; i < (rich ? 5 : isDawn ? 4 : 3); i++) {\n          const vis = 1 - passage; if (vis <= 0.01) continue;\n          const cy = mix([0.72, 0.42, 1.12, 0.23, 0.61][i], [0.69, 0.50, 1.10, 0.26, 0.66][i], passage) * height;\n          const rx = [0.51, 0.43, 0.54, 0.45, 0.39][i] * width, ry = [0.30, 0.21, 0.37, 0.14, 0.18][i] * height, cx = [0.53, 0.44, 0.74, 0.61, 0.41][i] * width;\n          const tilt = mix([-0.045, -0.20, -0.04, -0.18, -0.09][i], [-0.38, -0.28, 0.13, -0.24, -0.07][i], passage);\n          const start = [3.36, 3.5, 3.43, 3.30, 3.55][i], end = [5.93, 5.27, 5.88, 5.89, 5.46][i];\n          ctx.save(); ctx.translate(cx, cy); ctx.rotate(tilt);\n          ctx.strokeStyle = isDawn ? (i % 2 === 0 ? `rgba(205,165,100,${vis * 0.32})` : `rgba(124,114,224,${vis * 0.24})`) : color([147, 123, 210], [140, 182, 216], vis * (i === 0 ? 0.44 : 0.28));\n          ctx.lineWidth = i === 0 ? 0.95 : 0.65; ctx.beginPath(); ctx.ellipse(0, 0, rx, ry, 0, start, end); ctx.stroke();\n          for (let j = 0; j < (i === 0 ? 3 : 2); j++) {\n            const t = wrap(0.13 + i * 0.17 + j * 0.27 + time / (107 + 19 * i + 13 * j), 1), angle = mix(start, end, t);\n            const x = Math.cos(angle) * rx, y = Math.sin(angle) * ry, glow = smooth(0, 0.10, t) * (1 - smooth(0.90, 1, t));\n            drawGlow(x, y, i === 0 ? 10 : 7, glintRgb, vis * glow * 0.85);\n            ctx.fillStyle = isDawn ? `rgba(255,255,255,${vis * glow})` : color([224, 210, 255], [211, 239, 255], vis * 0.96 * glow);\n            ctx.beginPath(); ctx.ellipse(x, y, i === 0 ? 2.3 : 1.35, 1.1, 0, 0, tau); ctx.fill();\n          }\n          ctx.restore();\n        }\n        if (passage > 0) {\n          const origin = sx * width, span = width - origin;\n          for (const [index, path] of chatOrbits.entries()) {\n            const pts = path.map((v, i) => i % 2 ? v * height : origin + v * span);\n            const grad = ctx.createLinearGradient(pts[0], pts[1], pts[6], pts[7]);\n            grad.addColorStop(0, 'transparent');\n            grad.addColorStop(0.2, isDawn ? (index === 1 ? `rgba(205,165,100,${0.34 * passage})` : `rgba(124,114,224,${0.26 * passage})`) : color([173, 155, 222], [159, 206, 233], 0.37 * passage));\n            grad.addColorStop(1, 'transparent');\n            ctx.strokeStyle = grad; ctx.lineWidth = 0.75; ctx.setLineDash([0.8, 2]);\n            ctx.beginPath(); ctx.moveTo(pts[0], pts[1]); ctx.bezierCurveTo(...pts.slice(2)); ctx.stroke(); ctx.setLineDash([]);\n          }\n        }\n        if (isDawn) {\n          const baseHorizon = mix(0.784, 0.731, passage);\n          for (let i = 0; i < (reducedQuality ? 18 : dawnDust.length); i++) {\n            const mote = dawnDust[i], rise = wrap(time * mote.speed * 0.16 + mote.phase / tau, 1), fade = smooth(0, 0.20, rise) * (1 - smooth(0.74, 1, rise));\n            const px = mote.x * width + Math.sin(time * mote.speed + mote.phase) * mote.drift;\n            const py = (baseHorizon + Math.pow(px / width - 0.55, 2) * width / height * 0.53 - mote.lift * (0.35 + rise * 0.95)) * height;\n            const alpha = fade * (0.48 + 0.38 * Math.sin(time * 1.15 + mote.phase));\n            drawGlow(px, py, mote.sparkle ? 7.5 : 5.5, '255,255,255', alpha * 0.92);\n            ctx.fillStyle = `rgba(255,255,255,${clamp(alpha * 1.35, 0, 1)})`; ctx.beginPath(); ctx.arc(px, py, mote.radius, 0, tau); ctx.fill();\n          }\n        }\n        const meteorPhase = wrap(time + 17, rich ? 28 : 55);\n        if (meteorPhase < 1.4) {\n          const x = width * 0.80 - meteorPhase * 92, y = height * 0.30 + meteorPhase * 49;\n          const g = ctx.createLinearGradient(x, y, x + 66, y - 35), peak = Math.sin(meteorPhase / 1.4 * Math.PI) * 0.42;\n          g.addColorStop(0, isDawn ? `rgba(255,255,255,${clamp(peak * 1.7, 0, 1)})` : color([218, 203, 248], [189, 232, 250], peak));\n          g.addColorStop(1, 'transparent'); ctx.strokeStyle = g; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 66, y - 35); ctx.stroke();\n        }\n      }\n\n      function clearComposerGlow() {\n        if (!activeGlowCard) return;\n        activeGlowCard.removeAttribute('data-ag-cosmos-glow');\n        activeGlowCard.style.removeProperty('--ag-cosmos-glow-x');\n        activeGlowCard.style.removeProperty('--ag-cosmos-glow-y');\n        activeGlowCard.style.removeProperty('--ag-cosmos-glow-strength');\n        activeGlowCard = null;\n      }\n\n      function shouldDraw() {\n        return !stopped && !document.hidden && html.getAttribute('data-ag-cosmos-active') === '1';\n      }\n\n      function queue() {\n        if (rafId || waitTimer || !shouldDraw()) return;\n        const now = performance.now();\n        const focused = typeof document.hasFocus === 'function' ? document.hasFocus() : true;\n        const isChat = Boolean(document.querySelector('[data-testid=\"conversation-view\"]'));\n        const goal = Number(isChat);\n        const motion = !lowMotion() && (mode === 'immersive' || now < awakeUntil || passage !== goal || sidebarWidth !== sidebarTarget);\n        if (!dirty && !motion) { last = 0; slowFrames = 0; return; }\n        if (!reducedQuality && focused) {\n          rafId = requestAnimationFrame(drawFrame);\n        } else {\n          const gap = last ? Math.max(0, 1000 / 30 - (now - last) - 4) : 0;\n          const req = () => { waitTimer = 0; if (shouldDraw()) rafId = requestAnimationFrame(drawFrame); };\n          if (gap > 6) waitTimer = setTimeout(req, gap);\n          else req();\n        }\n      }\n\n      function drawFrame(now) {\n        rafId = 0;\n        if (!shouldDraw()) return;\n        const interval = last ? Math.max(0, (now - last) / 1000) : 0;\n        const elapsed = Math.min(interval, 0.12);\n        const focused = typeof document.hasFocus === 'function' ? document.hasFocus() : true;\n        if (!lowMotion() && !reducedQuality && focused && !needsSize && interval < 0.18) {\n          slowFrames = interval > 0.028 ? slowFrames + 1 : Math.max(0, slowFrames - 1);\n          if (slowFrames >= 16) { reducedQuality = true; needsSize = true; }\n        }\n        const refreshAll = needsSize || dirty;\n        if (needsSize) resize();\n        last = now;\n        const isChat = Boolean(document.querySelector('[data-testid=\"conversation-view\"]'));\n        const goal = Number(isChat);\n        if (lowMotion() || !focused) {\n          passage = goal; sidebarWidth = sidebarTarget; driftX = driftY = 0;\n        } else {\n          time += elapsed;\n          codeTime += elapsed * mix(1, 0.67, passage);\n          passage += clamp(goal - passage, -elapsed / 1.2, elapsed / 1.2);\n          const delta = Math.min(elapsed * 3.4, 1);\n          sidebarWidth += (sidebarTarget - sidebarWidth) * delta;\n          if (Math.abs(sidebarTarget - sidebarWidth) < 0.5) sidebarWidth = sidebarTarget;\n          driftX += (0.12 * Math.sin(time * 0.11) + (mode === 'immersive' ? pointerX : 0) - driftX) * delta;\n          driftY += (0.07 * Math.sin(time * 0.081 + 0.6) + (mode === 'immersive' ? pointerY : 0) - driftY) * delta;\n        }\n        const refreshCode = refreshAll || now - codeAt >= 45;\n        const refreshSky = refreshAll || passage !== goal || now - skyAt >= 50;\n        const refreshWebgl = refreshAll || refreshSky;\n        if (refreshCode) { drawCodeRain(now); codeAt = now; }\n        if (refreshSky) skyAt = now;\n        if (refreshWebgl) {\n          webglAt = now;\n          if (drawing) drawing.draw(refreshCode, refreshSky);\n          else drawFallback();\n        }\n        drawDetails();\n        dirty = false;\n        queue();\n      }\n\n      const wake = () => { awakeUntil = performance.now() + 1200; dirty = true; queue(); };\n\n      window.addEventListener('resize', () => { needsSize = true; wake(); }, { signal: ac.signal });\n      document.addEventListener('visibilitychange', () => { if (!document.hidden) { last = 0; wake(); } }, { signal: ac.signal });\n      window.addEventListener('focus', () => { last = 0; wake(); }, { signal: ac.signal });\n      window.addEventListener('pointermove', (ev) => {\n        pointerX = (ev.clientX / Math.max(1, width) - 0.5) * 18;\n        pointerY = (ev.clientY / Math.max(1, height) - 0.5) * 14;\n        if (codeRainOn && !lowMotion()) rain.move(ev.clientX, ev.clientY, performance.now());\n        const card = document.querySelector('.surface-composer-card');\n        if (card) {\n          if (activeGlowCard && activeGlowCard !== card) clearComposerGlow();\n          const b = card.getBoundingClientRect();\n          if (b.width > 0 && b.height > 0) {\n            const x = ev.clientX - b.left, y = ev.clientY - b.top;\n            const gx = clamp(x, 0, b.width), gy = clamp(y, 0, b.height);\n            const dist = (x === gx && y === gy) ? Math.min(x, b.width - x, y, b.height - y) : Math.hypot(x - gx, y - gy);\n            const str = 1 - smooth(0, 75, dist);\n            if (str > 0) {\n              activeGlowCard = card;\n              card.setAttribute('data-ag-cosmos-glow', '1');\n              card.style.setProperty('--ag-cosmos-glow-x', (100 * gx / b.width) + '%');\n              card.style.setProperty('--ag-cosmos-glow-y', (100 * gy / b.height) + '%');\n              card.style.setProperty('--ag-cosmos-glow-strength', String(str));\n            } else {\n              clearComposerGlow();\n            }\n          }\n        }\n        wake();\n      }, { passive: true, signal: ac.signal });\n      window.addEventListener('pointerleave', () => { rain.leave(); clearComposerGlow(); }, { signal: ac.signal });\n\n      const onPrefs = () => {\n        prefs = getPrefs();\n        mode = prefs.cosmosMotion === 'static' || prefs.cosmosMotion === 'immersive' ? prefs.cosmosMotion : 'balanced';\n        codeRainOn = prefs.cosmosCodeRain !== false;\n        isDawn = getTheme() === 'light';\n        rain.setTheme(isDawn);\n        codeAt = -Infinity; skyAt = -Infinity; dirty = true; needsSize = true;\n        wake();\n      };\n      document.addEventListener('__ag_v10_addon_prefs_sync', onPrefs, { signal: ac.signal });\n\n      const domMo = new MutationObserver(() => {\n        const nextDawn = getTheme() === 'light';\n        if (nextDawn !== isDawn) {\n          isDawn = nextDawn;\n          rain.setTheme(isDawn);\n          skyAt = -Infinity; codeAt = -Infinity;\n        }\n        readLayoutAnchors();\n        wake();\n      });\n      domMo.observe(html, { attributes: true, attributeFilter: ['data-ag-theme-mode', 'data-ag-preset', 'data-ag-dark-preset'] });\n      if (document.body) domMo.observe(document.body, { childList: true, subtree: false });\n\n      wake();\n\n      destroyScene = () => {\n        stopped = true;\n        ac.abort();\n        domMo.disconnect();\n        if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }\n        if (waitTimer) { clearTimeout(waitTimer); waitTimer = 0; }\n        clearComposerGlow();\n        drawing?.dispose();\n        drawing = null;\n        layer.remove();\n        html.removeAttribute('data-ag-cosmos-active');\n        destroyScene = null;\n      };\n    }\n\n    function syncCosmosSceneMount() {\n      if (isCosmosThemeActive()) {\n        if (!destroyScene && document.body) mountScene();\n      } else if (destroyScene) {\n        destroyScene();\n      }\n    }\n\n    const rootMo = new MutationObserver(syncCosmosSceneMount);\n    rootMo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-ag-theme-mode', 'data-ag-preset', 'data-ag-dark-preset'] });\n    if (document.body) syncCosmosSceneMount();\n    else document.addEventListener('DOMContentLoaded', syncCosmosSceneMount, { once: true });\n\n    cleanups.push(() => {\n      rootMo.disconnect();\n      if (destroyScene) destroyScene();\n    });\n  })();\n\n  window.__ag_native_mw_cleanup = () => {\n    while (cleanups.length) {\n      const fn = cleanups.pop();\n      try { fn(); } catch (_) {}\n    }\n  };\n})();\n";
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
