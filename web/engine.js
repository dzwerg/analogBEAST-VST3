// SPDX-License-Identifier: GPL-3.0-only
// The WASM renderer runs in its original clock domain, independent of the DAC.
const RATE = 88200,
  BLOCK = 128,
  TAPS = 32,
  PHASES = 256;
const attack = [
  [64, 0],
  [4096, 0.02],
  [8192, 0.25],
  [12288, 4],
  [16320, 13],
];
const decay = [
  [64, 0.1],
  [4096, 0.6],
  [8192, 1.4],
  [12288, 3.7],
  [16320, 23],
];
const release = [
  [64, 24],
  [4096, 3.6],
  [8192, 1.4],
  [12288, 0.6],
  [15040, 0.2],
  [16320, 0.04],
];
function seconds(points, value) {
  for (let i = 1; i < points.length; i++) {
    const [x, y] = points[i],
      [a, b] = points[i - 1];
    if (value <= x) return b + ((value - a) * (y - b)) / (x - a);
  }
  return points.at(-1)[1];
}

// Windowed sinc, normalized separately for each fractional delay.
function kernels(rate) {
  const taps = new Float32Array(TAPS * PHASES);
  const cutoff = Math.min(1, rate / RATE) * 0.92;
  for (let p = 0; p < PHASES; p++) {
    let sum = 0;
    for (let k = 0; k < TAPS; k++) {
      const x = k - (TAPS / 2 - 1) - p / PHASES;
      const weight = 0.5 + 0.5 * Math.cos((Math.PI * x) / (TAPS / 2));
      sum += taps[p * TAPS + k] =
        weight * (x === 0 ? cutoff : Math.sin(Math.PI * x * cutoff) / (Math.PI * x));
    }
    for (let k = 0; k < TAPS; k++) taps[p * TAPS + k] /= sum;
  }
  return taps;
}

export class Engine {
  constructor(module, rate, patch) {
    this.dsp = new WebAssembly.Instance(module).exports;
    const memory = this.dsp.memory.buffer;
    this.params = new Int32Array(memory, this.dsp.settings(), 39);
    this.samples = new Int32Array(memory, this.dsp.render(0, 0, 4), BLOCK);
    this.voices = Array.from({ length: 6 }, (_, index) => ({ index }));
    this.bends = new Float32Array(16);
    this.order = 0;
    this.ratio = RATE / rate;
    this.kernel = kernels(rate);
    this.mix = new Float32Array(BLOCK + TAPS);
    this.panic();
    this.set(patch);
    this.gain = this.volume;
  }
  set(p) {
    for (let i = 0; i < 39; i++) this.params[i] = p[i];
    this.atk = 1 / Math.max(1, RATE * seconds(attack, p[39]));
    this.dec = 1 - Math.pow(0.001, 1 / (RATE * seconds(decay, p[40])));
    this.sus = p[41] / 32767;
    this.rel = Math.pow(0.001, 1 / (RATE * seconds(release, p[42])));
    this.volume = p[43] / 32767;
  }
  panic() {
    for (const v of this.voices) {
      v.active = false;
      v.fresh = true;
    }
    this.bends.fill(0);
    this.mix.fill(0);
    this.position = BLOCK;
    this.dsp.clear();
  }
  note(id, note, velocity, channel = 0) {
    this.off(id);
    // Idle first, then oldest tail, finally oldest held key.
    let v = this.voices[0];
    for (const candidate of this.voices) {
      if (!candidate.active) {
        v = candidate;
        break;
      }
      if (candidate.tail !== v.tail ? candidate.tail : candidate.order < v.order) v = candidate;
    }
    v.order = ++this.order;
    v.id = id;
    v.note = note;
    v.velocity = velocity / 127;
    v.channel = channel;
    v.amp = 0;
    v.attack = true;
    v.active = true;
    v.tail = false;
    v.flags = v.fresh ? 5 : 1;
    v.fresh = false;
  }
  off(id) {
    for (const v of this.voices) {
      if (v.active && !v.tail && id === v.id) {
        v.tail = true;
        v.flags |= 2;
      }
    }
  }
  block() {
    const buf = this.mix;
    buf.copyWithin(0, BLOCK);
    buf.fill(0, TAPS);
    for (const v of this.voices) {
      if (!v.active) continue;
      const step = Math.round(
        ((4294967296 * 440) / RATE) * 2 ** ((v.note - 69) / 12 + this.bends[v.channel]),
      );
      this.dsp.render(v.index, step, v.flags);
      v.flags = 0;
      for (let i = 0; i < BLOCK; i++) {
        if (v.tail && v.amp > 0) v.amp *= this.rel;
        else if (v.attack) {
          v.amp = Math.min(1, v.amp + this.atk);
          if (v.amp >= 1) v.attack = false;
        } else v.amp += (this.sus - v.amp) * this.dec;
        if ((v.tail || (!v.attack && !this.sus)) && v.amp < 0.0001) {
          v.active = false;
          break;
        }
        buf[TAPS + i] += (this.samples[i] / 2147483648) * v.amp * v.velocity;
      }
    }
    for (let i = TAPS; i < buf.length; i++) {
      this.gain += (this.volume - this.gain) * 0.006;
      buf[i] *= this.gain * 0.55;
    }
  }
  fill(out) {
    for (let i = 0; i < out.length; i++) {
      while (this.position >= BLOCK) {
        this.block();
        this.position -= BLOCK;
      }
      const start = Math.floor(this.position);
      const phase = Math.floor((this.position - start) * PHASES) * TAPS;
      let y = 0;
      for (let j = 0; j < TAPS; j++) y += this.mix[start + j] * this.kernel[phase + j];
      // Linear to -2.5 dBFS, asymptotic ceiling for loud six-note stacks.
      const excess = Math.abs(y) - 0.75;
      out[i] = excess <= 0 ? y : Math.sign(y) * (0.75 + (0.23 * excess) / (0.23 + excess));
      this.position += this.ratio;
    }
  }
}
