/**
 * ──────────────────────────────────────────────────────
 * YXZYS | saeng-il ai [development]
 * © YXZYS @ saengil.ai — SPDX-License-Identifier: MIT
 * ──────────────────────────────────────────────────────
 */

import { execFile } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const execFileAsync = promisify(execFile);

describe("dental-production-mcp bundled stdio integration", () => {
  let client: Client;
  let transport: StdioClientTransport;
  let tempDir: string;

  beforeAll(async () => {
    tempDir = await mkdtemp(path.join(os.tmpdir(), "dental-mcp-e2e-"));
    const bundlePath = path.resolve(__dirname, "..", "dist", "bundle.cjs");

    transport = new StdioClientTransport({
      command: process.execPath,
      args: [bundlePath],
    });

    client = new Client({
      name: "dental-mcp-test-client",
      version: "1.0.0",
    });

    await client.connect(transport);
  });

  afterAll(async () => {
    await client?.close();
    if (tempDir) await rm(tempDir, { recursive: true, force: true });
  });

  it("registers all 11 expected tools with annotations", async () => {
    const listed = await client.listTools();
    const names = listed.tools.map((t) => t.name).sort();
    expect(names).toEqual([
      "dental_calculate_timecode",
      "dental_compare_export_pair",
      "dental_get_project_card",
      "dental_get_reference_film",
      "dental_init_project_card",
      "dental_inspect_export_qc",
      "dental_list_reference_films",
      "dental_parse_transcript",
      "dental_search_reference_corpus",
      "dental_upsert_deliverable",
      "dental_verify_selects",
    ]);
    const initTool = listed.tools.find((t) => t.name === "dental_init_project_card");
    expect(initTool?.annotations?.destructiveHint).toBe(true);
  });

  it("executes corpus, timecode, and export QC tools end-to-end", async () => {
    const corpusRes = await client.callTool({
      name: "dental_list_reference_films",
      arguments: { has_dialogue: true, response_format: "json" },
    });
    const corpusJson = JSON.parse(
      (corpusRes.content as Array<{ type: string; text: string }>)[0].text
    );
    expect(corpusJson.total).toBe(3);

    const tcRes = await client.callTool({
      name: "dental_calculate_timecode",
      arguments: {
        operation: "span",
        frame_rate: "30000/1001",
        in_timecode: "00:00:10;00",
        out_timecode: "00:00:40;00",
        response_format: "json",
      },
    });
    const tcJson = JSON.parse(
      (tcRes.content as Array<{ type: string; text: string }>)[0].text
    );
    expect(tcJson.durationFrames).toBe(900);
    expect(tcJson.durationPremiereTicks).toBe("7628100480000");

    // Generate synthetic 1-second silent hero MP4 via ffmpeg if available
    const silentMp4 = path.join(tempDir, "hero_silent.mp4");
    await execFileAsync("ffmpeg", [
      "-y",
      "-f",
      "lavfi",
      "-i",
      "color=c=black:s=1920x1080:r=30:d=1",
      "-c:v",
      "libx264",
      "-pix_fmt",
      "yuv420p",
      "-an",
      silentMp4,
    ]);

    const qcRes = await client.callTool({
      name: "dental_inspect_export_qc",
      arguments: {
        file_path: silentMp4,
        expect_silent: true,
        expected_rational_rate: "30/1",
        response_format: "json",
      },
    });
    const qcJson = JSON.parse(
      (qcRes.content as Array<{ type: string; text: string }>)[0].text
    );
    expect(qcJson.passed).toBe(true);
    expect(qcJson.audioStreamCount).toBe(0);
    expect(qcJson.frameCount).toBe(30);
    expect(qcJson.rationalFrameRate).toBe("30/1");

    // Generate clean + captioned pair with identical 48kHz stereo audio and verify pair QC
    const cleanMp4 = path.join(tempDir, "interview_clean.mp4");
    const capMp4 = path.join(tempDir, "interview_captioned.mp4");
    await execFileAsync("ffmpeg", [
      "-y",
      "-f",
      "lavfi",
      "-i",
      "color=c=navy:s=1920x1080:r=30000/1001:d=2",
      "-f",
      "lavfi",
      "-i",
      "sine=frequency=440:sample_rate=48000:duration=2",
      "-af",
      "volume=-18dB",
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

    const pairRes = await client.callTool({
      name: "dental_compare_export_pair",
      arguments: {
        clean_file_path: cleanMp4,
        captioned_file_path: capMp4,
        response_format: "json",
      },
    });
    const pairJson = JSON.parse(
      (pairRes.content as Array<{ type: string; text: string }>)[0].text
    );
    expect(pairJson.passed).toBe(true);
    expect(pairJson.frameCountMatch).toBe(true);
    expect(pairJson.rationalRateMatch).toBe(true);
    expect(pairJson.decodedAudioIdentical).toBe(true);
  });
});
