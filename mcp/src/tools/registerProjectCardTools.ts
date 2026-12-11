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
import {
  escapeMd,
  initProjectCard,
  readProjectCard,
  renderProjectCardMarkdown,
  upsertDeliverable,
} from "../services/projectCard.js";

const DeliverableStateEnum = z.enum([
  "intake",
  "editorial",
  "finishing",
  "verified_delivery",
  "closed_pending_revisions",
  "client_approved",
  "published",
]);

const DeliverableVariantEnum = z.enum([
  "clean",
  "open_captions",
  "selectable_captions",
  "sidecar_captions",
  "silent",
]);

const InitProjectCardInputSchema = z.object({
  workspace_dir: z
    .string()
    .trim()
    .min(1)
    .max(4096)
    .describe("Practice workspace directory where dental-project-card.json and dental-project-card.md will be written."),
  practice_name: z.string().trim().min(1).max(256).describe("Dental practice name."),
  project_id: z
    .string()
    .trim()
    .min(1)
    .max(256)
    .describe("Short unique project identifier (e.g., 'bright-smile-2026-q4')."),
  state: DeliverableStateEnum.default("intake").describe("Initial production state."),
  producer: z.string().max(256).optional().describe("Production manager name or role."),
  timeline_editor: z.string().max(256).optional().describe("Designated Premiere timeline editor."),
  qc_reviewer: z.string().max(256).optional().describe("QC reviewer name or role."),
  premiere_file: z.string().max(4096).optional().describe("Current Adobe Premiere Pro project path (.prproj)."),
  delivery_folder: z.string().max(4096).optional().describe("Target folder for final verified exports."),
  audience: z.string().max(1000).optional().describe("Intended viewer (e.g., 'Prospective local families')."),
  placement: z.string().max(1000).optional().describe("Where the films will play (website hero, YouTube, socials)."),
  one_sentence_promise: z.string().max(2000).optional().describe("Core audience promise for the practice package."),
  cta: z.string().max(1000).optional().describe("Approved call to action (phone, booking URL, etc.)."),
  allowed_speakers: z.array(z.string().max(256)).max(200).default([]).describe("Approved on-camera speakers."),
  allowed_on_screen: z
    .array(z.string().max(256))
    .max(200)
    .default([])
    .describe("People cleared to appear visually on screen."),
  restrictions: z
    .array(z.string().max(1000))
    .max(200)
    .default([])
    .describe("Explicit exclusions (e.g., 'no patients on camera')."),
  brand_sources: z
    .array(z.string().max(1000))
    .max(200)
    .default([])
    .describe("Approved logo, font, lower-third, and outro sources."),
  raster: z
    .string()
    .max(64)
    .default(`${QC_DEFAULTS.targetWidth}x${QC_DEFAULTS.targetHeight}`)
    .describe("Target raster (default 1920x1080)."),
  rational_rate: z
    .string()
    .max(32)
    .default("30000/1001")
    .describe("Exact rational frame rate (default 30000/1001)."),
  color_space: z.string().max(128).default("SDR Rec.709").describe("Target output color space."),
  audio_target_lufs: z
    .number()
    .min(-70)
    .max(0)
    .default(QC_DEFAULTS.targetLufsIntegrated)
    .describe("Target integrated loudness LUFS-I (default -18)."),
  max_true_peak_dbtp: z
    .number()
    .min(-70)
    .max(12)
    .default(QC_DEFAULTS.maxTruePeakDbtp)
    .describe("Max true peak dBTP (default -1.0)."),
  caption_modes: z
    .array(z.string().max(64))
    .max(50)
    .default(["clean", "open_captions"])
    .describe("Requested caption variants."),
  open_decisions: z
    .array(z.string().max(1000))
    .max(200)
    .default([])
    .describe("Open producer questions or missing inputs."),
  overwrite: z.boolean().default(false).describe("Allow overwriting an existing project card."),
  response_format: ResponseFormatSchema,
});

const GetProjectCardInputSchema = z.object({
  workspace_dir: z
    .string()
    .trim()
    .min(1)
    .max(4096)
    .describe("Practice workspace directory containing dental-project-card.json."),
  response_format: ResponseFormatSchema,
});

const UpsertDeliverableInputSchema = z.object({
  workspace_dir: z
    .string()
    .trim()
    .min(1)
    .max(4096)
    .describe("Practice workspace directory containing dental-project-card.json."),
  id: z
    .string()
    .trim()
    .min(1)
    .max(256)
    .describe("Unique deliverable row ID (e.g., 'about-practice-clean', 'hero-silent')."),
  film_title: z
    .string()
    .trim()
    .min(1)
    .max(500)
    .describe("Film title (e.g., 'About the Practice', 'New Patient Welcome')."),
  viewer_question: z
    .string()
    .trim()
    .min(1)
    .max(2000)
    .describe("The patient question this film answers."),
  cast: z.array(z.string().max(256)).max(100).default([]).describe("Speakers appearing in this film."),
  required_beats: z
    .array(z.string().max(500))
    .max(100)
    .default([])
    .describe("Required editorial beats for this film."),
  target_runtime_seconds: z.number().positive().max(86_400).optional().describe("Target finished runtime in seconds."),
  baseline_sequence_id: z.string().max(256).optional().describe("Premiere baseline sequence ID or name."),
  baseline_revision: z.string().max(128).optional().describe("Revision label (e.g., 'V4', 'R6')."),
  variant: DeliverableVariantEnum.describe("Variant type: clean, open_captions, selectable_captions, sidecar_captions, or silent."),
  destination: z.string().max(500).optional().describe("Destination channel/placement."),
  rendered_file: z.string().max(4096).optional().describe("Exact path or filename of the verified exported file."),
  actual_duration_seconds: z.number().nonnegative().max(86_400).optional().describe("Measured duration in seconds."),
  frame_count: z.number().int().nonnegative().max(1_000_000_000).optional().describe("Measured frame count from ffprobe."),
  rational_rate: z.string().max(32).optional().describe("Measured rational frame rate (e.g., '30000/1001' or '30/1')."),
  evidence: z.string().max(4000).optional().describe("QC evidence summary (LUFS-I, dBTP, audio hash parity, playback review)."),
  exceptions: z
    .array(z.string().max(500))
    .max(100)
    .default([])
    .describe("Recorded exceptions or remaining unverified checks."),
  state: DeliverableStateEnum.describe("Current row state."),
  response_format: ResponseFormatSchema,
});

export function registerProjectCardTools(server: McpServer): void {
  server.registerTool(
    "dental_init_project_card",
    {
      title: "Initialize Dental Production Project Card",
      description: `Create a structured dental production project card (both machine-readable dental-project-card.json and human-readable dental-project-card.md) inside a practice workspace directory.`,
      inputSchema: InitProjectCardInputSchema.shape,
      annotations: {
        readOnlyHint: false,
        destructiveHint: true,
        idempotentHint: false,
        openWorldHint: false,
      },
    },
    async (params) => {
      try {
        const result = await initProjectCard(
          params.workspace_dir,
          {
            practiceName: params.practice_name,
            projectId: params.project_id,
            state: params.state,
            producer: params.producer,
            timelineEditor: params.timeline_editor,
            qcReviewer: params.qc_reviewer,
            projectRoot: params.workspace_dir,
            premiereFile: params.premiere_file,
            deliveryFolder: params.delivery_folder,
            audience: params.audience,
            placement: params.placement,
            oneSentencePromise: params.one_sentence_promise,
            cta: params.cta,
            allowedSpeakers: params.allowed_speakers,
            allowedOnScreen: params.allowed_on_screen,
            restrictions: params.restrictions,
            brandSources: params.brand_sources,
            technicalBrief: {
              raster: params.raster,
              rationalRate: params.rational_rate,
              colorSpace: params.color_space,
              audioTargetLufs: params.audio_target_lufs,
              maxTruePeakDbtp: params.max_true_peak_dbtp,
              captionModes: params.caption_modes,
            },
            openDecisions: params.open_decisions,
          },
          params.overwrite
        );

        const structured = {
          jsonPath: result.jsonPath,
          markdownPath: result.markdownPath,
          card: result.card,
        };

        const md = [
          `Initialized project card for **${escapeMd(result.card.practiceName)}** (\`${escapeMd(result.card.projectId)}\`).`,
          `- JSON: \`${result.jsonPath}\``,
          `- Markdown: \`${result.markdownPath}\``,
          "",
          renderProjectCardMarkdown(result.card),
        ].join("\n");

        return buildToolResult(structured, md, params.response_format);
      } catch (error) {
        return buildToolError(error, "Verify workspace_dir is writable or set overwrite=true.");
      }
    }
  );

  server.registerTool(
    "dental_get_project_card",
    {
      title: "Read & Audit Dental Production Project Card",
      description: `Read the workspace dental-project-card.json and summarize deliverable state counts, open decisions, and unverified deliveries.`,
      inputSchema: GetProjectCardInputSchema.shape,
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    async (params) => {
      try {
        const { card, jsonPath, markdownPath } = await readProjectCard(params.workspace_dir);
        const stateCounts: Record<string, number> = Object.create(null);
        for (const d of card.deliverables) {
          stateCounts[d.state] = (stateCounts[d.state] ?? 0) + 1;
        }
        const unverifiedCount = card.deliverables.filter(
          (d) =>
            d.state !== "verified_delivery" &&
            d.state !== "client_approved" &&
            d.state !== "published"
        ).length;

        const structured = {
          jsonPath,
          markdownPath,
          deliverableCount: card.deliverables.length,
          unverifiedCount,
          stateCounts,
          openDecisionCount: card.openDecisions.length,
          card,
        };

        const md = [
          renderProjectCardMarkdown(card),
          `> Audit: ${card.deliverables.length} deliverable(s), ${unverifiedCount} not yet verified, ${card.openDecisions.length} open decision(s).`,
        ].join("\n");

        return buildToolResult(structured, md, params.response_format);
      } catch (error) {
        return buildToolError(error, "Run dental_init_project_card in that workspace first.");
      }
    }
  );

  server.registerTool(
    "dental_upsert_deliverable",
    {
      title: "Add or Update Deliverable Register Row",
      description: `Insert or update a single film/variant deliverable row in dental-project-card.json and re-render dental-project-card.md. Keeps editable sequence, review render, verified deliverable, and client approval distinct.`,
      inputSchema: UpsertDeliverableInputSchema.shape,
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    async (params) => {
      try {
        const res = await upsertDeliverable(params.workspace_dir, {
          id: params.id,
          filmTitle: params.film_title,
          viewerQuestion: params.viewer_question,
          cast: params.cast,
          requiredBeats: params.required_beats,
          targetRuntimeSeconds: params.target_runtime_seconds,
          baselineSequenceId: params.baseline_sequence_id,
          baselineRevision: params.baseline_revision,
          variant: params.variant,
          destination: params.destination,
          renderedFile: params.rendered_file,
          actualDurationSeconds: params.actual_duration_seconds,
          frameCount: params.frame_count,
          rationalRate: params.rational_rate,
          evidence: params.evidence,
          exceptions: params.exceptions,
          state: params.state,
        });

        const structured = {
          action: res.created ? "created" : "updated",
          jsonPath: res.jsonPath,
          markdownPath: res.markdownPath,
          deliverable: res.deliverable,
          totalDeliverables: res.card.deliverables.length,
        };

        const md = [
          `${res.created ? "Added" : "Updated"} deliverable \`${escapeMd(res.deliverable.id)}\` (**${escapeMd(res.deliverable.filmTitle)}** · \`${res.deliverable.variant}\`) → state \`${res.deliverable.state}\`.`,
          `- Updated \`${res.jsonPath}\` and \`${res.markdownPath}\` (${res.card.deliverables.length} total rows).`,
        ].join("\n");

        return buildToolResult(structured, md, params.response_format);
      } catch (error) {
        return buildToolError(error, "Ensure dental_init_project_card has been run in workspace_dir.");
      }
    }
  );
}
