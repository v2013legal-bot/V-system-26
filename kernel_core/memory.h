#ifndef VSYS_MEMORY_H
#define VSYS_MEMORY_H
#include <stddef.h>
#include <stdint.h>
void memory_init(uint32_t multiboot_info);
void *kmalloc(size_t size);
void kfree(void *ptr);
void *krealloc(void *ptr, size_t size);
uint64_t pmm_total_pages(void);
uint64_t pmm_free_pages(void);
int map_page(uint64_t virtual_address, uint64_t physical_address, uint64_t flags);
int unmap_page(uint64_t virtual_address);
#endif
