// The real ROM in an emulator, with ways to read its variables and to play it.
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import * as jsnes from 'jsnes';

const rom = readFileSync('build/punchout.nes', 'binary');
export const shots = process.argv[2]?.includes('/') ? process.argv[2] : undefined;
const labels = Object.fromEntries(readFileSync('build/labels.txt', 'utf8')
  .split('\n').filter(Boolean).map((l) => l.split(' ')).map(([, a, n]) => [n.slice(1), parseInt(a, 16)]));
const numbers = (file) => Object.fromEntries([...readFileSync(file, 'utf8').matchAll(/#define (\w+)\s+(\d+)\b/g)].map(([, k, v]) => [k, +v]));
export const ART = numbers('build/assets.h'), TUNING = numbers('src/tuning.h'), SONG = numbers('build/songs.h');
const letters = Object.fromEntries(Object.entries(JSON.parse(readFileSync('build/letters.json', 'utf8'))).map(([l, t]) => [t, l]));
export const FILES = readdirSync('fighters').filter((f) => f.endsWith('.txt')).sort().map((f) => `fighters/${f}`);
export const { BUTTON_A: A, BUTTON_B: B, BUTTON_SELECT: SELECT, BUTTON_START: START, BUTTON_UP: UP, BUTTON_DOWN: DOWN, BUTTON_LEFT: LEFT, BUTTON_RIGHT: RIGHT } = jsnes.Controller;

// The same order as the enums in src/fight.c.
const names = (list) => Object.fromEntries(list.split(' ').map((n, i) => [n, i]));
export const PHASE = names('START FIGHT COUNT GETUP KO TIME');
export const ME = names('STAND PUNCH DODGE DUCK BLOCK STAR HURT DOWN');
export const HIM = names('WAIT WIND STRIKE OPEN FLINCH FALLEN');
export const MOVE = { kind: 3, noduck: 0x10, noblock: 0x20, feint: 0x40, hook: 0x80 };

const address = (n) => labels[`_${n}`] ?? labels[n] ?? assert.fail(`no label ${n}`);

export class Game {
  // Starts at the title, or { fighter: 0-3 } goes straight to that fight, as
  // player 0 (Landon) to 4.
  constructor({ fighter, as = 0 } = {}) {
    this.nes = new jsnes.NES({ onFrame: (b) => { this.screen = b; }, emulateSound: false });
    this.nes.loadROM(rom);
    this.held = new Set();
    this.frames = 0;
    this.run(30);
    assert.equal(this.byte('in_title'), 1, 'the title screen comes up');
    if (fighter === undefined) return;
    this.choose(fighter, as);
    this.press(START);
    this.until(() => this.byte('phase') === PHASE.FIGHT, 300);
  }
  // From the title to the talking before a fight
  choose(fighter, as = 0) {
    this.press(START); this.run(10);
    assert.equal(this.byte('in_title'), 2, 'then you choose a fighter');
    for (let i = 0; i < as; i++) this.press(RIGHT);
    this.press(START); this.run(10);
    assert.equal(this.byte('in_title'), 3, 'and an opponent');
    for (let i = 0; i < fighter; i++) this.press(RIGHT);
    this.press(START);
    this.until(() => this.byte('in_card'), 60);
  }
  until(test, limit) {
    for (let f = 0; !test(); f++) {
      if (f >= limit) assert.fail(`waited ${limit} frames for ${test}`);
      this.run(1);
    }
  }
  run(n) { for (; n; n--) { this.nes.frame(); this.frames++; } }
  hold(...buttons) {
    for (const b of this.held) if (!buttons.includes(b)) this.nes.buttonUp(1, b);
    for (const b of buttons) if (!this.held.has(b)) this.nes.buttonDown(1, b);
    this.held = new Set(buttons);
  }
  press(...buttons) { this.hold(...buttons); this.run(3); this.hold(); this.run(3); }
  byte(n, i = 0) { return this.nes.cpu.mem[address(n) + i]; }
  word(n) { return this.byte(n) | this.byte(n, 1) << 8; }
  poke(n, v, i = 0) { this.nes.cpu.mem[address(n) + i] = v; }
  // Text on one row of the first screen.
  row(r) {
    const { vramMem, vramMirrorTable } = this.nes.ppu;
    let s = '';
    for (let c = 0; c < 32; c++) s += letters[vramMem[vramMirrorTable[0x2000 + r * 32 + c]]] ?? ' ';
    return s.trim();
  }
  get sprites() {
    const m = this.nes.cpu.mem, out = [];
    for (let i = 0x200; i < 0x300; i += 4) if (m[i] < 239) out.push({ y: m[i], tile: m[i + 1], attr: m[i + 2], x: m[i + 3] });
    return out;
  }
  shot(name) {
    if (!shots) return;
    const raw = Buffer.alloc(240 * (256 * 3 + 1));
    this.screen.forEach((p, i) => {
      const o = (i >> 8) * 769 + 1 + (i & 255) * 3;
      raw[o] = p & 255; raw[o + 1] = p >> 8 & 255; raw[o + 2] = p >> 16 & 255;
    });
    const crc = (b) => { let c = -1; for (const x of b) { c ^= x; for (let k = 0; k < 8; k++) c = c >>> 1 ^ (c & 1 ? 0xEDB88320 : 0); } return ~c >>> 0; };
    const chunk = (type, data) => {
      const body = Buffer.concat([Buffer.from(type), data]), out = Buffer.alloc(body.length + 8);
      out.writeUInt32BE(data.length); body.copy(out, 4); out.writeUInt32BE(crc(body), body.length + 4); return out;
    };
    const ihdr = Buffer.from([0, 0, 1, 0, 0, 0, 0, 240, 8, 2, 0, 0, 0]);
    writeFileSync(`${shots}/${name}.png`, Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'),
      chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]));
  }
}
