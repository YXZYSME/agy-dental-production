---
name: adobe-premiere-bridge
description: "Inspect, edit, synchronize, and save Adobe Premiere Pro projects through the connected Premiere MCP bridge in Antigravity. Use for live Premiere timeline work, spoken editing directions, and bridge connection or recovery diagnostics."
---
<!-- YXZYS | saeng-il ai [integration] — © YXZYS @ saengil.ai -->
<!-- yxzys:sg:ai -->

# Adobe Premiere Bridge · AGY Edition

Operate the user's intended Premiere Pro project through the Premiere MCP tools actually registered in the current Antigravity session. Skill invocation alone does not authorize timeline edits, connector installation, application restarts, or exports.

## Connect and map capabilities

1. **Discover the registered Premiere MCP server.** When the `dental` plugin is active, its `mcp_config.json` registers the Premiere bridge under `ppro` (running `premiere-pro-mcp@1.31.0` in CEP mode; standalone setups may register `premiere-pro-leancoderkavy`). Confirm the exact registered server name in the active `<mcp_servers>` list rather than assuming it is identical across machines. Prefer these MCP tools over custom subprocess clients or UI automation.
2. **Inspect schemas lazily before calling.** Antigravity loads plugin MCP tools lazily — read the specific tool schema file for any tool you plan to invoke before calling `call_mcp_tool`. If `get_capabilities` is registered, call it with concise task keywords in `tool_query` and `tool_limit: 10`. A catalog entry is usable only if registered and its authority/backend requirements are satisfied. Tool counts, package versions, and remembered names are not a contract.
3. **Verify live host access.** Call `verify_premiere_connection` without an explicit backend parameter so the bridge runs its automatic diagnostic selection. An explicit backend is a diagnostic without fallback; it does not reroute other tools. Do not retry an uncertain mutation through a different backend.
4. **Read narrow live targets.** Inspect the live project, active sequence, and requested target with the narrowest available reads. Sequence IDs, project-item IDs, and timeline-clip IDs are distinct. Resolve them from live evidence and preserve exact tick strings.

If the server is absent, the connection check fails, or the host requires recovery, read [references/bridge-recovery.md](references/bridge-recovery.md). Configuration alone never proves access to Premiere.

## Inspect before editing

Before a cut, trim, move, transition, or audio change, capture:

- Project path and target sequence identity; exact rational frame rate or frame timebase; CTI position and duration.
- Affected clips' source identity, timeline start/end, source In/Out, and current tracks.
- Relevant A/V links, locks, sync-locks, neighboring clips, and source handles. Inspect properties separately when the operation affects effects, levels, markers, or transitions.

Examples exposed by `premiere-pro-mcp` include `get_project_info`, `get_active_sequence`, `get_sequence_settings`, and `get_playhead_position`; always verify exact schemas before use. Bounded pages are not complete inventories: follow returned pagination until the required scope is covered. Re-read after mutations because page offsets and clip IDs can change.

Honor explicitly named tracks. If a tool also operates on linked tracks, choose a scoped alternative or ask before expanding the edit; a V1-only instruction does not automatically authorize an A1 cut.

Use **`dental_calculate_timecode`** (from `dental-production-mcp`) or native rational frame arithmetic for all time math. For rate `numerator/denominator`, a duration of `N` frames is `N * denominator / numerator` seconds. Never turn `30000/1001` into `30`, or `24000/1001` into `24`. Distinguish source time, clip-relative time, sequence time, audio samples, and display timecode; respect the sequence's drop-frame setting. Do not convert large Premiere tick strings (`254016000000` ticks/sec) through imprecise floating-point math.

## Preserve the working edit

- **Clone before mutating a master sequence.** Before modifying an original master sequence, duplicate it under a unique working name such as `<OriginalName>_AGY_v1`, activate the duplicate, and verify its identity. An already established working sequence may be reused. Only an explicit user override permits editing the master directly. A project file copy alone does not replace the sequence-clone rule.
- **Preserve source media.** Creating a new sequence needs no master clone. Preserve existing sequences and all source media. Never delete source files, unlink media, or remove master clips from bins as part of editing; manipulate timeline instances within the authorized working sequence.
- **Preview batch edits.** For up to three clip operations, execute the clear, authorized edit and verify it. More than three cuts or clip operations, multi-track ripple deletes, rough cuts, batch sync assembly, and retiming require a concrete preview. Use a supported preview/apply pair when available; otherwise present a compact cut list with tracks, source ranges, timecodes, and expected duration changes.
- **Honor explicit approval.** Apply a batch only when approval covers that exact preview. Existing explicit approval remains valid for the unchanged plan; do not ask again. A token is not user approval. A changed or expired preview requires regeneration and review of any material change before application.
- **Serialize live host state.** Serialize reads and writes that share selection, active sequence, CTI, or timeline state through one Antigravity agent (never let parallel subagents write to Premiere concurrently). Use `expected_project_path` and supported target guards for CEP; use advertised snapshot/identity guards for UXP. Never pass a CEP-only guard to UXP.
- **Idempotency.** Give each intended mutation a fresh supported `idempotency_key`. Retain the key and receipt for reconciliation. Never blindly retry, recycle an apply token, or switch transports to bypass a refusal.

## Interpret editing direction

For dental practice interview selects, story assembly, or A-cam/B-cam decisions, use [Dental Interview Selects](../dental-interview-selects/SKILL.md) alongside this bridge.

Normalize "be one" / "v one" to V1, "hey one" / "a one" to A1, and corresponding numbered tracks. "Here," "cursor," and "play head" mean the freshly read CTI. Head and tail mean the clip's In and Out boundaries. Spoken "one twenty-four ten" can mean `00:01:24:10`; validate against frame rate, duration, and context. Ask one short question when multiple targets or timecode readings remain plausible.

For J-cuts, L-cuts, ducking, or camera/external-recorder synchronization, read [references/audio-sync.md](references/audio-sync.md). Never carry a previous project's camera preference, measured offsets, subject names, or approved cut list into a new project.

## Verify, save, and report

After every edit, read back the affected native state and compare it to the intended identity, placement, source bounds, links, and properties. For ripple operations also inspect affected downstream A/V and relevant unaffected tracks. `isError` or `ok: false` is failure. An acknowledgement, queue submission, or `committed_unverified` receipt is not confirmed completion; reconcile it through independent readback before continuing dependent work.

Distinguish stored timeline/keyframe verification from rendered motion, audible mix, lip-sync, and editorial acceptance. Sequence duplication may verify identity without verifying audio routing. Inspect rendered or played output when the requested result needs that evidence; do not export merely to test a connection.

On "save" or "save for now," verify the current intended project, call its save operation, and check the save receipt and saved-file evidence. For an unsaved project, establish the intended destination before Save As. "Save for now" ends editing after verification. Reconcile a blocked save through [references/bridge-recovery.md](references/bridge-recovery.md), not repeated save calls.

Keep active-edit confirmations to one or two sentences: `[Action] on [track/clip/sequence] @ [timecode] ([what was verified]).` For a project-wide save, use the project name instead of an irrelevant timecode. Report partial or unverified work plainly.
