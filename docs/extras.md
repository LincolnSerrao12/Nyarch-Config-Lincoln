[Home](../README.md) · [Install](install.md) · [Extras](extras.md) · [Shortcuts](shortcuts.md) · [KDE](kde.md) · [Troubleshooting](troubleshooting.md)

# Extras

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
