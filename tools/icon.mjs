// Draws Landon's portrait as a 192x192 PNG, for the page's icon.
import { crc32, deflateSync } from 'node:zlib';
import { portrait } from '../art/portrait.mjs';

const SCALE = 3;
const COLORS = { '.': [0xff, 0xe0, 0x00], d: [0x40, 0x18, 0x00], t: [0xb1, 0x54, 0x00], l: [0xf7, 0xb4, 0x00], s: [0xff, 0xd1, 0xc7], p: [0x3d, 0x00, 0xb1], q: [0x9f, 0x00, 0xd7], w: [0xff, 0xff, 0xff] };

function chunk(type, data) {
  const body = Buffer.concat([Buffer.from(type), data]);
  const out = Buffer.alloc(body.length + 8);
  out.writeUInt32BE(data.length, 0);
  body.copy(out, 4);
  out.writeUInt32BE(crc32(body), body.length + 4);
  return out;
}

export function icon() {
  const letters = Object.keys(COLORS);
  const rows = portrait('smile').rows.flatMap((row) => {
    const line = Buffer.from([0, ...row.flatMap((c) => Array(SCALE).fill(letters.indexOf(c)))]);
    return Array(SCALE).fill(line);
  });
  const header = Buffer.alloc(13);
  header.writeUInt32BE(64 * SCALE, 0);
  header.writeUInt32BE(64 * SCALE, 4);
  header.set([8, 3], 8);  // 8 bits per pixel, palette colors
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header), chunk('PLTE', Buffer.from(Object.values(COLORS).flat())),
    chunk('IDAT', deflateSync(Buffer.concat(rows))), chunk('IEND', Buffer.alloc(0)),
  ]);
}
