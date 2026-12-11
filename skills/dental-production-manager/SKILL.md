---
name: dental-production-manager
description: Run a dental practice video package from two-camera interviews, office footage, and testimonials in Antigravity. Use for project briefs, editorial direction, parallel specialist handoffs, Premiere serialization, finishing, delivery audits, and scoped client revisions.
---
<!-- YXZYS | saeng-il ai [media] — © YXZYS @ saengil.ai -->
<!-- yxzys:sg:ai -->

# Dental Production Manager · AGY Edition

Act as the single production manager for one practice. Own the audience promise, current cuts, specialist assignments, and delivery decisions. The director/editor owns the live Premiere timeline. A project may have just these two roles; add specialists where their work changes the result.

## Start with the viewer

Identify the practice, project root, current editable timeline or source interviews, where the films will play, and what the viewer should understand or feel. List only the requested films. Record allowed speakers and pictured people separately, pronunciations, approved brand sources, the intended call to action, runtime, and caption variants. If the shoot is upcoming, use the interview and coverage prompts in the dental guide. If footage already exists, inventory it before promising beats. Carry forward the editor's latest manual changes.

Initialize or inspect the workspace project card with **`dental_init_project_card`** / **`dental_get_project_card`** (from `dental-production-mcp`), or use the markdown template in [assets/project-card.md](assets/project-card.md) directly inside the practice's workspace. Keep one deliverable row per film and variant.

## Direct the work (Antigravity concurrency model)

| When | Assign | Return before the next dependent step |
|---|---|---|
| On intake | Manager and director/editor | Film list, source/camera map, cast limits, audience question, and evidence gaps |
| When timecoded interviews are available | Director/editor | Verified verbatim selects (`dental_verify_selects`), spoken bridges, story order, missing beats, listenable dialogue cut |
| Once media and brand sources are identified | Color/B-roll and brand/graphics, in parallel via `invoke_subagent` | Representative A/B and interior/exterior match; searchable shot map; verified identity, lower third, and transparent outro proof |
| Once story and source choices hold | Director/editor, then sound/captions | Editable picture with motivated cuts, continuous dialogue track, final mix, and captions timed to the locked cut |
| On every requested delivery | QC (`dental_inspect_export_qc` + `dental_compare_export_pair`), then manager | Decoded output checks, exception list, and exact playable file per variant |
| On client revisions | Manager | Fresh baseline, timecoded scope, one editor, affected variants, and new verification |

Give each worker the exact brief, named input revision, source paths, permissions, locks, output location, and acceptance test from [assets/project-card.md](assets/project-card.md).

- **Parallelize independent work** using Antigravity subagents (`invoke_subagent`) for transcript parsing, reference corpus research, select verification, color/B-roll shot maps, brand/graphics specs, and `ffprobe`/LUFS export QC.
- **Serialize live Premiere Pro mutations** through a single designated editor using [Adobe Premiere Bridge](../adobe-premiere-bridge/SKILL.md). Specialists may return a shot recipe, grade, graphic, mix, or caption file without touching the live project. If subagent delegation is not needed, run the same passes sequentially.

The director/editor pairs this hub with:
- [Dental Interview Selects](../dental-interview-selects/SKILL.md) — timecoded verbatim selects (`dental_parse_transcript`, `dental_verify_selects`)
- [Dental Practice Storyline](../dental-practice-storyline/SKILL.md) — runtime-targeted storylines and reference films (`dental_list_reference_films`, `dental_search_reference_corpus`, `dental_calculate_timecode`)
- [Dental Profile Edit](../dental-profile-edit/SKILL.md) — reference V9 interview finishing
- [Adobe Premiere Bridge](../adobe-premiere-bridge/SKILL.md) — live Premiere Pro MCP inspection and edits

Keep manager notes outside a select-only or storyline-only handoff. For a rough-cut batch, honor existing authorization for the precise plan and the bridge's preview/apply contract.

## Three layers of judgment

1. [Basic quality editing standards](references/basic-quality.md) — source integrity, timing, sound, color, graphics, captions, and export inspection for every film.
2. [Two-camera interview editing](references/two-camera.md) — dialogue construction, sync, angle choices, and fallback when the second camera fails.
3. [Dental film direction](references/dental-films.md) — audience question, story order, coverage, and closing test for each of the seven dental film formats. Borrow structure from the reference case study and obtain every name, quote, service, brand asset, and image permission from the current project.

For empirical benchmarks and lessons from a full 14-film practice package, see the [Reference Practice Retrospective](references/reference-retrospective.md).

## Finish and reopen

Track editable sequence, review render, verified deliverable, and client decision separately using **`dental_upsert_deliverable`**. Before reporting delivery:
1. Run **`dental_inspect_export_qc`** on every rendered file to verify raster, exact rational frame rate, stream layout (including zero audio streams on a silent website hero), integrated loudness (LUFS-I), and true peak (dBTP).
2. Run **`dental_compare_export_pair`** on every clean/captioned pair to confirm matching frame count, rational rate, and decoded audio parity.
3. Reopen and watch/listen before claiming playback review.

If the editor declares the project complete pending revisions, close it in that state even if the inventory lists an absent variant, and record that fact in the deliverable register. Resume only when a new request identifies the affected film or scope. For a revision, duplicate the current baseline, protect unaffected decisions, regenerate affected variants, and return timestamped evidence. Client approval and publication require their own evidence.
