import {
  useEffect,
  useReducer,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import {
  Activity,
  AudioLines,
  BadgeCheck,
  Check,
  ChevronRight,
  Clock3,
  ExternalLink,
  Fingerprint,
  Headphones,
  Info,
  LockKeyhole,
  Pause,
  Phone,
  Play,
  Radio,
  RotateCcw,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Signal,
  Siren,
  Smartphone,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { ImpactCalculator } from "./components/ImpactCalculator";
import {
  CALL_DURATION,
  DETECTION_TIME,
  decisionLabels,
  initialSimulation,
  simulationReducer,
  transcript,
  type Decision,
} from "./lib/simulation";

const pilotUrl = "https://neuraldefend.com/platform/neurocall";
const waveform = Array.from(
  { length: 58 },
  (_, i) => 14 + Math.abs(Math.sin(i * 1.9) * Math.cos(i * 0.31)) * 76,
);

function Waveform({
  active = false,
  decorative = false,
}: {
  active?: boolean;
  decorative?: boolean;
}) {
  return (
    <div
      className={`waveform ${active ? "is-playing" : ""} ${decorative ? "hero-waveform" : ""}`}
      aria-hidden="true"
    >
      {waveform.map((height, index) => (
        <span
          key={index}
          style={
            {
              "--height": `${height}%`,
              "--delay": `${index * -0.07}s`,
            } as CSSProperties
          }
        />
      ))}
    </div>
  );
}

function App() {
  const [state, dispatch] = useReducer(simulationReducer, initialSimulation);
  const [resetKey, setResetKey] = useState(0);
  const [narration, setNarration] = useState(false);
  const [audioUnavailable, setAudioUnavailable] = useState(false);
  const supportsSpeech =
    typeof window !== "undefined" && "speechSynthesis" in window;
  const protectedMode =
    state.phase === "protected" || state.phase === "resolved";
  const detected = protectedMode && state.elapsed >= DETECTION_TIME;
  const activeLine = transcript.reduce(
    (current, line, index) => (line.at <= state.elapsed ? index : current),
    0,
  );
  const caption = transcript[activeLine];
  const statusRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!state.playing) return;
    let previous = performance.now();
    const timer = window.setInterval(() => {
      const now = performance.now();
      dispatch({ type: "tick", seconds: (now - previous) / 1000 });
      previous = now;
    }, 100);
    return () => window.clearInterval(timer);
  }, [state.playing, state.phase]);

  useEffect(() => {
    if (!supportsSpeech) return;
    const speech = window.speechSynthesis;
    speech.cancel();
    if (narration && state.playing) {
      const utterance = new SpeechSynthesisUtterance(caption.text);
      utterance.lang = "en-US";
      utterance.rate = 1.08;
      utterance.onerror = (event) => {
        if (event.error !== "interrupted" && event.error !== "canceled")
          setAudioUnavailable(true);
      };
      speech.speak(utterance);
    }
    return () => speech.cancel();
  }, [narration, state.playing, caption.text, state.phase, supportsSpeech]);

  useEffect(() => {
    if (state.phase === "reveal" || state.phase === "resolved")
      statusRef.current?.focus({ preventScroll: true });
  }, [state.phase]);

  function startExperience() {
    dispatch({ type: "start" });
    document
      .getElementById("experience")
      ?.scrollIntoView({
        behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
          ? "auto"
          : "smooth",
      });
  }

  function resetDemo() {
    dispatch({ type: "reset" });
    setResetKey((value) => value + 1);
    setNarration(false);
    setAudioUnavailable(false);
    document
      .getElementById("top")
      ?.scrollIntoView({
        behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
          ? "auto"
          : "smooth",
      });
  }

  function decide(decision: Decision) {
    dispatch({ type: "decide", decision });
  }

  return (
    <div id="top">
      <a className="skip-link" href="#experience">
        Skip to interactive demo
      </a>
      <header className="site-header">
        <div className="header-inner">
          <a className="brand" href="#top" aria-label="CloneTrap home">
            <span className="brand-symbol">
              <AudioLines size={25} strokeWidth={2.5} />
            </span>
            <span>
              CloneTrap<span className="brand-dot">.</span>
            </span>
          </a>
          <nav className="desktop-nav" aria-label="Main navigation">
            <a href="#experience">The experience</a>
            <a href="#impact">Business impact</a>
          </nav>
          <button className="reset-button" onClick={resetDemo}>
            <RotateCcw size={16} />
            <span>Reset demo</span>
          </button>
        </div>
      </header>

      <main>
        <section className="hero section-shell" aria-labelledby="hero-title">
          <div className="hero-copy">
            <div className="eyebrow">
              <span className="tiny-square" /> THE NEUROCALL EXPERIENCE LAB
            </div>
            <h1 id="hero-title">
              You recognize
              <br />
              the voice.
              <br />
              <span className="highlight">
                But can you
                <br className="mobile-break" /> trust it?
              </span>
            </h1>
            <p className="hero-description">
              A familiar voice. An urgent SIM replacement.
              <br className="desktop-break" /> One decision that could change
              everything.
            </p>
            <p className="hero-detail">
              Step into a telecom agent’s seat and see how an additional voice
              authenticity signal can help interrupt impersonation fraud.
            </p>
            <div className="hero-actions">
              <button className="button primary" onClick={startExperience}>
                <Play size={18} fill="currentColor" /> Experience the Attack
              </button>
              <span className="time-note">
                <Clock3 size={15} /> Less than 3 minutes
              </span>
            </div>
            <div className="hero-proof">
              <ShieldCheck size={16} />
              <span>Fictional scenario. Real decisions.</span>
            </div>
          </div>

          <div
            className="hero-visual"
            aria-label="Illustration of an incoming call with uncertain voice authenticity"
          >
            <div className="orbit-sticker">
              <Fingerprint size={25} />
              <span>
                SOUNDS HUMAN.
                <br />
                <strong>IS IT?</strong>
              </span>
            </div>
            <div className="hero-monitor">
              <div className="monitor-top">
                <span>
                  <span className="live-dot" /> INCOMING SIGNAL
                </span>
                <AudioLines size={17} />
              </div>
              <div className="signal-orb">
                <Phone size={42} strokeWidth={1.4} />
                <span className="orb-badge">
                  <Check size={15} />
                </span>
              </div>
              <h2>A familiar voice.</h2>
              <p>An unfamiliar risk.</p>
              <Waveform decorative />
              <div className="signal-footer">
                <span>CALLER ID: PRESENT</span>
                <span className="unknown-tag">VOICE: UNKNOWN</span>
              </div>
            </div>
            <div className="exposure-sticker">
              <span className="exposure-icon">
                <ShieldAlert size={25} />
              </span>
              <div>
                <strong>₹2.17 lakh</strong>
                <span>
                  Illustrative loss per successful
                  <br />
                  SIM-swap fraud incident
                </span>
              </div>
            </div>
            <span className="visual-caption">
              IDENTITY IS MORE THAN A VOICE.
            </span>
          </div>
        </section>

        <div className="journey-band">
          <div className="section-shell journey-inner">
            <a href="#experience">
              <span className="journey-icon yellow">
                <Headphones size={19} />
              </span>
              Experience the threat
            </a>
            <ChevronRight className="journey-chevron" size={18} />
            <a href="#experience">
              <span className="journey-icon mint">
                <ShieldCheck size={19} />
              </span>
              See the intervention
            </a>
            <ChevronRight className="journey-chevron" size={18} />
            <a href="#impact">
              <span className="journey-icon blue">
                <Activity size={19} />
              </span>
              Explore the value
            </a>
            <span className="journey-label">
              ONE CALL. A DIFFERENT OUTCOME.
            </span>
          </div>
        </div>

        <section
          id="experience"
          className="experience section-shell"
          aria-labelledby="experience-title"
        >
          <div className="section-heading-row">
            <div>
              <p className="eyebrow">THE EXPERIENCE</p>
              <h2 id="experience-title">
                Same voice. <span>New perspective.</span>
              </h2>
              <p className="section-intro">
                You’re the support agent. A customer needs a new SIM. What do
                you do?
              </p>
            </div>
            <span className="demo-label">
              <span /> INTERACTIVE SIMULATION
            </span>
          </div>
          <div className="experience-tabs" aria-label="Experience progress">
            <div className={!protectedMode ? "current" : "complete"}>
              <span>{protectedMode ? <Check size={14} /> : "1"}</span>Without
              NeuroCall
            </div>
            <div className={protectedMode ? "current" : ""}>
              <span>2</span>With NeuroCall
            </div>
            <span className="scenario-tag">
              <Smartphone size={15} /> SIM replacement
            </span>
          </div>

          <div className="simulation-layout">
            <div className={`call-monitor ${detected ? "has-detection" : ""}`}>
              <div className="call-topline">
                <span>
                  <span
                    className={`live-dot ${state.playing ? "pulsing" : ""}`}
                  />
                  {state.phase === "ready"
                    ? "INCOMING CALL"
                    : state.playing
                      ? "CALL IN PROGRESS"
                      : state.phase === "reveal" || state.phase === "resolved"
                        ? "CALL PAUSED FOR REVIEW"
                        : state.elapsed >= CALL_DURATION
                          ? "PLAYBACK COMPLETE"
                          : "CALL PAUSED"}
                </span>
                <span className="call-timer">
                  00:{String(Math.floor(state.elapsed)).padStart(2, "0")}
                </span>
              </div>
              <div className="caller">
                <div className="caller-avatar">
                  AM
                  <span>
                    <Phone size={13} />
                  </span>
                </div>
                <div>
                  <h3>Alex Morgan</h3>
                  <p>
                    Northstar Mobile <span>·</span> Fictional customer
                  </p>
                </div>
                <Signal className="caller-signal" size={23} />
              </div>
              <div className="customer-details">
                <div>
                  <span>ACCOUNT</span>
                  <strong>•••• 4821</strong>
                </div>
                <div>
                  <span>REQUEST</span>
                  <strong>SIM replacement</strong>
                </div>
                <div>
                  <span>PRIORITY</span>
                  <strong className="priority-label">Sensitive action</strong>
                </div>
              </div>
              <div className="monitor-wave">
                <div className="wave-label">
                  <span>
                    <AudioLines size={14} /> VOICE CHANNEL
                  </span>
                  <span>
                    {protectedMode ? "NEUROCALL ENABLED" : "STANDARD WORKFLOW"}
                  </span>
                </div>
                <Waveform active={state.playing} />
                <div
                  className="playback-track"
                  role="progressbar"
                  aria-label="Call playback progress"
                  aria-valuenow={Math.floor(state.elapsed)}
                  aria-valuemin={0}
                  aria-valuemax={CALL_DURATION}
                >
                  <span
                    style={{
                      width: `${(state.elapsed / CALL_DURATION) * 100}%`,
                    }}
                  />
                </div>
              </div>
              <div className="transcript" aria-live="polite" aria-atomic="true">
                <span className="transcript-label">
                  {state.phase === "ready"
                    ? "SCENARIO BRIEF"
                    : `${caption.speaker.toUpperCase()} · LIVE TRANSCRIPT`}
                </span>
                <p>
                  “
                  {state.phase === "ready"
                    ? "A caller says they have lost their phone and wants their number moved to a replacement SIM."
                    : caption.text}
                  ”
                </p>
              </div>
              <div className="playback-controls">
                {state.phase === "ready" ? (
                  <button
                    className="play-call"
                    onClick={() => dispatch({ type: "start" })}
                  >
                    <Play size={17} fill="currentColor" /> Answer & play call
                  </button>
                ) : (
                  <button
                    className="play-call"
                    disabled={
                      state.phase === "reveal" ||
                      state.phase === "resolved" ||
                      state.elapsed >= CALL_DURATION
                    }
                    onClick={() => dispatch({ type: "toggle" })}
                  >
                    {state.playing ? (
                      <Pause size={17} fill="currentColor" />
                    ) : (
                      <Play size={17} fill="currentColor" />
                    )}
                    {state.playing
                      ? "Pause call"
                      : state.elapsed >= CALL_DURATION
                        ? "Call complete"
                        : "Resume call"}
                  </button>
                )}
                <button
                  className={`narration-button ${narration ? "enabled" : ""}`}
                  aria-label={
                    narration ? "Turn narration off" : "Turn narration on"
                  }
                  aria-pressed={narration}
                  disabled={!supportsSpeech}
                  onClick={() => {
                    setAudioUnavailable(false);
                    setNarration((value) => !value);
                  }}
                >
                  {narration ? <Volume2 size={18} /> : <VolumeX size={18} />}
                  <span>{narration ? "Narration on" : "Narration off"}</span>
                </button>
              </div>
              <p className="audio-note">
                {!supportsSpeech || audioUnavailable
                  ? "Narration unavailable. Follow the complete timed transcript."
                  : "Optional browser-generated speech. Fictional script; no voice cloning."}
              </p>
            </div>

            <div className="agent-panel">
              <div className="agent-panel-header">
                <span>
                  <Headphones size={17} /> AGENT WORKSPACE
                </span>
                <span className={`mode-tag ${protectedMode ? "on" : ""}`}>
                  {protectedMode ? (
                    <ShieldCheck size={14} />
                  ) : (
                    <Shield size={14} />
                  )}
                  {protectedMode ? "NeuroCall on" : "NeuroCall off"}
                </span>
              </div>
              {state.phase === "ready" || state.phase === "baseline" ? (
                <div className="agent-content">
                  <div className="panel-icon blue">
                    <Fingerprint size={25} />
                  </div>
                  <h3>
                    The voice sounds familiar.
                    <br />
                    Is that enough?
                  </h3>
                  <p>
                    The caller knows the account details and requests a SIM
                    replacement. Follow your verification policy and choose your
                    next step.
                  </p>
                  <div className="identity-check">
                    <BadgeCheck size={17} />
                    <div>
                      <strong>Account details supplied</strong>
                      <span>Identity verification is still required.</span>
                    </div>
                  </div>
                  <p className="decision-label">YOUR NEXT ACTION</p>
                  <div className="decision-buttons">
                    <button
                      disabled={state.phase === "ready"}
                      onClick={() => decide("continue")}
                    >
                      <Check size={17} /> Continue verification
                    </button>
                    <button
                      disabled={state.phase === "ready"}
                      onClick={() => decide("verify")}
                    >
                      <Fingerprint size={17} /> Request additional verification
                    </button>
                    <button
                      disabled={state.phase === "ready"}
                      onClick={() => decide("escalate")}
                    >
                      <Siren size={17} /> Escalate
                    </button>
                  </div>
                  {state.phase === "ready" && (
                    <p className="decision-hint">
                      Answer the call to make a decision.
                    </p>
                  )}
                </div>
              ) : state.phase === "reveal" ? (
                <div
                  className="agent-content reveal-content"
                  ref={statusRef}
                  tabIndex={-1}
                >
                  <span className="result-tag red">
                    <ShieldAlert size={15} /> SCENARIO REVEAL
                  </span>
                  <h3>
                    That voice
                    <br />
                    was synthetic.
                  </h3>
                  <p>
                    {state.baselineDecision === "continue"
                      ? "You chose to continue verification. That can be appropriate—but familiar speech and account details do not establish identity."
                      : "Your cautious choice added friction to this attempt. The scenario still contained a synthetic voice, regardless of your decision."}
                  </p>
                  <div className="consequence-box">
                    <strong>If existing controls fail</strong>
                    <p>
                      An unauthorized SIM transfer could expose calls, messages,
                      and one-time codes, enabling account takeover.
                    </p>
                  </div>
                  <p className="chosen-action">
                    Your action:{" "}
                    <strong>
                      {state.baselineDecision &&
                        decisionLabels[state.baselineDecision]}
                    </strong>
                  </p>
                  <button
                    className="button mint-button"
                    onClick={() => dispatch({ type: "replay" })}
                  >
                    <ShieldCheck size={18} /> Enable NeuroCall & Replay
                  </button>
                  <p className="decision-hint">
                    Same call. An additional security signal.
                  </p>
                </div>
              ) : state.phase === "resolved" ? (
                <div
                  className="agent-content resolved-content"
                  ref={statusRef}
                  tabIndex={-1}
                >
                  <div className="panel-icon mint">
                    <ShieldCheck size={28} />
                  </div>
                  <span className="result-tag mint">
                    SIMULATED INCIDENT UPDATED
                  </span>
                  <h3>
                    {state.protectedDecision === "escalate"
                      ? "Escalated for review."
                      : "Verification requested."}
                  </h3>
                  <p>
                    {state.protectedDecision === "escalate"
                      ? "The incident has been routed to the fraud team in this simulation. Sensitive SIM processing stays on hold pending review."
                      : "The SIM request is on hold while identity is independently verified through an existing trusted channel."}
                  </p>
                  <div className="incident-status">
                    <LockKeyhole size={19} />
                    <div>
                      <strong>Sensitive action paused</strong>
                      <span>
                        {state.protectedDecision === "escalate"
                          ? "Status: awaiting fraud-team review"
                          : "Status: awaiting independent verification"}
                      </span>
                    </div>
                  </div>
                  <a className="button primary" href="#impact">
                    <Activity size={18} /> Calculate business value
                  </a>
                  <p className="decision-hint">
                    No real incident or customer action was created.
                  </p>
                </div>
              ) : (
                <div className="agent-content">
                  <span className={`result-tag ${detected ? "red" : "mint"}`}>
                    {detected ? <ShieldAlert size={15} /> : <Radio size={15} />}
                    {detected ? "SIMULATED DETECTION" : "SIMULATED MONITORING"}
                  </span>
                  <div className="detection-copy" aria-live="polite">
                    {detected ? (
                      <>
                        <h3>
                          Potential synthetic
                          <br />
                          voice detected.
                        </h3>
                        <div className="risk-level">
                          <span /> Elevated authenticity risk
                        </div>
                        <p>
                          Pause sensitive processing and independently verify
                          identity using your established controls.
                        </p>
                      </>
                    ) : (
                      <>
                        <h3>
                          Listening for
                          <br />
                          an additional signal.
                        </h3>
                        <p>
                          Follow the same call. A simulated authenticity alert
                          appears at 00:08 of playback.
                        </p>
                        <div className="scan-indicator">
                          <span
                            style={{
                              width: `${Math.min((state.elapsed / DETECTION_TIME) * 100, 100)}%`,
                            }}
                          />
                        </div>
                      </>
                    )}
                  </div>
                  <p className="decision-label">RECOMMENDED NEXT ACTION</p>
                  <div className="decision-buttons">
                    <button
                      disabled={!detected}
                      onClick={() => decide("verify")}
                    >
                      <Fingerprint size={17} /> Request additional verification
                    </button>
                    <button
                      disabled={!detected}
                      onClick={() => decide("escalate")}
                    >
                      <Siren size={17} /> Escalate
                    </button>
                  </div>
                  <div className="simulation-note">
                    <Info size={16} />
                    <span>
                      Scripted demo event, not a live NeuroCall result. No
                      detection accuracy is implied.
                    </span>
                  </div>
                </div>
              )}
            </div>
          </div>
          <p className="security-note">
            <Info size={16} />
            <span>
              NeuroCall is an additional security signal. Existing
              authentication, verification policies, and agent judgment remain
              essential.
            </span>
          </p>

          {protectedMode && (
            <div
              className="comparison"
              aria-label="Before and after comparison"
            >
              <div className="comparison-title">
                <h3>
                  A little more signal.
                  <br /> A better-informed decision.
                </h3>
                <span>ILLUSTRATIVE WORKFLOW COMPARISON</span>
              </div>
              <div className="comparison-item">
                <span className="comparison-icon before">
                  <X size={18} />
                </span>
                <div>
                  <strong>Without NeuroCall</strong>
                  <p>
                    Account details + existing verification.
                    <br />
                    No voice authenticity signal in this demo.
                  </p>
                </div>
              </div>
              <div className="comparison-item">
                <span className="comparison-icon after">
                  <Check size={18} />
                </span>
                <div>
                  <strong>With NeuroCall</strong>
                  <p>
                    Existing controls + simulated voice alert.
                    <br />
                    An additional reason to pause and verify.
                  </p>
                </div>
              </div>
            </div>
          )}
        </section>

        <ImpactCalculator resetKey={resetKey} />

        <section className="pilot-section section-shell">
          <div className="pilot-card">
            <div className="pilot-art" aria-hidden="true">
              <ShieldCheck size={61} strokeWidth={1.3} />
              <span>
                <AudioLines size={30} />
              </span>
            </div>
            <div className="pilot-copy">
              <p className="eyebrow">FROM DEMO TO DUE DILIGENCE</p>
              <h2>Put the signal to the test.</h2>
              <p>
                Explore how NeuroCall could fit your verification workflow.
                <br className="desktop-break" /> Start a conversation with
                Neural Defend.
              </p>
            </div>
            <a
              className="button dark-button"
              href={pilotUrl}
              target="_blank"
              rel="noopener noreferrer"
            >
              Request a NeuroCall Pilot <ExternalLink size={17} />
            </a>
          </div>
        </section>
      </main>
      <footer className="site-footer section-shell">
        <div>
          <a className="brand footer-brand" href="#top">
            <AudioLines size={23} />
            <span>CloneTrap.</span>
          </a>
          <p>The NeuroCall Experience Lab</p>
        </div>
        <p>
          An independent hackathon prototype.
          <br />
          Fictional scenarios. Simulated detection. Illustrative economics.
        </p>
        <a href={pilotUrl} target="_blank" rel="noopener noreferrer">
          Explore Neural Defend <ExternalLink size={14} />
        </a>
      </footer>
    </div>
  );
}

export default App;
