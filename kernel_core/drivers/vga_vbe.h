#ifndef VSYS_VGA_VBE_H
#define VSYS_VGA_VBE_H
#include <stdint.h>
void vga_init(void);
void vga_clear(void);
void vga_write(const char *s);
void vga_write_hex(const char *label,uint64_t value);
void vga_panic_screen(void);
void fb_init(uint32_t multiboot_info);
void fb_pixel(int x,int y,uint32_t color);
void fb_rect(int x,int y,int w,int h,uint32_t color);
void fb_line(int x0,int y0,int x1,int y1,uint32_t color);
void fb_blit(int x,int y,int w,int h,const uint32_t *pixels);
#endif
