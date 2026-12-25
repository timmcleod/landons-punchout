// Turns art/ and fighters/*.txt into build/chr.bin (all graphics),
// build/assets.s (picture layouts and the fighters), and build/assets.h.
import { mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { fail, lines, songNumber } from './art.mjs';
import { block, compare, encode, fit, Tiles } from './pixels.mjs';
import { LOOKS, POSE_ORDER, drawFighter } from '../art/fighters.mjs';
import { LANDON_POSES, drawLandon } from '../art/landon.mjs';
import { MOODS, portrait } from '../art/portrait.mjs';
import { crowd, effects, icons, referee, ropes } from '../art/ring.mjs';
import { LOGO, glove, logo } from '../art/logo.mjs';

const files = readdirSync('fighters').filter((f) => /^\d_\w+\.txt$/.test(f)).sort();
const FIGHTER_BANKS = [0, 3, 4, 5, 7];          // program banks; see nes.cfg
const hex = (s) => parseInt(s, 16);
const bytes = (list) => `    .byte ${[...list].join(',')}`;
const defines = {}, asm = [];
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

// ---- Landon ---------------------------------------------------------------

// As sprites. Sprite palettes: hair and skin, shirt and gloves, jeans, effects.
const landonColors = { K: 0x0F, H: 0x17, S: 0x36, P: 0x03, Y: 0x28, J: 0x1C, W: 0x30, '.': 0x21 };
const LANDON_PALETTES = [['K', 'H', 'S'], ['K', 'P', 'Y'], ['K', 'J', 'W'], ['K', 'Y', 'W']];
const differLandon = compare(landonColors);
// The NES shows 64 sprites. Words, the referee, and the count need the rest.
const ROOM = { down: 38, win: 58 }, MOST = 56;
const spriteCounts = [];
function spritesFor(canvas, name) {
  const base = [], extra = [], room = ROOM[name] ?? MOST;
  // Each row starts wherever it needs the fewest sprites.
  for (let y = 0; y < canvas.height; y += 8) {
    let best = null;
    for (let shift = 0; shift < 8; shift++) {
      const row = { main: [], more: [], score: 0 };
      for (let x = shift - 8; x < canvas.width; x += 8) {
        const pixels = block(canvas.rows, x, y, 8);
        if (pixels.every((p) => p === '.')) continue;
        const main = fit(pixels, LANDON_PALETTES.slice(0, 3), differLandon);
        row.main.push({ x, y, ...main });
        // Pixels that got the wrong color can go on a second sprite in front.
        const missed = pixels.map((p) => p === '.' || LANDON_PALETTES[main.n].includes(p) ? '.' : p);
        const count = missed.filter((p) => p !== '.').length;
        if (count > 2) row.more.push({ x, y, count, ...fit(missed, LANDON_PALETTES.slice(0, 3), differLandon) });
        row.score += count;
      }
      row.score += row.main.length * 40;
      if (!best || row.score < best.score) best = row;
    }
    if (best.main.length > 8) fail(`Landon's "${name}" pose is too wide: only 8 sprites fit in a row`);
    base.push(...best.main);
    extra.push(...best.more);
  }
  extra.sort((a, b) => b.count - a.count);
  const kept = [];
  for (const e of extra) {
    if (base.length + kept.length < room && [...base, ...kept].filter((s) => s.y === e.y).length < 7) kept.push(e);
  }
  const all = [...kept, ...base];
  spriteCounts.push(`${name} ${all.length}`);
  if (all.length > room) fail(`Landon's "${name}" pose needs ${all.length} sprites; at most ${room} fit`);
  const tiles = new Tiles(64, `Landon's "${name}" pose`);
  const list = all.flatMap((s) => [(s.x - canvas.width / 2) & 255, s.y, tiles.add(s.values), s.n]);
  return { chr: store(tiles.bytes()), list };
}
const poses = LANDON_POSES.map((n) => ({ n, ...spritesFor(drawLandon(n), n) }));
poses.forEach((p, i) => { defines[`POSE_${p.n.toUpperCase()}`] = i; });
asm.push('.export _landon_chr, _landon_poses', '_landon_chr:', bytes(poses.map((p) => p.chr)),
  '_landon_poses:', `    .addr ${poses.map((p) => `landon_${p.n}`).join(', ')}`,
  ...poses.map((p) => `landon_${p.n}:\n${bytes([...p.list, 128])}`),
  '.export _landon_palette', '_landon_palette:', bytes(LANDON_PALETTES.flatMap((p) => [0x0F, ...p.map((l) => landonColors[l])])));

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
defines.CHR_FACES = faces[0].chr;
asm.push('.export _face_attrs, _face_palette', '_face_attrs:', ...faces.map((f) => bytes(f.attrs)),
  '_face_palette:', bytes(FACE_PALETTES.flatMap((p) => [0x0F, ...p.map((l) => faceColors[l])])));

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
  defines[`SPR_${n}`] = add16(fit(block(effects()[i].rows, 0, 0, 16), gold, differLandon).values);
});
defines.CHR_EFFECTS = store(effectTiles.bytes());
const letterTiles = new Uint8Array(1024);
for (const [l, t] of Object.entries(code)) if (t < 64 && l !== ' ') letterTiles.set(encode(outlined(glyphs[l].map((v) => v > 0), 8, 8)), t * 16);
store(letterTiles);
const refereeTiles = new Tiles(64, 'the referee');
const referees = [false, true].map((up) => {
  const rows = referee(up).rows, list = [];
  for (let y = 0; y < 40; y += 8) for (let x = 0; x < 32; x += 8) {
    const pixels = block(rows, x, y, 8);
    if (pixels.every((p) => p === '.')) continue;
    const f = fit(pixels, LANDON_PALETTES.slice(0, 3), differLandon);
    list.push(x - 16 & 255, y, 192 + refereeTiles.add(f.values), f.n);
  }
  return [...list, 128];
});
store(refereeTiles.bytes());
spriteCounts.push(`referee ${(referees[0].length - 1) / 4}`);
asm.push('.export _referee_down, _referee_up', '_referee_down:', bytes(referees[0]), '_referee_up:', bytes(referees[1]));

// ---- Opponents --------------------------------------------------------------

const FLAGS = { jab: 0, hook: 0x80, upper: 1, taunt: 2, blast: 3, throw: 7, mog: 11, drum: 15, feint: 0x40, left: 0, right: 4, either: 8, noblock: 0x20, noduck: 0x10 };
const SPEAKERS = { LANDON: 1, COACH: 3 };
const PARTS = ['intro', 'corner1', 'corner2', 'beaten', 'won'];
const text = (s, where) => [...s].map((c) => code[c] ?? fail(`${where}: the font has no "${c}"`));

// Wraps to 28 letters, 3 lines to a page.
function speech(list) {
  const out = [];
  for (const { who, words, where } of list) {
    const rows = [''];
    for (const w of words.split(/\s+/)) {
      if (w.length > 28) fail(`${where}: "${w}" is too long for a line`);
      if (rows.at(-1) && rows.at(-1).length + 1 + w.length > 28) rows.push('');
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
function pictureOf(id, name, colors) {
  const { rows } = drawFighter(id, name);
  // Skin never borrows the color of a glove or trunks, nor trunks that of skin.
  // Gloves matter most: they are what the player watches.
  const near = compare(colors), differ = (a, b) => near(a, b) * (('SD'.includes(a) && 'GRO'.includes(b)) || (a === 'O' && 'SD'.includes(b)) ? 20 : a === 'G' && b !== 'G' ? 2.5 : 1);
  const palettes = PALETTES;
  const full = rows.map((r, y) => r.map((p) => p !== '.' ? p : ropePicture.rows[y]?.[0] ?? '.'));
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

const report = [];
files.forEach((file, n) => {
  const f = readFighter(file), id = f.id;
  const [S, D, G, O, canvas] = f.colors;
  const names = [...POSE_ORDER, ...(LOOKS[id].extra ?? [])];
  const pictures = names.map((p) => pictureOf(id, p, { ...ringColors, S, D, G, O, '.': canvas }));
  report.push(`${id} ${Math.max(...pictures.map((p) => p.used))}`);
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
});

// Text for screens that are not about one fighter.
const sceneFiles = readdirSync('scenes').filter((f) => f.endsWith('.txt')).sort();
asm.push('.segment "MORE"');
for (const file of sceneFiles) {
  const name = file.slice(0, -4), out = [];
  const pages = [[]];
  lines(`scenes/${file}`).forEach((line, i) => {
    if (line.startsWith(';')) return;
    if (!line) { if (pages.at(-1).length) pages.push([]); return; }
    if (line.length > 28) fail(`scenes/${file} line ${i + 1}: at most 28 letters`);
    pages.at(-1).push(text(line, `scenes/${file} line ${i + 1}`));
  });
  for (const p of pages.filter((q) => q.length)) {
    if (p.length > 6) fail(`scenes/${file}: a page can have at most 6 lines`);
    for (const row of p) out.push(row.length, ...row);
    out.push(0xFD);
  }
  asm.push(`.export _scene_${name}`, `_scene_${name}: ${bytes([...out, 0xFF]).trim()}`);
}

POSE_ORDER.forEach((p, i) => { defines[`OPP_${p.replace('>', 'R_').toUpperCase()}`] = i; });
defines.OPP_EXTRA = POSE_ORDER.length;           // only for opponents who throw things
defines.FIGHTER_COUNT = files.length;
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
console.log(`Landon's sprites: ${spriteCounts.join(', ')}.`);
console.log(`Graphics: ${chrNext} of 256 KB, ${common.list.length} of 128 common tiles, most tiles in a pose: ${report.join(', ')}.`);
