import { useCallback, useEffect, useRef, useState, type DragEvent } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Cpu,
  FileAudio,
  Info,
  Loader2,
  Mic,
  Play,
  PlugZap,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  ShieldQuestion,
  ShieldOff,
  Square,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { LiveScope, PlayerControls, usePlayer, Waveform } from "./audioUi";
import {
  ACCEPT_ATTR,
  analyseInBrowser,
  analyseWithDetector,
  browserEngine,
  browserEngineSupported,
  AUDIO_LIMITS,
  checkDetector,
  checkDuration,
  checkFile,
  decodeAudio,
  encodeWav,
  formatBytes,
  formatTime,
  getAudioContext,
  normaliseEndpoint,
  toMono16k,
  verdictCopy,
  warmBrowserEngine,
  type DetectorEngine,
  type DetectorResult,
} from "../lib/audio";
import { knownLabelText, scenarioOrder, scenarios, type ScenarioId, type VoiceLabel } from "../lib/scenarios";

type Source = "sample" | "upload" | "record";
interface Clip {
  name: string;
  origin: Source;
  url: string;
  revoke: boolean;
  size: number;
  type: string;
  buffer: AudioBuffer;
  knownLabel?: VoiceLabel;
  sampleId?: ScenarioId;
}
type AnalysisState =
  | { status: "idle" }
  | { status: "preparing" | "running"; startedAt: number }
  | { status: "done"; result: DetectorResult; roundTripMs: number }
  | { status: "error"; message: string };
type RecState = "idle" | "requesting" | "recording" | "denied" | "unsupported" | "error";

const STORAGE_KEY = "clonetrap.detectorEndpoint";
const envEndpoint = (import.meta.env.VITE_DETECTOR_URL as string | undefined) ?? "";

function storedEndpoint(): string | null {
  try {
    return localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

const verdictIcon = { human: ShieldCheck, synthetic: ShieldAlert, inconclusive: ShieldQuestion, unavailable: ShieldOff };
const verdictTone = { human: "mint", synthetic: "red", inconclusive: "amber", unavailable: "muted" };

export function AudioLab({ initialSample, active }: { initialSample: ScenarioId | null; active: boolean }) {
  const [source, setSource] = useState<Source>("sample");
  const [clip, setClip] = useState<Clip | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [consent, setConsent] = useState(false);
  const [analysis, setAnalysis] = useState<AnalysisState>({ status: "idle" });
  const fileInput = useRef<HTMLInputElement>(null);
  const abortRef = useRef<AbortController | null>(null);

  // Detection engine: in-browser AASIST by default, or an optional local server.
  const browserOk = browserEngineSupported();
  const [mode, setMode] = useState<"browser" | "server">(envEndpoint || !browserOk ? "server" : "browser");
  const [browserState, setBrowserState] = useState<"idle" | "loading" | "ready" | "error">("idle");
  const [browserError, setBrowserError] = useState<string | null>(null);
  const [endpointInput, setEndpointInput] = useState(envEndpoint || storedEndpoint() || "http://127.0.0.1:8787");
  const [engine, setEngine] = useState<DetectorEngine | null>(null);
  const [endpoint, setEndpoint] = useState<string | null>(null);
  const [detState, setDetState] = useState<"idle" | "checking" | "error">("idle");
  const [detError, setDetError] = useState<string | null>(null);

  const player = usePlayer(clip?.url ?? null, clip?.buffer ?? null);

  const connect = useCallback(async (raw: string) => {
    const url = normaliseEndpoint(raw);
    if (!url) {
      setDetState("error");
      setDetError("Enter a full http(s) URL, such as http://127.0.0.1:8787.");
      return;
    }
    setDetState("checking");
    setDetError(null);
    try {
      const ctrl = new AbortController();
      const t = setTimeout(() => ctrl.abort(), 6000);
      const eng = await checkDetector(url, ctrl.signal);
      clearTimeout(t);
      setEngine(eng);
      setEndpoint(url);
      setDetState("idle");
      try {
        localStorage.setItem(STORAGE_KEY, url);
      } catch {
        /* storage unavailable */
      }
    } catch (e) {
      setEngine(null);
      setEndpoint(null);
      setDetState("error");
      setDetError((e as Error).name === "AbortError" ? "The detector didn't answer within 6 seconds." : (e as Error).message);
    }
  }, []);

  useEffect(() => {
    if (mode === "server" && (envEndpoint || storedEndpoint())) void connect(envEndpoint || storedEndpoint()!);
  }, [mode, connect]);

  const warm = useCallback(async () => {
    setBrowserState("loading");
    setBrowserError(null);
    try {
      await warmBrowserEngine();
      setBrowserState("ready");
    } catch (e) {
      setBrowserState("error");
      setBrowserError((e as Error).message);
    }
  }, []);

  const disconnect = () => {
    setEngine(null);
    setEndpoint(null);
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      /* ignore */
    }
  };

  // Clip lifecycle
  const replaceClip = useCallback((next: Clip | null) => {
    abortRef.current?.abort();
    setAnalysis({ status: "idle" });
    setConsent(false);
    setClip((prev) => {
      if (prev?.revoke) URL.revokeObjectURL(prev.url);
      return next;
    });
  }, []);
  useEffect(() => () => abortRef.current?.abort(), []);

  const loadSample = useCallback(
    async (id: ScenarioId) => {
      const sc = scenarios[id];
      setLoading(true);
      setLoadError(null);
      try {
        const res = await fetch(sc.audio.src);
        if (!res.ok) throw new Error("The demo sample could not be loaded.");
        const data = await res.arrayBuffer();
        const buffer = await decodeAudio(data.slice(0));
        replaceClip({
          name: `${sc.client.name} · demo call`,
          origin: "sample",
          url: sc.audio.src,
          revoke: false,
          size: data.byteLength,
          type: "audio/wav",
          buffer,
          knownLabel: sc.knownLabel,
          sampleId: id,
        });
      } catch (e) {
        setLoadError((e as Error).message);
      } finally {
        setLoading(false);
      }
    },
    [replaceClip],
  );

  useEffect(() => {
    if (initialSample) void loadSample(initialSample);
  }, [initialSample, loadSample]);

  const loadBlob = useCallback(
    async (blob: Blob, name: string, origin: Source) => {
      setLoadError(null);
      const problem = origin === "upload" ? checkFile({ name, size: blob.size, type: blob.type }) : null;
      if (problem) return setLoadError(problem);
      setLoading(true);
      try {
        const buffer = await decodeAudio(await blob.arrayBuffer());
        const tooLong = checkDuration(buffer.duration);
        if (tooLong) throw new Error(tooLong);
        replaceClip({ name, origin, url: URL.createObjectURL(blob), revoke: true, size: blob.size, type: blob.type || "unknown", buffer });
      } catch (e) {
        setLoadError((e as Error).message);
      } finally {
        setLoading(false);
      }
    },
    [replaceClip],
  );

  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    setDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) void loadBlob(file, file.name, "upload");
  };

  // Recording
  const [rec, setRec] = useState<RecState>("idle");
  const [recSeconds, setRecSeconds] = useState(0);
  const [micAnalyser, setMicAnalyser] = useState<AnalyserNode | null>(null);
  const recorder = useRef<MediaRecorder | null>(null);
  const stream = useRef<MediaStream | null>(null);
  const recTimer = useRef<number | null>(null);

  const stopStream = () => {
    stream.current?.getTracks().forEach((t) => t.stop());
    stream.current = null;
    setMicAnalyser(null);
    if (recTimer.current) window.clearInterval(recTimer.current);
    recTimer.current = null;
  };
  useEffect(() => () => {
    if (recorder.current?.state === "recording") recorder.current.stop();
    stopStream();
  }, []);

  const startRecording = async () => {
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") return setRec("unsupported");
    setRec("requesting");
    setLoadError(null);
    try {
      const s = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: true } });
      stream.current = s;
      const ctx = getAudioContext();
      if (ctx.state === "suspended") await ctx.resume();
      const an = ctx.createAnalyser();
      an.fftSize = 2048;
      ctx.createMediaStreamSource(s).connect(an);
      setMicAnalyser(an);
      const mime = ["audio/webm;codecs=opus", "audio/mp4", "audio/ogg;codecs=opus", "audio/webm"].find((m) => MediaRecorder.isTypeSupported(m));
      const mr = new MediaRecorder(s, mime ? { mimeType: mime } : undefined);
      const chunks: BlobPart[] = [];
      mr.ondataavailable = (ev) => ev.data.size && chunks.push(ev.data);
      mr.onstop = () => {
        stopStream();
        setRec("idle");
        const blob = new Blob(chunks, { type: mr.mimeType || "audio/webm" });
        void loadBlob(blob, `Microphone recording (${new Date().toLocaleTimeString()})`, "record");
      };
      recorder.current = mr;
      mr.start();
      const started = performance.now();
      setRecSeconds(0);
      setRec("recording");
      recTimer.current = window.setInterval(() => {
        const secs = (performance.now() - started) / 1000;
        setRecSeconds(secs);
        if (secs >= AUDIO_LIMITS.maxRecordSeconds && mr.state === "recording") mr.stop();
      }, 200);
    } catch (e) {
      stopStream();
      setRec((e as Error).name === "NotAllowedError" ? "denied" : "error");
    }
  };
  const stopRecording = () => recorder.current?.state === "recording" && recorder.current.stop();
  const { pause } = player;
  useEffect(() => {
    if (!active) {
      pause();
      if (recorder.current?.state === "recording") recorder.current.stop();
    }
  }, [active, pause]);

  // Analysis
  const engineReady = mode === "browser" ? browserOk && browserState !== "error" : !!endpoint;
  const activeEngine = mode === "browser" ? (browserOk ? browserEngine : null) : engine;
  const canAnalyse = !!clip && engineReady && (clip.origin === "sample" || consent) && analysis.status !== "preparing" && analysis.status !== "running";

  // Fetch the in-browser model as soon as there is audio to analyse, so the first click is quick.
  useEffect(() => {
    if (clip && active && mode === "browser" && browserOk && browserState === "idle") void warm();
  }, [clip, active, mode, browserOk, browserState, warm]);

  const switchMode = (next: "browser" | "server") => {
    setMode(next);
    setAnalysis({ status: "idle" });
  };

  const analyse = async () => {
    if (!clip || !engineReady) return;
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    const timeout = setTimeout(() => ctrl.abort(), 90_000);
    const t0 = performance.now();
    try {
      setAnalysis({ status: "preparing", startedAt: t0 });
      const samples = (await toMono16k(clip.buffer)).slice();
      setAnalysis({ status: "running", startedAt: t0 });
      const result =
        mode === "browser"
          ? await analyseInBrowser(samples, ctrl.signal)
          : await analyseWithDetector(endpoint!, encodeWav(samples, 16_000), ctrl.signal);
      if (mode === "browser") setBrowserState("ready");
      setAnalysis({ status: "done", result, roundTripMs: Math.round(performance.now() - t0) });
    } catch (e) {
      const aborted = (e as Error).name === "AbortError";
      setAnalysis(aborted ? { status: "error", message: "Analysis was cancelled or timed out." } : { status: "error", message: (e as Error).message });
    } finally {
      clearTimeout(timeout);
    }
  };

  const resetLab = () => {
    if (recorder.current?.state === "recording") recorder.current.stop();
    replaceClip(null);
    setLoadError(null);
  };

  const result = analysis.status === "done" ? analysis.result : null;
  const verdictKey = result ? result.verdict : !engineReady ? "unavailable" : null;
  const sampleMismatch = result && clip?.knownLabel && clip.knownLabel !== "inconclusive" && result.verdict !== clip.knownLabel;

  return (
    <section className="view audio-lab" aria-labelledby="lab-title">
      <div className="view-head">
        <div>
          <p className="eyebrow">Audio Lab</p>
          <h1 id="lab-title">Bring your own audio.</h1>
          <p className="lede">
            Play a demo call, upload a file or record your voice. Every waveform here is drawn from the real samples. Analysis runs an
            open-source detector inside your browser, so the audio never leaves this device.
          </p>
        </div>
        <span className="lab-badge real">
          <Cpu size={15} /> Real audio processing
        </span>
      </div>

      <div className="lab-grid">
        <div className="lab-main">
          <div className="panel">
            <div className="segmented" role="tablist" aria-label="Audio source">
              {(
                [
                  ["sample", "Demo sample", FileAudio],
                  ["upload", "Upload file", Upload],
                  ["record", "Record voice", Mic],
                ] as const
              ).map(([id, label, Icon]) => (
                <button key={id} role="tab" aria-selected={source === id} className={source === id ? "active" : ""} onClick={() => setSource(id)}>
                  <Icon size={16} /> {label}
                </button>
              ))}
            </div>

            {source === "sample" && (
              <div className="sample-list">
                {scenarioOrder.map((id) => (
                  <button
                    key={id}
                    className={`sample ${clip?.sampleId === id ? "selected" : ""}`}
                    onClick={() => loadSample(id)}
                    disabled={loading}
                  >
                    <Play size={15} />
                    <span>
                      <strong>{scenarios[id].client.name}</strong>
                      <small>{scenarios[id].tab} · demo call</small>
                    </span>
                  </button>
                ))}
              </div>
            )}

            {source === "upload" && (
              <div
                className={`dropzone ${dragging ? "dragging" : ""}`}
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragging(true);
                }}
                onDragLeave={() => setDragging(false)}
                onDrop={onDrop}
              >
                <Upload size={26} />
                <p>
                  <strong>Drop an audio file here</strong>
                  <br />
                  WAV, MP3, M4A or OGG · up to {formatBytes(AUDIO_LIMITS.maxBytes)} and {AUDIO_LIMITS.maxSeconds} s
                </p>
                <button className="button secondary" onClick={() => fileInput.current?.click()} disabled={loading}>
                  Choose file
                </button>
                <input
                  ref={fileInput}
                  type="file"
                  accept={ACCEPT_ATTR}
                  hidden
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) void loadBlob(f, f.name, "upload");
                    e.target.value = "";
                  }}
                />
              </div>
            )}

            {source === "record" && (
              <div className="recorder">
                <LiveScope analyser={micAnalyser} active={rec === "recording"} label="Live microphone level" />
                <div className="rec-row">
                  {rec === "recording" ? (
                    <button className="button danger" onClick={stopRecording}>
                      <Square size={15} fill="currentColor" /> Stop
                    </button>
                  ) : (
                    <button className="button primary" onClick={startRecording} disabled={rec === "requesting" || loading}>
                      <Mic size={16} /> {clip?.origin === "record" ? "Record again" : "Record"}
                    </button>
                  )}
                  <span className={`rec-timer ${rec === "recording" ? "on" : ""}`}>
                    <span className="dot" /> {formatTime(rec === "recording" ? recSeconds : 0)} / {formatTime(AUDIO_LIMITS.maxRecordSeconds)}
                  </span>
                  {clip?.origin === "record" && rec !== "recording" && (
                    <>
                      <button className="button secondary" onClick={player.restart}>
                        <RotateCcw size={15} /> Replay
                      </button>
                      <button className="button secondary" onClick={() => replaceClip(null)}>
                        <Trash2 size={15} /> Delete
                      </button>
                    </>
                  )}
                </div>
                <p className="hint">
                  {rec === "requesting"
                    ? "Waiting for microphone permission…"
                    : rec === "denied"
                      ? "Microphone access was blocked. Allow it in your browser's site settings, then try again."
                      : rec === "unsupported"
                        ? "This browser doesn't support microphone recording. Upload a file instead."
                        : rec === "error"
                          ? "No microphone could be opened."
                          : "Record only your own voice, or someone who has agreed. The recording stays in this tab's memory."}
                </p>
              </div>
            )}

            {loading && (
              <p className="hint">
                <Loader2 size={14} className="spin" /> Decoding audio…
              </p>
            )}
            {loadError && (
              <p className="error-line" role="alert">
                <AlertTriangle size={15} /> {loadError}
              </p>
            )}
          </div>

          <div className="panel clip-panel">
            {clip ? (
              <>
                <div className="clip-head">
                  <div>
                    <p className="panel-label">Loaded audio</p>
                    <h3>{clip.name}</h3>
                  </div>
                  <button className="icon-button" onClick={() => replaceClip(null)} aria-label="Remove audio">
                    <X size={17} />
                  </button>
                </div>
                <Waveform
                  peaks={player.peaks}
                  progress={player.duration ? player.current / player.duration : 0}
                  onSeek={player.seek}
                  label="Waveform of the loaded audio. Use arrow keys to seek."
                />
                <LiveScope analyser={player.analyser} active={player.playing} label="Live playback signal" />
                <PlayerControls player={player} label="loaded audio" />
                {player.error && <p className="error-line">{player.error}</p>}
                <dl className="file-info">
                  <div>
                    <dt>Duration</dt>
                    <dd>{clip.buffer.duration.toFixed(1)} s</dd>
                  </div>
                  <div>
                    <dt>Size</dt>
                    <dd>{formatBytes(clip.size)}</dd>
                  </div>
                  <div>
                    <dt>Format</dt>
                    <dd>{clip.type.replace("audio/", "").split(";")[0] || "unknown"}</dd>
                  </div>
                  <div>
                    <dt>Decoded</dt>
                    <dd>
                      {(clip.buffer.sampleRate / 1000).toFixed(1)} kHz · {clip.buffer.numberOfChannels === 1 ? "mono" : `${clip.buffer.numberOfChannels} ch`}
                    </dd>
                  </div>
                </dl>
              </>
            ) : (
              <div className="empty">
                <FileAudio size={28} />
                <p>Choose a demo sample, upload a file or record your voice to begin.</p>
              </div>
            )}
          </div>
        </div>

        <div className="lab-side">
          <div className="panel detector">
            <p className="panel-label">Detection engine</p>
            <div className="segmented small" role="tablist" aria-label="Detection engine">
              <button role="tab" aria-selected={mode === "browser"} className={mode === "browser" ? "active" : ""} onClick={() => switchMode("browser")} disabled={!browserOk}>
                In this browser
              </button>
              <button role="tab" aria-selected={mode === "server"} className={mode === "server" ? "active" : ""} onClick={() => switchMode("server")}>
                Local server
              </button>
            </div>
            {mode === "browser" ? (
              browserOk ? (
                <div className={`engine ${browserState === "error" ? "" : "connected"}`}>
                  {browserState === "error" ? <ShieldOff size={18} /> : browserState === "loading" ? <Loader2 size={18} className="spin" /> : <CheckCircle2 size={18} />}
                  <div>
                    <strong>{browserEngine.name}</strong>
                    <small>
                      {browserEngine.licence} · trained on {browserEngine.training_data}
                    </small>
                    <small>
                      {browserState === "ready"
                        ? "Model loaded. Runs on this device; audio is never uploaded."
                        : browserState === "loading"
                          ? "Downloading the model and runtime (up to 17 MB, once)…"
                          : browserState === "error"
                            ? browserError
                            : "Downloads up to 17 MB on first use, then runs on this device."}
                    </small>
                    <small className="not-nc">Open-source alternative. This is not Neural Defend's NeuroCall engine.</small>
                    {browserState === "error" && (
                      <button className="link-button" onClick={warm}>
                        Try again
                      </button>
                    )}
                  </div>
                </div>
              ) : (
                <div className="engine">
                  <ShieldOff size={18} />
                  <div>
                    <strong>Not supported in this browser</strong>
                    <small>WebAssembly or Web Workers are unavailable. Use a local server instead.</small>
                  </div>
                </div>
              )
            ) : activeEngine ? (
              <div className="engine connected">
                <CheckCircle2 size={18} />
                <div>
                  <strong>{activeEngine.name}</strong>
                  <small>
                    {activeEngine.licence} · trained on {activeEngine.training_data}
                  </small>
                  {!activeEngine.is_neurocall && <small className="not-nc">Open-source alternative. This is not Neural Defend's NeuroCall engine.</small>}
                  <button className="link-button" onClick={disconnect}>
                    Disconnect
                  </button>
                </div>
              </div>
            ) : (
              <>
                <div className="engine">
                  <ShieldOff size={18} />
                  <div>
                    <strong>No server connected</strong>
                    <small>Start detector/server.py (see the README), then connect. Audio is sent to that server for analysis.</small>
                  </div>
                </div>
                <label className="field">
                  <span>Detector endpoint</span>
                  <input value={endpointInput} onChange={(e) => setEndpointInput(e.target.value)} spellCheck={false} />
                </label>
                <button className="button secondary full" onClick={() => connect(endpointInput)} disabled={detState === "checking"}>
                  {detState === "checking" ? <Loader2 size={15} className="spin" /> : <PlugZap size={15} />} Connect
                </button>
                {detError && (
                  <p className="error-line" role="alert">
                    {detError}
                  </p>
                )}
              </>
            )}
          </div>

          <div className="panel analyse">
            {clip && clip.origin !== "sample" && (
              <label className="consent">
                <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
                <span>I own this audio or have permission to analyse it. It isn't a recording of someone who hasn't agreed.</span>
              </label>
            )}
            <button className="button primary full" disabled={!canAnalyse} onClick={analyse}>
              {analysis.status === "preparing" || analysis.status === "running" ? <Loader2 size={17} className="spin" /> : <Cpu size={17} />}
              Analyse audio
            </button>
            {!clip ? (
              <p className="hint">Load audio first.</p>
            ) : !engineReady ? (
              <p className="hint">{mode === "server" ? "Connect a detector server to enable analysis." : "The in-browser detector isn't available."}</p>
            ) : clip.origin !== "sample" && !consent ? (
              <p className="hint">Confirm you're allowed to analyse this audio.</p>
            ) : null}

            {(analysis.status === "preparing" || analysis.status === "running") && (
              <div className="progress" role="status">
                <ol>
                  <li className={analysis.status === "preparing" ? "now" : "done"}>Convert to 16 kHz mono in your browser</li>
                  <li className={analysis.status === "running" ? "now" : ""}>
                    {mode === "browser"
                      ? browserState === "ready"
                        ? "Run the model on this device"
                        : "Download the model, then run it on this device"
                      : "Send to the detector server and run the model"}
                  </li>
                  <li>Show result</li>
                </ol>
                <div className="meter indeterminate">
                  <span />
                </div>
                <button className="link-button" onClick={() => abortRef.current?.abort()}>
                  Cancel
                </button>
              </div>
            )}
            {analysis.status === "error" && (
              <p className="error-line" role="alert">
                <AlertTriangle size={15} /> {analysis.message}
              </p>
            )}

            {verdictKey && (
              <div className={`verdict v-${verdictTone[verdictKey]}`} aria-live="polite">
                {(() => {
                  const Icon = verdictIcon[verdictKey];
                  return <Icon size={26} />;
                })()}
                <div>
                  <strong>{verdictCopy[verdictKey].title}</strong>
                  <p>{verdictCopy[verdictKey].action}</p>
                </div>
              </div>
            )}

            {result && analysis.status === "done" && (
              <>
                <dl className="result-facts">
                  {result.spoofProbability !== null && (
                    <div>
                      <dt>Model spoof score</dt>
                      <dd>{result.spoofProbability.toFixed(3)}</dd>
                    </div>
                  )}
                  <div>
                    <dt>Processing</dt>
                    <dd>
                      {result.processingMs} ms model · {analysis.roundTripMs} ms total
                    </dd>
                  </div>
                  <div>
                    <dt>Engine</dt>
                    <dd>{result.engine.name}</dd>
                  </div>
                  <div>
                    <dt>Audio analysed</dt>
                    <dd>
                      {result.durationSeconds.toFixed(1)} s ({result.activeSeconds.toFixed(1)} s audible)
                    </dd>
                  </div>
                </dl>
                {result.windows.length > 0 && (
                  <div className="windows">
                    <span className="panel-label">Score per ~4 s window</span>
                    <div className="window-bars">
                      {result.windows.map((w) => (
                        <span
                          key={w.start}
                          className={w.spoof >= 0.7 ? "hi" : w.spoof <= 0.3 ? "lo" : "mid"}
                          style={{ height: `${Math.max(6, w.spoof * 100)}%` }}
                          title={`From ${w.start.toFixed(1)} s: ${w.spoof.toFixed(3)}`}
                        />
                      ))}
                    </div>
                  </div>
                )}
                {result.detail && <p className="hint">{result.detail}</p>}
                <p className="explain">
                  The spoof score is the model's average softmax output for the “spoof” class across windows. It is uncalibrated: it is not
                  a probability that the caller is a fraudster. CloneTrap labels ≥ {result.thresholds?.synthetic_at ?? 0.7} as potential
                  synthetic speech, ≤ {result.thresholds?.human_at ?? 0.3} as human-like, and anything mixed as inconclusive.
                </p>
                {clip?.knownLabel && (
                  <p className={`known ${sampleMismatch ? "mismatch" : ""}`}>
                    <Info size={14} />
                    <span>
                    Known demo label: <strong>{knownLabelText[clip.knownLabel]}</strong>.{" "}
                    {sampleMismatch
                      ? "The model disagrees. Open-source detectors trained on 2019 studio data often misjudge phone-quality or modern audio."
                      : clip.knownLabel === "inconclusive"
                        ? "This is a genuine voice on a degraded line. Any confident verdict here should be treated with caution."
                        : "The model agrees on this clip."}
                    </span>
                  </p>
                )}
              </>
            )}

            <p className="scope-note">
              <Info size={14} /> Offline file check only. This is not live-call detection and does not show a NeuroCall integration.
            </p>
            {clip && (
              <button className="link-button" onClick={resetLab}>
                <RotateCcw size={14} /> Reset and try another sample
              </button>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
