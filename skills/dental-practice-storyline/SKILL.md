---
name: dental-practice-storyline
description: Construct a runtime-targeted storyline for a short dental practice video from timecoded interview transcripts. Use when the requested deliverable is an ordered narrative with verbatim soundbites, a visual hook and branded outro, and structural notes.
---
<!-- YXZYS | saeng-il ai [media] — © YXZYS @ saengil.ai -->
<!-- yxzys:sg:ai -->

# Dental Practice Storyline

Read the supplied SRT, VTT, or timecoded TXT in full (or parse it deterministically with **`dental_parse_transcript`**). Use the requested duration in seconds or the requested range. Default to 60–90 seconds when the brief gives neither. Extract the practice name from the brief or transcript. Use "Unspecified" if neither identifies the practice. If the transcript is absent or has no usable timing, request the timed transcript before constructing a storyline.

## Construct the arc

Read [references/story-patterns.md](references/story-patterns.md) — or query the bundled reference corpus via **`dental_list_reference_films`**, **`dental_search_reference_corpus`**, and **`dental_get_reference_film`** — and consult the closest matching reference before choosing quotes. The supplied files are the primary knowledge base for structure. Draw every spoken line and practice-specific claim from the current interview. Use the original 60–90 second brief as a timing guide and adapt it to the requested runtime. On a 90-second cut:

- **0–10 seconds · Hook/Establishment.** Establish who or where we are. Use a brief visual opening when it gives the viewer a sense of place. Use `"N/A - Visual Beat"` for a visual-only block. A strong local introduction can open on the first spoken word, as in Oak Hollow Dental Group (`oak_hollow_dental`), with the establishment beat immediately following or overlapping.
- **By 20 seconds · Introduction.** Establish the dentist's identity early through a self-introduction, local connection, or a brief credential. The opening can lead from hook and introduction into philosophy, services, or environment. For the introduction -> facility -> services opening, let the introduction begin during the visual hook.
- **20–70 seconds · Body.** Choose two to four beats from philosophy/values, services/expertise, technology, facility/environment, team/culture, and patient experience. Give a broad promise one concrete example, then let another voice explain why it matters. In an ensemble, pass the story between people with distinct firsthand knowledge and return to the opening idea. In a welcome, follow the visitor's questions from arrival through one actual action and a reassuring close. Include a tool or service when the speaker can connect it to a decision, a comfort, or an outcome.
- **70–85 seconds · Closing.** Select a final spoken thought that resolves the opening idea, reassures the listener, or invites them to the practice.
- **Final ~5 seconds · CTA/Outro.** Reserve a visual beat for brand reinforcement. Use the same visual-beat literal as the hook.

Adapt these windows to the requested runtime. Keep the hook in the first ten seconds, identify the dentist within the first twenty when supported, and allow about five seconds for the outro when feasible. For short cuts, tighten the hook and use fewer body beats. Let a specific, self-contained thought finish before changing subjects.

## Quote and timecode rules

- Each spoken block is one continuous passage from one speaker. Preserve the words, order, qualifiers, and meaning. Omit interviewer questions unless the brief explicitly calls for them. Discard answers that become misleading or unintelligible without their question.
- Copy genuine source In and Out timestamps at the transcript's precision. With cue-level timing, use complete cues. Combine consecutive cues only when they form one uninterrupted passage from the same speaker. Keep separate excerpts in separate blocks. Use a following cue's start as an Out only if the source format defines it that way. If timing is too coarse, choose another passage or request a finer transcript.
- Label each quote's range as **Source**. Include the transcript or clip identifier on that same line when multiple sources are used. For the hook and outro, label the planned range **Story** and give elapsed positions in the constructed video. A visual placeholder carries no transcript citation.
- Build the duration from the selected source spans plus the visual-only time using **`dental_verify_selects`** and **`dental_calculate_timecode`**. Count an overlapping visual hook once and exclude alternatives. For frame-based timecode, use the documented rate and drop-frame convention. If these are needed and unavailable, ask for the timebase. Report the actual estimated total even when the available material falls short of the requested duration.
- Omit unsupported spoken beats. Record each missing critical beat (introduction, closing, or a beat required by the brief) as `Missing Beat: [name]` under Structural Notes. Optional body categories may be absent. For a weak section, include an alternative only when a genuine timed quote is available.

## Output contract

Return only the fields below, in order. Repeat the beat block in playback order. Fill in actual values and use "None" for empty notes. Include no preamble, narration, goals, visual descriptions, camera or B-roll directions, editorial advice, or explanation.

```text
Practice Name: [Practice name]
Video Duration Target: [Requested seconds or range] seconds

CONSTRUCTED STORYLINE

[BEAT NAME]
Timecode Range: [Source (identifier if needed) or Story] [Start]–[End]
Direct Quote: "[Verbatim quote or N/A - Visual Beat]"

STRUCTURAL NOTES:
Total Storyline Duration (Estimated): [Seconds] seconds
Missing Beats: [Missing Beat: name, or None]
Alternative Soundbites: [Beat name | Source (identifier if needed) Start–End | "Verbatim quote", or None]
```
