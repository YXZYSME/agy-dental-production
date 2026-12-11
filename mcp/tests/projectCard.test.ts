/**
 * ──────────────────────────────────────────────────────
 * YXZYS | saeng-il ai [development]
 * © YXZYS @ saengil.ai — SPDX-License-Identifier: MIT
 * ──────────────────────────────────────────────────────
 */

import { execFile } from "node:child_process";
import { mkdtemp, readFile, rm, symlink, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { afterEach, describe, expect, it } from "vitest";
import {
  compareExportPair,
  computeDecodedAudioSha256,
  inspectExportQc,
} from "../src/services/mediaQc.js";
import {
  initProjectCard,
  readProjectCard,
  renderProjectCardMarkdown,
  upsertDeliverable,
} from "../src/services/projectCard.js";

const execFileAsync = promisify(execFile);
const tempDirs: string[] = [];

afterEach(async () => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir) await rm(dir, { recursive: true, force: true });
  }
});

const BASE_CARD_INPUT = (dir: string) => ({
  practiceName: "Harbor Dental Studio",
  projectId: "harbor-2026",
  state: "intake" as const,
  projectRoot: dir,
  allowedSpeakers: ["Dr. Kim", "Dr. Soto"],
  allowedOnScreen: ["Dr. Kim", "Dr. Soto", "Front Desk Team"],
  restrictions: ["No patients on camera"],
  brandSources: ["brand-kit/logo.svg"],
  technicalBrief: {
    raster: "1920x1080",
    rationalRate: "30000/1001",
    colorSpace: "SDR Rec.709",
    audioTargetLufs: -18,
    maxTruePeakDbtp: -1,
    captionModes: ["clean", "open_captions"],
  },
  openDecisions: ["Confirm CTA phone number"],
});

describe("dental project card state manager", () => {
  it("initializes, updates deliverables, and renders markdown register", async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), "dental-card-test-"));
    tempDirs.push(dir);

    const init = await initProjectCard(dir, BASE_CARD_INPUT(dir));

    expect(init.card.practiceName).toBe("Harbor Dental Studio");

    const upserted = await upsertDeliverable(dir, {
      id: "about-clean",
      filmTitle: "About the Practice",
      viewerQuestion: "What kind of care would I get here?",
      cast: ["Dr. Kim", "Dr. Soto"],
      requiredBeats: ["Open", "Mission", "Services", "Team", "Close"],
      targetRuntimeSeconds: 150,
      baselineSequenceId: "AboutPractice_AGY_v1",
      baselineRevision: "V1",
      variant: "clean",
      exceptions: [],
      state: "editorial",
    });

    expect(upserted.created).toBe(true);

    const reloaded = await readProjectCard(dir);
    expect(reloaded.card.deliverables).toHaveLength(1);
    const md = await readFile(reloaded.markdownPath, "utf-8");
    expect(md).toContain("Harbor Dental Studio");
    expect(md).toContain("about-clean");
  });

  it("rejects symlink overwrite on markdownPath and jsonPath even with overwrite=true", async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), "dental-card-symlink-"));
    tempDirs.push(dir);

    const victimPath = path.join(dir, "victim.txt");
    await writeFile(victimPath, "PROTECTED_CONTENT", "utf-8");

    const mdLink = path.join(dir, "dental-project-card.md");
    await symlink(victimPath, mdLink);

    await expect(initProjectCard(dir, BASE_CARD_INPUT(dir), false)).rejects.toThrow(
      /symbolic link/i
    );
    await expect(initProjectCard(dir, BASE_CARD_INPUT(dir), true)).rejects.toThrow(
      /symbolic link/i
    );

    // Ensure victim file was never modified
    expect(await readFile(victimPath, "utf-8")).toBe("PROTECTED_CONTENT");

    // Also reject symlink on jsonPath during read
    await rm(mdLink);
    const jsonLink = path.join(dir, "dental-project-card.json");
    await symlink(victimPath, jsonLink);
    await expect(readProjectCard(dir)).rejects.toThrow(/symbolic link/i);
  });

  it("rejects initProjectCard with overwrite=false when only markdownPath already exists", async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), "dental-card-mdexists-"));
    tempDirs.push(dir);

    const mdPath = path.join(dir, "dental-project-card.md");
    await writeFile(mdPath, "# Existing hand-edited card\n", "utf-8");

    await expect(initProjectCard(dir, BASE_CARD_INPUT(dir), false)).rejects.toThrow(
      /already exists/
    );
    expect(await readFile(mdPath, "utf-8")).toBe("# Existing hand-edited card\n");
  });

  it("validates loaded JSON with Zod and rejects tampered project cards", async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), "dental-card-invalid-"));
    tempDirs.push(dir);

    const jsonPath = path.join(dir, "dental-project-card.json");
    await writeFile(
      jsonPath,
      JSON.stringify({ schemaVersion: "1.0", practiceName: "X", state: "toString" }),
      "utf-8"
    );

    await expect(readProjectCard(dir)).rejects.toThrow(/schema validation/);
  });

  it("escapes Markdown and HTML metacharacters across all rendered fields", async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), "dental-card-escape-"));
    tempDirs.push(dir);

    const init = await initProjectCard(dir, {
      ...BASE_CARD_INPUT(dir),
      practiceName: "Clinic <script>alert(1)</script>\n## Injected",
      oneSentencePromise: "[Click](javascript:alert(1)) *bold*",
      restrictions: ["No <img> tags | pipes"],
    });

    const md = renderProjectCardMarkdown(init.card);
    expect(md).not.toContain("<script>");
    expect(md).toContain("&lt;script&gt;alert(1)&lt;/script&gt;");
    expect(md).not.toContain("\n## Injected");
    expect(md).toContain("\\[Click\\](javascript:alert(1))");
    expect(md).toContain("&lt;img&gt;");
  });
});

describe("media QC streaming audio hash & file hardening", () => {
  it("streams decoded PCM audio directly to SHA-256 and verifies identical export pair", async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), "dental-qc-stream-"));
    tempDirs.push(dir);

    const cleanMp4 = path.join(dir, "clean.mp4");
    const capMp4 = path.join(dir, "captioned.mp4");

    await execFileAsync("ffmpeg", [
      "-y",
      "-v",
      "error",
      "-f",
      "lavfi",
      "-i",
      "color=c=navy:s=1920x1080:r=30000/1001:d=1",
      "-f",
      "lavfi",
      "-i",
      "sine=frequency=440:sample_rate=48000:duration=1",
      "-af",
      "volume=+4dB",
      "-c:v",
      "libx264",
      "-pix_fmt",
      "yuv420p",
      "-c:a",
      "aac",
      "-ac",
      "2",
      "-ar",
      "48000",
      cleanMp4,
    ]);

    await execFileAsync("ffmpeg", [
      "-y",
      "-v",
      "error",
      "-i",
      cleanMp4,
      "-c:v",
      "libx264",
      "-pix_fmt",
      "yuv420p",
      "-c:a",
      "copy",
      capMp4,
    ]);

    const shaClean = await computeDecodedAudioSha256(cleanMp4);
    const shaCap = await computeDecodedAudioSha256(capMp4);
    expect(shaClean).toMatch(/^[a-f0-9]{64}$/);
    expect(shaClean).toBe(shaCap);

    const pair = await compareExportPair(cleanMp4, capMp4);
    expect(pair.passed).toBe(true);
    expect(pair.decodedAudioIdentical).toBe(true);
    expect(pair.cleanAudioSha256).toBe(shaClean);

    const qc = await inspectExportQc({
      filePath: cleanMp4,
      expectedRationalRate: "30000/1001",
      measureLoudness: true,
    });
    expect(qc.passed).toBe(true);
    expect(qc.loudnessLufsIntegrated).not.toBeNull();
    expect(qc.truePeakDbtp).not.toBeNull();
  });

  it("rejects directories and non-regular files without leaking resolved host paths", async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), "dental-qc-dir-"));
    tempDirs.push(dir);

    await expect(inspectExportQc({ filePath: dir })).rejects.toThrow(/not a regular file/);
    await expect(computeDecodedAudioSha256(dir)).rejects.toThrow(/not a regular file/);

    const missingPath = path.join(dir, "nonexistent_export.mp4");
    try {
      await inspectExportQc({ filePath: missingPath });
      expect.unreachable("Expected missing export to throw");
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      expect(msg).toContain("nonexistent_export.mp4");
      expect(msg).not.toContain(dir);
    }
  });
});
