import React, { useEffect, useRef, useState } from "react";
import { Loader2, Square, Volume2 } from "lucide-react";
import { createKokoroPlayback } from "../lib/kokoroPlayback";
import { speechSentences } from "../lib/callSpeech";
import { hindiPhonemes } from "../lib/hindiPhonemes";

export function KokoroReadButton({ text, onBrowserFallback }) {
  const [phase, setPhase] = useState("idle");
  const active = useRef(null);

  function stop() {
    const task = active.current;
    if (!task) return;
    active.current = null;
    task.engine?.close();
    if (task.browserUtterance) window.speechSynthesis?.cancel();
    if (task.source) {
      try { task.source.stop(); } catch {}
    }
    void task.context.close().catch(() => {});
  }

  useEffect(() => {
    const stopReader = () => { stop(); setPhase("idle"); };
    window.addEventListener("aura:stop-reader", stopReader);
    return () => {
      window.removeEventListener("aura:stop-reader", stopReader);
      stop();
    };
  }, [text]);

  async function play() {
    if (active.current) { stop(); setPhase("idle"); return; }
    const chunks = speechSentences(text, true).flatMap(sentence => {
      const line = sentence.replace(/https?:\/\/\S+|[*#_`|]/g, " ").trim();
      return line.match(/.{1,160}(?:\s|$)|\S+/gu) || [];
    }).map(chunk => chunk.trim()).filter(Boolean);
    if (!chunks.length) return;
    if (!chunks.some(hindiPhonemes)) { onBrowserFallback(); return; }

    window.dispatchEvent(new Event("aura:stop-reader"));
    const context = new AudioContext();
    const task = { context, engine: null, source: null };
    active.current = task;
    setPhase("loading");
    try {
      await context.resume();
      if (task !== active.current) return;
      task.engine = createKokoroPlayback();
      if (!await task.engine.synthesize()) throw new Error("Kokoro unavailable");
      for (const chunk of chunks) {
        if (task !== active.current) return;
        const result = await task.engine.synthesize(chunk);
        if (task !== active.current) return;
        if (!result?.samples?.length) {
          await new Promise(resolve => {
            if (!window.speechSynthesis || !window.SpeechSynthesisUtterance) { resolve(); return; }
            const utterance = new SpeechSynthesisUtterance(chunk);
            utterance.lang = /[\u0900-\u097f]/.test(chunk) ? "hi-IN" : "en-IN";
            const finish = () => { clearTimeout(timer); resolve(); };
            const timer = setTimeout(finish, Math.max(10_000, chunk.length * 140));
            utterance.onend = utterance.onerror = finish;
            task.browserUtterance = utterance;
            setPhase("playing");
            window.speechSynthesis.speak(utterance);
          });
          task.browserUtterance = null;
          continue;
        }
        const buffer = context.createBuffer(1, result.samples.length, 24000);
        buffer.copyToChannel(result.samples, 0);
        const source = context.createBufferSource();
        task.source = source;
        source.buffer = buffer;
        source.connect(context.destination);
        await new Promise(resolve => {
          source.onended = resolve;
          setPhase("playing");
          source.start();
        });
        task.source = null;
      }
    } catch {
      if (task === active.current) onBrowserFallback();
    } finally {
      if (task === active.current) { stop(); setPhase("idle"); }
    }
  }

  if (!window.AudioContext || !window.Worker) return null;
  return <button type="button" className="aura-kokoro-reader" onClick={play} title="Kokoro हिंदी आवाज़ · पहली बार मॉडल डाउनलोड होता है">
    {phase === "loading" ? <Loader2 size={13} className="animate-spin" /> : phase === "playing" ? <Square size={12} /> : <Volume2 size={13} />}
    {phase === "loading" ? "Kokoro रोकें" : phase === "playing" ? "आवाज़ रोकें" : "Kokoro हिंदी"}
  </button>;
}
