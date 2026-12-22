BITS 32
section .text
global _start
extern kernel_main

%define MB2_MAGIC 0x36d76289
%define CR4_PAE   (1 << 5)
%define EFER_MSR  0xC0000080
%define EFER_LME  (1 << 8)
%define CR0_PG    (1 << 31)

%macro MAP_PD 2
    mov edi, %1
    mov ecx, 512
    mov eax, %2
    or eax, 0x83
%%map:
    mov [edi], eax
    mov dword [edi + 4], 0
    add eax, 0x200000
    add edi, 8
    loop %%map
%endmacro

_start:
    cli
    mov [boot_magic], eax
    mov [boot_info], ebx
    cmp eax, MB2_MAGIC
    jne boot_halt
    mov esp, boot_stack_top

    ; Verify CPUID and long-mode support.
    pushfd
    pop eax
    mov ecx, eax
    xor eax, 1 << 21
    push eax
    popfd
    pushfd
    pop eax
    push ecx
    popfd
    xor eax, ecx
    jz boot_halt
    mov eax, 0x80000000
    cpuid
    cmp eax, 0x80000001
    jb boot_halt
    mov eax, 0x80000001
    cpuid
    test edx, 1 << 29
    jz boot_halt

    ; Identity map the first 4 GiB with 2 MiB pages.
    mov edi, pml4_table
    xor eax, eax
    mov ecx, (4096 * 6) / 4
    rep stosd
    mov eax, pdpt_table
    or eax, 0x03
    mov [pml4_table], eax
    mov dword [pml4_table + 4], 0
    mov eax, pd_table0
    or eax, 0x03
    mov [pdpt_table], eax
    mov dword [pdpt_table + 4], 0
    mov eax, pd_table1
    or eax, 0x03
    mov [pdpt_table + 8], eax
    mov dword [pdpt_table + 12], 0
    mov eax, pd_table2
    or eax, 0x03
    mov [pdpt_table + 16], eax
    mov dword [pdpt_table + 20], 0
    mov eax, pd_table3
    or eax, 0x03
    mov [pdpt_table + 24], eax
    mov dword [pdpt_table + 28], 0
    MAP_PD pd_table0, 0x00000000
    MAP_PD pd_table1, 0x40000000
    MAP_PD pd_table2, 0x80000000
    MAP_PD pd_table3, 0xC0000000

    lgdt [gdt64.pointer]
    mov eax, pml4_table
    mov cr3, eax
    mov eax, cr4
    or eax, CR4_PAE
    mov cr4, eax
    mov ecx, EFER_MSR
    rdmsr
    or eax, EFER_LME
    wrmsr
    mov eax, cr0
    or eax, CR0_PG
    mov cr0, eax
    jmp 0x08:long_mode_entry

boot_halt:
    cli
.halt:
    hlt
    jmp .halt

BITS 64
long_mode_entry:
    mov ax, 0x10
    mov ds, ax
    mov es, ax
    mov ss, ax
    xor ax, ax
    mov fs, ax
    mov gs, ax
    mov rsp, boot_stack_top
    and rsp, -16
    mov edi, [boot_magic]
    mov esi, [boot_info]
    call kernel_main
    jmp boot_halt

align 16
gdt64:
    dq 0
    dq 0x00AF9A000000FFFF
    dq 0x00AF92000000FFFF
.pointer:
    dw $ - gdt64 - 1
    dq gdt64

section .bss
align 4096
pml4_table: resb 4096
pdpt_table: resb 4096
pd_table0: resb 4096
pd_table1: resb 4096
pd_table2: resb 4096
pd_table3: resb 4096
boot_stack: resb 16384
boot_stack_top:
boot_magic: resd 1
boot_info: resd 1
section .note.GNU-stack noalloc noexec nowrite progbits
