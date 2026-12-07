#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$ROOT_DIR"

echo "==> Building wallrus (release)..."
cargo build --release

mkdir -p "$HOME/.local/bin"
if [[ "$(uname -s)" == "Darwin" ]]; then
  cp "$ROOT_DIR/target/release/wallrus" "$HOME/.local/bin/wallrus.new"
  codesign --force --sign - "$HOME/.local/bin/wallrus.new" >/dev/null 2>&1 || true
  mv -f "$HOME/.local/bin/wallrus.new" "$HOME/.local/bin/wallrus"
  echo "==> Installed & ad-hoc signed binary: $HOME/.local/bin/wallrus"
else
  ln -sf "$ROOT_DIR/target/release/wallrus" "$HOME/.local/bin/wallrus"
  echo "==> Linked binary: $HOME/.local/bin/wallrus"
fi

"$HOME/.local/bin/wallrus" install-skill
"$HOME/.local/bin/wallrus" doctor
