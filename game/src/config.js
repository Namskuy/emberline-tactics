// Emberline Tactics — game configuration: board, classes, terrain, tide, scoring.
// Every number here is a design decision, not a copy of any other game.

export const BOARD_W = 12;
export const BOARD_H = 9;
export const TILE = 56;
export const BOARD_X = 36;
export const BOARD_Y = 92;
export const CANVAS_W = 1280;
export const CANVAS_H = 800;

// Terrain glyphs used by the hand-designed maps in maps.js.
export const TERRAIN = {
  '.': { name: 'Ashfield',  moveCost: 1, blocks: false, cover: false, high: false },
  'F': { name: 'Emberwood', moveCost: 2, blocks: false, cover: true,  high: false },
  'H': { name: 'High Ground', moveCost: 2, blocks: false, cover: false, high: true },
  'W': { name: 'Cinderwash', moveCost: 99, blocks: true, cover: false, high: false },
  'X': { name: 'Ruined Wall', moveCost: 99, blocks: true, cover: false, high: false },
  'S': { name: 'Scorched',  moveCost: 1, blocks: false, cover: false, high: false },
};

// The Ember Tide: at the start of every round after the first, one new column
// of the board is scorched by the advancing tide. Scorched tiles burn any unit
// standing on them for 2 HP at the end of its side's turn, but a unit standing
// on scorched ground fights ember-charged: +2 damage. Positioning around the
// tide is the game's central twist.
export const TIDE_BURN = 2;
export const TIDE_DAMAGE_BONUS = 2;

// Player classes. Five distinct silhouettes, five different jobs.
export const PLAYER_CLASSES = {
  blade: {
    key: 'blade', name: 'Bladewarden', title: 'Kessa of the First Line',
    move: 4, range: 1, hp: 24, dmg: 7, speed: 5, color: '#e4572e',
    glyph: 'sword',
    ability: { id: 'whirlwind', name: 'Whirlwind', cd: 3,
      desc: 'Strike every adjacent enemy for full damage.' },
  },
  ranger: {
    key: 'ranger', name: 'Longshot', title: 'Ivo the Patient',
    move: 3, range: 4, hp: 16, dmg: 6, speed: 4, color: '#2e86ab',
    glyph: 'bow',
    ability: { id: 'pierce', name: 'Piercing Shot', cd: 3,
      desc: 'One shot that ignores cover and deals +4 damage.' },
  },
  mystic: {
    key: 'mystic', name: 'Embermystic', title: 'Sari Ember-Tongue',
    move: 3, range: 3, hp: 14, dmg: 8, speed: 3, color: '#8e44ad',
    glyph: 'flame',
    ability: { id: 'burst', name: 'Ember Burst', cd: 4,
      desc: 'Blast a 3x3 area for 6 damage to every enemy inside.' },
  },
  bulwark: {
    key: 'bulwark', name: 'Bulwark', title: 'Doru Stone-Back',
    move: 2, range: 1, hp: 34, dmg: 5, speed: 2, color: '#5d6d7e',
    glyph: 'shield',
    ability: { id: 'stonewall', name: 'Stonewall', cd: 3,
      desc: 'Taunt: enemies must target Doru. +4 armor until next turn.' },
  },
  skirmisher: {
    key: 'skirmisher', name: 'Skirmisher', title: 'Lena Quick-Step',
    move: 5, range: 2, hp: 16, dmg: 5, speed: 6, color: '#27ae60',
    glyph: 'dagger',
    ability: { id: 'dash', name: 'Dash Strike', cd: 2,
      desc: 'Move up to 3 extra tiles, then strike for +2 damage.' },
  },
};

// Enemy classes. The Ashen Host: cinders given grudges.
export const ENEMY_CLASSES = {
  ashling: {
    key: 'ashling', name: 'Ashling', move: 3, range: 1, hp: 16, dmg: 4,
    speed: 4, color: '#b03a2e', glyph: 'claw',
    ability: { id: 'rake', name: 'Rake', cd: 3, desc: 'A vicious double swipe.' },
  },
  cinderbow: {
    key: 'cinderbow', name: 'Cinderbow', move: 3, range: 3, hp: 12, dmg: 4,
    speed: 3, color: '#ca6f1e', glyph: 'bow',
    ability: { id: 'volley', name: 'Volley', cd: 4, desc: 'Loose two arrows at once.' },
  },
  hexer: {
    key: 'hexer', name: 'Hexer', move: 2, range: 3, hp: 12, dmg: 6,
    speed: 2, color: '#7d3c98', glyph: 'flame',
    ability: { id: 'hexburst', name: 'Hex Burst', cd: 4,
      desc: 'Detonate a 3x3 burst for 5 damage.' },
  },
  emberlord: {
    key: 'emberlord', name: 'The Emberlord', move: 3, range: 2, hp: 46, dmg: 8,
    speed: 5, color: '#922b21', glyph: 'crown',
    ability: { id: 'slam', name: 'Ember Slam', cd: 3,
      desc: 'Slam the ground: 8 damage in a 3x3 area.' },
  },
};

// Combat math. Hit chance is shown to the player before they confirm.
export const HIT_BASE = 90;
export const HIT_COVER_PENALTY = 15;
export const HIT_HIGHGROUND_BONUS = 10;
export const HIT_LONG_RANGE_PENALTY = 8; // per tile beyond range 2, ranged only
export const HIT_MIN = 25;
export const HIT_MAX = 95;
export const CRIT_CHANCE = 10;
export const CRIT_MULT = 1.5;
export const COVER_DAMAGE_REDUCTION = 2;
export const HIGHGROUND_DAMAGE_BONUS = 2;

// Progression: XP per kill, level thresholds, level-up gains.
export const XP_PER_KILL = 20;
export const XP_LEVELS = [0, 40, 100, 180, 300];
export const LEVEL_HP_GAIN = 3;
export const LEVEL_DMG_GAIN = 1;
export const LEVEL_HEAL = 6;

// Scoring: a mission score rewards winning fast with the squad intact.
export const SCORE_WIN = 1000;
export const SCORE_PER_SURVIVOR = 100;
export const SCORE_PER_HP = 5;
export const SCORE_PER_TURN_SAVED = 25;
export const SCORE_PAR_TURNS = 20;

export const MISSION_COUNT = 3;
