// Physical 2.5D Plastic 1-10 Roulette Wheel (with flick drag, bending rubber flapper & deterministic online sync)
window.PBJRoulette = (() => {
  const SEGMENTS = 10;
  const SEG_ARC = (Math.PI * 2) / SEGMENTS;

  // Authentic colorful plastic Game of Life wheel wedges (1..10 clockwise from 12 o'clock)
  const WEDGE_COLORS = [
    '#e63946', // 1 red
    '#f97316', // 2 orange
    '#eab308', // 3 yellow
    '#22c55e', // 4 green
    '#06b6d4', // 5 cyan
    '#2563eb', // 6 blue
    '#7c3aed', // 7 violet
    '#ec4899', // 8 magenta
    '#14b8a6', // 9 teal
    '#d97706'  // 10 amber-gold
  ];

  let wheelAngle = -SEG_ARC * 0.5; // Angle offset of wedge 1 start
  let flapperAngle = 0;            // Bending deflection (radians) of red rubber flapper
  let flapperVel = 0;
  let lastPegIndex = -1;

  let spinning = false;
  let animState = null; // { startAngle, endAngle, startTime, duration, targetNum, onDone }
  let lastFrameTime = 0;
  let lastStepNow = -1;

  // Offscreen sprite cache keyed by "${roundedR}:${detailed}:${shadow}" (max 8 entries)
  const wheelCache = new Map();

  function getWheelSprites(R, detailed, shadow) {
    const keyR = Math.max(20, Math.round(R));
    const key = `${keyR}:${detailed ? 1 : 0}:${shadow ? 1 : 0}`;
    const existing = wheelCache.get(key);
    if (existing) return existing;

    if (wheelCache.size >= 8) {
      const oldestKey = wheelCache.keys().next().value;
      wheelCache.delete(oldestKey);
    }

    const spriteDpr = Math.min((typeof window !== 'undefined' && window.devicePixelRatio) || 1, 1.5);
    const pad = Math.ceil(keyR * 1.16);
    const size = pad * 2;
    const dishR = keyR * 0.89;

    // 1. Static bowl canvas (drop shadow, molded rim, grip flutes, white collar)
    const bowlCanvas = document.createElement('canvas');
    bowlCanvas.width = Math.ceil(size * spriteDpr);
    bowlCanvas.height = Math.ceil(size * spriteDpr);
    const bctx = bowlCanvas.getContext('2d');
    bctx.scale(spriteDpr, spriteDpr);
    bctx.translate(pad, pad);

    if (shadow) {
      bctx.fillStyle = 'rgba(15, 23, 42, 0.38)';
      bctx.beginPath();
      bctx.ellipse(keyR * 0.04, keyR * 0.07, keyR * 1.04, keyR * 1.02, 0, 0, Math.PI * 2);
      bctx.fill();
    }

    const rimGrad = bctx.createRadialGradient(-keyR * 0.28, -keyR * 0.32, keyR * 0.45, 0, 0, keyR * 1.05);
    rimGrad.addColorStop(0, '#334155');
    rimGrad.addColorStop(0.7, '#0f172a');
    rimGrad.addColorStop(1, '#020617');
    bctx.fillStyle = rimGrad;
    bctx.beginPath();
    bctx.arc(0, 0, keyR, 0, Math.PI * 2);
    bctx.fill();

    if (detailed) {
      bctx.strokeStyle = 'rgba(148, 163, 184, 0.22)';
      bctx.lineWidth = Math.max(1.5, keyR * 0.015);
      for (let i = 0; i < 40; i++) {
        const a = (i / 40) * Math.PI * 2;
        bctx.beginPath();
        bctx.moveTo(Math.cos(a) * keyR * 0.91, Math.sin(a) * keyR * 0.91);
        bctx.lineTo(Math.cos(a) * keyR * 0.985, Math.sin(a) * keyR * 0.985);
        bctx.stroke();
      }
    }

    bctx.fillStyle = '#e2e8f0';
    bctx.beginPath();
    bctx.arc(0, 0, dishR + keyR * 0.022, 0, Math.PI * 2);
    bctx.fill();

    // 2. Rotating disk canvas (10 wedges, dividers, numbers, pegs, hub, 3 spokes, gold cap)
    const diskCanvas = document.createElement('canvas');
    diskCanvas.width = Math.ceil(size * spriteDpr);
    diskCanvas.height = Math.ceil(size * spriteDpr);
    const dctx = diskCanvas.getContext('2d');
    dctx.scale(spriteDpr, spriteDpr);
    dctx.translate(pad, pad);

    for (let i = 0; i < SEGMENTS; i++) {
      const a0 = -Math.PI / 2 + i * SEG_ARC;
      const a1 = a0 + SEG_ARC;
      const mid = (a0 + a1) * 0.5;

      dctx.beginPath();
      dctx.moveTo(0, 0);
      dctx.arc(0, 0, dishR, a0, a1);
      dctx.closePath();

      const wGrad = dctx.createRadialGradient(
        Math.cos(mid) * dishR * 0.25,
        Math.sin(mid) * dishR * 0.25,
        dishR * 0.1,
        Math.cos(mid) * dishR * 0.65,
        Math.sin(mid) * dishR * 0.65,
        dishR * 0.95
      );
      wGrad.addColorStop(0, lightenHex(WEDGE_COLORS[i], 0.24));
      wGrad.addColorStop(0.55, WEDGE_COLORS[i]);
      wGrad.addColorStop(1, darkenHex(WEDGE_COLORS[i], 0.22));
      dctx.fillStyle = wGrad;
      dctx.fill();

      dctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
      dctx.lineWidth = Math.max(1.5, keyR * 0.02);
      dctx.beginPath();
      dctx.moveTo(0, 0);
      dctx.lineTo(Math.cos(a0) * dishR, Math.sin(a0) * dishR);
      dctx.stroke();

      dctx.save();
      const numR = dishR * 0.67;
      dctx.translate(Math.cos(mid) * numR, Math.sin(mid) * numR);
      dctx.rotate(mid + Math.PI / 2);
      const fontSize = Math.max(10, Math.round(keyR * 0.185));
      dctx.font = `900 ${fontSize}px "M PLUS Rounded 1c", system-ui, sans-serif`;
      dctx.textAlign = 'center';
      dctx.textBaseline = 'middle';
      dctx.lineWidth = Math.max(2, keyR * 0.028);
      dctx.strokeStyle = 'rgba(15, 23, 42, 0.85)';
      dctx.strokeText(String(i + 1), 0, 0);
      dctx.fillStyle = '#ffffff';
      dctx.fillText(String(i + 1), 0, 0);
      dctx.restore();
    }

    const pegR = dishR * 0.91;
    const pegSize = Math.max(2.6, keyR * 0.036);
    for (let i = 0; i < SEGMENTS; i++) {
      const a = -Math.PI / 2 + i * SEG_ARC;
      const px = Math.cos(a) * pegR;
      const py = Math.sin(a) * pegR;
      dctx.fillStyle = 'rgba(0,0,0,0.35)';
      dctx.beginPath();
      dctx.arc(px + pegSize * 0.25, py + pegSize * 0.35, pegSize * 1.05, 0, Math.PI * 2);
      dctx.fill();
      const pg = dctx.createRadialGradient(px - pegSize * 0.3, py - pegSize * 0.3, pegSize * 0.1, px, py, pegSize);
      pg.addColorStop(0, '#ffffff');
      pg.addColorStop(0.7, '#e2e8f0');
      pg.addColorStop(1, '#94a3b8');
      dctx.fillStyle = pg;
      dctx.beginPath();
      dctx.arc(px, py, pegSize, 0, Math.PI * 2);
      dctx.fill();
      dctx.strokeStyle = '#334155';
      dctx.lineWidth = Math.max(0.8, keyR * 0.008);
      dctx.stroke();
    }

    const hubR = keyR * 0.3;
    const hubShadow = dctx.createRadialGradient(0, keyR * 0.04, hubR * 0.2, 0, 0, hubR * 1.25);
    hubShadow.addColorStop(0, 'rgba(0,0,0,0.45)');
    hubShadow.addColorStop(1, 'rgba(0,0,0,0)');
    dctx.fillStyle = hubShadow;
    dctx.beginPath();
    dctx.arc(0, 0, hubR * 1.25, 0, Math.PI * 2);
    dctx.fill();

    for (let s = 0; s < 3; s++) {
      const sa = (s * Math.PI * 2) / 3;
      dctx.save();
      dctx.rotate(sa);
      dctx.fillStyle = '#f8fafc';
      dctx.strokeStyle = '#1e293b';
      dctx.lineWidth = Math.max(1.2, keyR * 0.012);
      roundRectPath(dctx, -keyR * 0.045, -hubR * 1.18, keyR * 0.09, hubR * 0.9, keyR * 0.035);
      dctx.fill();
      dctx.stroke();
      dctx.restore();
    }

    const capGrad = dctx.createRadialGradient(-hubR * 0.28, -hubR * 0.3, hubR * 0.08, 0, 0, hubR);
    capGrad.addColorStop(0, '#fef08a');
    capGrad.addColorStop(0.45, '#f59e0b');
    capGrad.addColorStop(1, '#b45309');
    dctx.fillStyle = capGrad;
    dctx.beginPath();
    dctx.arc(0, 0, hubR * 0.72, 0, Math.PI * 2);
    dctx.fill();
    dctx.lineWidth = Math.max(1.8, keyR * 0.02);
    dctx.strokeStyle = '#ffffff';
    dctx.stroke();

    dctx.fillStyle = '#78350f';
    dctx.beginPath();
    dctx.arc(0, 0, hubR * 0.22, 0, Math.PI * 2);
    dctx.fill();

    // 3. Stationary specular glass sheen canvas (optional)
    let sheenCanvas = null;
    if (detailed) {
      sheenCanvas = document.createElement('canvas');
      sheenCanvas.width = Math.ceil(size * spriteDpr);
      sheenCanvas.height = Math.ceil(size * spriteDpr);
      const sctx = sheenCanvas.getContext('2d');
      sctx.scale(spriteDpr, spriteDpr);
      sctx.translate(pad, pad);
      const gloss = sctx.createLinearGradient(-keyR * 0.75, -keyR * 0.85, keyR * 0.4, keyR * 0.2);
      gloss.addColorStop(0, 'rgba(255,255,255,0.22)');
      gloss.addColorStop(0.32, 'rgba(255,255,255,0.04)');
      gloss.addColorStop(0.55, 'rgba(255,255,255,0)');
      sctx.fillStyle = gloss;
      sctx.beginPath();
      sctx.arc(0, 0, dishR, 0, Math.PI * 2);
      sctx.fill();
    }

    const entry = { bowlCanvas, diskCanvas, sheenCanvas, pad, size, keyR };
    wheelCache.set(key, entry);
    return entry;
  }

  // Shared drawing function — used BOTH by the big close-up overlay AND the board-embedded miniature wheel!
  function drawWheel(ctx, cx, cy, R, angle = wheelAngle, flapper = flapperAngle, opts = {}) {
    const detailed = opts.detailed !== false;
    const shadow = opts.shadow !== false;
    const sp = getWheelSprites(R, detailed, shadow);
    const scale = R / sp.keyR;
    const drawPad = sp.pad * scale;
    const drawSize = sp.size * scale;

    ctx.save();
    ctx.translate(cx, cy);

    // 1+2. Cached bowl & collar
    ctx.drawImage(sp.bowlCanvas, -drawPad, -drawPad, drawSize, drawSize);

    // 3+4+5. Cached rotating 1..10 wedge disk
    ctx.save();
    ctx.rotate(angle);
    ctx.drawImage(sp.diskCanvas, -drawPad, -drawPad, drawSize, drawSize);
    ctx.restore();

    // 6. Cached stationary specular glass sheen
    if (sp.sheenCanvas) {
      ctx.drawImage(sp.sheenCanvas, -drawPad, -drawPad, drawSize, drawSize);
    }

    // 7. 12-o'clock RED RUBBER STOPPER FLAPPER (bends dynamically!)
    ctx.save();
    const mountY = -R * 0.99;
    ctx.translate(0, mountY);
    ctx.rotate(flapper);

    // Flapper shadow
    ctx.fillStyle = 'rgba(15, 23, 42, 0.35)';
    ctx.beginPath();
    ctx.moveTo(-R * 0.075, R * 0.03);
    ctx.lineTo(R * 0.085, R * 0.03);
    ctx.lineTo(R * 0.015, R * 0.26);
    ctx.closePath();
    ctx.fill();

    // Rubber body (solid fill + subtle highlight triangle to avoid per-frame gradient alloc)
    ctx.fillStyle = '#ef4444';
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = Math.max(1.5, R * 0.016);
    ctx.beginPath();
    ctx.moveTo(-R * 0.072, -R * 0.02);
    ctx.lineTo(R * 0.072, -R * 0.02);
    ctx.lineTo(0, R * 0.25);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#991b1b';
    ctx.beginPath();
    ctx.moveTo(0, -R * 0.01);
    ctx.lineTo(R * 0.058, -R * 0.01);
    ctx.lineTo(0, R * 0.22);
    ctx.closePath();
    ctx.fill();

    // Metallic pivot screw
    ctx.fillStyle = '#e2e8f0';
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = Math.max(1.2, R * 0.01);
    ctx.beginPath();
    ctx.arc(0, R * 0.01, R * 0.042, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.restore();
    ctx.restore();
  }

  function roundRectPath(ctx, x, y, w, h, r) {
    const rr = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.arcTo(x + w, y, x + w, y + h, rr);
    ctx.arcTo(x + w, y + h, x, y + h, rr);
    ctx.arcTo(x, y + h, x, y, rr);
    ctx.arcTo(x, y, x + w, y, rr);
    ctx.closePath();
  }

  function lightenHex(hex, amt) {
    const n = parseInt(hex.slice(1), 16);
    const r = Math.min(255, ((n >> 16) & 255) + Math.round(255 * amt));
    const g = Math.min(255, ((n >> 8) & 255) + Math.round(255 * amt));
    const b = Math.min(255, (n & 255) + Math.round(255 * amt));
    return `rgb(${r},${g},${b})`;
  }

  function darkenHex(hex, amt) {
    const n = parseInt(hex.slice(1), 16);
    const r = Math.max(0, Math.round(((n >> 16) & 255) * (1 - amt)));
    const g = Math.max(0, Math.round(((n >> 8) & 255) * (1 - amt)));
    const b = Math.max(0, Math.round((n & 255) * (1 - amt)));
    return `rgb(${r},${g},${b})`;
  }

  // Compute exact number currently under 12 o'clock flapper
  function getNumberAtAngle(angle) {
    const norm = (((-angle) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
    const idx = Math.floor(norm / SEG_ARC) % SEGMENTS;
    return idx + 1;
  }

  function getPegIndex(angle) {
    const norm = (((-angle) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
    return Math.floor(norm / SEG_ARC);
  }

  // Smooth quintic ease-out curve for authentic spinning deceleration
  function easeOutSpin(t) {
    const inv = 1 - Math.max(0, Math.min(1, t));
    return 1 - Math.pow(inv, 4.2);
  }

  // Deterministic spin starting from current wheel angle, landing accurately on `targetNum` (1..10)
  function startSpin(params, onDone) {
    const targetNum = Math.max(1, Math.min(10, Number(params?.targetNum || 1)));
    const extraSpins = params?.extraSpins ?? 5;
    const stopOffset = params?.stopOffset ?? 0.5; // 0.18..0.82 inside wedge
    const duration = params?.duration ?? 3200;

    // Target wedge center angle under 12 o'clock => (-endAngle) mod 2pi === (targetNum - 1 + stopOffset) * SEG_ARC
    const desiredMod = (targetNum - 1 + Math.max(0.18, Math.min(0.82, stopOffset))) * SEG_ARC;
    const targetAngleMod = ((Math.PI * 2) - desiredMod) % (Math.PI * 2);

    const startAngle = wheelAngle;
    const curMod = ((startAngle % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
    let delta = targetAngleMod - curMod;
    if (delta <= 0) delta += Math.PI * 2;
    const endAngle = startAngle + extraSpins * Math.PI * 2 + delta;

    spinning = true;
    lastPegIndex = getPegIndex(startAngle);
    animState = {
      startAngle,
      endAngle,
      startTime: performance.now(),
      duration,
      targetNum,
      prevAngle: startAngle,
      onDone: onDone || (() => {})
    };
  }

  function step(now) {
    if (now === lastStepNow) return;
    lastStepNow = now;
    if (!lastFrameTime) lastFrameTime = now;
    const dt = Math.min(0.05, Math.max(0.001, (now - lastFrameTime) / 1000));
    lastFrameTime = now;

    if (animState) {
      const elapsed = now - animState.startTime;
      const t = Math.min(1, elapsed / animState.duration);
      const p = easeOutSpin(t);
      const newAngle = animState.startAngle + (animState.endAngle - animState.startAngle) * p;
      const angularSpeed = Math.abs(newAngle - animState.prevAngle) / dt;
      animState.prevAngle = newAngle;
      wheelAngle = newAngle;

      // Detect peg passing 12 o'clock -> snap rubber flapper & trigger sound!
      const peg = getPegIndex(wheelAngle);
      if (peg !== lastPegIndex) {
        lastPegIndex = peg;
        const speedNorm = Math.min(1, angularSpeed / 18);
        flapperAngle = -0.34 - speedNorm * 0.28;
        flapperVel = 0;
        if (window.PBJAudio && typeof window.PBJAudio.rouletteTick === 'function') {
          window.PBJAudio.rouletteTick(speedNorm);
        }
      }

      if (t >= 1) {
        const doneCb = animState.onDone;
        const result = animState.targetNum;
        animState = null;
        spinning = false;
        if (window.PBJAudio && typeof window.PBJAudio.rouletteStop === 'function') {
          window.PBJAudio.rouletteStop();
        }
        doneCb(result);
      }
    }

    // Spring-damped physics for red rubber flapper return
    const springK = 140;
    const damping = 13;
    const acc = -springK * flapperAngle - damping * flapperVel;
    flapperVel += acc * dt;
    flapperAngle += flapperVel * dt;
    if (Math.abs(flapperAngle) < 0.002 && Math.abs(flapperVel) < 0.01) {
      flapperAngle = 0;
      flapperVel = 0;
    }
  }

  // Attach interactive grab-and-flick rotation onto a close-up roulette canvas
  function attachFlickControl(canvas, onFlickSpin) {
    let dragging = false;
    let lastPointerAngle = 0;
    let accumDelta = 0;
    let lastTime = 0;

    function pointerAngle(ev) {
      const rect = canvas.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      return Math.atan2(ev.clientY - cy, ev.clientX - cx);
    }

    canvas.addEventListener('pointerdown', (ev) => {
      if (spinning) return;
      dragging = true;
      canvas.setPointerCapture?.(ev.pointerId);
      lastPointerAngle = pointerAngle(ev);
      accumDelta = 0;
      lastTime = performance.now();
    });

    canvas.addEventListener('pointermove', (ev) => {
      if (!dragging || spinning) return;
      const a = pointerAngle(ev);
      let d = a - lastPointerAngle;
      if (d > Math.PI) d -= Math.PI * 2;
      if (d < -Math.PI) d += Math.PI * 2;
      lastPointerAngle = a;
      wheelAngle += d;
      accumDelta += Math.abs(d);
      lastTime = performance.now();

      const peg = getPegIndex(wheelAngle);
      if (peg !== lastPegIndex) {
        lastPegIndex = peg;
        flapperAngle = d >= 0 ? -0.38 : 0.38;
        window.PBJAudio?.rouletteTick(0.45);
      }
    });

    function release() {
      if (!dragging) return;
      dragging = false;
      if (!spinning && accumDelta > 0.25 && typeof onFlickSpin === 'function') {
        onFlickSpin();
      }
    }

    canvas.addEventListener('pointerup', release);
    canvas.addEventListener('pointercancel', release);
  }

  return {
    drawWheel,
    startSpin,
    step,
    attachFlickControl,
    getAngle: () => wheelAngle,
    getFlapper: () => flapperAngle,
    isSpinning: () => spinning,
    getNumberAtAngle,
    WEDGE_COLORS
  };
})();
