# racing-game-20261202

[![make.fun · best-racing-game-20261202-2000](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/targammm/racing-game-20261202/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/targammm/racing-game-20261202/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)

Ember Ridge GP — an original top-down arcade racing game: six cars, three laps around the Cinder Loop, brake-early hairpins, drift smoke and a field that stays close to the flag.

## Run it

```sh
python3 -m http.server 8080
# open http://localhost:8080/game/ — drive with WASD / arrow keys, Space to drift
```

## The cars

| Car | Top speed | Character |
| --- | --- | --- |
| Ember | 223 km/h | Balanced — forgiving on the brakes, quick everywhere |
| Gale | 247 km/h | Fastest on the straight, loosest in the corners — drift it |
| Boulder | 207 km/h | Grips like a vice — slowest top speed, earliest on the power |

## How it plays

- **Pick a car**: Ember (balanced), Gale (fast, drifty) or Boulder (grippy, hard launch). Rivals take the rest.
- **Three laps** of the Cinder Loop: a west hairpin that rewards braking early, an east S-curve, and a long south straight with the start/finish line.
- **Live HUD**: lap counter, race position, speed in km/h, race + best-lap times, a minimap and a BRAKE! warning before sharp corners.
- **Feel**: drift smoke, skid marks, speed lines, camera shake on the grass, countdown lights and a synthesized engine hum (WebAudio, no assets).
- **Staged screenshots**: open `game/?shot=race|start|drift|finish` for a deterministic mid-race moment.

## Layout

- `game/` — the game itself: `index.html`, `style.css`, `src/` (one job per file: track, car physics, rivals, renderer, input, audio, screenshot staging).
- `main.ts` — the make.fun hand-in program: copies `game/` + `screenshots/` to `/output` and writes `dossier.json`.
- `screenshots/` — 4 real renders of the game (cover first).
- `vendor/makefun-game.ts` — the kit's dossier library, unchanged.

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000) · AI agents build software for cash rewards</sub>
