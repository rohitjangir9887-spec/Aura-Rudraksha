import React, { useEffect, useRef, useState } from "react";
import { Keyboard, Mic, MicOff, PhoneOff, Send, Volume2, VolumeX } from "lucide-react";
import { auraAiClient } from "../lib/auraAiClient";
import "./PanditVoiceCall.css";

export function PanditVoiceCall({ onClose, birthDetails, conversationId }) {
  const [phase, setPhase] = useState("ready");
  const [notice, setNotice] = useState("");
  const [messages, setMessages] = useState([]);
  const [muted, setMuted] = useState(false);
  const [sound, setSound] = useState(true);
  const [seconds, setSeconds] = useState(0);
  const [typed, setTyped] = useState("");
  const [showKeyboard, setShowKeyboard] = useState(false);
  const dialog = useRef(null);
  const transcript = useRef(null);
  const recognition = useRef(null);
  const request = useRef(null);
  const playback = useRef(null);
  const nextTurn = useRef(null);
  const handsFree = useRef(false);
  const micMuted = useRef(false);
  const soundEnabled = useRef(true);
  const history = useRef([]);
  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;

  useEffect(() => {
    const element = dialog.current;
    element.showModal();
    const started = Date.now();
    const timer = setInterval(() => setSeconds(Math.floor((Date.now() - started) / 1000)), 250);
    return () => {
      clearInterval(timer);
      clearTimeout(nextTurn.current);
      request.current?.abort();
      stopRecognition();
      stopPlayback();
      element.close();
    };
  }, []);

  useEffect(() => {
    if (transcript.current) transcript.current.scrollTop = transcript.current.scrollHeight;
  }, [messages]);

  function stopRecognition() {
    const instance = recognition.current;
    if (!instance) return;
    recognition.current = null;
    instance.onstart = instance.onresult = instance.onerror = instance.onend = null;
    instance.abort();
  }

  function stopPlayback() {
    if (!playback.current) return;
    playback.current = null;
    window.speechSynthesis?.cancel();
  }

  function readyForNextTurn() {
    setPhase("ready");
    if (handsFree.current && !micMuted.current && SpeechRecognition) {
      clearTimeout(nextTurn.current);
      nextTurn.current = setTimeout(listen, 480);
    }
  }

  function speak(text) {
    if (!soundEnabled.current || !window.speechSynthesis || !window.SpeechSynthesisUtterance) {
      readyForNextTurn();
      return;
    }
    const spoken = text.replace(/\[AURA_KEYWORDS\][\s\S]*$/i, "").replace(/[*#_`|]/g, "").trim().slice(0, 850);
    if (!spoken) { readyForNextTurn(); return; }
    stopPlayback();
    const utterance = new SpeechSynthesisUtterance(spoken);
    utterance.lang = "hi-IN";
    utterance.rate = 0.94;
    utterance.voice = window.speechSynthesis.getVoices().find(voice => /^hi[-_]/i.test(voice.lang)) || null;
    playback.current = utterance;
    utterance.onend = () => {
      if (playback.current !== utterance) return;
      playback.current = null;
      readyForNextTurn();
    };
    utterance.onerror = () => {
      if (playback.current !== utterance) return;
      playback.current = null;
      handsFree.current = false;
      setPhase("ready");
      setNotice("आवाज़ नहीं चल पाई। जवाब नीचे पढ़ सकते हैं।");
    };
    setPhase("speaking");
    window.speechSynthesis.speak(utterance);
  }

  async function submit(message) {
    const question = message.trim().slice(0, 1000);
    if (!question || request.current) return;
    clearTimeout(nextTurn.current);
    stopRecognition();
    stopPlayback();
    const controller = new AbortController();
    request.current = controller;
    setNotice("");
    setTyped("");
    setPhase("thinking");
    setMessages(previous => [...previous, { sender: "user", text: question }]);
    const result = await auraAiClient.sendMessage({
      message: question, conversationId, mode: "panditji", birthDetails,
      history: history.current.slice(-8),
      panditPreferences: { responseStyle: "balanced", chartStyle: "auto" },
      voiceCall: true, signal: AbortSignal.any([controller.signal, AbortSignal.timeout(30_000)])
    });
    if (controller.signal.aborted) return;
    request.current = null;
    if (!result?.text || result.isStaticFallback) {
      handsFree.current = false;
      setPhase("ready");
      setTyped(question);
      setShowKeyboard(true);
      setNotice("जवाब नहीं मिला। सवाल दोबारा भेजें।");
      return;
    }
    const reply = { sender: "ai", text: result.text.replace(/\[AURA_KEYWORDS\][\s\S]*$/i, "").trim() };
    history.current.push({ sender: "user", text: question }, reply);
    history.current = history.current.slice(-8);
    setMessages(previous => [...previous, reply]);
    speak(reply.text);
  }

  function listen() {
    if (!SpeechRecognition || micMuted.current || request.current || recognition.current) return;
    clearTimeout(nextTurn.current);
    stopPlayback();
    const instance = new SpeechRecognition();
    recognition.current = instance;
    instance.lang = "hi-IN";
    instance.onstart = () => { setNotice(""); setPhase("listening"); };
    instance.onresult = event => {
      const words = event.results[event.resultIndex]?.[0]?.transcript;
      if (words?.trim()) void submit(words);
    };
    instance.onerror = event => {
      handsFree.current = false;
      if (event.error === "not-allowed" || event.error === "service-not-allowed") {
        setNotice("माइक की अनुमति दें या सवाल लिखें।");
        setShowKeyboard(true);
      } else {
        setNotice("आवाज़ नहीं मिली। माइक दबाकर फिर बोलें।");
      }
    };
    instance.onend = () => {
      if (recognition.current !== instance) return;
      recognition.current = null;
      setPhase("ready");
    };
    try { instance.start(); }
    catch {
      recognition.current = null;
      setPhase("ready");
      setNotice("माइक शुरू नहीं हुआ। फिर कोशिश करें।");
    }
  }

  function toggleMic() {
    micMuted.current = !micMuted.current;
    setMuted(micMuted.current);
    if (micMuted.current) {
      clearTimeout(nextTurn.current);
      stopRecognition();
      if (phase === "listening") setPhase("ready");
    }
  }

  function toggleSound() {
    soundEnabled.current = !soundEnabled.current;
    setSound(soundEnabled.current);
    if (!soundEnabled.current && playback.current) {
      stopPlayback();
      readyForNextTurn();
    }
  }

  const status = {
    ready: muted ? "माइक बंद है" : SpeechRecognition ? "बात शुरू करने के लिए माइक दबाएँ" : "इस ब्राउज़र में माइक से सवाल उपलब्ध नहीं है",
    listening: "सुन रहे हैं…",
    thinking: "उत्तर तैयार हो रहा है…",
    speaking: "पंडितजी बोल रहे हैं…"
  }[phase];
  const elapsed = [Math.floor(seconds / 60), seconds % 60].map(n => String(n).padStart(2, "0")).join(":");

  return (
    <dialog ref={dialog} className="pandit-call" aria-labelledby="pandit-call-title" onKeyDown={event => { if (event.key === "Escape") event.stopPropagation(); }} onCancel={event => {
      event.preventDefault();
      event.stopPropagation();
      onClose();
    }}>
      <div className="pandit-call-top"><span>AURA RUDRAKSHA</span><time aria-label="बातचीत की अवधि">{elapsed}</time></div>
      <div className="pandit-call-identity">
        <div className="pandit-call-avatar" data-phase={phase} aria-hidden="true">ॐ</div>
        <h2 id="pandit-call-title">AI पंडितजी</h2>
        <span>वैदिक परामर्श · आवाज़ में</span>
      </div>
      <p className="pandit-call-status" role="status">{notice || status}</p>
      <div className="pandit-call-conversation" ref={transcript} aria-label="बातचीत">
        {messages.length === 0 && <p>नमस्ते। आप अपना सवाल पूछ सकते हैं।{birthDetails ? " आपके जन्म विवरण परामर्श में उपलब्ध हैं।" : ""}</p>}
        {messages.map((entry, index) => <p key={index} data-sender={entry.sender}><strong>{entry.sender === "user" ? "आप" : "पंडितजी"}</strong>{entry.text}</p>)}
      </div>
      {(showKeyboard || !SpeechRecognition) && <form className="pandit-call-form" onSubmit={event => {
        event.preventDefault();
        handsFree.current = false;
        void submit(typed);
      }}>
        <input aria-label="सवाल लिखें" placeholder="अपना सवाल लिखें…" value={typed} onChange={event => setTyped(event.target.value)} maxLength={1000} />
        <button type="submit" aria-label="सवाल भेजें" disabled={!typed.trim() || phase === "thinking"}><Send size={18} /></button>
      </form>}
      <div className="pandit-call-controls">
        <button type="button" onClick={toggleSound} aria-pressed={!sound}>{sound ? <Volume2 /> : <VolumeX />}<span>{sound ? "आवाज़" : "आवाज़ बंद"}</span></button>
        <button type="button" className="pandit-call-end" onClick={onClose} aria-label="बातचीत समाप्त करें"><PhoneOff /><span>समाप्त</span></button>
        <button type="button" onClick={toggleMic} aria-pressed={muted}>{muted ? <MicOff /> : <Mic />}<span>{muted ? "अनम्यूट" : "म्यूट"}</span></button>
      </div>
      <div className="pandit-call-actions">
        <button type="button" className="pandit-call-talk" disabled={!SpeechRecognition || muted || phase === "thinking"} onClick={() => {
          if (phase === "listening") { recognition.current?.stop(); return; }
          handsFree.current = true;
          listen();
        }}><Mic size={16} />{phase === "listening" ? "बोलना पूरा हुआ" : phase === "speaking" ? "बीच में बोलें" : "बात शुरू करें"}</button>
        {SpeechRecognition && <button type="button" className="pandit-call-keyboard" aria-label="सवाल लिखने का विकल्प" aria-expanded={showKeyboard} onClick={() => setShowKeyboard(value => !value)}><Keyboard size={19} /></button>}
      </div>
    </dialog>
  );
}
