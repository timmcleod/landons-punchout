// Landon in the ring, seen from behind: 64x96, feet at the bottom.
// K black, H hair and shaded skin, S skin, P purple tank top, Y gold gloves and
// trunks, W white boots.
import { Canvas, ellipse, limb, polygon, union } from '../tools/draw.mjs';

const flat = { line: null };
const skin = { shade: 'H', deep: 2.6 };
const MID = 32;

// Gloves are [x from the middle, y, size]. "near" gloves are drawn last.
const POSES = {
  stand: { left: [-17, 37, 6.5], right: [17, 37, 6.5] },
  bob: { left: [-17, 39, 6.5], right: [17, 38, 6.5], crouch: 2 },
  dodge: { left: [-17, 40, 6.5], right: [14, 38, 6.5], turn: -20, crouch: 3, pivot: [32, 92], move: [12, 0] },
  duck: { left: [-13, 46, 6.5], right: [13, 46, 6.5], crouch: 20 },
  block: { left: [-7, 19, 7], right: [7, 19, 7], crouch: 3 },
  low: { left: [-7, 14, 7], right: [18, 42, 6.5], lean: 3, crouch: -1 },
  high: { left: [-8, 6, 7], right: [18, 40, 6.5], lean: 4, crouch: -4 },
  coil: { left: [-17, 46, 6.5], right: [22, 72, 7.5], crouch: 12, lean: 3, near: 'right' },
  star: { left: [-19, 52, 6.5], right: [7, 8, 9], crouch: -5, lean: -2 },
  hurt: { left: [-22, 50, 6.5], right: [22, 46, 6.5], turn: 12, crouch: 3, pivot: [32, 92], move: [-6, 0] },
  fall: { left: [-21, 30, 6.5], right: [21, 34, 6.5], turn: 28, crouch: 8, pivot: [32, 92], move: [-11, 0] },
  down: { left: [-19, 82, 6.5], right: [19, 82, 6.5], sit: true, crouch: 23, near: 'both' },
  win: { left: [-18, 9, 7], right: [18, 9, 7], crouch: -2 },
};
export const LANDON_POSES = Object.keys(POSES);

export function drawLandon(name) {
  const p = { crouch: 0, lean: 0, near: null, ...POSES[name] };
  const c = new Canvas(64, 96);
  c.pose({ pivot: [MID, 94], ...p, scale: 0.86 });
  const x = MID + p.lean, dy = p.crouch;

  const arm = (side, [gx, gy, r]) => {
    const sx = x + side * 12, sy = 48 + dy, hx = MID + gx, hy = gy + (p.sit ? 0 : dy * 0.6);
    const reach = Math.hypot(hx - sx, hy - sy), out = Math.max(2, 13 - reach * 0.32);
    const ex = (sx + hx) / 2 + side * out, ey = (sy + hy) / 2 + 3;
    c.draw(limb(sx, sy, 5, ex, ey, 4.2), 'S', skin);
    c.draw(limb(ex, ey, 4.4, hx, hy, 3.2), 'S', skin);
    c.draw(ellipse(sx, sy - 0.5, 5.6), 'S', skin);
    c.draw(ellipse(hx, hy, r), 'Y', {});
    c.draw(limb(hx - r * 0.5, hy + r * 0.62, 0.5, hx + r * 0.5, hy + r * 0.62, 0.5), 'K', flat);
  };
  const near = (side) => p.near === 'both' || p.near === side;

  if (!near('left')) arm(-1, p.left);
  if (!near('right')) arm(1, p.right);
  for (const side of [-1, 1]) {
    if (p.sit) {
      c.draw(ellipse(MID + side * 23, 91, 4, 4), 'W', {});
      c.draw(limb(x + side * 6, 88, 6, MID + side * 19, 90, 4.6), 'S', skin);
      c.draw(limb(x + side * 5, 87, 7, x + side * 10, 88, 6.4), 'Y', {});
      continue;
    }
    const foot = MID + side * (9 + Math.max(0, dy) * 0.25);
    c.draw(limb(x + side * 5.5, 70 + dy, 5.4, foot, 86, 4), 'S', skin);
    c.draw(union(limb(foot, 84, 3.8, foot, 90, 3.8), ellipse(foot + side, 91, 5.6, 3.4)), 'W', {});
  }
  // Trunks with a purple waistband, then the back and the tank top
  if (!p.sit) c.draw(union(...[-1, 1].map((side) => limb(x + side * 5, 67 + dy, 6.6, MID + side * (7.5 + Math.max(0, dy) * 0.2) + p.lean * 0.6, 75 + dy * 0.7, 6.4))), 'Y', {});
  c.draw(polygon([[x - 12, 47 + dy], [x + 12, 47 + dy], [x + 8, 62 + dy], [x - 8, 62 + dy]], 3.5), 'S', skin);
  c.draw(polygon([[x - 7, 45 + dy], [x - 4, 45 + dy], [x - 2, 50 + dy], [x + 2, 50 + dy], [x + 4, 45 + dy], [x + 7, 45 + dy], [x + 7.5, 52 + dy], [x + 10, 57 + dy], [x + 8.5, 64 + dy], [x - 8.5, 64 + dy], [x - 10, 57 + dy], [x - 7.5, 52 + dy]], 1.2), 'P', {});
  // Head from behind: ears, neck, and a lot of curls
  const hx = x + p.lean * 0.3, hy = 31 + dy + (p.sit ? 3 : 0);
  c.draw(limb(x, 45 + dy, 4.5, hx, hy + 6, 4.5), 'S', {});
  for (const side of [-1, 1]) c.draw(ellipse(hx + side * 10.5, hy + 2, 2.6, 3.4), 'S', {});
  c.draw(union(ellipse(hx, hy, 11.5, 11.5), ellipse(hx, hy + 5, 9, 7)), 'H', {});
  for (const [cx, cy, r] of [[-9.5, 2, 3.4], [9.5, 2, 3.4], [-10, -4, 3.6], [10, -4, 3.6], [-6, -9.5, 3.8], [6, -9.5, 3.8], [0, -11, 3.8], [-5.5, 9, 3], [5.5, 9, 3], [0, 10, 3]]) c.draw(ellipse(hx + cx, hy + cy, r), 'H', {});
  c.draw(union(ellipse(hx, hy - 1, 10, 9.6), ellipse(hx, hy + 5, 8, 5)), 'H', flat);
  // Each curl is a little hook of shadow under a glint of light.
  for (const [cx, cy] of [[-7, -5], [-1, -8], [5.5, -6], [-3.5, -2], [2.5, -2.5], [8, -0.5], [-8, 1.5], [-1, 3], [4.5, 3.5], [-5, 6], [1, 8]]) {
    c.draw(limb(hx + cx - 1.6, hy + cy + 1.4, 0.55, hx + cx + 0.8, hy + cy + 1.8, 0.55), 'K', flat);
    c.draw(limb(hx + cx + 0.8, hy + cy + 1.8, 0.55, hx + cx + 1.8, hy + cy, 0.55), 'K', flat);
    c.draw(limb(hx + cx - 1.6, hy + cy - 0.8, 0.5, hx + cx + 0.2, hy + cy - 1.4, 0.5), 'S', flat);
  }
  if (near('left')) arm(-1, p.left);
  if (near('right')) arm(1, p.right);
  return c;
}
