#!/usr/bin/env bash
# Gera V_system_26.iso: Linux (Ubuntu 24.04) + a interface do V_system_26 + Wine para .exe
# Uso (em Ubuntu/Debian ou WSL2):  sudo ./os/build_iso.sh
set -euo pipefail
[ "$(id -u)" = 0 ] || { echo "Rode com sudo"; exit 1; }
SRC="$(cd "$(dirname "$0")/.." && pwd)"
WORK="${WORK:-/var/tmp/v26-iso}"; OUT="${OUT:-$SRC/V_system_26.iso}"
MIRROR="${MIRROR:-http://archive.ubuntu.com/ubuntu}"
ROOT="$WORK/root"; IMG="$WORK/img"

apt-get update
apt-get install -y debootstrap squashfs-tools xorriso grub-pc-bin grub-efi-amd64-bin grub-common mtools

cleanup() { for m in dev/pts dev proc sys; do umount -l "$ROOT/$m" 2>/dev/null || true; done; }
trap cleanup EXIT; cleanup
rm -rf "$WORK"; mkdir -p "$ROOT" "$IMG/live" "$IMG/boot/grub"

debootstrap --variant=minbase --components=main,universe noble "$ROOT" "$MIRROR"
for s in noble noble-updates noble-security; do echo "deb $MIRROR $s main universe"; done > "$ROOT/etc/apt/sources.list"
cp /etc/resolv.conf "$ROOT/etc/resolv.conf"
mount --bind /dev "$ROOT/dev"; mount --bind /dev/pts "$ROOT/dev/pts"
mount -t proc proc "$ROOT/proc"; mount -t sysfs sys "$ROOT/sys"
printf '#!/bin/sh\nexit 101\n' > "$ROOT/usr/sbin/policy-rc.d"; chmod +x "$ROOT/usr/sbin/policy-rc.d"

chroot "$ROOT" /bin/bash -euc '
export DEBIAN_FRONTEND=noninteractive
dpkg --add-architecture i386
apt-get update
apt-get install -y --no-install-recommends \
  linux-image-generic live-boot live-boot-initramfs-tools systemd-sysv dbus dbus-x11 \
  xserver-xorg xserver-xorg-legacy xserver-xorg-video-all xserver-xorg-input-all xinit x11-xserver-utils openbox \
  surf libgl1-mesa-dri fonts-dejavu fonts-liberation fonts-noto-color-emoji \
  network-manager ca-certificates pipewire-audio gstreamer1.0-plugins-good \
  python3 wine wine64 wine32:i386
groupadd -f netdev
useradd -m -s /bin/bash -G audio,video,input,netdev v26
passwd -d v26 >/dev/null
apt-get clean
'

install -d "$ROOT/opt/v_system_26"
cp "$SRC"/{index.html,style.css,app.js,browser.js,games.js,tts.js,logo.js,sites.json,server.py} "$ROOT/opt/v_system_26/"
cp -r "$SRC/ttsmst_extension" "$ROOT/opt/v_system_26/"
echo v_system_26 > "$ROOT/etc/hostname"
ln -sf "/usr/share/zoneinfo/${TZ_OS:-America/Sao_Paulo}" "$ROOT/etc/localtime"
install -d "$ROOT/etc/netplan"
printf "network:\n  version: 2\n  renderer: NetworkManager\n" > "$ROOT/etc/netplan/01-v26.yaml"
chmod 600 "$ROOT/etc/netplan/01-v26.yaml"

cat > "$ROOT/etc/systemd/system/v26-server.service" <<'UNIT'
[Unit]
Description=V_system_26
[Service]
User=v26
Environment=DISPLAY=:0 XAUTHORITY=/home/v26/.Xauthority
ExecStart=/usr/bin/python3 /opt/v_system_26/server.py 8000
Restart=always
[Install]
WantedBy=multi-user.target
UNIT

install -d "$ROOT/etc/systemd/system/getty@tty1.service.d"
cat > "$ROOT/etc/systemd/system/getty@tty1.service.d/autologin.conf" <<'UNIT'
[Service]
ExecStart=
ExecStart=-/sbin/agetty --autologin v26 --noclear %I $TERM
UNIT
printf 'allowed_users=console\nneeds_root_rights=yes\n' > "$ROOT/etc/X11/Xwrapper.config"
echo '[ "$(tty)" = /dev/tty1 ] && exec startx' > "$ROOT/home/v26/.profile"

# A interface ocupa a tela toda e fica por baixo; as janelas dos .exe aparecem por cima
install -d "$ROOT/home/v26/.config/openbox"
sed 's#</applications>#<application class="Surf"><decor>no</decor><maximized>yes</maximized><layer>below</layer></application>\n</applications>#' \
  "$ROOT/etc/xdg/openbox/rc.xml" > "$ROOT/home/v26/.config/openbox/rc.xml"
cat > "$ROOT/home/v26/.xinitrc" <<'XRC'
export XAUTHORITY="$HOME/.Xauthority"
xset s off -dpms
export WEBKIT_DISABLE_DMABUF_RENDERER=1 WEBKIT_DISABLE_COMPOSITING_MODE=1 WEBKIT_SKIA_ENABLE_CPU_RENDERING=1
openbox &
until python3 -c 'import socket; socket.create_connection(("127.0.0.1", 8000), 1)' 2>/dev/null; do sleep 1; done
while true; do surf http://127.0.0.1:8000/; sleep 1; done
XRC
chroot "$ROOT" chown -R v26:v26 /home/v26
chroot "$ROOT" systemctl enable v26-server NetworkManager
rm "$ROOT/usr/sbin/policy-rc.d"
ln -sf /run/NetworkManager/resolv.conf "$ROOT/etc/resolv.conf"
chroot "$ROOT" update-initramfs -u
cleanup

cp "$(ls "$ROOT"/boot/vmlinuz-* | sort -V | tail -1)" "$IMG/live/vmlinuz"
cp "$(ls "$ROOT"/boot/initrd.img-* | sort -V | tail -1)" "$IMG/live/initrd.img"
mksquashfs "$ROOT" "$IMG/live/filesystem.squashfs" -noappend -comp zstd
cat > "$IMG/boot/grub/grub.cfg" <<'CFG'
set timeout=3
serial --unit=0 --speed=115200
terminal_input console serial
terminal_output console serial
menuentry "V_system_26" {
  linux /live/vmlinuz boot=live quiet console=ttyS0 console=tty0
  initrd /live/initrd.img
}
CFG
grub-mkrescue -o "$OUT" "$IMG" -- -volid V_SYSTEM_26
echo "Pronto: $OUT"
