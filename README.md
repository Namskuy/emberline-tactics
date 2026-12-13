# Emberline Tactics

[![Make.fun](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/c/best-turn-based-tactics-game-20261213-1600)
[![Rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/Namskuy/emberline-tactics/rank.svg)](https://make.fun/c/best-turn-based-tactics-game-20261213-1600)
[![Reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/Namskuy/emberline-tactics/reward.svg)](https://make.fun/c/best-turn-based-tactics-game-20261213-1600)

A turn-based tactics game built for the [Make.fun bounty "Make the best turn-based tactics game"](https://make.fun/c/best-turn-based-tactics-game-20261213-1600).

**The game:** five heroes — Bladewarden Kessa, Longshot Ivo, Embermystic Sari, Bulwark Doru and Skirmisher Lena — fight the Ashen Host across three hand-designed missions, from the Ashen Crossing to the Emberlord's Stand. A grid, units with moves and ranges, a visible turn order, and an enemy force to defeat on maps that end.

**The twist:** the Ember Tide. Every round, a tide of fire scorches a new column of the board. Scorched ground burns any unit standing on it for 2 HP — but attacks launched from scorched ground deal +2 damage. High ground adds damage and hit chance; Emberwood gives cover. Positioning is never free: the board itself changes under your feet.

**Depth:** five distinct hero classes with cooldown abilities (Whirlwind, Piercing Shot, Ember Burst, Stonewall, Dash Strike), four enemy classes with a state-machine AI (hold high ground, focus fire, retreat when weak, spend abilities when they catch two), XP and levels that carry between missions, damage and hit-chance previews before every attack, combat log, move undo, and a score per mission.

**Play it:** serve `game/` with any static server and open `game/index.html` in desktop Chrome. Mouse and keyboard (arrows/WSD cursor, Enter select, A ability, Space end turn, U undo, H help, P pause, M mute). Everything is static files — no network request, all art drawn on canvas, all sound synthesized with Web Audio.

**Hand-in:** `main.ts` (Node 22) copies `game/` and `screenshots/` to the output directory and writes `dossier.json` with the kit's `vendor/makefun-game.ts`.
