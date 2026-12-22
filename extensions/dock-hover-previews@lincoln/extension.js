// Dock Hover Previews: open Dash to Dock's window-preview popup on hover.
//
// Dash to Dock only shows previews on click. This extension creates its own instance of
// Dash to Dock's WindowPreviewMenu for each app icon and pops it up after a short hover.
// The menu is not registered with a PopupMenuManager, so it takes no input grab: the dock
// keeps receiving hover and clicks, and Dash to Dock's own click behaviour is untouched.

import GLib from 'gi://GLib';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import {Extension} from 'resource:///org/gnome/shell/extensions/extension.js';

const DOCK_NAME = 'dashtodockContainer';
const DTD_UUID = 'dash-to-dock@micxgx.gmail.com';
const OPEN_DELAY_MS = 350;   // hover this long before the previews appear
const CLOSE_DELAY_MS = 300;  // grace period to move the pointer from icon to previews

export default class DockHoverPreviews extends Extension {
    enable() {
        this._hooked = new Set();
        this._states = new Map();   // app icon -> {menu, openId, closeId}
        this._enabled = true;

        const dtd = Main.extensionManager.lookup(DTD_UUID);
        if (!dtd?.dir) {
            console.warn('[dock-hover-previews] Dash to Dock not found');
            return;
        }
        const url = `${dtd.dir.get_child('windowPreview.js').get_uri()}`;
        import(url).then(mod => {
            if (!this._enabled)
                return;
            this._WindowPreviewMenu = mod.WindowPreviewMenu;
            const ui = Main.layoutManager.uiGroup;
            ui.get_children().forEach(a => this._maybeDock(a));
            ui.connectObject('child-added', (_ui, a) => this._maybeDock(a), this);
        }).catch(e => console.error('[dock-hover-previews] failed to load Dash to Dock previews', e));
    }

    disable() {
        this._enabled = false;
        Main.layoutManager.uiGroup.disconnectObject(this);
        for (const icon of [...this._states.keys()])
            this._dropState(icon);
        for (const a of this._hooked)
            a.disconnectObject(this);
        this._hooked = null;
        this._states = null;
        this._WindowPreviewMenu = null;
    }

    _track(actor) {
        if (this._hooked.has(actor))
            return false;
        this._hooked.add(actor);
        actor.connectObject('destroy', () => {
            // A WindowPreviewMenu destroys itself together with its icon.
            this._dropState(actor, false);
            this._hooked?.delete(actor);
        }, this);
        return true;
    }

    _maybeDock(container) {
        if (container.name !== DOCK_NAME)
            return;
        const box = container.dash?._box;
        if (!box || !this._track(box))
            return;
        box.get_children().forEach(item => this._maybeItem(item));
        box.connectObject('child-added', (_b, item) => this._maybeItem(item), this);
    }

    _maybeItem(item) {
        const icon = item.child;
        // Only Dash to Dock app icons (they have getInterestingWindows + monitorIndex).
        if (typeof icon?.getInterestingWindows !== 'function' || !this._track(icon))
            return;

        icon.connectObject('notify::hover', () => this._sync(icon), this);
        // Click (cycle windows / launch) or right-click menu: get out of the way.
        icon.connectObject('button-press-event', () => {
            this._close(icon);
            return false;  // let Dash to Dock handle the click
        }, this);
        icon._draggable?.connectObject('drag-begin', () => this._close(icon), this);
        if (icon._draggable)
            this._hooked.add(icon._draggable);
    }

    _state(icon) {
        let s = this._states.get(icon);
        if (!s) {
            s = {menu: null, openId: 0, closeId: 0};
            this._states.set(icon, s);
        }
        return s;
    }

    _busy(icon) {
        return icon._menu?.isOpen ||               // right-click menu
            icon._previewMenu?.isOpen ||           // Dash to Dock's own click previews
            icon._draggable?._dragState > 0 ||
            Main.overview.visible;
    }

    _pointerInside(icon) {
        const s = this._states.get(icon);
        return icon.hover || !!s?.menu?.actor?.hover;
    }

    _sync(icon) {
        if (!this._states)
            return;
        const s = this._state(icon);
        if (this._pointerInside(icon)) {
            this._clearTimer(s, 'closeId');
            if (!s.menu?.isOpen && !s.openId) {
                s.openId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, OPEN_DELAY_MS, () => {
                    s.openId = 0;
                    if (this._pointerInside(icon))
                        this._open(icon);
                    return GLib.SOURCE_REMOVE;
                });
            }
        } else {
            this._clearTimer(s, 'openId');
            if (s.menu?.isOpen && !s.closeId) {
                s.closeId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, CLOSE_DELAY_MS, () => {
                    s.closeId = 0;
                    if (!this._pointerInside(icon))
                        this._close(icon);
                    return GLib.SOURCE_REMOVE;
                });
            }
        }
    }

    _open(icon) {
        if (this._busy(icon) || !icon.mapped || icon.getInterestingWindows().length === 0)
            return;

        // Only one hover preview at a time.
        for (const other of this._states.keys())
            if (other !== icon)
                this._close(other);

        const s = this._state(icon);
        if (!s.menu) {
            s.menu = new this._WindowPreviewMenu(icon);
            s.menu.blockSourceEvents = false;
            s.menu.actor.reactive = true;
            s.menu.actor.track_hover = true;
            s.menu.actor.connectObject('notify::hover', () => this._sync(icon), this);
            s.menu.connectObject('destroy', () => {
                s.menu = null;
            }, this);
        }

        icon.get_parent()?.hideLabel?.();  // hide the app-name tooltip under the previews
        s.menu.popup();
        // popup() moves keyboard focus into the previews; give it back so typing
        // and shortcuts keep going to the focused window.
        global.stage.set_key_focus(null);
    }

    _close(icon) {
        const s = this._states?.get(icon);
        if (!s)
            return;
        this._clearTimer(s, 'openId');
        this._clearTimer(s, 'closeId');
        if (s.menu?.isOpen)
            s.menu.close();
    }

    _dropState(icon, destroyMenu = true) {
        const s = this._states?.get(icon);
        if (!s)
            return;
        this._clearTimer(s, 'openId');
        this._clearTimer(s, 'closeId');
        if (s.menu) {
            const menu = s.menu;
            s.menu = null;
            menu.disconnectObject(this);
            menu.actor?.disconnectObject(this);
            if (destroyMenu)
                menu.destroy();
        }
        this._states.delete(icon);
    }

    _clearTimer(s, key) {
        if (s[key]) {
            GLib.source_remove(s[key]);
            s[key] = 0;
        }
    }
}
