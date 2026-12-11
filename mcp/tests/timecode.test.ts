/**
 * ──────────────────────────────────────────────────────
 * YXZYS | saeng-il ai [development]
 * © YXZYS @ saengil.ai — SPDX-License-Identifier: MIT
 * ──────────────────────────────────────────────────────
 */

import { describe, expect, it } from "vitest";
import {
  framesToPremiereTicks,
  framesToSeconds,
  framesToSmpte,
  nominalFps,
  parseRationalRate,
  premiereTicksToFrames,
  smpteToFrames,
} from "../src/services/timecode.js";

describe("rational timecode arithmetic", () => {
  it("preserves exact rational rates without float truncation", () => {
    expect(parseRationalRate("29.97")).toEqual({ num: 30000, den: 1001, label: "30000/1001" });
    expect(parseRationalRate("23.976")).toEqual({ num: 24000, den: 1001, label: "24000/1001" });
    expect(parseRationalRate("59.94")).toEqual({ num: 60000, den: 1001, label: "60000/1001" });
    expect(parseRationalRate("30/1")).toEqual({ num: 30, den: 1, label: "30/1" });
  });

  it("handles 29.97 drop-frame boundaries accurately", () => {
    const rate = parseRationalRate("30000/1001");
    // 00:00:59;29 -> frame 1799
    expect(smpteToFrames("00:00:59;29", rate).frames).toBe(1799);
    // 00:01:00;02 -> frame 1800 (frames 00 and 01 dropped on minute 1)
    expect(smpteToFrames("00:01:00;02", rate).frames).toBe(1800);
    expect(framesToSmpte(1800, rate, true)).toBe("00:01:00;02");

    // 10th minute does NOT drop frames: 00:10:00;00 == frame 17982
    expect(smpteToFrames("00:10:00;00", rate).frames).toBe(17982);
    expect(framesToSmpte(17982, rate, true)).toBe("00:10:00;00");

    // Rejects skipped drop-frame numbers
    expect(() => smpteToFrames("00:01:00;00", rate)).toThrow(/skipped/);
  });

  it("round-trips Premiere ticks with BigInt precision", () => {
    const rate = parseRationalRate("30000/1001");
    const ticks = framesToPremiereTicks(900, rate);
    // 900 * 1001 / 30000 = 30.03s -> 30.03 * 254016000000 = 7628100480000 exact integer ticks
    expect(ticks).toBe("7628100480000");

    const decoded = premiereTicksToFrames(ticks, rate);
    expect(decoded.frames).toBe(900);
    expect(decoded.residualTicks).toBe("0");
    expect(decoded.exactSeconds).toBeCloseTo(30.03, 6);
  });

  it("computes exact 59.94 -> 29.97 slow-motion conform duration", () => {
    const src = parseRationalRate("60000/1001");
    const dst = parseRationalRate("30000/1001");
    const srcSec = framesToSeconds(600, src);
    const dstSec = framesToSeconds(600, dst);
    expect(dstSec / srcSec).toBeCloseTo(2.0, 9);
  });

  it("rejects gcd numeric overflow and out-of-range rational rates without hanging", () => {
    const start = Date.now();
    expect(() => parseRationalRate(`${"9".repeat(400)}/1`)).toThrow();
    expect(() => parseRationalRate("1000001/1")).toThrow(/safe integers between 1 and 1000000/);
    expect(() => parseRationalRate("30/1000001")).toThrow(/safe integers between 1 and 1000000/);
    expect(() => parseRationalRate("9007199254740993/1")).toThrow();
    expect(Date.now() - start).toBeLessThan(200);
  });

  it("rejects Object.prototype property names in rational rate lookup", () => {
    expect(() => parseRationalRate("toString")).toThrow(/Unsupported frame rate/);
    expect(() => parseRationalRate("constructor")).toThrow(/Unsupported frame rate/);
    expect(() => parseRationalRate("__proto__")).toThrow(/Unsupported frame rate/);
    expect(() => parseRationalRate("valueOf")).toThrow(/Unsupported frame rate/);
  });

  it("rejects tiny sub-1fps rates so nominalFps is always >= 1", () => {
    expect(() => parseRationalRate("1/1000")).toThrow(/at least 1 fps/);
    expect(() => parseRationalRate("1/2")).toThrow(/at least 1 fps/);
    expect(() => nominalFps({ num: 1, den: 1000, label: "1/1000" })).toThrow(/at least 1/);
  });

  it("rejects oversized Premiere tick strings", () => {
    const rate = parseRationalRate("30000/1001");
    expect(() => premiereTicksToFrames("9".repeat(50), rate)).toThrow(/Invalid Premiere tick string/);
  });
});
