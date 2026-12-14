export function createKokoroPlayback() {
  const engine = new Worker(new URL("./kokoroHindi.worker.js", import.meta.url), { type: "module" });
  const pending = new Map();
  let closed = false;
  function cancelPending() {
    for (const resolve of pending.values()) resolve(null);
    pending.clear();
  }
  engine.onmessage = ({ data }) => {
    const resolve = pending.get(data.id);
    pending.delete(data.id);
    resolve?.(data.error ? null : data);
  };
  engine.onerror = cancelPending;
  return {
    synthesize(text) {
      if (closed) return Promise.resolve(null);
      return new Promise(resolve => {
        const id = crypto.randomUUID();
        const timer = setTimeout(() => {
          pending.delete(id);
          resolve(null);
        }, text ? 12_000 : 190_000);
        pending.set(id, value => { clearTimeout(timer); resolve(value); });
        engine.postMessage({ id, text });
      });
    },
    close() {
      closed = true;
      engine.terminate();
      cancelPending();
    }
  };
}
