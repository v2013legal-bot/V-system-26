#ifndef VSYS_GDT_IDT_H
#define VSYS_GDT_IDT_H
#include <stdint.h>
typedef struct {
    uint64_t r15,r14,r13,r12,r11,r10,r9,r8,rdi,rsi,rbp,rdx,rcx,rbx,rax;
    uint64_t vector,error,rip,cs,rflags,rsp,ss;
} interrupt_frame_t;
void gdt_idt_init(void);
void interrupt_dispatch(interrupt_frame_t *frame);
void kernel_panic(const char *message, const interrupt_frame_t *frame);
#endif
