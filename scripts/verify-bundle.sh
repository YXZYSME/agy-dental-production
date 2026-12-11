#!/usr/bin/env bash
# ──────────────────────────────────────────────────────
# YXZYS | saeng-il ai [development]
# © YXZYS @ saengil.ai — SPDX-License-Identifier: MIT
# ──────────────────────────────────────────────────────
# Verifies plugin manifest, strict AGY validation, zero host-path leaks,
# zero-width Unicode hygiene, prod dependency audit, and MCP build + tests.
# Compatible with macOS bash 3.2.

set -euo pipefail

SCRIPT_DIR="$(cd -- "$(dirname -- "$0")" && pwd)"
REPO_ROOT="$(cd -- "${SCRIPT_DIR}/.." && pwd)"

require_paths() {
  local target
  for target in "$@"; do
    if [ ! -e "${target}" ]; then
      echo "FAIL: Required verification path is missing: ${target}" >&2
      exit 1
    fi
  done
}

echo "=== 1. Check for hardcoded local host paths ==="
HOST_PATH_TARGETS=(
  "${REPO_ROOT}/plugin.json"
  "${REPO_ROOT}/mcp_config.json"
  "${REPO_ROOT}/rules"
  "${REPO_ROOT}/skills"
  "${REPO_ROOT}/scripts"
  "${REPO_ROOT}/mcp/src"
  "${REPO_ROOT}/mcp/tests"
  "${REPO_ROOT}/mcp/evaluations"
  "${REPO_ROOT}/mcp/dist/bundle.cjs"
  "${REPO_ROOT}/mcp/package-lock.json"
  "${REPO_ROOT}/README.md"
)
require_paths "${HOST_PATH_TARGETS[@]}"

set +e
grep -rnE --exclude="verify-bundle.sh" \
  "(/Users/[A-Za-z0-9_.-]+|/Volumes/[A-Za-z0-9_.-]+|/home/[A-Za-z0-9_.-]+)" \
  "${HOST_PATH_TARGETS[@]}"
GREP_RC=$?
set -e
if [ "${GREP_RC}" -eq 0 ]; then
  echo "FAIL: Found hardcoded local host path!" >&2
  exit 1
elif [ "${GREP_RC}" -ne 1 ]; then
  echo "FAIL: Host-path grep scan failed with exit code ${GREP_RC}." >&2
  exit 1
fi
echo "PASS: Zero hardcoded local host paths."

echo ""
echo "=== 2. Check for forbidden AI co-author or Codex-only artifacts ==="
ATTRIBUTION_TARGETS=(
  "${REPO_ROOT}/plugin.json"
  "${REPO_ROOT}/mcp_config.json"
  "${REPO_ROOT}/rules"
  "${REPO_ROOT}/skills"
  "${REPO_ROOT}/scripts"
  "${REPO_ROOT}/mcp/src"
  "${REPO_ROOT}/mcp/dist/bundle.cjs"
  "${REPO_ROOT}/README.md"
)
require_paths "${ATTRIBUTION_TARGETS[@]}"

set +e
grep -rniE --exclude="verify-bundle.sh" \
  "(Co-Authored-By: Claude|@anthropic\.com|functions\.exec|codex mcp get|_Codex_v1)" \
  "${ATTRIBUTION_TARGETS[@]}"
GREP_RC=$?
set -e
if [ "${GREP_RC}" -eq 0 ]; then
  echo "FAIL: Found forbidden pattern or unadapted Codex reference!" >&2
  exit 1
elif [ "${GREP_RC}" -ne 1 ]; then
  echo "FAIL: Attribution grep scan failed with exit code ${GREP_RC}." >&2
  exit 1
fi
echo "PASS: Clean AGY-native attribution and zero Codex-isms."

echo ""
echo "=== 3. Check for zero-width Unicode characters (U+200B / U+200C) ==="
if ! command -v node >/dev/null 2>&1; then
  echo "FAIL: Node.js is required to run verification checks." >&2
  exit 1
fi

node - "${REPO_ROOT}" <<'EOF'
const fs = require("fs");
const path = require("path");
const { execFileSync } = require("child_process");

const repoRoot = process.argv[2];
const TEXT_EXTS = new Set([
  ".md", ".ts", ".tsx", ".js", ".jsx", ".cjs", ".mjs",
  ".json", ".sh", ".txt", ".xml", ".yml", ".yaml", ".svg",
]);

function collectFiles(root) {
  try {
    const out = execFileSync("git", ["-C", root, "ls-files", "-z"], {
      encoding: "buffer",
      stdio: ["ignore", "pipe", "ignore"],
    });
    return out
      .toString("utf8")
      .split("\0")
      .filter(Boolean)
      .map((rel) => path.join(root, rel))
      .filter((abs) => fs.existsSync(abs) && fs.statSync(abs).isFile());
  } catch {
    const results = [];
    const stack = [root];
    while (stack.length > 0) {
      const dir = stack.pop();
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        if (entry.name === ".git" || entry.name === "node_modules") continue;
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) stack.push(full);
        else if (entry.isFile()) results.push(full);
      }
    }
    return results;
  }
}

const matches = [];
for (const file of collectFiles(repoRoot)) {
  const ext = path.extname(file).toLowerCase();
  if (!TEXT_EXTS.has(ext)) continue;
  const content = fs.readFileSync(file, "utf8");
  const lines = content.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    if (/[\u200b\u200c]/.test(lines[i])) {
      matches.push(`${path.relative(repoRoot, file)}:${i + 1}`);
    }
  }
}

if (matches.length > 0) {
  console.error("FAIL: Found zero-width Unicode characters (U+200B/U+200C) in:");
  for (const m of matches) console.error(`  - ${m}`);
  process.exit(1);
}
EOF
echo "PASS: Zero hidden zero-width Unicode characters."

echo ""
echo "=== 4. Audit, typecheck, reproducible bundle build, and test dental-production-mcp ==="
(
  cd -- "${REPO_ROOT}/mcp"
  npm audit --omit=dev --audit-level=high
  npm run typecheck

  BUNDLE_PATH="dist/bundle.cjs"
  if [ ! -f "${BUNDLE_PATH}" ]; then
    echo "FAIL: Tracked bundle is missing before build: mcp/${BUNDLE_PATH}" >&2
    exit 1
  fi

  PRE_BUILD_HASH="$(node -e 'const fs=require("fs"),c=require("crypto");console.log(c.createHash("sha256").update(fs.readFileSync(process.argv[1])).digest("hex"));' "${BUNDLE_PATH}")"
  npm run build

  if [ ! -f "${BUNDLE_PATH}" ]; then
    echo "FAIL: Build did not produce mcp/${BUNDLE_PATH}" >&2
    exit 1
  fi

  POST_BUILD_HASH="$(node -e 'const fs=require("fs"),c=require("crypto");console.log(c.createHash("sha256").update(fs.readFileSync(process.argv[1])).digest("hex"));' "${BUNDLE_PATH}")"
  if [ "${PRE_BUILD_HASH}" != "${POST_BUILD_HASH}" ]; then
    echo "FAIL: mcp/${BUNDLE_PATH} changed after 'npm run build' (pre=${PRE_BUILD_HASH}, post=${POST_BUILD_HASH})." >&2
    echo "Review and stage/commit the rebuilt bundle, then re-run verify-bundle.sh." >&2
    exit 1
  fi
  echo "PASS: mcp/${BUNDLE_PATH} builds cleanly and matches byte-for-byte (${POST_BUILD_HASH})."

  npm test
)

echo ""
echo "=== 5. Run agy plugin validate --strict ==="
if command -v agy >/dev/null 2>&1; then
  agy plugin validate "${REPO_ROOT}" --strict
else
  echo "WARNING: 'agy' CLI not found on PATH; skipping agy plugin validate."
fi

echo ""
echo "ALL VERIFICATION CHECKS PASSED."
