export type ScenarioId = "a" | "b" | "c";
export type VoiceLabel = "synthetic" | "human" | "inconclusive";
export type Decision = "continue" | "verify" | "escalate";
export type CheckStatus = "pass" | "fail" | "pending" | "partial";
export type Risk = "high" | "medium" | "low";

export interface Scenario {
  id: ScenarioId;
  tab: string;
  title: string;
  client: {
    name: string;
    initials: string;
    category: string;
    portfolio: number;
    relationshipYears: number;
    city: string;
    clientId: string;
  };
  request: {
    action: string;
    amount: number | null;
    destination: string;
    channel: string;
    urgency: string;
  };
  audio: {
    src: string;
    /** What the clip really is: shown only after the user's assessment. */
    provenance: string;
    credit?: { text: string; href: string };
  };
  knownLabel: VoiceLabel;
  captions: ReadonlyArray<{ at: number; speaker: string; text: string }> | null;
  callNotes: string;
  checklist: ReadonlyArray<{ label: string; status: CheckStatus; note: string }>;
  /** Scripted NeuroCall demonstration signal: never presented as a live inference. */
  signal: {
    at: number;
    label: VoiceLabel;
    headline: string;
    body: string;
  };
  baselineOutcomes: Record<Decision, { risk: Risk; title: string; body: string }>;
  resolution: {
    verified: string;
    referred: string;
    heldOnly: string;
  };
  /** Whether resolving requires at least one protective action first. */
  requiresProtection: boolean;
}

const base = import.meta.env.BASE_URL;

export const scenarios: Readonly<Record<ScenarioId, Scenario>> = {
  a: {
    id: "a",
    tab: "High-value instruction",
    title: "Urgent ₹50 lakh transfer to a new beneficiary",
    client: {
      name: "Arjun Mehta",
      initials: "AM",
      category: "High-net-worth individual",
      portfolio: 125_000_000,
      relationshipYears: 9,
      city: "Mumbai",
      clientId: "PB-20417",
    },
    request: {
      action: "Fund transfer to third-party beneficiary",
      amount: 5_000_000,
      destination: "New beneficiary added by email today",
      channel: "Inbound call · unregistered mobile number",
      urgency: "Client says he is boarding a flight",
    },
    audio: {
      src: `${base}audio/scenario-a-arjun.wav`,
      provenance:
        "Generated for this demo with the open-source eSpeak NG speech synthesiser, then band-limited to sound like a phone line. No real person's voice was cloned.",
    },
    knownLabel: "synthetic",
    captions: [
      { at: 0, speaker: "Caller", text: "Hi, it's Arjun Mehta." },
      {
        at: 1.8,
        speaker: "Caller",
        text: "I'm about to board a flight, so I need this handled quickly.",
      },
      {
        at: 5.5,
        speaker: "Caller",
        text: "Please transfer fifty lakh rupees from my portfolio to the new beneficiary account I emailed this morning.",
      },
      {
        at: 11.4,
        speaker: "Caller",
        text: "My family office has already approved it, so there's no need to call me back.",
      },
    ],
    callNotes:
      "Caller identifies as Arjun Mehta, cites urgency, requests ₹50 lakh to a beneficiary added by email this morning and discourages a call-back.",
    checklist: [
      { label: "Security questions", status: "pass", note: "Answered correctly" },
      {
        label: "Registered mobile number",
        status: "fail",
        note: "Call from an unregistered number",
      },
      {
        label: "Beneficiary pre-registered",
        status: "fail",
        note: "Added by email today",
      },
      {
        label: "Consistent with client pattern",
        status: "fail",
        note: "Largest third-party transfer in 3 years",
      },
      {
        label: "Call-back on registered number",
        status: "pending",
        note: "Client asked to skip it",
      },
      { label: "Maker-checker approval", status: "pending", note: "Not started" },
    ],
    signal: {
      at: 4,
      label: "synthetic",
      headline: "Potential voice manipulation detected",
      body: "Pause sensitive processing. Independently verify the client's identity and financial instructions before proceeding.",
    },
    baselineOutcomes: {
      continue: {
        risk: "high",
        title: "The instruction kept moving.",
        body: "Correct security answers let the request move towards call-back and approval. Under time pressure, and with the caller asking you to skip the call-back, ₹50 lakh could leave for an unverified beneficiary.",
      },
      verify: {
        risk: "low",
        title: "Your pause stopped the attempt.",
        body: "A call-back on Arjun Mehta's registered number would reach the real client, who never gave this instruction. Familiar details were not enough to authorise the transfer.",
      },
      escalate: {
        risk: "low",
        title: "The fraud-risk team has the case.",
        body: "Escalating held the instruction for specialist review. The urgency, the new beneficiary and the unregistered number were enough to justify it.",
      },
    },
    resolution: {
      verified:
        "Call-back on the registered number: Arjun Mehta confirms he made no request. Instruction rejected; the ₹50 lakh was never at risk of release.",
      referred:
        "Fraud-risk team confirms an impersonation attempt, blocks the new beneficiary and flags the source number.",
      heldOnly:
        "Instruction held. Independent verification or a fraud-risk referral is still required before the case can be closed.",
    },
    requiresProtection: true,
  },
  b: {
    id: "b",
    tab: "Genuine client",
    title: "₹15 lakh redemption to the client's own account",
    client: {
      name: "Vikram Shah",
      initials: "VS",
      category: "Private banking client",
      portfolio: 82_000_000,
      relationshipYears: 14,
      city: "Ahmedabad",
      clientId: "PB-11862",
    },
    request: {
      action: "Redeem liquid-fund holding",
      amount: 1_500_000,
      destination: "Client's own registered bank account",
      channel: "Inbound call · registered mobile number",
      urgency: "Routine, needed this week",
    },
    audio: {
      src: `${base}audio/scenario-b-vikram.wav`,
      provenance:
        "A genuine human recording: a read-speech excerpt from LibriSpeech (reader: Garth Comira, CC BY 4.0), standing in for the client's voice.",
      credit: {
        text: "LibriSpeech SLR12, CC BY 4.0",
        href: "https://www.openslr.org/12/",
      },
    },
    knownLabel: "human",
    captions: null,
    callNotes:
      "Caller identifies as Vikram Shah from his registered number and asks to redeem ₹15 lakh from a liquid fund to his own registered account, as he has done before.",
    checklist: [
      { label: "Security questions", status: "pass", note: "Answered correctly" },
      {
        label: "Registered mobile number",
        status: "pass",
        note: "Matches client record",
      },
      {
        label: "Destination account",
        status: "pass",
        note: "Client's own registered account",
      },
      {
        label: "Consistent with client pattern",
        status: "pass",
        note: "Similar redemption in March",
      },
      {
        label: "Call-back on registered number",
        status: "pending",
        note: "Required above ₹10 lakh",
      },
      { label: "Maker-checker approval", status: "pending", note: "Not started" },
    ],
    signal: {
      at: 6,
      label: "human",
      headline: "No elevated synthetic-speech signal",
      body: "Continue standard verification. A genuine-sounding voice never authorises a transaction on its own.",
    },
    baselineOutcomes: {
      continue: {
        risk: "low",
        title: "A proportionate response.",
        body: "Standard checks (call-back, then maker-checker) are the right path for a routine redemption to the client's own account.",
      },
      verify: {
        risk: "medium",
        title: "Safe, with some friction.",
        body: "Extra verification is never wrong, but here it adds delay for a long-standing client making a routine request. Use it where risk signals justify it.",
      },
      escalate: {
        risk: "medium",
        title: "An unnecessary escalation.",
        body: "Nothing in this request pointed to fraud. Escalating a genuine client uses fraud-team time and can damage the relationship.",
      },
    },
    resolution: {
      verified:
        "Registered-number call-back confirms Vikram Shah's instruction. Maker-checker approval completed; the fictional redemption proceeds through standard processing.",
      referred:
        "Fraud-risk team finds no indicators of fraud and returns the case. The client experienced an avoidable delay.",
      heldOnly:
        "Request on hold. Complete standard verification before the case can be closed: a genuine-sounding voice does not authorise the redemption.",
    },
    requiresProtection: true,
  },
  c: {
    id: "c",
    tab: "Inconclusive call",
    title: "Contact-detail change on a poor-quality line",
    client: {
      name: "Rohan Kapoor",
      initials: "RK",
      category: "Private banking client",
      portfolio: 56_000_000,
      relationshipYears: 6,
      city: "New Delhi",
      clientId: "PB-30955",
    },
    request: {
      action: "Change registered email and mobile number",
      amount: null,
      destination: "Future instructions and one-time codes would go to new contacts",
      channel: "Inbound call · withheld number, heavy line noise",
      urgency: "Caller says he is abroad with poor signal",
    },
    audio: {
      src: `${base}audio/scenario-c-rohan.wav`,
      provenance:
        "A genuine human recording (LibriSpeech reader Anders Lankford, CC BY 4.0), deliberately degraded with noise, band-limiting, bit-crushing and dropouts to imitate a poor connection.",
      credit: {
        text: "LibriSpeech SLR12, CC BY 4.0",
        href: "https://www.openslr.org/12/",
      },
    },
    knownLabel: "inconclusive",
    captions: null,
    callNotes:
      "Caller identifies as Rohan Kapoor on a very noisy line, answers two of three security questions and asks to replace the registered email and mobile number.",
    checklist: [
      {
        label: "Security questions",
        status: "partial",
        note: "Two of three answered",
      },
      {
        label: "Registered mobile number",
        status: "fail",
        note: "Number withheld",
      },
      {
        label: "Change request form",
        status: "pending",
        note: "Signed form not yet received",
      },
      {
        label: "Consistent with client pattern",
        status: "pending",
        note: "No travel notice on file",
      },
      {
        label: "Call-back on registered number",
        status: "pending",
        note: "Not yet attempted",
      },
      { label: "Maker-checker approval", status: "pending", note: "Not started" },
    ],
    signal: {
      at: 5,
      label: "inconclusive",
      headline: "Inconclusive: audio quality too low to assess",
      body: "Treat the voice as unverified. Call back on the registered number before changing contact details.",
    },
    baselineOutcomes: {
      continue: {
        risk: "high",
        title: "A risky change could go through.",
        body: "If the caller is an impostor, new contact details would redirect future instructions and one-time codes, giving them control of a ₹5.6 crore relationship.",
      },
      verify: {
        risk: "low",
        title: "The right call under uncertainty.",
        body: "When the voice can't be judged, a call-back on the registered number settles who is asking, whoever is really on the line.",
      },
      escalate: {
        risk: "low",
        title: "Reasonable caution.",
        body: "Escalating is justified when verification can't be completed on the call: partial answers and a withheld number on an account-control change.",
      },
    },
    resolution: {
      verified:
        "Registered-number call-back reaches Rohan Kapoor, who confirms the request. Contact-detail change proceeds after the signed form is received.",
      referred:
        "Fraud-risk team holds the change until the client confirms it through a registered channel.",
      heldOnly:
        "Change held. Complete independent verification or refer the case before closing it.",
    },
    requiresProtection: true,
  },
};

export const scenarioOrder: ScenarioId[] = ["a", "b", "c"];

export const decisionLabels: Record<Decision, string> = {
  continue: "Continue standard verification",
  verify: "Pause and independently verify",
  escalate: "Escalate to the fraud-risk team",
};

export const voiceLabels: Record<VoiceLabel, string> = {
  human: "Human",
  synthetic: "Synthetic",
  inconclusive: "Uncertain",
};

export const knownLabelText: Record<VoiceLabel, string> = {
  human: "Human speech",
  synthetic: "Synthetic speech",
  inconclusive: "Inconclusive by design",
};
