<!-- YXZYS | saeng-il ai [media] — © YXZYS @ saengil.ai -->
<!-- yxzys:sg:ai -->

# Dental Production Suite — Antigravity Guardrails

These rules apply whenever the `dental` (`agy-dental-production`) plugin is active.

## 1. Premiere Pro Timeline Safety & Serialization

- **Never mutate an original master sequence directly.** Duplicate the target sequence to a unique working name (e.g., `<OriginalName>_AGY_v1`), activate the working copy, and verify its identity before any cut, trim, move, or audio change unless the user explicitly overrides this rule.
- **Serialize all Premiere Pro writes through a single editor.** Parallel subagents (`invoke_subagent`) may perform read-only transcript parsing, reference corpus lookups, select verification, color/B-roll shot maps, brand/graphics specs, and `ffprobe` export QC concurrently, but only one agent may mutate the live Premiere project or active sequence at a time.
- **Preview before batch mutations.** Any edit with more than three clip operations, multi-track ripple deletes, rough-cut assembly, batch sync, or retiming requires a concrete preview and explicit user approval covering that exact plan before application.
- **Fresh idempotency keys & readback verification.** Every live Premiere mutation requires a fresh `idempotency_key` (when supported) and independent readback of the affected native state. `committed_unverified` is never treated as confirmed completion without readback.

## 2. Verbatim Transcript & Timebase Integrity

- **Never invent frames, estimate timestamps, or splice noncontiguous phrases into a single quote.**
- **Verify selects deterministically.** Whenever candidate interview selects or storylines are produced from timecoded transcripts, validate verbatim substrings, speaker attribution, and exact rational runtime using `dental_verify_selects` and `dental_calculate_timecode` from `dental-production-mcp`.
- **Preserve exact rational frame rates.** Never approximate `30000/1001` as `30`, `24000/1001` as `24`, or `60000/1001` as `60`. Respect drop-frame (`;`) versus non-drop-frame (`:`) notation and Premiere tick precision (`254016000000` ticks/sec).

## 3. Evidence Before Completion

- **Track sequence, review render, verified deliverable, and client approval separately** in the workspace project card (`dental_init_project_card` / `dental_upsert_deliverable`).
- **Verify exported files on disk before reporting delivery.** Run `dental_inspect_export_qc` (and `dental_compare_export_pair` for clean/captioned pairs) to confirm raster, rational frame rate, stream layout (including no audio stream on a silent website hero), integrated loudness (LUFS-I), true peak (dBTP), and decoded audio parity.
- **Never carry one practice's assets, quotes, cast clearances, or sync offsets into another practice.**
