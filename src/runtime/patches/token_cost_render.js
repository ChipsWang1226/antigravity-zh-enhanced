        }

        const costBar = panel.querySelector('#ag-ta-cost-bar');
        if (costBar) {
          const cur = uiState.costCurrency === 'CNY' ? 'CNY' : 'USD';
          const altCur = cur === 'CNY' ? 'USD' : 'CNY';
          const primaryStr = taFormatCurrency(kpi.costUsd || 0, cur);
          const altStr = taFormatCurrency(kpi.costUsd || 0, altCur);
          const inCostStr = taFormatCurrency(kpi.inUsd || 0, cur);
          const cacheCostStr = taFormatCurrency(kpi.cacheUsd || 0, cur);
          const outCostStr = taFormatCurrency(kpi.outUsd || 0, cur);
          const savedStr = taFormatCurrency(kpi.cacheSavedUsd || 0, cur);
          costBar.innerHTML =
            `<div class="ag-ta-cost-left">` +
            `  <div class="ag-ta-cost-head">` +
            `    <span class="ag-ta-kpi-lbl">${en ? 'API Reference Cost' : 'API 参考成本估算'}</span>` +
            `    <div class="ag-ta-seg" data-ag-ta-cur-sw="1">` +
            `      <button type="button" class="ag-ta-seg-btn ${cur === 'USD' ? 'active' : ''}" data-ta-cur="USD">USD $</button>` +
            `      <button type="button" class="ag-ta-seg-btn ${cur === 'CNY' ? 'active' : ''}" data-ta-cur="CNY">CNY ¥</button>` +
            `    </div>` +
            `  </div>` +
            `  <div class="ag-ta-cost-main">` +
            `    <span class="ag-ta-cost-primary ag-ta-mono">${esc(primaryStr)}</span>` +
            `    <span class="ag-ta-cost-sec ag-ta-mono">≈ ${esc(altStr)}</span>` +
            `  </div>` +
            `</div>` +
            `<div class="ag-ta-cost-right">` +
            `  <div class="ag-ta-cost-pills ag-ta-mono">` +
            `    <span class="ag-ta-cost-pill">${en ? `In ${inCostStr}` : `新输入 ${inCostStr}`}</span>` +
            `    <span class="ag-ta-cost-pill">${en ? `Cache ${cacheCostStr}` : `缓存读 ${cacheCostStr}`}</span>` +
            `    <span class="ag-ta-cost-pill">${en ? `Out ${outCostStr}` : `输出 ${outCostStr}`}</span>` +
            `    <span class="ag-ta-cost-saved">${en ? `Cache Saved ${savedStr}` : `缓存已省 ${savedStr}`}</span>` +
            `  </div>` +
            `  <div class="ag-ta-cost-note">${
              en
                ? 'Estimated via public API list prices (1 USD ≈ ¥7.25); actual Antigravity billing uses credit pools.'
                : '按公开 API 定价估算（1 USD ≈ ¥7.25）；实际 Antigravity 配额按积分池结算，仅供参考。'
            }</div>` +
            `</div>`;
          costBar.querySelectorAll('[data-ta-cur]').forEach((btn) => {
            btn.addEventListener('click', () => {
              const nextCur = btn.getAttribute('data-ta-cur') === 'CNY' ? 'CNY' : 'USD';
              if (uiState.costCurrency === nextCur) return;
              uiState.costCurrency = nextCur;
              try {
                if (typeof localStorage !== 'undefined') localStorage.setItem('ag-ta-currency', nextCur);
              } catch {}
              renderPanel();
            });
          });
        }

        const monthsBar = panel.querySelector('#ag-ta-hm-months');