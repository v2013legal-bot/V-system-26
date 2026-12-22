#include "serial.h"
#include "../ports.h"
void serial_init(void){outb(0x3f9,0);outb(0x3fb,0x80);outb(0x3f8,1);outb(0x3f9,0);outb(0x3fb,3);outb(0x3fa,0xc7);outb(0x3fc,0x0b);}
void serial_putc(char c){while(!(inb(0x3fd)&0x20)){}outb(0x3f8,(uint8_t)c);}
void serial_write(const char*s){if(!s)return;while(*s)serial_putc(*s++);}
void serial_write_hex(uint64_t v){static const char h[]="0123456789ABCDEF";serial_write("0x");for(int i=60;i>=0;i-=4)serial_putc(h[(v>>i)&15]);}
