#include "scheduler.h"
static process_t tasks[SCHED_MAX_TASKS];
static uint32_t current, next_pid=1;
void scheduler_init(void){for(unsigned i=0;i<SCHED_MAX_TASKS;i++)tasks[i].active=0;current=0;}
int scheduler_add(const char*n){for(unsigned i=0;i<SCHED_MAX_TASKS;i++)if(!tasks[i].active){process_t*p=&tasks[i];p->pid=next_pid++;p->active=1;p->ticks=0;unsigned j=0;for(;n&&n[j]&&j<sizeof p->name-1;j++)p->name[j]=n[j];p->name[j]=0;return (int)p->pid;}return -1;}
void scheduler_tick(void){for(unsigned k=1;k<=SCHED_MAX_TASKS;k++){unsigned i=(current+k)%SCHED_MAX_TASKS;if(tasks[i].active){current=i;tasks[i].ticks++;return;}}}
uint32_t scheduler_current(void){return tasks[current].pid;}
const process_t *scheduler_processes(void){return tasks;}
