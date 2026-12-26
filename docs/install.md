[Home](../README.md) · [Install](install.md) · [Extras](extras.md) · [Shortcuts](shortcuts.md) · [KDE](kde.md) · [Troubleshooting](troubleshooting.md)

# Install

## Before you start

- Made for **Nyarch / Arch with GNOME 51**. On KDE, read [KDE users](kde.md) first.
- The installer replaces your GNOME settings, `.zshrc` and several app configs with mine. It saves yours first.
- AUR packages need `yay` or `paru`.
- My settings use a US keyboard layout.

## 1. Run the installer

```bash
git clone https://github.com/LincolnSerrao12/Nyarch-Config-Lincoln.git
cd Nyarch-Config-Lincoln
./install.sh --dry-run   # shows what would happen, changes nothing
./install.sh
```

Run it as your normal user, then log out and back in.

| Add this | To get |
|---|---|
| `--apps` | My apps, VS Code extensions, Python environments and R packages. Large. Steam needs the `multilib` repo enabled |
| `--memory` | zram and out-of-memory protection (reboot after) |
| `--asus` | ROG Control Center, Fn+F4 lighting and Fn+F5 power mode (ASUS only) |
| `--boot` | My GRUB and boot splash theme (GRUB only) |
| `--no-packages` | Looks and settings, no downloads |
| `--no-terminal` | Keep your own terminal setup |

Options can be combined: `./install.sh --apps --memory`

## 2. Finish by hand

These depend on your accounts or hardware, so no script can do them for you.

- **Power BI:** sign in with your own Microsoft account. For MySQL reports, run `pbi-linux connector install mysql --accept-license`.
- **Phone:** pair it in the GSConnect extension settings.
- **Shell:** to use zsh, run `chsh -s "$(command -v zsh)"`.
- **Live wallpaper and lock screen:** download the videos from the [wallpapers release](https://github.com/LincolnSerrao12/Nyarch-Config-Lincoln/releases/tag/wallpapers) into `~/Desktop/Wallpapers`, then select them in the Hanabi and Live Lockscreen settings.
- **Monitors and audio:** set them in Settings if the dock or sound lands on the wrong device.
- **Fan curves and keyboard lighting:** only applied on a TUF Gaming F15. Other models set their own in ROG Control Center.
- **Apps:** sign in to Steam, browsers, chat apps and so on.
