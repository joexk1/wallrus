#!/usr/bin/env bash
# Closed-loop agent verifier: checks contract/guardrails, deploys live, captures WebGL backbuffer PNG, and prints JSON status.
set -euo pipefail

if [ $# -lt 1 ]; then
  echo "Usage: verify-scene.sh <scene.js|scene.html> [preview-output.png]" >&2
  exit 1
fi

SCENE="$1"
OUT="${2:-/tmp/wallrus-preview.png}"

wallrus check "$SCENE"
wallrus set "$SCENE"
sleep 0.4
wallrus screenshot "$OUT"
wallrus status --json
