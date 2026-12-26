#!/usr/bin/env bash
# Build and install TK for the current user (no root, no FUSE needed).
# Installs to ~/.local/opt/tk, with a launcher entry and icon.
set -euo pipefail
cd "$(dirname "$0")/.."

mise x -- npx electron-builder --linux dir
src=$(ls -d dist/linux-*unpacked | head -1)

rm -rf ~/.local/opt/tk
mkdir -p ~/.local/opt ~/.local/bin ~/.local/share/applications ~/.local/share/icons/hicolor/512x512/apps
cp -r "$src" ~/.local/opt/tk
ln -sf ~/.local/opt/tk/tk ~/.local/bin/tk
magick build/icon.png -resize 512x512 ~/.local/share/icons/hicolor/512x512/apps/tk.png

cat > ~/.local/share/applications/tk.desktop <<EOF
[Desktop Entry]
Type=Application
Name=TK
Comment=TK notes
Exec=$HOME/.local/opt/tk/tk %U
Icon=tk
Terminal=false
Categories=Office;
StartupWMClass=TK
EOF
update-desktop-database ~/.local/share/applications
echo "Installed. Launch TK from the app menu (Super+Space) or run: tk"
