# Quartz-NyArch

**Turn your existing Arch-based system into Quartz-NyArch,** a ready-made GNOME desktop with see-through apps with solid text, live wallpapers, a smarter dock and one-click updates. No ISO or reinstall needed: one script sets it up and backs up your old settings first.

[Features](#features) · [Install](#install) · [How to use it](#how-to-use-it) · [Manual](#manual)

## Features

### Look

- **See-through backgrounds, solid text** in kitty, VS Code, GNOME apps, Brave, Chrome and menus. You pick how see-through.
- **Live wallpaper and video lock screen.** The wallpaper pauses while certain games run.
- **Wallpaper controls on the desktop menu:** right-click to pause, play, or go to the next or previous wallpaper.
- **Colours that follow your wallpaper**, with blur, rounded corners, and window open and close effects.

### Desktop

- **Dock like a taskbar:** hover an app to preview its windows, with 3D icons.
- **Start-style menu** on the Super key, plus clipboard history and desktop icons.
- **Touchpad gestures:** three fingers sideways to switch windows, three or four down to show the desktop.
- **Phone link** through GSConnect.

### Updates

- **Update panel** in the top bar: pending system, AUR and Flatpak updates as cards with app logos, and a restart warning for core updates.
- **One click updates everything** and warns you if an extension isn't ready for a new GNOME version.

### Extras

- **Power BI Desktop** on Linux.
- **GPU switching** without a black screen on ASUS MUX laptops.
- **ASUS keys:** keyboard lighting, power modes and ROG Control Center.
- **Firewall, antivirus, encrypted DNS** and low-memory protection.

## Install

> [!IMPORTANT]
> Made for **Arch-based systems, including Nyarch, with GNOME 51**. The installer replaces your GNOME settings and app configs with mine (it saves yours first). AUR packages need `yay` or `paru`. On KDE, don't run it; see [KDE users](docs/kde.md).

**1. Download**

```bash
git clone https://github.com/LincolnSerrao12/Quartz-NyArch.git
cd Quartz-NyArch
```

**2. Preview.** This changes nothing:

```bash
./install.sh --dry-run
```

**3. Install** as your normal user:

```bash
./install.sh
```

**4. Log out and back in.** Then [finish by hand](docs/install.md#2-finish-by-hand): wallpapers, phone and sign-ins.

Want more? Add `--apps`, `--memory`, `--asus` or `--boot`. See [all options](docs/install.md).

## How to use it

| To do this | Do this |
|---|---|
| Change how see-through the current app is | Ctrl+Alt+= or Ctrl+Alt+- (Ctrl+Alt+0 resets) |
| Change the top bar menus | Open one, then use the same keys |
| Open the app menu | Super |
| See your clipboard history | Super+V |
| Take a screenshot | Print or Super+Shift+S |
| Show the desktop | Super+D, or swipe down with three fingers |
| Update your system | Open the update icon in the top bar, then **Update now** |

[All keyboard shortcuts](docs/shortcuts.md)

## Manual

| Page | What's in it |
|---|---|
| [Install](docs/install.md) | Requirements, installer options, what you set up yourself |
| [Extras](docs/extras.md) | Power BI, GPU switching, NVIDIA freeze fix, security, login screen |
| [Keyboard shortcuts](docs/shortcuts.md) | Desktop, kitty, VS Code and games |
| [KDE users](docs/kde.md) | What works on KDE and what to use instead |
| [If something goes wrong](docs/troubleshooting.md) | Getting your old settings back, common fixes |

## Credits

The extensions, themes and icons belong to their authors and keep their own licenses. Power BI runs through [powerbi-linux](https://github.com/cavallaro88/powerbi-linux). The NVIDIA patch is [PR #1542](https://github.com/NVIDIA/open-gpu-kernel-modules/pull/1542).
