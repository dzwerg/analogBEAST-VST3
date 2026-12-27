// SPDX-License-Identifier: GPL-3.0-only
// Small, flat-in-memory ZIP32 codec for preset files. No filesystem extraction.
const encoder = new TextEncoder();
const decoder = new TextDecoder('utf-8', { fatal: true });
const maxEntries = 2048;
export const maxBankBytes = 96 * 1024 * 1024;
const crcTable = Uint32Array.from({ length: 256 }, (_, n) => {
  for (let i = 0; i < 8; i++) n = (n >>> 1) ^ (n & 1 ? 0xedb88320 : 0);
  return n;
});
function crc32(data) {
  let crc = -1;
  for (const b of data) crc = crcTable[(crc ^ b) & 255] ^ (crc >>> 8);
  return ~crc >>> 0;
}
function requireZip(ok) {
  if (!ok) throw new Error('Invalid, corrupt or unsupported preset ZIP');
}
function entry(name, bytes, offset) {
  const path = encoder.encode(name);
  const local = new Uint8Array(30 + path.length);
  const h = new DataView(local.buffer);
  h.setUint32(0, 0x04034b50, true);
  h.setUint16(4, 20, true);
  h.setUint16(6, 0x800, true); // UTF-8, stored
  h.setUint16(12, 33, true); // 1980-01-01
  h.setUint32(14, crc32(bytes), true);
  h.setUint32(18, bytes.length, true);
  h.setUint32(22, bytes.length, true);
  h.setUint16(26, path.length, true);
  local.set(path, 30);
  const central = new Uint8Array(46 + path.length);
  const d = new DataView(central.buffer);
  d.setUint32(0, 0x02014b50, true);
  d.setUint16(4, 20, true);
  central.set(local.subarray(4, 30), 6);
  d.setUint32(42, offset, true);
  central.set(path, 46);
  return { local, central };
}

export function zip(files) {
  const body = [],
    directory = [];
  let offset = 0,
    size = 0;
  for (const [name, bytes] of files) {
    const { local, central } = entry(name, bytes, offset);
    body.push(local, bytes);
    directory.push(central);
    offset += local.length + bytes.length;
    size += central.length;
    if (directory.length > maxEntries || offset + size + 22 > maxBankBytes)
      throw new Error('Bank exceeds 2048 files or 96 MiB');
  }
  const end = new Uint8Array(22),
    h = new DataView(end.buffer);
  h.setUint32(0, 0x06054b50, true);
  h.setUint16(8, directory.length, true);
  h.setUint16(10, directory.length, true);
  h.setUint32(12, size, true);
  h.setUint32(16, offset, true);
  return new Blob([...body, ...directory, end], { type: 'application/zip' });
}

async function inflate(bytes, size) {
  const output = new Uint8Array(size);
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  const reader = stream.getReader();
  let at = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      requireZip(at + value.length <= size);
      output.set(value, at);
      at += value.length;
    }
  } finally {
    await reader.cancel();
  }
  requireZip(at === size);
  return output;
}

export async function unzip(bytes) {
  const h = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const u32 = (i) => h.getUint32(i, true),
    u16 = (i) => h.getUint16(i, true);
  const end = bytes.length - 22;
  requireZip(
    end >= 0 &&
      bytes.length <= maxBankBytes &&
      u32(end) === 0x06054b50 &&
      u32(end + 4) === 0 &&
      u16(end + 20) === 0,
  );
  const count = u16(end + 10),
    directory = u32(end + 16);
  requireZip(
    count > 0 && count <= maxEntries && count === u16(end + 8) && directory + u32(end + 12) === end,
  );
  const files = new Map();
  let pos = directory,
    total = 0;
  for (let n = 0; n < count; n++) {
    requireZip(pos + 46 <= end && u32(pos) === 0x02014b50);
    const flags = u16(pos + 8),
      method = u16(pos + 10),
      packed = u32(pos + 20),
      size = u32(pos + 24);
    const len = u16(pos + 28),
      offset = u32(pos + 42);
    const next = pos + 46 + len + u16(pos + 30) + u16(pos + 32);
    total += size;
    requireZip(
      next <= end &&
        !(flags & 1) &&
        (method === 0 || method === 8) &&
        size <= 65536 &&
        total <= maxBankBytes,
    );
    const name = decoder.decode(bytes.subarray(pos + 46, pos + 46 + len));
    requireZip(
      name &&
        !files.has(name) &&
        !name.startsWith('/') &&
        !/[\\:\0]/.test(name) &&
        !name.split('/').some((s) => s === '..' || s === '.'),
    );
    requireZip(
      offset + 30 <= directory &&
        u32(offset) === 0x04034b50 &&
        u16(offset + 6) === flags &&
        u16(offset + 8) === method &&
        u16(offset + 26) === len,
    );
    const start = offset + 30 + len + u16(offset + 28);
    requireZip(
      start + packed <= directory &&
        decoder.decode(bytes.subarray(offset + 30, offset + 30 + len)) === name,
    );
    const data = bytes.subarray(start, start + packed);
    const decoded = method === 0 ? data : await inflate(data, size);
    const crc = crc32(decoded);
    requireZip(decoded.length === size && crc === u32(pos + 16));
    if (!(flags & 8))
      requireZip(
        crc === u32(offset + 14) && packed === u32(offset + 18) && size === u32(offset + 22),
      );
    if (!name.endsWith('/')) files.set(name, decoded);
    pos = next;
  }
  requireZip(pos === end);
  return files;
}
