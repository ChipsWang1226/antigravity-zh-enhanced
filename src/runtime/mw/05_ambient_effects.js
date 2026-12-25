  // ── 5. Native Ambient Seasonal Effects & Pet Footprints (1:1 Official Snow & Frost Replica) ───
  const VALID_AMBIENT_SET = { off: 1, snow: 1, stardust: 1, sakura: 1, autumn: 1 };
  const VALID_SCOPE_SET = { column: 1, official: 1, fullscreen: 1 };
  const AMBIENT_COUNTS = { snow: 44, stardust: 28, sakura: 22, autumn: 22 };
  const normalizeAmbient = (v) => {
    const s = String(v || '').trim().toLowerCase();
    return VALID_AMBIENT_SET[s] ? s : 'off';
  };
  const normalizeAmbientScope = (v) => {
    const s = String(v || '').trim().toLowerCase();
    return VALID_SCOPE_SET[s] ? s : 'column';
  };
  const clamp01 = (v) => Math.max(0, Math.min(1, v));
  const mulberry32 = (seed) => {
    let b = seed | 0;
    return () => {
      b = (b + 1831565813) | 0;
      let c = Math.imul(b ^ (b >>> 15), 1 | b);
      c ^= c + Math.imul(c ^ (c >>> 7), 61 | c);
      return ((c ^ (c >>> 14)) >>> 0) / 4294967296;
    };
  };
  const setupHiDpiCanvas = (canvas, w, h) => {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const cw = Math.max(0, w);
    const ch = Math.max(0, h);
    const pw = Math.max(1, Math.round(cw * dpr));
    const ph = Math.max(1, Math.round(ch * dpr));
    if (canvas.width !== pw) canvas.width = pw;
    if (canvas.height !== ph) canvas.height = ph;
    const wPx = `${cw}px`;
    const hPx = `${ch}px`;
    if (canvas.style.width !== wPx) canvas.style.width = wPx;
    if (canvas.style.height !== hPx) canvas.style.height = hPx;
    const ctx = typeof canvas.getContext === 'function' ? canvas.getContext('2d') : null;
    if (!ctx) return null;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return ctx;
  };

  // Official Holiday Frost procedural crystal engine (top-right + bottom-left haze, specks, fractal ferns, rim arc)
  const OFFICIAL_FROST_DENOM = 175 * (1 + 0.36);
  const OFFICIAL_FROST_DARK = {
    hazeRgb: '196,224,255',
    hazeAlpha0: 0.13,
    hazeAlpha1: 0.05,
    speckRgb: '230,242,255',
    speckAlphaScale: 1,
    fernRgb: '226,240,255',
    fernAlphaScale: 1,
    rimRgb: '235,246,255',
    rimAlpha: 0.42
  };
  const OFFICIAL_FROST_LIGHT = {
    hazeRgb: '110,162,218',
    hazeAlpha0: 0.14,
    hazeAlpha1: 0.055,
    speckRgb: '74,128,188',
    speckAlphaScale: 0.85,
    fernRgb: '62,118,182',
    fernAlphaScale: 1.05,
    rimRgb: '92,152,216',
    rimAlpha: 0.42
  };
  const OFFICIAL_SNOW_DARK = {
    flakeRgb: '255,255,255',
    flakeAlphaScale: 1,
    puffRgb: '255,255,255',
    puffAlphaScale: 0.85,
    driftTopRgba: 'rgba(255,255,255,0.98)',
    driftBottomRgba: 'rgba(206,224,246,0.95)',
    driftStrokeRgba: ''
  };
  const OFFICIAL_SNOW_LIGHT = {
    flakeRgb: '110,162,218',
    flakeAlphaScale: 0.85,
    puffRgb: '92,152,216',
    puffAlphaScale: 0.78,
    driftTopRgba: 'rgba(235,245,255,0.98)',
    driftBottomRgba: 'rgba(168,204,240,0.92)',
    driftStrokeRgba: 'rgba(92,152,216,0.38)'
  };
  const frostSpeckCache = new Map();
  const frostFernCache = new Map();
  const lruGet = (map, key) => {
    const val = map.get(key);
    if (val !== undefined) {
      map.delete(key);
      map.set(key, val);
    }
    return val;
  };
  const lruSet = (map, key, val) => {
    if (map.size >= 16) {
      const oldest = map.keys().next().value;
      if (oldest !== undefined) map.delete(oldest);
    }
    map.set(key, val);
  };
  const frostTargetFromTextLen = (len) => 1 - Math.min(1, Math.max(0, Number(len) || 0) / 24) * 0.94;
  const parseCornerRadius = (cs, prop) => {
    const v = cs ? Number.parseFloat(cs[prop]) : NaN;
    return Number.isFinite(v) && v > 0 ? v : 20;
  };
  function getFrostGeometry(seed, scale, cornerR) {
    const baseKey = `${seed}:${scale.toFixed(3)}`;
    let specks = lruGet(frostSpeckCache, baseKey);
    if (!specks) {
      const maxR = 175 * scale;
      const rng = mulberry32(seed);
      const count = Math.round(1300 * scale);
      specks = [];
      for (let i = 0; i < count; i++) {
        const d = Math.pow(rng(), 1.7) * maxR;
        const ang = (rng() * Math.PI) / 2;
        const p = rng();
        const big = rng() < 0.08;
        specks.push({
          x: Math.cos(ang) * d,
          y: Math.sin(ang) * d,
          d,
          baseAlpha: 0.05 + p * 0.3,
          size: big ? 1.4 : 0.8
        });
      }
      lruSet(frostSpeckCache, baseKey, specks);
    }
    const fernKey = `${baseKey}:${cornerR.toFixed(1)}`;
    let ferns = lruGet(frostFernCache, fernKey);
    if (!ferns) {
      const rng = mulberry32(seed + 99);
      const raw = [];
      for (let h = cornerR - 2; h < 150 * scale; h += 9 + rng() * 7) {
        raw.push({ x: h, y: 0, a: Math.PI / 2 + (rng() - 0.5) * 0.9, d: h });
      }
      for (let h = cornerR - 2; h < 84 * scale + 12; h += 9 + rng() * 7) {
        raw.push({ x: 0, y: h, a: (rng() - 0.5) * 0.9, d: h * 1.7 });
      }
      for (let h = 0; h < 2; h++) {
        const k = Math.PI + ((h + 0.5) / 2) * (Math.PI / 2);
        raw.push({
          x: cornerR + Math.cos(k) * cornerR,
          y: cornerR + Math.sin(k) * cornerR,
          a: k + Math.PI + (rng() - 0.5) * 0.4,
          d: 30 * scale
        });
      }
      ferns = raw.map((m, idx) => {
        const near = 1 - clamp01(m.d / (150 * scale));
        const len = (5 + 24 * Math.pow(near, 1.3)) * Math.pow(scale, 0.5) * (0.6 + rng() * 0.7);
        return {
          seed: seed * 13 + idx * 101,
          x: m.x,
          y: m.y,
          a: m.a,
          len,
          near,
          baseAlpha: 0.1 + 0.3 * near
        };
      });
      lruSet(frostFernCache, fernKey, ferns);
    }
    return { specks, ferns };
  }
  function drawFrostFern(ctx, seed, x0, y0, angle, len, depth, baseAlpha, progress) {
    if (progress <= 0 || len < 2.5) return;
    const rng = mulberry32(seed);
    const steps = Math.max(3, Math.round(len / 4.5));
    const stepLen = len / steps;
    let qx = x0;
    let qy = y0;
    let ang = angle;
    for (let d = 1; d <= steps; d++) {
      ang += (rng() - 0.5) * 0.16;
      const t = d / steps;
      const prevT = (d - 1) / steps;
      const u = rng();
      const c = rng();
      const nx = qx + Math.cos(ang) * stepLen;
      const ny = qy + Math.sin(ang) * stepLen;
      if (prevT < progress) {
        const segFrac = clamp01((progress - prevT) * steps);
        ctx.globalAlpha = clamp01(baseAlpha * (1 - t * 0.7));
        ctx.lineWidth = Math.max(0.45, (1.05 - depth * 0.28) * (1 - t * 0.45));
        ctx.beginPath();
        ctx.moveTo(qx, qy);
        ctx.lineTo(qx + (nx - qx) * segFrac, qy + (ny - qy) * segFrac);
        ctx.stroke();
        if ((depth < 1 || (depth < 2 && len > 13)) && d < steps && segFrac >= 1) {
          const subLen = len * 0.36 * (1 - t * 0.8) * (0.7 + u * 0.6);
          const subProg = clamp01(((progress - t) / (1 - t + 0.001)) * 1.15);
          const subSeed = (seed * 31 + d * 7) % 2147483000;
          drawFrostFern(ctx, subSeed + 1, nx, ny, ang + 0.95, subLen, depth + 1, baseAlpha * 0.8, subProg);
          drawFrostFern(ctx, subSeed + 2, nx, ny, ang - 0.95, subLen * (0.6 + c * 0.6), depth + 1, baseAlpha * 0.8, subProg);
        }
      }
      qx = nx;
      qy = ny;
    }
  }
  function drawFrostCorner(ctx, tx, ty, sx, sy, scale, seed, grow, cornerR, pal) {
    const rad = 175 * scale * (0.25 + 0.75 * grow);
    if (rad <= 1) return;
    const r = Math.max(1, Math.min(cornerR, rad));
    const geom = getFrostGeometry(seed, scale, r);
    ctx.save();
    ctx.translate(tx, ty);
    ctx.scale(sx, sy);
    const haze = ctx.createRadialGradient(0, 0, 0, 0, 0, rad);
    haze.addColorStop(0, `rgba(${pal.hazeRgb},${pal.hazeAlpha0 * grow})`);
    haze.addColorStop(0.45, `rgba(${pal.hazeRgb},${pal.hazeAlpha1 * grow})`);
    haze.addColorStop(1, `rgba(${pal.hazeRgb},0)`);
    ctx.fillStyle = haze;
    ctx.fillRect(0, 0, rad, rad);

    const maxSpeckA = 0.35 * pal.speckAlphaScale * grow;
    if (maxSpeckA > 0.002) {
      const buckets = [[], [], [], [], [], [], [], []];
      for (let i = 0; i < geom.specks.length; i++) {
        const sp = geom.specks[i];
        if (sp.d > rad) continue;
        const idx = Math.min(7, Math.floor((((1 - sp.d / rad) * sp.baseAlpha * pal.speckAlphaScale * grow) / maxSpeckA) * 8));
        if (idx >= 0) buckets[idx].push(sp);
      }
      ctx.fillStyle = `rgb(${pal.speckRgb})`;
      for (let b = 0; b < 8; b++) {
        const list = buckets[b];
        if (!list.length) continue;
        ctx.globalAlpha = clamp01(((b + 0.5) / 8) * maxSpeckA);
        for (let i = 0; i < list.length; i++) {
          const sp = list[i];
          ctx.fillRect(sp.x, sp.y, sp.size, sp.size);
        }
      }
    }

    ctx.strokeStyle = `rgb(${pal.fernRgb})`;
    for (let i = 0; i < geom.ferns.length; i++) {
      const f = geom.ferns[i];
      drawFrostFern(ctx, f.seed, f.x, f.y, f.a, f.len, 0, f.baseAlpha * pal.fernAlphaScale, clamp01(grow * 1.7 - (1 - f.near) * 0.7));
    }

    ctx.globalAlpha = 1;
    const rim = ctx.createRadialGradient(0, 0, 0, 0, 0, rad * 0.9);
    rim.addColorStop(0, `rgba(${pal.rimRgb},${pal.rimAlpha * grow})`);
    rim.addColorStop(1, `rgba(${pal.rimRgb},0)`);
    ctx.strokeStyle = rim;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(rad, 0.5);
    ctx.lineTo(r, 0.5);
    ctx.arc(r, r, Math.max(0.5, r - 0.5), -Math.PI / 2, Math.PI, true);
    ctx.lineTo(0.5, rad);
    ctx.stroke();
    ctx.restore();
  }
  function drawOfficialFrost(ctx, width, height, grow, topRightR, bottomLeftR, pal) {
    ctx.clearRect(0, 0, width, height);
    if (grow < 0.01 || width <= 0 || height <= 0) return;
    const scale = Math.min(1, (width * 0.92) / OFFICIAL_FROST_DENOM);
    if (scale <= 0) return;
    drawFrostCorner(ctx, width, 0, -1, 1, scale, 7, grow, topRightR, pal);
    drawFrostCorner(ctx, 0, height, 1, -1, 0.36 * scale, 23, grow, bottomLeftR, pal);
  }

  // Official Holiday Snow simulation (accumulating multi-sine ridge + R=26 rounded corner hug + flakes + puffs)
  function createOfficialSnowSim() {
    const rng = mulberry32(5);
    const flakes = [];
    const puffs = [];
    let width = 0;
    let height = 0;
    let ridge = { x: 0, y: 0, w: 0 };
    let ctxFrac = 0;
    let curH = new Float32Array(0);
    let targetH = new Float32Array(0);
    let cornerDrop = new Float32Array(0);
    let pathDirty = true;
    let cachedPath = null;
    let cachedGrad = null;
    let cachedGradCtx = null;
    let cachedGradPal = null;
    let cachedGradY = -1;

    const rebuildTargets = (len) => {
      const amp = 3.2 + 8.8 * Math.pow(clamp01(ctxFrac), 1.8);
      for (let i = 0; i < len; i++) {
        const taper = clamp01((Math.min(i, len - 1 - i) - 16) / 22);
        targetH[i] = Math.max(0.3, amp * (0.72 + 0.16 * Math.sin(i * 0.045 + 1) + 0.08 * Math.sin(i * 0.13 + 4) + 0.04 * Math.sin(i * 0.31))) * taper;
      }
    };
    const resetFlake = (fl, fromTop) => {
      fl.x = rng() * width;
      fl.y = fromTop ? -4 : rng() * Math.max(1, ridge.y);
      fl.vy = 13 + rng() * 16;
      fl.r = 0.6 + rng();
      fl.a = 0.35 + rng() * 0.5;
      fl.sw = 0.6 + rng() * 1.2;
      fl.ph = rng() * 6.28;
      return fl;
    };
    const spawnPuffs = (count, retain, scaleAll = false) => {
      const len = curH.length;
      if (len <= 24) return;
      for (let i = 0; i < len; i++) {
        if (scaleAll) {
          curH[i] *= retain;
        } else {
          const tgt = targetH[i];
          if (curH[i] > tgt) curH[i] = tgt + (curH[i] - tgt) * retain;
        }
      }
      pathDirty = true;
      for (let i = 0; i < count; i++) {
        const idx = 12 + Math.floor(rng() * (len - 24));
        puffs.push({
          x: ridge.x + idx,
          y: ridge.y + cornerDrop[idx] - curH[idx] - 1,
          vx: (rng() - 0.5) * 46,
          vy: -(8 + rng() * 30),
          life: 0,
          max: 0.7 + rng() * 0.6,
          r: 0.7 + rng() * 0.9
        });
      }
    };
    const depositAt = (idx, radius) => {
      const len = curH.length;
      if (len <= 32 || idx <= 8 || idx >= len - 8) return false;
      let changed = false;
      for (let d = -5; d <= 5; d++) {
        const n = idx + d;
        if (n >= 0 && n < len) {
          const cap = targetH[n] + 2.4 * clamp01((Math.min(n, len - 1 - n) - 16) / 22);
          const next = Math.min(cap, curH[n] + 0.3 * radius * Math.exp((-d * d) / 8));
          if (next > curH[n]) {
            curH[n] = next;
            changed = true;
          }
        }
      }
      if (changed) pathDirty = true;
      return changed;
    };

    return {
      resize(w, h, nextRidge) {
        width = w;
        height = h;
        ridge = nextRidge;
        const len = Math.max(2, Math.round(ridge.w));
        if (len !== curH.length) {
          curH = new Float32Array(len);
          targetH = new Float32Array(len);
          cornerDrop = new Float32Array(len);
          rebuildTargets(len);
          for (let i = 0; i < len; i++) {
            curH[i] = targetH[i];
            const edge = Math.min(i, len - 1 - i);
            if (edge >= 26) {
              cornerDrop[i] = 0;
            } else {
              const dx = 26 - edge;
              cornerDrop[i] = 26 - Math.sqrt(Math.max(0, 676 - dx * dx));
            }
          }
        }
        pathDirty = true;
        if (flakes.length === 0 && width > 0 && height > 0) {
          for (let i = 0; i < 44; i++) {
            flakes.push(resetFlake({ x: 0, y: 0, vy: 0, r: 0, a: 0, sw: 0, ph: 0 }, false));
          }
        }
      },
      setContextFraction(frac, opts) {
        const next = clamp01(frac);
        const prev = ctxFrac;
        const compacted = Boolean(opts && opts.compacted) || prev - next >= 0.15;
        ctxFrac = next;
        const len = curH.length;
        if (len > 0) {
          rebuildTargets(len);
          if (opts && opts.snap) {
            for (let i = 0; i < len; i++) curH[i] = targetH[i];
            pathDirty = true;
          } else if (compacted) {
            spawnPuffs(28, 0.15, true);
          }
        }
      },
      getContextFraction() { return ctxFrac; },
      getRidgeSurfaceOffset(hostRelX) {
        const len = curH.length;
        if (len <= 32) return { valid: false, drop: 0, height: 3.2 };
        const idx = Math.round(hostRelX + 5);
        if (idx < 16 || idx >= len - 16) return { valid: false, drop: 0, height: 3.2 };
        return { valid: true, drop: cornerDrop[idx], height: curH[idx], idx };
      },
      depositAtHostX(hostRelX, radius) {
        const idx = Math.round(hostRelX + 5);
        return depositAt(idx, radius);
      },
      puff(count, retain, scaleAll = false) { spawnPuffs(count, retain, scaleAll); },
      spawnPetKick(hostRelX, dir) {
        const len = curH.length;
        if (len <= 32) return;
        const idx = Math.max(16, Math.min(len - 17, Math.round(hostRelX + 5)));
        puffs.push({
          x: ridge.x + idx,
          y: ridge.y + cornerDrop[idx] - curH[idx] - 0.5,
          vx: -dir * (10 + rng() * 18) + (rng() - 0.5) * 10,
          vy: -(8 + rng() * 16),
          life: 0,
          max: 0.45 + rng() * 0.35,
          r: 0.65 + rng() * 0.65
        });
      },
      clearPuffs() { puffs.length = 0; },
      hasActivePuffs() { return puffs.length > 0; },
      stepAndDraw(ctx, timeSec, dt, pal, drawFlakes = true) {
        const len = curH.length;
        ctx.clearRect(0, 0, width, height);
        if (width <= 0 || height <= 0 || len <= 32) return;
        if (dt > 0) {
          const relax = Math.min(1, dt * 4);
          let moved = false;
          for (let i = 16; i < len - 16; i++) {
            const tgt = targetH[i];
            const maxH = tgt + 2.4 * clamp01((Math.min(i, len - 1 - i) - 16) / 22);
            if (curH[i] < tgt - 0.02) {
              curH[i] += (tgt - curH[i]) * relax;
              moved = true;
            } else if (curH[i] > maxH + 0.02) {
              curH[i] += (maxH - curH[i]) * relax;
              moved = true;
            }
          }
          if (moved) pathDirty = true;

          if (drawFlakes) {
            const activeCount = Math.min(flakes.length, Math.round(20 + 24 * Math.pow(clamp01(ctxFrac), 1.5)));
            ctx.fillStyle = `rgb(${pal.flakeRgb})`;
            for (let i = 0; i < activeCount; i++) {
              const fl = flakes[i];
              const prevY = fl.y;
              fl.y += fl.vy * dt;
              fl.x += Math.sin(timeSec * fl.sw + fl.ph) * 7 * dt;
              const j = Math.round(fl.x - ridge.x);
              if (j > 8 && j < len - 8) {
                const surfY = ridge.y + cornerDrop[j] - curH[j];
                if (prevY < surfY && fl.y >= surfY) {
                  depositAt(j, fl.r);
                  resetFlake(fl, true);
                  continue;
                }
              }
              if (fl.y > height + 4) resetFlake(fl, true);
              const alpha = fl.a * pal.flakeAlphaScale * clamp01(fl.y / 22) * (fl.y > ridge.y + 4 ? clamp01(1 - (fl.y - (ridge.y + 4)) / 18) : 1);
              if (alpha > 0.01) {
                ctx.globalAlpha = clamp01(alpha);
                ctx.beginPath();
                ctx.arc(fl.x, fl.y, fl.r, 0, Math.PI * 2);
                ctx.fill();
              }
            }
          }
        }

        if (dt > 0 && puffs.length > 0) {
          ctx.fillStyle = `rgb(${pal.puffRgb})`;
          for (let i = puffs.length - 1; i >= 0; i--) {
            const pf = puffs[i];
            pf.life += dt;
            if (pf.life > pf.max) {
              puffs.splice(i, 1);
              continue;
            }
            pf.vy += 70 * dt;
            pf.x += pf.vx * dt;
            pf.y += pf.vy * dt;
            ctx.globalAlpha = clamp01(pal.puffAlphaScale * (1 - pf.life / pf.max));
            ctx.beginPath();
            ctx.arc(pf.x, pf.y, pf.r, 0, Math.PI * 2);
            ctx.fill();
          }
        }

        ctx.globalAlpha = 1;
        if (pathDirty || !cachedPath) {
          const path = typeof Path2D === 'function' ? new Path2D() : null;
          if (path) {
            path.moveTo(ridge.x + 16, ridge.y + cornerDrop[16] + 0.6);
            for (let i = 16; i < len - 16; i++) {
              path.lineTo(ridge.x + i, ridge.y + cornerDrop[i] - curH[i]);
            }
            for (let i = len - 16 - 1; i >= 16; i--) {
              path.lineTo(ridge.x + i, ridge.y + cornerDrop[i] + 0.6);
            }
            path.closePath();
            cachedPath = path;
          }
          pathDirty = false;
        }
        if (!cachedGrad || cachedGradCtx !== ctx || cachedGradPal !== pal || cachedGradY !== ridge.y) {
          const grad = ctx.createLinearGradient(0, ridge.y - 12 - 2.4, 0, ridge.y + 3);
          grad.addColorStop(0, pal.driftTopRgba);
          grad.addColorStop(1, pal.driftBottomRgba);
          cachedGrad = grad;
          cachedGradCtx = ctx;
          cachedGradPal = pal;
          cachedGradY = ridge.y;
        }
        ctx.fillStyle = cachedGrad;
        if (cachedPath) {
          ctx.fill(cachedPath);
          if (pal.driftStrokeRgba) {
            ctx.strokeStyle = pal.driftStrokeRgba;
            ctx.lineWidth = 0.75;
            ctx.stroke(cachedPath);
          }
        } else {
          ctx.beginPath();
          ctx.moveTo(ridge.x + 16, ridge.y + cornerDrop[16] + 0.6);
          for (let i = 16; i < len - 16; i++) ctx.lineTo(ridge.x + i, ridge.y + cornerDrop[i] - curH[i]);
          for (let i = len - 16 - 1; i >= 16; i--) ctx.lineTo(ridge.x + i, ridge.y + cornerDrop[i] + 0.6);
          ctx.closePath();
          ctx.fill();
          if (pal.driftStrokeRgba) {
            ctx.strokeStyle = pal.driftStrokeRgba;
            ctx.lineWidth = 0.75;
            ctx.stroke();
          }
        }
      }
    };
  }

  let ambientMode = normalizeAmbient(getPrefs().ambient);
  let ambientScope = normalizeAmbientScope(getPrefs().ambientScope);
  let ambientBgCanvas = null;
  let ambientBgCtx = null;
  let ambientAnchorCard = null;
  let ambientTopHost = null;
  let ambientTopEdgeEl = null;
  let ambientCornersEl = null;
  let ambientFpCanvas = null;
  let ambientFpCtx = null;
  let ambientSnowCanvas = null;
  let ambientSnowCtx = null;
  let ambientSnowSim = null;
  let ambientSnowLastHostW = 0;
  let ambientFrostCanvas = null;
  let ambientFrostCtx = null;
  let ambientFrostW = 0;
  let ambientFrostH = 0;
  let ambientFrostTopRightR = 20;
  let ambientFrostBottomLeftR = 20;
  let ambientFrostGrow = 1;
  let ambientFrostTarget = 1;
  let ambientFrostDirty = true;
  let ambientLastTextLen = 0;
  let ambientLastTypePuffTs = 0;
  let ambientLastConvId = '';
  let ambientInputCleanups = [];
  let ambientParticles = [];
  let ambientFootprints = [];
  let ambientSparks = [];
  let ambientRafId = 0;
  let ambientLastTs = 0;
  let ambientResizeDirty = true;
  let ambientLastResizeCheckTs = 0;
  let ambientLastHostGeo = null;
  let ambientLastTextCheckTs = 0;
  let ambientCachedActors = [];
  let ambientActorsScannedAt = 0;
  let ambientFpCanvasWasDirty = false;
  let ambientObs = null;
  let ambientResizeObs = null;
  let ambientSyncTimer = null;
  let ambientDisposed = false;
  let ambientLastPaletteKey = '';
  let ambientZoneRect = { left: 0, top: 0, width: 0, height: 0, horizonY: 101, fullscreen: false };
  const petTrackMap = new WeakMap();

  function syncAmbientActiveAttr() {
    try {
      const html = document.documentElement;
      if (!html) return;
      if (ambientMode && ambientMode !== 'off') {
        if (html.getAttribute('data-ag-ambient-active') !== ambientMode) {
          html.setAttribute('data-ag-ambient-active', ambientMode);
        }
      } else if (html.hasAttribute('data-ag-ambient-active')) {
        html.removeAttribute('data-ag-ambient-active');
      }
    } catch (_) {}
  }

  function detectAmbientConvId() {
    return agDetectActiveConvId(false);
  }

  function readAmbientContextFraction() {
    const cid = detectAmbientConvId();
    try {
      const byId = window.__ag_metrics_by_id && typeof window.__ag_metrics_by_id === 'object' ? window.__ag_metrics_by_id : null;
      const last = window.__ag_last_metrics && typeof window.__ag_last_metrics === 'object' ? window.__ag_last_metrics : null;
      const p = (cid && byId && byId[cid]) || (last && (!cid || !last.cascadeId || String(last.cascadeId).toLowerCase() === cid) ? last : null);
      if (p) {
        if (typeof p.contextFraction === 'number' && Number.isFinite(p.contextFraction)) {
          return { cid, frac: clamp01(p.contextFraction) };
        }
        const m = String(p.tooltipHtml || p.inlineHtml || '').match(/\((\d{1,3})%\)/);
        if (m) return { cid, frac: clamp01(Number(m[1]) / 100) };
      }
      const nativeOv = document.querySelector('[data-testid="holiday-snow-overlay"][data-context-fraction]');
      if (nativeOv) {
        const nf = Number.parseFloat(nativeOv.getAttribute('data-context-fraction'));
        if (Number.isFinite(nf)) return { cid, frac: clamp01(nf) };
      }
    } catch (_) {}
    return { cid, frac: 0 };
  }

  function readComposerTextLength() {
    if (!ambientAnchorCard || !ambientAnchorCard.isConnected) return 0;
    try {
      const ed = ambientAnchorCard.querySelector('[data-lexical-editor="true"], [contenteditable="true"], textarea');
      if (!ed) return 0;
      if (ed.tagName === 'TEXTAREA' || ed.tagName === 'INPUT') return String(ed.value || '').length;
      const txt = String(ed.textContent || '').replace(/[\u200B\uFEFF\r\n]/g, '');
      return txt.length;
    } catch (_) {
      return 0;
    }
  }

  function handleComposerTextCheck() {
    if (ambientMode !== 'snow' || !ambientAnchorCard || !ambientAnchorCard.isConnected) return;
    const len = readComposerTextLength();
    if (len === ambientLastTextLen) return;
    const prev = ambientLastTextLen;
    ambientLastTextLen = len;
    const nextTarget = frostTargetFromTextLen(len);
    if (Math.abs(nextTarget - ambientFrostTarget) > 0.001) {
      ambientFrostTarget = nextTarget;
      const reduced = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (reduced && ambientFrostCanvas) {
        ambientFrostCanvas.style.transition = 'opacity 220ms ease';
        ambientFrostCanvas.style.opacity = ambientFrostTarget.toFixed(3);
      } else {
        ambientFrostDirty = true;
      }
    }
    const reduced = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!reduced && ambientSnowSim && !document.hidden) {
      const now = performance.now();
      if (len === 0 && prev >= 2) {
        ambientSnowSim.puff(22, 0.04);
      } else if (len > 0 && now - ambientLastTypePuffTs > 90) {
        ambientLastTypePuffTs = now;
        ambientSnowSim.puff(5, 0.74);
      }
    }
  }

  function detachComposerInputListeners() {
    while (ambientInputCleanups.length) {
      const fn = ambientInputCleanups.pop();
      try { fn(); } catch (_) {}
    }
  }

  function attachComposerInputListeners(card) {
    detachComposerInputListeners();
    if (!card || !card.isConnected) return;
    const onInput = () => handleComposerTextCheck();
    const onKeyUp = () => handleComposerTextCheck();
    card.addEventListener('input', onInput, true);
    card.addEventListener('keyup', onKeyUp, true);
    card.addEventListener('compositionend', onInput, true);
    ambientInputCleanups.push(() => {
      card.removeEventListener('input', onInput, true);
      card.removeEventListener('keyup', onKeyUp, true);
      card.removeEventListener('compositionend', onInput, true);
    });
  }

  function syncAmbientSnowContext(forceSnap = false) {
    if (!ambientSnowSim || ambientMode !== 'snow') return;
    const { cid, frac } = readAmbientContextFraction();
    const convChanged = Boolean(cid && ambientLastConvId && cid !== ambientLastConvId) || (!ambientLastConvId && Boolean(cid));
    ambientLastConvId = cid || ambientLastConvId;
    const reduced = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    ambientSnowSim.setContextFraction(frac, { snap: forceSnap || reduced || convChanged || document.hidden });
    if (reduced && ambientSnowCtx) {
      const t = getAmbientPalette();
      ambientSnowSim.stepAndDraw(ambientSnowCtx, 0, 0, t.snowOfficial, ambientScope === 'official');
    }
  }

  function computeAmbientZoneRect() {
    if (ambientScope === 'fullscreen') {
      const vw = window.innerWidth || 1200;
      const vh = window.innerHeight || 800;
      return { left: 0, top: 0, width: Math.max(1, vw), height: Math.max(1, vh), horizonY: vh, fullscreen: true };
    }
    if (!ambientAnchorCard || !ambientAnchorCard.isConnected) {
      return { left: 0, top: 0, width: 0, height: 0, horizonY: 101, fullscreen: false };
    }
    const cardRect = ambientAnchorCard.getBoundingClientRect();
    const topRef = (ambientTopHost && ambientTopHost.isConnected) ? ambientTopHost : ambientAnchorCard;
    const topRect = topRef.getBoundingClientRect();
    if (!cardRect || cardRect.width < 80 || !topRect || topRect.height < 8) {
      return { left: 0, top: 0, width: 0, height: 0, horizonY: 101, fullscreen: false };
    }
    let colLeft = 0;
    let colWidth = window.innerWidth || 1200;
    if (ambientScope === 'official') {
      colLeft = Math.max(0, Math.round(topRect.left - 16));
      colWidth = Math.round(topRect.width + 32);
    } else {
      let cur = topRef.parentElement;
      while (cur && cur !== document.body && cur !== document.documentElement) {
        const cr = cur.getBoundingClientRect();
        const parent = cur.parentElement;
        if (parent && cr && cr.width >= cardRect.width && cr.height >= 180) {
          let hasHorizSib = false;
          const sibs = parent.children || [];
          for (let i = 0; i < sibs.length; i++) {
            const sib = sibs[i];
            if (sib === cur || sib.nodeType !== 1) continue;
            const sr = sib.getBoundingClientRect();
            if (sr && sr.width >= 80 && sr.height >= 200 && (sr.right <= cr.left + 12 || sr.left >= cr.right - 12)) {
              hasHorizSib = true;
              break;
            }
          }
          if (hasHorizSib) {
            colLeft = Math.round(cr.left);
            colWidth = Math.round(cr.width);
            break;
          }
        }
        cur = parent;
      }
    }
    const zoneTop = Math.max(0, Math.round(topRect.top - 101));
    const horizonY = Math.max(24, Math.round(topRect.top - zoneTop));
    const zoneBottom = Math.min(window.innerHeight || 900, Math.round(cardRect.bottom + 8));
    const zoneHeight = Math.max(horizonY + 23, zoneBottom - zoneTop);
    return { left: colLeft, top: zoneTop, width: Math.max(1, colWidth), height: Math.max(124, zoneHeight), horizonY, fullscreen: false };
  }

  function getAmbientPalette() {
    const html = document.documentElement;
    const rawMode = html?.getAttribute?.('data-ag-theme-mode');
    const isLight = rawMode === 'light' || (rawMode !== 'dark' && !html?.classList?.contains?.('dark') && !document.body?.classList?.contains?.('dark'));
    const preset = html?.getAttribute?.('data-ag-preset') || 'native';
    const darkPreset = html?.getAttribute?.('data-ag-dark-preset') || 'onyx';
    if (isLight) {
      return {
        key: `light:${preset}`,
        mode: 'light',
        snowOfficial: OFFICIAL_SNOW_LIGHT,
        frostOfficial: OFFICIAL_FROST_LIGHT,
        snowColor: 'rgb(110,162,218)',
        snowCap: '#ebf5ff',
        snowShade: 'rgba(92,152,216,0.38)',
        frostStroke: 'rgba(62,118,182,0.42)',
        footprintMain: '#5e8fc2',
        accent: preset === 'morandi' ? '#C86D51' : (preset === 'absolutely' ? '#D97757' : '#3b82f6'),
        gold: '#f59e0b'
      };
    }
    return {
      key: `dark:${darkPreset}`,
      mode: 'dark',
      snowOfficial: OFFICIAL_SNOW_DARK,
      frostOfficial: OFFICIAL_FROST_DARK,
      snowColor: 'rgb(255,255,255)',
      snowCap: '#ffffff',
      snowShade: 'rgba(206,224,246,0.95)',
      frostStroke: 'rgba(226,240,255,0.42)',
      footprintMain: '#6d90b8',
      accent: darkPreset === 'onyx' ? '#76A7B5' : '#E28566',
      gold: '#fde68a'
    };
  }

  function findAmbientComposerCard() {
    const cards = document.querySelectorAll('[data-testid="agent-input-box"] .surface-composer-card, [id="antigravity.agentSidePanelInputBox"] .surface-composer-card, .surface-composer > .surface-composer-card');
    for (let i = 0; i < cards.length; i++) {
      const c = cards[i];
      if (!c || !c.isConnected) continue;
      if (c.closest('[data-testid="subagent-tab-conversation"], [data-testid="side-question-tab-conversation"]')) continue;
      const r = c.getBoundingClientRect();
      if (r && r.width > 80 && r.height > 20) return c;
    }
    return null;
  }

  function findAmbientTopHost(card) {
    if (!card || !card.isConnected) return card;
    const cardRect = card.getBoundingClientRect();
    if (!cardRect || cardRect.width < 80) return card;
    const composer = card.closest('[data-testid="agent-input-box"], [id="antigravity.agentSidePanelInputBox"], .surface-composer') || card.parentElement;
    const composerRect = (composer && composer.getBoundingClientRect) ? composer.getBoundingClientRect() : cardRect;
    const isValidTray = (el, refTop) => {
      if (!el || !el.isConnected || el === card || el.nodeType !== 1) return false;
      if (el.hasAttribute('hidden') || el.getAttribute('aria-hidden') === 'true') return false;
      if (el.classList && (el.classList.contains('surface-composer-card') || el.classList.contains('voice-glow-ring') || el.classList.contains('ag-cs-crab'))) return false;
      if (el.matches?.('[data-testid="autoscroll-viewport"], [data-testid="conversation-view"]') || el.querySelector?.('[data-testid="autoscroll-viewport"]')) return false;
      const r = el.getBoundingClientRect();
      if (!r || r.width < Math.max(120, cardRect.width * 0.45) || r.height < 22 || r.height > 260) return false;
      const cs = window.getComputedStyle ? window.getComputedStyle(el) : null;
      if (cs && (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity || '1') <= 0.01)) return false;
      if (r.bottom > refTop + 10 || refTop - r.bottom > 22) return false;
      if (Math.abs(r.left - cardRect.left) > 48) return false;
      return true;
    };
    let cur = composer;
    for (let depth = 0; cur && depth < 3; depth++) {
      let prev = cur.previousElementSibling;
      while (prev) {
        const pr = prev.getBoundingClientRect ? prev.getBoundingClientRect() : null;
        if (pr && pr.height >= 2) {
          if (isValidTray(prev, composerRect.top)) {
            const txt = String(prev.textContent || '');
            const looksLikeQueue = /排队发送消息|Queued|智能体完成工作后发送|佇列|代理完成後傳送/i.test(txt) || Boolean(prev.querySelector?.('button, [role="button"], [data-testid*="queue" i]'));
            if (looksLikeQueue) return prev;
          }
          break;
        }
        prev = prev.previousElementSibling;
      }
      cur = cur.parentElement;
    }
    if (composer && composer.children) {
      for (let i = 0; i < composer.children.length; i++) {
        const ch = composer.children[i];
        if (ch === card) break;
        if (isValidTray(ch, cardRect.top)) return composer;
      }
    }
    return card;
  }

  function makeAmbientParticle(eff, w, horizonY, randomY) {
    const maxFall = Math.max(120, (horizonY || 101) + 22);
    if (eff === 'snow') {
      return {
        x: Math.random() * (w || 900),
        y: randomY ? Math.random() * Math.max(1, (horizonY || 101) - 5) : -4,
        r: 0.6 + Math.random(),
        vy: 13 + Math.random() * 16,
        sw: 0.6 + Math.random() * 1.2,
        ph: Math.random() * 6.28,
        alpha: 0.35 + Math.random() * 0.5
      };
    }
    return {
      x: Math.random() * (w || 900),
      y: randomY ? Math.random() * maxFall : (eff === 'stardust' ? maxFall - 4 : -6),
      r: 2.1 + Math.random() * 2.1,
      vy: eff === 'stardust' ? -(0.22 + Math.random() * 0.34) : (0.32 + Math.random() * 0.54),
      vx: eff === 'sakura' ? (0.24 + Math.random() * 0.38) : (Math.random() - 0.5) * 0.28,
      phase: Math.random() * Math.PI * 2,
      rot: Math.random() * Math.PI * 2,
      vrot: (Math.random() - 0.5) * 0.032,
      alpha: 0.38 + Math.random() * 0.54,
      hue: Math.random()
    };
  }

  function resizeOfficialSnowAndFrost(forceRedraw = false) {
    if (ambientMode !== 'snow') return;
    const t = getAmbientPalette();
    const reduced = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (ambientTopHost && ambientTopHost.isConnected && ambientSnowCanvas) {
      const hostW = Math.round(ambientTopHost.clientWidth || ambientTopHost.getBoundingClientRect().width || 0);
      if (hostW > 0 && (hostW !== ambientSnowLastHostW || !ambientSnowCtx || forceRedraw)) {
        ambientSnowLastHostW = hostW;
        const cw = hostW + 32;
        ambientSnowCanvas.style.left = '-16px';
        ambientSnowCanvas.style.top = '-101px';
        ambientSnowCtx = setupHiDpiCanvas(ambientSnowCanvas, cw, 124);
        if (!ambientSnowSim) ambientSnowSim = createOfficialSnowSim();
        ambientSnowSim.resize(cw, 124, { x: 11, y: 96, w: hostW + 10 });
        syncAmbientSnowContext(true);
        if (ambientSnowCtx) {
          ambientSnowSim.stepAndDraw(ambientSnowCtx, 0, 0, t.snowOfficial, ambientScope === 'official');
        }
      }
    }
    if (ambientAnchorCard && ambientAnchorCard.isConnected && ambientFrostCanvas && ambientCornersEl) {
      const fw = Math.round(ambientCornersEl.clientWidth || ambientAnchorCard.clientWidth || 0);
      const fh = Math.round(ambientCornersEl.clientHeight || ambientAnchorCard.clientHeight || 0);
      if (fw > 0 && fh > 0) {
        const cs = typeof window.getComputedStyle === 'function' ? window.getComputedStyle(ambientAnchorCard) : null;
        const tr = parseCornerRadius(cs, 'borderTopRightRadius');
        const bl = parseCornerRadius(cs, 'borderBottomLeftRadius');
        if (fw !== ambientFrostW || fh !== ambientFrostH || tr !== ambientFrostTopRightR || bl !== ambientFrostBottomLeftR || !ambientFrostCtx || forceRedraw) {
          ambientFrostW = fw;
          ambientFrostH = fh;
          ambientFrostTopRightR = tr;
          ambientFrostBottomLeftR = bl;
          ambientFrostCtx = setupHiDpiCanvas(ambientFrostCanvas, fw, fh);
          ambientFrostDirty = true;
          if (ambientFrostCtx) {
            if (reduced) {
              ambientFrostCanvas.style.transition = 'opacity 220ms ease';
              ambientFrostCanvas.style.opacity = ambientFrostTarget.toFixed(3);
              drawOfficialFrost(ambientFrostCtx, fw, fh, 1, tr, bl, t.frostOfficial);
            } else {
              ambientFrostCanvas.style.transition = '';
              ambientFrostCanvas.style.opacity = '1';
              drawOfficialFrost(ambientFrostCtx, fw, fh, ambientFrostGrow, tr, bl, t.frostOfficial);
            }
            ambientFrostDirty = false;
          }
        }
      }
    }
  }

  function renderAmbientComposerDeco() {
    if (!ambientTopEdgeEl || !ambientCornersEl) return;
    const t = getAmbientPalette();
    ambientLastPaletteKey = t.key;
    const eff = ambientMode;
    ambientTopEdgeEl.setAttribute('data-mode', eff);
    ambientCornersEl.setAttribute('data-mode', eff);
    if (eff === 'snow') {
      if (!ambientSnowCanvas || !ambientSnowCanvas.isConnected) {
        ambientTopEdgeEl.innerHTML = '';
        ambientSnowCanvas = document.createElement('canvas');
        ambientSnowCanvas.id = 'ag-ambient-snow-drift-canvas';
        ambientSnowCanvas.setAttribute('aria-hidden', 'true');
        ambientSnowCanvas.setAttribute('data-ag-no-i18n', '1');
        ambientSnowCanvas.setAttribute('data-ag-no-ctx', '1');
        ambientSnowCanvas.setAttribute('data-ag-owned', '1');
        ambientTopEdgeEl.appendChild(ambientSnowCanvas);
        ambientSnowCtx = null;
        ambientSnowLastHostW = 0;
        if (!ambientSnowSim) ambientSnowSim = createOfficialSnowSim();
      }
      if (!ambientFrostCanvas || !ambientFrostCanvas.isConnected) {
        ambientCornersEl.innerHTML = '';
        ambientFrostCanvas = document.createElement('canvas');
        ambientFrostCanvas.id = 'ag-ambient-frost-canvas';
        ambientFrostCanvas.setAttribute('aria-hidden', 'true');
        ambientFrostCanvas.setAttribute('data-ag-no-i18n', '1');
        ambientFrostCanvas.setAttribute('data-ag-no-ctx', '1');
        ambientFrostCanvas.setAttribute('data-ag-owned', '1');
        ambientCornersEl.appendChild(ambientFrostCanvas);
        ambientFrostCtx = null;
        ambientFrostW = 0;
        ambientFrostH = 0;
        ambientLastTextLen = readComposerTextLength();
        ambientFrostTarget = frostTargetFromTextLen(ambientLastTextLen);
        ambientFrostGrow = ambientFrostTarget;
      }
      ambientFrostDirty = true;
      resizeOfficialSnowAndFrost(true);
    } else {
      ambientSnowCanvas = null;
      ambientSnowCtx = null;
      ambientSnowSim = null;
      ambientSnowLastHostW = 0;
      ambientFrostCanvas = null;
      ambientFrostCtx = null;
      ambientFrostW = 0;
      ambientFrostH = 0;
      if (eff === 'stardust') {
        ambientTopEdgeEl.innerHTML = `<div class="ag-ambient-aurora" style="background:linear-gradient(90deg,transparent 3%,${t.accent} 28%,${t.gold} 55%,${t.accent} 82%,transparent 97%);filter:blur(0.6px);"></div>`;
        const mkStar = (flip) => `<svg viewBox="0 0 120 80" style="width:100%;height:100%;display:block;${flip ? 'transform:scaleX(-1)' : ''}"><defs><radialGradient id="agAmbSg${flip}" cx="0%" cy="100%" r="80%"><stop offset="0%" stop-color="${t.accent}" stop-opacity="0.22"/><stop offset="100%" stop-color="${t.accent}" stop-opacity="0"/></radialGradient></defs><rect width="120" height="80" fill="url(#agAmbSg${flip})"/><circle cx="14" cy="64" r="1.4" fill="${t.gold}" opacity="0.8"/><circle cx="28" cy="54" r="1" fill="${t.accent}" opacity="0.75"/><circle cx="42" cy="70" r="1.2" fill="${t.gold}" opacity="0.65"/><path d="M22,67 L24,63 L26,67 Z" fill="${t.gold}" opacity="0.75"/></svg>`;
        ambientCornersEl.innerHTML = `<div class="ag-ambient-corner-l">${mkStar(0)}</div><div class="ag-ambient-corner-r">${mkStar(1)}</div>`;
      } else if (eff === 'sakura') {
        ambientTopEdgeEl.innerHTML = `<svg viewBox="0 0 640 16" preserveAspectRatio="none" style="width:100%;height:100%;display:block"><ellipse cx="48" cy="8" rx="6" ry="2.6" transform="rotate(-12 48 8)" fill="#f9a8d4" opacity="0.9"/><ellipse cx="140" cy="8.5" rx="5.5" ry="2.3" transform="rotate(14 140 8.5)" fill="#fbcfe8" opacity="0.88"/><ellipse cx="268" cy="8" rx="6.5" ry="2.5" transform="rotate(-8 268 8)" fill="#f472b6" opacity="0.75"/><ellipse cx="410" cy="8.5" rx="5" ry="2.2" transform="rotate(18 410 8.5)" fill="#f9a8d4" opacity="0.9"/><ellipse cx="536" cy="8" rx="6" ry="2.4" transform="rotate(-15 536 8)" fill="#fbcfe8" opacity="0.85"/></svg>`;
        const mkSak = (flip) => `<svg viewBox="0 0 120 80" style="width:100%;height:100%;display:block;${flip ? 'transform:scaleX(-1)' : ''}"><defs><radialGradient id="agAmbPkg${flip}" cx="0%" cy="100%" r="80%"><stop offset="0%" stop-color="#f472b6" stop-opacity="0.20"/><stop offset="100%" stop-color="#f472b6" stop-opacity="0"/></radialGradient></defs><rect width="120" height="80" fill="url(#agAmbPkg${flip})"/><ellipse cx="16" cy="66" rx="5" ry="2.5" transform="rotate(-24 16 66)" fill="#f9a8d4" opacity="0.65"/><ellipse cx="32" cy="72" rx="4" ry="2" transform="rotate(18 32 72)" fill="#fbcfe8" opacity="0.7"/></svg>`;
        ambientCornersEl.innerHTML = `<div class="ag-ambient-corner-l">${mkSak(0)}</div><div class="ag-ambient-corner-r">${mkSak(1)}</div>`;
      } else if (eff === 'autumn') {
        ambientTopEdgeEl.innerHTML = `<svg viewBox="0 0 640 16" preserveAspectRatio="none" style="width:100%;height:100%;display:block"><ellipse cx="72" cy="8.5" rx="6.5" ry="2.6" transform="rotate(-10 72 8.5)" fill="#e06d44" opacity="0.9"/><ellipse cx="196" cy="8" rx="5.5" ry="2.4" transform="rotate(16 196 8)" fill="#f59e0b" opacity="0.88"/><ellipse cx="352" cy="8.5" rx="6" ry="2.5" transform="rotate(-14 352 8.5)" fill="#d97757" opacity="0.88"/><ellipse cx="512" cy="8" rx="6.5" ry="2.4" transform="rotate(11 512 8)" fill="#f59e0b" opacity="0.82"/></svg>`;
        const mkAut = (flip) => `<svg viewBox="0 0 120 80" style="width:100%;height:100%;display:block;${flip ? 'transform:scaleX(-1)' : ''}"><defs><radialGradient id="agAmbAg${flip}" cx="0%" cy="100%" r="80%"><stop offset="0%" stop-color="#D97757" stop-opacity="0.22"/><stop offset="100%" stop-color="#D97757" stop-opacity="0"/></radialGradient></defs><rect width="120" height="80" fill="url(#agAmbAg${flip})"/><ellipse cx="18" cy="68" rx="5.5" ry="2.6" transform="rotate(-22 18 68)" fill="#e06d44" opacity="0.65"/><circle cx="38" cy="60" r="1.4" fill="#fbbf24" opacity="0.75"/></svg>`;
        ambientCornersEl.innerHTML = `<div class="ag-ambient-corner-l">${mkAut(0)}</div><div class="ag-ambient-corner-r">${mkAut(1)}</div>`;
      }
    }
  }

  function unmountAmbientComposer() {
    detachComposerInputListeners();
    if (ambientResizeObs) { try { ambientResizeObs.disconnect(); } catch (_) {} ambientResizeObs = null; }
    if (ambientBgCanvas && ambientScope !== 'fullscreen') { try { ambientBgCanvas.style.display = 'none'; } catch (_) {} }
    if (ambientTopEdgeEl) { try { ambientTopEdgeEl.remove(); } catch (_) {} ambientTopEdgeEl = null; }
    if (ambientCornersEl) { try { ambientCornersEl.remove(); } catch (_) {} ambientCornersEl = null; }
    if (ambientFpCanvas) { try { ambientFpCanvas.remove(); } catch (_) {} ambientFpCanvas = null; ambientFpCtx = null; }
    ambientSnowCanvas = null;
    ambientSnowCtx = null;
    ambientSnowSim = null;
    ambientSnowLastHostW = 0;
    ambientFrostCanvas = null;
    ambientFrostCtx = null;
    ambientFrostW = 0;
    ambientFrostH = 0;
    if (ambientTopHost && ambientTopHost !== ambientAnchorCard) {
      try { ambientTopHost.removeAttribute('data-ag-ambient-anchor'); } catch (_) {}
    }
    if (ambientAnchorCard) {
      try { ambientAnchorCard.removeAttribute('data-ag-ambient-anchor'); } catch (_) {}
      ambientAnchorCard = null;
    }
    ambientTopHost = null;
    ambientFootprints = [];
    ambientSparks = [];
    ambientCachedActors = [];
    ambientActorsScannedAt = 0;
    ambientFpCanvasWasDirty = false;
    ambientLastHostGeo = null;
  }

  function unmountAllAmbient() {
    if (ambientRafId) { cancelAnimationFrame(ambientRafId); ambientRafId = 0; }
    if (ambientBgCanvas) { try { ambientBgCanvas.remove(); } catch (_) {} ambientBgCanvas = null; ambientBgCtx = null; }
    unmountAmbientComposer();
    ambientParticles = [];
    try { document.documentElement?.removeAttribute?.('data-ag-ambient-active'); } catch (_) {}
  }

  function resizeAmbientCanvases() {
    ambientResizeDirty = false;
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    const hideBgForOfficialSnow = ambientMode === 'snow' && ambientScope === 'official';
    if (ambientBgCanvas && ambientBgCtx) {
      if (hideBgForOfficialSnow) {
        if (ambientBgCanvas.style.display !== 'none') ambientBgCanvas.style.display = 'none';
      } else {
        const zr = computeAmbientZoneRect();
        ambientZoneRect = zr;
        if (zr.width <= 0 || zr.height <= 0) {
          if (ambientBgCanvas.style.display !== 'none') ambientBgCanvas.style.display = 'none';
        } else {
          if (ambientBgCanvas.style.display !== 'block') ambientBgCanvas.style.display = 'block';
          const lPx = zr.left + 'px', tPx = zr.top + 'px', wPx = zr.width + 'px', hPx = zr.height + 'px';
          if (ambientBgCanvas.style.left !== lPx) ambientBgCanvas.style.left = lPx;
          if (ambientBgCanvas.style.top !== tPx) ambientBgCanvas.style.top = tPx;
          if (ambientBgCanvas.style.width !== wPx) ambientBgCanvas.style.width = wPx;
          if (ambientBgCanvas.style.height !== hPx) ambientBgCanvas.style.height = hPx;
          if (ambientBgCanvas.width !== Math.floor(zr.width * dpr) || ambientBgCanvas.height !== Math.floor(zr.height * dpr)) {
            ambientBgCanvas.width = Math.max(1, Math.floor(zr.width * dpr));
            ambientBgCanvas.height = Math.max(1, Math.floor(zr.height * dpr));
            ambientBgCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
          }
        }
      }
    }
    if (ambientMode === 'snow') {
      resizeOfficialSnowAndFrost(false);
    }
    if (ambientFpCanvas && ambientFpCtx && ambientTopHost && ambientTopHost.isConnected) {
      const r = ambientTopHost.getBoundingClientRect();
      const fw = Math.max(1, Math.floor(r.width));
      const fh = 26;
      if (ambientFpCanvas.width !== Math.floor(fw * dpr) || ambientFpCanvas.height !== Math.floor(fh * dpr)) {
        ambientFpCanvas.width = Math.max(1, Math.floor(fw * dpr));
        ambientFpCanvas.height = Math.max(1, Math.floor(fh * dpr));
        ambientFpCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
      }
    }
  }

  function mountAmbientComposer() {
    const card = findAmbientComposerCard();
    if (!card) { unmountAmbientComposer(); return; }
    const nextTopHost = findAmbientTopHost(card) || card;
    let needsResizeObserve = false;
    if (ambientAnchorCard !== card || !ambientCornersEl?.isConnected) {
      unmountAmbientComposer();
      ambientAnchorCard = card;
      card.setAttribute('data-ag-ambient-anchor', '1');
      ambientCornersEl = document.createElement('div');
      ambientCornersEl.id = 'ag-ambient-corners';
      ambientCornersEl.setAttribute('aria-hidden', 'true');
      ambientCornersEl.setAttribute('data-ag-no-i18n', '1');
      ambientCornersEl.setAttribute('data-ag-no-ctx', '1');
      ambientCornersEl.setAttribute('data-ag-owned', '1');
      card.appendChild(ambientCornersEl);
      attachComposerInputListeners(card);
      needsResizeObserve = true;
    }
    if (ambientTopHost !== nextTopHost || !ambientTopEdgeEl?.isConnected || !ambientFpCanvas?.isConnected) {
      if (ambientTopEdgeEl) { try { ambientTopEdgeEl.remove(); } catch (_) {} ambientTopEdgeEl = null; }
      if (ambientFpCanvas) { try { ambientFpCanvas.remove(); } catch (_) {} ambientFpCanvas = null; ambientFpCtx = null; }
      ambientSnowCanvas = null;
      ambientSnowCtx = null;
      ambientSnowLastHostW = 0;
      if (ambientTopHost && ambientTopHost !== ambientAnchorCard) {
        try { ambientTopHost.removeAttribute('data-ag-ambient-anchor'); } catch (_) {}
      }
      ambientTopHost = nextTopHost;
      ambientTopHost.setAttribute('data-ag-ambient-anchor', '1');

      ambientTopEdgeEl = document.createElement('div');
      ambientTopEdgeEl.id = 'ag-ambient-top-edge';
      ambientTopEdgeEl.setAttribute('aria-hidden', 'true');
      ambientTopEdgeEl.setAttribute('data-ag-no-i18n', '1');
      ambientTopEdgeEl.setAttribute('data-ag-no-ctx', '1');
      ambientTopEdgeEl.setAttribute('data-ag-owned', '1');
      ambientTopHost.appendChild(ambientTopEdgeEl);

      ambientFpCanvas = document.createElement('canvas');
      ambientFpCanvas.id = 'ag-ambient-footprints-canvas';
      ambientFpCanvas.setAttribute('aria-hidden', 'true');
      ambientFpCanvas.setAttribute('data-ag-no-i18n', '1');
      ambientFpCanvas.setAttribute('data-ag-no-ctx', '1');
      ambientFpCanvas.setAttribute('data-ag-owned', '1');
      ambientTopHost.appendChild(ambientFpCanvas);
      ambientFpCtx = typeof ambientFpCanvas.getContext === 'function' ? ambientFpCanvas.getContext('2d') : null;
      ambientFootprints = [];
      ambientSparks = [];
      needsResizeObserve = true;
      renderAmbientComposerDeco();
      resizeAmbientCanvases();
    }
    if (needsResizeObserve && typeof ResizeObserver === 'function') {
      if (ambientResizeObs) { try { ambientResizeObs.disconnect(); } catch (_) {} }
      ambientResizeObs = new ResizeObserver(() => {
        if (!ambientDisposed && ambientMode !== 'off') {
          ambientResizeDirty = true;
          resizeAmbientCanvases();
        }
      });
      if (ambientAnchorCard) ambientResizeObs.observe(ambientAnchorCard);
      if (ambientTopHost && ambientTopHost !== ambientAnchorCard) ambientResizeObs.observe(ambientTopHost);
    }
  }

  function tickAmbient(ts) {
    ambientRafId = 0;
    if (ambientDisposed || ambientMode === 'off' || document.hidden) return;
    const minFrameMs = (typeof document.hasFocus === 'function' && !document.hasFocus()) ? 44 : 26;
    if (ambientLastTs > 0 && ts - ambientLastTs < minFrameMs) {
      ambientRafId = requestAnimationFrame(tickAmbient);
      return;
    }
    const dtMs = ambientLastTs > 0 ? Math.min(100, ts - ambientLastTs) : 16;
    const dtSec = dtMs / 1000;
    ambientLastTs = ts;
    const t = getAmbientPalette();
    if (t.key !== ambientLastPaletteKey) renderAmbientComposerDeco();

    const eff = ambientMode;
    const hostRect = (ambientTopHost && ambientTopHost.isConnected) ? ambientTopHost.getBoundingClientRect() : null;
    if (hostRect) {
      if (
        !ambientLastHostGeo ||
        Math.abs(hostRect.left - ambientLastHostGeo.left) >= 1 ||
        Math.abs(hostRect.top - ambientLastHostGeo.top) >= 1 ||
        Math.abs(hostRect.width - ambientLastHostGeo.width) >= 1 ||
        Math.abs(hostRect.bottom - ambientLastHostGeo.bottom) >= 1
      ) {
        ambientLastHostGeo = { left: hostRect.left, top: hostRect.top, width: hostRect.width, height: hostRect.height, bottom: hostRect.bottom };
        ambientResizeDirty = true;
      }
    } else if (ambientLastHostGeo) {
      ambientLastHostGeo = null;
      ambientResizeDirty = true;
    }
    if (ambientResizeDirty || ts - ambientLastResizeCheckTs >= 1200) {
      ambientLastResizeCheckTs = ts;
      resizeAmbientCanvases();
    }

    if (eff === 'snow') {
      // Throttled fallback check for programmatic clears / send resets (input/keyup already handle immediate response)
      if (ts - ambientLastTextCheckTs >= 400) {
        ambientLastTextCheckTs = ts;
        handleComposerTextCheck();
      }

      // 1. Official Procedural Corner Frost melt / regrow interpolation
      if (ambientFrostCtx && ambientFrostW > 0 && ambientFrostH > 0) {
        const diff = ambientFrostTarget - ambientFrostGrow;
        if (Math.abs(diff) > 0.003) {
          ambientFrostGrow += diff * Math.min(1, Math.min(0.05, dtSec) * (diff > 0 ? 1.1 : 3.4));
          drawOfficialFrost(ambientFrostCtx, ambientFrostW, ambientFrostH, ambientFrostGrow, ambientFrostTopRightR, ambientFrostBottomLeftR, t.frostOfficial);
          ambientFrostDirty = false;
        } else if (ambientFrostDirty || ambientFrostGrow !== ambientFrostTarget) {
          ambientFrostGrow = ambientFrostTarget;
          drawOfficialFrost(ambientFrostCtx, ambientFrostW, ambientFrostH, ambientFrostGrow, ambientFrostTopRightR, ambientFrostBottomLeftR, t.frostOfficial);
          ambientFrostDirty = false;
        }
      }

      // 2. Official Snow Drift + Snowflakes (official scope draws flakes directly on drift canvas; column/fullscreen draws flakes on bg canvas and deposits onto drift)
      const useOfficialSingleCanvas = ambientScope === 'official';
      if (ambientSnowSim && ambientSnowCtx) {
        ambientSnowSim.stepAndDraw(ambientSnowCtx, ts / 1000, dtSec, t.snowOfficial, useOfficialSingleCanvas);
      }
      if (!useOfficialSingleCanvas && ambientBgCanvas && ambientBgCtx) {
        const zr = ambientZoneRect;
        const w = zr.width || 0;
        const h = zr.height || 0;
        const hy = zr.horizonY || 101;
        if (w > 0 && h > 0) {
          ambientBgCtx.clearRect(0, 0, w, h);
          const sp = t.snowOfficial;
          const ctxFrac = ambientSnowSim ? ambientSnowSim.getContextFraction() : 0;
          const baseCount = Math.round(20 + 24 * Math.pow(clamp01(ctxFrac), 1.5));
          const refW = hostRect && hostRect.width > 80 ? (hostRect.width + 32) : 640;
          const areaScale = zr.fullscreen
            ? Math.min(2.6, Math.max(1.2, (w * h) / (refW * 320)))
            : Math.min(1.8, Math.max(1.0, w / refW));
          const activeCount = Math.min(ambientParticles.length, Math.max(18, Math.round(baseCount * areaScale)));
          const timeSec = ts / 1000;
          const maxFall = zr.fullscreen ? h + 14 : (hy + 23);
          ambientBgCtx.fillStyle = `rgb(${sp.flakeRgb})`;
          for (let i = 0; i < activeCount; i++) {
            const p = ambientParticles[i];
            const prevY = p.y;
            p.y += p.vy * dtSec;
            p.x += Math.sin(timeSec * p.sw + p.ph) * 7 * dtSec;
            // Deposit onto official snow drift when crossing top of composer
            if (hostRect && ambientSnowSim) {
              const sx = zr.left + p.x;
              const sy = zr.top + p.y;
              const prevSy = zr.top + prevY;
              const relHostX = sx - hostRect.left;
              if (relHostX > 3 && relHostX < hostRect.width - 3) {
                const surf = ambientSnowSim.getRidgeSurfaceOffset(relHostX);
                if (surf.valid) {
                  const surfScreenY = hostRect.top - 5 + surf.drop - surf.height;
                  if (prevSy < surfScreenY && sy >= surfScreenY) {
                    ambientSnowSim.depositAtHostX(relHostX, p.r);
                    ambientParticles[i] = makeAmbientParticle('snow', w, hy, false);
                    continue;
                  }
                }
              }
            }
            if (p.y > maxFall || p.x > w + 12 || p.x < -12) {
              ambientParticles[i] = makeAmbientParticle('snow', w, hy, false);
              continue;
            }
            const fadeTop = clamp01(p.y / 22);
            const fadeBot = zr.fullscreen ? 1 : (p.y > hy - 1 ? clamp01(1 - (p.y - (hy - 1)) / 18) : 1);
            const alpha = p.alpha * sp.flakeAlphaScale * fadeTop * fadeBot;
            if (alpha > 0.01) {
              ambientBgCtx.globalAlpha = clamp01(alpha);
              ambientBgCtx.beginPath();
              ambientBgCtx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
              ambientBgCtx.fill();
            }
          }
          ambientBgCtx.globalAlpha = 1;
        }
      }
    } else if (ambientBgCanvas && ambientBgCtx) {
      const zr = ambientZoneRect;
      const w = zr.width || 0;
      const h = zr.height || 0;
      const hy = zr.horizonY || 101;
      if (w > 0 && h > 0) {
        ambientBgCtx.clearRect(0, 0, w, h);
        const maxFall = zr.fullscreen ? h + 14 : (hy + 23);
        const stepScale = dtMs / 16.67;
        for (let i = 0; i < ambientParticles.length; i++) {
          const p = ambientParticles[i];
          p.phase += 0.018 * stepScale;
          p.x += (p.vx + Math.sin(p.phase) * 0.24) * stepScale;
          p.y += p.vy * stepScale;
          p.rot += p.vrot * stepScale;
          if (eff === 'stardust' && p.y < -8) ambientParticles[i] = makeAmbientParticle(eff, w, hy, false);
          else if (eff !== 'stardust' && (p.y > maxFall || p.x > w + 16 || p.x < -16)) ambientParticles[i] = makeAmbientParticle(eff, w, hy, false);

          const edgeFade = zr.fullscreen
            ? Math.min(1, Math.max(0, p.y / 22))
            : (Math.min(1, Math.max(0, p.y / 22)) * (p.y > hy + 4 ? Math.max(0, 1 - (p.y - (hy + 4)) / 18) : 1));
          if (edgeFade <= 0.01) continue;
          ambientBgCtx.save();
          if (eff === 'stardust') {
            const pulse = 0.45 + 0.55 * Math.abs(Math.sin(p.phase * 1.3));
            const col = p.hue > 0.45 ? t.gold : t.accent;
            ambientBgCtx.fillStyle = col;
            ambientBgCtx.globalAlpha = p.alpha * pulse * edgeFade;
            ambientBgCtx.beginPath();
            ambientBgCtx.arc(p.x, p.y, p.r * 0.65, 0, Math.PI * 2);
            ambientBgCtx.fill();
            ambientBgCtx.globalAlpha = p.alpha * pulse * edgeFade * 0.24;
            ambientBgCtx.beginPath();
            ambientBgCtx.arc(p.x, p.y, p.r * 1.85, 0, Math.PI * 2);
            ambientBgCtx.fill();
          } else if (eff === 'sakura') {
            ambientBgCtx.translate(p.x, p.y);
            ambientBgCtx.rotate(p.rot);
            ambientBgCtx.fillStyle = p.hue > 0.5 ? '#f9a8d4' : '#fbcfe8';
            ambientBgCtx.globalAlpha = p.alpha * edgeFade * 0.9;
            const sz = p.r * 1.35;
            ambientBgCtx.beginPath();
            ambientBgCtx.moveTo(0, -sz * 0.55);
            ambientBgCtx.quadraticCurveTo(sz, -sz * 0.65, sz, 0);
            ambientBgCtx.quadraticCurveTo(sz, sz * 0.65, 0, sz * 0.55);
            ambientBgCtx.quadraticCurveTo(-sz * 0.9, sz * 0.5, -sz * 0.7, 0);
            ambientBgCtx.quadraticCurveTo(-sz * 0.9, -sz * 0.5, 0, -sz * 0.55);
            ambientBgCtx.fill();
          } else if (eff === 'autumn') {
            ambientBgCtx.translate(p.x, p.y);
            ambientBgCtx.rotate(p.rot);
            ambientBgCtx.fillStyle = p.hue > 0.6 ? '#f59e0b' : (p.hue > 0.25 ? '#e06d44' : '#D97757');
            ambientBgCtx.globalAlpha = p.alpha * edgeFade * 0.9;
            const sz = p.r * 1.4;
            ambientBgCtx.beginPath();
            ambientBgCtx.moveTo(-sz, 0);
            ambientBgCtx.quadraticCurveTo(0, -sz * 0.85, sz, 0);
            ambientBgCtx.quadraticCurveTo(0, sz * 0.85, -sz, 0);
            ambientBgCtx.fill();
          }
          ambientBgCtx.restore();
        }
      }
    }

    // Track real pixel pets (.ag-v2-mascot-actor & mini crabs) and stamp footprints on ambientTopHost
    if (ambientTopHost && ambientTopHost.isConnected && ambientFpCanvas && ambientFpCtx && hostRect) {
      const fw = Math.max(1, hostRect.width);
      if (ts - ambientActorsScannedAt >= 260) {
        ambientActorsScannedAt = ts;
        ambientCachedActors = Array.from(
          ambientTopHost.querySelectorAll('.ag-cs-dual-stage .ag-v2-mascot-actor, .ag-cs-dual-stage .ag-v2-mini-crab-canvas')
        );
      } else if (ambientCachedActors.length > 0) {
        ambientCachedActors = ambientCachedActors.filter((el) => el && el.isConnected);
      }
      const actors = ambientCachedActors;
      const hasWork = actors.length > 0 || ambientFootprints.length > 0 || ambientSparks.length > 0;
      if (!hasWork && !ambientFpCanvasWasDirty) {
        // Skip empty footprint clearRect/loop
      } else {
        ambientFpCtx.clearRect(0, 0, fw, 26);
        ambientFpCanvasWasDirty = false;
        for (let i = 0; i < actors.length; i++) {
          const act = actors[i];
          const ar = act.getBoundingClientRect();
          if (!ar || ar.width < 12 || Math.abs(ar.bottom - hostRect.top) > 30) continue;
          const relX = ar.left + ar.width * 0.5 - hostRect.left;
          if (relX < 6 || relX > fw - 6) continue;
          let tr = petTrackMap.get(act);
          if (!tr) {
            tr = { lastX: relX, parity: 0 };
            petTrackMap.set(act, tr);
          } else if (Math.abs(relX - tr.lastX) >= 11) {
            const dir = relX >= tr.lastX ? 1 : -1;
            tr.lastX = relX;
            tr.parity = 1 - tr.parity;
            let fy = 15 + tr.parity * 2;
            if (eff === 'snow' && ambientSnowSim) {
              const surf = ambientSnowSim.getRidgeSurfaceOffset(relX);
              if (surf.valid) {
                fy = Math.max(3, Math.min(20, Math.round(11 + surf.drop - surf.height * 0.55) + tr.parity));
                if (Math.random() < 0.65) ambientSnowSim.spawnPetKick(relX, dir);
              }
            }
            ambientFootprints.push({ x: relX, y: fy, dir, life: 1.0 });
            if (eff !== 'snow' && Math.random() < 0.6) {
              ambientSparks.push({
                x: relX,
                y: fy,
                vx: -dir * (0.25 + Math.random() * 0.5),
                vy: -(0.3 + Math.random() * 0.55),
                life: 1.0,
                color: eff === 'sakura' ? '#f9a8d4' : (eff === 'stardust' ? t.gold : '#f59e0b')
              });
            }
          }
        }

        for (let i = ambientFootprints.length - 1; i >= 0; i--) {
          const fp = ambientFootprints[i];
          fp.life -= dtMs / 3600;
          if (fp.life <= 0) { ambientFootprints.splice(i, 1); continue; }
          const a = Math.min(1, fp.life * 1.25);
          ambientFpCtx.save();
          if (eff === 'snow') {
            ambientFpCtx.globalAlpha = a * 0.72;
            ambientFpCtx.fillStyle = t.footprintMain;
            ambientFpCtx.fillRect(Math.round(fp.x), Math.round(fp.y), 3, 2);
            ambientFpCtx.fillRect(Math.round(fp.x + (fp.dir > 0 ? 3 : -2)), Math.round(fp.y - 1), 2, 1);
            ambientFpCtx.fillStyle = '#ffffff';
            ambientFpCtx.globalAlpha = a * 0.42;
            ambientFpCtx.fillRect(Math.round(fp.x), Math.round(fp.y + 2), 3, 1);
          } else if (eff === 'stardust') {
            ambientFpCtx.globalAlpha = a * 0.85;
            ambientFpCtx.fillStyle = t.gold;
            ambientFpCtx.fillRect(Math.round(fp.x), Math.round(fp.y), 3, 2);
            ambientFpCtx.globalAlpha = a * 0.45;
            ambientFpCtx.fillStyle = t.accent;
            ambientFpCtx.fillRect(Math.round(fp.x - 1), Math.round(fp.y - 1), 5, 1);
          } else if (eff === 'sakura') {
            ambientFpCtx.globalAlpha = a * 0.82;
            ambientFpCtx.fillStyle = '#f472b6';
            ambientFpCtx.fillRect(Math.round(fp.x), Math.round(fp.y), 3, 2);
            ambientFpCtx.fillStyle = '#fbcfe8';
            ambientFpCtx.fillRect(Math.round(fp.x + 2), Math.round(fp.y - 1), 2, 1);
          } else {
            ambientFpCtx.globalAlpha = a * 0.85;
            ambientFpCtx.fillStyle = '#f59e0b';
            ambientFpCtx.fillRect(Math.round(fp.x), Math.round(fp.y), 3, 2);
            ambientFpCtx.fillStyle = '#D97757';
            ambientFpCtx.fillRect(Math.round(fp.x - 1), Math.round(fp.y + 1), 2, 1);
          }
          ambientFpCtx.restore();
          ambientFpCanvasWasDirty = true;
        }

        for (let i = ambientSparks.length - 1; i >= 0; i--) {
          const s = ambientSparks[i];
          const stepScale = dtMs / 16.67;
          s.x += s.vx * stepScale;
          s.y += s.vy * stepScale;
          s.life -= 0.036 * stepScale;
          if (s.life <= 0) { ambientSparks.splice(i, 1); continue; }
          ambientFpCtx.globalAlpha = s.life * 0.85;
          ambientFpCtx.fillStyle = s.color;
          ambientFpCtx.fillRect(Math.round(s.x), Math.round(s.y), 2, 2);
          ambientFpCanvasWasDirty = true;
        }
        ambientFpCtx.globalAlpha = 1;
      }
    }

    ambientRafId = requestAnimationFrame(tickAmbient);
  }

  function syncAmbientEffect(forceReinit = false) {
    if (ambientDisposed) return;
    const eff = ambientMode;
    syncAmbientActiveAttr();
    if (eff === 'off') {
      unmountAllAmbient();
      return;
    }
    if (!ambientBgCanvas && document.body) {
      ambientBgCanvas = document.createElement('canvas');
      ambientBgCanvas.id = 'ag-ambient-bg-canvas';
      ambientBgCanvas.setAttribute('aria-hidden', 'true');
      ambientBgCanvas.setAttribute('data-ag-no-i18n', '1');
      ambientBgCanvas.setAttribute('data-ag-no-ctx', '1');
      ambientBgCanvas.setAttribute('data-ag-owned', '1');
      document.body.appendChild(ambientBgCanvas);
      ambientBgCtx = typeof ambientBgCanvas.getContext === 'function' ? ambientBgCanvas.getContext('2d') : null;
      resizeAmbientCanvases();
      forceReinit = true;
    }
    mountAmbientComposer();
    renderAmbientComposerDeco();
    resizeAmbientCanvases();
    if (eff === 'snow') syncAmbientSnowContext(forceReinit);
    if (forceReinit || !ambientParticles.length) {
      const cnt = eff === 'snow' ? 110 : (AMBIENT_COUNTS[eff] || 28);
      const w = ambientZoneRect.width || window.innerWidth || 900;
      const hy = ambientZoneRect.horizonY || 101;
      ambientParticles = Array.from({ length: cnt }, () => makeAmbientParticle(eff, w, hy, true));
      ambientFootprints = [];
      ambientSparks = [];
    }
    const reduced = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!reduced && !ambientRafId && !document.hidden) {
      ambientLastTs = 0;
      ambientRafId = requestAnimationFrame(tickAmbient);
    }
  }

  function scheduleAmbientSync() {
    if (ambientDisposed || ambientSyncTimer || ambientMode === 'off') return;
    ambientSyncTimer = setTimeout(() => {
      ambientSyncTimer = null;
      mountAmbientComposer();
      ambientResizeDirty = true;
      ambientActorsScannedAt = 0;
      if (ambientMode === 'snow') syncAmbientSnowContext(false);
    }, 220);
  }

  const onAmbientPrefsSync = (ev) => {
    try {
      const p = typeof ev.detail === 'string' ? JSON.parse(ev.detail) : ev.detail;
      const cur = getPrefs();
      const next = normalizeAmbient(p && typeof p.ambient === 'string' ? p.ambient : cur.ambient);
      const nextScope = normalizeAmbientScope(p && typeof p.ambientScope === 'string' ? p.ambientScope : cur.ambientScope);
      if (next !== ambientMode || nextScope !== ambientScope) {
        ambientMode = next;
        ambientScope = nextScope;
        syncAmbientEffect(true);
      }
    } catch (_) {}
  };
  const onAmbientMetricsSync = () => {
    if (ambientMode === 'snow' && !ambientDisposed) {
      syncAmbientSnowContext(false);
    }
  };
  const onAmbientVisibility = () => {
    if (!document.hidden && ambientMode !== 'off' && !ambientRafId && !ambientDisposed) {
      ambientLastTs = 0;
      const reduced = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (!reduced) ambientRafId = requestAnimationFrame(tickAmbient);
    } else if (document.hidden && ambientSnowSim) {
      ambientSnowSim.clearPuffs();
    }
  };
  const onAmbientResize = () => {
    if (ambientMode !== 'off') {
      ambientResizeDirty = true;
      resizeAmbientCanvases();
    }
  };
  document.addEventListener('__ag_v10_addon_prefs_sync', onAmbientPrefsSync);
  document.addEventListener('__ag_v10_metrics_sync', onAmbientMetricsSync);
  document.addEventListener('visibilitychange', onAmbientVisibility);
  window.addEventListener('resize', onAmbientResize);

  if (typeof MutationObserver === 'function' && document.body) {
    ambientObs = new MutationObserver((muts) => {
      if (ambientMode === 'off') return;
      for (let i = 0; i < muts.length; i++) {
        const m = muts[i];
        if (m.type === 'attributes') {
          if (m.target === document.documentElement || m.target === document.body) {
            renderAmbientComposerDeco();
            return;
          }
        }
        const t = m.target;
        if (t && typeof t.closest === 'function' && t.closest('#ag-ambient-top-edge, #ag-ambient-corners, #ag-ambient-footprints-canvas, .ag-cs-crab, [data-testid="autoscroll-viewport"], [data-markdown-root], pre, code, .monaco-editor, .xterm')) continue;
        if (
          ambientAnchorCard?.isConnected &&
          ambientTopHost?.isConnected &&
          t &&
          t.nodeType === 1 &&
          !ambientAnchorCard.contains(t) &&
          !ambientTopHost.contains(t) &&
          t !== ambientAnchorCard.parentElement &&
          t !== ambientTopHost.parentElement
        ) {
          let maybeRelevant = false;
          const added = m.addedNodes;
          for (let j = 0; j < added.length; j++) {
            const n = added[j];
            if (!n || n.nodeType !== 1) continue;
            if (
              (n.matches && n.matches('[data-testid="agent-input-box"], [id="antigravity.agentSidePanelInputBox"], .surface-composer, .surface-composer-card, [data-testid*="queue" i]')) ||
              (n.firstElementChild && n.querySelector && n.querySelector('.surface-composer-card, [data-testid="agent-input-box"]'))
            ) {
              maybeRelevant = true;
              break;
            }
          }
          if (!maybeRelevant) continue;
        }
        scheduleAmbientSync();
        return;
      }
    });
    ambientObs.observe(document.documentElement, { attributes: true, attributeFilter: ['class', 'data-ag-theme-mode', 'data-ag-preset', 'data-ag-dark-preset'] });
    ambientObs.observe(document.body, { childList: true, subtree: true });
  }
  syncAmbientEffect(true);
  cleanups.push(() => {
    ambientDisposed = true;
    if (ambientSyncTimer) { clearTimeout(ambientSyncTimer); ambientSyncTimer = null; }
    if (ambientObs) { try { ambientObs.disconnect(); } catch (_) {} ambientObs = null; }
    document.removeEventListener('__ag_v10_addon_prefs_sync', onAmbientPrefsSync);
    document.removeEventListener('__ag_v10_metrics_sync', onAmbientMetricsSync);
    document.removeEventListener('visibilitychange', onAmbientVisibility);
    window.removeEventListener('resize', onAmbientResize);
    unmountAllAmbient();
  });

