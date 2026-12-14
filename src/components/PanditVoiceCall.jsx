import React, { useCallback, useEffect, useRef, useState } from "react";
import { Mic, MicOff, PhoneOff, Volume2, VolumeX, MessageCircle } from "lucide-react";
import { auraAiClient } from "../lib/auraAiClient";
import "./PanditVoiceCall.css";

export function PanditVoiceCall({ onClose, birthDetails, conversationId }) {
  const [status, setStatus] = useState("शुरू करने के लिए माइक दबाएँ");
  const [transcript, setTranscript] = useState("");
  const [answer, setAnswer] = useState("");
  const [muted, setMuted] = useState(false);
  const [sound, setSound] = useState(true);
  const [seconds, setSeconds] = useState(0);
  const [busy, setBusy] = useState(false);
  const [listening, setListening] = useState(false);
  const recognition = useRef(null);
  const alive = useRef(true);
  const history = useRef([]);
  const supported = typeof window !== "undefined" && Boolean(window.SpeechRecognition || window.webkitSpeechRecognition);

  useEffect(() => {
    const timer = setInterval(() => setSeconds(n => n + 1), 1000);
    return () => {
      alive.current = false;
      clearInterval(timer);
      recognition.current?.abort();
      window.speechSynthesis?.cancel();
    };
  }, []);

  const speak = useCallback((text) => {
    if (!sound || !window.speechSynthesis) { setStatus("माइक दबाकर आगे बोलें"); return; }
    const utterance = new SpeechSynthesisUtterance(text.replace(/[*#_`|]/g, " ").slice(0, 1800));
    utterance.lang = "hi-IN";
    utterance.rate = 0.95;
    const voices = window.speechSynthesis.getVoices();
    utterance.voice = voices.find(v => /^hi[-_]/i.test(v.lang)) || null;
    utterance.onstart = () => alive.current && setStatus("पंडितजी बोल रहे हैं…");
    utterance.onend = utterance.onerror = () => alive.current && setStatus("माइक दबाकर आगे बोलें");
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(utterance);
  }, [sound]);

  const submit = useCallback(async (message) => {
    if (!message.trim() || busy) return;
    setTranscript(message);
    setBusy(true);
    setStatus("उत्तर तैयार हो रहा है…");
    const result = await auraAiClient.sendMessage({ message, conversationId, mode: "panditji", birthDetails, history: history.current.slice(-8), panditPreferences: { responseStyle: "balanced", chartStyle: "auto" } });
    if (!alive.current) return;
    setBusy(false);
    if (!result?.text || result.isStaticFallback) { setStatus("कनेक्शन में दिक्कत है। फिर कोशिश करें।"); return; }
    history.current = [...history.current, { sender: "user", text: message }, { sender: "ai", text: result.text }];
    setAnswer(result.text);
    speak(result.text);
  }, [birthDetails, busy, conversationId, speak]);

  const listen = () => {
    if (busy || muted || !supported) return;
    if (listening) { recognition.current?.stop(); return; }
    window.speechSynthesis?.cancel();
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    const instance = new SpeechRecognition();
    recognition.current = instance;
    instance.lang = "hi-IN";
    instance.interimResults = false;
    instance.onstart = () => { if (alive.current) { setListening(true); setStatus("सुन रहे हैं…"); } };
    instance.onresult = event => { const words = event.results[0]?.[0]?.transcript || ""; if (words) submit(words); };
    instance.onerror = event => { if (alive.current) setStatus(event.error === "not-allowed" ? "माइक की अनुमति दें।" : "आवाज़ साफ़ नहीं आई। फिर बोलें।"); };
    instance.onend = () => { if (alive.current) setListening(false); };
    try { instance.start(); } catch { setStatus("माइक शुरू नहीं हुआ। फिर कोशिश करें।"); }
  };

  return <div className="pandit-call" role="dialog" aria-modal="true" aria-label="AI पंडितजी voice call">
    <header><span>ॐ</span><strong>AI पंडितजी</strong><small>वेबसाइट पर आवाज़ से बातचीत</small><time>{String(Math.floor(seconds / 60)).padStart(2,"0")}:{String(seconds % 60).padStart(2,"0")}</time></header>
    <div className={`pandit-call-avatar ${listening ? "is-listening" : ""}`} aria-hidden="true">ॐ</div>
    <p className="pandit-call-status" aria-live="polite">{supported ? status : "इस ब्राउज़र में आवाज़ पहचान उपलब्ध नहीं है। Chrome में खोलें।"}</p>
    <div className="pandit-call-conversation">{transcript && <p><strong>आप</strong> {transcript}</p>}{answer && <p><strong>पंडितजी</strong> {answer}</p>}</div>
    <div className="pandit-call-controls">
      <button type="button" onClick={() => { window.speechSynthesis?.cancel(); setSound(v => !v); }} aria-pressed={!sound}>{sound ? <Volume2/> : <VolumeX/>}<span>{sound ? "आवाज़" : "आवाज़ बंद"}</span></button>
      <button type="button" className="pandit-call-end" onClick={onClose} aria-label="बातचीत समाप्त करें"><PhoneOff/><span>समाप्त</span></button>
      <button type="button" onClick={() => { if (!muted) recognition.current?.abort(); setMuted(v => !v); }} aria-pressed={muted}>{muted ? <MicOff/> : <Mic/>}<span>{muted ? "अनम्यूट" : "म्यूट"}</span></button>
    </div>
    <button type="button" className="pandit-call-talk" onClick={listen} disabled={!supported || muted || busy}><MessageCircle size={17}/>{listening ? "बोलना पूरा हुआ" : "बोलने के लिए दबाएँ"}</button>
  </div>;
}
