((ctx) => {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  if (window.top !== window) return;
  if (window.location && String(window.location.protocol || '').startsWith('plugin:')) return;
  if (ctx?.config?.enabled === false) return;

  const STYLE_ID = 'ag-prism-mascot-stage-css';
  const MODES = ['crab', 'quad', 'quad-minis', 'minis', 'off'];
  const MODE_LABELS = {
    crab: '双宠 (小猫 + Clawd)',
    quad: '四宠全员',
    'quad-minis': '四宠 + 迷你蟹群',
    minis: '双宠 + 迷你蟹群',
    off: '已隐藏桌面宠物',
  };
  const STAGE_CSS = `
html[data-ag-cs-has-crab="1"] [data-testid="conversation-view"] [data-testid="autoscroll-viewport"]>div.mx-auto.w-full{padding-bottom:76px !important;}
[data-ag-cs-crab-anchor="composer"]{position:relative !important;overflow:visible !important;}
[data-ag-cs-crab-anchor="queued"]{position:relative !important;overflow:visible !important;}
[data-ag-cs-crab-host-wrap="1"]{overflow:visible !important;}
.ag-cs-crab{position:absolute;right:6px;bottom:100%;z-index:8;width:104px;height:72px;pointer-events:none;user-select:none;transition:opacity .15s ease;}
.ag-cs-crab.ag-cs-dual-stage,.ag-cs-dual-stage{position:absolute;inset-inline:0;width:auto;bottom:calc(100% - 9px);height:84px;z-index:22;visibility:visible;pointer-events:none;user-select:none;overflow:visible;}
[data-ag-cs-crab-anchor="queued"] > .ag-cs-dual-stage,
[data-ag-cs-crab-anchor="composer-outer"] > .ag-cs-dual-stage{bottom:calc(100% - 6px);}
[data-ag-cs-crab-anchor="composer-outer"]{position:relative !important;overflow:visible !important;}
.ag-cs-crab[data-ag-mascot-pass="1"],.ag-cs-crab[data-ag-mascot-pass="1"] :is(.ag-v2-mascot-actor,.ag-v2-mini-pile,.ag-v2-mini-crab-canvas,canvas){pointer-events:none !important;cursor:default !important;}
.ag-cs-crab[data-ag-mascot-pass="1"]{opacity:.9 !important;}
.ag-cs-dual-stage .ag-v2-mascot-actor{position:absolute;inset:auto auto 0 0;width:96px;height:84px;pointer-events:auto;cursor:grab;touch-action:none;transition:transform .22s cubic-bezier(.22,1,.36,1);outline:0;}
.ag-cs-dual-stage .ag-v2-mascot-actor:focus,.ag-cs-dual-stage .ag-v2-mascot-actor:focus-visible{outline:none !important;box-shadow:none !important;}
.ag-cs-dual-stage .ag-v2-mascot-actor::after{content:"";position:absolute;left:50%;bottom:5px;width:44px;height:8px;transform:translateX(-50%);border-radius:999px;background:radial-gradient(50% 50% at 50% 50%,#0000006B,#00000029 58%,#0000);pointer-events:none;z-index:0;}
html:not([data-ag-theme-mode="dark"]) .ag-cs-dual-stage .ag-v2-mascot-actor::after{background:radial-gradient(50% 50% at 50% 50%,#0F172A33,#0F172A12 58%,#0000);}
.ag-cs-dual-stage .ag-v2-mascot-actor:active,.ag-cs-dual-stage .ag-v2-mascot-actor[data-direct="1"]{transition:none !important;will-change:transform;}
.ag-cs-dual-stage .ag-v2-mascot-actor:active,.ag-cs-dual-stage .ag-v2-mascot-actor[data-dragging="1"]{cursor:grabbing !important;}
.ag-cs-dual-stage .ag-v2-mascot-canvas{position:relative;z-index:1;width:96px;height:84px;display:block;image-rendering:pixelated;pointer-events:none;}
.ag-cs-dual-stage .ag-v2-mini-pile{position:absolute;left:12px;bottom:1px;height:32px;display:none;align-items:flex-end;pointer-events:none;z-index:20;}
.ag-cs-dual-stage .ag-v2-mini-crab-canvas{position:absolute;inset:auto auto 0 0;width:40px;height:32px;image-rendering:pixelated;pointer-events:none;transition:transform .1s linear;}
.ag-cs-crab[data-ag-mascot-peek="1"],html[data-ag-cs-model-menu="1"] .ag-cs-crab{z-index:8 !important;pointer-events:none !important;user-select:none !important;clip-path:inset(-48px -24px 8px -24px) !important;}
.ag-cs-crab[data-ag-mascot-peek="1"] :is(.ag-v2-mascot-actor,.ag-v2-mini-pile,.ag-v2-mini-crab-canvas,canvas){pointer-events:none !important;cursor:default !important;}
.ag-cs-crab[data-ag-mascot-peek="1"] .ag-v2-mascot-actor::after{opacity:0 !important;}
.ag-mascot-toast{position:fixed;left:50%;bottom:24px;transform:translateX(-50%);z-index:2147483645;padding:6px 12px;border-radius:999px;font-size:12px;font-weight:500;color:#f8fafc;background:rgba(15,23,42,.88);border:1px solid rgba(255,255,255,.14);box-shadow:0 8px 24px rgba(0,0,0,.36);pointer-events:none;backdrop-filter:blur(10px);}
`;
  let styleEl = document.getElementById(STYLE_ID);
  if (!styleEl) {
    styleEl = document.createElement('style');
    styleEl.id = STYLE_ID;
    (document.head || document.documentElement).appendChild(styleEl);
  }
  styleEl.textContent = STAGE_CSS;
