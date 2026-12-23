#!/bin/sh
# Power BI Desktop on Arch through the community project cavallaro88/powerbi-linux (experimental).
# Follows its docs/user/arch.md. Installs what it needs; takes about 9 GiB and half an hour.
# Run as your normal user in a Wayland session.
set -eu
sudo pacman -S --needed git base-devel python docker cabextract
# The runtime is built in a container, so Docker must run and be usable without sudo.
command -v podman >/dev/null || {
  sudo systemctl enable --now docker
  if ! docker info >/dev/null 2>&1; then
    sudo usermod -aG docker "$(id -un)"
    echo "Added you to the docker group. Log out and back in, then run this again."
    exit 1
  fi
}
commit=abc31f84a2f88fad6faddca0437f86004ff6d417
dir="$HOME/.local/share/powerbi-linux-tools"
[ -d "$dir" ] || git clone https://github.com/cavallaro88/powerbi-linux.git "$dir"
git -C "$dir" checkout -q "$commit"
cd "$dir"
python3 runtime/build.py --runtime-version 0.1.7-local.1
(cd packaging/arch && makepkg -si)
file="$dir/dist/powerbi-linux-runtime-0.1.7-local.1-x86_64.tar.xz"
pbi-linux setup --runtime "$file" --runtime-sha256 "$(sha256sum "$file" | cut -d' ' -f1)"
