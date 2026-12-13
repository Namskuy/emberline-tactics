# FUNNEL — Emberline Tactics (best-turn-based-tactics-game-20261213-1600)

Bismillah.

## The game

**Emberline Tactics** — an original turn-based tactics game in three missions.
Five heroes (Bladewarden Kessa, Longshot Ivo, Embermystic Sari, Bulwark Doru,
Skirmisher Lena) fight the Ashen Host across hand-designed maps: Ashen
Crossing (a river with one bridge), The Ember Ford (hills and cover), and
Emberlord's Stand (a ruined ring with the boss). A 12x9 grid, units with
moves and ranges, a visible speed-ordered turn queue, damage + hit-chance
preview before every attack, a combat log, move undo, XP and levels that
carry between missions, and a score per mission. Playable offline from
static files, mouse + keyboard, all art canvas-drawn, all sound synthesized
with Web Audio.

## The ONE twist — the Ember Tide

Every round, a tide of fire scorches a new column of the board. Scorched
ground burns any unit standing on it for 2 HP at turn end — but attacks
launched from scorched ground deal +2 damage. The board itself changes under
your feet: the safe ground shrinks, the strong ground hurts, and every round
re-prices every tile. High ground (+2 damage, +10% hit) and Emberwood cover
(−15% enemy hit, −2 damage taken) layer on top of it.

## Dimension beaten vs yesterday's best

Yesterday's best game entry (Best Soccer Game, "Gelora Senja Derby") scored
401 vs winners' 930: a functional but simple game — one pitch, one mode, no
progression. This entry beats it on **depth**: 5 hero classes with cooldown
abilities + 4 enemy classes with a state-machine AI (hold high ground, focus
fire, retreat when weak, spend AoE when it catches two), 3 missions that form
a campaign that ends, XP/levels/score that persist, and a board that changes
every round. The concrete dimension is **feature depth + presentation**: the
screenshots show a full tactics HUD (turn order, unit card with preview,
combat log, terrain legend) rather than a single mechanic.

## What I studied first

- RULES.txt in full (judge criteria 1–5: completeness, depth, feel, look,
  structure).
- research-memory/WINNER-PATTERNS.md + LESSONS.md.
- Best Soccer Game Stage 7 diagnosis: in a big game field, feature depth +
  presentation is the gate — simple one-day games lose by hundreds of points.
  Winners were complete games with deep named systems. This build answers
  that directly: three missions, five classes, a real AI, progression.

## Antigravity — honest note

**No Antigravity verdict exists for this entry.** The parent tested `agy`
once at 23:14 WIB 13 Dec 2026 and it returned 429 RESOURCE_EXHAUSTED
(quota exhausted since 8 Dec, reset ~14 Dec). I did not call `agy` at all,
and did not use Gemini, GLM, or Dahl (retired). The game was judged by me
against the brief and the winner playbook, and this note records that
honestly.

## Test evidence (all real, nothing faked)

- **Headless sims** (`game/src/sim.js`, greedy player policy vs enemy AI,
  8 seeds): mission 1 won 8/8, mission 2 won 5/8, campaign won 1/8
  (seed 3: total score 5935). Wins AND losses are possible; the campaign
  can end in victory and in defeat. The greedy policy is a weak lower
  bound — a human using cover, high ground, taunt and the tide does better.
- **Interactive CDP play test** (`/tmp/emberline-playtest.mjs`, 13 checks,
  ALL PASS): title → mission start via Enter; mouse click selects the
  Skirmisher; mouse move to (10,5); U undoes to (10,7); Space ends the
  turn; round 2 reached with the enemy AI acting; tide scorched a column;
  combat log populated; zero page errors; only local game files requested
  (no network).
- **Screenshots** (`take-shots.mjs`, own script): 4 real headless-Chrome
  renders at 1280x800, each re-rendered a second time and byte-identical:
  1-title.png 57,958 B; 2-battle.png 151,076 B; 3-combat.png 145,598 B;
  4-victory.png 34,189 B. All ≤256 KiB, short side 800px. Visually
  inspected: grid, move/range overlays, turn order, damage preview,
  combat log, and ability blast all readable.
- **main.ts**: run twice with Node 22.21.1 (MAKEFUN_OUTPUT_DIR set),
  dossier.json 603,789 bytes, schema makefun/dossier/v1, sha256
  c93da880590b4848dda549856e560d7f848b0d88507c5d37598259630f58c8a9 —
  byte-identical across both runs. main.ts honors MAKEFUN_OUTPUT_DIR with
  fallback /output and never chmods /output itself.
- **Bugs found and fixed during testing**: import errors for `chebyshev`
  (moved to units.js); turn-order labels overflowing cells (short class
  labels + maxWidth); combat-log lines wrapping over each other (truncate
  with ellipsis); bottom-bar hints clipped at the canvas edge (shortened);
  battle screenshot preview showing an out-of-range target (preview now
  picks a foe inside range); staged mystic landing on a water tile
  (terrain-block check); favicon 404 (inline data-URI icon added).
  Balance: enemy damage lowered and hero HP raised after sims showed
  mission 2 nearly unwinnable; boss HP 52 → 46 after the same evidence.

## Structure (for the judge's outline)

- `game/index.html` — canvas + module entry, inline data-URI favicon.
- `game/src/config.js` — board, classes, terrain, tide, combat math, XP, scoring.
- `game/src/maps.js` — three hand-designed 12x9 missions + validation.
- `game/src/units.js` — unit factory, levels, ability targeting.
- `game/src/state.js` — grid, BFS movement, combat preview/resolution,
  Ember Tide, turn order, undo, mission flow.
- `game/src/ai.js` — enemy AI state machine (hold / focus / retreat / advance / ability).
- `game/src/render.js` — canvas drawing: board, terrain, overlays, units,
  HUD panels, all screens.
- `game/src/input.js` — mouse + keyboard play.
- `game/src/audio.js` — synthesized WebAudio effects.
- `game/src/sim.js` — deterministic headless campaign sim (testing only).
- `game/src/main.js` — bootstrap, enemy-turn stepping, ?shot= scenes.
- `main.ts` — copies game/ + screenshots/ to the output dir, writes
  dossier.json via vendor/makefun-game.ts (copied unchanged from the kit).
- `take-shots.mjs` — the screenshot script (own authoring).
