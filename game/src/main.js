// Emberline Tactics — bootstrap: canvas loop, enemy-turn stepping, and the
// deterministic ?shot= scenes the screenshot script renders.

import {
  createCampaignState, startMission, currentUnit, logLine, makeRng,
  attackPreview, endUnitTurn, buildTurnOrder, terrainAt,
} from './state.js';
import { runEnemyTurn } from './ai.js';
import { render } from './render.js';
import { attachInput, tryMove, tryAttack } from './input.js';
import { unitAt } from './state.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const state = createCampaignState();
attachInput(canvas, state);

// Collect page errors so the screenshot script can prove a clean run.
window.__pageErrors = [];
window.addEventListener('error', (event) => {
  window.__pageErrors.push(String(event.message || event.error || 'error'));
});

// Move a unit and end its turn the honest way: only when it is the current
// unit. Used by the scripted screenshot scenes, not by live play.
function scriptedAct(unit, tx, ty) {
  const cur = currentUnit(state);
  if (cur !== unit) return false;
  if (!tryMove(state, unit, tx, ty)) return false;
  endUnitTurn(state, unit);
  return true;
}

// Deterministic screenshot scenes, driven by ?shot=title|battle|combat|victory.
// Each scene sets the game to a fixed, readable state and then flags ready.
function setupShotScene(scene) {
  state.rng = makeRng(777);
  if (scene === 'title') {
    state.screen = 'title';
  } else if (scene === 'battle') {
    startMission(state, 1, null);
    // Mid-battle: stage the board by moving each hero in turn order, letting
    // the enemy advance, then leave the mystic selected with her move and
    // attack ranges visible and a damage preview in the unit card.
    const byName = (n) => state.units.find((u) => u.name === n);
    const plan = new Map([
      ['Skirmisher', [8, 5]], ['Bladewarden', [4, 6]], ['Longshot', [5, 6]],
      ['Embermystic', [6, 6]], ['Bulwark', [7, 6]],
    ]);
    const done = new Set();
    let guard = 0;
    // Play through the queue until every hero has taken the planned step and
    // the enemies have answered, i.e. round 2 has begun.
    while (guard < 40) {
      const cur = currentUnit(state);
      if (!cur) break;
      if (cur.side === 'enemy') { runEnemyTurn(state, cur); guard += 1; continue; }
      const step = plan.get(cur.name);
      if (step && !done.has(cur.name)) {
        done.add(cur.name);
        if (!scriptedAct(cur, step[0], step[1])) endUnitTurn(state, cur);
      } else {
        endUnitTurn(state, cur);
      }
      guard += 1;
      if (state.round >= 2 && done.size === plan.size) break;
    }
    // Round 2 has begun: the tide scorched column 1. Force the current unit
    // to the mystic for a readable overlay.
    const mystic = byName('Embermystic');
    const idx = state.turnOrder.indexOf(mystic.id);
    if (idx >= 0) state.turnIndex = idx;
    state.selectedId = mystic.id;
    state.cursor = { x: mystic.x, y: mystic.y };
    // Preview against the nearest enemy inside the mystic's range, so the
    // shown hit chance is one the player could actually act on.
    const foes = state.units.filter((u) => u.side === 'enemy' && u.alive);
    foes.sort((a, b) => Math.abs(a.x - mystic.x) + Math.abs(a.y - mystic.y)
      - (Math.abs(b.x - mystic.x) + Math.abs(b.y - mystic.y)));
    let foe = foes.find((f) => Math.max(Math.abs(f.x - mystic.x), Math.abs(f.y - mystic.y)) <= mystic.range);
    if (!foe && foes[0]) {
      foe = foes[0];
      // Step the mystic to a free tile within range of that enemy.
      const spots = [
        { x: foe.x, y: foe.y + 2 }, { x: foe.x, y: foe.y - 2 },
        { x: foe.x + 2, y: foe.y }, { x: foe.x - 2, y: foe.y },
      ];
      for (const s of spots) {
        if (s.x < 0 || s.y < 0 || s.x > 11 || s.y > 8) continue;
        if (state.units.some((u) => u.alive && u.x === s.x && u.y === s.y)) continue;
        const terrain = terrainAt(state, s.x, s.y);
        if (!terrain || terrain.blocks) continue;
        mystic.x = s.x; mystic.y = s.y;
        break;
      }
      state.cursor = { x: mystic.x, y: mystic.y };
    }
    if (foe) {
      const preview = attackPreview(state, mystic, foe);
      state.lastPreview = {
        attackerName: mystic.name, targetName: foe.name,
        hit: preview.hit, dmg: preview.dmg, crit: preview.crit,
        note: `Range ${preview.dist} · ${foe.name} has ${foe.hp} HP left. Click to attack.`,
      };
    }
    state.message = 'Mid-battle: the squad crossed the ford. The Ember Tide scorches column 1.';
  } else if (scene === 'combat') {
    startMission(state, 2, null);
    // Stage an ability moment: the mystic's Ember Burst over two enemies,
    // with the tide already scorching the arena's second column.
    const sari = state.units.find((u) => u.name === 'Embermystic');
    const kessa = state.units.find((u) => u.name === 'Bladewarden');
    sari.x = 5; sari.y = 4;
    kessa.x = 4; kessa.y = 3;
    const cinder = state.units.find((u) => u.name === 'Cinder');
    const soot = state.units.find((u) => u.name === 'Soot');
    if (cinder) { cinder.x = 6; cinder.y = 3; }
    if (soot) { soot.x = 7; soot.y = 4; }
    state.round = 3;
    state.tideColumn = 1;
    for (let y = 0; y < 9; y += 1) state.mission.grid[y][1] = 'S';
    const idx = state.turnOrder.indexOf(sari.id);
    if (idx >= 0) state.turnIndex = idx;
    state.selectedId = sari.id;
    state.cursor = { x: 6, y: 4 };
    state.mode = 'ability';
    state.pendingAbility = 'burst';
    state.lastPreview = {
      attackerName: 'Embermystic Sari', targetName: 'Cinder + Soot',
      hit: 100, dmg: 6, crit: 10,
      note: 'Ember Burst: 6 damage to every enemy in the 3x3 blast. Click to cast.',
    };
    logLine(state, 'Sari Ember-Tongue raises her hands — the air itself catches fire.');
    logLine(state, 'Cinder advances to (6, 3). Soot advances to (7, 4).');
    logLine(state, 'Round 3: the Ember Tide scorches column 2. Scorched ground burns — but it empowers attacks.');
    state.message = 'Ember Burst armed: a 3x3 blast catches Cinder and Soot.';
  } else if (scene === 'victory') {
    startMission(state, 2, null);
    for (const u of state.units) {
      if (u.side === 'enemy') { u.alive = false; u.hp = 0; }
    }
    state.score = 1840;
    state.totalScore = 5120;
    state.kills = 17;
    state.round = 11;
    state.screen = 'campaignEnd';
    logLine(state, 'Victory! Mission score 1840.');
  }
  window.__shotReady = true;
}

// The game loop: render every frame; step enemy turns on a short delay so
// the player can watch the board change.
let aiTimer = 0;
let lastTick = 0;
function loop(t) {
  const dt = Math.min(100, t - lastTick);
  lastTick = t;
  if (state.screen === 'mission' && !state.paused) {
    const cur = currentUnit(state);
    if (cur && cur.side === 'enemy') {
      aiTimer += dt;
      if (aiTimer > 450) {
        aiTimer = 0;
        runEnemyTurn(state, cur);
      }
    } else {
      aiTimer = 0;
    }
  }
  render(ctx, state);
  requestAnimationFrame(loop);
}

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
if (shot) {
  setupShotScene(shot);
} else {
  window.__shotReady = true;
}
window.__game = { state, tryMove, tryAttack, unitAt, currentUnit, buildTurnOrder };
requestAnimationFrame(loop);
