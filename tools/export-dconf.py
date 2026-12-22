#!/usr/bin/env python3
"""Export GNOME settings with personal data scrubbed (allowlist of paths, denylist of keys/sections)."""
import re, subprocess, sys, pathlib

ROOTS = ["/org/gnome/shell/", "/org/gnome/desktop/interface/", "/org/gnome/desktop/background/",
         "/org/gnome/desktop/wm/preferences/", "/org/gnome/mutter/", "/com/"]
DROP_SECTIONS = ("extensions/gsconnect", "extensions/live-lockscreen", "extensions/hanabi",
                 "extensions/clipboard-indicator")   # pairing certs / device IDs / local paths / clipboard history
DROP_KEYS = {"favorite-apps", "app-picker-layout", "last-selected-power-profile",
             "welcome-dialog-last-shown-version", "check-cmd", "update-cmd", "name"}
HOME = str(pathlib.Path.home())
out = pathlib.Path(__file__).resolve().parent.parent / "dconf"
out.mkdir(exist_ok=True)
manifest = []
for root in ROOTS:
    raw = subprocess.run(["dconf", "dump", root], capture_output=True, text=True, check=True).stdout
    if not raw.strip():
        continue
    kept, skip, in_multiline = [], False, False
    for line in raw.splitlines():
        if in_multiline:               # continuation of a multi-line value (e.g. a PEM block)
            if not skip: kept.append(line)
            if line.rstrip().endswith("'") and not line.startswith("'"): in_multiline = False
            continue
        m = re.match(r"\[(.*)\]$", line)
        if m:
            skip = m.group(1).startswith(DROP_SECTIONS)
            if not skip: kept.append(line)
            continue
        if skip: continue
        key = line.split("=", 1)[0]
        if key in DROP_KEYS: continue
        if line.count("'") % 2 == 1 and line.rstrip()[-1:] != "'": in_multiline = True
        kept.append(line)
    text = "\n".join(kept).replace(HOME, "@HOME@") + "\n"
    name = root.strip("/").replace("/", ".") + ".ini"
    (out / name).write_text(text)
    manifest.append(f"{name}|{root}")
(out / "manifest.txt").write_text("\n".join(manifest) + "\n")
print("exported:", *manifest, sep="\n  ")
