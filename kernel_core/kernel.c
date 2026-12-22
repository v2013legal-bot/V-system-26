#include <stdint.h>
#include <stddef.h>
#include "gdt_idt.h"
#include "memory.h"
#include "scheduler.h"
#include "drivers/vga_vbe.h"
#include "drivers/serial.h"
#include "drivers/pit.h"
#include "drivers/ps2.h"
#include "drivers/pci.h"
#include "drivers/ata_pio.h"
#include "ports.h"

#define MB2_MAGIC 0x36d76289u
static char line[128];
static void kputs(const char*s){vga_write(s);serial_write(s);}
static void put_u64(uint64_t v){char b[24];unsigned n=0;if(!v){kputs("0");return;}while(v&&n<sizeof b){b[n++]='0'+v%10;v/=10;}while(n) {char c[2]={b[--n],0};kputs(c);}}
static int equal(const char*a,const char*b){while(*a&&*b&&*a==*b){a++;b++;}return *a==*b;}
static void read_line(void){unsigned n=0;for(;;){__asm__ volatile("sti");int c=-1;while(c<0){c=ps2_getchar();if(c<0)__asm__ volatile("hlt");}if(c=='\n'){line[n]=0;kputs("\n");return;}if(c=='\b'){if(n){n--;kputs("\b \b");}continue;}if(c>=32&&c<127&&n+1<sizeof line){line[n++]=(char)c;char out[2]={(char)c,0};kputs(out);}}}
static void run_command(const char*c){
    if(equal(c,"help"))kputs("help mem pci clear reboot panic_test uptime\n");
    else if(equal(c,"mem")){kputs("PMM free pages: ");put_u64(pmm_free_pages());kputs(" / ");put_u64(pmm_total_pages());kputs("\n");}
    else if(equal(c,"pci"))pci_scan();
    else if(equal(c,"clear"))vga_clear();
    else if(equal(c,"uptime")){kputs("Uptime: ");put_u64(uptime_ticks());kputs(" ms\n");}
    else if(equal(c,"reboot")){kputs("Reiniciando...\n");__asm__ volatile("cli");for(unsigned i=0;i<100000;i++)if(!(inb(0x64)&2))break;outb(0x64,0xfe);for(;;)__asm__ volatile("hlt");}
    else if(equal(c,"panic_test"))kernel_panic("Panic solicitado pelo shell",0);
    else if(equal(c,"")){}
    else kputs("Comando desconhecido. Digite help.\n");
}

void kernel_main(uint32_t magic,uint32_t mbi){
    serial_init();vga_init();kputs("V_SYSTEM_26 x86_64\nInicializando subsistemas...\n");
    if(magic!=MB2_MAGIC){kernel_panic("Bootloader nao forneceu Multiboot2",0);}
    memory_init(mbi);fb_init(mbi);vga_clear();scheduler_init();scheduler_add("kernel-shell");
    gdt_idt_init();ps2_init();pit_init(1000);
    void*a=kmalloc(96),*b=kmalloc(512);if(!a||!b)kernel_panic("Autoteste do heap falhou",0);kfree(a);kfree(b);
    uint8_t sector[512];int disk=ata_read28(0,sector);
    kputs("PMM: ");put_u64(pmm_free_pages());kputs(" paginas livres\n");
    kputs(disk==0?"ATA PIO: setor 0 legivel\n":"ATA PIO: disco indisponivel (opcional)\n");
    kputs("Kernel pronto. Digite help.\nV26> ");
    __asm__ volatile("sti");
    for(;;){read_line();run_command(line);kputs("V26> ");}
}
