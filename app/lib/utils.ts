import {type ClassValue, clsx} from "clsx";
import {twMerge} from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

export function formatSize(bytes: number): string {
  if (bytes === 0) return '0 Bytes';

  const k = 1024;
  const sizes = ['Bytes', 'KB', 'MB', 'GB', 'TB'];

  // Determine the appropriate unit by calculating the log
  const i = Math.floor(Math.log(bytes) / Math.log(k));

  // Format with 2 decimal places and round
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
}

export const generateUUID = () => crypto.randomUUID();

/**
 * Robust error formatting utility that handles:
 * 1. Standard Error objects
 * 2. Puter.js API error objects ({ error: { message: "..." } } or { error: "..." })
 * 3. Plain objects with message / detail / description
 * 4. Nested error objects
 * 5. String errors
 * 6. Unknown / unhandled error formats (never returns [object Object])
 */
export function formatError(err: unknown): string {
  if (!err) return "Unknown error occurred";

  // 1. Strings
  if (typeof err === "string") return err;

  // 2. Standard Error objects
  if (err instanceof Error) {
    return err.message || err.name || "Unknown error";
  }

  // 3. Objects & Puter.js error structures
  if (typeof err === "object") {
    const errorObj = err as Record<string, any>;

    // Puter.js: { error: { message: "...", ... } }
    if (errorObj.error) {
      if (typeof errorObj.error === "string") return errorObj.error;
      if (typeof errorObj.error === "object") {
        if (typeof errorObj.error.message === "string") return errorObj.error.message;
        if (typeof errorObj.error.error === "string") return errorObj.error.error;
        try {
          return JSON.stringify(errorObj.error);
        } catch {}
      }
    }

    // Standard properties
    if (typeof errorObj.message === "string") return errorObj.message;
    if (typeof errorObj.msg === "string") return errorObj.msg;
    if (typeof errorObj.detail === "string") return errorObj.detail;
    if (typeof errorObj.description === "string") return errorObj.description;
    if (typeof errorObj.statusText === "string") return errorObj.statusText;

    // Fallback serialization
    try {
      const json = JSON.stringify(err);
      if (json && json !== "{}") return json;
    } catch {}
  }

  return String(err);
}

/**
 * Safely extracts and parses JSON from AI responses that may contain
 * markdown code blocks (```json ... ```) or conversational preamble/postscript.
 */
export function extractJSON(text: string): any {
  if (!text || typeof text !== "string") {
    throw new Error("Empty response received from AI model.");
  }

  const trimmed = text.trim();

  // 1. Direct JSON parse
  try {
    return JSON.parse(trimmed);
  } catch {}

  // 2. Markdown code fences ```json ... ``` or ``` ... ```
  const codeBlockMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)\s*```/i);
  if (codeBlockMatch && codeBlockMatch[1]) {
    try {
      return JSON.parse(codeBlockMatch[1].trim());
    } catch {}
  }

  // 3. Outermost JSON object search ({ ... })
  const firstBrace = trimmed.indexOf("{");
  const lastBrace = trimmed.lastIndexOf("}");
  if (firstBrace !== -1 && lastBrace !== -1 && lastBrace > firstBrace) {
    const candidate = trimmed.slice(firstBrace, lastBrace + 1);
    try {
      return JSON.parse(candidate);
    } catch {}
  }

  throw new Error(`Unable to parse AI response into structured feedback JSON: ${trimmed.slice(0, 120)}...`);
}

/**
 * Validates and sanitizes AI feedback to guarantee that all required
 * UI sections (overallScore, ATS, toneAndStyle, content, structure, skills)
 * are populated with valid values and non-null arrays.
 */
export function sanitizeFeedback(raw: any): Feedback {
  const sanitizeCategory = (cat: any) => ({
    score: typeof cat?.score === "number" ? Math.max(0, Math.min(100, Math.round(cat.score))) : 75,
    tips: Array.isArray(cat?.tips)
      ? cat.tips.map((t: any) => ({
          type: (t?.type === "good" ? "good" : "improve") as "good" | "improve",
          tip: typeof t?.tip === "string" ? t.tip : String(t || ""),
          explanation: typeof t?.explanation === "string" ? t.explanation : "",
        }))
      : [],
  });

  const sanitizeATS = (cat: any) => ({
    score: typeof cat?.score === "number" ? Math.max(0, Math.min(100, Math.round(cat.score))) : 75,
    tips: Array.isArray(cat?.tips)
      ? cat.tips.map((t: any) => ({
          type: (t?.type === "good" ? "good" : "improve") as "good" | "improve",
          tip: typeof t?.tip === "string" ? t.tip : String(t || ""),
        }))
      : [],
  });

  return {
    overallScore: typeof raw?.overallScore === "number" ? Math.max(0, Math.min(100, Math.round(raw.overallScore))) : 75,
    ATS: sanitizeATS(raw?.ATS),
    toneAndStyle: sanitizeCategory(raw?.toneAndStyle),
    content: sanitizeCategory(raw?.content),
    structure: sanitizeCategory(raw?.structure),
    skills: sanitizeCategory(raw?.skills),
  };
}
