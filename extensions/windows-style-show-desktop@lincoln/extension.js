import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import Shell from 'gi://Shell';
import * as AltTab from 'resource:///org/gnome/shell/ui/altTab.js';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import {Extension} from 'resource:///org/gnome/shell/extensions/extension.js';

// Windows 11 style touchpad gestures (outside the overview):
//   3 fingers left/right  -> window switcher (Alt+Tab) that follows the fingers
//   3 or 4 fingers down   -> Super+D (show desktop)
// Everything else goes to GNOME untouched:
//   3/4 fingers up -> overview (Task View), 4 fingers left/right -> workspaces.

const DECIDE_DISTANCE = 16; // same as GNOME's swipe tracker threshold
const SWITCH_STEP = 60;     // horizontal travel per window in the switcher

const Mode = {
    IGNORED: 0,
    PENDING: 1,  // 3+ fingers, direction not known yet
    VERTICAL: 2, // let GNOME have it, check for swipe down at the end
    SWITCHER: 3, // 3-finger horizontal: we own the gesture
};

export default class WindowsStyleTouchpadGestures extends Extension {
    enable() {
        this._settings = this.getSettings();
        this._mode = Mode.IGNORED;
        this._popup = null;
        this._lastKeyTime = 0;
        const seat = global.stage.context.get_backend().get_default_seat();
        this._keyboard = seat.create_virtual_device(Clutter.InputDeviceType.KEYBOARD_DEVICE);
        global.stage.connectObject('captured-event::touchpad', this._onStageEvent.bind(this), this);
    }

    disable() {
        global.stage.disconnectObject(this);
        if (this._idle) {
            GLib.source_remove(this._idle);
            this._idle = 0;
        }
        if (this._popup) {
            this._popup.disconnectObject(this);
            this._popup.fadeAndDestroy();
            this._popup = null;
        }
        this._keyboard = null;
        this._settings = null;
    }

    _key(keyval, state) {
        const t = Math.max(GLib.get_monotonic_time(), this._lastKeyTime + 1);
        this._lastKeyTime = t;
        this._keyboard.notify_keyval(t, keyval, state);
    }

    _pressSuperD() {
        this._key(Clutter.KEY_Super_L, Clutter.KeyState.PRESSED);
        this._key(Clutter.KEY_d, Clutter.KeyState.PRESSED);
        this._key(Clutter.KEY_d, Clutter.KeyState.RELEASED);
        this._key(Clutter.KEY_Super_L, Clutter.KeyState.RELEASED);
    }

    _onStageEvent(_actor, event) {
        if (event.type() !== Clutter.EventType.TOUCHPAD_SWIPE)
            return Clutter.EVENT_PROPAGATE;

        const phase = event.get_gesture_phase();
        if (phase === Clutter.TouchpadGesturePhase.BEGIN) {
            this._endSwitcher(false);
            this._fingers = event.get_touchpad_gesture_finger_count();
            const normal = !Main.overview.visible && Main.actionMode === Shell.ActionMode.NORMAL;
            this._mode = normal && this._fingers >= 3 ? Mode.PENDING : Mode.IGNORED;
            this._dx = 0;
            this._dy = 0;
            return Clutter.EVENT_PROPAGATE;
        }

        if (this._mode === Mode.SWITCHER)
            return this._onSwitcherEvent(event);
        if (this._mode === Mode.IGNORED)
            return Clutter.EVENT_PROPAGATE;

        const ending = phase === Clutter.TouchpadGesturePhase.END ||
            phase === Clutter.TouchpadGesturePhase.CANCEL;
        if (!ending) {
            const [dx, dy] = event.get_gesture_motion_delta_unaccelerated();
            this._dx += dx;
            this._dy += dy;
        }

        if (this._mode === Mode.PENDING && !ending) {
            if (Math.hypot(this._dx, this._dy) < DECIDE_DISTANCE) {
                // 3 fingers: hold events back so GNOME can't start a
                // workspace switch before we know the direction.
                return this._fingers === 3 ? Clutter.EVENT_STOP : Clutter.EVENT_PROPAGATE;
            }
            if (this._fingers === 3 && Math.abs(this._dx) > Math.abs(this._dy) &&
                this._startSwitcher()) {
                this._mode = Mode.SWITCHER;
                this._dx = 0;
                return Clutter.EVENT_STOP;
            }
            // vertical (or 4-finger horizontal): GNOME handles it from here
            this._mode = Mode.VERTICAL;
            return Clutter.EVENT_PROPAGATE;
        }

        if (ending) {
            const down = this._mode === Mode.VERTICAL &&
                phase === Clutter.TouchpadGesturePhase.END &&
                this._dy >= this._settings.get_double('swipe-threshold') &&
                this._dy >= 1.5 * Math.abs(this._dx);
            this._mode = Mode.IGNORED;
            if (down && !this._idle) {
                // fingers moved down: run after the gesture finishes
                this._idle = GLib.idle_add(GLib.PRIORITY_DEFAULT, () => {
                    this._idle = 0;
                    this._pressSuperD();
                    return GLib.SOURCE_REMOVE;
                });
            }
        }
        return Clutter.EVENT_PROPAGATE;
    }

    _startSwitcher() {
        const popup = new AltTab.WindowSwitcherPopup();
        // No modifier: the popup stays open until we finish it.
        if (!popup.show(false, 'switch-windows', 0)) {
            popup.destroy();
            return false;
        }
        this._popup = popup;
        // The popup takes a modal grab, so the rest of the gesture is
        // delivered to it rather than to the stage.
        popup.connectObject(
            'captured-event::touchpad', (_a, e) => this._onPopupEvent(e),
            'destroy', () => {
                this._popup = null;
            }, this);
        return true;
    }

    _onPopupEvent(event) {
        if (event.type() !== Clutter.EventType.TOUCHPAD_SWIPE)
            return Clutter.EVENT_PROPAGATE;
        if (this._mode !== Mode.SWITCHER) {
            // a new gesture began while the popup was still open
            this._endSwitcher(false);
            return Clutter.EVENT_STOP;
        }
        return this._onSwitcherEvent(event);
    }

    _onSwitcherEvent(event) {
        const popup = this._popup;
        const phase = event.get_gesture_phase();

        if (phase === Clutter.TouchpadGesturePhase.END) {
            this._endSwitcher(true);
            return Clutter.EVENT_STOP;
        }
        if (phase === Clutter.TouchpadGesturePhase.CANCEL) {
            this._endSwitcher(false);
            return Clutter.EVENT_STOP;
        }
        if (!popup)
            return Clutter.EVENT_STOP;

        popup._resetNoModsTimeout();
        const [dx] = event.get_gesture_motion_delta_unaccelerated();
        this._dx += dx;
        let moved = false;
        while (this._dx >= SWITCH_STEP) {
            popup._select(popup._next());
            this._dx -= SWITCH_STEP;
            moved = true;
        }
        while (this._dx <= -SWITCH_STEP) {
            popup._select(popup._previous());
            this._dx += SWITCH_STEP;
            moved = true;
        }
        if (moved)
            popup._showImmediately();
        return Clutter.EVENT_STOP;
    }

    _endSwitcher(activate) {
        this._mode = Mode.IGNORED;
        const popup = this._popup;
        if (!popup)
            return;
        this._popup = null;
        popup.disconnectObject(this);
        if (activate)
            popup._finish(global.get_current_time());
        else
            popup.fadeAndDestroy();
    }
}
