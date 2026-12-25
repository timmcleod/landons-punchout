/* The order of play. */
#include "game.h"

u8 current;
static const u8 banks[] = { FIGHTER_BANKS };

void main(void) {
    u8 won;

    ppu_ctrl = CTRL_BASE;
    PPU_CTRL = CTRL_BASE;       /* wait_frame needs the vblank interrupt */
    enable_irq();
    /* Sprites: Landon's 64 tiles change with every pose; these stay. */
    for (won = 0; won < 3; ++won) set_graphics_bank(3 + won, CHR_EFFECTS + won);

    for (;;) {
        current = title_screen();
        while (current < FIGHTER_COUNT) {
            set_level_bank(banks[current]);
            before_fight();
            do {
                won = fight();
                after_fight(won);
            } while (!won && try_again());
            if (!won) break;
            ++current;
        }
        if (current == FIGHTER_COUNT) ending();
    }
}
