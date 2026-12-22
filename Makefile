NASM ?= nasm
KCC ?= $(shell command -v x86_64-elf-gcc >/dev/null 2>&1 && echo x86_64-elf-gcc || echo gcc)
CXX ?= c++
GRUB_MKRESCUE ?= grub-mkrescue
BUILD := build
ifeq ($(OS),Windows_NT)
NATIVE_OUT := $(BUILD)/vsys_core.dll
NATIVE_FLAGS := -std=c++20 -O3 -Wall -Wextra -shared
NATIVE_LIBS := -lpsapi
else
NATIVE_OUT := $(BUILD)/libvsys_core.so
NATIVE_FLAGS := -std=c++20 -O3 -Wall -Wextra -fPIC -shared
NATIVE_LIBS :=
endif
KERNEL_C := $(wildcard kernel_core/*.c kernel_core/drivers/*.c)
KERNEL_OBJ := $(patsubst %.c,$(BUILD)/%.o,$(KERNEL_C)) $(BUILD)/boot/boot.o $(BUILD)/boot/isr.o $(BUILD)/boot/multiboot_header.o
KERNEL_FLAGS := -std=gnu11 -ffreestanding -fno-stack-protector -fno-pic -mno-red-zone -mcmodel=kernel -Wall -Wextra -O2 -Ikernel_core

.PHONY: all kernel iso native native-windows run-qemu clean
all: kernel native

$(BUILD)/boot/%.o: boot/%.asm
	mkdir -p $(dir $@)
	$(NASM) -f elf64 $< -o $@

$(BUILD)/kernel_core/%.o: kernel_core/%.c
	mkdir -p $(dir $@)
	$(KCC) $(KERNEL_FLAGS) -c $< -o $@

$(BUILD)/kernel_core/drivers/%.o: kernel_core/drivers/%.c
	mkdir -p $(dir $@)
	$(KCC) $(KERNEL_FLAGS) -c $< -o $@

kernel: $(KERNEL_OBJ)
	$(KCC) -T linker.ld -nostdlib -ffreestanding -no-pie -Wl,--build-id=none -o $(BUILD)/v_system_26.elf $^ -lgcc

iso: kernel
	mkdir -p $(BUILD)/iso/boot/grub
	cp $(BUILD)/v_system_26.elf $(BUILD)/iso/boot/v_system_26.elf
	printf 'set timeout=0\nset default=0\nmenuentry "V_SYSTEM_26" {\n  multiboot2 /boot/v_system_26.elf\n  boot\n}\n' > $(BUILD)/iso/boot/grub/grub.cfg
	$(GRUB_MKRESCUE) -o v_system_26.iso $(BUILD)/iso

native:
	mkdir -p $(BUILD)
	$(CXX) $(NATIVE_FLAGS) native/vsys_core.cpp -o $(NATIVE_OUT) $(NATIVE_LIBS)

native-windows:
	mkdir -p $(BUILD)
	x86_64-w64-mingw32-g++ -std=c++20 -O3 -Wall -Wextra -shared native/vsys_core.cpp -o $(BUILD)/vsys_core.dll -lpsapi

run-qemu: iso
	qemu-system-x86_64 -cdrom v_system_26.iso -serial stdio -m 512M

clean:
	rm -rf $(BUILD) v_system_26.iso
