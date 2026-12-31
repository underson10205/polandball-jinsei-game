// Authoritative Turn Engine — Deluxe 6-Panel Edition
// Supports unique multi-base map ownership (12 physical plots), three 3-way splits,
// and complete CPU/Human turn result summaries paused until user clicks Next.
window.PBJEngine = (() => {
  const D = () => window.PBJData;

  function createRng(seed) {
    if (seed === undefined || seed === null) return Math.random;
    let s = (seed >>> 0) || 123456789;
    return () => {
      s = (s * 1664545 + 1013904223) >>> 0;
      return s / 0x100000000;
    };
  }

  function shuffle(arr, rng) {
    const out = arr.slice();
    for (let i = out.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
  }

  function pick(arr, rng) {
    return arr[Math.floor(rng() * arr.length)];
  }

  function createInitialState(playerConfigs, seed = null) {
    const data = D();
    const players = playerConfigs.map((cfg, idx) => ({
      idx,
      name: cfg.name || `${idx + 1}P`,
      countryId: cfg.countryId || data.PLAYABLE_COUNTRIES[idx % data.PLAYABLE_COUNTRIES.length].id,
      colorIdx: cfg.colorIdx ?? idx,
      isCpu: Boolean(cfg.isCpu),
      isRemote: Boolean(cfg.isRemote),
      remotePid: typeof cfg.remotePid === 'number' ? cfg.remotePid : (cfg.isCpu ? -1 : 0),
      cash: data.START_CASH,
      notes: 0,
      policyId: null,
      policyRank: 1,
      partner: null,
      allies: [],
      baseIds: [], // Multiple unique on-map properties owned by this player!
      stocks: [],
      treasures: [],
      tileId: 'start',
      pendingNext: null,
      finished: false,
      finishOrder: 0,
      goalType: null, // 'millionaire' | 'pioneer'
      passedReckoning: false,
      inPioneerWork: false,
      startCourse: null,
      midCourse: null,
      lateCourse: null,
      stats: {
        paydays: 0,
        badEvents: 0,
        goodEvents: 0,
        stockIncome: 0,
        licenseIncome: 0,
        maxCash: data.START_CASH,
        notesTaken: 0,
        notesRepaid: 0,
        policyUpgrades: 0
      }
    }));

    return {
      seed: seed ?? Math.floor(Math.random() * 1e9),
      round: 1,
      turnIdx: 0,
      phase: 'playing', // 'playing' | 'settlement'
      finishCount: 0,
      millionaireCount: 0,
      baseOwners: {}, // baseId -> playerIdx (unique physical map ownership!)
      lastSpin: null,
      marketRoll: null,
      marketTier: null,
      settlement: null,
      log: [],
      players,
      eventsFired: {}
    };
  }

  function markFired(state, key) {
    state.eventsFired[key] = (state.eventsFired[key] || 0) + 1;
  }

  function addLog(state, text, tone = 'info', hooks = {}) {
    state.log.unshift({ round: state.round, text, tone });
    if (state.log.length > 100) state.log.pop();
    hooks.onLog?.(text, tone);
  }

  function getAvailableBases(state) {
    const data = D();
    return data.BASES.filter((b) => state.baseOwners[b.id] === undefined);
  }

  function autoRepayNotes(state, player, hooks = {}, turnNotes = null) {
    const data = D();
    let count = 0;
    while (player.notes > 0 && player.cash >= data.NOTE_REPAY) {
      player.cash -= data.NOTE_REPAY;
      player.notes -= 1;
      player.stats.notesRepaid += 1;
      count += 1;
    }
    if (count > 0) {
      const total = count * data.NOTE_REPAY;
      markFired(state, 'note_auto_repay');
      markFired(state, 'note_repay');
      hooks.onPopup?.(player.idx, `自動返済 -${data.formatMoney(total)}`, '#b45309', 'hurt');
      const msg = `💳 自動返済！手形${count}枚を精算（-${data.formatMoney(total)} / 残り${player.notes}枚）`;
      addLog(state, `${player.name}：${msg}`, 'warn', hooks);
      if (Array.isArray(turnNotes)) turnNotes.push(msg);
    }
    return count;
  }

  function applyCheckpointNoteCheck(state, player, tile, hooks = {}, turnNotes = null) {
    if (!tile || !tile.type || !tile.type.startsWith('stop_')) return 0;
    if (tile.type === 'stop_policy' || tile.type === 'stop_reckoning') return 0;
    autoRepayNotes(state, player, hooks, turnNotes);
    if (player.notes > 0) {
      player.notes += 1;
      player.stats.notesTaken += 1;
      markFired(state, 'checkpoint_note_penalty');
      hooks.onPopup?.(player.idx, '延滞手形+1枚!', '#be123c', 'hurt');
      const msg = `⚠️ チェックポイント未返済ペナルティ：手形が+1枚増えた！（計${player.notes}枚）`;
      addLog(state, `${player.name}：${msg}`, 'bad', hooks);
      if (Array.isArray(turnNotes)) turnNotes.push(msg);
      return 1;
    }
    return 0;
  }

  function adjustCash(state, player, delta, reason, hooks = {}, opts = {}) {
    const data = D();
    let finalDelta = Math.round(delta);
    if (finalDelta < 0 && opts.isBadEvent && player.partner?.bonusType === 'loss_shield') {
      finalDelta = Math.round(finalDelta * (1 - player.partner.bonusValue));
    }

    player.cash += finalDelta;
    if (finalDelta > 0 && player.cash > player.stats.maxCash) player.stats.maxCash = player.cash;

    let issuedNotes = 0;
    if (player.cash < 0) {
      issuedNotes = Math.ceil(-player.cash / data.NOTE_VALUE);
      player.notes += issuedNotes;
      player.stats.notesTaken += issuedNotes;
      player.cash += issuedNotes * data.NOTE_VALUE;
      markFired(state, 'note_issued');
    }

    const color = finalDelta >= 0 ? '#16a34a' : '#dc2626';
    const prefix = finalDelta >= 0 ? '+' : '';
    const mood = finalDelta >= 0 ? 'happy' : 'hurt';
    hooks.onPopup?.(player.idx, `${prefix}${data.formatMoney(finalDelta)}`, color, mood);
    if (issuedNotes > 0) {
      addLog(state, `📝 ${player.name} は資金不足のため約束手形を ${issuedNotes}枚 発行（+${data.formatMoney(issuedNotes * data.NOTE_VALUE)}）`, 'warn', hooks);
    }

    let autoRepaidNotes = 0;
    if (issuedNotes === 0 && !opts.skipAutoRepay && player.notes > 0 && player.cash >= data.NOTE_REPAY) {
      autoRepaidNotes = autoRepayNotes(state, player, hooks, opts.turnNotes || null);
    }

    return { finalDelta, issuedNotes, autoRepaidNotes };
  }

  function getCurrentSalary(player) {
    const data = D();
    const pr = player.policyId ? data.getPolicyRankData(player.policyId, player.policyRank) : null;
    const base = pr ? pr.salary : 20000;
    const partnerFlat = player.partner?.bonusType === 'payday_flat' ? player.partner.bonusValue : 0;
    return base + partnerFlat;
  }

  function buyStock(state, playerIdx, stockNum, hooks = {}) {
    const data = D();
    const p = state.players[playerIdx];
    const stock = data.getStockByNum(stockNum);
    if (!p || !stock) return false;
    if (p.stocks.length >= 9) return false;
    if (p.cash < stock.cost) return false;
    adjustCash(state, p, -stock.cost, '株券購入', hooks);
    p.stocks.push(stock.num);
    markFired(state, 'stock_buy');
    addLog(state, `📈 ${p.name} が「#${stock.num} ${stock.name}」を購入（${data.formatMoney(stock.cost)}）`, 'info', hooks);
    hooks.onStateChange?.(state);
    return true;
  }

  function repayNote(state, playerIdx, hooks = {}) {
    const data = D();
    const p = state.players[playerIdx];
    const repayRate = data.NOTE_REPAY;
    if (!p || p.notes <= 0 || p.cash < repayRate) return false;
    p.notes -= 1;
    p.stats.notesRepaid += 1;
    adjustCash(state, p, -repayRate, '手形返済', hooks, { skipAutoRepay: true });
    markFired(state, 'note_repay');
    addLog(state, `💳 ${p.name} が約束手形を1枚返済（-${data.formatMoney(repayRate)} / 残り${p.notes}枚）`, 'good', hooks);
    hooks.onStateChange?.(state);
    return true;
  }

  function resolveSpinBonuses(state, rollerIdx, num, hooks = {}, turnNotes = []) {
    const data = D();
    state.lastSpin = { playerIdx: rollerIdx, num };
    const roller = state.players[rollerIdx];

    for (const p of state.players) {
      const matchCount = p.stocks.filter((n) => n === num).length;
      if (matchCount > 0) {
        const stock = data.getStockByNum(num);
        const partnerExtra = p.partner?.bonusType === 'stock_div' ? p.partner.bonusValue : 0;
        const div = (stock.div + partnerExtra) * matchCount;
        adjustCash(state, p, div, '株配当', hooks);
        p.stats.stockIncome += div;
        markFired(state, 'stock_div');
        const msg = `💹 配当タイム！ #${num} ${stock.name} 保有の ${p.name} が +${data.formatMoney(div)}`;
        addLog(state, msg, 'good', hooks);
        turnNotes.push(msg);
      }
    }

    for (const p of state.players) {
      if (p.idx === rollerIdx || !p.policyId) continue;
      const pol = data.getPolicyById(p.policyId);
      if (pol && pol.luckyNum === num) {
        const fee = data.LICENSE_FEE;
        adjustCash(state, p, fee, '技術ライセンス料', hooks);
        p.stats.licenseIncome += fee;
        markFired(state, 'license_fee');
        const msg = `🔧 ラッキー#${num}！ ${p.name} に技術ライセンス料 +${data.formatMoney(fee)}`;
        addLog(state, msg, 'good', hooks);
        turnNotes.push(msg);
      }
    }
  }

  // CPU Choice Helpers
  function cpuPickBranch(options, player, rng) {
    return options[Math.floor(rng() * options.length)];
  }
  function cpuPickPolicy(cards) {
    return cards.slice().sort((a, b) => b.ranks[0].salary - a.ranks[0].salary)[0];
  }
  function cpuPickPartner(cards, player, rng) {
    if (player.stocks.length > 0) {
      const sp = cards.find((c) => c.bonusType === 'stock_div');
      if (sp) return sp;
    }
    return pick(cards, rng);
  }
  function cpuPickHouse(cards, player) {
    const discount = player.partner?.bonusType === 'base_discount' ? player.partner.bonusValue : 0;
    const affordable = cards.filter((b) => (b.cost - discount) <= player.cash + 40000);
    if (affordable.length === 0) return null;
    return affordable.sort((a, b) => b.cost - a.cost)[0];
  }

  function drawPolicyCards(course, excludeId, rng, count = 3) {
    const data = D();
    let pool = data.POLICIES.filter((p) => p.id !== excludeId);
    if (course) {
      const exact = pool.filter((p) => p.course === course);
      if (exact.length >= count) pool = exact;
    }
    return shuffle(pool, rng).slice(0, count);
  }

  function recruitAllies(state, player, count, rng, hooks = {}) {
    const data = D();
    const owned = new Set(player.allies.map((a) => a.id));
    const fresh = shuffle(data.ALLIES.filter((a) => !owned.has(a.id)), rng);
    const added = [];
    for (let i = 0; i < count; i++) {
      const next = fresh[i] || pick(data.ALLIES, rng);
      player.allies.push(next);
      added.push(next);
    }
    markFired(state, count >= 2 ? 'ally_double' : 'ally');
    hooks.onPopup?.(player.idx, `仲間+${count}!`, '#10b981', 'happy');
    hooks.onConfetti?.(player.idx, count >= 2 ? 22 : 12);
    const names = added.map((a) => a.name).join('・');
    addLog(state, `🙋 ${player.name} の探検カートに仲間「${names}」が乗車！（計${player.allies.length}人）`, 'good', hooks);
    return added;
  }

  function upgradePolicy(state, player, hooks = {}) {
    const data = D();
    if (!player.policyId) {
      const fallback = data.POLICIES[0];
      player.policyId = fallback.id;
      player.policyRank = 1;
    }
    if (player.policyRank < 3) {
      player.policyRank += 1;
      player.stats.policyUpgrades += 1;
      markFired(state, 'policy_upgrade');
      const info = data.getPolicyRankData(player.policyId, player.policyRank);
      hooks.onPopup?.(player.idx, `RANK ${player.policyRank}!`, '#4f46e5', 'happy');
      hooks.onConfetti?.(player.idx, 18);
      addLog(state, `⬆️ ${player.name} の国家施策が「${info.title}」(R${player.policyRank}) に昇格！給料 ${data.formatMoney(info.salary)}`, 'good', hooks);
      return { upgraded: true, info };
    }
    adjustCash(state, player, 50000, '最高ランク革新ボーナス', hooks);
    addLog(state, `🏆 ${player.name} は最高ランクR3達成済み！革新ボーナス +$50,000！`, 'good', hooks);
    return { upgraded: false, bonus: 50000 };
  }

  function advanceTurn(state) {
    if (state.players.every((p) => p.finished)) {
      state.phase = 'settlement';
      return { allFinished: true };
    }
    state.turnIdx = (state.turnIdx + 1) % state.players.length;
    if (state.turnIdx === 0) state.round += 1;
    return { allFinished: false };
  }

  async function runTurn(state, hooks = {}, rng = Math.random) {
    const data = D();
    const p = state.players[state.turnIdx];
    if (!p) return;

    const turnNotes = [];

    if (p.finished) {
      adjustCash(state, p, data.WAITING_BONUS, 'ゴール待機ボーナス', hooks);
      const icon = p.goalType === 'pioneer' ? '🏕️' : '👑';
      addLog(state, `${icon} ${p.name} はゴール済みのため待機ボーナス +${data.formatMoney(data.WAITING_BONUS)}`, 'info', hooks);
      hooks.onStateChange?.(state);
      advanceTurn(state);
      return;
    }

    // Pioneer Frontier Part-Time Work loop: stay until all promissory notes are repaid!
    if (p.tileId === 'goal_pioneer' && !p.finished) {
      p.inPioneerWork = true;
      const targetNum = 1 + Math.floor(rng() * 10);
      const spinParams = {
        targetNum,
        extraSpins: 3 + Math.floor(rng() * 2),
        stopOffset: 0.25 + rng() * 0.5,
        duration: p.isCpu ? 1100 : 2100,
        label: `${p.name} の開拓地アルバイト！`,
        allowHumanSpin: true
      };
      if (hooks.onSpin) await hooks.onSpin(p, spinParams);
      const steps = spinParams.targetNum;
      addLog(state, `🪓 ${p.name} の開拓地バイト出目：${steps}！`, 'info', hooks);
      resolveSpinBonuses(state, p.idx, steps, hooks, turnNotes);

      const wage = steps * data.PIONEER_WORK_RATE;
      let jobDesc = '開拓地で薪割り＆水くみバイト！';
      if (steps >= 8) jobDesc = '大当たりの金脈掘り当て大奮闘！';
      else if (steps >= 4) jobDesc = '開拓農園＆大工仕事に精を出した！';

      const res = adjustCash(state, p, wage, '開拓地アルバイト', hooks, { turnNotes });
      markFired(state, 'pioneer_work');
      addLog(state, `🪓 ${p.name}：${jobDesc} 日当 +${data.formatMoney(wage)}（残手形 ${p.notes}枚）`, 'good', hooks);

      if (p.notes <= 0) {
        p.finished = true;
        p.inPioneerWork = false;
        p.goalType = 'pioneer';
        p.finishOrder = state.finishCount + 1;
        state.finishCount += 1;
        const bonus = data.PIONEER_FINISH_BONUS;
        adjustCash(state, p, bonus, '開拓地完済ゴール', hooks, { turnNotes });
        hooks.onConfetti?.(p.idx, 30);
        markFired(state, 'goal_pioneer');
        addLog(state, `🏕️ ${p.name} が手形をすべて完済して開拓地ゴール！再出発ボーナス +${data.formatMoney(bonus)}！`, 'good', hooks);
        await presentResult(hooks, p, {
          badge: '🏕️ 完済！開拓地フィニッシュ！',
          title: 'バイトで借金ゼロ達成！',
          text: `${jobDesc}\n日当 ${data.formatMoney(wage)} で手形を完済！\n再出発ボーナス ${data.formatMoney(bonus)} を獲得してゴール！`,
          delta: wage + bonus,
          countryId: p.countryId,
          mood: 'happy',
          tone: 'goal'
        }, turnNotes, steps);
      } else {
        await presentResult(hooks, p, {
          badge: `🪓 開拓地バイト（残手形 ${p.notes}枚）`,
          title: jobDesc,
          text: `日当 ${data.formatMoney(wage)} を獲得！${res.autoRepaidNotes > 0 ? `\n手形を${res.autoRepaidNotes}枚自動返済しました！` : ''}\n残り手形 ${p.notes}枚 を完済するまでゴールできません！`,
          delta: wage,
          countryId: p.countryId,
          mood: 'happy',
          tone: 'good'
        }, turnNotes, steps);
      }

      hooks.onStateChange?.(state);
      advanceTurn(state);
      return;
    }

    // Pre-turn CPU actions (notes auto-repay automatically when cash >= $25K!)
    if (p.isCpu) {
      if (p.notes === 0 && p.stocks.length < 5 && p.cash >= 130000 && rng() < 0.45) {
        const sNum = 1 + Math.floor(rng() * 9);
        if (buyStock(state, p.idx, sNum, hooks)) turnNotes.push(`📈 #${sNum} 株券を購入 (-$50,000)`);
      }
    }

    // START 3-way branch selection
    if (p.tileId === 'start' && !p.pendingNext) {
      let chosen;
      if (p.isCpu) chosen = cpuPickBranch(data.START_BRANCH_OPTIONS, p, rng);
      else if (hooks.askBranchChoice) {
        chosen = await hooks.askBranchChoice(p, data.START_BRANCH_OPTIONS, 'スタート！3ルートから選択しよう', '選んだコースによって国家施策やイベントが大きく変わります');
      } else chosen = data.START_BRANCH_OPTIONS[0];

      p.startCourse = chosen.id;
      p.pendingNext = chosen.nextTileId;
      markFired(state, `start_${chosen.id}`);
      if (chosen.id === 'research') {
        adjustCash(state, p, -data.RESEARCH_TUITION, '先端研究費', hooks, { turnNotes });
        turnNotes.push(`🎓 先端研究コースを選択（研究費 -${data.formatMoney(data.RESEARCH_TUITION)}）`);
      } else {
        turnNotes.push(`${chosen.icon} ${chosen.title} を選択！`);
      }
      addLog(state, `${chosen.icon} ${p.name} が「${chosen.title}」を選択！`, 'info', hooks);
      hooks.onStateChange?.(state);
    }

    // 1..10 Roulette Spin
    const targetNum = 1 + Math.floor(rng() * 10);
    const spinParams = {
      targetNum,
      extraSpins: 4 + Math.floor(rng() * 3),
      stopOffset: 0.25 + rng() * 0.5,
      duration: p.isCpu ? 1300 : 2500
    };
    if (hooks.onSpin) await hooks.onSpin(p, spinParams);
    const steps = spinParams.targetNum;
    addLog(state, `🎡 ${p.name} のルーレット：${steps}！`, 'info', hooks);
    resolveSpinBonuses(state, p.idx, steps, hooks, turnNotes);
    hooks.onStateChange?.(state);

    // Step-by-step movement
    let remaining = steps;
    while (remaining > 0) {
      const curTile = data.TILES[p.tileId];
      if (!curTile || !curTile.next || curTile.next.length === 0) break;

      let nextId;
      if (p.pendingNext && curTile.next.includes(p.pendingNext)) {
        nextId = p.pendingNext;
        p.pendingNext = null;
      } else {
        nextId = curTile.next[0];
      }

      const prevId = p.tileId;
      p.tileId = nextId;
      remaining -= 1;

      if (hooks.onStep) await hooks.onStep(p.idx, prevId, nextId, remaining);

      const t = data.TILES[nextId];
      if (t.type === 'payday') {
        const baseSal = getCurrentSalary(p);
        const exact = remaining === 0;
        const amt = exact ? Math.round(baseSal * 1.5) : baseSal;
        p.stats.paydays += 1;
        adjustCash(state, p, amt, exact ? '給料日ジャスト!' : '給料日', hooks, { turnNotes });
        markFired(state, exact ? 'payday_exact' : 'payday_pass');
        const msg = exact
          ? `💰 給料日ぴったり停止！ジャスト1.5倍 +${data.formatMoney(amt)}`
          : `💰 給料日通過！ +${data.formatMoney(amt)}`;
        addLog(state, `${p.name}：${msg}`, 'good', hooks);
        turnNotes.push(msg);
        hooks.onPaydayFx?.(p, amt, exact);
      }

      if (t.type === 'goal' || t.type === 'goal_pioneer' || t.type.startsWith('stop_')) {
        remaining = 0;
        break;
      }
    }

    const finalTile = data.TILES[p.tileId];
    applyCheckpointNoteCheck(state, p, finalTile, hooks, turnNotes);
    await resolveTile(state, p, finalTile, hooks, rng, turnNotes, steps);
    hooks.onStateChange?.(state);
    advanceTurn(state);
  }

  // Always show a clear pauseable result modal (for BOTH Human & CPU when hooks.showEvent is present!)
  async function presentResult(hooks, p, ev, turnNotes, spinNum) {
    if (!hooks.showEvent) return;
    await hooks.showEvent(p, {
      ...ev,
      isCpu: p.isCpu,
      playerName: p.name,
      spinNum,
      turnNotes
    });
  }

  async function resolveTile(state, p, tile, hooks, rng, turnNotes = [], spinNum = null) {
    const data = D();
    if (!tile) return;

    switch (tile.type) {
      case 'stop_policy': {
        const cards = drawPolicyCards(tile.course, p.policyId, rng, 3);
        let chosen;
        if (p.isCpu) chosen = cpuPickPolicy(cards);
        else if (hooks.askPolicyChoice) chosen = await hooks.askPolicyChoice(p, cards, '国家施策カードを選択！');
        else chosen = cards[0];

        p.policyId = chosen.id;
        p.policyRank = 1;
        markFired(state, 'policy_chosen');
        const info = data.getPolicyRankData(chosen.id, 1);
        hooks.onConfetti?.(p.idx, 16);
        addLog(state, `📜 ${p.name} が国家施策「${info.icon} ${info.title}」を採用！（給料 ${data.formatMoney(info.salary)} / ラッキー#${info.luckyNum}）`, 'good', hooks);
        if (p.isCpu) {
          await presentResult(hooks, p, {
            badge: '国家施策決定！',
            title: `${info.icon} ${info.title}`,
            text: `給料 ${data.formatMoney(info.salary)} ／ ラッキーナンバー #${info.luckyNum}\n${info.desc}`,
            delta: 0,
            countryId: p.countryId,
            mood: 'happy',
            tone: 'good'
          }, turnNotes, spinNum);
        }
        break;
      }

      case 'stop_partner': {
        const cards = shuffle(data.PARTNERS, rng).slice(0, 3);
        let chosen;
        if (p.isCpu) chosen = cpuPickPartner(cards, p, rng);
        else if (hooks.askPartnerChoice) chosen = await hooks.askPartnerChoice(p, cards);
        else chosen = cards[0];

        p.partner = chosen;
        markFired(state, 'partner');

        let giftTotal = 0;
        if (state.players.length <= 1) {
          giftTotal = data.PARTNER_GIFT_SOLO;
          adjustCash(state, p, giftTotal, '相棒結成お祝い', hooks);
        } else {
          for (const other of state.players) {
            if (other.idx === p.idx) continue;
            adjustCash(state, other, -data.PARTNER_GIFT_PER_PLAYER, '相棒お祝い金', hooks);
            giftTotal += data.PARTNER_GIFT_PER_PLAYER;
          }
          adjustCash(state, p, giftTotal, '相棒結成お祝い', hooks);
        }
        hooks.onConfetti?.(p.idx, 30);
        addLog(state, `🤝 ${p.name} の相棒に「${chosen.name}（${chosen.title}）」が就任！結成お祝い金 +${data.formatMoney(giftTotal)}！`, 'good', hooks);
        await presentResult(hooks, p, {
          badge: '相棒結成！',
          title: `${chosen.name} が助手席に乗車！`,
          text: `${chosen.passiveText}\nみんなから結成お祝い金 ${data.formatMoney(giftTotal)} を受け取った！`,
          delta: giftTotal,
          countryId: chosen.id,
          mood: 'happy',
          tone: 'partner'
        }, turnNotes, spinNum);
        break;
      }

      case 'stop_house':
      case 'house_shop': {
        const avail = getAvailableBases(state);
        if (avail.length === 0) {
          addLog(state, `🏡 ${p.name}：すべての拠点は売約済みだった！`, 'info', hooks);
          await presentResult(hooks, p, {
            badge: '不動産案内',
            title: '全12拠点が売約済み！',
            text: 'すべてのマイホーム・拠点にオーナーが決まっています！',
            delta: 0,
            countryId: p.countryId,
            mood: 'normal',
            tone: 'good'
          }, turnNotes, spinNum);
          break;
        }
        const candidates = shuffle(avail, rng).slice(0, 4).sort((a, b) => a.cost - b.cost);
        const discount = p.partner?.bonusType === 'base_discount' ? p.partner.bonusValue : 0;
        let chosen;
        if (p.isCpu) chosen = cpuPickHouse(candidates, p);
        else if (hooks.askHouseChoice) chosen = await hooks.askHouseChoice(p, candidates, discount, avail);
        else chosen = null;

        if (chosen && state.baseOwners[chosen.id] === undefined) {
          const price = Math.max(10000, chosen.cost - discount);
          adjustCash(state, p, -price, '拠点購入', hooks);
          state.baseOwners[chosen.id] = p.idx;
          p.baseIds.push(chosen.id);
          markFired(state, 'house_buy');
          hooks.onBaseBought?.(p, chosen);
          addLog(state, `🏡 ${p.name} が [${chosen.area}]「${chosen.icon} ${chosen.name}」を購入！（${data.formatMoney(price)}${discount > 0 ? ' 相棒割引!' : ''}）`, 'good', hooks);
          await presentResult(hooks, p, {
            badge: `🏡 拠点購入（${chosen.area}）`,
            title: `${chosen.icon} ${chosen.name} を取得！`,
            text: `マップ上に ${p.name} の旗とポーランドボールが建ちました！\nゴール時売却目安：${data.formatMoney(chosen.sellLow)}〜${data.formatMoney(chosen.sellHigh)}`,
            delta: -price,
            countryId: p.countryId,
            mood: 'happy',
            tone: 'good',
            focusBaseId: chosen.id
          }, turnNotes, spinNum);
        } else {
          addLog(state, `🏡 ${p.name} は今回の拠点購入を見送った。`, 'info', hooks);
          if (p.isCpu) {
            await presentResult(hooks, p, {
              badge: '不動産案内',
              title: '今回は見送り',
              text: `${p.name} は資金温存のため拠点購入を見送りました。`,
              delta: 0,
              countryId: p.countryId,
              mood: 'normal',
              tone: 'good'
            }, turnNotes, spinNum);
          }
        }
        break;
      }

      case 'stop_split2':
      case 'stop_split3': {
        const opts = tile.type === 'stop_split2' ? data.MID_BRANCH_OPTIONS : data.LATE_BRANCH_OPTIONS;
        const heading = tile.type === 'stop_split2' ? '第2分岐！次の3ルートから選択' : '第3分岐！終盤の3ルートから選択';
        let chosen;
        if (p.isCpu) chosen = cpuPickBranch(opts, p, rng);
        else if (hooks.askBranchChoice) chosen = await hooks.askBranchChoice(p, opts, heading, 'どのコースで億万長者の丘を目指す？');
        else chosen = opts[0];

        if (tile.type === 'stop_split2') { p.midCourse = chosen.id; markFired(state, `mid_${chosen.id}`); }
        else { p.lateCourse = chosen.id; markFired(state, `late_${chosen.id}`); }
        p.pendingNext = chosen.nextTileId;
        addLog(state, `🚦 ${p.name} は「${chosen.icon} ${chosen.title}」へ進路決定！`, 'info', hooks);
        if (p.isCpu) {
          await presentResult(hooks, p, {
            badge: tile.type === 'stop_split2' ? '第2の3分岐' : '第3の3分岐',
            title: `${chosen.icon} ${chosen.title} を選択！`,
            text: chosen.desc,
            delta: 0,
            countryId: p.countryId,
            mood: 'dash',
            tone: 'good'
          }, turnNotes, spinNum);
        }
        break;
      }

      case 'stop_policy_change': {
        const canUpgrade = p.policyId && p.policyRank < 3;
        const cards = drawPolicyCards(null, p.policyId, rng, 3);
        let action;
        if (p.isCpu) action = canUpgrade ? { mode: 'upgrade' } : { mode: 'switch', policy: cpuPickPolicy(cards) };
        else if (hooks.askPolicyChange) action = await hooks.askPolicyChange(p, canUpgrade, cards);
        else action = canUpgrade ? { mode: 'upgrade' } : { mode: 'skip' };

        if (action?.mode === 'upgrade') {
          const res = upgradePolicy(state, p, hooks);
          if (p.isCpu) {
            await presentResult(hooks, p, {
              badge: '施策ランクアップ！',
              title: res.upgraded ? `${res.info.icon} ${res.info.title} (R${res.info.rank})` : '最高ランク革新ボーナス！',
              text: res.upgraded ? `給料が ${data.formatMoney(res.info.salary)} にアップ！` : '+$50,000 革新ボーナス獲得！',
              delta: res.upgraded ? 0 : 50000,
              countryId: p.countryId, mood: 'happy', tone: 'good'
            }, turnNotes, spinNum);
          }
        } else if (action?.mode === 'switch' && action.policy) {
          p.policyId = action.policy.id;
          p.policyRank = 1;
          markFired(state, 'policy_switch');
          const info = data.getPolicyRankData(action.policy.id, 1);
          addLog(state, `🔄 ${p.name} が国家施策を「${info.icon} ${info.title}」に転換！`, 'info', hooks);
          if (p.isCpu) {
            await presentResult(hooks, p, {
              badge: '国家施策を転換！',
              title: `${info.icon} ${info.title}`,
              text: `新給料 ${data.formatMoney(info.salary)} ／ ラッキー#${info.luckyNum}`,
              delta: 0, countryId: p.countryId, mood: 'happy', tone: 'good'
            }, turnNotes, spinNum);
          }
        }
        break;
      }

      case 'policy_upgrade': {
        const res = upgradePolicy(state, p, hooks);
        await presentResult(hooks, p, {
          badge: '施策ランクアップ！',
          title: res.upgraded ? `${res.info.icon} ${res.info.title} (R${res.info.rank})` : '最高ランク革新ボーナス！',
          text: res.upgraded ? `給料が ${data.formatMoney(res.info.salary)} に大幅アップ！\n${res.info.desc}` : 'すでにR3到達！ボーナス +$50,000 獲得！',
          delta: res.upgraded ? 0 : 50000,
          countryId: p.countryId,
          mood: 'happy',
          tone: 'good'
        }, turnNotes, spinNum);
        break;
      }

      case 'ally':
      case 'ally_double': {
        const count = tile.type === 'ally_double' ? 2 : 1;
        const added = recruitAllies(state, p, count, rng, hooks);
        await presentResult(hooks, p, {
          badge: count >= 2 ? 'ダブル仲間加入！' : '新しい仲間！',
          title: added.map((a) => a.name).join(' ＆ ') + ' が乗車！',
          text: `後部座席に仲間が増えた！（現在 計${p.allies.length}人）\nゴール時に1人あたり ${data.formatMoney(data.ALLY_GOAL_BONUS)}！`,
          delta: 0,
          countryId: added[0].id,
          mood: 'happy',
          tone: 'good'
        }, turnNotes, spinNum);
        break;
      }

      case 'treasure': {
        const tr = pick(data.TREASURES, rng);
        p.treasures.push(tr);
        markFired(state, 'treasure');
        hooks.onPopup?.(p.idx, `${tr.icon} お宝!`, '#7c3aed', 'happy');
        hooks.onConfetti?.(p.idx, 18);
        addLog(state, `💎 ${p.name} がお宝「${tr.icon} ${tr.name}（価値 ${data.formatMoney(tr.value)}）」を発見！`, 'good', hooks);
        await presentResult(hooks, p, {
          badge: 'お宝カード発見！',
          title: `${tr.icon} ${tr.name}`,
          text: `${tr.desc}\nゴール時に ${data.formatMoney(tr.value)} で換金！`,
          delta: 0,
          countryId: p.countryId,
          mood: 'happy',
          tone: 'treasure'
        }, turnNotes, spinNum);
        break;
      }

      case 'stock_shop': {
        if (p.isCpu) {
          if (p.cash >= 80000 && p.stocks.length < 7) {
            const sNum = 1 + Math.floor(rng() * 9);
            const bought = buyStock(state, p.idx, sNum, hooks);
            if (bought) {
              const st = data.getStockByNum(sNum);
              await presentResult(hooks, p, {
                badge: '株券購入',
                title: `📈 #${sNum} ${st.name} を購入！`,
                text: `ルーレットで #${sNum} が出るたび配当 +$20,000！`,
                delta: -50000, countryId: p.countryId, mood: 'happy', tone: 'good'
              }, turnNotes, spinNum);
            }
          }
        } else if (hooks.askStockShop) {
          const pickedNum = await hooks.askStockShop(p);
          if (pickedNum) buyStock(state, p.idx, pickedNum, hooks);
        }
        break;
      }

      case 'stock_div_2x': {
        for (const pl of state.players) {
          if (pl.stocks.length > 0) {
            const partnerExtra = pl.partner?.bonusType === 'stock_div' ? pl.partner.bonusValue : 0;
            const amt = pl.stocks.length * (30000 + partnerExtra);
            adjustCash(state, pl, amt, '特別配当', hooks);
            pl.stats.stockIncome += amt;
          }
        }
        if (p.stocks.length === 0) adjustCash(state, p, 25000, '市場活性ボーナス', hooks);
        markFired(state, 'stock_div_2x');
        addLog(state, `💹 特別配当タイム！全株主へ1株あたり+$30,000！`, 'good', hooks);
        await presentResult(hooks, p, {
          badge: '特別配当タイム！',
          title: '証券市場が大フィーバー！',
          text: p.stocks.length > 0 ? `保有株 ${p.stocks.length}株 分の特別配当を獲得！` : 'お祝いボーナス +$25,000 を獲得！',
          delta: p.stocks.length > 0 ? p.stocks.length * 30000 : 25000,
          countryId: p.countryId,
          mood: 'happy',
          tone: 'good'
        }, turnNotes, spinNum);
        break;
      }

      case 'roulette_gamble': {
        const gNum = 1 + Math.floor(rng() * 10);
        if (hooks.onSpin) {
          await hooks.onSpin(p, { targetNum: gNum, extraSpins: 3, stopOffset: 0.5, duration: p.isCpu ? 1100 : 2100, label: `${p.name} の大勝負ルーレット！` });
        }
        let delta = 50000;
        let msg = 'ミドル賞！+$50,000！';
        if (gNum <= 3) { delta = -30000; msg = 'おっとハズレ… -$30,000'; }
        else if (gNum >= 8) { delta = 120000; msg = '大当たりジャックポット！+$120,000！！'; hooks.onConfetti?.(p.idx, 28); }
        const res = adjustCash(state, p, delta, 'ルーレット大勝負', hooks, { isBadEvent: delta < 0 });
        markFired(state, 'roulette_gamble');
        addLog(state, `🎲 ${p.name} の大勝負ルーレット：${gNum} → ${msg}`, delta >= 0 ? 'good' : 'bad', hooks);
        await presentResult(hooks, p, {
          badge: `大勝負結果：${gNum}`,
          title: delta >= 80000 ? '🎉 大当たり！！' : (delta > 0 ? '✨ ナイス配当！' : '💦 残念…'),
          text: msg,
          delta: res.finalDelta,
          countryId: p.countryId,
          mood: delta >= 0 ? 'happy' : 'hurt',
          tone: delta >= 0 ? 'good' : 'bad'
        }, turnNotes, spinNum);
        break;
      }

      case 'good':
      case 'happening':
      case 'high_risk': {
        const pool = tile.type === 'good'
          ? data.GOOD_EVENTS
          : (tile.type === 'happening' ? data.HAPPENING_EVENTS : data.HIGH_RISK_EVENTS);
        const ev = pick(pool, rng);
        const res = adjustCash(state, p, ev.delta, ev.title, hooks, { isBadEvent: ev.delta < 0 });
        if (ev.delta >= 0) p.stats.goodEvents += 1;
        else p.stats.badEvents += 1;
        markFired(state, tile.type);
        addLog(state, `${ev.delta >= 0 ? '✨' : '⚡'} ${p.name}：「${ev.title}」(${res.finalDelta >= 0 ? '+' : ''}${data.formatMoney(res.finalDelta)})`, ev.delta >= 0 ? 'good' : 'bad', hooks);
        await presentResult(hooks, p, {
          badge: tile.type === 'high_risk' ? 'ハイリスク投資' : (ev.delta >= 0 ? 'ハッピーイベント' : 'ハプニング！'),
          title: ev.title,
          text: ev.text + (res.finalDelta !== ev.delta ? '\n（相棒のサポートで出費を軽減！）' : ''),
          delta: res.finalDelta,
          countryId: p.countryId,
          mood: ev.delta >= 0 ? 'happy' : 'hurt',
          tone: ev.delta >= 0 ? 'good' : 'bad'
        }, turnNotes, spinNum);
        break;
      }

      case 'payday': {
        // Show turn summary if player stopped directly on payday!
        if (p.isCpu || turnNotes.length > 0) {
          await presentResult(hooks, p, {
            badge: '💰 給料日ぴったり！',
            title: 'ジャストボーナス 1.5倍！',
            text: `給料日マスにぴったり停止しました！`,
            delta: Math.round(getCurrentSalary(p) * 1.5),
            countryId: p.countryId,
            mood: 'happy',
            tone: 'good'
          }, turnNotes, spinNum);
        }
        break;
      }

      case 'policy_boom': {
        const oldPol = p.policyId ? data.getPolicyRankData(p.policyId, p.policyRank || 1) : null;
        const pool = data.POLICIES.filter((x) => x.id !== p.policyId);
        const chosen = pick(pool, rng);
        const rank = Math.max(1, p.policyRank || 1);
        p.policyId = chosen.id;
        p.policyRank = rank;
        const newPol = data.getPolicyRankData(chosen.id, rank);
        const flavor = pick(data.POLICY_BOOM_FLAVORS, rng);
        markFired(state, 'policy_boom');
        const oldSal = oldPol ? oldPol.salary : 20000;
        const rose = newPol.salary > oldSal;
        hooks.onPopup?.(p.idx, rose ? '給料UP転職!' : '路線変更!', rose ? '#16a34a' : '#9333ea', rose ? 'happy' : 'normal');
        if (rose) hooks.onConfetti?.(p.idx, 16);
        addLog(state, `💡 ${p.name}：「${flavor.title}」施策が ${oldPol ? oldPol.title : '未設定'} → ${newPol.icon} ${newPol.title}(R${rank}) に変更！（給料 ${data.formatMoney(oldSal)} → ${data.formatMoney(newPol.salary)}）`, rose ? 'good' : 'info', hooks);
        await presentResult(hooks, p, {
          badge: '💡 路線変更・施策ブーム！',
          title: flavor.title,
          text: `${flavor.reason}\n\n${oldPol ? `${oldPol.icon} ${oldPol.title}（${data.formatMoney(oldSal)}）` : '未決定'}\n⬇️\n${newPol.icon} ${newPol.title}（ランク${rank}・給料 ${data.formatMoney(newPol.salary)}）`,
          delta: 0,
          countryId: p.countryId,
          mood: rose ? 'happy' : 'normal',
          tone: rose ? 'good' : 'info'
        }, turnNotes, spinNum);
        break;
      }

      case 'policy_swap': {
        const others = state.players.filter((o) => o.idx !== p.idx && o.policyId);
        if (!p.policyId || others.length === 0) {
          const bonus = 15000;
          const res = adjustCash(state, p, bonus, '施策交渉ボーナス', hooks, { turnNotes });
          markFired(state, 'policy_swap');
          addLog(state, `🔀 ${p.name}：交換相手がいなかったため交渉ボーナス +${data.formatMoney(res.finalDelta)}`, 'good', hooks);
          await presentResult(hooks, p, {
            badge: '🔀 施策交換！',
            title: '交換相手がいませんでした！',
            text: `代わりに国際交渉ボーナス ${data.formatMoney(bonus)} を獲得！`,
            delta: res.finalDelta,
            countryId: p.countryId,
            mood: 'happy',
            tone: 'good'
          }, turnNotes, spinNum);
          break;
        }
        let target;
        if (p.isCpu) {
          target = others.slice().sort((a, b) => getCurrentSalary(b) - getCurrentSalary(a))[0];
        } else if (hooks.askPolicySwap) {
          const picked = await hooks.askPolicySwap(p, others);
          if (typeof picked === 'number') target = state.players[picked];
          else if (picked && typeof picked.idx === 'number') target = state.players[picked.idx];
        }
        if (!target || target.idx === p.idx || !target.policyId) target = others[0];

        const myOld = data.getPolicyRankData(p.policyId, p.policyRank || 1);
        const oppOld = data.getPolicyRankData(target.policyId, target.policyRank || 1);
        const tmpId = p.policyId, tmpRank = p.policyRank || 1;
        p.policyId = target.policyId; p.policyRank = target.policyRank || 1;
        target.policyId = tmpId; target.policyRank = tmpRank;
        markFired(state, 'policy_swap');
        hooks.onPopup?.(p.idx, '施策交換!', '#db2777', 'happy');
        hooks.onPopup?.(target.idx, '施策交換!', '#db2777', 'hurt');
        addLog(state, `🔀 ${p.name} と ${target.name} が国家施策を交換！(${myOld.title} ⇄ ${oppOld.title})`, 'warn', hooks);
        await presentResult(hooks, p, {
          badge: '🔀 国家施策トレード成立！',
          title: `${target.name} と施策を交換！`,
          text: `【${p.name}】${myOld.icon} ${myOld.title} (${data.formatMoney(myOld.salary)})\n⇄\n【${target.name}】${oppOld.icon} ${oppOld.title} (${data.formatMoney(oppOld.salary)})`,
          delta: 0,
          countryId: target.countryId,
          mood: 'happy',
          tone: 'partner'
        }, turnNotes, spinNum);
        break;
      }

      case 'stop_reckoning': {
        p.passedReckoning = true;
        markFired(state, 'reckoning');
        autoRepayNotes(state, p, hooks, turnNotes);
        if (p.notes <= 0) {
          p.pendingNext = 'mil_0';
          markFired(state, 'reckoning_clean');
          addLog(state, `⚖️ ${p.name} は手形ゼロで決算日をクリア！億万長者の丘へ進みます！`, 'good', hooks);
          await presentResult(hooks, p, {
            badge: '⚖️ 決算日 クリア！',
            title: '借金ゼロでお見事通過！',
            text: '約束手形をすべて精算済み！\nこのまま黄金の「億万長者の丘」へ進みます！',
            delta: 0,
            countryId: p.countryId,
            mood: 'happy',
            tone: 'good'
          }, turnNotes, spinNum);
        } else {
          p.pendingNext = 'pio_0';
          hooks.onPopup?.(p.idx, '開拓地バイトへ…!', '#b45309', 'hurt');
          markFired(state, 'pioneer_exile');
          const need = p.notes * data.NOTE_REPAY;
          addLog(state, `⚖️ ${p.name} は手形${p.notes}枚（完済に ${data.formatMoney(need)} 必要）が未返済のため「🏕️ 開拓地」へ！完済するまでバイトが続きます！`, 'bad', hooks);
          await presentResult(hooks, p, {
            badge: `⚖️ 決算日：手形未返済（${p.notes}枚）`,
            title: '🏕️ 開拓地で返済バイトへ！',
            text: `手形${p.notes}枚（完済額 ${data.formatMoney(need)} / 1枚${data.formatMoney(data.NOTE_REPAY)}）がまだ残っています！\n「開拓地」へ進み、手形をすべて返済するまでアルバイトで働くことになります！`,
            delta: 0,
            countryId: p.countryId,
            mood: 'hurt',
            tone: 'bad'
          }, turnNotes, spinNum);
        }
        hooks.onStateChange?.(state);
        break;
      }

      case 'pioneer_event': {
        const ev = pick(data.PIONEER_EVENTS, rng);
        const res = adjustCash(state, p, ev.delta, ev.title, hooks, { turnNotes });
        p.stats.goodEvents += 1;
        markFired(state, 'pioneer_event');
        addLog(state, `🪓 ${p.name}（開拓地）：「${ev.title}」(+${data.formatMoney(res.finalDelta)} / 残手形 ${p.notes}枚)`, 'good', hooks);
        await presentResult(hooks, p, {
          badge: '🏕️ 開拓地 再起イベント',
          title: ev.title,
          text: `${ev.text}${p.notes > 0 ? `\n（残り手形 ${p.notes}枚：${data.formatMoney(data.NOTE_REPAY)}貯まるごとに自動返済！）` : ''}`,
          delta: res.finalDelta,
          countryId: p.countryId,
          mood: 'happy',
          tone: 'good'
        }, turnNotes, spinNum);
        break;
      }

      case 'goal': {
        if (!p.finished) {
          p.finished = true;
          p.goalType = 'millionaire';
          p.finishOrder = state.finishCount + 1;
          state.finishCount += 1;
          state.millionaireCount = (state.millionaireCount || 0) + 1;
          const bonus = data.FINISH_BONUSES[state.millionaireCount - 1] ?? 30000;
          adjustCash(state, p, bonus, `${state.millionaireCount}着ゴール`, hooks, { turnNotes });
          hooks.onConfetti?.(p.idx, 50);
          markFired(state, 'goal');
          addLog(state, `👑 ${p.name} が第${state.millionaireCount}着で億万長者の丘にゴール！先着ボーナス +${data.formatMoney(bonus)}！`, 'good', hooks);
          await presentResult(hooks, p, {
            badge: `第${state.millionaireCount}着 ゴール！`,
            title: '👑 億万長者の丘へ到着！',
            text: `先着ボーナス ${data.formatMoney(bonus)} を獲得！`,
            delta: bonus,
            countryId: p.countryId,
            mood: 'happy',
            tone: 'goal'
          }, turnNotes, spinNum);
        }
        break;
      }

      case 'goal_pioneer': {
        autoRepayNotes(state, p, hooks, turnNotes);
        if (p.notes <= 0) {
          if (!p.finished) {
            p.finished = true;
            p.inPioneerWork = false;
            p.goalType = 'pioneer';
            p.finishOrder = state.finishCount + 1;
            state.finishCount += 1;
            const bonus = data.PIONEER_FINISH_BONUS;
            adjustCash(state, p, bonus, '開拓地ゴール', hooks, { turnNotes });
            hooks.onConfetti?.(p.idx, 20);
            markFired(state, 'goal_pioneer');
            addLog(state, `🏕️ ${p.name} が手形をすべて完済して開拓地ゴール！再出発ボーナス +${data.formatMoney(bonus)}！`, 'good', hooks);
            await presentResult(hooks, p, {
              badge: '🏕️ 開拓地フィニッシュ！',
              title: '開拓地から再出発！',
              text: `借金ゼロでゴール到達！再出発ボーナス ${data.formatMoney(bonus)} を獲得！`,
              delta: bonus,
              countryId: p.countryId,
              mood: 'happy',
              tone: 'goal'
            }, turnNotes, spinNum);
          }
        } else {
          p.finished = false;
          p.inPioneerWork = true;
          markFired(state, 'pioneer_work_start');
          addLog(state, `🪓 ${p.name} は開拓地に到着！残り手形 ${p.notes}枚 を完済するまでバイトが続きます！`, 'warn', hooks);
          await presentResult(hooks, p, {
            badge: `🪓 開拓地バイト開始（残手形 ${p.notes}枚）`,
            title: 'まだゴールできません！',
            text: `手形が ${p.notes}枚 残っています（完済額 ${data.formatMoney(p.notes * data.NOTE_REPAY)}）。\n次のターンからここでルーレットを回してアルバイト（出目×${data.formatMoney(data.PIONEER_WORK_RATE)}）をし、全額返済できたらゴールです！`,
            delta: 0,
            countryId: p.countryId,
            mood: 'hurt',
            tone: 'bad'
          }, turnNotes, spinNum);
        }
        break;
      }
    }
  }

  async function computeSettlement(state, hooks = {}, rng = Math.random) {
    const data = D();
    const marketRoll = 1 + Math.floor(rng() * 10);
    if (hooks.onSpin) {
      await hooks.onSpin({ name: '不動産市場', countryId: 'swiss_ball' }, {
        targetNum: marketRoll, extraSpins: 4, stopOffset: 0.5, duration: 2200, label: '不動産売却相場ルーレット！'
      });
    }
    const tier = marketRoll <= 3 ? 'low' : (marketRoll <= 7 ? 'mid' : 'high');
    state.marketRoll = marketRoll;
    state.marketTier = tier;

    const rows = state.players.map((p) => {
      const ownedBases = (p.baseIds || []).map((id) => data.getBaseById(id)).filter(Boolean);
      const baseSale = ownedBases.reduce((sum, b) => sum + (tier === 'low' ? b.sellLow : (tier === 'mid' ? b.sellMid : b.sellHigh)), 0);
      const partnerBonus = p.partner ? data.PARTNER_GOAL_BONUS : 0;
      const partnerAllyExtra = p.partner?.bonusType === 'ally_bonus' ? p.partner.bonusValue : 0;
      const allyBonus = p.allies.length * (data.ALLY_GOAL_BONUS + partnerAllyExtra);
      const stockSale = p.stocks.length * 60000;
      const treasureRaw = p.treasures.reduce((sum, t) => sum + t.value, 0);
      const treasurePct = p.partner?.bonusType === 'treasure_pct' ? p.partner.bonusValue : 0;
      const treasureSale = Math.round(treasureRaw * (1 + treasurePct));
      const noteRepay = -p.notes * data.NOTE_REPAY_RECKONING;
      const baseTotal = p.cash + partnerBonus + allyBonus + baseSale + stockSale + treasureSale + noteRepay;

      return {
        idx: p.idx, name: p.name, countryId: p.countryId, colorIdx: p.colorIdx,
        finishOrder: p.finishOrder,
        goalType: p.goalType || 'millionaire',
        policy: p.policyId ? data.getPolicyRankData(p.policyId, p.policyRank) : null,
        partner: p.partner, allyCount: p.allies.length,
        baseCount: ownedBases.length,
        baseName: ownedBases.length ? ownedBases.map((b) => `${b.icon}${b.name}`).join(', ') : 'なし',
        stockCount: p.stocks.length, treasureCount: p.treasures.length, notesCount: p.notes,
        cash: p.cash, partnerBonus, allyBonus, baseSale, stockSale, treasureSale, noteRepay,
        baseTotal, awardBonus: 0, wonAwards: [], totalAssets: baseTotal,
        badEvents: p.stats.badEvents
      };
    });

    const prizes = data.AWARD_PRIZES || {
      most_bases: 150000,
      most_allies: 120000,
      most_treasures: 120000,
      most_unlucky: 100000,
      pioneer_survivor: 80000
    };

    const pickTopWinners = (list, getter) => {
      const maxVal = list.reduce((m, r) => Math.max(m, getter(r)), 0);
      if (maxVal <= 0) return { maxVal: 0, winners: [] };
      return { maxVal, winners: list.filter((r) => getter(r) === maxVal) };
    };

    const specialAwards = [];
    const registerAward = (id, title, reason, detail, prize, winners) => {
      if (!winners.length) return;
      for (const w of winners) {
        w.awardBonus += prize;
        w.wonAwards.push(title);
      }
      specialAwards.push({
        id,
        title,
        reason,
        detail,
        prize,
        winner: winners.map((w) => w.name).join('・'),
        winners: winners.map((w) => ({ idx: w.idx, name: w.name, countryId: w.countryId })),
        isGrand: false
      });
    };

    const basesTop = pickTopWinners(rows, (r) => r.baseCount);
    registerAward('most_bases', '🏡 不動産王', '最多の拠点を所有！', `拠点 ${basesTop.maxVal}軒`, prizes.most_bases, basesTop.winners);

    const alliesTop = pickTopWinners(rows, (r) => r.allyCount);
    registerAward('most_allies', '🤝 ベストパートナー＆仲間賞', '最も多くの仲間と探検！', `仲間 ${alliesTop.maxVal}人`, prizes.most_allies, alliesTop.winners);

    const treasureTop = pickTopWinners(rows, (r) => r.treasureSale);
    registerAward('most_treasures', '💎 お宝コレクター賞', '最高額のお宝を収集！', `お宝総額 ${data.formatMoney(treasureTop.maxVal)}`, prizes.most_treasures, treasureTop.winners);

    const unluckyTop = pickTopWinners(rows, (r) => r.badEvents);
    registerAward('most_unlucky', '🎢 波乱万丈賞', '最多ハプニングを乗り越えた！', `ハプニング ${unluckyTop.maxVal}回`, prizes.most_unlucky, unluckyTop.winners);

    const pioneerWinners = rows.filter((r) => r.goalType === 'pioneer');
    registerAward('pioneer_survivor', '🏕️ 開拓地サバイバー賞', '借金を完済し開拓地から生還！', '開拓地バイト完済！', prizes.pioneer_survivor, pioneerWinners);

    // Apply all special award prizes BEFORE computing the grand ranking!
    for (const r of rows) {
      r.totalAssets = r.baseTotal + r.awardBonus;
    }

    rows.sort((a, b) => (b.totalAssets - a.totalAssets) || (a.finishOrder - b.finishOrder));
    rows.forEach((r, i) => { r.rank = i + 1; });

    const topAssets = rows[0]?.totalAssets ?? 0;
    const grandWinners = rows.filter((r) => r.totalAssets === topAssets);
    const grandAward = {
      id: 'grand_king',
      title: '👑 大富豪キング',
      reason: '特別賞を含む総資産ナンバーワン！',
      detail: `総資産 ${data.formatMoney(topAssets)}`,
      prize: 0,
      winner: grandWinners.map((w) => w.name).join('・'),
      winners: grandWinners.map((w) => ({ idx: w.idx, name: w.name, countryId: w.countryId })),
      isGrand: true
    };
    const awards = [...specialAwards, grandAward];

    if (hooks.onAwardCeremony && specialAwards.length > 0) {
      await hooks.onAwardCeremony({ marketRoll, tier, specialAwards, grandAward, rows });
    }

    state.settlement = { marketRoll, tier, rows, specialAwards, grandAward, awards };
    state.phase = 'settlement';
    hooks.onStateChange?.(state);
    return state.settlement;
  }

  return {
    createRng, createInitialState, getAvailableBases, getCurrentSalary,
    buyStock, repayNote, runTurn, computeSettlement, advanceTurn, adjustCash, resolveSpinBonuses
  };
})();
