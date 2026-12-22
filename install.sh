#!/usr/bin/env bash
# Nyarch-Config-Lincoln installer. Run on a fresh Nyarch install:  ./install.sh [--dry-run] [--no-packages]
set -uo pipefail
cd "$(dirname "$0")"

DRY=0; PKGS=1
for a in "$@"; do case "$a" in
  --dry-run) DRY=1 ;; --no-packages) PKGS=0 ;;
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

say "Done. Log out and back in to apply everything (extensions load on login)."
echo "Your previous settings are saved in: $BACKUP"
