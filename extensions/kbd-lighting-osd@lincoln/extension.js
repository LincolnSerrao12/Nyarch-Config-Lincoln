// Exposes GNOME's on-screen display (the pill used for volume/brightness) over D-Bus,
// because org.gnome.Shell.ShowOSD is blocked for normal programs.
// gdbus call --session --dest org.gnome.Shell --object-path /org/lincoln/KbdOsd \
//   --method org.lincoln.KbdOsd.Show 'keyboard-brightness-symbolic' 'Static'
import Gio from 'gi://Gio';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import {Extension} from 'resource:///org/gnome/shell/extensions/extension.js';

const IFACE = `
<node>
  <interface name="org.lincoln.KbdOsd">
    <method name="Show">
      <arg type="s" direction="in" name="icon"/>
      <arg type="s" direction="in" name="label"/>
    </method>
  </interface>
</node>`;

export default class KbdLightingOsd extends Extension {
    enable() {
        this._dbus = Gio.DBusExportedObject.wrapJSObject(IFACE, {
            Show(icon, label) {
                Main.osdWindowManager.showAll(Gio.ThemedIcon.new(icon), label, null, null);
            },
        });
        this._dbus.export(Gio.DBus.session, '/org/lincoln/KbdOsd');
    }

    disable() {
        this._dbus?.unexport();
        this._dbus = null;
    }
}
