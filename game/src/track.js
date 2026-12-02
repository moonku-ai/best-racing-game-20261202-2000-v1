// SENJA GP — track: the circuit as a sampled Catmull-Rom spline.
// Every car (player and AI) is located by its nearest spline sample, which
// gives lap progress, racing-line targets, curvature and off-track checks.
import { CONFIG } from './config.js';
import { clamp, mulberry32 } from './random.js';

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  return 0.5 * (
    (2 * p1) + (-p0 + p2) * t +
    (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 +
    (-p0 + 3 * p1 - 3 * p2 + p3) * t3
  );
}

export class Track {
  constructor() {
    const pts = CONFIG.track.controlPoints;
    const n = pts.length;
    const samples = CONFIG.track.samples;
    this.points = [];
    this.tangents = [];
    this.curvature = [];
    this.cumLength = [0];
    for (let i = 0; i < samples; i++) {
      const seg = (i / samples) * n;
      const k = Math.floor(seg) % n;
      const t = seg - Math.floor(seg);
      const p0 = pts[(k - 1 + n) % n], p1 = pts[k], p2 = pts[(k + 1) % n], p3 = pts[(k + 2) % n];
      const x = catmullRom(p0[0], p1[0], p2[0], p3[0], t);
      const y = catmullRom(p0[1], p1[1], p2[1], p3[1], t);
      this.points.push([x, y]);
    }
    for (let i = 0; i < samples; i++) {
      const a = this.points[i];
      const b = this.points[(i + 1) % samples];
      const dx = b[0] - a[0], dy = b[1] - a[1];
      const len = Math.hypot(dx, dy) || 1;
      this.tangents.push([dx / len, dy / len]);
      if (i > 0) this.cumLength.push(this.cumLength[i - 1] + len);
    }
    this.length = this.cumLength[this.cumLength.length - 1] +
      Math.hypot(
        this.points[0][0] - this.points[samples - 1][0],
        this.points[0][1] - this.points[samples - 1][1]);
    // Curvature per sample (radians of heading change per metre).
    for (let i = 0; i < samples; i++) {
      const a = this.tangents[(i - 2 + samples) % samples];
      const b = this.tangents[(i + 2) % samples];
      const ang = Math.atan2(b[1], b[0]) - Math.atan2(a[1], a[0]);
      const wrapped = Math.atan2(Math.sin(ang), Math.cos(ang));
      const segLen = (this.length / samples) * 4;
      this.curvature.push(Math.abs(wrapped) / Math.max(segLen, 1));
    }
    // Rotate the loop so sample 0 (the start/finish line) sits mid-way
    // along the opening straight, not on the bend into it: the grid forms
    // on a straight and the first corner arrives after a proper run-up.
    const rot = 60;
    const rotate = (arr) => [...arr.slice(rot), ...arr.slice(0, rot)];
    this.points = rotate(this.points);
    this.tangents = rotate(this.tangents);
    this.curvature = rotate(this.curvature);
    this.cumLength = [0];
    for (let i = 1; i < samples; i++) {
      const a = this.points[i - 1], b = this.points[i];
      this.cumLength.push(this.cumLength[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1]));
    }
    // Checkpoint gates: evenly spaced sample indexes a lap must cross in order.
    const gates = CONFIG.track.checkpoints;
    this.gates = [];
    for (let g = 0; g < gates; g++) this.gates.push(Math.floor((g * samples) / gates));
    // Seeded scenery: trees and tyre-mark arcs placed off the asphalt.
    const rng = mulberry32(20261202);
    this.trees = [];
    for (let i = 0; i < 260; i++) {
      const x = 60 + rng() * (CONFIG.world.w - 120);
      const y = 60 + rng() * (CONFIG.world.h - 120);
      if (this.distanceFromCenter(x, y) > CONFIG.track.halfWidth + 46) {
        this.trees.push([x, y, 10 + rng() * 16, rng()]);
      }
    }
    this.startPose = this.poseAt(0);
  }

  // Nearest sample to (x, y); searches around a hint index first (cars move
  // continuously, so the hint is almost always within a few samples).
  nearest(x, y, hint = 0) {
    const n = this.points.length;
    let best = hint, bestD = Infinity;
    const span = 24;
    for (let o = -span; o <= span; o++) {
      const i = (hint + o + n) % n;
      const p = this.points[i];
      const d = (p[0] - x) * (p[0] - x) + (p[1] - y) * (p[1] - y);
      if (d < bestD) { bestD = d; best = i; }
    }
    // If the hint window missed (teleport / shot setup), scan the whole loop.
    if (bestD > 400 * 400) {
      for (let i = 0; i < n; i += 4) {
        const p = this.points[i];
        const d = (p[0] - x) * (p[0] - x) + (p[1] - y) * (p[1] - y);
        if (d < bestD) { bestD = d; best = i; }
      }
    }
    return { index: best, dist: Math.sqrt(bestD) };
  }

  poseAt(index) {
    const n = this.points.length;
    const i = ((index % n) + n) % n;
    const p = this.points[i];
    const t = this.tangents[i];
    return { x: p[0], y: p[1], angle: Math.atan2(t[1], t[0]) };
  }

  // Point at `distance` px along the track from sample `index`.
  pointAhead(index, distance) {
    const n = this.points.length;
    const step = this.length / n;
    const idx = Math.round(index + distance / step) % n;
    return this.poseAt(idx < 0 ? idx + n : idx);
  }

  // Target speed for a corner: tighter bend, slower. Returns px/s.
  // `handling` scales the usable lateral grip (1 = reference car): a loose
  // car brakes to a lower corner speed instead of running wide.
  cornerSpeed(index, topSpeed, handling = 1) {
    const k = this.curvature[index];
    if (k < 0.0004) return topSpeed;
    // v = sqrt(a_lat / k) with a_lat ~ 460 px/s^2 of usable lateral grip:
    // at the hairpin (k ~ 0.0085) that is ~233 px/s, slow enough to turn in.
    return clamp(Math.sqrt(460 * handling / k), 190, topSpeed);
  }

  distanceFromCenter(x, y) {
    return this.nearest(x, y).dist;
  }

  // Progress along the track in [0, 1) for a sample index.
  progress(index) {
    return index / this.points.length;
  }
}
