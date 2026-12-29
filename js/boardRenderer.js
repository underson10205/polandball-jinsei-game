// 2.5D Classic Tabletop "Game of Life" Board Renderer (Authentic Folding Cardboard + Plastic Set Pieces + 6-Seat Cars & Polandballs)
window.PBJBoard = (() => {
  const D = () => window.PBJData;
  let canvas = null;
  let ctx = null;
  let staticCanvas = null; // Cached tabletop + folding cardboard + terrain + roads + printed tiles
  let totalW = 0;
  let totalH = 0;

  // Camera state (in world coordinates relative to staticCanvas origin)
  const cam = {
    x: 1380,
    y: 950,
    zoom: 0.62,
    tx: 1380,
    ty: 950,
    tzoom: 0.62,
    mode: 'overview' // 'follow' | 'overview' | 'manual'
  };

  // Visual car positions for smooth step animation
  const carVis = {}; // playerIdx -> { x, y, angle, bounce, mood, moodUntil, shakeUntil }
  const particles = [];
  const floatTexts = [];
  const flyingBills = [];
  const clouds = [
    { x: 300, y: 180, s: 1.1, speed: 9 },
    { x: 1450, y: 120, s: 0.9, speed: 7 },
    { x: 2150, y: 310, s: 1.2, speed: 8 },
    { x: 980, y: 1390, s: 0.95, speed: 6 }
  ];

  let lastState = null;
  let dragging = false;
  let dragStart = { x: 0, y: 0, camX: 0, camY: 0 };
  let activePointers = new Map();
  let lastPinchDist = 0;
  let rafId = null;
  let lastNow = 0;

  function init(canvasEl) {
    canvas = canvasEl;
    ctx = canvas.getContext('2d');
    const data = D();
    totalW = data.BOARD_W + data.TABLE_MARGIN_X * 2;
    totalH = data.BOARD_H + data.TABLE_MARGIN_Y * 2;

    buildStaticLayer();
    bindCameraControls();
    resize();
    fitOverview(true);
    window.addEventListener('resize', resize);

    if (!rafId) {
      lastNow = performance.now();
      rafId = requestAnimationFrame(loop);
    }
  }

  function resize() {
    if (!canvas) return;
    const rect = canvas.parentElement.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(320, Math.floor(rect.width));
    const h = Math.max(240, Math.floor(rect.height));
    canvas.width = Math.floor(w * dpr);
    canvas.height = Math.floor(h * dpr);
    canvas.style.width = w + 'px';
    canvas.style.height = h + 'px';
    if (cam.mode === 'overview') fitOverview(false);
  }

  function getOverviewZoom() {
    if (!canvas) return 0.5;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const vw = canvas.width / dpr;
    const vh = canvas.height / dpr;
    return Math.min(vw / (totalW - 80), vh / (totalH - 60)) * 0.98;
  }

  function fitOverview(instant = false) {
    cam.mode = 'overview';
    const data = D();
    cam.tx = data.TABLE_MARGIN_X + data.BOARD_W / 2;
    cam.ty = data.TABLE_MARGIN_Y + data.BOARD_H / 2;
    cam.tzoom = Math.max(0.12, Math.min(1.0, getOverviewZoom()));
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
    const px = (vis ? vis.x : tile.x) + data.TABLE_MARGIN_X;
    const py = (vis ? vis.y : tile.y) + data.TABLE_MARGIN_Y;
    cam.tx = px;
    cam.ty = py;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const vw = canvas ? canvas.width / dpr : 1200;
    cam.tzoom = vw < 600 ? 0.62 : 0.88;
    if (instant) {
      cam.x = cam.tx;
      cam.y = cam.ty;
      cam.zoom = cam.tzoom;
    }
  }

  function focusPoint(bx, by, zoom = null) {
    const data = D();
    cam.mode = 'manual';
    cam.tx = bx + data.TABLE_MARGIN_X;
    cam.ty = by + data.TABLE_MARGIN_Y;
    if (zoom) cam.tzoom = Math.max(0.12, Math.min(1.6, zoom));
  }

  function zoomBy(factor) {
    cam.mode = 'manual';
    cam.tzoom = Math.max(0.12, Math.min(1.65, cam.tzoom * factor));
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
          cam.tzoom = Math.max(0.26, Math.min(1.65, cam.tzoom * (dist / lastPinchDist)));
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
      const factor = e.deltaY < 0 ? 1.12 : 0.89;
      zoomBy(factor);
    }, { passive: false });
  }

  // ==================== STATIC OFFSCREEN BOARD CACHE ====================
  function buildStaticLayer() {
    const data = D();
    staticCanvas = document.createElement('canvas');
    staticCanvas.width = totalW;
    staticCanvas.height = totalH;
    const c = staticCanvas.getContext('2d');
    const ox = data.TABLE_MARGIN_X;
    const oy = data.TABLE_MARGIN_Y;
    const BW = data.BOARD_W;
    const BH = data.BOARD_H;

    // 1. Warm oak wood tabletop planks
    const woodGrad = c.createLinearGradient(0, 0, totalW, totalH);
    woodGrad.addColorStop(0, '#7c5032');
    woodGrad.addColorStop(0.5, '#683f24');
    woodGrad.addColorStop(1, '#4f2f1a');
    c.fillStyle = woodGrad;
    c.fillRect(0, 0, totalW, totalH);

    // Wood plank lines & grain streaks
    const plankH = 148;
    for (let y = 0; y < totalH; y += plankH) {
      c.fillStyle = (Math.floor(y / plankH) % 2 === 0) ? 'rgba(255,215,170,0.045)' : 'rgba(25,12,5,0.06)';
      c.fillRect(0, y, totalW, plankH);
      c.strokeStyle = 'rgba(30, 14, 5, 0.35)';
      c.lineWidth = 2.5;
      c.beginPath();
      c.moveTo(0, y);
      c.lineTo(totalW, y);
      c.stroke();
      // Subtle wood grain waves
      c.strokeStyle = 'rgba(255,220,180,0.06)';
      c.lineWidth = 1.5;
      for (let g = 0; g < 6; g++) {
        const gy = y + 18 + g * 21;
        c.beginPath();
        c.moveTo(0, gy);
        for (let x = 0; x <= totalW; x += 180) {
          c.quadraticCurveTo(x + 90, gy + Math.sin(x * 0.008 + g) * 8, x + 180, gy);
        }
        c.stroke();
      }
    }

    // Tabletop Props on margins (Toy paper money tray & card decks!)
    drawTabletopProps(c, ox, oy, BW, BH);

    // 2. Physical Cardboard Folding Board drop shadow & thick beveled cream edge
    c.save();
    c.shadowColor = 'rgba(10, 6, 3, 0.58)';
    c.shadowBlur = 42;
    c.shadowOffsetX = 14;
    c.shadowOffsetY = 20;
    roundRect(c, ox - 10, oy - 6, BW + 20, BH + 22, 34);
    c.fillStyle = '#d6c8ad';
    c.fill();
    c.restore();

    // Cardboard thickness layers (bottom lip)
    roundRect(c, ox - 6, oy + 6, BW + 12, BH + 10, 32);
    c.fillStyle = '#b9a88a';
    c.fill();

    // White/cream printed border bevel
    roundRect(c, ox - 4, oy - 4, BW + 8, BH + 8, 30);
    c.fillStyle = '#fffaf0';
    c.fill();
    c.strokeStyle = '#927b5c';
    c.lineWidth = 4;
    c.stroke();

    // Clip inside printed board face
    c.save();
    roundRect(c, ox + 12, oy + 12, BW - 24, BH - 24, 24);
    c.clip();
    c.translate(ox, oy);

    // 3. Vibrant painted board-game terrain zones
    const bg = c.createLinearGradient(0, 0, BW, BH);
    bg.addColorStop(0, '#c8e9a0');
    bg.addColorStop(0.35, '#9ed979');
    bg.addColorStop(0.68, '#b8e07c');
    bg.addColorStop(1, '#d6cf82');
    c.fillStyle = bg;
    c.fillRect(0, 0, BW, BH);

    // Soft biome patches for rich classic Life board variety
    drawBiomePatch(c, 330, 320, 420, 310, 'rgba(195, 224, 242, 0.58)'); // Alpine / Research cool meadow
    drawBiomePatch(c, 675, 805, 390, 370, 'rgba(255, 244, 198, 0.55)'); // Spinner Square sunny cream plaza
    drawBiomePatch(c, 1340, 560, 290, 230, 'rgba(255, 214, 224, 0.42)'); // Partner Park rose meadow
    drawBiomePatch(c, 1730, 910, 340, 420, 'rgba(254, 232, 162, 0.52)'); // Money District golden plaza
    drawBiomePatch(c, 2060, 1080, 420, 420, 'rgba(116, 198, 157, 0.48)'); // Expedition tropical lush island
    drawBiomePatch(c, 1460, 195, 760, 150, 'rgba(255, 238, 173, 0.55)'); // Golden Highway sunlit ridge

    // Subtle contour rings (classic illustrated map charm)
    c.strokeStyle = 'rgba(255,255,255,0.28)';
    c.lineWidth = 3;
    for (let i = 0; i < 6; i++) {
      c.beginPath();
      c.ellipse(675, 805, 220 + i * 32, 210 + i * 28, 0, 0, Math.PI * 2);
      c.stroke();
    }

    // 4. Sparkling Rivers & Lakes with foam outlines
    drawRiversAndLakes(c, data);

    // 5. Recessed Navy Plastic Bezel for Embedded Roulette Well
    const rw = data.ROULETTE_WELL;
    c.save();
    c.fillStyle = 'rgba(15, 23, 42, 0.25)';
    c.beginPath();
    c.arc(rw.x + 6, rw.y + 8, rw.r + 22, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = '#fef3c7';
    c.beginPath();
    c.arc(rw.x, rw.y, rw.r + 20, 0, Math.PI * 2);
    c.fill();
    c.strokeStyle = '#1e3a8a';
    c.lineWidth = 8;
    c.stroke();
    // Recessed dark inner rim
    c.fillStyle = '#0f172a';
    c.beginPath();
    c.arc(rw.x, rw.y, rw.r + 5, 0, Math.PI * 2);
    c.fill();
    c.restore();

    // 6. Road Bed connecting all tiles smoothly
    drawRoadConnections(c, data);

    // 7. Decorative printed zone labels on board
    for (const zl of data.ZONE_LABELS) {
      c.save();
      c.font = '900 22px "M PLUS Rounded 1c", system-ui, sans-serif';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.lineWidth = 7;
      c.strokeStyle = 'rgba(255, 255, 255, 0.88)';
      c.strokeText(zl.text, zl.x, zl.y);
      c.fillStyle = zl.color;
      c.fillText(zl.text, zl.x, zl.y);
      c.restore();
    }

    // 8. Printed 3-way route banners near Start & Split2
    drawRouteBanner(c, 165, 1140, '🎓 先端研究', '#2563eb');
    drawRouteBanner(c, 375, 1185, '💼 産業', '#ea580c');
    drawRouteBanner(c, 455, 1500, '🧭 秘境開拓', '#0d9488');
    drawRouteBanner(c, 1515, 1020, '🏙️ 安定の都', '#2563eb');
    drawRouteBanner(c, 1730, 1300, '🎰 投資勝負', '#d97706');
    drawRouteBanner(c, 1785, 1515, '🏝️ 秘境お宝', '#059669');

    // 9. Printed colorful classic Game of Life Tiles!
    for (const t of data.TILE_LIST) {
      drawPrintedTile(c, t);
    }

    // 10. Subtle classic center fold crease (left & right board halves!)
    const creaseX = BW / 2;
    const cg = c.createLinearGradient(creaseX - 24, 0, creaseX + 24, 0);
    cg.addColorStop(0, 'rgba(0,0,0,0)');
    cg.addColorStop(0.42, 'rgba(15, 23, 42, 0.14)');
    cg.addColorStop(0.5, 'rgba(255, 255, 255, 0.34)');
    cg.addColorStop(0.58, 'rgba(15, 23, 42, 0.18)');
    cg.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = cg;
    c.fillRect(creaseX - 24, 0, 48, BH);

    // Subtle cardboard surface grain speckle
    c.fillStyle = 'rgba(255, 255, 255, 0.035)';
    for (let i = 0; i < 1600; i++) {
      const gx = (i * 7919) % BW;
      const gy = (i * 4217) % BH;
      c.fillRect(gx, gy, 2, 2);
    }

    // Printed title crest embossed in bottom-left corner margin inside board
    c.save();
    c.translate(185, 105);
    roundRect(c, -145, -52, 290, 104, 22);
    const tg = c.createLinearGradient(0, -52, 0, 52);
    tg.addColorStop(0, '#ef4444');
    tg.addColorStop(1, '#b91c1c');
    c.fillStyle = tg;
    c.fill();
    c.lineWidth = 6;
    c.strokeStyle = '#fde047';
    c.stroke();
    c.font = '900 22px "M PLUS Rounded 1c", system-ui, sans-serif';
    c.textAlign = 'center';
    c.fillStyle = '#fef08a';
    c.fillText('POLANDBALL', 0, -14);
    c.font = '900 32px "M PLUS Rounded 1c", system-ui, sans-serif';
    c.strokeStyle = '#7f1d1d';
    c.lineWidth = 5;
    c.strokeText('人生ゲーム', 0, 24);
    c.fillStyle = '#ffffff';
    c.fillText('人生ゲーム', 0, 24);
    c.restore();

    c.restore(); // end clip

    // Board glossy inner edge frame
    roundRect(c, ox + 12, oy + 12, BW - 24, BH - 24, 24);
    c.strokeStyle = 'rgba(255, 255, 255, 0.55)';
    c.lineWidth = 3;
    c.stroke();
  }

  function drawTabletopProps(c, ox, oy, BW, BH) {
    // Left tabletop: colorful toy paper bill bank tray
    const bx = ox - 125;
    const by = oy + 460;
    c.save();
    c.shadowColor = 'rgba(0,0,0,0.45)';
    c.shadowBlur = 16;
    c.shadowOffsetY = 8;
    roundRect(c, bx, by, 98, 490, 14);
    c.fillStyle = '#1e293b';
    c.fill();
    c.restore();
    const bills = [
      { y: 18, color: '#bbf7d0', ink: '#166534', txt: '$10K' },
      { y: 108, color: '#bae6fd', ink: '#075985', txt: '$50K' },
      { y: 198, color: '#fecdd3', ink: '#9f1239', txt: '$100K' },
      { y: 288, color: '#fef08a', ink: '#854d0e', txt: '$500K' },
      { y: 378, color: '#e9d5ff', ink: '#6b21a8', txt: '手形' }
    ];
    for (const b of bills) {
      for (let stack = 3; stack >= 0; stack--) {
        roundRect(c, bx + 10 + stack * 1.5, by + b.y + stack * 2, 76, 68, 6);
        c.fillStyle = b.color;
        c.fill();
        c.strokeStyle = b.ink;
        c.lineWidth = 1.6;
        c.stroke();
      }
      c.font = '900 16px "M PLUS Rounded 1c", system-ui, sans-serif';
      c.textAlign = 'center';
      c.fillStyle = b.ink;
      c.fillText(b.txt, bx + 48, by + b.y + 40);
    }

    // Right tabletop: printed Policy & Treasure card decks
    const cx = ox + BW + 28;
    const decks = [
      { y: oy + 260, c1: '#2563eb', c2: '#1e3a8a', label: '国家施策' },
      { y: oy + 460, c1: '#d97706', c2: '#92400e', label: 'お宝' },
      { y: oy + 660, c1: '#059669', c2: '#065f46', label: '株券' }
    ];
    for (const d of decks) {
      c.save();
      c.shadowColor = 'rgba(0,0,0,0.45)';
      c.shadowBlur = 14;
      c.shadowOffsetY = 8;
      for (let s = 4; s >= 0; s--) {
        roundRect(c, cx + s * 2, d.y + s * 3, 108, 148, 12);
        c.fillStyle = s === 0 ? d.c1 : '#f8fafc';
        c.fill();
        c.strokeStyle = s === 0 ? '#ffffff' : d.c2;
        c.lineWidth = s === 0 ? 4 : 1.5;
        c.stroke();
      }
      c.fillStyle = '#ffffff';
      c.font = '900 17px "M PLUS Rounded 1c", system-ui, sans-serif';
      c.textAlign = 'center';
      c.fillText(d.label, cx + 54, d.y + 80);
      c.restore();
    }
  }

  function drawBiomePatch(c, x, y, rx, ry, fill) {
    c.save();
    c.fillStyle = fill;
    c.beginPath();
    c.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    c.fill();
    c.restore();
  }

  function drawRiversAndLakes(c, data) {
    // Draw rivers
    for (const r of data.RIVERS) {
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
      c.save();
      c.lineCap = 'round';
      c.lineJoin = 'round';
      trace();
      c.strokeStyle = '#fef3c7'; // Sandy bank
      c.lineWidth = r.width + 26;
      c.stroke();
      trace();
      c.strokeStyle = '#e0f2fe'; // Foam rim
      c.lineWidth = r.width + 10;
      c.stroke();
      trace();
      c.strokeStyle = '#22a6d6'; // Deep river cyan
      c.lineWidth = r.width - 4;
      c.stroke();
      trace();
      c.strokeStyle = 'rgba(255,255,255,0.28)'; // Sparkle stream center
      c.lineWidth = 8;
      c.setLineDash([28, 36]);
      c.stroke();
      c.restore();
    }

    // Draw lakes
    for (const l of data.LAKES) {
      c.save();
      c.translate(l.x, l.y);
      c.rotate(l.rot || 0);
      c.fillStyle = '#fde68a';
      c.beginPath(); c.ellipse(0, 0, l.rx + 18, l.ry + 16, 0, 0, Math.PI * 2); c.fill();
      c.fillStyle = '#e0f2fe';
      c.beginPath(); c.ellipse(0, 0, l.rx + 7, l.ry + 6, 0, 0, Math.PI * 2); c.fill();
      const lg = c.createRadialGradient(-l.rx * 0.25, -l.ry * 0.25, 10, 0, 0, Math.max(l.rx, l.ry));
      lg.addColorStop(0, '#67e8f9');
      lg.addColorStop(0.65, '#0ea5e9');
      lg.addColorStop(1, '#0284c7');
      c.fillStyle = lg;
      c.beginPath(); c.ellipse(0, 0, l.rx, l.ry, 0, 0, Math.PI * 2); c.fill();
      // Gentle ripple arcs
      c.strokeStyle = 'rgba(255,255,255,0.42)';
      c.lineWidth = 3;
      c.beginPath(); c.arc(-20, -10, l.rx * 0.35, 0.2, 1.3); c.stroke();
      c.beginPath(); c.arc(25, 18, l.rx * 0.28, 3.4, 4.5); c.stroke();
      c.restore();
    }
  }

  function drawRoadConnections(c, data) {
    c.save();
    c.lineCap = 'round';
    c.lineJoin = 'round';

    // Outer dark road border
    for (const t of data.TILE_LIST) {
      for (const nid of t.next) {
        const n = data.TILES[nid];
        if (!n) continue;
        c.strokeStyle = '#334155';
        c.lineWidth = 68;
        c.beginPath();
        c.moveTo(t.x, t.y);
        c.lineTo(n.x, n.y);
        c.stroke();
      }
    }

    // Inner bright cream road surface
    for (const t of data.TILE_LIST) {
      for (const nid of t.next) {
        const n = data.TILES[nid];
        if (!n) continue;
        c.strokeStyle = '#f8f5ec';
        c.lineWidth = 54;
        c.beginPath();
        c.moveTo(t.x, t.y);
        c.lineTo(n.x, n.y);
        c.stroke();
      }
    }

    // Center dashed lane guide + directional chevrons
    for (const t of data.TILE_LIST) {
      for (const nid of t.next) {
        const n = data.TILES[nid];
        if (!n) continue;
        const mx = (t.x + n.x) * 0.5;
        const my = (t.y + n.y) * 0.5;
        const ang = Math.atan2(n.y - t.y, n.x - t.x);
        c.save();
        c.translate(mx, my);
        c.rotate(ang);
        c.fillStyle = (t.next.length > 1) ? '#ef4444' : 'rgba(100, 116, 139, 0.55)';
        c.beginPath();
        c.moveTo(10, 0);
        c.lineTo(-6, -8);
        c.lineTo(-2, 0);
        c.lineTo(-6, 8);
        c.closePath();
        c.fill();
        c.restore();
      }
    }
    c.restore();
  }

  function drawRouteBanner(c, x, y, text, color) {
    c.save();
    c.font = '900 15px "M PLUS Rounded 1c", system-ui, sans-serif';
    const w = c.measureText(text).width + 20;
    roundRect(c, x - w / 2, y - 14, w, 28, 14);
    c.fillStyle = color;
    c.fill();
    c.lineWidth = 3;
    c.strokeStyle = '#ffffff';
    c.stroke();
    c.fillStyle = '#ffffff';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(text, x, y + 1);
    c.restore();
  }

  const TILE_STYLES = {
    start: { fill: '#16a34a', top: '#4ade80', border: '#fef08a', text: '#ffffff', icon: '🏁' },
    goal: { fill: '#eab308', top: '#fef08a', border: '#b45309', text: '#422006', icon: '👑' },
    payday: { fill: '#facc15', top: '#fef08a', border: '#dc2626', text: '#7f1d1d', icon: '💰' },
    stop_policy: { fill: '#dc2626', top: '#f87171', border: '#ffffff', text: '#ffffff', icon: '📜' },
    stop_partner: { fill: '#e11d48', top: '#fb7185', border: '#ffffff', text: '#ffffff', icon: '🤝' },
    stop_house: { fill: '#dc2626', top: '#fb7185', border: '#ffffff', text: '#ffffff', icon: '🏡' },
    stop_split2: { fill: '#b91c1c', top: '#f87171', border: '#fde047', text: '#ffffff', icon: '🚦' },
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
    roulette_gamble: { fill: '#d97706', top: '#fde047', border: '#ffffff', text: '#ffffff', icon: '🎡' }
  };

  function drawPrintedTile(c, t) {
    const st = TILE_STYLES[t.type] || TILE_STYLES.good;
    const isBig = t.type === 'start' || t.type === 'goal' || t.type.startsWith('stop_');
    const w = isBig ? 94 : 80;
    const h = isBig ? 66 : 56;

    c.save();
    c.translate(t.x, t.y);

    // Subtle tile drop shadow on road
    c.fillStyle = 'rgba(15, 23, 42, 0.25)';
    roundRect(c, -w / 2 + 2, -h / 2 + 5, w, h, 13);
    c.fill();

    // Base card body
    const tg = c.createLinearGradient(0, -h / 2, 0, h / 2);
    tg.addColorStop(0, st.top);
    tg.addColorStop(0.28, st.fill);
    tg.addColorStop(1, st.fill);
    roundRect(c, -w / 2, -h / 2, w, h, 13);
    c.fillStyle = tg;
    c.fill();

    // Crisp outer border
    c.lineWidth = isBig ? 5 : 3.5;
    c.strokeStyle = st.border;
    c.stroke();

    // Subtle inner hairline for authentic printed cardboard tile look
    roundRect(c, -w / 2 + 3, -h / 2 + 3, w - 6, h - 6, 10);
    c.lineWidth = 1;
    c.strokeStyle = 'rgba(15, 23, 42, 0.16)';
    c.stroke();

    // Payday iconic top-bottom red stripe
    if (t.type === 'payday') {
      c.fillStyle = '#dc2626';
      roundRect(c, -w / 2 + 3, h / 2 - 14, w - 6, 11, 4);
      c.fill();
    }

    // Icon + upright crisp Japanese text
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.font = `${isBig ? 18 : 16}px sans-serif`;
    c.fillText(st.icon, 0, -h * 0.2);

    c.font = `900 ${isBig ? 13 : 12}px "M PLUS Rounded 1c", system-ui, sans-serif`;
    if (t.type === 'goal' || t.type === 'payday') {
      c.fillStyle = t.type === 'payday' ? '#ffffff' : st.text;
      c.fillText(t.label, 0, h * 0.08);
      if (t.type === 'payday') {
        c.font = '900 9px "M PLUS Rounded 1c", system-ui, sans-serif';
        c.fillStyle = '#fef08a';
        c.fillText('PAYDAY', 0, h * 0.34);
      } else {
        c.font = '900 10px "M PLUS Rounded 1c", system-ui, sans-serif';
        c.fillStyle = '#713f12';
        c.fillText(t.sublabel, 0, h * 0.33);
      }
    } else {
      c.lineWidth = 3;
      c.strokeStyle = 'rgba(15, 23, 42, 0.48)';
      c.strokeText(t.label, 0, h * 0.1);
      c.fillStyle = st.text;
      c.fillText(t.label, 0, h * 0.1);

      c.font = '800 9.5px "M PLUS Rounded 1c", system-ui, sans-serif';
      c.fillStyle = 'rgba(255,255,255,0.94)';
      c.fillText(t.sublabel || '', 0, h * 0.34);
    }

    c.restore();
  }

  // ==================== 2.5D MOLDED PLASTIC SET PIECES ====================
  function drawBridges(c, data) {
    for (const b of data.BRIDGES) {
      c.save();
      c.translate(b.x, b.y);
      c.rotate(b.angle);
      // Shadow over river
      c.fillStyle = 'rgba(15, 23, 42, 0.32)';
      roundRect(c, -b.w / 2 + 6, -b.h / 2 + 12, b.w, b.h, 8);
      c.fill();

      // Side railings
      const railColor = b.style === 'gold' ? '#eab308' : '#b45309';
      const railHi = b.style === 'gold' ? '#fef08a' : '#f59e0b';
      for (const side of [-1, 1]) {
        const ry = side * (b.h / 2 - 4);
        c.fillStyle = railColor;
        c.strokeStyle = '#78350f';
        c.lineWidth = 2;
        roundRect(c, -b.w / 2, ry - 6, b.w, 12, 4);
        c.fill();
        c.stroke();
        // Arch pillars
        for (let px = -b.w / 2 + 14; px <= b.w / 2 - 14; px += 34) {
          c.fillStyle = railHi;
          c.beginPath();
          c.arc(px, ry, 6.5, 0, Math.PI * 2);
          c.fill();
          c.stroke();
        }
      }
      c.restore();
    }
  }

  function drawMountain(c, m, nowSec) {
    c.save();
    c.translate(m.x, m.y);
    c.scale(m.scale, m.scale);

    // Ground drop shadow
    c.fillStyle = 'rgba(15, 23, 42, 0.24)';
    c.beginPath();
    c.ellipse(18, 12, 58, 28, 0, 0, Math.PI * 2);
    c.fill();

    // Faceted 2.5D plastic mountain cone (left lit, right shaded)
    c.beginPath();
    c.moveTo(-58, 16);
    c.lineTo(0, -68);
    c.lineTo(12, 22);
    c.closePath();
    c.fillStyle = m.color;
    c.fill();

    c.beginPath();
    c.moveTo(0, -68);
    c.lineTo(58, 16);
    c.lineTo(12, 22);
    c.closePath();
    c.fillStyle = '#334155';
    c.globalAlpha = 0.55;
    c.fill();
    c.globalAlpha = 1;

    // Outline
    c.beginPath();
    c.moveTo(-58, 16);
    c.lineTo(0, -68);
    c.lineTo(58, 16);
    c.closePath();
    c.strokeStyle = 'rgba(15, 23, 42, 0.35)';
    c.lineWidth = 2.5;
    c.stroke();

    if (m.snow) {
      c.fillStyle = '#f8fafc';
      c.beginPath();
      c.moveTo(0, -68);
      c.lineTo(-19, -40);
      c.lineTo(-8, -32);
      c.lineTo(4, -39);
      c.lineTo(18, -38);
      c.closePath();
      c.fill();
    } else if (m.volcano) {
      // Glowing lava crater!
      c.fillStyle = '#ef4444';
      c.beginPath();
      c.ellipse(0, -64, 15, 7, 0, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = '#fde047';
      c.beginPath();
      c.ellipse(0, -64, 9, 4, 0, 0, Math.PI * 2);
      c.fill();
      // Gentle animated puff smoke
      for (let i = 0; i < 3; i++) {
        const ph = (nowSec * 0.45 + i * 0.33) % 1;
        c.fillStyle = `rgba(226, 232, 240, ${(1 - ph) * 0.55})`;
        c.beginPath();
        c.arc(Math.sin(nowSec + i) * 10 + ph * 16, -74 - ph * 48, 8 + ph * 14, 0, Math.PI * 2);
        c.fill();
      }
    }
    c.restore();
  }

  function drawTree(c, tr) {
    c.save();
    c.translate(tr.x, tr.y);
    c.scale(tr.s, tr.s);
    c.fillStyle = 'rgba(15, 23, 42, 0.22)';
    c.beginPath();
    c.ellipse(7, 8, 16, 8, 0, 0, Math.PI * 2);
    c.fill();

    if (tr.kind === 'pine') {
      c.fillStyle = '#78350f';
      c.fillRect(-4, -2, 8, 12);
      for (let i = 0; i < 3; i++) {
        c.fillStyle = i === 2 ? '#22c55e' : '#15803d';
        c.beginPath();
        c.moveTo(-20 + i * 4, -2 - i * 11);
        c.lineTo(0, -24 - i * 11);
        c.lineTo(20 - i * 4, -2 - i * 11);
        c.closePath();
        c.fill();
        c.strokeStyle = 'rgba(15,23,42,0.22)';
        c.lineWidth = 1.4;
        c.stroke();
      }
    } else if (tr.kind === 'palm') {
      c.strokeStyle = '#92400e';
      c.lineWidth = 7;
      c.lineCap = 'round';
      c.beginPath();
      c.moveTo(0, 8);
      c.quadraticCurveTo(8, -14, 2, -32);
      c.stroke();
      c.fillStyle = '#16a34a';
      for (let a = 0; a < 5; a++) {
        c.save();
        c.translate(2, -32);
        c.rotate((a / 5) * Math.PI * 2 + 0.3);
        c.beginPath();
        c.ellipse(15, 0, 17, 6, 0.2, 0, Math.PI * 2);
        c.fill();
        c.restore();
      }
    } else {
      c.fillStyle = '#78350f';
      c.fillRect(-4, -4, 8, 14);
      const og = c.createRadialGradient(-6, -22, 4, 0, -16, 20);
      og.addColorStop(0, '#86efac');
      og.addColorStop(1, '#16a34a');
      c.fillStyle = og;
      c.beginPath();
      c.arc(0, -18, 19, 0, Math.PI * 2);
      c.fill();
      c.strokeStyle = 'rgba(15,23,42,0.22)';
      c.lineWidth = 1.5;
      c.stroke();
    }
    c.restore();
  }

  function drawBuilding(c, b, nowSec) {
    c.save();
    c.translate(b.x, b.y);
    // Contact shadow
    c.fillStyle = 'rgba(15, 23, 42, 0.28)';
    c.beginPath();
    c.ellipse(10, 16, 52, 22, 0, 0, Math.PI * 2);
    c.fill();

    if (b.type === 'dome') {
      // Futuristic Research Dome
      roundRect(c, -42, -8, 84, 28, 8);
      c.fillStyle = '#e2e8f0'; c.fill(); c.strokeStyle = '#334155'; c.lineWidth = 2.5; c.stroke();
      const dg = c.createRadialGradient(-14, -30, 6, 0, -10, 42);
      dg.addColorStop(0, '#e0f2fe'); dg.addColorStop(0.55, '#38bdf8'); dg.addColorStop(1, '#0284c7');
      c.fillStyle = dg;
      c.beginPath(); c.arc(0, -8, 36, Math.PI, 0); c.closePath(); c.fill(); c.stroke();
      c.fillStyle = '#fde047';
      c.fillRect(-3, -52, 6, 12);
    } else if (b.type === 'factory') {
      // Industry Twin Tower
      c.fillStyle = '#f97316'; c.strokeStyle = '#7c2d12'; c.lineWidth = 2.5;
      roundRect(c, -36, -34, 40, 52, 5); c.fill(); c.stroke();
      c.fillStyle = '#cbd5e1';
      roundRect(c, 4, -50, 32, 68, 5); c.fill(); c.stroke();
      c.fillStyle = '#fef08a';
      for (let y = -26; y < 8; y += 14) { c.fillRect(-28, y, 8, 8); c.fillRect(-14, y, 8, 8); }
    } else if (b.type === 'arch') {
      // Partner Celebration Heart Arch!
      c.strokeStyle = '#fb7185'; c.lineWidth = 14; c.lineCap = 'round';
      c.beginPath(); c.arc(0, 10, 40, Math.PI, 0); c.stroke();
      c.strokeStyle = '#ffffff'; c.lineWidth = 4;
      c.beginPath(); c.arc(0, 10, 40, Math.PI, 0); c.stroke();
      const pulse = 1 + Math.sin(nowSec * 3.5) * 0.08;
      c.save(); c.translate(0, -34); c.scale(pulse, pulse);
      c.font = '26px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillText('💛', 0, 0); c.restore();
    } else if (b.type === 'house_show') {
      // Row of miniature colorful Game of Life houses
      const colors = ['#ef4444', '#3b82f6', '#eab308'];
      colors.forEach((col, idx) => {
        const hx = (idx - 1) * 32;
        c.fillStyle = '#fffbeb'; c.strokeStyle = '#475569'; c.lineWidth = 2;
        c.fillRect(hx - 12, -8, 24, 24); c.strokeRect(hx - 12, -8, 24, 24);
        c.fillStyle = col;
        c.beginPath(); c.moveTo(hx - 16, -8); c.lineTo(hx, -24); c.lineTo(hx + 16, -8); c.closePath(); c.fill(); c.stroke();
      });
    } else if (b.type === 'bank') {
      // Central Stock Exchange Tower
      c.fillStyle = '#0f766e'; c.strokeStyle = '#042f2e'; c.lineWidth = 2.5;
      roundRect(c, -30, -56, 60, 74, 6); c.fill(); c.stroke();
      c.fillStyle = '#5eead4';
      for (let y = -46; y < 8; y += 14) { c.fillRect(-20, y, 40, 6); }
      c.font = '900 18px "M PLUS Rounded 1c", system-ui, sans-serif';
      c.fillStyle = '#fef08a'; c.textAlign = 'center'; c.fillText('$', 0, -64);
    } else if (b.type === 'temple') {
      // Ancient Step Pyramid Temple
      for (let tier = 0; tier < 4; tier++) {
        const tw = 88 - tier * 18;
        c.fillStyle = tier % 2 === 0 ? '#d97706' : '#f59e0b';
        c.strokeStyle = '#78350f'; c.lineWidth = 2;
        roundRect(c, -tw / 2, 4 - tier * 14, tw, 16, 3);
        c.fill(); c.stroke();
      }
      c.font = '20px sans-serif'; c.textAlign = 'center'; c.fillText('💎', 0, -48);
    } else if (b.type === 'palace') {
      // Millionaire's Hill Golden Palace!
      const glow = 0.55 + Math.sin(nowSec * 3) * 0.2;
      const halo = c.createRadialGradient(0, -30, 8, 0, -30, 78);
      halo.addColorStop(0, `rgba(254, 240, 138, ${glow})`);
      halo.addColorStop(1, 'rgba(254, 240, 138, 0)');
      c.fillStyle = halo; c.beginPath(); c.arc(0, -30, 78, 0, Math.PI * 2); c.fill();

      c.fillStyle = '#fef08a'; c.strokeStyle = '#a16207'; c.lineWidth = 2.8;
      roundRect(c, -46, -24, 92, 44, 6); c.fill(); c.stroke();
      for (const tx of [-38, 0, 38]) {
        c.fillStyle = '#eab308';
        c.beginPath(); c.moveTo(tx - 15, -24); c.lineTo(tx, tx === 0 ? -68 : -52); c.lineTo(tx + 15, -24); c.closePath();
        c.fill(); c.stroke();
      }
      c.font = '24px sans-serif'; c.textAlign = 'center'; c.fillText('👑', 0, -78);
    }

    // Miniature printed base label tag
    if (b.label) {
      c.font = '900 13px "M PLUS Rounded 1c", system-ui, sans-serif';
      const lw = c.measureText(b.label).width + 14;
      roundRect(c, -lw / 2, 20, lw, 22, 10);
      c.fillStyle = 'rgba(255, 255, 255, 0.94)'; c.fill();
      c.strokeStyle = '#334155'; c.lineWidth = 2; c.stroke();
      c.fillStyle = '#0f172a'; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillText(b.label, 0, 32);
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

    // Active turn glowing ground beacon
    if (isActive) {
      const pulse = 1 + Math.sin(nowSec * 5) * 0.1;
      c.save();
      c.strokeStyle = '#fef08a';
      c.lineWidth = 5;
      c.beginPath();
      c.ellipse(0, 14, 54 * pulse, 28 * pulse, 0, 0, Math.PI * 2);
      c.stroke();
      c.restore();
    }

    // Contact shadow beneath plastic car
    c.fillStyle = 'rgba(15, 23, 42, 0.35)';
    c.beginPath();
    c.ellipse(3, 18 + bounce * 14, 48 * (1 - bounce * 0.16), 20 * (1 - bounce * 0.16), 0, 0, Math.PI * 2);
    c.fill();

    // Determine facing direction so car looks natural yet balls stay upright and adorable
    const flipX = Math.cos(vis.angle || 0) < -0.15 ? -1 : 1;

    c.save();
    c.scale(flipX, 1);

    // 4 Glossy black rubber wheels with chrome rims
    for (const wx of [-28, 26]) {
      c.fillStyle = '#0f172a';
      c.beginPath(); c.arc(wx, 14, 10.5, 0, Math.PI * 2); c.fill();
      c.fillStyle = '#e2e8f0';
      c.beginPath(); c.arc(wx, 14, 5, 0, Math.PI * 2); c.fill();
    }

    // Car lower body chassis (classic toy plastic open-top!)
    const bodyGrad = c.createLinearGradient(0, -14, 0, 14);
    bodyGrad.addColorStop(0, col.light);
    bodyGrad.addColorStop(0.38, col.body);
    bodyGrad.addColorStop(1, col.dark);
    c.fillStyle = bodyGrad;
    c.strokeStyle = '#0f172a';
    c.lineWidth = 2.8;
    roundRect(c, -46, -6, 92, 21, 9);
    c.fill();
    c.stroke();

    // Dark interior seat cabin well
    c.fillStyle = '#1e293b';
    roundRect(c, -36, -12, 62, 10, 4);
    c.fill();

    // Glossy angled front windshield
    c.fillStyle = 'rgba(186, 230, 253, 0.78)';
    c.strokeStyle = '#e2e8f0';
    c.lineWidth = 2.2;
    c.beginPath();
    c.moveTo(22, -6);
    c.lineTo(14, -22);
    c.lineTo(23, -22);
    c.lineTo(32, -6);
    c.closePath();
    c.fill();
    c.stroke();

    // Chrome headlight & bumper
    c.fillStyle = '#fef08a';
    c.beginPath(); c.ellipse(44, 1, 4, 5, 0, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#e2e8f0';
    roundRect(c, -49, 6, 8, 6, 2); c.fill();
    roundRect(c, 41, 6, 8, 6, 2); c.fill();

    c.restore(); // undo flipX so Polandballs face right side up!

    // Render live Polandballs seated inside the 6-seat car!
    const PB = window.PBRenderer;
    if (PB && typeof PB.drawBall === 'function') {
      // Driver seat (front-ish)
      const driverX = flipX > 0 ? 11 : -11;
      const partnerX = flipX > 0 ? -4 : 4;
      const rearXs = flipX > 0 ? [-18, -28, -36, -42] : [18, 28, 36, 42];

      // Draw back-row Allies first (up to 4 visible seated)
      const visAllies = (player.allies || []).slice(0, 4);
      for (let i = visAllies.length - 1; i >= 0; i--) {
        const ally = visAllies[i];
        const ay = (i % 2 === 0) ? -14 : -19;
        PB.drawBall(c, rearXs[i], ay, 10.5, ally.id, {
          mood: isMoving ? 'happy' : 'normal',
          time: nowSec + i * 0.7,
          moving: isMoving
        });
      }
      // If more than 4 allies, tiny golden +N badge
      if ((player.allies || []).length > 4) {
        c.fillStyle = '#facc15';
        c.strokeStyle = '#0f172a';
        c.lineWidth = 2;
        roundRect(c, -52, -36, 24, 15, 7);
        c.fill(); c.stroke();
        c.fillStyle = '#0f172a';
        c.font = '900 10px "M PLUS Rounded 1c", system-ui, sans-serif';
        c.textAlign = 'center';
        c.fillText(`+${player.allies.length - 4}`, -40, -25);
      }

      // Partner Polandball (front passenger seat!)
      if (player.partner) {
        PB.drawBall(c, partnerX, -19, 13, player.partner.id, {
          mood: mood === 'hurt' ? 'hurt' : 'happy',
          time: nowSec + 0.4,
          moving: isMoving
        });
      }

      // Player's Driver Countryball (prominent front!)
      PB.drawBall(c, driverX, -15, 16, player.countryId, {
        mood,
        time: nowSec,
        moving: isMoving
      });
    }

    // Floating player name badge above car (compact tag when multiple cars share a tile)
    const tag = vis.compactTag ? `${pIdx + 1}P` : `${pIdx + 1}P ${player.name}`;
    c.font = '900 12px "M PLUS Rounded 1c", system-ui, sans-serif';
    const tw = c.measureText(tag).width + 14;
    roundRect(c, -tw / 2, -56, tw, 20, 10);
    c.fillStyle = isActive ? '#fef08a' : 'rgba(15, 23, 42, 0.85)';
    c.fill();
    c.lineWidth = 2;
    c.strokeStyle = col.body;
    c.stroke();
    c.fillStyle = isActive ? '#0f172a' : '#ffffff';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(tag, 0, -45.5);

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
        carVis[idx].x = tile.x;
        carVis[idx].y = tile.y;
        carVis[idx].angle = tile.angle;
      }
    });
  }

  function animateCarHop(playerIdx, fromTileId, toTileId, durationMs = 260) {
    const data = D();
    const fromT = data.TILES[fromTileId] || data.TILES.start;
    const toT = data.TILES[toTileId] || data.TILES.start;
    if (!carVis[playerIdx]) {
      carVis[playerIdx] = { x: fromT.x, y: fromT.y, angle: fromT.angle, bounce: 0, mood: 'normal', moodUntil: 0 };
    }
    const vis = carVis[playerIdx];
    vis.animating = true;
    const ang = Math.atan2(toT.y - fromT.y, toT.x - fromT.x);
    if (Math.hypot(toT.x - fromT.x, toT.y - fromT.y) > 4) vis.angle = ang;

    // Tiny puff dust particle behind car
    particles.push({
      x: fromT.x, y: fromT.y + 8, vx: (Math.random() - 0.5) * 30, vy: -15 - Math.random() * 15,
      life: 0.45, maxLife: 0.45, r: 9, color: 'rgba(255,255,255,0.75)'
    });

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
        if (t < 1) {
          requestAnimationFrame(tick);
        } else {
          vis.x = toT.x;
          vis.y = toT.y;
          vis.bounce = 0;
          vis.animating = false;
          resolve();
        }
      }
      requestAnimationFrame(tick);
    });
  }

  function spawnPopup(playerIdx, text, color = '#16a34a', mood = 'happy') {
    const vis = carVis[playerIdx];
    if (!vis) return;
    const nowSec = performance.now() / 1000;
    vis.mood = mood;
    vis.moodUntil = nowSec + 2.0;
    if (mood === 'hurt') vis.shakeUntil = nowSec + 0.45;

    floatTexts.push({
      x: vis.x,
      y: vis.y - 68,
      vy: -42,
      text,
      color,
      life: 1.5,
      maxLife: 1.5
    });

    // Toy flying bills burst on money gain/loss
    if (text.includes('$')) {
      const billColor = text.startsWith('-') ? '#fecaca' : '#bbf7d0';
      for (let i = 0; i < 6; i++) {
        flyingBills.push({
          x: vis.x,
          y: vis.y - 25,
          vx: (Math.random() - 0.5) * 140,
          vy: -110 - Math.random() * 80,
          rot: Math.random() * Math.PI,
          vr: (Math.random() - 0.5) * 6,
          color: billColor,
          life: 1.1,
          maxLife: 1.1
        });
      }
    }
  }

  function spawnConfetti(playerIdx, count = 26) {
    const vis = carVis[playerIdx] || { x: D().BOARD_W / 2, y: D().BOARD_H / 2 };
    const cols = ['#ef4444', '#facc15', '#22c55e', '#3b82f6', '#ec4899', '#a855f7'];
    for (let i = 0; i < count; i++) {
      particles.push({
        x: vis.x,
        y: vis.y - 30,
        vx: (Math.random() - 0.5) * 260,
        vy: -160 - Math.random() * 140,
        life: 1.5 + Math.random() * 0.7,
        maxLife: 2.2,
        r: 5 + Math.random() * 5,
        color: cols[i % cols.length],
        confetti: true
      });
    }
  }

  // ==================== MAIN 60FPS RENDER LOOP ====================
  function loop(now) {
    const dt = Math.min(0.05, Math.max(0.001, (now - lastNow) / 1000));
    lastNow = now;
    const nowSec = now / 1000;

    if (window.PBJRoulette) window.PBJRoulette.step(now);

    if (ctx && staticCanvas) {
      // Smooth camera interpolation
      const lerp = 1 - Math.exp(-8 * dt);
      cam.x += (cam.tx - cam.x) * lerp;
      cam.y += (cam.ty - cam.y) * lerp;
      cam.zoom += (cam.tzoom - cam.zoom) * lerp;

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const vw = canvas.width / dpr;
      const vh = canvas.height / dpr;

      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const bgWood = ctx.createLinearGradient(0, 0, vw, vh);
      bgWood.addColorStop(0, '#6a4126');
      bgWood.addColorStop(0.5, '#54321c');
      bgWood.addColorStop(1, '#3e2313');
      ctx.fillStyle = bgWood;
      ctx.fillRect(0, 0, vw, vh);
      // Seamless subtle oak plank lines on outer tabletop viewport
      const vpPlank = 64;
      for (let py = 0; py < vh; py += vpPlank) {
        ctx.fillStyle = (Math.floor(py / vpPlank) % 2 === 0) ? 'rgba(255,215,170,0.035)' : 'rgba(20,10,4,0.05)';
        ctx.fillRect(0, py, vw, vpPlank);
        ctx.strokeStyle = 'rgba(25,12,5,0.28)';
        ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.moveTo(0, py); ctx.lineTo(vw, py); ctx.stroke();
      }

      // Apply camera transform
      ctx.translate(vw / 2, vh / 2);
      ctx.scale(cam.zoom, cam.zoom);
      ctx.translate(-cam.x, -cam.y);

      // Draw cached static tabletop & folding cardboard board
      ctx.drawImage(staticCanvas, 0, 0);

      // Translate into board coordinates
      const data = D();
      ctx.save();
      ctx.translate(data.TABLE_MARGIN_X, data.TABLE_MARGIN_Y);

      // Draw embedded physical plastic roulette wheel live!
      if (window.PBJRoulette) {
        const rw = data.ROULETTE_WELL;
        window.PBJRoulette.drawWheel(ctx, rw.x, rw.y, rw.r, window.PBJRoulette.getAngle(), window.PBJRoulette.getFlapper(), {
          detailed: true,
          shadow: true
        });
      }

      // Draw tiny animated sailboat in Emerald Lake
      const bx = 675 + Math.sin(nowSec * 0.45) * 58;
      const by = 1215 + Math.cos(nowSec * 0.35) * 18;
      ctx.save();
      ctx.translate(bx, by);
      ctx.fillStyle = '#92400e';
      ctx.beginPath(); ctx.moveTo(-16, 0); ctx.lineTo(16, 0); ctx.lineTo(10, 8); ctx.lineTo(-10, 8); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -24); ctx.lineTo(14, -6); ctx.closePath(); ctx.fill();
      ctx.restore();

      // Z-sort scenic 2.5D props (mountains, buildings, trees) + Explorer Cars!
      const drawables = [];
      for (const m of data.MOUNTAINS) drawables.push({ y: m.y + 10, fn: () => drawMountain(ctx, m, nowSec) });
      for (const b of data.BUILDINGS) drawables.push({ y: b.y + 16, fn: () => drawBuilding(ctx, b, nowSec) });
      for (const tr of data.TREES) drawables.push({ y: tr.y + 6, fn: () => drawTree(ctx, tr) });

      if (lastState && lastState.players) {
        // Compute neat lane offsets for cars sharing the same tile
        const groups = {};
        lastState.players.forEach((p, idx) => {
          const vis = carVis[idx];
          if (!vis) return;
          const key = vis.animating ? `anim_${idx}` : p.tileId;
          if (!groups[key]) groups[key] = [];
          groups[key].push(idx);
        });
        Object.values(groups).forEach((idxs) => {
          idxs.forEach((idx, gi) => {
            const vis = carVis[idx];
            const ox = idxs.length > 1 ? ((gi % 2 === 0 ? -1 : 1) * 30) : 0;
            const oy = idxs.length > 1 ? ((gi < 2 ? -22 : 22)) : 0;
            const shifted = { ...vis, x: vis.x + ox, y: vis.y + oy, compactTag: idxs.length > 1 };
            const isActive = lastState.turnIdx === idx && lastState.phase !== 'settlement';
            drawables.push({
              y: shifted.y + 30 + (isActive ? 2 : 0),
              fn: () => drawExplorerCar(ctx, lastState.players[idx], idx, shifted, isActive, nowSec)
            });
          });
        });
      }

      drawables.sort((a, b) => a.y - b.y);
      for (const d of drawables) d.fn();

      // Gentle drifting soft translucent clouds
      for (const cl of clouds) {
        cl.x += cl.speed * dt;
        if (cl.x > data.BOARD_W + 180) cl.x = -180;
        ctx.save();
        ctx.translate(cl.x, cl.y);
        ctx.scale(cl.s, cl.s);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.24)';
        ctx.beginPath();
        ctx.arc(-22, 0, 22, 0, Math.PI * 2);
        ctx.arc(0, -10, 28, 0, Math.PI * 2);
        ctx.arc(26, 2, 20, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // Particles & Confetti
      for (let i = particles.length - 1; i >= 0; i--) {
        const pt = particles[i];
        pt.life -= dt;
        if (pt.life <= 0) { particles.splice(i, 1); continue; }
        pt.x += pt.vx * dt;
        pt.y += pt.vy * dt;
        if (pt.confetti) pt.vy += 260 * dt;
        ctx.save();
        ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
        ctx.fillStyle = pt.color;
        if (pt.confetti) {
          ctx.translate(pt.x, pt.y);
          ctx.rotate(pt.life * 8);
          ctx.fillRect(-pt.r, -pt.r * 0.5, pt.r * 2, pt.r);
        } else {
          ctx.beginPath(); ctx.arc(pt.x, pt.y, pt.r, 0, Math.PI * 2); ctx.fill();
        }
        ctx.restore();
      }

      // Flying toy paper bills
      for (let i = flyingBills.length - 1; i >= 0; i--) {
        const b = flyingBills[i];
        b.life -= dt;
        if (b.life <= 0) { flyingBills.splice(i, 1); continue; }
        b.x += b.vx * dt;
        b.y += b.vy * dt;
        b.vy += 220 * dt;
        b.rot += b.vr * dt;
        ctx.save();
        ctx.globalAlpha = Math.max(0, b.life / b.maxLife);
        ctx.translate(b.x, b.y);
        ctx.rotate(b.rot);
        ctx.fillStyle = b.color;
        ctx.strokeStyle = '#065f46';
        ctx.lineWidth = 1.5;
        ctx.fillRect(-14, -7, 28, 14);
        ctx.strokeRect(-14, -7, 28, 14);
        ctx.restore();
      }

      // Floating delta text popups
      for (let i = floatTexts.length - 1; i >= 0; i--) {
        const ft = floatTexts[i];
        ft.life -= dt;
        if (ft.life <= 0) { floatTexts.splice(i, 1); continue; }
        ft.y += ft.vy * dt;
        ft.vy *= 0.96;
        ctx.save();
        ctx.globalAlpha = Math.max(0, ft.life / ft.maxLife);
        ctx.font = '900 28px "M PLUS Rounded 1c", system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.lineWidth = 6;
        ctx.strokeStyle = '#ffffff';
        ctx.strokeText(ft.text, ft.x, ft.y);
        ctx.fillStyle = ft.color;
        ctx.fillText(ft.text, ft.x, ft.y);
        ctx.restore();
      }

      ctx.restore(); // end board translate
      ctx.restore(); // end camera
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

  return {
    init,
    resize,
    syncState,
    animateCarHop,
    spawnPopup,
    spawnConfetti,
    fitOverview,
    focusPlayer,
    focusPoint,
    zoomBy,
    getCamMode: () => cam.mode
  };
})();
