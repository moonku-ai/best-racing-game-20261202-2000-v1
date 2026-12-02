# SENJA GP — Twilight Grand Prix

[![make.fun](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)
[![make.fun rank](https://make.fun/badge/best-racing-game-20261202-2000/moonku-ai/best-racing-game-20261202-2000-v1/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)
[![make.fun reward](https://make.fun/badge/best-racing-game-20261202-2000/moonku-ai/best-racing-game-20261202-2000-v1/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)

A complete top-down arcade racing game, built for the [make.fun bounty "Make the best racing game"](https://make.fun/bounty/best-racing-game-20261202-2000).

Six cars, three laps, one sunset circuit. Brake late into the hairpin, drift the S-curves for a boost, and beat five rivals to the line as the sun goes down over the Senja circuit.

## How to play

- **Drive:** Arrow keys or WASD — up accelerates, down brakes and reverses, left/right steer
- **Drift:** hold Space through a corner, release for a drift boost
- **Race:** 3 laps against 5 rivals. Pass every checkpoint in order or the lap will not count. Grass slows you down; the wall scrapes your speed away
- **Pause:** P or Esc — **Mute:** M
- **Touch:** on-screen steering, gas, brake and drift buttons appear on mobile

## What is in the game

- A recognisable circuit with a start/finish line, hairpin, S-curves and a long straight — lap counter, live positions P1–P6, speed readout in km/h, race timer with last/best laps, and a minimap
- 3 cars with real trade-offs: Ember GT (balanced), Comet F1 (top speed and grip, slow off the line), Dune Rally (rocket acceleration, loves to drift)
- 5 AI rivals that follow the racing line, brake for corners and rubber-band to keep the field close for all three laps
- Countdown start lights, drift smoke, wall sparks, speed lines, camera pull-back with speed, screen shake
- Synthesised Web Audio engine, skid and countdown sounds plus a driving bass loop (no audio files)
- Results table with best laps and finish times; best lap shown on the results screen

## Run it

Open `game/index.html` in a desktop browser (Chrome recommended), or serve this folder and open http://localhost:8080:

```sh
node serve.ts
```

Screenshots are staged from the game's own code: `?shot=play&seed=1` for mid-action gameplay, `?shot=start&seed=1` for the countdown grid, `?shot=end&seed=1` for the results table.

## Tech

Vanilla HTML, CSS and JavaScript only — no libraries, no CDN, no network requests. Fixed-timestep simulation at 60 Hz, Catmull-Rom spline track, seeded RNG for reproducible runs. `main.ts` hands the game in to make.fun's grader by copying `game/` and `screenshots/` to `/output` and writing `dossier.json`.

License: MIT.
