#include "gdt_idt.h"
#include "drivers/vga_vbe.h"
#include "drivers/serial.h"
#include "drivers/pit.h"
#include "drivers/ps2.h"
#include "ports.h"
#include <stddef.h>

typedef struct __attribute__((packed)) { uint16_t limit; uint64_t base; } table_ptr_t;
typedef struct __attribute__((packed)) { uint16_t offset_low, selector; uint8_t ist, flags; uint16_t offset_mid; uint32_t offset_high, zero; } idt_entry_t;
typedef struct __attribute__((packed)) {
    uint32_t reserved0; uint64_t rsp0,rsp1,rsp2; uint64_t reserved1;
    uint64_t ist1,ist2,ist3,ist4,ist5,ist6,ist7;
    uint64_t reserved2; uint16_t reserved3,iomap;
} tss_t;

static idt_entry_t idt[256];
static uint64_t gdt[7];
static tss_t tss;
extern void *isr_stub_table[48];

static void set_gate(unsigned n, void *fn, uint8_t flags) {
    uint64_t a = (uint64_t)fn;
    idt[n] = (idt_entry_t){ .offset_low=(uint16_t)a, .selector=0x08, .ist=0, .flags=flags,
        .offset_mid=(uint16_t)(a>>16), .offset_high=(uint32_t)(a>>32), .zero=0 };
}
static void set_tss_descriptor(unsigned slot, uint64_t base, uint32_t limit) {
    gdt[slot] = (limit & 0xffffu) | ((base & 0xffffffu) << 16) |
        (0x89ull << 40) | (((uint64_t)limit & 0xf0000ull) << 32) |
        ((base & 0xff000000ull) << 32);
    gdt[slot+1] = base >> 32;
}
static void pic_remap(void) {
    uint8_t a=inb(0x21), b=inb(0xa1);
    outb(0x20,0x11); outb(0xa0,0x11);
    outb(0x21,0x20); outb(0xa1,0x28);
    outb(0x21,0x04); outb(0xa1,0x02);
    outb(0x21,0x01); outb(0xa1,0x01);
    outb(0x21,a); outb(0xa1,b);
    outb(0x21,0xfc); outb(0xa1,0xff);
}
void gdt_idt_init(void) {
    static uint8_t ring0_stack[16384] __attribute__((aligned(16)));
    gdt[0]=0; gdt[1]=0x00af9a000000ffffull; gdt[2]=0x00af92000000ffffull;
    gdt[3]=0x00affa000000ffffull; gdt[4]=0x00aff2000000ffffull;
    tss.rsp0=(uint64_t)(ring0_stack+sizeof ring0_stack); tss.iomap=sizeof tss;
    set_tss_descriptor(5,(uint64_t)&tss,sizeof tss-1);
    table_ptr_t gp={sizeof(gdt)-1,(uint64_t)gdt};
    __asm__ volatile("lgdt %0"::"m"(gp));
    __asm__ volatile("pushq $0x08; leaq 1f(%%rip), %%rax; pushq %%rax; lretq; 1:"
                     :::"rax","memory");
    __asm__ volatile("mov $0x10, %%ax; mov %%ax, %%ds; mov %%ax, %%es; mov %%ax, %%ss" :::"rax");
    uint16_t tr=0x28; __asm__ volatile("ltr %0"::"r"(tr));
    for (unsigned i=0;i<48;i++) set_gate(i,isr_stub_table[i],0x8e);
    table_ptr_t ip={sizeof(idt)-1,(uint64_t)idt};
    __asm__ volatile("lidt %0"::"m"(ip));
    pic_remap();
}
void interrupt_dispatch(interrupt_frame_t *f) {
    if (f->vector<32) kernel_panic("Excecao de CPU",f);
    if(f->vector==32)pit_irq();
    if(f->vector==33)ps2_keyboard_irq();
    if(f->vector==44)ps2_mouse_irq();
    if (f->vector>=40) outb(0xa0,0x20);
    if (f->vector>=32) outb(0x20,0x20);
}
void kernel_panic(const char *message, const interrupt_frame_t *f) {
    __asm__ volatile("cli");
    vga_panic_screen();
    vga_write("V_SYSTEM_26 KERNEL PANIC\n");
    vga_write(message ? message : "Falha fatal");
    vga_write("\n");
    if (f) {
        vga_write_hex("RAX",f->rax); vga_write_hex("RBX",f->rbx);
        vga_write_hex("RCX",f->rcx); vga_write_hex("RDX",f->rdx);
        vga_write_hex("RIP",f->rip); vga_write_hex("RSP",f->rsp);
        uint64_t cr2; __asm__ volatile("mov %%cr2,%0":"=r"(cr2));
        vga_write_hex("CR2",cr2); vga_write_hex("ERR",f->error);
    }
    serial_write("KERNEL PANIC\n");
    for (;;) __asm__ volatile("hlt");
}
