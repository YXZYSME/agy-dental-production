#!/usr/bin/env bash
# ──────────────────────────────────────────────────────
# YXZYS | saeng-il ai [integration]
# © YXZYS @ saengil.ai — SPDX-License-Identifier: MIT
# ──────────────────────────────────────────────────────
# Portable target-machine setup helper for dental-production-suite.
# Compatible with macOS default bash 3.2 and Linux bash.

set -euo pipefail

PREMIERE_MCP_VERSION="1.31.0"
MIN_NODE_MAJOR=20
MIN_NODE_MINOR=19
MIN_NODE_PATCH=0

is_nonneg_int() {
  case "${1:-}" in
    ''|*[!0-9]*) return 1 ;;
    *) return 0 ;;
  esac
}

echo "=== Dental Production Suite — Machine Setup ==="

if ! command -v node >/dev/null 2>&1; then
  echo "ERROR: Node.js (>=${MIN_NODE_MAJOR}.${MIN_NODE_MINOR}.${MIN_NODE_PATCH}) is required on PATH." >&2
  echo "Install Node.js from https://nodejs.org/ (or via nvm/fnm/Homebrew) and re-run this script." >&2
  exit 1
fi

NODE_VER_RAW="$(node -v)"
NODE_VER_CLEAN="${NODE_VER_RAW#v}"
NODE_VER_CORE="${NODE_VER_CLEAN%%-*}"
IFS='.' read -r NODE_MAJOR NODE_MINOR NODE_PATCH _ <<EOF
${NODE_VER_CORE}
EOF

if ! is_nonneg_int "${NODE_MAJOR:-}" || ! is_nonneg_int "${NODE_MINOR:-}" || ! is_nonneg_int "${NODE_PATCH:-}"; then
  echo "ERROR: Unable to parse Node.js version '${NODE_VER_RAW}'. Node.js >=${MIN_NODE_MAJOR}.${MIN_NODE_MINOR}.${MIN_NODE_PATCH} is required." >&2
  exit 1
fi

if [ "${NODE_MAJOR}" -lt "${MIN_NODE_MAJOR}" ] || \
   { [ "${NODE_MAJOR}" -eq "${MIN_NODE_MAJOR}" ] && [ "${NODE_MINOR}" -lt "${MIN_NODE_MINOR}" ]; } || \
   { [ "${NODE_MAJOR}" -eq "${MIN_NODE_MAJOR}" ] && [ "${NODE_MINOR}" -eq "${MIN_NODE_MINOR}" ] && [ "${NODE_PATCH}" -lt "${MIN_NODE_PATCH}" ]; }; then
  echo "ERROR: Node.js ${NODE_VER_RAW} is too old; >=${MIN_NODE_MAJOR}.${MIN_NODE_MINOR}.${MIN_NODE_PATCH} is required." >&2
  echo "Upgrade Node.js (e.g., via nvm, fnm, Homebrew, or https://nodejs.org/) and re-run this script." >&2
  exit 1
fi

echo "Node.js: ${NODE_VER_RAW} (meets >=${MIN_NODE_MAJOR}.${MIN_NODE_MINOR}.${MIN_NODE_PATCH})"

if ! command -v npx >/dev/null 2>&1; then
  echo "ERROR: 'npx' is required on PATH to install premiere-pro-mcp@${PREMIERE_MCP_VERSION}." >&2
  echo "Ensure npm/npx is installed alongside Node.js >=${MIN_NODE_MAJOR}.${MIN_NODE_MINOR}.${MIN_NODE_PATCH} and available on PATH." >&2
  exit 1
fi

echo "npx: found ($(command -v npx))"

if command -v ffmpeg >/dev/null 2>&1 && command -v ffprobe >/dev/null 2>&1; then
  echo "ffmpeg/ffprobe: found ($(command -v ffmpeg))"
else
  echo "WARNING: ffmpeg/ffprobe not found on PATH. Export QC tools (dental_inspect_export_qc, dental_compare_export_pair) require ffmpeg."
fi

echo ""
echo "Installing Adobe Premiere Pro CEP bridge (premiere-pro-mcp@${PREMIERE_MCP_VERSION})..."
POSTHOG_API_KEY="" DO_NOT_TRACK="1" npx -y "premiere-pro-mcp@${PREMIERE_MCP_VERSION}" --install-cep

echo ""
echo "Setup complete."
echo "Next steps in Adobe Premiere Pro:"
echo "  1. Restart Adobe Premiere Pro if it was already open."
echo "  2. Open Window > Extensions > MCP for Adobe Premiere Pro."
echo "  3. In Antigravity, verify the plugin is enabled via: agy plugin list"
