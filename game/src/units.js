// Emberline Tactics — units: factory, levels, and ability definitions.
// Pure logic: no canvas, no DOM, so the headless sim can import this file.

import {
  PLAYER_CLASSES, ENEMY_CLASSES, XP_LEVELS, XP_PER_KILL,
  LEVEL_HP_GAIN, LEVEL_DMG_GAIN, LEVEL_HEAL,
} from './config.js';

let nextId = 1;

export function resetUnitIds() { nextId = 1; }

export function makePlayerUnit(clsKey, x, y) {
  const c = PLAYER_CLASSES[clsKey];
  return {
    id: nextId++, side: 'player', cls: clsKey, name: c.name, title: c.title,
    x, y, hp: c.hp, maxHp: c.hp, dmg: c.dmg, move: c.move, range: c.range,
    speed: c.speed, color: c.color, glyph: c.glyph,
    ability: { ...c.ability }, abilityCd: 0,
    xp: 0, level: 1, hasMoved: false, hasActed: false,
    shielded: false, taunting: false, alive: true,
  };
}

export function makeEnemyUnit(clsKey, x, y, name) {
  const c = ENEMY_CLASSES[clsKey];
  return {
    id: nextId++, side: 'enemy', cls: clsKey, name: name || c.name,
    title: '', x, y, hp: c.hp, maxHp: c.hp, dmg: c.dmg, move: c.move,
    range: c.range, speed: c.speed, color: c.color, glyph: c.glyph,
    ability: { ...c.ability }, abilityCd: 0,
    xp: 0, level: 1, hasMoved: false, hasActed: false,
    shielded: false, taunting: false, alive: true,
  };
}

export function levelForXp(xp) {
  let level = 1;
  for (let i = 1; i < XP_LEVELS.length; i += 1) {
    if (xp >= XP_LEVELS[i]) level = i + 1;
  }
  return level;
}

// Grant XP for a kill. Returns true when the unit leveled up.
export function grantKillXp(unit) {
  unit.xp += XP_PER_KILL;
  const level = levelForXp(unit.xp);
  if (level > unit.level) {
    const gains = level - unit.level;
    unit.level = level;
    unit.maxHp += LEVEL_HP_GAIN * gains;
    unit.dmg += LEVEL_DMG_GAIN * gains;
    unit.hp = Math.min(unit.maxHp, unit.hp + LEVEL_HEAL * gains);
    return true;
  }
  return false;
}

// Ability targeting: which tiles does this ability hit from (x, y)?
// Returns { kind, tiles } where kind is 'self' | 'single' | 'area'.
export function abilityTargets(unit, tx, ty) {
  switch (unit.ability.id) {
    case 'whirlwind':
      return { kind: 'self', tiles: adjacentTiles(unit.x, unit.y) };
    case 'pierce':
      return { kind: 'single', tiles: [{ x: tx, y: ty }] };
    case 'burst':
    case 'hexburst':
    case 'slam':
      return { kind: 'area', tiles: areaTiles(tx, ty) };
    case 'stonewall':
      return { kind: 'self', tiles: [] };
    case 'dash':
      return { kind: 'dash', tiles: [{ x: tx, y: ty }] };
    case 'rake':
    case 'volley':
      return { kind: 'single', tiles: [{ x: tx, y: ty }] };
    default:
      return { kind: 'single', tiles: [{ x: tx, y: ty }] };
  }
}

export function adjacentTiles(x, y) {
  return [
    { x: x + 1, y }, { x: x - 1, y }, { x, y: y + 1 }, { x, y: y - 1 },
  ];
}

export function areaTiles(cx, cy) {
  const out = [];
  for (let dy = -1; dy <= 1; dy += 1) {
    for (let dx = -1; dx <= 1; dx += 1) out.push({ x: cx + dx, y: cy + dy });
  }
  return out;
}

export function manhattan(ax, ay, bx, by) {
  return Math.abs(ax - bx) + Math.abs(ay - by);
}

export function chebyshev(ax, ay, bx, by) {
  return Math.max(Math.abs(ax - bx), Math.abs(ay - by));
}
