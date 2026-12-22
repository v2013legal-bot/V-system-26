#include "vga_vbe.h"
#include "../ports.h"
#include <stddef.h>
#include <stdint.h>
static volatile uint16_t *const text=(volatile uint16_t*)0xb8000;
static unsigned cx,cy;static uint8_t attr=0x0f;
static uint32_t *fb;static uint32_t fw,fh,pitch;
static unsigned fcx=16,fcy=16;static uint32_t fg=0xffe8edf7u,bg=0xff080d18u;
static const uint8_t font[36][7]={
 {14,17,19,21,25,17,14},{4,12,4,4,4,4,14},{14,17,1,2,4,8,31},{30,1,1,14,1,1,30},
 {2,6,10,18,31,2,2},{31,16,16,30,1,1,30},{6,8,16,30,17,17,14},{31,1,2,4,8,8,8},
 {14,17,17,14,17,17,14},{14,17,17,15,1,2,12},
 {14,17,17,31,17,17,17},{30,17,17,30,17,17,30},{14,17,16,16,16,17,14},{30,17,17,17,17,17,30},
 {31,16,16,30,16,16,31},{31,16,16,30,16,16,16},{14,17,16,23,17,17,15},{17,17,17,31,17,17,17},
 {14,4,4,4,4,4,14},{7,2,2,2,2,18,12},{17,18,20,24,20,18,17},{16,16,16,16,16,16,31},
 {17,27,21,21,17,17,17},{17,25,21,19,17,17,17},{14,17,17,17,17,17,14},{30,17,17,30,16,16,16},
 {14,17,17,17,21,18,13},{30,17,17,30,20,18,17},{15,16,16,14,1,1,30},{31,4,4,4,4,4,4},
 {17,17,17,17,17,17,14},{17,17,17,17,17,10,4},{17,17,17,21,21,21,10},{17,17,10,4,10,17,17},
 {17,17,10,4,4,4,4},{31,1,2,4,8,16,31}
};
static uint16_t cell(char c){return (uint16_t)attr<<8|(uint8_t)c;}
static int glyph_index(char c){if(c>='0'&&c<='9')return c-'0';if(c>='a'&&c<='z')c=(char)(c-'a'+'A');if(c>='A'&&c<='Z')return 10+c-'A';return -1;}
static void fb_scroll(void){if(!fb||fh<18)return;for(uint32_t y=0;y+18<fh;y++)for(uint32_t x=0;x<pitch/4;x++)fb[(size_t)y*(pitch/4)+x]=fb[(size_t)(y+18)*(pitch/4)+x];fb_rect(0,(int)fh-18,(int)fw,18,bg);if(fcy>=18)fcy-=18;}
static void fb_putc(char c){
    if(!fb)return;
    if(c=='\n'){fcx=16;fcy+=18;if(fcy+16>=fh)fb_scroll();return;}
    if(c=='\r'){fcx=16;return;}
    if(c=='\b'){if(fcx>=28)fcx-=12;return;}
    if(fcx+12>=fw){fcx=16;fcy+=18;}
    if(fcy+16>=fh)fb_scroll();
    int idx=glyph_index(c);
    for(int y=0;y<14;y++)for(int x=0;x<10;x++){
        int on=0;
        if(idx>=0)on=(font[idx][y/2]>>(4-(x/2)))&1;
        else if(c==':')on=((y==3||y==10)&&(x==4||x==5));
        else if(c=='=')on=((y==5||y==9)&&x>=1&&x<9);
        else if(c=='-')on=(y==7&&x>=1&&x<9);
        else if(c=='.')on=(y>=11&&x>=4&&x<6);
        else if(c=='/')on=(x/2==(6-y/2));
        else if(c=='_')on=(y>=12&&x>=1&&x<9);
        fb_pixel((int)fcx+x,(int)fcy+y,on?fg:bg);
    }
    fcx+=12;
}
void vga_clear(void){for(unsigned i=0;i<80*25;i++)text[i]=cell(' ');cx=cy=0;if(fb){bg=0xff080d18u;fg=0xffe8edf7u;fcx=16;fcy=16;fb_rect(0,0,(int)fw,(int)fh,bg);}}
void vga_init(void){vga_clear();}
void vga_write(const char*s){if(!s)return;while(*s){char c=*s++;fb_putc(c);if(c=='\n'){cx=0;if(++cy>=25){for(unsigned i=0;i<24*80;i++)text[i]=text[i+80];for(unsigned i=24*80;i<25*80;i++)text[i]=cell(' ');cy=24;}}else if(c=='\r')cx=0;else if(c=='\b'){if(cx)cx--;text[cy*80+cx]=cell(' ');}else{text[cy*80+cx]=cell(c);if(++cx>=80){cx=0;if(++cy>=25)cy=24;}}}}
void vga_write_hex(const char*l,uint64_t v){static const char h[]="0123456789ABCDEF";vga_write(l);vga_write("=");for(int i=60;i>=0;i-=4){char b[2]={h[(v>>i)&15],0};vga_write(b);}vga_write("\n");}
void vga_panic_screen(void){attr=0x5f;vga_clear();bg=0xff180b22u;fg=0xfffff2ffu;fcx=24;fcy=20;if(fb)fb_rect(0,0,(int)fw,(int)fh,bg);for(unsigned i=0;i<80*25;i++)text[i]=cell(' ');}
void fb_init(uint32_t mbi){if(!mbi)return;uint32_t total=*(uint32_t*)(uintptr_t)mbi;for(uint32_t off=8;off+8<=total;){uint32_t type=*(uint32_t*)(uintptr_t)(mbi+off),sz=*(uint32_t*)(uintptr_t)(mbi+off+4);if(sz<8||off+sz>total)break;if(type==8&&sz>=32){uint64_t addr=*(uint64_t*)(uintptr_t)(mbi+off+8);pitch=*(uint32_t*)(uintptr_t)(mbi+off+16);fw=*(uint32_t*)(uintptr_t)(mbi+off+20);fh=*(uint32_t*)(uintptr_t)(mbi+off+24);uint8_t depth=*(uint8_t*)(uintptr_t)(mbi+off+28),kind=*(uint8_t*)(uintptr_t)(mbi+off+29);if(depth==32&&kind==1&&addr<0x100000000ull&&pitch>=(uint64_t)fw*4&&fw&&fh){fb=(uint32_t*)(uintptr_t)addr;return;}}off+=(sz+7)&~7u;}}
void fb_pixel(int x,int y,uint32_t c){if(fb&&x>=0&&y>=0&&(uint32_t)x<fw&&(uint32_t)y<fh)fb[(size_t)y*(pitch/4)+(unsigned)x]=c;}
void fb_rect(int x,int y,int w,int h,uint32_t c){if(w<0||h<0)return;for(int j=0;j<h;j++)for(int i=0;i<w;i++)fb_pixel(x+i,y+j,c);}
void fb_line(int x0,int y0,int x1,int y1,uint32_t c){int dx=x1>x0?x1-x0:x0-x1,sx=x0<x1?1:-1,dy=-(y1>y0?y1-y0:y0-y1),sy=y0<y1?1:-1,err=dx+dy;for(;;){fb_pixel(x0,y0,c);if(x0==x1&&y0==y1)break;int e=2*err;if(e>=dy){err+=dy;x0+=sx;}if(e<=dx){err+=dx;y0+=sy;}}}
void fb_blit(int x,int y,int w,int h,const uint32_t*p){if(!p||w<=0||h<=0)return;for(int j=0;j<h;j++)for(int i=0;i<w;i++)fb_pixel(x+i,y+j,p[(size_t)j*w+i]);}
