#ifndef VSYS_SCHEDULER_H
#define VSYS_SCHEDULER_H
#include <stdint.h>
#define SCHED_MAX_TASKS 16
typedef struct { uint32_t pid; char name[24]; uint64_t ticks; int active; } process_t;
void scheduler_init(void);
int scheduler_add(const char *name);
void scheduler_tick(void);
uint32_t scheduler_current(void);
const process_t *scheduler_processes(void);
#endif
