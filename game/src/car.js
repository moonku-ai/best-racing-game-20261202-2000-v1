// SENJA GP — car: one race car, player or AI.
// Physics splits velocity into longitudinal (along the car) and lateral
// (sideways) parts: grip bleeds the lateral part away, and past a slip
// threshold the car drifts. Steering authority falls with speed.
import { CONFIG } from './config.js';
import { angleDiff, clamp } from './random.js';

export class Car {
  constructor(spec, color, accent, isPlayer) {
    this.spec = spec;
    this.color = color;
    this.accent = accent;
    this.isPlayer = isPlayer;
    this.x = 0; this.y = 0; this.angle = 0;
    this.vx = 0; this.vy = 0;
    this.speed = 0; // forward speed, px/s
    this.steer = 0;
    this.throttle = 0; this.braking = false; this.drifting = false;
    this.driftTime = 0; this.driftBoost = 0;
    this.offTrack = false;
    this.sample = 0; // nearest track sample
    this.lap = 1; this.gate = 0; // next checkpoint gate to cross
    this.progress = 0; // laps done + fraction, for ranking
    this.raceTime = 0;
    this.lapStart = 0;
    this.lastLap = null; this.bestLap = null;
    this.finished = false; this.finishTime = null;
    this.position = 1;
    this.spin = 0; // brief spin after a hard hit
    this.skid = 0; // 0..1 skid amount for particles/sound
  }

  placeAt(pose, lateral = 0) {
    const nx = -Math.sin(pose.angle), ny = Math.cos(pose.angle);
    this.x = pose.x + nx * lateral;
    this.y = pose.y + ny * lateral;
    this.angle = pose.angle;
    this.vx = 0; this.vy = 0; this.speed = 0;
  }

  // input: {steer -1..1, throttle 0..1, brake bool, drift bool}
  update(dt, track, input) {
    const P = CONFIG.physics;
    const s = this.spec;
    if (this.spin > 0) {
      this.spin -= dt;
      this.angle += 6 * dt * (this.spin > 0 ? 1 : 0);
    }
    const forwardX = Math.cos(this.angle), forwardY = Math.sin(this.angle);
    const rightX = -forwardY, rightY = forwardX;
    let vLong = this.vx * forwardX + this.vy * forwardY;
    let vLat = this.vx * rightX + this.vy * rightY;

    // Longitudinal: throttle, brake, reverse, drag.
    const accel = s.accel * (input.throttle || 0);
    const maxFwd = s.topSpeed * (this.driftBoost > 0 ? CONFIG.physics.driftBoost : 1);
    if (input.brake) {
      vLong -= s.brake * dt * (vLong > 0 ? 1 : -0.4);
      if (vLong < 0 && vLong > -P.reverseMax) vLong = Math.max(vLong, -P.reverseMax);
    } else {
      vLong += accel * dt;
      if (vLong > maxFwd) vLong = maxFwd;
      if (vLong < -P.reverseMax) vLong = -P.reverseMax;
    }
    vLong -= vLong * 0.12 * dt; // rolling drag
    if (!input.throttle && !input.brake) vLong -= vLong * 0.6 * dt; // coast

    // Steering: less authority the faster you go; drifting adds rotation.
    const steerAuthority = s.steer * clamp(1.15 - Math.abs(vLong) / 900, 0.35, 1.15);
    const targetSteer = clamp(input.steer || 0, -1, 1);
    this.steer += (targetSteer - this.steer) * Math.min(1, dt * 10);
    const turnRate = this.steer * steerAuthority * (vLong >= 0 ? 1 : -1) *
      clamp(Math.abs(vLong) / 120, 0, 1);
    this.angle += turnRate * dt * (this.drifting ? 1.35 : 1);

    // Lateral grip: drift and grass bleed grip away, the car slides.
    const onGrass = this.offTrack;
    let grip = s.grip;
    this.drifting = !!input.drift && Math.abs(vLong) > 160 && Math.abs(this.steer) > 0.25;
    if (this.drifting) grip = P.driftGrip;
    if (onGrass) grip = Math.min(grip, P.offTrackGrip);
    vLat *= Math.exp(-grip * dt);
    this.skid = clamp(Math.abs(vLat) / 260, 0, 1);

    if (this.drifting) this.driftTime += dt;
    else {
      if (this.driftTime > 0.6) this.driftBoost = 0.9; // drift exit boost
      this.driftTime = 0;
    }
    if (this.driftBoost > 0) this.driftBoost -= dt;

    // Grass drag.
    if (onGrass) vLong -= vLong * P.offTrackDrag * dt;

    this.vx = forwardX * vLong + rightX * vLat;
    this.vy = forwardY * vLong + rightY * vLat;
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    this.speed = vLong;

    // Track location + off-track test.
    const near = track.nearest(this.x, this.y, this.sample);
    this.sample = near.index;
    this.offTrack = near.dist > CONFIG.track.halfWidth;
    // Hard wall: far past the run-off, scrape back onto the circuit.
    if (near.dist > CONFIG.track.halfWidth + 170) {
      const pose = track.poseAt(this.sample);
      const dx = this.x - pose.x, dy = this.y - pose.y;
      const d = Math.hypot(dx, dy) || 1;
      const push = (CONFIG.track.halfWidth + 170 - d);
      this.x += (dx / d) * push;
      this.y += (dy / d) * push;
      this.vx *= P.wallSlow; this.vy *= P.wallSlow;
      this.speed *= P.wallSlow;
    }
  }

  // Checkpoint / lap bookkeeping. Call after update with the race clock.
  updateProgress(track, now) {
    const n = track.points.length;
    const gateIdx = track.gates[this.gate];
    const prev = this.sample;
    // Crossed the next gate? (sample wrapped past it, allowing for the loop)
    const crossed = (prev - gateIdx + n) % n < 40 &&
      ((this._lastSample - gateIdx + n) % n) > 40 &&
      this._lastSample !== undefined;
    this._lastSample = prev;
    if (crossed) {
      this.gate = (this.gate + 1) % track.gates.length;
      if (this.gate === 0) {
        // Crossed the start/finish gate: a lap counts.
        const lapTime = now - this.lapStart;
        if (lapTime > 8) { // ignore the grid formation crossing
          this.lastLap = lapTime;
          if (!this.bestLap || lapTime < this.bestLap) this.bestLap = lapTime;
          this.lap += 1;
          this.lapStart = now;
        }
      }
    }
    this.progress = (this.lap - 1) + track.progress(this.sample);
  }

  kmh() { return Math.round(Math.abs(this.speed) * 0.55); }

  resetLapClock(now) { this.lapStart = now; this.raceTime = 0; }
}
