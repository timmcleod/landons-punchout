// Whoever you play as, seen from behind. The body is 64x96, feet at the bottom;
// the head is a separate picture, so one head serves every pose.
// K black, H hair and shaded skin, S skin, P shirt or jacket, Y gloves,
// J trousers, W white. Every player has their own colors for these.
import { Canvas, ellipse, limb, polygon, union } from '../tools/draw.mjs';

const flat = { line: null };
const skin = { shade: 'H', deep: 2.6 };
const MID = 32, SCALE = 0.86;

// Gloves are [x from the middle, y, size]. "near" gloves are drawn last.
// "even" poses are the same on both sides, which saves half of their tiles.
const POSES = {
  stand: { left: [-17, 37, 6.5], right: [17, 37, 6.5], even: true },
  bob: { left: [-17, 39, 6.5], right: [17, 39, 6.5], crouch: 2, even: true },
  dodge: { left: [-17, 40, 6.5], right: [14, 38, 6.5], turn: -20, crouch: 3, pivot: [32, 92], move: [12, 0] },
  duck: { left: [-13, 46, 6.5], right: [13, 46, 6.5], crouch: 20, even: true },
  block: { left: [-7, 19, 7], right: [7, 19, 7], crouch: 3, even: true },
  low: { left: [-7, 14, 7], right: [18, 42, 6.5], lean: 3, crouch: -1 },
  high: { left: [-8, 6, 7], right: [18, 40, 6.5], lean: 4, crouch: -4 },
  coil: { left: [-17, 46, 6.5], right: [22, 72, 7.5], crouch: 12, lean: 3, near: 'right' },
  star: { left: [-19, 52, 6.5], right: [7, 8, 9], crouch: -5, lean: -2 },
  hurt: { left: [-22, 50, 6.5], right: [22, 46, 6.5], turn: 14, crouch: 3, pivot: [32, 92], move: [-6, 0] },
  fall: { left: [-21, 30, 6.5], right: [21, 34, 6.5], turn: 28, crouch: 8, pivot: [32, 92], move: [-11, 0] },
  down: { left: [-19, 82, 6.5], right: [19, 82, 6.5], sit: true, crouch: 23, near: 'both', even: true },
  win: { left: [-18, 9, 7], right: [18, 9, 7], crouch: -2, even: true },
};
export const PLAYER_POSES = Object.keys(POSES);
export const isEven = (name) => !!POSES[name].even;

// Curls, seen from behind: little hooks of shadow under glints of light.
function hooks(c, spots) {
  for (const [x, y] of spots) {
    c.draw(limb(x - 1.6, y + 1.4, 0.55, x + 0.8, y + 1.8, 0.55), 'K', flat);
    c.draw(limb(x + 0.8, y + 1.8, 0.55, x + 1.8, y, 0.55), 'K', flat);
    c.draw(limb(x - 1.6, y - 0.8, 0.5, x + 0.2, y - 1.4, 0.5), 'S', flat);
  }
}
const bumps = (c, spots) => { for (const [x, y, r] of spots) c.draw(ellipse(x, y, r), 'H', {}); };
const strands = (c, lines, color = 'K') => { for (const [x1, y1, x2, y2] of lines) c.draw(limb(x1, y1, 0.5, x2, y2, 0.6), color, flat); };
const both = (list) => list.flatMap(([x, ...rest]) => [[-x, ...rest], [x, ...rest]]);
const ears = (c) => { for (const side of [-1, 1]) c.draw(ellipse(side * 10.5, 2, 2.6, 3.4), 'S', {}); };

// In the order the game numbers them: Landon first, then as in fighters/.
// "group": players with the same number share tiles. Colors are NES codes:
// H S, P Y, J W, then the shirt when tired. Heads are drawn around [0, 0].
export const PLAYERS = {
  landon: {
    group: 0, colors: { H: 0x17, S: 0x36, P: 0x03, Y: 0x28, J: 0x1C, W: 0x30 }, tired: 0x23,
    head(c) {
      ears(c);
      c.draw(union(ellipse(0, 0, 11.5), ellipse(0, 5, 9, 7)), 'H', {});
      bumps(c, [...both([[9.5, 2, 3.4], [10, -4, 3.6], [6, -9.5, 3.8], [5.5, 9, 3]]), [0, -11, 3.8], [0, 10, 3]]);
      c.draw(union(ellipse(0, -1, 10, 9.6), ellipse(0, 5, 8, 5)), 'H', flat);
      hooks(c, [[-7, -5], [-1, -8], [5.5, -6], [-3.5, -2], [2.5, -2.5], [8, -0.5], [-8, 1.5], [-1, 3], [4.5, 3.5], [-5, 6], [1, 8]]);
    },
  },
  // Waves to the jaw, and the jacket's fleece collar
  logan: {
    group: 3, jacket: 'P', shoes: 'W', colors: { H: 0x17, S: 0x36, P: 0x07, Y: 0x16, J: 0x0F, W: 0x30 }, tired: 0x17,
    head(c) {
      c.draw(union(ellipse(0, -1, 11.5, 11.5), polygon([[-10, 0], [10, 0], [10, 8], [-10, 8]], 2)), 'H', {});
      for (const side of [-1, 1]) for (const [x, y] of [[13, 9], [13.4, 3]]) c.draw(limb(side * 9, y - 5, 2.8, side * x, y, 1), 'H', {});
      c.draw(polygon([[-9, -4], [9, -4], [9, 9], [-9, 9]], 1), 'H', flat);
      strands(c, [[0, -11, 0, -4], ...both([[2, -9, 6, 0], [6, -8, 9.4, 0]]).map(([x1, y1, x2, y2]) => [x1, y1, Math.sign(x1) * Math.abs(x2), y2]), [-6, 1, -4, 8], [-1, 0, 0, 8], [5, 1, 4, 8]]);
      strands(c, [[-4, -8, -6.5, -2], [4, -8, 6.5, -2]], 'S');
      for (const [x, y, r] of [[-8, 13.5, 3.2], [8, 13.5, 3.2], [-3, 14.6, 3.4], [3, 14.6, 3.4]]) c.draw(ellipse(x, y, r), 'W', {});
    },
  },
  // Swept back, with the bow tie's band and a white collar
  matthew: {
    group: 1, jacket: 'K', colors: { H: 0x17, S: 0x36, P: 0x02, Y: 0x16, J: 0x0F, W: 0x30 }, tired: 0x22,
    head(c) {
      ears(c);
      c.draw(union(ellipse(0, -2, 10.4, 12), ellipse(0, 4, 8, 6)), 'H', {});
      bumps(c, [[-6, -12, 3], [0, -13.4, 3.4], [6, -12, 3]]);
      c.draw(ellipse(0, -5, 9, 8), 'H', flat);
      strands(c, [[-7, -6, -5, 2], [-3, -10, -2.4, -4], [-1, 0, -0.6, 5], [3.4, -9, 2.6, -2], [7, -6, 5, 3]]);
      strands(c, [[-5, -10, -5.4, -6], [1, -12, 0.6, -7], [5.4, -9, 5.2, -5]], 'S');
      c.draw(limb(-5.4, 13.6, 1.6, 5.4, 13.6, 1.6), 'W', {});
    },
  },
  // Short windswept curls, a chain, and a turned-up leather collar
  zac: {
    group: 1, jacket: 'K', colors: { H: 0x17, S: 0x36, P: 0x00, Y: 0x16, J: 0x00, W: 0x30 }, tired: 0x3D,
    head(c) {
      ears(c);
      c.draw(union(ellipse(0, -2, 10.4, 11), ellipse(0, 3, 8, 6)), 'H', {});
      bumps(c, [[-9, -5, 3.4], [-6, -10, 3.6], [0, -12.4, 3.6], [6.5, -11, 3.8], [10.4, -6, 3.6], [11, 0, 2.6]]);
      c.draw(ellipse(0.6, -4, 9, 8), 'H', flat);
      hooks(c, [[-5, -7], [1, -9], [6.5, -6], [-7, -1], [-1, -3], [4.5, -1], [-3, 3], [2, 5]]);
      c.draw(limb(-5, 11.4, 0.7, 5, 11.4, 0.7), 'W', flat);
      c.draw(polygon([[-7, 13], [7, 13], [8, 16], [-8, 16]], 0.6), 'P', {});
    },
  },
  // Shaggy down to the collar, on a neck like a fire hydrant
  hexumlite: {
    group: 2, polo: true, wide: 2, tall: 3, colors: { H: 0x17, S: 0x36, P: 0x30, Y: 0x16, J: 0x21, W: 0x30 }, tired: 0x10,
    head(c) {
      c.draw(limb(0, 14, 6, 0, 8, 6), 'S', {});
      c.draw(union(ellipse(0, -1, 11, 11.6), ellipse(0, 6, 9, 6)), 'H', {});
      for (const side of [-1, 1]) for (const [x, y] of [[12.6, 9], [13.2, 2]]) c.draw(limb(side * 8, y - 6, 3.4, side * x, y, 0.9), 'H', {});
      for (const x of [-6, -2, 2, 6]) c.draw(limb(x * 0.8, 7, 2.6, x, 13, 0.8), 'H', {});
      c.draw(union(ellipse(0, -1, 9.8, 9.8), ellipse(0, 6, 7.6, 4)), 'H', flat);
      strands(c, [[0, -11, -5, -2], [1, -11, 5, -3], [-3, -10, -9, -2], [5, -9, 9.6, -1], [-5, 1, -4, 9], [0, 0, 0, 9], [5, 1, 4, 9]]);
      strands(c, [[-1, -7, -3, -2], [2.4, -6, 3, -1], [-7, 1, -6.6, 6]], 'S');
      c.draw(limb(-6, 15.6, 1.4, 6, 15.6, 1.4), 'P', {});
    },
  },
};

export const HEAD = { size: 48, x: 24, y: 24, tilt: 20 };
export function drawHead(who, tilt) {
  const c = new Canvas(HEAD.size, HEAD.size);
  c.pose({ turn: tilt, scale: SCALE, move: [HEAD.x, HEAD.y] });
  c.draw(limb(0, 14, 4.5, 0, 6, 4.5), 'S', {});
  PLAYERS[who].head(c);
  return c;
}

// Where the middle of the head goes in a pose, and which way it tips.
export function headAt(who, name) {
  const p = { crouch: 0, lean: 0, turn: 0, pivot: [MID, 94], move: [0, 0], ...POSES[name] };
  const dx = MID + p.lean * 1.3 - p.pivot[0], dy = 31 + p.crouch + (p.sit ? 3 : 0) - (PLAYERS[who].tall ?? 0) - p.pivot[1];
  const a = p.turn * Math.PI / 180, cos = Math.cos(a), sin = Math.sin(a);
  return { x: Math.round((dx * cos - dy * sin) * SCALE + p.pivot[0] + p.move[0]), y: Math.round((dx * sin + dy * cos) * SCALE + p.pivot[1] + p.move[1]), tilt: Math.sign(p.turn) };
}

export function drawBody(who, name) {
  const p = { crouch: 0, lean: 0, near: null, ...POSES[name] };
  const { jacket, polo, shoes = 'K', wide = 0 } = PLAYERS[who];
  const c = new Canvas(64, 96);
  c.pose({ pivot: [MID, 94], ...p, scale: SCALE });
  const x = MID + p.lean, dy = p.crouch, long = jacket || polo;
  const leather = { shade: 'K', deep: 2.2 };

  const arm = (side, [gx, gy, r]) => {
    const sx = x + side * (12 + wide), sy = 48 + dy, hx = MID + gx + side * wide * 0.6, hy = gy + (p.sit ? 0 : dy * 0.6);
    const reach = Math.hypot(hx - sx, hy - sy), out = Math.max(2, 13 - reach * 0.32);
    const ex = (sx + hx) / 2 + side * out, ey = (sy + hy) / 2 + 3;
    if (jacket) {
      c.draw(limb(sx, sy, 5.2, ex, ey, 4.4), jacket, leather);
      c.draw(limb(ex, ey, 4.4, hx, hy, 3.4), jacket, leather);
      c.draw(ellipse(sx, sy - 0.5, 5.7), jacket, leather);
      if (jacket === 'K') {
        // Black, so all there is to see is the shine
        c.draw(limb(sx - 1, sy - 3.4, 0.9, ex - 1, ey - 2, 0.9), 'P', flat);
        c.draw(limb(ex - 1, ey - 1, 0.9, hx - 1, hy, 0.9), 'P', flat);
      }
    } else {
      c.draw(limb(sx, sy, 5 + wide * 0.4, ex, ey, 4.2 + wide * 0.4), 'S', skin);
      c.draw(limb(ex, ey, 4.4 + wide * 0.3, hx, hy, 3.2), 'S', skin);
      if (polo) c.draw(union(ellipse(sx, sy - 0.5, 7), limb(sx, sy, 6.6, sx + (ex - sx) * 0.6, sy + (ey - sy) * 0.6, 6)), 'P', {});
      else c.draw(ellipse(sx, sy - 0.5, 5.6), 'S', skin);
    }
    c.draw(ellipse(hx, hy, r), 'Y', {});
    c.draw(limb(hx - r * 0.5, hy + r * 0.62, 0.5, hx + r * 0.5, hy + r * 0.62, 0.5), 'K', flat);
  };
  const near = (side) => p.near === 'both' || p.near === side;

  if (!near('left')) arm(-1, p.left);
  if (!near('right')) arm(1, p.right);
  const leg = long ? ['J', {}] : ['S', skin], boot = long ? shoes : 'W';
  for (const side of [-1, 1]) {
    if (p.sit) {
      c.draw(ellipse(MID + side * 23, 91, 4, 4), boot, {});
      c.draw(limb(x + side * 6, 88, 6, MID + side * 19, 90, 4.6), ...leg);
      c.draw(limb(x + side * 5, 87, 7, x + side * 10, 88, 6.4), long ? 'J' : 'Y', {});
      continue;
    }
    const foot = MID + side * (9 + Math.max(0, dy) * 0.25);
    if (long) c.draw(ellipse(foot + side, 91, 5.6, 3.4), boot, {});
    c.draw(limb(x + side * 5.5, 70 + dy, long ? 6.2 : 5.4, foot, long ? 87 : 86, long ? 4.8 : 4), ...leg);
    if (!long) c.draw(union(limb(foot, 84, 3.8, foot, 90, 3.8), ellipse(foot + side, 91, 5.6, 3.4)), 'W', {});
  }
  // Trunks, or the seat of the trousers
  if (!p.sit) c.draw(union(...[-1, 1].map((side) => limb(x + side * 5, 67 + dy, 6.6, MID + side * (7.5 + Math.max(0, dy) * 0.2) + p.lean * 0.6, 75 + dy * 0.7, 6.4))), long ? 'J' : 'Y', {});
  if (long && !p.sit) {
    c.draw(limb(x, 72 + dy, 0.5, x, 78 + dy * 0.8, 0.5), 'K', flat);
    if (polo) for (const side of [-1, 1]) c.draw(polygon([[x + side * 4, 70 + dy], [x + side * 9, 70 + dy], [x + side * 9, 75 + dy], [x + side * 6.5, 77 + dy], [x + side * 4, 75 + dy]]), 'J', {});
  }
  const back = polygon([[x - 12 - wide, 47 + dy], [x + 12 + wide, 47 + dy], [x + 8 + wide * 0.4, 62 + dy], [x - 8 - wide * 0.4, 62 + dy]], 3.5);
  if (jacket) {
    // A yoke across the shoulders, a seam down the middle, and a hem
    c.draw(union(back, polygon([[x - 9.5, 58 + dy], [x + 9.5, 58 + dy], [x + 9.5, 67 + dy], [x - 9.5, 67 + dy]], 1.5)), jacket, {});
    const seam = jacket === 'K' ? 'P' : 'K';
    for (const side of [-1, 1]) {
      c.draw(limb(x, 53 + dy, 0.6, x + side * 12, 51 + dy, 0.6), seam, flat);
      c.draw(limb(x + side * 9, 55 + dy, 1.6, x + side * 8, 65 + dy, 1.2), seam, flat);
    }
    c.draw(limb(x, 53 + dy, 0.6, x, 68 + dy, 0.6), seam, flat);
    c.draw(limb(x - 9, 65 + dy, 0.5, x + 9, 65 + dy, 0.5), seam, flat);
  } else if (polo) {
    c.draw(union(back, polygon([[x - 8, 58 + dy], [x + 8, 58 + dy], [x + 8, 66 + dy], [x - 8, 66 + dy]], 1.5)), 'P', {});
    for (const side of [-1, 1]) {
      c.draw(limb(x + side * 3, 52 + dy, 0.5, x + side * 9, 54 + dy, 0.6), 'K', flat);
      c.draw(limb(x + side * 9, 54 + dy, 0.6, x + side * 7, 60 + dy, 0.5), 'K', flat);
    }
    c.draw(limb(x, 54 + dy, 0.5, x, 63 + dy, 0.5), 'K', flat);
  } else {
    c.draw(back, 'S', skin);
    c.draw(polygon([[x - 7, 45 + dy], [x - 4, 45 + dy], [x - 2, 50 + dy], [x + 2, 50 + dy], [x + 4, 45 + dy], [x + 7, 45 + dy], [x + 7.5, 52 + dy], [x + 10, 57 + dy], [x + 8.5, 64 + dy], [x - 8.5, 64 + dy], [x - 10, 57 + dy], [x - 7.5, 52 + dy]], 1.2), 'P', {});
  }
  if (near('left')) arm(-1, p.left);
  if (near('right')) arm(1, p.right);
  if (p.even) for (const row of c.rows) for (let i = 0; i < MID; i++) row[63 - i] = row[i];
  return c;
}
