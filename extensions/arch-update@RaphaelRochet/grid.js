// Pending updates as a two-column grid of cards, ten to a page.
import Clutter from 'gi://Clutter';
import St from 'gi://St';
import Gio from 'gi://Gio';
import GioUnix from 'gi://GioUnix';
import GLib from 'gi://GLib';
import Pango from 'gi://Pango';

const PER_PAGE = 10;
const COLUMNS = 2;
const RE_RESTART = /^(linux(-lts|-zen|-hardened)?|nvidia(-open|-lts|-utils)?(-dkms)?|systemd|glibc|mesa|[a-z]+-ucode)$/;
const SOURCES = {repo: 'System', aur: 'AUR', flatpak: 'Flatpak'};

function parse(line) {
    const m = line.match(/^(\S+)\s+(\S+)\s+->\s+(\S+)(.*)$/);
    if (!m)
        return null;
    const [, id, from, to, rest] = m;
    if (from === '[flatpak]')
        return {id, from: null, to, source: 'flatpak'};
    return {id, from, to, source: rest.includes('[aur]') ? 'aur' : 'repo'};
}

// The app behind an update, if it has one: flatpaks by ID, packages by the
// .desktop files the installed version owns.
function findApp(item, pacmanDir) {
    if (item.source === 'flatpak')
        return GioUnix.DesktopAppInfo.new(`${item.id}.desktop`);
    let files;
    try {
        const [, bytes] = GLib.file_get_contents(`${pacmanDir}/${item.id}-${item.from}/files`);
        files = new TextDecoder().decode(bytes);
    } catch {
        return null;
    }
    const apps = [...files.matchAll(/^usr\/share\/applications\/([^/\n]+\.desktop)$/gm)]
        .map(m => GioUnix.DesktopAppInfo.new(m[1]))
        .filter(app => app?.get_icon());
    return apps.find(app => app.should_show()) ?? apps[0] ?? null;
}

function findIcon(item, app) {
    if (app?.get_icon())
        return app.get_icon();
    return new St.IconTheme().has_icon(item.id) ? new Gio.ThemedIcon({name: item.id}) : null;
}

function label(text, styleClass, params = {}) {
    const l = new St.Label({text, style_class: styleClass, ...params});
    l.clutter_text.ellipsize = Pango.EllipsizeMode.END;
    return l;
}

function card(item, onClicked) {
    const box = new St.BoxLayout({style_class: 'arch-updates-card-box',
        x_expand: true, x_align: Clutter.ActorAlign.START});
    if (item.icon) {
        box.add_child(new St.Icon({gicon: item.icon, icon_size: 32,
            y_align: Clutter.ActorAlign.CENTER}));
    }
    const text = new St.BoxLayout({orientation: Clutter.Orientation.VERTICAL, x_expand: true});
    text.add_child(label(item.name, 'arch-updates-card-name'));
    text.add_child(label(item.from ? `${item.from} → ${item.to}` : `new: ${item.to}`,
        'arch-updates-card-version'));
    text.add_child(label(SOURCES[item.source], 'arch-updates-card-source'));
    box.add_child(text);
    const button = new St.Button({child: box, style_class: item.icon ? 'arch-updates-card' : 'arch-updates-row',
        can_focus: true, x_expand: true});
    button.connect('clicked', () => onClicked(item));
    return button;
}

// One badge per source: its count, then its name.
function summary(items) {
    const row = new St.BoxLayout({style_class: 'arch-updates-summary'});
    for (const [key, title] of Object.entries(SOURCES)) {
        const count = items.filter(i => i.source === key).length;
        if (!count)
            continue;
        const chip = new St.BoxLayout({style_class: 'arch-updates-chip'});
        chip.add_child(new St.Label({text: `${count}`, style_class: 'arch-updates-chip-count',
            y_align: Clutter.ActorAlign.CENTER}));
        chip.add_child(new St.Label({text: title, style_class: 'arch-updates-chip-name',
            y_align: Clutter.ActorAlign.CENTER}));
        row.add_child(chip);
    }
    return row;
}

function restartNotice() {
    const box = new St.BoxLayout({style_class: 'arch-updates-restart', x_expand: true});
    box.add_child(new St.Icon({icon_name: 'dialog-warning-symbolic', icon_size: 16,
        y_align: Clutter.ActorAlign.CENTER}));
    box.add_child(new St.Label({text: 'Restart after updating: includes kernel, driver or core packages',
        y_align: Clutter.ActorAlign.CENTER}));
    return box;
}

export function buildGrid(container, lines, pacmanDir, onClicked) {
    container.destroy_all_children();
    const items = lines.map(parse).filter(Boolean);
    for (const item of items) {
        const app = findApp(item, pacmanDir);
        item.icon = findIcon(item, app);
        item.name = item.source === 'flatpak' && app ? app.get_name() : item.id;
    }
    // Updates with a logo first; the order is otherwise unchanged.
    items.sort((a, b) => !a.icon - !b.icon);

    container.add_child(summary(items));
    if (items.some(i => RE_RESTART.test(i.id)))
        container.add_child(restartNotice());

    const layout = new Clutter.GridLayout({column_homogeneous: true,
        column_spacing: 6, row_spacing: 6});
    const grid = new St.Widget({layout_manager: layout, x_expand: true,
        style_class: 'arch-updates-grid'});
    container.add_child(grid);

    const pages = Math.max(1, Math.ceil(items.length / PER_PAGE));
    const pager = new St.BoxLayout({style_class: 'arch-updates-pager',
        x_align: Clutter.ActorAlign.CENTER, x_expand: true});
    const pageLabel = new St.Label({y_align: Clutter.ActorAlign.CENTER});
    const arrow = (icon, name) => new St.Button({
        child: new St.Icon({icon_name: icon, icon_size: 16}),
        style_class: 'arch-updates-page-button', accessible_name: name, can_focus: true});
    const previous = arrow('go-previous-symbolic', 'Previous page');
    const next = arrow('go-next-symbolic', 'Next page');
    let page = 0;
    const show = () => {
        grid.destroy_all_children();
        items.slice(page * PER_PAGE, (page + 1) * PER_PAGE).forEach((item, i) =>
            layout.attach(card(item, onClicked), i % COLUMNS, Math.floor(i / COLUMNS), 1, 1));
        pageLabel.text = `Page ${page + 1} of ${pages}`;
        for (const [button, enabled] of [[previous, page > 0], [next, page < pages - 1]]) {
            button.reactive = button.can_focus = enabled;
            button.opacity = enabled ? 255 : 80;
        }
    };
    previous.connect('clicked', () => { page--; show(); });
    next.connect('clicked', () => { page++; show(); });
    for (const child of [previous, pageLabel, next])
        pager.add_child(child);
    pager.visible = pages > 1;
    container.add_child(pager);
    show();
}
