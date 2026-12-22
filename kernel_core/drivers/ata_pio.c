#include "ata_pio.h"
#include "../ports.h"
#include <stddef.h>
#define ATA_LBA48_LIMIT (1ull<<48)
static int wait_ready(void){for(unsigned n=0;n<1000000;n++){uint8_t s=inb(0x1f7);if(s&1)return -1;if(!(s&0x80)&&(s&8))return 0;}return -1;}
int ata_read28(uint32_t lba,uint8_t*b){if(!b||lba>=0x10000000)return -1;outb(0x1f6,0xe0|((lba>>24)&15));outb(0x1f2,1);outb(0x1f3,lba);outb(0x1f4,lba>>8);outb(0x1f5,lba>>16);outb(0x1f7,0x20);if(wait_ready())return -2;for(unsigned i=0;i<256;i++){uint16_t v=inw(0x1f0);b[i*2]=(uint8_t)v;b[i*2+1]=(uint8_t)(v>>8);}return 0;}
int ata_write28(uint32_t lba,const uint8_t*b){if(!b||lba>=0x10000000)return -1;outb(0x1f6,0xe0|((lba>>24)&15));outb(0x1f2,1);outb(0x1f3,lba);outb(0x1f4,lba>>8);outb(0x1f5,lba>>16);outb(0x1f7,0x30);if(wait_ready())return -2;for(unsigned i=0;i<256;i++)outw(0x1f0,(uint16_t)b[i*2]|((uint16_t)b[i*2+1]<<8));outb(0x1f7,0xe7);return wait_ready();}
static void select_lba48(uint64_t lba,uint16_t count){outb(0x1f6,0x40);outb(0x1f2,(uint8_t)(count>>8));outb(0x1f3,(uint8_t)(lba>>24));outb(0x1f4,(uint8_t)(lba>>32));outb(0x1f5,(uint8_t)(lba>>40));outb(0x1f2,(uint8_t)count);outb(0x1f3,(uint8_t)lba);outb(0x1f4,(uint8_t)(lba>>8));outb(0x1f5,(uint8_t)(lba>>16));}
int ata_read48(uint64_t lba,uint16_t sectors,uint8_t*b){if(!b||!sectors||lba>=ATA_LBA48_LIMIT||sectors>ATA_LBA48_LIMIT-lba)return -1;select_lba48(lba,sectors);outb(0x1f7,0x24);for(unsigned s=0;s<sectors;s++){if(wait_ready())return -2;for(unsigned i=0;i<256;i++){uint16_t v=inw(0x1f0);size_t o=(size_t)s*512+i*2;b[o]=(uint8_t)v;b[o+1]=(uint8_t)(v>>8);}}return 0;}
int ata_write48(uint64_t lba,uint16_t sectors,const uint8_t*b){if(!b||!sectors||lba>=ATA_LBA48_LIMIT||sectors>ATA_LBA48_LIMIT-lba)return -1;select_lba48(lba,sectors);outb(0x1f7,0x34);for(unsigned s=0;s<sectors;s++){if(wait_ready())return -2;for(unsigned i=0;i<256;i++){size_t o=(size_t)s*512+i*2;outw(0x1f0,(uint16_t)b[o]|((uint16_t)b[o+1]<<8));}}outb(0x1f7,0xea);return wait_ready();}
