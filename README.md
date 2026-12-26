# Nyarch-Config-Lincoln

My Nyarch Linux setup, so you don't have to build it from scratch: GNOME look and extensions, a transparent terminal and menus, app settings, and fixes for things that took me a while to get working (Power BI, GPU switching, an NVIDIA freeze).

## Before you start

- Made for **Nyarch / Arch with GNOME 51**. On KDE, read [KDE users](#kde-users) first.
- The installer replaces your GNOME settings, `.zshrc` and several app configs with mine. It saves yours first.
- AUR packages need `yay` or `paru`.
- My settings use a US keyboard layout.

## Install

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

## Extras

These are not part of the main install. Run only the ones you need, from the repo folder.

| Command | What it does | Good to know |
|---|---|---|
| `sh extras/powerbi/install.sh` | Power BI Desktop, with the fixes | About 9 GiB and half an hour. Needs a Wayland session. Experimental |
| `sudo extras/gpu-switch/install.sh` | Keeps the screen on when switching between integrated, hybrid and NVIDIA | ASUS laptops with a MUX switch. Needs `envycontrol`. Reboot after switching |
| `sh extras/nvidia-freeze-fix/install.sh` | Fixes a freeze on the NVIDIA open driver | Only driver 620.85.02. Run again after kernel updates |
| `sudo bash extras/security/install.sh` | Firewall, antivirus, encrypted DNS | If your network isn't `192.168.1.x`, see below |
| `sudo bash extras/login-boot/install.sh` | Login background and a shorter boot menu | Hides other operating systems from the boot menu. Skip it if you dual boot |

For a different home network:

```bash
sudo LAN=192.168.0.0/24 bash extras/security/install.sh
```

## What you set up yourself

These depend on your accounts or hardware, so no script can do them for you.

- **Power BI:** sign in with your own Microsoft account. For MySQL reports, run `pbi-linux connector install mysql --accept-license`.
- **Phone:** pair it in the GSConnect extension settings.
- **Shell:** to use zsh, run `chsh -s "$(command -v zsh)"`.
- **Live wallpaper and lock screen:** download the videos from the [wallpapers release](https://github.com/LincolnSerrao12/Nyarch-Config-Lincoln/releases/tag/wallpapers) into `~/Desktop/Wallpapers`, then select them in the Hanabi and Live Lockscreen settings.
- **Monitors and audio:** set them in Settings if the dock or sound lands on the wrong device.
- **Fan curves and keyboard lighting:** only applied on a TUF Gaming F15. Other models set their own in ROG Control Center.
- **Apps:** sign in to Steam, browsers, chat apps and so on.

## KDE users

Don't run `install.sh`. It is written for GNOME and would overwrite your shell and app configs with settings KDE mostly ignores.

**Terminal setup** works as it is. Back up your own files, then from the repo folder:

```bash
sudo pacman -S --needed kitty fastfetch starship zsh grml-zsh-config ttf-jetbrains-mono-nerd btop cava
mkdir -p ~/.config/{kitty,fastfetch,wal,btop,cava}
for d in kitty fastfetch wal btop cava; do cp -r terminal/$d/. ~/.config/$d/; done
cp terminal/starship.toml ~/.config/
cp terminal/zshrc ~/.zshrc
sed -i "s#@HOME@#$HOME#g" ~/.config/kitty/kitty.conf ~/.config/kitty/rice.session
```

**The GNOME parts** have KDE equivalents:

| Here | On KDE |
|---|---|
| Window transparency | System Settings, Window Rules (opacity), and the Blur desktop effect |
| Dash to Dock | A floating panel |
| Clipboard Indicator | Klipper, built in |
| GSConnect | KDE Connect |
| GNOME themes and extensions | Not usable. Pick a Plasma global theme |

**Extras:** `security`, `gpu-switch` and `nvidia-freeze-fix` don't depend on the desktop. The Power BI script may work, but I haven't tried it on KDE. Skip `login-boot`, it changes the GNOME login screen.

## If something goes wrong

Your old settings are in `~/.nyarch-config-backup/<date>/`.

- **Get your GNOME settings back:** `dconf load / < ~/.nyarch-config-backup/<date>/dconf-full.ini`
- **An extension doesn't load:** check it in Extension Manager. It may not support your GNOME version yet.
- **Power BI misbehaves:** run `pbi-linux doctor`, then `pbi-linux repair`.
- **Boot breaks after `--boot`:** restore `/etc/default/grub` and `/etc/mkinitcpio.conf` from the backup folder, then run `sudo mkinitcpio -P && sudo grub-mkconfig -o /boot/grub/grub.cfg`.

## Also here

[Keyboard shortcuts](SHORTCUTS.md)

## Credits

The extensions, themes and icons belong to their authors and keep their own licenses. Power BI runs through [powerbi-linux](https://github.com/cavallaro88/powerbi-linux). The NVIDIA patch is [PR #1542](https://github.com/NVIDIA/open-gpu-kernel-modules/pull/1542).
