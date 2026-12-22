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
| `--memory` | **Opt-in.** Apply the memory management settings below (needs sudo, reboot afterwards) |
| `--asus` | **Opt-in.** ASUS laptops: ROG Control Center, Fn+F4 lighting, Fn+F5 pop-up (needs sudo) |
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
| `SHORTCUTS.md` | All my keyboard shortcuts |
| `system/` | Memory management files for `/etc` (`--memory`) |
| `asus/` | Keyboard lighting and power mode scripts, their services, ROG Control Center and `asusd` settings (`--asus`) |
| `vscode/`, `gtk/`, `config/` | VS Code settings and keys, transparent menus, MangoHud, window effects, autostart, dock hover patch |
| `boot/` | GRUB theme (`ArchChan-anime`) and Plymouth splash (`nyarch-tech`) with their images |

## Memory management (`--memory`)

Standard Linux components with tuned settings:

| Setting | Effect |
|---|---|
| zram, size = RAM, zstd, priority 100 | Idle memory is compressed in RAM before anything goes to disk |
| `vm.swappiness=150`, `page-cluster=0` | Prefer moving idle app memory to zram, one page at a time |
| `watermark_scale_factor=125`, `watermark_boost_factor=0` | Start reclaiming earlier and more evenly |
| `dirty_ratio=10`, `dirty_background_ratio=5` | Write cached file changes to disk sooner |
| `lru_gen/min_ttl_ms=1000` | Protect the last second of actively used memory, to reduce thrashing |
| zswap off | Avoids compressing twice alongside zram |
| `systemd-oomd` (swap 90%, user pressure 50% for 20s) | Kills the heaviest group of processes before the desktop hangs |
| `kernel.sysrq=1` | Emergency keys (Alt+SysRq) if it freezes anyway |

My disk swap partition (used for hibernation) is machine-specific and not set up by the installer.

## Extras (run by hand, not part of `install.sh`)

| Script | What it does |
|---|---|
| `extras/nvidia-freeze-fix/install.sh` | Builds the NVIDIA modules with the freeze patch (driver 620.85.02 only) |
| `extras/powerbi/install.sh` | Installs Power BI Desktop through the community `powerbi-linux` project |

## What's deliberately NOT included

Personal files, documents, videos, images, browser data, SSH keys, paired devices (GSConnect), clipboard history, and personal app choices. `tools/export-dconf.py` is the allowlist-based exporter I use to refresh `dconf/` with those scrubbed out.

## Boot sequence notes

`--boot` copies the two themes into `/usr/share`, sets only the theme-related GRUB keys, makes sure `splash` is on the kernel command line and the `plymouth` hook is in `mkinitcpio.conf`, then rebuilds the initramfs and GRUB config. Machine-specific kernel parameters (resume UUID, GPU flags) are never touched. Your original `/etc/default/grub` and `mkinitcpio.conf` are copied to the backup folder first. If boot ever misbehaves, restore those two files and run `sudo mkinitcpio -P && sudo grub-mkconfig -o /boot/grub/grub.cfg`.

## Requirements

Nyarch (or Arch with GNOME and the Nyarch repo). Packages your repos don't have are skipped with a notice. The ASUS keyboard-lighting extension only does something on ASUS laptops.
