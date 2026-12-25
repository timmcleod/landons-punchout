/* The status bar: health, hearts, stars, clock, and round. */
#include "game.h"

#define BAR_LEFT    2
#define BAR_RIGHT  18
#define BAR_ROW     2
#define INFO_ROW    3
#define BAR_TILES  12

u8 p_stars, p_hearts, clock_left;
static u8 shown_p, shown_o, shown_stars, shown_hearts, shown_clock;

static const u8 landon_name[] = { 'L', 'A', 'N', 'D', 'O', 'N', TEXT_END };

static u8 bar_tile(u8 health, u8 i) {
    u8 start = i << 3;
    if (health <= start) return TILE_BAR;
    health -= start;
    return TILE_BAR + (health > 8 ? 8 : health);
}

static u8 tens(u8 n) {
    u8 t = 0;
    while (n >= 10) {
        n -= 10;
        ++t;
    }
    return t;
}

void draw_hud(void) {
    const u8 *name = FIGHTER->name;
    u8 i;
    for (i = 0; name[i] != TEXT_END; ++i) {}
    shown_p = p_health;
    shown_o = o_health;
    shown_stars = shown_hearts = shown_clock = 255;
    vram_text(TILE_AT(BAR_LEFT, 1), landon_name);
    vram_text(TILE_AT(BAR_RIGHT + BAR_TILES, 1) - i, name);
    vram_address(TILE_AT(BAR_LEFT, BAR_ROW));
    for (i = 0; i < BAR_TILES; ++i) PPU_DATA = bar_tile(shown_p, i);
    vram_address(TILE_AT(BAR_RIGHT, BAR_ROW));
    for (i = 0; i < BAR_TILES; ++i) PPU_DATA = bar_tile(shown_o, i);
    vram_address(TILE_AT(BAR_LEFT, INFO_ROW));
    PPU_DATA = TILE_HEART;
    vram_address(TILE_AT(BAR_LEFT + 5, INFO_ROW));
    PPU_DATA = TILE_STAR;
    vram_address(TILE_AT(26, INFO_ROW));
    PPU_DATA = 'R';
    PPU_DATA = 'D';
    PPU_DATA = ' ';
    PPU_DATA = '1' + round_number;
}

/* Bars slide one or two pixels a frame, one tile at a time. */
static u8 slide(u8 shown, u8 health, u8 column) {
    u8 i;
    if (shown > health) {
        --shown;
        i = shown >> 3;
        if (shown > health && (shown & 7)) --shown;
    } else {
        i = shown >> 3;
        ++shown;
    }
    vstart(TILE_AT(0, BAR_ROW) + column + i, 1);
    vput(bar_tile(shown, i));
    return shown;
}

void update_hud(void) {
    u8 n, m;
    if (vlen) return;
    if (shown_p != p_health) shown_p = slide(shown_p, p_health, BAR_LEFT);
    if (shown_o != o_health) shown_o = slide(shown_o, o_health, BAR_RIGHT);
    if (shown_hearts != p_hearts) {
        shown_hearts = p_hearts;
        n = tens(p_hearts);
        vstart(TILE_AT(BAR_LEFT + 1, INFO_ROW), 2);
        vput('0' + n);
        vput('0' + p_hearts - n * 10);
    }
    if (shown_stars != p_stars) {
        shown_stars = p_stars;
        vstart(TILE_AT(BAR_LEFT + 6, INFO_ROW), 1);
        vput('0' + p_stars);
    }
    if (shown_clock != clock_left) {
        shown_clock = n = clock_left;
        m = 0;
        while (n >= 60) {
            n -= 60;
            ++m;
        }
        vstart(TILE_AT(14, INFO_ROW), 4);
        vput('0' + m);
        vput(':');
        m = tens(n);
        vput('0' + m);
        vput('0' + n - m * 10);
    }
}
