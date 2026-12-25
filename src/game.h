/* Shared by the fight and the screens around it. */
#ifndef GAME_H
#define GAME_H
#include "nes.h"
#include "tuning.h"
#include "../build/assets.h"

/* What tools/build-assets.mjs makes of a fighters/ file. */
struct move {
    u8 flags, wind, hurt, open, star;
};
#define MOVE_KIND    0x03
#define KIND_JAB     0
#define KIND_UPPER   1
#define KIND_TAUNT   2
#define KIND_BLAST   3     /* an uppercut made of noise... */
#define IS_BLAST     ((m_flags & 15) == 3)
#define IS_MOG       ((m_flags & 15) == 11) /* ...or, with MOVE_EITHER, a devastating look */
#define IS_DRUM      ((m_flags & 15) == 15) /* a throw, after a drum solo */
#define IS_THROW     ((m_flags & 7) == 7)  /* ...or, with MOVE_RIGHT, a thrown book */
#define MOVE_RIGHT   0x04
#define MOVE_EITHER  0x08
#define MOVE_NODUCK  0x10
#define MOVE_NOBLOCK 0x20
#define MOVE_FEINT   0x40
#define MOVE_HOOK    0x80  /* dodging sideways does not help */

struct fighter {
    u8 chr, canvas, colors[9];
    u8 downs, guard, health[4], hearts, combo, song, gleam;
    const u8 *name, *from, *record;
    const u8 *const *poses;
    const struct move *moves;
    const u8 *calm, *angry;
    const u8 *intro, *corner[2], *beaten, *won;
};
#define FIGHTER ((const struct fighter *)0x8000)
#define SCRIPT_WAIT 0x10
#define SCRIPT_HIGH 0x20
#define SCRIPT_LOW  0x21
#define SCRIPT_END  0xFF
#define PAGE_END    0xFD
#define NEW_LINE    0xFE
#define TEXT_END    0xFF

/* build/assets.s */
extern const u8 logo_map[], glove_map[], crowd_map[32 / 8 * 4], rope_map[6];
extern const u8 landon_chr[], landon_palette[16];
extern const u8 *const landon_poses[];
extern const u8 face_attrs[][64], face_palette[16];
extern const u8 referee_down[], referee_up[];
extern const u8 scene_ending[], scene_credits[];

/* main.c */
extern u8 current;                  /* which opponent, from 0 */

/* fight.c */
#define LOST 0
#define WON  1
u8 fight(void);
extern u8 round_number, p_health, o_health;
extern u8 by_decision;

/* hud.c */
extern u8 p_stars, p_hearts, clock_left;
void draw_hud(void);                /* whole, with the screen off */
void update_hud(void);              /* one small change per frame */

/* screens.c */
extern u8 in_title, in_card;
void draw_ring(void);
void draw_opponent(u8 pose, u8 column);
void vram_text(u16 address, const u8 *text);
void load_palettes(const u8 *sprites);
u8 title_screen(void);              /* returns the opponent picked */
void before_fight(void);
void between_rounds(void);
void after_fight(u8 won);
u8 try_again(void);
void ending(void);

#endif
