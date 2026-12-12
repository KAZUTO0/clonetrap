import { describe, expect, it } from "vitest";
import { assessmentFeedback, canResolve, caseOutcome, caseReducer, openCase, type CaseAction, type CaseState } from "./caseFlow";
import { scenarios } from "./scenarios";

const run = (state: CaseState, ...actions: CaseAction[]) => actions.reduce(caseReducer, state);
const toAssisted = (id: "a" | "b" | "c") =>
  run(
    openCase(id, 0),
    { type: "played", now: 1000 },
    { type: "assess", label: "human", now: 2000 },
    { type: "decide", decision: "continue", now: 3000 },
    { type: "enableNeuroCall", now: 4000 },
  );

describe("case flow", () => {
  it("requires listening before assessment, and assessment before a decision", () => {
    let s = openCase("a", 0);
    s = caseReducer(s, { type: "assess", label: "synthetic", now: 1 });
    expect(s.stage).toBe("assess");
    s = caseReducer(s, { type: "decide", decision: "verify", now: 1 });
    expect(s.decision).toBeNull();
    s = run(s, { type: "played", now: 2 }, { type: "assess", label: "synthetic", now: 3 }, { type: "decide", decision: "verify", now: 4 });
    expect(s.stage).toBe("reveal");
    expect(s.timeline.map((e) => e.at)).toEqual([0, 2, 3, 4]);
  });

  it("blocks case actions until the simulated signal has appeared", () => {
    let s = toAssisted("a");
    s = caseReducer(s, { type: "case", kind: "verify", now: 5000 });
    expect(s.verified).toBe(false);
    s = run(s, { type: "signal", now: 6000 }, { type: "case", kind: "verify", now: 7000 });
    expect(s.verified).toBe(true);
  });

  it("never resolves a genuine-voice case without verification or referral", () => {
    let s = run(toAssisted("b"), { type: "signal", now: 5000 }, { type: "case", kind: "hold", now: 6000 });
    expect(canResolve(s)).toBe(false);
    s = caseReducer(s, { type: "case", kind: "resolve", now: 7000 });
    expect(s.resolved).toBe(false);
    expect(caseOutcome(s).title).toBe("On hold");
    s = run(s, { type: "case", kind: "verify", now: 8000 }, { type: "case", kind: "resolve", now: 9000 });
    expect(s.resolved).toBe(true);
    expect(caseOutcome(s).body).toBe(scenarios.b.resolution.verified);
  });

  it("produces scenario-specific outcomes", () => {
    const refer = (id: "a" | "b") => caseOutcome(run(toAssisted(id), { type: "signal", now: 1 }, { type: "case", kind: "refer", now: 2 }));
    expect(refer("a").tone).toBe("good");
    expect(refer("b").tone).toBe("warn");
    expect(refer("a").body).not.toBe(refer("b").body);
  });

  it("logs each case action once and freezes after resolution", () => {
    let s = run(toAssisted("c"), { type: "signal", now: 1 }, { type: "case", kind: "refer", now: 2 }, { type: "case", kind: "refer", now: 3 });
    const n = s.timeline.length;
    s = run(s, { type: "case", kind: "resolve", now: 4 }, { type: "case", kind: "hold", now: 5 });
    expect(s.timeline.length).toBe(n + 1);
    expect(s.held).toBe(false);
  });

  it("gives feedback relative to the known label", () => {
    expect(assessmentFeedback("human", "synthetic")).toMatch(/passed as human/);
    expect(assessmentFeedback("synthetic", "synthetic")).toMatch(/matched/);
    expect(assessmentFeedback("inconclusive", "inconclusive")).toMatch(/can't be judged/);
  });
});
