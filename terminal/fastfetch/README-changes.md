## 2026-11-28 — VS Code terminal: big Nyarch logo restored as text
- Why: VS Code (flatpak) has "terminal.integrated.gpuAcceleration": "off", so the image logo (iTerm protocol) no longer drew.
- Change: ~/.zshrc VS Code branch now runs
  `fastfetch --logo ~/.config/fastfetch/ascii.vscode --logo-type file-raw --logo-width 87`
- ascii.vscode = copy of `ascii` with literal \033 turned into real escape chars (original untouched).
- Normal terminals (kitty) unchanged: still the image logo.
- Revert: `cp ~/.zshrc.pre-vscode-asciilogo ~/.zshrc && rm ~/.config/fastfetch/ascii.vscode`

## 2026-11-28 (later) — replaced the 87x40 text logo (wrong size/ratio)
- VS Code now shows logo.png rendered as truecolor half-blocks at 28x14 cells, the same size and ratio as kitty.
- Files: logo.vscode (generated), tools/png2halfblock.py (generator). ascii.vscode deleted.
- Regenerate: ~/.venvs/jupyter/bin/python -I ~/.config/fastfetch/tools/png2halfblock.py ~/.config/fastfetch/logo.png ~/.config/fastfetch/logo.vscode 28 14
- Revert everything: cp ~/.zshrc.pre-vscode-asciilogo ~/.zshrc && rm -r ~/.config/fastfetch/logo.vscode ~/.config/fastfetch/tools

## 2026-11-28 (later still) — sharp image logo in VS Code
- VS Code settings: terminal.integrated.gpuAcceleration "off" -> "on" (backup: settings.json.pre-gpu-on next to it).
- ~/.zshrc VS Code line back to the iTerm image logo, 28x14 (backup: ~/.zshrc.pre-image-logo = half-block version).
- If the transparent/background look breaks: cp ~/.var/app/com.visualstudio.code/config/Code/User/settings.json.pre-gpu-on ~/.var/app/com.visualstudio.code/config/Code/User/settings.json && cp ~/.zshrc.pre-image-logo ~/.zshrc

## 2026-11-28 (night) — logo picks itself based on VS Code GPU setting
- gpuAcceleration was set back to "off" (22:49, background/transparency work), which hid the image logo again.
- ~/.zshrc now checks VS Code settings.json: "off" -> half-block logo.vscode, otherwise the iTerm image logo.
- Revert: cp ~/.zshrc.pre-logo-autoswitch ~/.zshrc

## 2026-11-28 (late) — logo was pixelated again
- Cause: gpuAcceleration "off" -> zshrc fell back to the 28x14 half-block logo (only 28x28 "pixels").
- GPU-off did not fix the terminal glitch it was meant for (hypr README row: still glitched; cause is a width mismatch), so set back to "on" -> sharp iTerm image logo.
- Revert: cp ~/.var/app/com.visualstudio.code/config/Code/User/settings.json.pre-logo-fix ~/.var/app/com.visualstudio.code/config/Code/User/settings.json

## 2026-11-28 (23:35) — GPU back on, sharp logo back
- The terminal glitch blamed on GPU acceleration was really flatpak-spawn not passing resizes (fixed by ~/.local/bin/vscode-host-shell).
- So gpuAcceleration is "on" again (backup settings.json.bak-gpu-on2); ~/.zshrc picks the image logo automatically.
- If garbling comes back ONLY with GPU on: try VS Code on the dGPU, or set it back to "off" (half-block logo comes back by itself).
