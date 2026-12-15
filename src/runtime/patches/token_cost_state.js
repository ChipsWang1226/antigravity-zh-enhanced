          onlyLowCache: false,
          expandedIds: new Set(),
          costCurrency: typeof localStorage !== 'undefined' && localStorage.getItem('ag-ta-currency') === 'CNY' ? 'CNY' : 'USD'
        };
      }

      const TA_USD_TO_CNY = 7.25;

      function taResolveModelPricing(modelName, dateStr) {
        const n = String(modelName || '').toLowerCase();
        const d = String(dateStr || '');
        if (n.includes('argon')) return { inPerM: 2.0, cachePerM: 0.2, outPerM: 12.0, estimated: false };
        if (n.includes('carbon')) {
          return d && d >= '2026-12-01'
            ? { inPerM: 1.5, cachePerM: 0.15, outPerM: 9.0, estimated: false }
            : { inPerM: 2.0, cachePerM: 0.2, outPerM: 12.0, estimated: false };
        }
        if (n.includes('hydrogen')) return { inPerM: 0.15, cachePerM: 0.015, outPerM: 0.8, estimated: true };
        if (n.includes('neon') || n.includes('orchestrator')) return { inPerM: 0.3, cachePerM: 0.03, outPerM: 2.5, estimated: false };
        if (n.includes('flash-lite') || n.includes('flash lite')) return { inPerM: 0.1, cachePerM: 0.01, outPerM: 0.4, estimated: false };
        if (n.includes('gemini') && n.includes('flash')) return { inPerM: 0.3, cachePerM: 0.03, outPerM: 2.5, estimated: false };
        if (n.includes('gemini') && n.includes('pro')) return { inPerM: 1.25, cachePerM: 0.125, outPerM: 10.0, estimated: false };
        if (n.includes('claude') && n.includes('opus')) return { inPerM: 5.0, cachePerM: 0.5, outPerM: 25.0, estimated: false };
        if (n.includes('claude') && n.includes('sonnet')) return { inPerM: 3.0, cachePerM: 0.3, outPerM: 15.0, estimated: false };
        if (n.includes('claude') && n.includes('haiku')) return { inPerM: 1.0, cachePerM: 0.1, outPerM: 5.0, estimated: false };
        if (n.includes('gpt')) return { inPerM: 2.5, cachePerM: 0.25, outPerM: 10.0, estimated: false };
        return { inPerM: 1.0, cachePerM: 0.1, outPerM: 4.0, estimated: true };
      }

      function taEstimateFactCost(f) {
        const p = taResolveModelPricing(f?.model || f?.pool || f?.key || '', f?.date || '');
        const inTok = Number(f?.inTok) || 0;
        const cacheTok = Number(f?.cacheRead) || 0;
        const outTok = Number(f?.outTok) || 0;
        const inUsd = (inTok / 1e6) * p.inPerM;
        const cacheUsd = (cacheTok / 1e6) * p.cachePerM;
        const outUsd = (outTok / 1e6) * p.outPerM;
        const costUsd = inUsd + cacheUsd + outUsd;
        const uncachedCacheEquiv = (cacheTok / 1e6) * p.inPerM;
        const cacheSavedUsd = Math.max(0, uncachedCacheEquiv - cacheUsd);
        return { costUsd, cacheSavedUsd, inUsd, cacheUsd, outUsd };
      }

      function taFormatCurrency(usdAmount, currency = 'USD', compact = false) {
        const isCny = String(currency || 'USD').toUpperCase() === 'CNY';
        const sym = isCny ? '¥' : '$';
        const raw = Number(usdAmount) || 0;
        const val = isCny ? raw * TA_USD_TO_CNY : raw;
        if (!Number.isFinite(val) || val <= 0) return `${sym}0.00`;
        if (val < 0.01) return `${sym}${val.toFixed(4)}`;
        if (compact && val >= 1000) return `${sym}${(val / 1000).toFixed(2)}k`;
        if (val >= 100) return `${sym}${val.toFixed(1)}`;
        return `${sym}${val.toFixed(2)}`;
      }