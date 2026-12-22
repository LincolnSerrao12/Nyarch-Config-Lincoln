#!/bin/sh
# Build NVIDIA's open kernel modules with PR #1542 and install them next to the stock ones.
# Needs: git, base-devel, linux-headers, nvidia-open. Run as your user; sudo is asked at the end.
# Re-run after every kernel update. Only for driver 620.85.02.
set -eu
here=$(dirname "$(readlink -f "$0")")
ver=620.85.02
kver=$(uname -r)
[ "$(pacman -Q nvidia-open | cut -d' ' -f2 | cut -d- -f1)" = "$ver" ] || { echo "Driver is not $ver; not installing"; exit 1; }
[ -d "/usr/lib/modules/$kver/build" ] || { echo "Headers for $kver are missing (reboot after a kernel update)"; exit 1; }
work=$(mktemp -d); trap 'rm -rf "$work"' EXIT
git clone --depth 1 --branch "$ver" https://github.com/NVIDIA/open-gpu-kernel-modules "$work/src"
git -C "$work/src" apply "$here/pr1542.patch"
make -C "$work/src" modules -j"$(nproc)"
dest=/usr/lib/modules/$kver/updates/nvidia-patched
sudo install -Dt "$dest" -m644 "$work"/src/kernel-open/*.ko
sudo depmod "$kver"
case $(modinfo -k "$kver" -n nvidia) in
    *updates/nvidia-patched*) echo "OK. Reboot now." ;;
    *) echo "FAILED: the stock module still takes priority"; exit 1 ;;
esac
