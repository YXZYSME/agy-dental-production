/**
 * ──────────────────────────────────────────────────────
 * YXZYS | saeng-il ai [development]
 * SPDX-License-Identifier: MIT
 * ──────────────────────────────────────────────────────
 */

import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { buildToolError, buildToolResult, paginate, PaginationFields, ResponseFormatSchema } from "../schemas/tools.js";
import { listReferenceFilms, loadReferenceFilm, searchReferenceCorpus } from "../services/corpus.js";

const ListReferenceFilmsInputSchema = z.object({
  has_dialogue: z
    .boolean()
    .optional()
    .describe("Filter by whether the reference film includes spoken interview dialogue (true) or is a visual-only beat log (false)."),
  ...PaginationFields,
  response_format: ResponseFormatSchema,
});

const GetReferenceFilmInputSchema = z.object({
  film_id: z
    .string()
    .min(1)
    .max(100)
    .describe("Reference film ID (e.g., 'summit_ridge_dental', 'cedar_grove_dental', 'oak_hollow_dental'), title, or filename."),
  dialogue_only: z
    .boolean()
    .default(false)
    .describe("If true, return only spoken dialogue cues."),
  ...PaginationFields,
  response_format: ResponseFormatSchema,
});

const SearchReferenceCorpusInputSchema = z.object({
  query: z
    .string()
    .min(2)
    .max(200)
    .describe("Search terms (all space-separated terms must match a cue's speaker or text)."),
  dialogue_only: z
    .boolean()
    .default(false)
    .describe("If true, search only spoken dialogue cues and ignore visual-only beats."),
  film_id: z
    .string()
    .min(1)
    .max(100)
    .optional()
    .describe("Optional reference film ID to restrict search to one film (e.g., 'summit_ridge_dental', 'meadowbrook_dental_care')."),
  ...PaginationFields,
  response_format: ResponseFormatSchema,
});

export function registerCorpusTools(server: McpServer): void {
  server.registerTool(
    "dental_list_reference_films",
    {
      title: "List Bundled Dental Reference Films",
      description: `List the eight synthetic, deduplicated reference dental practice film archetypes bundled with the plugin (3 with full dialogue transcripts and 5 visual beat records).

Returns each film's ID, title, dialogue availability, speaker roster, cue counts, last timestamp, and narrative pattern summary.`,
      inputSchema: ListReferenceFilmsInputSchema.shape,
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    async (params) => {
      try {
        const films = await listReferenceFilms({ hasDialogue: params.has_dialogue });
        const page = paginate(films, params.limit, params.offset);

        const mdLines = [
          `# Dental Reference Film Corpus (${page.total} matching)`,
          "",
        ];
        for (const film of page.items) {
          mdLines.push(`## ${film.title} (\`${film.id}\`)`);
          mdLines.push(
            `- **Type:** ${film.hasDialogue ? "Dialogue + Visuals" : "Visual Beat Record"} · **File:** \`${film.filename}\``
          );
          mdLines.push(
            `- **Cues:** ${film.cueCount} (${film.spokenCueCount} spoken / ${film.visualCueCount} visual) · **Last Timestamp:** \`${film.lastTimestamp ?? "N/A"}\``
          );
          mdLines.push(`- **Speakers:** ${film.speakers.join(", ") || "None"}`);
          mdLines.push(`- **Pattern:** ${film.patternSummary}`);
          mdLines.push("");
        }

        return buildToolResult(page, mdLines.join("\n"), params.response_format);
      } catch (error) {
        return buildToolError(error, "Ensure the plugin's bundled reference transcripts are intact.");
      }
    }
  );

  server.registerTool(
    "dental_get_reference_film",
    {
      title: "Inspect a Bundled Dental Reference Film",
      description: `Retrieve structured cues, speakers, timestamps, and pattern notes for one bundled reference dental practice film. Supports pagination and dialogue-only filtering.`,
      inputSchema: GetReferenceFilmInputSchema.shape,
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    async (params) => {
      try {
        const { meta, parsed } = await loadReferenceFilm(params.film_id);
        const cues = params.dialogue_only
          ? parsed.cues.filter((c) => !c.isVisualOnly)
          : parsed.cues;
        const page = paginate(cues, params.limit, params.offset);

        const structured = {
          id: meta.id,
          title: meta.title,
          filename: meta.filename,
          patternSummary: meta.patternSummary,
          clockBasis: parsed.clockBasis,
          speakers: parsed.speakers,
          spokenCueCount: parsed.spokenCueCount,
          visualCueCount: parsed.visualCueCount,
          ...page,
        };

        const mdLines = [
          `# ${meta.title} (\`${meta.id}\`)`,
          "",
          `- **Pattern:** ${meta.patternSummary}`,
          `- **Speakers:** ${parsed.speakers.join(", ") || "None"} · **Clock:** \`${parsed.clockBasis}\``,
          `- **Showing:** ${page.count} of ${page.total} cues (offset ${page.offset})`,
          "",
        ];
        for (const cue of page.items) {
          const range = cue.endRaw ? `${cue.startRaw}–${cue.endRaw}` : cue.startRaw;
          const spk = cue.speaker ?? "[VISUAL]";
          mdLines.push(`- **#${cue.index}** \`${range}\` **${spk}**: ${cue.text}`);
        }

        return buildToolResult(structured, mdLines.join("\n"), params.response_format);
      } catch (error) {
        return buildToolError(
          error,
          "Call dental_list_reference_films first to see all valid film_id values."
        );
      }
    }
  );

  server.registerTool(
    "dental_search_reference_corpus",
    {
      title: "Search Bundled Dental Reference Corpus",
      description: `Search across all eight bundled dental reference films by topic, service, visual beat, or speaker name. Returns matching cues with exact film IDs, timestamps, and snippets.`,
      inputSchema: SearchReferenceCorpusInputSchema.shape,
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    async (params) => {
      try {
        const hits = await searchReferenceCorpus({
          query: params.query,
          dialogueOnly: params.dialogue_only,
          filmId: params.film_id,
        });
        const page = paginate(hits, params.limit, params.offset);
        const structured = {
          query: params.query,
          ...page,
        };

        const mdLines = [
          `# Reference Corpus Search: "${params.query}"`,
          "",
          `Found **${page.total}** matching cue(s) (showing ${page.count}, offset ${page.offset}).`,
          "",
        ];
        for (const hit of page.items) {
          const spk = hit.speaker ?? "[VISUAL]";
          mdLines.push(
            `- **${hit.filmTitle}** (\`${hit.filmId}\`) #${hit.cueIndex} \`${hit.timestamp}\` **${spk}**: ${hit.snippet}`
          );
        }

        return buildToolResult(structured, mdLines.join("\n"), params.response_format);
      } catch (error) {
        return buildToolError(
          error,
          "Try broader search terms or omit 'film_id' to search across all eight reference films."
        );
      }
    }
  );
}
