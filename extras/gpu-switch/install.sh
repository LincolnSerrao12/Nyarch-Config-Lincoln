#!/bin/sh
# Move the display MUX with the GPU mode, so the screen stays on. Run: sudo extras/gpu-switch/install.sh
set -eu
[ "$(id -u)" = 0 ] || { echo "Run with sudo"; exit 1; }
[ -x /usr/bin/envycontrol ] || { echo "envycontrol is not installed"; exit 1; }
here=$(dirname "$(readlink -f "$0")")
install -Dm755 "$here/envycontrol" /usr/local/bin/envycontrol
install -Dm644 "$here/gpu-mux-rescue.service" /etc/systemd/system/gpu-mux-rescue.service
systemctl daemon-reload
systemctl enable gpu-mux-rescue.service
echo "OK. The GPU Profile menu and 'sudo envycontrol -s <mode>' now move the display MUX too."
