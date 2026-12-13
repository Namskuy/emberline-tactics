// Emberline Tactics — the three hand-designed missions of the campaign.
// Terrain glyphs: '.' ashfield, 'F' emberwood (cover), 'H' high ground,
// 'W' cinderwash (impassable), 'X' ruined wall (impassable).
// Each map is 12 wide x 9 tall. Every row must be exactly 12 characters.

export const MISSIONS = [
  {
    id: 1,
    name: 'Ashen Crossing',
    brief: 'Cross the Cinderwash and rout the Ashen patrol. The bridge is the only way over — hold it, or be flanked.',
    par: 14,
    rows: [
      '............',
      '..FF....FF..',
      '.....WW.....',
      '.....WW.....',
      '..HH....HH..',
      '.....WW.....',
      '.....WW.....',
      '..FF....FF..',
      '............',
    ],
    playerSpawns: [
      { x: 2, y: 8, cls: 'blade' },
      { x: 4, y: 8, cls: 'ranger' },
      { x: 6, y: 8, cls: 'mystic' },
      { x: 8, y: 8, cls: 'bulwark' },
      { x: 10, y: 7, cls: 'skirmisher' },
    ],
    enemySpawns: [
      { x: 2, y: 0, cls: 'ashling', name: 'Cinder' },
      { x: 5, y: 1, cls: 'ashling', name: 'Soot' },
      { x: 8, y: 0, cls: 'cinderbow', name: 'Ember-Eye' },
      { x: 10, y: 1, cls: 'hexer', name: 'Grimwick' },
    ],
  },
  {
    id: 2,
    name: 'The Ember Ford',
    brief: 'The ford is shallow but the hills are held. Take the high ground — the tide is coming, and scorched earth burns both sides.',
    par: 16,
    rows: [
      '.FF...HH....',
      '..H....FF...',
      '.....WW.....',
      '..FF..WW..FF',
      '......HH....',
      '.....WW.....',
      '..FF....HH..',
      '....FF......',
      '............',
    ],
    playerSpawns: [
      { x: 1, y: 8, cls: 'blade' },
      { x: 3, y: 8, cls: 'ranger' },
      { x: 5, y: 8, cls: 'mystic' },
      { x: 7, y: 8, cls: 'bulwark' },
      { x: 9, y: 8, cls: 'skirmisher' },
    ],
    enemySpawns: [
      { x: 1, y: 0, cls: 'ashling', name: 'Cinder' },
      { x: 4, y: 0, cls: 'ashling', name: 'Soot' },
      { x: 7, y: 0, cls: 'ashling', name: 'Char' },
      { x: 10, y: 1, cls: 'cinderbow', name: 'Ember-Eye' },
      { x: 9, y: 2, cls: 'cinderbow', name: 'Spark-Tooth' },
      { x: 6, y: 1, cls: 'hexer', name: 'Grimwick' },
    ],
  },
  {
    id: 3,
    name: "Emberlord's Stand",
    brief: 'The Emberlord waits in the ruined ring, and the tide will scorch the whole arena before the fight is done. End him, and the emberline dies with him.',
    par: 18,
    rows: [
      '.XX......XX.',
      '..H......H..',
      '.FF..HH..FF.',
      '....XXXX....',
      '..FF....FF..',
      '....XXXX....',
      '..H......H..',
      '.FF......FF.',
      '............',
    ],
    playerSpawns: [
      { x: 2, y: 8, cls: 'blade' },
      { x: 4, y: 8, cls: 'ranger' },
      { x: 6, y: 8, cls: 'mystic' },
      { x: 8, y: 8, cls: 'bulwark' },
      { x: 10, y: 8, cls: 'skirmisher' },
    ],
    enemySpawns: [
      { x: 5, y: 1, cls: 'emberlord', name: 'The Emberlord' },
      { x: 3, y: 1, cls: 'ashling', name: 'Cinder' },
      { x: 8, y: 1, cls: 'ashling', name: 'Soot' },
      { x: 2, y: 2, cls: 'cinderbow', name: 'Ember-Eye' },
      { x: 9, y: 2, cls: 'cinderbow', name: 'Spark-Tooth' },
      { x: 6, y: 3, cls: 'hexer', name: 'Grimwick' },
    ],
  },
];

// Validate a mission's rows at load time so a typo can never ship silently.
export function validateMission(mission) {
  if (mission.rows.length !== 9) throw new Error(`mission ${mission.id}: need 9 rows`);
  for (const row of mission.rows) {
    if (row.length !== 12) throw new Error(`mission ${mission.id}: row "${row}" is not 12 wide`);
    for (const ch of row) {
      if (!'.FHWXS'.includes(ch)) throw new Error(`mission ${mission.id}: bad terrain "${ch}"`);
    }
  }
  return true;
}
for (const m of MISSIONS) validateMission(m);
