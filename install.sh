#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$ROOT_DIR"

echo "==> Building wallrus (release)..."
cargo build --release

mkdir -p "$HOME/.local/bin"
ln -sf "$ROOT_DIR/target/release/wallrus" "$HOME/.local/bin/wallrus"
echo "==> Linked binary: $HOME/.local/bin/wallrus"

"$HOME/.local/bin/wallrus" install-skill
"$HOME/.local/bin/wallrus" doctor
