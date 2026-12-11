/**
 * ──────────────────────────────────────────────────────
 * YXZYS | saeng-il ai [development]
 * © YXZYS @ saengil.ai — SPDX-License-Identifier: MIT
 * ──────────────────────────────────────────────────────
 */

import os from "node:os";
import { describe, expect, it } from "vitest";
import { CHARACTER_LIMIT } from "../src/constants.js";
import { buildToolResult } from "../src/schemas/tools.js";
import {
  canonicalSpeaker,
  loadTranscriptText,
  parseTranscript,
  verifySelectsAgainstTranscript,
} from "../src/services/transcript.js";
import { ResponseFormat } from "../src/types.js";

const SAMPLE_SRT = `1
00:00:01,000 --> 00:00:05,500
Dr. Lee: Welcome to Bright Smile Dental. My name is Dr. Hannah Lee.

2
00:00:06,000 --> 00:00:12,000
Dr. Lee: When a nervous patient sits down, the first thing we do is just listen.

3
00:00:13,000 --> 00:00:18,500
Dr. Patel: Having our lab in-house lets us match custom crowns in a single visit.
`;

describe("transcript parsing and verbatim select verification", () => {
  it("parses SRT cues and detects unique speakers", () => {
    const parsed = parseTranscript(SAMPLE_SRT, "interview.srt");
    expect(parsed.format).toBe("srt");
    expect(parsed.spokenCueCount).toBe(3);
    expect(parsed.speakers).toEqual(["Dr. Lee", "Dr. Patel"]);
    expect(parsed.totalDurationSeconds).toBe(18.5);
  });

  it("passes verbatim selects and calculates speaker balance", () => {
    const parsed = parseTranscript(SAMPLE_SRT, "interview.srt");
    const audit = verifySelectsAgainstTranscript(
      parsed,
      [
        {
          section: "OPEN",
          speaker: "Dr. Lee",
          in_time: "00:00:01,000",
          out_time: "00:00:05,500",
          quote: "Welcome to Bright Smile Dental. My name is Dr. Hannah Lee.",
        },
        {
          section: "SERVICES",
          speaker: "Dr. Patel",
          in_time: "00:00:13,000",
          out_time: "00:00:18,500",
          quote: "Having our lab in-house lets us match custom crowns in a single visit.",
        },
      ],
      { targetMinSeconds: 8, targetMaxSeconds: 15 }
    );

    expect(audit.allPassed).toBe(true);
    expect(audit.totalSelectedSeconds).toBe(10);
    expect(audit.withinTargetRange).toBe(true);
    expect(audit.speakerBalance).toHaveLength(2);
  });

  it("flags paraphrased quotes and speaker mismatches", () => {
    const parsed = parseTranscript(SAMPLE_SRT, "interview.srt");
    const audit = verifySelectsAgainstTranscript(parsed, [
      {
        section: "OPEN",
        speaker: "Dr. Patel",
        in_time: "00:00:01,000",
        out_time: "00:00:05,500",
        quote: "Welcome to our office, I am Dr. Lee.",
      },
    ]);

    expect(audit.allPassed).toBe(false);
    expect(audit.results[0].verifiedVerbatim).toBe(false);
    expect(audit.results[0].speakerMatched).toBe(false);
    expect(audit.results[0].issues.length).toBeGreaterThanOrEqual(2);
  });

  it("fails speaker verification when normalized speaker is empty (whitespace or tag-only)", () => {
    const parsed = parseTranscript(SAMPLE_SRT, "interview.srt");
    const audit = verifySelectsAgainstTranscript(parsed, [
      {
        section: "OPEN",
        speaker: "   ",
        in_time: "00:00:01,000",
        out_time: "00:00:05,500",
        quote: "Welcome to Bright Smile Dental. My name is Dr. Hannah Lee.",
      },
      {
        section: "OPEN",
        speaker: "(voiceover)",
        in_time: "00:00:01,000",
        out_time: "00:00:05,500",
        quote: "Welcome to Bright Smile Dental. My name is Dr. Hannah Lee.",
      },
    ]);

    expect(audit.allPassed).toBe(false);
    expect(audit.results[0].speakerMatched).toBe(false);
    expect(audit.results[1].speakerMatched).toBe(false);
    expect(audit.results[0].issues.some((i) => i.includes("empty"))).toBe(true);
    expect(audit.results[1].issues.some((i) => i.includes("empty"))).toBe(true);
  });

  it("handles pathological whitespace in canonicalSpeaker in linear time (no ReDoS)", () => {
    const longSpaces = " ".repeat(100_000);
    const start = Date.now();
    expect(canonicalSpeaker(`${longSpaces}Dr. Lee (Voiceover)`)).toBe("Dr. Lee");
    expect(canonicalSpeaker(`${longSpaces}(not-a-tag)`)).toBe("(not-a-tag)");
    expect(canonicalSpeaker(`${longSpaces}x`)).toBe("x");
    expect(Date.now() - start).toBeLessThan(100);
  });

  it("infers end times in linear O(N) time for large bracketed transcripts with equal timestamps", () => {
    const lines: string[] = [];
    for (let i = 0; i < 4000; i += 1) {
      lines.push(`[00:00:01] Dr. Lee: Line ${i}`);
    }
    lines.push("[00:00:10] Dr. Patel: Final beat.");
    const start = Date.now();
    const parsed = parseTranscript(lines.join("\n"), "equal_ts.txt");
    expect(Date.now() - start).toBeLessThan(500);
    expect(parsed.cues).toHaveLength(4001);
    expect(parsed.cues[0].endSeconds).toBe(10);
    expect(parsed.cues[3999].endSeconds).toBe(10);
    expect(parsed.cues[4000].endSeconds).toBeNull();
  });

  it("rejects directories and non-regular files in loadTranscriptText", async () => {
    await expect(loadTranscriptText({ filePath: os.tmpdir() })).rejects.toThrow(
      /not a regular file/
    );
  });

  it("caps oversized structuredContent alongside text truncation", () => {
    const oversized = {
      sourceName: "big.srt",
      items: Array.from({ length: 1000 }, (_, i) => ({
        index: i,
        text: "A".repeat(100),
      })),
    };
    const res = buildToolResult(oversized, "short markdown", ResponseFormat.JSON);
    expect(res.content[0].text.length).toBeLessThanOrEqual(CHARACTER_LIMIT);
    expect(JSON.stringify(res.structuredContent).length).toBeLessThanOrEqual(CHARACTER_LIMIT);
    expect(res.structuredContent.truncated).toBe(true);
  });
});
