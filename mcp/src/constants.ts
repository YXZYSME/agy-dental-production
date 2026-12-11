/**
 * ──────────────────────────────────────────────────────
 * YXZYS | saeng-il ai [development]
 * © YXZYS @ saengil.ai — SPDX-License-Identifier: MIT
 * ──────────────────────────────────────────────────────
 */

export const SERVER_NAME = "dental-production-mcp-server";
export const SERVER_VERSION = "1.0.0";

export const CHARACTER_LIMIT = 25000;

/** Maximum allowed size for transcript files or inline transcripts (20 MiB). */
export const MAX_TRANSCRIPT_FILE_BYTES = 20 * 1024 * 1024;

/** Maximum allowed size for dental-project-card.json (2 MiB). */
export const MAX_PROJECT_CARD_BYTES = 2 * 1024 * 1024;

/** Adobe Premiere Pro native ticks per second (exact integer). */
export const PREMIERE_TICKS_PER_SECOND = 254016000000n;

/** Standard house QC targets for dental web interview series. */
export const QC_DEFAULTS = {
  targetWidth: 1920,
  targetHeight: 1080,
  targetLufsIntegrated: -18.0,
  lufsToleranceLu: 2.0,
  maxTruePeakDbtp: -1.0,
  expectedAudioSampleRate: 48000,
  expectedAudioChannels: 2,
} as const;

export const COMMON_RATIONAL_RATES: Record<string, { num: number; den: number }> = {
  "23.976": { num: 24000, den: 1001 },
  "24000/1001": { num: 24000, den: 1001 },
  "24": { num: 24, den: 1 },
  "24/1": { num: 24, den: 1 },
  "25": { num: 25, den: 1 },
  "25/1": { num: 25, den: 1 },
  "29.97": { num: 30000, den: 1001 },
  "30000/1001": { num: 30000, den: 1001 },
  "30": { num: 30, den: 1 },
  "30/1": { num: 30, den: 1 },
  "50": { num: 50, den: 1 },
  "50/1": { num: 50, den: 1 },
  "59.94": { num: 60000, den: 1001 },
  "60000/1001": { num: 60000, den: 1001 },
  "60": { num: 60, den: 1 },
  "60/1": { num: 60, den: 1 },
};
