#ifndef VSYS_PCI_H
#define VSYS_PCI_H
#include <stdint.h>
uint32_t pci_read_config(uint8_t bus,uint8_t slot,uint8_t function,uint8_t offset);
void pci_scan(void);
#endif
