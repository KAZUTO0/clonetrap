/**
 * Pre- and post-processing for the AASIST anti-spoofing model, mirroring detector/server.py
 * exactly so the in-browser engine and the Python service give the same verdicts.
 */

export const SAMPLE_RATE = 16_000;
export const WINDOW = 64_600; // ~4.04 s, official AASIST input length
export const HOP = WINDOW / 2;
export const MIN_ACTIVE_SECONDS = 1.0;
export const SYNTHETIC_AT = 0.7;
export const HUMAN_AT = 0.3;

export const BROWSER_ENGINE = {
  id: "aasist-asvspoof2019-la-onnx",
  name: "AASIST (open-source research model), in your browser",
  source: "https://github.com/clovaai/aasist",
  licence: "MIT (Copyright 2021-present NAVER Corp.)",
  training_data: "ASVspoof 2019 Logical Access (studio-quality English TTS/VC attacks, 2019)",
  input: "16 kHz mono waveform, 64,600-sample (~4 s) windows",
  is_neurocall: false,
} as const;

/** Seconds of audio louder than -45 dBFS, measured in 20 ms frames. */
export function activeSeconds(audio: Float32Array): number {
  const frame = SAMPLE_RATE / 50;
  const frames = Math.floor(audio.length / frame);
  let active = 0;
  for (let f = 0; f < frames; f++) {
    let sum = 0;
    for (let i = f * frame; i < (f + 1) * frame; i++) sum += audio[i] * audio[i];
    const rms = Math.sqrt(sum / frame + 1e-12);
    if (20 * Math.log10(rms) > -45) active++;
  }
  return (active * frame) / SAMPLE_RATE;
}

/** 50%-overlapping windows; short audio is repeat-padded like the official data_utils.pad. */
export function makeWindows(audio: Float32Array): { starts: number[]; chunks: Float32Array[] } {
  if (audio.length === 0) return { starts: [], chunks: [] };
  if (audio.length < WINDOW) {
    const chunk = new Float32Array(WINDOW);
    for (let i = 0; i < WINDOW; i++) chunk[i] = audio[i % audio.length];
    return { starts: [0], chunks: [chunk] };
  }
  const starts: number[] = [];
  for (let s = 0; s + WINDOW <= audio.length; s += HOP) starts.push(s);
  if (starts[starts.length - 1] + WINDOW < audio.length) starts.push(audio.length - WINDOW);
  return { starts, chunks: starts.map((s) => audio.slice(s, s + WINDOW)) };
}

/** Softmax over [spoof, bonafide] logits; returns the spoof probability (index 0). */
export function spoofProbability(logits: ArrayLike<number>): number {
  const m = Math.max(logits[0], logits[1]);
  const e0 = Math.exp(logits[0] - m);
  const e1 = Math.exp(logits[1] - m);
  return e0 / (e0 + e1);
}

export function decide(spoof: number[]): "synthetic" | "human" | "inconclusive" {
  const mean = spoof.reduce((a, b) => a + b, 0) / spoof.length;
  const share = spoof.filter((p) => p > 0.5).length / spoof.length;
  if (mean >= SYNTHETIC_AT && share >= 0.6) return "synthetic";
  if (mean <= HUMAN_AT && share <= 0.4) return "human";
  return "inconclusive";
}

const round = (n: number, d: number) => Math.round(n * 10 ** d) / 10 ** d;

/** Builds the same JSON shape the Python service returns, so parseAnalysis validates both. */
export async function analyseSamples(
  audio: Float32Array,
  infer: (chunk: Float32Array) => Promise<[number, number]>,
  now: () => number = () => performance.now(),
): Promise<Record<string, unknown>> {
  const t0 = now();
  const duration = audio.length / SAMPLE_RATE;
  const speech = activeSeconds(audio);
  const base = { engine: BROWSER_ENGINE, duration_seconds: round(duration, 2), active_audio_seconds: round(speech, 2) };
  if (speech < MIN_ACTIVE_SECONDS) {
    return {
      ...base,
      verdict: "inconclusive",
      reason: "insufficient_audio",
      detail: "Less than one second of audible signal was found.",
      windows: [],
      spoof_probability: null,
      processing_ms: Math.round(now() - t0),
    };
  }
  const { starts, chunks } = makeWindows(audio);
  const spoof: number[] = [];
  let bonafide = 0;
  for (const chunk of chunks) {
    const logits = await infer(chunk);
    spoof.push(spoofProbability(logits));
    bonafide += logits[1];
  }
  const verdict = decide(spoof);
  return {
    ...base,
    verdict,
    reason: verdict === "inconclusive" ? "mixed_or_borderline_scores" : "model_score",
    spoof_probability: round(spoof.reduce((a, b) => a + b, 0) / spoof.length, 4),
    bonafide_score: round(bonafide / chunks.length, 4),
    windows: starts.map((s, i) => ({ start_seconds: round(s / SAMPLE_RATE, 2), spoof_probability: round(spoof[i], 4) })),
    thresholds: { synthetic_at: SYNTHETIC_AT, human_at: HUMAN_AT },
    processing_ms: Math.round(now() - t0),
  };
}
