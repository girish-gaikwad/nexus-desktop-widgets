#!/usr/bin/env bash
set -euo pipefail

UUID="nexus-desktop-widgets@girish.dev"
ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
OUT_DIR="${1:-${ROOT_DIR}/dist}"
ZIP_PATH="${OUT_DIR}/${UUID}.shell-extension.zip"
STAGE_DIR="$(mktemp -d)"

cleanup() {
    rm -rf "${STAGE_DIR}"
}
trap cleanup EXIT

echo "Compiling GSettings schemas..."
glib-compile-schemas "${ROOT_DIR}/schemas"

echo "Staging extension files..."
rsync -a \
    --exclude '.git' \
    --exclude '.github' \
    --exclude '.gitignore' \
    --exclude 'dist' \
    --exclude 'docs' \
    --exclude 'scripts' \
    --exclude 'tests' \
    --exclude 'README.md' \
    --exclude 'CHANGELOG.md' \
    --exclude 'CONTRIBUTING.md' \
    --exclude 'CODE_OF_CONDUCT.md' \
    "${ROOT_DIR}/" "${STAGE_DIR}/"

mkdir -p "${OUT_DIR}"
rm -f "${ZIP_PATH}"

echo "Creating ${ZIP_PATH}..."
(cd "${STAGE_DIR}" && zip -qr "${ZIP_PATH}" .)

echo "Built release bundle: ${ZIP_PATH}"
