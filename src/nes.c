#include "nes.h"
#include "../build/assets.h"

#define BANK_SELECT (*(volatile u8 *)0x8000)
#define BANK_DATA   (*(volatile u8 *)0x8001)

u8 pad, pad_new;
static u8 seed = 77;

void wait_frame(void) {
    u8 n = nmi_count;
    frame_ready = 1;
    while (n == nmi_count) {}
    music_tick();
}

void wait_frames(u8 n) {
    for (; n; --n) wait_frame();
}

/* How long people take to press buttons is what makes the numbers random. */
void read_buttons(void) {
    u8 last = pad;
    pad = read_pad();
    pad_new = pad & ~last;
    if (pad_new) seed += nmi_count;
}

u8 random(void) {
    if (!seed) seed = 77;
    seed = (seed & 0x80) ? (seed << 1) ^ 0x1D : seed << 1;
    return seed;
}

void hide_sprites(void) {
    begin_sprites();
    end_sprites();
}

void screen_off(void) {
    ppu_mask = 0;
    split = 0;
    while (vlen || up_rows) wait_frame();
    wait_frame();
    PPU_CTRL = 0;
}

void screen_on(void) {
    u8 stale;
    ppu_ctrl = CTRL_BASE;
    ppu_mask = SHOW_ALL;
    set_graphics_bank(0, CHR_COMMON);
    stale = PPU_STATUS;  /* clear an old vblank flag before enabling NMI */
    PPU_CTRL = CTRL_BASE;
}

void vram_address(u16 address) {
    u8 reset;
    reset = PPU_STATUS;
    PPU_ADDR = (u8)(address >> 8);
    PPU_ADDR = (u8)address;
}

void vstart(u16 address, u8 len) {
    while (vlen + len > 48) wait_frame();
    vput((u8)(address >> 8));
    vput((u8)address);
    vput(len);
}

void set_graphics_bank(u8 window, u8 bank) {
    BANK_SELECT = window;
    BANK_DATA = bank;
}

u8 level_bank;           /* music.s puts this back after each tick */

void set_level_bank(u8 bank) {
    level_bank = bank;
    BANK_SELECT = 6;
    BANK_DATA = bank;
}
