// The opponents, seen from the front: 112x128, feet at the bottom.
// Every one is built on the same skeleton; "dress" and "head" make each one
// different. Colors: K black, S skin, D dark skin, G glove, O outfit, W white.
// Each 16x16 square of the finished picture gets one of four palettes: K S D,
// K S G, K O W, or K R W (the status bar's red and white).
import { Canvas, ellipse, limb, overlap, polygon, union, without } from '../tools/draw.mjs';

const flat = { line: null };
const MID = 56;

// Offsets from standing still. Gloves are [x from the middle, y, size].
const POSES = {
  ready: { left: [-19, 52, 9.5], right: [19, 52, 9.5], face: 'calm' },
  sway: { left: [-20, 55, 9.5], right: [18, 53, 9.5], face: 'calm', crouch: 3, lean: 1 },
  low: { left: [-17, 78, 9.5], right: [17, 78, 9.5], face: 'calm', crouch: 1 },
  wind: { left: [-40, 44, 10], right: [16, 56, 9], face: 'mean', lean: 4, crouch: 2 },
  punch: { left: [-8, 100, 14.5], right: [22, 60, 8.5], face: 'mean', lean: -3, crouch: 6, over: true },
  // Wide and low, then across: the one to duck.
  load: { left: [-43, 82, 11.5], right: [14, 52, 9], face: 'mean', lean: 6, crouch: 5 },
  hook: { left: [12, 76, 14], right: [27, 56, 8.5], face: 'mean', lean: -5, crouch: 4, over: true },
  coil: { left: [-20, 58, 9], right: [34, 100, 10], face: 'mean', lean: 5, crouch: 12 },
  upper: { left: [-24, 72, 9], right: [6, 62, 15], face: 'mean', lean: -3, crouch: -2, over: true },
  hit: { left: [-36, 70, 9], right: [31, 62, 9], face: 'ouch', lean: -3, headX: -9, headY: 1 },
  body: { left: [-15, 90, 9], right: [15, 90, 9], face: 'oof', crouch: 11, headY: 6 },
  dazed: { left: [-29, 94, 9], right: [29, 92, 9], face: 'dazed', headX: 3, headY: 4, crouch: 4 },
  fall: { left: [-38, 40, 9], right: [36, 34, 9], face: 'ouch', turn: -32, scale: 0.88, pivot: [56, 122], move: [19, 0] },
  down: { left: [-32, 60, 9], right: [32, 60, 9], face: 'dazed', turn: -90, scale: 0.8, pivot: [56, 122], move: [48, -18] },
  taunt: { left: [-32, 74, 9], right: [32, 74, 9], face: 'taunt', headY: -1 },
  win: { left: [-37, 24, 10], right: [37, 24, 10], face: 'happy', crouch: -1 },
};
// In the order the game numbers them. ">" draws the pose the other way around.
export const POSE_ORDER = ['ready', 'sway', 'low', 'wind', '>wind', 'punch', '>punch', 'load', '>load', 'hook', '>hook', 'coil', 'upper', 'hit', '>hit', 'body', 'dazed', 'fall', 'down', 'taunt', 'win'];

// ---- Faces ---------------------------------------------------------------

function eyes(c, h, face, { gap = 5.5, size = 2.6, brow = 'K', sleepy } = {}) {
  const y = h.y - 1;
  for (const side of [-1, 1]) {
    const x = h.x + side * gap;
    if (face === 'dazed') {
      c.draw(limb(x - 2, y - 2, 0.5, x + 2, y + 2, 0.5), 'K', flat);
      c.draw(limb(x - 2, y + 2, 0.5, x + 2, y - 2, 0.5), 'K', flat);
    } else if (face === 'ouch' || face === 'oof') {
      c.draw(limb(x + side * 2.4, y - 2, 0.6, x - side * 1.6, y, 0.6), 'K', flat);
      c.draw(limb(x + side * 2.4, y + 2, 0.6, x - side * 1.6, y, 0.6), 'K', flat);
    } else if (face === 'happy') {
      c.draw(limb(x - 2.5, y + 1, 0.6, x, y - 1, 0.6), 'K', flat);
      c.draw(limb(x, y - 1, 0.6, x + 2.5, y + 1, 0.6), 'K', flat);
    } else if (sleepy && face !== 'mean') {
      c.draw(limb(x - 2.8, y, 0.7, x + 2.8, y, 0.7), 'K', flat);
      c.draw(limb(x - 1.6, y + 2, 0.4, x + 1.6, y + 2, 0.4), 'D', flat);
    } else {
      c.draw(ellipse(x, y, size + 0.6, size), 'W', { line: 'K' });
      c.draw(ellipse(x - side * 0.8, y + 0.4, 1.2, 1.5), 'K', flat);
    }
    const tilt = face === 'mean' ? 1.8 : face === 'ouch' || face === 'oof' || face === 'dazed' ? -1.4 : 0;
    if (brow) c.draw(limb(x - side * 3, y - 4.4 + tilt, 0.9, x + side * 3, y - 4.4 - tilt, 0.9), brow, flat);
  }
}

function mouth(c, h, face, { y = 8.5, wide = 5 } = {}) {
  const at = h.y + y;
  if (face === 'calm') c.draw(limb(h.x - wide * 0.7, at, 0.6, h.x + wide * 0.7, at, 0.6), 'K', flat);
  else if (face === 'mean') {
    c.draw(polygon([[h.x - wide, at - 1.4], [h.x + wide, at - 1.4], [h.x + wide - 1, at + 2], [h.x - wide + 1, at + 2]], 0.8), 'W', { line: 'K' });
    c.draw(limb(h.x - wide, at + 0.3, 0.3, h.x + wide, at + 0.3, 0.3), 'K', flat);
  } else if (face === 'happy') {
    c.draw(overlap(ellipse(h.x, at - 2, wide + 1, 6), (x, y2) => at - 2 - y2), 'K', flat);
    c.draw(overlap(ellipse(h.x, at - 2, wide - 0.4, 5), (x, y2) => at - 1.4 - y2, (x, y2) => y2 - at - 0.4), 'W', flat);
  } else if (face === 'dazed') {
    c.draw(ellipse(h.x + 1, at + 0.5, 3, 2), 'K', flat);
    c.draw(ellipse(h.x + 3, at + 3, 1.6, 2.4), 'G', flat);
  } else if (face === 'taunt') {
    c.draw(ellipse(h.x, at, 4.4, 4.6), 'K', flat);
    c.draw(ellipse(h.x, at + 2.4, 2.6, 1.6), 'G', flat);
  } else {
    c.draw(ellipse(h.x, at + 0.5, 3.6, 3), 'K', flat);
    c.draw(limb(h.x - 2, at - 1, 0.6, h.x + 2, at - 1, 0.6), 'W', flat);
  }
}

const nose = (c, h, r = 2.4) => c.draw(ellipse(h.x, h.y + 3.4, r + 0.4, r), 'S', { shade: 'D', deep: 1.6 });
const moustache = (c, h, color, curl) => {
  for (const side of [-1, 1]) {
    c.draw(limb(h.x + side * 1.5, h.y + 6, 1.9, h.x + side * 7, h.y + 7 , 1.1), color, flat);
    if (curl) c.draw(limb(h.x + side * 7, h.y + 7, 1.1, h.x + side * 9.5, h.y + 3.6, 0.8), color, flat);
  }
};

// From the bell to the reed: black wood, silver keys, and a light edge so that
// it shows up against a tuxedo.
function oboe(c, [x1, y1], [x2, y2]) {
  const at = (t) => [x1 + (x2 - x1) * t, y1 + (y2 - y1) * t];
  c.draw(limb(...at(0.8), 1.3, ...at(1), 1.2), 'W', flat);
  c.draw(union(limb(...at(0.1), 3.8, ...at(0.86), 3.2), limb(...at(0), 6.4, ...at(0.14), 3.4)), 'K', { line: 'W' });
  for (const t of [0.3, 0.42, 0.54, 0.66, 0.78]) c.draw(ellipse(...at(t), 1.1), 'W', flat);
}

// A bass drum, tipped toward you, with a lightning bolt on the skin.
function drum(c, x, y, r) {
  const k = r / 20;
  c.draw(union(ellipse(x + r * 0.22, y - r * 0.2, r, r * 0.92), ellipse(x + r * 0.1, y - r * 0.1, r, r * 0.95)), 'R', {});
  c.draw(ellipse(x, y, r, r * 0.95), 'R', {});
  c.draw(ellipse(x, y, r * 0.84, r * 0.8), 'W', {});
  c.draw(polygon([[x + 3 * k, y - 12 * k], [x - 7 * k, y + 2 * k], [x - k, y + 2 * k], [x - 4 * k, y + 12 * k], [x + 7 * k, y - 3 * k], [x + k, y - 3 * k]]), 'K', flat);
}

// A thick red psychology book, closed, coming your way.
function book(c, x, y, w, h, turn) {
  c.pose({ turn, pivot: [x, y] });
  const k = w / 24;
  c.draw(polygon([[x - w, y - h], [x + w, y - h], [x + w, y + h], [x - w, y + h]], 1), 'R', {});
  // Pages along the bottom, and the spine
  c.draw(polygon([[x - w + 3, y + h - 5 * k], [x + w - 1, y + h - 5 * k], [x + w - 1, y + h - 1.5], [x - w + 3, y + h - 1.5]]), 'W', {});
  c.draw(limb(x - w + 5 * k, y - h, 0.8, x - w + 5 * k, y + h - 5 * k, 0.8), 'K', flat);
  // The Greek letter psi
  const cx = x + 2 * k, cy = y - 2.5 * k, line = (...p) => c.draw(limb(cx + p[0] * k, cy + p[1] * k, k, cx + p[2] * k, cy + p[3] * k, k), 'W', flat);
  line(0, -9, 0, 9);
  for (const side of [-1, 1]) { line(side * 7, -8, side * 6, -1); line(side * 6, -1, 0, 3); }
  c.pose({});
}

// ---- The cast ------------------------------------------------------------

export const LOOKS = {
  // Curls parted in the middle, black sunglasses, goatee, a brown leather
  // jacket with a fleece collar, black jeans, and white high-tops. Works at
  // the drum place, and brought some of it along.
  logan: {
    shoulder: 21, waist: 14, hip: 13, arm: 5.6, leg: 7, headY: 34, rx: 11.5, ry: 15, big: 1.2, tee: 'K', sleeve: 'O', shorts: 'K', long: 'K', belt: 'K', boot: 'W', hightop: true, extra: ['extra', 'extra2'],
    poses: {
      coil: { left: [-27, 46, 8.5], right: [25, 62, 8.5], face: 'mean', crouch: 0, lean: 0 },
      extra2: { left: [-25, 62, 8.5], right: [27, 46, 8.5], face: 'mean', crouch: 1 },
      extra: { left: [-34, 48, 9.5], right: [34, 48, 9.5], face: 'mean', crouch: 3 },
      upper: { left: [-40, 58, 9], right: [40, 58, 9], face: 'mean', crouch: 0, lean: 0, over: false },
    },
    dress(c, b) {
      const y = b.crouch;
      for (const side of [-1, 1]) {
        // Jacket, open down the front, with a zipper and a pocket
        c.draw(polygon([[b.x + side * 5, 50 + y], [b.x + side * 17, 51 + y], [b.x + side * 17, 66 + y], [b.x + side * 14, 88 + y], [b.x + side * 6, 88 + y], [b.x + side * 5, 66 + y]], 1), 'O', {});
        c.draw(limb(b.x + side * 5.5, 68 + y, 0.5, b.x + side * 6.5, 87 + y, 0.5), 'W', flat);
        c.draw(limb(b.x + side * 9, 77 + y, 0.5, b.x + side * 13, 75 + y, 0.5), 'K', flat);
      }
      // Fleece collar
      for (const side of [-1, 1]) for (const [x, dy, r] of [[12, 51, 4.6], [9, 57, 4.2], [6, 62, 3.4]]) c.draw(ellipse(b.x + side * x, dy + y, r), 'W', {});
      for (const side of [-1, 1]) for (const [x, dy, r] of [[11.5, 52, 3.4], [8, 58, 2.9]]) c.draw(ellipse(b.x + side * x, dy + y, r), 'W', flat);
      // Taking a break: a game controller
      if (b.pose === 'taunt') {
        c.draw(union(ellipse(b.x - 9, 74, 5.4, 6.4), ellipse(b.x + 9, 74, 5.4, 6.4), polygon([[b.x - 10, 69], [b.x + 10, 69], [b.x + 8, 75], [b.x - 8, 75]], 2)), 'W', {});
        c.draw(limb(b.x - 10, 73, 0.8, b.x - 5, 73, 0.8), 'K', flat);
        c.draw(limb(b.x - 7.5, 70.5, 0.8, b.x - 7.5, 75.5, 0.8), 'K', flat);
        for (const [x, y] of [[5, 74], [9, 71]]) c.draw(ellipse(b.x + x, y, 1.5), 'K', flat);
      }
    },
    back(c, h) {
      // Loose waves down to the jaw, dark underneath
      for (const side of [-1, 1]) {
        for (const [x, y, r] of [[13, -6, 5], [14.5, 1, 4.2], [12, 7, 3.8]]) c.draw(ellipse(h.x + side * x, h.y + y, r), 'D', {});
        for (const [x, y] of [[15, 10], [17.5, 4], [18, -3], [16.5, -9]]) c.draw(limb(h.x + side * (x - 4), h.y + y - 1, 1.5, h.x + side * x, h.y + y, 0.7), 'D', {});
        for (const [x, y] of [[13, 8], [15.5, 3], [15, -4]]) c.draw(limb(h.x + side * (x - 2), h.y + y - 2, 0.7, h.x + side * x, h.y + y + 1, 0.7), 'K', flat);
      }
    },
    head(c, h, face) {
      nose(c, h, 2.2);
      // Sunglasses. They stay on no matter what.
      for (const side of [-1, 1]) {
        const x = h.x + side * 5.6, y = h.y - 0.6;
        c.draw(polygon([[x - side * 4.4, y - 2.6], [x + side * 5.2, y - 3.2], [x + side * 4.4, y + 2.2], [x + side * 1, y + 3.4], [x - side * 3.4, y + 2.4]], 0.6), 'K', flat);
        c.draw(limb(x - 2, y + 0.8, 0.45, x + 0.4, y - 1.6, 0.45), 'S', flat);
        const tilt = face === 'mean' ? 1.4 : 0;
        c.draw(limb(x - side * 3, y - 5.6 + tilt, 0.8, x + side * 3, y - 5.9 - tilt, 0.9), 'K', flat);
      }
      c.draw(limb(h.x - 2, h.y - 2.6, 0.8, h.x + 2, h.y - 2.6, 0.8), 'K', flat);
      mouth(c, h, face === 'taunt' ? 'calm' : face, { y: 9, wide: 4 });
      // Wisp of a moustache, and a goatee along the chin
      for (const side of [-1, 1]) {
        c.draw(limb(h.x + side * 1.6, h.y + 6.3, 0.45, h.x + side * 5, h.y + 7.6, 0.45), 'K', flat);
        c.draw(limb(h.x + side * 5.5, h.y + 12.2, 0.6, h.x, h.y + 14.4, 1.5), 'K', flat);
      }
      // Parted in the middle: a curtain sweeps down each side of the forehead
      for (const side of [-1, 1]) {
        const at = (x, y) => [h.x + side * x, h.y + y];
        c.draw(polygon([at(-0.6, -18), at(8, -17.5), at(14, -12), at(15.5, -3), at(13, 2), at(11.4, -3), at(8.4, -8.6), at(3, -11.6), at(-0.2, -13.6)], 1.2), 'D', {});
        // Dark strands following the sweep
        for (const line of [[[2, -16.5], [8, -13.6], [12, -7]], [[3, -13.6], [8, -11], [11.6, -4]], [[7, -17], [12.6, -12.6], [14.4, -5]]]) {
          c.draw(limb(...at(...line[0]), 0.5, ...at(...line[1]), 0.8), 'K', flat);
          c.draw(limb(...at(...line[1]), 0.8, ...at(...line[2]), 0.5), 'K', flat);
        }
      }
    },
    front(c, b) {
      if (b.pose === 'coil' || b.pose === 'extra2') {
        // The kit: two pads and a cymbal's worth of rack, and flying sticks
        const flip = b.pose === 'coil' ? 1 : -1;
        c.draw(limb(18, 84, 1.6, 94, 84, 1.6), 'W', { line: 'K' });
        for (const x of [20, 92]) c.draw(limb(x, 84, 1.6, x, 122, 1.6), 'W', { line: 'K' });
        for (const x of [24, 56, 88]) {
          c.draw(ellipse(x, 79, 14.5, 6.4), 'K', { line: 'W' });
          c.draw(ellipse(x, 78, 9, 3.4), 'W', flat);
        }
        for (const side of [-1, 1]) {
          const up = side === -flip;
          c.draw(up ? limb(56 + side * 27, 44, 1.3, 56 + side * 14, 28, 1.3) : limb(56 + side * 25, 62, 1.3, 56 + side * 33, 76, 1.3), 'W', { line: 'K' });
        }
      }
      if (b.pose === 'extra') drum(c, 56, 78, 20);
      if (b.pose === 'upper') drum(c, 54, 84, 40);
    },
  },
  // Pajamas and a nightcap. Never quite awake.
  snooze: {
    shoulder: 20, waist: 14, hip: 13, arm: 5.5, leg: 7, headY: 35, rx: 13, ry: 14, big: 1.25, long: true, boot: 'W',
    dress(c, b) {
      for (const x of [-9, 0, 9]) c.draw(overlap(b.trunks, (x0) => Math.abs(x0 - b.x - x) - 1), 'W', flat);
    },
    head(c, h, face) {
      eyes(c, h, face, { sleepy: true }); nose(c, h); mouth(c, h, face);
      c.draw(union(polygon([[h.x - 13, h.y - 7], [h.x - 6, h.y - 25], [h.x + 6, h.y - 26], [h.x + 13, h.y - 7]], 2), limb(h.x + 3, h.y - 24, 4, h.x + 19, h.y - 9, 2.4)), 'O', {});
      c.draw(limb(h.x - 12, h.y - 7.5, 3, h.x + 12, h.y - 7.5, 3), 'W', {});
      c.draw(ellipse(h.x + 20, h.y - 5, 4.2), 'W', {});
      if (face === 'calm') c.draw(ellipse(h.x + 5, h.y + 11, 1.4, 2), 'W', flat);
    },
  },
  // Black tuxedo, square glasses, hair swept back, chin beard. The oboe never
  // leaves his hand.
  matthew: {
    shoulder: 22, waist: 15, hip: 14, arm: 5.8, leg: 7, headY: 35, rx: 12, ry: 15.5, big: 1.2, tee: 'K', sleeve: 'K', shorts: 'K', long: 'K', belt: 'O', boot: 'K',
    poses: {
      coil: { left: [-9, 62, 7.5], right: [11, 74, 7.5], face: 'puff', crouch: 3, lean: 0, headY: -2 },
      upper: { left: [-13, 60, 8], right: [13, 62, 8], face: 'puff', crouch: 5, lean: 0, headY: 1, over: false },
    },
    dress(c, b) {
      const y = b.crouch;
      // Shirt front, satin lapels, studs
      c.draw(polygon([[b.x - 9, 50 + y], [b.x + 9, 50 + y], [b.x + 1, 82 + y], [b.x - 1, 82 + y]], 1), 'W', {});
      for (const side of [-1, 1]) c.draw(polygon([[b.x + side * 8, 50 + y], [b.x + side * 14, 52 + y], [b.x + side * 13, 62 + y], [b.x + side * 1.5, 83 + y]], 0.8), 'O', {});
      for (const down of [66, 73]) c.draw(ellipse(b.x, down + y, 0.9), 'K', flat);
    },
    head(c, h, face) {
      const awake = face === 'calm' || face === 'mean', shut = face === 'puff' || face === 'taunt';
      nose(c, h, 2);
      if (face === 'puff') {
        // Cheeks full of air
        for (const side of [-1, 1]) c.draw(ellipse(h.x + side * 7.5, h.y + 8.5, 4.4, 3.8), 'S', { shade: 'D', deep: 1.6 });
      } else if (face === 'taunt') {
        c.draw(limb(h.x - 4, h.y + 8, 0.6, h.x, h.y + 9.6, 0.7), 'K', flat);
        c.draw(limb(h.x, h.y + 9.6, 0.7, h.x + 4, h.y + 8, 0.6), 'K', flat);
      } else mouth(c, h, face, { y: 9.5, wide: 4 });
      // Beard along the chin
      for (const side of [-1, 1]) c.draw(limb(h.x + side * 7, h.y + 11, 0.7, h.x, h.y + 14.4, 1.6), 'D', flat);
      // Square glasses, with room for the nose between them
      if (!awake) eyes(c, h, shut ? 'happy' : face, { gap: 6.4, brow: null });
      for (const side of [-1, 1]) {
        const x = h.x + side * 6.4, y = h.y - 0.4;
        const box = (n) => polygon([[x - n, y - n], [x + n, y - n], [x + n, y + n - 0.6], [x - n, y + n - 0.6]]);
        c.draw(without(box(4.3), box(3.5)), 'K', flat);
        if (awake) c.draw(ellipse(x - side * 0.4, y + 0.2, 1.2, 1.5), 'K', flat);
        if (face === 'mean') c.draw(limb(x - side * 3, y - 4.4, 0.8, x + side * 3, y - 6.4, 0.8), 'K', flat);
        else c.draw(limb(x - side * 2.6, y - 6, 0.6, x + side * 2.6, y - 6, 0.6), 'D', flat);
      }
      c.draw(limb(h.x - 2.2, h.y - 2.6, 0.45, h.x + 2.2, h.y - 2.6, 0.45), 'K', flat);
      // Light brown hair, swept up and back
      for (const side of [-1, 1]) c.draw(limb(h.x + side * 11.5, h.y - 9, 2, h.x + side * 12, h.y - 2, 1.1), 'D', flat);
      c.draw(union(polygon([[h.x - 11, h.y - 8], [h.x - 12, h.y - 13], [h.x + 11.5, h.y - 14], [h.x + 11, h.y - 7.5], [h.x + 6, h.y - 10.5], [h.x - 5, h.y - 9.5]], 1.5),
        limb(h.x - 9, h.y - 11, 3.4, h.x - 5, h.y - 17, 3), limb(h.x - 4, h.y - 12, 4, h.x + 2, h.y - 19.5, 3), limb(h.x + 4, h.y - 12, 4, h.x + 9.5, h.y - 17, 2.6)), 'D', {});
      for (const [x1, y1, x2, y2] of [[-7, -10.5, -2, -16], [0, -11.5, 6, -16.5]]) c.draw(limb(h.x + x1, h.y + y1, 0.4, h.x + x2, h.y + y2, 0.7), 'K', flat);
    },
    // In his right-hand glove, unless he is playing it
    held(c, side, x, y, pose) {
      if (side < 0 || pose === 'coil' || pose === 'upper') return;
      oboe(c, [x - 5, y + 21], [x + 7, y - 31]);
    },
    front(c, b) {
      const y = b.crouch;
      for (const side of [-1, 1]) c.draw(polygon([[b.x, 54 + y], [b.x + side * 7, 50.5 + y], [b.x + side * 7, 57.5 + y]], 0.8), 'K', { line: 'W' });
      if (b.pose === 'coil') oboe(c, [b.x + 4, 88], [b.x, 46]);
      if (b.pose !== 'upper') return;
      // Straight at you: the bell, and what comes out of it
      oboe(c, [b.x, 72], [b.x, 51]);
      c.draw(ellipse(b.x, 73, 12, 9.5), 'K', { line: 'W' });
      c.draw(ellipse(b.x, 74, 7, 5), 'K', { line: 'W' });
      for (const side of [-1, 1]) for (const [x1, y1, r] of [[17, 77, 1.5], [15, 89, 1.5], [27, 50, 1.3]]) {
        let from = [b.x + side * x1, y1];
        for (const [dx, dy] of [[7, -4], [2, 6], [8, -3], [2, 6]]) {
          const to = [from[0] + side * dx, from[1] + dy];
          c.draw(limb(...from, r, ...to, r), 'K', flat);
          from = to;
        }
      }
    },
  },
  // Curly light brown hair and a big smile, in the purple tank top. Only an
  // opponent when somebody else is wearing the hero's gloves.
  landon: {
    shoulder: 22, waist: 14, hip: 13, arm: 6, leg: 7, headY: 36, rx: 12, ry: 14, big: 1.2, shorts: 'W', belt: 'O', boot: 'W',
    extra: ['extra'],
    poses: {
      // Jujitsu: a grappler's stance, the grab, and the throw
      coil: { left: [-27, 60, 7], right: [24, 70, 7], face: 'mean', lean: 0, crouch: 4 },
      upper: { left: [-16, 86, 12], right: [16, 82, 12], face: 'mean', lean: 0, crouch: 9, over: false },
      extra: { left: [14, 92, 8], right: [36, 84, 8], face: 'mean', lean: 7, crouch: 9 },
    },
    // In the gi, with bare hands and feet. G is white while the lights are out.
    wear: Object.fromEntries(['coil', 'upper', 'extra'].map((p) => [p, { gi: true, tee: 'G', sleeve: 'G', shorts: 'G', long: 'G', belt: 'K', boot: 'S', hand: 'S' }])),
    dress(c, b) {
      if (b.gi) {
        const y = b.crouch;
        // A bare chest between crossed lapels, then the belt's knot and ends
        c.draw(polygon([[b.x - 6, 49 + y], [b.x + 6, 49 + y], [b.x, 65 + y]], 0.5), 'S', { shade: 'D' });
        c.draw(limb(b.x + 8, 50 + y, 0.8, b.x - 7, 84 + y, 0.8), 'K', flat);
        c.draw(limb(b.x + 13, 52 + y, 0.6, b.x - 1, 84 + y, 0.6), 'K', flat);
        c.draw(limb(b.x - 8, 50 + y, 0.8, b.x - 0.5, 66 + y, 0.8), 'K', flat);
        for (const side of [-1, 1]) c.draw(limb(b.x, 88 + y, 1.8, b.x + side * 5, 99 + y, 1.6), 'K', { line: 'G' });
        return;
      }
      const y = b.crouch;
      c.draw(overlap(b.torso, polygon([[b.x - 14, 48 + y], [b.x - 7, 48 + y], [b.x - 4, 57 + y], [b.x + 4, 57 + y], [b.x + 7, 48 + y], [b.x + 14, 48 + y], [b.x + 16, 60 + y], [b.x + 24, 66 + y], [b.x + 24, 92 + y], [b.x - 24, 92 + y], [b.x - 24, 66 + y], [b.x - 16, 60 + y]], 0.5)), 'O', {});
      for (const side of [-1, 1]) c.draw(limb(b.x + side * 5, 74 + y, 0.5, b.x + side * 10, 72 + y, 0.5), 'K', flat);
    },
    back(c, h) {
      for (const side of [-1, 1]) for (const [x, y, r] of [[12.5, -9, 5], [14, -2, 4.4], [12.5, 4, 3.2]]) c.draw(ellipse(h.x + side * x, h.y + y, r), 'D', {});
    },
    head(c, h, face) {
      eyes(c, h, face === 'taunt' ? 'happy' : face, { gap: 5.6, size: 2.4 });
      nose(c, h, 2.2);
      if (face === 'calm') {
        c.draw(limb(h.x - 5, h.y + 7.6, 0.6, h.x, h.y + 9.6, 0.7), 'K', flat);
        c.draw(limb(h.x, h.y + 9.6, 0.7, h.x + 5, h.y + 7.6, 0.6), 'K', flat);
      } else mouth(c, h, face === 'taunt' ? 'happy' : face, { y: 9, wide: 4.6 });
      const curls = [[-11.5, -7, 3.8], [11.5, -7, 3.8], [-9.5, -13, 4.4], [9.5, -13, 4.4], [-4, -16.5, 4.8], [4, -16.5, 4.8], [-6.5, -9.5, 3.6], [6.5, -9.5, 3.6], [0, -11, 4]];
      for (const [x, y, r] of curls) c.draw(ellipse(h.x + x, h.y + y, r), 'D', {});
      for (const [x, y, r] of curls) c.draw(limb(h.x + x - r * 0.4, h.y + y - r * 0.2, 0.5, h.x + x + r * 0.1, h.y + y - r * 0.5, 0.5), 'S', flat);
    },
  },
  // Campus parking. Peaked cap, mirror shades, moustache.
  sarge: {
    shoulder: 26, waist: 17, hip: 15, arm: 7.5, leg: 8, headY: 35, rx: 13, ry: 14.5, big: 1.2, ripped: true, boot: 'K',
    dress(c, b) {
      c.draw(polygon([[b.x - 5, 49 + b.crouch], [b.x + 5, 49 + b.crouch], [b.x + 2, 54 + b.crouch], [b.x + 4, 70 + b.crouch], [b.x, 75 + b.crouch], [b.x - 4, 70 + b.crouch], [b.x - 2, 54 + b.crouch]]), 'K', flat);
    },
    head(c, h, face) {
      nose(c, h, 2.8); mouth(c, h, face, { y: 10.5, wide: 4 }); moustache(c, h, 'K');
      if (face === 'ouch' || face === 'dazed' || face === 'oof') eyes(c, h, face);
      else {
        for (const side of [-1, 1]) {
          c.draw(ellipse(h.x + side * 6, h.y - 1, 5, 4), 'K', flat);
          c.draw(limb(h.x + side * 6 - 2, h.y - 1, 0.6, h.x + side * 6, h.y - 3, 0.6), 'W', flat);
        }
        c.draw(limb(h.x - 12, h.y - 2.5, 0.7, h.x + 12, h.y - 2.5, 0.7), 'K', flat);
      }
      c.draw(polygon([[h.x - 12, h.y - 9], [h.x - 18, h.y - 19], [h.x, h.y - 24], [h.x + 18, h.y - 19], [h.x + 12, h.y - 9]], 1.5), 'O', {});
      c.draw(limb(h.x - 11, h.y - 9.5, 2.2, h.x + 11, h.y - 9.5, 2.2), 'W', {});
      c.draw(overlap(ellipse(h.x, h.y - 8, 14, 5), (x, y) => h.y - 8 - y), 'K', flat);
      c.draw(ellipse(h.x, h.y - 16, 3), 'W', {});
      if (face === 'taunt') c.draw(limb(h.x + 2, h.y + 10, 2, h.x + 8, h.y + 11, 2.6), 'W', {});
    },
  },
  // Windswept curls, thin glasses, a lip ring, two chains, a black leather
  // jacket, and gray slacks. Owns a very large book.
  zac: {
    shoulder: 24, waist: 17, hip: 15, arm: 6.4, leg: 7.5, headY: 35, rx: 12.5, ry: 14.5, big: 1.2, tee: 'K', sleeve: 'K', gloss: 'O', long: 'O', belt: 'K', boot: 'K', extra: ['extra'],
    poses: {
      coil: { left: [-21, 74, 8], right: [21, 74, 8], face: 'taunt', crouch: 0, lean: 0 },
      extra: { left: [-34, 50, 9.5], right: [34, 50, 9.5], face: 'taunt', crouch: 3 },
      upper: { left: [-40, 60, 9], right: [40, 60, 9], face: 'mean', crouch: 0, lean: 0, over: false },
    },
    dress(c, b) {
      const y = b.crouch;
      // Leather: wide lapels, an open zipper, and a shine
      for (const side of [-1, 1]) {
        c.draw(polygon([[b.x + side * 5, 50 + y], [b.x + side * 14, 51 + y], [b.x + side * 17, 60 + y], [b.x + side * 12, 62 + y], [b.x + side * 9, 71 + y]], 0.8), 'K', { line: 'O' });
        c.draw(limb(b.x + side * 9, 71 + y, 0.6, b.x + side * 10, 86 + y, 0.6), 'W', flat);
        c.draw(limb(b.x + side * 14, 77 + y, 0.6, b.x + side * 13, 83 + y, 0.6), 'O', flat);
      }
      // Two chains: a medal up high, and a cross below it
      for (const side of [-1, 1]) {
        c.draw(limb(b.x + side * 4, 53 + y, 0.4, b.x + side * 1.5, 57 + y, 0.4), 'W', flat);
        c.draw(limb(b.x + side * 7, 56 + y, 0.4, b.x + side * 1, 66 + y, 0.4), 'W', flat);
      }
      c.draw(ellipse(b.x, 59 + y, 1.8, 2), 'W', flat);
      c.draw(limb(b.x, 67 + y, 0.9, b.x, 78 + y, 0.9), 'W', flat);
      c.draw(limb(b.x - 3, 70.5 + y, 0.9, b.x + 3, 70.5 + y, 0.9), 'W', flat);
    },
    back(c, h) {
      for (const [x, y, r] of [[-12.5, -5, 4.2], [-13, 1, 3], [13.5, -7, 5], [14, -1, 4.2], [13, 4, 3.2]]) c.draw(ellipse(h.x + x, h.y + y, r), 'D', {});
    },
    head(c, h, face) {
      const awake = face === 'calm' || face === 'mean' || face === 'taunt';
      nose(c, h, 2.3);
      if (face === 'calm') {
        // A small, knowing smile
        c.draw(limb(h.x - 4, h.y + 8.4, 0.6, h.x + 1, h.y + 9.6, 0.6), 'K', flat);
        c.draw(limb(h.x + 1, h.y + 9.6, 0.6, h.x + 5, h.y + 7.6, 0.6), 'K', flat);
      } else mouth(c, h, face, { y: 9, wide: 4 });
      if (face === 'calm' || face === 'mean') c.draw(ellipse(h.x - 3, h.y + 11.6, 0.9), 'K', flat);
      if (!awake) eyes(c, h, face, { gap: 6.2, brow: null });
      for (const side of [-1, 1]) {
        const x = h.x + side * 6.2, y = h.y - 0.4;
        c.draw(without(ellipse(x, y, 4.7, 4.3), ellipse(x, y, 3.9, 3.5)), 'K', flat);
        if (awake) c.draw(ellipse(x - side * 0.4, y + 0.2, 1.2, 1.5), 'K', flat);
        if (face === 'mean') c.draw(limb(x - side * 3, y - 2.4, 0.8, x + side * 3, y - 4.6, 0.8), 'K', flat);
      }
      c.draw(limb(h.x - 1.8, h.y - 1.6, 0.45, h.x + 1.8, h.y - 1.6, 0.45), 'K', flat);
      // Swept over from a part on one side, with a few hairs doing their own thing
      c.draw(polygon([[h.x - 5, h.y - 11], [h.x - 6, h.y - 15.5], [h.x + 4, h.y - 17.5], [h.x + 12, h.y - 13.5], [h.x + 15.5, h.y - 4], [h.x + 11.5, h.y - 4.5], [h.x + 6, h.y - 7], [h.x + 1, h.y - 9]], 2), 'D', {});
      for (const [x, y, r] of [[-11.5, -7, 3.2], [-9, -11.5, 3.8], [-3.5, -14.5, 4], [3, -16, 4], [9, -14, 4], [12.5, -9, 3.8]]) c.draw(ellipse(h.x + x, h.y + y, r), 'D', {});
      for (const [x, y, r] of [[-9, -11, 3], [-3, -13.5, 3.4], [4, -14, 4], [8.5, -12, 4], [6, -10.5, 3.2]]) c.draw(ellipse(h.x + x, h.y + y, r), 'D', flat);
      for (const [x1, y1, x2, y2] of [[-3, -12, 4, -15.5], [1, -10.5, 8, -12.5], [6, -8.8, 12, -8], [-10, -9, -7, -13]]) c.draw(limb(h.x + x1, h.y + y1, 0.45, h.x + x2, h.y + y2, 0.7), 'K', flat);
    },
    front(c, b) {
      if (b.pose === 'coil') {
        // Finding the page
        for (const side of [-1, 1]) {
          c.draw(polygon([[56, 63], [56 + side * 25, 58], [56 + side * 25, 83], [56, 88]], 1), 'R', {});
          c.draw(polygon([[56, 62], [56 + side * 11, 57], [56 + side * 23, 58], [56 + side * 23, 79], [56 + side * 11, 79], [56, 84]], 0.5), 'W', {});
          for (const y of [64, 68, 72, 76]) c.draw(limb(56 + side * 5, y, 0.5, 56 + side * 19, y - 1.5, 0.5), 'K', flat);
        }
      }
      if (b.pose === 'extra') book(c, 56, 78, 21, 17, -14);
      if (b.pose === 'upper') book(c, 56, 84, 45, 33, 7);
    },
  },
  // Runs the dining hall. Will not say what is in it.
  chef: {
    shoulder: 25, waist: 27, hip: 21, arm: 8, leg: 8.5, headY: 43, rx: 15, ry: 13.5, big: 1.12, belly: true, boot: 'K',
    dress(c, b) {
      c.draw(polygon([[b.x - 14, 53 + b.crouch], [b.x + 14, 53 + b.crouch], [b.x + 3, 60 + b.crouch], [b.x + 5, 68 + b.crouch], [b.x - 4, 67 + b.crouch], [b.x - 2, 60 + b.crouch]], 1), 'O', {});
    },
    head(c, h, face) {
      eyes(c, h, face); nose(c, h, 3); mouth(c, h, face, { y: 10, wide: 4 }); moustache(c, h, 'K', true);
      const top = h.y - 10;
      c.draw(union(ellipse(h.x - 10, top - 14, 8.5, 8), ellipse(h.x + 10, top - 14, 8.5, 8), ellipse(h.x, top - 17, 10, 9)), 'W', {});
      c.draw(polygon([[h.x - 11, top], [h.x - 12, top - 11], [h.x + 12, top - 11], [h.x + 11, top]], 1.5), 'W', {});
      c.draw(polygon([[h.x - 11, top], [h.x - 11, top - 10], [h.x + 11, top - 10], [h.x + 11, top]]), 'W', flat);
      for (const x of [-6, 0, 6]) c.draw(limb(h.x + x, top - 9, 0.4, h.x + x, top - 3, 0.4), 'K', flat);
    },
  },
  // Six foot five, all shoulders and jaw, in a white polo and light-wash
  // jeans. Shaggy brown hair down to the eyebrows.
  hexumlite: {
    shoulder: 30, waist: 17, hip: 15, arm: 8.6, leg: 8, headY: 29, rx: 12, ry: 14, jaw: 'sharp', big: 1.06, tall: 4, tee: 'W', long: 'O', belt: 'K', boot: 'K',
    poses: {
      // A hand to the jaw, then he leans in and simply looks at you
      coil: { left: [-20, 54, 8], right: [31, 86, 9], face: 'smolder', crouch: 0, lean: 0 },
      upper: { left: [-33, 90, 9], right: [33, 90, 9], face: 'smolder', crouch: 4, lean: 0, headY: 9, big: 1.5, over: false },
    },
    dress(c, b) {
      const y = b.crouch - 4;
      // Open collar with a stripe, and buttons
      c.draw(polygon([[b.x - 6, 51 + y], [b.x + 6, 51 + y], [b.x, 62 + y]], 0.5), 'S', {});
      for (const side of [-1, 1]) {
        c.draw(polygon([[b.x + side * 5, 49 + y], [b.x + side * 13, 52 + y], [b.x + side * 9, 61 + y], [b.x + side * 1, 63 + y]], 0.5), 'O', {});
        if (b.pose === 'upper') continue;
        c.draw(limb(b.x + side * 3, 72 + y, 0.5, b.x + side * 13, 74 + y, 0.7), 'K', flat);
        c.draw(limb(b.x + side * 13, 74 + y, 0.7, b.x + side * 19, 68 + y, 0.5), 'K', flat);
      }
      c.draw(limb(b.x, 63 + y, 0.5, b.x, 71 + y, 0.5), 'K', flat);
      // Jeans: pockets, a fly, and worn-in thighs
      const j = b.crouch;
      c.draw(limb(b.x, 90 + j, 0.5, b.x, 96 + j, 0.5), 'K', flat);
      if (b.pose !== 'upper') for (const side of [-1, 1]) {
        c.draw(limb(b.x + side * 8, 91 + j, 0.5, b.x + side * 14, 95 + j, 0.5), 'K', flat);
        c.draw(ellipse(b.x + side * 12, 101 + j * 0.8, 2.6, 4.5), 'W', flat);
      }
    },
    back(c, h) {
      for (const side of [-1, 1]) for (const [x, y, r] of [[12, -8, 5.5], [14, -1, 4.8], [13, 6, 4], [11, 11, 3]]) c.draw(ellipse(h.x + side * x, h.y + y, r), 'D', {});
    },
    head(c, h, face) {
      const looking = face === 'taunt' ? 'calm' : face;
      if (face === 'smolder') {
        // Eyes narrowed, brows low, lips barely together
        for (const side of [-1, 1]) {
          const x = h.x + side * 5.6, y = h.y - 0.5;
          c.draw(ellipse(x, y + 0.6, 3, 1.5), 'S', {});
          c.draw(ellipse(x, y + 0.7, 1.2, 1.2), 'K', flat);
          c.draw(limb(x - side * 3.4, y - 1.2, 1, x + side * 3.4, y - 2.8, 1), 'K', flat);
        }
      } else eyes(c, h, looking, { gap: 5.6, size: 2 });
      nose(c, h, 2.3);
      if (looking === 'calm') {
        c.draw(limb(h.x - 4.5, h.y + 8, 0.6, h.x, h.y + 9, 0.7), 'K', flat);
        c.draw(limb(h.x, h.y + 9, 0.7, h.x + 4.5, h.y + 8, 0.6), 'K', flat);
      } else if (face === 'smolder') c.draw(limb(h.x - 3.4, h.y + 9, 0.9, h.x + 3.4, h.y + 8.6, 0.8), 'K', flat);
      else mouth(c, h, face, { y: 8.5, wide: 4.5 });
      // Hollow cheeks above a jaw that could open mail
      for (const side of [-1, 1]) {
        c.draw(polygon([[h.x + side * 10.5, h.y + 3], [h.x + side * 6.5, h.y + 8.5], [h.x + side * 9.5, h.y + 8]]), 'D', flat);
        c.draw(limb(h.x + side * 9.6, h.y + 10.4, 0.6, h.x + side * 4.6, h.y + 14, 0.6), 'S', flat);
      }
      // Shaggy top, and bangs in uneven points
      c.draw(union(ellipse(h.x - 7, h.y - 11, 7.5, 6.5), ellipse(h.x + 7, h.y - 11, 7.5, 6.5), ellipse(h.x, h.y - 13.5, 8.5, 6.5),
        ...[[-10, -3], [-5.5, -5.5], [-1, -4], [4, -6], [9.5, -3]].map(([x, y]) => limb(h.x + x * 0.8, h.y - 10, 3.4, h.x + x, h.y + y, 0.8))), 'D', {});
      for (const [x1, y1, x2, y2] of [[-3, -18, -9, -11], [-1, -15, -4, -9], [3, -18, 9, -12], [2, -14, 5, -9], [-10, -14, -13, -8], [11, -14, 13, -8]]) c.draw(limb(h.x + x1, h.y + y1, 0.4, h.x + x2, h.y + y2, 0.7), 'K', flat);
    },
    // Checking the mirror
    front(c, b) {
      if (b.pose !== 'taunt') return;
      c.draw(limb(88, 50, 1.4, 88, 58, 1.4), 'W', { line: 'K' });
      c.draw(ellipse(88, 38, 9, 11.5), 'K', flat);
      c.draw(ellipse(88, 38, 7.4, 9.8), 'W', flat);
      c.draw(limb(84, 40, 0.5, 90, 32, 0.5), 'K', flat);
      c.draw(limb(86, 44, 0.5, 92, 36, 0.5), 'K', flat);
    },
  },
  // Tenure, and wild hair. Loves a trick question.
  prof: {
    shoulder: 18, waist: 12, hip: 12, arm: 4.8, leg: 6, headY: 33, rx: 12, ry: 15.5, big: 1.25, ribs: true, boot: 'K',
    dress(c, b) {
      for (const side of [-1, 1]) c.draw(polygon([[b.x, 54 + b.crouch], [b.x + side * 9, 49.5 + b.crouch], [b.x + side * 9, 58.5 + b.crouch]], 0.6), 'G', {});
      c.draw(ellipse(b.x, 54 + b.crouch, 2), 'G', {});
    },
    back(c, h) {
      for (const side of [-1, 1]) for (const [x, y, r] of [[13, -8, 6], [16, 0, 6], [14, 8, 5], [9, -14, 6]]) c.draw(ellipse(h.x + side * x, h.y + y, r), 'W', {});
    },
    head(c, h, face) {
      eyes(c, h, face, { brow: null, size: 2.2 }); nose(c, h); mouth(c, h, face, { y: 9.5 });
      for (const side of [-1, 1]) {
        c.draw(without(ellipse(h.x + side * 5.8, h.y - 1, 5.2), ellipse(h.x + side * 5.8, h.y - 1, 4.2)), 'K', flat);
        const mean = face === 'mean' ? 2 : 0;
        c.draw(limb(h.x + side * 3, h.y - 7.5 + mean, 1.5, h.x + side * 9, h.y - 8.5 - mean, 1.3), 'W', { line: 'K' });
        c.draw(ellipse(h.x + side * 8, h.y - 14, 4.5, 3.6), 'W', {});
      }
      c.draw(limb(h.x - 1, h.y - 1.5, 0.5, h.x + 1, h.y - 1.5, 0.5), 'K', flat);
    },
  },
  // The champion. Nobody graduates without going through the Dean.
  dean: {
    shoulder: 30, waist: 20, hip: 17, arm: 9.5, leg: 9.5, headY: 35, rx: 14.5, ry: 15, jaw: true, big: 1.15, ripped: true, boot: 'K',
    dress(c, b) {
      c.draw(ellipse(b.x, 87 + b.crouch, 5, 4), 'G', {});
    },
    head(c, h, face) {
      eyes(c, h, face, { gap: 6 }); nose(c, h, 2.8); mouth(c, h, face, { y: 9.5, wide: 6.5 });
      for (const side of [-1, 1]) c.draw(limb(h.x + side * 13, h.y - 8, 1.6, h.x + side * 13, h.y - 1, 1), 'K', flat);
      c.draw(polygon([[h.x - 12, h.y - 7], [h.x - 12, h.y - 15], [h.x + 12, h.y - 15], [h.x + 12, h.y - 7]], 1.5), 'O', {});
      c.draw(polygon([[h.x, h.y - 25], [h.x + 24, h.y - 18], [h.x, h.y - 11], [h.x - 24, h.y - 18]], 1), 'O', {});
      c.draw(ellipse(h.x, h.y - 18, 2, 1.2), 'W', flat);
      c.draw(limb(h.x, h.y - 18, 0.6, h.x + 17, h.y - 15, 0.6), 'W', flat);
      c.draw(limb(h.x + 17, h.y - 15, 0.6, h.x + 18, h.y - 7, 0.8), 'W', flat);
      c.draw(ellipse(h.x + 18, h.y - 4, 2.2, 3.4), 'W', {});
    },
  },
};

// Signature moves for the taunt pose.
const TAUNTS = {
  logan: { left: [-20, 78, 7.5], right: [20, 78, 7.5], headY: 2 },    // checks his game
  snooze: { left: [-38, 26, 9], right: [36, 30, 9] },            // a big stretch and a yawn
matthew: { left: [-10, 78, 8], right: [38, 40, 9], headY: 5, crouch: 3 },    // a bow, for no applause
  sarge: { left: [-24, 84, 9], right: [40, 46, 9] },             // whistle; pull over
  zac: { left: [-34, 66, 9], right: [36, 26, 9] },               // "Okay. First of all."
  chef: { left: [-38, 62, 9], right: [38, 62, 9] },              // order up
  hexumlite: { left: [-19, 54, 8], right: [32, 64, 8] },       // strokes his jaw, admires it
  landon: { left: [-34, 30, 8.5], right: [34, 30, 8.5], headY: 1 },    // shows off the curls
  prof: { left: [-20, 84, 9], right: [34, 20, 9] },              // "Actually..."
  dean: { left: [-38, 30, 11], right: [38, 30, 11], crouch: -1 },
};

export function drawFighter(who, name) {
  const pose = name.replace('>', ''), look = { ...LOOKS[who], ...LOOKS[who].wear?.[pose] };
  const p = { crouch: 0, lean: 0, headX: 0, headY: 0, ...POSES[pose], ...look.poses?.[pose], ...(pose === 'taunt' ? TAUNTS[who] : {}) };
  const c = new Canvas(112, 128);
  if (p.scale) c.pose(p);
  const x = MID + p.lean, dy = p.crouch;
  const skinny = { shade: 'D' };

  // Legs: one foot forward, knees bent. "long" trunks are pajama bottoms.
  const bend = Math.max(0, dy);
  const legs = [[1, 14 + bend * 0.3, 116], [-1, 13 + bend * 0.5, 122]].map(([side, out, floor]) => {
    const hip = [x + side * (look.hip - 6), 92 + dy], foot = [MID + side * out, floor];
    const knee = [MID + side * (out + 4 + bend * 0.3), 104 + dy * 0.45 + (side < 0 ? 2 : 0)];
    return { side, hip, knee, foot };
  });
  for (const { side, hip, knee, foot } of legs) {
    c.draw(limb(...hip, look.leg + 1.5, ...knee, look.leg - 0.5), 'S', skinny);
    c.draw(limb(...knee, look.leg - 1, foot[0], foot[1] - 4, look.leg - 3), 'S', skinny);
    if (look.long) c.draw(union(limb(...hip, look.leg + 2, ...knee, look.leg), limb(...knee, look.leg, foot[0], foot[1] - 5, look.leg - 1)), look.long === true ? 'O' : look.long, {});
    // Boots, with a white top
    c.draw(union(limb(foot[0], foot[1] - 7, look.leg - 2.4, ...foot, look.leg - 2.6), ellipse(foot[0] + side * 4, foot[1] + 1.4, 8.5, 4)), look.boot, {});
    if (look.hightop) {
      // Laces and a sole
      c.draw(limb(foot[0] - 5, foot[1] + 4, 0.6, foot[0] + side * 4 + 7, foot[1] + 4, 0.6), 'K', flat);
      for (const up of [2, 5]) c.draw(limb(foot[0] - 2, foot[1] - up, 0.5, foot[0] + 2, foot[1] - up, 0.5), 'K', flat);
    }
    if (look.boot === 'K') c.draw(limb(foot[0] - 4, foot[1] - 9, 1.1, foot[0] + 4, foot[1] - 9, 1.1), 'W', flat);
  }

  // Bare chest: wide shoulders, narrow waist, and the shadows between muscles
  const tall = look.tall ?? 0, top = 53 + dy - tall, low = 88 + dy, w = look.shoulder;
  const torso = look.belly
    ? union(polygon([[x - w + 4, top], [x + w - 4, top], [x + w - 5, low - 4], [x - w + 5, low - 4]], 5), ellipse(x, low - 13, look.waist, 17))
    : polygon([[x - w + 5, top], [x + w - 5, top], [x + w - 7, top + 13], [x + look.waist - 4, low - 6], [x + look.hip - 4, low], [x - look.hip + 4, low], [x - look.waist + 4, low - 6], [x - w + 7, top + 13]], 5);
  c.draw(torso, 'S', { shade: 'D', deep: 5 });
  const shadow = (...line) => c.draw(limb(...line), 'D', flat);
  for (const side of [-1, 1]) {
    shadow(x + side * 2, top + 13, 0.8, x + side * (w * 0.42), top + 15, 1.1);        // under the chest
    shadow(x + side * (w * 0.42), top + 15, 1.1, x + side * (w - 8), top + 9, 0.7);
    if (look.ripped) for (const y of [21, 27]) shadow(x + side * 2.5, top + y, 0.7, x + side * 8, top + y - 1, 0.7);
    if (look.ribs) for (const y of [19, 23, 27]) shadow(x + side * 4, top + y, 0.5, x + side * 10, top + y - 2, 0.5);
  }
  if (look.tee) c.draw(torso, look.tee, { shade: look.gloss });
  else if (look.belly) c.draw(ellipse(x + 1, low - 8, 1.6, 1.2), 'K', flat);
  else shadow(x, top + 5, 0.7, x, low - 6, 0.6);

  // Trunks
  const trunks = union(
    polygon([[x - look.hip, low - 2], [x + look.hip, low - 2], [x + look.hip + 2, low + 8], [x, low + 9], [x - look.hip - 2, low + 8]], 2),
    ...legs.map(({ hip, knee }) => limb(...hip, look.leg + 3, hip[0] + (knee[0] - hip[0]) * 0.55, hip[1] + (knee[1] - hip[1]) * 0.55, look.leg + 2.6)));
  c.draw(trunks, look.shorts ?? 'O', {});
  c.draw(limb(x - look.hip, low - 1, 2.6, x + look.hip, low - 1, 2.6), look.belt ?? 'W', {});
  look.dress(c, { x, crouch: dy, torso, trunks, pose, gi: look.gi });

  const arm = (side, [gx, gy, r]) => {
    const sx = x + side * (w - 1), sy = 56 + dy - tall, hx = MID + p.lean * 0.5 + gx, hy = gy + dy * 0.5;
    const reach = Math.hypot(hx - sx, hy - sy), out = Math.max(3, 15 - reach * 0.25);
    const ex = (sx + hx) / 2 + side * out, ey = (sy + hy) / 2 + 6;
    c.draw(limb(sx, sy, look.arm + 0.5, ex, ey, look.arm - 0.5), 'S', skinny);
    c.draw(limb(ex, ey, look.arm, hx, hy, look.arm - 2.4), 'S', skinny);
    if (look.sleeve) c.draw(union(ellipse(sx - side, sy - 1, look.arm + 2, look.arm + 2.4), limb(sx, sy, look.arm + 1.8, ex, ey, look.arm + 1.4), limb(ex, ey, look.arm + 1.4, ex + (hx - ex) * 0.5, ey + (hy - ey) * 0.5, look.arm + 1)), look.sleeve, { shade: look.gloss });
    else if (look.tee) c.draw(union(ellipse(sx - side, sy - 1, look.arm + 2, look.arm + 2.4), limb(sx, sy, look.arm + 1.6, sx + (ex - sx) * 0.6, sy + (ey - sy) * 0.6, look.arm + 1)), look.tee, {});
    else c.draw(ellipse(sx - side, sy - 1, look.arm + 2, look.arm + 2.4), 'S', { shade: 'D', deep: 3.4 });
    look.held?.(c, name[0] === '>' ? -side : side, hx, hy, pose);
    if (look.hand) {
      // An open hand: palm, thumb, and four fingers
      const f = (dx, dy, tip) => limb(hx, hy, r * 0.4, hx + dx * r, hy + dy * r, tip * r);
      c.draw(union(f(-0.75, 1.1, 0.24), f(-0.25, 1.35, 0.24), f(0.25, 1.35, 0.24), f(0.75, 1.1, 0.24)), look.hand, skinny);
      c.draw(union(ellipse(hx, hy, r * 0.85, r * 0.8), f(-side * 1.15, 0.1, 0.26)), look.hand, {});
      return;
    }
    // Cuff, glove, thumb, and shine
    const back = Math.hypot(ex - hx, ey - hy) || 1, ux = (ex - hx) / back, uy = (ey - hy) / back;
    c.draw(limb(hx + ux * r * 0.9, hy + uy * r * 0.9, r * 0.62, hx, hy, r * 0.62), 'G', {});
    c.draw(ellipse(hx, hy, r, r * 0.95), 'G', {});
    c.draw(ellipse(hx - side * r * 0.55, hy - r * 0.3, r * 0.36, r * 0.48), 'G', {});
    c.draw(limb(hx - r * 0.4, hy - r * 0.55, r * 0.1, hx + r * 0.05, hy - r * 0.68, r * 0.1), 'W', flat);
  };
  const h = { x: x + p.headX + p.lean * 0.4, y: look.headY + dy + p.headY };
  const drawHead = () => {
    // Big heads show more, so grow them a little around the neck.
    if (!p.scale) c.pose({ scale: p.big ?? look.big ?? 1.17, pivot: [h.x, h.y + 16] });
    look.back?.(c, h);
    for (const side of [-1, 1]) c.draw(ellipse(h.x + side * look.rx, h.y, 3, 4), 'S', {});
    const jaw = look.jaw === 'sharp' ? polygon([[h.x - 12, h.y], [h.x + 12, h.y], [h.x + 12, h.y + 10], [h.x + 4.5, h.y + 16.5], [h.x - 4.5, h.y + 16.5], [h.x - 12, h.y + 10]], 0.2) : look.jaw ? polygon([[h.x - 11, h.y], [h.x + 11, h.y], [h.x + 9, h.y + 12], [h.x - 9, h.y + 12]], 3.5) : ellipse(h.x, h.y + 3, look.rx - 1.5, look.ry - 2);
    c.draw(limb(x - 9, 52 + dy - tall, 3, x, 46 + dy - tall, 4), 'S', flat);
    c.draw(limb(x, 52 + dy - tall, 6.5, h.x, h.y + 6, 7), 'S', skinny);
    c.draw(union(ellipse(h.x, h.y, look.rx, look.ry), jaw), 'S', { shade: 'D', deep: 3.6 });
    look.head(c, h, p.face);
    if (!p.scale) c.pose({});
  };
  // For a picture that gets mirrored, "held" is told the side it ends up on.
  const near = p.over ? (pose === 'upper' ? 'right' : 'left') : null;
  drawHead();
  if (near !== 'left') arm(-1, p.left);
  if (near !== 'right') arm(1, p.right);
  if (near) arm(near === 'left' ? -1 : 1, p[near]);
  look.front?.(c, { x, crouch: dy, pose });
  return name[0] === '>' ? c.mirror() : c;
}
