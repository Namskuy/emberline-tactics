// Emberline Tactics — enemy AI: a small state machine, not random moves.
// States: hold (on high ground with a target in range), focus (attack the
// weakest in-range player), retreat (weak units fall back), advance (close
// the distance and strike), ability (use the class ability when it pays).

import { BOARD_W, BOARD_H } from './config.js';
import {
  moveRange, tilesInRange, attackPreview, resolveAttack, resolveAbility,
  unitAt, aliveUnits, logLine, endUnitTurn,
  terrainAt, tileAt,
} from './state.js';
import { abilityTargets, manhattan, chebyshev } from './units.js';

// Pick the AI's state for this unit, from what it can see.
export function aiStateFor(state, unit) {
  const players = aliveUnits(state, 'player');
  if (!players.length) return 'advance';
  const inRange = players.filter((p) => chebyshev(unit.x, unit.y, p.x, p.y) <= unit.range);
  const terrain = terrainAt(state, unit.x, unit.y);
  if (terrain && terrain.high && inRange.length) return 'hold';
  if (unit.hp <= Math.ceil(unit.maxHp * 0.3) && unit.cls !== 'emberlord' && unit.cls !== 'ashling') {
    return 'retreat';
  }
  if (inRange.length) return 'focus';
  return 'advance';
}

// Choose the best target in range: taunting units first, then lowest HP,
// then the one our attack is most likely to kill.
export function chooseTarget(state, unit) {
  const players = aliveUnits(state, 'player')
    .filter((p) => chebyshev(unit.x, unit.y, p.x, p.y) <= unit.range);
  if (!players.length) return null;
  const taunt = players.find((p) => p.taunting);
  if (taunt) return taunt;
  return players.slice().sort((a, b) => {
    const pa = attackPreview(state, unit, a);
    const pb = attackPreview(state, unit, b);
    const killA = pa.dmg >= a.hp ? 1 : 0;
    const killB = pb.dmg >= b.hp ? 1 : 0;
    if (killA !== killB) return killB - killA;
    return a.hp - b.hp;
  })[0];
}

// Find the reachable tile that best closes on the nearest player while
// preferring high ground and avoiding scorched tiles when weak.
function bestApproachTile(state, unit) {
  const players = aliveUnits(state, 'player');
  if (!players.length) return null;
  const range = moveRange(state, unit);
  let best = null; let bestScore = -Infinity;
  for (const key of range.keys()) {
    const [x, y] = key.split(',').map(Number);
    const nearest = Math.min(...players.map((p) => manhattan(x, y, p.x, p.y)));
    let score = -nearest * 10;
    const terrain = terrainAt(state, x, y);
    if (terrain && terrain.high) score += 6;
    if (tileAt(state, x, y) === 'S') score -= unit.hp <= 8 ? 8 : 2;
    if (nearest <= unit.range) score += 12;
    // Prefer not to crowd a tile adjacent to a bulwark taunt.
    if (score > bestScore) { bestScore = score; best = { x, y }; }
  }
  return best;
}

// Should the unit spend its ability now? Hexers and the Emberlord only fire
// their burst when two or more players are inside it.
function abilityWorthUsing(state, unit) {
  if (unit.abilityCd > 0) return null;
  if (unit.ability.id === 'hexburst' || unit.ability.id === 'slam') {
    const players = aliveUnits(state, 'player');
    let best = null; let bestCount = 1;
    for (const p of players) {
      if (chebyshev(unit.x, unit.y, p.x, p.y) > unit.range + 1) continue;
      const count = abilityTargets(unit, p.x, p.y).tiles
        .filter((t) => players.some((q) => q.x === t.x && q.y === t.y)).length;
      if (count > bestCount) { bestCount = count; best = { x: p.x, y: p.y }; }
    }
    return best;
  }
  if (unit.ability.id === 'rake' || unit.ability.id === 'volley') {
    const target = chooseTarget(state, unit);
    return target ? { x: target.x, y: target.y } : null;
  }
  return null;
}

// Run one full enemy turn: move, then act, then end. Returns the log lines.
export function runEnemyTurn(state, unit) {
  const lines = [];
  const mode = aiStateFor(state, unit);
  const abilitySpot = abilityWorthUsing(state, unit);
  if (abilitySpot && (unit.ability.id === 'hexburst' || unit.ability.id === 'slam')) {
    lines.push(resolveAbility(state, unit, abilitySpot.x, abilitySpot.y));
    logLine(state, lines[lines.length - 1]);
    endUnitTurn(state, unit);
    return lines;
  }
  if (mode === 'retreat') {
    // Fall back toward the map edge farthest from the players.
    const players = aliveUnits(state, 'player');
    const range = moveRange(state, unit);
    let best = null; let bestScore = -Infinity;
    for (const key of range.keys()) {
      const [x, y] = key.split(',').map(Number);
      const nearest = Math.min(...players.map((p) => manhattan(x, y, p.x, p.y)));
      const score = nearest - (tileAt(state, x, y) === 'S' ? 5 : 0);
      if (score > bestScore) { bestScore = score; best = { x, y }; }
    }
    if (best) {
      unit.x = best.x; unit.y = best.y;
      lines.push(`${unit.name} falls back to (${best.x}, ${best.y}).`);
    }
    const target = chooseTarget(state, unit);
    if (target) {
      const ev = resolveAttack(state, unit, target);
      lines.push(ev.text);
    }
    for (const l of lines) logLine(state, l);
    endUnitTurn(state, unit);
    return lines;
  }
  if (mode === 'hold' || mode === 'focus') {
    const target = chooseTarget(state, unit);
    if (target) {
      if (abilitySpot) {
        lines.push(resolveAbility(state, unit, abilitySpot.x, abilitySpot.y));
      } else {
        const ev = resolveAttack(state, unit, target);
        lines.push(ev.text);
      }
      for (const l of lines) logLine(state, l);
      endUnitTurn(state, unit);
      return lines;
    }
  }
  // Advance: move toward the nearest player, then strike if now in range.
  const dest = bestApproachTile(state, unit);
  if (dest && (dest.x !== unit.x || dest.y !== unit.y)) {
    unit.x = dest.x; unit.y = dest.y;
    lines.push(`${unit.name} advances to (${dest.x}, ${dest.y}).`);
  }
  const target = chooseTarget(state, unit);
  if (target) {
    if (abilitySpot) lines.push(resolveAbility(state, unit, abilitySpot.x, abilitySpot.y));
    else {
      const ev = resolveAttack(state, unit, target);
      lines.push(ev.text);
    }
  }
  for (const l of lines) logLine(state, l);
  endUnitTurn(state, unit);
  return lines;
}
