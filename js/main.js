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

  // ==================== HELPERS ====================
  function showScreen(id) {
    document.querySelectorAll('.screen').forEach((s) => s.classList.remove('active'));
    $(id)?.classList.add('active');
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
          <strong>${escapeHtml(s.name)} ${s.isCpu ? '🤖' : (s.isRemote ? '📱' : '👤')}</strong>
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
    $('picker-target-label').textContent = target ? `${selectedSlotIdx + 1}P選択中` : '';

    // Country grid
    const grid = $('country-grid');
    grid.innerHTML = '';
    D.PLAYABLE_COUNTRIES.forEach((c) => {
      const card = document.createElement('div');
      card.className = 'country-card' + (target?.countryId === c.id ? ' active' : '');
      const cv = document.createElement('canvas');
      cv.width = 76; cv.height = 76;
      const lbl = document.createElement('span');
      lbl.textContent = c.name;
      card.appendChild(cv);
      card.appendChild(lbl);
      PB.renderBallToCanvas(cv, c.id, 'normal', 0);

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
      lobbySlots = lobbySlots.filter((s) => s.remotePid !== pid);
      N.broadcast({ type: 'lobby_state', slots: lobbySlots });
      renderLobby();
    });
    N.on('message', (msg, fromPid) => {
      if (mode === 'host') {
        if (msg.type === 'lobby_pick') {
          const slot = lobbySlots.find((s) => s.remotePid === fromPid);
          if (slot) {
            if (msg.countryId) slot.countryId = msg.countryId;
            if (typeof msg.colorIdx === 'number') slot.colorIdx = msg.colorIdx;
            N.broadcast({ type: 'lobby_state', slots: lobbySlots });
            renderLobby();
          }
        }
        return;
      }
      // Guest messages
      if (msg.type === 'lobby_state') {
        lobbySlots = msg.slots || [];
        const myIdx = lobbySlots.findIndex((s) => s.remotePid === N.getMyPid());
        if (myIdx >= 0) selectedSlotIdx = myIdx;
        renderLobby();
      } else if (msg.type === 'game_start') {
        gameState = msg.state;
        enterBoardView();
      } else if (msg.type === 'state_sync') {
        gameState = msg.state;
        B.syncState(gameState);
        renderHUD();
        renderPlayerTrays();
        renderLog();
        if (gameState.phase === 'settlement' && gameState.settlement) {
          showSettlement(gameState.settlement);
        }
      } else if (msg.type === 'step') {
        B.animateCarHop(msg.pIdx, msg.from, msg.to, 260);
      } else if (msg.type === 'popup') {
        B.spawnPopup(msg.pIdx, msg.text, msg.color, msg.mood);
      } else if (msg.type === 'confetti') {
        B.spawnConfetti(msg.pIdx, msg.count);
      } else if (msg.type === 'spin') {
        openRouletteOverlay(msg.title, msg.params, false);
      }
    });
  }

  // ==================== BOARD & GAMEPLAY ====================
  function startGame() {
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
    const list = $('board-log');
    list.innerHTML = gameState.log.map((item) =>
      `<div class="log-item ${item.tone || 'info'}"><small>R${item.round}</small> ${escapeHtml(item.text)}</div>`
    ).join('');
  }

  function renderPlayerTrays() {
    if (!gameState) return;
    const box = $('player-trays');
    box.innerHTML = '';
    gameState.players.forEach((p, idx) => {
      const col = D.CAR_COLORS[p.colorIdx % D.CAR_COLORS.length];
      const pol = p.policyId ? D.getPolicyRankData(p.policyId, p.policyRank) : null;
      const card = document.createElement('div');
      card.className = 'tray-card' + (gameState.turnIdx === idx && gameState.phase === 'playing' ? ' active' : '');
      card.innerHTML = `
        <canvas class="tray-avatar" width="60" height="60"></canvas>
        <div class="tray-body">
          <div class="tray-top">
            <span class="tray-name" style="color:${col.dark}">● ${idx + 1}P ${escapeHtml(p.name)}</span>
            <span class="tray-cash">${D.formatMoney(p.cash)}</span>
          </div>
          <div class="tray-policy">${pol ? `${pol.icon} ${pol.title} (R${p.policyRank}/#${pol.luckyNum})` : '📜 国家施策：未決定'}</div>
          <div class="tray-chips">
            ${p.finished ? `<span class="mini-chip goal">👑 ${p.finishOrder}着</span>` : ''}
            ${p.partner ? `<span class="mini-chip partner">🤝 ${p.partner.name}</span>` : ''}
            <span class="mini-chip">🙋 ${p.allies.length}</span>
            ${p.baseId ? `<span class="mini-chip">🏡</span>` : ''}
            ${p.stocks.length ? `<span class="mini-chip">📈 ${p.stocks.length}</span>` : ''}
            ${p.treasures.length ? `<span class="mini-chip">💎 ${p.treasures.length}</span>` : ''}
            ${p.notes > 0 ? `<span class="mini-chip note">📝 手形${p.notes}</span>` : ''}
          </div>
        </div>
      `;
      PB.renderBallToCanvas(card.querySelector('canvas'), p.countryId, p.finished ? 'happy' : 'normal', 0);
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

  function openRouletteOverlay(title, spinParams, waitForUserClick = false) {
    return new Promise((resolve) => {
      const ov = $('roulette-overlay');
      const btn = $('btn-spin-wheel');
      const badge = $('roulette-result-badge');
      $('roulette-title').textContent = title;
      badge.classList.add('hidden');
      ov.classList.remove('hidden');
      ensureRouletteLoop();

      const startActualSpin = () => {
        pendingSpinTrigger = null;
        btn.disabled = true;
        btn.textContent = '🌀 回転中...';
        $('roulette-hint').textContent = '赤いゴム爪がカタカタ…どこで止まる！？';
        if (mode === 'host') {
          N.broadcast({ type: 'spin', title, params: spinParams });
        }
        R.startSpin(spinParams, (result) => {
          badge.textContent = String(result);
          badge.classList.remove('hidden');
          btn.textContent = `結果：${result}！`;
          setTimeout(() => {
            ov.classList.add('hidden');
            resolve(result);
          }, waitForUserClick ? 950 : 680);
        });
      };

      if (waitForUserClick) {
        btn.disabled = false;
        btn.textContent = '🌀 ルーレットを回す！';
        $('roulette-hint').textContent = '円盤を指／マウスで弾くか、ボタンを押して回そう！';
        pendingSpinTrigger = startActualSpin;
        btn.onclick = startActualSpin;
      } else {
        $('roulette-hint').textContent = '回転中…！';
        btn.disabled = true;
        btn.textContent = '🌀 回転中...';
        setTimeout(startActualSpin, 220);
      }
    });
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

      // Update Turn Dock
      $('turn-dock-label').textContent = cur.finished
        ? `👑 ${cur.idx + 1}P ${cur.name}（ゴール済み）`
        : `${cur.idx + 1}P ${cur.name} ${cur.isCpu ? '（CPU思考中…）' : 'のターン！'}`;
      $('turn-dock-buttons').innerHTML = '';

      if (!cur.isCpu && !cur.finished) {
        await waitHumanReadyToSpin(cur);
      } else {
        await delay(cur.finished ? 450 : 600);
      }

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

    // Final Settlement!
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
      const renderDockBtns = () => {
        const box = $('turn-dock-buttons');
        box.innerHTML = '';
        const spinBtn = document.createElement('button');
        spinBtn.className = 'btn lg red';
        spinBtn.textContent = player.tileId === 'start' && !player.pendingNext ? '🚦 進路を選んでスタート！' : '🎡 ルーレットを回す！';
        spinBtn.onclick = () => {
          A.click();
          box.innerHTML = '';
          resolve();
        };
        box.appendChild(spinBtn);

        if (player.cash >= 50000 && player.stocks.length < 6) {
          const stkBtn = document.createElement('button');
          stkBtn.className = 'btn sm green';
          stkBtn.textContent = '📈 株を買う ($50K)';
          stkBtn.onclick = async () => {
            A.click();
            const num = await openStockShopModal(player);
            if (num) {
              E.buyStock(gameState, player.idx, num, buildEngineHooks(player));
              A.coin();
              renderPlayerTrays();
              renderLog();
              broadcastState();
            }
            renderDockBtns();
          };
          box.appendChild(stkBtn);
        }

        if (player.notes > 0 && player.cash >= D.NOTE_REPAY) {
          const noteBtn = document.createElement('button');
          noteBtn.className = 'btn sm gold';
          noteBtn.textContent = `💳 手形返済 (${player.notes}枚)`;
          noteBtn.onclick = () => {
            A.coin();
            E.repayNote(gameState, player.idx, buildEngineHooks(player));
            renderPlayerTrays();
            renderLog();
            broadcastState();
            renderDockBtns();
          };
          box.appendChild(noteBtn);
        }
      };
      renderDockBtns();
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
      onPaydayFx: (p, amt, exact) => {
        A.payday();
        B.spawnConfetti(p.idx, exact ? 26 : 12);
      },
      onSpin: async (p, spinParams) => {
        const title = spinParams.label || `${p.name} のルーレット！`;
        const isHumanWait = !p.isCpu && !spinParams.label;
        await openRouletteOverlay(title, spinParams, isHumanWait);
        B.focusPlayer(p.idx ?? 0, false);
        await delay(200);
      },
      onStep: async (pIdx, fromId, toId) => {
        A.carStep(pIdx);
        if (mode === 'host') N.broadcast({ type: 'step', pIdx, from: fromId, to: toId });
        await B.animateCarHop(pIdx, fromId, toId, activePlayer.isCpu ? 190 : 270);
      },
      askBranchChoice: (p, options, title, sub) => openBranchModal(p, options, title, sub),
      askPolicyChoice: (p, cards, title) => openPolicyModal(p, cards, title),
      askPartnerChoice: (p, cards) => openPartnerModal(p, cards),
      askHouseChoice: (p, cards, discount) => openHouseModal(p, cards, discount),
      askPolicyChange: (p, canUpgrade, cards) => openPolicyChangeModal(p, canUpgrade, cards),
      askStockShop: (p) => openStockShopModal(p),
      showEvent: (p, ev) => openEventModal(ev)
    };
  }

  // ==================== PRINTED GAME CARD MODALS ====================
  function showModal(html) {
    const ov = $('card-modal-overlay');
    const body = $('card-modal');
    body.innerHTML = html;
    ov.classList.remove('hidden');
    return body;
  }

  function closeModal() {
    $('card-modal-overlay').classList.add('hidden');
  }

  function openBranchModal(player, options, title, subtitle) {
    return new Promise((resolve) => {
      const m = showModal(`
        <div class="modal-head">
          <span class="modal-badge">3ルート分岐選択</span>
          <h3>${escapeHtml(title)}</h3>
          <p>${escapeHtml(subtitle || '')}</p>
        </div>
        <div class="choice-grid">
          ${options.map((o, i) => `
            <div class="game-card-opt" data-idx="${i}" style="border-color:${o.color}">
              <span class="card-ico">${o.icon}</span>
              <span class="card-pill" style="background:${o.color}">${o.badge}</span>
              <h4>${o.title}</h4>
              <span class="card-price ${o.costText.includes('-') ? 'cost' : ''}">${o.costText}</span>
              <p>${o.desc}</p>
            </div>
          `).join('')}
        </div>
      `);
      m.querySelectorAll('.game-card-opt').forEach((el) => {
        el.onclick = () => {
          A.click();
          closeModal();
          resolve(options[Number(el.dataset.idx)]);
        };
      });
    });
  }

  function openPolicyModal(player, cards, title) {
    return new Promise((resolve) => {
      const m = showModal(`
        <div class="modal-head">
          <span class="modal-badge">国家施策ドラフト</span>
          <h3>${escapeHtml(title)}</h3>
          <p>給料日の収入と他人のルーレット時のライセンス料が決まります！</p>
        </div>
        <div class="choice-grid">
          ${cards.map((c, i) => {
            const r1 = c.ranks[0];
            return `
              <div class="game-card-opt" data-idx="${i}" style="border-color:${c.color}">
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
      m.querySelectorAll('.game-card-opt').forEach((el) => {
        el.onclick = () => {
          A.good();
          closeModal();
          resolve(cards[Number(el.dataset.idx)]);
        };
      });
    });
  }

  function openPartnerModal(player, cards) {
    return new Promise((resolve) => {
      const m = showModal(`
        <div class="modal-head">
          <span class="modal-badge partner">🤝 相棒との出会い</span>
          <h3>助手席に乗る相棒を選ぼう！</h3>
          <p>みんなから結成お祝い金（1人あたり ${D.formatMoney(D.PARTNER_GIFT_PER_PLAYER)} / 1人時は ${D.formatMoney(D.PARTNER_GIFT_SOLO)}）＆ ゴール時 ${D.formatMoney(D.PARTNER_GOAL_BONUS)}！</p>
        </div>
        <div class="choice-grid">
          ${cards.map((c, i) => `
            <div class="game-card-opt" data-idx="${i}" style="border-color:#e11d48">
              <canvas class="card-ball" data-cid="${c.id}" width="96" height="96"></canvas>
              <span class="card-pill" style="background:#e11d48">${c.title}</span>
              <h4>${c.name}</h4>
              <span class="card-price">${c.passiveText}</span>
            </div>
          `).join('')}
        </div>
      `);
      m.querySelectorAll('.card-ball').forEach((cv) => PB.renderBallToCanvas(cv, cv.dataset.cid, 'happy', 0));
      m.querySelectorAll('.game-card-opt').forEach((el) => {
        el.onclick = () => {
          A.partner();
          closeModal();
          resolve(cards[Number(el.dataset.idx)]);
        };
      });
    });
  }

  function openHouseModal(player, cards, discount) {
    return new Promise((resolve) => {
      const m = showModal(`
        <div class="modal-head">
          <span class="modal-badge">🏡 マイホーム・拠点展示場</span>
          <h3>拠点カードを購入しますか？</h3>
          <p>現在の所持金：${D.formatMoney(player.cash)} ${discount > 0 ? `／ 相棒割引 -${D.formatMoney(discount)} 適用中！` : ''}<br />ゴール時の不動産相場ルーレットで高値売却が狙えます！</p>
        </div>
        <div class="choice-grid">
          ${cards.map((b, i) => {
            const price = Math.max(10000, b.cost - discount);
            return `
              <div class="game-card-opt" data-idx="${i}" style="border-color:#0ea5e9">
                <span class="card-ico">${b.icon}</span>
                <h4>${b.name}</h4>
                <span class="card-price cost">購入 ${D.formatMoney(price)}</span>
                <p>売却目安：${D.formatMoney(b.sellLow)} 〜 <strong>${D.formatMoney(b.sellHigh)}</strong><br />${b.desc}</p>
              </div>
            `;
          }).join('')}
        </div>
        <div class="modal-footer">
          <button id="btn-house-skip" class="btn light">今回は見送る</button>
        </div>
      `);
      m.querySelectorAll('.game-card-opt').forEach((el) => {
        el.onclick = () => {
          A.coin();
          closeModal();
          resolve(cards[Number(el.dataset.idx)]);
        };
      });
      m.querySelector('#btn-house-skip').onclick = () => {
        A.cancel();
        closeModal();
        resolve(null);
      };
    });
  }

  function openPolicyChangeModal(player, canUpgrade, cards) {
    return new Promise((resolve) => {
      const cur = player.policyId ? D.getPolicyRankData(player.policyId, player.policyRank) : null;
      const m = showModal(`
        <div class="modal-head">
          <span class="modal-badge">🔄 施策ランクアップ / 転換所</span>
          <h3>国家施策をどうしますか？</h3>
          <p>現在：${cur ? `${cur.icon} ${cur.title} (R${player.policyRank})` : '未設定'}</p>
        </div>
        <div class="modal-footer" style="margin-top:0;margin-bottom:14px;">
          ${canUpgrade ? '<button id="btn-pc-upgrade" class="btn lg gold">⬆️ 今の施策をランクアップ！</button>' : ''}
          <button id="btn-pc-keep" class="btn light">そのまま続ける</button>
        </div>
        <div class="choice-grid">
          ${cards.map((c, i) => `
            <div class="game-card-opt" data-idx="${i}" style="border-color:${c.color}">
              <span class="card-ico">${c.icon}</span>
              <span class="card-pill" style="background:${c.color}">転換先 #${c.luckyNum}</span>
              <h4>${c.ranks[0].title}</h4>
              <span class="card-price">給料 ${D.formatMoney(c.ranks[0].salary)}</span>
            </div>
          `).join('')}
        </div>
      `);
      const upBtn = m.querySelector('#btn-pc-upgrade');
      if (upBtn) upBtn.onclick = () => { A.good(); closeModal(); resolve({ mode: 'upgrade' }); };
      m.querySelector('#btn-pc-keep').onclick = () => { A.cancel(); closeModal(); resolve({ mode: 'skip' }); };
      m.querySelectorAll('.game-card-opt').forEach((el) => {
        el.onclick = () => { A.click(); closeModal(); resolve({ mode: 'switch', policy: cards[Number(el.dataset.idx)] }); };
      });
    });
  }

  function openStockShopModal(player) {
    return new Promise((resolve) => {
      const m = showModal(`
        <div class="modal-head">
          <span class="modal-badge good">📈 証券取引所（1株 $50,000）</span>
          <h3>どの番号の株を買いますか？</h3>
          <p>誰かがその数字を出すたびに <strong>+$20,000 配当！</strong> ゴール時は $60,000 で換金！<br />現在の所持金：${D.formatMoney(player.cash)}</p>
        </div>
        <div class="stock-grid">
          ${D.STOCKS.map((s) => `
            <button class="stock-btn" data-num="${s.num}" ${player.cash < s.cost ? 'disabled' : ''}>
              <span class="stock-num" style="background:${s.color}">${s.num}</span>
              <strong>${s.icon} ${s.name}</strong>
              <small>配当 $20K</small>
            </button>
          `).join('')}
        </div>
        <div class="modal-footer">
          <button id="btn-stk-cancel" class="btn light">閉じる</button>
        </div>
      `);
      m.querySelectorAll('.stock-btn').forEach((btn) => {
        btn.onclick = () => {
          A.coin();
          closeModal();
          resolve(Number(btn.dataset.num));
        };
      });
      m.querySelector('#btn-stk-cancel').onclick = () => { A.cancel(); closeModal(); resolve(null); };
    });
  }

  function openEventModal(ev) {
    return new Promise((resolve) => {
      if (ev.tone === 'good' || ev.tone === 'treasure' || ev.tone === 'goal') A.good();
      else if (ev.tone === 'bad') A.bad();
      else if (ev.tone === 'partner') A.partner();

      const m = showModal(`
        <div class="modal-head">
          <span class="modal-badge ${ev.tone || ''}">${escapeHtml(ev.badge || 'イベント')}</span>
          <h3>${escapeHtml(ev.title)}</h3>
        </div>
        <div class="event-hero">
          <canvas id="event-ball-canvas" width="110" height="110"></canvas>
          ${ev.delta ? `<div class="event-delta ${ev.delta >= 0 ? 'pos' : 'neg'}">${ev.delta >= 0 ? '+' : ''}${D.formatMoney(ev.delta)}</div>` : ''}
          <p style="text-align:center;margin:4px 0 0;white-space:pre-line;font-size:14px;color:#334155;line-height:1.5;">${escapeHtml(ev.text || '')}</p>
        </div>
        <div class="modal-footer">
          <button id="btn-ev-ok" class="btn lg blue">OK！</button>
        </div>
      `);
      PB.renderBallToCanvas(m.querySelector('#event-ball-canvas'), ev.countryId || 'poland', ev.mood || 'normal', 0);
      m.querySelector('#btn-ev-ok').onclick = () => {
        A.click();
        closeModal();
        resolve();
      };
    });
  }

  function showPlayerDetail(p) {
    const pol = p.policyId ? D.getPolicyRankData(p.policyId, p.policyRank) : null;
    const base = p.baseId ? D.getBaseById(p.baseId) : null;
    const m = showModal(`
      <div class="modal-head">
        <span class="modal-badge">${p.idx + 1}P 資産・カード明細</span>
        <h3>${escapeHtml(p.name)}（${D.getCountryById(p.countryId).name}）</h3>
        <p>現金：<strong>${D.formatMoney(p.cash)}</strong> ／ 約束手形：${p.notes}枚（返済額 ${D.formatMoney(p.notes * D.NOTE_REPAY)}）</p>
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
          <h4>🏡 拠点 ／ 📈 株券（${p.stocks.length}） ／ 💎 お宝（${p.treasures.length}）</h4>
          拠点：${base ? `${base.icon} ${base.name}（売却 ${D.formatMoney(base.sellLow)}〜${D.formatMoney(base.sellHigh)}）` : 'なし'}<br />
          株券：${p.stocks.length ? p.stocks.map((n) => `#${n}`).join(', ') : 'なし'}<br />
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
        <span class="modal-badge">📖 あそびかた</span>
        <h3>ポーランドボール 王道の人生ゲーム</h3>
      </div>
      <div class="detail-grid">
        <div class="detail-box"><h4>🎡 ルーレット ＆ 3ルート分岐</h4>1〜10のルーレットを弾いてオープンカーで探検！スタート時と中盤の2回、3つのルートから進路を選べます。</div>
        <div class="detail-box"><h4>📜 国家施策（職業の代わり）</h4>「空飛ぶ車販売国家」など各国らしい施策を選択。給料日で収入GET（ぴったり停止で1.5倍！）。昇格マスでR1→R2→R3に大幅昇給！</div>
        <div class="detail-box"><h4>🤝 相棒 ＆ 🙋 仲間（結婚・子供の代わり）</h4>相棒広場（STOP）で助手席に相棒が乗りお祝い金をGET！仲間マスで後部座席が増えてゴール時に大きな絆ボーナス！</div>
        <div class="detail-box"><h4>🏡 拠点 ／ 📈 株 ／ 💎 お宝 ／ 📝 手形</h4>株は誰かが対応番号を出すたびに配当+$20,000！資金不足時は約束手形が自動発行され、$25,000で返済できます。（保険システムは無し）</div>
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
      const medal = r.rank === 1 ? '👑 1位' : (r.rank === 2 ? '🥈 2位' : (r.rank === 3 ? '🥉 3位' : `${r.rank}位`));
      card.innerHTML = `
        <div class="podium-rank">${medal}</div>
        <canvas width="96" height="96"></canvas>
        <strong>${escapeHtml(r.name)}</strong>
        <div class="podium-total">${D.formatMoney(r.totalAssets)}</div>
      `;
      PB.renderBallToCanvas(card.querySelector('canvas'), r.countryId, r.rank === 1 ? 'happy' : 'normal', 0);
      podium.appendChild(card);
    });

    $('awards-row').innerHTML = settlement.awards.map((a) =>
      `<div class="award-chip">${a.title}：<strong>${escapeHtml(a.winner)}</strong>（${a.detail}）</div>`
    ).join('');

    $('settlement-table').innerHTML = `
      <thead>
        <tr>
          <th>プレイヤー</th><th>現金</th><th>相棒</th><th>仲間</th><th>拠点売却</th><th>株換金</th><th>お宝</th><th>手形返済</th><th>総資産</th>
        </tr>
      </thead>
      <tbody>
        ${settlement.rows.map((r) => `
          <tr>
            <td><strong>${r.rank}位 ${escapeHtml(r.name)}</strong></td>
            <td>${D.formatMoney(r.cash)}</td>
            <td>${D.formatMoney(r.partnerBonus)}</td>
            <td>${D.formatMoney(r.allyBonus)}</td>
            <td>${D.formatMoney(r.baseSale)}</td>
            <td>${D.formatMoney(r.stockSale)}</td>
            <td>${D.formatMoney(r.treasureSale)}</td>
            <td style="color:${r.noteRepay < 0 ? '#be123c' : '#64748b'}">${D.formatMoney(r.noteRepay)}</td>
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
