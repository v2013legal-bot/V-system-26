#ifndef VSYS_PIT_H
#define VSYS_PIT_H
#include <stdint.h>
void pit_init(uint32_t hz);
void pit_irq(void);
uint64_t uptime_ticks(void);
void sleep_ms(uint64_t ms);
#endif
