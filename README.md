# Copper Canyon Rush

[![make.fun](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/c/best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/shiyingusa/racing-game-20261202/rank.svg)](https://make.fun/c/best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/shiyingusa/racing-game-20261202/reward.svg)](https://make.fun/c/best-racing-game-20261202-2000)

A complete, original top-down racing game built for the make.fun
"Make the best racing game" bounty. Race 3 laps around the Copper Canyon
Loop — a canyon circuit with a fast sweeper, a tight hairpin and an S-curve
— against three AI rivals. Brake early for the corners, stay off the sand,
and own the canyon.

[Play more make.fun games](https://make.fun/r/4yvngmf0)

## How to play

- **Goal:** finish 3 laps before Sage, Rio and Nova do. Your position,
  lap, speed, race time and best lap are on screen the whole race.
- **Start:** press Enter or click **START RACE**. A 3-2-1-GO countdown
  launches the field from the checkered start line.
- **Off track:** sand and grass slow you down hard — get back on the
  asphalt quickly. The minimap (bottom right) shows the whole loop and
  every car on it.
- **Wrong way:** if you turn around, a warning tells you to turn back.
- **Finish:** the race-complete screen shows your final time, best lap
  and the full standings. Press **R** to race again instantly.

## Controls

| Key | Action |
| --- | --- |
| ↑ / W | Accelerate |
| ↓ / S | Brake / reverse |
| ← → / A D | Steer |
| Space | Brake |
| R | Restart race |
| P / Esc | Pause |
| M | Sound on / off |
| Mouse | Click the Start / Race Again buttons |

## Running it

No build step, no network: the game is static files under `game/`.

```sh
node serve.ts        # serves game/ at http://localhost:8080
```

Open http://localhost:8080 in a desktop browser and race.

## Structure

- `game/index.html` — the page and canvas
- `game/src/config.js` — track shape, cars, tuning
- `game/src/track.js` — spline track, checkpoints, lap geometry
- `game/src/car.js` — arcade car physics, lap counting, collisions
- `game/src/opponents.js` — AI drivers with rubber-banding
- `game/src/input.js` — keyboard + mouse
- `game/src/audio.js` — WebAudio engine hum, beeps and fanfare
- `game/src/render.js` — track painting, cars, HUD, menus
- `game/src/main.js` — game states, camera, particles, game loop
- `main.ts` — the make.fun hand-in program (writes `dossier.json`)
- `screenshots/` — real renders of the game

## License

MIT — see [LICENSE](LICENSE).
