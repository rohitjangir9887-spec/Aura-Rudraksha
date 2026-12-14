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
