import {
  decisionLabels,
  scenarios,
  voiceLabels,
  type Decision,
  type ScenarioId,
  type VoiceLabel,
} from "./scenarios";

export type Stage = "assess" | "decide" | "reveal" | "assisted";
export type CaseActionKind = "verify" | "refer" | "hold" | "resolve";
export type TimelineTone = "neutral" | "alert" | "good" | "warn";

export interface TimelineEvent {
  id: number;
  at: number; // ms since the case opened
  tone: TimelineTone;
  text: string;
}

export interface CaseState {
  scenarioId: ScenarioId;
  stage: Stage;
  openedAt: number;
  played: boolean;
  assessment: VoiceLabel | null;
  decision: Decision | null;
  signalShown: boolean;
  verified: boolean;
  referred: boolean;
  held: boolean;
  resolved: boolean;
  timeline: TimelineEvent[];
}

export type CaseAction =
  | { type: "select"; scenarioId: ScenarioId; now: number }
  | { type: "played"; now: number }
  | { type: "assess"; label: VoiceLabel; now: number }
  | { type: "decide"; decision: Decision; now: number }
  | { type: "enableNeuroCall"; now: number }
  | { type: "signal"; now: number }
  | { type: "case"; kind: CaseActionKind; now: number };

export function openCase(scenarioId: ScenarioId, now: number): CaseState {
  const s = scenarios[scenarioId];
  return {
    scenarioId,
    stage: "assess",
    openedAt: now,
    played: false,
    assessment: null,
    decision: null,
    signalShown: false,
    verified: false,
    referred: false,
    held: false,
    resolved: false,
    timeline: [
      {
        id: 0,
        at: 0,
        tone: "neutral",
        text: `Inbound call: ${s.client.name}. ${s.request.action}.`,
      },
    ],
  };
}

function log(state: CaseState, now: number, tone: TimelineTone, text: string): CaseState {
  return {
    ...state,
    timeline: [
      ...state.timeline,
      { id: state.timeline.length, at: Math.max(0, now - state.openedAt), tone, text },
    ],
  };
}

export function canResolve(state: CaseState): boolean {
  return state.stage === "assisted" && state.signalShown && !state.resolved && (state.verified || state.referred);
}

export function caseReducer(state: CaseState, action: CaseAction): CaseState {
  const s = scenarios[state.scenarioId];
  switch (action.type) {
    case "select":
      return openCase(action.scenarioId, action.now);
    case "played":
      return state.played ? state : log({ ...state, played: true }, action.now, "neutral", "Call audio played.");
    case "assess":
      if (state.stage !== "assess" || !state.played) return state;
      return log(
        { ...state, stage: "decide", assessment: action.label },
        action.now,
        "neutral",
        `RM voice assessment: ${voiceLabels[action.label]}.`,
      );
    case "decide":
      if (state.stage !== "decide") return state;
      return log(
        { ...state, stage: "reveal", decision: action.decision },
        action.now,
        action.decision === "continue" ? "warn" : "good",
        `RM action without NeuroCall: ${decisionLabels[action.decision]}.`,
      );
    case "enableNeuroCall":
      if (state.stage !== "reveal") return state;
      return log(
        { ...state, stage: "assisted", signalShown: false },
        action.now,
        "neutral",
        "NeuroCall assistance enabled (simulated). Call replayed.",
      );
    case "signal":
      if (state.stage !== "assisted" || state.signalShown) return state;
      return log(
        { ...state, signalShown: true },
        action.now,
        s.signal.label === "synthetic" ? "alert" : s.signal.label === "human" ? "good" : "warn",
        `NeuroCall (simulated): ${s.signal.headline}.`,
      );
    case "case": {
      if (state.stage !== "assisted" || !state.signalShown || state.resolved) return state;
      switch (action.kind) {
        case "verify":
          return state.verified
            ? state
            : log({ ...state, verified: true }, action.now, "good", "Independent verification completed via registered number.");
        case "refer":
          return state.referred
            ? state
            : log({ ...state, referred: true }, action.now, "warn", "Case referred to the fraud-risk team.");
        case "hold":
          return state.held
            ? state
            : log({ ...state, held: true }, action.now, "warn", "Request placed on hold. Sensitive processing paused.");
        case "resolve":
          if (!canResolve(state)) return state;
          return log({ ...state, resolved: true }, action.now, "good", `Demo incident resolved: ${caseOutcome(state).title}`);
      }
    }
  }
  return state;
}

export interface Outcome {
  tone: TimelineTone;
  title: string;
  body: string;
}

/** Case outcome for the assisted run, derived from the scenario and the RM's actions. */
export function caseOutcome(state: CaseState): Outcome {
  const s = scenarios[state.scenarioId];
  if (state.verified && state.referred) {
    return {
      tone: s.knownLabel === "human" ? "warn" : "good",
      title: s.knownLabel === "human" ? "Verified, with an extra referral" : "Verified and referred",
      body: `${s.resolution.verified} ${s.resolution.referred}`,
    };
  }
  if (state.verified)
    return {
      tone: "good",
      title: s.knownLabel === "synthetic" ? "Attempt stopped" : "Verified through standard controls",
      body: s.resolution.verified,
    };
  if (state.referred)
    return {
      tone: s.knownLabel === "human" ? "warn" : "good",
      title: s.knownLabel === "human" ? "Referred, no fraud found" : "Referred for specialist review",
      body: s.resolution.referred,
    };
  if (state.held) return { tone: "warn", title: "On hold", body: s.resolution.heldOnly };
  return {
    tone: "neutral",
    title: "Open",
    body: "No case action taken yet. Nothing is authorised until verification is complete.",
  };
}

/** How the RM's unaided judgement compared with the known demo label. */
export function assessmentFeedback(assessment: VoiceLabel, known: VoiceLabel): string {
  if (assessment === known) {
    return known === "inconclusive"
      ? "You recognised that this voice can't be judged reliably."
      : "Your ear matched the known label for this clip.";
  }
  if (known === "synthetic")
    return assessment === "human"
      ? "The voice was synthetic, but it passed as human. That is the risk."
      : "You weren't sure. Uncertainty is a good reason to verify.";
  if (known === "human")
    return "This was a genuine human voice. Suspicion alone shouldn't block a client, but verification still applies.";
  return "The line quality makes any confident judgement unreliable either way.";
}
