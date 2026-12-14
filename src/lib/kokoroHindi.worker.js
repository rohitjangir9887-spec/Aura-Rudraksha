import * as ort from "onnxruntime-web/wasm";
import wasmUrl from "../../node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.wasm?url";
import wasmModule from "../../node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.mjs?url";
import { hindiPhonemes } from "./hindiPhonemes";

export const KOKORO_PRIMARY_VOICE_ID = "hm_psi";
const KOKORO_CACHE_NAME = "aura-kokoro-hindi-psi-v2";
const modelRoot = "https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX/resolve/1939ad2a8e416c0acfeecc08a694d14ef25f2231/";

ort.env.wasm.numThreads = 1;
ort.env.wasm.wasmPaths = { wasm: wasmUrl, mjs: wasmModule };
let engine;
let resolvedProvider = "wasm";

async function detectPreferredProvider() {
  try {
    const devMem = Number(self.navigator?.deviceMemory || 4);
    if (devMem <= 3) return "wasm";
    if (self.navigator?.gpu && typeof self.navigator.gpu.requestAdapter === "function") {
      const adapter = await self.navigator.gpu.requestAdapter().catch(() => null);
      if (adapter) return "webgpu";
    }
  } catch (_) {}
  return "wasm";
}

async function asset(file) {
  const url = modelRoot + file;
  const cache = await self.caches?.open(KOKORO_CACHE_NAME).catch(() => null);
  const hit = await cache?.match(url);
  if (hit) return hit;
  const response = await fetch(url, { signal: AbortSignal.timeout(180_000) });
  if (!response.ok) throw new Error("Voice asset unavailable");
  if (cache) void cache.put(url, response.clone()).catch(() => {});
  return response;
}

async function initialize() {
  const [model, tokenizer, voice, preferredProvider] = await Promise.all([
    asset("onnx/model_quantized.onnx").then(response => response.arrayBuffer()),
    asset("tokenizer.json").then(response => response.json()),
    asset(`voices/${KOKORO_PRIMARY_VOICE_ID}.bin`).then(response => response.arrayBuffer()),
    detectPreferredProvider()
  ]);

  let session;
  const bytes = new Uint8Array(model);
  if (preferredProvider === "webgpu") {
    try {
      session = await ort.InferenceSession.create(bytes, { executionProviders: ["webgpu", "wasm"] });
      resolvedProvider = "webgpu";
    } catch {
      session = await ort.InferenceSession.create(bytes, { executionProviders: ["wasm"] });
      resolvedProvider = "wasm";
    }
  } else {
    session = await ort.InferenceSession.create(bytes, { executionProviders: ["wasm"] });
    resolvedProvider = "wasm";
  }

  return { session, vocab: tokenizer.model.vocab, voice: new Float32Array(voice), provider: resolvedProvider };
}

self.onmessage = async ({ data }) => {
  const { id, text, speed = 0.96 } = data;
  try {
    const { session, vocab, voice, provider } = await (engine ||= initialize().catch(error => {
      engine = undefined;
      throw error;
    }));
    if (!text) return self.postMessage({ id, voiceId: KOKORO_PRIMARY_VOICE_ID, provider });
    const pronounced = hindiPhonemes(text);
    if (!pronounced) throw new Error("Hindi voice needs supported Hindi/Hinglish text");
    const phones = [...pronounced];
    const tokens = phones.filter(phone => Object.hasOwn(vocab, phone)).map(phone => vocab[phone]).slice(0, 509);
    if (!tokens.length) throw new Error("No Hindi phonemes");
    const start = Math.min(tokens.length * 256, Math.max(0, voice.length - 256));
    const ids = BigInt64Array.from([0, ...tokens, 0], BigInt);
    const clampedSpeed = Math.max(0.8, Math.min(1.15, Number(speed) || 0.96));
    const outputs = await session.run({
      input_ids: new ort.Tensor("int64", ids, [1, ids.length]),
      style: new ort.Tensor("float32", voice.slice(start, start + 256), [1, 256]),
      speed: new ort.Tensor("float32", [clampedSpeed], [1])
    });
    const samples = new Float32Array(outputs.waveform.data);
    self.postMessage({ id, samples, voiceId: KOKORO_PRIMARY_VOICE_ID, provider }, [samples.buffer]);
  } catch (error) {
    console.warn("Kokoro Psi synthesis failed:", String(error?.message || error).slice(0, 240));
    self.postMessage({ id, error: true, voiceId: KOKORO_PRIMARY_VOICE_ID });
  }
};
