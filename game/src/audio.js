// SENJA GP — audio: all sound is synthesized with Web Audio, no files.
// Engine hum follows speed, skid is filtered noise, and a small bass loop
// keeps the race moving. Created lazily on the first user gesture.
import { CONFIG } from './config.js';

export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.musicOn = false;
    this._musicTimer = null;
  }

  ensure() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    // Engine: sawtooth + sub sine through a lowpass.
    this.engineOsc = this.ctx.createOscillator();
    this.engineOsc.type = 'sawtooth';
    this.engineOsc.frequency.value = 60;
    this.engineSub = this.ctx.createOscillator();
    this.engineSub.type = 'sine';
    this.engineSub.frequency.value = 30;
    this.engineFilter = this.ctx.createBiquadFilter();
    this.engineFilter.type = 'lowpass';
    this.engineFilter.frequency.value = 900;
    this.engineGain = this.ctx.createGain();
    this.engineGain.gain.value = 0;
    this.engineOsc.connect(this.engineFilter);
    this.engineSub.connect(this.engineFilter);
    this.engineFilter.connect(this.engineGain);
    this.engineGain.connect(this.ctx.destination);
    this.engineOsc.start();
    this.engineSub.start();
    // Skid: looping white noise through a bandpass.
    const len = this.ctx.sampleRate * 1;
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    this.skidSrc = this.ctx.createBufferSource();
    this.skidSrc.buffer = buf;
    this.skidSrc.loop = true;
    this.skidFilter = this.ctx.createBiquadFilter();
    this.skidFilter.type = 'bandpass';
    this.skidFilter.frequency.value = 900;
    this.skidGain = this.ctx.createGain();
    this.skidGain.gain.value = 0;
    this.skidSrc.connect(this.skidFilter);
    this.skidFilter.connect(this.skidGain);
    this.skidGain.connect(this.ctx.destination);
    this.skidSrc.start();
  }

  setEngine(speed, drifting, offTrack) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const kmh = Math.abs(speed) * 0.55;
    this.engineOsc.frequency.setTargetAtTime(55 + kmh * 0.9, t, 0.05);
    this.engineSub.frequency.setTargetAtTime(28 + kmh * 0.45, t, 0.05);
    this.engineGain.gain.setTargetAtTime(0.05 + Math.min(kmh / 300, 1) * 0.05, t, 0.08);
    const skid = drifting || offTrack ? 0.06 : 0;
    this.skidGain.gain.setTargetAtTime(skid, t, 0.05);
  }

  beep(freq, dur = 0.12, type = 'square', vol = 0.12) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = type; o.frequency.value = freq;
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g); g.connect(this.ctx.destination);
    o.start(t); o.stop(t + dur + 0.02);
  }

  countBeep(final) {
    this.beep(final ? 880 : 440, final ? 0.35 : 0.14, 'square', 0.14);
  }

  thud() { this.beep(90, 0.18, 'sine', 0.22); }
  fanfare() {
    [523, 659, 784, 1046].forEach((f, i) => {
      setTimeout(() => this.beep(f, 0.28, 'triangle', 0.14), i * 130);
    });
  }

  startMusic() {
    if (!this.ctx || this.musicOn || this.muted) return;
    this.musicOn = true;
    // Sunset drive: a driving bass line, A minor, 132 BPM.
    const bass = [55, 55, 65.41, 55, 49, 55, 82.41, 73.42];
    const step = 60 / CONFIG.audio.musicTempo / 2;
    let i = 0;
    const tick = () => {
      if (!this.musicOn) return;
      if (!this.muted) this._note(bass[i % bass.length], step * 0.9, 'triangle', 0.07);
      i++;
      this._musicTimer = setTimeout(tick, step * 1000);
    };
    tick();
  }

  _note(freq, dur, type, vol) {
    const t = this.ctx.currentTime;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = type; o.frequency.value = freq;
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g); g.connect(this.ctx.destination);
    o.start(t); o.stop(t + dur + 0.02);
  }

  stopMusic() {
    this.musicOn = false;
    if (this._musicTimer) clearTimeout(this._musicTimer);
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.ctx) {
      this.engineGain.gain.value = this.muted ? 0 : 0.06;
      this.skidGain.gain.value = 0;
    }
    if (this.muted) this.stopMusic();
    else if (this.ctx) this.startMusic();
    return this.muted;
  }
}
