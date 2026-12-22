#ifndef VSYS_PS2_H
#define VSYS_PS2_H
#include <stdint.h>
typedef struct { int x,y,scroll; uint8_t buttons; } ps2_mouse_event_t;
void ps2_init(void);
void ps2_keyboard_irq(void);
void ps2_mouse_irq(void);
int ps2_getchar(void);
int ps2_get_mouse(ps2_mouse_event_t *event);
#endif
