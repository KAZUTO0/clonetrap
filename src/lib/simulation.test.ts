import { describe, expect, it } from "vitest";
import {
  initialSimulation,
  simulationReducer as reduce,
  DETECTION_TIME,
  CALL_DURATION,
} from "./simulation";

describe("call simulation", () => {
  it("completes both passes and records the agent decisions", () => {
    let s = reduce(initialSimulation, { type: "start" });
    s = reduce(s, { type: "decide", decision: "continue" });
    expect(s.phase).toBe("reveal");
    s = reduce(s, { type: "replay" });
    s = reduce(s, { type: "tick", seconds: DETECTION_TIME });
    s = reduce(s, { type: "decide", decision: "verify" });
    expect(s).toMatchObject({
      phase: "resolved",
      playing: false,
      baselineDecision: "continue",
      protectedDecision: "verify",
    });
  });
  it("pauses playback time and prevents early protected resolution", () => {
    let s = reduce(initialSimulation, { type: "start" });
    s = reduce(s, { type: "toggle" });
    expect(reduce(s, { type: "tick", seconds: 10 })).toEqual(s);
    s = reduce(s, { type: "decide", decision: "escalate" });
    s = reduce(s, { type: "replay" });
    expect(reduce(s, { type: "decide", decision: "verify" })).toEqual(s);
  });
  it("rejects continuing a flagged call, caps duration, and resets all state", () => {
    let s = reduce(initialSimulation, { type: "start" });
    s = reduce(s, { type: "decide", decision: "verify" });
    s = reduce(s, { type: "replay" });
    s = reduce(s, { type: "tick", seconds: 100 });
    expect(s.elapsed).toBe(CALL_DURATION);
    expect(s.playing).toBe(false);
    expect(reduce(s, { type: "decide", decision: "continue" })).toEqual(s);
    expect(reduce(s, { type: "reset" })).toEqual(initialSimulation);
  });
  it("ignores repeated start/replay and invalid clock ticks", () => {
    const s = reduce(initialSimulation, { type: "start" });
    expect(reduce(s, { type: "start" })).toEqual(s);
    expect(reduce(s, { type: "replay" })).toEqual(s);
    expect(reduce(s, { type: "tick", seconds: NaN })).toEqual(s);
    expect(reduce(s, { type: "tick", seconds: -1 })).toEqual(s);
  });
});
