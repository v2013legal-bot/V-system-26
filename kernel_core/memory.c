#include "memory.h"
#include <stdint.h>
#include <stddef.h>

#define PAGE_SIZE 4096ull
#define MAX_PHYS (1ull<<32)
#define PAGE_COUNT (MAX_PHYS/PAGE_SIZE)
#define BITMAP_BYTES (PAGE_COUNT/8)
#define HEAP_BYTES (1024*1024)
#define PTE_PRESENT 1ull
#define PTE_WRITE 2ull
#define PTE_HUGE 0x80ull

static uint8_t page_bitmap[BITMAP_BYTES];
static uint64_t total_pages, free_pages;
static uint8_t heap[HEAP_BYTES] __attribute__((aligned(16)));
typedef struct block { size_t size; int free; struct block *next; } block_t;
static block_t *heap_head;
extern char _kernel_start, _kernel_end;
static uint64_t *table_at(uint64_t p);
static inline uint64_t rdmsr_cr3(void){uint64_t x;__asm__ volatile("mov %%cr3,%0":"=r"(x));return x;}
static int used(uint64_t p){return (page_bitmap[p>>3]>>(p&7))&1;}
static void mark(uint64_t p,int v){if(v)page_bitmap[p>>3]|=(uint8_t)(1u<<(p&7));else page_bitmap[p>>3]&=(uint8_t)~(1u<<(p&7));}
static uint64_t alloc_page(void){for(uint64_t i=256;i<PAGE_COUNT;i++)if(!used(i)){mark(i,1);free_pages--;return i*PAGE_SIZE;}return 0;}
static int split_2m(uint64_t *entry){
    uint64_t old=*entry,p=alloc_page();if(!p)return -1;
    uint64_t *table=table_at(p),base=old&0x000fffffffe00000ull,perms=old&0xfffull;
    perms=(perms&~PTE_HUGE)|PTE_PRESENT;
    for(int i=0;i<512;i++)table[i]=(base+(uint64_t)i*PAGE_SIZE)|perms;
    *entry=p|PTE_PRESENT|PTE_WRITE;return 0;
}

void memory_init(uint32_t mbi) {
    for(size_t i=0;i<sizeof page_bitmap;i++)page_bitmap[i]=0xff;
    total_pages=PAGE_COUNT; free_pages=0;
    if(mbi){
        uint32_t total=*(uint32_t*)(uintptr_t)mbi;
        for(uint32_t off=8;off+8<=total;){
            uint32_t type=*(uint32_t*)(uintptr_t)(mbi+off), size=*(uint32_t*)(uintptr_t)(mbi+off+4);
            if(size<8 || off+size>total)break;
            if(type==6 && size>=16){
                uint32_t entry_size=*(uint32_t*)(uintptr_t)(mbi+off+8);
                if(entry_size>=24)for(uint32_t p=off+16;p+entry_size<=off+size;p+=entry_size){
                    uint64_t base=*(uint64_t*)(uintptr_t)(mbi+p), len=*(uint64_t*)(uintptr_t)(mbi+p+8);
                    uint32_t kind=*(uint32_t*)(uintptr_t)(mbi+p+16);
                    if(kind==1 && base<MAX_PHYS){
                        uint64_t first=(base+PAGE_SIZE-1)/PAGE_SIZE, end=(base+len)/PAGE_SIZE;
                        if(end>PAGE_COUNT)end=PAGE_COUNT;
                        for(uint64_t n=first;n<end;n++){mark(n,0);free_pages++;}
                    }
                }
            }
            off+=(size+7)&~7u;
        }
    }
    for(uint64_t p=0;p<256;p++)if(!used(p)){mark(p,1);free_pages--;}
    uint64_t ks=(uint64_t)&_kernel_start/PAGE_SIZE, ke=((uint64_t)&_kernel_end+PAGE_SIZE-1)/PAGE_SIZE;
    for(uint64_t p=ks;p<ke && p<PAGE_COUNT;p++)if(!used(p)){mark(p,1);free_pages--;}
    heap_head=(block_t*)heap; heap_head->size=HEAP_BYTES-sizeof(block_t);heap_head->free=1;heap_head->next=0;
}
uint64_t pmm_total_pages(void){return total_pages;}
uint64_t pmm_free_pages(void){return free_pages;}

void *kmalloc(size_t n){
    if(!n)return 0;
    n=(n+15)&~(size_t)15;
    for(block_t*b=heap_head;b;b=b->next)if(b->free&&b->size>=n){
        if(b->size>=n+sizeof(block_t)+16){block_t*tail=(block_t*)((uint8_t*)(b+1)+n);tail->size=b->size-n-sizeof(block_t);tail->free=1;tail->next=b->next;b->next=tail;b->size=n;}
        b->free=0;return b+1;
    }return 0;
}
void kfree(void*p){
    if(!p)return;
    if((uint8_t*)p<(uint8_t*)heap+sizeof(block_t)||(uint8_t*)p>=(uint8_t*)heap+HEAP_BYTES)return;
    block_t*b=(block_t*)p-1;b->free=1;
    for(block_t*c=heap_head;c&&c->next;){if(c->free&&c->next->free){c->size+=sizeof(block_t)+c->next->size;c->next=c->next->next;}else c=c->next;}
}
void *krealloc(void*p,size_t n){if(!p)return kmalloc(n);if(!n){kfree(p);return 0;}block_t*b=(block_t*)p-1;if(b->size>=n)return p;void*q=kmalloc(n);if(!q)return 0;uint8_t*d=q,*s=p;for(size_t i=0;i<b->size;i++)d[i]=s[i];kfree(p);return q;}

static uint64_t *table_at(uint64_t p){return (uint64_t*)(uintptr_t)(p&~0xfffull);}
int map_page(uint64_t va,uint64_t pa,uint64_t flags){
    if((va|pa)&0xfffull||pa>=MAX_PHYS)return -1;
    uint64_t *pml4=table_at(rdmsr_cr3()), ix[4]={(va>>39)&511,(va>>30)&511,(va>>21)&511,(va>>12)&511};
    uint64_t*t=pml4;
    for(int level=0;level<3;level++){
        uint64_t entry=t[ix[level]];
        if(!(entry&PTE_PRESENT)){uint64_t p=alloc_page();if(!p)return -2;t[ix[level]]=p|PTE_PRESENT|PTE_WRITE;uint64_t*z=table_at(p);for(int j=0;j<512;j++)z[j]=0;entry=t[ix[level]];}
        else if(level==2&&(entry&PTE_HUGE)){
            if(split_2m(&t[ix[level]]))return -2;
            entry=t[ix[level]];
        }
        t=table_at(entry);
    }
    t[ix[3]]=(pa&~0xfffull)|(flags&0xfffull)|PTE_PRESENT;return 0;
}
int unmap_page(uint64_t va){if(va&0xfffull)return -1;uint64_t*t=table_at(rdmsr_cr3());unsigned ix[4]={(va>>39)&511,(va>>30)&511,(va>>21)&511,(va>>12)&511};for(int l=0;l<3;l++){if(!(t[ix[l]]&PTE_PRESENT))return -1;if(l==2&&(t[ix[l]]&PTE_HUGE)&&split_2m(&t[ix[l]]))return -2;t=table_at(t[ix[l]]);}if(!(t[ix[3]]&PTE_PRESENT))return -1;t[ix[3]]=0;__asm__ volatile("invlpg (%0)"::"r"(va):"memory");return 0;}
