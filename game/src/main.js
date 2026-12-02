// SENJA GP — main: boot, fixed-timestep loop, HUD wiring, menus.
// The canvas is the race; the HUD is DOM (crisp text, off the road).
import { CONFIG } from './config.js';
import { Track } from './track.js';
import { Race, fmtTime } from './race.js';
import { Renderer } from './render.js';
import { AudioEngine } from './audio.js';
import { Input } from './input.js';
import { applyShot } from './shots.js';

const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);
const shot = params.get('shot');
const seed = Number(params.get('seed') || CONFIG.shots.seed);

const track = new Track();
const audio = new AudioEngine();
const input = new Input();
const renderer = new Renderer(track);
const race = new Race(track, audio, onEvent);

let last = performance.now();
let acc = 0;
const STEP = 1 / 60;
let shotApplied = false;
let pausedOverlay = false;

function onEvent(kind, data) {
  if (kind === 'scrape' && data.car.isPlayer) {
    renderer.spawnSparks(data.car.x, data.car.y, 3);
    renderer.shake = Math.min(1, renderer.shake + 0.25);
    audio.thud();
  }
  if (kind === 'drift' && data.car.isPlayer) {
    renderer.spawnSmoke(
      data.car.x - Math.cos(data.car.angle) * 20,
      data.car.y - Math.sin(data.car.angle) * 20, 1);
  }
  if (kind === 'finish') showResults(data.results);
  if (kind === 'go') $('center-msg').textContent = 'GO!';
  if (kind === 'light') {
    $('center-msg').textContent = data.step > 0 ? String(data.step) : 'GO!';
  }
}

function buildCarSelect() {
  const wrap = $('car-list');
  wrap.innerHTML = '';
  CONFIG.cars.forEach((car, i) => {
    const el = document.createElement('button');
    el.className = 'car-card';
    el.innerHTML = `
      <span class="car-swatch" style="background:${car.color}"></span>
      <span class="car-name">${car.name}</span>
      <span class="car-blurb">${car.blurb}</span>
      <span class="car-stats">TOP ${Math.round(car.topSpeed * 0.55)} km/h &middot; GRIP ${car.grip.toFixed(1)} &middot; ACCEL ${car.accel}</span>`;
    el.onclick = () => {
      audio.ensure();
      race.chooseCar(i);
      startCountdown();
    };
    wrap.appendChild(el);
  });
}

function show(screen) {
  for (const id of ['menu', 'select', 'hud', 'results', 'pause']) {
    $(id).classList.toggle('hidden', id !== screen);
  }
  if (screen === 'hud') $('hud').classList.remove('hidden');
}

function startCountdown() {
  show('hud');
  $('center-msg').textContent = '3';
  race.startRace();
}

function showResults(results) {
  show('results');
  const rows = results.map((r) => `
    <tr class="${r.isPlayer ? 'me' : ''}">
      <td>P${r.position}</td>
      <td><span class="dot" style="background:${r.color}"></span>${r.name}</td>
      <td>${fmtTime(r.bestLap)}</td>
      <td>${r.finishTime ? fmtTime(r.finishTime) : 'DNF'}</td>
    </tr>`).join('');
  $('results-body').innerHTML = rows;
  $('results-title').textContent =
    results[0].isPlayer ? 'YOU WIN THE SENJA GP' : `P${results.find((r) => r.isPlayer).position} — SENJA GP COMPLETE`;
}

function updateHud() {
  const h = race.hud();
  if (!h) return;
  $('lap').textContent = `LAP ${h.lap}/${h.laps}`;
  $('pos').textContent = `P${h.position}`;
  $('pos').style.background = h.position === 1 ? '#ffd166' : '#ff7a1a';
  $('pos').style.color = '#14141a';
  $('speed').textContent = String(h.speed);
  $('time').textContent = h.time;
  $('last-lap').textContent = `LAST ${h.lastLap}`;
  $('best-lap').textContent = `BEST ${h.bestLap}`;
  $('drift').classList.toggle('active', h.drifting);
  $('drift').classList.toggle('boost', h.driftBoost);
  $('drift').textContent = h.driftBoost ? 'DRIFT BOOST!' : (h.drifting ? 'DRIFTING…' : 'DRIFT — HOLD SPACE');
  if (h.state === 'countdown') {
    $('center-msg').textContent = h.countdown > 0 ? String(h.countdown) : 'GO!';
    $('lights').classList.remove('hidden');
    const lights = $('lights').children;
    for (let i = 0; i < 3; i++) {
      lights[i].classList.toggle('on', i < 3 - Math.max(h.countdown, 0));
    }
  } else {
    $('lights').classList.add('hidden');
    if (h.state === 'racing' && !$('center-msg').dataset.sticky) $('center-msg').textContent = '';
  }
  const list = $('standings');
  list.innerHTML = h.standings.map((s) => `
    <li class="${s.name === 'YOU' ? 'me' : ''}">
      <span class="dot" style="background:${s.color}"></span>
      <span class="s-pos">P${s.pos}</span> ${s.name} <span class="s-gap">${s.gap}</span>
    </li>`).join('');
}

function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min((now - last) / 1000, 0.1);
  last = now;
  if (!shotApplied && shot) {
    shotApplied = true;
    buildCarSelect();
    race.chooseCar(0);
    applyShot(race, track, shot, seed);
    if (shot === 'end') showResults(race.results);
    else show('hud');
    // The play shot is a live race: autopilot keeps the player at speed and
    // the rubber-banded pack together, so the frame stays mid-action.
    if (shot === 'play') {
      race.autopilot = true;
      renderer.camX = race.player.x;
      renderer.camY = race.player.y;
    }
  }
  if (race.state === 'racing' || race.state === 'countdown') {
    acc += dt;
    while (acc >= STEP) {
      race.update(STEP, input);
      acc -= STEP;
    }
    const p = race.player;
    if (p) {
      audio.setEngine(p.speed, p.drifting, p.offTrack);
      if (p.drifting) {
        renderer.spawnSmoke(p.x - Math.cos(p.angle) * 20, p.y - Math.sin(p.angle) * 20, 1);
      }
      if (p.offTrack && Math.abs(p.speed) > 240) {
        renderer.spawnSmoke(p.x, p.y, 1);
      }
    }
    renderer.updateParticles(dt);
  }
  if (race.state === 'racing' || race.state === 'countdown' || race.state === 'finished' || shot) {
    renderer.render(race);
    updateHud();
  }
  // Keys that work in any state.
  if (input.pressed('p') || input.pressed('escape')) {
    if (race.state === 'racing' || race.state === 'paused') {
      race.togglePause();
      $('pause').classList.toggle('hidden', race.state !== 'paused');
    }
  }
  if (input.pressed('m')) {
    audio.ensure();
    const muted = audio.toggleMute();
    $('mute').textContent = muted ? 'SOUND OFF' : 'SOUND ON';
  }
  if (input.pressed('enter')) {
    if (race.state === 'menu') { audio.ensure(); buildCarSelect(); show('select'); }
    else if (race.state === 'finished') { show('select'); }
  }
}

function boot() {
  renderer.resize();
  window.addEventListener('resize', () => renderer.resize());
  buildCarSelect();
  $('play-btn').onclick = () => { audio.ensure(); show('select'); };
  $('how-btn').onclick = () => { $('howto').classList.toggle('hidden'); };
  $('back-btn').onclick = () => show('menu');
  $('again-btn').onclick = () => { buildCarSelect(); show('select'); };
  $('menu-btn').onclick = () => { race.state = 'menu'; show('menu'); };
  $('resume-btn').onclick = () => { race.togglePause(); $('pause').classList.add('hidden'); };
  $('quit-btn').onclick = () => { race.state = 'menu'; $('pause').classList.add('hidden'); show('menu'); };
  $('mute').onclick = () => {
    audio.ensure();
    const muted = audio.toggleMute();
    $('mute').textContent = muted ? 'SOUND OFF' : 'SOUND ON';
  };
  // Touch controls.
  for (const btn of document.querySelectorAll('[data-touch]')) {
    const name = btn.dataset.touch;
    const on = (e) => { e.preventDefault(); input.touchSet(name, true); audio.ensure(); };
    const off = (e) => { e.preventDefault(); input.touchSet(name, false); };
    btn.addEventListener('pointerdown', on);
    btn.addEventListener('pointerup', off);
    btn.addEventListener('pointerleave', off);
    btn.addEventListener('pointercancel', off);
  }
  show('menu');
  // Debug handle for local QA (harmless in the shipped game).
  window.__senja = { race, input, track, renderer, audio };
  requestAnimationFrame(frame);
}

boot();
