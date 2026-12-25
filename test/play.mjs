// Plays the game and checks it. Pass a folder to also save screenshots there.
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { fileURLToPath } from 'node:url';
import { Game, ART, FILES, HIM, ME, MOVE, PHASE, SONG, TUNING, A, B, DOWN, LEFT, RIGHT, SELECT, START, UP } from './game.mjs';

// Landon's file is the last one, and Landon is only an opponent when you play as
// somebody else, so everybody has the same number of fights.
const FIGHTERS = FILES.length - 1, PLAYERS = FILES.length;
const playerName = (as) => as ? field(as - 1, 'name') : 'LANDON';
const against = (i) => i < FIGHTERS ? { fighter: i } : { fighter: FIGHTERS - 1, as: 1 };
const said = (i, part, as) => [...readFileSync(FILES[i], 'utf8').split(`\n[${part}]`)[1].split('[')[0].matchAll(/^[A-Z]+: (.+)$/gm)].map((m) => m[1]).join(' ')
  .replaceAll('{name}', playerName(as)[0] + playerName(as).slice(1).toLowerCase());
// Reads a whole conversation, turning the pages with A.
function listen(g, shot) {
  const seen = [];
  while (g.byte('in_card')) {
    let f = 0;
    const arrow = () => g.nes.ppu.vramMem[0x2000 + 27 * 32 + 30] === ART.TILE_ARROW;
    while (g.byte('in_card') && !arrow()) { g.run(1); assert.ok(++f < 1200, 'a page never finished'); }
    if (!g.byte('in_card')) break;
    seen.push([25, 26, 27].map((r) => g.row(r)).filter(Boolean).join(' ').trim());
    if (seen.length === 2) g.shot(shot);
    g.hold(A); g.run(3); g.hold(); g.run(12);
  }
  return seen.join(' ');
}
const field = (i, key) => readFileSync(FILES[i], 'utf8').match(new RegExp(`^${key} (.+)$`, 'm'))[1];

// A player with slow hands. Everything about the opponent is seen "lag" frames
// late. From the windup the bot knows the rhythm of the punch to come, as a
// person would after a few tries, but it falls for every feint.
class Bot {
  constructor(game, lag, miss = 0, seed = 1) { Object.assign(this, { g: game, lag, miss, seed, seen: [], plan: [], met: 0, side: false }); }
  frame() {
    const g = this.g;
    this.seen.push({ state: g.byte('o_state'), time: g.byte('o_time'), flags: g.byte('m_flags'), low: g.byte('o_low'), phase: g.byte('phase'), at: g.frames });
    const o = this.seen[Math.max(0, this.seen.length - 1 - this.lag)], me = g.byte('p_state');
    let buttons = [];
    if (g.byte('in_card')) buttons = g.frames % 8 < 2 ? [START] : [];
    else if (g.byte('phase') === PHASE.COUNT) buttons = me === ME.DOWN && g.frames % 8 < 3 ? [A] : [];
    else if (o.phase === PHASE.FIGHT) buttons = this.fight(o, me);
    g.hold(...buttons);
    g.run(1);
  }
  fight(o, me) {
    const g = this.g, tired = g.byte('p_tired'), free = me === ME.STAND;
    if (this.plan.length) return this.plan.shift();
    if (o.state === HIM.WIND) {
      const lands = o.at + o.time;                 // when he will swing
      const taunt = (o.flags & MOVE.kind) === 2, hook = o.flags & MOVE.hook;
      if (taunt) return free && !tired ? this.punch(o) : [];
      if (this.met !== lands && g.frames >= lands - (hook ? 14 : 9)) {
        this.met = lands;
        this.seed = this.seed * 48271 % 0x7FFFFFFF;
        if (this.seed / 0x7FFFFFFF < this.miss) return [];   // froze up
        this.plan = hook ? [[DOWN], [DOWN], [], [], [DOWN], [DOWN], []] : [[LEFT], [LEFT], []];
        return this.plan.shift();
      }
    }
    if (o.state === HIM.OPEN && !tired && free) return g.byte('p_stars') ? (this.plan = [[START], [START], []]).shift() : this.punch(o);
    return [];
  }
  punch() {
    this.side = !this.side;
    this.plan = [[UP, this.side ? A : B], [UP], [UP]];
    return this.plan.shift();
  }
  // Until the fight is decided. Returns whether the bot won.
  finish(limit = 60 * 60 * 6) {
    for (let f = 0; f < limit; f++) {
      this.frame();
      if (this.g.byte('phase') === PHASE.KO && this.g.byte('phase_time') < 100) return this.g.byte('result') === 1;
      if (this.g.byte('by_decision')) return this.g.word('dealt') > this.g.word('taken');
    }
    assert.fail('the fight never ended');
  }
}

// Puts the opponent into one particular move, right away.
function throwMove(g, want, frames) {
  for (let tries = 0; tries < 60; tries++) {
    g.until(() => g.byte('o_state') === HIM.WIND, 900);
    if (want(g.byte('m_flags'))) { g.poke('o_time', frames); return; }
    g.poke('o_state', HIM.WAIT); g.poke('o_time', 2); g.run(1);
    g.until(() => g.byte('o_state') !== HIM.WAIT, 120);
  }
  assert.fail('he never does that');
}
const jab = (f) => (f & 0xC3) === 0, hook = (f) => (f & 0xC3) === 0x80;
const strike = (g) => g.until(() => g.byte('o_state') === HIM.STRIKE, 100);

const tests = {
  'you pick a fighter, then an opponent'() {
    const g = new Game();
    g.shot('title');
    assert.match(g.row(19), /PRESS START/);
    g.press(START); g.run(10);
    assert.match(g.row(3), /CHOOSE YOUR FIGHTER/);
    const faces = new Set();
    for (let as = 0; as < PLAYERS; as++) {
      assert.match(g.row(15), new RegExp(`< ${playerName(as)} >`));
      assert.equal(g.byte('me'), as);
      g.run(4); g.shot(`choose-${as}`);
      faces.add(String(g.screen.slice(256 * 40, 256 * 112)));
      g.press(RIGHT); g.run(6);
    }
    assert.equal(faces.size, PLAYERS, 'every face is different');
    assert.match(g.row(15), /LANDON/, 'and around again');
    g.press(LEFT); g.run(6); assert.match(g.row(15), /HEXUMLITE/);
    g.press(LEFT); g.run(6); assert.match(g.row(15), /ZAC/);
    g.press(A); g.run(10);
    // Everybody but Zac, and Landon last
    const names = [];
    for (let i = 0; i < FIGHTERS; i++) { names.push(g.row(20)); g.press(RIGHT); g.run(4); }
    assert.deepEqual(names, ['< 1 LOGAN >', '< 2 MATTHEW >', '< 3 HEXUMLITE >', '< 4 LANDON >']);
    g.press(B); g.run(10);
    assert.equal(g.byte('in_title'), 2, 'B goes back'); assert.equal(g.row(20), '');
    g.press(LEFT); g.run(6); g.press(A); g.run(10); g.press(LEFT); g.run(6); g.shot('first-opponent');
    g.press(START); g.until(() => g.byte('in_card'), 60);
    assert.equal(g.byte('current'), FIGHTERS - 1); assert.equal(playerName(g.byte('me')), 'MATTHEW');
    assert.match(g.row(3), /VS. LANDON/);
  },
  'nobody ever fights themselves'() {
    for (let as = 0; as < PLAYERS; as++) {
      const met = [];
      for (let fighter = 0; fighter < FIGHTERS; fighter++) {
        const g = new Game(); g.choose(fighter, as);
        met.push(g.row(3).replace('VS. ', '').trim());
        g.press(START); g.run(60);
        assert.match(g.row(1), new RegExp(`^${playerName(as)} .*${met.at(-1)}$`), 'names on the status bar');
      }
      assert.equal(new Set([...met, playerName(as)]).size, PLAYERS);
      if (as) assert.equal(met.at(-1), 'LANDON');
    }
  },
  'every word of every script shows up'() {
    for (let i = 0; i < FILES.length; i++) {
      const g = new Game(), { fighter, as } = against(i);
      g.choose(fighter, as);
      assert.equal(listen(g, `talk-${i + 1}`), said(i, 'intro', as));
    }
    // The longest name, in the scripts that use it
    const h = new Game(); h.choose(3, 4);
    assert.equal(listen(h, 'talk-hexumlite'), said(4, 'intro', 4));
    const g = new Game(); g.choose(3, 2);
    listen(g); g.until(() => g.byte('phase') === PHASE.FIGHT, 300);
    g.poke('clock_left', 1); g.poke('o_state', HIM.WAIT); g.poke('o_time', 200);
    g.until(() => g.byte('in_card'), 300);
    assert.equal(listen(g), said(4, 'corner1', 2));
  },
  'the status bar and crowd hold still while the ring moves'() {
    const g = new Game({ fighter: 0 });
    const top = () => String(g.screen.slice(256 * 32, 256 * 58).reduce((h, p) => (h * 31 + p) >>> 0, 7));
    const before = top();
    const spots = new Set();
    for (let f = 0; f < 60; f++) {
      g.run(1);
      spots.add(g.byte('ring_lo'));
      assert.equal(top(), before);
    }
    assert.ok(spots.size > 3, 'the opponent moves');
  },
  'the game keeps up at 60 frames a second'() {
    for (let i = 0; i < FILES.length; i++) {
      const g = new Game(against(i)), bot = new Bot(g, 8);
      let last = g.byte('frame'), late = 0;
      for (let f = 0; f < 1200; f++) {
        bot.frame();
        if (g.byte('phase') === PHASE.FIGHT) { late += g.byte('frame') === last; }
        last = g.byte('frame');
      }
      assert.ok(late <= 4, `fight ${i + 1}: ${late} late frames of 1200`);
    }
  },
  'no line has more than 8 sprites of the player, in any pose'() {
    for (let as = 0; as < PLAYERS; as++) {
      const g = new Game({ fighter: 0, as });
      const check = (what) => {
        const rows = Array(264).fill(0);
        for (const s of g.sprites) if (s.tile < 64 || s.tile >= 192) for (let y = s.y; y < s.y + 8; y++) rows[y]++;
        assert.ok(Math.max(...rows) <= 8, `${playerName(as)}, ${what}: ${Math.max(...rows)}`);
        assert.ok(g.sprites.length < 64, `${playerName(as)}, ${what}: all of the sprites are used`);
      };
      const poses = new Set();
      const calm = () => { g.poke('o_state', HIM.WAIT); g.poke('o_time', 250); g.poke('p_health', 96); g.poke('p_hearts', 20); };
      const watch = (what, frames, shot) => { for (let f = 0; f < frames; f++) { g.run(1); poses.add(g.byte('p_pose')); check(what); if (f === shot) g.shot(`as-${as}-${what}`); } };
      for (const [what, shot, ...b] of [['left', 8, LEFT], ['right', 8, RIGHT], ['block', 8, DOWN], ['punch', 7, A], ['high-punch', 7, UP, B]]) {
        calm(); g.hold(...b); watch(what, 20, shot); g.hold(); watch('stand', 30);
      }
      calm(); g.hold(DOWN); g.run(3); g.hold(); g.run(3); g.hold(DOWN); g.run(3); g.hold(); watch('duck', 30, 5);
      calm(); g.poke('p_stars', 1); g.hold(START); watch('star', 5); g.hold(); watch('star', 40, 14);
      calm(); throwMove(g, jab, 8); g.poke('p_health', 96); watch('hurt', 34, 18);
      g.poke('p_health', 1); throwMove(g, jab, 8); g.until(() => g.byte('phase') === PHASE.COUNT, 100); watch('down', 60, 59);
      g.hold(); for (let f = 0; f < 200 && g.byte('phase') === PHASE.COUNT; f++) { g.hold(...(f % 8 < 3 ? [A] : [])); g.run(1); }
      g.hold(); g.until(() => g.byte('phase') === PHASE.FIGHT, 200);
      calm(); g.poke('o_downs', 9); g.poke('o_health', 1); g.poke('o_state', HIM.OPEN);
      g.hold(A); g.run(8); g.hold(); g.until(() => g.byte('phase') === PHASE.KO, 700); watch('win', 80, 79);
      assert.equal(poses.size, ART.POSE_COUNT, `every pose was seen: ${[...poses].sort()}`);
    }
  },
  'dodging, ducking, and blocking'() {
    const g = new Game({ fighter: 1 });
    const health = () => g.byte('p_health');
    const reset = () => { g.hold(); g.poke('p_health', 96); g.poke('p_hearts', 20); g.poke('o_state', HIM.WAIT); g.poke('o_time', 30); g.run(45); };
    // Standing still hurts.
    throwMove(g, jab, 30); strike(g); g.run(20); assert.ok(health() < 96, 'a jab lands'); g.shot('hurt'); reset();
    // A jab: dodge it.
    throwMove(g, jab, 30); strike(g); g.hold(LEFT); g.run(6); g.shot('dodge'); g.run(14);
    assert.equal(health(), 96, 'a dodge works on a jab');
    assert.equal(g.byte('o_state'), HIM.OPEN, 'and leaves him open'); reset();
    // A hook follows you, unless you duck.
    throwMove(g, hook, 30); strike(g); g.hold(LEFT); g.run(20); assert.ok(health() < 96, 'a hook catches a dodge'); reset();
    throwMove(g, hook, 14); g.hold(DOWN); g.run(3); g.hold(); g.run(3); g.hold(DOWN); g.run(3); g.hold(); strike(g); g.run(7); g.shot('duck'); g.run(9);
    assert.equal(health(), 96, 'a duck works on a hook'); reset();
    // Blocking saves health but costs a heart.
    throwMove(g, jab, 30); g.hold(DOWN); g.until(() => g.byte('o_state') === HIM.OPEN, 100); g.shot('block');
    assert.equal(health(), 96); assert.equal(g.byte('p_hearts'), 19); reset();
  },
  'an oboe blast: loud, out of tune, and impossible to block'() {
    const blast = (f) => (f & 7) === 3;
    const start = () => { const g = new Game({ fighter: 1 }); throwMove(g, blast, 40); return g; };
    const g = start();
    g.run(10); g.shot('oboe-ready');
    const left = new Set(), notes = new Set();
    g.hold(DOWN); strike(g); g.run(1);
    const { square1, square2 } = g.nes.papu;
    const ratio = square1.progTimerMax / square2.progTimerMax;
    assert.ok(square1.lengthCounter && square2.lengthCounter, 'both notes sound');
    assert.ok(ratio > 1.04 && ratio < 1.1, `the notes clash: ${ratio}`);
    g.run(3); g.shot('oboe-blast');
    for (let f = 0; f < 11; f++) { left.add(g.byte('ring_lo')); notes.add(square2.progTimerMax); g.run(1); }
    assert.ok(left.size > 1, 'the ring shakes');
    assert.ok(Math.min(...notes) < 120, 'then it squeaks');
    assert.ok(g.byte('p_health') < 96, 'it goes through a block');
    for (const how of ['dodge', 'duck']) {
      const h = start();
      if (how === 'dodge') { strike(h); h.hold(LEFT); }
      else { h.poke('o_time', 14); h.hold(DOWN); h.run(3); h.hold(); h.run(3); h.hold(DOWN); h.run(3); h.hold(); strike(h); }
      h.run(20);
      assert.equal(h.byte('p_health'), 96, `a ${how} gets away from it`);
    }
  },
  'well, actually: a shout, then a book too big to block'() {
    const thrown = (f) => (f & 7) === 7;
    const start = () => { const g = new Game({ fighter: 2 }); throwMove(g, thrown, 40); return g; };
    const g = start();
    g.run(6); g.shot('book-open');
    assert.equal(g.byte('o_pose'), ART.OPP_COIL);
    const letters = g.sprites.filter((s) => s.y > 80 && s.y < 104 && s.x > 150);
    assert.equal(letters.length, 12, 'WELL, ACTUALLY is on the screen');
    g.until(() => g.byte('o_pose') === ART.OPP_EXTRA, 60); g.run(5); g.shot('book-thrown');
    g.hold(DOWN); strike(g); g.run(6); g.shot('book-lands'); g.run(14);
    assert.ok(g.byte('p_health') < 96, 'it goes through a block');
    for (const how of ['dodge', 'duck']) {
      const h = start();
      if (how === 'dodge') { strike(h); h.hold(LEFT); }
      else { h.poke('o_time', 14); h.hold(DOWN); h.run(3); h.hold(); h.run(3); h.hold(DOWN); h.run(3); h.hold(); strike(h); }
      h.run(20);
      assert.equal(h.byte('p_health'), 96, `a ${how} gets away from it`);
    }
  },
  'edrum attack: drumming slows Landon, then comes the drum'() {
    const drum = (f) => (f & 15) === 15;
    const g = new Game({ fighter: 0 });
    const punch = () => { let n = 0; g.hold(UP, A); g.run(2); g.hold(); while (g.byte('p_state') === 1) { g.run(1); n++; } return n; };
    // Both of these hit his gloves.
    g.poke('o_state', HIM.WAIT); g.poke('o_time', 200); g.poke('o_low', 0);
    const normal = punch();
    g.poke('o_state', HIM.WAIT); g.poke('o_time', 5);
    throwMove(g, drum, 90);
    const poses = new Set();
    for (let f = 0; f < 20; f++) { g.run(1); poses.add(g.byte('o_pose')); if (f === 12) g.shot('edrum'); }
    assert.ok(poses.has(ART.OPP_COIL) && poses.has(ART.OPP_EXTRA + 1), 'both hands play');
    assert.equal(g.sprites.filter((s) => s.y > 80 && s.y < 104 && s.x > 150).length, 11, 'EDRUM ATTACK is on the screen');
    const slow = punch();
    assert.ok(slow > normal * 1.4, `a punch takes ${slow} frames instead of ${normal}`);
    g.until(() => g.byte('o_pose') === ART.OPP_EXTRA, 100); g.run(5); g.shot('drum-thrown');
    strike(g); g.run(6); g.shot('drum-lands'); g.run(12);
    assert.ok(g.byte('p_health') < 96, 'the drum lands');
    const h = new Game({ fighter: 0 });
    throwMove(h, drum, 60); h.until(() => h.byte('o_time') === 4, 80); h.hold(LEFT); h.run(4); h.hold(); strike(h); h.run(18);
    assert.equal(h.byte('p_health'), 96, 'an early dodge still works');
    h.run(60); assert.equal(h.byte('p_slow'), 0, 'and the slowness wears off');
  },
  'a mog: freezes Landon unless he dodges it'() {
    const mog = (f) => (f & 15) === 11, FROZEN = 8;
    const start = () => { const g = new Game({ fighter: 3 }); throwMove(g, mog, 40); return g; };
    const g = start();
    g.run(8); g.shot('mog-ready');
    g.hold(DOWN); strike(g); g.run(8); g.hold(); g.shot('mog');
    assert.equal(g.byte('p_state'), FROZEN, 'a block does not help');
    g.poke('o_state', HIM.WAIT); g.poke('o_time', 250); g.run(20); g.shot('mogged');
    for (let i = 0; i < 6; i++) { g.press(i & 1 ? LEFT : A); assert.equal(g.byte('p_state'), FROZEN, 'no button works'); }
    g.until(() => g.byte('p_state') !== FROZEN, 120); g.run(3); g.shot('thawed');
    g.hold(LEFT); g.run(4); g.hold(); assert.notEqual(g.byte('p_state'), 0, 'then he can move again');
    for (const how of ['dodge', 'duck']) {
      const h = start();
      if (how === 'dodge') { strike(h); h.hold(LEFT); }
      else { h.poke('o_time', 14); h.hold(DOWN); h.run(3); h.hold(); h.run(3); h.hold(DOWN); h.run(3); h.hold(); strike(h); }
      h.run(20);
      assert.equal(h.byte('p_health'), 96, `a ${how} gets away from it`);
      assert.notEqual(h.byte('p_state'), FROZEN);
    }
  },
  'jujitsu: the lights go out, then a throw nobody can block'() {
    const jujitsu = (f) => (f & 15) === 13;
    const colors = (g) => [...g.nes.ppu.vramMem.slice(0x3F00, 0x3F10)].map((c) => c & 63);
    const start = () => {
      const g = new Game({ fighter: 3, as: 1 }), lit = colors(g).join();
      throwMove(g, jujitsu, 66); g.poke('o_pose', ART.OPP_READY);
      return { g, lit };
    };
    const { g, lit } = start();
    g.run(8);
    assert.ok(colors(g).every((c) => c === 0x0F), 'pitch black'); g.shot('jujitsu-dark');
    const shown = new Set(g.screen.slice(256 * 8, 256 * 100));
    assert.equal(shown.size, 1, 'nothing left of the crowd, the ropes, or the status bar');
    g.run(20); g.shot('jujitsu-gi');
    assert.equal(g.byte('o_pose'), ART.OPP_COIL);
    assert.equal(colors(g)[11], 0x30, 'in a white gi');
    assert.equal(g.sprites.filter((s) => s.y > 80 && s.y < 92 && s.x > 150).length, 8, 'JUJITSU! is on the screen');
    g.hold(DOWN); strike(g); g.run(4); g.shot('jujitsu-grab');
    g.until(() => g.byte('p_thrown'), 20); g.hold(); g.run(18); g.shot('jujitsu-thrown');
    assert.equal(g.byte('o_pose'), ART.OPP_EXTRA);
    assert.ok(g.byte('p_health') < 96, 'it goes through a block'); assert.ok(g.byte('p_y') < 90, 'and up you go');
    g.run(22); g.shot('jujitsu-landed'); g.run(20);
    assert.equal(g.byte('p_state'), ME.STAND, 'back up'); assert.equal(colors(g).join(), lit, 'and the lights are on');
    for (const how of ['dodge', 'duck']) {
      const { g: h } = start();
      if (how === 'dodge') { strike(h); h.hold(LEFT); }
      else { h.until(() => h.byte('o_time') === 14, 70); h.hold(DOWN); h.run(3); h.hold(); h.run(3); h.hold(DOWN); h.run(3); h.hold(); strike(h); }
      h.run(24);
      assert.equal(h.byte('p_health'), 96, `a ${how} gets away from it`);
      assert.equal(colors(h).join(), lit, 'the lights come back');
    }
    // Knocked down by it: the lights come back for the count
    const { g: k } = start();
    strike(k); k.poke('p_health', 1); k.until(() => k.byte('phase') === PHASE.COUNT, 30); k.run(12);
    assert.equal(colors(k).join(), lit);
  },
  'shirts go pale when tired, and icy when mogged, then right again'() {
    for (let as = 0; as < PLAYERS; as++) {
      const colors = (g) => [...g.nes.ppu.vramMem.slice(0x3F11, 0x3F1C)].map((c) => c & 63).join();
      const g = new Game({ fighter: as === 4 ? 0 : 3 - (as > 0), as });
      const own = colors(g);
      g.poke('p_hearts', 1); g.poke('o_low', 0); g.poke('o_state', HIM.WAIT); g.poke('o_time', 250);
      g.hold(UP, A); g.run(10); g.hold(); g.run(20);
      assert.ok(g.byte('p_tired')); assert.notEqual(colors(g), own, `${playerName(as)} looks tired`); g.shot(`tired-${as}`);
      g.poke('o_time', 250); g.run(TUNING.TIRED_REST);
      assert.equal(colors(g), own, 'and rested');
      if (as === 4) continue;                      // who would mog Hexumlite?
      const h = new Game({ fighter: 3 - (as > 0), as });
      throwMove(h, (f) => (f & 15) === 11, 20); strike(h); h.run(12);
      assert.notEqual(colors(h), own); h.shot(`frozen-${as}`);
      h.poke('o_state', HIM.WAIT); h.poke('o_time', 250); h.until(() => h.byte('p_state') !== 8, 150); h.run(3);
      assert.equal(colors(h), own);
    }
  },
  'punches: guard, stun, stars'() {
    const g = new Game({ fighter: 0 });
    g.poke('o_state', HIM.WAIT); g.poke('o_time', 200); g.poke('o_low', 0);
    const hearts = g.byte('p_hearts');
    g.hold(UP, A); g.run(10); g.hold(); g.run(30);
    assert.equal(g.byte('o_health'), 96, 'his gloves are up'); assert.equal(g.byte('p_hearts'), hearts - 1);
    g.poke('o_state', HIM.OPEN); g.poke('o_time', 200); g.poke('o_hits', 0);
    g.hold(UP, A); g.run(6); g.shot('hit'); g.run(3); g.hold(); g.run(20);
    assert.equal(g.byte('o_health'), 96 - TUNING.FACE_DAMAGE);
    throwMove(g, jab, 12);
    g.hold(UP, B); g.run(9); g.hold();
    assert.equal(g.byte('p_stars'), 1, 'hitting him just before he swings earns a star');
    g.run(20);
    g.poke('o_state', HIM.OPEN); g.poke('o_time', 200); g.poke('o_hits', 0);
    const before = g.byte('o_health');
    g.hold(START); g.run(10); g.hold(); g.run(12); g.shot('star-punch');
    assert.equal(g.byte('p_stars'), 0); assert.equal(g.byte('o_health'), before - TUNING.STAR_DAMAGE);
  },
  'out of hearts, Landon gets tired, then catches a breath'() {
    const g = new Game({ fighter: 0 });
    g.poke('p_hearts', 1); g.poke('o_low', 0); g.poke('o_state', HIM.WAIT); g.poke('o_time', 250);
    g.hold(UP, A); g.run(10); g.hold(); g.run(20);
    assert.ok(g.byte('p_tired')); g.shot('tired');
    g.hold(A); g.run(4); assert.notEqual(g.byte('p_state'), ME.PUNCH, 'too tired to punch'); g.hold();
    g.poke('o_time', 250); g.run(TUNING.TIRED_REST);
    assert.ok(!g.byte('p_tired')); assert.ok(g.byte('p_hearts') > 5);
  },
  'pausing stops the clock'() {
    const g = new Game({ fighter: 0 });
    g.press(SELECT); const clock = g.byte('clock_left'); g.run(120); g.shot('paused');
    assert.equal(g.byte('clock_left'), clock);
    g.press(SELECT); g.run(60);
    assert.ok(g.byte('clock_left') < clock);
  },
  'knocked down, Landon can get up, or be counted out'() {
    const fall = () => {
      const g = new Game({ fighter: 0 });
      g.poke('p_health', 1); throwMove(g, jab, 10);
      g.until(() => g.byte('phase') === PHASE.COUNT, 200);
      return g;
    };
    const g = fall();
    for (let f = 0; f < 400 && g.byte('phase') === PHASE.COUNT; f++) { if (f === 100) { g.shot('landon-down'); assert.ok(g.sprites.length < 64, 'room for the referee'); } g.hold(...(f > 60 && f % 10 < 3 ? [A] : [])); g.run(1); }
    assert.equal(g.byte('phase'), PHASE.GETUP); assert.equal(g.byte('p_health'), TUNING.RISE_HEALTH);
    const h = fall();
    h.until(() => h.byte('phase') === PHASE.KO, 700);
    assert.equal(h.byte('result'), 0); h.run(40); h.shot('landon-loses');
    h.until(() => h.byte('in_card'), 300); assert.match(h.row(3), /LANDON LOSES/); h.run(60); h.shot('lost');
    h.press(START); h.until(() => /REMATCH/.test(h.row(18)), 60); h.run(10); h.shot('rematch');
    h.press(START); h.until(() => h.byte('phase') === PHASE.FIGHT, 300);
    assert.equal(h.byte('o_health'), 96);
  },
  'after three rounds, whoever landed more wins'() {
    const g = new Game({ fighter: 0 });
    for (let r = 0; r < 3; r++) {
      assert.equal(g.byte('round_number'), r);
      g.poke('dealt', 9);
      g.poke('clock_left', 1);
      g.poke('o_state', HIM.WAIT); g.poke('o_time', 200);
      g.until(() => g.byte('in_card'), 300);
      g.run(30); g.shot(`corner-${r + 1}`);
      if (r < 2) { g.press(START); g.until(() => g.byte('phase') === PHASE.FIGHT && !g.byte('in_card'), 300); }
    }
    assert.match(g.row(3), /LANDON WINS/); assert.match(g.row(5), /by decision/);
  },
  ...Object.fromEntries([0, 1].map((as) => [`mashing punches does not beat ${as ? 'Landon' : 'Hexumlite'}`, () => {
    const g = new Game({ fighter: FIGHTERS - 1, as });
    let f = 0;
    g.until(() => { f++; g.hold(...(f % 6 < 3 ? [f % 12 < 6 ? A : B, ...(f % 48 < 24 ? [UP] : [])] : [])); return g.byte('phase') === PHASE.KO || g.byte('by_decision'); }, 60 * 60 * 5);
    assert.notEqual(g.byte('phase') === PHASE.KO && g.byte('result'), 1);
  }])),
  ...Object.fromEntries([0, 1, 2, 3, 4].map((as) => [`${playerName(as)}: winning goes on to the next fight, and the last one to the ending`, () => {
    const g = new Game({ fighter: FIGHTERS - 2, as });
    const knockOut = () => {
      g.poke('o_downs', 9); g.poke('o_health', 1); g.poke('o_state', HIM.OPEN); g.poke('o_time', 100);
      g.hold(A); g.run(8); g.hold();
      g.until(() => g.byte('phase') === PHASE.COUNT, 30); g.run(120); g.shot('count');
      assert.ok(g.sprites.length < 64, 'room for the referee');
      g.until(() => g.byte('phase') === PHASE.KO, 700); g.run(80); g.shot('knockout');
      g.until(() => g.byte('in_card'), 300); g.run(60); g.shot(`won-${as}`);
      assert.match(g.row(3), new RegExp(`${playerName(as)} WINS`));
      g.press(START); g.run(60);
    };
    knockOut();
    assert.equal(g.byte('current'), FIGHTERS - 1);
    g.press(START); g.until(() => g.byte('phase') === PHASE.FIGHT, 300);
    knockOut();
    assert.equal(g.byte('current'), FIGHTERS);
    g.run(260); g.shot(`ending-${as}`);
    const words = [];
    for (let f = 0; f < 6000 && !g.byte('in_title'); f++) {
      if (f % 90 === 80) for (let r = 15; r < 27; r += 2) words.push(g.row(r));
      if (words.length === 6 * 6) g.shot(`credits-${as}`);
      g.hold(...(f % 90 > 84 ? [A] : [])); g.run(1);
    }
    assert.ok(words.includes(`THAT ${playerName(as)},`), words.join('|'));
    assert.ok(words.includes('TIM MCLEOD')); assert.ok(words.includes('HEXUMLITE'));
    assert.equal(g.byte('in_title'), 1, 'and back to the title');
  }])),
  'every song makes sound, and no two sound alike'() {
    const heard = new Map();
    for (const [name, n] of Object.entries(SONG).filter(([, v]) => v)) {
      const g = new Game();
      g.poke('music_song', n); g.poke('starting', 1);
      const track = [];
      let bass = 0;
      for (let f = 0; f < 480; f++) {
        g.run(1);
        track.push(g.nes.papu.square1.progTimerMax, g.nes.papu.triangle.progTimerMax);
        bass += g.byte('note', 2) > 0;
      }
      assert.ok(bass > 40, `${name} has bass`);
      const key = track.join();
      assert.ok(!heard.has(key), `${name} sounds like ${heard.get(key)}`);
      heard.set(key, name);
    }
  },
};

// One of each per opponent, so they can run side by side.
FILES.forEach((_, i) => {
  const name = field(i, 'name');
  tests[`standing around loses to ${name}`] = () => {
    const g = new Game(against(i));
    g.until(() => g.byte('phase') === PHASE.KO || g.byte('by_decision') || (g.byte('in_card') && (g.press(START), false)), 60 * 60 * 5);
    assert.equal(g.byte('phase') === PHASE.KO && g.byte('result'), 0);
  };
  // A quarter of a second is an ordinary reaction time.
  tests[`a player with slow hands can beat ${name}`] = () => {
    const results = [12, 15, 18].map((lag) => {
      const g = new Game(against(i));
      const won = new Bot(g, lag).finish();
      if (lag === 15) g.shot(`win-${i + 1}`);
      return { lag, won, round: g.byte('round_number') + 1, clock: g.byte('clock_left'), health: g.byte('p_health'), falls: `${g.byte('p_downs')}-${g.byte('o_downs')}` };
    });
    for (const r of results) console.log(`     ${r.won ? 'won ' : 'lost'} seeing ${r.lag} frames late: round ${r.round}, ${r.clock}s left, health ${r.health}, falls ${r.falls}`);
    assert.ok(results[1].won);
  };
  // Freezes up on a third of the punches. The fights should get harder.
  for (const half of [1, 2]) tests[`a sloppy player against ${name}, part ${half}`] = () => {
    let wins = 0, rounds = 0;
    for (let n = 1; n <= 5; n++) {
      const g = new Game(against(i));
      wins += new Bot(g, 14, 0.34, (n * 2 + half) * 7919).finish();
      rounds += g.byte('round_number') + 1;
    }
    console.log(`     wins ${wins} of 5, about ${rounds / 5} rounds each`);
    if (i === 0) assert.ok(wins >= 4, 'the first fight is easy');
    if (i === FIGHTERS - 1) assert.ok(wins <= 2, 'Hexumlite is not');
  };
});

// Each test runs in its own process, several at once.
const args = process.argv.slice(2), folder = args.filter((a) => a.includes('/')), one = args.indexOf('--one');
if (one >= 0) {
  try { tests[args[one + 1]](); } catch (e) { console.log(`     ${e.stack.slice(0, 700)}`); process.exit(1); }
  process.exit(0);
}
const only = args.find((a) => !a.includes('/'));
const waiting = Object.keys(tests).filter((n) => !only || n.includes(only));
let failed = 0;
const next = () => {
  const name = waiting.shift();
  if (!name) return;
  execFile(process.execPath, [fileURLToPath(import.meta.url), ...folder, '--one', name], (error, out) => {
    if (error) failed++;
    console.log(`${error ? 'FAIL' : 'ok  '} ${name}\n${out}`.trimEnd());
    next();
  });
};
for (let i = Math.max(1, Math.min(8, availableParallelism() - 1)); i; i--) next();
process.on('exit', () => { if (failed) { console.log(`${failed} failed`); process.exitCode = 1; } });
