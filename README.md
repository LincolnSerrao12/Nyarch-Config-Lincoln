# Nyarch-Config-Lincoln

My Nyarch Linux (GNOME) setup.

## Install

```bash
git clone https://github.com/LincolnSerrao12/Nyarch-Config-Lincoln.git
cd Nyarch-Config-Lincoln
./install.sh --dry-run   # preview, changes nothing
./install.sh             # apply
```

Then log out and back in. Existing settings are backed up to `~/.nyarch-config-backup/`.

| Option | Effect |
|---|---|
| `--no-packages` | Looks and settings only |
| `--no-terminal` | Skip the terminal rice |
| `--memory` | Memory tuning (sudo, reboot after) |
| `--asus` | ROG Control Center, Fn+F4 lighting, Fn+F5 pop-up (sudo) |
| `--apps` | My apps, VS Code extensions, Python environments and R packages |
| `--boot` | GRUB and Plymouth boot theme (sudo) |

## Highlights

- GNOME extensions (including my own `*@lincoln`), themes, icons and wallpaper
- Kitty, fastfetch, starship and zsh terminal setup
- Transparency for windows, menus and terminals
- [Keyboard shortcuts](SHORTCUTS.md)
- Memory tuning: zram, swappiness, anti-thrash and `systemd-oomd`

## Extras (run by hand)

- `extras/nvidia-freeze-fix/install.sh`: NVIDIA freeze patch (driver 620.85.02 only)
- `sh extras/powerbi/install.sh`: Power BI Desktop through `powerbi-linux`, fixes included; sign in with your own account
- `sudo extras/gpu-switch/install.sh`: switches the display MUX with the GPU mode, so the screen stays on (ASUS)
- `sudo extras/security/install.sh`: ufw firewall, ClamAV antivirus and Quad9 encrypted DNS

- `sudo bash extras/login-boot/install.sh`: login background, loading image and a shorter GRUB menu (hides other operating systems)

## If boot breaks after `--boot`

Restore `/etc/default/grub` and `/etc/mkinitcpio.conf` from the backup folder, then run `sudo mkinitcpio -P && sudo grub-mkconfig -o /boot/grub/grub.cfg`.
