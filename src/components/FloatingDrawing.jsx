import React, { useEffect, useRef, useState } from "react";
import { Download, Maximize2, Minus, Plus, X } from "lucide-react";
import rough from "roughjs";
import { validateDrawing } from "../../shared/drawing.js";
import { authClient } from "../lib/authClient.js";
import "./FloatingDrawing.css";

const api = (import.meta.env.VITE_API_BASE_URL || "/api").replace(/\/$/, "");
const ns = "http://www.w3.org/2000/svg";

export async function requestDrawing(prompt, mode, signal) {
  const token = await authClient.getToken().catch(() => null);
  const response = await fetch(api + "/aura-ai/drawing", {
    method: "POST",
    headers: { "Content-Type": "application/json", ...(token ? { Authorization: "Bearer " + token } : {}) },
    body: JSON.stringify({ prompt, mode }),
    signal
  }).catch(error => {
    if (signal?.aborted) throw error;
    throw new Error("कनेक्शन जाँचकर दोबारा कोशिश करें।");
  });
  const payload = await response.json().catch(() => null);
  if (response.status === 429) throw new Error("चित्र बनाने की सीमा पूरी हुई। थोड़ी देर बाद फिर कोशिश करें।");
  if (response.status === 400) {
    throw Object.assign(new Error("चित्र का वर्णन 1 से 2000 अक्षरों में लिखें।"), { retryable: false });
  }
  if (payload?.error === "DRAWING_PROVIDER_UNAVAILABLE") {
    throw Object.assign(new Error("टेक्स्ट से नया चित्र बनाने की सेवा अभी उपलब्ध नहीं है। किसी फ़ोटो का स्केच बनाने के लिए पेपरक्लिप दबाएँ।"), { retryable: false });
  }
  if (!response.ok) throw new Error("चित्र बनाने में दिक्कत आई। कृपया दोबारा कोशिश करें।");
  if (payload?.source === "nim-image" && isVisualImage(payload.visual)) {
    return { ...payload.visual, mode, source: "nim-image" };
  }
  const drawing = validateDrawing(payload?.drawing);
  if (!drawing) throw new Error("चित्र के निर्देश अधूरे हैं। कृपया फिर कोशिश करें।");
  return { ...drawing, mode, source: payload.source === "nim" ? "nim" : "local" };
}

function isVisualImage(visual) {
  if (typeof visual?.image !== "string" || visual.image.length > 1_250_000) return false;
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(visual.image)) return false;
  return (visual.mime === "image/png" && visual.image.startsWith("iVBORw0KGgo"))
    || (visual.mime === "image/jpeg" && visual.image.startsWith("/9j/"));
}

// Generate geometry from the validated subset only. Labels always remain plain text.
function drawingBlob({ commands }, diagram) {
  const svg = document.createElementNS(ns, "svg");
  svg.setAttribute("viewBox", "-12 -12 624 524");
  svg.setAttribute("width", "624");
  svg.setAttribute("height", "524");
  const paper = document.createElementNS(ns, "rect");
  paper.setAttribute("x", "-12");
  paper.setAttribute("y", "-12");
  paper.setAttribute("width", "624");
  paper.setAttribute("height", "524");
  paper.setAttribute("fill", diagram ? "#fffaf1" : "#fbfaf7");
  svg.append(paper);
  const pen = rough.svg(svg);
  const ink = diagram ? "#623519" : "#3c3937";
  const labels = [];
  commands.forEach((c, i) => {
    const shade = c.shade || 0;
    const opts = {
      seed: i + 7, fixedDecimalPlaceDigits: 2, roughness: diagram ? 0.42 : 1.25,
      stroke: ink, strokeWidth: c.strokeWidth || 1.6,
      fill: shade ? (diagram ? "#bd884f" : "#5e5c59") : undefined,
      fillStyle: shade === 3 ? "cross-hatch" : "hachure",
      hachureGap: [9, 7, 4, 3][shade], fillWeight: 0.8, hachureAngle: -38 + (i % 5) * 4
    };
    switch (c.type) {
      case "ellipse":
        svg.append(pen.ellipse(c.cx, c.cy, c.rx * 2, c.ry * 2, opts));
        break;
      case "rect":
        svg.append(pen.rectangle(c.x, c.y, c.width, c.height, opts));
        break;
      case "curve":
      case "polygon":
        svg.append(pen[c.type](c.points.map(p => [...p]), opts));
        break;
      case "line":
      case "arrow": {
        svg.append(pen.line(c.x1, c.y1, c.x2, c.y2, opts));
        if (c.type === "arrow") {
          const angle = Math.atan2(c.y2 - c.y1, c.x2 - c.x1);
          for (const a of [angle - 0.49, angle + 0.49]) {
            svg.append(pen.line(c.x2, c.y2, c.x2 - 12 * Math.cos(a), c.y2 - 12 * Math.sin(a), opts));
          }
        }
        break;
      }
      case "text": {
        const label = document.createElementNS(ns, "text");
        const size = Math.min(20, 920 / c.text.length);
        const halfWidth = Math.min(296, c.text.length * size * 0.33);
        label.setAttribute("x", Math.max(halfWidth, Math.min(c.x, 600 - halfWidth)));
        label.setAttribute("y", Math.max(12, c.y));
        label.setAttribute("text-anchor", "middle");
        label.setAttribute("dominant-baseline", "central");
        label.setAttribute("font-family", "sans-serif");
        label.setAttribute("font-size", size);
        label.setAttribute("fill", ink);
        label.setAttribute("stroke", paper.getAttribute("fill"));
        label.setAttribute("stroke-width", "4");
        label.setAttribute("paint-order", "stroke");
        label.textContent = c.text;
        labels.push(label);
        break;
      }
    }
  });
  svg.append(...labels);
  return new Blob([new XMLSerializer().serializeToString(svg)], { type: "image/svg+xml" });
}

export function FloatingDrawing({ drawing, onReady }) {
  const [url, setUrl] = useState("");
  const [zoom, setZoom] = useState(1);
  const [error, setError] = useState(false);
  const preview = useRef(null);
  const image = useRef(null);

  useEffect(() => {
    setError(false);
    if (isVisualImage(drawing)) {
      setUrl("data:" + drawing.mime + ";base64," + drawing.image);
      return;
    }
    const safe = validateDrawing({ title: drawing?.title, commands: drawing?.commands });
    if (!safe) { setUrl(""); setError(true); return; }
    const source = URL.createObjectURL(drawingBlob(safe, drawing.mode === "Diagram"));
    setUrl(source);
    return () => URL.revokeObjectURL(source);
  }, [drawing]);

  async function downloadPng() {
    setError(false);
    try {
      const canvas = document.createElement("canvas");
      await image.current.decode();
      canvas.width = drawing.image ? image.current.naturalWidth : 2496;
      canvas.height = drawing.image ? image.current.naturalHeight : 2096;
      const context = canvas.getContext("2d");
      context.drawImage(image.current, 0, 0, canvas.width, canvas.height);
      const png = await new Promise(resolve => canvas.toBlob(resolve, "image/png"));
      if (!png) throw new Error();
      const link = document.createElement("a");
      link.href = URL.createObjectURL(png);
      link.download = "aura-drawing.png";
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 30000);
    } catch { setError(true); }
  }

  return <figure className="aura-drawing">
    {url && <>
      <img ref={image} src={url} alt={drawing.title} onLoad={onReady} onError={() => setError(true)} />
      {drawing.source === "local" && <figcaption className="aura-local-art-caption">स्थानीय रेखाचित्र</figcaption>}
      <div className="aura-drawing-actions">
        <button type="button" onClick={() => { setZoom(1); preview.current.showModal(); }}>
          <Maximize2 size={14} /> Zoom
        </button>
        <button type="button" onClick={downloadPng}><Download size={14} /> PNG</button>
        {!drawing.image && <a href={url} download="aura-drawing.svg"><Download size={14} /> SVG</a>}
      </div>
      <dialog ref={preview} aria-label={drawing.title} onKeyDown={e => e.stopPropagation()}>
        <div className="aura-drawing-actions">
          <button type="button" aria-label="Zoom out" disabled={zoom <= 1} onClick={() => setZoom(zoom - 0.5)}><Minus size={16} /></button>
          <output>{zoom * 100}%</output>
          <button type="button" aria-label="Zoom in" disabled={zoom >= 5} onClick={() => setZoom(zoom + 0.5)}><Plus size={16} /></button>
          <button type="button" aria-label="Close drawing" onClick={() => preview.current.close()}><X size={17} /></button>
        </div>
        <div className="aura-drawing-pan">
          <img src={url} alt={drawing.title} style={{ width: "min(" + zoom * 100 + "%, " + zoom * 119.08 + "cqh)" }} />
        </div>
      </dialog>
    </>}
    {error && <span role="alert">चित्र लोड नहीं हुआ। कृपया फिर कोशिश करें।</span>}
  </figure>;
}
