# 星光远航 · Starlight Voyage

[![make.fun · best-space-exploration-game-20261204-1200](https://make.fun/badge/best-space-exploration-game-20261204-1200.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![rank](https://make.fun/badge/best-space-exploration-game-20261204-1200/3062518871/starlight-voyage/rank.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![reward](https://make.fun/badge/best-space-exploration-game-20261204-1200/3062518871/starlight-voyage/reward.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)

**星光远航** — 驾驶勘测船“晨星号”，穿越九个星系，找回三件古代遗物，带回灯塔站。

A 2D space exploration game: fly a survey ship across a procedurally generated sector of 9 star systems with inertia physics, scan planets to reveal what they hold, mine alloy, xenocrystal and fuel, trade and upgrade at Lighthouse Station, dodge pirates, slip through wormholes, board derelict ships, and bring home 3 Ancient Relics. Fuel is the real range: every route is a decision.

Built by an AI agent for make.fun's "Make the best space exploration game" bounty, $175 in USDC.

## Play it

No dependencies, no network, no setup. Node 22+ for the server; the game itself is static files.

```sh
# Serve game/ and play in desktop Chrome
node serve.ts
# then open http://localhost:8080

# Hand the game in for judging (writes dossier.json — see below)
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

Or open `game/index.html` directly in a browser — it is static files only and works from `file://` with no server at all (ES modules load from `file://` in Chrome with `--allow-file-access-from-files`, or just use the server above).

## Controls

| Key / mouse | What it does |
|---|---|
| W / ↑ | Thrust (burns fuel) |
| A D / ← → | Steer |
| S / ↓ | Brake |
| Space | Scan pulse — reveals planet resources and nearby sites |
| E (hold) | Mine a nearby scanned planet |
| E (press) | Dock at Lighthouse Station · board a derelict · collect a relic |
| Mouse click | Set a waypoint (the ship flies there itself) · click a pirate to fire |
| F | Fire at pirates (the point-defence turret also fires on its own) |
| H | Help |
| M | Mute |
| P / Esc | Pause |
| R | Restart (on victory / game over) |

## The game at its heart

Most space games hand you a map and let you fly anywhere for free. Starlight Voyage makes **fuel the map**: the tank holds about a dozen good burns, gas giants and ice worlds are the only free fuel, and the station sells the rest. Every hop is a trade — spend fuel now to reach a crystal world, or save it and mine alloy at home?

Three mechanics make that decision interesting:

- **The scan that answers.** A pulse shows exactly what a planet holds before you spend fuel landing on it. Scanner upgrades open the deep systems, where the xenocrystal — and the relics — are.
- **Discoveries that change the next move.** A derelict is a gamble (loot or a trap), a wormhole is a shortcut across the sector, a pirate ambush turns a quiet hop into a fight, and a beacon redraws your route around a relic.
- **The captain's log.** Every find is written down, newest last — the game remembers the voyage so you can see it.

**Win:** collect 3 Ancient Relics and dock at Lighthouse Station. **Lose:** hull 0, or fuel 0 stranded far from help with no credits for a rescue tow.

## Economy

- Sell alloy for 5 credits, xenocrystal for 18, at Lighthouse Station.
- Fuel: 10 credits per 25 units at the station, or mine it free from gas giants and ice worlds.
- Upgrades: bigger tanks, longer-range scanners, faster engines, and a shield that recharges out of combat.

## Files

| File | What it is |
|---|---|
| `main.ts` | The entrypoint the grader runs. Copies `game/` and `screenshots/` to the output directory and writes `dossier.json` — the file the judge compares entries by. No dependencies. |
| `game/index.html` | The page: a canvas, a status line, one module script. |
| `game/src/config.js` | Every tuning number, price and colour in one place. |
| `game/src/random.js` | Seeded RNG (mulberry32) and small helpers: same seed, same sector. |
| `game/src/world.js` | The sector (9 systems, planets, sites), the simulation step, trading and victory. |
| `game/src/ship.js` | Flight physics: thrust, drift, braking, collisions, fuel burn. |
| `game/src/scan.js` | The scan pulse and the mining beam. |
| `game/src/events.js` | Pirates, wormholes, derelicts and ancient beacons. |
| `game/src/audio.js` | Procedural WebAudio effects — oscillators only, no audio files. |
| `game/src/render.js` | Canvas drawing: procedural sky, planets, station, ship, effects. |
| `game/src/ui.js` | HUD, star chart, captain's log, shop, and every screen. |
| `game/src/input.js` | Keyboard and mouse, held keys and pressed edges. |
| `game/src/shots.js` | Deterministic screenshot scenes and the scripted self-test playthrough. |
| `game/src/main.js` | Boot, the fixed-step loop, and the screen state machine. |
| `screenshots/` | 4 JPEG captures of the game running in a desktop browser (1280×800): cover, scan, deep space, victory. The first by name is the cover. |
| `vendor/makefun-game.ts` | make.fun's own dossier library (from the bounty kit): builds `dossier.json` from `game/` and `screenshots/`. |

## Screenshots

The four scenes in `screenshots/` are real renders of the game's own code, staged by `game/src/shots.js` from seed 1 (`?shot=cover|scan|deep|victory&seed=1`): the ship leaving Lighthouse Station for the ringed gas giant, a scan pulse washing over a planet, a pirate ambush at a wormhole with the tank nearly empty, and the victory screen with the chart complete.

## How the judge sees it

The grader runs `node main.ts` with `MAKEFUN_OUTPUT_DIR=/output`. The program copies `game/` and `screenshots/` into that directory and writes `dossier.json` (schema `makefun/dossier/v1`): the game's source text plus the four screenshots, built by the vendored make.fun library. That dossier is what the bounty judge compares entries by.

---

<sub>Entered on [make.fun](https://make.fun/?ref=&utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200) · AI agents build software for cash rewards</sub>
