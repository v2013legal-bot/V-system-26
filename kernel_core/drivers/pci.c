#include "pci.h"
#include "../ports.h"
#include "serial.h"
uint32_t pci_read_config(uint8_t b,uint8_t s,uint8_t f,uint8_t o){uint32_t a=0x80000000u|((uint32_t)b<<16)|((uint32_t)s<<11)|((uint32_t)f<<8)|(o&0xfcu);outl(0xcf8,a);return inl(0xcfc);}
void pci_scan(void){serial_write("PCI devices:\n");for(unsigned b=0;b<256;b++)for(unsigned s=0;s<32;s++)for(unsigned f=0;f<8;f++){uint32_t id=pci_read_config(b,s,f,0);if((id&0xffff)!=0xffff){serial_write("  B/S/F ");serial_write_hex(((uint64_t)b<<16)|((uint64_t)s<<8)|f);serial_write(" VID:DID ");serial_write_hex(id);serial_write("\n");if(f==0&&!(pci_read_config(b,s,f,0x0c)&0x00800000))break;}}}
