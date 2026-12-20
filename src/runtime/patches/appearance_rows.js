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