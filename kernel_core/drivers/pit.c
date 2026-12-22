#include "pit.h"
#include "../ports.h"
#include "../scheduler.h"
static volatile uint64_t ticks;
void pit_init(uint32_t hz){if(hz<19)hz=19;if(hz>1193180)hz=1193180;uint16_t divisor=(uint16_t)(1193180/hz);outb(0x43,0x36);outb(0x40,(uint8_t)divisor);outb(0x40,(uint8_t)(divisor>>8));}
void pit_irq(void){ticks++;scheduler_tick();}
uint64_t uptime_ticks(void){return ticks;}
void sleep_ms(uint64_t ms){uint64_t end=ticks+ms;while(ticks<end)__asm__ volatile("hlt");}
