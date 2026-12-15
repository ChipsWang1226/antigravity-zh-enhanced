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