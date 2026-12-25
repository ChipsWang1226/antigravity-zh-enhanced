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
            drawerTitle: 'Patch Enhancements',
            themeLangTitle: 'Theme & Appearance',
            quotaSecTitle: 'Quota Bar',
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
            updateSubOk: `Installed __PATCH_DISPLAY__ · Unobtrusive sidebar badge on updates`,
            updateSubFound: (ver) => `Version ${ver} ready (installed __PATCH_DISPLAY__)`,
            updatePillFound: (ver) => `New ${ver}`,
            updateSkipBtn: 'Skip',
            updateCheckBtn: 'Check Updates',
            updateOpenBtn: 'Update Now…',
            onText: 'On',
            offText: 'Off'
          }
        : {
            drawerTitle: '整合包增强设置',
            themeLangTitle: '主题与外观',
            quotaSecTitle: '常驻配额条',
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
            updateLabel: '整合包增强更新',
            updateSubOk: `当前已安装 __PATCH_DISPLAY__ · 有新版时仅在设置入口轻提示`,
            updateSubFound: (ver) => `发现新版本 ${ver}（当前 __PATCH_DISPLAY__）`,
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

    const PATCH_DRAWER_OPEN_LS_KEY = 'ag_v10_patch_drawer_open';
    function readPatchDrawerOpen() {
      try {
        const raw = String(v10ReadStorage(PATCH_DRAWER_OPEN_LS_KEY) || '').trim().toLowerCase();
        return raw === '1' || raw === 'true' || raw === 'open';
      } catch (_) {
        return false;
      }
    }
    function setPatchDrawerOpen(open) {
      const next = Boolean(open);
      if (typeof window.__agSetPatchDrawerOpen === 'function') {
        window.__agSetPatchDrawerOpen(next ? '1' : '0');
      } else {
        try {
          if (typeof localStorage !== 'undefined') {
            localStorage.setItem(PATCH_DRAWER_OPEN_LS_KEY, next ? '1' : '0');
          }
        } catch (_) {}
      }
      const drawers = document.querySelectorAll('[data-ag-patch-settings-drawer="1"]');
      for (let i = 0; i < drawers.length; i++) {
        const d = drawers[i];
        d.setAttribute('data-expanded', next ? 'true' : 'false');
        const btn = d.querySelector('[data-ag-patch-drawer-toggle="1"]');
        if (btn) btn.setAttribute('aria-expanded', next ? 'true' : 'false');
        const body = d.querySelector('[data-ag-patch-drawer-body="1"]');
        if (body) body.style.display = next ? '' : 'none';
      }
    }

    function syncAppearanceFontRows() {
      if (
        typeof document === 'undefined' ||
        typeof document.querySelector !== 'function' ||
        !document.querySelector(
          '[data-ag-patch-settings-drawer="1"], [data-ag-font-section="1"], [data-ag-font-slot-row], [data-ag-font-size-row="1"], [data-ag-enhance-section="1"], [data-ag-rehydrate-row="1"], [data-ag-next-prompt-row="1"], [data-ag-addon-subrow], [data-ag-addon-row], [data-ag-patch-update-row="1"]'
        )
      ) {
        return;
      }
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
      const updHasNew = Boolean(updPrefs.autoCheck !== false && lastUpdInfo && lastUpdInfo.ok && lastUpdInfo.hasUpdate && lastUpdInfo.latestDisplay && !updIgnored);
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

      const drawers = document.querySelectorAll('[data-ag-patch-settings-drawer="1"]');
      for (let i = 0; i < drawers.length; i++) {
        const dr = drawers[i];
        const dTitle = dr.querySelector('[data-ag-patch-drawer-title="1"]');
        if (dTitle && dTitle.textContent !== enhStr.drawerTitle) dTitle.textContent = enhStr.drawerTitle;
        const dPill = dr.querySelector('[data-ag-patch-drawer-upd-pill="1"]');
        if (dPill) {
          const showDrawerPill = updModuleOn && updHasNew;
          dPill.style.display = showDrawerPill ? 'inline-flex' : 'none';
          const wantPill = showDrawerPill ? enhStr.updatePillFound(lastUpdInfo.latestDisplay) : '';
          if (dPill.textContent !== wantPill) dPill.textContent = wantPill;
        }
        const tlTitle = dr.querySelector('[data-ag-patch-sec-title="theme-lang"]');
        if (tlTitle && tlTitle.textContent !== enhStr.themeLangTitle) tlTitle.textContent = enhStr.themeLangTitle;
        const qTitle = dr.querySelector('[data-ag-patch-sec-title="quota"]');
        if (qTitle && qTitle.textContent !== enhStr.quotaSecTitle) qTitle.textContent = enhStr.quotaSecTitle;
        const qSec = dr.querySelector('[data-ag-patch-sec="quota"]');
        const qCard = dr.querySelector('[data-ag-patch-card="quota"]');
        if (qSec && qCard) {
          const hasQuotaRows = Boolean(qCard.childNodes && qCard.childNodes.length > 0);
          qSec.style.display = hasQuotaRows ? '' : 'none';
        }
      }
    }
    window.__ag_sync_font_rows_fn = syncAppearanceFontRows;
    window.__ag_set_patch_drawer_open_fn = setPatchDrawerOpen;
    window.__ag_read_patch_drawer_open_fn = readPatchDrawerOpen;

    function mountWarmNightBtnOnGroup(group) {