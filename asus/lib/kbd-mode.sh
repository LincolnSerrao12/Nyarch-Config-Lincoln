#!/usr/bin/env bash
# Cycle the keyboard lighting effect (Fn+F4 = XF86Launch4) and show a pop-up.
# kbd-mode.sh [next|prev|apply]   (default: next; apply = re-send the current effect, run at login
# by kbd-mode-apply.service so the keyboard matches asusd after a reboot)
# The TUF F15 supports: Static, Breathe, Rainbow cycle, Rainbow wave, Pulse. Rainbow wave is left out:
# the keyboard is one zone (all keys same colour), so it looks identical to Rainbow cycle.
# `asusctl aura effect --next-mode` is NOT used: in asusctl 6.5 on this TUF it only updates
# asusd's saved state and never sends it to the keyboard. So each effect is set explicitly,
# using the colours / speed / direction saved for it in /etc/asusd/aura_tuf.ron
# (change those in ROG Control Center).
CONF=/etc/asusd/aura_tuf.ron
ORDER=(Static Breathe RainbowCycle Pulse)
IDS=(0 1 2 10)

cur=$(busctl --system get-property xyz.ljones.Asusd /xyz/ljones/aura/tuf xyz.ljones.Aura LedMode 2>/dev/null | awk '{print $2}')
i=0
for n in "${!IDS[@]}"; do [ "${IDS[$n]}" = "$cur" ] && i=$n; done
if [ "$1" = apply ]; then :; elif [ "$1" = prev ]; then i=$(( (i + ${#ORDER[@]} - 1) % ${#ORDER[@]} )); else i=$(( (i + 1) % ${#ORDER[@]} )); fi
mode=${ORDER[$i]}

# Read colour1, colour2, speed, direction for this mode from the asusd config.
read -r c1 c2 speed dir < <(python3 -I - "$CONF" "$mode" <<'EOF'
import re, sys
text = open(sys.argv[1]).read()
m = re.search(r'\n        %s: \((.*?)\n        \),' % sys.argv[2], text, re.S)
b = m.group(1) if m else ""
def col(name, default):
    c = re.search(name + r': \(\s*r: (\d+),\s*g: (\d+),\s*b: (\d+)', b)
    return "%02x%02x%02x" % tuple(map(int, c.groups())) if c else default
def word(name, default):
    w = re.search(name + r': (\w+)', b)
    return w.group(1).lower() if w else default
print(col("colour1", "ff0000"), col("colour2", "000000"), word("speed", "med"), word("direction", "right"))
EOF
)

case "$mode" in
    Static)       asusctl aura effect static -c "$c1";                                    name="Static" ;;
    Breathe)      asusctl aura effect breathe --colour "$c1" --colour2 "$c2" --speed "$speed"; name="Breathe" ;;
    RainbowCycle) asusctl aura effect rainbow-cycle --speed "$speed";                     name="Rainbow cycle" ;;
    RainbowWave)  asusctl aura effect rainbow-wave --direction "$dir" --speed "$speed";   name="Rainbow wave" ;;
    Pulse)        asusctl aura effect pulse -c "$c1";                                     name="Pulse" ;;
esac >/dev/null 2>&1

# On-screen pill, not a notification (osd-show.sh).
[ "$1" = apply ] || "$(dirname "$0")/osd-show.sh" keyboard-brightness-symbolic "$name"
