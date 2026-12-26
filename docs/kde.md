[Home](../README.md) · [Install](install.md) · [Extras](extras.md) · [Shortcuts](shortcuts.md) · [KDE](kde.md) · [Troubleshooting](troubleshooting.md)

# KDE users

> [!WARNING]
> Don't run `install.sh`. It is written for GNOME and would overwrite your shell and app configs with settings KDE mostly ignores.

## Terminal setup

It works as it is. Back up your own files, then from the repo folder:

```bash
sudo pacman -S --needed kitty fastfetch starship zsh grml-zsh-config ttf-jetbrains-mono-nerd btop cava
mkdir -p ~/.config/{kitty,fastfetch,wal,btop,cava}
for d in kitty fastfetch wal btop cava; do cp -r terminal/$d/. ~/.config/$d/; done
cp terminal/starship.toml ~/.config/
cp terminal/zshrc ~/.zshrc
sed -i "s#@HOME@#$HOME#g" ~/.config/kitty/kitty.conf ~/.config/kitty/rice.session
```

## GNOME parts

They have KDE equivalents:

| Here | On KDE |
|---|---|
| Window transparency | System Settings, Window Rules (opacity), and the Blur desktop effect |
| Dash to Dock | A floating panel |
| Clipboard Indicator | Klipper, built in |
| GSConnect | KDE Connect |
| GNOME themes and extensions | Not usable. Pick a Plasma global theme |

## Extras

`security`, `gpu-switch` and `nvidia-freeze-fix` don't depend on the desktop. The Power BI script may work, but I haven't tried it on KDE. Skip `login-boot`, it changes the GNOME login screen.
