<!-- YXZYS | saeng-il ai [media] — © YXZYS @ saengil.ai -->
<!-- yxzys:sg:ai -->

# Dental Production Suite for Antigravity

[![saeng-il ai](https://img.shields.io/badge/saeng--il_ai-YXZYS-0a0a0a?style=flat-square&labelColor=1a1a2e)](https://saengil.ai)
[![License: MIT](https://img.shields.io/badge/License-MIT-22d3ee?style=flat-square&labelColor=0b1117)](LICENSE)

A portable, zero-host-path **Antigravity plugin** for end-to-end dental practice video production — from two-camera interview intake, verbatim select verification, and storyline assembly to live Adobe Premiere Pro editing and deterministic `ffprobe`/EBU R128 loudness export QC.

## One-Command Portable Install (Any Machine)

### Prerequisites
- **Node.js `>=20.19.0`** (runs both bundled MCP servers — no Python environment required)
- **ffmpeg / ffprobe** on `PATH` (optional; needed only for export QC tools)
- **Adobe Premiere Pro** (optional; needed only for live timeline editing)

### Install into Antigravity

```bash
# Install directly from GitHub
agy plugin install https://github.com/YXZYSME/agy-dental-production

# Or install from a local clone
git clone https://github.com/YXZYSME/agy-dental-production.git
agy plugin install ./agy-dental-production
```

### Optional: Enable Live Adobe Premiere Pro Bridge on a New Machine

```bash
./scripts/setup-premiere-cep.sh
```

Then restart Adobe Premiere Pro and open **Window > Extensions > MCP for Adobe Premiere Pro**.

---

## What's Inside the Bundle

```text
agy-dental-production/
├── plugin.json                      # Native Antigravity plugin manifest ("dental")
├── mcp_config.json                  # Portable MCP server wiring (zero hardcoded user paths)
├── rules/AGENTS.md                  # Shared production, Premiere serialization & QC guardrails
├── assets/logo.svg                  # Plugin icon
├── scripts/
│   ├── setup-premiere-cep.sh        # One-step Premiere CEP bridge setup for target machines
│   └── verify-bundle.sh             # Strict plugin, host-path, build & test verification
├── skills/
│   ├── dental-production-manager/   # Production hub + project card + quality/two-cam/film guides + anonymized retrospective
│   ├── dental-interview-selects/    # Verbatim timecoded selects & 4-beat patient testimonials
│   ├── dental-practice-storyline/   # Runtime-targeted storylines + 8 anonymized synthetic-practice reference archetypes
│   ├── dental-profile-edit/         # Reference V9 doctor profile, welcome & testimonial finishing
│   └── adobe-premiere-bridge/       # AGY-native Premiere Pro MCP bridge + audio sync & recovery
└── mcp/                             # Custom TypeScript MCP server (pre-bundled to dist/bundle.cjs)
    ├── src/                         # Strict TypeScript source (services, schemas, 11 registered tools)
    ├── dist/bundle.cjs              # Self-contained zero-install stdio server bundle
    ├── tests/                       # Unit + live stdio + ffmpeg QC integration tests
    └── evaluations/                 # 10 verified read-only MCP evaluation QA pairs
```

---

## Bundled MCP Servers

### 1. `prod` — `dental-production-mcp` (Pre-bundled, Zero `npm install` Required)

Runs directly via `node mcp/dist/bundle.cjs` and exposes **11 deterministic tools** with Zod validation, `structuredContent`, pagination, and tool annotations:

| Tool | Mode | Purpose |
|---|---|---|
| `dental_parse_transcript` | Read-only | Parse SRT, WebVTT, Premiere TXT, or bracketed TXT transcripts into structured cues, speakers, and clock basis |
| `dental_verify_selects` | Read-only | Deterministically verify verbatim quotes inside `[IN, OUT]`, single-speaker ownership, runtime bounds, and speaker balance |
| `dental_calculate_timecode` | Read-only | Exact rational frame-rate (`30000/1001`, `24000/1001`, `60000/1001`), SMPTE DF/NDF, slow-mo conform, and BigInt Premiere tick math |
| `dental_list_reference_films` | Read-only | List the 8 anonymized synthetic-practice dental reference archetypes (3 dialogue + 5 visual records) |
| `dental_get_reference_film` | Read-only | Inspect structured cues, timestamps, speakers, and pattern notes for one reference archetype |
| `dental_search_reference_corpus` | Read-only | Search across all 8 anonymized synthetic-practice reference archetypes by topic, service, visual beat, or speaker |
| `dental_init_project_card` | Write | Initialize `dental-project-card.json` + `dental-project-card.md` in a practice workspace |
| `dental_get_project_card` | Read-only | Audit a workspace project card for open decisions and unverified deliverables |
| `dental_upsert_deliverable` | Write | Track each film and variant separately (editable sequence, review render, verified deliverable, client approval, published) |
| `dental_inspect_export_qc` | Read-only | Run `ffprobe` + `ffmpeg` EBU R128 loudness (`-18 ± 2 LUFS-I`, `≤ -1.0 dBTP`), rational rate, frame count, and silent-hero 0-audio checks |
| `dental_compare_export_pair` | Read-only | Verify clean vs. captioned export parity (frame count, rational rate, and decoded 48 kHz stereo PCM SHA-256 hash) |

### 2. `ppro` — Adobe Premiere Pro MCP Bridge (`premiere-pro-mcp@1.31.0`)

Wired portably via `npx -y premiere-pro-mcp@1.31.0` (`PREMIERE_BRIDGE_MODE=cep`, `PREMIERE_MCP_TOOL_PACKS=full`) with zero machine-specific paths. Short server IDs (`dental` + `prod` / `ppro`) keep all MCP tool identifiers well within Antigravity's 64-character tool-name limit.

### Security & Third-Party Bridge Notes

- **Third-Party `npx` Trust Boundary (`premiere-pro-mcp@1.31.0`):** Unlike `prod` (which runs the self-contained, pre-bundled `mcp/dist/bundle.cjs` tracked in this repository), the optional `ppro` server and `scripts/setup-premiere-cep.sh` invoke the third-party npm package `premiere-pro-mcp@1.31.0` via `npx -y`, which resolves transitive npm dependencies at runtime. If you do not need live Premiere Pro timeline control, omit running `setup-premiere-cep.sh` and remove the `ppro` entry from `mcp_config.json`; in stricter environments, audit or lockfile-pin the package locally instead of dynamic `npx` execution.
- **Telemetry Opt-Out:** Both `mcp_config.json` (`ppro.env`) and `scripts/setup-premiere-cep.sh` pass `POSTHOG_API_KEY=""` and `DO_NOT_TRACK="1"` to opt out of third-party telemetry when invoking `premiere-pro-mcp`.
- **Scoping `PREMIERE_MCP_TOOL_PACKS`:** `mcp_config.json` sets `"PREMIERE_MCP_TOOL_PACKS": "full"` for complete Premiere Pro CEP/ExtendScript editing coverage. To enforce least-privilege access on sensitive client workstations, change `PREMIERE_MCP_TOOL_PACKS` in `mcp_config.json` to only the specific tool packs you need (or remove `ppro` entirely when running read-only transcript/QC workflows).

---

## Development & Verification

```bash
# Run all checks: host-path & zero-width char scans, prod npm audit, TypeScript typecheck, reproducible esbuild bundle check, Vitest E2E suite, and agy plugin validate --strict
./scripts/verify-bundle.sh
```

To iterate on the custom MCP server:

```bash
cd mcp
npm install
npm run build   # runs tsc + esbuild -> dist/bundle.cjs
npm test        # runs unit + live stdio MCP + ffmpeg QC tests
```

## License

MIT License — © 2026 YXZYS @ saengil.ai
