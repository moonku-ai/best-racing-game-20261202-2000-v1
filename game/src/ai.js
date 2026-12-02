// SENJA GP — ai: rival drivers follow the racing line and each other.
// They brake for corners (target speed from curvature), hold a personal
// offset off the centreline, and rubber-band to keep the field close:
// a rival far ahead of the player eases off, one far behind pushes harder.
import { CONFIG } from './config.js';
import { angleDiff, clamp } from './random.js';

export function makeRival(spec, color, skill) {
  return { spec, color, skill, wobble: (Math.random() - 0.5) * 2 };
}

export function aiInput(car, track, player, rng) {
  const P = CONFIG.ai;
  const look = P.lookahead + Math.abs(car.speed) * 0.35;
  const ahead = track.pointAhead(car.sample, look);
  // Personal racing line: offset from centre, eased by the corner.
  const latOffset = car._lineOffset ?? 0;
  const targetLat = (car._lane ?? 0) * 34;
  car._lineOffset = latOffset + (targetLat - latOffset) * 0.02;
  const nx = -Math.sin(ahead.angle), ny = Math.cos(ahead.angle);
  const tx = ahead.x + nx * car._lineOffset;
  const ty = ahead.y + ny * car._lineOffset;
  const desired = Math.atan2(ty - car.y, tx - car.x);
  const steer = clamp(angleDiff(car.angle, desired) * 3.0, -1, 1);

  // Corner speed from the curvature a little ahead, scaled by skill.
  // Rivals pace-match the player's car: the target uses the player's top
  // speed as its reference, so the field stays close whatever car is picked
  // and the race is decided by driving, not by the car-select screen.
  const skill = car.skill ?? 0.97;
  const refTop = player && !car.isPlayer ? player.spec.topSpeed : car.spec.topSpeed;
  // Handling factor: a loose car (low grip / lazy steering) holds less
  // lateral grip, so its corner limit is lower — it brakes earlier instead
  // of running wide onto the grass. Straights are unaffected.
  const handling = clamp((car.spec.grip / 11) * (car.spec.steer / 2.55), 0.72, 1.05);
  const corner = track.cornerSpeed(
    (car.sample + Math.round(look / (track.length / track.points.length))) % track.points.length,
    refTop, handling);
  let targetSpeed = corner * refTop / 610 * skill;
  // Rubber-band against the player: keep the race close all three laps.
  if (player && !player.finished) {
    const gap = car.progress - player.progress;
    if (gap > 0.06) targetSpeed *= (1 - P.rubberBand); // ahead: ease off
    else if (gap < -0.12) targetSpeed *= (1 + P.rubberBand * 2); // far behind: push hard
    else if (gap < -0.06) targetSpeed *= (1 + P.rubberBand); // behind: push
  }
  const throttle = car.speed < targetSpeed ? 1 : 0;
  const brake = car.speed > targetSpeed * 1.08;
  // Drift on the tightest bends when the rival is a confident driver.
  const drift = skill > 0.98 && track.curvature[car.sample] > 0.0016 &&
    Math.abs(steer) > 0.6 && car.speed > 240;
  return { steer, throttle, brake, drift };
}

// Simple circle separation so rivals (and the player) cannot stack.
export function separateCars(cars) {
  const r = CONFIG.physics.carRadius;
  for (let i = 0; i < cars.length; i++) {
    for (let j = i + 1; j < cars.length; j++) {
      const a = cars[i], b = cars[j];
      const dx = b.x - a.x, dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      const min = r * 2;
      if (d > 0.01 && d < min) {
        const push = (min - d) / 2;
        const nx = dx / d, ny = dy / d;
        a.x -= nx * push; a.y -= ny * push;
        b.x += nx * push; b.y += ny * push;
        // Trade a little speed: the hit car loses more.
        const hit = Math.abs(a.speed) > Math.abs(b.speed) ? b : a;
        hit.vx *= 0.86; hit.vy *= 0.86;
        if (hit.isPlayer) hit.spin = 0;
        else if (Math.abs(a.speed - b.speed) > 200) hit.spin = 0.25;
      }
    }
  }
}
