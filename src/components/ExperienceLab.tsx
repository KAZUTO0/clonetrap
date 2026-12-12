import { useEffect, useReducer, useRef, useState, type ReactElement } from "react";
import {
  AlertTriangle,
  ArrowRight,
  Check,
  CircleDashed,
  CircleHelp,
  FlaskConical,
  Gavel,
  Headphones,
  Info,
  LockKeyhole,
  PauseCircle,
  PhoneCall,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  ShieldQuestion,
  Siren,
  UserCheck,
  X,
} from "lucide-react";
import { LiveScope, PlayerControls, usePlayer, Waveform } from "./audioUi";
import { assessmentFeedback, canResolve, caseOutcome, caseReducer, openCase, type CaseActionKind } from "../lib/caseFlow";
import {
  decisionLabels,
  knownLabelText,
  scenarioOrder,
  scenarios,
  voiceLabels,
  type CheckStatus,
  type Decision,
  type ScenarioId,
  type VoiceLabel,
} from "../lib/scenarios";
import { formatINR, formatINRShort } from "../lib/impact";
import { formatTime } from "../lib/audio";

const checkIcon: Record<CheckStatus, ReactElement> = {
  pass: <Check size={15} />,
  fail: <X size={15} />,
  pending: <CircleDashed size={15} />,
  partial: <AlertTriangle size={14} />,
};
const checkText: Record<CheckStatus, string> = { pass: "Passed", fail: "Failed", pending: "Pending", partial: "Partial" };

const signalIcon: Record<VoiceLabel, ReactElement> = {
  synthetic: <ShieldAlert size={22} />,
  human: <ShieldCheck size={22} />,
  inconclusive: <ShieldQuestion size={22} />,
};
const signalTone: Record<VoiceLabel, string> = { synthetic: "red", human: "mint", inconclusive: "amber" };

const decisionIcon: Record<Decision, ReactElement> = {
  continue: <Check size={17} />,
  verify: <PhoneCall size={17} />,
  escalate: <Siren size={17} />,
};

function stamp(ms: number) {
  return `T+${formatTime(ms / 1000)}`;
}

export function ExperienceLab({ onOpenAudioLab, active }: { onOpenAudioLab: (sample: ScenarioId) => void; active: boolean }) {
  const [state, dispatch] = useReducer(caseReducer, undefined, () => openCase("a", Date.now()));
  const [draft, setDraft] = useState<VoiceLabel | null>(null);
  const s = scenarios[state.scenarioId];
  const player = usePlayer(s.audio.src);
  const assisted = state.stage === "assisted";
  const revealed = state.stage === "reveal" || assisted;
  const panelRef = useRef<HTMLDivElement>(null);
  const timelineRef = useRef<HTMLOListElement>(null);
  useEffect(() => {
    const el = timelineRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [state.timeline.length]);

  const { pause } = player;
  useEffect(() => {
    if (!active) pause();
  }, [active, pause]);

  useEffect(() => {
    if (player.playing) dispatch({ type: "played", now: Date.now() });
  }, [player.playing]);

  useEffect(() => {
    if (assisted && !state.signalShown && player.current >= s.signal.at) dispatch({ type: "signal", now: Date.now() });
  }, [assisted, state.signalShown, player.current, s.signal.at]);

  useEffect(() => {
    if (state.stage !== "assess") panelRef.current?.focus({ preventScroll: true });
  }, [state.stage]);

  const select = (id: ScenarioId) => {
    player.pause();
    setDraft(null);
    dispatch({ type: "select", scenarioId: id, now: Date.now() });
  };
  const act = (kind: CaseActionKind) => dispatch({ type: "case", kind, now: Date.now() });
  const outcome = caseOutcome(state);
  const caption = s.captions
    ? [...s.captions].reverse().find((c) => c.at <= player.current) ?? s.captions[0]
    : null;
  const valueAtRisk = s.request.amount ?? null;
  const markers =
    assisted && state.signalShown && player.duration
      ? [{ at: s.signal.at / player.duration, tone: signalTone[s.signal.label] as "red" | "mint" | "amber", label: "NeuroCall signal" }]
      : [];

  return (
    <section className="view experience" aria-labelledby="exp-title">
      <div className="view-head">
        <div>
          <p className="eyebrow">Experience Lab</p>
          <h1 id="exp-title">Sit in the relationship manager's chair.</h1>
          <p className="lede">
            Pick a fictional client call. Listen, judge the voice yourself, choose your next step, then replay it with a
            simulated NeuroCall signal.
          </p>
        </div>
        <span className="lab-badge">
          <FlaskConical size={15} /> Simulated workflow · fictional clients
        </span>
      </div>

      <div className="scenario-tabs" role="tablist" aria-label="Scenarios">
        {scenarioOrder.map((id, i) => {
          const sc = scenarios[id];
          return (
            <button
              key={id}
              role="tab"
              aria-selected={id === state.scenarioId}
              className={id === state.scenarioId ? "active" : ""}
              onClick={() => select(id)}
            >
              <span className="tab-letter">{String.fromCharCode(65 + i)}</span>
              <span>
                <strong>{sc.client.name}</strong>
                <small>{sc.tab}</small>
              </span>
            </button>
          );
        })}
      </div>

      <div className="workspace" role="tabpanel" aria-label={`${s.client.name} case`}>
        {/* ---- Client & request ---- */}
        <aside className="ws-col client-col">
          <div className="panel">
            <div className="client-head">
              <span className="avatar">{s.client.initials}</span>
              <div>
                <h2>{s.client.name}</h2>
                <p>
                  {s.client.category} · {s.client.city}
                </p>
              </div>
            </div>
            <dl className="facts">
              <div>
                <dt>Client ID</dt>
                <dd>{s.client.clientId}</dd>
              </div>
              <div>
                <dt>Relationship</dt>
                <dd>{s.client.relationshipYears} years</dd>
              </div>
              <div className="wide">
                <dt>Portfolio value</dt>
                <dd className="big">{formatINRShort(s.client.portfolio)}</dd>
              </div>
            </dl>
          </div>

          <div className="panel request-panel">
            <p className="panel-label">Requested action</p>
            <h3>{s.request.action}</h3>
            <div className="at-risk">
              <span>Value at risk</span>
              <strong>{valueAtRisk ? formatINR(valueAtRisk) : "Account control"}</strong>
              {!valueAtRisk && <small>Contact change would redirect future codes on a {formatINRShort(s.client.portfolio)} portfolio</small>}
            </div>
            <dl className="facts compact">
              <div className="wide">
                <dt>Destination</dt>
                <dd>{s.request.destination}</dd>
              </div>
              <div className="wide">
                <dt>Channel</dt>
                <dd>{s.request.channel}</dd>
              </div>
              <div className="wide">
                <dt>Context</dt>
                <dd>{s.request.urgency}</dd>
              </div>
            </dl>
          </div>

          <div className="panel">
            <p className="panel-label">Existing authorisation checklist</p>
            <ul className="checklist">
              {s.checklist.map((c) => {
                const done =
                  state.verified && (c.label.startsWith("Call-back") || (s.knownLabel !== "synthetic" && c.label.startsWith("Maker")));
                const status: CheckStatus = done ? "pass" : c.status;
                return (
                  <li key={c.label} className={`check ${status}`}>
                    <span className="check-icon" aria-label={checkText[status]}>
                      {checkIcon[status]}
                    </span>
                    <span>
                      <strong>{c.label}</strong>
                      <small>{done ? "Completed during this case" : c.note}</small>
                    </span>
                  </li>
                );
              })}
            </ul>
          </div>
        </aside>

        {/* ---- Call ---- */}
        <div className="ws-col call-col">
          <div className={`panel call-panel ${assisted && state.signalShown ? `signal-${signalTone[s.signal.label]}` : ""}`}>
            <div className="call-top">
              <span className={`live ${player.playing ? "on" : ""}`}>
                <span className="dot" />
                {player.playing ? "Call in progress" : player.current > 0 ? "Call paused" : "Inbound call"}
              </span>
              <span className="mode-chip">{assisted ? "NeuroCall assist · simulated" : "Standard workflow"}</span>
            </div>
            <h2 className="call-title">{s.title}</h2>
            <Waveform
              peaks={player.peaks}
              progress={player.duration ? player.current / player.duration : 0}
              onSeek={player.seek}
              markers={markers}
              label={`Waveform of the ${s.client.name} call audio. Use arrow keys to seek.`}
            />
            <LiveScope analyser={player.analyser} active={player.playing} label="Live audio signal during playback" />
            <PlayerControls player={player} label={`${s.client.name} call audio`} />
            {player.error && <p className="error-line">{player.error}</p>}
            <div className="transcript" aria-live="polite">
              {caption ? (
                <>
                  <span className="panel-label">Live caption · {caption.speaker}</span>
                  <p>“{player.current > 0 || player.playing ? caption.text : "Press play to answer the call."}”</p>
                </>
              ) : (
                <>
                  <span className="panel-label">Call notes</span>
                  <p>{s.callNotes}</p>
                  <small>Voice-only stand-in recording: the audio is the caller's voice sample, not the words above.</small>
                </>
              )}
            </div>
            {revealed && (
              <div className="provenance">
                <Info size={15} />
                <span>
                  <strong>About this audio:</strong> {s.audio.provenance}
                  {s.audio.credit && (
                    <>
                      {" "}
                      <a href={s.audio.credit.href} target="_blank" rel="noopener noreferrer">
                        {s.audio.credit.text}
                      </a>
                    </>
                  )}
                </span>
              </div>
            )}
          </div>

          {assisted && (
            <div className="panel compare">
              <p className="panel-label">Same call, two workflows</p>
              <div className="compare-grid">
                <div>
                  <h4>Without NeuroCall</h4>
                  <ul>
                    <li>Checklist + your ear: you heard “{state.assessment && voiceLabels[state.assessment]}”</li>
                    <li>Action: {state.decision && decisionLabels[state.decision]}</li>
                    <li className={`risk-${state.decision ? s.baselineOutcomes[state.decision].risk : "low"}`}>
                      Risk: {state.decision ? s.baselineOutcomes[state.decision].risk : "—"}
                    </li>
                  </ul>
                </div>
                <div>
                  <h4>With NeuroCall signal</h4>
                  <ul>
                    <li>Checklist + voice signal: {state.signalShown ? s.signal.headline : "listening…"}</li>
                    <li>
                      Case actions:{" "}
                      {[state.verified && "verified", state.referred && "referred", state.held && "held"].filter(Boolean).join(", ") || "none yet"}
                    </li>
                    <li className={`tone-${outcome.tone}`}>Outcome: {state.resolved ? outcome.title : "open"}</li>
                  </ul>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* ---- Decision / NeuroCall ---- */}
        <div className="ws-col decide-col">
          <div className="panel cockpit" ref={panelRef} tabIndex={-1}>
            {state.stage === "assess" && (
              <>
                <p className="step">Step 1 of 3 · Your ear</p>
                <h3>Does this voice sound human?</h3>
                <p className="muted">Listen to the call, then give your own judgement. The answer stays hidden until you've decided.</p>
                <div className="choice-group" role="radiogroup" aria-label="Your voice assessment">
                  {(["human", "synthetic", "inconclusive"] as VoiceLabel[]).map((v) => (
                    <button
                      key={v}
                      role="radio"
                      aria-checked={draft === v}
                      className={`choice ${draft === v ? "selected" : ""}`}
                      onClick={() => setDraft(v)}
                    >
                      {v === "human" ? <UserCheck size={17} /> : v === "synthetic" ? <ShieldAlert size={17} /> : <CircleHelp size={17} />}
                      {voiceLabels[v]}
                    </button>
                  ))}
                </div>
                <button
                  className="button primary full"
                  disabled={!draft || !state.played}
                  onClick={() => draft && dispatch({ type: "assess", label: draft, now: Date.now() })}
                >
                  Submit assessment <ArrowRight size={17} />
                </button>
                {!state.played && <p className="hint">Play the call first.</p>}
              </>
            )}

            {state.stage === "decide" && (
              <>
                <p className="step">Step 2 of 3 · Your action</p>
                <h3>What do you do next?</h3>
                <p className="muted">
                  You judged the voice as <strong>{state.assessment && voiceLabels[state.assessment].toLowerCase()}</strong>. Choose
                  your next step under your existing policy.
                </p>
                <div className="action-list">
                  {(["continue", "verify", "escalate"] as Decision[]).map((d) => (
                    <button key={d} className="action" onClick={() => dispatch({ type: "decide", decision: d, now: Date.now() })}>
                      {decisionIcon[d]} {decisionLabels[d]}
                    </button>
                  ))}
                </div>
              </>
            )}

            {state.stage === "reveal" && state.decision && state.assessment && (
              <>
                <p className="step">Step 3 of 3 · The reveal</p>
                <span className={`label-chip ${signalTone[s.knownLabel]}`}>Known demo label: {knownLabelText[s.knownLabel]}</span>
                <p className="feedback">{assessmentFeedback(state.assessment, s.knownLabel)}</p>
                <div className={`outcome risk-${s.baselineOutcomes[state.decision].risk}`}>
                  <span className="risk-tag">{s.baselineOutcomes[state.decision].risk} risk</span>
                  <h4>{s.baselineOutcomes[state.decision].title}</h4>
                  <p>{s.baselineOutcomes[state.decision].body}</p>
                </div>
                <button
                  className="button gold full"
                  onClick={() => {
                    dispatch({ type: "enableNeuroCall", now: Date.now() });
                    player.restart();
                  }}
                >
                  <ShieldCheck size={18} /> Enable NeuroCall & replay
                </button>
                <button className="link-button" onClick={() => onOpenAudioLab(s.id)}>
                  Test this clip with the open-source detector <ArrowRight size={14} />
                </button>
              </>
            )}

            {assisted && (
              <>
                <div className="cockpit-head">
                  <span className="panel-label">NeuroCall analysis</span>
                  <span className="signal-tag">Simulated signal</span>
                </div>
                {!state.signalShown ? (
                  <div className="listening">
                    <Headphones size={22} />
                    <div>
                      <strong>Listening to the call…</strong>
                      <p className="muted">Scripted signal appears at {formatTime(s.signal.at)}.</p>
                      <div className="meter">
                        <span style={{ width: `${Math.min(100, (player.current / s.signal.at) * 100)}%` }} />
                      </div>
                      {!player.playing && (
                        <button className="link-button" onClick={player.play}>
                          Resume playback <ArrowRight size={14} />
                        </button>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className={`alert alert-${signalTone[s.signal.label]}`} role="status">
                    {signalIcon[s.signal.label]}
                    <div>
                      <strong>{s.signal.headline}</strong>
                      <p>{s.signal.body}</p>
                    </div>
                  </div>
                )}
                <p className="panel-label">Case actions</p>
                <div className="case-actions">
                  <button disabled={!state.signalShown || state.resolved || state.verified} onClick={() => act("verify")}>
                    <UserCheck size={16} /> {state.verified ? "Verification completed" : "Mark independent verification completed"}
                  </button>
                  <button disabled={!state.signalShown || state.resolved || state.referred} onClick={() => act("refer")}>
                    <Siren size={16} /> {state.referred ? "Referred to fraud-risk" : "Refer to fraud-risk team"}
                  </button>
                  <button disabled={!state.signalShown || state.resolved || state.held} onClick={() => act("hold")}>
                    <PauseCircle size={16} /> {state.held ? "Request on hold" : "Place request on hold"}
                  </button>
                  <button className="resolve" disabled={!canResolve(state)} onClick={() => act("resolve")}>
                    <Gavel size={16} /> {state.resolved ? "Incident resolved" : "Resolve demo incident"}
                  </button>
                </div>
                {state.signalShown && !state.resolved && !canResolve(state) && (
                  <p className="hint">
                    <LockKeyhole size={13} /> Resolving needs independent verification or a fraud-risk referral. No voice result authorises a
                    transaction.
                  </p>
                )}
                <div className={`case-outcome tone-${outcome.tone}`} aria-live="polite">
                  <span className="panel-label">Case outcome {state.resolved ? "· resolved" : "· open"}</span>
                  <strong>{outcome.title}</strong>
                  <p>{outcome.body}</p>
                </div>
                <div className="row-actions">
                  <button className="link-button" onClick={() => select(state.scenarioId)}>
                    <RotateCcw size={14} /> Restart this scenario
                  </button>
                  <button className="link-button" onClick={() => onOpenAudioLab(s.id)}>
                    Test this clip in the Audio Lab <ArrowRight size={14} />
                  </button>
                </div>
              </>
            )}
          </div>

          <div className="panel timeline-panel">
            <p className="panel-label">Incident timeline</p>
            <ol className="timeline" ref={timelineRef}>
              {state.timeline.map((e) => (
                <li key={e.id} className={`tl-${e.tone}`}>
                  <time>{stamp(e.at)}</time>
                  <span>{e.text}</span>
                </li>
              ))}
            </ol>
          </div>
        </div>
      </div>
      <p className="footnote">
        <Info size={15} /> NeuroCall signals in this lab are scripted to demonstrate the workflow. They are not live inferences and imply no
        detection accuracy. No real transaction is ever executed.
      </p>
    </section>
  );
}
