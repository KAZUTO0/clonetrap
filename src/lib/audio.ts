import type { WorkerRequest, WorkerResponse } from "./detector.worker";
import { BROWSER_ENGINE } from "./aasist";

export const AUDIO_LIMITS = Object.freeze({
  maxBytes: 10 * 1024 * 1024,
  maxSeconds: 60,
  minSeconds: 0.5,
  maxRecordSeconds: 30,
});

export const ACCEPTED_EXTENSIONS = [".wav", ".mp3", ".m4a", ".ogg", ".oga", ".webm", ".aac", ".flac"];
export const ACCEPT_ATTR = "audio/*," + ACCEPTED_EXTENSIONS.join(",");

/** Cheap pre-decode check. Decoding itself decides whether the browser supports the codec. */
export function checkFile(file: { name: string; size: number; type: string }): string | null {
  if (file.size === 0) return "This file is empty.";
  if (file.size > AUDIO_LIMITS.maxBytes) return `This file is ${formatBytes(file.size)}. The limit is ${formatBytes(AUDIO_LIMITS.maxBytes)}.`;
  const ext = file.name.includes(".") ? file.name.slice(file.name.lastIndexOf(".")).toLowerCase() : "";
  if (!file.type.startsWith("audio/") && !(file.type === "video/webm" || file.type === "video/mp4") && !ACCEPTED_EXTENSIONS.includes(ext))
    return "Choose an audio file (WAV, MP3, M4A or OGG).";
  return null;
}

export function checkDuration(seconds: number): string | null {
  if (!Number.isFinite(seconds) || seconds < AUDIO_LIMITS.minSeconds) return "The audio is shorter than half a second.";
  if (seconds > AUDIO_LIMITS.maxSeconds) return `The audio is ${formatTime(seconds)} long. The limit is ${AUDIO_LIMITS.maxSeconds} seconds.`;
  return null;
}

/** Peak amplitude per bucket across all channels, 0..1. Represents the real signal. */
export function computePeaks(channels: ArrayLike<number>[], buckets: number): number[] {
  const length = channels[0]?.length ?? 0;
  if (!length || buckets <= 0) return [];
  const size = length / buckets;
  const peaks = new Array<number>(buckets).fill(0);
  for (let b = 0; b < buckets; b++) {
    const start = Math.floor(b * size);
    const end = Math.max(start + 1, Math.floor((b + 1) * size));
    let max = 0;
    for (const ch of channels) {
      for (let i = start; i < end && i < length; i++) {
        const v = Math.abs(ch[i]);
        if (v > max) max = v;
      }
    }
    peaks[b] = Math.min(1, max);
  }
  return peaks;
}

export function encodeWav(samples: Float32Array, sampleRate: number): ArrayBuffer {
  const buffer = new ArrayBuffer(44 + samples.length * 2);
  const view = new DataView(buffer);
  const write = (offset: number, text: string) => {
    for (let i = 0; i < text.length; i++) view.setUint8(offset + i, text.charCodeAt(i));
  };
  write(0, "RIFF");
  view.setUint32(4, 36 + samples.length * 2, true);
  write(8, "WAVE");
  write(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  write(36, "data");
  view.setUint32(40, samples.length * 2, true);
  for (let i = 0; i < samples.length; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(44 + i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true);
  }
  return buffer;
}

/** Downmix and resample to 16 kHz mono, the input format of the open-source detector. */
export async function toMono16k(buffer: AudioBuffer): Promise<Float32Array> {
  const rate = 16_000;
  const ctx = new OfflineAudioContext(1, Math.max(1, Math.ceil(buffer.duration * rate)), rate);
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  src.connect(ctx.destination);
  src.start();
  const rendered = await ctx.startRendering();
  return rendered.getChannelData(0);
}

let sharedContext: AudioContext | null = null;
export function getAudioContext(): AudioContext {
  if (!sharedContext) sharedContext = new AudioContext();
  return sharedContext;
}

export async function decodeAudio(data: ArrayBuffer): Promise<AudioBuffer> {
  try {
    return await getAudioContext().decodeAudioData(data);
  } catch {
    throw new Error("This browser couldn't decode the audio. Try WAV or MP3.");
  }
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

export function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) seconds = 0;
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${String(s).padStart(2, "0")}`;
}

/* ---------- Detector client ---------- */

export type Verdict = "human" | "synthetic" | "inconclusive";

export interface DetectorEngine {
  id: string;
  name: string;
  source: string;
  licence: string;
  training_data: string;
  input: string;
  is_neurocall: boolean;
}

export interface DetectorResult {
  engine: DetectorEngine;
  verdict: Verdict;
  reason: string;
  detail?: string;
  durationSeconds: number;
  activeSeconds: number;
  spoofProbability: number | null;
  windows: Array<{ start: number; spoof: number }>;
  thresholds: { synthetic_at: number; human_at: number } | null;
  processingMs: number;
}

export function normaliseEndpoint(raw: string): string | null {
  const trimmed = raw.trim().replace(/\/+$/, "");
  if (!trimmed) return null;
  try {
    const url = new URL(trimmed);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    return url.toString().replace(/\/+$/, "");
  } catch {
    return null;
  }
}

function isEngine(v: unknown): v is DetectorEngine {
  const e = v as DetectorEngine;
  return !!e && typeof e.id === "string" && typeof e.name === "string" && typeof e.is_neurocall === "boolean";
}

export function parseHealth(json: unknown): DetectorEngine {
  const body = json as { status?: string; engine?: unknown };
  if (body?.status !== "ok" || !isEngine(body.engine)) throw new Error("The endpoint did not respond like a CloneTrap detector.");
  return body.engine;
}

/** Strictly validates a detector response; anything malformed is rejected, never filled in. */
export function parseAnalysis(json: unknown): DetectorResult {
  const r = json as Record<string, unknown>;
  const verdict = r?.verdict;
  if (verdict !== "human" && verdict !== "synthetic" && verdict !== "inconclusive") throw new Error("The detector returned an unrecognised verdict.");
  if (!isEngine(r.engine)) throw new Error("The detector response did not identify its engine.");
  const p = r.spoof_probability;
  if (p !== null && (typeof p !== "number" || p < 0 || p > 1)) throw new Error("The detector returned an invalid score.");
  const windows = Array.isArray(r.windows)
    ? (r.windows as Array<Record<string, unknown>>).map((w) => {
        if (typeof w.start_seconds !== "number" || typeof w.spoof_probability !== "number") throw new Error("Invalid window score.");
        return { start: w.start_seconds, spoof: w.spoof_probability };
      })
    : [];
  return {
    engine: r.engine,
    verdict,
    reason: String(r.reason ?? ""),
    detail: typeof r.detail === "string" ? r.detail : undefined,
    durationSeconds: Number(r.duration_seconds ?? 0),
    activeSeconds: Number(r.active_audio_seconds ?? 0),
    spoofProbability: p as number | null,
    windows,
    thresholds: (r.thresholds as DetectorResult["thresholds"]) ?? null,
    processingMs: Number(r.processing_ms ?? 0),
  };
}

export async function checkDetector(endpoint: string, signal?: AbortSignal): Promise<DetectorEngine> {
  let res: Response;
  try {
    res = await fetch(`${endpoint}/health`, { signal });
  } catch (e) {
    if ((e as Error).name === "AbortError") throw e;
    throw new Error("Couldn't reach the detector. Is it running, and does it allow this site's origin?");
  }
  if (!res.ok) throw new Error(`The detector answered with HTTP ${res.status}.`);
  return parseHealth(await res.json());
}

export async function analyseWithDetector(endpoint: string, wav: ArrayBuffer, signal?: AbortSignal): Promise<DetectorResult> {
  let res: Response;
  try {
    res = await fetch(`${endpoint}/analyze`, { method: "POST", headers: { "Content-Type": "audio/wav" }, body: wav, signal });
  } catch (e) {
    if ((e as Error).name === "AbortError") throw e;
    throw new Error("The detector could not be reached during analysis.");
  }
  const body = await res.json().catch(() => null);
  if (!res.ok) throw new Error((body as { error?: string })?.error ?? `The detector answered with HTTP ${res.status}.`);
  return parseAnalysis(body);
}

export const verdictCopy: Record<Verdict | "unavailable", { title: string; action: string }> = {
  human: {
    title: "Human-like audio: no elevated synthetic-speech signal",
    action: "Continue standard verification. A human-sounding voice is not proof of identity and never authorises a transaction on its own.",
  },
  synthetic: {
    title: "Potential synthetic speech",
    action: "Pause any sensitive request linked to this audio. Verify the person and the instruction through an independent, registered channel.",
  },
  inconclusive: {
    title: "Inconclusive result",
    action: "Treat the voice as unverified. Rely on call-back and documentary verification; consider re-checking with cleaner audio.",
  },
  unavailable: {
    title: "Analysis unavailable",
    action: "No detection engine is connected. Playback and waveform still work; authenticity has not been assessed.",
  },
};

/* ---------- In-browser engine (AASIST via ONNX Runtime Web, in a Web Worker) ---------- */

export const browserEngine: DetectorEngine = { ...BROWSER_ENGINE };

let worker: Worker | null = null;
let nextId = 1;
const pending = new Map<number, { resolve: (r: WorkerResponse) => void }>();

function getWorker(): Worker {
  if (!worker) {
    worker = new Worker(new URL("./detector.worker.ts", import.meta.url), { type: "module" });
    worker.onmessage = (e: MessageEvent<WorkerResponse>) => {
      pending.get(e.data.id)?.resolve(e.data);
      pending.delete(e.data.id);
    };
    worker.onerror = () => {
      for (const p of pending.values()) p.resolve({ id: 0, ok: false, error: "The in-browser detector stopped unexpectedly." });
      pending.clear();
      worker?.terminate();
      worker = null;
    };
  }
  return worker;
}

const appBase = () => new URL(import.meta.env.BASE_URL, document.baseURI).href;

function call(msg: { type: WorkerRequest["type"]; audio?: Float32Array }, signal?: AbortSignal): Promise<WorkerResponse> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(new DOMException("Aborted", "AbortError"));
    const id = nextId++;
    pending.set(id, { resolve });
    signal?.addEventListener(
      "abort",
      () => {
        // Inference can't be interrupted mid-run, so stop the worker; the next call starts a fresh one.
        pending.delete(id);
        worker?.terminate();
        worker = null;
        reject(new DOMException("Aborted", "AbortError"));
      },
      { once: true },
    );
    const w = getWorker();
    const req = { ...msg, id, base: appBase() } as WorkerRequest;
    if (msg.audio) w.postMessage(req, [msg.audio.buffer]);
    else w.postMessage(req);
  });
}

export function browserEngineSupported(): boolean {
  return typeof WebAssembly === "object" && typeof Worker === "function";
}

/** Downloads the runtime and model (once) so the first analysis is fast. */
export async function warmBrowserEngine(signal?: AbortSignal): Promise<void> {
  const res = await call({ type: "load" }, signal);
  if (!res.ok) throw new Error(`The in-browser detector couldn't load: ${res.error}`);
}

export async function analyseInBrowser(samples16k: Float32Array, signal?: AbortSignal): Promise<DetectorResult> {
  const dur = samples16k.length / 16_000;
  const tooLong = checkDuration(dur);
  if (tooLong) throw new Error(tooLong);
  const res = await call({ type: "analyse", audio: samples16k }, signal);
  if (!res.ok) throw new Error(`In-browser analysis failed: ${res.error}`);
  return parseAnalysis(res.result);
}
