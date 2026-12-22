import Clutter from 'gi://Clutter';
import Cogl from 'gi://Cogl';
import GObject from 'gi://GObject';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Meta from 'gi://Meta';
import Shell from 'gi://Shell';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import {Extension} from 'resource:///org/gnome/shell/extensions/extension.js';

// One set of shortcuts for the transparency of whatever app is focused:
//   Ctrl+Alt+=  more opaque     Ctrl+Alt+-  more transparent     Ctrl+Alt+0  reset
// The level is remembered per app and applied to its new windows.
//  - kitty: real background opacity over kitty remote control (text stays crisp).
//  - apps listed in the key-colors setting (VS Code): only their theme's background
//    colour turns see-through, by "colour to alpha" (the GIMP filter). Text and icons
//    stay fully opaque, the way kitty's background_opacity works.
//  - everything else (VS Code, Console, ...): the window's surface opacity. Blur my
//    Shell's blur actor is left alone, so whitelisted apps keep the blur behind them.

const BMS_BLUR_ACTOR = 'bms-application-blurred-widget';
const DOCK_UUID = 'dash-to-dock@micxgx.gmail.com';
// Menus, popovers, tooltips and the dock: background at this opacity (percent), text stays
// opaque. Fixed on purpose: no shortcut changes it. Same 10% as VS Code and kitty.
const SMALL_LEVEL = 10;
const GTK_IMPORT = '@import url("transparent-menus.css"); /* app-opacity@lincoln */';
const KEY_EFFECT = 'app-opacity-colorkey';
// GTK menus, popovers and tooltips (separate popup windows, which Blur my Shell does not
// reach): a blurred, slightly darkened copy of what is behind them, so text stays readable
// at the 10% background. Shell menus and the dock are blurred by Blur my Shell itself.
const POPUP_BLUR_ACTOR = 'app-opacity-popup-blur';
const POPUP_BLUR = {radius: 30, brightness: 0.7};
const POPUP_TYPES = new Set([
    Meta.WindowType.DROPDOWN_MENU, Meta.WindowType.POPUP_MENU, Meta.WindowType.MENU,
    Meta.WindowType.TOOLTIP, Meta.WindowType.COMBO,
]);

// Splits each pixel into "key colour" + an opaque foreground on top (the least
// foreground alpha that explains the pixel), then shows the key colour at `level`.
// Pixels far from the key (text) are untouched; anti-aliased edges un-blend exactly.
const KEY_DECL = 'uniform vec3 key;\nuniform float level;\n';
const KEY_CODE = `
vec4 c = cogl_color_out;
if (c.a > 0.0) {
    vec3 p = c.rgb / c.a;
    vec3 d = p - key;
    vec3 aa = max(max(d, 0.0) / max(vec3(1.0) - key, vec3(1e-4)),
                  max(-d, 0.0) / max(key, vec3(1e-4)));
    float a = clamp(max(aa.r, max(aa.g, aa.b)), 0.0, 1.0);
    float t = (1.0 - a) * (1.0 - level);
    cogl_color_out = vec4((p - key * t) * c.a, (1.0 - t) * c.a);
}
`;

const ColorKeyEffect = GObject.registerClass(
class ColorKeyEffect extends Clutter.ShaderEffect {
    vfunc_get_static_snippet() {
        return Cogl.Snippet.new(Cogl.SnippetHook.FRAGMENT, KEY_DECL, KEY_CODE);
    }

    setup(rgb, level) {
        this.set_uniform_float('key', 3, rgb);
        this.set_uniform_float('level', 1, [level / 100]);
        this.queue_repaint();
    }
});

function parseHex(hex) {
    const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex || '');
    return m ? m.slice(1).map(x => parseInt(x, 16) / 255) : null;
}

export default class AppOpacity extends Extension {
    enable() {
        this._settings = this.getSettings();
        this._tracker = Shell.WindowTracker.get_default();
        this._timeouts = new Set();
        try {
            this._levels = JSON.parse(this._settings.get_string('levels'));
        } catch {
            this._levels = {};
        }
        try {
            this._keyColors = JSON.parse(this._settings.get_string('key-colors'));
        } catch {
            this._keyColors = {};
        }

        for (const [name, step] of [['opacity-up', 1], ['opacity-down', -1], ['opacity-reset', 0]]) {
            Main.wm.addKeybinding(name, this._settings, Meta.KeyBindingFlags.NONE,
                Shell.ActionMode.NORMAL, () => this._change(step));
        }

        global.window_manager.connectObject('map', (_wm, actor) => {
            this._setup(actor, true);
            this._blurPopup(actor);
        }, this);
        for (const actor of global.get_window_actors()) {
            this._setup(actor, false);
            this._blurPopup(actor);
        }

        this._pinDock();
        this._watchGtkCss();
    }

    disable() {
        for (const name of ['opacity-up', 'opacity-down', 'opacity-reset'])
            Main.wm.removeKeybinding(name);
        global.window_manager.disconnectObject(this);
        for (const id of this._timeouts)
            GLib.source_remove(id);
        this._timeouts = null;
        for (const actor of global.get_window_actors()) {
            actor.disconnectObject(this);
            actor.meta_window?.disconnectObject(this);
            actor._appOpacityBlur?.destroy();
            delete actor._appOpacityBlur;
            if (actor._appOpacityTouched) {
                this._setSurfaceOpacity(actor, 100);
                this._setColorKey(actor, null, 100);
            }
            delete actor._appOpacityTouched;
            delete actor._appOpacityDamage;
        }
        this._settings = null;
        this._tracker = null;
        this._levels = null;
        this._keyColors = null;
        this._dock?.disconnectObject(this);
        this._dock = undefined;
        for (const mon of this._monitors ?? [])
            mon.cancel();
        this._monitors = null;
    }

    _keyColor(win) {
        return parseHex(this._keyColors[this._appKey(win)]);
    }

    _appKey(win) {
        const app = this._tracker.get_window_app(win);
        return app?.get_id() || win.get_wm_class() || null;
    }

    _isKitty(win) {
        return (win.get_wm_class() || '').toLowerCase() === 'kitty';
    }

    _appName(win) {
        return this._tracker.get_window_app(win)?.get_name() || win.get_wm_class() || 'Window';
    }

    _default(win) {
        return this._isKitty(win) ? this._settings.get_int('kitty-default') : 100;
    }

    _level(win) {
        const key = this._appKey(win);
        return key && key in this._levels ? this._levels[key] : this._default(win);
    }

    _setup(actor, isNew) {
        const win = actor.meta_window;
        if (!win || win.get_window_type() !== Meta.WindowType.NORMAL)
            return;
        // Surfaces can be replaced while a window lives: re-apply to new children.
        actor.connectObject('child-added', (_a, child) => {
            if (child.name === BMS_BLUR_ACTOR || this._isKitty(win) || !actor._appOpacityTouched)
                return;
            const key = this._keyColor(win);
            if (key)
                this._keyChild(child, key, this._level(win));
            else
                child.opacity = Math.round(this._level(win) * 2.55);
        }, this);
        const level = this._level(win);
        if (level !== this._default(win) || (!this._isKitty(win) && level !== 100))
            this._apply(win, level, isNew ? 12 : 1);
    }

    // A background blur under a popup window's visible part (the frame rect, without the
    // client-side shadow). It sits below the app's surface inside the window actor.
    _blurPopup(actor) {
        const win = actor.meta_window;
        if (!win || actor._appOpacityBlur || !POPUP_TYPES.has(win.get_window_type()))
            return;
        // Menus: let Blur my Shell's app-menu blur do it. It is cut to the menu's own shape,
        // so the rounded corners stay round (a plain blur here is a rectangle). Needs its
        // applications/blur-menus on; it only blurs menus of whitelisted apps by itself, so
        // it is asked directly for every other one. Tooltips etc. fall through to the old blur.
        const bmsMenus = global.blur_my_shell?._applications_blur?.menus;
        if (bmsMenus?.windows instanceof Map && bmsMenus.windows.has(win)) {
            if (bmsMenus.windows.get(win))
                return;
            try {
                bmsMenus.blur(win);
                if (bmsMenus.windows.get(win))
                    return;
            } catch (e) {
                console.warn(`app-opacity: Blur my Shell menu blur failed: ${e}`);
            }
        }
        const blur = new Clutter.Actor({name: POPUP_BLUR_ACTOR, reactive: false});
        blur.add_effect(new Shell.BlurEffect({mode: Shell.BlurMode.BACKGROUND, ...POPUP_BLUR}));
        actor.insert_child_below(blur, null);
        actor._appOpacityBlur = blur;
        const place = () => {
            const f = win.get_frame_rect();
            const b = win.get_buffer_rect();
            blur.set_position(f.x - b.x, f.y - b.y);
            blur.set_size(f.width, f.height);
        };
        place();
        win.connectObject('size-changed', place, 'position-changed', place, this);
        actor.connectObject('destroy', () => {
            win.disconnectObject(this);
            delete actor._appOpacityBlur;
        }, this);
    }

    // Dash to Dock background: fixed, not adjustable. Re-applied if anything changes it.
    _pinDock() {
        const dock = this._dockSettings();
        if (!dock)
            return;
        const want = SMALL_LEVEL / 100;
        const pin = () => {
            if (dock.get_string('transparency-mode') !== 'FIXED')
                dock.set_string('transparency-mode', 'FIXED');
            if (Math.abs(dock.get_double('background-opacity') - want) > 0.001)
                dock.set_double('background-opacity', want);
        };
        pin();
        dock.connectObject('changed::background-opacity', pin,
            'changed::transparency-mode', pin, this);
    }

    _dockSettings() {
        if (this._dock === undefined) {
            this._dock = null;
            const dir = Main.extensionManager.lookup(DOCK_UUID)?.dir;
            const schemas = dir?.get_child('schemas').get_path();
            const source = schemas && GLib.file_test(schemas, GLib.FileTest.IS_DIR)
                ? Gio.SettingsSchemaSource.new_from_directory(schemas,
                    Gio.SettingsSchemaSource.get_default(), false)
                : Gio.SettingsSchemaSource.get_default();
            const schema = source?.lookup('org.gnome.shell.extensions.dash-to-dock', true);
            if (schema)
                this._dock = new Gio.Settings({settings_schema: schema});
        }
        return this._dock;
    }

    // GTK menus/popovers/tooltips: ~/.config/gtk-{3,4}.0/transparent-menus.css, imported from
    // gtk.css. Material You rewrites gtk.css on every wallpaper change, so put the import back.
    _watchGtkCss() {
        this._monitors = [];
        for (const ver of ['gtk-3.0', 'gtk-4.0']) {
            const file = Gio.File.new_for_path(`${GLib.get_user_config_dir()}/${ver}/gtk.css`);
            this._ensureImport(file);
            const mon = file.get_parent().monitor_directory(Gio.FileMonitorFlags.NONE, null);
            mon.connect('changed', (_m, f, _o, ev) => {
                if (f.get_basename() === 'gtk.css' &&
                    (ev === Gio.FileMonitorEvent.CHANGES_DONE_HINT || ev === Gio.FileMonitorEvent.CREATED))
                    this._ensureImport(file);
            });
            this._monitors.push(mon);
        }
    }

    _ensureImport(file) {
        try {
            let text = '';
            if (file.query_exists(null))
                text = new TextDecoder().decode(file.load_contents(null)[1]);
            if (text.includes(GTK_IMPORT))
                return;
            file.replace_contents(new TextEncoder().encode(`${GTK_IMPORT}\n${text}`),
                null, false, Gio.FileCreateFlags.NONE, null);
        } catch (e) {
            console.warn(`app-opacity: could not update ${file.get_path()}: ${e.message}`);
        }
    }

    _change(step) {
        const win = global.display.focus_window;
        if (!win)
            return;
        const key = this._appKey(win);
        if (!key)
            return;
        const s = this._settings.get_int('step');
        const min = this._settings.get_int('minimum');
        let level = step === 0 ? this._default(win) : this._level(win) + step * s;
        level = Math.max(min, Math.min(100, Math.round(level / s) * s));

        if (level === this._default(win))
            delete this._levels[key];
        else
            this._levels[key] = level;
        this._settings.set_string('levels', JSON.stringify(this._levels));

        // Every window of the same app follows.
        for (const actor of global.get_window_actors()) {
            if (actor.meta_window && this._appKey(actor.meta_window) === key)
                this._apply(actor.meta_window, level, 1);
        }
        this._osd(`${this._appName(win)}: ${level}%`, level / 100);
    }

    _apply(win, level, tries) {
        if (this._isKitty(win))
            this._kitty(win.get_pid(), level, tries);
        else if (this._keyColor(win))
            this._setColorKey(win.get_compositor_private(), this._keyColor(win), level);
        else
            this._setSurfaceOpacity(win.get_compositor_private(), level);
    }

    _keyChild(child, rgb, level) {
        let effect = child.get_effect(KEY_EFFECT);
        if (!rgb || level >= 100) {
            if (effect)
                child.remove_effect(effect);
            return;
        }
        if (!effect) {
            effect = new ColorKeyEffect();
            child.add_effect_with_name(KEY_EFFECT, effect);
        }
        effect.setup(rgb, level);
    }

    _setColorKey(actor, rgb, level) {
        if (!actor)
            return;
        for (const child of actor.get_children()) {
            if (child.name !== BMS_BLUR_ACTOR)
                this._keyChild(child, rgb, level);
        }
        // The effect renders the window offscreen and keeps that copy. When the app
        // redraws only part of itself (VS Code resizing its terminal), repaint the whole
        // copy, or old text and highlights stay on screen.
        if (rgb && !actor._appOpacityDamage) {
            actor._appOpacityDamage = true;
            actor.connectObject('damaged', () => {
                for (const child of actor.get_children())
                    child.get_effect(KEY_EFFECT)?.queue_repaint();
            }, this);
        }
        actor._appOpacityTouched = level !== 100;
    }

    _setSurfaceOpacity(actor, level) {
        if (!actor)
            return;
        const value = Math.round(level * 2.55);
        for (const child of actor.get_children()) {
            if (child.name !== BMS_BLUR_ACTOR)
                child.opacity = value;
        }
        actor._appOpacityTouched = level !== 100;
    }

    // kitty listens on $XDG_RUNTIME_DIR/kitty-<pid> (see kitty.conf). A new window's socket
    // may not be up yet, so retry a few times.
    _kitty(pid, level, tries) {
        if (pid <= 0)
            return;
        const socket = `unix:${GLib.get_user_runtime_dir()}/kitty-${pid}`;
        const argv = ['kitty', '@', '--to', socket,
            'set-background-opacity', '--all', (level / 100).toFixed(2)];
        try {
            const proc = Gio.Subprocess.new(argv,
                Gio.SubprocessFlags.STDOUT_SILENCE | Gio.SubprocessFlags.STDERR_SILENCE);
            proc.wait_check_async(null, (p, res) => {
                let ok = false;
                try {
                    ok = p.wait_check_finish(res);
                } catch {}
                if (!ok && tries > 1 && this._timeouts) {
                    const id = GLib.timeout_add(GLib.PRIORITY_DEFAULT, 250, () => {
                        this._timeouts?.delete(id);
                        this._kitty(pid, level, tries - 1);
                        return GLib.SOURCE_REMOVE;
                    });
                    this._timeouts.add(id);
                }
            });
        } catch (e) {
            console.warn(`app-opacity: kitty remote control failed: ${e.message}`);
        }
    }

    _osd(label, fraction) {
        const icon = Gio.ThemedIcon.new('weather-clear-night-symbolic');
        const osd = Main.osdWindowManager;
        if (osd.showAll)
            osd.showAll(icon, label, fraction, 1);
        else
            osd.show(-1, icon, label, fraction, 1);
    }
}
