// Live Sam: pure helpers for the GPT-Live call. The WebRTC plumbing is in hooks/use-live-call.ts.
import type { Turn } from "./api";

export interface LiveLine {
  role: Turn["role"];
  text: string;
}
/** A stretch of speech. Times are milliseconds on the call's own clock. */
export interface Segment extends LiveLine {
  start: number;
  end: number;
}
export interface TranscriptDelta {
  type: string;
  delta: string;
  start_ms: number;
  end_ms: number;
}

/** A longer silence than this starts a new line for the same speaker. */
const GAP_MS = 1500;
/** How many new words are worth another look from the checker while the user keeps talking. */
export const CHECK_WORDS = 12;

/**
 * Adds a transcript fragment. Both people can talk at once, so a fragment joins its speaker's
 * latest segment even when the other one said "mm-hmm" in between.
 */
export function addDelta(segments: Segment[], event: TranscriptDelta): Segment[] {
  const role = event.type === "session.input_transcript.delta" ? "teacher" : "student";
  const at = segments.map((s) => s.role).lastIndexOf(role);
  const last = segments[at];
  if (last && event.start_ms - last.end <= GAP_MS) {
    const next = [...segments];
    next[at] = { ...last, text: last.text + event.delta, end: Math.max(last.end, event.end_ms) };
    return next;
  }
  if (!event.delta.trim()) return segments;
  return [
    ...segments,
    { role, text: event.delta.trimStart(), start: event.start_ms, end: event.end_ms },
  ];
}

export function toLines(segments: Segment[]): LiveLine[] {
  return segments
    .map(({ role, text }) => ({ role, text: text.trim().slice(0, 8000) }))
    .filter((line) => line.text)
    .slice(-400);
}

export function taughtWords(lines: LiveLine[]): number {
  return lines
    .filter((line) => line.role === "teacher")
    .reduce((n, line) => n + line.text.split(/\s+/).filter(Boolean).length, 0);
}

export function clock(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}
