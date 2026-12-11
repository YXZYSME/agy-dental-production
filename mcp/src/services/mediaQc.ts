/**
 * ──────────────────────────────────────────────────────
 * YXZYS | saeng-il ai [development]
 * © YXZYS @ saengil.ai — SPDX-License-Identifier: MIT
 * ──────────────────────────────────────────────────────
 */

import { execFile, spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { stat } from "node:fs/promises";
import path from "node:path";
import { promisify } from "node:util";
import { z } from "zod";
import { QC_DEFAULTS } from "../constants.js";

const execFileAsync = promisify(execFile);

const FFPROBE_TIMEOUT_MS = 60_000;
const FFMPEG_TIMEOUT_MS = 120_000;
const EBUR128_STDERR_TAIL_MAX = 64 * 1024;

const FfprobeStreamSchema = z.object({
  codec_type: z.string().optional(),
  codec_name: z.string().optional(),
  width: z.number().optional(),
  height: z.number().optional(),
  r_frame_rate: z.string().optional(),
  avg_frame_rate: z.string().optional(),
  nb_frames: z.string().optional(),
  color_space: z.string().optional(),
  color_transfer: z.string().optional(),
  color_primaries: z.string().optional(),
  sample_rate: z.string().optional(),
  channels: z.number().optional(),
  duration: z.string().optional(),
});

const FfprobeOutputSchema = z.object({
  streams: z.array(FfprobeStreamSchema).optional(),
  format: z
    .object({
      filename: z.string().optional(),
      format_name: z.string().optional(),
      duration: z.string().optional(),
      size: z.string().optional(),
      bit_rate: z.string().optional(),
    })
    .optional(),
});

type FfprobeOutput = z.infer<typeof FfprobeOutputSchema>;

export interface ExportQcReport {
  filePath: string;
  exists: boolean;
  width: number | null;
  height: number | null;
  videoCodec: string | null;
  rationalFrameRate: string | null;
  avgFrameRate: string | null;
  frameCount: number | null;
  durationSeconds: number | null;
  colorSpace: string | null;
  colorTransfer: string | null;
  colorPrimaries: string | null;
  audioStreamCount: number;
  audioCodec: string | null;
  audioSampleRate: number | null;
  audioChannels: number | null;
  subtitleStreamCount: number;
  loudnessLufsIntegrated: number | null;
  truePeakDbtp: number | null;
  loudnessRangeLu: number | null;
  passed: boolean;
  findings: string[];
}

function safeDisplayName(filePath: string): string {
  const base = path.basename(filePath);
  return base || "media file";
}

function classifySubprocessError(err: unknown, tool: "ffprobe" | "ffmpeg", displayName: string): Error {
  const code =
    err && typeof err === "object" && "code" in err ? (err as { code?: unknown }).code : undefined;
  const killed =
    err && typeof err === "object" && "killed" in err ? Boolean((err as { killed?: unknown }).killed) : false;

  if (code === "ENOENT") {
    return new Error(`Required binary '${tool}' was not found on PATH.`);
  }
  if (killed || code === "ETIMEDOUT") {
    return new Error(`${tool} timed out while processing "${displayName}".`);
  }
  if (typeof code === "number") {
    return new Error(
      `${tool} exited with status ${code} while inspecting "${displayName}". Verify the file is a valid media export.`
    );
  }
  return new Error(
    `${tool} failed while inspecting "${displayName}". Verify the file is a valid media export and ffmpeg/ffprobe are installed on PATH.`
  );
}

/**
 * Resolve path and enforce that it points to an existing regular file
 * (rejects directories, FIFOs, sockets, and character/block devices).
 */
async function assertRegularMediaFile(filePath: string): Promise<{ resolved: string; displayName: string }> {
  const resolved = path.resolve(filePath);
  const displayName = safeDisplayName(filePath);
  let info;
  try {
    info = await stat(resolved);
  } catch (err) {
    const code =
      err && typeof err === "object" && "code" in err ? (err as { code?: unknown }).code : undefined;
    if (code === "ENOENT" || code === "ENOTDIR") {
      throw new Error(`Export file "${displayName}" not found. Verify the rendered file path.`);
    }
    if (code === "EACCES" || code === "EPERM") {
      throw new Error(`Permission denied accessing export file "${displayName}".`);
    }
    throw new Error(`Unable to access export file "${displayName}".`);
  }

  if (!info.isFile()) {
    throw new Error(
      `Export path "${displayName}" is not a regular file (directories, FIFOs, and device files are rejected).`
    );
  }

  return { resolved, displayName };
}

function parseFiniteFloat(value?: string): number | null {
  if (!value) return null;
  const n = Number.parseFloat(value);
  return Number.isFinite(n) ? n : null;
}

function parseFiniteInt(value?: string): number | null {
  if (!value) return null;
  const n = Number.parseInt(value, 10);
  return Number.isSafeInteger(n) ? n : null;
}

export async function inspectExportQc(options: {
  filePath: string;
  expectSilent?: boolean;
  expectedRationalRate?: string;
  targetLufs?: number;
  lufsToleranceLu?: number;
  maxTruePeakDbtp?: number;
  measureLoudness?: boolean;
}): Promise<ExportQcReport> {
  const { resolved, displayName } = await assertRegularMediaFile(options.filePath);

  let probe: FfprobeOutput;
  try {
    const { stdout } = await execFileAsync(
      "ffprobe",
      [
        "-v",
        "error",
        "-protocol_whitelist",
        "file",
        "-show_format",
        "-show_streams",
        "-count_frames",
        "-print_format",
        "json",
        "-i",
        `file:${resolved}`,
      ],
      { maxBuffer: 10 * 1024 * 1024, timeout: FFPROBE_TIMEOUT_MS }
    );
    const parsedJson: unknown = JSON.parse(stdout);
    probe = FfprobeOutputSchema.parse(parsedJson);
  } catch (err) {
    if (err instanceof z.ZodError || err instanceof SyntaxError) {
      throw new Error(`ffprobe returned unexpected metadata format for "${displayName}".`);
    }
    throw classifySubprocessError(err, "ffprobe", displayName);
  }

  const streams = probe.streams ?? [];
  const video = streams.find((s) => s.codec_type === "video");
  const audioStreams = streams.filter((s) => s.codec_type === "audio");
  const subtitleStreams = streams.filter((s) => s.codec_type === "subtitle");
  const audio = audioStreams[0];

  const durationSeconds =
    parseFiniteFloat(probe.format?.duration) ?? parseFiniteFloat(video?.duration);
  const frameCount = parseFiniteInt(video?.nb_frames);
  const rationalFrameRate = video?.r_frame_rate ?? null;
  const avgFrameRate = video?.avg_frame_rate ?? null;
  const audioSampleRate = parseFiniteInt(audio?.sample_rate);

  const findings: string[] = [];

  if (!video) {
    findings.push("FAIL: No video stream detected.");
  } else {
    if (video.width !== QC_DEFAULTS.targetWidth || video.height !== QC_DEFAULTS.targetHeight) {
      findings.push(
        `NOTE: Raster is ${video.width ?? "?"}x${video.height ?? "?"} (standard web reference is ${QC_DEFAULTS.targetWidth}x${QC_DEFAULTS.targetHeight}).`
      );
    }
    if (options.expectedRationalRate && rationalFrameRate !== options.expectedRationalRate) {
      findings.push(
        `FAIL: Rational frame rate is ${rationalFrameRate ?? "unknown"}, expected ${options.expectedRationalRate}.`
      );
    }
  }

  if (options.expectSilent) {
    if (audioStreams.length > 0) {
      findings.push(
        `FAIL: Silent deliverable expected 0 audio streams, but found ${audioStreams.length} (${audio?.codec_name ?? "unknown"}).`
      );
    }
  } else if (audioStreams.length === 0) {
    findings.push("FAIL: Spoken deliverable has 0 audio streams.");
  } else {
    if (audioSampleRate !== QC_DEFAULTS.expectedAudioSampleRate) {
      findings.push(
        `NOTE: Audio sample rate is ${audioSampleRate ?? "?"} Hz (expected ${QC_DEFAULTS.expectedAudioSampleRate} Hz).`
      );
    }
  }

  let loudnessLufsIntegrated: number | null = null;
  let truePeakDbtp: number | null = null;
  let loudnessRangeLu: number | null = null;

  const shouldMeasureLoudness =
    (options.measureLoudness ?? true) && !options.expectSilent && audioStreams.length > 0;

  if (shouldMeasureLoudness) {
    const ebu = await measureEbur128(resolved, displayName);
    loudnessLufsIntegrated = ebu.integratedLufs;
    truePeakDbtp = ebu.truePeakDbtp;
    loudnessRangeLu = ebu.lraLu;

    const targetLufs = options.targetLufs ?? QC_DEFAULTS.targetLufsIntegrated;
    const tolerance = options.lufsToleranceLu ?? QC_DEFAULTS.lufsToleranceLu;
    const maxPeak = options.maxTruePeakDbtp ?? QC_DEFAULTS.maxTruePeakDbtp;

    if (
      loudnessLufsIntegrated !== null &&
      Math.abs(loudnessLufsIntegrated - targetLufs) > tolerance
    ) {
      findings.push(
        `FAIL: Integrated loudness is ${loudnessLufsIntegrated.toFixed(1)} LUFS-I (target ${targetLufs.toFixed(1)} ± ${tolerance.toFixed(1)} LU).`
      );
    }
    if (truePeakDbtp !== null && truePeakDbtp > maxPeak) {
      findings.push(
        `FAIL: True peak is ${truePeakDbtp.toFixed(1)} dBTP (must be ≤ ${maxPeak.toFixed(1)} dBTP).`
      );
    }
  }

  const passed = !findings.some((f) => f.startsWith("FAIL:"));

  return {
    filePath: resolved,
    exists: true,
    width: video?.width ?? null,
    height: video?.height ?? null,
    videoCodec: video?.codec_name ?? null,
    rationalFrameRate,
    avgFrameRate,
    frameCount,
    durationSeconds: durationSeconds !== null ? Math.round(durationSeconds * 1000) / 1000 : null,
    colorSpace: video?.color_space ?? null,
    colorTransfer: video?.color_transfer ?? null,
    colorPrimaries: video?.color_primaries ?? null,
    audioStreamCount: audioStreams.length,
    audioCodec: audio?.codec_name ?? null,
    audioSampleRate,
    audioChannels: audio?.channels ?? null,
    subtitleStreamCount: subtitleStreams.length,
    loudnessLufsIntegrated,
    truePeakDbtp,
    loudnessRangeLu,
    passed,
    findings,
  };
}

async function measureEbur128(
  resolvedFilePath: string,
  displayName: string
): Promise<{
  integratedLufs: number | null;
  truePeakDbtp: number | null;
  lraLu: number | null;
}> {
  return new Promise((resolve, reject) => {
    const child = spawn(
      "ffmpeg",
      [
        "-hide_banner",
        "-nostats",
        "-protocol_whitelist",
        "file,pipe",
        "-i",
        `file:${resolvedFilePath}`,
        "-filter_complex",
        "ebur128=peak=true",
        "-f",
        "null",
        "-",
      ],
      { stdio: ["ignore", "ignore", "pipe"] }
    );

    let stderrTail = "";
    let timedOut = false;
    let settled = false;

    const timer = setTimeout(() => {
      timedOut = true;
      child.kill("SIGKILL");
    }, FFMPEG_TIMEOUT_MS);

    child.stderr.setEncoding("utf-8");
    child.stderr.on("data", (chunk: string) => {
      stderrTail += chunk;
      if (stderrTail.length > EBUR128_STDERR_TAIL_MAX) {
        stderrTail = stderrTail.slice(-EBUR128_STDERR_TAIL_MAX);
      }
    });

    child.on("error", (err) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      reject(classifySubprocessError(err, "ffmpeg", displayName));
    });

    child.on("close", (code) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);

      if (timedOut) {
        reject(new Error(`ffmpeg loudness check timed out for "${displayName}".`));
        return;
      }
      if (code !== 0) {
        reject(
          new Error(
            `ffmpeg loudness check failed for "${displayName}" (exit status ${code ?? "unknown"}).`
          )
        );
        return;
      }

      const summaryIdx = stderrTail.lastIndexOf("Summary:");
      const section = summaryIdx >= 0 ? stderrTail.slice(summaryIdx) : stderrTail;

      const iMatch = section.match(/I:\s*(-?\d+(?:\.\d+)?)\s*LUFS/);
      const lraMatch = section.match(/LRA:\s*(-?\d+(?:\.\d+)?)\s*LU/);
      const peakMatch = section.match(/Peak:\s*(-?\d+(?:\.\d+)?)\s*dBFS/);

      resolve({
        integratedLufs: iMatch ? parseFiniteFloat(iMatch[1]) : null,
        lraLu: lraMatch ? parseFiniteFloat(lraMatch[1]) : null,
        truePeakDbtp: peakMatch ? parseFiniteFloat(peakMatch[1]) : null,
      });
    });
  });
}

/**
 * Decode audio stream to canonical 48kHz stereo signed 24-bit PCM and stream
 * directly into SHA-256 without buffering decoded PCM in memory.
 */
export async function computeDecodedAudioSha256(filePath: string): Promise<string> {
  const { resolved, displayName } = await assertRegularMediaFile(filePath);

  return new Promise((resolve, reject) => {
    const hash = createHash("sha256");
    const child = spawn(
      "ffmpeg",
      [
        "-hide_banner",
        "-v",
        "error",
        "-protocol_whitelist",
        "file,pipe",
        "-i",
        `file:${resolved}`,
        "-map",
        "0:a:0",
        "-vn",
        "-ar",
        "48000",
        "-ac",
        "2",
        "-f",
        "s24le",
        "-",
      ],
      { stdio: ["ignore", "pipe", "pipe"] }
    );

    let timedOut = false;
    let settled = false;

    const timer = setTimeout(() => {
      timedOut = true;
      child.kill("SIGKILL");
    }, FFMPEG_TIMEOUT_MS);

    child.stdout.on("data", (chunk: Buffer) => {
      hash.update(chunk);
    });

    // Drain stderr without buffering unboundedly or exposing raw stderr
    child.stderr.resume();

    child.on("error", (err) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      reject(classifySubprocessError(err, "ffmpeg", displayName));
    });

    child.on("close", (code) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);

      if (timedOut) {
        reject(new Error(`ffmpeg audio decode timed out for "${displayName}".`));
        return;
      }
      if (code !== 0) {
        reject(
          new Error(
            `ffmpeg failed to decode audio stream for "${displayName}" (exit status ${code ?? "unknown"}).`
          )
        );
        return;
      }

      resolve(hash.digest("hex"));
    });
  });
}

export async function compareExportPair(
  cleanFilePath: string,
  captionedFilePath: string
): Promise<{
  clean: ExportQcReport;
  captioned: ExportQcReport;
  frameCountMatch: boolean;
  rationalRateMatch: boolean;
  durationDeltaSeconds: number | null;
  cleanAudioSha256: string | null;
  captionedAudioSha256: string | null;
  decodedAudioIdentical: boolean | null;
  passed: boolean;
  findings: string[];
}> {
  const [clean, captioned] = await Promise.all([
    inspectExportQc({ filePath: cleanFilePath, measureLoudness: false }),
    inspectExportQc({ filePath: captionedFilePath, measureLoudness: false }),
  ]);

  const findings: string[] = [];
  const frameCountMatch =
    clean.frameCount !== null &&
    captioned.frameCount !== null &&
    clean.frameCount === captioned.frameCount;
  if (!frameCountMatch) {
    findings.push(
      `FAIL: Frame count mismatch (clean=${clean.frameCount ?? "?"}, captioned=${captioned.frameCount ?? "?"}).`
    );
  }

  const rationalRateMatch =
    clean.rationalFrameRate !== null &&
    clean.rationalFrameRate === captioned.rationalFrameRate;
  if (!rationalRateMatch) {
    findings.push(
      `FAIL: Rational frame rate mismatch (clean=${clean.rationalFrameRate ?? "?"}, captioned=${captioned.rationalFrameRate ?? "?"}).`
    );
  }

  const durationDeltaSeconds =
    clean.durationSeconds !== null && captioned.durationSeconds !== null
      ? Math.round(Math.abs(clean.durationSeconds - captioned.durationSeconds) * 1000) / 1000
      : null;

  let cleanAudioSha256: string | null = null;
  let captionedAudioSha256: string | null = null;
  let decodedAudioIdentical: boolean | null = null;

  if (clean.audioStreamCount > 0 && captioned.audioStreamCount > 0) {
    [cleanAudioSha256, captionedAudioSha256] = await Promise.all([
      computeDecodedAudioSha256(clean.filePath),
      computeDecodedAudioSha256(captioned.filePath),
    ]);
    decodedAudioIdentical = cleanAudioSha256 === captionedAudioSha256;
    if (!decodedAudioIdentical) {
      findings.push(
        "NOTE: Decoded PCM audio SHA-256 differs between clean and captioned exports (verify whether encoder settings differ or mix/timing drifted)."
      );
    }
  } else if (clean.audioStreamCount !== captioned.audioStreamCount) {
    findings.push(
      `FAIL: Audio stream count mismatch (clean=${clean.audioStreamCount}, captioned=${captioned.audioStreamCount}).`
    );
  }

  const passed = !findings.some((f) => f.startsWith("FAIL:"));

  return {
    clean,
    captioned,
    frameCountMatch,
    rationalRateMatch,
    durationDeltaSeconds,
    cleanAudioSha256,
    captionedAudioSha256,
    decodedAudioIdentical,
    passed,
    findings,
  };
}
