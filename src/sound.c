#include "nes.h"

static void pulse1(u8 frames, u8 a, u8 b, u8 c, u8 d) {
    sfx_lock[0] = frames;
    PULSE1[0] = a;
    PULSE1[1] = b;
    PULSE1[2] = c;
    PULSE1[3] = d;
}

static void pulse2(u8 frames, u8 a, u8 b, u8 c, u8 d) {
    sfx_lock[1] = frames;
    PULSE2[0] = a;
    PULSE2[1] = b;
    PULSE2[2] = c;
    PULSE2[3] = d;
}

static void noise(u8 frames, u8 a, u8 pitch, u8 d) {
    sfx_lock[3] = frames;
    NOISE[0] = a;
    NOISE[2] = pitch;
    NOISE[3] = d;
}

void swing_sound(void)   { noise(7, 0x01, 0x04, 0x08); }
void dodge_sound(void)   { pulse2(9, 0x41, 0x9B, 0x90, 0x09); }
void hit_sound(void)     { noise(10, 0x02, 0x09, 0x08); pulse2(8, 0x81, 0x82, 0x60, 0x09); }
void big_hit_sound(void) { noise(34, 0x07, 0x0C, 0x08); pulse2(26, 0x85, 0x83, 0x00, 0x0A); }
void block_sound(void)   { noise(6, 0x00, 0x0B, 0x08); pulse2(6, 0x01, 0x00, 0xF0, 0x09); }
void hurt_sound(void)    { noise(16, 0x03, 0x0D, 0x08); pulse1(20, 0x84, 0x83, 0x80, 0x0A); }
void star_sound(void)    { pulse1(30, 0x87, 0xAB, 0xA0, 0x08); }
void bell_sound(void)    { pulse1(60, 0x0D, 0x00, 0x54, 0x08); pulse2(60, 0x4D, 0x00, 0x86, 0x08); }
void fall_sound(void)    { noise(50, 0x0B, 0x0E, 0x08); }
void count_sound(void)   { pulse1(12, 0x43, 0x00, 0xFD, 0x08); }
void warn_sound(void)    { pulse1(8, 0x42, 0x00, 0x7E, 0x08); }
void blip_sound(u8 low)  { pulse2(5, 0x42, 0x00, low ? 0xA0 : 0x40, low ? 0x0A : 0x09); }

/* An oboe, played badly: two notes that hate each other, sagging, and then the
   reed cracks and squeals. Thin pulses at full volume, no fading. */
void honk_sound(void)    { pulse1(22, 0x1F, 0xB6, 0xFD, 0x20); pulse2(22, 0x1F, 0xB7, 0xEB, 0x20); }
void squeak_sound(void)  { pulse2(34, 0x1D, 0x9D, 0x62, 0x30); }
void shout_sound(void)   { pulse1(24, 0x86, 0xBB, 0x50, 0x09); }
void gleam_sound(void)   { pulse1(40, 0x87, 0x00, 0x2A, 0x08); pulse2(40, 0x89, 0x00, 0x1C, 0x08); }
void mog_sound(void)     { noise(44, 0x0A, 0x0F, 0x08); pulse2(44, 0x8C, 0xC5, 0x00, 0x0B); }

/* Kick, tom, snare, tom. */
void drum_sound(u8 beat) {
    if ((beat & 3) == 2) noise(9, 0x02, 0x05, 0x08);
    else noise(7, 0x01, 0x0D, 0x08);
    if (beat & 1) pulse2(9, 0x82, 0x83, beat & 2 ? 0x40 : 0xC0, 0x0A);
}
