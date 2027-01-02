import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');

const sandbox = { window: {}, console, Math, Set, Map, Array, Object, Number, String, JSON };
vm.createContext(sandbox);
vm.runInContext(fs.readFileSync(path.join(ROOT, 'js/data.js'), 'utf8'), sandbox);
vm.runInContext(fs.readFileSync(path.join(ROOT, 'js/gameEngine.js'), 'utf8'), sandbox);

const D = sandbox.window.PBJData;
const E = sandbox.window.PBJEngine;
const rendererSrc = fs.readFileSync(path.join(ROOT, 'js/polandballRenderer.js'), 'utf8');

console.log('=== 1. 6-Panel Deluxe Board Graph & 12 Base Integrity ===');
assert(D.TILE_LIST.length >= 280, `Expected >= 280 tiles, got ${D.TILE_LIST.length}`);
assert.equal(D.PANELS.length, 6, 'Expected 6 connected panels');
assert.equal(D.BASES.length, 12, 'Expected 12 physical on-map bases');

function canReach(startId, targetId) {
  const seen = new Set();
  const stack = [startId];
  while (stack.length) {
    const id = stack.pop();
    if (id === targetId) return true;
    if (seen.has(id)) continue;
    seen.add(id);
    for (const nid of D.TILES[id].next) stack.push(nid);
  }
  return false;
}

function pathLengths(startId, goalId) {
  const q = [[startId, 0]], seen = new Set([startId]);
  let shortest = -1;
  while (q.length) {
    const [id, d] = q.shift();
    if (id === goalId) { shortest = d; break; }
    for (const n of D.TILES[id].next) if (!seen.has(n)) { seen.add(n); q.push([n, d + 1]); }
  }
  const memo = {};
  const longest = (id) => {
    if (id === goalId) return 0;
    if (memo[id] !== undefined) return memo[id];
    let best = -1;
    for (const n of D.TILES[id].next) {
      const v = longest(n);
      if (v >= 0 && v + 1 > best) best = v + 1;
    }
    return (memo[id] = best);
  };
  return { shortest, longest: longest(startId) };
}

for (const t of D.TILE_LIST) {
  for (const nid of t.next) {
    assert(D.TILES[nid], `Broken next pointer ${t.id} -> ${nid}`);
    const n = D.TILES[nid];
    const d = Math.hypot(n.x - t.x, n.y - t.y);
    assert(d >= 68 && d <= 205, `Edge ${t.id}->${nid} out of [68,205]: ${Math.round(d)}px`);
  }
  if (t.branchOptions) {
    assert.equal(t.branchOptions.length, 3, `Branch at ${t.id} should have 3 options`);
    for (const o of t.branchOptions) {
      assert(D.TILES[o.nextTileId], `Broken branchOption ${t.id} -> ${o.nextTileId}`);
      assert(t.next.includes(o.nextTileId), `branchOption ${o.nextTileId} missing from next[]`);
    }
  }
  assert(
    canReach(t.id, 'goal') || canReach(t.id, 'goal_pioneer'),
    `Tile ${t.id} cannot reach either goal or goal_pioneer!`
  );
}

assert(canReach('stop_reckoning', 'goal'), 'stop_reckoning must reach goal (Millionaire Hill)');
assert(canReach('stop_reckoning', 'goal_pioneer'), 'stop_reckoning must reach goal_pioneer (Pioneer Frontier)');

for (const o of D.START_BRANCH_OPTIONS) assert(canReach(o.nextTileId, 'merge_1'), `Start branch ${o.id} failed merge_1`);
for (const o of D.MID_BRANCH_OPTIONS) assert(canReach(o.nextTileId, 'merge_2'), `Mid branch ${o.id} failed merge_2`);
for (const o of D.LATE_BRANCH_OPTIONS) assert(canReach(o.nextTileId, 'merge_3'), `Late branch ${o.id} failed merge_3`);

const lens = pathLengths('start', 'goal');
console.log(`Tiles: ${D.TILE_LIST.length}, Path length start->goal: ${lens.shortest}–${lens.longest} tiles`);
assert(lens.shortest >= 150, `Expected path >= 150 tiles (4x+ longer), got ${lens.shortest}`);

const allIds = [...new Set([...D.PLAYABLE_COUNTRIES, ...D.PARTNERS, ...D.ALLIES].map((x) => x.id))];
const missing = allIds.filter((id) => !rendererSrc.includes(`case '${id}':`));
assert.equal(missing.length, 0, `Missing country IDs: ${missing.join(', ')}`);
console.log(`Country IDs verified: ${allIds.length} unique (0 missing)`);

const rw = D.ROULETTE_WELL;
for (let i = 0; i < D.TILE_LIST.length; i++) {
  const a = D.TILE_LIST[i];
  assert(Math.hypot(a.x - rw.x, a.y - rw.y) >= rw.r + 55, `Tile ${a.id} too close to roulette well`);
  for (let j = i + 1; j < D.TILE_LIST.length; j++) {
    const b = D.TILE_LIST[j];
    const d = Math.hypot(a.x - b.x, a.y - b.y);
    assert(d >= 70, `Tiles ${a.id} & ${b.id} overlap (${Math.round(d)}px)`);
  }
}

for (const base of D.BASES) {
  assert(Math.hypot(base.x - rw.x, base.y - rw.y) >= rw.r + 60, `Base ${base.id} overlaps roulette well`);
  for (const t of D.TILE_LIST) {
    const d = Math.hypot(base.x - t.x, base.y - t.y);
    assert(d >= 85, `Base ${base.id} too close to tile ${t.id} (${Math.round(d)}px)`);
  }
}
console.log(`All 12 on-map Bases & ${D.TILE_LIST.length} tiles spatial clearance: PASS`);

console.log('\n=== 2. 10 Full 4-Player CPU Playthroughs (Long 6-Panel Game) ===');
const aggEvents = {};
let minRounds = 999, maxRounds = 0, totalBasesOwned = 0;

for (let g = 0; g < 10; g++) {
  const rng = E.createRng(2000 + g * 543);
  const state = E.createInitialState([
    { name: 'P1', countryId: 'poland', colorIdx: 0, isCpu: true },
    { name: 'P2', countryId: 'japan', colorIdx: 1, isCpu: true },
    { name: 'P3', countryId: 'usa', colorIdx: 2, isCpu: true },
    { name: 'P4', countryId: 'france', colorIdx: 3, isCpu: true }
  ], 2000 + g * 543);

  let steps = 0;
  while (state.phase === 'playing' && steps < 600) {
    await E.runTurn(state, {}, rng);
    steps += 1;
    if (state.players.every((p) => p.finished)) break;
  }
  assert(state.players.every((p) => p.finished), `Game ${g} failed to finish within 600 turns`);
  minRounds = Math.min(minRounds, state.round);
  maxRounds = Math.max(maxRounds, state.round);

  // Verify unique base ownership consistency!
  const seenBases = new Set();
  for (const p of state.players) {
    assert(p.cash >= 0, `Negative cash for ${p.name}`);
    for (const bid of p.baseIds) {
      assert(!seenBases.has(bid), `Duplicate base ownership ${bid}!`);
      seenBases.add(bid);
      assert.equal(state.baseOwners[bid], p.idx, `baseOwners mismatch for ${bid}`);
    }
  }
  totalBasesOwned += seenBases.size;

  const settlement = await E.computeSettlement(state, {}, rng);
  for (const r of settlement.rows) {
    const sum = r.cash + r.partnerBonus + r.allyBonus + r.baseSale + r.stockSale + r.treasureSale + r.noteRepay + r.awardBonus;
    assert.equal(sum, r.totalAssets, `Asset sum mismatch for ${r.name}`);
  }
  assert.equal(settlement.awards[settlement.awards.length - 1].id, 'grand_king', '大富豪キング must be announced last');
  for (const [k, v] of Object.entries(state.eventsFired)) {
    aggEvents[k] = (aggEvents[k] || 0) + v;
  }
}

console.log(`10 games completed! Rounds range: ${minRounds}–${maxRounds} (4x+ longer!), Total bases bought: ${totalBasesOwned}`);
console.log('Aggregate mechanics fired:', aggEvents);

const req = [
  'start_research', 'start_industry', 'start_frontier',
  'mid_metro', 'mid_money', 'mid_expedition',
  'late_space', 'late_festival', 'late_jackpot',
  'policy_chosen', 'policy_upgrade', 'policy_boom', 'policy_swap',
  'partner', 'ally', 'ally_double',
  'house_buy', 'stock_buy', 'stock_div', 'stock_div_2x', 'stock_crash',
  'treasure', 'payday_pass', 'roulette_gamble', 'note_auto_repay', 'note_interest',
  'reckoning', 'goal', 'license_fee'
];
for (const m of req) {
  assert(aggEvents[m] > 0, `Mechanic ${m} never fired!`);
}
assert(D.TILE_LIST.filter((t) => t.type === 'policy_boom').length >= 5, 'Expected >= 5 policy_boom tiles');
assert(D.TILE_LIST.filter((t) => t.type === 'policy_swap').length >= 5, 'Expected >= 5 policy_swap tiles');
assert(D.TILE_LIST.filter((t) => t.type === 'stock_crash').length >= 6, 'Expected >= 6 stock_crash tiles');
console.log('ALL 6-panel deluxe mechanics verified: PASS');

console.log('\n=== 3. Deterministic Policy Boom/Swap, Auto-Repay ($25K), Payday Interest, Stock Multi-Buy & Crash Tests ===');
assert.equal(D.NOTE_VALUE, 20000);
assert.equal(D.NOTE_REPAY, 25000);
assert.equal(D.NOTE_REPAY_RECKONING, 25000);
assert.equal(D.NOTE_INTEREST, 2500);

// 3a. Borrow $20,000 note on cash deficit, then auto-repay at $25,000 on next income
{
  const st = E.createInitialState([{ name: 'Borrower', countryId: 'poland', colorIdx: 0, isCpu: false }], 42);
  const p = st.players[0];
  p.cash = 5000;
  const r1 = E.adjustCash(st, p, -15000, '出費');
  assert.equal(r1.issuedNotes, 1);
  assert.equal(p.notes, 1);
  assert.equal(p.cash, 10000); // 5000 - 15000 + 20000

  const r2 = E.adjustCash(st, p, 20000, '収入');
  assert.equal(r2.autoRepaidNotes, 1, 'Income pushing cash >= $25,000 must auto-repay 1 note');
  assert.equal(p.notes, 0);
  assert.equal(p.cash, 5000); // 10000 + 20000 - 25000
  assert.equal(st.eventsFired.note_auto_repay, 1);
}

// 3b. No checkpoint +1 penalty; payday deducts $2,500 interest per unpaid note (10%)
{
  const st = E.createInitialState([{ name: 'Interest', countryId: 'japan', colorIdx: 1, isCpu: false }], 1);
  const p = st.players[0];
  p.tileId = 's1_17'; // right before stop_house_1 (s1_18)
  p.cash = 0;
  p.notes = 1;
  await E.runTurn(st, {}, () => 0.5);
  assert.equal(p.tileId, 'stop_house_1');
  assert.equal(p.notes, 1, 'Stopping on checkpoint must NOT add +1 penalty note anymore');

  // Passing payday with 3 notes, salary $20,000 (policyId null) -> interest $7,500, net +$12,500
  const paydayTile = D.TILE_LIST.find((t) => t.type === 'payday' && D.TILES[t.next[0]]?.type === 'treasure');
  const prevPayday = D.TILE_LIST.find((t) => t.next.includes(paydayTile.id));
  p.tileId = prevPayday.id;
  p.policyId = null;
  p.cash = 5000;
  p.notes = 3;
  // Roll 2 (rng = 0.15) -> passes paydayTile, lands on treasure (zero cash change)
  await E.runTurn(st, {}, () => 0.15);
  assert.equal(p.tileId, paydayTile.next[0]);
  assert.equal(p.cash, 17500); // 5000 + (20000 - 7500)
  assert.equal(p.notes, 3);
  assert.equal(p.stats.interestPaid, 7500);
  assert.equal(st.eventsFired.note_interest, 1);

  // Passing payday with 1 note, salary $40,000 (D.POLICIES[5] linear_rail R1) -> interest $2,500, net +$37,500 -> cash $42,500 -> auto-repay 1 note (-$25,000)
  p.tileId = prevPayday.id;
  p.policyId = D.POLICIES[5].id;
  p.policyRank = 1;
  p.cash = 5000;
  p.notes = 1;
  await E.runTurn(st, {}, () => 0.15);
  assert.equal(p.notes, 0, 'Net payday pushing cash >= $25K must auto-repay note after deducting interest');
  assert.equal(p.cash, 17500); // 5000 + (40000 - 2500) - 25000
}

// 3c. stop_reckoning routes to Pioneer with unpaid notes, goal_pioneer finishes IMMEDIATELY (no forced work loop)
{
  const st = E.createInitialState([{ name: 'Pioneer', countryId: 'france', colorIdx: 3, isCpu: false }], 1);
  const p = st.players[0];
  p.tileId = 'fin_26';
  p.cash = 5000;
  p.notes = 2;
  await E.runTurn(st, {}, () => 0.5);
  assert.equal(p.tileId, 'stop_reckoning');
  assert.equal(p.cash, 5000, 'Reckoning must NOT wipe cash');
  assert.equal(p.notes, 2, 'Reckoning must preserve unpaid notes');
  assert.equal(p.pendingNext, 'pio_0');
  assert.equal(st.eventsFired.pioneer_exile, 1);

  // Step straight from pio_2 onto goal_pioneer (roll 1 via rng=0.01) with 2 notes and $0 cash
  p.tileId = 'pio_2';
  p.cash = 0;
  p.notes = 2;
  await E.runTurn(st, {}, () => 0.01);
  assert.equal(p.tileId, 'goal_pioneer');
  assert.equal(p.finished, true, 'goal_pioneer must finish immediately without forced part-time work loop');
  assert.equal(p.inPioneerWork, false);
  assert.equal(p.goalType, 'pioneer');
  assert.equal(p.cash, D.PIONEER_FINISH_BONUS);
  assert.equal(p.notes, 2, '$20K finish bonus < $25K so notes remain for final settlement');
  const settlement = await E.computeSettlement(st, {}, () => 0.5);
  assert.equal(settlement.rows[0].noteRepay, -50000);
  assert(settlement.awards.some((a) => a.title.includes('開拓地サバイバー')), 'Pioneer Survivor award missing');
}

// 3d. policy_boom switches player's policyId to a different policy while keeping rank
{
  const boomTile = D.TILE_LIST.find((t) => t.type === 'policy_boom');
  const prevTile = D.TILE_LIST.find((t) => t.next.includes(boomTile.id));
  const initialPolId = D.POLICIES[0].id;
  const st = E.createInitialState([{ name: 'Boom', countryId: 'poland', colorIdx: 0, isCpu: false }], 7);
  const p = st.players[0];
  p.tileId = prevTile.id;
  p.policyId = initialPolId;
  p.policyRank = 2;
  // Roll 1 (rng = 0.01) -> steps right onto boomTile
  await E.runTurn(st, {}, () => 0.01);
  assert.equal(p.tileId, boomTile.id);
  assert.notEqual(p.policyId, initialPolId, 'policy_boom must switch to a different policy');
  assert.equal(p.policyRank, 2, 'policy_boom must preserve policyRank');
  assert.equal(st.eventsFired.policy_boom, 1);
}

// 3e. policy_swap swaps policyId and policyRank between player and chosen target
{
  const swapTile = D.TILE_LIST.find((t) => t.type === 'policy_swap');
  const prevTile = D.TILE_LIST.find((t) => t.next.includes(swapTile.id));
  const polA = D.POLICIES[1].id;
  const polB = D.POLICIES[2].id;
  const st = E.createInitialState([
    { name: 'A', countryId: 'poland', colorIdx: 0, isCpu: false },
    { name: 'B', countryId: 'japan', colorIdx: 1, isCpu: false }
  ], 7);
  st.players[0].tileId = prevTile.id;
  st.players[0].policyId = polA;
  st.players[0].policyRank = 1;
  st.players[1].policyId = polB;
  st.players[1].policyRank = 3;
  // Roll 1 (rng = 0.01) -> steps right onto swapTile
  await E.runTurn(st, { askPolicySwap: async () => 1 }, () => 0.01);
  assert.equal(st.players[0].tileId, swapTile.id);
  assert.equal(st.players[0].policyId, polB);
  assert.equal(st.players[0].policyRank, 3);
  assert.equal(st.players[1].policyId, polA);
  assert.equal(st.players[1].policyRank, 1);
  assert.equal(st.eventsFired.policy_swap, 1);
}

// 3f. Special award cash prizes overturn pre-award leader, fire ceremony BEFORE phase='settlement', and put grand_king last
{
  const st = E.createInitialState([
    { name: 'CashLead', countryId: 'usa', colorIdx: 0, isCpu: false },
    { name: 'AwardChamp', countryId: 'poland', colorIdx: 1, isCpu: false }
  ], 1);
  // Pre-award: CashLead has $300,000, AwardChamp has $100,000
  st.players[0].cash = 300000;
  st.players[0].finished = true;
  st.players[0].goalType = 'millionaire';

  st.players[1].cash = 100000;
  st.players[1].finished = true;
  st.players[1].goalType = 'pioneer'; // +$80K pioneer_survivor
  st.players[1].baseIds = [D.BASES[0].id]; // +$150K most_bases (plus sale value)
  st.players[1].stats.badEvents = 3; // +$100K most_unlucky
  // Even without base sale, 100K + 150K + 100K + 80K = 430K > 300K!

  let ceremonyPhase = null;
  let ceremonyOrder = [];
  const settlement = await E.computeSettlement(st, {
    onAwardCeremony: async (data) => {
      ceremonyPhase = st.phase;
      ceremonyOrder = data.specialAwards.map((a) => a.id);
    }
  }, () => 0.5);

  assert.equal(ceremonyPhase, 'playing', 'onAwardCeremony must complete BEFORE state.phase switches to settlement');
  assert.equal(st.phase, 'settlement');
  assert.equal(ceremonyOrder.join(','), 'most_bases,most_unlucky,pioneer_survivor');
  assert.equal(settlement.awards[settlement.awards.length - 1].id, 'grand_king');
  assert.equal(settlement.rows[0].name, 'AwardChamp', 'Special award prizes must overturn pre-award leader');
  assert.equal(settlement.rows[0].awardBonus, 150000 + 100000 + 80000);
  assert.equal(settlement.grandAward.winner, 'AwardChamp');
}

// 3g. Stock multi-buy (10+ shares, 3 copies of #4), multiplied dividends, and stock_crash loss
{
  const st = E.createInitialState([
    { name: 'Investor', countryId: 'poland', colorIdx: 0, isCpu: false },
    { name: 'NoStock', countryId: 'japan', colorIdx: 1, isCpu: false }
  ], 99);
  const p1 = st.players[0];
  const p2 = st.players[1];
  p1.cash = 600000;
  p2.cash = 50000;

  for (let n = 1; n <= 9; n++) {
    assert.equal(E.buyStock(st, 0, n), true, `Buying stock #${n} should succeed`);
  }
  assert.equal(E.buyStock(st, 0, 4), true, 'Buying 2nd copy of #4 should succeed');
  assert.equal(E.buyStock(st, 0, 4), true, 'Buying 3rd copy of #4 should succeed');
  assert.equal(p1.stocks.length, 11);
  assert(st.eventsFired.stock_buy_multi >= 2, 'stock_buy_multi must fire on duplicate buys');

  // Spin #4 by P2 -> P1 holds 3 copies -> +$60,000 dividend
  E.resolveSpinBonuses(st, 1, 4);
  assert.equal(p1.stats.stockIncome, 60000);
  assert.equal(p1.cash, 110000); // 600K - 550K + 60K

  // Land P1 onto a stock_crash tile (rng=0.01 rolls 1 & picks STOCK_CRASH_EVENTS[0] perShare=$20,000)
  const crashTile = D.TILE_LIST.find((t) => t.type === 'stock_crash');
  const prevCrash = D.TILE_LIST.find((t) => t.next.includes(crashTile.id));
  p1.tileId = prevCrash.id;
  await E.runTurn(st, {}, () => 0.01);
  assert.equal(p1.tileId, crashTile.id);
  assert.equal(st.eventsFired.stock_crash, 1);
  const expectedLoss = 11 * D.STOCK_CRASH_EVENTS[0].perShare;
  assert.equal(p1.stats.stockLoss, expectedLoss, 'Investor must lose perShare * total shares held');
  assert.equal(p1.stats.badEvents, 1);
  assert.equal(p2.cash, 50000, 'Player with 0 stocks must take zero crash damage');
  assert.equal(p2.stats.badEvents, 0);
}
console.log('Policy Boom/Swap, Auto-Repay ($25K), Payday Interest, Stock Multi-Buy, Crash & Award Ceremony: PASS');
