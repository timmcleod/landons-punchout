; Startup, NMI (vertical blank) and IRQ (mid-screen) handlers, and helpers.
;
; The status bar and the crowd hold still at the top of the screen. At line
; "split" the cartridge interrupts, and everything below, the ring and the
; opponent, scrolls sideways on its own. The opponent is background tiles. A
; new pose is copied into whichever screen is hidden, over three frames, and
; then the two screens trade places.

.import _main, zerobss, copydata
.importzp sp
.export __STARTUP__ : absolute = 1
.exportzp _nmi_count, _frame_ready, _ppu_ctrl, _ppu_mask, _split
.exportzp _ring_lo, _ring_other, _ring_screen
.exportzp _up_rows, _up_ptr, _up_bank, _spr_bank, _vlen
.exportzp _spr_x, _spr_y, _spr_tile, _spr_attr, _pose_ptr
.export _begin_sprites, _draw8, _draw16, _draw_pose, _end_sprites
.export _vbuf, _read_pad, _enable_irq

PPUCTRL = $2000
PPUMASK = $2001
PPUSTATUS = $2002
OAMADDR = $2003
PPUSCROLL = $2005
PPUADDR = $2006
PPUDATA = $2007
OAMDMA = $4014
JOY1 = $4016

; MMC3 cartridge registers
BANK_SELECT = $8000
BANK_DATA = $8001
MIRRORING = $A000
IRQ_LATCH = $C000
IRQ_RELOAD = $C001
IRQ_OFF = $E000
IRQ_ON = $E001

POSE_WIDTH = 14
ROWS_PER_FRAME = 6

.segment "HEADER"
    .byte "NES", $1A
    .byte 8, 32         ; 8 x 16 KB PRG, 32 x 8 KB CHR
    .byte $41, $00      ; mapper 4 (MMC3), vertical mirroring

.segment "ZEROPAGE"
_nmi_count:   .res 1
_frame_ready: .res 1    ; set by the game when a frame may be shown
_ppu_ctrl:    .res 1
_ppu_mask:    .res 1
_split:       .res 1    ; screen line where the ring starts, or 0
_ring_lo:     .res 1    ; sideways scroll of the ring...
_ring_other:  .res 1    ; ...and 1 if it starts on the other screen
_ring_screen: .res 1    ; which of the two screens shows the current pose
_up_rows:     .res 1    ; rows of the next pose still to copy
_up_ptr:      .res 2
_up_bank:     .res 1    ; its graphics
_spr_bank:    .res 1    ; graphics for the first 64 sprite tiles
_vlen:        .res 1    ; bytes waiting in vbuf
up_hi:        .res 1
up_lo:        .res 1
irq_scroll:   .res 1
irq_ctrl:     .res 1
pad:          .res 1
_pose_ptr:    .res 2
_spr_x:       .res 1
_spr_y:       .res 1
_spr_tile:    .res 1
_spr_attr:    .res 1
oam_next:     .res 1
oam_full:     .res 1
part:         .res 1

.segment "BSS"
_vbuf:        .res 80   ; address high, address low, length, bytes; and so on

; Only the last 8 KB is guaranteed to be in place at power-on, so start there
; and tell the cartridge to keep all of $C000-$FFFF fixed.
.segment "BOOT"
boot:
    sei
    lda #0
    sta BANK_SELECT
    jmp reset

.segment "STARTUP"
reset:
    cld
    ldx #$40
    stx $4017           ; no APU frame IRQ
    ldx #$FF
    txs
    inx
    stx PPUCTRL
    stx PPUMASK
    stx $4010
    bit PPUSTATUS
:   bit PPUSTATUS
    bpl :-
    txa
:   sta $0000,x         ; clear RAM
    sta $0100,x
    sta $0200,x
    sta $0300,x
    sta $0400,x
    sta $0500,x
    sta $0600,x
    sta $0700,x
    inx
    bne :-
:   bit PPUSTATUS
    bpl :-

    sta IRQ_OFF
    lda #0              ; vertical mirroring: two screens side by side
    sta MIRRORING
    ldx #6              ; bank 0 at $8000
    stx BANK_SELECT
    sta BANK_DATA
    inx                 ; bank 1 at $A000, for good
    stx BANK_SELECT
    lda #1
    sta BANK_DATA

    lda #<$0800
    sta sp
    lda #>$0800
    sta sp+1
    jsr zerobss
    jsr copydata
    lda #$0F            ; enable pulse, triangle, noise
    sta $4015
    jmp _main

nmi:
    pha
    txa
    pha
    tya
    pha
    lda _frame_ready
    bne :+
    jmp @show           ; game is running late: keep showing the last frame
:
    ; The game is waiting in wait_frame, so cartridge banks are safe to touch.
    lda #0
    sta OAMADDR
    lda #$02
    sta OAMDMA
    lda #2
    sta BANK_SELECT
    lda _spr_bank
    sta BANK_DATA
    lda #0              ; advance one tile per write
    sta PPUCTRL
    bit PPUSTATUS
    lda _up_rows
    bne @pose
    jsr flush_vbuf
    jmp @latch
@pose:
    jsr copy_rows
@latch:
    lda _ring_lo
    sta irq_scroll
    lda _ring_screen
    eor _ring_other
    ora _ppu_ctrl
    sta irq_ctrl
    lda #0
    sta _frame_ready
@show:
    bit PPUSTATUS
    lda #$3F            ; leave the address away from the palette
    sta PPUADDR
    lda #0
    sta PPUADDR
    sta PPUADDR
    sta PPUADDR
    sta PPUSCROLL
    sta PPUSCROLL
    lda _ppu_ctrl
    sta PPUCTRL
    lda _ppu_mask
    sta PPUMASK
    sta IRQ_OFF
    lda _split
    beq :+
    sta IRQ_LATCH
    sta IRQ_RELOAD
    sta IRQ_ON
:   inc _nmi_count
    pla
    tay
    pla
    tax
    pla
    rti

irq:
    pha
    sta IRQ_OFF
    lda irq_scroll
    sta PPUSCROLL
    sta PPUSCROLL       ; vertical is only read at the top of the screen
    lda irq_ctrl
    sta PPUCTRL
    pla
    rti

.segment "CODE"

; Up to six rows of the next pose. After the last, its colors, and then it is
; time to show it.
copy_rows:
    cmp #16
    bne :+
    lda _ring_screen    ; first part: start at row 8, column 8, hidden screen
    eor #1
    asl a
    asl a
    ora #$21
    sta up_hi
    lda #$08
    sta up_lo
:   ldx #ROWS_PER_FRAME
    ldy #0
@row:
    lda up_hi
    sta PPUADDR
    lda up_lo
    sta PPUADDR
.repeat POSE_WIDTH
    lda (_up_ptr),y
    sta PPUDATA
    iny
.endrepeat
    lda up_lo
    clc
    adc #32
    sta up_lo
    bcc :+
    inc up_hi
:   dec _up_rows
    beq @colors
    dex
    bne @row
    tya
    clc
    adc _up_ptr
    sta _up_ptr
    bcc :+
    inc _up_ptr+1
:   rts
@colors:
    lda up_hi           ; now just past row 23, so still the same screen
    ora #$03
    sta up_hi
    ldx #$D2            ; rows 8-11, columns 8-11
@strip:
    lda up_hi
    sta PPUADDR
    stx PPUADDR
.repeat 4
    lda (_up_ptr),y
    sta PPUDATA
    iny
.endrepeat
    txa
    clc
    adc #8
    tax
    cpx #$F2
    bne @strip
    lda #1
    sta BANK_SELECT
    lda _up_bank
    sta BANK_DATA
    lda _ring_screen
    eor #1
    sta _ring_screen
    rts

flush_vbuf:
    ldx #0
@next:
    cpx _vlen
    bcs @done
    lda _vbuf,x
    sta PPUADDR
    lda _vbuf+1,x
    sta PPUADDR
    ldy _vbuf+2,x
    inx
    inx
    inx
:   lda _vbuf,x
    sta PPUDATA
    inx
    dey
    bne :-
    beq @next
@done:
    lda #0
    sta _vlen
    rts

_enable_irq:
    cli
    rts

_begin_sprites:
    lda #0
    sta oam_next
    sta oam_full
    rts

_draw8:
    lda oam_full
    bne :+
    ldx oam_next
    lda _spr_y
    sta $0200,x
    lda _spr_tile
    sta $0201,x
    lda _spr_attr
    sta $0202,x
    lda _spr_x
    sta $0203,x
    txa
    clc
    adc #4
    sta oam_next
    bne :+
    inc oam_full
:   rts

; Four tiles in reading order. spr_x, spr_y, and spr_tile keep their values.
_draw16:
    jsr _draw8
    lda _spr_x
    clc
    adc #8
    sta _spr_x
    inc _spr_tile
    jsr _draw8
    lda _spr_y
    clc
    adc #8
    sta _spr_y
    inc _spr_tile
    inc _spr_tile
    jsr _draw8
    lda _spr_x
    sec
    sbc #8
    sta _spr_x
    dec _spr_tile
    jsr _draw8
    lda _spr_y
    sec
    sbc #8
    sta _spr_y
    dec _spr_tile
    dec _spr_tile
    rts

; A list of sprites at pose_ptr: x from the middle, y, tile, palette; $80 ends
; it. spr_x is the middle, spr_y the top, and spr_attr $40 to mirror it all.
_draw_pose:
    ldy #0
@next:
    lda oam_full
    bne @done
    lda (_pose_ptr),y
    cmp #$80
    beq @done
    bit _spr_attr
    bvc :+
    eor #$FF            ; mirrored: -x - 8
    sec
    sbc #7
:   clc
    adc _spr_x
    ldx oam_next
    sta $0203,x
    iny
    lda (_pose_ptr),y
    clc
    adc _spr_y
    cmp #232            ; below the screen: do not waste a sprite on it
    bcc :+
    iny
    iny
    iny
    bne @next
:   sta $0200,x
    iny
    lda (_pose_ptr),y
    sta $0201,x
    iny
    lda (_pose_ptr),y
    eor _spr_attr
    sta $0202,x
    iny
    txa
    clc
    adc #4
    sta oam_next
    bne @next
    inc oam_full
@done:
    rts

_end_sprites:
    lda oam_full
    bne @done
    ldx oam_next
    lda #$FF
:   sta $0200,x
    inx
    inx
    inx
    inx
    bne :-
@done:
    rts

; unsigned char read_pad(void): bit 7 = A ... bit 0 = Right
_read_pad:
    lda #1
    sta JOY1
    sta pad             ; the 1 falls out of the top after eight shifts
    lsr a
    sta JOY1
:   lda JOY1
    and #$03
    cmp #1              ; carry = pressed
    rol pad
    bcc :-
    lda pad
    ldx #0
    rts

.segment "VECTORS"
    .addr nmi, boot, irq

.segment "CHARS"
    .incbin "build/chr.bin"
