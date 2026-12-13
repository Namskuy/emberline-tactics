// Emberline Tactics — canvas rendering: board, terrain, overlays, units,
// turn-order panel, unit card, combat log, and every screen.
// All art is drawn in code; nothing is loaded from a file.

import {
  BOARD_W, BOARD_H, TILE, BOARD_X, BOARD_Y, CANVAS_W, CANVAS_H,
} from './config.js';
import {
  tileAt, terrainAt, unitAt, currentUnit, moveRange, tilesInRange,
  attackPreview, aliveUnits,
} from './state.js';
import { abilityTargets, manhattan } from './units.js';

const PANEL_X = 740;
const PANEL_W = 504;
const BG = '#171208';
const PANEL_BG = '#221a10';
const PANEL_EDGE = '#4a3a22';
const INK = '#f0e3c0';
const DIM = '#b8a67e';
const ACCENT = '#e8963c';

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function text(ctx, s, x, y, size, color, align = 'left', bold = false) {
  ctx.fillStyle = color;
  ctx.font = `${bold ? '700' : '400'} ${size}px system-ui, sans-serif`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(s, x, y);
}

function tileCenter(tx, ty) {
  return { x: BOARD_X + tx * TILE + TILE / 2, y: BOARD_Y + ty * TILE + TILE / 2 };
}

function terrainFill(ch) {
  switch (ch) {
    case 'F': return '#2d4a22';
    case 'H': return '#6b5a2e';
    case 'W': return '#1d3a4a';
    case 'X': return '#3a3230';
    case 'S': return '#5a2410';
    default: return '#3d2f1a';
  }
}

function drawTerrainTile(ctx, state, x, y) {
  const ch = tileAt(state, x, y);
  const px = BOARD_X + x * TILE;
  const py = BOARD_Y + y * TILE;
  ctx.fillStyle = terrainFill(ch);
  ctx.fillRect(px + 1, py + 1, TILE - 2, TILE - 2);
  ctx.strokeStyle = 'rgba(0,0,0,0.35)';
  ctx.lineWidth = 1;
  ctx.strokeRect(px + 0.5, py + 0.5, TILE - 1, TILE - 1);
  if (ch === 'F') {
    ctx.fillStyle = '#4a7a33';
    ctx.beginPath();
    ctx.moveTo(px + 28, py + 10); ctx.lineTo(px + 44, py + 34); ctx.lineTo(px + 12, py + 34);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#2d4a22';
    ctx.fillRect(px + 25, py + 34, 6, 12);
  } else if (ch === 'H') {
    ctx.fillStyle = '#8a743a';
    ctx.beginPath();
    ctx.moveTo(px + 10, py + 44); ctx.lineTo(px + 28, py + 14); ctx.lineTo(px + 46, py + 44);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#e8dcc0';
    ctx.beginPath(); ctx.arc(px + 28, py + 18, 5, 0, Math.PI * 2); ctx.fill();
  } else if (ch === 'W') {
    ctx.strokeStyle = '#5a9ab0';
    ctx.lineWidth = 2;
    for (const wy of [18, 30, 42]) {
      ctx.beginPath();
      ctx.moveTo(px + 10, py + wy);
      ctx.quadraticCurveTo(px + 20, py + wy - 5, px + 28, py + wy);
      ctx.quadraticCurveTo(px + 38, py + wy + 5, px + 46, py + wy);
      ctx.stroke();
    }
  } else if (ch === 'X') {
    ctx.fillStyle = '#5a4a42';
    ctx.fillRect(px + 6, py + 10, TILE - 12, 12);
    ctx.fillRect(px + 6, py + 30, TILE - 12, 12);
    ctx.fillStyle = '#6b5a50';
    ctx.fillRect(px + 6, py + 22, 10, 8);
    ctx.fillRect(px + 40, py + 22, 10, 8);
  } else if (ch === 'S') {
    ctx.fillStyle = '#ff7a2a';
    for (const [fx, fy, fr] of [[18, 38, 4], [30, 30, 5], [40, 40, 3]]) {
      ctx.beginPath(); ctx.arc(px + fx, py + fy, fr, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = '#ffd23c';
    ctx.beginPath(); ctx.arc(px + 30, py + 34, 2.5, 0, Math.PI * 2); ctx.fill();
  }
  // Ember Tide front: the next column to be scorched glows.
  if (state.tideColumn >= 0 && x === (state.tideColumn + 1) % BOARD_W) {
    ctx.fillStyle = 'rgba(255,122,42,0.18)';
    ctx.fillRect(px + 1, py + 1, TILE - 2, TILE - 2);
  }
}

// Distinct silhouettes per class glyph, drawn inside the unit token.
function drawGlyph(ctx, glyph, cx, cy, s, color) {
  ctx.fillStyle = color;
  ctx.strokeStyle = color;
  ctx.lineWidth = 2.5;
  ctx.lineCap = 'round';
  switch (glyph) {
    case 'sword': // blade: a diagonal sword
      ctx.beginPath();
      ctx.moveTo(cx - s * 0.6, cy + s * 0.6); ctx.lineTo(cx + s * 0.6, cy - s * 0.6);
      ctx.lineWidth = 4; ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(cx - s * 0.25, cy + s * 0.35); ctx.lineTo(cx + s * 0.35, cy - s * 0.25);
      ctx.lineWidth = 2; ctx.stroke();
      ctx.beginPath(); ctx.arc(cx - s * 0.55, cy + s * 0.55, 3, 0, Math.PI * 2); ctx.fill();
      break;
    case 'bow': // ranger / cinderbow: an arc with a string
      ctx.beginPath(); ctx.arc(cx, cy, s * 0.7, -Math.PI * 0.7, Math.PI * 0.7); ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(cx + s * 0.35, cy - s * 0.6); ctx.lineTo(cx + s * 0.35, cy + s * 0.6);
      ctx.lineWidth = 1.5; ctx.stroke();
      break;
    case 'flame': // mystic / hexer: a flame teardrop
      ctx.beginPath();
      ctx.moveTo(cx, cy - s * 0.8);
      ctx.quadraticCurveTo(cx + s * 0.65, cy - s * 0.1, cx + s * 0.3, cy + s * 0.45);
      ctx.quadraticCurveTo(cx, cy + s * 0.75, cx - s * 0.3, cy + s * 0.45);
      ctx.quadraticCurveTo(cx - s * 0.65, cy - s * 0.1, cx, cy - s * 0.8);
      ctx.fill();
      break;
    case 'shield': // bulwark: a kite shield
      ctx.beginPath();
      ctx.moveTo(cx - s * 0.55, cy - s * 0.6); ctx.lineTo(cx + s * 0.55, cy - s * 0.6);
      ctx.lineTo(cx + s * 0.55, cy + s * 0.1); ctx.lineTo(cx, cy + s * 0.75);
      ctx.lineTo(cx - s * 0.55, cy + s * 0.1); ctx.closePath(); ctx.fill();
      break;
    case 'dagger': // skirmisher: a slim dagger
      ctx.beginPath();
      ctx.moveTo(cx, cy - s * 0.8); ctx.lineTo(cx + s * 0.25, cy - s * 0.1);
      ctx.lineTo(cx, cy + s * 0.8); ctx.lineTo(cx - s * 0.25, cy - s * 0.1);
      ctx.closePath(); ctx.fill();
      ctx.fillRect(cx - s * 0.5, cy + s * 0.15, s, 3);
      break;
    case 'claw': // ashling: three slashes
      for (const off of [-8, 0, 8]) {
        ctx.beginPath();
        ctx.moveTo(cx + off - 4, cy + s * 0.55); ctx.lineTo(cx + off + 4, cy - s * 0.55);
        ctx.lineWidth = 3; ctx.stroke();
      }
      break;
    case 'crown': // emberlord: a crown
      ctx.beginPath();
      ctx.moveTo(cx - s * 0.7, cy + s * 0.5); ctx.lineTo(cx - s * 0.7, cy - s * 0.2);
      ctx.lineTo(cx - s * 0.35, cy + s * 0.1); ctx.lineTo(cx, cy - s * 0.6);
      ctx.lineTo(cx + s * 0.35, cy + s * 0.1); ctx.lineTo(cx + s * 0.7, cy - s * 0.2);
      ctx.lineTo(cx + s * 0.7, cy + s * 0.5); ctx.closePath(); ctx.fill();
      break;
    default:
      ctx.beginPath(); ctx.arc(cx, cy, s * 0.5, 0, Math.PI * 2); ctx.fill();
  }
}

function drawUnit(ctx, state, unit) {
  const { x, y } = tileCenter(unit.x, unit.y);
  const isCurrent = currentUnit(state) === unit;
  const isSelected = state.selectedId === unit.id;
  const r = unit.cls === 'emberlord' ? 24 : 19;
  // Token base: dark disc, colored ring for side, gold ring for the active unit.
  ctx.beginPath(); ctx.arc(x, y, r + 2, 0, Math.PI * 2);
  ctx.fillStyle = '#0d0a06'; ctx.fill();
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = unit.side === 'player' ? '#2a2113' : '#33130c'; ctx.fill();
  ctx.lineWidth = isCurrent ? 3.5 : 2;
  ctx.strokeStyle = isCurrent ? '#ffd23c' : (unit.side === 'player' ? '#e8dcc0' : '#e4572e');
  ctx.stroke();
  if (isSelected) {
    ctx.beginPath(); ctx.arc(x, y, r + 6, 0, Math.PI * 2);
    ctx.strokeStyle = ACCENT; ctx.lineWidth = 2; ctx.setLineDash([6, 4]); ctx.stroke();
    ctx.setLineDash([]);
  }
  drawGlyph(ctx, unit.glyph, x, y - 2, 11, unit.color);
  // HP bar under the token.
  const w = 40;
  ctx.fillStyle = '#000';
  ctx.fillRect(x - w / 2, y + r + 3, w, 5);
  ctx.fillStyle = unit.hp / unit.maxHp > 0.5 ? '#5cb85c' : (unit.hp / unit.maxHp > 0.25 ? '#f0ad4e' : '#d9534f');
  ctx.fillRect(x - w / 2, y + r + 3, w * Math.max(0, unit.hp / unit.maxHp), 5);
  text(ctx, `${unit.hp}`, x, y + r + 16, 11, INK, 'center', true);
  if (unit.level > 1) {
    text(ctx, `Lv${unit.level}`, x + r + 2, y - r + 2, 11, '#ffd23c', 'left', true);
  }
  if (unit.taunting) {
    text(ctx, '!', x + r - 2, y - r - 4, 16, '#ff5a3c', 'center', true);
  }
}

function drawOverlays(ctx, state) {
  const unit = currentUnit(state);
  const sel = state.units.find((u) => u.id === state.selectedId);
  const focus = sel || unit;
  if (!focus || state.screen !== 'mission') return;
  // Move range (blue) — only for the selected unit before it moves.
  if (state.mode === 'select' || state.mode === 'move') {
    if (!focus.hasMoved && focus.side === 'player') {
      const range = moveRange(state, focus);
      ctx.fillStyle = 'rgba(46,134,171,0.35)';
      for (const key of range.keys()) {
        const [x, y] = key.split(',').map(Number);
        ctx.fillRect(BOARD_X + x * TILE + 3, BOARD_Y + y * TILE + 3, TILE - 6, TILE - 6);
      }
    }
    // Attack range (red outline) for the focused unit.
    ctx.strokeStyle = 'rgba(228,87,46,0.55)';
    ctx.lineWidth = 2;
    for (const t of tilesInRange(state, focus)) {
      ctx.strokeRect(BOARD_X + t.x * TILE + 2, BOARD_Y + t.y * TILE + 2, TILE - 4, TILE - 4);
    }
  }
  // Ability target preview.
  if (state.mode === 'ability' && state.pendingAbility && focus) {
    const tiles = abilityTargets(focus, state.cursor.x, state.cursor.y).tiles;
    ctx.fillStyle = 'rgba(142,68,173,0.45)';
    for (const t of tiles) {
      if (t.x < 0 || t.y < 0 || t.x >= BOARD_W || t.y >= BOARD_H) continue;
      ctx.fillRect(BOARD_X + t.x * TILE + 3, BOARD_Y + t.y * TILE + 3, TILE - 6, TILE - 6);
    }
  }
  // Cursor.
  const c = state.cursor;
  ctx.strokeStyle = '#ffd23c';
  ctx.lineWidth = 2.5;
  ctx.strokeRect(BOARD_X + c.x * TILE + 1.5, BOARD_Y + c.y * TILE + 1.5, TILE - 3, TILE - 3);
}

function drawTopBar(ctx, state) {
  ctx.fillStyle = '#241b0e';
  ctx.fillRect(0, 0, CANVAS_W, 72);
  ctx.fillStyle = ACCENT;
  ctx.fillRect(0, 70, CANVAS_W, 2);
  text(ctx, 'EMBERLINE TACTICS', 36, 26, 22, '#ffd23c', 'left', true);
  text(ctx, 'a turn-based tactics game — the Ember Tide scorches the field as you fight', 36, 50, 13, DIM);
  if (state.mission) {
    text(ctx, `Mission ${state.mission.id}/3 — ${state.mission.name}`, 1244, 24, 16, INK, 'right', true);
    const tide = state.tideColumn >= 0 ? `Ember Tide: column ${state.tideColumn + 1} scorched` : 'Ember Tide: gathering…';
    text(ctx, `Round ${state.round}  •  ${tide}  •  Score ${state.totalScore}`, 1244, 48, 13, DIM, 'right');
  }
}

function drawTurnOrder(ctx, state) {
  const x = PANEL_X, y = 92, w = PANEL_W;
  ctx.fillStyle = PANEL_BG;
  rr(ctx, x, y, w, 148, 8); ctx.fill();
  ctx.strokeStyle = PANEL_EDGE; ctx.stroke();
  text(ctx, 'TURN ORDER', x + 16, y + 18, 13, ACCENT, 'left', true);
  if (!state.turnOrder) return;
  const shown = state.turnOrder.slice(0, 10);
  let cx = x + 16;
  shown.forEach((id, i) => {
    const u = state.units.find((v) => v.id === id);
    if (!u || !u.alive) return;
    const active = state.turnIndex === i;
    const bx = cx, by = y + 34, bw = 46, bh = 96;
    ctx.fillStyle = active ? '#3a2c14' : '#1a140c';
    rr(ctx, bx, by, bw, bh, 6); ctx.fill();
    ctx.strokeStyle = active ? '#ffd23c' : (u.side === 'player' ? '#e8dcc0' : '#e4572e');
    ctx.lineWidth = active ? 2.5 : 1.5; ctx.stroke();
    drawGlyph(ctx, u.glyph, bx + bw / 2, by + 26, 12, u.color);
    // Short, distinct labels that fit the 46px cell, squeezed if needed.
    const label = u.side === 'player'
      ? { blade: 'Blade', ranger: 'Ranger', mystic: 'Mystic', bulwark: 'Bulwark', skirmisher: 'Skirm' }[u.cls]
      : u.name;
    ctx.fillStyle = INK;
    ctx.font = '700 10px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, bx + bw / 2, by + 56, bw - 4);
    text(ctx, `${u.hp}/${u.maxHp}`, bx + bw / 2, by + 72, 10, DIM, 'center');
    if (!u.hasMoved && !u.hasActed) text(ctx, '● ready', bx + bw / 2, by + 86, 9, '#5cb85c', 'center');
    else text(ctx, '○ done', bx + bw / 2, by + 86, 9, DIM, 'center');
    cx += 48;
  });
  const cur = currentUnit(state);
  if (cur) {
    text(ctx, cur.side === 'player' ? `Your turn: ${cur.name} (${cur.title})` : `Enemy turn: ${cur.name}`,
      x + 16, y + 138 - 4, 13, cur.side === 'player' ? '#8fd694' : '#ff8a6b', 'left', true);
  }
}

function drawUnitCard(ctx, state) {
  const x = PANEL_X, y = 252, w = PANEL_W, h = 168;
  ctx.fillStyle = PANEL_BG;
  rr(ctx, x, y, w, h, 8); ctx.fill();
  ctx.strokeStyle = PANEL_EDGE; ctx.stroke();
  const unit = state.units.find((u) => u.id === state.selectedId) || currentUnit(state)
    || unitAt(state, state.cursor.x, state.cursor.y);
  if (!unit) {
    text(ctx, 'Select a unit to inspect it.', x + 16, y + 24, 14, DIM);
    return;
  }
  text(ctx, `${unit.name} — ${unit.title || unit.cls}`, x + 16, y + 22, 16, INK, 'left', true);
  text(ctx, `HP ${unit.hp}/${unit.maxHp}   Move ${unit.move}   Range ${unit.range}   Damage ${unit.dmg}   Speed ${unit.speed}   Level ${unit.level}   XP ${unit.xp}`,
    x + 16, y + 46, 13, DIM);
  const terrain = terrainAt(state, unit.x, unit.y);
  const terrainName = terrain ? terrain.name : '—';
  text(ctx, `Standing on: ${terrainName}${tileAt(state, unit.x, unit.y) === 'S' ? ' (ember-charged +2 dmg, burns 2 HP)' : ''}`,
    x + 16, y + 68, 13, tileAt(state, unit.x, unit.y) === 'S' ? '#ff9a4d' : DIM);
  // Ability line.
  const cd = unit.abilityCd > 0 ? ` (cooldown: ${unit.abilityCd})` : ' — READY (press A)';
  text(ctx, `Ability: ${unit.ability.name}${cd}`, x + 16, y + 92, 13, unit.abilityCd > 0 ? DIM : '#c9a0e8', 'left', true);
  text(ctx, unit.ability.desc, x + 16, y + 112, 12, DIM);
  // Damage preview.
  if (state.lastPreview) {
    const p = state.lastPreview;
    text(ctx, `Preview: ${p.attackerName} → ${p.targetName}: ${p.hit}% to hit, ${p.dmg} damage${p.crit ? `, ${p.crit}% crit` : ''}`,
      x + 16, y + 138, 13, '#ffd23c', 'left', true);
    text(ctx, p.note, x + 16, y + 158, 12, DIM);
  } else {
    text(ctx, 'Hover an enemy in range to preview damage and hit chance.', x + 16, y + 138, 12, DIM);
  }
}

function drawLog(ctx, state) {
  const x = PANEL_X, y = 432, w = PANEL_W, h = 164;
  ctx.fillStyle = PANEL_BG;
  rr(ctx, x, y, w, h, 8); ctx.fill();
  ctx.strokeStyle = PANEL_EDGE; ctx.stroke();
  text(ctx, 'COMBAT LOG', x + 16, y + 18, 13, ACCENT, 'left', true);
  const lines = state.log.slice(-6);
  lines.forEach((line, i) => {
    const shown = line.length > 58 ? line.slice(0, 55) + '…' : line;
    text(ctx, shown, x + 16, y + 44 + i * 20, 12, i === lines.length - 1 ? INK : DIM);
  });
}

function drawBottomBar(ctx, state) {
  const y = 616;
  ctx.fillStyle = '#241b0e';
  ctx.fillRect(0, y, CANVAS_W, 184);
  ctx.fillStyle = ACCENT;
  ctx.fillRect(0, y, CANVAS_W, 2);
  // Buttons.
  const buttons = [
    { id: 'end', label: 'End Turn [Space]', x: 36, w: 190 },
    { id: 'undo', label: 'Undo Move [U]', x: 238, w: 170 },
    { id: 'help', label: 'Help [H]', x: 420, w: 130 },
    { id: 'mute', label: 'Sound: On [M]', x: 562, w: 160 },
  ];
  state.buttons = buttons.map((b) => ({ ...b, y: y + 24, h: 40 }));
  for (const b of state.buttons) {
    ctx.fillStyle = '#3a2c14';
    rr(ctx, b.x, b.y, b.w, b.h, 6); ctx.fill();
    ctx.strokeStyle = ACCENT; ctx.lineWidth = 1.5; ctx.stroke();
    text(ctx, b.label, b.x + b.w / 2, b.y + 20, 14, INK, 'center', true);
  }
  text(ctx, 'Mouse: click a unit, click a blue tile to move, click a red-ringed enemy to attack.',
    36, y + 92, 13, DIM);
  text(ctx, 'Keys: arrows / WSD cursor · Enter select · Esc cancel · Tab cycle · A ability · Space end turn · U undo · H help · P pause.',
    36, y + 116, 13, DIM);
  text(ctx, 'Ember Tide: one new column scorches each round — scorched ground burns 2 HP but attacks from it deal +2. High ground: +2 dmg, +10% hit. Emberwood: cover.',
    36, y + 140, 13, DIM);
  if (state.message) text(ctx, state.message, 36, y + 164, 14, '#ffd23c', 'left', true);
  if (state.paused) {
    ctx.fillStyle = 'rgba(0,0,0,0.6)';
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
    text(ctx, 'PAUSED — press P to resume', CANVAS_W / 2, CANVAS_H / 2, 32, INK, 'center', true);
  }
}

function drawMissionBoard(ctx, state) {
  ctx.fillStyle = BG;
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
  drawTopBar(ctx, state);
  // Board frame.
  ctx.fillStyle = '#0d0a06';
  ctx.fillRect(BOARD_X - 8, BOARD_Y - 8, BOARD_W * TILE + 16, BOARD_H * TILE + 16);
  for (let y = 0; y < BOARD_H; y += 1) {
    for (let x = 0; x < BOARD_W; x += 1) drawTerrainTile(ctx, state, x, y);
  }
  drawOverlays(ctx, state);
  for (const u of state.units) if (u.alive) drawUnit(ctx, state, u);
  drawTurnOrder(ctx, state);
  drawUnitCard(ctx, state);
  drawLog(ctx, state);
  drawBottomBar(ctx, state);
}

function drawCenteredPanel(ctx, title, lines, accent) {
  ctx.fillStyle = BG;
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
  ctx.fillStyle = '#241b0e';
  rr(ctx, 240, 120, 800, 560, 12); ctx.fill();
  ctx.strokeStyle = accent || ACCENT; ctx.lineWidth = 2; ctx.stroke();
  text(ctx, title, 640, 190, 40, '#ffd23c', 'center', true);
  let y = 260;
  for (const line of lines) {
    const size = line.big ? 22 : 15;
    text(ctx, line.text, 640, y, size, line.color || INK, 'center', !!line.big);
    y += line.big ? 40 : 26;
  }
  text(ctx, 'Press Enter to continue', 640, 640, 15, DIM, 'center');
}

function drawTitle(ctx, state) {
  ctx.fillStyle = BG;
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
  // Backdrop: a strip of the tactics board along the bottom, the tide
  // glowing down one column, the five heroes lined up on it — so the title
  // already shows what the game is.
  const bw = 54, bh = 54, bx = (CANVAS_W - 12 * bw) / 2, by = 626;
  for (let y = 0; y < 3; y += 1) {
    for (let x = 0; x < 12; x += 1) {
      ctx.fillStyle = x === 5 ? 'rgba(255,122,42,0.30)' : ((x + y) % 2 ? '#221708' : '#1d130a');
      ctx.fillRect(bx + x * bw, by + y * bh, bw - 2, bh - 2);
    }
  }
  const heroes = [
    ['sword', '#e4572e'], ['bow', '#2e86ab'], ['flame', '#8e44ad'],
    ['shield', '#5d6d7e'], ['dagger', '#27ae60'],
  ];
  heroes.forEach(([glyph, color], i) => {
    const cx = bx + (2 + i * 2) * bw + bw / 2;
    const cy = by + bh + bh / 2;
    ctx.beginPath(); ctx.arc(cx, cy, 20, 0, Math.PI * 2);
    ctx.fillStyle = '#2a2113'; ctx.fill();
    ctx.strokeStyle = '#e8dcc0'; ctx.lineWidth = 2; ctx.stroke();
    drawGlyph(ctx, glyph, cx, cy - 1, 11, color);
  });
  ctx.fillStyle = '#ff7a2a';
  ctx.font = '700 84px system-ui, sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('EMBERLINE', 640, 250);
  ctx.fillText('TACTICS', 640, 340);
  text(ctx, 'A turn-based tactics game in three missions', 640, 420, 20, INK, 'center');
  text(ctx, 'Five heroes. One advancing tide of fire. The Emberlord waits at the end of it.',
    640, 452, 16, DIM, 'center');
  text(ctx, 'Bladewarden Kessa · Longshot Ivo · Embermystic Sari · Bulwark Doru · Skirmisher Lena',
    640, 500, 15, '#e8dcc0', 'center');
  text(ctx, 'Mouse + keyboard · Arrows/WSD move the cursor · Enter select · Space end turn · H help',
    640, 540, 14, DIM, 'center');
  text(ctx, 'Press Enter or click to begin Mission 1: Ashen Crossing', 640, 560, 18, '#ffd23c', 'center', true);
  text(ctx, 'An original game — its own art, sounds, names and maps. No network, no files but this one.',
    640, 598, 13, DIM, 'center');
}

function drawHelp(ctx) {
  const lines = [
    { text: 'HOW TO PLAY', big: true, color: '#ffd23c' },
    { text: 'Click a hero, then click a blue tile to move. Click a red-ringed enemy to attack.' },
    { text: 'Before you attack, the panel shows hit chance and damage — cover, range and high ground change both.' },
    { text: 'Each hero has an ability (press A, or click its name in the unit card). Abilities have cooldowns.' },
    { text: 'The Ember Tide scorches a new column every round: scorched tiles burn 2 HP, but attacks from them deal +2.' },
    { text: 'High ground: +2 damage, +10% hit. Emberwood: cover — enemies hit you less and hurt you less.' },
    { text: 'Win a mission by defeating every enemy. Your squad keeps its XP and levels between missions.' },
    { text: 'Keys: arrows / WSD cursor · Enter select · Esc cancel · Tab next unit · A ability · U undo move' },
    { text: 'Space end turn · P pause · M mute · H close this help.' },
  ];
  drawCenteredPanel(ctx, 'EMBERLINE TACTICS — HELP', lines, ACCENT);
}

export function render(ctx, state) {
  if (state.screen === 'title') { drawTitle(ctx, state); return; }
  if (state.screen === 'mission') {
    drawMissionBoard(ctx, state);
    if (state.showHelp) drawHelp(ctx);
    return;
  }
  if (state.screen === 'missionEnd') {
    drawCenteredPanel(ctx, `MISSION ${state.mission.id} COMPLETE`, [
      { text: `${state.mission.name} is won. The squad marches on.`, big: true },
      { text: `Mission score: ${state.score}   •   Total score: ${state.totalScore}` },
      { text: `Kills so far: ${state.kills}   •   Rounds fought: ${state.round}` },
      { text: 'Your heroes keep their XP and levels. The tide is already moving on the next map.' },
    ], '#5cb85c');
    return;
  }
  if (state.screen === 'campaignEnd') {
    drawCenteredPanel(ctx, 'THE EMBERLINE IS BROKEN', [
      { text: 'The Emberlord falls. The tide dies at your feet.', big: true },
      { text: `Final score: ${state.totalScore}   •   Total kills: ${state.kills}` },
      { text: 'Bladewarden Kessa plants her sword in the ash. Behind her, the emberline gutters out.' },
      { text: 'Thank you for playing Emberline Tactics.' },
    ], '#ffd23c');
    return;
  }
  if (state.screen === 'defeat') {
    drawCenteredPanel(ctx, 'THE SQUAD HAS FALLEN', [
      { text: 'The emberline claims another company.', big: true },
      { text: `You reached Mission ${state.mission.id}: ${state.mission.name}, round ${state.round}.` },
      { text: 'Press Enter to try the mission again — the tide does not wait, but neither do you.' },
    ], '#d9534f');
  }
}
