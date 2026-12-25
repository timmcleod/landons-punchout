/* Every screen that is not the fight: title, talking, and the ending. */
#include "game.h"
#include "../build/songs.h"

#pragma code-name ("MORE")
#pragma rodata-name ("MORE")

u8 in_title, in_card;

#define FACE_X    24
#define FACE_Y    96
#define TEXT_ROW  25
#define NAME_ROW  24
#define TEXT_LEFT 2

static u8 skip;

/* ---- Pieces ---------------------------------------------------------------- */

void vram_text(u16 address, const u8 *text) {
    vram_address(address);
    for (; *text != TEXT_END; ++text) PPU_DATA = *text;
}

/* Black everywhere on the first screen, in the status bar's colors. */
static void clear_screen(void) {
    u16 n;
    vram_address(0x2000);
    for (n = 0; n < 960; ++n) PPU_DATA = ' ';
    for (n = 0; n < 64; ++n) PPU_DATA = 0;
}

/* Constants stay outside functions here: code and constants share a segment, and
   cc65 would put one from inside a function right where the function starts. */
static const u8 bar_colors[4] = { 0, 0x0F, 0x16, 0x30 };

void load_palettes(const u8 *sprites) {
    u8 i;
    vram_address(0x3F00);
    PPU_DATA = FIGHTER->canvas;
    for (i = 1; i < 4; ++i) PPU_DATA = bar_colors[i];
    for (i = 0; i < 9; ++i) {
        if (i == 0 || i == 3 || i == 6) PPU_DATA = 0x0F;
        PPU_DATA = FIGHTER->colors[i];
    }
    PPU_DATA = FIGHTER->canvas;
    for (i = 1; i < 16; ++i) PPU_DATA = sprites[i];
}

/* The ring on both screens, with the status bar and crowd at the top. */
void draw_ring(void) {
    u8 screen, row, i, tile;
    for (screen = 0x20; screen <= 0x24; screen += 4) {
        vram_address((u16)screen << 8);
        for (i = 0; i < 128; ++i) PPU_DATA = ' ';
        for (row = 0; row < 4; ++row)
            for (i = 0; i < 32; ++i) PPU_DATA = crowd_map[(row << 2) + (i & 3)];
        for (row = 0; row < 22; ++row) {
            tile = row < 6 ? rope_map[row] : row == 20 ? rope_map[2] : row > 20 ? ' ' : 0;
            for (i = 0; i < 32; ++i) PPU_DATA = tile;
        }
        /* The crowd is in the colors of the opponent's trunks. */
        for (i = 0; i < 64; ++i) PPU_DATA = i >= 8 && i < 16 ? 0xFF : 0;
    }
}

/* Straight onto the first screen, 16 rows down from row 8. "column" is a
   multiple of 4. */
void draw_opponent(u8 pose, u8 column) {
    const u8 *from = FIGHTER->poses[pose];
    u16 at = TILE_AT(0, 8) + column;
    u8 row, i;
    for (row = 0; row < 16; ++row) {
        vram_address(at);
        for (i = 0; i < 14; ++i) PPU_DATA = *from++;
        at += 32;
    }
    at = 0x23D0 + (column >> 2);
    for (row = 0; row < 4; ++row) {
        vram_address(at);
        for (i = 0; i < 4; ++i) PPU_DATA = *from++;
        at += 8;
    }
    set_graphics_bank(1, FIGHTER->chr + (pose << 1));
}

/* Landon's face is 64 sprites: exactly 8 in a row, and every one there is. */
static void draw_face(u8 mood, u8 left, u8 top) {
    const u8 *attr = face_attrs[mood];
    u8 i = 0;
    spr_bank = CHR_FACES + mood;
    begin_sprites();
    spr_y = top - 1;
    spr_tile = 0;
    spr_x = left;
    do {
        spr_attr = *attr++;
        draw8();
        ++spr_tile;
        spr_x += 8;
        if (!(++i & 7)) {
            spr_x = left;
            spr_y += 8;
        }
    } while (i < 64);
}

static void next_frame(void) {
    wait_frame();
    read_buttons();
    if (pad_new & PAD_START) skip = 1;
}

static void pause(u8 frames) {
    for (; frames && !skip && !(pad & PAD_A); --frames) next_frame();
}

static void fill(u16 address, u8 count) {
    vstart(address, count);
    for (; count; --count) vput(' ');
}

static void wait_for_button(void) {
    u8 blink = 0;
    pad_new = 0;
    while (!skip && !(pad_new & (PAD_A | PAD_B))) {
        if (!(blink & 15)) {
            vstart(TILE_AT(30, 27), 1);
            vput((blink & 16) ? ' ' : TILE_ARROW);
        }
        ++blink;
        next_frame();
    }
    vstart(TILE_AT(30, 27), 1);
    vput(' ');
    next_frame();
}

/* ---- Talking --------------------------------------------------------------- */

static const u8 name_landon[] = { 'L', 'A', 'N', 'D', 'O', 'N', TEXT_END };
static const u8 name_coach[] = { 'C', 'O', 'A', 'C', 'H', TEXT_END };

/* Types out pages of speech. A goes faster, then turns the page; Start skips. */
static void talk(const u8 *text, u8 mood) {
    const u8 *name;
    u8 who, c, col, row, n;

    skip = 0;
    pad = 0xFF;
    while (*text != TEXT_END && !skip) {
        for (row = NAME_ROW; row < TEXT_ROW + 3; ++row) {
            fill(TILE_AT(TEXT_LEFT, 0) + ((u16)row << 5), 28);
            next_frame();
        }
        who = *text++;
        name = who == 1 ? name_landon : who == 2 ? FIGHTER->name : name_coach;
        for (n = 0; name[n] != TEXT_END; ++n) {}
        vstart(TILE_AT(TEXT_LEFT, NAME_ROW), n + 1);
        for (n = 0; name[n] != TEXT_END; ++n) vput(name[n]);
        vput(':');
        col = TEXT_LEFT;
        row = TEXT_ROW;
        while ((c = *text++) != PAGE_END) {
            if (skip) continue;
            if (c == NEW_LINE) {
                col = TEXT_LEFT;
                ++row;
                continue;
            }
            if (c != ' ') {
                vstart(((u16)row << 5) + 0x2000 + col, 1);
                vput(c);
                if (who == 1) draw_face((col & 2) ? MOOD_TALK : mood, FACE_X, FACE_Y);
                if (col & 1) blip_sound(who == 2);
                next_frame();
                pause(c == '.' || c == '?' || c == '!' ? 12 : c == ',' ? 6 : 1);
            }
            ++col;
        }
        draw_face(mood, FACE_X, FACE_Y);
        if (!skip) wait_for_button();
    }
}

static void begin_card(u8 pose, u8 mood) {
    screen_off();
    clear_screen();
    load_palettes(face_palette);
    draw_opponent(pose, 16);
    draw_face(mood, FACE_X, FACE_Y);
}

static void run_card(const u8 *text, u8 mood) {
    screen_on();
    in_card = 1;
    talk(text, mood);
    in_card = 0;
}

static const u8 text_fight[] = { 'F', 'I', 'G', 'H', 'T', ' ', TEXT_END };
static const u8 text_vs[] = { 'V', 'S', '.', TEXT_END };
static const u8 text_end[] = { 'E', 'n', 'd', ' ', 'o', 'f', ' ', 'r', 'o', 'u', 'n', 'd', ' ', TEXT_END };
static const u8 text_wins[] = { 'L', 'A', 'N', 'D', 'O', 'N', ' ', 'W', 'I', 'N', 'S', '!', TEXT_END };
static const u8 text_loses[] = { 'L', 'A', 'N', 'D', 'O', 'N', ' ', 'L', 'O', 'S', 'E', 'S', TEXT_END };
static const u8 text_decision[] = { 'b', 'y', ' ', 'd', 'e', 'c', 'i', 's', 'i', 'o', 'n', TEXT_END };
static const u8 text_record[] = { 'R', 'e', 'c', 'o', 'r', 'd', ' ', TEXT_END };

void before_fight(void) {
    play_music(SONG_CORNER);
    begin_card(OPP_READY, MOOD_SMILE);
    vram_text(TILE_AT(2, 1), text_fight);
    PPU_DATA = '1' + current;
    vram_text(TILE_AT(2, 3), text_vs);
    PPU_DATA = ' ';
    vram_text(TILE_AT(6, 3), FIGHTER->name);
    vram_text(TILE_AT(2, 5), FIGHTER->from);
    vram_text(TILE_AT(2, 7), text_record);
    vram_text(TILE_AT(9, 7), FIGHTER->record);
    run_card(FIGHTER->intro, MOOD_SMILE);
}

void between_rounds(void) {
    u8 mood = p_health < 40 ? MOOD_TIRED : MOOD_SMILE;
    play_music(SONG_CORNER);
    begin_card(o_health < 40 ? OPP_DAZED : OPP_LOW, mood);
    vram_text(TILE_AT(2, 3), text_end);
    PPU_DATA = '1' + round_number;
    run_card(FIGHTER->corner[round_number], mood);
}

void after_fight(u8 won) {
    u8 mood = won ? MOOD_CHEER : MOOD_TIRED;
    play_music(won ? SONG_WIN : SONG_LOSE);
    begin_card(won ? OPP_DAZED : OPP_WIN, mood);
    vram_text(TILE_AT(2, 3), won ? text_wins : text_loses);
    if (by_decision) vram_text(TILE_AT(2, 5), text_decision);
    run_card(won ? FIGHTER->beaten : FIGHTER->won, mood);
}

/* ---- Title and menus -------------------------------------------------------- */

static const u8 bank_list[] = { FIGHTER_BANKS };

static void begin_black(u8 mood, u8 top) {
    screen_off();
    clear_screen();
    load_palettes(face_palette);
    vram_address(0x3F00);
    PPU_DATA = 0x0F;
    draw_face(mood, 96, top);
}

static const u8 text_start[] = { 'P', 'R', 'E', 'S', 'S', ' ', 'S', 'T', 'A', 'R', 'T', TEXT_END };

static const u8 text_landons[] = { 'L', 'A', 'N', 'D', 'O', 'N', '\'', 'S', TEXT_END };
/* Upper letters, lower letters, and the light blue line above. */
static const u8 title_colors[12] = { 0x0F, 0x11, 0x37, 0x27, 0x0F, 0x11, 0x27, 0x16, 0x0F, 0x0F, 0x0F, 0x21 };
static const u8 title_attrs[4] = { 0xF0, 0x55, 0xA5, 0xAA };

#define PANEL_ROW  4
#define PANEL_ROWS 12
#define LOGO_ROW   7
#define CHOICE_ROW 18

static void show_choice(u8 choice) {
    const u8 *name;
    u8 n;
    set_level_bank(bank_list[choice]);
    name = FIGHTER->name;
    fill(TILE_AT(4, CHOICE_ROW), 24);
    for (n = 0; name[n] != TEXT_END; ++n) {}
    vstart(TILE_AT(0, CHOICE_ROW) + ((26 - n) >> 1), n + 6);
    vput('<');
    vput(' ');
    vput('1' + choice);
    vput(' ');
    for (n = 0; name[n] != TEXT_END; ++n) vput(name[n]);
    vput(' ');
    vput('>');
}

u8 title_screen(void) {
    const u8 *map = logo_map;
    u8 row, i, choice = 0;

    in_title = 1;
    set_level_bank(bank_list[0]);
    play_music(SONG_TITLE);
    begin_black(MOOD_SMILE, 96);
    begin_sprites();             /* no face on this one */
    end_sprites();
    vram_address(0x3F04);
    for (i = 0; i < 12; ++i) PPU_DATA = title_colors[i];
    for (row = PANEL_ROW; row < PANEL_ROW + PANEL_ROWS; ++row) {
        vram_address(TILE_AT(1, 0) + ((u16)row << 5));
        for (i = 0; i < 30; ++i) PPU_DATA = TILE_GRID;
    }
    for (row = LOGO_ROW; row < LOGO_ROW + LOGO_HEIGHT; ++row) {
        vram_address(TILE_AT(2, 0) + ((u16)row << 5));
        for (i = 0; i < LOGO_WIDTH; ++i) PPU_DATA = *map++;
    }
    map = glove_map;
    for (row = 0; row < 4; ++row) {
        vram_address((row & 2 ? TILE_AT(28, CHOICE_ROW) : TILE_AT(1, CHOICE_ROW)) + (row & 1 ? 32 : 0));
        for (i = 0; i < 3; ++i) PPU_DATA = *map++;
    }
    vram_address(0x23C0);
    for (i = 0; i < 32; ++i) PPU_DATA = title_attrs[i >> 3];
    vram_text(TILE_AT(12, 3), text_landons);
    vram_text(TILE_AT(10, 21), text_start);
    set_graphics_bank(1, CHR_LOGO);
    screen_on();
    show_choice(0);
    skip = 0;
    pad = 0xFF;
    while (!skip && !(pad_new & PAD_A)) {
        next_frame();
        i = choice;
        if ((pad_new & PAD_RIGHT) && choice + 1 < FIGHTER_COUNT) ++choice;
        if ((pad_new & PAD_LEFT) && choice) --choice;
        if (i != choice) {
            blip_sound(0);
            show_choice(choice);
        }
    }
    in_title = 0;
    return choice;
}

static const u8 text_again[] = { 'R', 'E', 'M', 'A', 'T', 'C', 'H', '?', TEXT_END };
static const u8 text_yes[] = { 'Y', 'E', 'S', TEXT_END };
static const u8 text_no[] = { 'N', 'O', TEXT_END };

u8 try_again(void) {
    u8 no = 0, old = 1;
    begin_black(MOOD_TIRED, 56);
    vram_text(TILE_AT(12, 18), text_again);
    vram_text(TILE_AT(14, 21), text_yes);
    vram_text(TILE_AT(14, 23), text_no);
    screen_on();
    skip = 0;
    pad = 0xFF;
    while (!skip && !(pad_new & (PAD_A | PAD_B))) {
        if (old != no) {
            vstart(TILE_AT(12, 21), 1);
            vput(no ? ' ' : '>');
            vstart(TILE_AT(12, 23), 1);
            vput(no ? '>' : ' ');
            blip_sound(0);
            old = no;
        }
        next_frame();
        if (pad_new & PAD_DOWN) no = 1;
        if (pad_new & PAD_UP) no = 0;
    }
    return !no;
}

/* ---- Ending -------------------------------------------------------------------- */

/* Centered pages from scenes/. */
static void pages(const u8 *text) {
    u8 row, n;
    while (*text != TEXT_END) {
        for (row = 14; row < 28; ++row) {
            fill(TILE_AT(2, 0) + ((u16)row << 5), 29);
            next_frame();
        }
        row = 15;
        for (; *text != PAGE_END; row += 2) {
            n = *text++;
            vstart(((u16)row << 5) + 0x2000 + ((32 - n) >> 1), n);
            for (; n; --n) vput(*text++);
            next_frame();
            pause(20);
        }
        ++text;
        skip = 0;
        wait_for_button();
        skip = 0;
    }
}

void ending(void) {
    play_music(SONG_TITLE);
    begin_black(MOOD_CHEER, 40);
    screen_on();
    in_card = 1;
    pages(scene_ending);
    pages(scene_credits);
    in_card = 0;
}
