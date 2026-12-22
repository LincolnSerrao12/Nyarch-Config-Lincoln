#!/bin/sh
# Power BI Desktop on Arch through the community project cavallaro88/powerbi-linux (experimental).
# Follows its docs/user/arch.md. Needs: git, base-devel, python, Docker or Podman, about 9 GiB,
# and about half an hour to build the runtime.
set -eu
commit=abc31f84a2f88fad6faddca0437f86004ff6d417
dir="$HOME/.local/share/powerbi-linux-tools"
[ -d "$dir" ] || git clone https://github.com/cavallaro88/powerbi-linux.git "$dir"
git -C "$dir" checkout -q "$commit"
cd "$dir"
python3 runtime/build.py --runtime-version 0.1.7-local.1
(cd packaging/arch && makepkg -si)
file="$dir/dist/powerbi-linux-runtime-0.1.7-local.1-x86_64.tar.xz"
pbi-linux setup --runtime "$file" --runtime-sha256 "$(sha256sum "$file" | cut -d' ' -f1)"
