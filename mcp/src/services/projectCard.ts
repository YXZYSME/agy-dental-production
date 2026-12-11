/**
 * ──────────────────────────────────────────────────────
 * YXZYS | saeng-il ai [development]
 * © YXZYS @ saengil.ai — SPDX-License-Identifier: MIT
 * ──────────────────────────────────────────────────────
 */

import { randomBytes } from "node:crypto";
import { lstat, mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { z } from "zod";
import { MAX_PROJECT_CARD_BYTES } from "../constants.js";
import type { DeliverableRow, ProjectCard } from "../types.js";

const CARD_JSON_NAME = "dental-project-card.json";
const CARD_MD_NAME = "dental-project-card.md";

const DeliverableStateSchema = z.enum([
  "intake",
  "editorial",
  "finishing",
  "verified_delivery",
  "closed_pending_revisions",
  "client_approved",
  "published",
]);

const DeliverableVariantSchema = z.enum([
  "clean",
  "open_captions",
  "selectable_captions",
  "sidecar_captions",
  "silent",
]);

const DeliverableRowSchema = z.object({
  id: z.string().min(1).max(256),
  filmTitle: z.string().min(1).max(500),
  viewerQuestion: z.string().min(1).max(2000),
  cast: z.array(z.string().max(256)).max(100),
  requiredBeats: z.array(z.string().max(500)).max(100),
  targetRuntimeSeconds: z.number().positive().optional(),
  baselineSequenceId: z.string().max(256).optional(),
  baselineRevision: z.string().max(128).optional(),
  variant: DeliverableVariantSchema,
  destination: z.string().max(500).optional(),
  renderedFile: z.string().max(4096).optional(),
  actualDurationSeconds: z.number().nonnegative().optional(),
  frameCount: z.number().int().nonnegative().optional(),
  rationalRate: z.string().max(32).optional(),
  evidence: z.string().max(4000).optional(),
  exceptions: z.array(z.string().max(500)).max(100),
  state: DeliverableStateSchema,
  updatedAt: z.string().max(64),
});

export const ProjectCardSchema = z.object({
  schemaVersion: z.literal("1.0"),
  practiceName: z.string().min(1).max(256),
  projectId: z.string().min(1).max(256),
  state: DeliverableStateSchema,
  producer: z.string().max(256).optional(),
  timelineEditor: z.string().max(256).optional(),
  qcReviewer: z.string().max(256).optional(),
  projectRoot: z.string().min(1).max(4096),
  premiereFile: z.string().max(4096).optional(),
  deliveryFolder: z.string().max(4096).optional(),
  audience: z.string().max(1000).optional(),
  placement: z.string().max(1000).optional(),
  oneSentencePromise: z.string().max(2000).optional(),
  cta: z.string().max(1000).optional(),
  allowedSpeakers: z.array(z.string().max(256)).max(200),
  allowedOnScreen: z.array(z.string().max(256)).max(200),
  restrictions: z.array(z.string().max(1000)).max(200),
  brandSources: z.array(z.string().max(1000)).max(200),
  technicalBrief: z.object({
    raster: z.string().max(64),
    rationalRate: z.string().max(32),
    colorSpace: z.string().max(128),
    audioTargetLufs: z.number(),
    maxTruePeakDbtp: z.number(),
    captionModes: z.array(z.string().max(64)).max(50),
  }),
  openDecisions: z.array(z.string().max(1000)).max(200),
  deliverables: z.array(DeliverableRowSchema).max(500),
  createdAt: z.string().max(64),
  updatedAt: z.string().max(64),
});

export function cardPaths(workspaceDir: string): { jsonPath: string; markdownPath: string } {
  const root = path.resolve(workspaceDir);
  return {
    jsonPath: path.join(root, CARD_JSON_NAME),
    markdownPath: path.join(root, CARD_MD_NAME),
  };
}

type PathInspection =
  | { exists: false }
  | { exists: true; isSymlink: boolean; isFile: boolean; size: number };

async function inspectTargetPath(targetPath: string): Promise<PathInspection> {
  try {
    const info = await lstat(targetPath);
    return {
      exists: true,
      isSymlink: info.isSymbolicLink(),
      isFile: info.isFile(),
      size: info.size,
    };
  } catch (err) {
    const code =
      err && typeof err === "object" && "code" in err ? (err as { code?: unknown }).code : undefined;
    if (code === "ENOENT" || code === "ENOTDIR") {
      return { exists: false };
    }
    throw new Error(`Unable to inspect "${path.basename(targetPath)}".`);
  }
}

async function assertSafeWriteTarget(targetPath: string, allowExisting: boolean): Promise<void> {
  const inspection = await inspectTargetPath(targetPath);
  if (!inspection.exists) return;

  const label = path.basename(targetPath);
  if (inspection.isSymlink) {
    throw new Error(
      `Refusing to write to "${label}": target is a symbolic link.`
    );
  }
  if (!inspection.isFile) {
    throw new Error(
      `Refusing to write to "${label}": target exists and is not a regular file.`
    );
  }
  if (!allowExisting) {
    throw new Error(
      `Project card file "${label}" already exists. Pass overwrite=true to replace it, or use dental_get_project_card / dental_upsert_deliverable to update it.`
    );
  }
}

async function atomicWriteFile(targetPath: string, content: string): Promise<void> {
  await assertSafeWriteTarget(targetPath, true);
  const dir = path.dirname(targetPath);
  const tmpName = `.${path.basename(targetPath)}.${process.pid}.${randomBytes(8).toString("hex")}.tmp`;
  const tmpPath = path.join(dir, tmpName);

  try {
    await writeFile(tmpPath, content, { encoding: "utf-8", flag: "wx", mode: 0o600 });
    // Re-check right before rename so a symlink cannot be swapped in without detection
    await assertSafeWriteTarget(targetPath, true);
    await rename(tmpPath, targetPath);
  } catch (err) {
    await rm(tmpPath, { force: true }).catch(() => {});
    throw err;
  }
}

export async function initProjectCard(
  workspaceDir: string,
  card: Omit<ProjectCard, "schemaVersion" | "createdAt" | "updatedAt" | "deliverables"> & {
    deliverables?: DeliverableRow[];
  },
  overwrite = false
): Promise<{ card: ProjectCard; jsonPath: string; markdownPath: string }> {
  const { jsonPath, markdownPath } = cardPaths(workspaceDir);

  // Check BOTH jsonPath and markdownPath before making any filesystem changes
  await assertSafeWriteTarget(jsonPath, overwrite);
  await assertSafeWriteTarget(markdownPath, overwrite);

  await mkdir(path.resolve(workspaceDir), { recursive: true });
  const now = new Date().toISOString();
  const fullCard: ProjectCard = ProjectCardSchema.parse({
    schemaVersion: "1.0",
    ...card,
    projectRoot: path.resolve(card.projectRoot || workspaceDir),
    deliverables: card.deliverables ?? [],
    createdAt: now,
    updatedAt: now,
  });

  await persistCard(workspaceDir, fullCard);
  return { card: fullCard, jsonPath, markdownPath };
}

export async function readProjectCard(
  workspaceDir: string
): Promise<{ card: ProjectCard; jsonPath: string; markdownPath: string }> {
  const { jsonPath, markdownPath } = cardPaths(workspaceDir);
  const inspection = await inspectTargetPath(jsonPath);
  if (!inspection.exists) {
    throw new Error(
      `No dental project card (${CARD_JSON_NAME}) found in workspace. Run dental_init_project_card first.`
    );
  }
  if (inspection.isSymlink) {
    throw new Error(`Refusing to read "${CARD_JSON_NAME}": target is a symbolic link.`);
  }
  if (!inspection.isFile) {
    throw new Error(`Refusing to read "${CARD_JSON_NAME}": target is not a regular file.`);
  }
  if (inspection.size > MAX_PROJECT_CARD_BYTES) {
    throw new Error(
      `Project card "${CARD_JSON_NAME}" exceeds the maximum allowed size of ${Math.round(MAX_PROJECT_CARD_BYTES / (1024 * 1024))} MiB.`
    );
  }

  const raw = await readFile(jsonPath, "utf-8");
  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(raw);
  } catch {
    throw new Error(`Project card "${CARD_JSON_NAME}" contains invalid JSON.`);
  }

  const validated = ProjectCardSchema.safeParse(parsedJson);
  if (!validated.success) {
    const issueSummary = validated.error.issues
      .slice(0, 5)
      .map((i) => `${i.path.join(".") || "root"}: ${i.message}`)
      .join("; ");
    throw new Error(`Project card "${CARD_JSON_NAME}" failed schema validation: ${issueSummary}`);
  }

  return { card: validated.data, jsonPath, markdownPath };
}

export async function upsertDeliverable(
  workspaceDir: string,
  row: Omit<DeliverableRow, "updatedAt">
): Promise<{
  card: ProjectCard;
  deliverable: DeliverableRow;
  created: boolean;
  jsonPath: string;
  markdownPath: string;
}> {
  const { card, jsonPath, markdownPath } = await readProjectCard(workspaceDir);
  const now = new Date().toISOString();
  const nextRow: DeliverableRow = DeliverableRowSchema.parse({ ...row, updatedAt: now });

  const existingIdx = card.deliverables.findIndex((d) => d.id === row.id);
  const created = existingIdx === -1;
  if (created) {
    card.deliverables.push(nextRow);
  } else {
    card.deliverables[existingIdx] = nextRow;
  }

  card.updatedAt = now;
  const validatedCard = ProjectCardSchema.parse(card);
  await persistCard(workspaceDir, validatedCard);
  return { card: validatedCard, deliverable: nextRow, created, jsonPath, markdownPath };
}

async function persistCard(workspaceDir: string, card: ProjectCard): Promise<void> {
  const { jsonPath, markdownPath } = cardPaths(workspaceDir);
  await atomicWriteFile(jsonPath, `${JSON.stringify(card, null, 2)}\n`);
  await atomicWriteFile(markdownPath, renderProjectCardMarkdown(card));
}

export function renderProjectCardMarkdown(card: ProjectCard): string {
  const joinEscaped = (items: string[], sep: string, fallback: string): string =>
    items.length > 0 ? items.map((item) => escapeMd(item)).join(sep) : fallback;

  const lines: string[] = [
    `# Dental Production Project Card — ${escapeMd(card.practiceName)}`,
    "",
    `- **Project ID:** ${escapeMd(card.projectId)}`,
    `- **State:** ${escapeMd(card.state)}`,
    `- **Producer / Editor / QC:** ${escapeMd(card.producer ?? "TBD")} / ${escapeMd(card.timelineEditor ?? "TBD")} / ${escapeMd(card.qcReviewer ?? "TBD")}`,
    `- **Project Root:** \`${escapeMdCode(card.projectRoot)}\``,
    `- **Premiere File:** ${card.premiereFile ? `\`${escapeMdCode(card.premiereFile)}\`` : "TBD"}`,
    `- **Delivery Folder:** ${card.deliveryFolder ? `\`${escapeMdCode(card.deliveryFolder)}\`` : "TBD"}`,
    `- **Audience / Placement:** ${escapeMd(card.audience ?? "TBD")} | ${escapeMd(card.placement ?? "TBD")}`,
    `- **Promise / CTA:** ${escapeMd(card.oneSentencePromise ?? "TBD")} | ${escapeMd(card.cta ?? "TBD")}`,
    `- **Allowed Speakers:** ${joinEscaped(card.allowedSpeakers, ", ", "None recorded")}`,
    `- **Allowed On-Screen:** ${joinEscaped(card.allowedOnScreen, ", ", "None recorded")}`,
    `- **Restrictions:** ${joinEscaped(card.restrictions, "; ", "None")}`,
    `- **Brand Sources:** ${joinEscaped(card.brandSources, "; ", "TBD")}`,
    `- **Technical Brief:** ${escapeMd(card.technicalBrief.raster)} @ ${escapeMd(card.technicalBrief.rationalRate)} (${escapeMd(card.technicalBrief.colorSpace)}) · Audio ${card.technicalBrief.audioTargetLufs} LUFS-I / ≤ ${card.technicalBrief.maxTruePeakDbtp} dBTP · Captions: ${joinEscaped(card.technicalBrief.captionModes, ", ", "TBD")}`,
    `- **Open Decisions:** ${joinEscaped(card.openDecisions, "; ", "None")}`,
    `- **Updated:** ${escapeMd(card.updatedAt)}`,
    "",
    "## Deliverable Register",
    "",
    "| ID | Film / Viewer Question | Cast & Runtime | Baseline Seq + Rev | Variant | Rendered File & Rate | State & Exceptions |",
    "|---|---|---|---|---|---|---|",
  ];

  if (card.deliverables.length === 0) {
    lines.push("| — | (No deliverables registered yet) | — | — | — | — | — |");
  } else {
    for (const d of card.deliverables) {
      const filmCol = `**${escapeMd(d.filmTitle)}**<br>${escapeMd(d.viewerQuestion)}`;
      const castCol = `${joinEscaped(d.cast, ", ", "TBD")}${d.targetRuntimeSeconds ? ` (${d.targetRuntimeSeconds}s)` : ""}`;
      const seqCol = `${escapeMd(d.baselineSequenceId ?? "TBD")} ${escapeMd(d.baselineRevision ?? "")}`.trim();
      const fileCol = d.renderedFile
        ? `\`${escapeMdCode(d.renderedFile)}\` (${d.actualDurationSeconds ?? "?"}s / ${d.frameCount ?? "?"}f @ ${escapeMd(d.rationalRate ?? "?")})`
        : "Pending";
      const stateCol = `\`${escapeMdCode(d.state)}\`${d.exceptions.length ? ` — ${joinEscaped(d.exceptions, "; ", "")}` : ""}`;
      lines.push(
        `| \`${escapeMdCode(d.id)}\` | ${filmCol} | ${castCol} | ${seqCol} | ${escapeMd(d.variant)} | ${fileCol} | ${stateCol} |`
      );
    }
  }

  lines.push("");
  return lines.join("\n");
}

function stripControlChars(s: string): string {
  return s
    .replace(/\r\n|\r|\n/g, " ")
    .replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/g, "");
}

/** Escape Markdown and HTML metacharacters across rendered text fields. */
export function escapeMd(s: string): string {
  return stripControlChars(s)
    .replace(/\\/g, "\\\\")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/`/g, "\\`")
    .replace(/\|/g, "\\|")
    .replace(/\[/g, "\\[")
    .replace(/\]/g, "\\]")
    .replace(/\*/g, "\\*")
    .replace(/_/g, "\\_")
    .replace(/~/g, "\\~")
    .replace(/#/g, "\\#");
}

/** Sanitize strings rendered inside inline Markdown code spans (`...`). */
function escapeMdCode(s: string): string {
  return stripControlChars(s)
    .replace(/`/g, "'")
    .replace(/\|/g, "\\|")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}
