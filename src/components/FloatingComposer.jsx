import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Check, ChevronDown, Image as ImageIcon, Network, Paperclip, PenLine, Pencil, Sparkles, Type, X, ZoomIn, ZoomOut } from "lucide-react";
import "./FloatingComposer.css";

const icons = { Auto: Sparkles, "Normal Text": Type, Handwriting: PenLine, Sketch: Pencil, Diagram: Network, Image: ImageIcon };

export function StylePicker({ value, modes, onChange }) {
  const [open, setOpen] = useState(false);
  const root = useRef(null);
  const trigger = useRef(null);
  const Icon = icons[value] || Sparkles;

  useEffect(() => {
    if (!open) return;
    const dismiss = e => { if (!root.current?.contains(e.target)) setOpen(false); };
    document.addEventListener("pointerdown", dismiss);
    document.addEventListener("focusin", dismiss);
    return () => {
      document.removeEventListener("pointerdown", dismiss);
      document.removeEventListener("focusin", dismiss);
    };
  }, [open]);

  return <div className="aura-style-picker" ref={root} onKeyDown={e => {
    if (e.key === "Escape" && open) {
      e.stopPropagation();
      setOpen(false);
      trigger.current.focus();
    }
  }}>
    <button type="button" ref={trigger} aria-label={"Answer style: " + value}
      title={"Answer style: " + value} aria-expanded={open} onClick={() => setOpen(!open)}>
      <Icon size={15}/><span>{value === "Normal Text" ? "Text" : value}</span><ChevronDown size={12}/>
    </button>
    {open && <div className="aura-style-menu" role="group" aria-label="Answer style">
      <strong>Answer style</strong>
      {modes.map(mode => {
        const Symbol = icons[mode];
        return <button type="button" key={mode} aria-pressed={value === mode} onClick={() => {
          onChange(mode);
          setOpen(false);
          trigger.current.focus();
        }}>
          <Symbol size={15}/>{mode === "Sketch" ? "Pencil Sketch" : mode}
          {value === mode && <Check size={14}/>}
        </button>;
      })}
    </div>}
  </div>;
}

function saveBlob(blob, filename) {
  if (!blob) throw new Error();
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 15000);
}

function PhotoPreview({ src }) {
  const dialog = useRef(null);
  const [zoom, setZoom] = useState(1);
  return <>
    <button type="button" className="aura-photo-open" onClick={() => {
      setZoom(1);
      dialog.current.showModal();
    }}>
      <img src={src} alt="Pencil sketch"/><ZoomIn size={14}/> Fullscreen preview
    </button>
    <dialog ref={dialog} className="aura-photo-modal" aria-label="Sketch preview" onKeyDown={e => e.stopPropagation()}>
      <div>
        <button type="button" aria-label="Zoom out" disabled={zoom <= .5} onClick={() => setZoom(zoom - .25)}><ZoomOut size={18}/></button>
        {zoom * 100}%
        <button type="button" aria-label="Zoom in" disabled={zoom >= 4} onClick={() => setZoom(zoom + .25)}><ZoomIn size={18}/></button>
        <button type="button" aria-label="Close preview" onClick={() => dialog.current.close()}><X size={18}/></button>
      </div>
      <section><img src={src} alt="Fullscreen pencil sketch" style={{ width: zoom * 100 + "%", height: zoom * 100 + "%" }}/></section>
    </dialog>
  </>;
}

export function LocalPhotoSketch({ convert, afterId, bodyRef }) {
  const picker = useRef(null);
  const generation = useRef(0);
  const [file, setFile] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [canvas, setCanvas] = useState(null);
  const [src, setSrc] = useState("");
  const [slot, setSlot] = useState(null);
  const result = useRef(null);

  useEffect(() => () => { generation.current++; }, []);
  useEffect(() => {
    if (slot && bodyRef.current) bodyRef.current.scrollTop = bodyRef.current.scrollHeight;
  }, [slot, busy, src, bodyRef]);

  async function processFile(next) {
    const job = ++generation.current;
    const cancelled = () => job !== generation.current;
    setError("");
    setBusy(true);
    setCanvas(null);
    setSrc("");
    setFile(next);
    const url = URL.createObjectURL(next);
    try {
      if (!/^image\/(jpeg|png|webp)$/i.test(next.type) || next.size > 12 * 1024 * 1024) throw new Error();
      const image = new Image();
      image.src = url;
      await image.decode();
      if (cancelled()) return;
      const paper = await convert(image, cancelled);
      if (cancelled()) return;
      setSrc(paper.toDataURL("image/png"));
      setCanvas(paper);
    } catch {
      if (!cancelled()) setError("Choose a valid JPG, PNG or WebP up to 12 MB.");
    } finally {
      URL.revokeObjectURL(url);
      if (!cancelled()) setBusy(false);
    }
  }

  async function download(format) {
    try {
      const { width, height } = canvas;
      if (format === "SVG") {
        // Photo export embeds only the locally produced PNG, never uploaded markup.
        const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}"><image width="${width}" height="${height}" href="${src}"/></svg>`;
        saveBlob(new Blob([svg], { type: "image/svg+xml" }), "aura-sketch.svg");
        return;
      }
      const target = { HD: 2048, "4K": 3840, "8K": 7680 }[format];
      let paper = canvas;
      if (target) {
        const scale = target / Math.max(width, height);
        paper = document.createElement("canvas");
        paper.width = Math.max(1, Math.round(width * scale));
        paper.height = Math.max(1, Math.round(height * scale));
        paper.getContext("2d").drawImage(canvas, 0, 0, paper.width, paper.height);
      }
      saveBlob(await new Promise(resolve => paper.toBlob(resolve)), "aura-sketch-" + format + ".png");
    } catch {
      setError("Download failed. Try a smaller size.");
    }
  }

  return <>
    <input ref={picker} hidden type="file" accept="image/jpeg,image/png,image/webp" onChange={e => {
      const next = e.target.files?.[0];
      if (!next) return;
      e.target.value = "";
      setSlot(document.getElementById("photo-after-" + afterId) || bodyRef.current);
      processFile(next);
    }}/>
    <button type="button" className="aura-photo-clip" aria-label="Convert photo to pencil sketch" title="Convert photo to pencil sketch" onClick={() => picker.current.click()}><Paperclip size={18}/></button>
    {file && slot && createPortal(<div ref={result} className="aura-photo-result">
      <header>{busy ? "Sketching…" : "Pencil sketch"}
        <button type="button" aria-label="Remove photo" onClick={() => {
          generation.current++;
          setFile(null);
          setSrc("");
          setCanvas(null);
          setSlot(null);
        }}><X size={15}/></button>
      </header>
      {src && <PhotoPreview src={src}/>}
      {error && <p role="alert">{error}</p>}
      <footer>
        {busy ? <button type="button" onClick={() => { generation.current++; setBusy(false); }}>Stop</button>
          : <button type="button" onClick={() => processFile(file)}>{src ? "Regenerate" : "Retry"}</button>}
        {src && ["PNG", "SVG", "HD", "4K", "8K"].map(format =>
          <button key={format} type="button" title={"Download " + format} onClick={() => download(format)}>{format}</button>)}
      </footer>
    </div>, slot)}
  </>;
}
