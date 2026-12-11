<!-- YXZYS | saeng-il ai [media] — © YXZYS @ saengil.ai -->
<!-- yxzys:sg:ai -->

# Audio Edits and Synchronization

Read this for audio-only trims, J/L cuts, ducking, or synchronization. Apply the main bridge skill's inspection, working-sequence (`<OriginalName>_AGY_v1`), and batch-preview rules.

## J-cuts, L-cuts, and music

- A J-cut leads incoming audio beneath outgoing picture; an L-cut carries outgoing audio beneath incoming picture. When the user supplies no duration, propose/use 12–24 frames as a starting range only when source handles and the inspected cut permit it. Keep the video edit fixed unless the direction says otherwise, and verify linked A/V relationships after the audio change.
- "Duck the music" targets an identified music clip/track under actual dialogue. A1 is a convention, not proof of dialogue. A starting range around −16 to −20 dB may suit the direction, but distinguish absolute clip level from gain reduction and adapt to the existing level. Inspect overlaps and use smooth keyframes; check audible results before claiming the mix is finished.
- Discover effect/property names and units before setting levels. A raw `Volume > Level` property may be normalized; use an advertised dB-aware operation or its documented conversion rather than passing dB into an unknown raw property.
- Keyframe tools can use clip-relative, media, or sequence time. Verify the declared time domain and native key times/values. For a mute/duck window touching the clip head or tail, inspect endpoint keys so a base-level endpoint does not accidentally ramp an entire covered region back up.

## Camera and recorder synchronization

1. Inventory the requested sources and their full durations, existing source marks, native rates, channels, and actual audio provenance. A WAV extracted from a camera is not a treated or external-recorder recording. Identify the primary audio from the user's direction and source evidence; do not hard-code a camera label.
2. Use reliable common timecode when its shared origin is established, otherwise a slate or waveform correlation. Creation dates, matching filenames, and timeline placement at zero do not establish sync. For waveform matching, inspect several separated windows and useful channels; record the measured offset, sign convention, and uncertainty. A planning/review tool that accepts a supplied offset does not measure it.
3. Declare the sign explicitly. For example, if `reference source time = candidate source time + offset`, candidate timeline start minus reference timeline start equals that offset. Quantize to the sequence frame grid via `dental_calculate_timecode` for frame-bound video, keeping the measured offset and rounding error. Treat changing offsets over time as possible drift; do not silently retime to hide it.
4. Preview the source-to-sequence placements, track mapping, source In/Out, and audio coverage. Keep full takes unless trims were requested. Separate camera tracks with an explicitly verified primary/backup audio policy are ordinary synchronized tracks; do not label them native multicam unless a multicam structure was created and verified.
5. In the working sequence, preserve each camera's embedded A/V relationship and place paired sources without shifting existing material unexpectedly. Confirm both required video and audio streams landed on the intended tracks. Source-based sequence creation can establish the source's native settings; still read those settings back.
6. Avoid doubling phase-shifted microphones during overlaps. Use the selected primary audio and retain authorized fallback coverage at heads/tails or missing takes. Do not mute an entire backup track when it contains unique audio the user wants preserved. Verify keyframe storage and coverage boundaries.

Finish by distinguishing measured waveform agreement and native clip placement from listening/lip-sync acceptance. Review beginning, middle, and end playback when final audible sync is part of the requested deliverable.
