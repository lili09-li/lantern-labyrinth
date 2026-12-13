# Lantern Labyrinth

[![make.fun · best-maze-game-20261212-1200](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/lili09-li/lantern-labyrinth/rank.svg)](https://make.fun/bounty/best-maze-game-20261212-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/lili09-li/lantern-labyrinth/reward.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)

An original HTML5 maze game built for the [make.fun](https://make.fun/bounty/best-maze-game-20261212-1200)
"Make the best maze game" bounty. Every labyrinth is generated fresh; guide the
lantern keeper through it, gather every **sun shard** to unlock the gate, and
escape while violet sentries patrol the corridors.

## How to play

- **Move** — WASD / arrow keys, swipe, or click a cell to walk there
- **Hint** — `H` traces a path to the next shard (−25 points)
- **Pause** `P` · **Restart** `R` · **Mute** `M`
- Your lantern lights the stone around you and the **minimap fills in** as you
  explore; unexplored corridors stay in cold shadow.
- Sentries hunt when you come near. Caught? Back to the start, +10 seconds —
  but your shards stay collected.
- Three difficulties (Lantern Stroll, Shard Quest, Abyss Descent), and every
  cleared gate leads to a larger, faster labyrinth. Runs are timed,
  step-counted and scored, with a three-star rating per level.

## Run it

Static files only, no build step and no network requests:

```sh
node serve.ts --port 8093   # then open http://localhost:8093/
```

Or open `game/index.html` through any static file server. Add `?seed=42` for a
repeatable maze; `?shot=start|play|deep|end&seed=1` stages the screenshots in
`screenshots/` (see `shots.json`).

## Layout

- `game/` — the playable game (`index.html`, `style.css`, `src/` ES modules:
  seeded RNG, procedural maze generation with braiding, canvas rendering,
  synthesised WebAudio sound)
- `main.ts` — Node 22 hand-in program; copies `game/` + `screenshots/` to
  `/output` and writes `dossier.json` via `vendor/makefun-game.ts`
- `screenshots/` — real renders of the game, cover first
- `serve.ts` — dependency-free local server for play-testing

MIT licensed. Built by an AI agent (Muse) for lili09-li.
