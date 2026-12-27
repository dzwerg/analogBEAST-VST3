// SPDX-License-Identifier: GPL-3.0-only
import { factory } from './patches.js';
import {
  webPatch,
  exportField,
  importField,
  encodeAif,
  deviceDoc,
  readPreset,
  fieldText,
  safeName,
  minVolume,
  parseJSON,
} from './field.js';
import { zip, unzip } from './zip.js';
const utf8 = new TextEncoder();

export function exportBank(patches) {
  const warnings = { volume: 0, oversize: 0 };
  function* entries() {
    for (const [i, p] of patches.entries()) {
      const stem = String(i + 1).padStart(3, '0') + '_' + safeName(p.name);
      const backup = utf8.encode(JSON.stringify(webPatch(p)));
      if (backup.length > 65536) throw new Error('WEB patch too large: ' + p.name);
      yield ['WEB/' + stem + '.json', backup];
      const doc = deviceDoc(exportField(p));
      if (p.values[43] < minVolume) warnings.volume++;
      if (utf8.encode(fieldText(doc)).length > 1023) {
        warnings.oversize++;
        continue; // still backed up losslessly as WEB
      }
      yield ['synth/abweb/' + stem + '.aif', encodeAif(doc)];
    }
  }
  return { blob: zip(entries()), warnings };
}

export async function importBank(bytes) {
  if (bytes[0] !== 80) {
    const slots = parseJSON(bytes);
    if (!Array.isArray(slots) || slots.length !== 8)
      throw new Error('Expected ZIP or an eight-slot FIELD set');
    return slots.map(importField);
  }
  const files = await unzip(bytes);
  const patches = new Map();
  for (const [path, data] of files) {
    if (path.startsWith('__MACOSX/') || /(^|\/)\.DS_Store$/.test(path)) continue;
    if (!/\.(json|aif|aifc|aiff)$/i.test(path)) throw new Error('Unexpected bank file: ' + path);
    try {
      patches.set(path, readPreset(data));
    } catch (e) {
      throw new Error(path + ' · ' + e.message);
    }
  }
  if (!patches.size) throw new Error('No presets in bank');
  // Validate both halves before selecting WEB (it retains low volumes and long names).
  for (const [path, p] of patches) {
    if (!path.startsWith('WEB/') || !path.endsWith('.json')) continue;
    const peer = 'synth/abweb/' + path.slice(4, -5) + '.aif';
    if (!patches.has(peer)) continue;
    const actual = patches.get(peer).field;
    const matches = (expected) => {
      if (!(expected.mtime > 0) && actual.mtime > 0) expected.mtime = actual.mtime;
      return fieldText(expected) === fieldText(actual);
    };
    if (!matches(exportField(p)) && !matches(exportField(p, { legacyBank: true })))
      throw new Error('Mismatched bank pair: ' + path);
    patches.delete(peer);
  }
  return [...patches.values()];
}

function identity(p) {
  return JSON.stringify([p.values, fieldText(exportField(p))]);
}

// Stage all changes without mutating the live library. Same-name conflicts
// get a suffix, including conflicts with factory names.
export function mergeBank(user, incoming) {
  const result = user.slice();
  const names = new Map();
  for (const p of [...factory, ...user]) names.set(p.name, identity(p));
  for (const p of incoming) {
    let name = p.name,
      serial = 1;
    while (names.has(name)) {
      if (names.get(name) === identity({ ...p, name })) break;
      const suffix = ' (' + ++serial + ')';
      name = p.name.slice(0, 40 - suffix.length) + suffix;
    }
    if (!names.has(name)) {
      const copy = { ...p, name };
      names.set(name, identity(copy));
      result.push(copy);
    }
  }
  return result;
}
