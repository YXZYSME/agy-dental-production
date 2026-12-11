/**
 * ──────────────────────────────────────────────────────
 * YXZYS | saeng-il ai [development]
 * SPDX-License-Identifier: MIT
 * ──────────────────────────────────────────────────────
 */

import os from "node:os";
import { afterEach, describe, expect, it } from "vitest";
import {
  listReferenceFilms,
  loadReferenceFilm,
  resolveCorpusReferencesDir,
  searchReferenceCorpus,
} from "../src/services/corpus.js";

describe("bundled dental reference corpus", () => {
  const originalCorpusDir = process.env.DENTAL_CORPUS_DIR;

  afterEach(() => {
    if (originalCorpusDir === undefined) {
      delete process.env.DENTAL_CORPUS_DIR;
    } else {
      process.env.DENTAL_CORPUS_DIR = originalCorpusDir;
    }
  });

  it("lists all 8 anonymized reference archetypes (3 dialogue, 5 visual records)", async () => {
    const all = await listReferenceFilms();
    const withDialogue = await listReferenceFilms({ hasDialogue: true });
    const visualOnly = await listReferenceFilms({ hasDialogue: false });

    expect(all).toHaveLength(8);
    expect(withDialogue).toHaveLength(3);
    expect(visualOnly).toHaveLength(5);
    expect(withDialogue.map((f) => f.id)).toEqual([
      "summit_ridge_dental",
      "cedar_grove_dental",
      "oak_hollow_dental",
    ]);
    expect(visualOnly.map((f) => f.id)).toEqual([
      "meadowbrook_dental_care",
      "harborview_dental",
      "stonebridge_dentistry",
      "maplewood_dental",
      "pinecrest_family_dentistry",
    ]);
  });

  it("loads Summit Ridge Dental dialogue and finds custom shade beats", async () => {
    const { parsed } = await loadReferenceFilm("summit_ridge_dental");
    expect(parsed.spokenCueCount).toBe(21);
    expect(parsed.speakers).toEqual([
      "Dr. Mercer",
      "Dr. Brooks",
      "Dr. Navarro",
      "Dr. Allen",
    ]);

    const hits = await searchReferenceCorpus({
      query: "custom shade",
      dialogueOnly: true,
    });
    expect(hits.some((h) => h.filmId === "summit_ridge_dental")).toBe(true);
  });

  it("validates DENTAL_CORPUS_DIR contains a transcripts subdirectory", () => {
    process.env.DENTAL_CORPUS_DIR = os.tmpdir();
    expect(() => resolveCorpusReferencesDir()).toThrow(/transcripts/i);
  });
});
