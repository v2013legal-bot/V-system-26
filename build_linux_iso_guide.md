# Imagem Linux bootável com V_SYSTEM_26

O kernel em `kernel_core/` é a etapa bare-metal de inicialização e shell. O desktop pygame, Wine, VFS e execução PE usam o kernel Linux do host; esta imagem instala o runtime completo sobre Debian ou Arch. A ISO GRUB mínima do kernel é gerada separadamente por `make iso`.

## Debian Minimal

Instale Debian stable com acesso root/sudo e habilite os repositórios `contrib`, `non-free` e `non-free-firmware` quando necessários para o hardware. Em seguida:

```sh
sudo apt update
sudo apt install --no-install-recommends \
  python3 python3-venv python3-pip python3-tk \
  xorg xinit openbox \
  libsdl2-2.0-0 libsdl2-image-2.0-0 libsdl2-mixer-2.0-0 \
  wine wine64 fonts-wine \
  grub-pc-bin grub-efi-amd64-bin grub2-common xorriso \
  gcc g++ make nasm qemu-system-x86
```

Copie o diretório do projeto para `/opt/v_system_26`, crie um ambiente Python e instale as dependências:

```sh
sudo install -d -o "$USER" /opt/v_system_26
cp -a . /opt/v_system_26/
cd /opt/v_system_26
python3 -m venv .venv
. .venv/bin/activate
python -m pip install --upgrade pip
python -m pip install -r requirements.txt
make native
```

Para iniciar Xorg sem gerenciador de login, crie `~/.xinitrc`:

```sh
printf '%s\n' 'exec openbox-session' > ~/.xinitrc
```

Adicione `startx /opt/v_system_26/.venv/bin/python /opt/v_system_26/main.py` ao perfil do usuário de quiosque. Para iniciar automaticamente após o login em tty1, use um serviço systemd de usuário ou configure `agetty --autologin` para uma conta restrita. Não execute o desktop como root.

## Arch Minimal

Instale o grupo Xorg, Openbox, Python, Wine e ferramentas de imagem:

```sh
sudo pacman -Syu
sudo pacman -S --needed base-devel python python-pip python-virtualenv \
  xorg-server xorg-xinit openbox sdl2 sdl2_image sdl2_mixer \
  wine wine-mono wine-gecko grub xorriso nasm qemu-full
```

Copie o repositório para `/opt/v_system_26`, crie o ambiente virtual e execute `make native` como mostrado acima. Configure `~/.xinitrc` e inicie o runtime com `startx`.

## Criar uma ISO Linux de appliance

Crie uma cópia de staging em uma pasta fora do repositório e adicione nela a instalação Debian/Arch, o ambiente Python e uma unidade systemd que inicie Xorg e `main.py`. Gere a ISO com `live-build` no Debian ou `archiso` no Arch; inclua SDL2, Wine, o diretório `/opt/v_system_26` e os arquivos de configuração do display manager no perfil da imagem. Use `grub-mkrescue` somente para a ISO bare-metal `make iso`; ela não contém Linux, pygame nem Wine.

Antes de distribuir uma appliance, configure o usuário de quiosque e troque a senha inicial `admin`/`admin` no primeiro login. O Wine precisa de um prefixo gravável e usa `V:/Sistema/wineprefix/`.

## Kernel GRUB/QEMU de baixo nível

Com NASM, GCC x86_64, GRUB e xorriso instalados:

```sh
make kernel
make iso
make run-qemu
```

O serial do QEMU mostra mensagens do kernel. A imagem de boot solicita framebuffer 1024×768×32; se o firmware não fornecer esse modo, o kernel continua no console VGA texto.
