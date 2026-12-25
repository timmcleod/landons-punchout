// Landon, face to face: 64x64, for the title screen and the talking scenes.
// d dark, t brown, l highlight, s skin, p purple, q light purple, w white, g gold
import { Canvas, ellipse, limb, polygon, union } from '../tools/draw.mjs';

export const MOODS = ['smile', 'talk', 'tired', 'cheer'];

// Curls, back to front: x, y, size.
const BACK = [[16, 30, 3.4], [15, 24, 4.2], [16, 17.5, 4.6], [20, 12, 5], [26, 8.5, 5], [33, 7, 5.2], [40, 8.5, 5], [46, 13, 5], [49, 19.5, 4.6], [49.5, 26, 4], [48, 31.5, 3.2]];
const FRONT = [[45, 18, 3.8], [20, 18.5, 3.8], [40, 14.5, 4.2], [25, 15, 4.2], [33, 13, 4.6], [36.5, 16.5, 3], [29, 17, 3], [46.5, 23, 2.6], [18.5, 23.5, 2.6]];

export function portrait(mood) {
  const c = new Canvas(64, 64);
  const plain = { line: null };
  // Shirt and neck
  c.draw(polygon([[4, 57], [22, 50], [43, 50], [60, 57], [66, 70], [-2, 70]], 2), 'p', { line: 'q', width: 1.6 });
  c.draw(limb(10, 59, 0.6, 14, 64, 0.6), 'q', plain);
  c.draw(limb(54, 59, 0.6, 50, 64, 0.6), 'q', plain);
  c.draw(ellipse(32.5, 49, 12.5, 7), 'q', plain);
  c.draw(ellipse(32.5, 47.5, 10.5, 6), 's', plain);
  c.draw(polygon([[24, 38], [41, 38], [41, 49], [24, 49]]), 's', plain);
  c.draw(ellipse(32.5, 43, 9.5, 6), 't', plain);
  // Hair behind, ears, face
  const curl = ([x, y, r]) => {
    c.draw(ellipse(x, y, r), 't', { line: 'd' });
    c.draw(limb(x - r * 0.45, y - r * 0.1, 0.6, x + r * 0.1, y - r * 0.5, 0.6), 'l', plain);
    c.draw(limb(x + r * 0.1, y + r * 0.35, 0.5, x + r * 0.45, y, 0.5), 'd', plain);
  };
  c.draw(ellipse(32.5, 19, 15, 12), 't', plain);
  BACK.forEach(curl);
  for (const x of [18, 47]) c.draw(ellipse(x, 31, 3, 4.5), 's', { line: 't' });
  const face = union(ellipse(32.5, 26, 14.5, 15), ellipse(32.5, 33.5, 12.6, 12.5));
  c.draw(face, 's', { line: 't' });
  FRONT.forEach(curl);
  // Eyebrows, eyes, nose
  const tired = mood === 'tired', cheer = mood === 'cheer', up = cheer ? -1 : 0;
  c.draw(limb(21, 24.5 + up + (tired ? 1 : 0), 0.8, 25, 22.6 + up, 1), 't', plain);
  c.draw(limb(25, 22.6 + up, 1, 29, 23.4 + up - (tired ? 1 : 0), 0.8), 't', plain);
  c.draw(limb(36, 23.4 + up - (tired ? 1 : 0), 0.8, 40, 22.6 + up, 1), 't', plain);
  c.draw(limb(40, 22.6 + up, 1, 44, 24.5 + up + (tired ? 1 : 0), 0.8), 't', plain);
  for (const x of [25, 40]) {
    if (cheer) {
      c.draw(limb(x - 3, 28, 0.6, x, 26.4, 0.7), 'd', plain);
      c.draw(limb(x, 26.4, 0.7, x + 3, 28, 0.6), 'd', plain);
    } else if (tired) {
      c.draw(limb(x - 3, 27, 0.6, x + 3, 27, 0.6), 'd', plain);
      c.draw(limb(x - 1.5, 28.5, 0.5, x + 1.5, 28.5, 0.5), 't', plain);
    } else {
      c.draw(ellipse(x, 27.6, 3.4, 2.5), 'w', { line: 'd' });
      c.draw(ellipse(x + 0.3, 27.8, 1.5, 1.7), 'd', plain);
    }
  }
  c.draw(limb(34.5, 29, 0.5, 35.5, 32, 0.5), 't', plain);
  c.draw(limb(30, 34, 0.7, 35, 34, 0.7), 't', plain);
  c.dots('d', [30, 33], [34, 33]);
  // Smile lines and mouth
  if (tired) {
    c.draw(ellipse(32.5, 39.5, 3.4, 2.2), 'd', plain);
    c.draw(ellipse(32.5, 40.6, 2, 0.9), 't', plain);
    c.draw(ellipse(47.5, 21, 1.6, 2.4), 'w', plain);
  } else {
    c.draw(limb(24, 35, 0.5, 23.6, 37.5, 0.5), 't', plain);
    c.draw(limb(41, 35, 0.5, 41.4, 37.5, 0.5), 't', plain);
    const drop = { smile: 3.6, talk: 5.5, cheer: 7 }[mood];
    const mouth = (x, y) => Math.max(ellipse(32.5, 37, 7.5, drop)(x, y), 36.6 - y);
    c.draw(mouth, 'd', plain);
    c.draw((x, y) => Math.max(ellipse(32.5, 37, 6.4, drop)(x, y), 37 - y, y - (mood === 'smile' ? 39.2 : 38.9)), 'w', plain);
    if (cheer) c.draw(ellipse(32.5, 42.4, 3, 1.2), 't', plain);
    c.dots('t', [25, 36], [39, 36]);
  }
  c.draw(limb(30.5, 44.6 + (cheer ? 0.6 : 0), 0.5, 34.5, 44.6 + (cheer ? 0.6 : 0), 0.5), 't', plain);
  return c;
}
