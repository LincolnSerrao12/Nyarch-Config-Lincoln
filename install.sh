#!/usr/bin/env bash
# Nyarch-Config-Lincoln installer. Run on a fresh Nyarch install:  ./install.sh [--dry-run] [--no-packages] [--no-terminal] [--boot]
set -uo pipefail
cd "$(dirname "$0")"

DRY=0; PKGS=1; TERM_RICE=1; BOOT=0
for a in "$@"; do case "$a" in
  --dry-run) DRY=1 ;; --no-packages) PKGS=0 ;; --no-terminal) TERM_RICE=0 ;; --boot) BOOT=1 ;;
  -h|--help) sed -n '2p' "$0"; exit 0 ;; *) echo "unknown option: $a"; exit 1 ;; esac; done

run() { if [ "$DRY" = 1 ]; then echo "[dry-run] $*"; else "$@"; fi; }
say() { printf '\n\033[1;35m==> %s\033[0m\n' "$*"; }

[ "$(id -u)" = 0 ] && { echo "Run as your normal user, not root (sudo is asked when needed)."; exit 1; }
command -v dconf >/dev/null || { echo "dconf not found. Is this a GNOME system?"; exit 1; }

BACKUP="$HOME/.nyarch-config-backup/$(date +%Y%m%d-%H%M%S)"
say "Backing up what will be changed to $BACKUP"
run mkdir -p "$BACKUP"
[ "$DRY" = 1 ] || dconf dump / > "$BACKUP/dconf-full.ini"
for d in .local/share/gnome-shell/extensions .local/share/themes .local/share/icons; do
  [ -d "$HOME/$d" ] && run mkdir -p "$BACKUP/$(dirname "$d")" && run cp -a "$HOME/$d" "$BACKUP/$d"
done

if [ "$PKGS" = 1 ]; then
  say "Installing official packages (skips any your repos don't have)"
  while read -r p; do [ -z "$p" ] && continue
    if pacman -Si "$p" >/dev/null 2>&1; then run sudo pacman -S --needed --noconfirm "$p"
    else echo "skip: $p not found in your repos"; fi
  done < packages/official.txt

  say "Installing AUR packages"
  AUR=$(command -v yay || command -v paru || true)
  if [ -n "$AUR" ]; then
    while read -r p; do [ -z "$p" ] && continue; run "$AUR" -S --needed --noconfirm "$p"; done < packages/aur.txt
  else echo "No yay/paru found, skipping AUR packages (see packages/aur.txt)"; fi

  say "Installing Flatpaks"
  if command -v flatpak >/dev/null; then
    while read -r p; do [ -z "$p" ] && continue; run flatpak install -y --noninteractive flathub "$p"; done < packages/flatpaks.txt
  else echo "flatpak not found, skipping"; fi
fi

say "Copying extensions, themes, icons, wallpaper"
run mkdir -p ~/.local/share/gnome-shell/extensions ~/.local/share/themes ~/.local/share/icons ~/.local/share/backgrounds
run cp -a extensions/. ~/.local/share/gnome-shell/extensions/
run cp -a themes/. ~/.local/share/themes/
run cp -a icons/. ~/.local/share/icons/
run cp -a wallpapers/. ~/.local/share/backgrounds/
for e in ~/.local/share/gnome-shell/extensions/*/schemas; do
  [ -d "$e" ] && run glib-compile-schemas "$e" 2>/dev/null
done

say "Loading GNOME settings"
while IFS='|' read -r file path; do [ -z "$file" ] && continue
  if [ "$DRY" = 1 ]; then echo "[dry-run] dconf load $path < dconf/$file"
  else sed "s#@HOME@#$HOME#g" "dconf/$file" | dconf load "$path"; fi
done < dconf/manifest.txt

if [ "$TERM_RICE" = 1 ]; then
  say "Terminal rice (kitty, fastfetch, starship, pywal, btop, cava, zsh) and helper scripts"
  run mkdir -p "$BACKUP/config" ~/.config ~/.local/bin
  for d in kitty fastfetch wal btop cava; do
    [ -e "$HOME/.config/$d" ] && run cp -a "$HOME/.config/$d" "$BACKUP/config/$d"
    run mkdir -p "$HOME/.config/$d"; run cp -a "terminal/$d/." "$HOME/.config/$d/"
  done
  [ -e ~/.config/starship.toml ] && run cp -a ~/.config/starship.toml "$BACKUP/config/starship.toml"
  run cp -a terminal/starship.toml ~/.config/starship.toml
  [ -e ~/.zshrc ] && run cp -a ~/.zshrc "$BACKUP/zshrc"
  run cp -a terminal/zshrc ~/.zshrc
  for f in kitty/kitty.conf kitty/rice.session; do
    [ "$DRY" = 1 ] && echo "[dry-run] sed @HOME@ -> $HOME in ~/.config/$f" || sed -i "s#@HOME@#$HOME#g" "$HOME/.config/$f"
  done
  run cp -a bin/. ~/.local/bin/
  # arch-update extension: point it at the bundled update scripts
  run dconf write /org/gnome/shell/extensions/arch-update/check-cmd "'$HOME/.local/bin/update-all-check'"
  run dconf write /org/gnome/shell/extensions/arch-update/update-cmd "'kitty --title \"Update everything\" $HOME/.local/bin/update-all'"
  command -v zsh >/dev/null && echo "To use zsh: chsh -s \$(command -v zsh)"
fi

if [ "$BOOT" = 1 ]; then
  say "Boot sequence: GRUB theme + Plymouth splash (needs sudo; backups in $BACKUP/boot)"
  run mkdir -p "$BACKUP/boot"
  [ -f /etc/default/grub ] && run cp -a /etc/default/grub "$BACKUP/boot/grub.default"
  [ -f /etc/mkinitcpio.conf ] && run cp -a /etc/mkinitcpio.conf "$BACKUP/boot/mkinitcpio.conf"
  run sudo mkdir -p /usr/share/grub/themes /usr/share/plymouth/themes
  run sudo rm -rf /usr/share/grub/themes/ArchChan-anime /usr/share/plymouth/themes/nyarch-tech
  run sudo cp -a boot/grub-theme /usr/share/grub/themes/ArchChan-anime
  run sudo cp -a boot/plymouth-theme /usr/share/plymouth/themes/nyarch-tech
  # Only theme-related GRUB keys are applied. Kernel params (resume UUID, GPU flags) are machine-specific and left alone.
  while IFS='=' read -r key val; do [ -z "$key" ] && continue
    if grep -q "^$key=" /etc/default/grub 2>/dev/null; then run sudo sed -i "s#^$key=.*#$key=$val#" /etc/default/grub
    else echo "$key=$val" | run sudo tee -a /etc/default/grub >/dev/null; fi
  done < boot/grub-defaults.txt
  if ! grep -E '^GRUB_CMDLINE_LINUX_DEFAULT=.*splash' /etc/default/grub >/dev/null 2>&1; then
    run sudo sed -i -E "s/^(GRUB_CMDLINE_LINUX_DEFAULT=['\"])/\1quiet splash /" /etc/default/grub
  fi
  if grep -qE '^HOOKS=.*plymouth' /etc/mkinitcpio.conf; then echo "plymouth hook already in mkinitcpio"
  elif grep -qE '^HOOKS=.*\budev\b' /etc/mkinitcpio.conf; then run sudo sed -i -E '/^HOOKS=/ s/\budev\b/udev plymouth/' /etc/mkinitcpio.conf
  else echo "WARNING: could not add the plymouth hook automatically (non-udev HOOKS). See https://wiki.archlinux.org/title/Plymouth"; fi
  run sudo plymouth-set-default-theme nyarch-tech
  run sudo mkinitcpio -P
  run sudo grub-mkconfig -o /boot/grub/grub.cfg
fi

say "Done. Log out and back in to apply everything (extensions load on login)."
echo "Your previous settings are saved in: $BACKUP"
