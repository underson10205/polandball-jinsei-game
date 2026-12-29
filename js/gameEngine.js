// Authoritative Turn Engine for Polandball Classic Game of Life
// Runs both in browser AND headless in Node.js (tests/verify_engine.mjs)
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
      cash: data.START_CASH,
      notes: 0, // Promissory notes ($20k borrowed, $25k repaid)
      policyId: null,
      policyRank: 1,
      partner: null,
      allies: [],
      baseId: null,
      stocks: [], // array of stock numbers (1..9)
      treasures: [], // array of treasure objects
      tileId: 'start',
      pendingNext: null, // chosen branch next tile id (when leaving start / split_2)
      finished: false,
      finishOrder: 0,
      startCourse: null,
      midCourse: null,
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
      lastSpin: null,
      marketRoll: null,
      marketTier: null, // 'low' | 'mid' | 'high'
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
    if (state.log.length > 60) state.log.pop();
    hooks.onLog?.(text, tone);
  }

  function adjustCash(state, player, delta, reason, hooks = {}, opts = {}) {
    const data = D();
    let finalDelta = Math.round(delta);

    // Partner passive: reduce losses on bad events
    if (finalDelta < 0 && opts.isBadEvent && player.partner?.bonusType === 'loss_shield') {
      finalDelta = Math.round(finalDelta * (1 - player.partner.bonusValue));
    }

    player.cash += finalDelta;
    if (finalDelta > 0) {
      if (player.cash > player.stats.maxCash) player.stats.maxCash = player.cash;
    }

    // Automatic Promissory Note issuance when cash drops below 0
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
    return { finalDelta, issuedNotes };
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
    if (p.stocks.length >= 6) return false;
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
    if (!p || p.notes <= 0 || p.cash < data.NOTE_REPAY) return false;
    p.notes -= 1;
    p.stats.notesRepaid += 1;
    adjustCash(state, p, -data.NOTE_REPAY, '手形返済', hooks);
    markFired(state, 'note_repay');
    addLog(state, `💳 ${p.name} が約束手形を1枚返済（-${data.formatMoney(data.NOTE_REPAY)} / 残り${p.notes}枚）`, 'good', hooks);
    hooks.onStateChange?.(state);
    return true;
  }

  // Triggered every time a 1..10 roulette spin completes
  function resolveSpinBonuses(state, rollerIdx, num, hooks = {}) {
    const data = D();
    state.lastSpin = { playerIdx: rollerIdx, num };
    const roller = state.players[rollerIdx];

    // 1. Stock Dividends (for ALL players holding matching stock number!)
    for (const p of state.players) {
      const matchCount = p.stocks.filter((n) => n === num).length;
      if (matchCount > 0) {
        const stock = data.getStockByNum(num);
        const partnerExtra = p.partner?.bonusType === 'stock_div' ? p.partner.bonusValue : 0;
        const div = (stock.div + partnerExtra) * matchCount;
        adjustCash(state, p, div, '株配当', hooks);
        p.stats.stockIncome += div;
        markFired(state, 'stock_div');
        addLog(state, `💹 配当タイム！ #${num} ${stock.name} 保有の ${p.name} が +${data.formatMoney(div)} 獲得！`, 'good', hooks);
      }
    }

    // 2. Policy Lucky Number License Fee (another player's matching policy)
    for (const p of state.players) {
      if (p.idx === rollerIdx || !p.policyId) continue;
      const pol = data.getPolicyById(p.policyId);
      if (pol && pol.luckyNum === num) {
        const fee = data.LICENSE_FEE;
        adjustCash(state, p, fee, '技術ライセンス料', hooks);
        p.stats.licenseIncome += fee;
        markFired(state, 'license_fee');
        addLog(state, `🔧 ラッキーナンバー${num}！ ${p.name} の施策ライセンス料 +${data.formatMoney(fee)}（${roller.name}のルーレット連動）`, 'good', hooks);
      }
    }
  }

  // CPU Choice Helpers
  function cpuPickStartBranch(player, rng) {
    const data = D();
    const opts = data.START_BRANCH_OPTIONS;
    // Balanced variety across players & games
    return opts[Math.floor(rng() * opts.length)];
  }

  function cpuPickMidBranch(player, rng) {
    const data = D();
    if (player.stocks.length >= 2 && rng() < 0.65) return data.MID_BRANCH_OPTIONS[1]; // money
    if (player.treasures.length < 2 && rng() < 0.5) return data.MID_BRANCH_OPTIONS[2]; // expedition
    return data.MID_BRANCH_OPTIONS[Math.floor(rng() * data.MID_BRANCH_OPTIONS.length)];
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
    if (affordable.length === 0) return null; // skip
    return affordable.sort((a, b) => b.cost - a.cost)[0];
  }

  // Build available policy cards for draft
  function drawPolicyCards(course, excludeId, rng, count = 3) {
    const data = D();
    let pool = data.POLICIES.filter((p) => p.id !== excludeId);
    if (course) {
      const exact = pool.filter((p) => p.course === course);
      if (exact.length >= count) pool = exact;
    }
    return shuffle(pool, rng).slice(0, count);
  }

  // Draw random allies (prefer allies not already in player's car)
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
      // Safety fallback if reached before choosing policy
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
    } else {
      // Already maxed -> Innovation bonus!
      adjustCash(state, player, 50000, '最高ランク革新ボーナス', hooks);
      addLog(state, `🏆 ${player.name} は最高ランクR3達成済み！革新ボーナス +$50,000！`, 'good', hooks);
      return { upgraded: false, bonus: 50000 };
    }
  }

  // Advance turn to next player (or run final settlement if all players finished)
  function advanceTurn(state, hooks = {}) {
    const total = state.players.length;
    if (state.players.every((p) => p.finished)) {
      state.phase = 'settlement';
      return { allFinished: true };
    }
    state.turnIdx = (state.turnIdx + 1) % total;
    if (state.turnIdx === 0) state.round += 1;
    return { allFinished: false };
  }

  // Execute a full turn asynchronously via hooks (supports both browser UI modals & instant headless CPU runs!)
  async function runTurn(state, hooks = {}, rng = Math.random) {
    const data = D();
    const p = state.players[state.turnIdx];
    if (!p) return;

    // Finished players receive waiting bonus and skip movement
    if (p.finished) {
      adjustCash(state, p, data.WAITING_BONUS, 'ゴール待機ボーナス', hooks);
      addLog(state, `👑 ${p.name} はゴール済みのため待機ボーナス +${data.formatMoney(data.WAITING_BONUS)}`, 'info', hooks);
      hooks.onStateChange?.(state);
      advanceTurn(state, hooks);
      return;
    }

    // 1. Pre-turn CPU actions (smart stock buying & note repayment)
    if (p.isCpu) {
      if (p.notes > 0 && p.cash >= 65000) {
        repayNote(state, p.idx, hooks);
      }
      if (p.stocks.length < 3 && p.cash >= 110000 && rng() < 0.45) {
        const sNum = 1 + Math.floor(rng() * 9);
        buyStock(state, p.idx, sNum, hooks);
      }
    }

    // 2. If at START, choose 3-way branch BEFORE spinning!
    if (p.tileId === 'start' && !p.pendingNext) {
      let chosen;
      if (p.isCpu) {
        chosen = cpuPickStartBranch(p, rng);
      } else if (hooks.askBranchChoice) {
        chosen = await hooks.askBranchChoice(p, data.START_BRANCH_OPTIONS, 'スタート！3ルートから選択しよう', '選んだコースによって国家施策やイベントが大きく変わります');
      } else {
        chosen = data.START_BRANCH_OPTIONS[0];
      }
      p.startCourse = chosen.id;
      p.pendingNext = chosen.nextTileId;
      markFired(state, `start_${chosen.id}`);

      if (chosen.id === 'research') {
        adjustCash(state, p, -data.RESEARCH_TUITION, '先端研究費', hooks);
        addLog(state, `🎓 ${p.name} が「先端研究コース」を選択！（研究費 -${data.formatMoney(data.RESEARCH_TUITION)}）`, 'info', hooks);
      } else if (chosen.id === 'industry') {
        addLog(state, `💼 ${p.name} が「即戦力・産業コース」を選択！`, 'info', hooks);
      } else {
        addLog(state, `🧭 ${p.name} が「秘境開拓コース」を選択！`, 'info', hooks);
      }
      hooks.onStateChange?.(state);
    }

    // 3. Spin 1..10 Roulette (with pre-spin human option handled inside hooks.askSpin)
    const targetNum = 1 + Math.floor(rng() * 10);
    const spinParams = {
      targetNum,
      extraSpins: 4 + Math.floor(rng() * 3),
      stopOffset: 0.25 + rng() * 0.5,
      duration: p.isCpu ? 1650 : 2850
    };
    if (hooks.onSpin) {
      await hooks.onSpin(p, spinParams);
    }
    const steps = spinParams.targetNum;
    addLog(state, `🎡 ${p.name} のルーレット：${steps}！`, 'info', hooks);
    resolveSpinBonuses(state, p.idx, steps, hooks);
    hooks.onStateChange?.(state);

    // 4. Step-by-step movement along board graph
    let remaining = steps;
    let landedStop = false;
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

      if (hooks.onStep) {
        await hooks.onStep(p.idx, prevId, nextId, remaining);
      }

      const t = data.TILES[nextId];
      // Check Payday (passing vs exact landing!)
      if (t.type === 'payday') {
        const baseSal = getCurrentSalary(p);
        const exact = remaining === 0;
        const amt = exact ? Math.round(baseSal * 1.5) : baseSal;
        p.stats.paydays += 1;
        adjustCash(state, p, amt, exact ? '給料日ジャスト!' : '給料日', hooks);
        markFired(state, exact ? 'payday_exact' : 'payday_pass');
        addLog(
          state,
          exact
            ? `💰 ${p.name} が給料日にぴったり停止！ジャストボーナス +${data.formatMoney(amt)}（1.5倍）`
            : `💰 ${p.name} が給料日を通過！+${data.formatMoney(amt)}`,
          'good',
          hooks
        );
        hooks.onPaydayFx?.(p, amt, exact);
      }

      // Check mandatory STOP tiles or GOAL
      if (t.type === 'goal' || t.type.startsWith('stop_')) {
        landedStop = true;
        remaining = 0;
        break;
      }
    }

    // 5. Resolve landed tile
    const finalTile = data.TILES[p.tileId];
    await resolveTile(state, p, finalTile, landedStop, hooks, rng);
    hooks.onStateChange?.(state);

    // 6. Advance to next player
    advanceTurn(state, hooks);
  }

  async function resolveTile(state, p, tile, landedStop, hooks, rng) {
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
        hooks.onConfetti?.(p.idx, 14);
        addLog(state, `📜 ${p.name} が国家施策「${info.icon} ${info.title}」を採用！（給料 ${data.formatMoney(info.salary)} / ラッキー#${info.luckyNum}）`, 'good', hooks);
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

        // Celebration gift from all other players (or Bank in solo)!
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
        if (!p.isCpu && hooks.showEvent) {
          await hooks.showEvent(p, {
            badge: '相棒結成！',
            title: `${chosen.name} が助手席に乗車！`,
            text: `${chosen.passiveText}\nみんなから結成お祝い金 ${data.formatMoney(giftTotal)} を受け取った！`,
            delta: giftTotal,
            countryId: chosen.id,
            mood: 'happy',
            tone: 'partner'
          });
        }
        break;
      }

      case 'stop_house': {
        const cards = shuffle(data.BASES, rng).slice(0, 3);
        const discount = p.partner?.bonusType === 'base_discount' ? p.partner.bonusValue : 0;
        let chosen;
        if (p.isCpu) chosen = cpuPickHouse(cards, p);
        else if (hooks.askHouseChoice) chosen = await hooks.askHouseChoice(p, cards, discount);
        else chosen = null;

        if (chosen) {
          const price = Math.max(10000, chosen.cost - discount);
          adjustCash(state, p, -price, '拠点購入', hooks);
          p.baseId = chosen.id;
          markFired(state, 'house_buy');
          addLog(state, `🏡 ${p.name} が拠点「${chosen.icon} ${chosen.name}」を購入！（${data.formatMoney(price)}${discount > 0 ? ' 相棒割引適用!' : ''}）`, 'good', hooks);
        } else {
          addLog(state, `🏡 ${p.name} は今回の拠点購入を見送った。`, 'info', hooks);
        }
        break;
      }

      case 'stop_split2': {
        let chosen;
        if (p.isCpu) chosen = cpuPickMidBranch(p, rng);
        else if (hooks.askBranchChoice) {
          chosen = await hooks.askBranchChoice(p, data.MID_BRANCH_OPTIONS, '第2分岐！次の3ルートから選択', 'どのコースで億万長者の丘を目指す？');
        } else chosen = data.MID_BRANCH_OPTIONS[0];

        p.midCourse = chosen.id;
        p.pendingNext = chosen.nextTileId;
        markFired(state, `mid_${chosen.id}`);
        addLog(state, `🚦 ${p.name} は「${chosen.icon} ${chosen.title}」へ進路決定！`, 'info', hooks);
        break;
      }

      case 'stop_policy_change': {
        const canUpgrade = p.policyId && p.policyRank < 3;
        const cards = drawPolicyCards(null, p.policyId, rng, 3);
        let action;
        if (p.isCpu) {
          action = canUpgrade ? { mode: 'upgrade' } : { mode: 'switch', policy: cpuPickPolicy(cards) };
        } else if (hooks.askPolicyChange) {
          action = await hooks.askPolicyChange(p, canUpgrade, cards);
        } else {
          action = canUpgrade ? { mode: 'upgrade' } : { mode: 'skip' };
        }

        if (action?.mode === 'upgrade') {
          upgradePolicy(state, p, hooks);
        } else if (action?.mode === 'switch' && action.policy) {
          p.policyId = action.policy.id;
          p.policyRank = 1;
          markFired(state, 'policy_switch');
          const info = data.getPolicyRankData(action.policy.id, 1);
          addLog(state, `🔄 ${p.name} が国家施策を「${info.icon} ${info.title}」に転換！`, 'info', hooks);
        } else {
          addLog(state, `🔄 ${p.name} は現在の国家施策を継続した。`, 'info', hooks);
        }
        break;
      }

      case 'policy_upgrade': {
        const res = upgradePolicy(state, p, hooks);
        if (!p.isCpu && hooks.showEvent) {
          await hooks.showEvent(p, {
            badge: '施策ランクアップ！',
            title: res.upgraded ? `${res.info.icon} ${res.info.title} (R${res.info.rank})` : '最高ランク革新ボーナス！',
            text: res.upgraded ? `給料が ${data.formatMoney(res.info.salary)} に大幅アップ！\n${res.info.desc}` : 'すでにR3到達！ボーナスとして +$50,000 獲得！',
            delta: res.upgraded ? 0 : 50000,
            countryId: p.countryId,
            mood: 'happy',
            tone: 'good'
          });
        }
        break;
      }

      case 'ally':
      case 'ally_double': {
        const count = tile.type === 'ally_double' ? 2 : 1;
        const added = recruitAllies(state, p, count, rng, hooks);
        if (!p.isCpu && hooks.showEvent) {
          await hooks.showEvent(p, {
            badge: count >= 2 ? 'ダブル仲間加入！' : '新しい仲間！',
            title: added.map((a) => a.name).join(' ＆ ') + ' が乗車！',
            text: `探検カートがにぎやかに！ゴール時に1人あたり ${data.formatMoney(data.ALLY_GOAL_BONUS)} の絆ボーナス！`,
            delta: 0,
            countryId: added[0].id,
            mood: 'happy',
            tone: 'good'
          });
        }
        break;
      }

      case 'treasure': {
        const tr = pick(data.TREASURES, rng);
        p.treasures.push(tr);
        markFired(state, 'treasure');
        hooks.onPopup?.(p.idx, `${tr.icon} お宝!`, '#7c3aed', 'happy');
        hooks.onConfetti?.(p.idx, 18);
        addLog(state, `💎 ${p.name} がお宝「${tr.icon} ${tr.name}（価値 ${data.formatMoney(tr.value)}）」を発見！`, 'good', hooks);
        if (!p.isCpu && hooks.showEvent) {
          await hooks.showEvent(p, {
            badge: 'お宝カード発見！',
            title: `${tr.icon} ${tr.name}`,
            text: `${tr.desc}\nゴール時に ${data.formatMoney(tr.value)} で換金される！`,
            delta: 0,
            countryId: p.countryId,
            mood: 'happy',
            tone: 'treasure'
          });
        }
        break;
      }

      case 'stock_shop': {
        if (p.isCpu) {
          if (p.cash >= 75000 && p.stocks.length < 4) {
            buyStock(state, p.idx, 1 + Math.floor(rng() * 9), hooks);
          }
        } else if (hooks.askStockShop) {
          const pickedNum = await hooks.askStockShop(p);
          if (pickedNum) buyStock(state, p.idx, pickedNum, hooks);
        }
        break;
      }

      case 'stock_div_2x': {
        let anyHolder = false;
        for (const pl of state.players) {
          if (pl.stocks.length > 0) {
            anyHolder = true;
            const partnerExtra = pl.partner?.bonusType === 'stock_div' ? pl.partner.bonusValue : 0;
            const amt = pl.stocks.length * (30000 + partnerExtra);
            adjustCash(state, pl, amt, '特別配当', hooks);
            pl.stats.stockIncome += amt;
          }
        }
        if (p.stocks.length === 0) {
          adjustCash(state, p, 25000, '市場活性ボーナス', hooks);
        }
        markFired(state, 'stock_div_2x');
        addLog(state, `💹 特別配当タイム！${anyHolder ? '全株主へ1株あたり+$30,000！' : ''}${p.name} もボーナス獲得！`, 'good', hooks);
        if (!p.isCpu && hooks.showEvent) {
          await hooks.showEvent(p, {
            badge: '特別配当タイム！',
            title: '証券市場が大フィーバー！',
            text: p.stocks.length > 0 ? `保有株 ${p.stocks.length}株 分の特別配当を受け取った！` : 'お祝いボーナス +$25,000 を獲得！（株を持っていたらもっとお得！）',
            delta: p.stocks.length > 0 ? p.stocks.length * 30000 : 25000,
            countryId: p.countryId,
            mood: 'happy',
            tone: 'good'
          });
        }
        break;
      }

      case 'roulette_gamble': {
        const gNum = 1 + Math.floor(rng() * 10);
        if (hooks.onSpin) {
          await hooks.onSpin(p, { targetNum: gNum, extraSpins: 3, stopOffset: 0.5, duration: p.isCpu ? 1200 : 2200, label: '大勝負ルーレット！' });
        }
        let delta = 50000;
        let msg = 'ミドル賞！+$50,000！';
        if (gNum <= 3) { delta = -30000; msg = 'おっとハズレ… -$30,000'; }
        else if (gNum >= 8) { delta = 120000; msg = '大当たりジャックポット！+$120,000！！'; hooks.onConfetti?.(p.idx, 28); }
        const res = adjustCash(state, p, delta, 'ルーレット大勝負', hooks, { isBadEvent: delta < 0 });
        markFired(state, 'roulette_gamble');
        addLog(state, `🎲 ${p.name} の大勝負ルーレット：${gNum} → ${msg}`, delta >= 0 ? 'good' : 'bad', hooks);
        if (!p.isCpu && hooks.showEvent) {
          await hooks.showEvent(p, {
            badge: `大勝負結果：${gNum}`,
            title: delta >= 80000 ? '🎉 大当たり！！' : (delta > 0 ? '✨ ナイス配当！' : '💦 残念…'),
            text: msg,
            delta: res.finalDelta,
            countryId: p.countryId,
            mood: delta >= 0 ? 'happy' : 'hurt',
            tone: delta >= 0 ? 'good' : 'bad'
          });
        }
        break;
      }

      case 'good':
      case 'happening':
      case 'high_risk': {
        if (tile.type === 'payday') break;
        const pool = tile.type === 'good'
          ? data.GOOD_EVENTS
          : (tile.type === 'happening' ? data.HAPPENING_EVENTS : data.HIGH_RISK_EVENTS);
        const ev = pick(pool, rng);
        const res = adjustCash(state, p, ev.delta, ev.title, hooks, { isBadEvent: ev.delta < 0 });
        if (ev.delta >= 0) p.stats.goodEvents += 1;
        else p.stats.badEvents += 1;
        markFired(state, tile.type);
        addLog(
          state,
          `${ev.delta >= 0 ? '✨' : '⚡'} ${p.name}：「${ev.title}」(${res.finalDelta >= 0 ? '+' : ''}${data.formatMoney(res.finalDelta)})`,
          ev.delta >= 0 ? 'good' : 'bad',
          hooks
        );
        if (!p.isCpu && hooks.showEvent) {
          await hooks.showEvent(p, {
            badge: tile.type === 'high_risk' ? 'ハイリスク投資' : (ev.delta >= 0 ? 'ハッピーイベント' : 'ハプニング！'),
            title: ev.title,
            text: ev.text + (res.finalDelta !== ev.delta ? '\n（相棒のサポートで出費を軽減！）' : ''),
            delta: res.finalDelta,
            countryId: p.countryId,
            mood: ev.delta >= 0 ? 'happy' : 'hurt',
            tone: ev.delta >= 0 ? 'good' : 'bad'
          });
        }
        break;
      }

      case 'goal': {
        if (!p.finished) {
          p.finished = true;
          p.finishOrder = state.finishCount + 1;
          state.finishCount += 1;
          const bonus = data.FINISH_BONUSES[p.finishOrder - 1] ?? 20000;
          adjustCash(state, p, bonus, `${p.finishOrder}着ゴール`, hooks);
          hooks.onConfetti?.(p.idx, 45);
          markFired(state, 'goal');
          addLog(state, `👑 ${p.name} が第${p.finishOrder}着で億万長者の丘にゴール！先着ボーナス +${data.formatMoney(bonus)}！`, 'good', hooks);
          if (!p.isCpu && hooks.showEvent) {
            await hooks.showEvent(p, {
              badge: `第${p.finishOrder}着 ゴール！`,
              title: '👑 億万長者の丘へ到着！',
              text: `先着ボーナス ${data.formatMoney(bonus)} を獲得！\n全員がゴールしたら最終資産精算＆表彰式が始まります！`,
              delta: bonus,
              countryId: p.countryId,
              mood: 'happy',
              tone: 'goal'
            });
          }
        }
        break;
      }

      case 'payday':
        // Already handled during step pass/land check
        break;
    }
  }

  // Compute complete final settlement & awards
  async function computeSettlement(state, hooks = {}, rng = Math.random) {
    const data = D();
    const marketRoll = 1 + Math.floor(rng() * 10);
    if (hooks.onSpin) {
      await hooks.onSpin({ name: '不動産市場', countryId: 'swiss_ball' }, {
        targetNum: marketRoll,
        extraSpins: 4,
        stopOffset: 0.5,
        duration: 2400,
        label: '不動産売却相場ルーレット！'
      });
    }
    const tier = marketRoll <= 3 ? 'low' : (marketRoll <= 7 ? 'mid' : 'high');
    state.marketRoll = marketRoll;
    state.marketTier = tier;

    const rows = state.players.map((p) => {
      const base = p.baseId ? data.getBaseById(p.baseId) : null;
      const baseSale = base
        ? (tier === 'low' ? base.sellLow : (tier === 'mid' ? base.sellMid : base.sellHigh))
        : 0;
      const partnerBonus = p.partner ? data.PARTNER_GOAL_BONUS : 0;
      const partnerAllyExtra = p.partner?.bonusType === 'ally_bonus' ? p.partner.bonusValue : 0;
      const allyBonus = p.allies.length * (data.ALLY_GOAL_BONUS + partnerAllyExtra);
      const stockSale = p.stocks.length * 60000;
      const treasureRaw = p.treasures.reduce((sum, t) => sum + t.value, 0);
      const treasurePct = p.partner?.bonusType === 'treasure_pct' ? p.partner.bonusValue : 0;
      const treasureSale = Math.round(treasureRaw * (1 + treasurePct));
      const noteRepay = -p.notes * data.NOTE_REPAY;
      const totalAssets = p.cash + partnerBonus + allyBonus + baseSale + stockSale + treasureSale + noteRepay;

      return {
        idx: p.idx,
        name: p.name,
        countryId: p.countryId,
        colorIdx: p.colorIdx,
        finishOrder: p.finishOrder,
        policy: p.policyId ? data.getPolicyRankData(p.policyId, p.policyRank) : null,
        partner: p.partner,
        allyCount: p.allies.length,
        baseName: base ? `${base.icon} ${base.name}` : 'なし',
        stockCount: p.stocks.length,
        treasureCount: p.treasures.length,
        notesCount: p.notes,
        cash: p.cash,
        partnerBonus,
        allyBonus,
        baseSale,
        stockSale,
        treasureSale,
        noteRepay,
        totalAssets,
        badEvents: p.stats.badEvents
      };
    });

    rows.sort((a, b) => b.totalAssets - a.totalAssets);
    rows.forEach((r, i) => { r.rank = i + 1; });

    // Fun Awards
    const mostAllies = rows.slice().sort((a, b) => b.allyCount - a.allyCount)[0];
    const mostTreasures = rows.slice().sort((a, b) => b.treasureSale - a.treasureSale)[0];
    const mostUnlucky = rows.slice().sort((a, b) => b.badEvents - a.badEvents)[0];

    const awards = [
      { title: '👑 大富豪キング', winner: rows[0]?.name, detail: data.formatMoney(rows[0]?.totalAssets || 0) }
    ];
    if (mostAllies && mostAllies.allyCount > 0) {
      awards.push({ title: '🤝 ベストパートナー＆仲間賞', winner: mostAllies.name, detail: `仲間 ${mostAllies.allyCount}人` });
    }
    if (mostTreasures && mostTreasures.treasureSale > 0) {
      awards.push({ title: '💎 お宝コレクター賞', winner: mostTreasures.name, detail: data.formatMoney(mostTreasures.treasureSale) });
    }
    if (mostUnlucky && mostUnlucky.badEvents > 0) {
      awards.push({ title: '🎢 波乱万丈賞', winner: mostUnlucky.name, detail: `ハプニング ${mostUnlucky.badEvents}回` });
    }

    state.settlement = { marketRoll, tier, rows, awards };
    state.phase = 'settlement';
    hooks.onStateChange?.(state);
    return state.settlement;
  }

  return {
    createRng,
    createInitialState,
    getCurrentSalary,
    buyStock,
    repayNote,
    runTurn,
    computeSettlement,
    advanceTurn,
    adjustCash,
    resolveSpinBonuses
  };
})();
