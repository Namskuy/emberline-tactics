// Emberline Tactics — game state: grid, movement, combat, the Ember Tide,
// turn order, undo, and mission flow. Pure logic, no rendering.

import {
  BOARD_W, BOARD_H, TERRAIN, TIDE_BURN, TIDE_DAMAGE_BONUS,
  HIT_BASE, HIT_COVER_PENALTY, HIT_HIGHGROUND_BONUS,
  HIT_LONG_RANGE_PENALTY, HIT_MIN, HIT_MAX, CRIT_CHANCE, CRIT_MULT,
  COVER_DAMAGE_REDUCTION, HIGHGROUND_DAMAGE_BONUS,
  SCORE_WIN, SCORE_PER_SURVIVOR, SCORE_PER_HP, SCORE_PER_TURN_SAVED,
  SCORE_PAR_TURNS, MISSION_COUNT,
} from './config.js';
import { MISSIONS } from './maps.js';
import {
  makePlayerUnit, makeEnemyUnit, grantKillXp, abilityTargets,
  manhattan, chebyshev, resetUnitIds,
} from './units.js';

// Seeded RNG (mulberry32) so headless sims are deterministic.
export function makeRng(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function createCampaignState() {
  resetUnitIds();
  return {
    screen: 'title', // title | mission | missionEnd | campaignEnd | defeat
    missionIndex: 0,
    squad: null, // persistent player units carried between missions
    mission: null,
    round: 1,
    tideColumn: -1, // -1 until the tide starts on round 2
    log: [],
    score: 0,
    totalScore: 0,
    kills: 0,
    rng: makeRng(20261213),
    selectedId: null,
    cursor: { x: 5, y: 4 },
    hover: null,
    mode: 'select', // select | move | target | ability
    pendingAbility: null,
    lastPreview: null,
    undoStack: [],
    message: '',
    stats: { turnsUsed: 0, damageDealt: 0, damageTaken: 0 },
  };
}

export function startMission(state, missionIndex, squad) {
  const mission = MISSIONS[missionIndex];
  const grid = mission.rows.map((row) => row.split(''));
  const units = [];
  if (squad) {
    // Carry the persistent squad forward, healed a little, re-placed.
    squad.forEach((saved, i) => {
      const spawn = mission.playerSpawns[i % mission.playerSpawns.length];
      const u = makePlayerUnit(saved.cls, spawn.x, spawn.y);
      u.xp = saved.xp; u.level = saved.level;
      u.maxHp = saved.maxHp; u.dmg = saved.dmg;
      u.hp = Math.min(u.maxHp, saved.hp + 6);
      units.push(u);
    });
  } else {
    for (const s of mission.playerSpawns) units.push(makePlayerUnit(s.cls, s.x, s.y));
  }
  for (const s of mission.enemySpawns) units.push(makeEnemyUnit(s.cls, s.x, s.y, s.name));
  state.missionIndex = missionIndex;
  state.mission = { ...mission, grid };
  state.units = units;
  state.round = 1;
  state.tideColumn = -1;
  state.screen = 'mission';
  state.selectedId = null;
  state.cursor = { x: 5, y: 7 };
  state.mode = 'select';
  state.pendingAbility = null;
  state.lastPreview = null;
  state.undoStack = [];
  state.stats = { turnsUsed: 0, damageDealt: 0, damageTaken: 0 };
  state.score = 0;
  logLine(state, `Mission ${mission.id}: ${mission.name} — ${mission.brief}`);
  buildTurnOrder(state);
  return state;
}

export function logLine(state, text) {
  state.log.push(text);
  if (state.log.length > 40) state.log.shift();
}

export function tileAt(state, x, y) {
  if (x < 0 || y < 0 || x >= BOARD_W || y >= BOARD_H) return null;
  return state.mission.grid[y][x];
}

export function terrainAt(state, x, y) {
  const ch = tileAt(state, x, y);
  return ch ? TERRAIN[ch] : null;
}

export function unitAt(state, x, y) {
  return state.units.find((u) => u.alive && u.x === x && u.y === y) || null;
}

export function selectedUnit(state) {
  return state.units.find((u) => u.id === state.selectedId) || null;
}

export function aliveUnits(state, side) {
  return state.units.filter((u) => u.alive && u.side === side);
}

// Turn order: every living unit, fastest first; ties go to the player side.
export function buildTurnOrder(state) {
  const order = state.units.filter((u) => u.alive)
    .sort((a, b) => b.speed - a.speed || (a.side === 'player' ? -1 : 1));
  state.turnOrder = order.map((u) => u.id);
  state.turnIndex = 0;
  for (const u of state.units) { u.hasMoved = false; u.hasActed = false; }
}

export function currentUnit(state) {
  if (!state.turnOrder || state.turnIndex >= state.turnOrder.length) return null;
  const u = state.units.find((x) => x.id === state.turnOrder[state.turnIndex]);
  return u && u.alive ? u : null;
}

// Advance to the next living unit; a new round starts when the queue empties.
export function advanceTurn(state) {
  state.turnIndex += 1;
  let guard = 0;
  while (state.turnIndex < state.turnOrder.length && guard < 40) {
    const u = currentUnit(state);
    if (u) return u;
    state.turnIndex += 1;
    guard += 1;
  }
  startRound(state);
  return currentUnit(state);
}

export function startRound(state) {
  state.round += 1;
  state.stats.turnsUsed += 1;
  // The Ember Tide advances: scorch the next column, left to right.
  const col = (state.round - 2) % BOARD_W;
  state.tideColumn = col;
  for (let y = 0; y < BOARD_H; y += 1) {
    const ch = state.mission.grid[y][col];
    if (ch === '.' || ch === 'F') state.mission.grid[y][col] = 'S';
  }
  logLine(state, `Round ${state.round}: the Ember Tide scorches column ${col + 1}. Scorched ground burns — but it empowers attacks.`);
  buildTurnOrder(state);
}

// Breadth-first move range: returns a Map "x,y" -> cost, honoring terrain cost
// and blocking occupied tiles (the unit's own tile is free).
export function moveRange(state, unit) {
  const start = `${unit.x},${unit.y}`;
  const cost = new Map([[start, 0]]);
  const queue = [{ x: unit.x, y: unit.y }];
  while (queue.length) {
    const cur = queue.shift();
    const curCost = cost.get(`${cur.x},${cur.y}`);
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cur.x + dx, ny = cur.y + dy;
      if (nx < 0 || ny < 0 || nx >= BOARD_W || ny >= BOARD_H) continue;
      const t = terrainAt(state, nx, ny);
      if (!t || t.blocks) continue;
      const occ = unitAt(state, nx, ny);
      if (occ && occ.id !== unit.id) continue;
      const nc = curCost + t.moveCost;
      const key = `${nx},${ny}`;
      if (nc <= unit.move && (!cost.has(key) || nc < cost.get(key))) {
        cost.set(key, nc);
        queue.push({ x: nx, y: ny });
      }
    }
  }
  cost.delete(start);
  return cost;
}

export function tilesInRange(state, unit) {
  const out = [];
  for (let y = 0; y < BOARD_H; y += 1) {
    for (let x = 0; x < BOARD_W; x += 1) {
      const d = chebyshev(unit.x, unit.y, x, y);
      if (d >= 1 && d <= unit.range) out.push({ x, y });
    }
  }
  return out;
}

// --- Combat preview: what the player sees before confirming an attack. ---
export function attackPreview(state, attacker, target) {
  const dist = chebyshev(attacker.x, attacker.y, target.x, target.y);
  let hit = HIT_BASE;
  const targetTerrain = terrainAt(state, target.x, target.y);
  if (targetTerrain && targetTerrain.cover) hit -= HIT_COVER_PENALTY;
  const attackerTerrain = terrainAt(state, attacker.x, attacker.y);
  if (attackerTerrain && attackerTerrain.high) hit += HIT_HIGHGROUND_BONUS;
  if (attacker.range > 1 && dist > 2) hit -= HIT_LONG_RANGE_PENALTY * (dist - 2);
  hit = Math.max(HIT_MIN, Math.min(HIT_MAX, hit));
  let dmg = attacker.dmg;
  if (attackerTerrain && attackerTerrain.high) dmg += HIGHGROUND_DAMAGE_BONUS;
  if (attackerTerrain && tileAt(state, attacker.x, attacker.y) === 'S') dmg += TIDE_DAMAGE_BONUS;
  if (targetTerrain && targetTerrain.cover) dmg = Math.max(1, dmg - COVER_DAMAGE_REDUCTION);
  if (target.shielded) dmg = Math.max(1, dmg - 4);
  return { hit, dmg, dist, crit: CRIT_CHANCE };
}

export function explainMiss(state, attacker, target) {
  const reasons = [];
  const targetTerrain = terrainAt(state, target.x, target.y);
  if (targetTerrain && targetTerrain.cover) reasons.push(`${target.name} is sheltered in Emberwood`);
  const dist = chebyshev(attacker.x, attacker.y, target.x, target.y);
  if (attacker.range > 1 && dist > 2) reasons.push(`long shot (${dist} tiles)`);
  if (target.shielded) reasons.push(`${target.name} is Stonewalled`);
  return reasons.length ? reasons.join('; ') : 'a clean miss — the cinders were unkind';
}

// Resolve one basic attack. Returns an event object for the log and effects.
export function resolveAttack(state, attacker, target, opts = {}) {
  const preview = attackPreview(state, attacker, target);
  const roll = state.rng() * 100;
  const critRoll = state.rng() * 100;
  if (roll >= preview.hit && !opts.alwaysHit) {
    return { hit: false, dmg: 0, crit: false,
      text: `${attacker.name} attacks ${target.name} — MISS (${explainMiss(state, attacker, target)})` };
  }
  const crit = critRoll < CRIT_CHANCE;
  const dmg = Math.max(1, Math.round(preview.dmg * (crit ? CRIT_MULT : 1)));
  return { hit: true, dmg, crit, text: applyDamage(state, attacker, target, dmg, crit) };
}

export function applyDamage(state, attacker, target, dmg, crit) {
  target.hp -= dmg;
  if (attacker.side === 'player') state.stats.damageDealt += dmg;
  else state.stats.damageTaken += dmg;
  let text = `${attacker.name} hits ${target.name} for ${dmg}${crit ? ' CRITICAL' : ''} damage`;
  if (target.hp <= 0) {
    target.hp = 0;
    target.alive = false;
    text += ` — ${target.name} falls!`;
    if (attacker.side === 'player') {
      const leveled = grantKillXp(attacker);
      state.kills += 1;
      if (leveled) text += ` ${attacker.name} reaches level ${attacker.level}!`;
    }
  }
  return text;
}

// Resolve an ability. Returns the log text (may be several lines joined).
export function resolveAbility(state, user, tx, ty) {
  const ab = user.ability;
  const targets = abilityTargets(user, tx, ty);
  const lines = [];
  user.abilityCd = ab.cd;
  if (ab.id === 'stonewall') {
    user.shielded = true;
    user.taunting = true;
    lines.push(`${user.name} raises Stonewall — enemies must strike Doru, and blows glance off.`);
    return lines.join('\n');
  }
  if (ab.id === 'dash') {
    // Dash Strike: move adjacent to the target, then strike.
    const dest = dashDestination(state, user, tx, ty);
    if (dest) { user.x = dest.x; user.y = dest.y; }
    const target = unitAt(state, tx, ty);
    if (target && target.side !== user.side) {
      const preview = attackPreview(state, user, target);
      const dmg = Math.max(1, preview.dmg + 2);
      lines.push(applyDamage(state, user, target, dmg, false));
    } else {
      lines.push(`${user.name} dashes to (${tx}, ${ty}) — no enemy to strike.`);
    }
    return lines.join('\n');
  }
  if (ab.id === 'pierce' || ab.id === 'rake' || ab.id === 'volley') {
    const target = unitAt(state, tx, ty);
    if (!target) return `${user.name} uses ${ab.name} — nothing there.`;
    if (ab.id === 'pierce') {
      const dmg = Math.max(1, user.dmg + 4);
      lines.push(applyDamage(state, user, target, dmg, false));
    } else if (ab.id === 'rake') {
      lines.push(applyDamage(state, user, target, Math.max(1, user.dmg), false));
      if (target.alive) lines.push(applyDamage(state, user, target, Math.max(1, user.dmg - 2), false));
    } else {
      lines.push(applyDamage(state, user, target, Math.max(1, user.dmg), false));
      if (target.alive) lines.push(applyDamage(state, user, target, Math.max(1, user.dmg - 1), false));
    }
    return lines.join('\n');
  }
  // Area abilities: whirlwind, burst, hexburst, slam.
  const dmgById = { whirlwind: user.dmg, burst: 6, hexburst: 5, slam: 8 };
  const base = dmgById[ab.id] || user.dmg;
  let hits = 0;
  for (const t of targets.tiles) {
    const target = unitAt(state, t.x, t.y);
    if (target && target.side !== user.side && target.alive) {
      lines.push(applyDamage(state, user, target, base, false));
      hits += 1;
    }
  }
  if (!hits) lines.push(`${user.name} unleashes ${ab.name} — but the blast finds no one.`);
  return lines.join('\n');
}

function dashDestination(state, user, tx, ty) {
  // Nearest free tile within 3 of the user that is adjacent to the target.
  let best = null; let bestD = 99;
  for (const t of adjacentTiles(tx, ty)) {
    if (t.x < 0 || t.y < 0 || t.x >= BOARD_W || t.y >= BOARD_H) continue;
    if (unitAt(state, t.x, t.y)) continue;
    const terrain = terrainAt(state, t.x, t.y);
    if (!terrain || terrain.blocks) continue;
    const d = manhattan(user.x, user.y, t.x, t.y);
    if (d <= 3 && d < bestD) { best = t; bestD = d; }
  }
  return best;
}

function adjacentTiles(x, y) {
  return [{ x: x + 1, y }, { x: x - 1, y }, { x, y: y + 1 }, { x, y: y - 1 }];
}

// --- Undo: a move can be undone until the unit attacks or uses an ability. ---
export function pushUndo(state) {
  state.undoStack.push(JSON.stringify({
    units: state.units.map((u) => ({ ...u, ability: { ...u.ability } })),
    turnIndex: state.turnIndex,
  }));
  if (state.undoStack.length > 8) state.undoStack.shift();
}

export function undoMove(state) {
  const snap = state.undoStack.pop();
  if (!snap) return false;
  const data = JSON.parse(snap);
  state.units = data.units;
  state.turnIndex = data.turnIndex;
  state.selectedId = null;
  state.mode = 'select';
  logLine(state, 'Move undone.');
  return true;
}

// --- Ending a unit's turn, tide burn, and mission outcome. ---
export function endUnitTurn(state, unit) {
  // Scorched ground burns at the end of the unit's turn.
  if (tileAt(state, unit.x, unit.y) === 'S' && unit.alive) {
    unit.hp -= TIDE_BURN;
    logLine(state, `${unit.name} burns on scorched ground (-${TIDE_BURN} HP).`);
    if (unit.hp <= 0) {
      unit.hp = 0; unit.alive = false;
      logLine(state, `${unit.name} is consumed by the embers!`);
    }
  }
  if (unit.abilityCd > 0) unit.abilityCd -= 1;
  unit.shielded = false;
  unit.taunting = false;
  state.selectedId = null;
  state.mode = 'select';
  state.pendingAbility = null;
  advanceTurn(state);
  checkMissionEnd(state);
}

export function checkMissionEnd(state) {
  if (state.screen !== 'mission') return;
  const players = aliveUnits(state, 'player');
  const enemies = aliveUnits(state, 'enemy');
  if (enemies.length === 0) {
    const survivors = players.length;
    const hpLeft = players.reduce((s, u) => s + u.hp, 0);
    const turnsSaved = Math.max(0, SCORE_PAR_TURNS - state.stats.turnsUsed);
    state.score = SCORE_WIN + survivors * SCORE_PER_SURVIVOR
      + hpLeft * SCORE_PER_HP + turnsSaved * SCORE_PER_TURN_SAVED;
    state.totalScore += state.score;
    state.squad = players.map((u) => ({ cls: u.cls, xp: u.xp, level: u.level, maxHp: u.maxHp, dmg: u.dmg, hp: u.hp }));
    logLine(state, `Victory! Mission score ${state.score}.`);
    state.screen = state.missionIndex + 1 >= MISSION_COUNT ? 'campaignEnd' : 'missionEnd';
  } else if (players.length === 0) {
    state.screen = 'defeat';
    logLine(state, 'The squad has fallen. The emberline claims another company.');
  }
}

export function tauntTarget(state, attacker) {
  // If any living enemy-adjacent player unit is taunting, attacks must hit it.
  const foes = aliveUnits(state, attacker.side === 'player' ? 'enemy' : 'player');
  return foes.find((u) => u.taunting) || null;
}
