// SPDX-License-Identifier: GPL-3.0-only
// Format sources, limits and host assumptions are recorded in ARCHITECTURE.md.
import { factory, specs, validPatch } from './patches.js';
import { originals } from './factory.js';

export const minVolume = 3276;
const hostLimits = [
  [64, 16320],
  [64, 16320],
  [0, 32767],
  [64, 16320],
  [2048, 14336],
  [64, 16448],
  [2048, 18432],
  [minVolume, 32767],
];
const fx = ['delay', 'grid', 'punch', 'phone', 'spring', 'mother', 'nitro', 'cwo', 'terminal'];
const lfo = ['tremolo', 'value', 'random', 'element', 'midi', 'velocity', 'crank'];
const utf8 = new TextEncoder();
const defaults = factory[0].values.slice(8, 39);

function check(condition, message) {
  if (!condition) throw new Error(message);
}
function integer(v, min, max, label) {
  check(
    Number.isInteger(v) && v >= min && v <= max,
    'Invalid ' + label + ' (' + min + '…' + max + ')',
  );
}
function eight(values, key) {
  check(Array.isArray(values) && values.length === 8, key + ' needs eight values');
}

// open-field build_r6d_engines.cpp: ratio rounds the Q16 multiplier up,
// then value_of and word_of truncate the product. Rounding the result instead
// can change the audible parameter for a noncanonical hardware knob word.
function scale(n, from, to) {
  return Math.min(to, Math.floor((n * Math.ceil((to * 65536) / from)) / 65536));
}
export function knobValue(raw, i) {
  const { min, max } = specs[i];
  return min + scale(raw, 32767, max - min);
}
export function knobWord(value, i) {
  const { min, max } = specs[i];
  return scale(value - min, max - min, 32767);
}

export function importField(doc) {
  check(
    doc?.type === 'dsynth' && doc.op1f_engine === 'analogbeast',
    'Expected an analogbeast dsynth preset',
  );
  check(
    typeof doc.name === 'string' &&
      doc.name.trim() &&
      doc.name.length <= 40 &&
      !/[\x00-\x1f]/.test(doc.name),
    'Invalid FIELD name',
  );
  check([3, 4].includes(doc.synth_version), 'Expected synth_version 3 or 4');
  integer(doc.octave, -8, 8, 'octave');
  if ('mtime' in doc) check(Number.isFinite(doc.mtime), 'Invalid mtime');
  if ('original_folder' in doc)
    check(typeof doc.original_folder === 'string', 'Invalid original_folder');
  for (const [key, types] of [
    ['fx', fx],
    ['lfo', lfo],
  ]) {
    check(types.includes(doc[key + '_type']), 'Invalid ' + key + ' type');
    check([true, false, 0, 1].includes(doc[key + '_active']), 'Invalid ' + key + ' switch');
    const params = doc[key + '_params'];
    eight(params, key + '_params');
    params.forEach((v, i) => integer(v, -32768, 32767, key + '_params[' + i + ']'));
  }
  eight(doc.adsr, 'adsr');
  doc.adsr.forEach((v, i) => integer(v, ...hostLimits[i], 'adsr[' + i + ']'));
  eight(doc.knobs, 'knobs');
  doc.knobs.forEach((v, i) => integer(v, 0, 32767, 'knobs[' + i + ']'));

  const extras = defaults.slice();
  // Pack 140 omits the momentary EG reset at legacy index 13.
  // On file load its compatibility mirror wins over stale native data.
  const engine = doc.op1f_more?.engine;
  if (engine?.name === 'analogbeast' && !('abfield_extra' in doc)) {
    check(Array.isArray(engine.values) && engine.values.length <= 30, 'Invalid FIELD more values');
    engine.values.forEach((value, i) => {
      const index = i < 13 ? i : i + 1;
      const { min, max } = specs[index + 8];
      integer(value, min, max, 'op1f_more.engine.values[' + i + ']');
      extras[index] = value;
    });
  }
  if ('abfield_extra' in doc) {
    const input = doc.abfield_extra;
    check(
      Array.isArray(input) && input.length >= 14 && input.length <= 31,
      'abfield_extra needs 14–31 integers',
    );
    input.forEach((v, i) => {
      const { min, max } = specs[i + 8];
      integer(v, min, i === 13 ? 1 : max, 'abfield_extra[' + i + ']');
      extras[i] = i === 13 ? 0 : v;
    });
  }
  return {
    name: doc.name,
    field: doc,
    values: [...doc.knobs.map(knobValue), ...extras, ...doc.adsr.slice(0, 4), doc.adsr[7]],
  };
}

export function importWeb(doc) {
  check(doc?.version === 1 && validPatch(doc), 'Invalid analogBEAST WEB v1 patch');
  if ('field' in doc) importField(doc.field);
  return { name: doc.name, values: doc.values, ...('field' in doc ? { field: doc.field } : {}) };
}

// Keep the original FIELD document as optional provenance in WEB v1. Parameters
// always come from values, even after an edit, Save As, or a ZIP round trip.
export function webPatch(patch, values = patch.values, name = patch.name) {
  const field = patch.field ?? originals.find((p) => p.name === patch.original);
  return { version: 1, name, values: values.slice(), ...(field ? { field } : {}) };
}

export function safeName(name) {
  return (
    name
      .normalize('NFKD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-zA-Z0-9 _-]+/g, '_')
      .trim()
      .slice(0, 23)
      .trim() || 'analogbeast'
  );
}

export function exportField(patch, { legacyBank = false } = {}) {
  check(validPatch(patch), 'Invalid WEB patch');
  const { field, values, name } = webPatch(patch);
  const old = field ? importField(field) : null;
  const base = field ?? originals[0];
  const unchangedName =
    old && (name === old.name || factory.some((p) => p.name === name && p.original === old.name));
  const result = {
    ...base,
    name: unchangedName ? base.name : safeName(name),
    knobs: base.knobs.map((word, i) =>
      old?.values[i] === values[i] ? word : knobWord(values[i], i),
    ),
    adsr: [...values.slice(39, 43), ...base.adsr.slice(4, 7), Math.max(minVolume, values[43])],
  };
  // Preserve missing or short legacy arrays until an extension control changes.
  if (!old || values.slice(8, 39).some((n, i) => n !== old.values[8 + i])) {
    result.abfield_extra = values.slice(8, 39);
  }
  // Older WEB ZIPs saved exactly the preceding representation. Keep that
  // comparison available without weakening bank integrity checks.
  if (legacyBank) return result;
  const more = base.op1f_more;
  const engine = more?.engine;
  const edited = !old || values.some((value, i) => value !== old.values[i]);
  if (edited || engine?.name === 'analogbeast') {
    result.abfield_extra = values.slice(8, 39);
    result.op1f_more = {
      ...more,
      engine: {
        ...engine,
        name: 'analogbeast',
        values: [...values.slice(8, 21), ...values.slice(22, 39)],
      },
    };
  }
  return result;
}

export function fieldText(doc) {
  // Sort root keys, even when a preserved key happens to be numeric.
  return (
    '{' +
    Object.keys(doc)
      .sort()
      .map(
        (key) =>
          JSON.stringify(key) +
          ':' +
          (key === 'mtime' && Number.isSafeInteger(doc[key])
            ? doc[key].toFixed(1)
            : JSON.stringify(doc[key])),
      )
      .join(',') +
    '}'
  );
}

export function parseJSON(bytes) {
  check(bytes.length <= 65536, 'Preset exceeds 64 KiB');
  try {
    return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes), (_, value) => {
      if (typeof value === 'number' && !Number.isFinite(value)) throw new Error();
      return value;
    });
  } catch {
    throw new Error('Invalid UTF-8 JSON preset');
  }
}

// OP-1 Field synth file: 4-byte signature plus 1024 bytes including LF.
// The dsynth carrier uses silent PCM. Its sound comes from the pack.
const frames = 28896;
// The transport includes a Unix timestamp even for factory JSON without one.
export function deviceDoc(doc) {
  return doc.mtime > 0 ? doc : { ...doc, mtime: Math.floor(Date.now() / 1000) };
}
export function encodeAif(doc) {
  importField(doc);
  const json = utf8.encode(fieldText(deviceDoc(doc)));
  check(json.length <= 1023, 'FIELD metadata exceeds 1023 bytes. Use FIELD JSON or WEB instead.');
  const bytes = new Uint8Array(1148 + frames * 2);
  const view = new DataView(bytes.buffer);
  const tag = (at, name) => bytes.set(utf8.encode(name), at);
  const chunk = (at, name, size) => {
    tag(at, name);
    view.setUint32(at + 4, size);
  };
  chunk(0, 'FORM', bytes.length - 8);
  tag(8, 'AIFC');
  chunk(12, 'FVER', 4);
  view.setUint32(20, 0xa2805140);
  chunk(24, 'COMM', 64);
  view.setUint16(32, 1);
  view.setUint32(34, frames);
  view.setUint16(38, 16);
  view.setUint32(40, 0x400dac44); // 22050 Hz extended precision, remaining 6 bytes zero
  tag(50, 'sowt');
  const description = 'Signed integer (little-endian) linear PCM';
  bytes[54] = description.length;
  tag(55, description);
  chunk(96, 'APPL', 1028);
  tag(104, 'op-1');
  bytes.set(json, 108);
  bytes[108 + json.length] = 10;
  bytes.fill(32, 109 + json.length, 1132);
  chunk(1132, 'SSND', 8 + frames * 2);
  return bytes;
}

export function decodeAif(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const tag = (at) => String.fromCharCode(...bytes.subarray(at, at + 4));
  const error = 'Invalid OP-1 Field AIFF-C container';
  check(
    bytes.length >= 12 &&
      tag(0) === 'FORM' &&
      tag(8) === 'AIFC' &&
      view.getUint32(4) === bytes.length - 8,
    error,
  );
  const chunks = new Map();
  for (let offset = 12; offset < bytes.length; ) {
    const start = offset + 8;
    check(start <= bytes.length, error);
    const id = tag(offset),
      size = view.getUint32(offset + 4);
    offset = start + size + (size & 1);
    check(offset <= bytes.length && !chunks.has(id), error);
    chunks.set(id, { start, size });
  }
  const version = chunks.get('FVER'),
    comm = chunks.get('COMM'),
    appl = chunks.get('APPL'),
    sound = chunks.get('SSND');
  check(
    version?.size === 4 &&
      view.getUint32(version.start) === 0xa2805140 &&
      comm?.size === 64 &&
      view.getUint32(comm.start + 8) === 0x400dac44 &&
      view.getUint32(comm.start + 12) === 0 &&
      view.getUint16(comm.start + 16) === 0 &&
      view.getUint32(comm.start + 2) === frames &&
      tag(comm.start + 18) === 'sowt' &&
      view.getUint16(comm.start) === 1 &&
      view.getUint16(comm.start + 6) === 16 &&
      sound?.size === 8 + 2 * view.getUint32(comm.start + 2) &&
      view.getUint32(sound.start) === 0 &&
      view.getUint32(sound.start + 4) === 0,
    error,
  );
  check(appl?.size === 1028 && tag(appl.start) === 'op-1', 'Missing FIELD synth metadata');
  const payload = bytes.subarray(appl.start + 4, appl.start + appl.size);
  let length = payload.length;
  while (length && [0, 10, 13, 32].includes(payload[length - 1])) length--;
  return importField(parseJSON(payload.subarray(0, length)));
}

export function readPreset(bytes, kind) {
  if (kind !== 'web' && bytes[0] === 70) return decodeAif(bytes);
  const doc = parseJSON(bytes);
  const patch =
    kind === 'web' || (!kind && doc?.version === 1 && Array.isArray(doc.values))
      ? importWeb(doc)
      : importField(doc);
  check(utf8.encode(JSON.stringify(webPatch(patch))).length <= 65536, 'WEB backup exceeds 64 KiB');
  return patch;
}
