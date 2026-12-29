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

  // Shared drawing function — used BOTH by the big close-up overlay AND the board-embedded miniature wheel!
  function drawWheel(ctx, cx, cy, R, angle = wheelAngle, flapper = flapperAngle, opts = {}) {
    const detailed = opts.detailed !== false;
    ctx.save();
    ctx.translate(cx, cy);

    // 1. Cast drop shadow on surface / recessed well
    if (opts.shadow !== false) {
      ctx.save();
      ctx.fillStyle = 'rgba(15, 23, 42, 0.38)';
      ctx.beginPath();
      ctx.ellipse(R * 0.04, R * 0.07, R * 1.04, R * 1.02, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 2. Outer molded navy-black plastic bowl / dish
    const rimGrad = ctx.createRadialGradient(-R * 0.28, -R * 0.32, R * 0.45, 0, 0, R * 1.05);
    rimGrad.addColorStop(0, '#334155');
    rimGrad.addColorStop(0.7, '#0f172a');
    rimGrad.addColorStop(1, '#020617');
    ctx.fillStyle = rimGrad;
    ctx.beginPath();
    ctx.arc(0, 0, R, 0, Math.PI * 2);
    ctx.fill();

    // Subtle molded outer grip flutes
    if (detailed) {
      ctx.save();
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.22)';
      ctx.lineWidth = Math.max(1.5, R * 0.015);
      for (let i = 0; i < 40; i++) {
        const a = (i / 40) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * R * 0.91, Math.sin(a) * R * 0.91);
        ctx.lineTo(Math.cos(a) * R * 0.985, Math.sin(a) * R * 0.985);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Inner bright metallic/white collar ring
    const dishR = R * 0.89;
    ctx.fillStyle = '#e2e8f0';
    ctx.beginPath();
    ctx.arc(0, 0, dishR + R * 0.022, 0, Math.PI * 2);
    ctx.fill();

    // 3. Rotating colorful 1..10 wedge disk
    ctx.save();
    ctx.rotate(angle);

    for (let i = 0; i < SEGMENTS; i++) {
      const a0 = -Math.PI / 2 + i * SEG_ARC;
      const a1 = a0 + SEG_ARC;
      const mid = (a0 + a1) * 0.5;

      // Wedge fill with subtle glossy sheen
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, dishR, a0, a1);
      ctx.closePath();

      const wGrad = ctx.createRadialGradient(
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
      ctx.fillStyle = wGrad;
      ctx.fill();

      // White molded divider ridge
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
      ctx.lineWidth = Math.max(1.5, R * 0.02);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(a0) * dishR, Math.sin(a0) * dishR);
      ctx.stroke();

      // Number label (1..10)
      ctx.save();
      const numR = dishR * 0.67;
      ctx.translate(Math.cos(mid) * numR, Math.sin(mid) * numR);
      ctx.rotate(mid + Math.PI / 2);
      const fontSize = Math.max(10, Math.round(R * 0.185));
      ctx.font = `900 ${fontSize}px "M PLUS Rounded 1c", system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = Math.max(2, R * 0.028);
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.85)';
      ctx.strokeText(String(i + 1), 0, 0);
      ctx.fillStyle = '#ffffff';
      ctx.fillText(String(i + 1), 0, 0);
      ctx.restore();
    }

    // 4. Raised white plastic divider pegs at wedge boundaries
    const pegR = dishR * 0.91;
    const pegSize = Math.max(2.6, R * 0.036);
    for (let i = 0; i < SEGMENTS; i++) {
      const a = -Math.PI / 2 + i * SEG_ARC;
      const px = Math.cos(a) * pegR;
      const py = Math.sin(a) * pegR;
      // Peg shadow
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.beginPath();
      ctx.arc(px + pegSize * 0.25, py + pegSize * 0.35, pegSize * 1.05, 0, Math.PI * 2);
      ctx.fill();
      // Peg body
      const pg = ctx.createRadialGradient(px - pegSize * 0.3, py - pegSize * 0.3, pegSize * 0.1, px, py, pegSize);
      pg.addColorStop(0, '#ffffff');
      pg.addColorStop(0.7, '#e2e8f0');
      pg.addColorStop(1, '#94a3b8');
      ctx.fillStyle = pg;
      ctx.beginPath();
      ctx.arc(px, py, pegSize, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = Math.max(0.8, R * 0.008);
      ctx.stroke();
    }

    // 5. Inner hub ring + 3-spoke plastic spinner handle
    const hubR = R * 0.3;
    const hubShadow = ctx.createRadialGradient(0, R * 0.04, hubR * 0.2, 0, 0, hubR * 1.25);
    hubShadow.addColorStop(0, 'rgba(0,0,0,0.45)');
    hubShadow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = hubShadow;
    ctx.beginPath();
    ctx.arc(0, 0, hubR * 1.25, 0, Math.PI * 2);
    ctx.fill();

    // 3 sculpted spokes
    for (let s = 0; s < 3; s++) {
      const sa = (s * Math.PI * 2) / 3;
      ctx.save();
      ctx.rotate(sa);
      ctx.fillStyle = '#f8fafc';
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = Math.max(1.2, R * 0.012);
      roundRectPath(ctx, -R * 0.045, -hubR * 1.18, R * 0.09, hubR * 0.9, R * 0.035);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // Center glossy red/gold dome cap
    const capGrad = ctx.createRadialGradient(-hubR * 0.28, -hubR * 0.3, hubR * 0.08, 0, 0, hubR);
    capGrad.addColorStop(0, '#fef08a');
    capGrad.addColorStop(0.45, '#f59e0b');
    capGrad.addColorStop(1, '#b45309');
    ctx.fillStyle = capGrad;
    ctx.beginPath();
    ctx.arc(0, 0, hubR * 0.72, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = Math.max(1.8, R * 0.02);
    ctx.strokeStyle = '#ffffff';
    ctx.stroke();

    // Center embossed star / spin mark
    ctx.fillStyle = '#78350f';
    ctx.beginPath();
    ctx.arc(0, 0, hubR * 0.22, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore(); // End rotating disk

    // 6. Stationary specular glass sheen across the plastic dish
    if (detailed) {
      ctx.save();
      const gloss = ctx.createLinearGradient(-R * 0.75, -R * 0.85, R * 0.4, R * 0.2);
      gloss.addColorStop(0, 'rgba(255,255,255,0.22)');
      gloss.addColorStop(0.32, 'rgba(255,255,255,0.04)');
      gloss.addColorStop(0.55, 'rgba(255,255,255,0)');
      ctx.fillStyle = gloss;
      ctx.beginPath();
      ctx.arc(0, 0, dishR, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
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

    // Rubber body
    const fg = ctx.createLinearGradient(-R * 0.06, 0, R * 0.06, 0);
    fg.addColorStop(0, '#dc2626');
    fg.addColorStop(0.4, '#ef4444');
    fg.addColorStop(1, '#991b1b');
    ctx.fillStyle = fg;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = Math.max(1.5, R * 0.016);
    ctx.beginPath();
    ctx.moveTo(-R * 0.072, -R * 0.02);
    ctx.lineTo(R * 0.072, -R * 0.02);
    ctx.lineTo(0, R * 0.25);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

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
