// The title: big letters over a blue tiled panel, and the gloves by the menu.
// "." is black, B blue, then C cream, O orange, and R red from top to bottom.
import { Canvas, ellipse, limb, overlap, polygon, union, without } from '../tools/draw.mjs';

const flat = { line: null };
export const LOGO = { width: 216, height: 48 };     // letters only; the panel goes on around them

const box = (x1, y1, x2, y2, round = 0) =>
  polygon([[x1 + round, y1 + round], [x2 - round, y1 + round], [x2 - round, y2 - round], [x1 + round, y2 - round]], round);

// Each letter fills x to x + w, y to y + h, with strokes s wide.
const LETTERS = {
  P: (x, y, w, h, s) => union(box(x, y, x + s, y + h, 1), without(box(x, y, x + w, y + h * 0.6, 8), box(x + s, y + s, x + w - s, y + h * 0.6 - s, 3))),
  U: (x, y, w, h, s) => overlap(without(box(x, y - 20, x + w, y + h, 7), box(x + s, y - 30, x + w - s, y + h - s, 3)), (px, py) => y - py),
  N: (x, y, w, h, s) => union(box(x, y, x + s, y + h, 1), box(x + w - s, y, x + w, y + h, 1), polygon([[x, y], [x + s, y], [x + w, y + h], [x + w - s, y + h]])),
  C: (x, y, w, h, s) => without(LETTERS.O(x, y, w, h, s), box(x + w - s - 1, y + h * 0.36, x + w + 4, y + h * 0.64)),
  H: (x, y, w, h, s) => union(box(x, y, x + s, y + h, 1), box(x + w - s, y, x + w, y + h, 1), box(x + 1, y + (h - s) / 2, x + w - 1, y + (h + s) / 2)),
  O: (x, y, w, h, s) => without(box(x, y, x + w, y + h, 7), box(x + s, y + s, x + w - s, y + h - s, 3)),
  T: (x, y, w, h, s) => union(box(x, y, x + w, y + s, 1), box(x + (w - s) / 2, y, x + (w + s) / 2, y + h, 1)),
  '!': (x, y, w, h) => union(polygon([[x, y], [x + w, y], [x + w - 1.5, y + h * 0.66], [x + 1.5, y + h * 0.66]]), box(x, y + h * 0.78, x + w, y + h, 1)),
};

export function logo() {
  const c = new Canvas(LOGO.width, LOGO.height);
  c.rows = c.rows.map((r, y) => r.map((_, x) => (x & 3) === 3 || (y & 3) === 3 ? '.' : 'B'));
  // The first letter is taller. Everything starts on a tile, so that equal
  // letters share tiles.
  const shapes = [LETTERS.P(1, 1, 28, 45, 9)];
  [...'UNCHOUT'].forEach((l, i) => shapes.push(LETTERS[l](33 + i * 24, 9, 20, 37, 7)));
  for (const i of [0, 1]) shapes.push(LETTERS['!'](201 + i * 8, 9, 5, 37));
  const word = union(...shapes);
  c.draw((x, y) => Math.min(word(x, y) - 1, word(x - 2, y - 1.5)), '.', flat);
  const ink = new Canvas(LOGO.width, LOGO.height);
  ink.draw(word, 'x', flat);
  ink.rows.forEach((r, y) => r.forEach((p, x) => {
    if (p !== 'x') return;
    const odd = (x + y) & 1;
    c.rows[y][x] = y < 14 ? 'C' : y < 18 ? (odd ? 'C' : 'O') : y < 30 ? 'O' : y < 34 ? (odd ? 'O' : 'R') : 'R';
  }));
  return c;
}

// 24x16, pointing right.
export function glove() {
  const c = new Canvas(24, 16);
  c.draw(box(0.5, 4, 7, 13.5, 1), 'W', {});
  c.draw(limb(8, 8.6, 4.6, 12, 8.4, 5), 'R', {});
  c.draw(ellipse(15.5, 7.8, 7.4, 7), 'R', {});
  c.draw(limb(11, 11.5, 2.2, 16, 12.4, 2.4), 'R', {});
  c.draw(limb(14, 3.8, 0.9, 18, 4.2, 0.9), 'W', flat);
  return c;
}
