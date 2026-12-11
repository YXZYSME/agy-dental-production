/**
 * ──────────────────────────────────────────────────────
 * YXZYS | saeng-il ai [development]
 * © YXZYS @ saengil.ai — SPDX-License-Identifier: MIT
 * ──────────────────────────────────────────────────────
 */

import { readFile, stat } from "node:fs/promises";
import path from "node:path";
import { MAX_TRANSCRIPT_FILE_BYTES } from "../constants.js";
import type {
  ParsedTranscript,
  RationalRate,
  SelectVerificationResult,
  TranscriptCue,
} from "../types.js";
import { parseFlexibleTimestamp } from "./timecode.js";

/** Load raw transcript text from either a file path or inline string. */
export async function loadTranscriptText(input: {
  filePath?: string;
  rawText?: string;
  sourceName?: string;
}): Promise<{ text: string; sourceName: string }> {
  if (input.filePath) {
    const resolved = path.resolve(input.filePath);
    const displayName = path.basename(input.filePath) || "transcript";
    let info;
    try {
      info = await stat(resolved);
    } catch (err) {
      const code =
        err && typeof err === "object" && "code" in err ? (err as { code?: unknown }).code : undefined;
      if (code === "ENOENT" || code === "ENOTDIR") {
        throw new Error(`Transcript file "${displayName}" not found.`);
      }
      if (code === "EACCES" || code === "EPERM") {
        throw new Error(`Permission denied reading transcript file "${displayName}".`);
      }
      throw new Error(`Unable to access transcript file "${displayName}".`);
    }

    if (!info.isFile()) {
      throw new Error(
        `Transcript path "${displayName}" is not a regular file (directories, FIFOs, and device files are rejected).`
      );
    }
    if (info.size > MAX_TRANSCRIPT_FILE_BYTES) {
      throw new Error(
        `Transcript file "${displayName}" exceeds the maximum allowed size of ${Math.round(MAX_TRANSCRIPT_FILE_BYTES / (1024 * 1024))} MiB.`
      );
    }

    const text = await readFile(resolved, "utf-8");
    return { text, sourceName: input.sourceName ?? path.basename(resolved) };
  }
  if (input.rawText && input.rawText.trim().length > 0) {
    if (Buffer.byteLength(input.rawText, "utf-8") > MAX_TRANSCRIPT_FILE_BYTES) {
      throw new Error(
        `Inline transcript text exceeds the maximum allowed size of ${Math.round(MAX_TRANSCRIPT_FILE_BYTES / (1024 * 1024))} MiB.`
      );
    }
    return { text: input.rawText, sourceName: input.sourceName ?? "inline_transcript" };
  }
  throw new Error(
    "Provide either 'file_path' (path to an SRT, VTT, or timecoded TXT file) or 'transcript_text'."
  );
}

/**
 * Normalize speaker string by stripping trailing "(Voiceover)" / "(Voiceover implied)" tags for comparison.
 * Linear O(N) implementation without unanchored leading whitespace backtracking.
 */
export function canonicalSpeaker(speaker: string | null): string {
  if (!speaker) return "";
  const trimmed = speaker.trim();
  if (!trimmed) return "";
  if (!trimmed.endsWith(")")) return trimmed;
  return trimmed
    .replace(/\((?:voiceover|voiceover implied|vo|off[- ]?camera)\)$/i, "")
    .trim();
}

/** Normalize text whitespace/punctuation lightly ONLY for diagnostics; exact match uses normalized whitespace. */
function normalizeSpaces(s: string): string {
  return s.replace(/\s+/g, " ").trim();
}

/** Linear-time split into non-empty line groups separated by blank lines (avoids /\n\s*\n/ backtracking). */
function splitBlankLineBlocks(text: string): string[][] {
  const blocks: string[][] = [];
  let current: string[] = [];
  for (const rawLine of text.split("\n")) {
    const trimmed = rawLine.trim();
    if (trimmed.length === 0) {
      if (current.length > 0) {
        blocks.push(current);
        current = [];
      }
    } else {
      current.push(trimmed);
    }
  }
  if (current.length > 0) {
    blocks.push(current);
  }
  return blocks;
}

/** Detect whether a bracketed 3-field corpus file uses HH:MM:SS or MM:SS:FF. */
function detectThreeFieldMode(rawText: string): "hms" | "msf" {
  // Block range files like "[00:00:00 – 00:09:08]" or "[00:00:00 - 00:01:08]" use MM:SS:FF (or MM:SS:sub)
  if (/^\[\d{2}:\d{2}:\d{2}\s*[–-]\s*\d{2}:\d{2}:\d{2}\]/m.test(rawText)) {
    return "msf";
  }
  return "hms";
}

/**
 * Parse SRT, WebVTT, Premiere-style TXT, or bracketed reference TXT transcripts into structured cues.
 */
export function parseTranscript(
  rawText: string,
  sourceName = "transcript",
  options?: { rate?: RationalRate; dropFrame?: boolean }
): ParsedTranscript {
  const normalized = rawText.replace(/\r\n/g, "\n").replace(/^\uFEFF/, "");

  // 1. SRT / WebVTT detection
  if (
    /^WEBVTT/m.test(normalized) ||
    /\d{1,2}:\d{2}:\d{2}[.,]\d{1,3}\s*-->\s*\d{1,2}:\d{2}:\d{2}[.,]\d{1,3}/.test(normalized) ||
    /\d{1,2}:\d{2}[.,]\d{1,3}\s*-->\s*\d{1,2}:\d{2}[.,]\d{1,3}/.test(normalized)
  ) {
    return parseSrtOrVtt(normalized, sourceName);
  }

  // 2. Bracketed range blocks: [00:00:00 – 00:09:08] or [00:00:00 - 00:01:08]
  if (/^\[\d{2}:\d{2}:\d{2}(?::\d{2})?\s*[–-]\s*\d{2}:\d{2}:\d{2}(?::\d{2})?\]/m.test(normalized)) {
    return parseBracketedRangeBlocks(normalized, sourceName, options);
  }

  // 3. Bracketed single-timestamp lines: [00:00:05] Dr. Mercer: ...
  if (/^\[\d{2}:\d{2}:\d{2}(?:[:;.,]\d{2,3})?\]/m.test(normalized)) {
    return parseBracketedLines(normalized, sourceName, options);
  }

  // 4. Premiere Pro text transcript export: "00:00:05:12 - 00:00:10:04" + Speaker + text
  if (/^\d{2}:\d{2}:\d{2}[:;]\d{2}\s*[-–]\s*\d{2}:\d{2}:\d{2}[:;]\d{2}/m.test(normalized)) {
    return parsePremiereExportTxt(normalized, sourceName, options);
  }

  // 5. Generic "Speaker (00:01:23): text" or "00:01:23 Speaker: text"
  return parseLabeledLines(normalized, sourceName, options);
}

function parseSrtOrVtt(text: string, sourceName: string): ParsedTranscript {
  const isVtt = /^WEBVTT/m.test(text);
  const blocks = splitBlankLineBlocks(text);
  const cues: TranscriptCue[] = [];
  let idx = 0;

  for (const lines of blocks) {
    if (!lines.length || lines[0].startsWith("WEBVTT") || lines[0].startsWith("NOTE")) {
      continue;
    }
    const timeLineIdx = lines.findIndex((l) => l.includes("-->"));
    if (timeLineIdx === -1) continue;

    const timeMatch = lines[timeLineIdx].match(
      /^(\d{1,2}:\d{2}(?::\d{2})?[.,]\d{1,3})\s*-->\s*(\d{1,2}:\d{2}(?::\d{2})?[.,]\d{1,3})/
    );
    if (!timeMatch) continue;

    const startRaw = timeMatch[1];
    const endRaw = timeMatch[2];
    const startSec = parseFlexibleTimestamp(startRaw).seconds;
    const endSec = parseFlexibleTimestamp(endRaw).seconds;

    let body = lines.slice(timeLineIdx + 1).join(" ").trim();
    let speaker: string | null = null;

    // WebVTT voice tag: <v Dr. Smith>Hello</v>
    const vTag = body.match(/^<v\s+([^>]+)>([\s\S]*?)(?:<\/v>)?$/i);
    if (vTag) {
      speaker = vTag[1].trim();
      body = vTag[2].trim();
    } else {
      const spkMatch = body.match(/^([A-Z][A-Za-z0-9 .,'()-]{1,45}):\s+(.+)$/);
      if (spkMatch) {
        speaker = spkMatch[1].trim();
        body = spkMatch[2].trim();
      }
    }

    const isVisualOnly = body.length === 0 || /^\(?(?:n\/a|music|silence)\)?$/i.test(body);
    idx += 1;
    cues.push({
      index: idx,
      startRaw,
      endRaw,
      startSeconds: round3(startSec),
      endSeconds: round3(endSec),
      durationSeconds: round3(Math.max(0, endSec - startSec)),
      speaker,
      text: body,
      isVisualOnly,
    });
  }

  return buildSummary(sourceName, isVtt ? "vtt" : "srt", isVtt ? "vtt_milliseconds" : "srt_milliseconds", cues);
}

function parseBracketedRangeBlocks(
  text: string,
  sourceName: string,
  options?: { rate?: RationalRate; dropFrame?: boolean }
): ParsedTranscript {
  const mode = detectThreeFieldMode(text);
  const lines = text.split("\n");
  const cues: TranscriptCue[] = [];
  const headerRe = /^\[(\d{2}:\d{2}:\d{2}(?:[:;]\d{2})?)\s*[–-]\s*(\d{2}:\d{2}:\d{2}(?:[:;]\d{2})?)\](.*)$/;

  let currentHeader: { startRaw: string; endRaw: string; extra: string } | null = null;
  let currentLines: string[] = [];

  const flush = (): void => {
    if (!currentHeader) return;
    const startParsed = parseFlexibleTimestamp(currentHeader.startRaw, {
      rate: options?.rate,
      dropFrame: options?.dropFrame,
      threeFieldMode: mode,
    });
    const endParsed = parseFlexibleTimestamp(currentHeader.endRaw, {
      rate: options?.rate,
      dropFrame: options?.dropFrame,
      threeFieldMode: mode,
    });

    let speaker: string | null = null;
    const dialogueParts: string[] = [];
    const visualParts: string[] = [];
    let explicitlyUnavailable = false;

    for (const rawLine of currentLines) {
      const line = rawLine.trim();
      if (!line) continue;

      const spkField = line.match(/^Speaker:\s*(.+)$/i);
      if (spkField) {
        const val = spkField[1].trim();
        speaker = /^n\/a$/i.test(val) ? null : val;
        continue;
      }

      const trField = line.match(/^Transcript:\s*(.+)$/i);
      if (trField) {
        const val = trField[1].trim();
        if (
          /^\(?n\/a\)?$/i.test(val) ||
          /audio content unavailable/i.test(val) ||
          /no dialogue/i.test(val)
        ) {
          explicitlyUnavailable = true;
        } else {
          dialogueParts.push(val);
        }
        continue;
      }

      if (/^(?:Visuals?|Graphics\/Notes|Notes):/i.test(line) || /^\d{2}:\d{2}:/.test(line)) {
        visualParts.push(line);
        continue;
      }

      // Inline speaker style: "Dr. Bennett: My name is..." or "Dr. Bennett (Voiceover): ..."
      const inlineSpk = line.match(/^([A-Z][A-Za-z0-9 .,'()-]{1,50}):\s+(.+)$/);
      if (inlineSpk && !/^(?:Video File|Visual|Visuals|Graphics|Notes|Speaker|Transcript)$/i.test(inlineSpk[1])) {
        speaker = inlineSpk[1].trim();
        dialogueParts.push(inlineSpk[2].trim());
        continue;
      }

      visualParts.push(line);
    }

    const isVisualOnly = dialogueParts.length === 0 || explicitlyUnavailable;
    const textOut = isVisualOnly
      ? visualParts.join(" ").trim()
      : dialogueParts.join(" ").trim();

    cues.push({
      index: cues.length + 1,
      startRaw: currentHeader.startRaw,
      endRaw: currentHeader.endRaw,
      startSeconds: round3(startParsed.seconds),
      endSeconds: round3(endParsed.seconds),
      durationSeconds: round3(Math.max(0, endParsed.seconds - startParsed.seconds)),
      speaker,
      text: textOut,
      isVisualOnly,
    });
  };

  for (const line of lines) {
    const match = line.trim().match(headerRe);
    if (match) {
      flush();
      currentHeader = { startRaw: match[1], endRaw: match[2], extra: match[3].trim() };
      currentLines = currentHeader.extra ? [currentHeader.extra] : [];
    } else if (currentHeader) {
      currentLines.push(line);
    }
  }
  flush();

  const basis = mode === "msf" ? "bracketed_three_field_range" : "bracketed_smpte_range";
  return buildSummary(sourceName, "bracketed_txt", basis, cues);
}

function parseBracketedLines(
  text: string,
  sourceName: string,
  options?: { rate?: RationalRate; dropFrame?: boolean }
): ParsedTranscript {
  const lines = text.split("\n");
  const cues: TranscriptCue[] = [];
  const lineRe = /^\[(\d{2}:\d{2}:\d{2}(?:[:;.,]\d{2,3})?)\]\s*(.+)$/;

  for (const rawLine of lines) {
    const match = rawLine.trim().match(lineRe);
    if (!match) continue;
    const startRaw = match[1];
    const rest = match[2].trim();
    const startSec = parseFlexibleTimestamp(startRaw, {
      rate: options?.rate,
      dropFrame: options?.dropFrame,
      threeFieldMode: "hms",
    }).seconds;

    // Visual-only line: [B-Roll: ...] or [A-Roll: ...] or [Graphic: ...]
    if (/^\[(?:B-Roll|A-Roll|Graphic|Graphics|Visual|Text|Logo|Music)/i.test(rest)) {
      cues.push({
        index: cues.length + 1,
        startRaw,
        endRaw: null,
        startSeconds: round3(startSec),
        endSeconds: null,
        durationSeconds: null,
        speaker: null,
        text: rest,
        isVisualOnly: true,
      });
      continue;
    }

    const spkMatch = rest.match(/^([A-Z][A-Za-z0-9 .,'()-]{1,50}):\s+(.+)$/);
    if (spkMatch) {
      cues.push({
        index: cues.length + 1,
        startRaw,
        endRaw: null,
        startSeconds: round3(startSec),
        endSeconds: null,
        durationSeconds: null,
        speaker: spkMatch[1].trim(),
        text: spkMatch[2].trim(),
        isVisualOnly: false,
      });
    } else {
      cues.push({
        index: cues.length + 1,
        startRaw,
        endRaw: null,
        startSeconds: round3(startSec),
        endSeconds: null,
        durationSeconds: null,
        speaker: null,
        text: rest,
        isVisualOnly: rest.startsWith("[") && rest.endsWith("]"),
      });
    }
  }

  // O(N) end-time inference: find first subsequent cue with strictly greater timestamp using a monotonic stack
  const pendingIndices: number[] = [];
  for (let i = 0; i < cues.length; i += 1) {
    const currentStart = cues[i].startSeconds;
    while (
      pendingIndices.length > 0 &&
      currentStart > cues[pendingIndices[pendingIndices.length - 1]].startSeconds
    ) {
      const prevIdx = pendingIndices.pop()!;
      const prev = cues[prevIdx];
      prev.endRaw = cues[i].startRaw;
      prev.endSeconds = currentStart;
      prev.durationSeconds = round3(currentStart - prev.startSeconds);
    }
    pendingIndices.push(i);
  }

  return buildSummary(sourceName, "bracketed_txt", "bracketed_hms", cues);
}

function parsePremiereExportTxt(
  text: string,
  sourceName: string,
  options?: { rate?: RationalRate; dropFrame?: boolean }
): ParsedTranscript {
  const blocks = splitBlankLineBlocks(text);
  const cues: TranscriptCue[] = [];
  const timeRe = /^(\d{2}:\d{2}:\d{2}[:;]\d{2})\s*[-–]\s*(\d{2}:\d{2}:\d{2}[:;]\d{2})$/;

  for (const lines of blocks) {
    if (lines.length < 2) continue;
    const m = lines[0].match(timeRe);
    if (!m) continue;

    const startRaw = m[1];
    const endRaw = m[2];
    const startSec = parseFlexibleTimestamp(startRaw, options).seconds;
    const endSec = parseFlexibleTimestamp(endRaw, options).seconds;

    let speaker: string | null = null;
    let body = "";
    if (lines.length >= 3 && lines[1].length <= 60 && !/[.?!]$/.test(lines[1])) {
      speaker = lines[1];
      body = lines.slice(2).join(" ").trim();
    } else {
      body = lines.slice(1).join(" ").trim();
    }

    cues.push({
      index: cues.length + 1,
      startRaw,
      endRaw,
      startSeconds: round3(startSec),
      endSeconds: round3(endSec),
      durationSeconds: round3(Math.max(0, endSec - startSec)),
      speaker,
      text: body,
      isVisualOnly: body.length === 0,
    });
  }

  return buildSummary(
    sourceName,
    "labeled_txt",
    options?.rate ? `premiere_smpte_${options.rate.label}` : "premiere_smpte_30000/1001",
    cues
  );
}

function parseLabeledLines(
  text: string,
  sourceName: string,
  options?: { rate?: RationalRate; dropFrame?: boolean }
): ParsedTranscript {
  const lines = text.split("\n");
  const cues: TranscriptCue[] = [];
  const reA = /^([A-Za-z][A-Za-z0-9 .,'()-]{1,45})\s*\((\d{1,2}:\d{2}(?::\d{2})?(?:[:;.,]\d{2,3})?)\)\s*:\s*(.+)$/;
  const reB = /^(\d{1,2}:\d{2}(?::\d{2})?(?:[:;.,]\d{2,3})?)\s+([A-Za-z][A-Za-z0-9 .,'()-]{1,45}):\s*(.+)$/;

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed) continue;
    const mA = trimmed.match(reA);
    if (mA) {
      const sec = parseFlexibleTimestamp(mA[2], options).seconds;
      cues.push({
        index: cues.length + 1,
        startRaw: mA[2],
        endRaw: null,
        startSeconds: round3(sec),
        endSeconds: null,
        durationSeconds: null,
        speaker: mA[1].trim(),
        text: mA[3].trim(),
        isVisualOnly: false,
      });
      continue;
    }
    const mB = trimmed.match(reB);
    if (mB) {
      const sec = parseFlexibleTimestamp(mB[1], options).seconds;
      cues.push({
        index: cues.length + 1,
        startRaw: mB[1],
        endRaw: null,
        startSeconds: round3(sec),
        endSeconds: null,
        durationSeconds: null,
        speaker: mB[2].trim(),
        text: mB[3].trim(),
        isVisualOnly: false,
      });
    }
  }

  return buildSummary(sourceName, cues.length ? "labeled_txt" : "unknown", "labeled_lines", cues);
}

function buildSummary(
  sourceName: string,
  format: ParsedTranscript["format"],
  clockBasis: string,
  cues: TranscriptCue[]
): ParsedTranscript {
  const speakerSet = new Set<string>();
  let spokenCueCount = 0;
  let visualCueCount = 0;
  let maxEnd: number | null = null;

  for (const cue of cues) {
    if (cue.isVisualOnly) {
      visualCueCount += 1;
    } else {
      spokenCueCount += 1;
    }
    const canon = canonicalSpeaker(cue.speaker);
    if (canon) speakerSet.add(canon);

    const endCandidate = cue.endSeconds ?? cue.startSeconds;
    if (maxEnd === null || endCandidate > maxEnd) {
      maxEnd = endCandidate;
    }
  }

  return {
    sourceName,
    format,
    clockBasis,
    cues,
    speakers: Array.from(speakerSet),
    spokenCueCount,
    visualCueCount,
    totalDurationSeconds: maxEnd !== null ? round3(maxEnd) : null,
  };
}

/**
 * Deterministically verify a list of candidate interview selects against a parsed transcript.
 */
export function verifySelectsAgainstTranscript(
  parsed: ParsedTranscript,
  selects: Array<{
    section?: string;
    speaker: string;
    in_time: string;
    out_time: string;
    quote: string;
  }>,
  options?: {
    rate?: RationalRate;
    dropFrame?: boolean;
    targetMinSeconds?: number;
    targetMaxSeconds?: number;
  }
): {
  allPassed: boolean;
  totalSelectedSeconds: number;
  withinTargetRange: boolean | null;
  speakerBalance: Array<{ speaker: string; selectCount: number; totalSeconds: number }>;
  results: SelectVerificationResult[];
} {
  const threeFieldMode = parsed.clockBasis === "bracketed_three_field_range" ? "msf" : "hms";
  const results: SelectVerificationResult[] = [];
  const speakerStats = new Map<string, { selectCount: number; totalSeconds: number }>();
  let totalSelectedSeconds = 0;

  for (let i = 0; i < selects.length; i += 1) {
    const sel = selects[i];
    const issues: string[] = [];
    let inSec = 0;
    let outSec = 0;
    let durationSeconds: number | null = null;

    try {
      inSec = parseFlexibleTimestamp(sel.in_time, {
        rate: options?.rate,
        dropFrame: options?.dropFrame,
        threeFieldMode,
      }).seconds;
      outSec = parseFlexibleTimestamp(sel.out_time, {
        rate: options?.rate,
        dropFrame: options?.dropFrame,
        threeFieldMode,
      }).seconds;

      if (outSec <= inSec) {
        issues.push(`OUT (${sel.out_time}) must be strictly after IN (${sel.in_time}).`);
      } else {
        durationSeconds = round3(outSec - inSec);
        totalSelectedSeconds += durationSeconds;
      }
    } catch (err) {
      issues.push(err instanceof Error ? err.message : String(err));
    }

    // Collect spoken cues that overlap [inSec, outSec] with small tolerance (0.05s) for rounding
    const eps = 0.05;
    const overlapping = parsed.cues.filter((cue) => {
      if (cue.isVisualOnly) return false;
      const cueStart = cue.startSeconds;
      const cueEnd = cue.endSeconds ?? cue.startSeconds;
      if (cueEnd > cueStart) {
        return cueStart < outSec - eps && cueEnd > inSec + eps;
      }
      return cueStart >= inSec - eps && cueStart <= outSec + eps;
    });

    const extractedText = normalizeSpaces(overlapping.map((c) => c.text).join(" "));
    const claimedText = normalizeSpaces(sel.quote);

    if (overlapping.length === 0) {
      issues.push(
        `No spoken transcript cues found between IN ${sel.in_time} and OUT ${sel.out_time}.`
      );
    }

    const verifiedVerbatim =
      claimedText.length > 0 &&
      extractedText.length > 0 &&
      extractedText.includes(claimedText);

    if (overlapping.length > 0 && !verifiedVerbatim) {
      issues.push(
        `Claimed quote does not appear verbatim inside the transcript window [${sel.in_time}..${sel.out_time}].`
      );
    }

    // Check speaker match across overlapping cues
    const expectedSpeaker = canonicalSpeaker(sel.speaker).toLowerCase();
    const cueSpeakers = new Set(
      overlapping
        .map((c) => canonicalSpeaker(c.speaker))
        .filter((s) => s.length > 0)
    );

    let speakerMatched = true;
    if (expectedSpeaker.length === 0) {
      speakerMatched = false;
      issues.push(
        `Speaker "${sel.speaker}" normalizes to an empty name. Provide a non-empty speaker label.`
      );
    } else if (cueSpeakers.size > 1) {
      speakerMatched = false;
      issues.push(
        `Multiple speakers detected in selected span (${Array.from(cueSpeakers).join(", ")}). A select must belong to one speaker.`
      );
    } else if (cueSpeakers.size === 1) {
      const actual = Array.from(cueSpeakers)[0].toLowerCase();
      if (!actual.includes(expectedSpeaker) && !expectedSpeaker.includes(actual)) {
        speakerMatched = false;
        issues.push(
          `Speaker mismatch: select claims "${sel.speaker}", transcript labels "${Array.from(cueSpeakers)[0]}".`
        );
      }
    }

    const spkKey = canonicalSpeaker(sel.speaker) || sel.speaker.trim() || "(invalid speaker)";
    const prev = speakerStats.get(spkKey) ?? { selectCount: 0, totalSeconds: 0 };
    prev.selectCount += 1;
    prev.totalSeconds = round3(prev.totalSeconds + (durationSeconds ?? 0));
    speakerStats.set(spkKey, prev);

    results.push({
      order: i + 1,
      section: sel.section ?? "UNSPECIFIED",
      speaker: sel.speaker,
      inRaw: sel.in_time,
      outRaw: sel.out_time,
      durationSeconds,
      verifiedVerbatim,
      speakerMatched,
      matchedCueIndices: overlapping.map((c) => c.index),
      extractedText,
      issues,
    });
  }

  totalSelectedSeconds = round3(totalSelectedSeconds);
  let withinTargetRange: boolean | null = null;
  if (options?.targetMinSeconds !== undefined || options?.targetMaxSeconds !== undefined) {
    const minOk =
      options.targetMinSeconds === undefined || totalSelectedSeconds >= options.targetMinSeconds;
    const maxOk =
      options.targetMaxSeconds === undefined || totalSelectedSeconds <= options.targetMaxSeconds;
    withinTargetRange = minOk && maxOk;
  }

  const allPassed = results.every((r) => r.issues.length === 0 && r.verifiedVerbatim && r.speakerMatched);

  return {
    allPassed,
    totalSelectedSeconds,
    withinTargetRange,
    speakerBalance: Array.from(speakerStats.entries()).map(([speaker, stats]) => ({
      speaker,
      ...stats,
    })),
    results,
  };
}

function round3(n: number): number {
  return Math.round(n * 1000) / 1000;
}
