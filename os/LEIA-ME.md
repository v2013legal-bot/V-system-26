# V_system_26 como sistema operacional

## Gerar a ISO (Ubuntu/Debian ou WSL2, internet e ~10 GB livres)
    sudo ./os/build_iso.sh
Sai o arquivo V_system_26.iso (~1,8 GB). Fuso: America/Sao_Paulo (mude com `sudo TZ_OS=America/Bahia ./os/build_iso.sh`).

## Usar
- Máquina virtual (VirtualBox etc.): 64 bits, 4 GB de RAM, boot pela ISO. Ligue a virtualização.
- PC de verdade: grave a ISO num pendrive (Rufus ou balenaEtcher). Secure Boot desligado.

## Rodar um .exe
Archiver > IMPORTAR ARQUIVO (ou BAIXAR DA WEB) > selecione o .exe > ABRIR.
A primeira vez demora, porque o Wine se configura.

## Limites
- É um Linux (Ubuntu 24.04) com a sua interface; o kernel em kernel_core/ não é usado.
- O Wine não roda todos os programas (drivers, anti-cheat e alguns jogos falham).
- Sistema "live": arquivos e programas se perdem ao desligar.
- Importe só o .exe: programas que precisam de DLLs ou pastas ao lado não funcionam (use o instalador).
- Excluir no Archiver remove o atalho; o arquivo some ao desligar.
