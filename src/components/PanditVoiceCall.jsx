import React, { useEffect, useRef, useState } from "react";
import { Keyboard, Mic, MicOff, PhoneOff, Send, Volume2, VolumeX } from "lucide-react";
import { auraChatStore } from "../lib/auraChatStore";
import { shouldRetryQuietListen, speechSentences, voicePlainText } from "../lib/callSpeech";
import { auraAiClient } from "../lib/auraAiClient";
import { hasCachedPsi } from "../lib/kokoroHindiAssets";
import { AuraAIMessageContent } from "./AuraAIMessageContent";
import "./PanditVoiceCall.css";

export function PanditVoiceCall({ onClose, birthDetails, conversationId, autoListen = true }) {
  const [voiceModel, setVoiceModel] = useState("browser");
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
  const opening = useRef(null);
  const connecting = useRef(null);
  const playback = useRef(null);
  const nextTurn = useRef(null);
  const handsFree = useRef(false);
  const quietRetryUsed = useRef(false);
  const manualRecognitionStop = useRef(false);
  const micMuted = useRef(false);
  const soundEnabled = useRef(true);
  const owner = useRef(auraChatStore.getCurrentUserUid());
  const history = useRef(auraChatStore.getMessages("panditji").filter(message => !message.id?.startsWith("init_")).slice(-8));
  const queue = useRef([]);
  const worker = useRef(null);
  const workerCalls = useRef(new Map());
  const audioContext = useRef(null);
  const kokoroReady = useRef(false);
  const epoch = useRef(0);
  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;

  useEffect(() => {
    const element = dialog.current;
    element.showModal();
    if (autoListen && SpeechRecognition) {
      handsFree.current = true;
      opening.current = setTimeout(listen, 0);
    }
    let closed = false;
    void hasCachedPsi(window.caches).then(cached => {
      if (cached && !closed) void enableKokoro();
    });
    const started = Date.now();
    const timer = setInterval(() => setSeconds(Math.floor((Date.now() - started) / 1000)), 250);
    return () => {
      closed = true;
      handsFree.current = false;
      clearInterval(timer);
      clearTimeout(opening.current);
      clearTimeout(nextTurn.current);
      request.current?.abort();
      stopRecognition();
      stopPlayback();
      worker.current?.terminate();
      worker.current = null;
      workerCalls.current.forEach(resolve => resolve(null));
      workerCalls.current.clear();
      void audioContext.current?.close().catch(() => {});
      element.close();
    };
  }, []);

  useEffect(() => {
    if (transcript.current) transcript.current.scrollTop = transcript.current.scrollHeight;
  }, [messages]);

  function stopRecognition() {
    clearTimeout(connecting.current);
    const instance = recognition.current;
    if (!instance) return;
    recognition.current = null;
    instance.onstart = instance.onresult = instance.onerror = instance.onend = null;
    instance.abort();
  }

  function stopPlayback() {
    epoch.current++;
    queue.current = [];
    const active = playback.current;
    playback.current = null;
    if (active?.stop) {
      try { active.stop(); } catch {}
    }
    window.speechSynthesis?.cancel();
  }

  function readyForNextTurn() {
    setPhase("ready");
    if (handsFree.current && !micMuted.current && SpeechRecognition) {
      clearTimeout(nextTurn.current);
      nextTurn.current = setTimeout(listen, 480);
    }
  }

  function askWorker(text) {
    if (!worker.current) return Promise.resolve(null);
    const id = crypto.randomUUID();
    return new Promise(resolve => {
      const timer = setTimeout(() => {
        workerCalls.current.delete(id);
        resolve(null);
      }, text ? 12_000 : 190_000);
      workerCalls.current.set(id, data => { clearTimeout(timer); resolve(data); });
      worker.current.postMessage({ id, text });
    });
  }

  async function enableKokoro() {
    if (worker.current || !window.AudioContext || !window.Worker) return;
    const context = audioContext.current || new AudioContext();
    audioContext.current = context;
    void context.resume().catch(() => {});
    setVoiceModel("loading");
    try {
      const engine = new Worker(new URL("../lib/kokoroHindi.worker.js", import.meta.url), { type: "module" });
      worker.current = engine;
      engine.onmessage = ({ data }) => {
        const resolve = workerCalls.current.get(data.id);
        workerCalls.current.delete(data.id);
        resolve?.(data.error ? null : data);
      };
      engine.onerror = () => {
        workerCalls.current.forEach(resolve => resolve(null));
        workerCalls.current.clear();
      };
      const loaded = await askWorker();
      if (worker.current !== engine) return;
      kokoroReady.current = Boolean(loaded);
      setVoiceModel(loaded ? "kokoro" : "failed");
      if (!loaded) {
        engine.terminate();
        worker.current = null;
        await context.close().catch(() => {});
        audioContext.current = null;
      }
    } catch {
      setVoiceModel("failed");
      await context.close().catch(() => {});
      audioContext.current = null;
    }
  }

  async function playQueue() {
    if (playback.current || !soundEnabled.current) return;
    const next = queue.current.shift();
    if (!next) {
      if (!request.current) readyForNextTurn();
      else setPhase("thinking");
      return;
    }
    const generation = epoch.current;
    const ticket = {};
    playback.current = ticket;
    const done = () => {
      if (epoch.current !== generation || playback.current !== ticket) return;
      playback.current = null;
      void playQueue();
    };
    const text = voicePlainText(next);
    if (!text) { done(); return; }

    if (kokoroReady.current && /[\u0900-\u097f]/.test(text)) {
      const result = await askWorker(text);
      if (epoch.current !== generation || playback.current !== ticket) return;
      if (result?.samples?.length && audioContext.current?.state === "running") {
        try {
          const context = audioContext.current;
          const buffer = context.createBuffer(1, result.samples.length, 24000);
          buffer.copyToChannel(result.samples, 0);
          const source = context.createBufferSource();
          source.buffer = buffer;
          source.connect(context.destination);
          ticket.stop = () => source.stop();
          source.onended = done;
          source.start();
          setPhase("speaking");
          return;
        } catch {}
      }
    }

    if (!window.speechSynthesis || !window.SpeechSynthesisUtterance) {
      setNotice("इस डिवाइस पर आवाज़ उपलब्ध नहीं है। जवाब नीचे पढ़ें।");
      done();
      return;
    }
    if (kokoroReady.current) setNotice("इस वाक्य के लिए ब्राउज़र की आवाज़ इस्तेमाल हो रही है।");
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = /[\u0900-\u097f]/.test(text) ? "hi-IN" : "en-IN";
    utterance.rate = 0.96;
    utterance.voice = window.speechSynthesis.getVoices().find(voice => voice.lang.slice(0, 2) === utterance.lang.slice(0, 2)) || null;
    utterance.onend = done;
    utterance.onerror = () => {
      if (epoch.current !== generation) return;
      setNotice("आवाज़ नहीं चल पाई। जवाब नीचे पढ़ सकते हैं।");
      done();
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
    const user = { id: crypto.randomUUID(), sender: "user", text: question, channel: "voice", timestamp: new Date().toISOString() };
    const ai = { id: crypto.randomUUID(), sender: "ai", text: "", channel: "voice" };
    setNotice("");
    setTyped("");
    setPhase("thinking");
    setMessages(previous => [...previous, user, ai]);
    let sentenceCount = 0;
    const update = (text, finished = false) => {
      if (controller.signal.aborted) return;
      const visible = text.split(/\[AURA_KEYWORDS\]/i)[0];
      setMessages(previous => previous.map(entry => entry.id === ai.id ? { ...ai, text: visible } : entry));
      const sentences = speechSentences(visible, finished);
      if (soundEnabled.current) queue.current.push(...sentences.slice(sentenceCount));
      sentenceCount = Math.max(sentenceCount, sentences.length);
      if (queue.current.length) void playQueue();
    };
    const transport = new AbortController();
    const cancelTransport = () => transport.abort();
    controller.signal.addEventListener("abort", cancelTransport, { once: true });
    const timer = setTimeout(cancelTransport, 28_000);
    let result;
    try {
      result = await auraAiClient.sendMessageStream({
      message: question, conversationId, mode: "panditji", birthDetails,
      history: history.current.slice(-8),
      panditPreferences: { responseStyle: "balanced", chartStyle: "auto" },
      voiceCall: true, signal: transport.signal,
      onChunk: (_delta, text) => update(text)
      });
    } catch {
      // Leave the failed question in the composer rather than stalling the call.
    } finally {
      clearTimeout(timer);
      controller.signal.removeEventListener("abort", cancelTransport);
    }
    if (controller.signal.aborted) return;
    request.current = null;
    if (!result?.text || result.isStaticFallback || result.aborted) {
      stopPlayback();
      handsFree.current = false;
      setMessages(previous => previous.filter(entry => entry.id !== ai.id && entry.id !== user.id));
      setPhase("ready");
      setTyped(question);
      setShowKeyboard(true);
      setNotice("जवाब नहीं मिला। सवाल दोबारा भेजें।");
      return;
    }
    const reply = { ...ai, text: result.text.split(/\[AURA_KEYWORDS\]/i)[0].trim(), timestamp: new Date().toISOString(), kundali: result.kundali || null };
    history.current = [...history.current, user, reply].slice(-8);
    if (owner.current === auraChatStore.getCurrentUserUid() && conversationId === auraChatStore.getConversationId()) {
      for (const mode of ["panditji", "standard"]) {
        const current = [...auraChatStore.getMessages(mode), user, reply];
        auraChatStore.saveMessages(current, mode, true);
        auraChatStore.saveSessionToHistory(mode, current, conversationId);
      }
    }
    update(reply.text, true);
    if (!playback.current && !queue.current.length) readyForNextTurn();
  }

  function listen() {
    if (!SpeechRecognition || micMuted.current || recognition.current) return;
    if (request.current) { request.current.abort(); request.current = null; }
    clearTimeout(nextTurn.current);
    stopPlayback();
    let recognitionError = "";
    manualRecognitionStop.current = false;
    const instance = new SpeechRecognition();
    recognition.current = instance;
    instance.lang = "hi-IN";
    instance.onstart = () => {
      clearTimeout(connecting.current);
      if (recognition.current === instance) { setNotice(""); setPhase("listening"); }
    };
    instance.onresult = event => {
      const words = event.results[event.resultIndex]?.[0]?.transcript;
      if (recognition.current === instance && words?.trim()) {
        quietRetryUsed.current = false;
        void submit(words);
      }
    };
    instance.onerror = event => {
      if (recognition.current !== instance) return;
      clearTimeout(connecting.current);
      recognitionError = event.error || "unknown";
      if (recognitionError === "no-speech") return;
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
      clearTimeout(connecting.current);
      recognition.current = null;
      if (shouldRetryQuietListen({ handsFree: handsFree.current, muted: micMuted.current,
        retryUsed: quietRetryUsed.current, stopped: manualRecognitionStop.current, error: recognitionError })) {
        quietRetryUsed.current = true;
        readyForNextTurn();
        return;
      }
      handsFree.current = false;
      setPhase("ready");
      if (recognitionError === "no-speech" || !recognitionError) {
        setNotice("आवाज़ नहीं मिली। फिर बोलने के लिए माइक दबाएँ।");
      }
    };
    try {
      setPhase("connecting");
      connecting.current = setTimeout(() => {
        if (recognition.current !== instance) return;
        stopRecognition();
        handsFree.current = false;
        setPhase("ready");
        setNotice("माइक कनेक्ट नहीं हुआ। फिर कोशिश करें या सवाल लिखें।");
        setShowKeyboard(true);
      }, 15_000);
      instance.start();
    }
    catch {
      clearTimeout(connecting.current);
      recognition.current = null;
      handsFree.current = false;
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
      if (phase === "listening" || phase === "connecting") setPhase("ready");
    } else if (!request.current && !playback.current) {
      quietRetryUsed.current = false;
      handsFree.current = true;
      listen();
    }
  }

  function toggleSound() {
    soundEnabled.current = !soundEnabled.current;
    setSound(soundEnabled.current);
    if (!soundEnabled.current) {
      stopPlayback();
      if (request.current) setPhase("thinking");
      else readyForNextTurn();
    }
  }

  const status = {
    ready: muted ? "माइक बंद है" : SpeechRecognition ? "बात शुरू करने के लिए माइक दबाएँ" : "इस ब्राउज़र में माइक से सवाल उपलब्ध नहीं है",
    connecting: "माइक कनेक्ट हो रहा है…",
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
        <span>वैदिक परामर्श · AI की आवाज़</span>
      </div>
      <button type="button" className="pandit-call-voice" disabled={voiceModel === "loading"} onClick={() => {
        if (voiceModel !== "kokoro") { void enableKokoro(); return; }
        kokoroReady.current = false;
        worker.current?.terminate();
        worker.current = null;
        workerCalls.current.forEach(resolve => resolve(null));
        workerCalls.current.clear();
        setVoiceModel("browser");
      }}>
        {{ browser: "ब्राउज़र आवाज़ · Psi हिंदी चुनें (92 MB)", loading: "Psi हिंदी लोड हो रही है…", kokoro: "Psi हिंदी · ब्राउज़र आवाज़ चुनें", failed: "ब्राउज़र आवाज़ · Psi फिर लोड करें" }[voiceModel]}
      </button>
      <p className="pandit-call-status" role="status">{notice || status}</p>
      <div className="pandit-call-conversation" ref={transcript} aria-label="बातचीत">
        {messages.length === 0 && <p>नमस्ते। आप अपना सवाल पूछ सकते हैं। सवाल और जवाब लिखित चैट में सहेजे जाते हैं।{birthDetails ? " आपके जन्म विवरण परामर्श में उपलब्ध हैं।" : ""}</p>}
        {messages.map(entry => <div key={entry.id} className="pandit-call-turn" data-sender={entry.sender}>
          <strong className="pandit-call-speaker">{entry.sender === "user" ? "आप" : "पंडितजी"}</strong>
          {entry.sender === "user" ? entry.text : <AuraAIMessageContent text={entry.text} sender="ai" />}
        </div>)}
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
        <button type="button" className="pandit-call-talk" disabled={!SpeechRecognition || muted || phase === "connecting"} onClick={() => {
          if (phase === "listening") {
            manualRecognitionStop.current = true;
            recognition.current?.stop();
            return;
          }
          void audioContext.current?.resume().catch(() => {});
          quietRetryUsed.current = false;
          handsFree.current = true;
          listen();
        }}><Mic size={16} />{phase === "listening" ? "बोलना पूरा हुआ" : (phase === "speaking" || phase === "thinking") ? "बीच में बोलें" : "बात शुरू करें"}</button>
        {SpeechRecognition && <button type="button" className="pandit-call-keyboard" aria-label="सवाल लिखने का विकल्प" aria-expanded={showKeyboard} onClick={() => setShowKeyboard(value => !value)}><Keyboard size={19} /></button>}
      </div>
    </dialog>
  );
}
