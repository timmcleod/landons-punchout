// Fits drawings into NES palettes and tiles.
import { fail } from './art.mjs';

const RGB = [
  '525252', '0000b4', '0000a0', '3d00b1', '690074', '5b0000', '5f0000', '401800', '102f00', '084a08', '006700', '004212', '00286d', '000000', '000000', '000000',
  'e7d5c4', '0040ff', '220edc', '6b47ff', '9f00d7', 'd70a68', 'bc1900', 'b15400', '5b6a00', '038c00', '00ab00', '00882c', '0072a4', '000000', '000000', '000000',
  'f8f8f8', '3cabff', '8179ff', 'c55bff', 'f248ff', 'ff49df', 'ff6d47', 'f7b400', 'ffe000', '75e300', '2bf403', '2eb878', '18e2e5', '787878', '000000', '000000',
  'ffffff', 'bef2ff', 'b8b8f8', 'd8b8f8', 'ffb6ff', 'ffc3ff', 'ffd1c7', 'ffda9a', 'f8ed88', 'ddff83', 'b8f8b8', 'acf8f5', 'b0ffff', 'f8d8f8', '000000', '000000',
];
export const rgb = (nes) => [0, 2, 4].map((i) => parseInt(RGB[nes].slice(i, i + 2), 16));

// colors: { letter: NES color }. Returns a function giving how different two letters look.
export function compare(colors) {
  const seen = new Map();
  return (a, b) => {
    if (a === b) return 0;
    const key = a + b;
    if (!seen.has(key)) {
      const [p, q] = [a, b].map((l) => rgb(colors[l] ?? fail(`no color for "${l}"`)));
      seen.set(key, 400 + p.reduce((sum, v, i) => sum + (v - q[i]) ** 2, 0));
    }
    return seen.get(key);
  };
}

// The palette (list of three letters) that suits these pixels best, and the
// number, 0 to 3, each pixel should have in it. Empty pixels stay empty.
export function fit(pixels, palettes, differ, weight = {}) {
  let best = null;
  palettes.forEach((palette, n) => {
    let cost = 0;
    const values = pixels.map((p) => {
      if (p === '.') return 0;
      let v = 1, low = Infinity;
      palette.forEach((l, i) => { const d = differ(p, l); if (d < low) { low = d; v = i + 1; } });
      cost += low * (weight[p] ?? 1);
      return v;
    });
    if (!best || cost < best.cost) best = { n, values, cost };
  });
  return best;
}

// 16 bytes for one tile from 64 numbers.
export function encode(values) {
  const out = new Uint8Array(16);
  values.forEach((v, i) => {
    out[i >> 3] |= (v & 1) << (7 - (i & 7));
    out[(i >> 3) + 8] |= (v >> 1) << (7 - (i & 7));
  });
  return out;
}

export function block(rows, x, y, width, height = width) {
  const out = [];
  for (let r = y; r < y + height; r++) for (let c = x; c < x + width; c++) out.push(rows[r]?.[c] ?? '.');
  return out;
}

// A set of tiles that never stores the same one twice.
export class Tiles {
  constructor(limit, what) { Object.assign(this, { limit, what, list: [], index: new Map() }); }
  add(values, always) {
    const key = values.join('');
    if (!always && this.index.has(key)) return this.index.get(key);
    if (this.list.length === this.limit) fail(`${this.what}: more than ${this.limit} different tiles`);
    if (!this.index.has(key)) this.index.set(key, this.list.length);
    this.list.push(encode(values));
    return this.list.length - 1;
  }
  bytes() {
    const out = new Uint8Array(this.limit * 16);
    this.list.forEach((t, i) => out.set(t, i * 16));
    return out;
  }
}
