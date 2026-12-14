import { afterEach, describe, expect, it, vi } from "vitest";
import { EventEmitter } from "node:events";
import { validateDrawing } from "../../../shared/drawing.js";
import { drawAura } from "../drawingController.js";

const create = vi.hoisted(() => vi.fn());
vi.mock("openai", () => ({ default: class { chat = { completions: { create } }; } }));
vi.mock("../auraAiController.js", () => ({
  NVIDIA_NIM_BASE_URL: "https://integrate.api.nvidia.com/v1",
  resolveNvidiaKey: async () => "nvapi-test"
}));

const shape = { type: "ellipse", cx: 200, cy: 150, rx: 100, ry: 60 };
const drawing = { title: "पत्ता", commands: [shape, {type:"text", x:200, y:250, text:"पत्ता"}] };

describe("drawing protocol", () => {
  it("allows labelled sketches and rejects unsafe or unbounded model input", () => {
    expect(validateDrawing(drawing)).toEqual(drawing);
    for (const command of [
      { type: "script", text: "alert(1)" }, { ...shape, href: "https://example.org" },
      { ...shape, cx: Infinity }, { ...shape, rx: 201 }, { ...shape, shade: -1 },
      { type: "text", x: 0, y: 0, text: "<image/>" },
      { type: "curve", points: Array(41).fill([2, 2]) },
      { type: "polygon", points: [[0,0], [1,1], [0,501]] }
    ]) expect(validateDrawing({ ...drawing, commands: [shape, command] })).toBeNull();
    expect(validateDrawing({ ...drawing, commands: Array(97).fill(shape) })).toBeNull();
  });
});

async function request(body = { prompt: "draw a leaf", mode: "Sketch" }) {
  const res = Object.assign(new EventEmitter(), {
    statusCode: 200, setHeader() {},
    status(code) { this.statusCode = code; return this; },
    json(data) { this.body = data; }
  });
  await drawAura({ body }, res);
  return res;
}

afterEach(() => { vi.unstubAllEnvs(); vi.clearAllMocks(); });
describe("NIM drawing endpoint", () => {
  it("keeps trial credentials out of production", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("AURA_DRAWING_BASE_URL", "");
    vi.stubEnv("AURA_DRAWING_LICENSED", "false");
    expect((await request()).statusCode).toBe(503);
    expect(create).not.toHaveBeenCalled();
  });
  it("rejects unknown styles and long prompts before calling NIM", async () => {
    expect((await request({ mode:"Chat", prompt:"a" })).statusCode).toBe(400);
    expect((await request({ mode:"Sketch", prompt:"a".repeat(2001) })).statusCode).toBe(400);
    expect(create).not.toHaveBeenCalled();
  });
  it("passes validated commands only and strips provider details on errors", async () => {
    vi.stubEnv("AURA_DRAWING_BASE_URL", "http://localhost:8000/v1");
    const answer = data => ({choices:[{message:{content:JSON.stringify(data)}}]});
    create.mockResolvedValueOnce(answer(drawing))
      .mockResolvedValueOnce(answer({ ...drawing, html: "<script/>" }))
      .mockRejectedValueOnce({ status:429, message:"secret" });
    expect((await request()).body).toEqual({ drawing, source:"nim" });
    expect((await request()).statusCode).toBe(502);
    const limited = await request();
    expect(limited.statusCode).toBe(429);
    expect(JSON.stringify(limited.body)).not.toContain("secret");
  });
});

describe("local drawings in production", () => {
  it("renders the reference Rudraksha study and labelled diagrams without calling NIM", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("AURA_DRAWING_BASE_URL", "");
    vi.stubEnv("AURA_DRAWING_LICENSED", "false");
    for (const [prompt, mode] of [
      ["रुद्राक्ष का स्केच", "Sketch"], ["Rudraksha diagram", "Diagram"],
      ["sunflower", "Diagram"], ["cat", "Sketch"], ["portrait", "Sketch"],
      ["cup", "Sketch"], ["water cycle", "Diagram"], ["Start -> Check -> Done", "Diagram"]
    ]) {
      const result = await request({ prompt, mode });
      expect(result.statusCode).toBe(200);
      expect(result.body.source).toBe("local");
      expect(validateDrawing(result.body.drawing)).not.toBeNull();
    }
    expect(create).not.toHaveBeenCalled();
  });
});

describe("visual NIM", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("uses the dedicated FLUX endpoint for arbitrary sketches and images", async () => {
    vi.stubEnv("AURA_VISUAL_NIM_URL", "https://visual.example/v1/infer");
    vi.stubEnv("AURA_VISUAL_NIM_TOKEN", "visual-token");
    const png = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a3V8AAAAASUVORK5CYII=";
    const fetcher = vi.fn(async () => new Response(JSON.stringify({ artifacts: [{ base64: png }] })));
    vi.stubGlobal("fetch", fetcher);
    for (const mode of ["Sketch", "Image"]) {
      const result = await request({ mode, prompt: "bicycle against a mountain" });
      expect(result.body.source).toBe("nim-image");
      expect(result.body.visual).toMatchObject({ image: png, mime: "image/png" });
    }
    const [url, options] = fetcher.mock.calls[0];
    expect(String(url)).toBe("https://visual.example/v1/infer");
    expect(options.redirect).toBe("error");
    expect(options.headers.Authorization).toBe("Bearer visual-token");
    expect(JSON.parse(options.body)).toMatchObject({ steps: 4, prompt: expect.stringContaining("graphite pencil sketch") });
    expect(create).not.toHaveBeenCalled();
  });

  it("rejects non-raster output and leaves Image unavailable without a provider", async () => {
    vi.stubEnv("AURA_VISUAL_NIM_URL", "");
    expect((await request({ mode: "Image", prompt: "a bicycle" })).body.error).toBe("DRAWING_PROVIDER_UNAVAILABLE");
    vi.stubEnv("AURA_VISUAL_NIM_URL", "https://visual.example/v1/infer");
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ artifacts: [{ base64: "PHN2Zz4=" }] }))));
    expect((await request({ mode: "Image", prompt: "a bicycle" })).statusCode).toBe(502);
  });
});
