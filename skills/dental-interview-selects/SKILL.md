---
name: dental-interview-selects
description: Choose verbatim, timecoded interview selects for dental patient testimonials, About the Practice films, dentist or team profiles, and new-patient welcomes. Guide story order, deterministic select verification, and interview camera cuts in Premiere.
---
<!-- YXZYS | saeng-il ai [media] — © YXZYS @ saengil.ai -->
<!-- yxzys:sg:ai -->

# Dental Interview Selects

Use the patient's point of view to choose what earns screen time. For an **About the Practice** film, build a 2–3 minute story that shows what brings the doctors together, what care looks like, and what a patient can expect. Use the brief to choose the cast. A request for one video per interview gets a separate list per person. A new-patient welcome centers the first visit. Apply the ensemble and runtime defaults only to the practice overview.

## Establish who spoke and where

1. Read all relevant timecoded interviews before selecting. Use **`dental_parse_transcript`** (from `dental-production-mcp`) on supplied SRT, VTT, or timecoded TXT transcripts, or read DOC/DOCX/Premiere project transcripts directly. Keep the source name and its time basis with each passage. Treat speaker labels as provisional even when no warning is given.
2. Map **individual turns** to speakers. Anchor identities with a self-introduction, a verified slate or footage, or an identification supplied by the editor. Use tenure, location, specialty, and adjacent turns to corroborate. A doctor can describe a colleague in the third person. A repeated label can belong to two different people. Correct the select's attribution while preserving the transcript text. Keep interviewer prompts out of the selects.
3. Choose a contiguous passage by one confirmed speaker with explicit In **and** Out points. Use the transcript's original precision and timecode notation. If only a paragraph is timed, use the whole timed passage or retrieve finer timed evidence before selecting part of it. A following cue's start serves as the prior Out only when the transcript format establishes that boundary. Never estimate an endpoint, invent frames, or guess a speaker.
4. Work with confirmed passages while resolving gaps. If a missing identity or timestamp prevents a required doctor or story from being represented, ask for the specific take, identification, or timed export needed. Keep that production question separate from the select list.

## Patient testimonials

Build one story per patient. Use these four spoken beats in order:

1. **Name.** Open with the patient's own introduction. Use the name they give on camera and put the lower third on their first clear appearance.
2. **How they found the practice.** Select the actual discovery story, such as driving past, reading reviews, or a friend's recommendation. Include tenure when it adds context.
3. **Treatment they received.** Let the patient name their own care. Follow with one concrete detail that helps the viewer understand what that visit was like for them. Keep any relative's treatment clearly attributed to that relative.
4. **Would they refer someone?** Close on the patient's own answer. A story about someone they referred or how they recommend the practice can answer this directly. Preserve the patient's reasons and qualifiers, and let the last words land before the end card.

Check all four beats by following the dialogue with the picture off. A name graphic can reinforce the spoken introduction. If a beat is missing, search the other takes, then identify the missing answer for a pickup before calling the testimonial complete.

## Practice and team stories

- **OPEN** with a line a new patient can understand immediately. A specific concern, a small moment of care, or a doctor's reason for listening can carry more weight than a list of credentials.
- **MISSION / PHILOSOPHY** gives the practice's shared belief. **SERVICES / PATIENT EXPERIENCE** shows what that belief changes during a visit. Prefer an example that makes the doctor's words tangible. **TEAM** shows how people work together. **CLOSE** lands on an invitation or reassurance in the speaker's own words. Use only sections earned by the footage.
- Weave all verified on-camera doctors through the overview. Give each multiple distinct contributions when available, ideally in different sections. Let one doctor's idea set up the next doctor's example. Check both appearance count and speaking time. Choose the strongest take of a repeated point and keep introductions brief. When a doctor has only one usable line, use it once and keep looking for another verified contribution in their remaining footage.
- Preserve every spoken word in each selected span, including repetitions, qualifiers, and imperfect grammar. Keep clinical claims, conditions, and promises in their original context. If a passage needs its question to make sense, find a self-contained answer. For practice overviews, introduce cast members through their own quotes. Never splice noncontiguous phrases into a single quotation.
- Verify total runtime and exact verbatim quotes using **`dental_verify_selects`** (and **`dental_calculate_timecode`** for frame-based timebases). Allow for any specified opening, pauses, and end card in the 120–180 second finished runtime. Drop a repeated idea as a whole before sacrificing a distinctive voice. If verified material cannot support the brief, flag the specific gap before presenting a list as complete.

## Deliver one select-only list

Use clear section headings and number selects continuously in playback order. Each entry carries the corrected speaker, an unambiguous source clip or sequence, the clock used (source timecode, clip elapsed, or sequence timecode), both original timestamps, and the verbatim quote:

```text
OPEN
01 | {Confirmed speaker} | {Clip or sequence} | {Clock} | IN {timestamp} | OUT {timestamp}
{Exact transcript passage}
```

Before delivery, run **`dental_verify_selects`** to confirm every quote matches the words inside its stated boundaries. Keep the delivered list free of narration, summaries, explanations, angle directions, and per-clip durations. Supply a 90-second list, a paper edit with cumulative runtime, or non-scripted B-roll suggestions only when requested. For a requested interchange file, use the target importer's supported format and validate source and timebase mapping before labeling it import-ready.

## Use the selects in Premiere

For project inspection or authorized assembly, use [Adobe Premiere Bridge](../adobe-premiere-bridge/SKILL.md). The ordered list is the edit decision input for the Premiere editor. A request for selects alone ends with the list.

- Resolve each source label to the actual project item or synced sequence. Translate transcript time to source and timeline positions using **`dental_calculate_timecode`** with the verified starting timecode, offsets, rational frame rate, and drop-frame setting. A sequence transcript may cross edits or different takes; trace each selected span through those cuts or use the verified synced sequence itself. Keep original transcript timestamps in the handoff.
- Build the dialogue cut first. Match first and last words to the recording and retain breaths that complete the thought. Use A-cam to establish the speaker and return to it for direct address. Use a synced B-cam for a change of emphasis or to cover a visible interview edit. Check eyeline and lip-sync at the switch and keep the chosen dialogue audio continuous. Stay on a strong shot when the alternate angle adds little.
- Use the bridge's working-sequence (`<OriginalName>_AGY_v1`), preview, and approval workflow. After assembly, verify speaker order, quote boundaries, camera sync, and actual sequence duration. Report the verified sequence and any unresolved production issue outside the select list.
