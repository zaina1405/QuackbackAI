import { describe, expect, it } from "vitest";
import { addDelta, clock, taughtWords, toLines, type Segment } from "@/lib/live-call";

const user = (delta: string, start_ms: number, end_ms: number) => ({
  type: "session.input_transcript.delta",
  delta,
  start_ms,
  end_ms,
});
const sam = (delta: string, start_ms: number, end_ms: number) => ({
  ...user(delta, start_ms, end_ms),
  type: "session.output_transcript.delta",
});
const build = (...events: ReturnType<typeof user>[]) => events.reduce<Segment[]>(addDelta, []);

describe("live transcript", () => {
  it("keeps one explanation together when Sam says mm-hmm over it", () => {
    const s = build(user("Plants use", 0, 500), sam("Mm-hmm.", 450, 700), user(" light", 600, 900));
    expect(toLines(s)).toEqual([
      { role: "teacher", text: "Plants use light" },
      { role: "student", text: "Mm-hmm." },
    ]);
  });
  it("starts a new line after a long silence and ignores blank fragments", () => {
    const s = build(user("One.", 0, 400), user(" Two.", 4000, 4400), sam("  ", 9000, 9100));
    expect(toLines(s).map((l) => l.text)).toEqual(["One.", "Two."]);
  });
  it("counts only the user's words", () => {
    expect(taughtWords(toLines(build(user("a b c", 0, 1), sam("d e", 2, 3))))).toBe(3);
  });
  it("formats the time left", () => {
    expect([clock(600), clock(9.4), clock(-3)]).toEqual(["10:00", "0:09", "0:00"]);
  });
});
