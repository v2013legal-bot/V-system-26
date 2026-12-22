# V_SYSTEM_26

V_SYSTEM_26 mantém o desktop Canvas/browser original do projeto e adiciona uma implementação host-side em Python/pygame, uma ABI nativa C++20 acessível por `ctypes` e um kernel x86_64 de bootstrap para GRUB Multiboot2.

## Árvore de código

```text
boot/
  boot.asm                 entrada Multiboot2 32-bit → long mode
  isr.asm                  stubs para exceções e IRQs 0–15
  multiboot_header.asm     cabeçalho e solicitação de framebuffer
kernel_core/
  kernel.c                 inicialização, testes e shell de baixo nível
  gdt_idt.c/.h             GDT/TSS, IDT, PIC e panic
  memory.c/.h              PMM bitmap, page tables e heap coalescente
  scheduler.c/.h           tabela Round-Robin de tarefas do bootstrap
  drivers/                 VGA/framebuffer, PS/2, PIT, ATA, PCI e serial
native/
  vsys_core.h/.cpp         ABI C, PE parser, vocoder, pixels e processos
core/
  vfs.py auth.py ipc.py kernel.py
  native_bridge.py exe_runtime.py audio_engine.py logging.py
ui/
  boot_screen.py theme.py wm.py
apps/
  base.py archiver.py editor.py v_shell.py settings.py
  task_manager.py audio_app.py image_viewer.py tts_master.py car_game.py
main.py                    entrada do desktop pygame
build_exe.py               empacotamento PyInstaller
build_native.sh/.bat       compilação da ABI nativa
build_iso.sh               geração da ISO GRUB
linker.ld Makefile requirements.txt
build_linux_iso_guide.md   instalação appliance Linux/Wine
```

## Runtime Python

```sh
python3 -m venv .venv
. .venv/bin/activate
python -m pip install -r requirements.txt
make native
python main.py
```

No primeiro login, use `admin` / `admin` e altere a senha antes de distribuir o ambiente. O volume VFS fica em `$HOME/V_SYSTEM_26` por padrão no Linux; `VSYS_ROOT` ou `python main.py --root /caminho/da/unidade` escolhe outra pasta. No Windows, um volume `V:\` existente é usado automaticamente.

O desktop contém V_Archiver, Text & Code, V_Shell, TTS Master, Task Manager, Settings, Audio Player, Image Viewer e V_Race. O VFS rejeita caminhos que escapem da raiz, envia exclusões para a lixeira com metadados de restauração e aplica a sessão/permissões quando acessado pelo desktop. Execução PE no Windows usa `CreateProcess` via subprocess; no Linux usa Wine num prefixo em `V:/Sistema/wineprefix`.

## Build

- `make native` gera `build/libvsys_core.so` (Linux/macOS) ou `build/vsys_core.dll` no ambiente Windows com Make.
- `make kernel` compila o ELF bare-metal com NASM e GCC nativo x86_64, ou `KCC=x86_64-elf-gcc`.
- `make iso` requer GRUB e xorriso.
- `make run-qemu` inicia QEMU com serial em stdio.
- `python build_exe.py` empacota o runtime e a biblioteca nativa disponível com PyInstaller.

Veja [build_linux_iso_guide.md](build_linux_iso_guide.md) para uma appliance Linux completa.

Atalhos equivalentes ficam nos scripts `./build_native.sh` (Linux/macOS),
`build_native.bat` (Windows com MinGW-w64) e `./build_iso.sh` (kernel bare-metal).
Para iniciar a ISO no QEMU: `qemu-system-x86_64 -cdrom v_system_26.iso -serial stdio -m 512M`.

## Arquivos de build

`requirements.txt` contém as dependências do runtime pygame/monitoramento/áudio:

```text
pygame==2.6.1
psutil==6.1.1
numpy==2.2.1
Pillow==11.1.0
```

O `Makefile` oferece os alvos `native`, `native-windows`, `kernel`, `iso`, `run-qemu` e `clean`.
O código bare-metal compila em freestanding; já o desktop pygame, autenticação, VFS e Wine
rodam sobre Windows ou sobre um Linux instalado na máquina/VM.

## Limites da etapa bare-metal

O ELF GRUB inicializa modo longo, GDT/TSS, IDT, PIC, timer e teclado PS/2, lê o mapa Multiboot2, prepara gerenciamento básico de memória, enumera PCI e expõe ATA PIO LBA28. Seu shell é um shell do kernel enxuto; ele ainda não oferece processos Ring 3, troca de contexto de tarefas, sistema de arquivos de disco, driver USB/GPU moderno, nem execução Win32. O desktop funcional, Wine, autenticação de usuários e execução PE pertencem ao runtime sobre Linux/Windows.
