import React, { useEffect, useRef, useState } from "react";
import { ZoomIn, ZoomOut, Download, ImagePlus, X } from "lucide-react";
import { StylePicker, LocalPhotoSketch } from "./FloatingComposer";
import rough from "roughjs";

export const CHAT_PRESENTATION_MODES = ["Auto", "Normal Text", "Handwriting", "Sketch", "Diagram"];

const presentationKey = "aura-ai-answer-style";

export function useChatPresentation() {
  const [style, setStyle] = useState(() => {
    try {
      const saved = localStorage.getItem(presentationKey);
      if (CHAT_PRESENTATION_MODES.includes(saved)) return saved;
    } catch {}
    return "Auto";
  });
  useEffect(() => {
    const sync = event => setStyle(event.detail);
    window.addEventListener(presentationKey, sync);
    return () => window.removeEventListener(presentationKey, sync);
  }, []);
  const select = nextStyle => {
    try { localStorage.setItem(presentationKey, nextStyle); } catch {}
    window.dispatchEvent(new CustomEvent(presentationKey, { detail: nextStyle }));
  };
  return [style, select];
}

export function ChatPresentationSelector({ value, onChange, compact = false, modes = null }) {
  const activeModes = Array.isArray(modes) && modes.length > 0 ? modes : CHAT_PRESENTATION_MODES;
  if (compact) return <StylePicker value={value} onChange={onChange} modes={Array.isArray(modes) && modes.length > 0 ? modes : [...CHAT_PRESENTATION_MODES, "Image"]} />;
  return <div className="chat-presentation-selector" role="group" aria-label="Answer presentation">
    <span className="chat-presentation-label">Answer style</span>
    <div className="chat-presentation-options">{activeModes.map((mode) => <button key={mode} type="button" aria-pressed={value === mode} className={value === mode ? "active" : ""} onClick={() => onChange(mode)}>{mode}</button>)}</div>
  </div>;
}

/** Browser-side pencil conversion. Source pixels stay local; no image is uploaded. */
async function pencilSketch(image, cancelled) {
    const canvas = document.createElement("canvas");
    const scale = Math.min(1, 1400 / Math.max(image.naturalWidth, image.naturalHeight));
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    const frame = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const { data, width, height } = frame;
    const gray = new Float32Array(width * height);
    for (let i = 0, p = 0; i < data.length; i += 4, p++) gray[p] = data[i] * .299 + data[i + 1] * .587 + data[i + 2] * .114;
    // Sobel edges blended into a lightly shaded paper base for a pencil-like result.
    for (let y = 1; y < height - 1; y++) {
      if (cancelled()) return;
      for (let x = 1; x < width - 1; x++) {
        const p = y * width + x;
        const gx = -gray[p-width-1] + gray[p-width+1] - 2*gray[p-1] + 2*gray[p+1] - gray[p+width-1] + gray[p+width+1];
        const gy = -gray[p-width-1] - 2*gray[p-width] - gray[p-width+1] + gray[p+width-1] + 2*gray[p+width] + gray[p+width+1];
        const edge = Math.min(175, Math.hypot(gx, gy) * .72);
        const shade = gray[p] < 245 ? (245 - gray[p]) * .15 : 0;
        const value = Math.max(38, Math.min(255, 250 - edge - shade));
        const i = p * 4;
        data[i] = value; data[i+1] = value - Math.min(5, edge * .025); data[i+2] = value - Math.min(12, edge * .07); data[i+3] = 255;
      }
      if (y % 32 === 0) await new Promise((resolve) => requestAnimationFrame(resolve));
    }
    ctx.putImageData(frame, 0, 0);
    return canvas;
}

export function SketchPhotoTool({ mode, compact, ...props }) {
  if (compact) return <LocalPhotoSketch {...props} convert={pencilSketch} />;
  return <PagePhotoTool mode={mode} />;
}

function PagePhotoTool({ mode }) {
  const [source, setSource] = useState("");
  const [output, setOutput] = useState("");
  const [preview, setPreview] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [busy, setBusy] = useState(false);
  const generation = useRef(0);
  const imageRef = useRef(null);

  useEffect(() => () => { generation.current++; if (source) URL.revokeObjectURL(source); }, [source]);

  const process = async () => {
    if (!source || !imageRef.current) return;
    const job = ++generation.current;
    setBusy(true);
    const image = imageRef.current;
    const canvas = await pencilSketch(image, () => generation.current !== job);
    if (generation.current === job) { setOutput(canvas.toDataURL("image/png")); setBusy(false); }
  };

  const upload = (event) => {
    const file = event.target.files?.[0];
    if (!file || !file.type.startsWith("image/")) return;
    if (source) URL.revokeObjectURL(source);
    setOutput(""); setZoom(1); setSource(URL.createObjectURL(file));
  };

  const download = async (size) => {
    if (!output) return;
    const image = new Image(); image.src = output;
    await image.decode();
    const canvas = document.createElement("canvas");
    canvas.width = size; canvas.height = Math.max(1, Math.round(size * image.height / image.width));
    const context = canvas.getContext("2d"); context.fillStyle = "#fff"; context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    canvas.toBlob((blob) => { if (!blob) return; const link = document.createElement("a"); link.href = URL.createObjectURL(blob); link.download = `aura-sketch-${size}.png`; link.click(); URL.revokeObjectURL(link.href); }, "image/png");
  };

  if (mode !== "Sketch") return null;
  return <div className="chat-sketch-tool">
    <label className="chat-sketch-upload"><ImagePlus size={14}/><span>{source ? "Choose another photo" : "Convert a photo to pencil sketch"}</span><input type="file" accept="image/*" onChange={upload}/></label>
    {source && <>
      <img ref={imageRef} src={source} alt="Selected photo for local sketch conversion" onLoad={process} hidden />
      <div className="chat-sketch-actions">{busy ? <button type="button" onClick={() => { generation.current++; setBusy(false); }}>Stop</button> : <button type="button" onClick={process}>{output ? "Retry / Regenerate" : "Create sketch"}</button>}{output && <><button type="button" onClick={() => setPreview(true)}>Fullscreen preview</button><button type="button" onClick={() => download(2048)}><Download size={13}/> HD</button><button type="button" onClick={() => download(3840)}><Download size={13}/> 4K</button><button type="button" onClick={() => download(7680)}><Download size={13}/> 8K</button></>}</div>
      {output && <img className="chat-sketch-result" src={output} alt="Pencil sketch converted in this browser" onClick={() => setPreview(true)} />}
    </>}
    {preview && output && <div className="chat-sketch-preview" role="dialog" aria-modal="true" aria-label="Sketch preview"><div className="chat-sketch-preview-toolbar"><button type="button" onClick={() => setZoom(Math.max(.5, zoom-.25))} aria-label="Zoom out"><ZoomOut size={17}/></button><span>{Math.round(zoom*100)}%</span><button type="button" onClick={() => setZoom(Math.min(3, zoom+.25))} aria-label="Zoom in"><ZoomIn size={17}/></button><button type="button" onClick={() => setPreview(false)} aria-label="Close preview"><X size={18}/></button></div><img src={output} alt="Fullscreen pencil sketch" style={{ transform: `scale(${zoom})` }}/></div>}
  </div>;
}

export function presentationClass(mode) {
  return ({ "Handwriting": "chat-answer-handwriting", "Sketch": "chat-answer-sketch", "Diagram": "chat-answer-diagram" })[mode] || "";
}

export function AnswerDiagram({ text }) {
  const svgRef = useRef(null);
  const steps = (text || "").split(/\n+/).map((line) => line.replace(/^\s*(?:[-*•]|\d+[.)])\s*/, "").replace(/[#*_`]/g, "").trim()).filter((line) => line.length > 2).slice(0, 6);
  useEffect(() => {
    const svg = svgRef.current;
    if (!svg || steps.length < 2) return;
    svg.replaceChildren();
    const generator = rough.svg(svg);
    const width = 560, boxH = 48, gap = 24, top = 12;
    svg.setAttribute("viewBox", `0 0 ${width} ${top * 2 + steps.length * boxH + (steps.length - 1) * gap}`);
    svg.setAttribute("height", String(top * 2 + steps.length * boxH + (steps.length - 1) * gap));
    steps.forEach((label, index) => {
      const y = top + index * (boxH + gap);
      if (index) svg.appendChild(generator.line(width/2, y-gap+2, width/2, y-2, { stroke: "#8c2b10", strokeWidth: 1.5, roughness: 1.5, seed: index + 10 }));
      svg.appendChild(generator.rectangle(18, y, width-36, boxH, { stroke: "#8c2b10", strokeWidth: 1.2, fill: "#fffaf1", fillStyle: "solid", roughness: 1.6, seed: index + 1 }));
      const node = document.createElementNS("http://www.w3.org/2000/svg", "text");
      node.setAttribute("x", String(width/2)); node.setAttribute("y", String(y+29)); node.setAttribute("text-anchor", "middle"); node.setAttribute("class", "chat-diagram-label");
      node.textContent = label.length > 72 ? `${label.slice(0, 69)}…` : label;
      svg.appendChild(node);
    });
  }, [text]);
  if (steps.length < 2) return null;
  return <div className="chat-answer-diagram-visual" aria-label="Answer flow diagram"><svg ref={svgRef} role="img" aria-label="Hand-drawn flow diagram" /></div>;
}
