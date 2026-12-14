const MAX_RESPONSE_BYTES = 1_250_000;

export async function renderVisualNim(prompt, mode, signal) {
  const address = process.env.AURA_VISUAL_NIM_URL?.trim();
  if (!address) return null;

  const endpoint = new URL(address);
  const isLocal = ["localhost", "127.0.0.1", "[::1]"].includes(endpoint.hostname);
  if (endpoint.protocol !== "https:" && !(isLocal && endpoint.protocol === "http:")) {
    throw new Error("Invalid visual NIM URL");
  }
  if (endpoint.hostname.endsWith(".api.nvidia.com") && process.env.AURA_DRAWING_LICENSED !== "true") {
    return null;
  }

  const token = process.env.AURA_VISUAL_NIM_TOKEN?.trim();
  const response = await fetch(endpoint, {
    method: "POST",
    redirect: "error",
    signal: AbortSignal.any([signal, AbortSignal.timeout(16_000)]),
    headers: {
      Accept: "application/json",
      "Content-Type": "application/json",
      ...(token ? { Authorization: "Bearer " + token } : {})
    },
    body: JSON.stringify({
      prompt: mode === "Sketch"
        ? "Detailed graphite pencil sketch on plain paper, monochrome, visible pencil strokes. Subject: " + prompt
        : prompt,
      steps: 4
    })
  });
  if (!response.ok) {
    await response.body?.cancel();
    throw Object.assign(new Error("Visual NIM request failed"), { status: response.status });
  }

  const reader = response.body.getReader();
  const chunks = [];
  let length = 0;
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      length += value.length;
      if (length > MAX_RESPONSE_BYTES) throw new Error("Visual NIM image is too large");
      chunks.push(value);
    }
  } finally {
    await reader.cancel().catch(() => {});
  }

  const image = JSON.parse(Buffer.concat(chunks).toString("utf8")).artifacts?.[0]?.base64;
  if (typeof image !== "string" || !/^[A-Za-z0-9+/]+={0,2}$/.test(image)) {
    throw new Error("Invalid visual NIM image");
  }
  const bytes = Buffer.from(image, "base64");
  const isPng = bytes.subarray(0, 8).toString("hex") === "89504e470d0a1a0a";
  const isJpeg = bytes.subarray(0, 3).toString("hex") === "ffd8ff";
  if (!isPng && !isJpeg) throw new Error("Unsupported visual NIM image type");
  return {
    title: mode === "Sketch" ? "पेंसिल स्केच" : "AI इमेज",
    image,
    mime: isPng ? "image/png" : "image/jpeg"
  };
}
