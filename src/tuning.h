/* How the game feels. Times are in frames, 60 a second. Each opponent's own
   numbers are in fighters/. */
#ifndef TUNING_H
#define TUNING_H

#define FULL_HEALTH    96  /* also the width of the health bars, in pixels */
#define ROUNDS          3
#define ROUND_SECONDS 180
#define CLOCK_TICK     20  /* frames per second on the ring's clock; it runs fast */

/* The player */
#define PUNCH_LANDS     5  /* frames from the button to the hit */
#define PUNCH_ENDS     15
#define PUNCH_BLOCKED  24  /* recovering takes longer after hitting a glove */
#define DODGE_SAFE_FROM 2
#define DODGE_SAFE_TO  24
#define DODGE_ENDS     30
#define DUCK_ENDS      32  /* safe the same way, until DODGE_SAFE_TO */
#define DOUBLE_TAP     16  /* Down twice this fast is a duck */
#define BUFFER         10  /* a button pressed this early still counts */
#define HURT_FRAMES    26

#define MOG_FREEZE    110  /* how long being mogged lasts */

#define FACE_DAMAGE     4
#define BODY_DAMAGE     3
#define CHIP_DAMAGE     2  /* when he is not stunned */
#define STAR_LANDS     18
#define STAR_ENDS      40
#define STAR_DAMAGE    20
#define MAX_STARS       3

#define HEARTS_BLOCKED  1  /* hearts lost when a punch is blocked */
#define HEARTS_HURT     3
#define TIRED_REST    210  /* hearts come back after this long, or a good dodge */

/* Getting up: this many button presses, and more each time */
#define MASH_FIRST      8
#define MASH_MORE       6
#define RISE_HEALTH    72  /* health after the first knockdown... */
#define RISE_LESS      16  /* ...and this much less each time after */
#define TKO_DOWNS       3  /* knockdowns in one round that end the fight */
#define COUNT_FRAMES   46  /* the referee counts this slowly */

/* Opponents */
#define STRIKE_FRAMES  16  /* how long a punch hangs there */
#define STRIKE_FROM    12  /* it can hit while this many are left... */
#define STRIKE_TO       6  /* ...until this many */
#define THROW_FLIGHT   14  /* a thrown book is in the air this long first */
#define BLACKOUT       18  /* jujitsu: nothing but the dark, for this long */
#define GRIP           40  /* he holds the end of the throw this long */
#define THROWN         36  /* you are in the air this long... */
#define THROWN_ENDS    54  /* ...and back on your feet by now */
#define DRUM_SLOW      24  /* you stay slow this long after the drumming */
#define BLOCKED_OPEN   30  /* he is open this long after you block */
#define COMBO_KEEP     24  /* each hit keeps him stunned at least this long */
#define REST_PLAYER    24  /* health back between rounds */
#define REST_OPPONENT  12

#endif
