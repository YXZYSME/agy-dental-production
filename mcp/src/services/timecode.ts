/**
 * ──────────────────────────────────────────────────────
 * YXZYS | saeng-il ai [development]
 * © YXZYS @ saengil.ai — SPDX-License-Identifier: MIT
 * ──────────────────────────────────────────────────────
 */

import { COMMON_RATIONAL_RATES, PREMIERE_TICKS_PER_SECOND } from "../constants.js";
import type { RationalRate } from "../types.js";

const MAX_RATIONAL_COMPONENT = 1_000_000;
const MAX_TICKS_LENGTH = 30;
const MAX_TIMESTAMP_LENGTH = 64;

/**
 * Parse a rational frame rate string such as "30000/1001", "24000/1001", "29.97", "30/1".
 * Preserves exact integer numerator/denominator without float truncation.
 */
export function parseRationalRate(input: string): RationalRate {
  const trimmed = input.trim();
  if (trimmed.length === 0 || trimmed.length > 32) {
    throw new Error(`Unsupported frame rate "${trimmed.slice(0, 32)}". Expected a valid rational frame rate.`);
  }

  if (Object.hasOwn(COMMON_RATIONAL_RATES, trimmed)) {
    const alias = COMMON_RATIONAL_RATES[trimmed];
    return { num: alias.num, den: alias.den, label: `${alias.num}/${alias.den}` };
  }

  const fracMatch = trimmed.match(/^(\d+)\s*\/\s*(\d+)$/);
  if (fracMatch) {
    const num = Number.parseInt(fracMatch[1], 10);
    const den = Number.parseInt(fracMatch[2], 10);
    if (
      !Number.isSafeInteger(num) ||
      !Number.isSafeInteger(den) ||
      num < 1 ||
      den < 1 ||
      num > MAX_RATIONAL_COMPONENT ||
      den > MAX_RATIONAL_COMPONENT
    ) {
      throw new Error(
        `Frame rate numerator and denominator must be safe integers between 1 and ${MAX_RATIONAL_COMPONENT}: "${trimmed}"`
      );
    }
    if (num / den < 1) {
      throw new Error(
        `Frame rate must be at least 1 fps (numerator >= denominator): "${trimmed}"`
      );
    }
    const divisor = gcd(num, den);
    const rNum = num / divisor;
    const rDen = den / divisor;
    return { num: rNum, den: rDen, label: `${rNum}/${rDen}` };
  }

  throw new Error(
    `Unsupported frame rate "${trimmed}". Use an exact rational rate like "30000/1001", "24000/1001", "60000/1001", "30/1", or a standard shorthand ("23.976", "29.97", "59.94").`
  );
}

function gcd(a: number, b: number): number {
  let x = Math.abs(a);
  let y = Math.abs(b);
  if (!Number.isFinite(x) || !Number.isFinite(y)) {
    throw new Error("gcd requires finite numeric arguments.");
  }
  while (Number.isFinite(y) && y > 0) {
    const t = y;
    y = x % y;
    x = t;
  }
  return Number.isFinite(x) && x > 0 ? x : 1;
}

/** Nominal integer frame base for SMPTE timecode display (e.g., 30 for 30000/1001, 24 for 24000/1001). */
export function nominalFps(rate: RationalRate): number {
  if (
    !Number.isFinite(rate.num) ||
    !Number.isFinite(rate.den) ||
    rate.num <= 0 ||
    rate.den <= 0
  ) {
    throw new Error(`Invalid rational rate "${rate.label}".`);
  }
  const fps = Math.round(rate.num / rate.den);
  if (!Number.isFinite(fps) || fps < 1) {
    throw new Error(`Nominal FPS must be at least 1 for rate "${rate.label}".`);
  }
  return fps;
}

/** Whether SMPTE drop-frame counting is valid for this rational rate (29.97 or 59.94). */
export function supportsDropFrame(rate: RationalRate): boolean {
  return (
    (rate.num === 30000 && rate.den === 1001) ||
    (rate.num === 60000 && rate.den === 1001)
  );
}

/**
 * Convert SMPTE timecode (HH:MM:SS:FF or HH:MM:SS;FF) to exact integer frame count.
 * Supports both non-drop-frame and 29.97/59.94 SMPTE drop-frame.
 */
export function smpteToFrames(
  timecode: string,
  rate: RationalRate,
  dropFrameOverride?: boolean
): { frames: number; dropFrame: boolean } {
  const trimmed = timecode.trim();
  const match = trimmed.match(/^(\d{1,2}):(\d{2}):(\d{2})([:;])(\d{2})$/);
  if (!match) {
    throw new Error(
      `Invalid SMPTE timecode "${trimmed.slice(0, 32)}". Expected HH:MM:SS:FF (non-drop) or HH:MM:SS;FF (drop-frame).`
    );
  }

  const hh = Number.parseInt(match[1], 10);
  const mm = Number.parseInt(match[2], 10);
  const ss = Number.parseInt(match[3], 10);
  const sep = match[4];
  const ff = Number.parseInt(match[5], 10);
  const dropFrame = dropFrameOverride ?? sep === ";";
  const baseFps = nominalFps(rate);

  if (mm >= 60 || ss >= 60 || ff >= baseFps) {
    throw new Error(
      `Timecode field out of range in "${trimmed}" for nominal ${baseFps} fps.`
    );
  }

  if (dropFrame) {
    if (!supportsDropFrame(rate)) {
      throw new Error(
        `Drop-frame timecode is only valid for 30000/1001 (29.97) or 60000/1001 (59.94), not ${rate.label}.`
      );
    }
    const dropFrames = baseFps === 60 ? 4 : 2;
    if (ss === 0 && mm % 10 !== 0 && ff < dropFrames) {
      throw new Error(
        `Invalid drop-frame timecode "${trimmed}": frames 00..0${dropFrames - 1} are skipped on non-10th minutes.`
      );
    }
    const totalMinutes = hh * 60 + mm;
    const dropped = dropFrames * (totalMinutes - Math.floor(totalMinutes / 10));
    const rawFrames = (hh * 3600 + mm * 60 + ss) * baseFps + ff;
    return { frames: rawFrames - dropped, dropFrame: true };
  }

  const frames = (hh * 3600 + mm * 60 + ss) * baseFps + ff;
  return { frames, dropFrame: false };
}

/**
 * Convert exact integer frame count to SMPTE timecode string (HH:MM:SS:FF or HH:MM:SS;FF).
 */
export function framesToSmpte(
  framesInput: number,
  rate: RationalRate,
  dropFrame = false
): string {
  if (!Number.isSafeInteger(framesInput) || framesInput < 0) {
    throw new Error(`Frame count must be a non-negative safe integer, got ${framesInput}.`);
  }

  const baseFps = nominalFps(rate);
  if (dropFrame) {
    if (!supportsDropFrame(rate)) {
      throw new Error(
        `Drop-frame timecode is only valid for 30000/1001 or 60000/1001, not ${rate.label}.`
      );
    }
    const dropFrames = baseFps === 60 ? 4 : 2;
    const framesPer10Min = baseFps * 600 - dropFrames * 9;
    const framesPerMin = baseFps * 60 - dropFrames;

    const tenMinBlocks = Math.floor(framesInput / framesPer10Min);
    const remAfter10 = framesInput % framesPer10Min;

    let displayFrames = framesInput + dropFrames * 9 * tenMinBlocks;
    if (remAfter10 >= dropFrames) {
      const extraMinutes = Math.floor((remAfter10 - dropFrames) / framesPerMin);
      displayFrames += dropFrames * extraMinutes;
    }

    const ff = displayFrames % baseFps;
    const totalSec = Math.floor(displayFrames / baseFps);
    const ss = totalSec % 60;
    const totalMin = Math.floor(totalSec / 60);
    const mm = totalMin % 60;
    const hh = Math.floor(totalMin / 60);
    return `${pad2(hh)}:${pad2(mm)}:${pad2(ss)};${pad2(ff)}`;
  }

  const ff = framesInput % baseFps;
  const totalSec = Math.floor(framesInput / baseFps);
  const ss = totalSec % 60;
  const totalMin = Math.floor(totalSec / 60);
  const mm = totalMin % 60;
  const hh = Math.floor(totalMin / 60);
  return `${pad2(hh)}:${pad2(mm)}:${pad2(ss)}:${pad2(ff)}`;
}

/** Exact rational duration in seconds: frames * den / num. */
export function framesToSeconds(frames: number, rate: RationalRate): number {
  return (frames * rate.den) / rate.num;
}

/** Convert exact integer frame count to Premiere Pro tick string using BigInt (zero float drift). */
export function framesToPremiereTicks(frames: number, rate: RationalRate): string {
  if (!Number.isSafeInteger(frames)) {
    throw new Error(`Frame count must be a safe integer, got ${frames}.`);
  }
  const ticksNumerator = BigInt(frames) * BigInt(rate.den) * PREMIERE_TICKS_PER_SECOND;
  const numBig = BigInt(rate.num);
  // Round to nearest integer tick
  const rounded = (ticksNumerator + numBig / 2n) / numBig;
  return rounded.toString();
}

/** Convert Premiere Pro tick string to exact floating seconds and nearest integer frames. */
export function premiereTicksToFrames(
  ticksStr: string,
  rate: RationalRate
): { frames: number; exactSeconds: number; residualTicks: string } {
  const cleaned = ticksStr.trim();
  if (cleaned.length > MAX_TICKS_LENGTH || !/^-?\d+$/.test(cleaned)) {
    throw new Error(
      `Invalid Premiere tick string "${cleaned.slice(0, 32)}". Expected an integer string up to ${MAX_TICKS_LENGTH} characters.`
    );
  }
  const ticks = BigInt(cleaned);
  const numerator = ticks * BigInt(rate.num);
  const denominator = BigInt(rate.den) * PREMIERE_TICKS_PER_SECOND;
  const framesBig = (numerator + (numerator >= 0n ? denominator / 2n : -denominator / 2n)) / denominator;
  const frames = Number(framesBig);
  if (!Number.isSafeInteger(frames)) {
    throw new Error("Premiere tick value exceeds safe integer frame bounds.");
  }
  const quantizedTicks = BigInt(framesToPremiereTicks(Math.max(0, frames), rate));
  const residual = ticks - quantizedTicks;
  const exactSeconds = Number(ticks) / Number(PREMIERE_TICKS_PER_SECOND);
  return {
    frames,
    exactSeconds,
    residualTicks: residual.toString(),
  };
}

/**
 * Parse a flexible transcript timestamp (SRT, VTT, SMPTE, MM:SS, HH:MM:SS, or 3-field MM:SS:FF)
 * into seconds. Returns explicit clock kind so callers never silently mix bases.
 */
export function parseFlexibleTimestamp(
  raw: string,
  options?: {
    rate?: RationalRate;
    dropFrame?: boolean;
    threeFieldMode?: "hms" | "msf";
  }
): { seconds: number; kind: string } {
  const trimmed = raw.trim();
  if (trimmed.length === 0 || trimmed.length > MAX_TIMESTAMP_LENGTH) {
    throw new Error(`Unable to parse timestamp "${trimmed.slice(0, 32)}".`);
  }

  // 1. SRT / VTT: HH:MM:SS,mmm or HH:MM:SS.mmm
  const hmsMs = trimmed.match(/^(\d{1,2}):(\d{2}):(\d{2})[.,](\d{1,3})$/);
  if (hmsMs) {
    const h = Number.parseInt(hmsMs[1], 10);
    const m = Number.parseInt(hmsMs[2], 10);
    const s = Number.parseInt(hmsMs[3], 10);
    const ms = Number.parseInt(hmsMs[4].padEnd(3, "0"), 10);
    return { seconds: h * 3600 + m * 60 + s + ms / 1000, kind: "hms_millis" };
  }

  // 2. Short VTT: MM:SS.mmm
  const msMs = trimmed.match(/^(\d{1,2}):(\d{2})[.,](\d{1,3})$/);
  if (msMs) {
    const m = Number.parseInt(msMs[1], 10);
    const s = Number.parseInt(msMs[2], 10);
    const ms = Number.parseInt(msMs[3].padEnd(3, "0"), 10);
    return { seconds: m * 60 + s + ms / 1000, kind: "ms_millis" };
  }

  // 3. 4-field SMPTE: HH:MM:SS:FF or HH:MM:SS;FF
  if (/^\d{1,2}:\d{2}:\d{2}[:;]\d{2}$/.test(trimmed)) {
    const rate = options?.rate ?? { num: 30000, den: 1001, label: "30000/1001" };
    const { frames, dropFrame } = smpteToFrames(trimmed, rate, options?.dropFrame);
    return {
      seconds: framesToSeconds(frames, rate),
      kind: dropFrame ? `smpte_df_${rate.label}` : `smpte_ndf_${rate.label}`,
    };
  }

  // 4. 3-field colon: either HH:MM:SS or MM:SS:FF (reference corpus uses both)
  const threeField = trimmed.match(/^(\d{1,2}):(\d{2}):(\d{2})$/);
  if (threeField) {
    const a = Number.parseInt(threeField[1], 10);
    const b = Number.parseInt(threeField[2], 10);
    const c = Number.parseInt(threeField[3], 10);
    if (options?.threeFieldMode === "msf") {
      const rate = options.rate ?? { num: 30, den: 1, label: "30/1" };
      const baseFps = nominalFps(rate);
      const frames = (a * 60 + b) * baseFps + c;
      return { seconds: framesToSeconds(frames, rate), kind: `msf_${rate.label}` };
    }
    return { seconds: a * 3600 + b * 60 + c, kind: "hms" };
  }

  // 5. 2-field MM:SS
  const twoField = trimmed.match(/^(\d{1,3}):(\d{2})$/);
  if (twoField) {
    const m = Number.parseInt(twoField[1], 10);
    const s = Number.parseInt(twoField[2], 10);
    return { seconds: m * 60 + s, kind: "mm_ss" };
  }

  // 6. Plain numeric seconds
  if (/^\d{1,12}(\.\d{1,6})?$/.test(trimmed)) {
    return { seconds: Number.parseFloat(trimmed), kind: "seconds" };
  }

  throw new Error(
    `Unable to parse timestamp "${trimmed}". Supported formats: HH:MM:SS,mmm (SRT), HH:MM:SS.mmm (VTT), HH:MM:SS:FF / HH:MM:SS;FF (SMPTE), HH:MM:SS, or MM:SS.`
  );
}

/** Format seconds cleanly as MM:SS.cc for human-readable markdown summaries. */
export function formatSeconds(seconds: number): string {
  const sign = seconds < 0 ? "-" : "";
  const totalCentis = Math.round(Math.abs(seconds) * 100);
  const mins = Math.floor(totalCentis / 6000);
  const secs = (totalCentis % 6000) / 100;
  return `${sign}${pad2(mins)}:${secs.toFixed(2).padStart(5, "0")}`;
}

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}
