  // ── 3. Native Mascot Customizer Modal ─────────────────────────────────────
  function parseRoster(spec) {
    const s = String(spec || 'crab').trim();
    if (s === 'off') return { c: 0, k: 0, d: 0, w: 0, minis: false };
    if (s === 'crab' || s === 'dual') return { c: 1, k: 1, d: 0, w: 0, minis: false };
    if (s === 'minis') return { c: 1, k: 1, d: 0, w: 0, minis: true };
    if (s === 'quad') return { c: 1, k: 1, d: 1, w: 1, minis: false };
    if (s === 'quad-minis') return { c: 1, k: 1, d: 1, w: 1, minis: true };
    return {
      c: /c[1-4]/.test(s) ? 1 : 0,
      k: /k[1-4]/.test(s) ? 1 : 0,
      d: /d[1-4]/.test(s) ? 1 : 0,
      w: /w[1-4]/.test(s) ? 1 : 0,
      minis: /\+m$/.test(s),
    };
  }
  function encodeRoster(r) {
    const c = r.c ? 1 : 0, k = r.k ? 1 : 0, d = r.d ? 1 : 0, w = r.w ? 1 : 0, m = Boolean(r.minis);
    const total = c + k + d + w;
    if (total === 0 && !m) return 'off';
    if (c && k && !d && !w) return m ? 'minis' : 'crab';
    if (c && k && d && w) return m ? 'quad-minis' : 'quad';
    const parts = [];
    if (c) parts.push('c1');
    if (k) parts.push('k1');
    if (d) parts.push('d1');
    if (w) parts.push('w1');
    return 'r:' + parts.join(',') + (m ? '+m' : '');
  }
  function closeMascotModal() { document.getElementById(MODAL_ID)?.remove?.(); }
  function openMascotModal() {
    closeMascotModal();
    const en = isEn();
    const backdrop = document.createElement('div');
    backdrop.id = MODAL_ID;
    backdrop.className = 'ag-mascot-modal-backdrop';
    backdrop.setAttribute('data-ag-no-i18n', '1');
    backdrop.setAttribute('data-ag-no-ctx', '1');

    const modal = document.createElement('div');
    modal.className = 'ag-mascot-modal';
    modal.setAttribute('role', 'dialog');

    const hd = document.createElement('div');
    hd.className = 'ag-mascot-modal-hd';
    const title = document.createElement('span');
    title.className = 'ag-mascot-modal-title';
    title.textContent = en ? 'Desktop Pets Customizer' : '桌面宠物自定义（自由点选数量与伙伴）';
    const closeBtn = document.createElement('button');
    closeBtn.type = 'button'; closeBtn.className = 'ag-mascot-modal-close'; closeBtn.textContent = '✕';
    closeBtn.onclick = closeMascotModal;
    hd.appendChild(title); hd.appendChild(closeBtn);
    modal.appendChild(hd);

    const presetsEl = document.createElement('div');
    presetsEl.className = 'ag-mascot-presets';
    const presets = [
      { spec: 'r:k1', zh: '仅小猫 (1只)', en: 'Cat Only (1)' },
      { spec: 'crab', zh: '经典双宠 (2只)', en: 'Dual (2)' },
      { spec: 'quad', zh: '四宠全员 (4只)', en: 'Quad (4)' },
      { spec: 'quad-minis', zh: '四宠 + 迷你蟹', en: 'All + Minis' },
      { spec: 'off', zh: '全部关闭', en: 'Off' },
    ];
    const presetBtns = [];
    for (const p of presets) {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'ag-mascot-chip'; b.textContent = en ? p.en : p.zh;
      b.onclick = () => { setPrefs({ mascot: p.spec }); renderModal(); };
      presetsEl.appendChild(b);
      presetBtns.push({ btn: b, spec: p.spec });
    }
    modal.appendChild(presetsEl);

    const listEl = document.createElement('div');
    listEl.className = 'ag-mascot-list';
    const species = [
      { key: 'k', icon: '🐱', zh: '小猫 (Gemini Cat)', en: 'Gemini Cat', subZh: '默认温柔伙伴，随 Gemini 联动', subEn: 'Gemini companion' },
      { key: 'c', icon: '🦀', zh: 'Clawd (Claude 橙蟹)', en: 'Claude Clawd', subZh: '经典像素螃蟹，随 Claude 联动', subEn: 'Claude mascot' },
      { key: 'd', icon: '🤖', zh: 'Codex (OpenAI 伙伴)', en: 'Codex Bot', subZh: '随 GPT / Codex 模型联动', subEn: 'OpenAI / Codex companion' },
      { key: 'w', icon: '🐳', zh: 'Deepy (DeepSeek 鲸鱼)', en: 'Deepy Whale', subZh: '喷水像素小鲸鱼', subEn: 'Pixel whale' },
      { key: 'minis', icon: '🐾', zh: '迷你小蟹群 (3 只)', en: 'Mini Crabs (3)', subZh: '输入框左下角巡逻小蟹堆', subEn: '3 small roaming crabs' },
    ];
    const cbs = {};
    for (const sp of species) {
      const row = document.createElement('label');
      row.className = 'ag-mascot-item';
      const left = document.createElement('div');
      left.className = 'ag-mascot-item-left';
      const ic = document.createElement('span'); ic.className = 'ag-mascot-item-icon'; ic.textContent = sp.icon;
      const info = document.createElement('div');
      const nm = document.createElement('div'); nm.className = 'ag-mascot-item-name'; nm.textContent = en ? sp.en : sp.zh;
      const sb = document.createElement('div'); sb.className = 'ag-mascot-item-sub'; sb.textContent = en ? sp.subEn : sp.subZh;
      info.appendChild(nm); info.appendChild(sb);
      left.appendChild(ic); left.appendChild(info);
      const cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.onchange = () => {
        const cur = parseRoster(getPrefs().mascot);
        cur[sp.key] = sp.key === 'minis' ? cb.checked : (cb.checked ? 1 : 0);
        setPrefs({ mascot: encodeRoster(cur) });
        renderModal();
      };
      row.appendChild(left); row.appendChild(cb);
      listEl.appendChild(row);
      cbs[sp.key] = cb;
    }
    modal.appendChild(listEl);

    const dragBar = document.createElement('div');
    dragBar.className = 'ag-mascot-presets';
    dragBar.style.alignItems = 'center';
    const dragTitle = document.createElement('span');
    dragTitle.style.fontSize = '11.5px';
    dragTitle.style.opacity = '0.8';
    dragTitle.textContent = en ? 'Drag Area:' : '拖动范围：';
    dragBar.appendChild(dragTitle);
    const dragBtns = [];
    for (const dOpt of [
      { val: 'default', zh: '默认区域', en: 'Default' },
      { val: 'window', zh: '全屏可拖 (松手弹回)', en: 'Full Screen (Spring Back)' }
    ]) {
      const db = document.createElement('button');
      db.type = 'button'; db.className = 'ag-mascot-chip'; db.textContent = en ? dOpt.en : dOpt.zh;
      db.onclick = () => { setPrefs({ mascotDrag: dOpt.val }); renderModal(); };
      dragBar.appendChild(db);
      dragBtns.push({ btn: db, val: dOpt.val });
    }
    modal.appendChild(dragBar);

    const footer = document.createElement('div');
    footer.className = 'ag-mascot-footer';
    const sumEl = document.createElement('span');
    const tipEl = document.createElement('span');
    tipEl.textContent = en ? 'Tip: ⌥ Option+Right-Click pet to open' : '提示：⌥ Option+右键宠物也可快速打开';
    footer.appendChild(sumEl); footer.appendChild(tipEl);
    modal.appendChild(footer);

    function renderModal() {
      const pAll = getPrefs();
      const curSpec = pAll.mascot || 'crab';
      const curDrag = pAll.mascotDrag === 'window' ? 'window' : 'default';
      const r = parseRoster(curSpec);
      for (const sp of species) cbs[sp.key].checked = sp.key === 'minis' ? Boolean(r.minis) : r[sp.key] > 0;
      for (const pb of presetBtns) pb.btn.setAttribute('data-active', curSpec === pb.spec ? 'true' : 'false');
      for (const db of dragBtns) db.btn.setAttribute('data-active', curDrag === db.val ? 'true' : 'false');
      const cnt = r.c + r.k + r.d + r.w;
      sumEl.textContent = cnt === 0 && !r.minis
        ? (en ? 'Hidden' : '已关闭')
        : (en ? `${cnt} Pet${cnt > 1 ? 's' : ''}${r.minis ? ' + 3 Minis' : ''}` : `已选 ${cnt} 只主宠${r.minis ? ' + 3 只迷你蟹' : ''}`);
    }

    backdrop.onclick = (ev) => { if (ev.target === backdrop) closeMascotModal(); };
    backdrop.appendChild(modal);
    document.body.appendChild(backdrop);
    renderModal();
  }
  const onOpenMascotModal = () => openMascotModal();
  document.addEventListener('__ag_v10_open_mascot_modal', onOpenMascotModal);
  cleanups.push(() => {
    document.removeEventListener('__ag_v10_open_mascot_modal', onOpenMascotModal);
    closeMascotModal();
  });
  window.__agOpenMascotModal = openMascotModal;

