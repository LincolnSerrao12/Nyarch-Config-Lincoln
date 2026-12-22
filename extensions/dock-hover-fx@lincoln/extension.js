// Dock Hover FX: 3D "pop-out" hover effect for Dash to Dock icons.
//
// On hover, the icon is drawn by an overlay that sits just above the dock: a stack of
// darkened copies of the icon forms a solid extruded side, a blurred copy behind it
// glows in the icon's own colours, and the top copy lifts off the dock and grows.
// The real icon is made invisible meanwhile, and restored when the pointer leaves.
// Nothing in Dash to Dock is modified; disabling this extension removes everything.

import Clutter from 'gi://Clutter';
import GObject from 'gi://GObject';
import Graphene from 'gi://Graphene';
import Shell from 'gi://Shell';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import {Extension} from 'resource:///org/gnome/shell/extensions/extension.js';

// ---- Tweak the look here --------------------------------------------------------------
const DEPTH = 6;            // px: thickness of the extruded side
const LAYERS = 12;          // copies used to build the side (more = smoother)
const LIFT = 8;             // px: how far the icon rises off the dock
const SCALE = 1.12;         // how much the icon grows
const SIDE_DARKEN = -0.45;  // brightness of the side right under the face (-1..0)
const BACK_DARKEN = -0.70;  // brightness of the far end of the side (-1..0)
const FACE_BRIGHTEN = 0.06; // makes the top face look lit (0 = off)
const GLOW_OPACITY = 110;   // 0..255, 0 = no glow
const GLOW_RADIUS = 18;     // px: blur radius of the glow
const IN_MS = 220;
const OUT_MS = 220;
// Smooth decelerating curve, no bounce or overshoot.
const EASE_IN = Clutter.AnimationMode.EASE_OUT_CUBIC;
const EASE_OUT = Clutter.AnimationMode.EASE_OUT_CUBIC;
// ---------------------------------------------------------------------------------------

const DOCK_NAME = 'dashtodockContainer';
// Direction the side extends towards (into the dock); the icon lifts the opposite way.
const SIDE_DIR = {bottom: [0, 1], top: [0, -1], left: [-1, 0], right: [1, 0]};

export default class DockHoverFx extends Extension {
    enable() {
        this._hooked = new Set();   // actors we connected to
        this._active = new Map();   // hover source -> effect state

        const ui = Main.layoutManager.uiGroup;
        ui.get_children().forEach(a => this._maybeDock(a));
        ui.connectObject('child-added', (_ui, a) => this._maybeDock(a), this);
    }

    disable() {
        Main.layoutManager.uiGroup.disconnectObject(this);
        for (const source of [...this._active.keys()])
            this._finish(source);
        for (const a of this._hooked)
            a.disconnectObject(this);
        this._hooked = null;
        this._active = null;
    }

    _track(actor) {
        if (this._hooked.has(actor))
            return false;
        this._hooked.add(actor);
        actor.connectObject('destroy', () => {
            this._finish(actor);
            this._hooked?.delete(actor);
        }, this);
        return true;
    }

    _maybeDock(container) {
        if (container.name !== DOCK_NAME)
            return;
        const dash = container.dash;
        const box = dash?._box;
        if (!box || !this._track(box))
            return;

        box.get_children().forEach(item => this._maybeItem(container, item));
        box.connectObject('child-added', (_b, item) => this._maybeItem(container, item), this);

        // The "Show Applications" button lives outside the icon box.
        const showApps = dash._showAppsIcon;
        if (showApps?.toggleButton && showApps.icon?._iconBin)
            this._hookIcon(container, showApps.toggleButton, showApps.icon._iconBin);
    }

    _maybeItem(container, item) {
        const appIcon = item.child;
        const iconBin = appIcon?.icon?._iconBin;
        if (!iconBin)
            return;  // separators, placeholders
        this._hookIcon(container, appIcon, iconBin);
    }

    _hookIcon(container, source, iconBin) {
        if (!this._track(source))
            return;
        source.connectObject('notify::hover', () => {
            if (source.hover && !this._busy(source))
                this._start(container, source, iconBin);
            else
                this._end(source);
        }, this);
        // Don't draw over the right-click menu or while dragging.
        if (GObject.signal_lookup('menu-state-changed', source.constructor.$gtype))
            source.connectObject('menu-state-changed', (_s, open) => {
                if (open)
                    this._finish(source);
            }, this);
        source._draggable?.connectObject('drag-begin', () => this._finish(source), this);
        if (source._draggable)
            this._hooked.add(source._draggable);
    }

    _busy(source) {
        return source._menu?.isOpen || source._draggable?._dragState > 0;
    }

    _start(container, source, iconBin) {
        const existing = this._active.get(source);
        if (existing) {
            // Pointer came back while the effect was fading out: grow again.
            this._animateIn(existing);
            return;
        }

        const [x, y] = iconBin.get_transformed_position();
        const [w, h] = iconBin.get_transformed_size();
        if (!w || !h)
            return;

        const side = ['bottom', 'top', 'left', 'right'].find(s => container.has_style_class_name(s)) ?? 'bottom';
        const [dx, dy] = SIDE_DIR[side];

        const fx = new Clutter.Actor({
            x, y, width: w, height: h,
            reactive: false,
            pivot_point: new Graphene.Point({x: 0.5, y: 0.5}),
        });

        const makeCopy = () => new Clutter.Clone({source: iconBin, width: w, height: h});

        // Glow: a blurred copy of the icon behind everything.
        let glow = null;
        if (GLOW_OPACITY > 0 && Shell.BlurEffect) {
            try {
                glow = makeCopy();
                glow.set_pivot_point(0.5, 0.5);
                glow.add_effect(new Shell.BlurEffect({radius: GLOW_RADIUS, brightness: 1.0, mode: Shell.BlurMode.ACTOR}));
                glow.opacity = 0;
                fx.add_child(glow);
            } catch (e) {
                glow?.destroy();
                glow = null;
            }
        }

        // Side: darkened copies stepping away from the face, back-most first.
        const layers = [];
        for (let i = LAYERS; i >= 1; i--) {
            const t = i / LAYERS;
            const layer = makeCopy();
            const shade = new Clutter.BrightnessContrastEffect();
            const b = SIDE_DARKEN + (BACK_DARKEN - SIDE_DARKEN) * t;
            shade.set_brightness_full(b, b, b);
            layer.add_effect(shade);
            layer._step = i * DEPTH / LAYERS;
            fx.add_child(layer);
            layers.push(layer);
        }

        // Face: the icon itself, slightly brightened.
        const face = makeCopy();
        if (FACE_BRIGHTEN) {
            const lit = new Clutter.BrightnessContrastEffect();
            lit.set_brightness(FACE_BRIGHTEN);
            face.add_effect(lit);
        }
        fx.add_child(face);

        // Just above the dock, so the dock's own tooltips and menus stay on top.
        const ui = Main.layoutManager.uiGroup;
        if (container.get_parent() === ui)
            ui.insert_child_above(fx, container);
        else
            ui.add_child(fx);

        iconBin.opacity = 0;

        const state = {fx, glow, layers, iconBin, dx, dy, ending: false};
        this._active.set(source, state);
        this._animateIn(state);
    }

    _animateIn(state) {
        state.ending = false;
        const {fx, glow, layers, dx, dy} = state;
        const mode = EASE_IN;

        fx.remove_all_transitions();
        fx.ease({
            scale_x: SCALE, scale_y: SCALE,
            translation_x: -dx * LIFT, translation_y: -dy * LIFT,
            duration: IN_MS, mode,
        });
        for (const layer of layers) {
            layer.remove_all_transitions();
            // Divide by SCALE so the side keeps its real thickness after the stack grows.
            layer.ease({
                translation_x: dx * layer._step / SCALE,
                translation_y: dy * layer._step / SCALE,
                duration: IN_MS, mode,
            });
        }
        if (glow) {
            glow.remove_all_transitions();
            glow.ease({
                opacity: GLOW_OPACITY, scale_x: 1.08, scale_y: 1.08,
                duration: IN_MS, mode,
            });
        }
    }

    _end(source) {
        const state = this._active.get(source);
        if (!state || state.ending)
            return;
        state.ending = true;
        const {fx, glow, layers} = state;
        const mode = EASE_OUT;

        for (const layer of layers) {
            layer.remove_all_transitions();
            layer.ease({translation_x: 0, translation_y: 0, duration: OUT_MS, mode});
        }
        if (glow) {
            glow.remove_all_transitions();
            glow.ease({opacity: 0, scale_x: 1, scale_y: 1, duration: OUT_MS, mode});
        }
        fx.remove_all_transitions();
        fx.ease({
            scale_x: 1, scale_y: 1, translation_x: 0, translation_y: 0,
            duration: OUT_MS, mode,
            onStopped: finished => {
                if (finished && state.ending)
                    this._finish(source);
            },
        });
    }

    // Remove the overlay immediately and show the real icon again.
    _finish(source) {
        const state = this._active?.get(source);
        if (!state)
            return;
        this._active.delete(source);
        try {
            state.iconBin.opacity = 255;
        } catch (e) {
            // icon already destroyed
        }
        state.fx.remove_all_transitions();
        state.fx.destroy();
    }
}
