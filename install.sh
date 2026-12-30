#!/usr/bin/env bash
# Quartz-NyArch installer. Run on an existing Arch-based system with GNOME:  ./install.sh [--dry-run] [--no-packages] [--no-terminal] [--boot] [--memory] [--asus] [--apps]
set -uo pipefail
cd "$(dirname "$0")"

DRY=0; PKGS=1; TERM_RICE=1; BOOT=0; MEMORY=0; ASUS=0; APPS=0
for a in "$@"; do case "$a" in
  --dry-run) DRY=1 ;; --no-packages) PKGS=0 ;; --no-terminal) TERM_RICE=0 ;; --boot) BOOT=1 ;; --memory) MEMORY=1 ;; --asus) ASUS=1 ;; --apps) APPS=1 ;;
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

say "Extras: GTK menus, VS Code, MangoHud, window effects, dock patch"
# copy <source> <destination>: backs up an existing file and expands @HOME@
copy() {
  if [ -e "$2" ]; then run mkdir -p "$BACKUP/extras$(dirname "$2")"; run cp -a "$2" "$BACKUP/extras$2"; fi
  run mkdir -p "$(dirname "$2")"; run cp "$1" "$2"
  [ "$DRY" = 1 ] || sed -i "s#@HOME@#$HOME#g" "$2"
}
copy gtk/transparent-menus-gtk3.css ~/.config/gtk-3.0/transparent-menus.css
copy gtk/transparent-menus.css ~/.config/gtk-4.0/transparent-menus.css
for f in keybindings.json settings.json; do copy "vscode/$f" "$HOME/.var/app/com.visualstudio.code/config/Code/User/$f"; done
copy config/MangoHud.conf ~/.config/MangoHud/MangoHud.conf
copy config/burn-my-windows.conf ~/.config/burn-my-windows/profiles/1000000000000000.conf
copy config/environment.d/10-localbin.conf ~/.config/environment.d/10-localbin.conf
copy config/environment.d/50-theming.conf ~/.config/environment.d/50-theming.conf
copy config/autostart/gnome-ext-check.desktop ~/.config/autostart/gnome-ext-check.desktop
copy config/applications/kitty-rice.desktop ~/.local/share/applications/kitty-rice.desktop
copy config/dash-to-dock-hover-previews.patch ~/.local/share/dock-patches/dash-to-dock-hover-previews.patch
for f in config/flatpak-overrides/*; do copy "$f" "$HOME/.local/share/flatpak/overrides/${f##*/}"; done
copy bin/hanabi-game-pause ~/.local/bin/hanabi-game-pause
run chmod +x ~/.local/bin/hanabi-game-pause
copy config/systemd/hanabi-game-pause.service ~/.config/systemd/user/hanabi-game-pause.service
run systemctl --user daemon-reload
run systemctl --user enable hanabi-game-pause.service

if [ "$MEMORY" = 1 ]; then
  say "Memory management: zram, swappiness, systemd-oomd, anti-thrash (needs sudo)"
  while read -r p; do [ -z "$p" ] && continue; run sudo pacman -S --needed --noconfirm "$p"; done < packages/memory.txt
  while read -r f; do
    if [ -e "/$f" ]; then run mkdir -p "$BACKUP/system/$(dirname "$f")"; run cp "/$f" "$BACKUP/system/$f"; fi
    run sudo install -Dm644 "system/$f" "/$f"
  done < <(cd system && find etc -type f | sort)
  run sudo systemctl daemon-reload
  run sudo sysctl --system
  run sudo systemd-tmpfiles --create /etc/tmpfiles.d/50-anti-thrash.conf
  run sudo systemctl enable --now systemd-oomd.service
  echo "Reboot to activate zram."
fi

if [ "$ASUS" = 1 ]; then
  say "ASUS: ROG Control Center, keyboard lighting (Fn+F4), power mode pop-up (Fn+F5)"
  if ! grep -qi asus /sys/class/dmi/id/sys_vendor 2>/dev/null; then echo "Not an ASUS machine, skipping."
  else
    while read -r p; do [ -z "$p" ] && continue; run sudo pacman -S --needed --noconfirm "$p"; done < packages/asus.txt
    for f in kbd-mode.sh osd-show.sh profile-osd.py; do copy "asus/lib/$f" "$HOME/.local/lib/asus-gnome/$f"; run chmod +x "$HOME/.local/lib/asus-gnome/$f"; done
    for f in asus/systemd/*.service; do copy "$f" "$HOME/.config/systemd/user/$(basename "$f")"; done
    copy asus/rog-control-center.cfg ~/.config/rog/rog-control-center.cfg
    # Lighting and fan curves were saved on a TUF F15, so other models keep their own.
    if grep -q "TUF Gaming F15" /sys/class/dmi/id/product_name 2>/dev/null; then
      run sudo systemctl stop asusd
      for f in asus/asusd/*.ron; do
        t="/etc/asusd/$(basename "$f")"
        if [ -e "$t" ]; then run mkdir -p "$BACKUP/asusd"; run cp "$t" "$BACKUP/asusd/"; fi
        run sudo install -Dm644 "$f" "$t"
      done
      run sudo systemctl start asusd
    fi
    run systemctl --user daemon-reload
    run systemctl --user enable kbd-mode-apply.service profile-osd.service
  fi
fi

if [ "$APPS" = 1 ]; then
  say "My apps, VS Code extensions, Python environments and R packages"
  while read -r p; do [ -z "$p" ] && continue; run sudo pacman -S --needed --noconfirm "$p"; done < packages/apps/pacman.txt
  AUR=$(command -v yay || command -v paru || true)
  [ -n "$AUR" ] && while read -r p; do [ -z "$p" ] && continue; run "$AUR" -S --needed --noconfirm "$p"; done < packages/apps/aur.txt
  while read -r p; do [ -z "$p" ] && continue; run flatpak install -y --noninteractive flathub "$p"; done < packages/apps/flatpaks.txt
  while read -r p; do [ -z "$p" ] && continue; run flatpak run com.visualstudio.code --install-extension "$p"; done < packages/apps/vscode-extensions.txt
  if command -v uv >/dev/null; then
    for v in jupyter torch; do
      [ -d "$HOME/.venvs/$v" ] || run uv venv "$HOME/.venvs/$v" --python 3.14
      run uv pip install -p "$HOME/.venvs/$v/bin/python" -r "packages/apps/python-$v.txt"
    done
  else echo "uv not found, skipping Python environments"; fi
  command -v Rscript >/dev/null && run Rscript -e 'l <- Sys.getenv("R_LIBS_USER"); dir.create(l, recursive=TRUE, showWarnings=FALSE); install.packages(readLines("packages/apps/r.txt"), lib=l, repos="https://cloud.r-project.org")'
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
