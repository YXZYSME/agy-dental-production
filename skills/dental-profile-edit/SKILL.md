---
name: dental-profile-edit
description: Edit or finish dental interview films in Premiere using the Reference V9 timing style. Use for patient testimonials, individual dentist profiles, doctor-led welcomes, and revisions to existing cuts.
---
<!-- YXZYS | saeng-il ai [media] — © YXZYS @ saengil.ai -->
<!-- yxzys:sg:ai -->

# Dental Profile Edit

Build the film around what a prospective patient wants to know about this doctor. For a new cut, use the requested speaker, runtime, and cast. For a revision, start from the editor's latest timeline, including manual trims, B-roll choices, and mix. A request for color, graphics, or audio alone stays within that pass. Use [Adobe Premiere Bridge](../adobe-premiere-bridge/SKILL.md) for live edits.

## Patient testimonials

Use the [patient testimonial sequence in Dental Interview Selects](../dental-interview-selects/SKILL.md#patient-testimonials) for the dialogue edit. Check the spoken name, discovery story, treatment, and referral close on the actual timeline. Let the patient be visible for the recommendation and carry the music into the practice outro after the final word.

## Doctor profiles and welcomes

1. **Introduce the person.** Let the doctor's first words begin over a short view of the practice when the image helps establish place. Reveal their face early and put their name and role on the first clear view that leaves enough time to read it.
2. **Move from belief to an example.** Follow the introduction with one thing the doctor believes about dentistry. Find a concrete moment that shows what that belief changes for someone in the chair. Then bring out what is specific to this doctor or practice. For a welcome, follow the questions a first-time visitor would actually have.
3. **Find the ending in the interview.** Look for a complete thought addressed to the patient, such as an invitation or reassurance. Give the last word room to land as the branded outro begins. Keep a single-doctor profile in that doctor's voice. Use verified, contiguous quotes from the current interview and retain their qualifiers. [Dental Interview Selects](../dental-interview-selects/SKILL.md) and **`dental_verify_selects`** cover source timecodes and speaker checks.

## Choose the picture by listening

- Keep the clearest synced interview audio running under picture changes. Establish the doctor on A-cam. Use the closer or alternate angle for a change of thought, an expression, or a join between takes. Match the mouth movement and eyeline at the cut. Let a strong answer play on one angle.
- Make each cutaway illustrate the phrase under it. Listening to concerns can cut to a chairside conversation. Explaining an option can cut to the doctor showing something at a workstation. Let the action read, then return to the face when expression carries the next line. Use only people and footage allowed by the brief.
- **Reference V9 timing pattern.** In the benchmark doctor profile cut, the doctor starts speaking about half a second into the aerial opening. The lower third appears around ten seconds. The final welcome runs over the practice sign and leads into about five seconds of logo animation. Borrow the relationship between voice, picture, and logo; set exact timing from the new performance.

## Finish and verify

- **Color.** Identify the camera profile and any existing conversion. Apply the matching technical LUT or color-managed transform once to log footage. Use a well-exposed interview frame as the reference. Compare the same face across A/B cuts for brightness and tint, then grade clinical cutaways for believable skin and neutral whites. Adjust a dark exterior sign separately so its lettering reads.
- **Sound.** Set dialogue for intelligibility first. Bring the music under the quietest sentence and check it again under the closing line. Listen to supplied processed audio for music already mixed in before adding another bed. Carry the music through the logo and fade it at the intended picture ending.
- **Graphics and playback.** Use this practice's approved lower third and outro. Inspect the rendered logo, contact text, and fade over the final shot. If an online template renders color bars, use the practice's verified rendered outro with alpha at the same In and Out, and inspect the ending again.
- **Export QC.** Run **`dental_inspect_export_qc`** (and **`dental_compare_export_pair`** when delivering clean + captioned variants) to confirm frame rate, raster, loudness (near −18 LUFS-I, ≤ −1.0 dBTP), and stream integrity. Check the first and last frames, A/B sync, cutaways, and any black or audio-only tail against the intended edit. Save the editable sequence and record the verified version in the workspace project card via **`dental_upsert_deliverable`**.
