// Emberline Tactics — headless deterministic simulation, for testing only.
// A greedy player policy plays the whole campaign against the enemy AI with
// a seeded RNG, so the test runner can prove wins AND losses are possible,
// missions can end, and the campaign is winnable. No DOM, no canvas.

import {
  createCampaignState, startMission, currentUnit, moveRange, tilesInRange,
  attackPreview, resolveAttack, resolveAbility, endUnitTurn, aliveUnits,
  unitAt, makeRng,
} from './state.js';
import { runEnemyTurn } from './ai.js';
import { abilityTargets, chebyshev } from './units.js';
import { MISSIONS } from './maps.js';

function bestAttackTarget(state, unit) {
  const enemies = aliveUnits(state, 'enemy')
    .filter((e) => chebyshev(unit.x, unit.y, e.x, e.y) <= unit.range);
  if (!enemies.length) return null;
  return enemies.slice().sort((a, b) => {
    const pa = attackPreview(state, unit, a);
    const pb = attackPreview(state, unit, b);
    const ka = pa.dmg >= a.hp ? 1 : 0;
    const kb = pb.dmg >= b.hp ? 1 : 0;
    if (ka !== kb) return kb - ka;
    return a.hp - b.hp;
  })[0];
}

function bestMoveToward(state, unit) {
  const enemies = aliveUnits(state, 'enemy');
  if (!enemies.length) return null;
  const range = moveRange(state, unit);
  let best = null; let bestScore = -Infinity;
  for (const key of range.keys()) {
    const [x, y] = key.split(',').map(Number);
    const nearest = Math.min(...enemies.map((e) => Math.abs(e.x - x) + Math.abs(e.y - y)));
    let score = -nearest * 10;
    if (nearest <= unit.range) score += 15;
    if (score > bestScore) { bestScore = score; best = { x, y }; }
  }
  return best;
}

// One greedy player turn. The policy: retreat when badly hurt, use the
// bulwark's taunt when surrounded, ability when it hits 2+, else attack the
// best target, else advance, then end the turn.
export function playPlayerTurn(state) {
  const unit = currentUnit(state);
  if (!unit || unit.side !== 'player') return;
  const enemies = aliveUnits(state, 'enemy');
  // Hurt and exposed: fall back instead of feeding the enemy focus fire.
  if (unit.hp <= Math.ceil(unit.maxHp * 0.3) && unit.cls !== 'bulwark') {
    const range = moveRange(state, unit);
    let best = null; let bestScore = -Infinity;
    for (const key of range.keys()) {
      const [x, y] = key.split(',').map(Number);
      const nearest = Math.min(...enemies.map((e) => Math.abs(e.x - x) + Math.abs(e.y - y)));
      if (nearest > bestScore) { bestScore = nearest; best = { x, y }; }
    }
    if (best) { unit.x = best.x; unit.y = best.y; unit.hasMoved = true; }
    const target = bestAttackTarget(state, unit);
    if (target) { resolveAttack(state, unit, target); unit.hasActed = true; }
    endUnitTurn(state, unit);
    return;
  }
  // Bulwark taunts when two or more enemies are close.
  if (unit.abilityCd === 0 && unit.ability.id === 'stonewall') {
    const near = enemies.filter((e) => chebyshev(unit.x, unit.y, e.x, e.y) <= 2).length;
    if (near >= 2) {
      resolveAbility(state, unit, unit.x, unit.y);
      unit.hasActed = true;
      endUnitTurn(state, unit);
      return;
    }
  }
  // Ranger spends Piercing Shot on the toughest target in range.
  if (unit.abilityCd === 0 && unit.ability.id === 'pierce') {
    const target = bestAttackTarget(state, unit);
    if (target && target.hp >= 12) {
      resolveAbility(state, unit, target.x, target.y);
      unit.hasActed = true;
      endUnitTurn(state, unit);
      return;
    }
  }
  // Area ability when it catches two or more enemies.
  if (unit.abilityCd === 0 && (unit.ability.id === 'burst' || unit.ability.id === 'whirlwind')) {
    const enemies = aliveUnits(state, 'enemy');
    let best = null; let bestCount = unit.ability.id === 'whirlwind' ? 1 : 1;
    const centers = unit.ability.id === 'whirlwind'
      ? [{ x: unit.x, y: unit.y }]
      : enemies.map((e) => ({ x: e.x, y: e.y }));
    for (const c of centers) {
      const count = abilityTargets(unit, c.x, c.y).tiles
        .filter((t) => enemies.some((e) => e.x === t.x && e.y === t.y)).length;
      if (count > bestCount) { bestCount = count; best = c; }
    }
    if (best) {
      resolveAbility(state, unit, best.x, best.y);
      unit.hasActed = true;
      endUnitTurn(state, unit);
      return;
    }
  }
  let target = bestAttackTarget(state, unit);
  if (target) {
    resolveAttack(state, unit, target);
    unit.hasActed = true;
    endUnitTurn(state, unit);
    return;
  }
  if (!unit.hasMoved) {
    const dest = bestMoveToward(state, unit);
    if (dest) { unit.x = dest.x; unit.y = dest.y; unit.hasMoved = true; }
  }
  target = bestAttackTarget(state, unit);
  if (target) {
    resolveAttack(state, unit, target);
    unit.hasActed = true;
  }
  endUnitTurn(state, unit);
}

// Play one mission to its end. Returns { outcome, rounds, turns, kills }.
export function playMission(state, maxTurns = 400) {
  let turns = 0;
  while (state.screen === 'mission' && turns < maxTurns) {
    const unit = currentUnit(state);
    if (!unit) break;
    if (unit.side === 'player') playPlayerTurn(state);
    else runEnemyTurn(state, unit);
    turns += 1;
  }
  return {
    outcome: state.screen,
    rounds: state.round,
    turns,
    kills: state.kills,
    score: state.score,
    survivors: aliveUnits(state, 'player').length,
  };
}

// Play the whole campaign with one seed. Returns per-mission outcomes.
export function playCampaign(seed) {
  const state = createCampaignState();
  state.rng = makeRng(seed);
  const results = [];
  let squad = null;
  for (let i = 0; i < MISSIONS.length; i += 1) {
    startMission(state, i, squad);
    const r = playMission(state);
    results.push({ mission: MISSIONS[i].name, ...r });
    if (state.screen === 'defeat') break;
    squad = state.squad;
  }
  return {
    seed,
    campaignWon: state.screen === 'campaignEnd',
    totalScore: state.totalScore,
    results,
  };
}
