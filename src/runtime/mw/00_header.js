
(function () {
  if (typeof window === 'undefined' || typeof document === 'undefined' || window.top !== window) return;
  const cleanups = [];
  const STYLE_ID = 'ag-native-enhancements-css';
  const DRAWER_ID = 'ag-omni-drawer';
  const MODAL_ID = 'ag-mascot-customizer-modal';

  const CSS = `
.ag-native-diff-box{margin:6px 0 8px;border-radius:10px;border:1px solid var(--border,rgba(148,163,184,.22));background:var(--card,rgba(22,24,30,.92));color:var(--foreground,#e6edf3);overflow:hidden;font-family:var(--font-sans,-apple-system,BlinkMacSystemFont,"PingFang SC",sans-serif);box-shadow:0 4px 16px rgba(0,0,0,.16);}
.ag-native-diff-hd{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:6px 10px;border-bottom:1px solid var(--border,rgba(148,163,184,.16));background:color-mix(in srgb,var(--foreground,#fff) 4%,transparent);font-size:12px;}
.ag-native-diff-title{display:flex;align-items:center;gap:8px;min-width:0;font-weight:500;}
.ag-native-diff-fname{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}
.ag-native-diff-stat{font:500 11px/1 ui-monospace,SFMono-Regular,Menlo,monospace;display:inline-flex;gap:5px;flex-shrink:0;}
.ag-native-diff-stat .add{color:#3fb950;}.ag-native-diff-stat .del{color:#f85149;}
.ag-native-diff-tools{display:flex;align-items:center;gap:4px;flex-shrink:0;}
.ag-native-diff-btn{height:22px;padding:0 7px;border-radius:5px;border:1px solid var(--border,rgba(148,163,184,.22));background:transparent;color:var(--muted-foreground,#8b949e);font-size:11px;cursor:pointer;}
.ag-native-diff-btn:hover{background:color-mix(in srgb,var(--foreground,#fff) 8%,transparent);color:var(--foreground,#fff);}
.ag-native-diff-body{max-height:360px;overflow:auto;font:12px/1.55 ui-monospace,SFMono-Regular,Menlo,Monaco,monospace;padding:4px 0;}
.ag-native-diff-row{display:flex;padding:0 10px 0 0;white-space:pre;}
.ag-native-diff-row.add{background:rgba(46,160,67,.16);}.ag-native-diff-row.del{background:rgba(248,81,73,.16);}.ag-native-diff-row.hunk{background:rgba(56,139,253,.12);color:var(--muted-foreground,#8b949e);}
.ag-native-diff-ln{width:38px;padding-right:6px;text-align:right;color:var(--muted-foreground,#8b949e);opacity:.65;user-select:none;flex-shrink:0;}
.ag-native-diff-sig{width:14px;text-align:center;user-select:none;flex-shrink:0;opacity:.85;}
.ag-native-diff-row.add .ag-native-diff-sig{color:#3fb950;}.ag-native-diff-row.del .ag-native-diff-sig{color:#f85149;}
.ag-native-diff-txt{flex:1;min-width:0;}
.ag-native-diff-msg{padding:12px;font-size:12px;color:var(--muted-foreground,#8b949e);text-align:center;}
html:not([data-ag-theme-mode="dark"]) body:not(.dark):not(.theme-dark) .ag-native-diff-row.add{background:rgba(46,160,67,.12);}
html:not([data-ag-theme-mode="dark"]) body:not(.dark):not(.theme-dark) .ag-native-diff-row.del{background:rgba(248,81,73,.11);}
html:not([data-ag-theme-mode="dark"]) body:not(.dark):not(.theme-dark) .ag-native-diff-stat .add,html:not([data-ag-theme-mode="dark"]) body:not(.dark):not(.theme-dark) .ag-native-diff-row.add .ag-native-diff-sig{color:#1a7f37;}
html:not([data-ag-theme-mode="dark"]) body:not(.dark):not(.theme-dark) .ag-native-diff-stat .del,html:not([data-ag-theme-mode="dark"]) body:not(.dark):not(.theme-dark) .ag-native-diff-row.del .ag-native-diff-sig{color:#cf222e;}
[data-testid="diff-line-count"]{cursor:pointer;}
.ag-omni-drawer{position:fixed;top:38px;right:0;bottom:0;width:min(48vw,680px);min-width:340px;z-index:2147483630;display:flex;flex-direction:column;background:var(--background,#121316);color:var(--foreground,#e6edf3);border-left:1px solid var(--border,rgba(148,163,184,.22));box-shadow:-12px 0 36px rgba(0,0,0,.32);}
.ag-omni-drawer-hd{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:7px 10px;background:var(--card,#191b20);border-bottom:1px solid var(--border,rgba(148,163,184,.18));font-size:12px;}
.ag-omni-drawer-title{font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0;}
.ag-omni-drawer-frame{flex:1;width:100%;border:0;display:block;background:var(--background,#121316);}
.ag-mascot-modal-backdrop{position:fixed;inset:0;z-index:2147483646;display:flex;align-items:center;justify-content:center;background:rgba(0,0,0,.46);backdrop-filter:blur(4px);}
.ag-mascot-modal{width:388px;max-width:calc(100vw - 24px);border-radius:14px;padding:16px;background:var(--popover,var(--card,#1b1d23));color:var(--foreground,#f2f2f5);border:1px solid var(--border,rgba(255,255,255,.14));box-shadow:0 20px 50px rgba(0,0,0,.5);font-family:var(--font-sans,-apple-system,BlinkMacSystemFont,"PingFang SC",sans-serif);}
.ag-mascot-modal-hd{display:flex;align-items:center;justify-content:space-between;margin-bottom:10px;}
.ag-mascot-modal-title{font-size:14px;font-weight:600;}
.ag-mascot-modal-close{border:0;background:transparent;color:var(--muted-foreground,#94a3b8);cursor:pointer;font-size:16px;padding:2px 6px;border-radius:6px;}
.ag-mascot-modal-close:hover{background:color-mix(in srgb,var(--foreground,#fff) 10%,transparent);color:var(--foreground,#fff);}
.ag-mascot-presets{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:12px;}
.ag-mascot-chip{height:26px;padding:0 10px;border-radius:999px;border:1px solid var(--border,rgba(148,163,184,.28));background:transparent;color:inherit;font-size:11.5px;font-weight:500;cursor:pointer;}
.ag-mascot-chip:hover{background:color-mix(in srgb,var(--foreground,#fff) 8%,transparent);}
.ag-mascot-chip[data-active="true"]{background:var(--primary,#2563eb);border-color:transparent;color:#fff;}
.ag-mascot-list{display:flex;flex-direction:column;gap:6px;margin-bottom:12px;}
.ag-mascot-item{display:flex;align-items:center;justify-content:space-between;padding:8px 10px;border-radius:10px;border:1px solid var(--border,rgba(148,163,184,.18));background:color-mix(in srgb,var(--foreground,#fff) 3%,transparent);cursor:pointer;}
.ag-mascot-item:hover{background:color-mix(in srgb,var(--foreground,#fff) 7%,transparent);}
.ag-mascot-item-left{display:flex;align-items:center;gap:9px;}
.ag-mascot-item-icon{font-size:16px;line-height:1;}
.ag-mascot-item-name{font-size:12.5px;font-weight:500;}
.ag-mascot-item-sub{font-size:11px;color:var(--muted-foreground,#94a3b8);}
.ag-mascot-footer{display:flex;align-items:center;justify-content:space-between;font-size:11.5px;color:var(--muted-foreground,#94a3b8);}
#ag-ambient-bg-canvas{position:fixed;left:0;top:0;width:0;height:0;pointer-events:none;z-index:12;display:none;}
[data-ag-ambient-anchor="1"]{position:relative !important;overflow:visible !important;}
.surface-composer-card[data-ag-ambient-anchor="1"]{isolation:isolate;}
#ag-ambient-top-edge{position:absolute;top:-7px;left:10px;right:10px;height:14px;pointer-events:none;z-index:19;overflow:visible;contain:layout style;}
#ag-ambient-top-edge[data-mode="snow"]{inset:0;top:0;left:0;right:0;height:auto;z-index:2;contain:layout;}
#ag-ambient-snow-drift-canvas{position:absolute;left:-16px;top:-101px;display:block;pointer-events:none;}
#ag-ambient-footprints-canvas{position:absolute;top:-16px;left:0;width:100%;height:26px;pointer-events:none;z-index:20;image-rendering:pixelated;}
#ag-ambient-corners{position:absolute;inset:0;border-radius:inherit;overflow:hidden;pointer-events:none;z-index:2;contain:layout style;}
#ag-ambient-corners[data-mode="snow"]{z-index:-1;}
#ag-ambient-frost-canvas{position:absolute;left:0;top:0;display:block;pointer-events:none;}
.ag-ambient-corner-l{position:absolute;left:0;bottom:0;width:124px;height:82px;pointer-events:none;}
.ag-ambient-corner-r{position:absolute;right:0;bottom:0;width:132px;height:82px;pointer-events:none;}
html[data-ag-ambient-active] [data-testid="holiday-snow-overlay"],html[data-ag-ambient-active] [data-testid="holiday-frost-overlay"],html[data-ag-ambient-active] [data-testid="holiday-frost-dismiss-button"]{display:none !important;}
@keyframes agAmbientAurora{0%,100%{opacity:.42}50%{opacity:.88}}
.ag-ambient-aurora{width:100%;height:3px;margin-top:6px;border-radius:999px;animation:agAmbientAurora 3.6s ease-in-out infinite;}
.ag-update-modal{width:468px;max-width:calc(100vw - 24px);}
.ag-update-ver-row{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:10px;padding:8px 10px;border-radius:10px;border:1px solid var(--border,rgba(148,163,184,.18));background:color-mix(in srgb,var(--foreground,#fff) 3%,transparent);font-size:12px;}
.ag-update-pill{display:inline-flex;align-items:center;gap:5px;padding:2px 8px;border-radius:999px;font-size:11.5px;font-weight:600;background:var(--ag-upd-bg,color-mix(in srgb,var(--primary,#2563eb) 16%,transparent));border:1px solid var(--ag-upd-border,transparent);color:var(--ag-upd-fg,var(--foreground,#f8fafc));}
.ag-update-notes{max-height:210px;overflow:auto;padding:10px 12px;margin-bottom:12px;border-radius:10px;border:1px solid var(--border,rgba(148,163,184,.18));background:color-mix(in srgb,var(--background,#0f1115) 65%,transparent);font-size:12px;line-height:1.55;white-space:pre-wrap;word-break:break-word;color:var(--foreground,#e2e8f0);}
.ag-update-prog-wrap{margin-bottom:12px;}
.ag-update-prog-bar{height:6px;border-radius:999px;overflow:hidden;background:color-mix(in srgb,var(--foreground,#fff) 10%,transparent);margin-bottom:6px;}
.ag-update-prog-fill{height:100%;width:0%;border-radius:999px;background:var(--ag-upd-accent,var(--primary,#2563eb));transition:width .24s ease;}
.ag-update-prog-text{font-size:11.5px;color:var(--muted-foreground,#94a3b8);}
.ag-update-err{margin-bottom:10px;padding:8px 10px;border-radius:8px;border:1px solid rgba(248,81,73,.38);background:rgba(248,81,73,.12);color:#fca5a5;font-size:11.5px;}
html:not([data-ag-theme-mode="dark"]) body:not(.dark):not(.theme-dark) .ag-update-err{color:#b91c1c;}
.ag-update-actions{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;}
.ag-update-actions-group{display:flex;align-items:center;gap:6px;flex-wrap:wrap;}
.ag-update-btn{height:30px;padding:0 12px;border-radius:8px;border:1px solid var(--border,rgba(148,163,184,.28));background:transparent;color:inherit;font-size:12px;font-weight:500;cursor:pointer;}
.ag-update-btn:hover:not(:disabled){background:color-mix(in srgb,var(--foreground,#fff) 8%,transparent);}
.ag-update-btn:disabled{opacity:.5;cursor:not-allowed;}
.ag-update-btn-primary{background:var(--ag-upd-accent,var(--primary,#2563eb));border-color:transparent;color:var(--ag-upd-btn-fg,#fff);}
.ag-update-btn-primary:hover:not(:disabled){filter:brightness(1.08);background:var(--ag-upd-accent,var(--primary,#2563eb));}
@keyframes agUpdPulse{0%,100%{transform:scale(1);opacity:1}50%{transform:scale(1.22);opacity:.72}}
.ag-sidebar-update-badge{margin-left:auto;display:inline-flex;align-items:center;gap:4px;padding:1px 6px;border-radius:999px;font-size:10.5px;font-weight:600;line-height:1.35;color:var(--ag-upd-fg,#1d4ed8);background:var(--ag-upd-bg,rgba(37,99,235,.12));border:1px solid var(--ag-upd-border,rgba(37,99,235,.3));flex-shrink:0;pointer-events:none;}
.ag-sidebar-update-badge[data-compact="1"]{padding:3px;border-radius:999px;}
.ag-sidebar-update-badge[data-compact="1"] .ag-upd-badge-txt{display:none;}
.ag-upd-dot{width:6px;height:6px;border-radius:999px;background:var(--ag-upd-accent,#2563eb);flex-shrink:0;animation:agUpdPulse 2.2s ease-in-out infinite;}
.ag-nav-upd-dot{margin-left:auto;display:inline-block;pointer-events:none;}
html[data-ag-ctx-ring-enhance="1"] [data-ag-ctx-enhanced-popup="1"] [data-testid="model-quota-panel"],
html[data-ag-ctx-ring-enhance="1"] [data-ag-ctx-enhanced-popup="1"] [data-testid="model-quota-plan-footer"],
html[data-ag-ctx-ring-enhance="1"] [data-ag-ctx-enhanced-popup="1"] [data-ag-ctx-hidden-usage="1"]{display:none !important;}
html[data-ag-ctx-ring-enhance="1"] [data-ag-ctx-enhanced-surface="1"]{min-width:min(370px,92vw) !important;max-width:min(440px,94vw) !important;max-height:min(80vh,680px) !important;overflow-y:auto !important;overscroll-behavior:contain;}
html:not([data-ag-ctx-ring-enhance="1"]) #ag-ctx-ring-converged-box{display:none !important;}
#ag-ctx-ring-converged-box{margin-top:12px;padding-top:12px;border-top:1px solid var(--border,rgba(148,163,184,.2));font-family:var(--font-sans,-apple-system,BlinkMacSystemFont,"PingFang SC",sans-serif);}
#ag-ctx-ring-converged-box *{box-sizing:border-box;}
#ag-ctx-ring-metrics{font-family:var(--font-sans,-apple-system,BlinkMacSystemFont,"PingFang SC",sans-serif);font-variant-numeric:tabular-nums;font-size:12px;line-height:1.6;}
#ag-ctx-ring-metrics .ag-tt-empty{font-family:var(--font-sans,-apple-system,BlinkMacSystemFont,"PingFang SC",sans-serif);font-size:12px;color:var(--muted-foreground,#8b949e);padding:2px 0;}
#ag-ctx-ring-bd-sec{margin-top:12px;padding-top:10px;border-top:1px solid var(--border,rgba(148,163,184,.2));}
#ag-ctx-ring-bd-toggle{width:100%;display:flex;align-items:center;justify-content:space-between;gap:8px;padding:3px 2px;border-radius:6px;border:1px solid transparent;background:transparent;color:var(--foreground,inherit);font-size:12.5px;font-weight:500;cursor:pointer;text-align:left;transition:opacity 120ms ease,background-color 120ms ease;}
#ag-ctx-ring-bd-toggle:hover{background:color-mix(in srgb,var(--foreground,#888) 5%,transparent);}
#ag-ctx-ring-bd-meta{font-size:11.5px;font-weight:400;color:var(--muted-foreground,#8b949e);font-variant-numeric:tabular-nums;margin-left:auto;}
#ag-ctx-ring-bd-body{margin-top:8px;display:flex;flex-direction:column;gap:8px;max-height:260px;overflow-y:auto;overscroll-behavior:contain;padding-right:2px;}
#ag-ctx-ring-bd-body[hidden]{display:none !important;}
.ag-cr-card{padding:8px 10px;border-radius:8px;border:1px solid var(--border,rgba(148,163,184,.18));background:color-mix(in srgb,var(--foreground,#888) 3%,transparent);}
.ag-cr-card-hd{display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:12px;font-weight:500;margin-bottom:4px;}
.ag-cr-row{display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:11.5px;line-height:1.5;padding:1.5px 0;}
.ag-cr-mono{font-variant-numeric:tabular-nums;}
.ag-cr-trunc{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}
.ag-cr-muted{font-size:11.5px;color:var(--muted-foreground,#8b949e);}
`;

  let styleEl = document.getElementById(STYLE_ID);
  if (!styleEl) {
    styleEl = document.createElement('style');
    styleEl.id = STYLE_ID;
    (document.head || document.documentElement).appendChild(styleEl);
  }
  styleEl.textContent = CSS;
  cleanups.push(() => { try { document.getElementById(STYLE_ID)?.remove?.(); } catch (_) {} });

  const isEn = () => document.documentElement.getAttribute('data-ag-lang') === 'en';
  const getTheme = () => document.documentElement.getAttribute('data-ag-theme-mode') === 'light' ? 'light' : 'dark';
  const getPrefs = () => (typeof window.__ag_v10_get_addon_prefs === 'function' ? window.__ag_v10_get_addon_prefs() : { mascot: 'crab', nekoAssistant: true, contextObserver: true, contextRingEnhance: true, effortSlider: true, inlineDiff: true, omniViewer: true, splashEnabled: true, splashSound: true, cosmosMotion: 'balanced', cosmosCodeRain: true });
  const setPrefs = (p) => { if (typeof window.__ag_v10_set_addon_prefs === 'function') window.__ag_v10_set_addon_prefs(p); };

  const agIsVisibleEl = (el) => {
    if (!el || typeof el.getBoundingClientRect !== 'function') return false;
    try {
      const r = el.getBoundingClientRect();
      return r.width > 0 && r.height > 0;
    } catch (_) {
      return false;
    }
  };
  const agDetectActiveConvId = (includeComposerFallback = true) => {
    try {
      const lp = (window.location && window.location.pathname) || '';
      const lh = (window.location && window.location.hash) || '';
      const um = (`${lp} ${lh}`).match(/\/c\/([0-9a-f-]{8,})/i);
      const urlId = um ? um[1].toLowerCase() : '';
      const views = Array.from(document.querySelectorAll('[data-testid="conversation-view"]')).filter(agIsVisibleEl);
      const av = views.length > 0
        ? ((urlId && views.find((v) => String(v.getAttribute('data-cascade-id') || '').trim().toLowerCase() === urlId)) || views[views.length - 1])
        : null;
      if (av) {
        const attr = String(av.getAttribute('data-cascade-id') || '').trim();
        if (/^[0-9a-f-]{8,}$/i.test(attr)) return attr.toLowerCase();
      }
      if (includeComposerFallback) {
        const ibs = Array.from(document.querySelectorAll('[data-testid="agent-input-box"], [id="antigravity.agentSidePanelInputBox"], .surface-composer'));
        const ib = ibs.find(agIsVisibleEl) || ibs[0] || null;
        const anc = ib && ib.closest ? ib.closest('[data-cascade-id]') : null;
        if (anc && agIsVisibleEl(anc)) {
          const a = String(anc.getAttribute('data-cascade-id') || '').trim();
          if (/^[0-9a-f-]{8,}$/i.test(a)) return a.toLowerCase();
        }
      }
      return urlId;
    } catch (_) {
      return '';
    }
  };


