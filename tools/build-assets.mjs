// Turns art/ and fighters/*.txt into build/chr.bin (all graphics),
// build/assets.s (picture layouts and the fighters), and build/assets.h.
import { mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { fail, lines, songNumber } from './art.mjs';
import { block, compare, encode, fit, Tiles } from './pixels.mjs';
import { LOOKS, POSE_ORDER, drawFighter } from '../art/fighters.mjs';
import { HEAD, PLAYERS, PLAYER_POSES, drawBody, drawHead, headAt, isEven } from '../art/players.mjs';
import { MOODS, portrait } from '../art/portrait.mjs';
import { crowd, effects, icons, referee, ropes } from '../art/ring.mjs';
import { LOGO, glove, logo } from '../art/logo.mjs';

const files = readdirSync('fighters').filter((f) => /^\d_\w+\.txt$/.test(f)).sort();
const FIGHTER_BANKS = [0, 3, 4, 5, 7];          // program banks; see nes.cfg
const hex = (s) => parseInt(s, 16);
const bytes = (list) => `    .byte ${[...list].join(',')}`;
const defines = {}, asm = [], report = [];
const chr = new Uint8Array(256 * 1024);
let chrNext = 0;                                 // in 1 KB banks
function store(data, align = 1) {
  while (chrNext % align) chrNext++;
  const at = chrNext;
  chrNext += Math.ceil(data.length / 1024);
  if (chrNext > 256) fail('graphics are full: 256 KB');
  chr.set(data, at * 1024);
  return at;
}

// ---- Tiles that are always there: letters, ring, crowd, status bar --------

const RING = [['K', 'R', 'W']];
const ringColors = { K: 0x0F, R: 0x16, W: 0x30 };
const common = new Tiles(128, 'common tiles');
const solid = (v) => Array(64).fill(v);
for (const v of [0, 1, 2, 3]) common.add(solid(v));

const glyphs = {};
let glyph;
for (const line of lines('assets/font.txt')) {
  if (line.startsWith('char ')) glyph = glyphs[line.slice(5) === 'space' ? ' ' : line.slice(5)] = [];
  else if (line.startsWith('piece ')) glyph = glyphs[line] = [];
  else if (line && !line.startsWith(';') && glyph?.length < 64) glyph.push(...[...line].map((c) => +c || 0));
}
// White letters on solid black. Capitals and numbers come first, because the
// first 64 tiles also exist as sprites, for words that float over the ring.
const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789!\'.,-?:<>/"%&();abcdefghijklmnopqrstuvwxyz';
const code = { ' ': 1 };
for (const l of LETTERS) code[l] = common.add((glyphs[l] ?? fail(`no letter ${l}`)).map((v) => v ? 3 : 1), true);
defines.TILE_ARROW = common.add(glyphs['piece ARROW'].map((v) => v ? 3 : 1), true);

const cells = (canvas, differ, palettes, add) => {
  const out = [];
  for (let y = 0; y < canvas.height; y += 8) for (let x = 0; x < canvas.width; x += 8) out.push(add(fit(block(canvas.rows, x, y, 8), palettes, differ).values));
  return out;
};
const ringDiffer = compare({ ...ringColors, '.': 0x21 });
const iconTiles = icons().map((i) => cells(i, ringDiffer, RING, (v) => common.add(v, true))[0]);
[defines.TILE_HEART, defines.TILE_STAR, defines.TILE_BAR] = iconTiles;
const crowdTiles = cells(crowd(), compare({ K: 0x0F, O: 0x12, W: 0x30 }), [['K', 'O', 'W']], (v) => common.add(v));
const ropePicture = ropes();
const ropeTiles = cells(ropePicture, ringDiffer, RING, (v) => common.add(v));
defines.CHR_COMMON = store(common.bytes(), 2);

// ---- Title ----------------------------------------------------------------

// Two palettes, one for each half of the letters. Color 0 is black here.
const logoTiles = new Tiles(128, 'title');
const logoPicture = logo(), logoDiffer = compare({ B: 0x11, C: 0x37, O: 0x27, R: 0x16 });
const logoMap = [];
for (let y = 0; y < LOGO.height; y += 8) for (let x = 0; x < LOGO.width; x += 8) {
  const palette = y < 24 ? ['B', 'C', 'O'] : ['B', 'O', 'R'];
  logoMap.push(128 + logoTiles.add(fit(block(logoPicture.rows, x, y, 8), [palette], logoDiffer).values));
}
const gloveMap = [glove(), glove().mirror()].flatMap((g) => cells(g, ringDiffer, RING, (v) => 128 + logoTiles.add(v)));
defines.TILE_GRID = 128 + logoTiles.add(Array.from({ length: 64 }, (_, i) => (i & 3) === 3 || (i >> 3 & 3) === 3 ? 0 : 1));
Object.assign(defines, { CHR_LOGO: store(logoTiles.bytes(), 2), LOGO_WIDTH: LOGO.width / 8, LOGO_HEIGHT: LOGO.height / 8 });
asm.push('.segment "MORE"', '.export _logo_map, _glove_map, _crowd_map, _rope_map',
  '_logo_map:', bytes(logoMap), '_glove_map:', bytes(gloveMap), '_crowd_map:', bytes(crowdTiles), '_rope_map:', bytes(ropeTiles));

// ---- Whoever you play as ----------------------------------------------------

// As sprites. Sprite palettes: hair and skin, shirt and gloves, trousers and
// white, effects. All players are fitted with the same colors, so that tiles
// can be shared, and then painted with their own.
const drawnColors = { K: 0x0F, H: 0x17, S: 0x36, P: 0x03, Y: 0x28, J: 0x1C, W: 0x30, '.': 0x21 };
const PLAYER_PALETTES = [['K', 'H', 'S'], ['K', 'P', 'Y'], ['K', 'J', 'W'], ['K', 'Y', 'W']];
const differDrawn = compare(drawnColors);
const playerIds = Object.keys(PLAYERS);
// The NES shows 64 sprites. Words, the referee, and the count need the rest.
const ROOM = { fall: 41, down: 38, win: 58 }, MOST = 56;

// The same pixels come up again and again while trying layouts.
const fitted = new Map();
const fitDrawn = (pixels) => {
  const key = pixels.join('');
  if (!fitted.has(key)) fitted.set(key, fit(pixels, PLAYER_PALETTES.slice(0, 3), differDrawn));
  return fitted.get(key);
};

// Cuts a picture into 8x8 sprites. Every row of them is laid out in a few ways,
// skipping whatever is empty, and the way that needs the fewest wins. "even"
// pictures get the same sprites on both sides. "extra" ones go in front, for
// pixels that got the wrong color.
function cut(canvas, even, top = 0) {
  const base = [], extra = [], { width } = canvas, middle = width / 2;
  for (let y = top; y < canvas.height; y += 8) {
    const full = Array.from({ length: width }, (_, x) => block(canvas.rows, x, y, 1, 8).filter((p) => p !== '.').length);
    if (!full.some(Boolean)) continue;
    const layouts = [];
    const rightward = (from, to, out = []) => { for (let x = from; x < to; x++) if (full[x]) { out.push(x); x += 7; } return out; };
    const leftward = (from, to, out = []) => { for (let x = from; x >= to; x--) if (full[x]) { out.push(x - 7); x -= 7; } return out; };
    if (even) {
      const both = (half) => [...half, ...half.map((x) => width - 8 - x)];
      layouts.push(both(leftward(middle - 1, 0)), [middle - 4, ...both(leftward(middle - 5, 0))], both(rightward(0, middle).filter((x) => x <= middle - 8)));
      if (!rightward(0, middle).every((x) => x <= middle - 8)) layouts.pop();
    } else {
      layouts.push(rightward(0, width), leftward(width - 1, 0));
      for (let shift = 0; shift < 8; shift++) layouts.push(Array.from({ length: width / 8 + 1 }, (_, i) => i * 8 + shift - 8));
    }
    let best = null;
    for (const layout of layouts) {
      const row = { main: [], more: [], score: 0 };
      for (const x of layout) {
        const pixels = block(canvas.rows, x, y, 8);
        if (pixels.filter((p) => p !== '.').length < 3) continue;
        const main = fitDrawn(pixels);
        row.main.push({ x, y, ...main });
        const missed = pixels.map((p) => p === '.' || PLAYER_PALETTES[main.n].includes(p) ? '.' : p);
        const count = missed.filter((p) => p !== '.').length;
        if (count > 2) row.more.push({ x, y, count, ...fitDrawn(missed) });
        row.score += count;
      }
      row.score += row.main.length * 40;
      if (!best || row.score < best.score) best = row;
    }
    base.push(...best.main);
    extra.push(...best.more);
  }
  return { base, extra };
}
// A tile may be used mirrored, so either way around counts as the same one.
const mirrored = (v) => v.map((_, i) => v[i ^ 7]);
const asTile = (values) => {
  const [a, b] = [values.join(''), mirrored(values).join('')];
  return a <= b ? { key: a, flip: 0 } : { key: b, flip: 0x40 };
};
const unkey = (key) => [...key].map(Number);

// Heads and bodies are cut separately, and the rows of each may start at any
// line. Try them all together: what counts is how many meet on one line.
const TOPS = [-7, -6, -5, -4, -3, -2, -1, 0];
const headViews = playerIds.map((id) => [0, HEAD.tilt].map((tilt) => {
  const canvas = drawHead(id, tilt);
  const ways = TOPS.map((top) => {
    const { base, extra } = cut(canvas, false, top);
    const front = extra.sort((a, b) => b.count - a.count).slice(0, 3);
    const list = (from) => from.map((s) => ({ ...asTile(s.values), x: s.x - HEAD.x, y: s.y - HEAD.y, n: s.n }));
    return Object.assign(list(base), { front: list(front) });
  });
  return { rows: canvas.rows, ways };
}));
const headIn = (who, name) => {
  const at = headAt(playerIds[who], name), view = headViews[who][at.tilt ? 1 : 0], back = at.tilt < 0;    // drawn tipping right
  return {
    view,
    place: (list) => list.map((s) => ({ ...s, x: at.x + (back ? -s.x - 8 : s.x), y: at.y + s.y, flip: back ? s.flip ^ 0x40 : s.flip })),
    covers: (x, y) => (view.rows[y - at.y + HEAD.y]?.[back ? HEAD.x - 1 - (x - at.x) : x - at.x + HEAD.x] ?? '.') !== '.',
  };
};
const busiest = (list) => Math.max(...Array.from({ length: 120 }, (_, i) => list.filter((s) => s.y <= i - 8 && i - 8 < s.y + 8).length));
// Every body, minus what the head hides. Players who share tiles have to agree
// on what is hidden.
const cuts = playerIds.map((id) => PLAYER_POSES.map((name) => {
  const all = playerIds.map((_, i) => i).filter((i) => PLAYERS[playerIds[i]].group === PLAYERS[id].group).map((i) => headIn(i, name));
  const hidden = (x, y) => all.every((h) => h.covers(x, y) && (!isEven(name) || h.covers(63 - x, y)));
  const canvas = drawBody(id, name);
  canvas.rows = canvas.rows.map((r, y) => r.map((p, x) => hidden(x, y) ? '.' : p));
  return TOPS.map((top) => cut(canvas, isEven(name), top));
}));
const bodies = playerIds.map((id, who) => {
  const poses = PLAYER_POSES.map((name, i) => ({ name, i, ...headIn(who, name) }));
  const score = (p, way, { base }) => Math.max(0, busiest([...p.place(way), ...base]) - 8) * 1000 + base.length;
  for (const view of headViews[who]) {
    const mine = poses.filter((p) => p.view === view);
    const total = (way) => way.length + mine.reduce((sum, p) => sum + Math.min(...cuts[who][p.i].map((c) => score(p, way, c))), 0);
    view.list = view.ways.map((way) => ({ way, total: total(way) })).sort((a, b) => a.total - b.total)[0].way;
  }
  return poses.map((p) => {
    const head = p.place(p.view.list), room = ROOM[p.name] ?? MOST, what = `${id}'s "${p.name}" pose`;
    const best = cuts[who][p.i].map((c) => ({ ...c, score: score(p, p.view.list, c) })).sort((a, b) => a.score - b.score)[0];
    if (best.score >= 1000) fail(`${what} is ${busiest([...head, ...best.base])} sprites wide; only 8 fit in a row`);
    // Extra sprites wherever a line has room for them, on the head first
    const fits = (list, e) => [...list, e].length <= room && busiest([...list, e]) <= 8;
    for (const e of p.place(p.view.list.front)) if (fits([...head, ...best.base], e)) head.unshift(e);
    const kept = [];
    for (const e of best.extra.sort((a, b) => b.count - a.count)) {
      if (fits([...head, ...best.base, ...kept], e)) kept.push(e);
    }
    const body = [...kept, ...best.base].map((s) => ({ ...s, ...asTile(s.values) }));
    if (head.length + body.length > room) fail(`${what} needs ${head.length + body.length} sprites; at most ${room} fit`);
    return { head, body };
  });
});
const headBanks = playerIds.map((id, who) => {
  const tiles = new Tiles(64, `${id}'s head`);
  for (const { head } of bodies[who]) for (const s of head) s.tile = 192 + tiles.add(unkey(s.key));
  return store(tiles.bytes());
});

// Bodies go into 1 KB banks of 64 tiles. Players in the same group, in the
// same pose, share one; small poses move in together.
const items = [];
for (const group of new Set(playerIds.map((id) => PLAYERS[id].group))) PLAYER_POSES.forEach((_, pose) => {
  const list = playerIds.map((id, who) => who).filter((who) => PLAYERS[playerIds[who]].group === group).map((who) => bodies[who][pose]);
  items.push({ list, keys: new Set(list.flatMap((b) => b.body.map((s) => s.key))) });
});
const bins = [];
for (const item of items.sort((a, b) => b.keys.size - a.keys.size)) {
  if (item.keys.size > 64) fail(`a pose of player group ${item.group} needs ${item.keys.size} tiles; at most 64 fit`);
  const size = (bin) => new Set([...bin.keys, ...item.keys]).size;
  const fits = bins.filter((bin) => size(bin) <= 64).sort((a, b) => size(b) - b.keys.size - (size(a) - a.keys.size)).at(-1);
  const bin = fits ?? (bins.push({ keys: new Set() }), bins.at(-1));
  for (const k of item.keys) bin.keys.add(k);
  for (const b of item.list) b.bin = bin;
}
for (const bin of bins) {
  const tiles = new Tiles(64, 'bodies');
  bin.index = new Map([...bin.keys].map((k) => [k, tiles.add(unkey(k))]));
  bin.chr = store(tiles.bytes());
}
PLAYER_POSES.forEach((n, i) => { defines[`POSE_${n.toUpperCase()}`] = i; });
report.push(`${bins.length} KB of bodies`, `at most ${Math.max(...bodies.flat().map((b) => b.head.length + b.body.length))} sprites`);

const faceColors = { d: 0x07, t: 0x17, l: 0x27, s: 0x36, p: 0x03, q: 0x13, w: 0x30, '.': 0x0F };
const FACE_PALETTES = [['d', 't', 'l'], ['d', 't', 's'], ['p', 'q', 's'], ['d', 'w', 's']];
const faces = MOODS.map((mood) => {
  const rows = portrait(mood).rows, tiles = [], attrs = [];
  for (let y = 0; y < 64; y += 8) for (let x = 0; x < 64; x += 8) {
    const f = fit(block(rows, x, y, 8), FACE_PALETTES, compare(faceColors), { w: 8 });
    tiles.push(...encode(f.values));
    attrs.push(f.n);
  }
  return { chr: store(Uint8Array.from(tiles)), attrs };
});
MOODS.forEach((m, i) => { defines[`MOOD_${m.toUpperCase()}`] = i; });

// ---- Other sprites ----------------------------------------------------------

// draw16 wants the four 8x8 parts in reading order.
const effectTiles = new Tiles(64, 'effects');
const gold = [['K', 'Y', 'W']];
function add16(pixels) {
  const first = effectTiles.list.length;
  for (const [x, y] of [[0, 0], [8, 0], [0, 8], [8, 8]]) {
    effectTiles.add(Array.from({ length: 64 }, (_, i) => pixels[(y + (i >> 3)) * 16 + x + (i & 7)]), true);
  }
  return 64 + first;
}
// Letters as sprites: white with a black edge.
const outlined = (on, w, h) => Array.from({ length: w * h }, (_, i) => {
  const x = i % w, y = Math.floor(i / w), at = (a, b) => a >= 0 && b >= 0 && a < w && b < h && on[b * w + a];
  if (at(x, y)) return 3;
  for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) if (at(x + a, y + b)) return 1;
  return 0;
});
for (let d = 0; d < 10; d++) {
  const g = glyphs[d], big = Array.from({ length: 256 }, (_, i) => g[(i >> 5) * 8 + ((i & 15) >> 1)] > 0);
  const at = add16(outlined(big, 16, 16));
  if (!d) defines.SPR_DIGITS = at;
}
['SPARK', 'BIGSPARK', 'STAR', 'SWEAT', 'BANG', 'GLEAM'].forEach((n, i) => {
  defines[`SPR_${n}`] = add16(fit(block(effects()[i].rows, 0, 0, 16), gold, differDrawn).values);
});
defines.CHR_EFFECTS = store(effectTiles.bytes());
// The letters that words in src/fight.c use, at their own numbers. The referee
// moves into the gaps.
const FLOATING = 'ABCDEFGHIJKLMNOPRSTUWY123456789!.';
const letterTiles = new Uint8Array(1024), gaps = [];
for (let t = 63; t >= 0; t--) gaps.push(t);
for (const l of FLOATING) {
  letterTiles.set(encode(outlined(glyphs[l].map((v) => v > 0), 8, 8)), code[l] * 16);
  gaps.splice(gaps.indexOf(code[l]), 1);
}
const refereeTiles = new Map();
const referees = [false, true].map((up) => {
  const rows = referee(up).rows, list = [];
  for (let y = 0; y < 40; y += 8) for (let x = 0; x < 32; x += 8) {
    const pixels = block(rows, x, y, 8);
    if (pixels.every((p) => p === '.')) continue;
    // Never the shirt and gloves, which look different on every player
    const f = [0, 2].map((n) => ({ ...fit(pixels, [PLAYER_PALETTES[n]], differDrawn), n })).sort((a, b) => a.cost - b.cost)[0];
    const { key, flip } = asTile(f.values);
    if (!refereeTiles.has(key)) {
      const t = gaps.pop() ?? fail('no room for the referee next to the letters');
      refereeTiles.set(key, t);
      letterTiles.set(encode(unkey(key)), t * 16);
    }
    list.push(x - 16 & 255, y, 128 + refereeTiles.get(key), f.n | flip);
  }
  return [...list, 128];
});
store(letterTiles);
asm.push('.export _referee_down, _referee_up', '_referee_down:', bytes(referees[0]), '_referee_up:', bytes(referees[1]));

// ---- Opponents --------------------------------------------------------------

const FLAGS = { jab: 0, hook: 0x80, upper: 1, taunt: 2, blast: 3, throw: 7, mog: 11, drum: 15, jujitsu: 13, feint: 0x40, left: 0, right: 4, either: 8, noblock: 0x20, noduck: 0x10 };
const SPEAKERS = { PLAYER: 1, COACH: 3 };
// {name} in a script is whoever you play as, so leave room for the longest.
const LONGEST = Math.max(...playerIds.map((id) => id.length));
const PLAYER_NAME = 0xFC, wide = (s) => s.replace(/\{name\}/gi, 'x'.repeat(LONGEST)).length;
const PARTS = ['intro', 'corner1', 'corner2', 'beaten', 'won'];
const text = (s, where) => [...s.replace(/\{name\}/gi, '\u0001')].map((c) => c === '\u0001' ? PLAYER_NAME : code[c] ?? fail(`${where}: the font has no "${c}"`));

// Wraps to 28 letters, 3 lines to a page.
function speech(list) {
  const out = [];
  for (const { who, words, where } of list) {
    const rows = [''];
    for (const w of words.split(/\s+/)) {
      if (wide(w) > 28) fail(`${where}: "${w}" is too long for a line`);
      if (rows.at(-1) && wide(rows.at(-1)) + 1 + wide(w) > 28) rows.push('');
      rows[rows.length - 1] += (rows.at(-1) ? ' ' : '') + w;
    }
    for (let i = 0; i < rows.length; i += 3) {
      out.push(who);
      rows.slice(i, i + 3).forEach((r, k) => { if (k) out.push(0xFE); out.push(...text(r, where)); });
      out.push(0xFD);
    }
  }
  return [...out, 0xFF];
}

function readFighter(file) {
  const id = file.slice(2, -4), f = { id, moves: [], scripts: {}, says: {} };
  let part;
  lines(`fighters/${file}`).forEach((line, i) => {
    const where = `fighters/${file} line ${i + 1}`;
    if (!line || line.startsWith(';')) return;
    if (line.startsWith('[')) {
      part = line.slice(1, -1);
      if (!PARTS.includes(part)) fail(`${where}: no part called ${line}`);
      f.says[part] = [];
      return;
    }
    const said = line.match(/^([A-Z]+): (.+)$/);
    if (part) {
      if (!said) fail(`${where}: expected NAME: words`);
      if (!SPEAKERS[said[1]] && said[1] !== id.toUpperCase()) fail(`${where}: who is ${said[1]}?`);
      f.says[part].push({ who: SPEAKERS[said[1]] ?? 2, words: said[2], where });
      return;
    }
    const [word, ...rest] = line.split(/\s+/);
    if (word === 'move') {
      const m = { name: rest[0].replace(':', ''), flags: 0, wind: 0, hurt: 0, open: 0, star: 0 };
      for (let k = 1; k < rest.length; k++) {
        if (rest[k] in FLAGS) m.flags |= FLAGS[rest[k]];
        else if (['wind', 'hurt', 'open', 'star'].includes(rest[k])) {
          const n = +rest[++k];
          if (!(n >= 0 && n < 256)) fail(`${where}: numbers go from 0 to 255`);
          m[rest[k - 1]] = n;
        } else fail(`${where}: what is "${rest[k]}"?`);
      }
      if (m.wind < 10) fail(`${where}: wind has to be at least 10`);
      f.moves.push(m);
    } else if (word === 'calm:' || word === 'angry:') {
      const out = [];
      for (let k = 0; k < rest.length; k++) {
        if (rest[k] === 'wait') {
          const n = +rest[++k];
          if (!(n > 0 && n < 256)) fail(`${where}: "wait" needs a number from 1 to 255`);
          out.push(0x10, n);
        } else if (rest[k] === 'high' || rest[k] === 'low') out.push(rest[k] === 'high' ? 0x20 : 0x21);
        else {
          const n = f.moves.findIndex((m) => m.name === rest[k]);
          out.push(n < 0 ? fail(`${where}: no move called "${rest[k]}"`) : n);
        }
      }
      f.scripts[word.slice(0, -1)] = [...out, 0xFF];
    } else if (['name', 'from', 'record'].includes(word)) f[word] = text(rest.join(' '), where);
    else if (word === 'colors') f.colors = rest.map(hex);
    else if (word === 'song') f.song = songNumber(rest[0], where);
    else if (word === 'health') f.health = rest.map(Number);
    else if (['hearts', 'downs', 'guard', 'combo', 'gleam'].includes(word)) f[word] = +rest[0];
    else fail(`${where}: can't read "${line}"`);
  });
  for (const k of ['name', 'from', 'record', 'colors', 'song', 'health', 'hearts', 'downs', 'guard', 'combo']) if (f[k] === undefined) fail(`fighters/${file}: needs "${k}"`);
  for (const p of PARTS) if (!f.says[p]) fail(`fighters/${file}: needs [${p}]`);
  if (!f.scripts.calm || !f.scripts.angry) fail(`fighters/${file}: needs calm: and angry:`);
  if (f.name.length > 15) fail(`fighters/${file}: the name can be at most 15 letters`);
  return f;
}

// Shaded skin, skin next to gloves, and trunks. The status bar's red and white
// make a fourth.
const PALETTES = [['K', 'S', 'D'], ['K', 'S', 'G'], ['K', 'O', 'W'], RING[0]];

// One pose: a 14x16 map of tiles with three palettes, drawn over the ropes.
// In a gi the lights are out: no ropes behind, and the glove color is white.
function pictureOf(id, name, colors) {
  const { rows } = drawFighter(id, name), dark = LOOKS[id].wear?.[name]?.gi;
  if (dark) colors = { ...colors, G: 0x30 };
  // Skin never borrows the color of a glove or trunks, nor trunks that of skin.
  // Gloves matter most: they are what the player watches.
  const near = compare(colors), differ = (a, b) => near(a, b) * (('SD'.includes(a) && 'GRO'.includes(b)) || (a === 'O' && 'SD'.includes(b)) ? 20 : a === 'G' && b !== 'G' ? 2.5 : 1);
  const palettes = dark ? PALETTES.slice(0, 2) : PALETTES;
  const full = dark ? rows : rows.map((r, y) => r.map((p) => p !== '.' ? p : ropePicture.rows[y]?.[0] ?? '.'));
  const tiles = new Tiles(128, `${id}'s "${name}" pose`), map = Array(14 * 16), attrs = Array(16).fill(0);
  const own = new Map();                         // tiles only this pose has, and where
  for (let y = 0; y < 8; y++) for (let x = 0; x < 7; x++) {
    const touched = block(rows, x * 16, y * 16, 16).some((p) => p !== '.');
    const best = touched ? fit(block(full, x * 16, y * 16, 16), palettes, differ, { G: 2, D: 0.7, R: 0.3 }).n : -1;
    attrs[(y >> 1) * 4 + (x >> 1)] |= (best + 1 & 3) << ((x & 1) * 2 + (y & 1) * 4);
    for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
      const c = x * 2 + dx, r = y * 2 + dy;
      const { values } = fit(block(full, c * 8, r * 8, 8), [touched ? palettes[best] : RING[0]], differ);
      const shared = common.index.get(values.join(''));
      if (shared !== undefined) { map[r * 14 + c] = shared; continue; }
      const key = values.join('');
      if (!own.has(key)) own.set(key, { values, at: [] });
      own.get(key).at.push(r * 14 + c);
    }
  }
  // Too many? Let the most alike pairs share one tile.
  const list = [...own.values()], wanted = list.length;
  while (list.length > 128) {
    let best = { off: Infinity };
    for (let i = 0; i < list.length; i++) for (let j = 0; j < i; j++) {
      const off = list[i].values.reduce((sum, v, k) => sum + (v !== list[j].values[k]), 0);
      if (off < best.off) best = { off, i, j };
    }
    if (best.off > 16) fail(`${id}'s "${name}" pose needs ${wanted} tiles, and only 128 fit. Make it simpler.`);
    list[best.j].at.push(...list[best.i].at);
    list.splice(best.i, 1);
  }
  for (const t of list) for (const at of t.at) map[at] = 128 + tiles.add(t.values);
  return { chr: store(tiles.bytes(), 2), map, attrs, used: wanted };
}

const used = [];
const fighters = files.map((file, n) => {
  const f = readFighter(file), id = f.id;
  const [S, D, G, O, canvas] = f.colors;
  const names = [...POSE_ORDER, ...(LOOKS[id].extra ?? [])];
  const pictures = names.map((p) => pictureOf(id, p, { ...ringColors, S, D, G, O, '.': canvas }));
  used.push(`${id} ${Math.max(...pictures.map((p) => p.used))}`);
  const health = [0, 1, 2, 3].map((i) => f.health[Math.min(i, f.health.length - 1)]);
  asm.push(`.segment "FIGHTER${n}"`,
    bytes([pictures[0].chr, canvas, ...PALETTES.slice(0, 3).flat().map((l) => ({ K: 0x0F, W: 0x30, S, G, O, D })[l]), f.downs, Math.round(f.guard * 2.55), ...health, f.hearts, f.combo, f.song, f.gleam ?? 0]),
    `    .addr ${id}_name, ${id}_from, ${id}_record, ${id}_poses, ${id}_moves, ${id}_calm, ${id}_angry`,
    `    .addr ${PARTS.map((p) => `${id}_${p}`).join(', ')}`,
    ...['name', 'from', 'record'].map((k) => `${id}_${k}: ${bytes([...f[k], 255]).trim()}`),
    `${id}_poses: .addr ${names.map((_, i) => `${id}_pose${i}`).join(', ')}`,
    `${id}_moves:`, ...f.moves.map((m) => bytes([m.flags, m.wind, m.hurt, m.open, m.star])),
    ...['calm', 'angry'].map((k) => `${id}_${k}: ${bytes(f.scripts[k]).trim()}`),
    ...PARTS.map((p) => `${id}_${p}: ${bytes(speech(f.says[p])).trim()}`),
    ...pictures.map((p, i) => `${id}_pose${i}:\n${bytes([...p.map, ...p.attrs])}`));
  return { ...f, names, pictures };
});

// ---- What each player needs, one bank apiece --------------------------------

// Landon has a portrait. Everyone else borrows the head and shoulders of their
// own front-view picture, ropes and all.
const BORROW = { smile: 'ready', talk: 'ready', tired: 'dazed', cheer: 'win' };
const FACE_LEFT = 3, FACE_TOP = 1;
playerIds.forEach((id, who) => {
  const look = PLAYERS[id], f = fighters.find((g) => g.id === id);
  if (!f) fail(`${id} is in art/players.mjs but has no file in fighters/`);
  const paint = (c) => PLAYER_PALETTES.slice(0, 3).flatMap((p) => [0x0F, ...p.map((l) => l === 'K' ? 0x0F : c[l])]);
  const [S, D, G, O] = f.colors, front = { K: 0x0F, R: 0x16, W: 0x30, S, D, G, O };
  const faceLists = MOODS.map((mood, m) => {
    const list = [];
    if (id === 'landon') {
      faces[m].attrs.forEach((n, i) => list.push((i & 7) * 8, (i >> 3) * 8, i, n));
      return { chr: faces[m].chr, list };
    }
    const p = f.pictures[f.names.indexOf(BORROW[mood])];
    for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
      const c = x + FACE_LEFT, r = y + FACE_TOP, t = p.map[r * 14 + c];
      // Tiles from the ring itself are already behind the face.
      if (t >= 128) list.push(x * 8, y * 8, t - 128, (p.attrs[(r >> 2) * 4 + (c >> 2)] >> ((c >> 1 & 1) * 2 + (r >> 1 & 1) * 4)) - 1 & 3);
    }
    return { chr: p.chr, list };
  });
  const colors = id === 'landon' ? FACE_PALETTES.flatMap((p) => [0x0F, ...p.map((l) => faceColors[l])]) : PALETTES.flatMap((p) => [0x0F, ...p.map((l) => front[l])]);
  asm.push(`.segment "PLAYER${who}"`,
    bytes([...paint(look.colors), 0x0F, 0x0F, 0x28, 0x30]), bytes(colors), bytes([look.tired, headBanks[who]]),
    bytes(bodies[who].map((b) => b.bin.chr)), bytes(faceLists.map((l) => l.chr)),
    `    .addr ${id}_me, ${id}_nick`,
    `    .addr ${PLAYER_POSES.map((p) => `${id}_from_behind_${p}`).join(', ')}`,
    `    .addr ${MOODS.map((m) => `${id}_face_${m}`).join(', ')}`,
    `${id}_me: ${bytes([...text(id.toUpperCase(), id), 255]).trim()}`,
    `${id}_nick: ${bytes([...text(id[0].toUpperCase() + id.slice(1), id), 255]).trim()}`,
    ...PLAYER_POSES.map((p, i) => `${id}_from_behind_${p}:\n${bytes([
      ...bodies[who][i].head.flatMap((s) => [s.x - 32 & 255, s.y & 255, s.tile, s.n | s.flip]),
      ...bodies[who][i].body.flatMap((s) => [s.x - 32 & 255, s.y, bodies[who][i].bin.index.get(s.key), s.n | s.flip]), 128])}`),
    ...faceLists.map((l, m) => `${id}_face_${MOODS[m]}:\n${bytes([...l.list, 128])}`));
});
for (const f of fighters) if (!PLAYERS[f.id]) fail(`fighters/: ${f.id} also needs a look from behind, in art/players.mjs`);
defines.PLAYER_COUNT = playerIds.length;
defines.PLAYER_NAME = PLAYER_NAME;
defines.POSE_COUNT = PLAYER_POSES.length;

// Text for screens that are not about one fighter.
const sceneFiles = readdirSync('scenes').filter((f) => f.endsWith('.txt')).sort();
asm.push('.segment "MORE"');
for (const file of sceneFiles) {
  const name = file.slice(0, -4), out = [];
  const pages = [[]];
  lines(`scenes/${file}`).forEach((line, i) => {
    if (line.startsWith(';')) return;
    if (!line) { if (pages.at(-1).length) pages.push([]); return; }
    if (wide(line) > 28) fail(`scenes/${file} line ${i + 1}: at most 28 letters`);
    pages.at(-1).push(text(line, `scenes/${file} line ${i + 1}`));
  });
  for (const p of pages.filter((q) => q.length)) {
    if (p.length > 6) fail(`scenes/${file}: a page can have at most 6 lines`);
    for (const row of p) out.push(row.filter((c) => c !== PLAYER_NAME).length, ...row);
    out.push(0xFD);
  }
  asm.push(`.export _scene_${name}`, `_scene_${name}: ${bytes([...out, 0xFF]).trim()}`);
}

POSE_ORDER.forEach((p, i) => { defines[`OPP_${p.replace('>', 'R_').toUpperCase()}`] = i; });
defines.OPP_EXTRA = POSE_ORDER.length;           // only for opponents who throw things
defines.FIGHTER_COUNT = files.length;
defines.OPPONENTS = files.length - 1;             // everybody but yourself
mkdirSync('build', { recursive: true });
writeFileSync('build/chr.bin', chr);
writeFileSync('build/assets.s', `; Generated by tools/build-assets.mjs. Do not edit.\n${asm.join('\n')}\n`);
const charmap = Object.entries(code).map(([l, t]) => `#pragma charmap (0x${l.charCodeAt(0).toString(16)}, 0x${t.toString(16)})`);
writeFileSync('build/assets.h', `/* Generated by tools/build-assets.mjs. Do not edit. */
#ifndef ASSETS_H
#define ASSETS_H
${Object.entries(defines).map(([k, v]) => `#define ${k} ${v}`).join('\n')}
#define FIGHTER_BANKS ${FIGHTER_BANKS.slice(0, files.length).join(', ')}
/* Letters in the C code become tile numbers. */
${charmap.join('\n')}
#endif
`);
writeFileSync('build/letters.json', JSON.stringify(code));
console.log(`Players: ${report.join(', ')}.`);
console.log(`Graphics: ${chrNext} of 256 KB, ${common.list.length} of 128 common tiles, most tiles in a pose: ${used.join(', ')}.`);
