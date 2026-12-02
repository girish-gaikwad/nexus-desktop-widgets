#!/usr/bin/env bash
set -euo pipefail

UUID="nexus-desktop-widgets@girish.dev"
DEST_DIR="${HOME}/.local/share/gnome-shell/extensions/${UUID}"

gnome-extensions disable "${UUID}" >/dev/null 2>&1 || true
rm -rf "${DEST_DIR}"
echo "Uninstalled ${UUID}."
