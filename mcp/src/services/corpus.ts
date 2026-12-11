/**
 * ──────────────────────────────────────────────────────
 * YXZYS | saeng-il ai [development]
 * SPDX-License-Identifier: MIT
 * ──────────────────────────────────────────────────────
 */

import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import path from "node:path";
import type { ParsedTranscript, ReferenceFilmSummary } from "../types.js";
import { parseTranscript } from "./transcript.js";

interface CorpusFilmMeta {
  id: string;
  title: string;
  filename: string;
  patternSummary: string;
}

const CORPUS_CATALOG: readonly CorpusFilmMeta[] = [
  {
    id: "summit_ridge_dental",
    title: "Summit Ridge Dental",
    filename: "ref_01_ensemble_dialogue.txt",
    patternSummary:
      "Multi-doctor ensemble with full dialogue; founder Dr. Mercer opens with local roots and 1984 founding, Dr. Brooks, Dr. Navarro, and Dr. Allen each cover one pillar (range of care, collaboration, in-house lab custom shade matching with CEREC milling, anxiety pacing), founder closes on human outcome before logo at 00:02:02.",
  },
  {
    id: "cedar_grove_dental",
    title: "Cedar Grove Dental",
    filename: "ref_02_family_dialogue.txt",
    patternSummary:
      "Single-doctor family practice with full dialogue; exterior -> Dr. Thomas Chen co-founding with spouse -> generational family care -> digital workflow -> returns to family standard ('the treatment I would offer my own mother').",
  },
  {
    id: "oak_hollow_dental",
    title: "Oak Hollow Dental Group",
    filename: "ref_03_doctor_first_dialogue.txt",
    patternSummary:
      "Doctor-first opening with full dialogue; Dr. Clara Bennett self-intro & local home at 00:00:00 before exterior B-roll -> facility -> one-stop comprehensive care and CEREC milling -> same-day urgent care -> closes on patient confidence.",
  },
  {
    id: "meadowbrook_dental_care",
    title: "Meadowbrook Dental Care",
    filename: "ref_04_landmark_ensemble_visual.txt",
    patternSummary:
      "Visual record (dialogue unavailable); local municipal water tower establishes place, three doctors (Dr. Lin, Dr. Carter, Dr. Park) introduced sequentially (00:07:04–00:13:03), shared clinical work and CEREC lab milling follow.",
  },
  {
    id: "harborview_dental",
    title: "Harborview Dental",
    filename: "ref_05_two_doctor_visual.txt",
    patternSummary:
      "Visual record (dialogue unavailable); two-doctor returning-lead structure where Dr. Elena Vance frames Dr. David Vance's segment and closes before logo at 01:29:06.",
  },
  {
    id: "stonebridge_dentistry",
    title: "Stonebridge Dentistry",
    filename: "ref_06_welcome_visual.txt",
    patternSummary:
      "Visual record (dialogue unavailable); short location opening -> Dr. Samuel Reid intro at 00:04:05 -> clinical, arrival, interiors, team imagery -> doctor close and logo at 01:00:04 (00:37:05 consultation/technology beat marked estimated).",
  },
  {
    id: "maplewood_dental",
    title: "Maplewood Dental",
    filename: "ref_07_first_visit_visual.txt",
    patternSummary:
      "Visual record (dialogue unavailable); first-visit journey from exterior sign -> Dr. Arthur Cole intro (00:08:07) -> front-desk greeting -> child-friendly education/models -> checkout (01:12:06).",
  },
  {
    id: "pinecrest_family_dentistry",
    title: "Pinecrest Family Dentistry",
    filename: "ref_08_team_huddle_visual.txt",
    patternSummary:
      "Visual record (dialogue unavailable); arrival -> Dentist 1 and Dentist 2 -> staff rapport -> reception -> team huddle -> in-house lab and CEREC milling closing section (01:33:06–01:49:00).",
  },
];

function getModuleDir(): string {
  if (typeof __dirname === "string" && __dirname.length > 0) {
    return __dirname;
  }
  throw new Error(
    "Unable to resolve bundled reference corpus directory from __dirname. Set DENTAL_CORPUS_DIR."
  );
}

/**
 * Locate the bundled reference directory reliably across source, tsc, and esbuild bundle layouts.
 */
export function resolveCorpusReferencesDir(): string {
  const envDir = process.env.DENTAL_CORPUS_DIR?.trim();
  if (envDir) {
    const resolvedEnvDir = path.resolve(envDir);
    if (!existsSync(path.join(resolvedEnvDir, "transcripts"))) {
      throw new Error(
        "Configured DENTAL_CORPUS_DIR does not contain a 'transcripts' directory."
      );
    }
    return resolvedEnvDir;
  }

  const baseDir = getModuleDir();

  const candidates = [
    // From mcp/dist/bundle.cjs -> ../../skills/dental-practice-storyline/references
    path.resolve(baseDir, "..", "..", "skills", "dental-practice-storyline", "references"),
    // From mcp/dist/esm/services/ or mcp/src/services/ -> ../../../ or ../../../../skills/...
    path.resolve(baseDir, "..", "..", "..", "skills", "dental-practice-storyline", "references"),
    path.resolve(baseDir, "..", "..", "..", "..", "skills", "dental-practice-storyline", "references"),
  ];

  for (const candidate of candidates) {
    if (existsSync(path.join(candidate, "transcripts"))) {
      return candidate;
    }
  }

  throw new Error(
    "Bundled dental reference corpus not found. Set DENTAL_CORPUS_DIR to a directory containing a 'transcripts' subdirectory."
  );
}

export async function loadReferenceFilm(filmIdOrFilename: string): Promise<{
  meta: CorpusFilmMeta;
  rawText: string;
  parsed: ParsedTranscript;
}> {
  const query = filmIdOrFilename.trim().toLowerCase();
  const meta = CORPUS_CATALOG.find(
    (f) =>
      f.id === query ||
      f.filename.toLowerCase() === query ||
      f.title.toLowerCase() === query
  );

  if (!meta) {
    const validIds = CORPUS_CATALOG.map((f) => f.id).join(", ");
    throw new Error(
      `Unknown reference film "${filmIdOrFilename}". Valid film IDs: ${validIds}`
    );
  }

  const refsDir = resolveCorpusReferencesDir();
  const filePath = path.join(refsDir, "transcripts", meta.filename);
  const rawText = await readFile(filePath, "utf-8");
  const parsed = parseTranscript(rawText, meta.filename);

  return { meta, rawText, parsed };
}

export async function listReferenceFilms(options?: {
  hasDialogue?: boolean;
}): Promise<ReferenceFilmSummary[]> {
  const summaries: ReferenceFilmSummary[] = [];

  for (const meta of CORPUS_CATALOG) {
    const { parsed } = await loadReferenceFilm(meta.id);
    const hasDialogue = parsed.spokenCueCount > 0;
    if (options?.hasDialogue !== undefined && hasDialogue !== options.hasDialogue) {
      continue;
    }
    const lastCue = parsed.cues[parsed.cues.length - 1];
    summaries.push({
      id: meta.id,
      title: meta.title,
      filename: meta.filename,
      hasDialogue,
      cueCount: parsed.cues.length,
      spokenCueCount: parsed.spokenCueCount,
      visualCueCount: parsed.visualCueCount,
      speakers: parsed.speakers,
      lastTimestamp: lastCue ? (lastCue.endRaw ?? lastCue.startRaw) : null,
      estimatedDurationSeconds: parsed.totalDurationSeconds,
      patternSummary: meta.patternSummary,
    });
  }

  return summaries;
}

export interface CorpusSearchHit {
  filmId: string;
  filmTitle: string;
  filename: string;
  cueIndex: number;
  timestamp: string;
  speaker: string | null;
  isVisualOnly: boolean;
  snippet: string;
}

export async function searchReferenceCorpus(options: {
  query: string;
  dialogueOnly?: boolean;
  filmId?: string;
}): Promise<CorpusSearchHit[]> {
  const terms = options.query
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .filter((t) => t.length > 0);
  if (terms.length === 0) {
    throw new Error("Search query must contain at least one non-empty term.");
  }

  const targets = options.filmId
    ? CORPUS_CATALOG.filter((f) => f.id === options.filmId?.trim().toLowerCase())
    : CORPUS_CATALOG;

  if (options.filmId && targets.length === 0) {
    throw new Error(
      `Unknown film_id "${options.filmId}". Call dental_list_reference_films to see available IDs.`
    );
  }

  const hits: CorpusSearchHit[] = [];

  for (const meta of targets) {
    const { parsed } = await loadReferenceFilm(meta.id);
    for (const cue of parsed.cues) {
      if (options.dialogueOnly && cue.isVisualOnly) continue;
      const haystack = `${cue.speaker ?? ""} ${cue.text}`.toLowerCase();
      if (terms.every((t) => haystack.includes(t))) {
        hits.push({
          filmId: meta.id,
          filmTitle: meta.title,
          filename: meta.filename,
          cueIndex: cue.index,
          timestamp: cue.endRaw ? `${cue.startRaw}–${cue.endRaw}` : cue.startRaw,
          speaker: cue.speaker,
          isVisualOnly: cue.isVisualOnly,
          snippet: cue.text.length > 260 ? `${cue.text.slice(0, 257)}...` : cue.text,
        });
      }
    }
  }

  return hits;
}
