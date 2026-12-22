#!/bin/bash
# Login screen background, boot loading image and a shorter GRUB menu. Run with: sudo bash install.sh
# Note: hides the other GRUB entries, including other operating systems (os-prober), UEFI and memtest.
set -e
[ "$EUID" -eq 0 ] || { echo "Run with sudo"; exit 1; }
D="$(cd "$(dirname "$0")" && pwd)"
B=/etc/nyarch-boot-backup; mkdir -p $B
[ -f $B/grub ]     || cp /etc/default/grub $B/
[ -f $B/10_linux ] || cp /etc/grub.d/10_linux $B/
install -Dm644 "$D/gdm-background.png" /usr/local/share/nyarch-boot/gdm-background.png
install -Dm644 "$D/nyarch-loading.png" /usr/local/share/nyarch-boot/nyarch-loading.png
install -Dm644 "$D/patch10.pl"         /usr/local/share/nyarch-boot/patch10.pl
install -Dm755 "$D/nyarch-gdm-apply"   /usr/local/bin/nyarch-gdm-apply
install -Dm755 "$D/nyarch-boot-tweaks" /usr/local/sbin/nyarch-boot-tweaks
install -Dm644 "$D/95-nyarch-boot-tweaks.hook" /etc/pacman.d/hooks/95-nyarch-boot-tweaks.hook
install -Dm644 "$D/96-nyarch-gdm.hook"         /etc/pacman.d/hooks/96-nyarch-gdm.hook
/usr/local/bin/nyarch-gdm-apply
mkdir -p /etc/dconf/db/gdm.d
printf "[org/gnome/login-screen]\nlogo=''\n" > /etc/dconf/db/gdm.d/01-logo
dconf update
/usr/local/sbin/nyarch-boot-tweaks
echo "Done. Reboot to see it."
