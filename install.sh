#!/usr/bin/env bash
set -euo pipefail

UUID="nexus-desktop-widgets@girish.dev"
SRC_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
DEST_DIR="${HOME}/.local/share/gnome-shell/extensions/${UUID}"

echo "Compiling GSettings schemas..."
glib-compile-schemas "${SRC_DIR}/schemas"

echo "Installing ${UUID} to ${DEST_DIR}..."
mkdir -p "${DEST_DIR}"
rsync -a --delete \
    --exclude '.git' \
    --exclude '.github' \
    --exclude '.gitignore' \
    --exclude 'dist' \
    --exclude 'scripts' \
    --exclude 'tests' \
    --exclude 'docs' \
    "${SRC_DIR}/" "${DEST_DIR}/"

echo "Done! Enable with: gnome-extensions enable ${UUID}"
