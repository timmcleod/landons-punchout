/* The fight. The player's half is first, then the opponent's, then the referee's. */
#include "game.h"
#include "../build/songs.h"

/* Nothing here is static that the test wants to look at or change: it finds
   variables by name in the label file. */

/* What is going on */
enum { P_START, P_FIGHT, P_COUNT, P_GETUP, P_KO, P_TIME };
u8 phase, phase_time, result, round_number, by_decision;
u8 clock_tick, frame, paused;
u16 dealt, taken;                /* damage, which decides a fight that goes the distance */

/* The player */
enum { STAND, PUNCH, DODGE, DUCK, BLOCK, STAR_PUNCH, HURT, DOWN, FROZEN };
u8 p_state, p_time, p_health, p_right, p_high, p_pose, p_flip, p_x, p_y;
u8 p_thrown;                     /* in the air, after a jujitsu throw */
u8 dark;                         /* 1 is pitch black, 2 shows only the gi */
u8 p_slow;                       /* frames left of moving at half speed */
u8 p_tired, p_buffer, p_buffer_time, p_tap, p_downs, p_downs_round, p_mash;

/* The opponent */
enum { WAIT, WIND, STRIKE, OPEN, FLINCH, FALLEN };
u8 o_state, o_time, o_health, o_pose, o_low, o_right, o_hits, o_landed;
u8 o_downs, o_downs_round, o_rise;
s8 o_x;                          /* pixels right of the middle */
u8 m_flags, m_wind, m_hurt, m_open, m_star;
static const u8 *script, *script_start;
static u8 pose_shown;

/* Effects and the count */
static u8 spark_time, spark_x, spark_y, spark_tile;
u8 count, count_time;

#define KIND (m_flags & MOVE_KIND)
#define BIG_MOVE (m_flags & 1)   /* an uppercut or a blast */

static void spark(u8 x, u8 y, u8 tile) {
    spark_time = 9;
    spark_x = x;
    spark_y = y;
    spark_tile = tile;
}

static void lose_hearts(u8 n) {
    if (p_tired) return;
    if (p_hearts > n) {
        p_hearts -= n;
    } else {
        p_hearts = 0;
        p_tired = TIRED_REST;
        vstart(0x3F16, 1);       /* the shirt goes pale */
        vput(my.tired);
    }
}

static void catch_breath(void) {
    p_tired = 0;
    p_hearts = (FIGHTER->hearts >> 1) + 2;
    vstart(0x3F16, 1);
    vput(my.colors[6]);
}

/* ---- The opponent is hit ------------------------------------------------- */

static void opponent_falls(void) {
    ++o_downs;
    ++o_downs_round;
    o_state = FALLEN;
    o_time = 0;
    phase = P_COUNT;
    count = 0;
    count_time = COUNT_FRAMES + 20;
    o_rise = 99;
    if (o_downs <= FIGHTER->downs && o_downs_round < TKO_DOWNS) {
        o_rise = 3 + o_downs + (random() & 3);
        if (o_rise > 9) o_rise = 9;
    }
    fall_sound();
    play_music(SONG_DOWN);
}

static void hurt_opponent(u8 damage) {
    dealt += damage;
    if (o_health <= damage) {
        o_health = 0;
        opponent_falls();
    } else {
        o_health -= damage;
    }
}

static void stagger(void) {
    if (p_high) o_pose = p_right ? OPP_R_HIT : OPP_HIT;
    else o_pose = OPP_BODY;
}

/* The player's glove arrives. */
static void land_punch(void) {
    u8 star = p_state == STAR_PUNCH;
    u8 damage = star ? STAR_DAMAGE : p_high ? FACE_DAMAGE : BODY_DAMAGE;
    u8 x = 128 + o_x, y = p_high ? 98 : 134;

    if (o_state == OPEN) {
        /* the good stuff */
    } else if (o_state == WIND && o_time <= m_star) {
        if (p_stars < MAX_STARS && !star) ++p_stars;
        star_sound();
        p_slow = 0;
        o_state = OPEN;
        o_time = m_open;
        o_hits = 0;
        spark(x - 8, y - 24, SPR_STAR);
        stagger();
        hurt_opponent(damage);
        return;
    } else if (o_state == WAIT && (p_high ? o_low : !o_low) && random() >= FIGHTER->guard) {
        /* He left a gap, but he learns fast. */
        if (!star) damage = CHIP_DAMAGE;
        o_state = FLINCH;
        o_time = 14;
        o_low ^= 1;
        stagger();
        hit_sound();
        spark(x - 8, y, SPR_SPARK);
        hurt_opponent(damage);
        return;
    } else if (o_state == STRIKE) {
        return;                  /* too late: he is already swinging */
    } else {
        block_sound();
        lose_hearts(HEARTS_BLOCKED);
        if (!star) p_time = 0x80;    /* see PUNCH in update_player */
        return;
    }
    ++o_hits;
    stagger();
    if (star) {
        big_hit_sound();
        spark(x - 8, y, SPR_BIGSPARK);
        o_hits = FIGHTER->combo;
    } else {
        hit_sound();
        spark(x - 8 + (p_right ? 6 : -6), y, SPR_BIGSPARK);
    }
    if (o_hits >= FIGHTER->combo) o_time = 14;
    else if (o_time < COMBO_KEEP) o_time = COMBO_KEEP;
    hurt_opponent(damage);
}

/* ---- The player ---------------------------------------------------------------- */

/* The player's colors: the real ones, or the same ones in ice. */
static void paint_player(u8 ice) {
    u8 i, color;
    vstart(0x3F11, 11);
    for (i = 1; i < 12; ++i) {
        color = my.colors[i];
        if (ice && color != 0x0F) color = (color & 0x30) | 1;
        if (!ice && i == 6 && p_tired) color = my.tired;
        vput(color);
    }
}

static void start_action(u8 state) {
    if (p_state == FROZEN) paint_player(0);
    p_state = state;
    p_thrown = 0;
    p_time = 0;
    p_buffer = 0;
}

/* Reads the buttons when the player is free to move. */
static void choose_action(void) {
    u8 press = p_buffer | pad_new;

    if (press & (PAD_LEFT | PAD_RIGHT)) {
        p_right = press & PAD_RIGHT;
        start_action(DODGE);
        dodge_sound();
    } else if (pad_new & PAD_DOWN) {
        if (p_tap) {
            start_action(DUCK);
            dodge_sound();
        } else {
            start_action(BLOCK);
        }
        p_tap = DOUBLE_TAP;
    } else if (pad & PAD_DOWN) {
        if (p_state != BLOCK) start_action(BLOCK);
    } else if (press & PAD_START && p_stars) {
        --p_stars;
        p_high = 1;
        p_right = 1;
        start_action(STAR_PUNCH);
        star_sound();
    } else if (press & (PAD_A | PAD_B) && !p_tired) {
        p_right = press & PAD_A;
        p_high = pad & PAD_UP;
        start_action(PUNCH);
        swing_sound();
    } else {
        p_state = STAND;
    }
}

static const u8 dodge_curve[] = { 6, 14, 21, 26, 29, 30, 30, 30, 30, 30, 28, 24, 18, 11, 5, 0 };

/* Up, over, and down, every four frames */
static const u8 throw_curve[] = { 6, 20, 32, 42, 48, 48, 42, 32, 18, 0 };

/* During a count, the player backs away from whoever is on the canvas. */
static u8 step_back;

static void update_player(void) {
    if (p_tap) --p_tap;
    if (p_tired && phase == P_FIGHT && !--p_tired) catch_breath();
    if (pad_new & ~PAD_DOWN) {
        p_buffer = pad_new;
        p_buffer_time = BUFFER;
    } else if (p_buffer_time) {
        --p_buffer_time;
    } else {
        p_buffer = 0;
    }

    if (p_slow) {
        --p_slow;
        if (phase != P_FIGHT) p_slow = 0;
        if ((frame & 1) && p_state != STAND && p_state != BLOCK) return;
    }
    p_x = 128;
    p_y = 121;
    if (phase == P_COUNT && o_state == FALLEN) step_back = step_back < 40 ? step_back + 2 : 40;
    else if (step_back) step_back -= 2;
    p_flip = 0;
    ++p_time;
    switch (p_state) {
    case STAND:
    case BLOCK:
        p_pose = p_state == BLOCK ? POSE_BLOCK : (frame & 16) ? POSE_STAND : POSE_BOB;
        p_y += step_back;
        if (phase == P_FIGHT) choose_action();
        break;
    case PUNCH:
        p_flip = p_right;
        p_pose = p_high ? POSE_HIGH : POSE_LOW;
        p_y = p_time < 3 || p_time > 12 ? 115 : 108;
        if (p_time == PUNCH_LANDS) land_punch();
        if (p_time >= 0x80) {    /* it was blocked, and that stings */
            p_y = 118;
            p_pose = p_time > 0x88 ? POSE_STAND : POSE_LOW;
            if (p_time >= 0x80 + PUNCH_BLOCKED - PUNCH_LANDS) p_state = STAND;
        } else if (p_time >= PUNCH_ENDS) {
            p_state = STAND;
        }
        break;
    case DODGE:
        p_pose = POSE_DODGE;
        p_flip = p_right;
        p_x = p_right ? 128 + dodge_curve[p_time >> 1] : 128 - dodge_curve[p_time >> 1];
        if (p_time >= DODGE_ENDS) p_state = STAND;
        break;
    case DUCK:
        p_pose = POSE_DUCK;
        if (p_time >= DUCK_ENDS) p_state = STAND;
        break;
    case STAR_PUNCH:
        p_pose = p_time < 14 ? POSE_COIL : POSE_STAR;
        if (p_time >= 14) p_y = p_time < 28 ? 100 : 112;
        if (p_time == STAR_LANDS) land_punch();
        if (p_time >= STAR_ENDS) p_state = STAND;
        break;
    case HURT:
        if (p_thrown) {
            if (p_time < THROWN) {
                p_pose = POSE_FALL;
                p_flip = p_time & 8;
                p_x = 108 + p_time;
                p_y = 121 - throw_curve[p_time >> 2];
            } else {
                p_pose = POSE_DOWN;
                p_x = 144;
                p_y = 124;
                if (p_time == THROWN) fall_sound();
            }
            if (p_time >= THROWN_ENDS) start_action(STAND);
            break;
        }
        p_pose = POSE_HURT;
        p_flip = p_right;
        p_x = p_right ? 122 : 134;
        p_y = p_time < 8 ? 127 : 123;
        if (p_time >= HURT_FRAMES) p_state = STAND;
        break;
    case FROZEN:
        p_pose = POSE_HURT;
        if (p_time < 20) p_x = (p_time & 2) ? 126 : 130;
        if (p_time >= MOG_FREEZE) start_action(STAND);
        break;
    case DOWN:
        p_pose = p_time < 26 ? POSE_FALL : POSE_DOWN;
        p_y = 124;
        if (p_time > 200) p_time = 200;
        break;
    }
}

static void player_falls(void) {
    ++p_downs;
    ++p_downs_round;
    p_mash = 0;
    start_action(DOWN);
    phase = P_COUNT;
    count = 0;
    count_time = COUNT_FRAMES + 20;
    fall_sound();
    play_music(SONG_DOWN);
}

/* The opponent's glove arrives. Returns 0 if the player was not there. */
static u8 land_strike(void) {
    u8 safe = p_time >= DODGE_SAFE_FROM && p_time <= DODGE_SAFE_TO;

    if (p_state == DODGE && safe && !(m_flags & MOVE_HOOK)) return 0;
    if (p_state == DUCK && safe && !(m_flags & MOVE_NODUCK)) return 0;
    if (p_state == BLOCK && !(m_flags & MOVE_NOBLOCK)) {
        block_sound();
        lose_hearts(HEARTS_BLOCKED);
        o_landed = 2;
        return 1;
    }
    o_landed = 1;
    p_right = o_right;
    if (IS_MOG) {
        start_action(FROZEN);
        paint_player(1);
    } else {
        start_action(HURT);
        hurt_sound();
        if (IS_JUJITSU) {
            p_thrown = 1;
            o_pose = OPP_EXTRA;
            o_time = GRIP;
        }
        spark(120, 128, SPR_BIGSPARK);
    }
    lose_hearts(HEARTS_HURT);
    if (p_stars) --p_stars;
    taken += m_hurt;
    if (p_health <= m_hurt) {
        p_health = 0;
        player_falls();
    } else {
        p_health -= m_hurt;
    }
    return 1;
}

/* ---- What the opponent does ---------------------------------------------- */

/* Reads his script up to the next thing that takes time. */
static void next_step(void) {
    const struct move *m;
    u8 op;

    for (;;) {
        op = *script++;
        if (op == SCRIPT_END) {
            script = script_start;
        } else if (op == SCRIPT_HIGH) {
            o_low = 0;
        } else if (op == SCRIPT_LOW) {
            o_low = 1;
        } else if (op == SCRIPT_WAIT) {
            o_state = WAIT;
            o_time = *script++ + (random() & 15);
            return;
        } else {
            break;
        }
    }
    m = FIGHTER->moves + op;
    m_flags = m->flags;
    m_wind = m->wind;
    m_hurt = m->hurt;
    m_open = m->open;
    m_star = m->star;
    o_right = m_flags & MOVE_RIGHT;
    if (m_flags & MOVE_EITHER) o_right = random() & 4;
    o_state = WIND;
    o_time = m_wind;
    if (KIND == KIND_TAUNT) {
        m_star = 255;
        o_pose = OPP_TAUNT;
    } else {
        if (IS_JUJITSU) o_pose = OPP_READY;   /* he changes in the dark */
        else if (BIG_MOVE) o_pose = OPP_COIL;
        else if (m_flags & MOVE_HOOK) o_pose = o_right ? OPP_R_LOAD : OPP_LOAD;
        else o_pose = o_right ? OPP_R_WIND : OPP_WIND;
        if (IS_DRUM) p_slow = m_wind + DRUM_SLOW;
        else if (IS_THROW) shout_sound();
        else if (IS_MOG) gleam_sound();
        else if (IS_JUJITSU) fall_sound();
        else warn_sound();
    }
}

static void rest(u8 frames) {
    o_state = WAIT;
    o_time = frames;
}

static const s8 sway[] = { 0, 3, 6, 9, 11, 12, 12, 11, 9, 6, 3, 0, -3, -6, -9, -11, -12, -12, -11, -9, -6, -3, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0 };

static void drift(s8 to) {
    if (o_x < to) ++o_x;
    if (o_x > to) --o_x;
    if (o_x < to) ++o_x;
    if (o_x > to) --o_x;
}

static void update_opponent(void) {
    if (o_time) --o_time;
    switch (o_state) {
    case WAIT:
        o_pose = o_low ? OPP_LOW : (frame & 16) ? OPP_READY : OPP_SWAY;
        drift(sway[(frame >> 2) & 31]);
        if (!o_time) next_step();
        break;
    case WIND:
        /* Leans away from the punch that is coming. */
        if (KIND == KIND_TAUNT) drift(0);
        else drift(BIG_MOVE ? 0 : o_right ? 10 : -10);
        if (IS_JUJITSU) {
            if (o_time == m_wind - 6) o_pose = OPP_COIL;
            if (o_time == m_wind - BLACKOUT) shout_sound();
        }
        if (IS_DRUM && o_time > THROW_FLIGHT && !(o_time & 7)) {
            drum_sound(o_time >> 3);
            o_pose = (o_time & 8) ? OPP_COIL : OPP_EXTRA + 1;
        }
        if (IS_THROW && o_time == THROW_FLIGHT) {
            o_pose = OPP_EXTRA;
            swing_sound();
        }
        if (o_time) break;
        if (KIND == KIND_TAUNT || (m_flags & MOVE_FEINT)) {
            next_step();
            break;
        }
        o_state = STRIKE;
        o_time = STRIKE_FRAMES;
        o_landed = 0;
        if (BIG_MOVE) o_pose = OPP_UPPER;
        else if (m_flags & MOVE_HOOK) o_pose = o_right ? OPP_R_HOOK : OPP_HOOK;
        else o_pose = o_right ? OPP_R_PUNCH : OPP_PUNCH;
        if (IS_THROW) fall_sound();
        else if (IS_BLAST) honk_sound();
        else if (IS_MOG) mog_sound();
        else swing_sound();
        break;
    case STRIKE:
        drift(m_flags & MOVE_HOOK ? (o_right ? -14 : 14) : 0);
        if (IS_BLAST && o_time == STRIKE_FRAMES / 2) squeak_sound();
        if (!o_landed && o_time <= STRIKE_FROM && o_time >= STRIKE_TO) land_strike();
        if (o_time || phase != P_FIGHT) break;
        o_hits = 0;
        if (o_landed == 1) {
            rest(30);
        } else {
            o_state = OPEN;
            o_pose = OPP_DAZED;
            o_time = o_landed ? BLOCKED_OPEN : m_open;
            if (!o_landed && p_tired) catch_breath();
        }
        break;
    case OPEN:
        if (o_pose != OPP_DAZED && spark_time == 1) o_pose = OPP_DAZED;
        drift((frame & 4) ? 2 : -2);
        if (!o_time) rest(20);
        break;
    case FLINCH:
        if (!o_time) rest(24);
        break;
    }
}

/* ---- Pictures ---------------------------------------------------------------- */

static void show_opponent(void) {
    s8 left;

    if (!up_rows && pose_shown != o_pose) {
        pose_shown = o_pose;
        up_ptr = FIGHTER->poses[o_pose];
        up_bank = FIGHTER->chr + (o_pose << 1);
        up_rows = 16;
    }
    /* His picture is drawn 8 pixels left of the middle. */
    left = -8 - o_x;
    /* A blast rattles the ring. */
    if (o_state == STRIKE && IS_BLAST) left += (frame & 2) ? 2 : -2;
    ring_lo = left;
    ring_other = left < 0;
}

/* The lights go out for jujitsu: first everything, then all but his gi, which
   takes over the color of his gloves. They come back once he is out of it. */
static void set_lights(void) {
    const u8 *colors = FIGHTER->colors;
    u8 i, want = 0;

    if (IS_JUJITSU) {
        if (o_state == WIND && phase == P_FIGHT && o_time > m_wind - BLACKOUT) want = 1;
        else if (pose_shown == OPP_COIL || pose_shown == OPP_UPPER || pose_shown == OPP_EXTRA) want = 2;
    }
    if (want == dark) return;
    dark = want;
    vstart(0x3F00, 16);
    if (want) {
        for (i = 0; i < 6; ++i) vput(0x0F);
        vput(want == 1 ? 0x0F : colors[1]);
        vput(want == 1 ? 0x0F : colors[2]);
        vput(0x0F);
        vput(0x0F);
        vput(want == 1 ? 0x0F : colors[4]);
        vput(want == 1 ? 0x0F : 0x30);
        for (i = 0; i < 4; ++i) vput(0x0F);
    } else {
        vput(FIGHTER->canvas);
        vput(0x0F);
        vput(0x16);
        vput(0x30);
        for (i = 0; i < 9; ++i) {
            if (i == 0 || i == 3 || i == 6) vput(0x0F);
            vput(colors[i]);
        }
    }
}

static u8 word_x = 128;

static void word(const u8 *text, u8 length, u8 y) {
    spr_x = word_x - (length << 2);
    spr_y = y;
    spr_attr = 3;
    while (length) {
        if (*text != ' ') {
            spr_tile = *text + 128;
            draw8();
        }
        spr_x += 8;
        ++text;
        --length;
    }
}

static const u8 text_round[] = { 'R', 'O', 'U', 'N', 'D', ' ' };
static const u8 text_fight[] = { 'F', 'I', 'G', 'H', 'T', '!' };
static const u8 text_ko[] = { 'K', '.', 'O', '.', '!' };
static const u8 text_tko[] = { 'T', '.', 'K', '.', 'O', '.' };
static const u8 text_time[] = { 'T', 'I', 'M', 'E', '!' };
static const u8 text_mash[] = { 'M', 'A', 'S', 'H', '!' };
static const u8 text_paused[] = { 'P', 'A', 'U', 'S', 'E', 'D' };
static const u8 text_well[] = { 'W', 'E', 'L', 'L' };
static const u8 text_edrum[] = { 'E', 'D', 'R', 'U', 'M' };
static const u8 text_attack[] = { 'A', 'T', 'T', 'A', 'C', 'K' };
static const u8 text_jujitsu[] = { 'J', 'U', 'J', 'I', 'T', 'S', 'U', '!' };
static const u8 text_mogged[] = { 'M', 'O', 'G', 'G', 'E', 'D' };
static const u8 text_actually[] = { 'A', 'C', 'T', 'U', 'A', 'L', 'L', 'Y' };
static u8 numbered[7];

static void digit(u8 n) {
    spr_tile = SPR_DIGITS + (n << 2);
    draw16();
    spr_x += 16;
}

static void referee(void) {
    pose_ptr = count_time < 14 ? referee_up : referee_down;
    spr_x = 216;
    spr_y = 104;
    spr_attr = 0;
    draw_pose();
    if (!count || phase == P_KO) return;
    spr_attr = 3;
    spr_x = 208;
    spr_y = 82;
    digit(count);
}

static void draw_sprites(void) {
    u8 i;

    begin_sprites();
    if (paused) {
        word(text_paused, 6, 108);
    } else if (phase == P_START) {
        if (phase_time > 45) {
            for (i = 0; i < 6; ++i) numbered[i] = text_round[i];
            numbered[6] = '1' + round_number;
            word(numbered, 7, 108);
        } else {
            word(text_fight, 6, 108);
        }
    } else if (phase == P_TIME) {
        word(text_time, 5, 108);
    } else if (phase == P_KO) {
        if (count == 10) word(text_ko, 5, result == WON ? 84 : 152);
        else word(text_tko, 6, result == WON ? 84 : 152);
    } else if (phase == P_COUNT && p_pose == POSE_DOWN && (frame & 16)) {
        word(text_mash, 5, 152);
    }
    if (phase == P_FIGHT && o_state == WIND && IS_THROW && o_time > THROW_FLIGHT && !paused) {
        word_x = 200;
        if (IS_DRUM) {
            word(text_edrum, 5, 84);
            word(text_attack, 6, 94);
        } else {
            word(text_well, 4, 84);
            word(text_actually, 8, 94);
        }
        word_x = 128;
    }
    if (dark == 2 && o_state == WIND && !paused) {
        word_x = 200;
        word(text_jujitsu, 8, 84);
        word_x = 128;
    }
    if (p_state == FROZEN && phase == P_FIGHT && !paused) {
        word_x = 200;
        word(text_mogged, 6, 94);
        word_x = 128;
    }
    /* The light catches his jaw: now and then, and always before a mog. */
    if (FIGHTER->gleam && phase == P_FIGHT && (o_state == WAIT ? (frame & 127) < 14 && !o_low : o_state == WIND && IS_MOG)) {
        spr_x = 133 + o_x;
        spr_y = 95;
        spr_tile = SPR_GLEAM;
        spr_attr = 3;
        if (o_state == WAIT || (frame & 6)) draw16();
    }
    if (spark_time) {
        --spark_time;
        spr_x = spark_x;
        spr_y = spark_y;
        spr_tile = spark_tile;
        spr_attr = 3;
        draw16();
    }
    if (phase == P_FIGHT && o_state == WIND && o_time <= m_star && KIND != KIND_TAUNT && !(m_flags & MOVE_FEINT)) {
        spr_x = 146 + o_x;
        spr_y = 72;
        spr_tile = SPR_BANG;
        spr_attr = 3;
        draw16();
    }
    if ((p_tired || p_slow) && phase == P_FIGHT && (frame & 16)) {
        spr_x = p_x + 14;
        spr_y = p_y + 14;
        spr_tile = SPR_SWEAT;
        spr_attr = 3;
        draw16();
    }
    spr_bank = my.chr[p_pose];
    spr_x = p_x;
    spr_y = p_y;
    spr_attr = p_flip ? 0x40 : 0;
    draw_me(my.poses[p_pose]);
    if (phase == P_COUNT || (phase == P_KO && result == LOST)) referee();
    end_sprites();
}

/* ---- The referee ---------------------------------------------------------- */

static void set_phase(u8 next, u8 frames) {
    phase = next;
    phase_time = frames;
}

static void finish(u8 won) {
    result = won;
    set_phase(P_KO, 200);
    if (won) {
        play_music(SONG_WIN);
        p_state = STAND;
    } else {
        play_music(SONG_LOSE);
    }
    bell_sound();
}

static void update_count(void) {
    u8 i;

    if (p_state != DOWN) {
        /* He tips over, then lies there until it is time to get up. */
        if (o_time < 30) ++o_time;
        o_pose = o_time < 22 ? OPP_FALL : OPP_DOWN;
        drift(o_time < 22 ? 20 : 8);
        if (o_time == 30 && o_downs_round >= TKO_DOWNS) {
            finish(WON);
            return;
        }
    } else {
        o_pose = OPP_WIN;
        drift(0);
        if (pad_new & (PAD_A | PAD_B)) ++p_mash;
        if (p_time > 40 && p_downs_round >= TKO_DOWNS) {
            finish(LOST);
            return;
        }
    }
    if (--count_time) return;
    count_time = COUNT_FRAMES;
    ++count;
    count_sound();
    if (count == 10) {
        finish(p_state != DOWN);
        return;
    }
    if (p_state == DOWN) {
        i = MASH_FIRST + (p_downs - 1) * MASH_MORE;
        if (p_mash < i) return;
        p_health = RISE_HEALTH;
        for (i = 1; i < p_downs && p_health > RISE_LESS + 24; ++i) p_health -= RISE_LESS;
        p_hearts = FIGHTER->hearts;
        if (p_tired) catch_breath();
        p_state = STAND;
        o_low = 0;
    } else {
        if (count < o_rise) return;
        o_health = FIGHTER->health[o_downs > 4 ? 3 : o_downs - 1];
        o_pose = OPP_DAZED;
        o_state = WAIT;
        script = script_start = FIGHTER->angry;
    }
    set_phase(P_GETUP, 50);
}

/* ---- A round ------------------------------------------------------------------ */

static void start_round(void) {
    p_state = STAND;
    p_time = p_tap = p_buffer = p_tired = 0;
    p_downs_round = o_downs_round = 0;
    p_hearts = FIGHTER->hearts;
    clock_left = ROUND_SECONDS;
    clock_tick = CLOCK_TICK;
    paused = p_slow = spark_time = count = step_back = 0;
    o_x = 0;
    o_low = 0;
    o_pose = OPP_READY;
    script_start = round_number || o_downs ? FIGHTER->angry : FIGHTER->calm;
    script = script_start;
    rest(40);

    screen_off();
    load_palettes(my.colors);
    draw_ring();
    draw_hud();
    ring_screen = 0;
    draw_opponent(OPP_READY, 8);
    set_graphics_bank(1, FIGHTER->chr);
    set_graphics_bank(3, CHR_EFFECTS);
    set_graphics_bank(5, my.heads);
    pose_shown = OPP_READY;
    dark = 0;
    spr_bank = my.chr[POSE_STAND];
    show_opponent();
    screen_on();
    split = 60;
    set_phase(P_START, 110);
}

/* Returns when the round is over; "result" says who won, or 255 for nobody. */
static void play_round(void) {
    start_round();
    result = 255;
    for (;;) {
        read_buttons();
        if ((pad_new & PAD_SELECT) && phase == P_FIGHT) {
            paused ^= 1;
            blip_sound(paused);
        }
        if (!paused) {
            ++frame;
            update_player();
            if (phase == P_FIGHT) {
                play_music(FIGHTER->song);
                update_opponent();
                if (phase == P_FIGHT && !--clock_tick) {
                    clock_tick = CLOCK_TICK;
                    if (!--clock_left) {
                        set_phase(P_TIME, 110);
                        p_state = STAND;
                        bell_sound();
                        play_music(SONG_NONE);
                    }
                }
            } else if (phase == P_COUNT) {
                update_count();
            } else {
                --phase_time;
                if (phase == P_START) {
                    o_pose = (frame & 16) ? OPP_READY : OPP_SWAY;
                    if (phase_time == 45) bell_sound();
                } else if (phase == P_KO) {
                    if (result == WON) {
                        o_pose = OPP_DOWN;
                        if (phase_time < 170) p_pose = POSE_WIN;
                    } else {
                        o_pose = OPP_WIN;
                    }
                } else if (phase == P_TIME) {
                    o_pose = OPP_READY;
                    drift(0);
                } else {
                    drift(0);
                    if (phase_time < 20) o_pose = OPP_READY;
                }
                if (!phase_time) {
                    if (phase == P_KO || phase == P_TIME) break;
                    phase = P_FIGHT;
                    rest(30);
                }
            }
            show_opponent();
            set_lights();
        }
        draw_sprites();
        update_hud();
        wait_frame();
    }
}

u8 fight(void) {
    p_health = o_health = FULL_HEALTH;
    p_downs = o_downs = p_stars = 0;
    dealt = taken = 0;
    by_decision = 0;
    for (round_number = 0; round_number < ROUNDS; ++round_number) {
        play_round();
        if (result != 255) return result;
        if (round_number < ROUNDS - 1) {
            between_rounds();
            p_health = p_health > FULL_HEALTH - REST_PLAYER ? FULL_HEALTH : p_health + REST_PLAYER;
            o_health = o_health > FULL_HEALTH - REST_OPPONENT ? FULL_HEALTH : o_health + REST_OPPONENT;
        }
    }
    /* Nobody was knocked out: whoever landed more wins. */
    by_decision = 1;
    return dealt > taken ? WON : LOST;
}
