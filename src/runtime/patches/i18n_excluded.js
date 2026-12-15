    const EXEMPT_POPUP_SELECTOR =
      '[role="menu"], [role="dialog"], [role="listbox"], [data-radix-popper-content-wrapper], [data-floating-ui-portal], [data-slot$="-content"], [data-base-ui-portal] > *, [data-hover-card-popup]';

    function isExemptSubtree(el) {
      if (USER_EXEMPT_POPUPS.size === 0 || !el || typeof el.closest !== 'function') return false;
      if (el.closest('[data-testid="model-quota-plan-footer"]') || el.closest('[data-testid="context-usage-panel"]')) {
        return false;
      }
      if (USER_EXEMPT_POPUPS.has('quota') && el.closest('[data-testid="model-quota-panel"]')) {
        return true;
      }
      const popup = el.closest(EXEMPT_POPUP_SELECTOR);
      if (!popup) return false;
      const txt = popup.textContent || '';
      if (
        USER_EXEMPT_POPUPS.has('addcontext') &&
        (txt.includes('Add Context') || txt.includes('添加上下文')) &&
        (txt.includes('Files') || txt.includes('Folders') || txt.includes('Mentions') || txt.includes('文件') || txt.includes('目录'))
      ) {
        return true;
      }
      if (
        USER_EXEMPT_POPUPS.has('quota') &&
        (txt.includes('Weekly limit') || txt.includes('5h limit') || txt.includes('每周限额') || txt.includes('5 小时限额')) &&
        !txt.includes('Appearance') &&
        !txt.includes('外观')
      ) {
        return true;
      }
      return false;
    }

    function isToastMarkdownRoot(el) {
      return !!(
        el &&
        el.nodeType === 1 &&
        el.matches &&
        el.matches('[data-markdown-root]') &&
        typeof el.closest === 'function' &&
        el.closest('[data-testid="toast-notification"]')
      );
    }

    function isExcludedElement(el, batchSafeSet) {
      if (!el || el.nodeType !== 1) return true;
      if (immutableTextExclCache.get(el) === true) return true;
      if (isExemptSubtree(el)) return true;
      if (batchSafeSet && batchSafeSet.has(el)) return false;
      if (typeof el.closest === 'function') {
        const immHit = el.closest(TEXT_IMMUTABLE_EXCLUDE_SELECTOR);
        if (immHit) {
          if (
            isToastMarkdownRoot(immHit) &&
            !(immHit.parentElement && immHit.parentElement.closest(TEXT_IMMUTABLE_EXCLUDE_SELECTOR))
          ) {
            // Toast 通知（isMarkdown: true）使用 [data-markdown-root] 包裹标题与正文，放行其文本汉化（仍保留内层 code/pre/style 排除）
          } else {
            if (el.isConnected) immutableTextExclCache.set(el, true);
            return true;
          }
        }
      }
      if (DYNAMIC_TEXT_EXCLUDE_SELECTOR && typeof el.closest === 'function' && el.closest(DYNAMIC_TEXT_EXCLUDE_SELECTOR)) {
        return true;
      }
      if (batchSafeSet) batchSafeSet.add(el);
      return false;
    }