# app-opacity@lincoln: change log and how to revert

A local GNOME Shell extension (written for this machine). Ctrl+Alt+= / - / 0 change
the focused app's transparency. The level is saved per app in gsettings `levels`.

## How each app is handled
| App | Method | Text |
|---|---|---|
| kitty | `kitty @ set-background-opacity` over remote control | opaque |
| apps in `key-colors` (VS Code) | colour-key shader (`ColorKeyEffect`) | opaque |
| GTK 4 / libadwaita apps | shader on the `window_bg_color` pixels only, default 75% | opaque |
| Claude desktop | shader on the sidebar and page colours read from the window, default 75% | opaque |
| instaCache | shader on the page colour at the window edges and its lighter panel and bubble shades, default 75% | opaque |
| other Flatpak apps (not RustDesk) | shader on the colours at the left and right window edge, default 75% | opaque |
| every other app (GTK 3, Qt, Wine) | shader on the colours at the left and right window edge, default 75%, solid when full screen | opaque |
| mpv, RustDesk, desktop icons | left solid | opaque |

## Change 2026-12-01 (late night): radius 20 blur everywhere
Top bar, overview, Shell menus/popups (quick settings, calendar, notifications, OSDs), app folders
and window list now use `pipeline_light_apps` (radius 20, brightness 0.7) for `pipeline` and
`pipeline-dark` (were `pipeline_default` radius 30, app folders/window list radius 60).
Corner-radius settings untouched, so the blur stays cut to rounded shapes. Dock blur still off.
Revert: `dconf load /org/gnome/shell/extensions/blur-my-shell/ < blur-my-shell.bak-before-blur20-all`.

## Change 2026-12-01 (night, later): dock blur off
The dock's 10% background looked solid because Blur my Shell drew a darkened blurred wallpaper
behind it. `blur-my-shell/dash-to-dock/blur` is now `false`, so the dock is plain see-through.
Revert: `dconf write /org/gnome/shell/extensions/blur-my-shell/dash-to-dock/blur true`.

## Change 2026-12-01 (night): less blur behind VS Code, kitty and the dock
New Blur my Shell pipeline `pipeline_light_apps` (blur radius 10, brightness 0.7; user settled on radius 20 the same night), set as
`applications/pipeline` and `dash-to-dock/pipeline` (both were `pipeline_default`, radius 30).
Panel/overview still use `pipeline_default`. GTK menus follow the applications pipeline, so
they get the lighter blur too. Tweak the strength in Blur my Shell prefs > Pipelines.
Revert: `dconf load /org/gnome/shell/extensions/blur-my-shell/ < blur-my-shell.bak-before-lessblur`.

## Change 2026-12-01 (evening): rounded blur behind GTK menus
The rectangular blur showed square corners outside the rounded menus. GTK/app menus are now
blurred by Blur my Shell's app-menu blur (`applications/blur-menus=true`), which is cut to the
menu's own shape. `_blurPopup` in `extension.js` asks it directly for every popup (by itself
it only does whitelisted apps); tooltips and anything it can't do keep the old rectangle blur.
Blur strength is Blur my Shell's `applications` pipeline (radius 30, brightness 0.6).
Revert: `cp extension.js.bak-before-round extension.js`,
`dconf load /org/gnome/shell/extensions/blur-my-shell/ < blur-my-shell.bak-before-round`. Log out and back in.

## Change 2026-12-01 (later): glassy popups, less blur — REVERTED same day (back to radius 30 blur)
- Shell menus: new Blur my Shell pipeline `pipeline_glass_popup` (blur radius 8, brightness 0.88),
  set as the popup `pipeline` / `pipeline-dark` (was `pipeline_default`, radius 30).
- GTK popups: `POPUP_BLUR` in `extension.js` is now radius 8, brightness 0.88.
- Glass edge: 1px white border (22%), inset top highlight and a faint white sheen gradient,
  in `stylesheet.css` and both `~/.config/gtk-{3,4}.0/transparent-menus.css`.
Revert: `cp extension.js.bak-before-glass extension.js; cp stylesheet.css.bak-before-glass stylesheet.css`,
`cp gtk3.css.bak-before-glass ~/.config/gtk-3.0/transparent-menus.css`,
`cp gtk4.css.bak-before-glass ~/.config/gtk-4.0/transparent-menus.css`,
`dconf load /org/gnome/shell/extensions/blur-my-shell/ < blur-my-shell.bak-before-glass`. Then log out and back in.

## Change 2026-12-01: blur behind the 10% menus
So text stays readable on the fixed 10% background:
- GTK menus, popovers and tooltips (popup windows): the extension puts a `Shell.BlurEffect`
  (background mode, radius 30, brightness 0.7) under each one, sized to the visible menu
  (frame rect, shadow excluded). Settings: `POPUP_BLUR` / `POPUP_TYPES` in `extension.js`.
  The blur is a rectangle, so a menu's rounded corners have a few blurred pixels just outside them.
- GNOME Shell menus and the dock are already blurred by Blur my Shell (`popup` blur-menus,
  `dash-to-dock` blur), so nothing was added for them.
Revert: `cp extension.js.bak-before-blur extension.js`, then log out and back in.

## Change 2026-11-30: menus, popovers, tooltips and the dock fixed at 10%
Small UI is fixed at a 10% background (text stays opaque), like VS Code and kitty.
There is no shortcut for it: change `SMALL_LEVEL` / the 0.10 values by hand if ever needed.
- GNOME Shell menus (top bar, dock right-click, quick settings, calendar): `stylesheet.css`.
- GTK 3/4 apps (desktop right-click menu, Files, any app's context menus, popovers, tooltips):
  `~/.config/gtk-{3,4}.0/transparent-menus.css`, imported from `gtk.css`. Material You
  rewrites `gtk.css` on wallpaper change; the extension puts the `@import` line back.
  Apps pick it up when restarted.
- Dock: the hover + Ctrl+Alt+=/- dock control is removed. Dash to Dock is pinned to
  `transparency-mode=FIXED`, `background-opacity=0.10` (re-applied if changed in its prefs).
- Not covered: apps that draw their own menus (Electron, Firefox, Chrome).
Revert: `cp extension.js.bak-before-menus extension.js; rm stylesheet.css`,
`dconf load /org/gnome/shell/extensions/dash-to-dock/ < dash-to-dock-settings.bak-before-menus`,
`rm ~/.config/gtk-{3,4}.0/transparent-menus.css` and delete the `@import` first line of both
`gtk.css` files. Then log out and back in.

## Change 2026-11-29: the dock (superseded 2026-11-30) (Dash to Dock)
With the mouse **over the dock**, Ctrl+Alt+= / - / 0 change the dock's background
instead of the focused app (the dock never takes focus). Reset = 80%.
The value is written to Dash to Dock's own settings: `background-opacity`, plus
`customize-alphas=true`, `max-alpha` = level, `min-alpha` = level/4 (DYNAMIC mode).
Revert: `cp extension.js.bak-before-dock extension.js` and
`dconf load /org/gnome/shell/extensions/dash-to-dock/ < dash-to-dock-settings.bak-before-dock`,
then log out and back in.

## Change 2026-11-28: VS Code background-only transparency (colour key)
What changed:
- `extension.js`: added `ColorKeyEffect` (a Clutter.ShaderEffect, "colour to alpha").
  Pixels in the key colour (the theme background) become `level`% opaque. Text and
  icons stay fully opaque, and anti-aliased edges un-blend exactly, like kitty.
- Schema: new key `key-colors` (JSON: app id -> #rrggbb), default
  `{"com.visualstudio.code.desktop":"#002451"}` (the Tomorrow Night Blue editor background).
- Darker panels (sidebar #001c40, status bar) become a partly see-through dark tint.

If you change the VS Code theme, set the new editor background colour:
    gsettings --schemadir ~/.local/share/gnome-shell/extensions/app-opacity@lincoln/schemas \
      set org.gnome.shell.extensions.app-opacity key-colors '{"com.visualstudio.code.desktop":"#RRGGBB"}'
To make VS Code fade as a whole window again, without a revert, set `key-colors` to `'{}'`.

### Full revert
    cd ~/.local/share/gnome-shell/extensions/app-opacity@lincoln
    cp extension.js.pre-colorkey extension.js
    # optional: remove the <key name="key-colors"> line from schemas/*.gschema.xml, then:
    glib-compile-schemas schemas/
Then log out and back in (Wayland caches extension code).

## Earlier history
- A brightness-keyed shader for VS Code was tried and rejected ("not the way I wanted").
- The old `~/.local/bin/code-opacity` shortcuts were replaced by this extension.
- The Blur my Shell applications opacity is set to 255, so it only blurs.
- Debug: `journalctl --user -b -g app-opacity` / `journalctl -b /usr/bin/gnome-shell | grep -i app-opacity`

## Change 2026-12-24: menus, popovers and tooltips at 70%
Text was unreadable over light windows at 10%. GTK and Shell menus are now 0.70 (no text shadow on Shell menus); the dock stays at 10%.

## Change 2026-12-26: top bar menus are adjustable
Open any top bar menu and press Ctrl+Alt+= / Ctrl+Alt+- (up to fully opaque), Ctrl+Alt+0 for the default. All top bar menus follow, and only the background changes.
The ArcMenu (Super key) menu is included and keeps its own colour.
