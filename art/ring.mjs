// Everything that is not a fighter: the ring, the crowd, the status bar, the
// referee, hit effects, and the title.
import { Canvas, ellipse, limb, polygon, union } from '../tools/draw.mjs';

const flat = { line: null };

// 32x32, repeats sideways. Rows of heads in the dark, in the color of the
// opponent's trunks (O), with a few camera flashes.
export function crowd() {
  const c = new Canvas(32, 32);
  c.draw(() => -9, 'K', flat);
  [[4, 5], [12, 5], [20, 5], [28, 5], [0, 15], [8, 15], [16, 15], [24, 15], [4, 25], [12, 25], [20, 25], [28, 25]].forEach(([x, y], i) => {
    for (const dx of [-32, 0, 32]) {
      c.draw(ellipse(x + dx, y + 7.5, 4.6, 4), 'O', {});
      c.draw(ellipse(x + dx, y, 3, 3.4), 'O', {});
      c.draw(limb(x + dx - 1.6, y - 1.8, 0.8, x + dx + 1.6, y - 1.8, 0.8), 'K', flat);
    }
    if (i === 2 || i === 9) c.dots('W', [x, y + 4], [x - 1, y + 4], [x, y + 3], [x, y + 5], [x + 1, y + 4]);
  });
  return c;
}

// One 8-pixel-wide slice of the ring, 48 tall, that repeats sideways:
// three ropes in front of the dark, then the edge of the canvas.
export function ropes() {
  const c = new Canvas(8, 48);
  c.rows = c.rows.map((r, y) => {
    let k = 'K';
    if (y >= 40) k = '.';
    if (y === 39) k = 'W';
    for (const [top, color] of [[7, 'R'], [18, 'W'], [29, 'R']]) if (y >= top && y < top + 3) k = color;
    return r.map(() => k);
  });
  return c;
}

// Status bar pieces, 8x8 each.
export function icons() {
  const heart = new Canvas(8, 8);
  heart.draw(() => -9, 'K', flat);
  heart.draw(union(ellipse(2.4, 2.8, 2.1), ellipse(5.6, 2.8, 2.1), polygon([[0.4, 3.4], [7.6, 3.4], [4, 7.4]])), 'R', flat);
  heart.dots('W', [1, 2]);
  const star = new Canvas(8, 8);
  star.draw(() => -9, 'K', flat);
  star.draw(starShape(4, 4.2, 4.2), 'W', flat);
  const bars = Array.from({ length: 9 }, (_, n) => {
    const b = new Canvas(8, 8);
    b.rows = b.rows.map((r, y) => r.map((_, x) => y === 0 || y === 7 ? 'K' : x < n ? (y < 3 ? 'W' : 'R') : y === 6 ? 'W' : 'K'));
    return b;
  });
  return [heart, star, ...bars];
}

const starShape = (x, y, r) => polygon(Array.from({ length: 10 }, (_, i) => {
  const a = -Math.PI / 2 + i * Math.PI / 5, d = i & 1 ? r * 0.45 : r;
  return [x + Math.cos(a) * d, y + Math.sin(a) * d];
}));

// Sprites. K black, Y yellow, W white. Each is 16x16 unless noted.
export function effects() {
  const spark = (big) => {
    const c = new Canvas(16, 16);
    const burst = (r, inner) => polygon(Array.from({ length: 16 }, (_, i) => {
      const a = i * Math.PI / 8 + 0.2, d = i & 1 ? r * inner : r;
      return [8 + Math.cos(a) * d, 8 + Math.sin(a) * d];
    }));
    c.draw(burst(big ? 8.4 : 6, 0.5), 'Y', {});
    c.draw(burst(big ? 5 : 3, 0.5), 'W', flat);
    return c;
  };
  const star = new Canvas(16, 16);
  star.draw(starShape(8, 8.6, 8.4), 'Y', {});
  star.draw(starShape(7.4, 8, 3.6), 'W', flat);
  const sweat = new Canvas(16, 16);
  for (const [x, y] of [[4, 5], [12, 9]]) sweat.draw(union(ellipse(x, y + 2, 2.6), limb(x, y - 3, 0.4, x, y + 1, 2)), 'W', {});
  const bang = new Canvas(16, 16);
  bang.draw(limb(8, 2.6, 2.6, 8, 8.4, 1.8), 'Y', {});
  bang.draw(ellipse(8, 13, 2.4), 'Y', {});
  const gleam = new Canvas(16, 16);
  gleam.draw(polygon([[8, 0], [10.4, 5.6], [16, 8], [10.4, 10.4], [8, 16], [5.6, 10.4], [0, 8], [5.6, 5.6]]), 'W', {});
  return [spark(false), spark(true), star, sweat, bang, gleam];
}

// The referee, 32x40: a stocky fellow with a big nose and a bigger mustache.
// Arm down, then arm up to count. Head in hair and skin, body in teal and white.
export function referee(up) {
  const c = new Canvas(32, 40);
  // Trousers and shoes
  for (const s of [-1, 1]) {
    c.draw(limb(16 + s * 3.4, 30, 3.4, 16 + s * 4, 36, 3), 'J', {});
    c.draw(ellipse(16 + s * 5, 38, 4, 2), 'K', flat);
  }
  const arm = (s, high) => {
    const hand = high ? [16 + s * 11.5, 6] : [16 + s * 10.5, 28.5];
    c.draw(limb(16 + s * 7, 20, 2.8, ...hand, 2.3), 'W', {});
    c.draw(ellipse(...hand, 3, 3), 'S', {});
    if (high) c.draw(limb(...hand, 1.4, hand[0], hand[1] - 4, 1.3), 'S', {});
  };
  arm(-1, false);
  // A round white shirt, belt, and bow tie
  c.draw(ellipse(16, 24.5, 8, 7.6), 'W', {});
  c.draw(limb(9.5, 30, 0.8, 22.5, 30, 0.8), 'K', flat);
  for (const y of [23, 26]) c.dots('K', [16, y]);
  arm(1, up);
  // Head: hair, ears, eyes, nose, mustache
  c.draw(ellipse(16, 8.6, 8, 7.6), 'H', {});
  for (const s of [-1, 1]) c.draw(ellipse(16 + s * 7.6, 10, 1.8, 2.2), 'S', {});
  c.draw(ellipse(16, 10.6, 6.8, 6), 'S', flat);
  c.draw(limb(10.5, 4.6, 1.6, 21, 4.2, 1.8), 'H', flat);
  for (const x of [13, 18]) c.dots('K', [x, 7], [x, 8], [x, 9]);
  c.draw(union(limb(15, 13, 1.6, 10.8, 13.8, 1), limb(16, 13, 1.6, 20.2, 13.8, 1)), 'K', flat);
  c.draw(ellipse(15.5, 10.8, 2.6, 2.1), 'S', {});
  c.draw(union(polygon([[16, 18.5], [12, 16.8], [12, 20.4]]), polygon([[16, 18.5], [20, 16.8], [20, 20.4]])), 'K', flat);
  return c;
}
