// SENJA GP — shots: deterministic race states for the entry screenshots.
// ?shot=start  grid + countdown lights
// ?shot=play   mid-race, lap 2, the player P3 in a close pack at speed
// ?shot=end    results table after the finish
// ?seed=N      picks the shuffle; the same seed always gives the same frame.
import { CONFIG } from './config.js';
import { mulberry32 } from './random.js';

function scatterCars(race, track, rng, lapFrac) {
  const n = track.points.length;
  const base = Math.floor(lapFrac * n);
  // Pack the field: player P3, two rivals just ahead, two just behind.
  const offsets = [-120, -70, 0, 55, 130, 210];
  race.cars.forEach((car, i) => {
    const idx = (base + Math.round(offsets[i] / (track.length / n)) + n) % n;
    const pose = track.poseAt(idx);
    const lat = (i % 2 === 0 ? -26 : 26) + (rng() - 0.5) * 18;
    car.placeAt(pose, lat);
    car.sample = idx;
    car._lastSample = idx;
    car.lap = 2;
    car.gate = 1;
    car.speed = 380 + rng() * 120;
    const fwd = Math.cos(pose.angle), rgt = -Math.sin(pose.angle);
    car.vx = fwd * car.speed; car.vy = rgt * car.speed;
    car.progress = 1 + idx / n;
    car.raceTime = 52 + lapFrac * 30;
    car.lapStart = 52 + lapFrac * 30 - 24;
    car.lastLap = 38.4 + rng() * 2;
    car.bestLap = car.lastLap;
  });
  // Rank the pack by progress so the HUD shows P3 for the player.
  race.cars.sort((a, b) => b.progress - a.progress);
  race.cars.forEach((c, i) => { c.position = i + 1; });
  // Player is the third car in the sort order: force its position display.
  const player = race.player;
  player.position = 3;
  race.time = 52 + lapFrac * 30;
}

export function applyShot(race, track, shot, seed) {
  const rng = mulberry32(seed || CONFIG.shots.seed);
  if (shot === 'start') {
    race.startRace();
    race.countdown = 2.6;
    race.countStep = 3;
    return 'start';
  }
  if (shot === 'play') {
    race.startRace();
    race.state = 'racing';
    race.countdown = 0;
    scatterCars(race, track, rng, 0.35);
    // A rival ahead is drifting through the corner: smoke reads in the shot.
    race.cars[1].drifting = true;
    race.cars[1].driftTime = 0.8;
    return 'play';
  }
  if (shot === 'end') {
    race.startRace();
    race.state = 'finished';
    race.time = 132.4;
    const order = [race.cars[1], race.cars[3], race.cars[0], race.cars[2], race.cars[4], race.cars[5]];
    race.results = order.map((c, i) => ({
      isPlayer: c.isPlayer,
      name: c.name || 'RIVAL',
      color: c.color,
      position: i + 1,
      bestLap: 37.2 + i * 0.9,
      finishTime: i === 0 ? 128.4 : 128.4 + i * 1.7,
      laps: 3,
    }));
    const player = race.player;
    player.lap = 3;
    player.position = 2;
    player.bestLap = 38.1;
    player.lastLap = 38.1;
    return 'end';
  }
  return null;
}
