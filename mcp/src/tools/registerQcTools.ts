/**
 * ──────────────────────────────────────────────────────
 * YXZYS | saeng-il ai [development]
 * © YXZYS @ saengil.ai — SPDX-License-Identifier: MIT
 * ──────────────────────────────────────────────────────
 */

import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { QC_DEFAULTS } from "../constants.js";
import { buildToolError, buildToolResult, ResponseFormatSchema } from "../schemas/tools.js";
import { compareExportPair, inspectExportQc } from "../services/mediaQc.js";

const InspectExportQcInputSchema = z.object({
  file_path: z
    .string()
    .trim()
    .min(1)
    .max(4096)
    .describe("Path to the rendered video export file (e.g., .mp4, .mov)."),
  expect_silent: z
    .boolean()
    .default(false)
    .describe("Set true for silent website hero loops to enforce zero audio streams."),
  expected_rational_rate: z
    .string()
    .max(32)
    .optional()
    .describe("Optional expected exact rational frame rate (e.g., '30000/1001' or '30/1')."),
  target_lufs: z
    .number()
    .min(-70)
    .max(0)
    .default(QC_DEFAULTS.targetLufsIntegrated)
    .describe("Target integrated loudness in LUFS-I (default -18.0)."),
  lufs_tolerance_lu: z
    .number()
    .positive()
    .max(100)
    .default(QC_DEFAULTS.lufsToleranceLu)
    .describe("Allowed deviation from target_lufs in LU (default 2.0)."),
  max_true_peak_dbtp: z
    .number()
    .min(-70)
    .max(12)
    .default(QC_DEFAULTS.maxTruePeakDbtp)
    .describe("Maximum allowed true peak in dBTP (default -1.0)."),
  measure_loudness: z
    .boolean()
    .default(true)
    .describe("Run full ffmpeg ebur128 integrated loudness and true peak scan (default true)."),
  response_format: ResponseFormatSchema,
});

const CompareExportPairInputSchema = z.object({
  clean_file_path: z
    .string()
    .trim()
    .min(1)
    .max(4096)
    .describe("Path to the clean (uncaptioned) export file."),
  captioned_file_path: z
    .string()
    .trim()
    .min(1)
    .max(4096)
    .describe("Path to the captioned export file."),
  response_format: ResponseFormatSchema,
});

export function registerQcTools(server: McpServer): void {
  server.registerTool(
    "dental_inspect_export_qc",
    {
      title: "Inspect Rendered Dental Video Export (ffprobe + LUFS QC)",
      description: `Inspect an exported video file using ffprobe and ffmpeg EBU R128 loudness metering.

Verifies raster, video codec, exact rational frame rate, exact frame count, Rec.709 color tags, audio stream layout (including 0 audio streams for silent website heroes), subtitle streams, integrated loudness (LUFS-I), and true peak (dBTP).`,
      inputSchema: InspectExportQcInputSchema.shape,
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    async (params) => {
      try {
        const report = await inspectExportQc({
          filePath: params.file_path,
          expectSilent: params.expect_silent,
          expectedRationalRate: params.expected_rational_rate,
          targetLufs: params.target_lufs,
          lufsToleranceLu: params.lufs_tolerance_lu,
          maxTruePeakDbtp: params.max_true_peak_dbtp,
          measureLoudness: params.measure_loudness,
        });

        const mdLines = [
          `# Export QC Report: ${report.passed ? "PASS" : "FAIL"}`,
          "",
          `- **File:** \`${report.filePath}\``,
          `- **Video:** ${report.width ?? "?"}x${report.height ?? "?"} \`${report.videoCodec ?? "?"}\` · Rate \`${report.rationalFrameRate ?? "?"}\` · Frames: ${report.frameCount ?? "?"} · Duration: ${report.durationSeconds ?? "?"}s`,
          `- **Color:** space=\`${report.colorSpace ?? "unspecified"}\`, transfer=\`${report.colorTransfer ?? "unspecified"}\`, primaries=\`${report.colorPrimaries ?? "unspecified"}\``,
          `- **Audio:** ${report.audioStreamCount} stream(s)${
            report.audioStreamCount > 0
              ? ` (\`${report.audioCodec ?? "?"}\`, ${report.audioSampleRate ?? "?"} Hz, ${report.audioChannels ?? "?"}ch)`
              : " (silent)"
          } · **Subtitles:** ${report.subtitleStreamCount} stream(s)`,
        ];

        if (report.loudnessLufsIntegrated !== null || report.truePeakDbtp !== null) {
          mdLines.push(
            `- **Loudness:** ${report.loudnessLufsIntegrated?.toFixed(1) ?? "?"} LUFS-I · True Peak: ${report.truePeakDbtp?.toFixed(1) ?? "?"} dBTP · LRA: ${report.loudnessRangeLu?.toFixed(1) ?? "?"} LU`
          );
        }

        if (report.findings.length > 0) {
          mdLines.push("", "## Findings");
          for (const f of report.findings) {
            mdLines.push(`- ${f}`);
          }
        } else {
          mdLines.push("", "All automated stream and loudness checks passed.");
        }

        return buildToolResult(
          report as unknown as Record<string, unknown>,
          mdLines.join("\n"),
          params.response_format
        );
      } catch (error) {
        return buildToolError(
          error,
          "Verify the file path exists and that ffmpeg/ffprobe are installed on PATH."
        );
      }
    }
  );

  server.registerTool(
    "dental_compare_export_pair",
    {
      title: "Compare Clean vs. Captioned Export Pair",
      description: `Compare a clean and captioned export pair for exact frame count parity, exact rational frame rate parity, duration delta, and decoded 48kHz stereo PCM audio SHA-256 hash equality.`,
      inputSchema: CompareExportPairInputSchema.shape,
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    async (params) => {
      try {
        const result = await compareExportPair(
          params.clean_file_path,
          params.captioned_file_path
        );

        const mdLines = [
          `# Clean vs. Captioned Pair QC: ${result.passed ? "PASS" : "FAIL"}`,
          "",
          `- **Clean:** \`${result.clean.filePath}\` (${result.clean.frameCount ?? "?"}f @ \`${result.clean.rationalFrameRate ?? "?"}\`, ${result.clean.durationSeconds ?? "?"}s)`,
          `- **Captioned:** \`${result.captioned.filePath}\` (${result.captioned.frameCount ?? "?"}f @ \`${result.captioned.rationalFrameRate ?? "?"}\`, ${result.captioned.durationSeconds ?? "?"}s)`,
          `- **Frame Count Match:** ${result.frameCountMatch ? "YES" : "NO"} · **Rate Match:** ${result.rationalRateMatch ? "YES" : "NO"} · **Duration Delta:** ${result.durationDeltaSeconds ?? "?"}s`,
          `- **Decoded Audio Identical:** ${
            result.decodedAudioIdentical === null
              ? "N/A"
              : result.decodedAudioIdentical
                ? "YES (SHA-256 match)"
                : "NO (hashes differ)"
          }`,
        ];

        if (result.findings.length > 0) {
          mdLines.push("", "## Findings");
          for (const f of result.findings) {
            mdLines.push(`- ${f}`);
          }
        }

        return buildToolResult(
          result as unknown as Record<string, unknown>,
          mdLines.join("\n"),
          params.response_format
        );
      } catch (error) {
        return buildToolError(
          error,
          "Verify both clean_file_path and captioned_file_path exist and ffmpeg/ffprobe are on PATH."
        );
      }
    }
  );
}
