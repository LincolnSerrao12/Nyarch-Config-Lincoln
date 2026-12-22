#!/bin/sh
# Go back to the stock Arch modules for the running kernel.
set -eu
kver=$(uname -r)
sudo rm -rf "/usr/lib/modules/$kver/updates/nvidia-patched"
sudo depmod "$kver"
echo "Now loading: $(modinfo -k "$kver" -n nvidia). Reboot."
