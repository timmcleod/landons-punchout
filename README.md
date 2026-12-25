# Landon's Punchout

A boxing game for the Nintendo Entertainment System, written in C, in the
spirit of the 1987 classic. The same ROM runs in the browser, in desktop NES
emulators, and is laid out to run on a real console with a flash cartridge.

Play as Landon, Logan, Matthew, Zac, or Hexumlite. As Landon, you fight the
other four. As anybody else, you fight the other three, and then Landon.

## Play

**[Play it in your browser](https://timmcleod.github.io/landons-punchout/)**

To build it yourself, you need [Node.js](https://nodejs.org) and the cc65 compiler
(`brew install cc65`).

    npm start        # build, then play at http://localhost:8080
    npm test         # build, then a bot plays the ROM and checks it

The ROM is `build/punchout.nes`. The web version is the `dist/` folder; the
playable page is the `gh-pages` branch, which holds a copy of it.

| | Browser | NES |
|---|---|---|
| Left punch, right punch | Z, X (or J, K) | B, A |
| Aim at the face instead of the body | Hold Up or W | Hold Up |
| Dodge | Left, Right (or A, D) | Left, Right |
| Block | Hold Down or S | Hold Down |
| Duck | Tap Down twice | Tap Down twice |
| Star punch | Enter or Space | Start |
| Get up | Mash Z and X | Mash A and B |
| Pause | P or Shift | Select |
| Next page, skip a scene | X, Enter | A, Start |
| Mute | M | |

## How to win

- **Watch the gloves.** A glove pulled up and back is a straight punch: dodge
  it. A glove held low and wide is a hook, which follows you: duck it. A deep
  crouch is an uppercut: get out of the way, because most go through a block.
- **Make them miss.** After a miss, an opponent is stunned. That is when punches
  do real damage. Otherwise, hit where the gloves are not.
- **Earn stars.** Hit an opponent while the "!" is showing, just before the
  punch, or in the middle of a taunt. A star punch does the work of five.
- **Mind your hearts.** Blocked punches and getting hit use them up. With none
  left, your shirt goes pale and there is no punching until a good dodge or
  a short rest.
- Three knockdowns in a round end the fight. After three rounds, whoever landed
  more damage wins.

## Change things

- `fighters/`: each opponent's health, punches, timing, patterns, and jokes, as
  text; `1_logan.txt` explains the format. Five fit on
  the cartridge, and each needs a look from behind in `art/players.mjs`. Spares
  wait in `fighters/bench/`
- `src/tuning.h`: the player's speed and strength, the clock, and the count
- `art/`: the drawings, as shapes that `tools/draw.mjs` turns into pixels.
  `fighters.mjs` is everyone from the front, `players.mjs` is everyone from
  behind, `portrait.mjs` is Landon's face, and `ring.mjs` is everything else
- `songs/`: the music, as text; `title.txt` explains the format
- `scenes/`: the ending and the credits
- `src/fight.c`: the fight; `hud.c` is the status bar, `screens.c` the title,
  talking, and ending, and `main.c` the order of play
- `src/crt0.s`: startup, and the trick that lets a huge opponent move while the
  crowd holds still
- `nes.cfg`: how the cartridge (MMC3) is laid out

## License

[MIT](LICENSE). The web page includes the [jsnes](https://github.com/bfirsh/jsnes)
emulator, which has its own Apache 2.0 license.
