# Nyarch-Config-Lincoln

My Nyarch Linux (GNOME) setup, packaged so you can apply it on a fresh Nyarch install in one command.

## Install

```bash
git clone https://github.com/LincolnSerrao12/Nyarch-Config-Lincoln.git
cd Nyarch-Config-Lincoln
./install.sh --dry-run   # preview every step, changes nothing
./install.sh             # apply it
```

Then **log out and back in** so the extensions load. Options: `--dry-run`, `--no-packages` (settings and looks only).

Before changing anything the installer backs up your current dconf settings, extensions, themes and icons to `~/.nyarch-config-backup/<timestamp>/`.

## What's included

| Folder | Contents |
|---|---|
| `packages/official.txt` | Nyarch apps from the Nyarch repo (Assistant, Customize, Scripts, Tour, Wizard, Waifu/Catgirl Downloader, NekoPlay) |
| `packages/aur.txt` | AUR rice tools (pywal, mpvpaper, pipes.sh, tty-clock, gnome-terminal-transparency) |
| `packages/flatpaks.txt` | Flatpak apps (Nyarch Updater). Add more app IDs here, one per line |
| `extensions/` | GNOME Shell extensions, including my own custom ones (`*@lincoln`) |
| `themes/`, `icons/` | adw-gtk3, MaterialYou, Tela-circle-MaterialYou, Breeze-Navy cursor |
| `wallpapers/` | Wallpaper |
| `dconf/` | GNOME settings: theme, dock, extension settings, fonts, cursor |

## What's deliberately NOT included

Personal files, documents, videos, images, browser data, SSH keys, paired devices (GSConnect), clipboard history, and personal app choices. `tools/export-dconf.py` is the allowlist-based exporter I use to refresh `dconf/` with those scrubbed out.

## Requirements

Nyarch (or Arch with GNOME and the Nyarch repo). Packages your repos don't have are skipped with a notice. The ASUS keyboard-lighting extension only does something on ASUS laptops.
