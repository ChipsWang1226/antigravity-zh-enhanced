    function computeTextTranslation(raw, contextEl, textNode = null, skipExemptCheck = false) {
      if (!raw) return null;
      if (!skipExemptCheck && contextEl && isExemptSubtree(contextEl)) return null;
      const trimmed = raw.trim();
      if (!trimmed) return null;
      if (isUserEntityBreadcrumbText(contextEl)) return null;

      if (contextEl && typeof contextEl.closest === 'function' && contextEl.closest('[data-testid="context-usage-panel"]')) {
        if (trimmed === 'Conversation') return raw.replace(trimmed, () => '对话内容');
        if (trimmed === 'Free') return raw.replace(trimmed, () => '剩余可用');
        if (trimmed === '% used') return raw.replace(trimmed, () => '% 已用');
        if (trimmed === 'of') return raw.replace(trimmed, () => '/');
        if (trimmed === 'tokens') return raw.replace(trimmed, () => 'Token');
      }
      if (trimmed === 'Key' && contextEl && typeof contextEl.closest === 'function' && contextEl.closest('[data-testid="credential-modal"]')) {
        return raw.replace(trimmed, () => '变量名');
      }
      if (contextEl && typeof contextEl.closest === 'function' && contextEl.closest('[data-testid="toast-notification"]')) {
        if (trimmed === 'View archived in the sidebar (') return raw.replace(trimmed, () => '在侧边栏查看已归档内容（');
        if (trimmed === 'Customize Sidebar).') return raw.replace(trimmed, () => '自定义侧边栏）。');
        if (trimmed === 'menu).') return raw.replace(trimmed, () => '菜单）。');
      }

      // 1. 无原型静态词典 O(1) 精确/归一化匹配（附句尾句号自动回退；函数式 replace 防止 $&/$1 二次展开）
      let replacement = dictLookup(trimmed);
      if (typeof replacement !== 'string' && trimmed.endsWith('.')) {
        const withoutDot = dictLookup(trimmed.slice(0, -1));
        if (typeof withoutDot === 'string') {
          replacement = withoutDot.endsWith('。') ? withoutDot : withoutDot + '。';
        }
      }
      if (typeof replacement === 'string') {
        if (RE_HAS_CJK.test(replacement) && RE_PURE_ALPHA.test(raw)) {
          return replacement;
        }
        return raw.replace(trimmed, () => replacement);
      }

      // 2. 快速短路：不含任何英文字母或属全局豁免词直接跳过动态正则
      if (!RE_HAS_ALPHA.test(trimmed) || isExemptKey(trimmed)) return null;
      const trimmedForRe =
        trimmed.indexOf('\u2019') !== -1 || trimmed.indexOf('\u2018') !== -1
          ? trimmed.replace(RE_CURLY_APOS, "'")
          : trimmed;
      if (USER_EXEMPT_REGEXES.length > 0) {
        for (let i = 0; i < USER_EXEMPT_REGEXES.length; i++) {
          if (USER_EXEMPT_REGEXES[i].test(trimmedForRe)) return null;
        }
      }

      // 2.8 V10 融合：执行首字符分桶安全动态正则引擎（自动兼容弯撇号 ’/‘，保留 V9 原版动态时间如 5m 前）
      if (trimmedForRe.length <= 260 && !RE_HAS_CJK.test(trimmedForRe)) {
        const v9First = trimmedForRe[0];
        let v9Hit = null;
        if (v9First >= '0' && v9First <= '9') {
          v9Hit = applyV9RegexBucket(trimmedForRe, V9_DIGIT_REGEXES);
        }
        if (v9Hit === null && V9_REGEX_BUCKETS[v9First]) {
          v9Hit = applyV9RegexBucket(trimmedForRe, V9_REGEX_BUCKETS[v9First]);
        }
        if (v9Hit === null) {
          v9Hit = applyV9RegexBucket(trimmedForRe, V9_FALLBACK_REGEXES);
        }
        if (v9Hit !== null && v9Hit !== trimmedForRe) {
          return raw.replace(trimmed, () => v9Hit);
        }
      }