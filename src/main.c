/* The order of play, and who is who. */
#include "game.h"

u8 current, me;
struct player my;
u8 my_name[16], my_nick[16];
static const u8 banks[] = { FIGHTER_BANKS };
extern u8 level_bank;

static void copy(u8 *to, const u8 *from, u8 n) {
    for (; n; --n) *to++ = *from++;
}

void choose_player(u8 who) {
    u8 old = level_bank;
    me = who;
    set_level_bank(FIRST_PLAYER_BANK + who);
    copy((u8 *)&my, (const u8 *)PLAYER, sizeof(my));
    copy(my_name, my.name, sizeof(my_name));
    copy(my_nick, my.nick, sizeof(my_nick));
    set_level_bank(old);
}

/* fighters/ in order, without yourself. Landon's file is the last one, so
   Landon is the last fight for everybody else. */
void choose_opponent(u8 which) {
    if (me && which >= me - 1) ++which;
    set_level_bank(banks[which]);
}

void draw_me(const u8 *picture) {
    u8 old = level_bank;
    pose_ptr = picture;
    set_level_bank(FIRST_PLAYER_BANK + me);
    draw_pose();
    set_level_bank(old);
}

void main(void) {
    u8 won;

    ppu_ctrl = CTRL_BASE;
    PPU_CTRL = CTRL_BASE;       /* wait_frame needs the vblank interrupt */
    enable_irq();
    /* Sprites: the first 64 tiles change with every pose, the second 64 are
       effects or half a face, and the last 64 are the player's head. */
    set_graphics_bank(4, CHR_EFFECTS + 1);

    for (;;) {
        current = title_screen();
        while (current < OPPONENTS) {
            choose_opponent(current);
            before_fight();
            do {
                won = fight();
                after_fight(won);
            } while (!won && try_again());
            if (!won) break;
            ++current;
        }
        if (current == OPPONENTS) ending();
    }
}
