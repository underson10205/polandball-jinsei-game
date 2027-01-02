// 2.5D Deluxe 6-Panel Tabletop Board Renderer
// Features: 3x2 chunked offscreen static cache, connected multi-panel folding boards,
// 12 physical on-map Base/House plots with LIVE ownership flags & Polandballs, embedded 1-10 roulette, and 6-seat cars!
window.PBJBoard = (() => {
  const D = () => window.PBJData;
  let canvas = null;
  let ctx = null;
  let totalW = 0;
  let totalH = 0;

  const isCompactGpu = typeof navigator !== 'undefined' && (
    /iPad|iPhone|iPod|Android/i.test(navigator.userAgent || '') ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  );
  const getDpr = () => Math.min((typeof window !== 'undefined' && window.devicePixelRatio) || 1, isCompactGpu ? 1.5 : 2);
  const chunkScale = isCompactGpu ? 0.75 : 1.0;

  // 3x2 chunked static cache (~1947x1680 per chunk, scaled on compact/touch GPUs)
  const CHUNK_COLS = 3;
  const CHUNK_ROWS = 2;
  let chunkW = 0;
  let chunkH = 0;
  let staticChunks = [];
  let cachedWoodBg = null;
  let cachedWoodSize = '';

  const cam = {
    x: 2920,
    y: 1680,
    zoom: 0.25,
    tx: 2920,
    ty: 1680,
    tzoom: 0.25,
    mode: 'overview' // 'follow' | 'overview' | 'manual'
  };

  const carVis = {};
  const particles = [];
  const floatTexts = [];
  const flyingBills = [];
  const clouds = [
    { x: 600, y: 500, s: 1.5, speed: 12 },
    { x: 2400, y: 350, s: 1.3, speed: 9 },
    { x: 4300, y: 780, s: 1.6, speed: 11 },
    { x: 1600, y: 2250, s: 1.4, speed: 10 },
    { x: 3800, y: 2400, s: 1.5, speed: 8 }
  ];

  let lastState = null;
  let dragging = false;
  let dragStart = { x: 0, y: 0, camX: 0, camY: 0 };
  let activePointers = new Map();
  let lastPinchDist = 0;
  let rafId = null;
  let lastNow = 0;
  let lastDrawNow = 0;
  let paused = false;
  let visListenerBound = false;

  function ensureLoop() {
    if (!paused && !rafId && canvas && (typeof document === 'undefined' || !document.hidden)) {
      lastNow = performance.now();
      lastDrawNow = 0;
      rafId = requestAnimationFrame(loop);
    }
  }

  function setPaused(flag) {
    paused = Boolean(flag);
    if (!paused) ensureLoop();
  }

  function init(canvasEl) {
    canvas = canvasEl;
    ctx = canvas.getContext('2d');
    const data = D();
    totalW = data.BOARD_W + data.TABLE_MARGIN_X * 2;
    totalH = data.BOARD_H + data.TABLE_MARGIN_Y * 2;

    if (staticChunks.length === 0) {
      buildStaticChunks();
      bindCameraControls();
      window.addEventListener('resize', resize);
    }
    if (!visListenerBound && typeof document !== 'undefined') {
      visListenerBound = true;
      document.addEventListener('visibilitychange', () => {
        if (!document.hidden && !paused && !rafId && canvas) {
          ensureLoop();
        }
      });
    }
    resize();
    fitOverview(true);
    ensureLoop();
  }

  function resize() {
    if (!canvas || !canvas.parentElement) return;
    const rect = canvas.parentElement.getBoundingClientRect();
    const dpr = getDpr();
    const w = Math.max(320, Math.floor(rect.width));
    const h = Math.max(200, Math.floor(rect.height));
    canvas.width = Math.floor(w * dpr);
    canvas.height = Math.floor(h * dpr);
    canvas.style.width = w + 'px';
    canvas.style.height = h + 'px';
    cachedWoodBg = null;
    cachedWoodSize = '';
    if (cam.mode === 'overview') fitOverview(false);
  }

  function getOverviewZoom() {
    if (!canvas) return 0.2;
    const dpr = getDpr();
    const vw = canvas.width / dpr;
    const vh = canvas.height / dpr;
    return Math.min(vw / (totalW - 60), vh / (totalH - 40)) * 0.96;
  }

  function fitOverview(instant = false) {
    cam.mode = 'overview';
    const data = D();
    cam.tx = data.TABLE_MARGIN_X + data.BOARD_W / 2;
    cam.ty = data.TABLE_MARGIN_Y + data.BOARD_H / 2;
    cam.tzoom = Math.max(0.06, Math.min(1.0, getOverviewZoom()));
    if (instant) {
      cam.x = cam.tx;
      cam.y = cam.ty;
      cam.zoom = cam.tzoom;
    }
  }

  function focusPlayer(playerIdx, instant = false) {
    if (!lastState || !lastState.players[playerIdx]) return;
    cam.mode = 'follow';
    const data = D();
    const p = lastState.players[playerIdx];
    const vis = carVis[playerIdx];
    const tile = data.TILES[p.tileId] || data.TILES.start;
    cam.tx = (vis ? vis.x : tile.x) + data.TABLE_MARGIN_X;
    cam.ty = (vis ? vis.y : tile.y) + data.TABLE_MARGIN_Y;
    const dpr = getDpr();
    const vw = canvas ? canvas.width / dpr : 1200;
    cam.tzoom = vw < 600 ? 0.56 : 0.78;
    if (instant) {
      cam.x = cam.tx;
      cam.y = cam.ty;
      cam.zoom = cam.tzoom;
    }
  }

  function focusBase(baseId) {
    const data = D();
    const b = data.getBaseById(baseId);
    if (!b) return;
    cam.mode = 'manual';
    cam.tx = b.x + data.TABLE_MARGIN_X;
    cam.ty = b.y + data.TABLE_MARGIN_Y;
    const dpr = getDpr();
    const vw = canvas ? canvas.width / dpr : 1200;
    cam.tzoom = vw < 600 ? 0.65 : 0.92;
  }

  function focusPoint(bx, by, zoom = null) {
    const data = D();
    cam.mode = 'manual';
    cam.tx = bx + data.TABLE_MARGIN_X;
    cam.ty = by + data.TABLE_MARGIN_Y;
    if (zoom) cam.tzoom = Math.max(0.06, Math.min(1.6, zoom));
  }

  function zoomBy(factor) {
    cam.mode = 'manual';
    cam.tzoom = Math.max(0.06, Math.min(1.65, cam.tzoom * factor));
  }

  function bindCameraControls() {
    if (!canvas) return;
    canvas.style.touchAction = 'none';

    canvas.addEventListener('pointerdown', (e) => {
      canvas.setPointerCapture?.(e.pointerId);
      activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (activePointers.size === 1) {
        dragging = true;
        dragStart = { x: e.clientX, y: e.clientY, camX: cam.tx, camY: cam.ty };
      } else if (activePointers.size === 2) {
        const pts = [...activePointers.values()];
        lastPinchDist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      }
    });

    canvas.addEventListener('pointermove', (e) => {
      if (!activePointers.has(e.pointerId)) return;
      activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (activePointers.size === 2) {
        const pts = [...activePointers.values()];
        const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
        if (lastPinchDist > 10) {
          cam.mode = 'manual';
          cam.tzoom = Math.max(0.06, Math.min(1.65, cam.tzoom * (dist / lastPinchDist)));
        }
        lastPinchDist = dist;
        return;
      }
      if (dragging) {
        const dx = e.clientX - dragStart.x;
        const dy = e.clientY - dragStart.y;
        if (Math.hypot(dx, dy) > 4) {
          cam.mode = 'manual';
          cam.tx = Math.max(120, Math.min(totalW - 120, dragStart.camX - dx / cam.zoom));
          cam.ty = Math.max(100, Math.min(totalH - 100, dragStart.camY - dy / cam.zoom));
        }
      }
    });

    const endPtr = (e) => {
      activePointers.delete(e.pointerId);
      if (activePointers.size < 2) lastPinchDist = 0;
      if (activePointers.size === 0) dragging = false;
    };
    canvas.addEventListener('pointerup', endPtr);
    canvas.addEventListener('pointercancel', endPtr);
    canvas.addEventListener('wheel', (e) => {
      e.preventDefault();
      zoomBy(e.deltaY < 0 ? 1.15 : 0.87);
    }, { passive: false });
  }

  // ==================== CHUNKED 3x2 STATIC BOARD CACHE ====================
  function buildStaticChunks() {
    chunkW = Math.ceil(totalW / CHUNK_COLS);
    chunkH = Math.ceil(totalH / CHUNK_ROWS);
    staticChunks = [];

    for (let row = 0; row < CHUNK_ROWS; row++) {
      for (let col = 0; col < CHUNK_COLS; col++) {
        const off = document.createElement('canvas');
        off.width = Math.ceil(chunkW * chunkScale);
        off.height = Math.ceil(chunkH * chunkScale);
        const c = off.getContext('2d');
        c.save();
        c.scale(chunkScale, chunkScale);
        c.translate(-col * chunkW, -row * chunkH);
        renderStaticWorld(c);
        c.restore();
        staticChunks.push({ canvas: off, x: col * chunkW, y: row * chunkH, w: chunkW, h: chunkH });
      }
    }
  }

  function renderStaticWorld(c) {
    const data = D();
    const ox = data.TABLE_MARGIN_X;
    const oy = data.TABLE_MARGIN_Y;

    // 1. Warm oak wood tabletop planks across world
    const woodGrad = c.createLinearGradient(0, 0, totalW, totalH);
    woodGrad.addColorStop(0, '#7c5032');
    woodGrad.addColorStop(0.5, '#643c22');
    woodGrad.addColorStop(1, '#4c2c18');
    c.fillStyle = woodGrad;
    c.fillRect(0, 0, totalW, totalH);

    const plankH = 160;
    for (let y = 0; y < totalH; y += plankH) {
      c.fillStyle = (Math.floor(y / plankH) % 2 === 0) ? 'rgba(255,215,170,0.045)' : 'rgba(25,12,5,0.06)';
      c.fillRect(0, y, totalW, plankH);
      c.strokeStyle = 'rgba(30, 14, 5, 0.34)';
      c.lineWidth = 3;
      c.beginPath(); c.moveTo(0, y); c.lineTo(totalW, y); c.stroke();
    }

    // Tabletop props (Toy bill trays on left margin & card decks on right margin)
    drawTabletopProps(c, ox, oy, data.BOARD_W, data.BOARD_H);

    c.save();
    c.translate(ox, oy);

    // 2. Cardboard Connector Bridges linking the 6 panels
    for (const cn of data.CONNECTORS) {
      c.save();
      c.shadowColor = 'rgba(10, 6, 3, 0.5)';
      c.shadowBlur = 18;
      c.shadowOffsetY = 10;
      roundRect(c, cn.x, cn.y, cn.w, cn.h, 16);
      c.fillStyle = '#fef3c7';
      c.fill();
      c.lineWidth = 6;
      c.strokeStyle = '#92400e';
      c.stroke();
      c.restore();
    }

    // 3. Draw each of the 6 Deluxe Cardboard Panels
    for (const panel of data.PANELS) {
      // Tabletop drop shadow
      c.save();
      c.shadowColor = 'rgba(10, 6, 3, 0.58)';
      c.shadowBlur = 36;
      c.shadowOffsetX = 10;
      c.shadowOffsetY = 18;
      roundRect(c, panel.x - 8, panel.y - 4, panel.w + 16, panel.h + 18, 30);
      c.fillStyle = '#c9b898';
      c.fill();
      c.restore();

      // Cardboard bottom thickness lip
      roundRect(c, panel.x - 4, panel.y + 6, panel.w + 8, panel.h + 8, 28);
      c.fillStyle = '#ae9a78';
      c.fill();

      // Cream printed outer border
      roundRect(c, panel.x - 2, panel.y - 2, panel.w + 4, panel.h + 4, 26);
      c.fillStyle = '#fffaf0';
      c.fill();
      c.lineWidth = 4;
      c.strokeStyle = '#8b7355';
      c.stroke();

      // Inner clipped biome face
      c.save();
      roundRect(c, panel.x + 12, panel.y + 12, panel.w - 24, panel.h - 24, 20);
      c.clip();

      const pg = c.createLinearGradient(panel.x, panel.y, panel.x + panel.w, panel.y + panel.h);
      pg.addColorStop(0, panel.bg1);
      pg.addColorStop(1, panel.bg2);
      c.fillStyle = pg;
      c.fillRect(panel.x, panel.y, panel.w, panel.h);

      // Subtle center fold crease inside each panel
      const midX = panel.x + panel.w / 2;
      const cg = c.createLinearGradient(midX - 18, 0, midX + 18, 0);
      cg.addColorStop(0, 'rgba(0,0,0,0)');
      cg.addColorStop(0.45, 'rgba(15,23,42,0.10)');
      cg.addColorStop(0.5, 'rgba(255,255,255,0.28)');
      cg.addColorStop(0.55, 'rgba(15,23,42,0.12)');
      cg.addColorStop(1, 'rgba(0,0,0,0)');
      c.fillStyle = cg;
      c.fillRect(midX - 18, panel.y, 36, panel.h);

      // Rivers & Lakes clipped within panel!
      drawRiversAndLakes(c, data, panel);

      // Printed Area Banner Crest
      c.save();
      c.font = '900 22px "M PLUS Rounded 1c", system-ui, sans-serif';
      const bw = c.measureText(panel.name).width + 32;
      const bx = panel.x + 32;
      const by = panel.y + 26;
      roundRect(c, bx, by, bw, 40, 20);
      c.fillStyle = panel.accent;
      c.fill();
      c.lineWidth = 4;
      c.strokeStyle = '#ffffff';
      c.stroke();
      c.fillStyle = '#ffffff';
      c.textAlign = 'left';
      c.textBaseline = 'middle';
      c.fillText(panel.name, bx + 16, by + 21);
      c.restore();

      c.restore(); // end panel clip
    }

    // 4. Recessed Navy Plastic Bezel for Embedded Roulette Well (Panel 1)
    const rw = data.ROULETTE_WELL;
    c.save();
    c.fillStyle = 'rgba(15, 23, 42, 0.28)';
    c.beginPath(); c.arc(rw.x + 6, rw.y + 8, rw.r + 22, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#fef3c7';
    c.beginPath(); c.arc(rw.x, rw.y, rw.r + 20, 0, Math.PI * 2); c.fill();
    c.strokeStyle = '#1e3a8a'; c.lineWidth = 8; c.stroke();
    c.fillStyle = '#0f172a';
    c.beginPath(); c.arc(rw.x, rw.y, rw.r + 5, 0, Math.PI * 2); c.fill();
    c.restore();

    // 5. Road bed connecting all 290 tiles across panels & connectors!
    drawRoadConnections(c, data);

    // 6. Branch route banners at all THREE 3-way splits!
    drawRouteBanner(c, 220, 2450, '🎓 先端研究', '#2563eb');
    drawRouteBanner(c, 415, 2390, '💼 産業', '#ea580c');
    drawRouteBanner(c, 690, 2845, '🧭 秘境開拓', '#0d9488');

    drawRouteBanner(c, 3715, 2110, '🏙️ 安定の都', '#2563eb');
    drawRouteBanner(c, 4240, 2500, '🎰 投資勝負', '#d97706');
    drawRouteBanner(c, 4440, 2855, '🏝️ 秘境お宝', '#059669');

    drawRouteBanner(c, 2900, 130, '🚀 宇宙開発', '#4f46e5');
    drawRouteBanner(c, 2860, 815, '🎡 万博＆仲間', '#db2777');
    drawRouteBanner(c, 2890, 1390, '🎲 大逆転', '#d97706');

    drawRouteBanner(c, 748, 210, '👑 億万長者の道', '#ca8a04');
    drawRouteBanner(c, 815, 625, '🏕️ 開拓地ルート（再起の道）', '#92400e');

    // 7. Printed classic colorful Game of Life tiles!
    for (const t of data.TILE_LIST) {
      drawPrintedTile(c, t);
    }

    // 7b. Bake non-animated 2.5D scenery into static chunks (saves ~45 draw calls/frame!)
    const staticProps = [];
    for (const m of data.MOUNTAINS) {
      if (!m.volcano) staticProps.push({ y: m.y + 8, fn: () => drawMountain(c, m, 0) });
    }
    for (const b of data.BUILDINGS) {
      if (b.type !== 'arch' && b.type !== 'pioneer_camp') {
        staticProps.push({ y: b.y + 14, fn: () => drawBuilding(c, b, 0) });
      }
    }
    for (const tr of data.TREES) {
      staticProps.push({ y: tr.y + 6, fn: () => drawTree(c, tr) });
    }
    staticProps.sort((a, b) => a.y - b.y);
    for (const sp of staticProps) sp.fn();

    // 8. Title logo crest on Panel 1 top-left corner area
    c.save();
    c.translate(310, 1650);
    roundRect(c, -160, -40, 320, 74, 20);
    const tg = c.createLinearGradient(0, -40, 0, 34);
    tg.addColorStop(0, '#ef4444'); tg.addColorStop(1, '#991b1b');
    c.fillStyle = tg; c.fill();
    c.lineWidth = 5; c.strokeStyle = '#fde047'; c.stroke();
    c.font = '900 15px "M PLUS Rounded 1c", system-ui, sans-serif';
    c.textAlign = 'center'; c.fillStyle = '#fef08a';
    c.fillText('POLANDBALL DELUXE EDITION', 0, -14);
    c.font = '900 28px "M PLUS Rounded 1c", system-ui, sans-serif';
    c.fillStyle = '#ffffff';
    c.fillText('王道の人生ゲーム', 0, 16);
    c.restore();

    c.restore();
  }

  function drawTabletopProps(c, ox, oy, BW, BH) {
    // Left tabletop: Giant Deluxe Toy Paper Bill Tray
    const bx = ox - 150;
    const by = oy + 1850;
    c.save();
    c.shadowColor = 'rgba(0,0,0,0.45)'; c.shadowBlur = 18; c.shadowOffsetY = 8;
    roundRect(c, bx, by, 114, 580, 16);
    c.fillStyle = '#1e293b'; c.fill();
    c.restore();
    const bills = [
      { y: 20, color: '#bbf7d0', ink: '#166534', txt: '$10K' },
      { y: 128, color: '#bae6fd', ink: '#075985', txt: '$50K' },
      { y: 236, color: '#fecdd3', ink: '#9f1239', txt: '$100K' },
      { y: 344, color: '#fef08a', ink: '#854d0e', txt: '$500K' },
      { y: 452, color: '#e9d5ff', ink: '#6b21a8', txt: '手形' }
    ];
    for (const b of bills) {
      for (let s = 3; s >= 0; s--) {
        roundRect(c, bx + 12 + s * 1.5, by + b.y + s * 2, 88, 80, 8);
        c.fillStyle = b.color; c.fill();
        c.strokeStyle = b.ink; c.lineWidth = 2; c.stroke();
      }
      c.font = '900 18px "M PLUS Rounded 1c", system-ui, sans-serif';
      c.textAlign = 'center'; c.fillStyle = b.ink;
      c.fillText(b.txt, bx + 56, by + b.y + 48);
    }

    // Right tabletop: Printed card decks
    const cx = ox + BW + 38;
    const decks = [
      { y: oy + 620, c1: '#2563eb', c2: '#1e3a8a', label: '国家施策' },
      { y: oy + 880, c1: '#d97706', c2: '#92400e', label: 'お宝' },
      { y: oy + 1140, c1: '#059669', c2: '#065f46', label: '株券' },
      { y: oy + 1400, c1: '#e11d48', c2: '#9f1239', label: '拠点権利' }
    ];
    for (const d of decks) {
      c.save();
      c.shadowColor = 'rgba(0,0,0,0.45)'; c.shadowBlur = 16; c.shadowOffsetY = 8;
      for (let s = 4; s >= 0; s--) {
        roundRect(c, cx + s * 2, d.y + s * 3, 124, 170, 14);
        c.fillStyle = s === 0 ? d.c1 : '#f8fafc'; c.fill();
        c.strokeStyle = s === 0 ? '#ffffff' : d.c2; c.lineWidth = s === 0 ? 4 : 1.5; c.stroke();
      }
      c.fillStyle = '#ffffff';
      c.font = '900 20px "M PLUS Rounded 1c", system-ui, sans-serif';
      c.textAlign = 'center';
      c.fillText(d.label, cx + 62, d.y + 92);
      c.restore();
    }
  }

  function drawRiversAndLakes(c, data, panel) {
    for (const r of data.RIVERS) {
      const inPanel = r.points.some(([px, py]) => px >= panel.x && px <= panel.x + panel.w && py >= panel.y && py <= panel.y + panel.h);
      if (!inPanel) continue;
      const trace = () => {
        c.beginPath();
        c.moveTo(r.points[0][0], r.points[0][1]);
        for (let i = 1; i < r.points.length - 1; i++) {
          const xc = (r.points[i][0] + r.points[i + 1][0]) * 0.5;
          const yc = (r.points[i][1] + r.points[i + 1][1]) * 0.5;
          c.quadraticCurveTo(r.points[i][0], r.points[i][1], xc, yc);
        }
        const last = r.points[r.points.length - 1];
        c.lineTo(last[0], last[1]);
      };
      c.save(); c.lineCap = 'round'; c.lineJoin = 'round';
      trace(); c.strokeStyle = '#fef3c7'; c.lineWidth = r.width + 24; c.stroke();
      trace(); c.strokeStyle = '#e0f2fe'; c.lineWidth = r.width + 8; c.stroke();
      trace(); c.strokeStyle = '#22a6d6'; c.lineWidth = r.width - 4; c.stroke();
      trace(); c.strokeStyle = 'rgba(255,255,255,0.3)'; c.lineWidth = 8; c.setLineDash([28, 36]); c.stroke();
      c.restore();
    }

    for (const l of data.LAKES) {
      if (l.x < panel.x || l.x > panel.x + panel.w || l.y < panel.y || l.y > panel.y + panel.h) continue;
      c.save();
      c.translate(l.x, l.y); c.rotate(l.rot || 0);
      c.fillStyle = '#fde68a'; c.beginPath(); c.ellipse(0, 0, l.rx + 16, l.ry + 14, 0, 0, Math.PI * 2); c.fill();
      c.fillStyle = '#e0f2fe'; c.beginPath(); c.ellipse(0, 0, l.rx + 6, l.ry + 6, 0, 0, Math.PI * 2); c.fill();
      const lg = c.createRadialGradient(-l.rx * 0.25, -l.ry * 0.25, 8, 0, 0, Math.max(l.rx, l.ry));
      lg.addColorStop(0, '#67e8f9'); lg.addColorStop(0.65, '#0ea5e9'); lg.addColorStop(1, '#0284c7');
      c.fillStyle = lg; c.beginPath(); c.ellipse(0, 0, l.rx, l.ry, 0, 0, Math.PI * 2); c.fill();
      c.restore();
    }
  }

  function drawRoadConnections(c, data) {
    c.save(); c.lineCap = 'round'; c.lineJoin = 'round';
    for (const t of data.TILE_LIST) {
      for (const nid of t.next) {
        const n = data.TILES[nid]; if (!n) continue;
        c.strokeStyle = '#334155'; c.lineWidth = 62;
        c.beginPath(); c.moveTo(t.x, t.y); c.lineTo(n.x, n.y); c.stroke();
      }
    }
    for (const t of data.TILE_LIST) {
      for (const nid of t.next) {
        const n = data.TILES[nid]; if (!n) continue;
        c.strokeStyle = '#f8f5ec'; c.lineWidth = 48;
        c.beginPath(); c.moveTo(t.x, t.y); c.lineTo(n.x, n.y); c.stroke();
      }
    }
    for (const t of data.TILE_LIST) {
      for (const nid of t.next) {
        const n = data.TILES[nid]; if (!n) continue;
        const mx = (t.x + n.x) * 0.5, my = (t.y + n.y) * 0.5;
        const ang = Math.atan2(n.y - t.y, n.x - t.x);
        c.save(); c.translate(mx, my); c.rotate(ang);
        c.fillStyle = (t.next.length > 1) ? '#ef4444' : 'rgba(100,116,139,0.58)';
        c.beginPath(); c.moveTo(10, 0); c.lineTo(-6, -7); c.lineTo(-2, 0); c.lineTo(-6, 7); c.closePath(); c.fill();
        c.restore();
      }
    }
    c.restore();
  }

  function drawRouteBanner(c, x, y, text, color) {
    c.save();
    c.font = '900 18px "M PLUS Rounded 1c", system-ui, sans-serif';
    const w = c.measureText(text).width + 26;
    roundRect(c, x - w / 2, y - 16, w, 32, 16);
    c.fillStyle = color; c.fill();
    c.lineWidth = 3.5; c.strokeStyle = '#ffffff'; c.stroke();
    c.fillStyle = '#ffffff'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText(text, x, y + 1);
    c.restore();
  }

  const TILE_STYLES = {
    start: { fill: '#16a34a', top: '#4ade80', border: '#fef08a', text: '#ffffff', icon: '🏁' },
    goal: { fill: '#eab308', top: '#fef08a', border: '#b45309', text: '#422006', icon: '👑' },
    payday: { fill: '#facc15', top: '#fef08a', border: '#dc2626', text: '#7f1d1d', icon: '💰' },
    stop_policy: { fill: '#dc2626', top: '#f87171', border: '#ffffff', text: '#ffffff', icon: '📜' },
    stop_partner: { fill: '#e11d48', top: '#fb7185', border: '#ffffff', text: '#ffffff', icon: '🤝' },
    stop_house: { fill: '#dc2626', top: '#fb7185', border: '#fde047', text: '#ffffff', icon: '🏡' },
    house_shop: { fill: '#0284c7', top: '#7dd3fc', border: '#fde047', text: '#ffffff', icon: '🏠' },
    stop_split2: { fill: '#b91c1c', top: '#f87171', border: '#fde047', text: '#ffffff', icon: '🚦' },
    stop_split3: { fill: '#991b1b', top: '#fb7185', border: '#fde047', text: '#ffffff', icon: '🔀' },
    stop_policy_change: { fill: '#dc2626', top: '#f87171', border: '#ffffff', text: '#ffffff', icon: '🔄' },
    good: { fill: '#0ea5e9', top: '#7dd3fc', border: '#ffffff', text: '#ffffff', icon: '✨' },
    happening: { fill: '#f97316', top: '#fdba74', border: '#ffffff', text: '#ffffff', icon: '⚡' },
    high_risk: { fill: '#ea580c', top: '#fde047', border: '#7c2d12', text: '#ffffff', icon: '🎲' },
    ally: { fill: '#10b981', top: '#6ee7b7', border: '#ffffff', text: '#ffffff', icon: '🙋' },
    ally_double: { fill: '#ec4899', top: '#f9a8d4', border: '#fef08a', text: '#ffffff', icon: '🎉' },
    treasure: { fill: '#7c3aed', top: '#c4b5fd', border: '#fde047', text: '#ffffff', icon: '💎' },
    policy_upgrade: { fill: '#4f46e5', top: '#a5b4fc', border: '#fde047', text: '#ffffff', icon: '⬆️' },
    stock_shop: { fill: '#0d9488', top: '#5eead4', border: '#ffffff', text: '#ffffff', icon: '📈' },
    stock_div_2x: { fill: '#059669', top: '#6ee7b7', border: '#fde047', text: '#ffffff', icon: '💹' },
    roulette_gamble: { fill: '#d97706', top: '#fde047', border: '#ffffff', text: '#ffffff', icon: '🎡' },
    stop_reckoning: { fill: '#991b1b', top: '#fca5a5', border: '#fde047', text: '#ffffff', icon: '⚖️' },
    pioneer_event: { fill: '#a16207', top: '#fcd34d', border: '#fef3c7', text: '#ffffff', icon: '🪓' },
    goal_pioneer: { fill: '#78350f', top: '#f59e0b', border: '#fde68a', text: '#ffffff', icon: '🏕️' },
    policy_boom: { fill: '#9333ea', top: '#d8b4fe', border: '#fef08a', text: '#ffffff', icon: '💡' },
    policy_swap: { fill: '#db2777', top: '#f9a8d4', border: '#fef08a', text: '#ffffff', icon: '🔀' },
    stock_crash: { fill: '#be123c', top: '#fda4af', border: '#fef08a', text: '#ffffff', icon: '📉' }
  };

  function drawPrintedTile(c, t) {
    const st = TILE_STYLES[t.type] || TILE_STYLES.good;
    const isBig = t.type === 'start' || t.type === 'goal' || t.type === 'goal_pioneer' || t.type.startsWith('stop_');
    const w = isBig ? 90 : 72;
    const h = isBig ? 64 : 52;

    c.save();
    c.translate(t.x, t.y);
    c.fillStyle = 'rgba(15, 23, 42, 0.25)';
    roundRect(c, -w / 2 + 2, -h / 2 + 5, w, h, 12); c.fill();

    const tg = c.createLinearGradient(0, -h / 2, 0, h / 2);
    tg.addColorStop(0, st.top); tg.addColorStop(0.3, st.fill); tg.addColorStop(1, st.fill);
    roundRect(c, -w / 2, -h / 2, w, h, 12);
    c.fillStyle = tg; c.fill();
    c.lineWidth = isBig ? 4.5 : 3; c.strokeStyle = st.border; c.stroke();

    if (t.type === 'payday') {
      c.fillStyle = '#dc2626';
      roundRect(c, -w / 2 + 3, h / 2 - 13, w - 6, 10, 4); c.fill();
    }

    c.textAlign = 'center'; c.textBaseline = 'middle';
    c.font = `${isBig ? 18 : 15}px sans-serif`;
    c.fillText(st.icon, 0, -h * 0.21);

    c.font = `900 ${isBig ? 12.5 : 10.5}px "M PLUS Rounded 1c", system-ui, sans-serif`;
    if (t.type === 'payday') {
      c.fillStyle = '#7f1d1d';
      c.fillText(t.label, 0, h * 0.08);
      c.font = '900 8px "M PLUS Rounded 1c", system-ui, sans-serif';
      c.fillStyle = '#fef08a';
      c.fillText('PAYDAY', 0, h * 0.34);
    } else if (t.type === 'goal') {
      c.fillStyle = st.text;
      c.fillText(t.label, 0, h * 0.08);
      c.font = '900 9px "M PLUS Rounded 1c", system-ui, sans-serif';
      c.fillText(t.sublabel, 0, h * 0.33);
    } else {
      c.lineWidth = 2.6; c.strokeStyle = 'rgba(15, 23, 42, 0.45)';
      c.strokeText(t.label, 0, h * 0.11);
      c.fillStyle = st.text; c.fillText(t.label, 0, h * 0.11);
      c.font = '800 8.5px "M PLUS Rounded 1c", system-ui, sans-serif';
      c.fillStyle = 'rgba(255,255,255,0.94)';
      c.fillText(t.sublabel || '', 0, h * 0.35);
    }
    c.restore();
  }

  // ==================== PHYSICAL 2.5D ON-MAP BASE PLOTS (WITH LIVE OWNERSHIP FLAGS!) ====================
  function drawBasePlot(c, base, ownerPlayer, nowSec) {
    const data = D();
    const isOwned = Boolean(ownerPlayer);
    const col = isOwned ? data.CAR_COLORS[ownerPlayer.colorIdx % data.CAR_COLORS.length] : null;

    c.save();
    c.translate(base.x, base.y);

    // 1. Property Lot Pad (lightweight drop offset + outer glow stroke, zero shadowBlur!)
    c.fillStyle = 'rgba(15, 23, 42, 0.18)';
    roundRect(c, -65, -41, 136, 94, 18);
    c.fill();
    if (isOwned) {
      c.save();
      c.globalAlpha = 0.25;
      c.lineWidth = 14;
      c.strokeStyle = col.body;
      roundRect(c, -68, -46, 136, 94, 18);
      c.stroke();
      c.restore();
    }
    c.save();
    roundRect(c, -68, -46, 136, 94, 18);
    c.fillStyle = isOwned ? '#fffdf5' : 'rgba(255, 255, 255, 0.85)';
    c.fill();
    c.lineWidth = isOwned ? 6 : 3.5;
    c.strokeStyle = isOwned ? col.body : '#16a34a';
    if (!isOwned) c.setLineDash([9, 6]);
    c.stroke();
    c.restore();

    // 2. Custom miniature house silhouette + emoji emblem
    c.save();
    c.fillStyle = 'rgba(15,23,42,0.16)';
    c.beginPath(); c.ellipse(-6, 10, 36, 12, 0, 0, Math.PI * 2); c.fill();
    // Base pedestal
    const roofCol = isOwned ? col.body : '#0284c7';
    c.fillStyle = '#fff7ed'; c.strokeStyle = '#334155'; c.lineWidth = 2.5;
    roundRect(c, -30, -14, 48, 28, 6); c.fill(); c.stroke();
    c.fillStyle = roofCol;
    c.beginPath(); c.moveTo(-36, -12); c.lineTo(-6, -34); c.lineTo(24, -12); c.closePath(); c.fill(); c.stroke();
    c.font = '24px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText(base.icon, -6, -1);
    c.restore();

    // 3. Ownership Flag + Live Polandball Standing in Yard!
    if (isOwned) {
      // Tall waving pennant flag in owner's car color
      const fx = 34, fy = 12;
      c.strokeStyle = '#334155'; c.lineWidth = 4;
      c.beginPath(); c.moveTo(fx, fy); c.lineTo(fx, fy - 60); c.stroke();
      const wave = Math.sin(nowSec * 5 + base.x) * 4;
      c.fillStyle = col.body; c.strokeStyle = '#ffffff'; c.lineWidth = 2.5;
      c.beginPath();
      c.moveTo(fx, fy - 58);
      c.lineTo(fx + 38, fy - 46 + wave);
      c.lineTo(fx, fy - 33);
      c.closePath(); c.fill(); c.stroke();
      c.font = '900 11px "M PLUS Rounded 1c", system-ui, sans-serif';
      c.fillStyle = '#ffffff'; c.textAlign = 'left';
      c.fillText(`${ownerPlayer.idx + 1}P`, fx + 4, fy - 44 + wave * 0.35);

      // Owner's live Polandball character proudly standing beside the house!
      if (window.PBRenderer) {
        window.PBRenderer.drawBall(c, 34, 4, 15, ownerPlayer.countryId, { mood: 'happy', time: nowSec, cached: true });
      }
    }

    // 4. Property Signboard (shows "売出中 $XXXK" OR "1P プレイヤー1 所有")
    const statusText = isOwned
      ? `🚩 ${ownerPlayer.idx + 1}P ${ownerPlayer.name} 所有`
      : `売出中 ${data.formatMoney(base.cost).replace(',000', 'K')}`;
    c.font = '900 13px "M PLUS Rounded 1c", system-ui, sans-serif';
    const sw = Math.max(122, c.measureText(statusText).width + 18);
    roundRect(c, -sw / 2, -68, sw, 26, 13);
    c.fillStyle = isOwned ? col.body : '#16a34a'; c.fill();
    c.lineWidth = 2.5; c.strokeStyle = '#ffffff'; c.stroke();
    c.fillStyle = '#ffffff'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText(statusText, 0, -54.5);

    // 5. Base Name Tag below lot
    c.font = '900 13px "M PLUS Rounded 1c", system-ui, sans-serif';
    const nw = c.measureText(base.name).width + 16;
    roundRect(c, -nw / 2, 32, nw, 24, 10);
    c.fillStyle = 'rgba(15, 23, 42, 0.88)'; c.fill();
    c.lineWidth = 2; c.strokeStyle = isOwned ? col.light : '#fde047'; c.stroke();
    c.fillStyle = '#ffffff'; c.fillText(base.name, 0, 44.5);

    c.restore();
  }

  // ==================== SCENIC 2.5D PROPS ====================
  function drawMountain(c, m, nowSec) {
    c.save(); c.translate(m.x, m.y); c.scale(m.scale, m.scale);
    c.fillStyle = 'rgba(15, 23, 42, 0.22)';
    c.beginPath(); c.ellipse(16, 12, 54, 24, 0, 0, Math.PI * 2); c.fill();
    c.beginPath(); c.moveTo(-54, 14); c.lineTo(0, -64); c.lineTo(10, 20); c.closePath();
    c.fillStyle = m.color; c.fill();
    c.beginPath(); c.moveTo(0, -64); c.lineTo(54, 14); c.lineTo(10, 20); c.closePath();
    c.fillStyle = 'rgba(30,41,59,0.5)'; c.fill();
    if (m.snow) {
      c.fillStyle = '#f8fafc';
      c.beginPath(); c.moveTo(0, -64); c.lineTo(-17, -37); c.lineTo(0, -30); c.lineTo(17, -36); c.closePath(); c.fill();
    } else if (m.volcano) {
      c.fillStyle = '#ef4444'; c.beginPath(); c.ellipse(0, -60, 14, 6, 0, 0, Math.PI * 2); c.fill();
      c.fillStyle = '#fde047'; c.beginPath(); c.ellipse(0, -60, 8, 3.5, 0, 0, Math.PI * 2); c.fill();
      for (let i = 0; i < 3; i++) {
        const ph = (nowSec * 0.45 + i * 0.33) % 1;
        c.fillStyle = `rgba(226,232,240,${(1 - ph) * 0.5})`;
        c.beginPath(); c.arc(Math.sin(nowSec + i) * 9 + ph * 14, -70 - ph * 44, 7 + ph * 12, 0, Math.PI * 2); c.fill();
      }
    }
    c.restore();
  }

  function drawTree(c, tr) {
    c.save(); c.translate(tr.x, tr.y); c.scale(tr.s, tr.s);
    c.fillStyle = 'rgba(15, 23, 42, 0.2)'; c.beginPath(); c.ellipse(6, 7, 15, 7, 0, 0, Math.PI * 2); c.fill();
    if (tr.kind === 'pine') {
      c.fillStyle = '#78350f'; c.fillRect(-4, -2, 8, 12);
      for (let i = 0; i < 3; i++) {
        c.fillStyle = i === 2 ? '#22c55e' : '#15803d';
        c.beginPath(); c.moveTo(-19 + i * 4, -2 - i * 11); c.lineTo(0, -24 - i * 11); c.lineTo(19 - i * 4, -2 - i * 11); c.closePath(); c.fill();
      }
    } else if (tr.kind === 'palm') {
      c.strokeStyle = '#92400e'; c.lineWidth = 7; c.lineCap = 'round';
      c.beginPath(); c.moveTo(0, 8); c.quadraticCurveTo(8, -14, 2, -30); c.stroke();
      c.fillStyle = '#16a34a';
      for (let a = 0; a < 5; a++) {
        c.save(); c.translate(2, -30); c.rotate((a / 5) * Math.PI * 2 + 0.3);
        c.beginPath(); c.ellipse(14, 0, 16, 5.5, 0.2, 0, Math.PI * 2); c.fill(); c.restore();
      }
    } else {
      c.fillStyle = '#78350f'; c.fillRect(-4, -4, 8, 14);
      const og = c.createRadialGradient(-5, -20, 4, 0, -16, 19);
      og.addColorStop(0, '#86efac'); og.addColorStop(1, '#16a34a');
      c.fillStyle = og; c.beginPath(); c.arc(0, -17, 18, 0, Math.PI * 2); c.fill();
    }
    c.restore();
  }

  function drawBuilding(c, b, nowSec) {
    c.save(); c.translate(b.x, b.y);
    c.fillStyle = 'rgba(15, 23, 42, 0.24)'; c.beginPath(); c.ellipse(8, 14, 48, 20, 0, 0, Math.PI * 2); c.fill();
    if (b.type === 'dome') {
      roundRect(c, -38, -8, 76, 26, 8); c.fillStyle = '#e2e8f0'; c.fill(); c.strokeStyle = '#334155'; c.lineWidth = 2.5; c.stroke();
      c.fillStyle = '#38bdf8'; c.beginPath(); c.arc(0, -8, 32, Math.PI, 0); c.closePath(); c.fill(); c.stroke();
    } else if (b.type === 'factory') {
      c.fillStyle = '#f97316'; c.strokeStyle = '#7c2d12'; c.lineWidth = 2.5;
      roundRect(c, -34, -32, 38, 48, 5); c.fill(); c.stroke();
      c.fillStyle = '#cbd5e1'; roundRect(c, 4, -46, 30, 62, 5); c.fill(); c.stroke();
    } else if (b.type === 'arch') {
      c.strokeStyle = '#fb7185'; c.lineWidth = 14; c.lineCap = 'round';
      c.beginPath(); c.arc(0, 8, 38, Math.PI, 0); c.stroke();
      c.font = '24px sans-serif'; c.textAlign = 'center'; c.fillText('💛', 0, -28 + Math.sin(nowSec * 3) * 3);
    } else if (b.type === 'house_show') {
      ['#ef4444', '#3b82f6', '#eab308'].forEach((col, idx) => {
        const hx = (idx - 1) * 30;
        c.fillStyle = '#fffbeb'; c.strokeStyle = '#475569'; c.lineWidth = 2;
        c.fillRect(hx - 11, -8, 22, 22); c.strokeRect(hx - 11, -8, 22, 22);
        c.fillStyle = col; c.beginPath(); c.moveTo(hx - 14, -8); c.lineTo(hx, -22); c.lineTo(hx + 14, -8); c.closePath(); c.fill(); c.stroke();
      });
    } else if (b.type === 'bank') {
      c.fillStyle = '#0f766e'; c.strokeStyle = '#042f2e'; c.lineWidth = 2.5;
      roundRect(c, -28, -50, 56, 66, 6); c.fill(); c.stroke();
      c.font = '900 18px "M PLUS Rounded 1c", system-ui, sans-serif'; c.fillStyle = '#fef08a'; c.textAlign = 'center'; c.fillText('$', 0, -58);
    } else if (b.type === 'temple') {
      for (let t = 0; t < 4; t++) {
        const tw = 80 - t * 16;
        c.fillStyle = t % 2 === 0 ? '#d97706' : '#f59e0b'; c.strokeStyle = '#78350f'; c.lineWidth = 2;
        roundRect(c, -tw / 2, 4 - t * 13, tw, 15, 3); c.fill(); c.stroke();
      }
      c.font = '20px sans-serif'; c.textAlign = 'center'; c.fillText('💎', 0, -45);
    } else if (b.type === 'palace') {
      c.fillStyle = '#fef08a'; c.strokeStyle = '#a16207'; c.lineWidth = 3;
      roundRect(c, -48, -22, 96, 42, 6); c.fill(); c.stroke();
      for (const tx of [-38, 0, 38]) {
        c.fillStyle = '#eab308';
        c.beginPath(); c.moveTo(tx - 15, -22); c.lineTo(tx, tx === 0 ? -70 : -52); c.lineTo(tx + 15, -22); c.closePath(); c.fill(); c.stroke();
      }
      c.font = '26px sans-serif'; c.textAlign = 'center'; c.fillText('👑', 0, -82);
    } else if (b.type === 'pioneer_camp') {
      // Cozy log cabin
      c.fillStyle = '#92400e'; c.strokeStyle = '#451a03'; c.lineWidth = 2.5;
      roundRect(c, -40, -14, 52, 30, 5); c.fill(); c.stroke();
      // Roof
      c.fillStyle = '#b45309';
      c.beginPath(); c.moveTo(-46, -12); c.lineTo(-14, -36); c.lineTo(18, -12); c.closePath(); c.fill(); c.stroke();
      // Warm doorway
      c.fillStyle = '#fef3c7';
      roundRect(c, -21, -1, 14, 17, 3); c.fill(); c.stroke();
      // Tent next to cabin
      c.fillStyle = '#f59e0b';
      c.beginPath(); c.moveTo(14, 14); c.lineTo(30, -14); c.lineTo(46, 14); c.closePath(); c.fill(); c.stroke();
      c.fillStyle = '#78350f';
      c.beginPath(); c.moveTo(25, 14); c.lineTo(30, -2); c.lineTo(35, 14); c.closePath(); c.fill();
      // Animated campfire with crossed logs clearly beside the cabin
      const flicker = 1 + Math.sin(nowSec * 9) * 0.14;
      c.save();
      c.translate(-56, 4);
      c.fillStyle = 'rgba(251, 146, 60, 0.4)';
      c.beginPath(); c.arc(0, 0, 15 * flicker, 0, Math.PI * 2); c.fill();
      c.strokeStyle = '#78350f'; c.lineWidth = 4; c.lineCap = 'round';
      c.beginPath(); c.moveTo(-8, 10); c.lineTo(8, 2); c.moveTo(-8, 2); c.lineTo(8, 10); c.stroke();
      c.font = '20px sans-serif'; c.textAlign = 'center'; c.fillText('🔥', 0, 4);
      c.restore();
    }
    if (b.label) {
      c.font = '900 13px "M PLUS Rounded 1c", system-ui, sans-serif';
      const lw = c.measureText(b.label).width + 14;
      roundRect(c, -lw / 2, 20, lw, 22, 10);
      c.fillStyle = 'rgba(255,255,255,0.95)'; c.fill(); c.strokeStyle = '#334155'; c.lineWidth = 2; c.stroke();
      c.fillStyle = '#0f172a'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(b.label, 0, 31.5);
    }
    c.restore();
  }

  // ==================== 6-SEAT PLASTIC OPEN-TOP CAR + LIVE POLANDBALLS ====================
  function drawExplorerCar(c, player, pIdx, vis, isActive, nowSec) {
    const data = D();
    const col = data.CAR_COLORS[pIdx % data.CAR_COLORS.length];
    const bounce = vis.bounce || 0;
    const isMoving = bounce > 0.05;
    const mood = (nowSec < (vis.moodUntil || 0)) ? vis.mood : (isMoving ? 'dash' : 'normal');
    const shakeX = (nowSec < (vis.shakeUntil || 0)) ? Math.sin(nowSec * 52) * 5 : 0;

    c.save();
    c.translate(vis.x + shakeX, vis.y - bounce * 16);

    if (isActive) {
      const pulse = 1 + Math.sin(nowSec * 5) * 0.1;
      c.strokeStyle = '#fef08a'; c.lineWidth = 5;
      c.beginPath(); c.ellipse(0, 14, 52 * pulse, 27 * pulse, 0, 0, Math.PI * 2); c.stroke();
    }

    c.fillStyle = 'rgba(15,23,42,0.34)';
    c.beginPath(); c.ellipse(3, 18 + bounce * 14, 46, 19, 0, 0, Math.PI * 2); c.fill();

    const flipX = Math.cos(vis.angle || 0) < -0.15 ? -1 : 1;
    c.save(); c.scale(flipX, 1);
    for (const wx of [-27, 25]) {
      c.fillStyle = '#0f172a'; c.beginPath(); c.arc(wx, 14, 10, 0, Math.PI * 2); c.fill();
      c.fillStyle = '#e2e8f0'; c.beginPath(); c.arc(wx, 14, 4.5, 0, Math.PI * 2); c.fill();
    }
    const bg = c.createLinearGradient(0, -14, 0, 14);
    bg.addColorStop(0, col.light); bg.addColorStop(0.4, col.body); bg.addColorStop(1, col.dark);
    c.fillStyle = bg; c.strokeStyle = '#0f172a'; c.lineWidth = 2.6;
    roundRect(c, -45, -6, 90, 20, 9); c.fill(); c.stroke();
    c.fillStyle = '#1e293b'; roundRect(c, -35, -12, 60, 9, 4); c.fill();
    c.fillStyle = 'rgba(186,230,253,0.78)'; c.strokeStyle = '#e2e8f0'; c.lineWidth = 2;
    c.beginPath(); c.moveTo(21, -6); c.lineTo(14, -21); c.lineTo(22, -21); c.lineTo(31, -6); c.closePath(); c.fill(); c.stroke();
    c.fillStyle = '#fef08a'; c.beginPath(); c.ellipse(43, 1, 3.8, 4.8, 0, 0, Math.PI * 2); c.fill();
    c.restore();

    const PB = window.PBRenderer;
    if (PB && typeof PB.drawBall === 'function') {
      const driverX = flipX > 0 ? 11 : -11;
      const partnerX = flipX > 0 ? -4 : 4;
      const rearXs = flipX > 0 ? [-18, -28, -36, -42] : [18, 28, 36, 42];
      const visAllies = (player.allies || []).slice(0, 4);
      for (let i = visAllies.length - 1; i >= 0; i--) {
        PB.drawBall(c, rearXs[i], i % 2 === 0 ? -14 : -19, 10, visAllies[i].id, { mood: isMoving ? 'happy' : 'normal', time: nowSec + i * 0.7, moving: isMoving, cached: true });
      }
      if ((player.allies || []).length > 4) {
        c.fillStyle = '#facc15'; c.strokeStyle = '#0f172a'; c.lineWidth = 2;
        roundRect(c, -52, -36, 24, 15, 7); c.fill(); c.stroke();
        c.fillStyle = '#0f172a'; c.font = '900 10px "M PLUS Rounded 1c", system-ui, sans-serif'; c.textAlign = 'center';
        c.fillText(`+${player.allies.length - 4}`, -40, -25);
      }
      if (player.partner) {
        PB.drawBall(c, partnerX, -19, 13, player.partner.id, { mood: mood === 'hurt' ? 'hurt' : 'happy', time: nowSec + 0.4, moving: isMoving, cached: true });
      }
      PB.drawBall(c, driverX, -15, 16, player.countryId, { mood, time: nowSec, moving: isMoving, cached: true });
    }

    const tag = vis.compactTag ? `${pIdx + 1}P` : `${pIdx + 1}P ${player.name}`;
    c.font = '900 12px "M PLUS Rounded 1c", system-ui, sans-serif';
    const tw = c.measureText(tag).width + 14;
    roundRect(c, -tw / 2, -56, tw, 20, 10);
    c.fillStyle = isActive ? '#fef08a' : 'rgba(15, 23, 42, 0.86)'; c.fill();
    c.lineWidth = 2; c.strokeStyle = col.body; c.stroke();
    c.fillStyle = isActive ? '#0f172a' : '#ffffff';
    c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(tag, 0, -45.5);
    c.restore();
  }

  // ==================== FX & ANIMATION API ====================
  function syncState(state) {
    lastState = state;
    const data = D();
    if (!state || !state.players) return;
    state.players.forEach((p, idx) => {
      const tile = data.TILES[p.tileId] || data.TILES.start;
      if (!carVis[idx]) {
        carVis[idx] = { x: tile.x, y: tile.y, angle: tile.angle, bounce: 0, mood: 'normal', moodUntil: 0, shakeUntil: 0 };
      } else if (!carVis[idx].animating) {
        carVis[idx].x = tile.x; carVis[idx].y = tile.y; carVis[idx].angle = tile.angle;
      }
    });
  }

  function animateCarHop(playerIdx, fromTileId, toTileId, durationMs = 200) {
    const data = D();
    const fromT = data.TILES[fromTileId] || data.TILES.start;
    const toT = data.TILES[toTileId] || data.TILES.start;
    if (!carVis[playerIdx]) carVis[playerIdx] = { x: fromT.x, y: fromT.y, angle: fromT.angle, bounce: 0, mood: 'normal', moodUntil: 0 };
    const vis = carVis[playerIdx];
    vis.animating = true;
    const ang = Math.atan2(toT.y - fromT.y, toT.x - fromT.x);
    if (Math.hypot(toT.x - fromT.x, toT.y - fromT.y) > 4) vis.angle = ang;

    if (particles.length < 120) {
      particles.push({ x: fromT.x, y: fromT.y + 8, vx: (Math.random() - 0.5) * 30, vy: -15, life: 0.4, maxLife: 0.4, r: 8, color: 'rgba(255,255,255,0.75)' });
    }

    if (cam.mode === 'follow') {
      cam.tx = toT.x + data.TABLE_MARGIN_X;
      cam.ty = toT.y + data.TABLE_MARGIN_Y;
    }

    return new Promise((resolve) => {
      const start = performance.now();
      function tick(now) {
        const t = Math.min(1, (now - start) / durationMs);
        vis.x = fromT.x + (toT.x - fromT.x) * t;
        vis.y = fromT.y + (toT.y - fromT.y) * t;
        vis.bounce = Math.sin(t * Math.PI);
        if (t < 1) requestAnimationFrame(tick);
        else { vis.x = toT.x; vis.y = toT.y; vis.bounce = 0; vis.animating = false; resolve(); }
      }
      requestAnimationFrame(tick);
    });
  }

  function spawnPopup(playerIdx, text, color = '#16a34a', mood = 'happy') {
    const vis = carVis[playerIdx];
    if (!vis) return;
    const nowSec = performance.now() / 1000;
    vis.mood = mood; vis.moodUntil = nowSec + 2.0;
    if (mood === 'hurt') vis.shakeUntil = nowSec + 0.45;
    if (floatTexts.length >= 16) floatTexts.shift();
    floatTexts.push({ x: vis.x, y: vis.y - 68, vy: -42, text, color, life: 1.5, maxLife: 1.5 });
    if (text.includes('$')) {
      const bc = text.startsWith('-') ? '#fecaca' : '#bbf7d0';
      const billCount = isCompactGpu ? 4 : 6;
      for (let i = 0; i < billCount; i++) {
        if (flyingBills.length >= 36) flyingBills.shift();
        flyingBills.push({ x: vis.x, y: vis.y - 25, vx: (Math.random() - 0.5) * 140, vy: -110 - Math.random() * 80, rot: Math.random() * Math.PI, vr: (Math.random() - 0.5) * 6, color: bc, life: 1.1, maxLife: 1.1 });
      }
    }
  }

  function spawnConfetti(playerIdx, count = 24) {
    const vis = carVis[playerIdx] || { x: D().BOARD_W / 2, y: D().BOARD_H / 2 };
    const cols = ['#ef4444', '#facc15', '#22c55e', '#3b82f6', '#ec4899', '#a855f7'];
    const n = isCompactGpu ? Math.ceil(count * 0.65) : count;
    for (let i = 0; i < n; i++) {
      if (particles.length >= 120) break;
      particles.push({ x: vis.x, y: vis.y - 30, vx: (Math.random() - 0.5) * 260, vy: -160 - Math.random() * 140, life: 1.5 + Math.random() * 0.6, maxLife: 2.1, r: 5 + Math.random() * 5, color: cols[i % cols.length], confetti: true });
    }
  }

  function spawnConfettiAt(bx, by, count = 28) {
    const cols = ['#ef4444', '#facc15', '#22c55e', '#3b82f6', '#ec4899', '#a855f7'];
    const n = isCompactGpu ? Math.ceil(count * 0.65) : count;
    for (let i = 0; i < n; i++) {
      if (particles.length >= 120) break;
      particles.push({ x: bx, y: by - 24, vx: (Math.random() - 0.5) * 240, vy: -150 - Math.random() * 140, life: 1.4 + Math.random() * 0.6, maxLife: 2.0, r: 5 + Math.random() * 5, color: cols[i % cols.length], confetti: true });
    }
  }

  // ==================== ADAPTIVE RENDER LOOP WITH VIEWPORT CHUNK CULLING ====================
  function loop(now) {
    if (paused || (typeof document !== 'undefined' && document.hidden)) {
      rafId = null;
      return;
    }

    const rouletteOv = typeof document !== 'undefined' ? document.getElementById('roulette-overlay') : null;
    if (rouletteOv && !rouletteOv.classList.contains('hidden')) {
      lastNow = now;
      rafId = requestAnimationFrame(loop);
      return;
    }

    const modalOv = typeof document !== 'undefined' ? document.getElementById('card-modal-overlay') : null;
    const modalOpen = Boolean(modalOv && !modalOv.classList.contains('hidden'));
    const isActiveMotion = dragging || activePointers.size > 0 ||
      particles.length > 0 || flyingBills.length > 0 || floatTexts.length > 0 ||
      Math.hypot(cam.tx - cam.x, cam.ty - cam.y) > 1.5 ||
      Math.abs(cam.tzoom - cam.zoom) > 0.0015 ||
      Object.values(carVis).some((v) => v.animating) ||
      Boolean(window.PBJRoulette && window.PBJRoulette.isSpinning());

    if (modalOpen && !isActiveMotion && now - lastDrawNow < 66) {
      rafId = requestAnimationFrame(loop);
      return;
    }
    if (isCompactGpu && !isActiveMotion && now - lastDrawNow < 32) {
      rafId = requestAnimationFrame(loop);
      return;
    }
    lastDrawNow = now;

    const dt = Math.min(0.05, Math.max(0.001, (now - lastNow) / 1000));
    lastNow = now;
    const nowSec = now / 1000;
    if (window.PBJRoulette) window.PBJRoulette.step(now);

    if (ctx && staticChunks.length > 0) {
      const lerp = 1 - Math.exp(-8 * dt);
      cam.x += (cam.tx - cam.x) * lerp;
      cam.y += (cam.ty - cam.y) * lerp;
      cam.zoom += (cam.tzoom - cam.zoom) * lerp;

      const dpr = getDpr();
      const vw = canvas.width / dpr;
      const vh = canvas.height / dpr;

      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const sizeKey = `${vw}x${vh}`;
      if (!cachedWoodBg || cachedWoodSize !== sizeKey) {
        cachedWoodSize = sizeKey;
        const bgWood = ctx.createLinearGradient(0, 0, vw, vh);
        bgWood.addColorStop(0, '#6a4126'); bgWood.addColorStop(0.5, '#54321c'); bgWood.addColorStop(1, '#3e2313');
        cachedWoodBg = bgWood;
      }
      ctx.fillStyle = cachedWoodBg; ctx.fillRect(0, 0, vw, vh);
      for (let py = 0; py < vh; py += 64) {
        ctx.fillStyle = (Math.floor(py / 64) % 2 === 0) ? 'rgba(255,215,170,0.035)' : 'rgba(20,10,4,0.05)';
        ctx.fillRect(0, py, vw, 64);
        ctx.strokeStyle = 'rgba(25,12,5,0.28)'; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.moveTo(0, py); ctx.lineTo(vw, py); ctx.stroke();
      }

      // Compute visible world rectangle for chunk culling
      const halfW = (vw / 2) / cam.zoom;
      const halfH = (vh / 2) / cam.zoom;
      const visL = cam.x - halfW - 60, visR = cam.x + halfW + 60;
      const visT = cam.y - halfH - 60, visB = cam.y + halfH + 60;

      ctx.translate(vw / 2, vh / 2);
      ctx.scale(cam.zoom, cam.zoom);
      ctx.translate(-cam.x, -cam.y);

      for (const ch of staticChunks) {
        if (ch.x + ch.w >= visL && ch.x <= visR && ch.y + ch.h >= visT && ch.y <= visB) {
          ctx.drawImage(ch.canvas, ch.x, ch.y, ch.w, ch.h);
        }
      }

      const data = D();
      const bVisL = visL - data.TABLE_MARGIN_X - 180;
      const bVisR = visR - data.TABLE_MARGIN_X + 180;
      const bVisT = visT - data.TABLE_MARGIN_Y - 180;
      const bVisB = visB - data.TABLE_MARGIN_Y + 180;

      ctx.save();
      ctx.translate(data.TABLE_MARGIN_X, data.TABLE_MARGIN_Y);

      // Live embedded 1-10 plastic roulette wheel in Panel 1 (viewport-culled)
      if (window.PBJRoulette) {
        const rw = data.ROULETTE_WELL;
        if (rw.x + rw.r >= bVisL && rw.x - rw.r <= bVisR && rw.y + rw.r >= bVisT && rw.y - rw.r <= bVisB) {
          window.PBJRoulette.drawWheel(ctx, rw.x, rw.y, rw.r, window.PBJRoulette.getAngle(), window.PBJRoulette.getFlapper(), { detailed: true, shadow: true });
        }
      }

      // Z-sort animated props + visible Base Plots + Explorer Cars (static props are baked into chunks!)
      const drawables = [];
      for (const m of data.MOUNTAINS) {
        if (m.volcano && m.x >= bVisL && m.x <= bVisR && m.y >= bVisT && m.y <= bVisB) {
          drawables.push({ y: m.y + 8, fn: () => drawMountain(ctx, m, nowSec) });
        }
      }
      for (const b of data.BUILDINGS) {
        if ((b.type === 'arch' || b.type === 'pioneer_camp') && b.x >= bVisL && b.x <= bVisR && b.y >= bVisT && b.y <= bVisB) {
          drawables.push({ y: b.y + 14, fn: () => drawBuilding(ctx, b, nowSec) });
        }
      }

      // All 12 physical on-map Base / House plots (viewport-culled, live ownership flags + Polandballs!)
      const owners = lastState?.baseOwners || {};
      for (const base of data.BASES) {
        if (base.x < bVisL || base.x > bVisR || base.y < bVisT || base.y > bVisB) continue;
        const ownerIdx = owners[base.id];
        const owner = (ownerIdx !== undefined && lastState?.players) ? lastState.players[ownerIdx] : null;
        drawables.push({ y: base.y + 20, fn: () => drawBasePlot(ctx, base, owner, nowSec) });
      }

      if (lastState && lastState.players) {
        const groups = {};
        lastState.players.forEach((p, idx) => {
          const vis = carVis[idx]; if (!vis) return;
          const key = vis.animating ? `anim_${idx}` : p.tileId;
          if (!groups[key]) groups[key] = [];
          groups[key].push(idx);
        });
        Object.values(groups).forEach((idxs) => {
          idxs.forEach((idx, gi) => {
            const vis = carVis[idx];
            const ox = idxs.length > 1 ? ((gi % 2 === 0 ? -1 : 1) * 30) : 0;
            const oy = idxs.length > 1 ? (gi < 2 ? -22 : 22) : 0;
            const sx = vis.x + ox, sy = vis.y + oy;
            if (sx < bVisL || sx > bVisR || sy < bVisT || sy > bVisB) return;
            const shifted = { ...vis, x: sx, y: sy, compactTag: idxs.length > 1 };
            const isActive = lastState.turnIdx === idx && lastState.phase !== 'settlement';
            drawables.push({ y: shifted.y + 34 + (isActive ? 2 : 0), fn: () => drawExplorerCar(ctx, lastState.players[idx], idx, shifted, isActive, nowSec) });
          });
        });
      }

      drawables.sort((a, b) => a.y - b.y);
      for (const d of drawables) d.fn();

      // Gentle drifting clouds (culled when offscreen)
      for (const cl of clouds) {
        cl.x += cl.speed * dt;
        if (cl.x > data.BOARD_W + 220) cl.x = -220;
        if (cl.x < bVisL || cl.x > bVisR || cl.y < bVisT || cl.y > bVisB) continue;
        ctx.save(); ctx.translate(cl.x, cl.y); ctx.scale(cl.s, cl.s);
        ctx.fillStyle = 'rgba(255,255,255,0.22)';
        ctx.beginPath(); ctx.arc(-22, 0, 22, 0, Math.PI * 2); ctx.arc(0, -10, 28, 0, Math.PI * 2); ctx.arc(26, 2, 20, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      }

      // Particles & Confetti
      for (let i = particles.length - 1; i >= 0; i--) {
        const pt = particles[i]; pt.life -= dt;
        if (pt.life <= 0) { particles.splice(i, 1); continue; }
        pt.x += pt.vx * dt; pt.y += pt.vy * dt;
        if (pt.confetti) pt.vy += 260 * dt;
        ctx.save(); ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife); ctx.fillStyle = pt.color;
        if (pt.confetti) { ctx.translate(pt.x, pt.y); ctx.rotate(pt.life * 8); ctx.fillRect(-pt.r, -pt.r * 0.5, pt.r * 2, pt.r); }
        else { ctx.beginPath(); ctx.arc(pt.x, pt.y, pt.r, 0, Math.PI * 2); ctx.fill(); }
        ctx.restore();
      }

      // Flying toy bills
      for (let i = flyingBills.length - 1; i >= 0; i--) {
        const b = flyingBills[i]; b.life -= dt;
        if (b.life <= 0) { flyingBills.splice(i, 1); continue; }
        b.x += b.vx * dt; b.y += b.vy * dt; b.vy += 220 * dt; b.rot += b.vr * dt;
        ctx.save(); ctx.globalAlpha = Math.max(0, b.life / b.maxLife);
        ctx.translate(b.x, b.y); ctx.rotate(b.rot);
        ctx.fillStyle = b.color; ctx.strokeStyle = '#065f46'; ctx.lineWidth = 1.5;
        ctx.fillRect(-14, -7, 28, 14); ctx.strokeRect(-14, -7, 28, 14); ctx.restore();
      }

      // Floating delta text popups
      for (let i = floatTexts.length - 1; i >= 0; i--) {
        const ft = floatTexts[i]; ft.life -= dt;
        if (ft.life <= 0) { floatTexts.splice(i, 1); continue; }
        ft.y += ft.vy * dt; ft.vy *= 0.96;
        ctx.save(); ctx.globalAlpha = Math.max(0, ft.life / ft.maxLife);
        ctx.font = '900 30px "M PLUS Rounded 1c", system-ui, sans-serif';
        ctx.textAlign = 'center'; ctx.lineWidth = 6; ctx.strokeStyle = '#ffffff';
        ctx.strokeText(ft.text, ft.x, ft.y); ctx.fillStyle = ft.color; ctx.fillText(ft.text, ft.x, ft.y); ctx.restore();
      }

      ctx.restore();
      ctx.restore();
    }

    rafId = requestAnimationFrame(loop);
  }

  function roundRect(c, x, y, w, h, r) {
    const rr = Math.min(r, w / 2, h / 2);
    c.beginPath();
    c.moveTo(x + rr, y);
    c.arcTo(x + w, y, x + w, y + h, rr);
    c.arcTo(x + w, y + h, x, y + h, rr);
    c.arcTo(x, y + h, x, y, rr);
    c.arcTo(x, y, x + w, y, rr);
    c.closePath();
  }

  return { init, resize, syncState, animateCarHop, spawnPopup, spawnConfetti, spawnConfettiAt, fitOverview, focusPlayer, focusBase, focusPoint, zoomBy, setPaused, getCamMode: () => cam.mode };
})();
