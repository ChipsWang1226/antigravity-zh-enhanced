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