/**
 * ──────────────────────────────────────────────────────
 * YXZYS | saeng-il ai [development]
 * © YXZYS @ saengil.ai — SPDX-License-Identifier: MIT
 * ──────────────────────────────────────────────────────
 */

import { z } from "zod";
import { CHARACTER_LIMIT } from "../constants.js";
import { ResponseFormat } from "../types.js";

export const ResponseFormatSchema = z
  .enum(ResponseFormat)
  .default(ResponseFormat.MARKDOWN)
  .describe("Output format: 'markdown' for human-readable or 'json' for machine-readable.");

export const PaginationFields = {
  limit: z
    .number()
    .int()
    .min(1)
    .max(200)
    .default(25)
    .describe("Maximum number of items to return (1–200, default 25)."),
  offset: z
    .number()
    .int()
    .min(0)
    .max(1_000_000)
    .default(0)
    .describe("Number of items to skip for pagination (default 0)."),
};

export function paginate<T>(items: T[], limit: number, offset: number): {
  total: number;
  count: number;
  offset: number;
  items: T[];
  has_more: boolean;
  next_offset?: number;
} {
  const total = items.length;
  const sliced = items.slice(offset, offset + limit);
  const hasMore = offset + sliced.length < total;
  return {
    total,
    count: sliced.length,
    offset,
    items: sliced,
    has_more: hasMore,
    ...(hasMore ? { next_offset: offset + sliced.length } : {}),
  };
}

/**
 * Cap structuredContent when serialized JSON exceeds CHARACTER_LIMIT so oversized
 * responses do not bypass text truncation and flood the MCP transport/context.
 */
function capStructuredContent<T extends Record<string, unknown>>(
  structured: T
): Record<string, unknown> {
  const serialized = JSON.stringify(structured);
  if (serialized.length <= CHARACTER_LIMIT) {
    return structured;
  }

  const originalCharLength = serialized.length;
  const truncationNote = `Structured output truncated at ${CHARACTER_LIMIT} characters (original ${originalCharLength}). Narrow filters or use 'limit'/'offset' pagination.`;
  const summary: Record<string, unknown> = {
    truncated: true,
    originalCharLength,
    truncationNote,
  };

  let budget = CHARACTER_LIMIT - JSON.stringify(summary).length - 512;

  for (const [key, value] of Object.entries(structured)) {
    if (key === "truncated" || key === "originalCharLength" || key === "truncationNote") {
      continue;
    }
    if (budget <= 0) break;

    if (
      value === null ||
      typeof value === "boolean" ||
      typeof value === "number"
    ) {
      summary[key] = value;
      budget -= JSON.stringify(value).length + key.length + 6;
    } else if (typeof value === "string") {
      const cappedStr = value.length > 500 ? `${value.slice(0, 500)}...[truncated]` : value;
      const cost = JSON.stringify(cappedStr).length + key.length + 6;
      if (cost <= budget) {
        summary[key] = cappedStr;
        budget -= cost;
      }
    } else if (Array.isArray(value)) {
      const kept: unknown[] = [];
      let arrayBudget = Math.min(budget, Math.floor(CHARACTER_LIMIT * 0.4));
      for (const entry of value) {
        const entryJson = JSON.stringify(entry);
        if (entryJson.length + 2 > arrayBudget) break;
        kept.push(entry);
        arrayBudget -= entryJson.length + 2;
      }
      const fieldVal =
        kept.length < value.length
          ? { totalItems: value.length, returnedItems: kept.length, truncated: true, sample: kept }
          : kept;
      const cost = JSON.stringify(fieldVal).length + key.length + 6;
      if (cost <= budget) {
        summary[key] = fieldVal;
        budget -= cost;
      } else {
        summary[`${key}Count`] = value.length;
      }
    } else if (typeof value === "object") {
      const objJson = JSON.stringify(value);
      if (objJson.length + key.length + 6 <= budget) {
        summary[key] = value;
        budget -= objJson.length + key.length + 6;
      } else {
        summary[`${key}Summary`] = {
          truncated: true,
          keys: Object.keys(value as Record<string, unknown>).slice(0, 30),
        };
      }
    }
  }

  if (JSON.stringify(summary).length > CHARACTER_LIMIT) {
    return {
      truncated: true,
      originalCharLength,
      truncationNote,
    };
  }

  return summary;
}

export function buildToolResult<T extends Record<string, unknown>>(
  structured: T,
  markdownText: string,
  format: ResponseFormat
): {
  content: Array<{ type: "text"; text: string }>;
  structuredContent: Record<string, unknown>;
} {
  const cappedStructured = capStructuredContent(structured);
  let text =
    format === ResponseFormat.JSON
      ? JSON.stringify(cappedStructured, null, 2)
      : markdownText;
  if (text.length > CHARACTER_LIMIT) {
    text =
      `${text.slice(0, CHARACTER_LIMIT - 160)}\n\n` +
      `...[Output truncated at ${CHARACTER_LIMIT} characters. Narrow filters or use 'limit'/'offset' pagination.]`;
  }
  return {
    content: [{ type: "text", text }],
    structuredContent: cappedStructured,
  };
}

/**
 * Redact absolute home-directory host paths and cap error length before surfacing errors to callers.
 */
export function sanitizeErrorMessage(message: string): string {
  const sanitized = message
    .replace(/\/(?:Users|home)\/[^/\s"'`]+/g, "~")
    .replace(/[A-Za-z]:\\Users\\[^\\\s"'`]+/g, "~")
    .replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/g, "");
  if (sanitized.length > 1000) {
    return `${sanitized.slice(0, 1000)}...[error truncated]`;
  }
  return sanitized;
}

export function buildToolError(error: unknown, hint?: string): {
  isError: true;
  content: Array<{ type: "text"; text: string }>;
} {
  const rawMessage = error instanceof Error ? error.message : String(error);
  const message = sanitizeErrorMessage(rawMessage);
  const full = hint ? `Error: ${message}\nNext step: ${hint}` : `Error: ${message}`;
  return {
    isError: true,
    content: [{ type: "text", text: full }],
  };
}
