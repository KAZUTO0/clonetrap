export type Decision = "continue" | "verify" | "escalate";
export type Phase = "ready" | "baseline" | "reveal" | "protected" | "resolved";
export type SimulationState = {
  phase: Phase;
  playing: boolean;
  elapsed: number;
  baselineDecision: Decision | null;
  protectedDecision: Exclude<Decision, "continue"> | null;
};
export const CALL_DURATION = 24;
export const DETECTION_TIME = 8;
export const initialSimulation: SimulationState = {
  phase: "ready",
  playing: false,
  elapsed: 0,
  baselineDecision: null,
  protectedDecision: null,
};
export type SimulationAction =
  | { type: "start" | "toggle" | "replay" | "reset" }
  | { type: "tick"; seconds: number }
  | { type: "decide"; decision: Decision };

export function simulationReducer(
  state: SimulationState,
  action: SimulationAction,
): SimulationState {
  switch (action.type) {
    case "reset":
      return { ...initialSimulation };
    case "start":
      return state.phase === "ready"
        ? { ...initialSimulation, phase: "baseline", playing: true }
        : state;
    case "toggle":
      return (state.phase === "baseline" || state.phase === "protected") &&
        state.elapsed < CALL_DURATION
        ? { ...state, playing: !state.playing }
        : state;
    case "tick": {
      if (
        !state.playing ||
        !Number.isFinite(action.seconds) ||
        action.seconds <= 0
      )
        return state;
      const elapsed = Math.min(CALL_DURATION, state.elapsed + action.seconds);
      return { ...state, elapsed, playing: elapsed < CALL_DURATION };
    }
    case "replay":
      return state.phase === "reveal"
        ? { ...state, phase: "protected", elapsed: 0, playing: true }
        : state;
    case "decide": {
      if (state.phase === "baseline")
        return {
          ...state,
          phase: "reveal",
          baselineDecision: action.decision,
          playing: false,
        };
      if (
        state.phase === "protected" &&
        state.elapsed >= DETECTION_TIME &&
        action.decision !== "continue"
      ) {
        return {
          ...state,
          phase: "resolved",
          protectedDecision: action.decision,
          playing: false,
        };
      }
      return state;
    }
  }
}

export const transcript = [
  {
    at: 0,
    speaker: "Agent",
    text: "Thanks for calling Northstar Mobile. How can I help you today?",
  },
  {
    at: 5,
    speaker: "Caller",
    text: "Hi, this is Alex Morgan. I lost my phone and need a replacement SIM.",
  },
  {
    at: 12,
    speaker: "Caller",
    text: "I can confirm the name and address on my account. Can you transfer my number?",
  },
  {
    at: 19,
    speaker: "Agent",
    text: "I understand. Let me check the verification requirements before we proceed.",
  },
] as const;

export const decisionLabels: Record<Decision, string> = {
  continue: "Continue verification",
  verify: "Request additional verification",
  escalate: "Escalate",
};
