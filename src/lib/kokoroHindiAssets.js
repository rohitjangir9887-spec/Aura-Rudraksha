export const KOKORO_VOICE = "hm_psi";
export const KOKORO_CACHE = "aura-kokoro-hindi-v1";
export const KOKORO_MODEL_ROOT = "https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX/resolve/1939ad2a8e416c0acfeecc08a694d14ef25f2231/";
export const KOKORO_FILES = ["onnx/model_quantized.onnx", "tokenizer.json", `voices/${KOKORO_VOICE}.bin`];
export async function hasCachedPsi(cacheStorage) {
  if (!cacheStorage) return false;
  try {
    const cache = await cacheStorage.open(KOKORO_CACHE);
    const hits = await Promise.all(KOKORO_FILES.map(file => cache.match(KOKORO_MODEL_ROOT + file)));
    return hits.every(Boolean);
  } catch {
    return false;
  }
}
