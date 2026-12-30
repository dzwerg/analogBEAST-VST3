// SPDX-License-Identifier: GPL-3.0-only
import { originals } from './factory.js';

// Order is part of the patch format. 0–7 native, 8–38 extra, 39–43 host.
const source = ['Off', 'LFO', 'Env'];
const target = ['Pitch', 'Cutoff', 'PWM', 'Detune'];
export const specs = [
  ['Cutoff', 127],
  ['Resonance', 100],
  ['Shape', 100],
  ['Fold', 100],
  ['Osc 1', 100],
  ['Osc 2', 100],
  ['Noise', 100],
  ['Semitone', 24, -24],
  ['Wave 1', ['Saw', 'Pulse', 'Triangle', 'Sine', 'Supersaw']],
  ['Wave 2', ['Saw', 'Square', 'Triangle']],
  ['Mode', ['Off', 'Ring', 'Sync', 'Both']],
  ['Vibrato', 127],
  ['Fine', 63, -63],
  [
    'Filter type',
    [
      'LPF 24',
      'LPF 12',
      'BPF',
      'HPF',
      'MS20',
      'Stein LP',
      'Stein BP',
      'Stein HP',
      'Ladder 24',
      'Ladder 12',
    ],
  ],
  ['Key track', 63, -63],
  ['Env amt', 63, -63],
  ['Distortion', ['Off', 'On']],
  ['Filter attack', 127],
  ['Filter decay', 127],
  ['Filter sustain', 127],
  ['Filter release', 127],
  ['EG reset', 0],
  ['Brute', 100],
  ['Sub', 100],
  ['Octave', ['−1', '−2'], 1],
  ['Overtone', 100],
  ['Harmonic', ['×2', '×3', '×4', '×5'], 2],
  ['Glide', 127],
  ['Glide mode', ['Off', 'On']],
  ['Unison', ['Off', 'Dual', 'Triple']],
  ['Detune', 100],
  ['Mod 1 source', source],
  ['Mod 1 destination', target],
  ['Depth 1', 63, -63],
  ['Mod 2 source', source],
  ['Mod 2 destination', target],
  ['Depth 2', 63, -63],
  ['Rate', 127],
  ['LFO wave', ['Sine', 'Triangle', 'Square']],
  ['Amp attack', 16320, 64],
  ['Amp decay', 16320, 64],
  ['Amp sustain', 32767],
  ['Amp release', 16320, 64],
  ['Volume', 32767, 0],
].map(([label, range, min = 0]) => {
  const options = Array.isArray(range) ? range : null;
  return { label, options, min, max: options ? min + options.length - 1 : range };
});
const defaults = [
  0, 0, 0, 0, 0, 0, 32, 0, 0, 0, 64, 64, 50, 0, 0, 0, 1, 0, 2, 0, 0, 0, 15, 0, 0, 0, 0, 0, 0, 6, 0,
];
export const factory = originals.map(({ name, knobs, adsr }, i) => ({
  name: ['Init Patch', 'Bass', 'Soft Pad', 'Fold Lead', 'Noisy Keys', 'Init Saw', 'Korg Init'][i],
  original: name,
  values: [
    ...knobs.map((n, j) => fromUnit(j, n / 32767)),
    ...defaults,
    ...adsr.slice(0, 4),
    adsr[7],
  ],
}));

export function fromUnit(i, t) {
  const { min, max } = specs[i];
  return min + Math.round(Math.max(0, Math.min(1, i === 42 ? 1 - t : t)) * (max - min));
}
export function unit(i, n) {
  const { min, max } = specs[i];
  const t = (n - min) / (max - min || 1);
  return i === 42 ? 1 - t : t;
}
export function format(i, n) {
  const { min, options } = specs[i];
  if (options) return options[n - min];
  if (i >= 39) return Math.round(100 * unit(i, n)) + '%';
  return (min < 0 && n > 0 ? '+' : '') + n;
}
export function validPatch(p) {
  return (
    p &&
    typeof p.name === 'string' &&
    p.name.trim().length &&
    p.name.length <= 40 &&
    Array.isArray(p.values) &&
    p.values.length === specs.length &&
    p.values.every((v, i) => Number.isInteger(v) && v >= specs[i].min && v <= specs[i].max)
  );
}
export function randomPatch() {
  const values = specs.map((_, i) => fromUnit(i, Math.random()));
  // Keep the result audible and leave the master level predictable.
  values[0] = 45 + Math.floor(Math.random() * 83);
  values[4] = 65 + Math.floor(Math.random() * 36);
  values[6] >>= 3;
  values[27] >>= 2;
  values[39] >>= 2;
  values[39] = Math.max(64, values[39]);
  values[41] = 10000 + Math.floor(Math.random() * 20000);
  values[42] = 10000;
  values[43] = 23909;
  return { name: 'Random', values };
}

import {moveBank} from './move-bank.js';
factory.push(...moveBank);
