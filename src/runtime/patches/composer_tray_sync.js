  let composerTraySyncRafId = 0;
  let composerTraySyncTimerId = 0;

  function syncComposerTrayState() {
    try {
      if (typeof window !== 'undefined' && window.__ag_runtime_disabled_hot) return;
      if (typeof document === 'undefined' || document.hidden || typeof document.querySelectorAll !== 'function') return;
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
            const inlineStyle = c.style;
            if (inlineStyle && (inlineStyle.display === 'none' || inlineStyle.visibility === 'hidden' || inlineStyle.position === 'absolute' || inlineStyle.position === 'fixed')) continue;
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
      if (typeof window !== 'undefined' && window.__ag_runtime_disabled_hot) return;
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
    if (typeof window !== 'undefined' && window.__ag_runtime_disabled_hot) return;