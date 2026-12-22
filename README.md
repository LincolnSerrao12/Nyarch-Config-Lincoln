# Nyarch-Config-Lincoln

My Nyarch Linux (GNOME) setup, packaged so you can apply it on a fresh Nyarch install in one command.

## Install

```bash
git clone https://github.com/LincolnSerrao12/Nyarch-Config-Lincoln.git
cd Nyarch-Config-Lincoln
./install.sh --dry-run   # preview every step, changes nothing
./install.sh             # apply it
```

Then **log out and back in** so the extensions load.

| Option | Effect |
|---|---|
| `--dry-run` | Print every step, change nothing |
| `--no-packages` | Skip pacman / AUR / Flatpak installs (looks and settings only) |
| `--no-terminal` | Skip the terminal rice (kitty, fastfetch, starship, zsh...) |
| `--boot` | **Opt-in.** Also install the GRUB + Plymouth boot theme (needs sudo, rebuilds initramfs and GRUB config) |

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
| `terminal/` | kitty (incl. the 6-pane `rice.session`), fastfetch, starship, pywal, btop, cava, `.zshrc` |
| `bin/` | Helper scripts: `update-all`, `gnome-theme-switcher`, `gnome-ext-check`, ... |
| `boot/` | GRUB theme (`ArchChan-anime`) and Plymouth splash (`nyarch-tech`) with their images |

## What's deliberately NOT included

Personal files, documents, videos, images, browser data, SSH keys, paired devices (GSConnect), clipboard history, and personal app choices. `tools/export-dconf.py` is the allowlist-based exporter I use to refresh `dconf/` with those scrubbed out.

## Boot sequence notes

`--boot` copies the two themes into `/usr/share`, sets only the theme-related GRUB keys, makes sure `splash` is on the kernel command line and the `plymouth` hook is in `mkinitcpio.conf`, then rebuilds the initramfs and GRUB config. Machine-specific kernel parameters (resume UUID, GPU flags) are never touched. Your original `/etc/default/grub` and `mkinitcpio.conf` are copied to the backup folder first. If boot ever misbehaves, restore those two files and run `sudo mkinitcpio -P && sudo grub-mkconfig -o /boot/grub/grub.cfg`.

## Requirements

Nyarch (or Arch with GNOME and the Nyarch repo). Packages your repos don't have are skipped with a notice. The ASUS keyboard-lighting extension only does something on ASUS laptops.
