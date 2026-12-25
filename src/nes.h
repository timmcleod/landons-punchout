/* Hardware registers and helpers shared by the fight and the other screens. */
#ifndef NES_H
#define NES_H

typedef unsigned char u8;
typedef signed char s8;
typedef unsigned int u16;

#define PPU_CTRL   (*(volatile u8 *)0x2000)
#define PPU_MASK   (*(volatile u8 *)0x2001)
#define PPU_STATUS (*(volatile u8 *)0x2002)
#define PPU_ADDR   (*(volatile u8 *)0x2006)
#define PPU_DATA   (*(volatile u8 *)0x2007)
#define PULSE1     ((volatile u8 *)0x4000)
#define PULSE2     ((volatile u8 *)0x4004)
#define NOISE      ((volatile u8 *)0x400C)
#define OAM        ((u8 *)0x0200)

#define PAD_A      0x80
#define PAD_B      0x40
#define PAD_SELECT 0x20
#define PAD_START  0x10
#define PAD_UP     0x08
#define PAD_DOWN   0x04
#define PAD_LEFT   0x02
#define PAD_RIGHT  0x01

#define CTRL_BASE  0x88  /* NMI on, sprites from the second pattern table */
#define SHOW_ALL   0x1E

/* Shared with crt0.s, which explains them */
extern u8 nmi_count, frame_ready, ppu_ctrl, ppu_mask, split;
extern u8 ring_lo, ring_other, ring_screen, up_rows, up_bank, spr_bank, vlen;
extern u8 spr_x, spr_y, spr_tile, spr_attr;
extern const u8 *up_ptr;
extern const u8 *pose_ptr;
#pragma zpsym("nmi_count")
#pragma zpsym("frame_ready")
#pragma zpsym("ppu_ctrl")
#pragma zpsym("ppu_mask")
#pragma zpsym("split")
#pragma zpsym("ring_lo")
#pragma zpsym("ring_other")
#pragma zpsym("ring_screen")
#pragma zpsym("up_rows")
#pragma zpsym("up_bank")
#pragma zpsym("spr_bank")
#pragma zpsym("vlen")
#pragma zpsym("spr_x")
#pragma zpsym("spr_y")
#pragma zpsym("spr_tile")
#pragma zpsym("spr_attr")
#pragma zpsym("up_ptr")
#pragma zpsym("pose_ptr")
extern u8 vbuf[80];
u8 __fastcall__ read_pad(void);
void enable_irq(void);

/* Sprites are added to an empty list each frame; earlier ones are in front. */
void begin_sprites(void);
void draw8(void);
void draw16(void);
void draw_pose(void);
void end_sprites(void);

/* nes.c */
extern u8 pad, pad_new;
void wait_frame(void);
void wait_frames(u8 n);
void read_buttons(void);
u8 random(void);
void hide_sprites(void);
void screen_off(void);              /* then PPU memory can be written freely */
void screen_on(void);
void vram_address(u16 address);
/* Queues len bytes for the screen; follow it with that many vput calls. */
void vstart(u16 address, u8 len);
#define vput(value) (vbuf[vlen] = (value), ++vlen)
/* Windows 0 and 1 are 2 KB of background, 2 to 5 are 1 KB of sprites. */
void set_graphics_bank(u8 window, u8 bank);
void set_level_bank(u8 bank);       /* the 8 KB at $8000: a fighter */

#define TILE_AT(col, row) (0x2000 + (row) * 32 + (col))

/* music.s. Song numbers are in build/songs.h. Sound effects take over a
   channel (0 and 1 pulse, 2 triangle, 3 noise) for some frames. */
void __fastcall__ play_music(u8 song);
void music_tick(void);
extern u8 music_song;
extern u8 sfx_lock[4];

/* sound.c */
void swing_sound(void);
void dodge_sound(void);
void hit_sound(void);
void big_hit_sound(void);
void block_sound(void);
void hurt_sound(void);
void star_sound(void);
void bell_sound(void);
void fall_sound(void);
void count_sound(void);
void warn_sound(void);
void blip_sound(u8 low);
void honk_sound(void);
void shout_sound(void);
void gleam_sound(void);
void mog_sound(void);
void drum_sound(u8 beat);
void squeak_sound(void);

#endif
