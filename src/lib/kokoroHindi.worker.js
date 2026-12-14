import * as ort from "onnxruntime-web/wasm";
import wasmUrl from "../../node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.wasm?url";
import wasmModule from "../../node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.mjs?url";
import { hindiPhonemes } from "./hindiPhonemes";

const modelRoot = "https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX/resolve/1939ad2a8e416c0acfeecc08a694d14ef25f2231/";
ort.env.wasm.numThreads = 1;
ort.env.wasm.wasmPaths = { wasm: wasmUrl, mjs: wasmModule };
let engine;

async function asset(file) {
  const url = modelRoot + file;
  const cache = await self.caches?.open("aura-kokoro-hindi-v1").catch(() => null);
  const hit = await cache?.match(url);
  if (hit) return hit;
  const response = await fetch(url, { signal: AbortSignal.timeout(180_000) });
  if (!response.ok) throw new Error("Voice asset unavailable");
  if (cache) void cache.put(url, response.clone()).catch(() => {});
  return response;
}

async function initialize() {
  const [model, tokenizer, voice] = await Promise.all([
    asset("onnx/model_quantized.onnx").then(response => response.arrayBuffer()),
    asset("tokenizer.json").then(response => response.json()),
    asset("voices/hm_omega.bin").then(response => response.arrayBuffer())
  ]);
  const session = await ort.InferenceSession.create(new Uint8Array(model), { executionProviders: ["wasm"] });
  return { session, vocab: tokenizer.model.vocab, voice: new Float32Array(voice) };
}

self.onmessage = async ({ data }) => {
  const { id, text } = data;
  try {
    const { session, vocab, voice } = await (engine ||= initialize());
    if (!text) return self.postMessage({ id });
    const pronounced = hindiPhonemes(text);
    if (!pronounced) throw new Error("Hindi voice needs supported Devanagari text");
    const phones = [...pronounced];
    const tokens = phones.filter(phone => Object.hasOwn(vocab, phone)).map(phone => vocab[phone]).slice(0, 509);
    if (!tokens.length) throw new Error("No Hindi phonemes");
    const start = tokens.length * 256;
    const ids = BigInt64Array.from([0, ...tokens, 0], BigInt);
    const outputs = await session.run({
      input_ids: new ort.Tensor("int64", ids, [1, ids.length]),
      style: new ort.Tensor("float32", voice.slice(start, start + 256), [1, 256]),
      speed: new ort.Tensor("float32", [1], [1])
    });
    const samples = new Float32Array(outputs.waveform.data);
    self.postMessage({ id, samples }, [samples.buffer]);
  } catch (error) {
    console.warn("Kokoro Hindi synthesis failed:", String(error?.message || error).slice(0, 240));
    self.postMessage({ id, error: true });
  }
};
