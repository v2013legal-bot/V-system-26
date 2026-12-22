#!/usr/bin/env sh
set -eu

PROJECT_ROOT=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
cd "$PROJECT_ROOT"

for tool in nasm grub-mkrescue xorriso; do
    if ! command -v "$tool" >/dev/null 2>&1; then
        printf 'Ferramenta necessária não encontrada: %s\n' "$tool" >&2
        exit 127
    fi
done

if ! command -v "${KCC:-gcc}" >/dev/null 2>&1 && ! command -v x86_64-elf-gcc >/dev/null 2>&1; then
    printf 'Instale gcc ou x86_64-elf-gcc para compilar o kernel.\n' >&2
    exit 127
fi

make iso
printf 'ISO criada em: %s/v_system_26.iso\n' "$PROJECT_ROOT"
