// Emberline Tactics — input: mouse and keyboard play for desktop Chrome.
// The game is fully playable either way; keyboard shortcuts mirror the mouse.

import { BOARD_W, BOARD_H, TILE, BOARD_X, BOARD_Y } from './config.js';
import {
  currentUnit, unitAt, moveRange, tilesInRange, attackPreview, resolveAttack,
  resolveAbility, endUnitTurn, pushUndo, undoMove, logLine, checkMissionEnd,
  startMission, createCampaignState,
} from './state.js';
import { abilityTargets, chebyshev } from './units.js';
import { sfx, setMuted, isMuted } from './audio.js';

function tileFromEvent(canvas, event) {
  const rect = canvas.getBoundingClientRect();
  const sx = canvas.width / rect.width;
  const sy = canvas.height / rect.height;
  const px = (event.clientX - rect.left) * sx;
  const py = (event.clientY - rect.top) * sy;
  const tx = Math.floor((px - BOARD_X) / TILE);
  const ty = Math.floor((py - BOARD_Y) / TILE);
  if (tx < 0 || ty < 0 || tx >= BOARD_W || ty >= BOARD_H) return null;
  return { x: tx, y: ty, px, py };
}

function buttonFromEvent(state, event, canvas) {
  const rect = canvas.getBoundingClientRect();
  const px = (event.clientX - rect.left) * (canvas.width / rect.width);
  const py = (event.clientY - rect.top) * (canvas.height / rect.height);
  return (state.buttons || []).find((b) => px >= b.x && px <= b.x + b.w && py >= b.y && py <= b.y + b.h) || null;
}

export function tryMove(state, unit, tx, ty) {
  const range = moveRange(state, unit);
  if (!range.has(`${tx},${ty}`)) {
    state.message = 'That tile is out of reach — blue tiles are where this unit can move.';
    return false;
  }
  pushUndo(state);
  unit.x = tx; unit.y = ty;
  unit.hasMoved = true;
  state.cursor = { x: tx, y: ty };
  state.mode = 'select';
  sfx.move();
  logLine(state, `${unit.name} moves to (${tx}, ${ty}).`);
  return true;
}

export function tryAttack(state, attacker, target) {
  if (!target || target.side === attacker.side) return false;
  if (chebyshev(attacker.x, attacker.y, target.x, target.y) > attacker.range) {
    state.message = `${target.name} is out of range — red outlines show ${attacker.name}'s reach.`;
    return false;
  }
  const preview = attackPreview(state, attacker, target);
  const ev = resolveAttack(state, attacker, target);
  state.lastPreview = { attackerName: attacker.name, targetName: target.name, hit: preview.hit, dmg: preview.dmg, crit: preview.crit, note: ev.text };
  logLine(state, ev.text);
  if (ev.hit) sfx.hit(); else sfx.miss();
  attacker.hasActed = true;
  state.mode = 'select';
  checkMissionEnd(state);
  return true;
}

export function tryAbility(state, user, tx, ty) {
  if (user.abilityCd > 0) {
    state.message = `${user.ability.name} needs ${user.abilityCd} more round(s).`;
    return false;
  }
  const targets = abilityTargets(user, tx, ty);
  if (targets.kind === 'single' || targets.kind === 'dash') {
    const target = unitAt(state, tx, ty);
    if (!target || target.side === user.side) {
      state.message = 'That ability needs an enemy target.';
      return false;
    }
    if (targets.kind === 'single' && chebyshev(user.x, user.y, tx, ty) > user.range + (user.ability.id === 'pierce' ? 0 : 0)) {
      state.message = 'Target is out of ability range.';
      return false;
    }
  }
  const text = resolveAbility(state, user, tx, ty);
  for (const line of text.split('\n')) logLine(state, line);
  sfx.ability();
  user.hasActed = true;
  state.mode = 'select';
  state.pendingAbility = null;
  checkMissionEnd(state);
  return true;
}

export function endCurrentTurn(state) {
  const unit = currentUnit(state);
  if (!unit || unit.side !== 'player') return;
  sfx.turn();
  endUnitTurn(state, unit);
}

function selectAt(state, tx, ty) {
  const unit = unitAt(state, tx, ty);
  const cur = currentUnit(state);
  state.cursor = { x: tx, y: ty };
  if (state.mode === 'ability' && state.pendingAbility && cur) {
    tryAbility(state, cur, tx, ty);
    return;
  }
  if (unit && unit.side === 'player') {
    state.selectedId = unit.id;
    state.mode = 'select';
    sfx.select();
    return;
  }
  if (cur && cur.side === 'player' && !cur.hasActed) {
    if (unit && unit.side === 'enemy') {
      tryAttack(state, cur, unit);
      return;
    }
    if (!cur.hasMoved) {
      tryMove(state, cur, tx, ty);
      return;
    }
  }
  state.selectedId = unit ? unit.id : null;
  state.mode = 'select';
}

function hoverPreview(state, tx, ty) {
  const cur = currentUnit(state);
  if (!cur || cur.side !== 'player' || state.screen !== 'mission') return;
  const target = unitAt(state, tx, ty);
  if (target && target.side === 'enemy'
    && chebyshev(cur.x, cur.y, target.x, target.y) <= cur.range) {
    const preview = attackPreview(state, cur, target);
    state.lastPreview = {
      attackerName: cur.name, targetName: target.name,
      hit: preview.hit, dmg: preview.dmg, crit: preview.crit,
      note: `Range ${preview.dist} · ${target.name} has ${target.hp} HP left. Click to attack.`,
    };
  }
}

export function attachInput(canvas, state) {
  canvas.addEventListener('click', (event) => {
    if (state.screen === 'title') {
      startMission(state, 0, null);
      sfx.select();
      return;
    }
    if (state.screen === 'missionEnd') {
      startMission(state, state.missionIndex + 1, state.squad);
      sfx.select();
      return;
    }
    if (state.screen === 'campaignEnd' || state.screen === 'defeat') {
      const idx = state.screen === 'defeat' ? state.missionIndex : 0;
      const fresh = createCampaignState();
      Object.assign(state, fresh);
      startMission(state, idx, null);
      return;
    }
    if (state.screen !== 'mission' || state.paused) return;
    const btn = buttonFromEvent(state, event, canvas);
    if (btn) {
      if (btn.id === 'end') endCurrentTurn(state);
      else if (btn.id === 'undo') undoMove(state);
      else if (btn.id === 'help') state.showHelp = !state.showHelp;
      else if (btn.id === 'mute') { setMuted(!isMuted()); state.message = isMuted() ? 'Sound off.' : 'Sound on.'; }
      return;
    }
    const tile = tileFromEvent(canvas, event);
    if (!tile) return;
    const cur = currentUnit(state);
    if (!cur || cur.side !== 'player') return;
    selectAt(state, tile.x, tile.y);
  });

  canvas.addEventListener('mousemove', (event) => {
    if (state.screen !== 'mission') return;
    const tile = tileFromEvent(canvas, event);
    if (!tile) return;
    state.cursor = { x: tile.x, y: tile.y };
    state.hover = { x: tile.x, y: tile.y };
    hoverPreview(state, tile.x, tile.y);
  });

  window.addEventListener('keydown', (event) => {
    const key = event.key.toLowerCase();
    if (state.screen === 'title' && (key === 'enter' || key === ' ')) {
      startMission(state, 0, null);
      event.preventDefault();
      return;
    }
    if (state.screen === 'missionEnd' && key === 'enter') {
      startMission(state, state.missionIndex + 1, state.squad);
      return;
    }
    if (state.screen === 'campaignEnd' && key === 'enter') {
      const fresh = createCampaignState();
      Object.assign(state, fresh);
      return;
    }
    if (state.screen === 'defeat' && key === 'enter') {
      const idx = state.missionIndex;
      const fresh = createCampaignState();
      Object.assign(state, fresh);
      startMission(state, idx, null);
      return;
    }
    if (state.screen !== 'mission') return;
    if (key === 'p') { state.paused = !state.paused; return; }
    if (state.paused) return;
    if (key === 'm') { setMuted(!isMuted()); state.message = isMuted() ? 'Sound off.' : 'Sound on.'; return; }
    if (key === 'h') { state.showHelp = !state.showHelp; return; }
    const cur = currentUnit(state);
    if (key === ' ') { endCurrentTurn(state); event.preventDefault(); return; }
    if (key === 'u') { undoMove(state); return; }
    if (key === 'escape') {
      state.mode = 'select'; state.pendingAbility = null; state.selectedId = null;
      return;
    }
    if (key === 'tab') {
      const players = state.units.filter((u) => u.alive && u.side === 'player');
      if (players.length) {
        const idx = players.findIndex((u) => u.id === state.selectedId);
        const next = players[(idx + 1) % players.length];
        state.selectedId = next.id;
        state.cursor = { x: next.x, y: next.y };
        sfx.select();
      }
      event.preventDefault();
      return;
    }
    if (key === 'a' && cur && cur.side === 'player' && !cur.hasActed) {
      if (cur.abilityCd > 0) {
        state.message = `${cur.ability.name} needs ${cur.abilityCd} more round(s).`;
        return;
      }
      state.mode = 'ability';
      state.pendingAbility = cur.ability.id;
      state.message = `${cur.ability.name}: ${cur.ability.desc} — click a target tile.`;
      return;
    }
    const dirs = {
      arrowup: [0, -1], w: [0, -1], arrowdown: [0, 1], s: [0, 1],
      arrowleft: [-1, 0], arrowright: [1, 0], d: [1, 0],
    };
    if (dirs[key]) {
      const [dx, dy] = dirs[key];
      state.cursor.x = Math.max(0, Math.min(BOARD_W - 1, state.cursor.x + dx));
      state.cursor.y = Math.max(0, Math.min(BOARD_H - 1, state.cursor.y + dy));
      hoverPreview(state, state.cursor.x, state.cursor.y);
      event.preventDefault();
      return;
    }
    if (key === 'enter') {
      if (!cur || cur.side !== 'player') return;
      const tile = state.cursor;
      if (state.mode === 'ability' && state.pendingAbility) {
        tryAbility(state, cur, tile.x, tile.y);
        return;
      }
      selectAt(state, tile.x, tile.y);
    }
  });
}
