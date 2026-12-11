/**
 * ──────────────────────────────────────────────────────
 * YXZYS | saeng-il ai [development]
 * © YXZYS @ saengil.ai — SPDX-License-Identifier: MIT
 * ──────────────────────────────────────────────────────
 */

import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { buildToolError, buildToolResult, paginate, PaginationFields, ResponseFormatSchema } from "../schemas/tools.js";
import { formatSeconds, parseRationalRate } from "../services/timecode.js";
import { loadTranscriptText, parseTranscript, verifySelectsAgainstTranscript } from "../services/transcript.js";

const ParseTranscriptInputSchema = z.object({
  file_path: z
    .string()
    .trim()
    .min(1)
    .max(4096)
    .optional()
    .describe("Path to an SRT, WebVTT, Premiere TXT, or bracketed timecoded TXT transcript file."),
  transcript_text: z
    .string()
    .max(2_000_000)
    .optional()
    .describe("Raw timecoded transcript text (alternative to file_path)."),
  source_name: z
    .string()
    .max(256)
    .optional()
    .describe("Optional source clip or sequence label to attach to the parsed transcript."),
  frame_rate: z
    .string()
    .max(32)
    .optional()
    .describe("Optional rational frame rate (e.g., '30000/1001', '24000/1001') for SMPTE timecode transcripts."),
  drop_frame: z
    .boolean()
    .optional()
    .describe("Optional drop-frame override for SMPTE timecodes."),
  dialogue_only: z
    .boolean()
    .default(false)
    .describe("If true, filter out visual-only / B-roll cues."),
  speaker_filter: z
    .string()
    .max(200)
    .optional()
    .describe("Optional case-insensitive substring filter on speaker names."),
  ...PaginationFields,
  response_format: ResponseFormatSchema,
});

const VerifySelectsInputSchema = z.object({
  file_path: z
    .string()
    .trim()
    .min(1)
    .max(4096)
    .optional()
    .describe("Path to the source timecoded transcript file."),
  transcript_text: z
    .string()
    .max(2_000_000)
    .optional()
    .describe("Raw timecoded transcript text (alternative to file_path)."),
  source_name: z
    .string()
    .max(256)
    .optional()
    .describe("Optional source clip or sequence identifier."),
  frame_rate: z
    .string()
    .max(32)
    .optional()
    .describe("Optional rational frame rate (e.g., '30000/1001') for SMPTE timecodes."),
  drop_frame: z
    .boolean()
    .optional()
    .describe("Optional drop-frame override for SMPTE timecodes."),
  target_min_seconds: z
    .number()
    .positive()
    .max(86_400)
    .optional()
    .describe("Optional lower bound of target runtime in seconds (e.g., 60 or 120)."),
  target_max_seconds: z
    .number()
    .positive()
    .max(86_400)
    .optional()
    .describe("Optional upper bound of target runtime in seconds (e.g., 90 or 180)."),
  selects: z
    .array(
      z.object({
        section: z
          .string()
          .max(200)
          .optional()
          .describe("Section heading (e.g., 'OPEN', 'MISSION', 'CLOSE', 'TREATMENT')."),
        speaker: z.string().trim().min(1).max(200).describe("Confirmed speaker name."),
        in_time: z.string().trim().min(1).max(64).describe("Original transcript IN timestamp."),
        out_time: z.string().trim().min(1).max(64).describe("Original transcript OUT timestamp."),
        quote: z.string().trim().min(1).max(10_000).describe("Claimed verbatim quote inside [IN, OUT]."),
      })
    )
    .min(1)
    .max(500)
    .describe("Ordered list of candidate interview selects to verify."),
  response_format: ResponseFormatSchema,
});

export function registerTranscriptTools(server: McpServer): void {
  server.registerTool(
    "dental_parse_transcript",
    {
      title: "Parse Timecoded Dental Interview Transcript",
      description: `Parse an SRT, WebVTT, Premiere Pro TXT, or bracketed timecoded TXT transcript into structured cues, speaker inventory, clock basis, and duration.

Use this tool before selecting quotes so every speaker turn and timestamp is grounded in exact parsed evidence. Supports pagination and speaker/dialogue filtering.`,
      inputSchema: ParseTranscriptInputSchema.shape,
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    async (params) => {
      try {
        const rate = params.frame_rate ? parseRationalRate(params.frame_rate) : undefined;
        const { text, sourceName } = await loadTranscriptText({
          filePath: params.file_path,
          rawText: params.transcript_text,
          sourceName: params.source_name,
        });
        const parsed = parseTranscript(text, sourceName, {
          rate,
          dropFrame: params.drop_frame,
        });

        let filtered = parsed.cues;
        if (params.dialogue_only) {
          filtered = filtered.filter((c) => !c.isVisualOnly);
        }
        if (params.speaker_filter) {
          const needle = params.speaker_filter.toLowerCase();
          filtered = filtered.filter((c) => (c.speaker ?? "").toLowerCase().includes(needle));
        }

        const page = paginate(filtered, params.limit, params.offset);
        const structured = {
          sourceName: parsed.sourceName,
          format: parsed.format,
          clockBasis: parsed.clockBasis,
          speakers: parsed.speakers,
          spokenCueCount: parsed.spokenCueCount,
          visualCueCount: parsed.visualCueCount,
          totalDurationSeconds: parsed.totalDurationSeconds,
          ...page,
        };

        const mdLines = [
          `# Parsed Transcript: ${parsed.sourceName}`,
          "",
          `- **Format:** \`${parsed.format}\` · **Clock basis:** \`${parsed.clockBasis}\``,
          `- **Speakers (${parsed.speakers.length}):** ${parsed.speakers.join(", ") || "None identified"}`,
          `- **Cues:** ${parsed.spokenCueCount} spoken / ${parsed.visualCueCount} visual-only · **Est. total:** ${
            parsed.totalDurationSeconds !== null ? `${parsed.totalDurationSeconds}s (${formatSeconds(parsed.totalDurationSeconds)})` : "Unknown"
          }`,
          `- **Showing:** ${page.count} of ${page.total} matching cues (offset ${page.offset})`,
          "",
        ];

        for (const cue of page.items) {
          const range = cue.endRaw ? `${cue.startRaw} → ${cue.endRaw}` : cue.startRaw;
          const spk = cue.speaker ?? (cue.isVisualOnly ? "[VISUAL]" : "[UNLABELED]");
          mdLines.push(`- **#${cue.index}** \`${range}\` **${spk}**: ${cue.text}`);
        }

        return buildToolResult(structured, mdLines.join("\n"), params.response_format);
      } catch (error) {
        return buildToolError(
          error,
          "Pass a valid 'file_path' or 'transcript_text' containing SRT, VTT, or timecoded TXT content."
        );
      }
    }
  );

  server.registerTool(
    "dental_verify_selects",
    {
      title: "Verify Verbatim Dental Interview Selects",
      description: `Deterministically audit a list of candidate interview selects against a source timecoded transcript.

Checks every select for:
1. Exact verbatim quote match inside the stated [IN, OUT] window (catches paraphrasing or noncontiguous splicing).
2. Single-speaker ownership and speaker label match.
3. Valid IN < OUT ordering and exact cumulative selected runtime against optional target min/max bounds.
4. Per-speaker appearance count and speaking time balance.`,
      inputSchema: VerifySelectsInputSchema.shape,
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    async (params) => {
      try {
        const rate = params.frame_rate ? parseRationalRate(params.frame_rate) : undefined;
        const { text, sourceName } = await loadTranscriptText({
          filePath: params.file_path,
          rawText: params.transcript_text,
          sourceName: params.source_name,
        });
        const parsed = parseTranscript(text, sourceName, {
          rate,
          dropFrame: params.drop_frame,
        });

        const audit = verifySelectsAgainstTranscript(parsed, params.selects, {
          rate,
          dropFrame: params.drop_frame,
          targetMinSeconds: params.target_min_seconds,
          targetMaxSeconds: params.target_max_seconds,
        });

        const structured = {
          sourceName: parsed.sourceName,
          clockBasis: parsed.clockBasis,
          ...audit,
        };

        const mdLines = [
          `# Select Verification Audit: ${parsed.sourceName}`,
          "",
          `- **Status:** ${audit.allPassed ? "PASS (all selects verified verbatim)" : "ISSUES FOUND"}`,
          `- **Total Selected Runtime:** ${audit.totalSelectedSeconds}s (${formatSeconds(audit.totalSelectedSeconds)})${
            audit.withinTargetRange !== null
              ? ` · Target range: ${audit.withinTargetRange ? "WITHIN RANGE" : "OUT OF RANGE"}`
              : ""
          }`,
          `- **Speaker Balance:** ${audit.speakerBalance
            .map((s) => `${s.speaker} (${s.selectCount} selects, ${s.totalSeconds}s)`)
            .join(" · ")}`,
          "",
        ];

        for (const r of audit.results) {
          const icon = r.issues.length === 0 ? "PASS" : "FAIL";
          mdLines.push(
            `### ${String(r.order).padStart(2, "0")} [${icon}] ${r.section} | ${r.speaker} | IN ${r.inRaw} | OUT ${r.outRaw} (${r.durationSeconds ?? "?"}s)`
          );
          if (r.issues.length > 0) {
            for (const issue of r.issues) {
              mdLines.push(`- **Issue:** ${issue}`);
            }
          } else {
            mdLines.push(`- Verified verbatim across cue(s): ${r.matchedCueIndices.join(", ")}`);
          }
          mdLines.push("");
        }

        return buildToolResult(structured, mdLines.join("\n"), params.response_format);
      } catch (error) {
        return buildToolError(
          error,
          "Provide the exact transcript and candidate selects with original IN/OUT timestamps and verbatim quotes."
        );
      }
    }
  );
}
