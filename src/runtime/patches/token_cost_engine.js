      function taMakeEmptyTotals() {
        return {
          calls: 0,
          inTok: 0,
          cacheRead: 0,
          outTok: 0,
          thinkTok: 0,
          respTok: 0,
          total: 0,
          weighted: 0,
          billable: 0,
          costUsd: 0,
          cacheSavedUsd: 0,
          inUsd: 0,
          cacheUsd: 0,
          outUsd: 0
        };
      }

      function taAddTotals(acc, f) {
        acc.calls += f.calls || 0;
        acc.inTok += f.inTok || 0;
        acc.cacheRead += f.cacheRead || 0;
        acc.outTok += f.outTok || 0;
        acc.thinkTok += f.thinkTok || 0;
        acc.respTok += f.respTok || 0;
        acc.total += f.total || 0;
        acc.weighted += f.weighted || 0;
        acc.billable += f.billable || 0;
        const est = Number.isFinite(f?.costUsd)
          ? {
              costUsd: f.costUsd,
              cacheSavedUsd: Number(f.cacheSavedUsd) || 0,
              inUsd: Number(f.inUsd) || 0,
              cacheUsd: Number(f.cacheUsd) || 0,
              outUsd: Number(f.outUsd) || 0
            }
          : taEstimateFactCost(f);
        acc.costUsd += est.costUsd;
        acc.cacheSavedUsd += est.cacheSavedUsd;
        acc.inUsd += est.inUsd;
        acc.cacheUsd += est.cacheUsd;
        acc.outUsd += est.outUsd;
      }