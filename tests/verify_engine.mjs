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
  assert(canReach(t.id, 'goal'), `Tile ${t.id} cannot reach goal!`);
}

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
console.log('All 12 on-map Bases & 290 tiles spatial clearance: PASS');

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
    const sum = r.cash + r.partnerBonus + r.allyBonus + r.baseSale + r.stockSale + r.treasureSale + r.noteRepay;
    assert.equal(sum, r.totalAssets, `Asset sum mismatch for ${r.name}`);
  }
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
  'policy_chosen', 'policy_upgrade', 'partner', 'ally', 'ally_double',
  'house_buy', 'stock_buy', 'stock_div', 'stock_div_2x',
  'treasure', 'payday_pass', 'roulette_gamble', 'goal', 'license_fee'
];
for (const m of req) {
  assert(aggEvents[m] > 0, `Mechanic ${m} never fired!`);
}
console.log('ALL 6-panel deluxe mechanics verified: PASS');
