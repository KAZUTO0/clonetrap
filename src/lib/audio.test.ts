import { describe, expect, it } from "vitest";
import { checkDuration, checkFile, computePeaks, encodeWav, normaliseEndpoint, parseAnalysis, parseHealth } from "./audio";

const engine = { id: "x", name: "AASIST", source: "", licence: "MIT", training_data: "", input: "", is_neurocall: false };

describe("audio helpers", () => {
  it("encodes a valid 16-bit mono WAV header", () => {
    const wav = encodeWav(new Float32Array([0, 1, -1, 0.5]), 16_000);
    const v = new DataView(wav);
    expect(wav.byteLength).toBe(44 + 8);
    expect(String.fromCharCode(...new Uint8Array(wav, 0, 4))).toBe("RIFF");
    expect(v.getUint32(24, true)).toBe(16_000);
    expect(v.getInt16(46, true)).toBe(32767);
    expect(v.getInt16(48, true)).toBe(-32768);
  });

  it("computes peaks from the real samples", () => {
    const peaks = computePeaks([new Float32Array([0, 0.2, -0.9, 0.1, 0, 0.3])], 3);
    expect(peaks.map((p) => +p.toFixed(2))).toEqual([0.2, 0.9, 0.3]);
    expect(computePeaks([new Float32Array(0)], 10)).toEqual([]);
  });

  it("validates files and durations", () => {
    expect(checkFile({ name: "a.mp3", size: 100, type: "audio/mpeg" })).toBeNull();
    expect(checkFile({ name: "a.m4a", size: 100, type: "" })).toBeNull();
    expect(checkFile({ name: "a.pdf", size: 100, type: "application/pdf" })).toMatch(/audio file/);
    expect(checkFile({ name: "a.wav", size: 11 * 1024 * 1024, type: "audio/wav" })).toMatch(/limit/);
    expect(checkDuration(61)).toMatch(/limit/);
    expect(checkDuration(0.2)).toMatch(/shorter/);
    expect(checkDuration(10)).toBeNull();
  });

  it("normalises detector endpoints", () => {
    expect(normaliseEndpoint(" http://127.0.0.1:8787/ ")).toBe("http://127.0.0.1:8787");
    expect(normaliseEndpoint("ftp://x")).toBeNull();
    expect(normaliseEndpoint("not a url")).toBeNull();
  });
});

describe("detector responses", () => {
  it("parses a valid analysis", () => {
    const r = parseAnalysis({
      engine,
      verdict: "synthetic",
      reason: "model_score",
      spoof_probability: 0.93,
      duration_seconds: 5,
      active_audio_seconds: 4,
      windows: [{ start_seconds: 0, spoof_probability: 0.93 }],
      processing_ms: 120,
    });
    expect(r.verdict).toBe("synthetic");
    expect(r.windows).toEqual([{ start: 0, spoof: 0.93 }]);
  });

  it("rejects malformed responses instead of inventing values", () => {
    expect(() => parseAnalysis({ engine, verdict: "fake" })).toThrow();
    expect(() => parseAnalysis({ verdict: "human" })).toThrow();
    expect(() => parseAnalysis({ engine, verdict: "human", spoof_probability: 4 })).toThrow();
    expect(() => parseHealth({ status: "ok" })).toThrow();
    expect(parseHealth({ status: "ok", engine }).is_neurocall).toBe(false);
  });
});
