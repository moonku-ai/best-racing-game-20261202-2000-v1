// SENJA GP — input: keyboard + on-screen touch controls, one state object.
export class Input {
  constructor() {
    this.keys = {};
    this.touch = { steer: 0, throttle: 0, brake: false, drift: false };
    // Edge-triggered presses: a quick tap (down+up inside one frame) must
    // still register, so keydown records the edge in a queue that pressed()
    // drains, instead of only looking at keys still held down.
    this._pressed = new Set();
    this._handlers = [];
    const down = (e) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) {
        e.preventDefault();
      }
      const k = e.key.toLowerCase();
      if (!e.repeat && !this.keys[k]) this._pressed.add(k);
      this.keys[k] = true;
    };
    const up = (e) => { this.keys[e.key.toLowerCase()] = false; };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    this._handlers.push(['keydown', down], ['keyup', up]);
  }

  // Driving input for the player car: {steer, throttle, brake, drift}.
  drive() {
    const k = this.keys;
    const left = k['arrowleft'] || k['a'] ? -1 : 0;
    const right = k['arrowright'] || k['d'] ? 1 : 0;
    const throttle = (k['arrowup'] || k['w'] || this.touch.throttle > 0) ? 1 : 0;
    const brake = !!(k['arrowdown'] || k['s'] || this.touch.brake);
    const drift = !!(k[' '] || k['shift'] || this.touch.drift);
    return {
      steer: left + right + this.touch.steer,
      throttle, brake, drift,
    };
  }

  pressed(key) {
    const k = key.toLowerCase();
    if (this._pressed.has(k)) { this._pressed.delete(k); return true; }
    return false;
  }

  // Touch buttons call these: name in steer-left/steer-right/gas/brake/drift.
  touchSet(name, on) {
    if (name === 'steer-left') this.touch.steer = on ? -1 : (this.touch.steer < 0 ? 0 : this.touch.steer);
    if (name === 'steer-right') this.touch.steer = on ? 1 : (this.touch.steer > 0 ? 0 : this.touch.steer);
    if (name === 'gas') this.touch.throttle = on ? 1 : 0;
    if (name === 'brake') this.touch.brake = on;
    if (name === 'drift') this.touch.drift = on;
  }
}
