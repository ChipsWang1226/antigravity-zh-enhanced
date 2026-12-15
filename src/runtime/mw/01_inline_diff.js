  // ── 1. Native Inline Diff UI ──────────────────────────────────────────────
  function extractUriFromNodeOrFiber(el) {
    if (!el) return '';
    const checkEl = (n) => {
      if (!n || typeof n.getAttribute !== 'function') return '';
      for (const attr of ['data-uri', 'data-file-uri', 'data-file-path', 'href']) {
        const v = String(n.getAttribute(attr) || '').trim();
        if (v && (v.startsWith('file://') || v.startsWith('/'))) return v;
      }
      return '';
    };
    const row = el.closest('[data-testid="tool-call-row"], button, [role="button"], li, div') || el;
    let found = checkEl(el) || checkEl(row);
    if (found) return found;
    const link = row.querySelector && row.querySelector('a[href^="file:"], [data-uri^="file:"], [data-file-path]');
    if (link) {
      found = checkEl(link);
      if (found) return found;
    }
    try {
      const scanObj = (obj, depth) => {
        if (!obj || typeof obj !== 'object' || depth > 3) return '';
        for (const k of ['uri', 'fileUri', 'absolutePath', 'filePath', 'path', 'targetFile', 'TargetFile']) {
          const v = obj[k];
          if (typeof v === 'string' && (v.startsWith('file://') || v.startsWith('/'))) return v;
        }
        for (const k of ['file', 'item', 'step', 'diff', 'metadata', 'args', 'payload']) {
          if (obj[k] && typeof obj[k] === 'object') {
            const sub = scanObj(obj[k], depth + 1);
            if (sub) return sub;
          }
        }
        return '';
      };
      for (const startNode of [el, row]) {
        const fk = Object.keys(startNode).find((k) => k.startsWith('__reactFiber'));
        let cur = fk ? startNode[fk] : null;
        for (let step = 0; cur && step < 16; step++, cur = cur.return) {
          const hit = scanObj(cur.memoizedProps, 0);
          if (hit) return hit;
        }
      }
    } catch (_) {}
    return '';
  }

  function renderDiffBox(box, res, uri, onReloadFull) {
    const en = isEn();
    box.innerHTML = '';
    const hd = document.createElement('div');
    hd.className = 'ag-native-diff-hd';
    const title = document.createElement('div');
    title.className = 'ag-native-diff-title';
    const fn = document.createElement('span');
    fn.className = 'ag-native-diff-fname';
    fn.textContent = (res && res.fileName) || uri.split('/').pop() || 'Diff';
    fn.title = (res && res.absPath) || uri;
    title.appendChild(fn);
    if (res && res.ok) {
      const st = document.createElement('span');
      st.className = 'ag-native-diff-stat';
      const a = document.createElement('span'); a.className = 'add'; a.textContent = '+' + (res.additions || 0);
      const d = document.createElement('span'); d.className = 'del'; d.textContent = '-' + (res.deletions || 0);
      st.appendChild(a); st.appendChild(d);
      title.appendChild(st);
    }
    const tools = document.createElement('div');
    tools.className = 'ag-native-diff-tools';
    const mkBtn = (txt, fnClick) => {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'ag-native-diff-btn'; b.textContent = txt;
      b.onclick = (e) => { e.preventDefault(); e.stopPropagation(); fnClick(b); };
      tools.appendChild(b);
      return b;
    };
    if (res && res.ok && res.truncated && typeof onReloadFull === 'function') {
      mkBtn(en ? 'Expand All' : '展开全部', () => onReloadFull());
    }
    if (res && res.ok && res.absPath && getPrefs().omniViewer !== false) {
      mkBtn(en ? 'Preview' : '侧边栏预览', () => openFileInOmni(res.absPath, res.fileName));
    }
    if (res && res.ok && Array.isArray(res.lines)) {
      mkBtn(en ? 'Copy' : '复制', (btn) => {
        const plain = res.lines.map((l) => (l.kind === 'add' ? '+' : l.kind === 'del' ? '-' : l.kind === 'ctx' ? ' ' : '') + l.text).join('\n');
        try { navigator.clipboard?.writeText(plain); btn.textContent = en ? 'Copied' : '已复制'; setTimeout(() => { btn.textContent = en ? 'Copy' : '复制'; }, 1200); } catch (_) {}
      });
    }
    mkBtn('✕', () => box.remove());
    hd.appendChild(title); hd.appendChild(tools);
    box.appendChild(hd);

    const body = document.createElement('div');
    body.className = 'ag-native-diff-body';
    if (!res || !res.ok || !Array.isArray(res.lines) || !res.lines.length) {
      const msg = document.createElement('div');
      msg.className = 'ag-native-diff-msg';
      const errMap = en
        ? { blocked_sensitive: 'Blocked sensitive file', binary: 'Binary file cannot be previewed', not_found: 'File not found on disk' }
        : { blocked_sensitive: '出于安全策略，已拦截敏感文件预览', binary: '二进制文件暂不支持文本 Diff', not_found: '本地文件不存在或已被移除' };
      msg.textContent = errMap[res && res.error] || (en ? 'No diff content available' : '暂无可展示的代码差异');
      body.appendChild(msg);
    } else {
      const frag = document.createDocumentFragment();
      for (let i = 0; i < res.lines.length; i++) {
        const ln = res.lines[i];
        const row = document.createElement('div');
        row.className = 'ag-native-diff-row ' + (ln.kind || 'ctx');
        const oldN = document.createElement('span'); oldN.className = 'ag-native-diff-ln'; oldN.textContent = ln.oldLine != null ? String(ln.oldLine) : '';
        const newN = document.createElement('span'); newN.className = 'ag-native-diff-ln'; newN.textContent = ln.newLine != null ? String(ln.newLine) : '';
        const sig = document.createElement('span'); sig.className = 'ag-native-diff-sig'; sig.textContent = ln.kind === 'add' ? '+' : ln.kind === 'del' ? '-' : ln.kind === 'hunk' ? '@' : ' ';
        const txt = document.createElement('span'); txt.className = 'ag-native-diff-txt'; txt.textContent = ln.text || '';
        row.appendChild(oldN); row.appendChild(newN); row.appendChild(sig); row.appendChild(txt);
        frag.appendChild(row);
      }
      body.appendChild(frag);
    }
    box.appendChild(body);
  }

  function onDiffClick(ev) {
    if (getPrefs().inlineDiff === false) return;
    const t = ev.target && ev.target.nodeType === 1 ? ev.target : ev.target?.parentElement;
    if (!t || typeof t.closest !== 'function' || t.closest('.ag-native-diff-box')) return;
    const badge = t.closest('[data-testid="diff-line-count"]');
    if (!badge || badge.closest('[data-testid="changed-files-card"]')) return;
    const uri = extractUriFromNodeOrFiber(badge);
    if (!uri) return;
    ev.preventDefault();
    ev.stopPropagation();
    const hostRow = badge.closest('[data-testid="tool-call-row"], button, [role="button"]') || badge.parentElement;
    if (!hostRow || !hostRow.parentNode) return;
    const existing = hostRow.nextElementSibling;
    if (existing && existing.classList && existing.classList.contains('ag-native-diff-box')) {
      existing.remove();
      return;
    }
    const box = document.createElement('div');
    box.className = 'ag-native-diff-box';
    box.setAttribute('data-ag-no-i18n', '1');
    box.setAttribute('data-ag-no-ctx', '1');
    box.innerHTML = `<div class="ag-native-diff-msg">${isEn() ? 'Loading diff…' : '正在加载代码差异…'}</div>`;
    hostRow.parentNode.insertBefore(box, hostRow.nextSibling);
    const loadDiff = (expand) => {
      window.__ag_v10_invoke_native('v10:inline-diff:read', JSON.stringify({ uri, expand: Boolean(expand) }), 7000).then((res) => {
        if (box.isConnected) renderDiffBox(box, res, uri, expand ? null : () => loadDiff(true));
      });
    };
    loadDiff(false);
  }
  document.addEventListener('click', onDiffClick, true);
  cleanups.push(() => {
    document.removeEventListener('click', onDiffClick, true);
    document.querySelectorAll('.ag-native-diff-box').forEach((n) => n.remove());
  });
  window.__agNativeInlineDiff = { extractUriFromNodeOrFiber };

