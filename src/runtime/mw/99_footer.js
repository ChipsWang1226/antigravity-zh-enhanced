
  window.__ag_native_mw_cleanup = () => {
    while (cleanups.length) {
      const fn = cleanups.pop();
      try { fn(); } catch (_) {}
    }
  };
})();
