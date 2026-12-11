/**
 * ──────────────────────────────────────────────────────
 * YXZYS | saeng-il ai [development]
 * © YXZYS @ saengil.ai — SPDX-License-Identifier: MIT
 * ──────────────────────────────────────────────────────
 */

import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { buildToolError, buildToolResult, ResponseFormatSchema } from "../schemas/tools.js";
import {
  formatSeconds,
  framesToPremiereTicks,
  framesToSeconds,
  framesToSmpte,
  parseRationalRate,
  premiereTicksToFrames,
  smpteToFrames,
} from "../services/timecode.js";

const CalculateTimecodeInputSchema = z.object({
  operation: z
    .enum(["convert", "span", "conform_slowmo", "ticks_to_timecode"])
    .describe(
      "Operation: 'convert' (SMPTE/frames -> ticks/seconds/SMPTE), 'span' (IN/OUT duration in frames, exact seconds, ticks), 'conform_slowmo' (re-interpret source frame rate to sequence rate, e.g. 60000/1001 -> 30000/1001), or 'ticks_to_timecode' (Premiere tick string -> frames/SMPTE/seconds)."
    ),
  frame_rate: z
    .string()
    .max(32)
    .default("30000/1001")
    .describe("Exact rational sequence/source frame rate (e.g., '30000/1001', '24000/1001', '60000/1001', '30/1')."),
  target_frame_rate: z
    .string()
    .max(32)
    .optional()
    .describe("Target rational rate for 'conform_slowmo' (e.g., '30000/1001')."),
  drop_frame: z
    .boolean()
    .optional()
    .describe("Drop-frame flag (defaults to separator ';' if SMPTE supplied, otherwise false)."),
  timecode: z
    .string()
    .max(32)
    .optional()
    .describe("Single SMPTE timecode for 'convert' (HH:MM:SS:FF or HH:MM:SS;FF)."),
  frames: z
    .number()
    .int()
    .min(0)
    .max(1_000_000_000)
    .optional()
    .describe("Exact integer frame count for 'convert' or 'conform_slowmo'."),
  in_timecode: z
    .string()
    .max(32)
    .optional()
    .describe("Start SMPTE timecode for 'span' or 'conform_slowmo'."),
  out_timecode: z
    .string()
    .max(32)
    .optional()
    .describe("End SMPTE timecode for 'span' or 'conform_slowmo'."),
  ticks: z
    .string()
    .max(30)
    .optional()
    .describe("Premiere Pro integer tick string (254016000000 ticks/sec) for 'ticks_to_timecode'."),
  response_format: ResponseFormatSchema,
});

export function registerTimecodeTools(server: McpServer): void {
  server.registerTool(
    "dental_calculate_timecode",
    {
      title: "Exact Rational Timecode & Premiere Tick Calculator",
      description: `Perform exact rational frame-rate, SMPTE drop-frame/non-drop-frame, slow-motion conform, and Premiere Pro tick (254016000000 ticks/s) arithmetic with zero floating-point drift.

Never approximate 30000/1001 as 30 or 24000/1001 as 24. Use this tool to compute span durations, translate transcript/SMPTE positions into Premiere ticks, or calculate 59.94 -> 29.97 conform durations.`,
      inputSchema: CalculateTimecodeInputSchema.shape,
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    async (params) => {
      try {
        const rate = parseRationalRate(params.frame_rate);

        if (params.operation === "convert") {
          let frames: number;
          let dropFrame = params.drop_frame ?? false;

          if (params.timecode) {
            const parsed = smpteToFrames(params.timecode, rate, params.drop_frame);
            frames = parsed.frames;
            dropFrame = parsed.dropFrame;
          } else if (params.frames !== undefined) {
            frames = params.frames;
          } else {
            throw new Error("For operation='convert', provide either 'timecode' or 'frames'.");
          }

          const smpte = framesToSmpte(frames, rate, dropFrame);
          const exactSeconds = framesToSeconds(frames, rate);
          const ticks = framesToPremiereTicks(frames, rate);

          const structured = {
            operation: "convert",
            rationalRate: rate.label,
            dropFrame,
            frames,
            smpte,
            exactSeconds: round6(exactSeconds),
            formattedSeconds: formatSeconds(exactSeconds),
            premiereTicks: ticks,
          };

          const md = [
            `# Timecode Conversion (${rate.label}${dropFrame ? " DF" : " NDF"})`,
            "",
            `- **SMPTE:** \`${smpte}\``,
            `- **Frames:** ${frames}`,
            `- **Exact Seconds:** ${structured.exactSeconds}s (${structured.formattedSeconds})`,
            `- **Premiere Ticks:** \`${ticks}\``,
          ].join("\n");

          return buildToolResult(structured, md, params.response_format);
        }

        if (params.operation === "span") {
          if (!params.in_timecode || !params.out_timecode) {
            throw new Error("For operation='span', provide both 'in_timecode' and 'out_timecode'.");
          }
          const start = smpteToFrames(params.in_timecode, rate, params.drop_frame);
          const end = smpteToFrames(params.out_timecode, rate, params.drop_frame ?? start.dropFrame);
          if (end.frames < start.frames) {
            throw new Error(
              `out_timecode (${params.out_timecode}) precedes in_timecode (${params.in_timecode}).`
            );
          }

          const durationFrames = end.frames - start.frames;
          const exactSeconds = framesToSeconds(durationFrames, rate);
          const durationSmpte = framesToSmpte(durationFrames, rate, start.dropFrame);
          const inTicks = framesToPremiereTicks(start.frames, rate);
          const outTicks = framesToPremiereTicks(end.frames, rate);
          const durationTicks = (BigInt(outTicks) - BigInt(inTicks)).toString();

          const structured = {
            operation: "span",
            rationalRate: rate.label,
            dropFrame: start.dropFrame,
            inTimecode: params.in_timecode,
            outTimecode: params.out_timecode,
            inFrames: start.frames,
            outFrames: end.frames,
            durationFrames,
            durationSmpte,
            exactSeconds: round6(exactSeconds),
            formattedSeconds: formatSeconds(exactSeconds),
            inPremiereTicks: inTicks,
            outPremiereTicks: outTicks,
            durationPremiereTicks: durationTicks,
          };

          const md = [
            `# Span Calculation (${rate.label}${start.dropFrame ? " DF" : " NDF"})`,
            "",
            `- **Range:** \`${params.in_timecode}\` → \`${params.out_timecode}\``,
            `- **Duration:** ${durationFrames} frames (\`${durationSmpte}\`) = **${structured.exactSeconds}s** (${structured.formattedSeconds})`,
            `- **Premiere Ticks:** IN \`${inTicks}\` → OUT \`${outTicks}\` (span \`${durationTicks}\`)`,
          ].join("\n");

          return buildToolResult(structured, md, params.response_format);
        }

        if (params.operation === "conform_slowmo") {
          const targetRate = parseRationalRate(params.target_frame_rate ?? "30000/1001");
          let frames: number;
          if (params.frames !== undefined) {
            frames = params.frames;
          } else if (params.in_timecode && params.out_timecode) {
            const s = smpteToFrames(params.in_timecode, rate, params.drop_frame);
            const e = smpteToFrames(params.out_timecode, rate, params.drop_frame ?? s.dropFrame);
            frames = e.frames - s.frames;
            if (frames < 0) throw new Error("out_timecode precedes in_timecode.");
          } else {
            throw new Error(
              "For operation='conform_slowmo', provide 'frames' or both 'in_timecode' and 'out_timecode'."
            );
          }

          const sourceSeconds = framesToSeconds(frames, rate);
          const conformedSeconds = framesToSeconds(frames, targetRate);
          const speedRatio = (targetRate.num * rate.den) / (targetRate.den * rate.num);

          const structured = {
            operation: "conform_slowmo",
            sourceRate: rate.label,
            targetRate: targetRate.label,
            frameCount: frames,
            sourceDurationSeconds: round6(sourceSeconds),
            conformedDurationSeconds: round6(conformedSeconds),
            speedPercent: round6(speedRatio * 100),
            conformedPremiereTicks: framesToPremiereTicks(frames, targetRate),
          };

          const md = [
            `# Slow-Motion Conform (${rate.label} → ${targetRate.label})`,
            "",
            `- **Frames:** ${frames}`,
            `- **Source Duration:** ${structured.sourceDurationSeconds}s`,
            `- **Conformed Duration:** ${structured.conformedDurationSeconds}s (${structured.speedPercent}% playback speed)`,
            `- **Conformed Premiere Ticks:** \`${structured.conformedPremiereTicks}\``,
          ].join("\n");

          return buildToolResult(structured, md, params.response_format);
        }

        // ticks_to_timecode
        if (!params.ticks) {
          throw new Error("For operation='ticks_to_timecode', provide 'ticks' as an integer string.");
        }
        const dropFrame = params.drop_frame ?? false;
        const decoded = premiereTicksToFrames(params.ticks, rate);
        const smpte = decoded.frames >= 0 ? framesToSmpte(decoded.frames, rate, dropFrame) : "NEGATIVE";

        const structured = {
          operation: "ticks_to_timecode",
          rationalRate: rate.label,
          dropFrame,
          inputTicks: params.ticks,
          frames: decoded.frames,
          smpte,
          exactSeconds: round6(decoded.exactSeconds),
          formattedSeconds: formatSeconds(decoded.exactSeconds),
          residualTicks: decoded.residualTicks,
        };

        const md = [
          `# Premiere Ticks → Timecode (${rate.label}${dropFrame ? " DF" : " NDF"})`,
          "",
          `- **Input Ticks:** \`${params.ticks}\``,
          `- **Frames:** ${decoded.frames} (\`${smpte}\`)`,
          `- **Exact Seconds:** ${structured.exactSeconds}s (${structured.formattedSeconds})`,
          `- **Residual Ticks from Frame Grid:** \`${decoded.residualTicks}\``,
        ].join("\n");

        return buildToolResult(structured, md, params.response_format);
      } catch (error) {
        return buildToolError(
          error,
          "Verify rational frame rate (e.g., '30000/1001'), drop-frame flag, and SMPTE format HH:MM:SS:FF or HH:MM:SS;FF."
        );
      }
    }
  );
}

function round6(n: number): number {
  return Math.round(n * 1_000_000) / 1_000_000;
}
