#ifndef VSYS_ATA_PIO_H
#define VSYS_ATA_PIO_H
#include <stdint.h>
int ata_read28(uint32_t lba,uint8_t *buffer);
int ata_write28(uint32_t lba,const uint8_t *buffer);
int ata_read48(uint64_t lba,uint16_t sectors,uint8_t *buffer);
int ata_write48(uint64_t lba,uint16_t sectors,const uint8_t *buffer);
#endif
