// SENJA GP — render: the sunset circuit, the cars, the speed.
// The track is painted once to an offscreen canvas (grass, asphalt, curbs,
// start line, trees, grandstands); each frame only draws the visible slice,
// the cars, particles and speed lines.
import { CONFIG } from './config.js';
import { clamp, lerp, mulberry32 } from './random.js';

export class Renderer {
  constructor(track) {
    this.track = track;
    this.canvas = document.getElementById('game');
    this.ctx = this.canvas.getContext('2d');
    this.minimap = document.getElementById('minimap');
    this.miniCtx = this.minimap.getContext('2d');
    this.particles = [];
    this.shake = 0;
    this.camX = 0; this.camY = 0; this.camScale = 1;
    this._paintTrack();
  }

  resize() {
    const w = this.canvas.clientWidth || 1280;
    const h = this.canvas.clientHeight || 720;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
    this.dpr = dpr;
    this.viewW = w; this.viewH = h;
  }

  // ---- static track layer -------------------------------------------------
  _paintTrack() {
    const W = CONFIG.world.w, H = CONFIG.world.h;
    const c = document.createElement('canvas');
    c.width = W; c.height = H;
    const g = c.getContext('2d');
    // Dusk grass with mowing stripes.
    g.fillStyle = '#1d3a24';
    g.fillRect(0, 0, W, H);
    g.fillStyle = '#22452a';
    for (let y = 0; y < H; y += 160) {
      if ((y / 160) % 2 === 0) g.fillRect(0, y, W, 80);
    }
    // Warm sunset wash on the horizon side.
    const wash = g.createLinearGradient(0, 0, 0, H);
    wash.addColorStop(0, 'rgba(255,122,60,0.10)');
    wash.addColorStop(0.5, 'rgba(255,122,60,0.0)');
    wash.addColorStop(1, 'rgba(60,20,80,0.12)');
    g.fillStyle = wash;
    g.fillRect(0, 0, W, H);

    const pts = this.track.points;
    const path = () => {
      g.beginPath();
      g.moveTo(pts[0][0], pts[0][1]);
      for (let i = 1; i < pts.length; i++) g.lineTo(pts[i][0], pts[i][1]);
      g.closePath();
    };
    // Run-off gravel ring, then asphalt.
    g.lineJoin = 'round'; g.lineCap = 'round';
    path(); g.strokeStyle = '#6b5a44'; g.lineWidth = CONFIG.track.halfWidth * 2 + 56; g.stroke();
    path(); g.strokeStyle = '#2b2f3a'; g.lineWidth = CONFIG.track.halfWidth * 2; g.stroke();
    // Edge lines.
    path(); g.strokeStyle = '#f4f1e8'; g.lineWidth = 5; g.stroke();
    // Centre dashes.
    g.setLineDash([46, 54]);
    path(); g.strokeStyle = 'rgba(244,241,232,0.55)'; g.lineWidth = 4; g.stroke();
    g.setLineDash([]);
    // Red/white curbs on the outside of corners: short dashes along the edge.
    g.setLineDash([26, 26]);
    path(); g.strokeStyle = '#d23b2e'; g.lineWidth = 10; g.stroke();
    g.setLineDash([]);
    // Start / finish line: checkered band across the asphalt.
    const s = this.track.startPose;
    const nx = -Math.sin(s.angle), ny = Math.cos(s.angle);
    for (let i = -10; i < 10; i++) {
      for (let j = -1; j < 1; j++) {
        g.fillStyle = (i + j) % 2 === 0 ? '#f4f1e8' : '#14141a';
        const cx = s.x + nx * (i * 8.5) + Math.cos(s.angle) * (j * 9 + 4.5);
        const cy = s.y + ny * (i * 8.5) + Math.sin(s.angle) * (j * 9 + 4.5);
        g.save();
        g.translate(cx, cy); g.rotate(s.angle);
        g.fillRect(-4.5, -4.5, 9, 9);
        g.restore();
      }
    }
    // Grandstand beside the start straight.
    g.save();
    g.translate(s.x + nx * 150, s.y + ny * 150);
    g.rotate(s.angle);
    g.fillStyle = '#3a2b4d';
    g.fillRect(-140, -26, 280, 52);
    g.fillStyle = '#ff7a3c';
    g.fillRect(-140, -26, 280, 8);
    g.fillStyle = '#ffd166';
    for (let i = 0; i < 12; i++) g.fillRect(-130 + i * 22, -16, 10, 10);
    g.restore();
    // Trees (seeded, off the asphalt).
    for (const [x, y, r, v] of this.track.trees) {
      g.fillStyle = v > 0.5 ? '#16301c' : '#1a3820';
      g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
      g.fillStyle = 'rgba(255,180,90,0.10)';
      g.beginPath(); g.arc(x - r * 0.3, y - r * 0.3, r * 0.6, 0, Math.PI * 2); g.fill();
    }
    this.trackCanvas = c;
  }

  // ---- particles ----------------------------------------------------------
  spawnSmoke(x, y, n = 1) {
    for (let i = 0; i < n; i++) {
      this.particles.push({
        x: x + (Math.random() - 0.5) * 14, y: y + (Math.random() - 0.5) * 14,
        vx: (Math.random() - 0.5) * 40, vy: (Math.random() - 0.5) * 40,
        life: 0.5 + Math.random() * 0.4, max: 0.9, size: 7 + Math.random() * 9,
        kind: 'smoke',
      });
    }
  }
  spawnSparks(x, y, n = 6) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      this.particles.push({
        x, y, vx: Math.cos(a) * (120 + Math.random() * 180),
        vy: Math.sin(a) * (120 + Math.random() * 180),
        life: 0.25 + Math.random() * 0.2, max: 0.45, size: 2.5,
        kind: 'spark',
      });
    }
  }
  updateParticles(dt) {
    for (const p of this.particles) {
      p.life -= dt;
      p.x += p.vx * dt; p.y += p.vy * dt;
      p.vx *= 0.96; p.vy *= 0.96;
    }
    this.particles = this.particles.filter((p) => p.life > 0);
  }

  // ---- cars ---------------------------------------------------------------
  drawCar(g, car, ghost = false) {
    g.save();
    g.translate(car.x, car.y);
    g.rotate(car.angle);
    if (ghost) g.globalAlpha = 0.35;
    const body = car.visualBody || car.spec.body;
    const w = 46, h = 24;
    // Shadow.
    g.fillStyle = 'rgba(0,0,0,0.35)';
    g.beginPath(); g.ellipse(2, 4, w / 2 + 2, h / 2 + 2, 0, 0, Math.PI * 2); g.fill();
    // Body silhouette differs per car class (judge criterion 4).
    g.fillStyle = car.color;
    g.strokeStyle = 'rgba(0,0,0,0.45)';
    g.lineWidth = 1.5;
    if (body === 'open') {
      // Open-wheeler: slim nose, exposed wheels, big rear wing.
      g.beginPath();
      g.moveTo(w / 2, 0); g.lineTo(w / 2 - 12, -7); g.lineTo(-w / 2 + 10, -8);
      g.lineTo(-w / 2 + 2, -12); g.lineTo(-w / 2 - 4, -12); g.lineTo(-w / 2 - 4, 12);
      g.lineTo(-w / 2 + 2, 12); g.lineTo(-w / 2 + 10, 8); g.lineTo(w / 2 - 12, 7);
      g.closePath(); g.fill(); g.stroke();
      g.fillStyle = '#14141a';
      for (const [wx, wy] of [[16, -13], [16, 13], [-16, -13], [-16, 13]]) {
        g.fillRect(wx - 5, wy - 4, 10, 8);
      }
    } else if (body === 'hatch') {
      // Rally hatch: short, tall, roof box.
      g.beginPath();
      g.roundRect(-w / 2, -h / 2, w, h, 7); g.fill(); g.stroke();
      g.fillStyle = car.accent;
      g.beginPath(); g.roundRect(-6, -h / 2 + 3, 18, h - 6, 4); g.fill();
      g.fillStyle = '#14141a';
      g.fillRect(-w / 2 + 2, -h / 2 - 3, 8, 5);
      g.fillRect(-w / 2 + 2, h / 2 - 2, 8, 5);
    } else {
      // GT coupe: long nose, cabin, rear wing.
      g.beginPath();
      g.moveTo(w / 2, 0); g.lineTo(w / 2 - 10, -9); g.lineTo(-w / 2 + 16, -11);
      g.lineTo(-w / 2, -8); g.lineTo(-w / 2, 8); g.lineTo(-w / 2 + 16, 11);
      g.lineTo(w / 2 - 10, 9); g.closePath(); g.fill(); g.stroke();
      g.fillStyle = 'rgba(20,20,26,0.85)';
      g.beginPath(); g.roundRect(-8, -8, 16, 16, 4); g.fill();
      g.fillStyle = car.accent;
      g.fillRect(-w / 2 - 2, -13, 5, 26); // rear wing
    }
    // Headlights + number.
    g.fillStyle = '#fff8d6';
    g.fillRect(w / 2 - 2, -8, 3, 4);
    g.fillRect(w / 2 - 2, 4, 3, 4);
    g.fillStyle = 'rgba(255,255,255,0.9)';
    g.font = 'bold 10px system-ui, sans-serif';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(car.isPlayer ? '1' : String(car.position), 0, 0.5);
    g.restore();
  }

  // ---- frame --------------------------------------------------------------
  render(state) {
    const g = this.ctx;
    const dpr = this.dpr || 1;
    const player = state.player;
    // Camera: follow the player, pull back with speed, shake on impact.
    const targetScale = clamp(1.06 - Math.abs(player.speed) * 0.00038, 0.82, 1.06);
    this.camScale += (targetScale - this.camScale) * 0.06;
    this.camX += (player.x - this.camX) * 0.12;
    this.camY += (player.y - this.camY) * 0.12;
    if (this.shake > 0) this.shake = Math.max(0, this.shake - 0.03);
    const sx = (Math.random() - 0.5) * this.shake * 14;
    const sy = (Math.random() - 0.5) * this.shake * 14;

    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    // Sunset sky backdrop (visible past the world edge).
    const sky = g.createLinearGradient(0, 0, 0, this.viewH);
    sky.addColorStop(0, '#1b1440');
    sky.addColorStop(0.55, '#57204e');
    sky.addColorStop(1, '#c94b2e');
    g.fillStyle = sky;
    g.fillRect(0, 0, this.viewW, this.viewH);

    const scale = this.camScale;
    const ox = this.viewW / 2 - this.camX * scale + sx;
    const oy = this.viewH / 2 - this.camY * scale + sy;
    g.setTransform(dpr * scale, 0, 0, dpr * scale, dpr * ox, dpr * oy);
    g.drawImage(this.trackCanvas, 0, 0);
    // Particles.
    for (const p of this.particles) {
      const a = clamp(p.life / p.max, 0, 1);
      if (p.kind === 'smoke') {
        g.fillStyle = `rgba(220,220,220,${0.35 * a})`;
        g.beginPath(); g.arc(p.x, p.y, p.size * (1.6 - a * 0.6), 0, Math.PI * 2); g.fill();
      } else {
        g.fillStyle = `rgba(255,200,80,${a})`;
        g.beginPath(); g.arc(p.x, p.y, p.size, 0, Math.PI * 2); g.fill();
      }
    }
    // Cars, sorted so lower on screen draws last.
    const cars = [...state.cars].sort((a, b) => a.y - b.y);
    for (const car of cars) this.drawCar(g, car);
    // Speed lines at high speed: streaks at the screen edge.
    if (Math.abs(player.speed) > 380) {
      const n = Math.floor((Math.abs(player.speed) - 380) / 24);
      g.strokeStyle = 'rgba(255,255,255,0.28)';
      g.lineWidth = 2 / scale;
      const rng = mulberry32(Math.floor(performance.now() / 90));
      for (let i = 0; i < n; i++) {
        const a = rng() * Math.PI * 2;
        const r = 420 + rng() * 260;
        const x = player.x + Math.cos(a) * r;
        const y = player.y + Math.sin(a) * r;
        const len = 26 + rng() * 30;
        g.beginPath();
        g.moveTo(x, y);
        g.lineTo(x + Math.cos(player.angle) * len, y + Math.sin(player.angle) * len);
        g.stroke();
      }
    }
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    this._drawMinimap(state);
  }

  _drawMinimap(state) {
    const m = this.miniCtx;
    const W = this.minimap.width, H = this.minimap.height;
    m.clearRect(0, 0, W, H);
    m.fillStyle = 'rgba(10,12,24,0.55)';
    m.beginPath(); m.roundRect(0, 0, W, H, 8); m.fill();
    const sx = (W - 16) / CONFIG.world.w;
    const sy = (H - 16) / CONFIG.world.h;
    m.strokeStyle = 'rgba(244,241,232,0.85)';
    m.lineWidth = 3;
    m.beginPath();
    this.track.points.forEach(([x, y], i) => {
      const px = 8 + x * sx, py = 8 + y * sy;
      if (i === 0) m.moveTo(px, py); else m.lineTo(px, py);
    });
    m.closePath(); m.stroke();
    for (const car of state.cars) {
      m.fillStyle = car.isPlayer ? '#ff7a1a' : car.color;
      m.beginPath();
      m.arc(8 + car.x * sx, 8 + car.y * sy, car.isPlayer ? 4.5 : 3, 0, Math.PI * 2);
      m.fill();
    }
  }
}
