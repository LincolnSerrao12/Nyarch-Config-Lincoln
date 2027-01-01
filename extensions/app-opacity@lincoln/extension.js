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
//  - GTK 4 / libadwaita apps: the same, but only pixels of exactly the window background
//    colour (from gtk.css) turn see-through, so pictures and dim text stay solid.
//  - Brave and Chrome: the same for the tab strip and toolbar, whose colours are read from
//    the window itself, so any browser theme works. Web pages stay solid.
//  - Claude desktop: the same for its sidebar and main background, light or dark.
//  - top bar menus, including ArcMenu (Super key): with one open, the same shortcuts change
//    the background of all of them.
//  - other Flatpak apps (Discord, Telegram, OBS...): the background colours found at the
//    left and right edge of the window. Full screen stays solid. RustDesk is left out:
//    its window shows another screen.
//  - ZapZap (WhatsApp) also: the message bubbles, which do not reach the window's edges.
//  - instaCache (Instagram): the page colour at the window edges, and the panels and bubbles,
//    which are fixed steps lighter than it (the page colour itself changes with the post).
//  - every other app (GTK 3, Qt, Wine...): the same edge colours. Full screen stays solid,
//    and so do mpv (video), RustDesk and the desktop icons window.

const BMS_BLUR_ACTOR = 'bms-application-blurred-widget';
const DOCK_UUID = 'dash-to-dock@micxgx.gmail.com';
// Menus, popovers, tooltips and the dock: background at this opacity (percent), text stays
// opaque. Fixed on purpose: no shortcut changes it. Same 10% as VS Code and kitty.
const SMALL_LEVEL = 10;
const GTK_IMPORT = '@import url("transparent-menus.css"); /* app-opacity@lincoln */';
const KEY_EFFECT = 'app-opacity-colorkey';
// All top bar menus share one level, saved in the levels setting under this name.
const TOP_BAR = 'shell:top-bar';
const MENU_STYLE = /\s*background-color: [^;]*\/\* app-opacity \*\/;/g;
// GTK 4 / libadwaita apps: default background opacity (percent), and the background colour
// used when gtk.css does not set one.
const GTK_DEFAULT = 75;
const ADWAITA_BG = '#222226';
const BROWSERS = /^(com\.brave\.Browser|com\.google\.Chrome(Dev)?|google-chrome(-unstable)?|brave-browser|chromium)\.desktop$/;
// A pixel of bare tab strip and one of bare toolbar, from the window's top left corner.
const BROWSER_SAMPLES = [[60, 3], [3, 60]];
const CLAUDE = 'com.anthropic.Claude.desktop';
const ZAPZAP = 'com.rtosta.zapzap';
const INSTACACHE = 'instacache.desktop';
const SOLID = new Set(['com.rustdesk.RustDesk.desktop', 'rustdesk.desktop', 'mpv.desktop']);
const DESKTOP_ICONS = 'com.rastersoft.ding';
// Bare sidebar (left edge) and bare page (right edge, clear of the scrollbar), mid-height.
const claudeSamples = f => [[3, f.height / 2], [f.width - 24, f.height / 2]];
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

// Only pixels that are the key colour (within a few 8-bit steps) show at `level`.
const MATCH_CODE = `
vec4 c = cogl_color_out;
if (c.a > 0.0) {
    vec3 d = abs(c.rgb / c.a - key);
    float m = 1.0 - smoothstep(0.006, 0.016, max(d.r, max(d.g, d.b)));
    cogl_color_out = c * (1.0 - m * (1.0 - level));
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

const MatchEffect = GObject.registerClass(
class MatchEffect extends ColorKeyEffect {
    vfunc_get_static_snippet() {
        return Cogl.Snippet.new(Cogl.SnippetHook.FRAGMENT, KEY_DECL, MATCH_CODE);
    }
});

// Like MATCH_CODE, with the two key colours picked out of the window's own picture.
const BROWSER_DECL = 'uniform vec2 strip;\nuniform vec2 bar;\nuniform float level;\n';
const BROWSER_CODE = `
vec4 c = cogl_color_out;
if (c.a > 0.0) {
    vec3 p = c.rgb / c.a;
    float m = 0.0;
    vec4 k[2];
    k[0] = texture2D(cogl_sampler0, strip);
    k[1] = texture2D(cogl_sampler0, bar);
    for (int i = 0; i < 2; i++) {
        vec3 d = abs(p - k[i].rgb / max(k[i].a, 1e-4));
        m = max(m, 1.0 - smoothstep(0.006, 0.016, max(d.r, max(d.g, d.b))));
    }
    cogl_color_out = c * (1.0 - m * (1.0 - level));
}
`;

const BrowserEffect = GObject.registerClass(
class BrowserEffect extends Clutter.ShaderEffect {
    vfunc_get_static_snippet() {
        return Cogl.Snippet.new(Cogl.SnippetHook.FRAGMENT, BROWSER_DECL, BROWSER_CODE);
    }

    setup(_rgb, level, win) {
        const f = win.get_frame_rect();
        const b = win.get_buffer_rect();
        const points = this.samples?.(f) ?? BROWSER_SAMPLES;
        ['strip', 'bar'].forEach((name, i) => {
            const [x, y] = points[i];
            this.set_uniform_float(name, 2,
                [(f.x - b.x + x) / b.width, (f.y - b.y + y) / b.height]);
        });
        // Full screen has no toolbar: the samples would land on the video.
        const solid = win.is_fullscreen() && (!this.samples || this.solidFullscreen);
        this.set_uniform_float('level', 1, [solid ? 1 : level / 100]);
        this.queue_repaint();
    }
});

const ClaudeEffect = GObject.registerClass(
class ClaudeEffect extends BrowserEffect {
    samples(f) {
        return claudeSamples(f);
    }
});

const FlatpakEffect = GObject.registerClass(
class FlatpakEffect extends ClaudeEffect {
    get solidFullscreen() {
        return true;
    }
});

// WhatsApp Web's dark theme bubbles: received (#242626) and sent (#144d37).
const ZAPZAP_CODE = BROWSER_CODE.replace('    cogl_color_out =', `    vec3 in_ = abs(p - vec3(36.0, 38.0, 38.0) / 255.0);
    vec3 out_ = abs(p - vec3(20.0, 77.0, 55.0) / 255.0);
    m = max(m, 1.0 - smoothstep(0.006, 0.016, max(in_.r, max(in_.g, in_.b))));
    m = max(m, 1.0 - smoothstep(0.006, 0.016, max(out_.r, max(out_.g, out_.b))));
    cogl_color_out =`);

const ZapZapEffect = GObject.registerClass(
class ZapZapEffect extends FlatpakEffect {
    vfunc_get_static_snippet() {
        return Cogl.Snippet.new(Cogl.SnippetHook.FRAGMENT, BROWSER_DECL, ZAPZAP_CODE);
    }
});

// instaCache's panels and message bubbles: the page colour plus 13, 20 or 28 on each channel.
const INSTACACHE_CODE = BROWSER_CODE.replace(
    '        m = max(m, 1.0 - smoothstep(0.006, 0.016, max(d.r, max(d.g, d.b))));\n',
    `        m = max(m, 1.0 - smoothstep(0.006, 0.016, max(d.r, max(d.g, d.b))));
        vec3 base = k[i].rgb / max(k[i].a, 1e-4);
        float steps[3];
        steps[0] = 13.0;
        steps[1] = 20.0;
        steps[2] = 28.0;
        for (int j = 0; j < 3; j++) {
            vec3 e = abs(p - base - vec3(steps[j] / 255.0));
            m = max(m, 1.0 - smoothstep(0.006, 0.016, max(e.r, max(e.g, e.b))));
        }
`);

const InstaCacheEffect = GObject.registerClass(
class InstaCacheEffect extends FlatpakEffect {
    vfunc_get_static_snippet() {
        return Cogl.Snippet.new(Cogl.SnippetHook.FRAGMENT, BROWSER_DECL, INSTACACHE_CODE);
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
        this._gtkKeys = new Map();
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
                Shell.ActionMode.NORMAL | Shell.ActionMode.POPUP, () => this._change(step));
        }

        global.window_manager.connectObject('map', (_wm, actor) => {
            this._setup(actor, true);
            this._blurPopup(actor);
        }, this);
        for (const actor of global.get_window_actors()) {
            this._setup(actor, false);
            this._blurPopup(actor);
        }

        // Other extensions add their top bar items at any time.
        for (const box of [Main.panel._leftBox, Main.panel._centerBox, Main.panel._rightBox])
            box.connectObject('child-added', () => this._watchMenus(), this);
        this._watchMenus();

        this._pinDock();
        this._watchGtkCss();
    }

    disable() {
        for (const name of ['opacity-up', 'opacity-down', 'opacity-reset'])
            Main.wm.removeKeybinding(name);
        global.window_manager.disconnectObject(this);
        for (const box of [Main.panel._leftBox, Main.panel._centerBox, Main.panel._rightBox])
            box.disconnectObject(this);
        for (const menu of this._panelMenus()) {
            menu.disconnectObject(this);
            this._styleMenu(menu, undefined);
        }
        for (const id of this._timeouts)
            GLib.source_remove(id);
        this._timeouts = null;
        for (const actor of global.get_window_actors()) {
            actor.disconnectObject(this);
            actor.meta_window?.disconnectObject(this);
            actor._appOpacityBlur?.destroy();
            delete actor._appOpacityBlur;
            if (actor._appOpacityTouched)
                this._setColorKey(actor, null, 100);
            delete actor._appOpacityTouched;
            delete actor._appOpacityDamage;
        }
        this._gtkKeys = null;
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

    // {rgb, Effect} for apps whose background colour is known, else null.
    _keyColor(win) {
        if (SOLID.has(this._appKey(win)) || win.get_gtk_application_id() === DESKTOP_ICONS)
            return null;
        if (BROWSERS.test(this._appKey(win)))
            return {rgb: null, Effect: BrowserEffect};
        if (this._appKey(win) === CLAUDE)
            return {rgb: null, Effect: ClaudeEffect};
        if (this._appKey(win) === INSTACACHE)
            return {rgb: null, Effect: InstaCacheEffect};
        const rgb = parseHex(this._keyColors[this._appKey(win)]);
        if (rgb)
            return {rgb, Effect: ColorKeyEffect};
        return this._flatpakKey(win) ?? this._gtkKey(win) ??
            {rgb: null, Effect: FlatpakEffect};
    }

    // Flatpak apps that do not use libadwaita ignore gtk.css colours (Electron may load GTK 4
    // anyway), so theirs are read from the window.
    _flatpakKey(win) {
        const id = win.get_sandboxed_app_id();
        if (!id || this._appKey(win) !== `${id}.desktop` ||
            this._read(`/proc/${win.get_pid()}/maps`).includes('libadwaita-1.so'))
            return null;
        return {rgb: null, Effect: id === ZAPZAP ? ZapZapEffect : FlatpakEffect};
    }

    // Read once per process: an app keeps the colours gtk.css had when it started.
    _gtkKey(win) {
        const pid = win.get_pid();
        if (!this._gtkKeys.has(pid)) {
            const gtk4 = this._read(`/proc/${pid}/maps`).includes('libgtk-4.so');
            const css = this._read(`${GLib.get_user_config_dir()}/gtk-4.0/gtk.css`);
            const hex = /@define-color\s+window_bg_color\s+(#[0-9a-f]{6})/i.exec(css)?.[1];
            this._gtkKeys.set(pid,
                gtk4 ? {rgb: parseHex(hex ?? ADWAITA_BG), Effect: MatchEffect} : null);
        }
        return this._gtkKeys.get(pid);
    }

    _read(path) {
        try {
            return new TextDecoder().decode(GLib.file_get_contents(path)[1]);
        } catch {
            return '';
        }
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
        if (this._isKitty(win))
            return this._settings.get_int('kitty-default');
        const effect = this._keyColor(win)?.Effect;
        return [MatchEffect, BrowserEffect, ClaudeEffect, FlatpakEffect, ZapZapEffect,
            InstaCacheEffect].includes(effect) ? GTK_DEFAULT : 100;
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
                this._keyChild(child, key, this._level(win), win);
        }, this);
        // Sample points depend on the window's size.
        if (this._keyColor(win)?.rgb === null) {
            win.connectObject('size-changed',
                () => this._apply(win, this._level(win), 1), this);
        }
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

    _panelMenus() {
        // ArcMenu keeps its menu in arcMenu, not menu.
        return Object.values(Main.panel.statusArea)
            .map(item => item?.arcMenu ?? item?.menu).filter(m => m?.box);
    }

    _watchMenus() {
        for (const menu of this._panelMenus()) {
            menu.disconnectObject(this);
            menu.connectObject('open-state-changed', (_m, open) => {
                if (open)
                    this._styleMenu(menu, this._levels[TOP_BAR]);
            }, this);
            this._styleMenu(menu, this._levels[TOP_BAR]);
        }
    }

    // Background only: text and icons stay opaque. No level: the theme's own look.
    _styleMenu(menu, level) {
        const old = menu.box.get_style() ?? '';
        let style = old.replace(MENU_STYLE, '');
        if (level !== undefined) {
            // Each menu keeps its own theme colour: read it without our override.
            if (style !== old)
                menu.box.set_style(style || null);
            const {red, green, blue} = menu.box.get_theme_node().get_background_color();
            if (style.trim() && !style.trimEnd().endsWith(';'))
                style += ';';
            style += ` background-color: rgba(${red}, ${green}, ${blue}, ${level / 100}) /* app-opacity */;`;
        }
        if (style !== (menu.box.get_style() ?? ''))
            menu.box.set_style(style || null);
    }

    _changeMenus(menu, step) {
        const s = this._settings.get_int('step');
        const min = this._settings.get_int('minimum');
        if (step === 0) {
            delete this._levels[TOP_BAR];
        } else {
            const shown = menu.box.get_theme_node().get_background_color().alpha / 2.55;
            const level = (this._levels[TOP_BAR] ?? shown) + step * s;
            this._levels[TOP_BAR] = Math.max(min, Math.min(100, Math.round(level / s) * s));
        }
        this._settings.set_string('levels', JSON.stringify(this._levels));
        for (const m of this._panelMenus())
            this._styleMenu(m, this._levels[TOP_BAR]);
        const level = this._levels[TOP_BAR];
        if (level === undefined)
            this._osd('Top bar menus: default', null);
        else
            this._osd(`Top bar menus: ${level}%`, level / 100);
    }

    _change(step) {
        const menu = this._panelMenus().find(m => m.isOpen);
        if (menu) {
            this._changeMenus(menu, step);
            return;
        }
        if (Main.actionMode !== Shell.ActionMode.NORMAL)
            return;
        const win = global.display.focus_window;
        if (!win)
            return;
        const key = this._appKey(win);
        if (!key)
            return;
        if (!this._isKitty(win) && !this._keyColor(win)) {
            this._osd(`${this._appName(win)}: stays solid`, 1);
            return;
        }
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

    }

    _keyChild(child, key, level, win) {
        let effect = child.get_effect(KEY_EFFECT);
        if (!key || level >= 100) {
            if (effect)
                child.remove_effect(effect);
            return;
        }
        if (!effect) {
            effect = new key.Effect();
            child.add_effect_with_name(KEY_EFFECT, effect);
        }
        effect.setup(key.rgb, level, win);
    }

    _setColorKey(actor, key, level) {
        if (!actor)
            return;
        for (const child of actor.get_children()) {
            if (child.name !== BMS_BLUR_ACTOR)
                this._keyChild(child, key, level, actor.meta_window);
        }
        // The effect renders the window offscreen and keeps that copy. When the app
        // redraws only part of itself (VS Code resizing its terminal), repaint the whole
        // copy, or old text and highlights stay on screen.
        if (key && !actor._appOpacityDamage) {
            actor._appOpacityDamage = true;
            actor.connectObject('damaged', () => {
                for (const child of actor.get_children())
                    child.get_effect(KEY_EFFECT)?.queue_repaint();
            }, this);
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
        // Own checkerboard icon, so it is not mistaken for Night Light or dark mode.
        const icon = Gio.icon_new_for_string(`${this.path}/icons/app-opacity-symbolic.svg`);
        const osd = Main.osdWindowManager;
        if (osd.showAll)
            osd.showAll(icon, label, fraction, 1);
        else
            osd.show(-1, icon, label, fraction, 1);
    }
}
