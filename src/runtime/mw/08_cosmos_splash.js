  // ── 8. Cold-Boot Cosmic Particle Splash & Synthesized Sound (cosmo-dual MIT) ───
  (function initCosmosSplash() {
    if (typeof requestAnimationFrame !== 'function' || typeof document.createElementNS !== 'function' || typeof SVGPathElement === 'undefined') return;
    const SPLASH_ID = 'ag-cosmos-splash';
    const SESSION_KEY = 'ag-v10-splash-played';
    const DURATION_SEC = 5;
    const VIEW = { x: 35, y: 31, width: 368, height: 243 };

    function ease(start, end, t) {
      const p = Math.max(0, Math.min(1, (t - start) / (end - start)));
      return p * p * (3 - 2 * p);
    }

    function scheduleSound(context, output, start) {
      function voice(source, at, attack, decay, level, pan = 0) {
        const gain = context.createGain();
        const stereo = typeof context.createStereoPanner === 'function' ? context.createStereoPanner() : null;
        const begin = start + at;
        gain.gain.setValueAtTime(0, begin);
        gain.gain.linearRampToValueAtTime(level, begin + attack * 0.6);
        gain.gain.linearRampToValueAtTime(level * 0.88, begin + attack);
        gain.gain.exponentialRampToValueAtTime(0.0001, begin + attack + decay);
        gain.gain.linearRampToValueAtTime(0, begin + attack + decay + 0.02);
        if (stereo) {
          stereo.pan.value = pan;
          source.connect(gain).connect(stereo).connect(output);
        } else {
          source.connect(gain).connect(output);
        }
        return begin;
      }
      function tone(at, attack, decay, level, from, to, pan) {
        const osc = context.createOscillator();
        const begin = voice(osc, at, attack, decay, level, pan);
        osc.frequency.setValueAtTime(from, begin);
        osc.frequency.exponentialRampToValueAtTime(to, begin + attack + decay);
        osc.start(begin);
        osc.stop(begin + attack + decay + 0.022);
      }
      function glass(at, pitch, level, pan) {
        tone(at, 0.036, 0.57, level, pitch * 1.003, pitch, pan);
        tone(at + 0.006, 0.018, 0.32, level * 0.24, pitch * 2.03, pitch * 2.02, pan);
        tone(at + 0.011, 0.012, 0.19, level * 0.11, pitch * 2.78, pitch * 2.77, pan);
        tone(at + 0.118, 0.075, 0.36, level * 0.15, pitch, pitch, -pan);
      }
      glass(0.45, 493.88, 0.091, -0.14);
      glass(1.22, 659.25, 0.106, 0.16);
      tone(2.39, 0.075, 0.76, 0.066, 154, 101, 0.04);
      tone(2.52, 0.12, 1.12, 0.049, 220, 220, -0.16);
      tone(2.63, 0.10, 1.08, 0.032, 329.63, 329.63, 0.24);
      tone(2.77, 0.13, 1.1, 0.022, 493.88, 493.88, -0.24);
      tone(2.93, 0.10, 1.04, 0.012, 659.25, 659.25, 0.34);
    }

    function playSound() {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (typeof AC !== 'function') return null;
      let context;
      try { context = new AC({ latencyHint: 'interactive' }); } catch { return null; }
      let bus = null;
      let timer = 0;
      let stopped = false;
      const close = () => {
        stopped = true;
        clearTimeout(timer);
        if (context.state !== 'closed') {
          try { void context.close().catch(() => {}); } catch {}
        }
      };
      timer = setTimeout(close, 1200);
      Promise.resolve(context.resume()).then(() => {
        if (stopped) return;
        clearTimeout(timer);
        bus = context.createGain();
        bus.gain.value = 0.78;
        bus.connect(context.destination);
        scheduleSound(context, bus, context.currentTime + 0.025);
        timer = setTimeout(close, 4300);
      }).catch(close);
      return () => {
        if (stopped) return;
        if (!bus) { close(); return; }
        stopped = true;
        clearTimeout(timer);
        try { bus.gain.setTargetAtTime(0, context.currentTime, 0.035); } catch {}
        timer = setTimeout(close, 160);
      };
    }

    function makeBrand(initialDawn) {
      const svgNS = 'http://www.w3.org/2000/svg';
      const svg = (name, attrs, parent) => {
        const node = document.createElementNS(svgNS, name);
        for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, String(v));
        if (parent) parent.appendChild(node);
        return node;
      };
      const setStops = (node, stops) => {
        const existing = Array.from(node.children || []);
        for (let i = 0; i < stops.length; i++) {
          const [offset, color, opacity = 1] = stops[i];
          const stop = existing[i] || svg('stop', {}, node);
          stop.setAttribute('offset', String(offset));
          stop.setAttribute('stop-color', color);
          stop.setAttribute('stop-opacity', String(opacity));
        }
        for (let i = existing.length - 1; i >= stops.length; i--) existing[i].remove();
      };
      const gradient = (parent, name, attrs, stops) => {
        const node = svg(name, attrs, parent);
        setStops(node, stops);
        return node;
      };

      const art = svg('svg', { viewBox: `${VIEW.x} ${VIEW.y} ${VIEW.width} ${VIEW.height}`, 'aria-hidden': 'true' });
      const defs = svg('defs', {}, art);
      const inkGrad = gradient(defs, 'linearGradient', { id: 'ag-cosmic-splash-ink', x1: '.18', y1: '0', x2: '.82', y2: '1' }, []);
      const rimGrad = gradient(defs, 'linearGradient', { id: 'ag-cosmic-splash-rim', x1: '0', y1: '0', x2: '1', y2: '1' }, [
        [0, '#ffffff', 0.76], [0.48, '#b9dcff', 0.34], [1, '#ffffff', 0.64]
      ]);
      const orbitGrad = gradient(defs, 'linearGradient', { id: 'ag-cosmic-splash-orbit', x1: '0', x2: '1', y1: '0', y2: '0' }, []);
      const typeGrad = gradient(defs, 'linearGradient', { id: 'ag-cosmic-splash-type', x1: '0', x2: '1' }, []);
      const haloGrad = gradient(defs, 'radialGradient', { id: 'ag-cosmic-splash-halo' }, []);
      const sparkGrad = gradient(defs, 'radialGradient', { id: 'ag-cosmic-splash-spark' }, []);

      const floating = svg('g', {}, art);
      const halo = svg('ellipse', { cx: 219, cy: 106, rx: 157, ry: 101, fill: 'url(#ag-cosmic-splash-halo)' }, floating);
      const orbital = svg('g', { transform: 'rotate(-26 219 102)' }, floating);
      const orbit = svg('path', {
        d: 'M83 102 A136 28 0 1 1 355 102 A136 28 0 1 1 83 102',
        pathLength: 1, fill: 'none', stroke: 'url(#ag-cosmic-splash-orbit)', 'stroke-width': 1.45,
        'stroke-dasharray': '1 1', 'stroke-dashoffset': 1, 'stroke-linecap': 'round'
      }, orbital);
      const orbitBloom = svg('path', {
        d: orbit.getAttribute('d'), fill: 'none', pathLength: 1, stroke: '#c9bdff',
        'stroke-width': 4.8, 'stroke-dasharray': '1 1', 'stroke-dashoffset': 1,
        'stroke-linecap': 'round', class: 'cosmic-splash-orbit-bloom'
      }, orbital);
      const spark = svg('g', { opacity: 0 }, orbital);
      const trail = Array.from({ length: 6 }, (_, idx) => svg('circle', {
        r: 1.05 * (1 - idx / 7), fill: '#ecdfff', opacity: 0.72 * Math.pow(1 - idx / 6, 2)
      }, spark));
      const sparkGlow = svg('ellipse', { rx: 15, ry: 6, fill: 'url(#ag-cosmic-splash-spark)' }, spark);
      const mark = svg('path', {
        d: 'M173 147 C185 133 190 108 195 91 C200 74 206 66 218 66 C231 66 237 79 242 96 C247 116 252 133 264 147 C267 151 264 155 259 152 C243 144 232 113 218 113 C202 112 193 142 178 152 C174 155 169 152 173 147 Z',
        fill: 'url(#ag-cosmic-splash-ink)', stroke: '#d8c7fc', 'stroke-width': 0.65, 'stroke-opacity': 0
      }, floating);
      const scanGradient = gradient(defs, 'linearGradient', {
        id: 'ag-cosmic-splash-scan', gradientUnits: 'userSpaceOnUse', x1: 171, y1: 78, x2: 230, y2: 140
      }, [[0, '#fbf5ff', 0], [0.48, '#fbf5ff', 0.57], [0.55, '#e5dcff', 0.22], [1, '#d4dcff', 0]]);
      const scan = svg('path', { d: mark.getAttribute('d'), fill: 'url(#ag-cosmic-splash-scan)' }, floating);
      const word = svg('text', {
        x: 219, y: 256, 'text-anchor': 'middle', 'font-size': 72, 'font-weight': 430,
        'font-family': 'system-ui, sans-serif', textLength: 344, lengthAdjust: 'spacingAndGlyphs',
        fill: 'url(#ag-cosmic-splash-type)', class: 'cosmic-splash-wordmark'
      }, art);
      word.textContent = 'Antigravity';

      let dawnMode = Boolean(initialDawn);
      function setTheme(dawn) {
        dawnMode = Boolean(dawn);
        setStops(inkGrad, dawnMode
          ? [[0, '#7668E8'], [0.48, '#5146A8'], [1, '#70C9FF']]
          : [[0, '#f4ecff'], [0.38, '#e3d7fa'], [1, '#8f79bf']]);
        setStops(orbitGrad, dawnMode
          ? [[0, '#A99BFF', 0.24], [0.36, '#A99BFF', 0.68], [0.70, '#B9DCFF', 0.88], [0.90, '#FFFFFF', 0.96], [1, '#B9DCFF', 0.72]]
          : [[0, '#b9a5e8', 0.13], [0.54, '#b9a5e8', 0.42], [1, '#e5d6ff', 0.78]]);
        setStops(typeGrad, dawnMode
          ? [[0, '#5146A8'], [0.50, '#7668E8'], [1, '#6289ED']]
          : [[0, '#f1e8ff'], [1, '#b7a4e0']]);
        setStops(haloGrad, dawnMode
          ? [[0, '#ffffff', 0.68], [0.34, '#ebf6ff', 0.36], [0.68, '#dfdafa', 0.12], [1, '#d6e6fb', 0]]
          : [[0, '#dfceff', 0.49], [0.26, '#b39aef', 0.26], [0.65, '#8896ef', 0.075], [1, '#8896ef', 0]]);
        setStops(sparkGrad, dawnMode
          ? [[0, '#ffffff', 0.98], [0.24, '#d8f0ff', 0.72], [0.58, '#b9dcff', 0.32], [1, '#a99bff', 0]]
          : [[0, '#fff3ff', 0.95], [0.24, '#dbc7ff', 0.56], [1, '#c0a4ff', 0]]);
        orbitBloom.setAttribute('stroke', dawnMode ? '#B9DCFF' : '#c9bdff');
        mark.setAttribute('stroke', dawnMode ? 'url(#ag-cosmic-splash-rim)' : '#d8c7fc');
        mark.setAttribute('stroke-width', dawnMode ? '1.05' : '.65');
        for (const dot of trail) dot.setAttribute('fill', dawnMode ? '#B9DCFF' : '#ecdfff');
      }
      setTheme(initialDawn);

      const orbitLength = typeof orbit.getTotalLength === 'function' ? orbit.getTotalLength() : 0;
      const positions = orbitLength > 0
        ? Array.from({ length: 360 }, (_, idx) => orbit.getPointAtLength(idx / 360 * orbitLength))
        : [{ x: 219, y: 102 }];
      const outlineLength = typeof mark.getTotalLength === 'function' ? mark.getTotalLength() : 0;
      const outline = outlineLength > 0
        ? Array.from({ length: 96 }, (_, idx) => mark.getPointAtLength(idx / 96 * outlineLength))
        : [{ x: 218, y: 66 }];

      let lastLift = '', lastHalo = '', lastSolid = -1, lastMarkStroke = -1, lastOrbitOpacity = -1;
      let lastOrbitDash = -1, lastBloomOpacity = -1, lastScanOpacity = -1, lastSparkOpacity = -1, lastLettering = -1;

      function draw(t) {
        const outlineAlpha = ease(1.86, 2.23, t);
        const solidAlpha = ease(2.25, 3.01, t);
        const orbitProgress = ease(1.89, 2.98, t);
        const lift = t >= 2.9 ? ease(2.9, 3.5, t) * 4.3 * Math.sin((t - 2.75) * 2.3) : 0;
        const pulse = t >= 1.8 && t <= 3.6 ? Math.exp(-Math.pow(t - 2.66, 2) / 0.14) * outlineAlpha : 0;
        const liftStr = (Math.round(lift * 5) / 5).toFixed(1);
        if (liftStr !== lastLift) { lastLift = liftStr; floating.setAttribute('transform', 'translate(0 ' + liftStr + ')'); }
        const haloStr = (0.67 * pulse + solidAlpha * (0.22 + 0.08 * Math.sin(t * 2.1))).toFixed(2);
        if (haloStr !== lastHalo) { lastHalo = haloStr; halo.style.opacity = haloStr; }
        if (solidAlpha !== lastSolid) { lastSolid = solidAlpha; mark.style.fillOpacity = String(solidAlpha); }
        const strokeOpacity = 0.82 * outlineAlpha * (1 - solidAlpha) + (dawnMode ? 0.62 : 0.10) * solidAlpha;
        if (Math.abs(strokeOpacity - lastMarkStroke) > 0.002) {
          lastMarkStroke = strokeOpacity;
          mark.setAttribute('stroke-opacity', strokeOpacity.toFixed(3));
        }
        const orbitOpacity = ease(1.89, 2.1, t);
        if (orbitOpacity !== lastOrbitOpacity) { lastOrbitOpacity = orbitOpacity; orbit.style.opacity = String(orbitOpacity); }
        const dashOffset = 1 - orbitProgress;
        if (dashOffset !== lastOrbitDash) {
          lastOrbitDash = dashOffset;
          orbit.setAttribute('stroke-dashoffset', String(dashOffset));
          orbitBloom.setAttribute('stroke-dashoffset', String(dashOffset));
        }
        const bloomOpacity = 0.34 * pulse + 0.09 * solidAlpha;
        if (Math.abs(bloomOpacity - lastBloomOpacity) > 0.002) {
          lastBloomOpacity = bloomOpacity;
          orbitBloom.style.opacity = bloomOpacity.toFixed(3);
        }
        const scanOpacity = t <= 3.6 ? solidAlpha * (1 - ease(3.22, 3.57, t)) : 0;
        if (scanOpacity > 0.001) {
          scanGradient.setAttribute('gradientTransform', 'translate(' + (-74 + 161 * ease(2.63, 3.57, t)).toFixed(1) + ' 0)');
        }
        if (scanOpacity !== lastScanOpacity) { lastScanOpacity = scanOpacity; scan.style.opacity = String(scanOpacity); }
        const sparkOpacity = ease(2.02, 2.30, t);
        if (sparkOpacity !== lastSparkOpacity) { lastSparkOpacity = sparkOpacity; spark.setAttribute('opacity', String(sparkOpacity)); }
        if (sparkOpacity > 0.001) {
          const distance = orbitProgress * 0.92 + Math.max(0, t - 2.98) * 0.15;
          for (let i = 0; i < trail.length; i++) {
            const offset = distance - i * 0.0031;
            const sample = ((offset % 1 + 1) % 1) * positions.length;
            const index = Math.floor(sample);
            const point = positions[index];
            const next = positions[(index + 1) % positions.length];
            const frac = sample - index;
            const px = point.x + (next.x - point.x) * frac;
            const py = point.y + (next.y - point.y) * frac;
            trail[i].setAttribute('cx', px.toFixed(1));
            trail[i].setAttribute('cy', py.toFixed(1));
            if (i === 0) {
              const angle = Math.atan2(next.y - point.y, next.x - point.x) * 180 / Math.PI;
              sparkGlow.setAttribute('transform', 'translate(' + px.toFixed(1) + ' ' + py.toFixed(1) + ') rotate(' + angle.toFixed(1) + ')');
            }
          }
        }
        const lettering = ease(2.85, 3.46, t);
        if (lettering !== lastLettering) {
          lastLettering = lettering;
          word.style.opacity = String(lettering);
          word.setAttribute('transform', 'translate(0 ' + (10 * (1 - lettering)).toFixed(2) + ')');
        }
      }
      draw(0);
      return { art, outline, draw, setTheme };
    }

    function makeEnergy(outline, initialDawn) {
      let dawn = Boolean(initialDawn);
      const tau = 2 * Math.PI;
      const tilt = -26 * Math.PI / 180;
      const ribbons = [
        { start: 0.46, end: 2.72, from: -0.08, bend: 0.25, angle: 3.6, turn: 4.9, dark: '#a7a9ff', dawn: '#5146A8' },
        { start: 0.63, end: 2.66, from: 0.92, bend: -0.24, angle: 0.15, turn: -4.5, dark: '#c5adfb', dawn: '#7668E8' },
        { start: 0.77, end: 2.80, from: 0.39, bend: 0.25, angle: 4.56, turn: 4.15, dark: '#e3b3dd', dawn: '#70C9FF' },
        { start: 0.88, end: 2.92, from: 0.18, bend: 0.19, angle: 1.84, turn: -4.8, dark: '#a1b4fb', dawn: '#6289ED' },
        { start: 0.99, end: 2.88, from: 1.03, bend: -0.34, angle: 5.15, turn: 4.3, dark: '#c2a6f1', dawn: '#A99BFF' }
      ];
      const strokes = [
        { width: 20, reach: 1, alpha: 0.07, step: 3 },
        { width: 8.5, reach: 0.82, alpha: 0.18, step: 2 },
        { width: 1.8, reach: 0.58, alpha: 0.85, step: 1 }
      ];
      let scale = 1;
      const headSprites = new Map();
      function headGlow(ink) {
        const key = (dawn ? 'd:' : 'n:') + ink;
        let sprite = headSprites.get(key);
        if (sprite) return sprite;
        sprite = document.createElement('canvas');
        sprite.width = 32;
        sprite.height = 32;
        const gctx = sprite.getContext('2d');
        if (!gctx) return null;
        const grad = gctx.createRadialGradient(16, 16, 0, 16, 16, 15);
        grad.addColorStop(0, dawn ? '#ffffff' : '#ffefff');
        grad.addColorStop(0.24, ink + 'a5');
        grad.addColorStop(1, ink + '00');
        gctx.fillStyle = grad;
        gctx.fillRect(0, 0, 32, 32);
        headSprites.set(key, sprite);
        return sprite;
      }
      const particles = Array.from({ length: 108 }, (_, i) => ({
        point: outline[Math.floor(Math.random() * outline.length)],
        start: 1.36 + Math.random() * 0.58,
        duration: 0.7 + Math.random() * 0.51,
        x: 0.12 + Math.random() * 0.76,
        y: 0.87 + Math.random() * 0.13,
        bend: (Math.random() - 0.5) * 0.42,
        size: 0.43 + Math.random() * 1.05,
        opacity: 0.30 + Math.random() * 0.52,
        gold: i % 4 === 0,
        fromX: 0, fromY: 0, dx: 0, dy: 0, bendPx: 0, liftPx: 0
      }));
      function resize(width, height, box) {
        scale = box.width / VIEW.width;
        const axisX = box.left + (219 - VIEW.x) * scale;
        const axisY = box.top + (102 - VIEW.y) * scale;
        const cosTilt = Math.cos(tilt), sinTilt = Math.sin(tilt);
        const orbitPoint = (angle, radius) => {
          const x = Math.cos(angle) * 144 * scale * radius;
          const y = Math.sin(angle) * 35 * scale * radius;
          return { x: axisX + x * cosTilt - y * sinTilt, y: axisY + x * sinTilt + y * cosTilt };
        };
        const join = 0.57;
        for (const ribbon of ribbons) {
          const origin = { x: ribbon.from * width, y: height * 1.02 };
          const first = { x: (ribbon.from + ribbon.bend) * width, y: height * 0.60 };
          const entry = orbitPoint(ribbon.angle, 1.29);
          const before = orbitPoint(ribbon.angle - Math.sign(ribbon.turn) * 0.52, 1.40);
          const approach = { x: entry.x + (before.x - entry.x) * 2.3, y: entry.y + (before.y - entry.y) * 2.3 };
          ribbon.points = Array.from({ length: 113 }, (_, i) => {
            const dist = i / 112;
            if (dist >= join) {
              const arc = (dist - join) / (1 - join);
              return orbitPoint(ribbon.angle + ribbon.turn * arc, 1.29 - 0.32 * arc);
            }
            const t = dist / join, u = 1 - t;
            return {
              x: u * u * u * origin.x + 3 * u * u * t * first.x + 3 * u * t * t * approach.x + t * t * t * entry.x,
              y: u * u * u * origin.y + 3 * u * u * t * first.y + 3 * u * t * t * approach.y + t * t * t * entry.y
            };
          });
        }
        for (const ribbon of ribbons) headGlow(dawn ? ribbon.dawn : ribbon.dark);
        const minDim = Math.min(width, height), liftPx = height * 0.07;
        for (const p of particles) {
          p.fromX = p.x * width;
          p.fromY = p.y * height;
          const toX = box.left + (p.point.x - VIEW.x) * scale;
          const toY = box.top + (p.point.y - VIEW.y) * scale;
          p.dx = toX - p.fromX;
          p.dy = toY - p.fromY;
          p.bendPx = p.bend * minDim;
          p.liftPx = liftPx;
        }
      }
      function drawRibbons(ctx, time) {
        ctx.lineCap = 'round';
        const clampedScale = Math.max(0.7, scale), glowRadius = 13 * clampedScale;
        for (let i = 0; i < ribbons.length; i++) {
          const ribbon = ribbons[i];
          if (time <= ribbon.start || time >= ribbon.end + 0.51) continue;
          const points = ribbon.points;
          if (!points) continue;
          const age = Math.min(1, (time - ribbon.start) / (ribbon.end - ribbon.start));
          const head = Math.min(112, 112 * (0.6 * age + 0.4 * ease(0, 1, age)));
          const tail = 27 + 31 * age;
          const power = ease(0, 0.20, age) * (1 - ease(ribbon.end - 0.12, ribbon.end + 0.51, time));
          const end = Math.floor(head);
          const a = points[end], b = points[Math.min(112, end + 1)];
          const x = a.x + (b.x - a.x) * (head - end), y = a.y + (b.y - a.y) * (head - end);
          const ribbonInk = dawn ? ribbon.dawn : ribbon.dark;
          for (let pass = 0; pass < strokes.length; pass++) {
            const stroke = strokes[pass];
            const start = Math.max(0, Math.ceil(head - tail * stroke.reach));
            if (start > end) continue;
            ctx.lineJoin = stroke.step > 1 ? 'bevel' : 'round';
            ctx.strokeStyle = pass === strokes.length - 1 ? (dawn ? '#ffffff' : '#f6edff') : ribbonInk;
            ctx.globalAlpha = power * stroke.alpha * (dawn && pass < 2 ? 1.35 : 1);
            ctx.lineWidth = stroke.width * clampedScale;
            ctx.beginPath();
            ctx.moveTo(points[start].x, points[start].y);
            for (let j = start + stroke.step; j <= end; j += stroke.step) ctx.lineTo(points[j].x, points[j].y);
            ctx.lineTo(x, y);
            ctx.stroke();
          }
          const sprite = headGlow(ribbonInk);
          ctx.globalAlpha = power * 0.83;
          if (sprite) ctx.drawImage(sprite, x - glowRadius, y - glowRadius, glowRadius * 2, glowRadius * 2);
        }
      }
      const bucketAlphas = [0.26, 0.56, 0.86];
      const buckets = Array.from({ length: 6 }, () => []);
      function draw(ctx, time, width, height, box) {
        if (!ctx || !box?.width || time < 0.46 || time > 3.43) return;
        ctx.save();
        ctx.globalCompositeOperation = dawn ? 'source-over' : 'lighter';
        drawRibbons(ctx, time);
        if (time >= 1.36) {
          const primaryInk = dawn ? '#7668E8' : '#b9a5e8', goldInk = dawn ? '#70C9FF' : '#9d9fda';
          for (let b = 0; b < 6; b++) buckets[b].length = 0;
          for (let i = 0; i < particles.length; i++) {
            const p = particles[i], age = (time - p.start) / p.duration;
            if (age <= 0 || age >= 1.16) continue;
            const progress = ease(0, 1, age), previous = ease(0, 1, age - 0.044);
            const arc = Math.sin(Math.PI * progress), prevArc = Math.sin(Math.PI * previous);
            const x = p.fromX + p.dx * progress + p.bendPx * arc, y = p.fromY + p.dy * progress - p.liftPx * arc;
            const px = p.fromX + p.dx * previous + p.bendPx * prevArc, py = p.fromY + p.dy * previous - p.liftPx * prevArc;
            const opacity = p.opacity * ease(0, 0.19, age) * (1 - ease(0.81, 1.16, age));
            if (opacity <= 0.02) continue;
            buckets[(p.gold ? 3 : 0) + (opacity < 0.36 ? 0 : opacity < 0.66 ? 1 : 2)].push(px, py, x, y, p.size);
          }
          ctx.lineWidth = 1.15;
          for (let b = 0; b < 6; b++) {
            const list = buckets[b];
            if (!list.length) continue;
            const ink = b < 3 ? primaryInk : goldInk, alpha = bucketAlphas[b % 3];
            ctx.strokeStyle = ink;
            ctx.fillStyle = ink;
            ctx.globalAlpha = alpha * 0.39;
            ctx.beginPath();
            for (let k = 0; k < list.length; k += 5) { ctx.moveTo(list[k], list[k + 1]); ctx.lineTo(list[k + 2], list[k + 3]); }
            ctx.stroke();
            ctx.globalAlpha = alpha;
            ctx.beginPath();
            for (let k = 0; k < list.length; k += 5) {
              const x = list[k + 2], y = list[k + 3], r = list[k + 4];
              ctx.moveTo(x + r, y);
              ctx.arc(x, y, r, 0, tau);
            }
            ctx.fill();
          }
        }
        ctx.restore();
      }
      return { resize, draw, setTheme(next) { dawn = Boolean(next); } };
    }

    let activeStop = null;
    function launchSplash(withSound) {
      if (activeStop) { try { activeStop(); } catch {} activeStop = null; }
      if (!document.body || document.hidden) return;
      const html = document.documentElement;
      const isDawn = getTheme() === 'light';
      const overlay = document.createElement('div');
      overlay.id = SPLASH_ID;
      overlay.setAttribute('aria-hidden', 'true');
      overlay.setAttribute('data-ag-no-i18n', '1');
      const canvas = document.createElement('canvas');
      const brand = makeBrand(isDawn);
      const energy = makeEnergy(brand.outline, isDawn);
      overlay.appendChild(canvas);
      overlay.appendChild(brand.art);
      html.setAttribute('data-ag-splash-state', 'playing');
      document.body.appendChild(overlay);

      const stars = Array.from({ length: 120 }, () => ({
        x: Math.random(), y: Math.random(), r: 0.4 + Math.random() * 1.1,
        a: 0.15 + Math.random() * 0.52, p: Math.random() * Math.PI * 2
      }));
      let state = 'playing', clock = 0, lastTs = performance.now(), rafId = 0, timerId = 0;
      let box = null, stopSound = null, soundAttempted = false;
      const focusBefore = document.activeElement;
      const ac = new AbortController();

      const updateBox = () => {
        const dpr = Math.min(2, window.devicePixelRatio || 1);
        const w = Math.max(1, window.innerWidth), h = Math.max(1, window.innerHeight);
        canvas.width = Math.max(1, Math.round(w * dpr));
        canvas.height = Math.max(1, Math.round(h * dpr));
        box = brand.art.getBoundingClientRect();
        if (box.width > 0) energy.resize(w, h, box);
      };
      updateBox();

      const finish = () => {
        if (state === 'done') return;
        state = 'done';
        clearTimeout(timerId);
        if (rafId) cancelAnimationFrame(rafId);
        ac.abort();
        try { stopSound?.(); } catch {}
        overlay.remove();
        html.removeAttribute('data-ag-splash-state');
        if (document.activeElement === document.body && focusBefore?.isConnected) {
          try { focusBefore.focus({ preventScroll: true }); } catch {}
        }
        if (activeStop === finish) activeStop = null;
      };

      const leave = () => {
        if (state !== 'playing') return;
        state = 'leaving';
        ac.abort();
        try { stopSound?.(); } catch {}
        html.setAttribute('data-ag-splash-state', 'leaving');
        timerId = setTimeout(finish, 680);
      };

      activeStop = finish;
      overlay.addEventListener('click', leave, { capture: true, signal: ac.signal });
      window.addEventListener('resize', updateBox, { signal: ac.signal });
      document.addEventListener('visibilitychange', () => {
        if (document.hidden) { try { stopSound?.(); } catch {} }
      }, { signal: ac.signal });
      document.addEventListener('keydown', (ev) => {
        if (ev.key === 'Escape' && state === 'playing') {
          ev.preventDefault();
          ev.stopImmediatePropagation();
          leave();
        }
      }, { capture: true, signal: ac.signal });

      function tick(now) {
        if (state === 'done') return;
        const dt = Math.min(0.05, Math.max(0, (now - lastTs) / 1000));
        lastTs = now;
        if (state === 'playing') {
          clock += dt;
          if (clock >= 1.8) brand.draw(clock);
          if (withSound && !soundAttempted) {
            soundAttempted = true;
            stopSound = playSound();
          }
          if (clock >= DURATION_SEC) leave();
        }
        const ctx = canvas.getContext('2d');
        if (ctx) {
          const dpr = Math.min(2, window.devicePixelRatio || 1);
          const w = Math.max(1, window.innerWidth), h = Math.max(1, window.innerHeight);
          ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
          const ascent = ease(0.61, 2.96, clock);
          const dawnNow = getTheme() === 'light';
          if (dawnNow !== isDawn) { /* keep theme consistent during 5s splash */ }
          if (isDawn) {
            const bg = ctx.createLinearGradient(0, 0, w, h);
            bg.addColorStop(0, '#cec6f7'); bg.addColorStop(0.5, '#eeeefe'); bg.addColorStop(1, '#c1dbfa');
            ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h);
            const blush = ctx.createRadialGradient(w * 0.22, h * 0.66, 0, w * 0.22, h * 0.66, w * 0.48);
            blush.addColorStop(0, 'rgba(242,218,239,0.82)'); blush.addColorStop(1, 'transparent');
            ctx.fillStyle = blush; ctx.fillRect(0, 0, w, h);
          } else {
            ctx.fillStyle = '#090a10';
            ctx.fillRect(0, 0, w, h);
            const neb = ctx.createRadialGradient(w * 0.3, h * (0.42 + 0.24 * ascent), 0, w * 0.3, h * (0.42 + 0.24 * ascent), h * 0.45);
            neb.addColorStop(0, 'rgba(164, 137, 218, 0.24)'); neb.addColorStop(1, 'transparent');
            ctx.fillStyle = neb; ctx.fillRect(0, 0, w, h);
          }
          const hx = w * 0.55, hy = h * (1.885 + (0.752 + 0.17 * ascent)), hr = h * 1.885;
          ctx.beginPath(); ctx.arc(hx, hy, hr, 0, Math.PI * 2);
          ctx.fillStyle = isDawn ? 'rgba(216,223,248,0.45)' : '#10131c'; ctx.fill();
          ctx.beginPath(); ctx.arc(hx, hy, hr, 4.2, 5.2);
          ctx.strokeStyle = isDawn ? 'rgba(253,230,184,0.85)' : 'rgba(181,168,222,0.55)';
          ctx.lineWidth = 3.2; ctx.stroke();

          for (const s of stars) {
            const a = s.a * (0.6 + 0.4 * Math.sin(now / 800 + s.p));
            ctx.fillStyle = isDawn ? `rgba(255,255,255,${a})` : `rgba(210,198,245,${a})`;
            ctx.beginPath(); ctx.arc(s.x * w, s.y * h, s.r, 0, Math.PI * 2); ctx.fill();
          }
          if (state === 'playing' && box && box.width > 0) {
            energy.draw(ctx, clock, w, h, box);
          }
        }
        rafId = requestAnimationFrame(tick);
      }
      rafId = requestAnimationFrame(tick);
    }

    function maybeColdBootSplash() {
      let alreadyPlayed = false;
      try {
        alreadyPlayed = sessionStorage.getItem(SESSION_KEY) === '1';
        if (!alreadyPlayed) sessionStorage.setItem(SESSION_KEY, '1');
      } catch {}
      if (alreadyPlayed) return;
      const prefs = getPrefs();
      if (prefs.splashEnabled === false) return;
      launchSplash(prefs.splashSound !== false);
    }

    const onReplay = () => {
      const prefs = getPrefs();
      launchSplash(prefs.splashSound !== false);
    };
    document.addEventListener('__ag_v10_replay_cosmos_splash', onReplay);

    if (document.body) {
      maybeColdBootSplash();
    } else {
      document.addEventListener('DOMContentLoaded', maybeColdBootSplash, { once: true });
    }

    cleanups.push(() => {
      document.removeEventListener('__ag_v10_replay_cosmos_splash', onReplay);
      if (activeStop) { try { activeStop(); } catch {} }
    });
  })();
