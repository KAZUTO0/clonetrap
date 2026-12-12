/// <reference lib="webworker" />
import * as ort from "onnxruntime-web/wasm";
import { analyseSamples, WINDOW } from "./aasist";

/** `base` is the app's absolute base URL, resolved on the page (the worker lives under /assets/). */
export type WorkerRequest = { id: number; base: string; type: "load" } | { id: number; base: string; type: "analyse"; audio: Float32Array };
export type WorkerResponse =
  | { id: number; ok: true; result?: Record<string, unknown> }
  | { id: number; ok: false; error: string };

ort.env.wasm.numThreads = 1; // GitHub Pages is not cross-origin isolated, so no SharedArrayBuffer threads.

let session: Promise<ort.InferenceSession> | null = null;
function load(base: string) {
  session ??= ort.InferenceSession.create(new URL("models/aasist.onnx", base).href, {
    executionProviders: ["wasm"],
    graphOptimizationLevel: "all",
  }).catch((e) => {
    session = null;
    throw e;
  });
  return session;
}

self.onmessage = async (e: MessageEvent<WorkerRequest>) => {
  const msg = e.data;
  try {
    const s = await load(msg.base);
    if (msg.type === "load") return self.postMessage({ id: msg.id, ok: true } satisfies WorkerResponse);
    const result = await analyseSamples(msg.audio, async (chunk) => {
      const out = await s.run({ [s.inputNames[0]]: new ort.Tensor("float32", chunk, [1, WINDOW]) });
      const data = out[s.outputNames[0]].data as Float32Array;
      return [data[0], data[1]];
    });
    self.postMessage({ id: msg.id, ok: true, result } satisfies WorkerResponse);
  } catch (err) {
    self.postMessage({ id: msg.id, ok: false, error: (err as Error)?.message ?? String(err) } satisfies WorkerResponse);
  }
};
