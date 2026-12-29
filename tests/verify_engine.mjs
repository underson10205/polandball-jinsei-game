import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');

// Load browser-style global IIFE scripts in a clean sandbox
const sandbox = { window: {}, console, Math, Set, Map, Array, Object, Number, String, JSON };
vm.createContext(sandbox);
vm.runInContext(fs.readFileSync(path.join(ROOT, 'js/data.js'), 'utf8'), sandbox);
vm.runInContext(fs.readFileSync(path.join(ROOT, 'js/gameEngine.js'), 'utf8'), sandbox);

const D = sandbox.window.PBJData;
const E = sandbox.window.PBJEngine;
const rendererSrc = fs.readFileSync(path.join(ROOT, 'js/polandballRenderer.js'), 'utf8');

console.log('=== 1. Board Graph & Asset Integrity ===');
assert(D.TILE_LIST.length >= 80, `Expected >= 80 tiles, got ${D.TILE_LIST.length}`);
console.log(`Tiles: ${D.TILE_LIST.length}`);

// Check all next pointers and branch options exist
for (const t of D.TILE_LIST) {
  for (const nid of t.next) {
    assert(D.TILES[nid], `Broken next pointer ${t.id} -> ${nid}`);
  }
  if (t.branchOptions) {
    assert.equal(t.branchOptions.length, 3, `Branch at ${t.id} should have exactly 3 routes`);
    for (const o of t.branchOptions) {
      assert(D.TILES[o.nextTileId], `Broken branchOption ${t.id} -> ${o.nextTileId}`);
      assert(t.next.includes(o.nextTileId), `branchOption ${o.nextTileId} not in next[] of ${t.id}`);
    }
  }
}

// Check every non-goal tile reaches goal with no dead ends or cycles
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

for (const t of D.TILE_LIST) {
  assert(canReach(t.id, 'goal'), `Tile ${t.id} cannot reach goal!`);
}

// Check all 3 Start branches reach merge_1 and all 3 Mid branches reach merge_2
for (const o of D.START_BRANCH_OPTIONS) {
  assert(canReach(o.nextTileId, 'merge_1'), `Start branch ${o.id} cannot reach merge_1`);
}
for (const o of D.MID_BRANCH_OPTIONS) {
  assert(canReach(o.nextTileId, 'merge_2'), `Mid branch ${o.id} cannot reach merge_2`);
}

// Verify all country IDs exist in polandballRenderer.js
const allIds = [...new Set([...D.PLAYABLE_COUNTRIES, ...D.PARTNERS, ...D.ALLIES].map((x) => x.id))];
const missing = allIds.filter((id) => !rendererSrc.includes(`case '${id}':`));
assert.equal(missing.length, 0, `Missing country IDs in polandballRenderer.js: ${missing.join(', ')}`);
console.log(`Country IDs verified: ${allIds.length} unique (0 missing)`);

// Check spatial clearance
const rw = D.ROULETTE_WELL;
for (let i = 0; i < D.TILE_LIST.length; i++) {
  const a = D.TILE_LIST[i];
  const drw = Math.hypot(a.x - rw.x, a.y - rw.y);
  assert(drw >= rw.r + 60, `Tile ${a.id} too close to roulette well (${Math.round(drw)}px)`);
  for (let j = i + 1; j < D.TILE_LIST.length; j++) {
    const b = D.TILE_LIST[j];
    const d = Math.hypot(a.x - b.x, a.y - b.y);
    assert(d >= 85, `Tiles ${a.id} and ${b.id} overlap (${Math.round(d)}px)`);
  }
  for (const nid of a.next) {
    const b = D.TILES[nid];
    const d = Math.hypot(b.x - a.x, b.y - a.y);
    assert(d >= 85 && d <= 200, `Edge ${a.id}->${nid} length out of [85,200]: ${Math.round(d)}px`);
  }
}
console.log('Spatial clearance & edge length check: PASS');

console.log('\n=== 2. 20 Full 4-Player CPU Playthroughs ===');
const aggEvents = {};
let maxRounds = 0;
let minRounds = 999;

for (let g = 0; g < 20; g++) {
  const rng = E.createRng(1000 + g * 777);
  const state = E.createInitialState([
    { name: 'P1', countryId: 'poland', colorIdx: 0, isCpu: true },
    { name: 'P2', countryId: 'japan', colorIdx: 1, isCpu: true },
    { name: 'P3', countryId: 'usa', colorIdx: 2, isCpu: true },
    { name: 'P4', countryId: 'france', colorIdx: 3, isCpu: true }
  ], 1000 + g * 777);

  let steps = 0;
  while (state.phase === 'playing' && steps < 400) {
    await E.runTurn(state, {}, rng);
    steps += 1;
    if (state.players.every((p) => p.finished)) break;
  }
  assert(state.players.every((p) => p.finished), `Game ${g} failed to finish within 400 turns`);
  assert(state.round <= 60, `Game ${g} took too many rounds: ${state.round}`);
  maxRounds = Math.max(maxRounds, state.round);
  minRounds = Math.min(minRounds, state.round);

  // Verify no negative cash ever
  for (const p of state.players) {
    assert(p.cash >= 0, `Game ${g} player ${p.name} ended with negative cash ${p.cash}`);
    assert(p.policyId, `Game ${g} player ${p.name} never selected a policy`);
    assert(p.partner, `Game ${g} player ${p.name} never recruited a partner`);
  }

  const settlement = await E.computeSettlement(state, {}, rng);
  assert.equal(settlement.rows.length, 4);
  for (const r of settlement.rows) {
    const sum = r.cash + r.partnerBonus + r.allyBonus + r.baseSale + r.stockSale + r.treasureSale + r.noteRepay;
    assert.equal(sum, r.totalAssets, `Asset sum mismatch for ${r.name}`);
  }
  for (const [k, v] of Object.entries(state.eventsFired)) {
    aggEvents[k] = (aggEvents[k] || 0) + v;
  }
}

console.log(`20 games completed cleanly! Rounds range: ${minRounds}–${maxRounds}`);
console.log('Aggregate mechanics fired:', aggEvents);

const requiredMechanics = [
  'start_research', 'start_industry', 'start_frontier',
  'mid_metro', 'mid_money', 'mid_expedition',
  'policy_chosen', 'policy_upgrade', 'partner', 'ally', 'ally_double',
  'house_buy', 'stock_buy', 'stock_div', 'stock_div_2x',
  'treasure', 'payday_pass', 'roulette_gamble', 'goal', 'license_fee'
];
for (const m of requiredMechanics) {
  assert(aggEvents[m] > 0, `Mechanic ${m} never fired across 20 games!`);
}
console.log('ALL required mechanics verified: PASS');
