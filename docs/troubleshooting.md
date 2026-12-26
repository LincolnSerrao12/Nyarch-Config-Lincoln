[Home](../README.md) · [Install](install.md) · [Extras](extras.md) · [Shortcuts](shortcuts.md) · [KDE](kde.md) · [Troubleshooting](troubleshooting.md)

# If something goes wrong

Your old settings are in `~/.nyarch-config-backup/<date>/`.

- **Get your GNOME settings back:** `dconf load / < ~/.nyarch-config-backup/<date>/dconf-full.ini`
- **Get your old `.zshrc` back:** `cp ~/.nyarch-config-backup/<date>/zshrc ~/.zshrc`. Old kitty, fastfetch, btop and cava settings are in its `config/` folder.
- **An extension doesn't load:** check it in Extension Manager. It may not support your GNOME version yet.
- **Power BI misbehaves:** run `pbi-linux doctor`, then `pbi-linux repair`.
- **Boot breaks after `--boot`:** restore `/etc/default/grub` and `/etc/mkinitcpio.conf` from the backup folder, then run `sudo mkinitcpio -P && sudo grub-mkconfig -o /boot/grub/grub.cfg`.
