<!-- YXZYS | saeng-il ai [media] — © YXZYS @ saengil.ai -->
<!-- yxzys:sg:ai -->

# Dental Production Project Card

Use `dental_init_project_card` (from `dental-production-mcp`) to generate and track this card programmatically in the practice's workspace, or fill out the fields below directly for a desk review.

**Practice / project ID** ·  
**Producer / timeline editor / QC reviewer** ·  
**State** · Intake / editorial / finishing / verified delivery / closed pending client revisions  
**Project root, current Premiere file, source bins and delivery folder** ·  
**Audience, placement, one-sentence promise, CTA** ·  
**Cast in dialogue / people allowed on screen / cleared assets and restrictions** ·  
**Approved roster, pronunciation, brand sources, music and usage notes** ·  
**Current sequence, last hand edit, date and revision / accepted reference** ·  
**Technical brief** · Raster, exact rate/timebase, output color, audio reference and range, clean/open/selectable or sidecar captions, hero duration/crops  
**Open decisions or missing inputs, owner and affected films** ·  

## Deliverable register

Duplicate a row for each film and each requested variant (or register rows via `dental_upsert_deliverable`). For a first cut, the expected story beats belong on its row even while delivery evidence is empty.

| Film / viewer question | Cast, required beats and runtime | Baseline sequence ID + revision | Variant + destination | Exact rendered file, duration / frames and rate | Evidence, exceptions and state |
|---|---|---|---|---|---|
| | | | Clean / open captions / selectable / sidecar / silent | | |

## Specialist work order

| Field | Fill in before dispatch |
|---|---|
| Job, owner, reviewer and decision due | One film, pass and next dependent handoff |
| Input authority | Project path, source IDs, clock/rate, precise sequence revision and latest manual change |
| Creative direction | Audience question, required story beats, cast, reference and deliverable variant |
| Scope and locks | What may change; areas that must retain source, timing, dialogue, mix, color, graphics or captions |
| Output | Artifact, output path and whether the worker may write media, a new sequence or only report findings |
| Acceptance | Two or three checks that decide whether the next person can use the output |
| Return | Result, file, version, test/timecode evidence, exceptions, next owner |

## Examples of a brief a worker can act on

- **Director/editor — owner profile.** Use this doctor's synced interviews and last hand-edited sequence. Return a dialogue cut and verified quote list (`dental_verify_selects`) with source In/Out. Establish identity and tenure before first-visit philosophy. Give one service a concrete purpose, then distinguish the separate patient case. Verify the question is understandable from the answer. Report a missing career-origin quote and leave room for a team close. Keep the original sequence intact.
- **Color/B-roll — two-camera and office pass.** Inputs are the locked shot list, original profile metadata and chosen hero portrait. Return a sample of both camera angles on the same face, one mixed-light operatory and one exterior; name the transform and which clips already have it. Resolve exposure and tint differences before propagating the look. Return shot IDs and source ranges for cutaways, including any restricted people or screens. Keep dialogue timing locked.
- **Brand/graphics — current practice.** Use the approved roster and the supplied practice brand sources. Record the exact source for the logo and CTA; check name and role spellings. Return a reusable lower third and editable outro plus alpha-capable render. Supply a composited frame with the longest name and a caption visible, and a frame where the CTA is fully readable. Flag conflicting contact information for the producer. Do not infer an unverified service or credential from a design reference.
- **Sound/captions — locked picture.** Use the reference mix, separate dialogue/music stems and frame-accurate final picture. Return mix and cue file against that revision, noting LUFS-I/dBTP after encoding (`dental_inspect_export_qc`). Verify pronunciation, quietest line, first and last cue, and music exit. A new picture duration sends this pass back to the current sequence.
- **QC — rendered delivery.** Open each file in the register and run `dental_inspect_export_qc` (plus `dental_compare_export_pair` on clean/captioned pairs). Check the actual first and last spoken thought and timestamps for required beats. Check loop or outro, lip sync, peaks, stream layout and caption visibility at representative times. Record the file actually viewed, pass/issue and affected derivatives. The manager decides project closeout.

## Client revisions

Record the request verbatim, film/variant and timecode, newest editable baseline, allowed changes and affected derivatives. Preserve prior exports. Return one dated decision per issue with the new file, timestamp and verification. Keep "sent," "client approved" and "published" distinct from internal completion.
