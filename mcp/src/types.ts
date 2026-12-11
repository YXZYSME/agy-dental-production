/**
 * ──────────────────────────────────────────────────────
 * YXZYS | saeng-il ai [development]
 * © YXZYS @ saengil.ai — SPDX-License-Identifier: MIT
 * ──────────────────────────────────────────────────────
 */

export enum ResponseFormat {
  MARKDOWN = "markdown",
  JSON = "json",
}

export interface RationalRate {
  num: number;
  den: number;
  label: string;
}

export type TranscriptFormat =
  | "srt"
  | "vtt"
  | "bracketed_txt"
  | "labeled_txt"
  | "unknown";

export interface TranscriptCue {
  index: number;
  startRaw: string;
  endRaw: string | null;
  startSeconds: number;
  endSeconds: number | null;
  durationSeconds: number | null;
  speaker: string | null;
  text: string;
  isVisualOnly: boolean;
}

export interface ParsedTranscript {
  sourceName: string;
  format: TranscriptFormat;
  clockBasis: string;
  cues: TranscriptCue[];
  speakers: string[];
  spokenCueCount: number;
  visualCueCount: number;
  totalDurationSeconds: number | null;
}

export interface SelectVerificationResult {
  order: number;
  section: string;
  speaker: string;
  inRaw: string;
  outRaw: string;
  durationSeconds: number | null;
  verifiedVerbatim: boolean;
  speakerMatched: boolean;
  matchedCueIndices: number[];
  extractedText: string;
  issues: string[];
}

export interface ReferenceFilmSummary {
  id: string;
  title: string;
  filename: string;
  hasDialogue: boolean;
  cueCount: number;
  spokenCueCount: number;
  visualCueCount: number;
  speakers: string[];
  lastTimestamp: string | null;
  estimatedDurationSeconds: number | null;
  patternSummary: string;
}

export type DeliverableState =
  | "intake"
  | "editorial"
  | "finishing"
  | "verified_delivery"
  | "closed_pending_revisions"
  | "client_approved"
  | "published";

export type DeliverableVariant =
  | "clean"
  | "open_captions"
  | "selectable_captions"
  | "sidecar_captions"
  | "silent";

export interface DeliverableRow {
  id: string;
  filmTitle: string;
  viewerQuestion: string;
  cast: string[];
  requiredBeats: string[];
  targetRuntimeSeconds?: number;
  baselineSequenceId?: string;
  baselineRevision?: string;
  variant: DeliverableVariant;
  destination?: string;
  renderedFile?: string;
  actualDurationSeconds?: number;
  frameCount?: number;
  rationalRate?: string;
  evidence?: string;
  exceptions: string[];
  state: DeliverableState;
  updatedAt: string;
}

export interface ProjectCard {
  schemaVersion: "1.0";
  practiceName: string;
  projectId: string;
  state: DeliverableState;
  producer?: string;
  timelineEditor?: string;
  qcReviewer?: string;
  projectRoot: string;
  premiereFile?: string;
  deliveryFolder?: string;
  audience?: string;
  placement?: string;
  oneSentencePromise?: string;
  cta?: string;
  allowedSpeakers: string[];
  allowedOnScreen: string[];
  restrictions: string[];
  brandSources: string[];
  technicalBrief: {
    raster: string;
    rationalRate: string;
    colorSpace: string;
    audioTargetLufs: number;
    maxTruePeakDbtp: number;
    captionModes: string[];
  };
  openDecisions: string[];
  deliverables: DeliverableRow[];
  createdAt: string;
  updatedAt: string;
}
