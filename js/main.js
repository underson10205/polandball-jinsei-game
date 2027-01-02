// Main UI & Controller — Polandball Classic Game of Life
window.PBJMain = (() => {
  const D = window.PBJData;
  const A = window.PBJAudio;
  const E = window.PBJEngine;
  const B = window.PBJBoard;
  const R = window.PBJRoulette;
  const N = window.PBJNet;
  const PB = window.PBRenderer;

  const $ = (id) => document.getElementById(id);

  // Lobby state
  let mode = null; // 'solo' | 'host' | 'guest'
  let lobbySlots = [];
  let selectedSlotIdx = 0;
  let gameState = null;
  let runningTurn = false;
  let heroRaf = null;
  let rouletteRaf = null;
  let pendingSpinTrigger = null;
  let cpuPauseEnabled = true; // Pause on CPU turn results until user presses Next!

  // Online full-screen mirroring state
  let nextPromptId = 1;
  let activePrompt = null; // { id, activePid, allowAnyHuman, resolve, onDockAction, fallbackValue }
  let currentModalPromptId = null;
  let currentModalCleanup = null;
  let currentRoulettePromptId = null;
  let lastLogSig = '';
  let lastTraySig = '';

  const ballUrlCache = new Map();
  let ballCacheCanvas = null;

  function getBallImageUrl(countryId, mood = 'normal', size = 64) {
    const key = `${countryId}:${mood}:${size}`;
    const cached = ballUrlCache.get(key);
    if (cached) return cached;
    if (!ballCacheCanvas) ballCacheCanvas = document.createElement('canvas');
    ballCacheCanvas.width = size;
    ballCacheCanvas.height = size;
    PB.renderBallToCanvas(ballCacheCanvas, countryId, mood, 0);
    const url = ballCacheCanvas.toDataURL('image/png');
    ballUrlCache.set(key, url);
    return url;
  }

  function formatStockSummary(stocks, verbose = false) {
    if (!stocks || stocks.length === 0) return '';
    const counts = {};
    for (const n of stocks) counts[n] = (counts[n] || 0) + 1;
    const nums = Object.keys(counts).map(Number).sort((a, b) => a - b);
    return nums.map((n) => {
      const c = counts[n];
      if (verbose) {
        const st = D.getStockByNum(n);
        const name = st ? st.name : '';
        return `#${n}${name}${c > 1 ? `×${c}株` : ''}`;
      }
      return c > 1 ? `#${n}×${c}` : `#${n}`;
    }).join(' ');
  }

  function getMyPid() {
    return mode === 'guest' ? N.getMyPid() : 0;
  }

  function getOwnerPid(player) {
    if (!player) return 0;
    if (player.isCpu) return -1;
    return typeof player.remotePid === 'number' ? player.remotePid : 0;
  }

  function canAct(activePid, allowAnyHuman = false) {
    if (mode === 'solo' || mode === null) return true;
    if (allowAnyHuman) return true;
    return getMyPid() === activePid;
  }

  // ==================== HELPERS ====================
  function showScreen(id) {
    document.querySelectorAll('.screen').forEach((s) => s.classList.remove('active'));
    $(id)?.classList.add('active');
    if (B && typeof B.setPaused === 'function') B.setPaused(id !== 'screen-board');
    if (id === 'screen-board') {
      setTimeout(() => B.resize(), 40);
    }
  }

  function delay(ms) {
    return new Promise((r) => setTimeout(r, ms));
  }

  function drawHeroPreview() {
    const c = $('hero-preview-canvas');
    if (!c || !PB) return;
    const ctx = c.getContext('2d');
    const draw = (t) => {
      if (!$('screen-lobby').classList.contains('active')) { heroRaf = null; return; }
      const sec = t / 1000;
      ctx.clearRect(0, 0, c.width, c.height);

      // Draw a glossy miniature red explorer car full of happy Polandballs!
      const cx = c.width / 2;
      const cy = 84 + Math.sin(sec * 3.5) * 3;
      ctx.save();
      ctx.translate(cx, cy);

      // Ground shadow
      ctx.fillStyle = 'rgba(0,0,0,0.28)';
      ctx.beginPath(); ctx.ellipse(0, 26, 130, 12, 0, 0, Math.PI * 2); ctx.fill();

      // Rear balls (Allies & Partner)
      PB.drawBall(ctx, -64, -18, 22, 'japan', { mood: 'happy', time: sec + 0.3, moving: true });
      PB.drawBall(ctx, -18, -22, 24, 'usa', { mood: 'normal', time: sec + 0.8, moving: true });
      PB.drawBall(ctx, 28, -20, 23, 'swiss_ball', { mood: 'happy', time: sec + 1.2, moving: true });
      PB.drawBall(ctx, 72, -16, 25, 'poland', { mood: 'dash', time: sec, moving: true });

      // Toy red open-top car body
      ctx.fillStyle = '#0f172a';
      ctx.beginPath(); ctx.arc(-78, 20, 18, 0, Math.PI * 2); ctx.arc(76, 20, 18, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#e2e8f0';
      ctx.beginPath(); ctx.arc(-78, 20, 9, 0, Math.PI * 2); ctx.arc(76, 20, 9, 0, Math.PI * 2); ctx.fill();

      const cg = ctx.createLinearGradient(0, -10, 0, 24);
      cg.addColorStop(0, '#ff8592'); cg.addColorStop(0.45, '#e63946'); cg.addColorStop(1, '#9f1239');
      ctx.fillStyle = cg; ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.roundRect(-118, -6, 236, 30, 14);
      ctx.fill(); ctx.stroke();

      // Windshield
      ctx.fillStyle = 'rgba(186,230,253,0.75)';
      ctx.beginPath(); ctx.moveTo(90, -6); ctx.lineTo(74, -28); ctx.lineTo(92, -28); ctx.lineTo(106, -6); ctx.closePath();
      ctx.fill(); ctx.stroke();

      // Headlight
      ctx.fillStyle = '#fef08a';
      ctx.beginPath(); ctx.ellipse(115, 6, 7, 8, 0, 0, Math.PI * 2); ctx.fill();
      ctx.restore();

      // Two smiling floating side balls
      PB.drawBall(ctx, 64, 70 + Math.sin(sec * 2.8) * 6, 24, 'france', { mood: 'happy', time: sec });
      PB.drawBall(ctx, c.width - 64, 70 + Math.cos(sec * 2.6) * 6, 24, 'uk', { mood: 'happy', time: sec + 1 });

      heroRaf = requestAnimationFrame(draw);
    };
    if (!heroRaf) heroRaf = requestAnimationFrame(draw);
  }

  // ==================== LOBBY ====================
  function initDefaultSlots(includeCpus = true) {
    const p1Name = ($('input-player-name').value || 'プレイヤー1').trim();
    lobbySlots = [
      { name: p1Name, countryId: 'poland', colorIdx: 0, isCpu: false, isRemote: false, remotePid: 0 }
    ];
    if (includeCpus) {
      lobbySlots.push({ name: 'CPUジャパン', countryId: 'japan', colorIdx: 1, isCpu: true, isRemote: false });
      lobbySlots.push({ name: 'CPUアメリカ', countryId: 'usa', colorIdx: 2, isCpu: true, isRemote: false });
    }
    selectedSlotIdx = 0;
  }

  function nextUnusedCountry() {
    const used = new Set(lobbySlots.map((s) => s.countryId));
    return D.PLAYABLE_COUNTRIES.find((c) => !used.has(c.id))?.id || D.PLAYABLE_COUNTRIES[0].id;
  }

  function nextUnusedColor() {
    const used = new Set(lobbySlots.map((s) => s.colorIdx));
    for (let i = 0; i < D.CAR_COLORS.length; i++) if (!used.has(i)) return i;
    return lobbySlots.length % D.CAR_COLORS.length;
  }

  function renderLobby() {
    const slotsEl = $('lobby-slots');
    slotsEl.innerHTML = '';
    lobbySlots.forEach((s, idx) => {
      const col = D.CAR_COLORS[s.colorIdx % D.CAR_COLORS.length];
      const country = D.getCountryById(s.countryId);
      const row = document.createElement('div');
      row.className = 'slot-row' + (selectedSlotIdx === idx ? ' selected' : '');
      row.innerHTML = `
        <span class="slot-badge" style="background:${col.body}">${idx + 1}P</span>
        <div class="slot-meta">
          <strong>${escapeHtml(s.name)}${s.isCpu ? ' 🤖' : ''}</strong>
          <small>${country.name}</small>
        </div>
        <div class="slot-car-dots"></div>
        ${idx > 0 && mode !== 'guest' ? '<button class="slot-rm" title="削除">×</button>' : ''}
      `;
      row.addEventListener('click', (e) => {
        if (e.target.classList.contains('car-dot') || e.target.classList.contains('slot-rm')) return;
        if (mode === 'guest' && s.remotePid !== N.getMyPid()) return;
        selectedSlotIdx = idx;
        A.cursor();
        renderLobby();
      });
      const dots = row.querySelector('.slot-car-dots');
      D.CAR_COLORS.forEach((cc, ci) => {
        const dot = document.createElement('span');
        dot.className = 'car-dot' + (s.colorIdx === ci ? ' active' : '');
        dot.style.background = cc.body;
        dot.title = cc.name;
        dot.addEventListener('click', () => {
          if (mode === 'guest' && s.remotePid !== N.getMyPid()) return;
          s.colorIdx = ci;
          A.cursor();
          if (mode === 'guest') N.sendToHost({ type: 'lobby_pick', colorIdx: ci });
          if (mode === 'host') N.broadcast({ type: 'lobby_state', slots: lobbySlots });
          renderLobby();
        });
        dots.appendChild(dot);
      });
      const rm = row.querySelector('.slot-rm');
      if (rm) {
        rm.addEventListener('click', () => {
          lobbySlots.splice(idx, 1);
          if (selectedSlotIdx >= lobbySlots.length) selectedSlotIdx = lobbySlots.length - 1;
          A.cancel();
          if (mode === 'host') N.broadcast({ type: 'lobby_state', slots: lobbySlots });
          renderLobby();
        });
      }
      slotsEl.appendChild(row);
    });

    const target = lobbySlots[selectedSlotIdx];
    $('picker-target-label').textContent = target ? `${target.name}（${selectedSlotIdx + 1}P）選択中` : '';

    // Country grid
    const grid = $('country-grid');
    grid.innerHTML = '';
    D.PLAYABLE_COUNTRIES.forEach((c) => {
      const card = document.createElement('div');
      card.className = 'country-card' + (target?.countryId === c.id ? ' active' : '');
      const img = document.createElement('img');
      img.width = 76; img.height = 76;
      img.alt = c.name;
      img.src = getBallImageUrl(c.id, 'normal', 76);
      const lbl = document.createElement('span');
      lbl.textContent = c.name;
      card.appendChild(img);
      card.appendChild(lbl);

      card.addEventListener('click', () => {
        if (!target) return;
        if (mode === 'guest' && target.remotePid !== N.getMyPid()) return;
        target.countryId = c.id;
        A.cursor();
        if (mode === 'guest') N.sendToHost({ type: 'lobby_pick', countryId: c.id });
        if (mode === 'host') N.broadcast({ type: 'lobby_state', slots: lobbySlots });
        renderLobby();
      });
      grid.appendChild(card);
    });

    $('btn-add-human').classList.toggle('hidden', mode !== 'solo' || lobbySlots.length >= 4);
    $('btn-add-cpu').classList.toggle('hidden', mode === 'guest' || lobbySlots.length >= 4);
    $('btn-start-game').classList.toggle('hidden', mode === 'guest');
    $('btn-start-game').disabled = lobbySlots.length < 1;
  }

  function enterLobbyRoom(selectedMode) {
    mode = selectedMode;
    document.querySelector('.box-hero')?.classList.add('compact');
    $('lobby-entry').classList.add('hidden');
    $('lobby-room').classList.remove('hidden');
    $('room-invite-bar').classList.toggle('hidden', mode !== 'host' && mode !== 'guest');
    renderLobby();
  }

  function bindLobbyEvents() {
    $('btn-mode-solo').addEventListener('click', () => {
      A.click();
      initDefaultSlots(true);
      enterLobbyRoom('solo');
    });

    $('btn-mode-host').addEventListener('click', async () => {
      A.click();
      initDefaultSlots(false);
      enterLobbyRoom('host');
      const res = await N.hostRoom();
      $('display-room-code').textContent = res.roomCode;
      $('room-status-text').textContent = res.offline ? 'ローカル接続待機中' : `ルーム ${res.roomCode} 公開中！参加者待機中...`;
      const url = `${location.origin}${location.pathname}?room=${res.roomCode}`;
      const qrBox = $('room-qr');
      qrBox.innerHTML = '';
      if (window.QRCode) {
        new window.QRCode(qrBox, { text: url, width: 78, height: 78 });
      }
      $('btn-copy-invite').onclick = () => {
        navigator.clipboard?.writeText(url).catch(() => {});
        $('btn-copy-invite').textContent = '✅ コピー完了!';
        setTimeout(() => ($('btn-copy-invite').textContent = '🔗 招待URLコピー'), 1800);
      };
    });

    $('btn-mode-join').addEventListener('click', async () => {
      const code = ($('input-room-code').value || '').trim();
      if (!code) { $('entry-status').textContent = '4桁のルーム番号を入力してください'; return; }
      $('entry-status').textContent = '接続中...';
      try {
        const name = ($('input-player-name').value || 'ゲスト').trim();
        const res = await N.joinRoom(code, name);
        enterLobbyRoom('guest');
        N.sendToHost({ type: 'hello', name });
        $('display-room-code').textContent = code;
        $('room-status-text').textContent = `参加完了！（あなたは ${res.pid + 1}P）ホストの開始を待機中...`;
      } catch (err) {
        $('entry-status').textContent = err.message || '接続に失敗しました';
      }
    });

    $('btn-add-human').addEventListener('click', () => {
      if (lobbySlots.length >= 4) return;
      A.click();
      const cid = nextUnusedCountry();
      lobbySlots.push({
        name: `プレイヤー${lobbySlots.length + 1}`,
        countryId: cid,
        colorIdx: nextUnusedColor(),
        isCpu: false,
        isRemote: false
      });
      selectedSlotIdx = lobbySlots.length - 1;
      renderLobby();
    });

    $('btn-add-cpu').addEventListener('click', () => {
      if (lobbySlots.length >= 4) return;
      A.click();
      const cid = nextUnusedCountry();
      const cName = D.getCountryById(cid).name;
      lobbySlots.push({
        name: `CPU${cName}`,
        countryId: cid,
        colorIdx: nextUnusedColor(),
        isCpu: true,
        isRemote: false
      });
      if (mode === 'host') N.broadcast({ type: 'lobby_state', slots: lobbySlots });
      renderLobby();
    });

    $('btn-leave-room').addEventListener('click', () => {
      A.cancel();
      N.cleanup();
      mode = null;
      $('lobby-room').classList.add('hidden');
      $('lobby-entry').classList.remove('hidden');
      $('entry-status').textContent = '';
    });

    $('btn-start-game').addEventListener('click', () => {
      A.fanfare();
      startGame();
    });

    // Network event wiring
    N.on('status', (msg) => { $('room-status-text').textContent = msg; });
    N.on('peerJoin', (pid, name) => {
      if (mode !== 'host') return;
      if (lobbySlots.length >= 4) return;
      lobbySlots.push({
        name: name || `${pid + 1}P`,
        countryId: nextUnusedCountry(),
        colorIdx: nextUnusedColor(),
        isCpu: false,
        isRemote: true,
        remotePid: pid
      });
      N.broadcast({ type: 'lobby_state', slots: lobbySlots });
      renderLobby();
    });
    N.on('peerLeave', (pid) => {
      if (mode !== 'host') return;
      if (gameState && gameState.phase === 'playing') {
        const leftPlayer = gameState.players.find((p) => p.remotePid === pid);
        if (leftPlayer) {
          leftPlayer.isCpu = true;
          leftPlayer.isRemote = false;
          leftPlayer.remotePid = -1;
          gameState.log.unshift({ round: gameState.round, text: `⚠️ ${leftPlayer.name} が切断されたためCPUに引き継ぎました`, tone: 'warn' });
          B.syncState(gameState);
          renderHUD();
          renderPlayerTrays();
          renderLog();
          N.broadcast({ type: 'state_sync', state: gameState });
        }
        if (activePrompt && activePrompt.activePid === pid) {
          const fn = activePrompt.resolve;
          const fb = activePrompt.fallbackValue;
          activePrompt = null;
          fn(fb);
        }
      } else {
        lobbySlots = lobbySlots.filter((s) => s.remotePid !== pid);
        N.broadcast({ type: 'lobby_state', slots: lobbySlots });
        renderLobby();
      }
    });
    N.on('message', (msg, fromPid) => {
      if (!msg) return;
      if (mode === 'host') {
        if (msg.type === 'hello') {
          const slot = lobbySlots.find((s) => s.remotePid === fromPid);
          if (slot && msg.name) {
            slot.name = String(msg.name).slice(0, 10);
            N.broadcast({ type: 'lobby_state', slots: lobbySlots });
            renderLobby();
          }
          return;
        }
        if (msg.type === 'lobby_pick') {
          const slot = lobbySlots.find((s) => s.remotePid === fromPid);
          if (slot) {
            if (msg.countryId) slot.countryId = msg.countryId;
            if (typeof msg.colorIdx === 'number') slot.colorIdx = msg.colorIdx;
            N.broadcast({ type: 'lobby_state', slots: lobbySlots });
            renderLobby();
          }
          return;
        }
        if (msg.type === 'prompt_reply') {
          if (activePrompt && activePrompt.id === msg.promptId && (activePrompt.allowAnyHuman || fromPid === activePrompt.activePid)) {
            activePrompt.resolve(msg.value);
          }
          return;
        }
        if (msg.type === 'dock_action') {
          if (activePrompt && activePrompt.id === msg.promptId && fromPid === activePrompt.activePid && activePrompt.onDockAction) {
            activePrompt.onDockAction(msg);
          }
          return;
        }
        return;
      }
      // Guest messages — mirror active player's screen live!
      if (msg.type === 'lobby_state') {
        lobbySlots = msg.slots || [];
        const myIdx = lobbySlots.findIndex((s) => s.remotePid === N.getMyPid());
        if (myIdx >= 0) selectedSlotIdx = myIdx;
        renderLobby();
      } else if (msg.type === 'game_start') {
        gameState = msg.state;
        enterBoardView();
        A.playBgm('board1');
      } else if (msg.type === 'state_sync') {
        gameState = msg.state;
        B.syncState(gameState);
        renderHUD();
        renderPlayerTrays();
        renderLog();
        if (gameState.phase === 'settlement' && gameState.settlement) {
          closeSharedModal(null);
          $('roulette-overlay').classList.add('hidden');
          showSettlement(gameState.settlement);
        }
      } else if (msg.type === 'cam_focus_player') {
        cancelIntroCam();
        B.focusPlayer(msg.pIdx, false);
        updateCamButtons('follow');
      } else if (msg.type === 'base_bought') {
        cancelIntroCam();
        B.focusBase(msg.baseId);
        B.spawnConfettiAt(msg.x, msg.y, 34);
        A.coin();
        updateCamButtons('manual');
      } else if (msg.type === 'payday_fx') {
        A.payday();
        B.spawnConfetti(msg.pIdx, msg.exact ? 26 : 12);
      } else if (msg.type === 'step') {
        A.carStep(msg.pIdx);
        B.animateCarHop(msg.pIdx, msg.from, msg.to, msg.durationMs || 210);
      } else if (msg.type === 'popup') {
        B.spawnPopup(msg.pIdx, msg.text, msg.color, msg.mood);
        if (msg.text && msg.text.startsWith('+')) A.coin();
        else if (msg.text && msg.text.startsWith('-')) A.bad();
      } else if (msg.type === 'confetti') {
        B.spawnConfetti(msg.pIdx, msg.count);
      } else if (msg.type === 'ui_turn_dock') {
        renderSharedTurnDock(msg.payload);
      } else if (msg.type === 'ui_turn_dock_clear') {
        clearTurnDock();
      } else if (msg.type === 'ui_modal') {
        renderSharedModal(msg.payload);
      } else if (msg.type === 'ui_modal_picked') {
        highlightModalPick(msg.promptId, msg.pickedKey);
      } else if (msg.type === 'ui_modal_close') {
        closeSharedModal(msg.promptId);
      } else if (msg.type === 'ui_roulette_open') {
        openSharedRouletteWait(msg);
      } else if (msg.type === 'ui_roulette_spin') {
        runSharedRouletteSpin(msg.title, msg.params, msg.promptId);
      } else if (msg.type === 'spin') {
        // Legacy fallback
        runSharedRouletteSpin(msg.title, msg.params, null);
      }
    });
  }

  // ==================== BOARD & GAMEPLAY ====================
  function startGame() {
    lastLogSig = '';
    lastTraySig = '';
    gameState = E.createInitialState(lobbySlots);
    if (mode === 'host') {
      N.broadcast({ type: 'game_start', state: gameState });
    }
    enterBoardView();
    // Play cheerful classic board game BGM
    A.playBgm('board1');
    setTimeout(() => runTurnLoop(), 500);
  }

  let introCamTimer = null;

  function enterBoardView() {
    lastLogSig = '';
    lastTraySig = '';
    showScreen('screen-board');
    B.init($('board-canvas'));
    B.syncState(gameState);
    // Start with gorgeous overview briefly, then smoothly zoom onto active car
    B.fitOverview(true);
    updateCamButtons('overview');
    if (introCamTimer) clearTimeout(introCamTimer);
    introCamTimer = setTimeout(() => {
      introCamTimer = null;
      if (gameState && gameState.phase === 'playing') {
        B.focusPlayer(gameState.turnIdx, false);
        updateCamButtons('follow');
      }
    }, 900);
    renderHUD();
    renderPlayerTrays();
    renderLog();
  }

  function broadcastState() {
    if (mode === 'host') {
      N.broadcast({ type: 'state_sync', state: gameState });
    }
  }

  function renderHUD() {
    if (!gameState) return;
    $('hud-round').textContent = `Round ${gameState.round}`;
    const p = gameState.players[gameState.turnIdx];
    $('hud-active-pill').textContent = p ? `${p.idx + 1}P ${p.name} のターン` : '';
  }

  function renderLog() {
    if (!gameState) return;
    const head = gameState.log[0];
    const sig = `${gameState.log.length}:${head ? head.round + ':' + head.text : ''}`;
    if (sig === lastLogSig) return;
    lastLogSig = sig;
    const list = $('board-log');
    list.innerHTML = gameState.log.slice(0, 50).map((item) =>
      `<div class="log-item ${item.tone || 'info'}"><small>R${item.round}</small> ${escapeHtml(item.text)}</div>`
    ).join('');
  }

  function renderPlayerTrays() {
    if (!gameState) return;
    const traySig = JSON.stringify({
      t: gameState.turnIdx,
      ph: gameState.phase,
      ps: gameState.players.map((p) => [
        p.cash, p.notes, p.policyId, p.policyRank, p.finished, p.finishOrder,
        p.partner?.id || '', (p.allies || []).length, p.baseIds, p.stocks, (p.treasures || []).length, p.name, p.countryId, p.colorIdx
      ])
    });
    if (traySig === lastTraySig) return;
    lastTraySig = traySig;

    const box = $('player-trays');
    box.innerHTML = '';
    gameState.players.forEach((p, idx) => {
      const col = D.CAR_COLORS[p.colorIdx % D.CAR_COLORS.length];
      const pol = p.policyId ? D.getPolicyRankData(p.policyId, p.policyRank) : null;
      const sal = E.getCurrentSalary(p);
      const ownedBases = (p.baseIds || []).map((id) => D.getBaseById(id)).filter(Boolean);
      const treasureVal = (p.treasures || []).reduce((s, t) => s + t.value, 0);
      const stockSummary = formatStockSummary(p.stocks);

      const card = document.createElement('div');
      card.className = 'tray-card' + (gameState.turnIdx === idx && gameState.phase === 'playing' ? ' active' : '');
      card.innerHTML = `
        <div class="tray-head">
          <img class="tray-avatar" width="52" height="52" alt="" src="${getBallImageUrl(p.countryId, p.finished ? 'happy' : 'normal', 52)}" />
          <div class="tray-head-info">
            <span class="tray-name" style="color:${col.dark}">● ${idx + 1}P ${escapeHtml(p.name)}${p.isCpu ? ' 🤖' : ''}</span>
            <span class="tray-cash">${D.formatMoney(p.cash)}</span>
          </div>
        </div>
        <div class="tray-policy-row">
          <span class="tray-policy-title">${pol ? `${pol.icon} ${pol.title} (R${p.policyRank}/#${pol.luckyNum})` : '📜 施策未決定'}</span>
          <span class="tray-salary-tag">給料 ${D.formatMoney(sal).replace(',000', 'K')}</span>
        </div>
        <div class="tray-crew"></div>
        <div class="tray-chips">
          ${p.finished ? `<span class="mini-chip goal">👑 ${p.finishOrder}着</span>` : ''}
          ${ownedBases.map((b) => `<span class="mini-chip base-jump" data-bid="${b.id}" title="マップで見る">📍${b.icon}${b.name}</span>`).join('')}
          ${p.stocks.length ? `<span class="mini-chip">📈 株(${p.stocks.length}):${stockSummary}</span>` : ''}
          ${p.treasures.length ? `<span class="mini-chip">💎 ${p.treasures.length}個(${D.formatMoney(treasureVal).replace(',000', 'K')})</span>` : ''}
          ${p.notes > 0 ? `<span class="mini-chip note">📝 手形×${p.notes} (利息-${D.formatMoney(p.notes * D.NOTE_INTEREST).replace(',000', 'K')})</span>` : ''}
        </div>
      `;

      // Always render cached mini Polandball faces + names for Partner & ALL Allies!
      const crewEl = card.querySelector('.tray-crew');
      if (p.partner) {
        const chip = document.createElement('span');
        chip.className = 'crew-chip partner';
        chip.innerHTML = `<img width="28" height="28" alt="" src="${getBallImageUrl(p.partner.id, 'happy', 28)}" /><span>相棒:${escapeHtml(p.partner.name)}</span>`;
        crewEl.appendChild(chip);
      }
      if ((p.allies || []).length > 0) {
        p.allies.forEach((ally) => {
          const chip = document.createElement('span');
          chip.className = 'crew-chip';
          chip.innerHTML = `<img width="28" height="28" alt="" src="${getBallImageUrl(ally.id, 'normal', 28)}" /><span>${escapeHtml(ally.name)}</span>`;
          crewEl.appendChild(chip);
        });
      }
      if (!p.partner && (p.allies || []).length === 0) {
        crewEl.innerHTML = '<span style="font-size:10px;color:#64748b;font-weight:700;">相棒・仲間：まだ一人旅</span>';
      }

      // Clicking owned base chip glides camera directly to that plot on the 6-panel board!
      card.querySelectorAll('.base-jump').forEach((el) => {
        el.addEventListener('click', (e) => {
          e.stopPropagation();
          cancelIntroCam();
          A.cursor();
          B.focusBase(el.dataset.bid);
          updateCamButtons('manual');
        });
      });

      card.addEventListener('click', () => {
        A.cursor();
        showPlayerDetail(p);
      });
      box.appendChild(card);
    });
  }

  // ==================== CLOSE-UP ROULETTE OVERLAY ====================
  function ensureRouletteLoop() {
    if (rouletteRaf) return;
    const cv = $('roulette-canvas');
    const ctx = cv.getContext('2d');
    const tick = (now) => {
      if ($('roulette-overlay').classList.contains('hidden')) {
        rouletteRaf = null;
        return;
      }
      R.step(now);
      ctx.clearRect(0, 0, cv.width, cv.height);
      R.drawWheel(ctx, cv.width / 2, cv.height / 2, cv.width * 0.44, R.getAngle(), R.getFlapper(), {
        detailed: true,
        shadow: true
      });
      rouletteRaf = requestAnimationFrame(tick);
    };
    rouletteRaf = requestAnimationFrame(tick);
  }

  // ==================== SHARED CLOSE-UP ROULETTE (HOST + ALL GUESTS) ====================
  function openSharedRouletteWait(msg) {
    const ov = $('roulette-overlay');
    const btn = $('btn-spin-wheel');
    const badge = $('roulette-result-badge');
    currentRoulettePromptId = msg.promptId;
    $('roulette-title').textContent = msg.title || `${msg.actorName} のルーレット！`;
    badge.classList.add('hidden');
    ov.classList.remove('hidden');
    ensureRouletteLoop();

    const interactive = canAct(msg.activePid, false);
    if (interactive) {
      btn.disabled = false;
      btn.textContent = '🌀 ルーレットを回す！';
      $('roulette-hint').textContent = '円盤を指／マウスで弾くか、ボタンを押して回そう！';
      const trigger = () => {
        if (!pendingSpinTrigger) return;
        pendingSpinTrigger = null;
        btn.disabled = true;
        btn.textContent = '🌀 回転準備中...';
        if (mode === 'guest') {
          N.sendToHost({ type: 'prompt_reply', promptId: msg.promptId, value: 'spin' });
        } else if (activePrompt && activePrompt.id === msg.promptId) {
          activePrompt.resolve('spin');
        }
      };
      pendingSpinTrigger = trigger;
      btn.onclick = trigger;
    } else {
      pendingSpinTrigger = null;
      btn.disabled = true;
      btn.onclick = null;
      btn.textContent = `⏳ ${msg.actorName || '相手'} の回転待ち…`;
      $('roulette-hint').textContent = `👀 ${msg.actorName || '相手'} がルーレットを回します…`;
    }
  }

  function runSharedRouletteSpin(title, spinParams, promptId = null) {
    return new Promise((resolve) => {
      const ov = $('roulette-overlay');
      const btn = $('btn-spin-wheel');
      const badge = $('roulette-result-badge');
      pendingSpinTrigger = null;
      currentRoulettePromptId = promptId;
      $('roulette-title').textContent = title || 'ルーレット！';
      $('roulette-hint').textContent = '赤いゴム爪がカタカタ…どこで止まる！？';
      btn.disabled = true;
      btn.onclick = null;
      btn.textContent = '🌀 回転中...';
      badge.classList.add('hidden');
      ov.classList.remove('hidden');
      ensureRouletteLoop();

      R.startSpin(spinParams, (result) => {
        badge.textContent = String(result);
        badge.classList.remove('hidden');
        btn.textContent = `結果：${result}！`;
        setTimeout(() => {
          if (currentRoulettePromptId === promptId) {
            ov.classList.add('hidden');
            currentRoulettePromptId = null;
          }
          resolve(result);
        }, 780);
      });
    });
  }

  async function hostOpenRoulette(player, spinParams, waitForUserClick = false) {
    const title = spinParams.label || `${player.name} のルーレット！`;
    const promptId = nextPromptId++;
    if (waitForUserClick) {
      const activePid = getOwnerPid(player);
      const waitMsg = { type: 'ui_roulette_open', promptId, activePid, actorName: player.name, title };
      if (mode === 'host') N.broadcast(waitMsg);
      await new Promise((resolve) => {
        activePrompt = { id: promptId, activePid, allowAnyHuman: false, fallbackValue: 'spin', resolve };
        openSharedRouletteWait(waitMsg);
      });
      activePrompt = null;
    }
    if (mode === 'host') {
      N.broadcast({ type: 'ui_roulette_spin', promptId, title, params: spinParams });
    }
    await runSharedRouletteSpin(title, spinParams, promptId);
  }

  // ==================== SHARED TURN DOCK ====================
  function clearTurnDock() {
    $('turn-dock-buttons').innerHTML = '';
  }

  function renderSharedTurnDock(payload) {
    const label = $('turn-dock-label');
    const box = $('turn-dock-buttons');
    box.innerHTML = '';

    if (payload.finished) {
      const ico = payload.goalType === 'pioneer' ? '🏕️' : '👑';
      label.textContent = `${ico} ${payload.activeIdx + 1}P ${payload.actorName}（ゴール済み）`;
      return;
    }
    if (payload.isCpu) {
      label.textContent = `🤖 ${payload.activeIdx + 1}P ${payload.actorName}（CPU思考中…）`;
      return;
    }

    const interactive = canAct(payload.activePid, false);
    label.textContent = interactive
      ? `${payload.activeIdx + 1}P ${payload.actorName} のターン！`
      : `👀 ${payload.activeIdx + 1}P ${payload.actorName} のターン！（操作待ち…）`;

    if (!interactive) return;

    const sendAction = (action) => {
      if (mode === 'guest') {
        N.sendToHost({ type: 'dock_action', promptId: payload.promptId, action });
      } else if (activePrompt && activePrompt.id === payload.promptId && activePrompt.onDockAction) {
        activePrompt.onDockAction({ action });
      }
    };

    const spinBtn = document.createElement('button');
    spinBtn.className = 'btn lg red';
    spinBtn.textContent = payload.needStartBranch ? '🚦 進路を選んでスタート！' : '🎡 ルーレットを回す！';
    spinBtn.onclick = () => {
      A.click();
      box.innerHTML = '';
      if (mode === 'guest') {
        N.sendToHost({ type: 'prompt_reply', promptId: payload.promptId, value: 'go' });
      } else if (activePrompt && activePrompt.id === payload.promptId) {
        activePrompt.resolve('go');
      }
    };
    box.appendChild(spinBtn);

    if (payload.canBuyStock) {
      const stkBtn = document.createElement('button');
      stkBtn.className = 'btn sm green';
      stkBtn.textContent = '📈 株を買う ($50K)';
      stkBtn.onclick = () => { A.click(); sendAction('buy_stock'); };
      box.appendChild(stkBtn);
    }

    if (payload.notesCount > 0) {
      const noteInfo = document.createElement('span');
      noteInfo.className = 'btn sm gold watch-only';
      noteInfo.textContent = `📝 手形${payload.notesCount}枚（給料日利息-${D.formatMoney(payload.notesCount * D.NOTE_INTEREST)} / $25K自動返済）`;
      box.appendChild(noteInfo);
    }
  }

  function emitTurnDock(promptId, player) {
    const payload = {
      promptId,
      activeIdx: player.idx,
      activePid: getOwnerPid(player),
      actorName: player.name,
      isCpu: player.isCpu,
      finished: player.finished,
      goalType: player.goalType || null,
      needStartBranch: player.tileId === 'start' && !player.pendingNext,
      canBuyStock: player.notes === 0 && player.cash >= 50000,
      notesCount: player.notes
    };
    if (mode === 'host') N.broadcast({ type: 'ui_turn_dock', payload });
    renderSharedTurnDock(payload);
    return payload;
  }

  // ==================== TURN LOOP (HOST / SOLO) ====================
  async function runTurnLoop() {
    if (runningTurn || mode === 'guest' || !gameState) return;
    runningTurn = true;

    while (gameState.phase === 'playing') {
      renderHUD();
      renderPlayerTrays();
      const cur = gameState.players[gameState.turnIdx];
      B.focusPlayer(cur.idx, false);
      updateCamButtons('follow');
      if (mode === 'host') N.broadcast({ type: 'cam_focus_player', pIdx: cur.idx });

      if (!cur.isCpu && !cur.finished) {
        await waitHumanReadyToSpin(cur);
      } else {
        emitTurnDock(0, cur);
        await delay(cur.finished ? 450 : 600);
      }

      if (mode === 'host') N.broadcast({ type: 'ui_turn_dock_clear' });
      clearTurnDock();

      await E.runTurn(gameState, buildEngineHooks(cur));
      broadcastState();
      renderHUD();
      renderPlayerTrays();
      renderLog();

      if (gameState.players.every((p) => p.finished)) {
        break;
      }
      await delay(350);
    }

    if (gameState.phase === 'playing' || !gameState.settlement) {
      A.playBgm('victory');
      const settlement = await E.computeSettlement(gameState, buildEngineHooks({ isCpu: false }));
      broadcastState();
      showSettlement(settlement);
    }
    runningTurn = false;
  }

  function waitHumanReadyToSpin(player) {
    return new Promise((resolve) => {
      let busySubModal = false;
      const promptId = nextPromptId++;
      const activePid = getOwnerPid(player);

      const handleDockAction = async (msg) => {
        if (busySubModal) return;
        if (msg.action === 'repay_note') {
          E.repayNote(gameState, player.idx, buildEngineHooks(player));
          A.coin();
          broadcastState();
          renderPlayerTrays();
          renderLog();
          emitTurnDock(promptId, player);
        } else if (msg.action === 'buy_stock') {
          busySubModal = true;
          const savedPrompt = activePrompt;
          const num = await openSharedStockShopModal(player);
          if (num) {
            E.buyStock(gameState, player.idx, num, buildEngineHooks(player));
            A.coin();
            broadcastState();
            renderPlayerTrays();
            renderLog();
          }
          // Restore turn-dock prompt if player didn't disconnect
          if (!player.isCpu) {
            activePrompt = savedPrompt;
            emitTurnDock(promptId, player);
          } else {
            savedPrompt.resolve('go');
          }
          busySubModal = false;
        }
      };

      activePrompt = {
        id: promptId,
        activePid,
        allowAnyHuman: false,
        fallbackValue: 'go',
        onDockAction: handleDockAction,
        resolve: () => {
          activePrompt = null;
          resolve();
        }
      };

      emitTurnDock(promptId, player);
    });
  }

  function buildEngineHooks(activePlayer) {
    return {
      onStateChange: (st) => {
        B.syncState(st);
        renderHUD();
        renderPlayerTrays();
        renderLog();
        broadcastState();
      },
      onPopup: (pIdx, text, color, mood) => {
        B.spawnPopup(pIdx, text, color, mood);
        if (mode === 'host') N.broadcast({ type: 'popup', pIdx, text, color, mood });
        if (text.startsWith('+')) A.coin();
        else if (text.startsWith('-')) A.bad();
      },
      onConfetti: (pIdx, count) => {
        B.spawnConfetti(pIdx, count);
        if (mode === 'host') N.broadcast({ type: 'confetti', pIdx, count });
      },
      onBaseBought: (p, base) => {
        cancelIntroCam();
        B.focusBase(base.id);
        B.spawnConfettiAt(base.x, base.y, 34);
        updateCamButtons('manual');
        if (mode === 'host') N.broadcast({ type: 'base_bought', baseId: base.id, x: base.x, y: base.y });
      },
      onPaydayFx: (p, amt, exact) => {
        A.payday();
        B.spawnConfetti(p.idx, exact ? 26 : 12);
        if (mode === 'host') N.broadcast({ type: 'payday_fx', pIdx: p.idx, exact });
      },
      onSpin: async (p, spinParams) => {
        const isHumanWait = !p.isCpu && (!spinParams.label || spinParams.allowHumanSpin);
        await hostOpenRoulette(p, spinParams, isHumanWait);
        B.focusPlayer(p.idx ?? 0, false);
        updateCamButtons('follow');
        if (mode === 'host') N.broadcast({ type: 'cam_focus_player', pIdx: p.idx ?? 0 });
        await delay(180);
      },
      onStep: async (pIdx, fromId, toId) => {
        const durationMs = activePlayer.isCpu ? 150 : 210;
        A.carStep(pIdx);
        if (mode === 'host') N.broadcast({ type: 'step', pIdx, from: fromId, to: toId, durationMs });
        await B.animateCarHop(pIdx, fromId, toId, durationMs);
      },
      askBranchChoice: (p, options, title, sub) => openSharedBranchModal(p, options, title, sub),
      askPolicyChoice: (p, cards, title) => openSharedPolicyModal(p, cards, title),
      askPartnerChoice: (p, cards) => openSharedPartnerModal(p, cards),
      askHouseChoice: (p, cards, discount) => openSharedHouseModal(p, cards, discount),
      askPolicyChange: (p, canUpgrade, cards) => openSharedPolicyChangeModal(p, canUpgrade, cards),
      askPolicySwap: (p, others) => openSharedPolicySwapModal(p, others),
      askStockShop: (p) => openSharedStockShopModal(p),
      showEvent: (p, ev) => openSharedEventModal(p, ev),
      onAwardCeremony: (ceremonyData) => runAwardCeremony(ceremonyData)
    };
  }

  // ==================== SHARED PRINTED GAME CARD MODALS ====================
  function showModal(html) {
    const ov = $('card-modal-overlay');
    const body = $('card-modal');
    body.innerHTML = html;
    ov.classList.remove('hidden');
    return body;
  }

  function closeModal() {
    if (currentModalCleanup) {
      currentModalCleanup();
      currentModalCleanup = null;
    }
    currentModalPromptId = null;
    $('card-modal-overlay').classList.add('hidden');
  }

  function closeSharedModal(promptId) {
    if (promptId === null || currentModalPromptId === promptId) {
      closeModal();
    }
  }

  function highlightModalPick(promptId, pickedKey) {
    if (currentModalPromptId !== promptId || !pickedKey) return;
    const body = $('card-modal');
    if (!body) return;
    const el = body.querySelector(`[data-pick-key="${pickedKey}"]`);
    if (el) {
      el.classList.add('picked-highlight');
      if (!el.querySelector('.picked-badge')) {
        const b = document.createElement('span');
        b.className = 'picked-badge';
        b.textContent = '✅ 決定！';
        el.appendChild(b);
      }
    }
  }

  function renderSharedModal(payload) {
    if (currentModalCleanup) {
      currentModalCleanup();
      currentModalCleanup = null;
    }
    currentModalPromptId = payload.promptId;
    const interactive = canAct(payload.activePid, payload.allowAnyHuman);
    const watchCls = interactive ? '' : 'watch-only';
    const spectatorBar = !interactive
      ? `<div class="spectator-banner">👀 ${escapeHtml(payload.actorName || '相手')} が${payload.kind === 'event' ? '確認中…' : '選択中…'}</div>`
      : '';

    const submit = (value, elToHighlight = null) => {
      if (!interactive) return;
      if (elToHighlight) elToHighlight.classList.add('picked-highlight');
      // Prevent double submit
      const body = $('card-modal');
      body.querySelectorAll('.game-card-opt, .stock-btn, button').forEach((n) => {
        n.style.pointerEvents = 'none';
      });
      if (mode === 'guest') {
        N.sendToHost({ type: 'prompt_reply', promptId: payload.promptId, value });
      } else if (activePrompt && activePrompt.id === payload.promptId) {
        activePrompt.resolve(value);
      }
    };

    if (payload.kind === 'branch') {
      const m = showModal(`
        ${spectatorBar}
        <div class="modal-head">
          <span class="modal-badge">3ルート分岐選択</span>
          <h3>${escapeHtml(payload.title)}</h3>
          <p>${escapeHtml(payload.subtitle || '')}</p>
        </div>
        <div class="choice-grid">
          ${payload.options.map((o, i) => `
            <div class="game-card-opt ${watchCls}" data-pick-key="opt_${i}" data-idx="${i}" style="border-color:${o.color}">
              <span class="card-ico">${o.icon}</span>
              <span class="card-pill" style="background:${o.color}">${o.badge}</span>
              <h4>${o.title}</h4>
              <span class="card-price ${o.costText.includes('-') ? 'cost' : ''}">${o.costText}</span>
              <p>${o.desc}</p>
            </div>
          `).join('')}
        </div>
      `);
      if (interactive) {
        m.querySelectorAll('.game-card-opt').forEach((el) => {
          el.onclick = () => { A.click(); submit(Number(el.dataset.idx), el); };
        });
      }
      return;
    }

    if (payload.kind === 'policy') {
      const m = showModal(`
        ${spectatorBar}
        <div class="modal-head">
          <span class="modal-badge">国家施策ドラフト</span>
          <h3>${escapeHtml(payload.title)}</h3>
          <p>給料日の収入と他人のルーレット時のライセンス料が決まります！</p>
        </div>
        <div class="choice-grid">
          ${payload.cards.map((c, i) => {
            const r1 = c.ranks[0];
            return `
              <div class="game-card-opt ${watchCls}" data-pick-key="opt_${i}" data-idx="${i}" style="border-color:${c.color}">
                <span class="card-ico">${c.icon}</span>
                <span class="card-pill" style="background:${c.color}">ラッキー#${c.luckyNum}</span>
                <h4>${r1.title}</h4>
                <span class="card-price">給料 ${D.formatMoney(r1.salary)}</span>
                <p>${r1.desc}</p>
              </div>
            `;
          }).join('')}
        </div>
      `);
      if (interactive) {
        m.querySelectorAll('.game-card-opt').forEach((el) => {
          el.onclick = () => { A.good(); submit(Number(el.dataset.idx), el); };
        });
      }
      return;
    }

    if (payload.kind === 'partner') {
      const m = showModal(`
        ${spectatorBar}
        <div class="modal-head">
          <span class="modal-badge partner">🤝 相棒との出会い</span>
          <h3>助手席に乗る相棒を選ぼう！</h3>
          <p>みんなから結成お祝い金（1人あたり ${D.formatMoney(D.PARTNER_GIFT_PER_PLAYER)} / 1人時は ${D.formatMoney(D.PARTNER_GIFT_SOLO)}）＆ ゴール時 ${D.formatMoney(D.PARTNER_GOAL_BONUS)}！</p>
        </div>
        <div class="choice-grid">
          ${payload.cards.map((c, i) => `
            <div class="game-card-opt ${watchCls}" data-pick-key="opt_${i}" data-idx="${i}" style="border-color:#e11d48">
              <canvas class="card-ball" data-cid="${c.id}" width="96" height="96"></canvas>
              <span class="card-pill" style="background:#e11d48">${c.title}</span>
              <h4>${c.name}</h4>
              <span class="card-price">${c.passiveText}</span>
            </div>
          `).join('')}
        </div>
      `);
      m.querySelectorAll('.card-ball').forEach((cv) => PB.renderBallToCanvas(cv, cv.dataset.cid, 'happy', 0));
      if (interactive) {
        m.querySelectorAll('.game-card-opt').forEach((el) => {
          el.onclick = () => { A.partner(); submit(Number(el.dataset.idx), el); };
        });
      }
      return;
    }

    if (payload.kind === 'house') {
      const discount = payload.discount || 0;
      const m = showModal(`
        ${spectatorBar}
        <div class="modal-head">
          <span class="modal-badge">🏡 マイホーム・拠点購入（全12物件・早い者勝ち）</span>
          <h3>どの拠点を購入しますか？</h3>
          <p>現在の所持金：${D.formatMoney(payload.cash)} ${discount > 0 ? `／ 相棒割引 -${D.formatMoney(discount)} 適用中！` : ''}<br />購入するとマップ上に旗とポーランドボールが建ちます！</p>
        </div>
        <div class="choice-grid">
          ${payload.cards.map((b, i) => {
            const price = Math.max(10000, b.cost - discount);
            return `
              <div class="game-card-opt ${watchCls}" data-pick-key="opt_${i}" data-idx="${i}" style="border-color:#0ea5e9">
                <span class="card-ico">${b.icon}</span>
                <span class="card-pill" style="background:#0284c7">${b.area}</span>
                <h4>${b.name}</h4>
                <span class="card-price cost">購入 ${D.formatMoney(price)}</span>
                <p>売却目安：${D.formatMoney(b.sellLow)} 〜 <strong>${D.formatMoney(b.sellHigh)}</strong><br />${b.desc}</p>
              </div>
            `;
          }).join('')}
        </div>
        <div class="modal-footer">
          ${interactive
            ? `<button id="btn-house-skip" class="btn light" data-pick-key="skip">今回は見送る</button>`
            : `<span class="btn light watch-only">⏳ ${escapeHtml(payload.actorName || '相手')} の判断待ち…</span>`}
        </div>
      `);
      if (interactive) {
        m.querySelectorAll('.game-card-opt').forEach((el) => {
          el.onclick = () => { A.coin(); submit(Number(el.dataset.idx), el); };
        });
        m.querySelector('#btn-house-skip').onclick = (e) => { A.cancel(); submit('skip', e.currentTarget); };
      }
      return;
    }

    if (payload.kind === 'policy_change') {
      const m = showModal(`
        ${spectatorBar}
        <div class="modal-head">
          <span class="modal-badge">🔄 施策ランクアップ / 転換所</span>
          <h3>国家施策をどうしますか？</h3>
          <p>現在：${payload.curTitle ? `${payload.curIcon} ${escapeHtml(payload.curTitle)} (R${payload.policyRank})` : '未設定'}</p>
        </div>
        <div class="modal-footer" style="margin-top:0;margin-bottom:14px;">
          ${payload.canUpgrade ? `<button id="btn-pc-upgrade" class="btn lg gold ${watchCls}" data-pick-key="upgrade">⬆️ 今の施策をランクアップ！</button>` : ''}
          ${interactive
            ? `<button id="btn-pc-keep" class="btn light" data-pick-key="skip">そのまま続ける</button>`
            : `<span class="btn light watch-only">⏳ 選択待ち…</span>`}
        </div>
        <div class="choice-grid">
          ${payload.cards.map((c, i) => `
            <div class="game-card-opt ${watchCls}" data-pick-key="opt_${i}" data-idx="${i}" style="border-color:${c.color}">
              <span class="card-ico">${c.icon}</span>
              <span class="card-pill" style="background:${c.color}">転換先 #${c.luckyNum}</span>
              <h4>${c.ranks[0].title}</h4>
              <span class="card-price">給料 ${D.formatMoney(c.ranks[0].salary)}</span>
            </div>
          `).join('')}
        </div>
      `);
      if (interactive) {
        const upBtn = m.querySelector('#btn-pc-upgrade');
        if (upBtn) upBtn.onclick = () => { A.good(); submit({ mode: 'upgrade' }, upBtn); };
        m.querySelector('#btn-pc-keep').onclick = (e) => { A.cancel(); submit({ mode: 'skip' }, e.currentTarget); };
        m.querySelectorAll('.game-card-opt').forEach((el) => {
          el.onclick = () => { A.click(); submit({ mode: 'switch', idx: Number(el.dataset.idx) }, el); };
        });
      }
      return;
    }

    if (payload.kind === 'stock_shop') {
      const ownedList = payload.ownedStocks || [];
      const ownedCounts = {};
      for (const n of ownedList) ownedCounts[n] = (ownedCounts[n] || 0) + 1;
      const totalOwned = ownedList.length;

      const m = showModal(`
        ${spectatorBar}
        <div class="modal-head">
          <span class="modal-badge good">📈 証券取引所（1株 $50,000）</span>
          <h3>どの番号の株を買いますか？</h3>
          <p>誰かがその数字を出すたびに 1株 <strong>+$20,000 配当！</strong> 同じ株の買い増し（2株・3株…）もOK！<br />ただし「📉 株価急落」マスでは保有株数に応じた赤字に注意！<br />現在の所持金：${D.formatMoney(payload.cash)} ／ 総保有：${totalOwned}株</p>
        </div>
        <div class="stock-grid">
          ${D.STOCKS.map((s) => {
            const cnt = ownedCounts[s.num] || 0;
            const cls = `stock-btn ${watchCls}${cnt > 0 ? ' has-owned' : ''}`;
            const divText = cnt > 0
              ? `配当 ${D.formatMoney(s.div)}/株（現在${D.formatMoney(s.div * cnt)}）`
              : `配当 ${D.formatMoney(s.div)}/株`;
            return `
              <button class="${cls}" data-pick-key="stk_${s.num}" data-num="${s.num}" ${(payload.cash < s.cost || !interactive) ? 'disabled' : ''}>
                <span class="stock-num" style="background:${s.color}">${s.num}</span>
                <strong>${s.icon} ${s.name}</strong>
                <small>${divText}</small>
                ${cnt > 0 ? `<span class="stock-owned-badge">保有 ×${cnt}（買い増しOK）</span>` : ''}
              </button>
            `;
          }).join('')}
        </div>
        <div class="modal-footer">
          ${interactive
            ? `<button id="btn-stk-cancel" class="btn light" data-pick-key="cancel">閉じる</button>`
            : `<span class="btn light watch-only">⏳ ${escapeHtml(payload.actorName || '相手')} が株を選択中…</span>`}
        </div>
      `);
      if (interactive) {
        m.querySelectorAll('.stock-btn').forEach((btn) => {
          btn.onclick = () => { A.coin(); submit(Number(btn.dataset.num), btn); };
        });
        m.querySelector('#btn-stk-cancel').onclick = (e) => { A.cancel(); submit(null, e.currentTarget); };
      }
      return;
    }

    if (payload.kind === 'policy_swap') {
      const m = showModal(`
        ${spectatorBar}
        <div class="modal-head">
          <span class="modal-badge partner">🔀 国家施策トレード！</span>
          <h3>施策を交換する相手を選ぼう！</h3>
          <p>選んだ相手と現在の国家施策（ランク込み）を入れ替えます！</p>
        </div>
        <div class="choice-grid">
          ${payload.targets.map((t, i) => `
            <div class="game-card-opt ${watchCls}" data-pick-key="swap_${t.idx}" data-idx="${t.idx}" style="border-color:${t.color || '#db2777'}">
              <canvas class="swap-ball-canvas" data-cid="${t.countryId}" width="68" height="68" style="margin:0 auto 4px;display:block;"></canvas>
              <span class="card-pill" style="background:${t.color || '#db2777'}">${t.idx + 1}P ${t.isCpu ? '🤖' : '👤'}</span>
              <h4>${escapeHtml(t.name)}</h4>
              <span class="card-price">${t.polIcon} ${escapeHtml(t.polTitle)} (R${t.polRank})</span>
              <p>給料 <strong>${D.formatMoney(t.salary)}</strong> ／ ラッキー#${t.luckyNum}</p>
            </div>
          `).join('')}
        </div>
      `);
      m.querySelectorAll('.swap-ball-canvas').forEach((cv) => {
        PB.renderBallToCanvas(cv, cv.dataset.cid || 'poland', 'happy', 0);
      });
      if (interactive) {
        m.querySelectorAll('.game-card-opt').forEach((el) => {
          el.onclick = () => { A.partner(); submit(Number(el.dataset.idx), el); };
        });
      }
      return;
    }

    if (payload.kind === 'award_ceremony') {
      const award = payload.award;
      const isLast = payload.index + 1 >= payload.total;
      const winners = award.winners || [];
      A.payday();
      for (const w of winners) {
        if (typeof w.idx === 'number') {
          B.spawnConfetti(w.idx, 28);
          if (mode === 'host') N.broadcast({ type: 'confetti', pIdx: w.idx, count: 28 });
        }
      }

      const m = showModal(`
        ${spectatorBar}
        <div class="ceremony-stage">
          <span class="modal-badge goal">🏆 特別賞発表 (${payload.index + 1} / ${payload.total})</span>
          <h3 class="ceremony-title">${escapeHtml(award.title)}</h3>
          <p style="margin:0;color:#475569;font-size:13.5px;font-weight:700;text-align:center;">${escapeHtml(award.reason || '')}</p>
          <div class="ceremony-winners">
            ${winners.map((w) => `
              <div class="ceremony-winner-card">
                <canvas class="ceremony-ball" data-cid="${w.countryId || 'poland'}" width="110" height="110"></canvas>
                <div class="ceremony-winner-name">${escapeHtml(w.name)}</div>
                <div class="ceremony-winner-detail">${escapeHtml(award.detail || '')}</div>
              </div>
            `).join('')}
          </div>
          <div class="ceremony-prize">💰 賞金 +${D.formatMoney(award.prize || 0)} を総資産に加算！</div>
        </div>
        <div class="modal-footer">
          ${interactive
            ? `<button id="btn-ceremony-next" class="btn lg gold">${isLast ? '👑 総合ランキング発表へ！ ▶' : 'つぎの特別賞へ ▶'}</button>`
            : `<span class="btn light watch-only">⏳ つぎの発表待ち…</span>`}
        </div>
      `);
      m.querySelectorAll('.ceremony-ball').forEach((cv) => {
        PB.renderBallToCanvas(cv, cv.dataset.cid || 'poland', 'happy', 0);
      });
      if (interactive) {
        const nextBtn = m.querySelector('#btn-ceremony-next');
        const finish = () => { A.click(); submit('next'); };
        const onKey = (e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            finish();
          }
        };
        window.addEventListener('keydown', onKey);
        currentModalCleanup = () => window.removeEventListener('keydown', onKey);
        nextBtn.onclick = finish;
      }
      return;
    }

    if (payload.kind === 'event') {
      const ev = payload.ev;
      if (ev.sfx === 'crash') A.crash();
      else if (ev.tone === 'good' || ev.tone === 'treasure' || ev.tone === 'goal') A.good();
      else if (ev.tone === 'bad') A.bad();
      else if (ev.tone === 'partner') A.partner();

      const actorTag = ev.playerName
        ? (ev.isCpu ? `🤖 ${escapeHtml(ev.playerName)} の行動結果` : `👤 ${escapeHtml(ev.playerName)}`)
        : '';
      const spinTag = ev.spinNum ? `（出目：${ev.spinNum}）` : '';
      const notes = (ev.turnNotes || []).filter(Boolean);

      const m = showModal(`
        ${spectatorBar}
        <div class="modal-head">
          ${actorTag ? `<div style="font-size:12.5px;font-weight:900;color:#475569;margin-bottom:4px;">${actorTag}${spinTag}</div>` : ''}
          <span class="modal-badge ${ev.tone || ''}">${escapeHtml(ev.badge || 'イベント')}</span>
          <h3>${escapeHtml(ev.title)}</h3>
        </div>
        <div class="event-hero">
          <canvas id="event-ball-canvas" width="110" height="110"></canvas>
          ${ev.delta ? `<div class="event-delta ${ev.delta >= 0 ? 'pos' : 'neg'}">${ev.delta >= 0 ? '+' : ''}${D.formatMoney(ev.delta)}</div>` : ''}
          <p style="text-align:center;margin:4px 0 0;white-space:pre-line;font-size:14px;color:#334155;line-height:1.5;">${escapeHtml(ev.text || '')}</p>
          ${notes.length ? `
            <div class="turn-notes-box">
              <strong>📌 このターンのできごと</strong>
              ${notes.map((n) => `<div>・${escapeHtml(n)}</div>`).join('')}
            </div>
          ` : ''}
        </div>
        <div class="modal-footer">
          ${ev.focusBaseId ? `<button id="btn-ev-map" class="btn light">📍 マップで見る</button>` : ''}
          ${interactive
            ? `<button id="btn-ev-ok" class="btn lg blue">つぎへ ▶</button>`
            : `<span class="btn light watch-only">⏳ ${escapeHtml(payload.actorName || '相手')} の確認待ち…</span>`}
        </div>
      `);
      PB.renderBallToCanvas(m.querySelector('#event-ball-canvas'), ev.countryId || 'poland', ev.mood || 'normal', 0);

      const mapBtn = m.querySelector('#btn-ev-map');
      if (mapBtn) mapBtn.onclick = () => { B.focusBase(ev.focusBaseId); updateCamButtons('manual'); };

      if (interactive) {
        const finish = () => { A.click(); submit('ok'); };
        const onKey = (e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            finish();
          }
        };
        window.addEventListener('keydown', onKey);
        currentModalCleanup = () => window.removeEventListener('keydown', onKey);
        m.querySelector('#btn-ev-ok').onclick = finish;
      }
    }
  }

  function runHostPrompt(kind, bodyPayload, opts = {}) {
    const promptId = nextPromptId++;
    const activePid = opts.activePid ?? 0;
    const allowAnyHuman = Boolean(opts.allowAnyHuman);
    const fullPayload = { ...bodyPayload, kind, promptId, activePid, allowAnyHuman };

    return new Promise((resolve) => {
      let settled = false;
      const done = async (rawValue) => {
        if (settled) return;
        settled = true;
        activePrompt = null;
        const decoded = opts.decodeValue ? opts.decodeValue(rawValue) : rawValue;
        const pickedKey = opts.pickKeyFn ? opts.pickKeyFn(rawValue) : null;
        if (pickedKey) {
          highlightModalPick(promptId, pickedKey);
          if (mode === 'host') N.broadcast({ type: 'ui_modal_picked', promptId, pickedKey });
          await delay(opts.holdMs ?? 480);
        }
        if (mode === 'host') N.broadcast({ type: 'ui_modal_close', promptId });
        closeSharedModal(promptId);
        resolve(decoded);
      };

      activePrompt = {
        id: promptId,
        activePid,
        allowAnyHuman,
        fallbackValue: opts.fallbackValue,
        resolve: done
      };
      if (mode === 'host') N.broadcast({ type: 'ui_modal', payload: fullPayload });
      renderSharedModal(fullPayload);
    });
  }

  function openSharedBranchModal(player, options, title, subtitle) {
    return runHostPrompt('branch', { options, title, subtitle, actorName: player.name }, {
      activePid: getOwnerPid(player),
      fallbackValue: 0,
      decodeValue: (idx) => options[Number(idx)] || options[0],
      pickKeyFn: (idx) => `opt_${Number(idx)}`
    });
  }

  function openSharedPolicyModal(player, cards, title) {
    return runHostPrompt('policy', { cards, title, actorName: player.name }, {
      activePid: getOwnerPid(player),
      fallbackValue: 0,
      decodeValue: (idx) => cards[Number(idx)] || cards[0],
      pickKeyFn: (idx) => `opt_${Number(idx)}`
    });
  }

  function openSharedPartnerModal(player, cards) {
    return runHostPrompt('partner', { cards, actorName: player.name }, {
      activePid: getOwnerPid(player),
      fallbackValue: 0,
      decodeValue: (idx) => cards[Number(idx)] || cards[0],
      pickKeyFn: (idx) => `opt_${Number(idx)}`
    });
  }

  function openSharedHouseModal(player, cards, discount) {
    return runHostPrompt('house', { cards, discount, cash: player.cash, actorName: player.name }, {
      activePid: getOwnerPid(player),
      fallbackValue: 'skip',
      decodeValue: (val) => (val === 'skip' || val === null ? null : (cards[Number(val)] || null)),
      pickKeyFn: (val) => (val === 'skip' || val === null ? 'skip' : `opt_${Number(val)}`)
    });
  }

  function openSharedPolicyChangeModal(player, canUpgrade, cards) {
    const cur = player.policyId ? D.getPolicyRankData(player.policyId, player.policyRank) : null;
    return runHostPrompt('policy_change', {
      curTitle: cur?.title || '',
      curIcon: cur?.icon || '',
      policyRank: player.policyRank,
      canUpgrade,
      cards,
      actorName: player.name
    }, {
      activePid: getOwnerPid(player),
      fallbackValue: { mode: 'skip' },
      decodeValue: (val) => {
        if (!val || val.mode === 'skip') return { mode: 'skip' };
        if (val.mode === 'upgrade') return { mode: 'upgrade' };
        if (val.mode === 'switch') return { mode: 'switch', policy: cards[Number(val.idx)] || cards[0] };
        return { mode: 'skip' };
      },
      pickKeyFn: (val) => {
        if (!val || val.mode === 'skip') return 'skip';
        if (val.mode === 'upgrade') return 'upgrade';
        if (val.mode === 'switch') return `opt_${Number(val.idx)}`;
        return null;
      }
    });
  }

  function openSharedPolicySwapModal(player, others) {
    const targets = others.map((o) => {
      const pol = o.policyId ? D.getPolicyRankData(o.policyId, o.policyRank || 1) : null;
      return {
        idx: o.idx,
        name: o.name,
        countryId: o.countryId,
        isCpu: o.isCpu,
        polTitle: pol?.title || '未決定',
        polIcon: pol?.icon || '📜',
        polRank: o.policyRank || 1,
        salary: E.getCurrentSalary(o),
        luckyNum: pol?.luckyNum || '-',
        color: pol?.color || '#db2777'
      };
    });
    return runHostPrompt('policy_swap', { targets, actorName: player.name }, {
      activePid: getOwnerPid(player),
      fallbackValue: targets[0]?.idx ?? 0,
      decodeValue: (idx) => Number(idx),
      pickKeyFn: (idx) => `swap_${Number(idx)}`
    });
  }

  function openSharedAwardCeremonyModal(award, index, total, marketRoll, tier) {
    return runHostPrompt('award_ceremony', {
      award,
      index,
      total,
      marketRoll,
      tier,
      actorName: 'ホスト'
    }, {
      activePid: 0,
      allowAnyHuman: true,
      fallbackValue: 'next',
      holdMs: 180
    });
  }

  async function runAwardCeremony(ceremonyData) {
    const list = ceremonyData?.specialAwards || [];
    for (let i = 0; i < list.length; i++) {
      await openSharedAwardCeremonyModal(list[i], i, list.length, ceremonyData.marketRoll, ceremonyData.tier);
    }
  }

  function openSharedStockShopModal(player) {
    return runHostPrompt('stock_shop', {
      cash: player.cash,
      ownedStocks: (player.stocks || []).slice(),
      actorName: player.name
    }, {
      activePid: getOwnerPid(player),
      fallbackValue: null,
      decodeValue: (val) => (val ? Number(val) : null),
      pickKeyFn: (val) => (val ? `stk_${Number(val)}` : 'cancel'),
      holdMs: 360
    });
  }

  function openSharedEventModal(player, ev) {
    // Allow user to toggle CPU pause OFF if they ever want fast-forward; default is ON (always wait for button!)
    if (ev.isCpu && !cpuPauseEnabled) return Promise.resolve();

    return runHostPrompt('event', { ev, actorName: ev.playerName || player?.name || '' }, {
      activePid: ev.isCpu ? -1 : getOwnerPid(player),
      allowAnyHuman: Boolean(ev.isCpu),
      fallbackValue: 'ok',
      decodeValue: () => undefined,
      holdMs: 0
    });
  }

  function showEstatesModal() {
    if (!gameState) return;
    const owners = gameState.baseOwners || {};
    const m = showModal(`
      <div class="modal-head">
        <span class="modal-badge">🏡 全12拠点・不動産オーナー一覧</span>
        <h3>誰がどの拠点を持っているかチェック！</h3>
        <p>「📍 マップへ移動」を押すと、その拠点の場所へカメラが自動で移動します。</p>
      </div>
      <div class="estate-grid">
        ${D.BASES.map((b) => {
          const oIdx = owners[b.id];
          const owner = oIdx !== undefined ? gameState.players[oIdx] : null;
          const col = owner ? D.CAR_COLORS[owner.colorIdx % D.CAR_COLORS.length] : null;
          return `
            <div class="estate-card ${owner ? 'owned' : ''}" style="${owner ? `border-color:${col.body}` : ''}">
              <div class="estate-top">
                <strong>${b.icon} ${b.name}</strong>
                <span class="estate-owner-pill ${owner ? '' : 'free'}" style="${owner ? `background:${col.body}` : ''}">
                  ${owner ? `🚩 ${owner.idx + 1}P ${escapeHtml(owner.name)}` : '売出中'}
                </span>
              </div>
              <div style="color:#475569;">${b.area} ／ 購入 ${D.formatMoney(b.cost)} ／ 売却 ${D.formatMoney(b.sellLow)}〜${D.formatMoney(b.sellHigh)}</div>
              <button class="btn xs light btn-jump-base" data-bid="${b.id}" style="margin-top:2px;">📍 マップへ移動</button>
            </div>
          `;
        }).join('')}
      </div>
      <div class="modal-footer">
        <button id="btn-estates-close" class="btn blue">とじる</button>
      </div>
    `);
    m.querySelectorAll('.btn-jump-base').forEach((btn) => {
      btn.onclick = () => {
        cancelIntroCam();
        A.cursor();
        closeModal();
        B.focusBase(btn.dataset.bid);
        updateCamButtons('manual');
      };
    });
    m.querySelector('#btn-estates-close').onclick = () => { A.cancel(); closeModal(); };
  }

  function showPlayerDetail(p) {
    const pol = p.policyId ? D.getPolicyRankData(p.policyId, p.policyRank) : null;
    const ownedBases = (p.baseIds || []).map((id) => D.getBaseById(id)).filter(Boolean);
    const goalLabel = p.finished
      ? (p.goalType === 'pioneer' ? ' ／ 🏕️ 開拓地ゴール' : ' ／ 👑 億万長者の丘ゴール')
      : '';
    const interestLine = p.notes > 0
      ? `・給料日ごとに利息 ${D.formatMoney(p.notes * D.NOTE_INTEREST)}`
      : '';
    const m = showModal(`
      <div class="modal-head">
        <span class="modal-badge">${p.idx + 1}P 資産・カード明細</span>
        <h3>${escapeHtml(p.name)}（${D.getCountryById(p.countryId).name}）</h3>
        <p>現金：<strong>${D.formatMoney(p.cash)}</strong> ／ 約束手形：${p.notes}枚（返済額 ${D.formatMoney(p.notes * D.NOTE_REPAY)}・1枚$25,000で自動返済${interestLine}）${goalLabel}</p>
      </div>
      <div class="detail-grid">
        <div class="detail-box">
          <h4>📜 国家施策</h4>
          ${pol ? `${pol.icon} <strong>${pol.title}</strong> (ランク${p.policyRank})<br />給料：${D.formatMoney(pol.salary)} ／ ラッキーナンバー：#${pol.luckyNum}<br />${pol.desc}` : 'まだ決まっていません'}
        </div>
        <div class="detail-box">
          <h4>🤝 相棒 ＆ 🙋 仲間（${p.allies.length}人）</h4>
          相棒：${p.partner ? `<strong>${p.partner.name}</strong>（${p.partner.passiveText}）` : 'なし'}<br />
          仲間：${p.allies.length ? p.allies.map((a) => a.name).join('・') : 'なし'}
        </div>
        <div class="detail-box">
          <h4>🏡 保有拠点（${ownedBases.length}軒） ／ 📈 株券（${p.stocks.length}株） ／ 💎 お宝（${p.treasures.length}）</h4>
          拠点：${ownedBases.length ? ownedBases.map((b) => `${b.icon}${b.name}[${b.area}]`).join(' / ') : 'なし'}<br />
          株券：${p.stocks.length ? formatStockSummary(p.stocks, true) : 'なし'}<br />
          お宝：${p.treasures.length ? p.treasures.map((t) => `${t.icon}${t.name}(${D.formatMoney(t.value)})`).join(' / ') : 'なし'}
        </div>
      </div>
      <div class="modal-footer">
        <button id="btn-detail-close" class="btn blue">とじる</button>
      </div>
    `);
    m.querySelector('#btn-detail-close').onclick = () => { A.cancel(); closeModal(); };
  }

  function showRulesModal() {
    const m = showModal(`
      <div class="modal-head">
        <span class="modal-badge">📖 あそびかた（デラックス6エリア版）</span>
        <h3>ポーランドボール 王道の人生ゲーム</h3>
      </div>
      <div class="detail-grid">
        <div class="detail-box"><h4>🗺️ 全6エリア接続ボード ＆ 3回の3ルート分岐</h4>約295マス（1人あたり約160マス走行！）の長旅！序盤・中盤・終盤の3箇所でそれぞれ3ルートから進路を選べます。</div>
        <div class="detail-box"><h4>📜 国家施策・💡路線変更・🔀施策交換</h4>「空飛ぶ車販売国家」など11系統×3ランク。途中の<strong>「💡路線変更」</strong>でブームにより別の施策に変わったり、<strong>「🔀施策交換」</strong>で他プレイヤーと施策（ランク込み）を入れ替えられます！</div>
        <div class="detail-box"><h4>📈 株の買い増しOK ＆ 📉 株価急落リスク</h4>1株$50,000で購入でき、<strong>同じ株を2株・3株と何株でも買い増し可能</strong>（配当も株数倍！）。ただしマップ上の<strong>「📉 株価急落」マス</strong>に誰かが止まると、保有株数に応じた赤字（1株-$15,000〜-$25,000）が全株主に発生します！</div>
        <div class="detail-box"><h4>🏡 全12拠点・マップ上に旗が建つ！</h4>購入した拠点は早い者勝ちでマップ上の建物に自分の旗とポーランドボールが建ちます。「🏡 拠点一覧」からいつでも確認＆ジャンプ可能！</div>
        <div class="detail-box"><h4>⚖️ 約束手形（自動返済 ＆ 給料日利息10%）</h4>手形は1枚<strong>$20,000</strong>借入 → 返済は常に<strong>$25,000</strong>（所持金が$25,000以上になると<strong>自動返済</strong>！）。返せていない手形があると、<strong>給料日ごとに手形1枚につき -$2,500（1割）の利息</strong>が差し引かれます。ゴール手前の<strong>「決算日」</strong>で手形が残っていると<strong>「開拓地ルート」</strong>を進んでそのままゴールし、未返済手形は最終精算時に1枚$25,000で精算されます。</div>
        <div class="detail-box"><h4>🏆 特別賞の賞金 ＆ 1つずつ表彰式！</h4>ゴール後は「不動産王(+$150K)」「ベストパートナー＆仲間賞(+$120K)」「お宝コレクター賞(+$120K)」「波乱万丈賞(+$100K)」「開拓地サバイバー賞(+$80K)」を<strong>1つずつ表彰して賞金加算</strong>！そのあと最後に<strong>👑 大富豪キング＆総合ランキング</strong>を発表します！</div>
        <div class="detail-box"><h4>⏸ CPU確認モード</h4>CPUが止まった出来事は自動で消えず、「つぎへ ▶」を押すまで表示されます。急ぎたい時は上部の「⏸ CPU確認」で切替可能！</div>
      </div>
      <div class="modal-footer"><button id="btn-rules-ok" class="btn blue">わかった！</button></div>
    `);
    m.querySelector('#btn-rules-ok').onclick = () => { A.click(); closeModal(); };
  }

  // ==================== SETTLEMENT PODIUM ====================
  function showSettlement(settlement) {
    showScreen('screen-settlement');
    A.playBgm('victory');
    const tierLabel = settlement.tier === 'high' ? '高騰！（最高値売却）' : (settlement.tier === 'mid' ? '好調（通常売却）' : 'やや低迷（底値売却）');
    $('market-result-text').textContent = `🏠 不動産相場ルーレット：${settlement.marketRoll} → ${tierLabel}`;

    const podium = $('podium-row');
    podium.innerHTML = '';
    settlement.rows.forEach((r) => {
      const card = document.createElement('div');
      card.className = 'podium-card' + (r.rank === 1 ? ' rank1' : '');
      const medal = r.rank === 1 ? '👑 1位 大富豪キング' : (r.rank === 2 ? '🥈 2位' : (r.rank === 3 ? '🥉 3位' : `${r.rank}位`));
      const goalTag = r.goalType === 'pioneer' ? '🏕️ 開拓地' : '👑 億万長者の丘';
      const awardPill = (r.awardBonus || 0) > 0
        ? `<div class="podium-award-pill">🏆 特別賞 +${D.formatMoney(r.awardBonus)}</div>`
        : '';
      card.innerHTML = `
        <div class="podium-rank">${medal}</div>
        <canvas width="96" height="96"></canvas>
        <strong>${escapeHtml(r.name)}</strong>
        <div style="font-size:11px;font-weight:800;color:${r.goalType === 'pioneer' ? '#92400e' : '#a16207'};">${goalTag}</div>
        ${awardPill}
        <div class="podium-total">${D.formatMoney(r.totalAssets)}</div>
      `;
      PB.renderBallToCanvas(card.querySelector('canvas'), r.countryId, r.rank === 1 ? 'happy' : 'normal', 0);
      podium.appendChild(card);
    });

    $('awards-row').innerHTML = settlement.awards.map((a) => {
      const cls = a.isGrand ? 'award-chip grand' : 'award-chip';
      const prizeTxt = a.prize > 0 ? ` ＋${D.formatMoney(a.prize)}` : '';
      return `<div class="${cls}">${a.title}：<strong>${escapeHtml(a.winner)}</strong>（${a.detail}${prizeTxt}）</div>`;
    }).join('');

    $('settlement-table').innerHTML = `
      <thead>
        <tr>
          <th>プレイヤー</th><th>現金</th><th>相棒</th><th>仲間</th><th>拠点売却</th><th>株換金</th><th>お宝</th><th>手形返済</th><th>🏆 特別賞</th><th>総資産</th>
        </tr>
      </thead>
      <tbody>
        ${settlement.rows.map((r) => `
          <tr>
            <td><strong>${r.rank}位 ${escapeHtml(r.name)}</strong> <span style="font-size:11px;color:${r.goalType === 'pioneer' ? '#92400e' : '#a16207'};">${r.goalType === 'pioneer' ? '🏕️開拓地' : '👑丘'}</span></td>
            <td>${D.formatMoney(r.cash)}</td>
            <td>${D.formatMoney(r.partnerBonus)}</td>
            <td>${D.formatMoney(r.allyBonus)}</td>
            <td>${D.formatMoney(r.baseSale)}</td>
            <td>${D.formatMoney(r.stockSale)}</td>
            <td>${D.formatMoney(r.treasureSale)}</td>
            <td style="color:${r.noteRepay < 0 ? '#be123c' : '#64748b'}">${D.formatMoney(r.noteRepay)}</td>
            <td class="award-col">${(r.awardBonus || 0) > 0 ? '+' + D.formatMoney(r.awardBonus) : '$0'}</td>
            <td class="total-col">${D.formatMoney(r.totalAssets)}</td>
          </tr>
        `).join('')}
      </tbody>
    `;
  }

  function escapeHtml(s) {
    return String(s || '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  }

  // ==================== BOOT ====================
  function updateCamButtons(activeMode) {
    const f = $('btn-cam-follow');
    const o = $('btn-cam-overview');
    if (!f || !o) return;
    f.classList.toggle('gold', activeMode === 'follow');
    f.classList.toggle('light', activeMode !== 'follow');
    o.classList.toggle('gold', activeMode === 'overview');
    o.classList.toggle('light', activeMode !== 'overview');
  }

  function cancelIntroCam() {
    if (introCamTimer) { clearTimeout(introCamTimer); introCamTimer = null; }
  }

  function bindBoardControls() {
    $('btn-cam-follow').onclick = () => { cancelIntroCam(); A.cursor(); if (gameState) { B.focusPlayer(gameState.turnIdx, false); updateCamButtons('follow'); } };
    $('btn-cam-overview').onclick = () => { cancelIntroCam(); A.cursor(); B.fitOverview(false); updateCamButtons('overview'); };
    $('btn-open-estates').onclick = () => { A.click(); showEstatesModal(); };
    $('btn-cpu-pause').onclick = () => {
      cpuPauseEnabled = !cpuPauseEnabled;
      const b = $('btn-cpu-pause');
      b.textContent = cpuPauseEnabled ? '⏸ CPU確認: ON' : '⏩ CPU確認: OFF';
      b.classList.toggle('green', cpuPauseEnabled);
      b.classList.toggle('light', !cpuPauseEnabled);
      A.cursor();
    };
    $('btn-zoom-in').onclick = () => { cancelIntroCam(); A.cursor(); B.zoomBy(1.22); updateCamButtons('manual'); };
    $('btn-zoom-out').onclick = () => { cancelIntroCam(); A.cursor(); B.zoomBy(0.82); updateCamButtons('manual'); };
    $('btn-toggle-log').onclick = () => { A.cursor(); $('log-drawer').classList.toggle('hidden'); };
    $('btn-close-log').onclick = () => { A.cancel(); $('log-drawer').classList.add('hidden'); };
    $('btn-open-rules').onclick = () => { A.click(); showRulesModal(); };
    $('btn-mute').onclick = () => {
      const m = A.toggleMute();
      $('btn-mute').textContent = m ? '🔇' : '🔊';
    };
    $('btn-play-again').onclick = () => {
      A.click();
      gameState = null;
      runningTurn = false;
      lastLogSig = '';
      lastTraySig = '';
      document.querySelector('.box-hero')?.classList.remove('compact');
      showScreen('screen-lobby');
      drawHeroPreview();
      A.playBgm('lobby');
    };

    // Attach physical flick-to-spin drag on close-up roulette wheel!
    R.attachFlickControl($('roulette-canvas'), () => {
      if (typeof pendingSpinTrigger === 'function') pendingSpinTrigger();
    });
  }

  function init() {
    bindLobbyEvents();
    bindBoardControls();
    drawHeroPreview();

    // Auto-fill room code from ?room=XXXX invite link
    const params = new URLSearchParams(location.search);
    const invite = params.get('room');
    if (invite) $('input-room-code').value = invite;

    // Gentle lobby BGM on first gesture
    window.addEventListener('pointerdown', () => {
      if ($('screen-lobby').classList.contains('active')) A.playBgm('lobby');
    }, { once: true });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();

  return { getState: () => gameState };
})();
