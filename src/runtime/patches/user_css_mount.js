  function splitUserCustomCss(rawCss) {
    const src = String(rawCss || '');
    const startMark = '/* __AG_PLUGIN_QUOTA_BAR_START__ */';
    const endMark = '/* __AG_PLUGIN_QUOTA_BAR_END__ */';
    const sIdx = src.indexOf(startMark);
    const eIdx = sIdx >= 0 ? src.indexOf(endMark, sIdx + startMark.length) : -1;
    if (sIdx >= 0 && eIdx > sIdx) {
      const endPos = eIdx + endMark.length;
      const pluginCss = src.slice(sIdx, endPos).trim();
      const restCss = (src.slice(0, sIdx) + src.slice(endPos)).trim();
      return { pluginCss, themeCss: restCss };
    }
    return { pluginCss: '', themeCss: src.trim() };
  }

  function normalizeQuotaCssBody(css, startMark, endMark) {
    const s = String(css || '');
    const si = s.indexOf(startMark);
    const ei = si >= 0 ? s.indexOf(endMark, si + startMark.length) : -1;
    const body = si >= 0 && ei > si ? s.slice(si + startMark.length, ei) : s;
    return body.replace(/\r\n/g, '\n').trim();
  }

  function dedupeBundledPluginCss(pluginCss) {
    if (!pluginCss) return '';
    try {
      const uiStyle = document.getElementById('ag-ui-widgets');
      const uiText = uiStyle && !uiStyle.disabled ? String(uiStyle.textContent || '') : '';
      const bStart = '/* __AG_BUNDLED_QUOTA_BAR_CSS_START__ */';
      const bEnd = '/* __AG_BUNDLED_QUOTA_BAR_CSS_END__ */';
      if (uiText && uiText.includes(bStart) && uiText.includes(bEnd)) {
        const bundledBody = normalizeQuotaCssBody(uiText, bStart, bEnd);
        const userBody = normalizeQuotaCssBody(
          pluginCss,
          '/* __AG_PLUGIN_QUOTA_BAR_START__ */',
          '/* __AG_PLUGIN_QUOTA_BAR_END__ */'
        ).replace(/\/\*\s*__AG_QUOTA_BAR_GUARD_START__\s*\*\/[\s\S]*?\/\*\s*__AG_QUOTA_BAR_GUARD_END__\s*\*\//g, '').trim();
        if (bundledBody && userBody && bundledBody === userBody) {
          return '/* __AG_PLUGIN_QUOTA_BAR_DEDUPED_TO_UI_WIDGETS__ */';
        }
      }
    } catch (_) {}
    return pluginCss;
  }

  function applyUserCustomCss(rawCss) {
    const h = document.head || document.getElementsByTagName('head')[0] || document.documentElement;
    const { pluginCss: rawPluginCss, themeCss } = MODULES.customCss ? splitUserCustomCss(rawCss) : { pluginCss: '', themeCss: '' };
    const pluginCss = dedupeBundledPluginCss(rawPluginCss);

    let pluginStyle = document.getElementById('ag-user-plugin-widgets');
    if (pluginCss) {
      if (!pluginStyle) {
        pluginStyle = document.createElement('style');
        pluginStyle.id = 'ag-user-plugin-widgets';
        if (h) h.appendChild(pluginStyle);
      }
      if (pluginStyle.textContent !== pluginCss) {
        pluginStyle.textContent = pluginCss;
        window.__ag_style_rev = (window.__ag_style_rev || 0) + 1;
      }
      if (pluginStyle.disabled) pluginStyle.disabled = false;
      if (pluginStyle.sheet && pluginStyle.sheet.disabled) {
        try {
          pluginStyle.sheet.disabled = false;
        } catch (e) {}
      }
    } else if (pluginStyle) {
      pluginStyle.remove();
      window.__ag_style_rev = (window.__ag_style_rev || 0) + 1;
    }

    let userStyle = document.getElementById('antigravity-user-custom-style');
    if (themeCss) {
      if (!userStyle) {
        userStyle = document.createElement('style');
        userStyle.id = 'antigravity-user-custom-style';
        if (h) h.appendChild(userStyle);
      }
      if (userStyle.textContent !== themeCss) {
        userStyle.textContent = themeCss;
        window.__ag_style_rev = (window.__ag_style_rev || 0) + 1;
      }
    } else if (userStyle) {
      userStyle.remove();
      window.__ag_style_rev = (window.__ag_style_rev || 0) + 1;
    }
  }
  applyUserCustomCss(CUSTOM_CSS_TEXT);