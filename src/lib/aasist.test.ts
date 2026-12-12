import { describe, expect, it } from "vitest";
import { activeSeconds, analyseSamples, decide, makeWindows, spoofProbability, WINDOW } from "./aasist";
import { parseAnalysis } from "./audio";

describe("AASIST pre/post-processing (parity with detector/server.py)", () => {
  it("windows long audio with 50% overlap plus a tail window", () => {
    expect(makeWindows(new Float32Array(200_000)).starts).toEqual([0, 32300, 64600, 96900, 129200, 135400]);
  });

  it("repeat-pads short audio to one full window", () => {
    const { starts, chunks } = makeWindows(new Float32Array([1, 2, 3]));
    expect(starts).toEqual([0]);
    expect(chunks[0].length).toBe(WINDOW);
    expect(Array.from(chunks[0].slice(0, 7))).toEqual([1, 2, 3, 1, 2, 3, 1]);
  });

  it("measures audible seconds like the server", () => {
    const a = new Float32Array(32_000);
    a.fill(0.1, 8_000, 24_320);
    expect(activeSeconds(a)).toBeCloseTo(1.02, 5);
  });

  it("uses index 0 as spoof and index 1 as bona fide", () => {
    expect(spoofProbability([5, -5])).toBeGreaterThan(0.99);
    expect(spoofProbability([-5, 5])).toBeLessThan(0.01);
    expect(spoofProbability([0, 0])).toBeCloseTo(0.5);
  });

  it("applies the documented decision bands", () => {
    expect(decide([0.9, 0.95, 0.8])).toBe("synthetic");
    expect(decide([0.1, 0.2, 0.05])).toBe("human");
    expect(decide([0.9, 0.1])).toBe("inconclusive");
    expect(decide([0.9, 0.3, 0.72])).toBe("inconclusive"); // mean 0.64: borderline
  });

  it("returns inconclusive without running the model on near-silent audio", async () => {
    let calls = 0;
    const r = await analyseSamples(new Float32Array(48_000), async () => {
      calls++;
      return [0, 0];
    });
    expect(calls).toBe(0);
    expect(parseAnalysis(r).verdict).toBe("inconclusive");
  });

  it("produces a response the shared parser accepts, from real model outputs only", async () => {
    const audio = new Float32Array(100_000).map((_, i) => 0.2 * Math.sin(i / 7));
    const r = parseAnalysis(await analyseSamples(audio, async () => [3, -3]));
    expect(r.verdict).toBe("synthetic");
    expect(r.windows.length).toBe(3);
    expect(r.engine.is_neurocall).toBe(false);
  });
});
