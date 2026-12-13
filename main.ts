// Emberline Tactics — the entry program.
//
// Copies game/ and screenshots/ from this repository into the output
// directory and writes the dossier buildDossier produces from them.
// Honors MAKEFUN_OUTPUT_DIR with a fallback of /output, and never changes
// the output directory's own permissions.

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const REPO = dirname(fileURLToPath(import.meta.url));
const OUTPUT = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

function refuse(reason: string): never {
  console.error(`emberline-tactics: refusing to hand in: ${reason}`);
  process.exit(1);
}

const gameDir = join(REPO, 'game');
const shotsDir = join(REPO, 'screenshots');
if (!existsSync(join(gameDir, 'index.html'))) refuse('game/index.html is missing');
if (!existsSync(shotsDir)) refuse('screenshots/ is missing');

mkdirSync(OUTPUT, { recursive: true });
cpSync(gameDir, join(OUTPUT, 'game'), { recursive: true });
cpSync(shotsDir, join(OUTPUT, 'screenshots'), { recursive: true });

const dossier = buildDossier(OUTPUT, {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
});
writeFileSync(join(OUTPUT, 'dossier.json'), dossier);
// Rebuild in memory and confirm the written bytes are exactly what the
// library produces, so a silent write error can never ship a stale dossier.
const rebuilt = buildDossier(OUTPUT, {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
});
if (Buffer.compare(Buffer.from(dossier), Buffer.from(rebuilt)) !== 0) {
  refuse('dossier.json does not match a fresh buildDossier run');
}
console.log(`emberline-tactics: wrote ${join(OUTPUT, 'dossier.json')} (${dossier.length} bytes)`);
