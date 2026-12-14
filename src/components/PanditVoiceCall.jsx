import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  Bluetooth,
  Copy,
  Headphones,
  Keyboard,
  Maximize2,
  MessageSquare,
  Mic,
  MicOff,
  Minimize2,
  Phone,
  PhoneOff,
  Send,
  Speaker,
  Volume2,
  VolumeX,
  WifiOff
} from "lucide-react";
import { auraChatStore } from "../lib/auraChatStore";
import { sanitizeTextForSpeech, speechSentences } from "../lib/callSpeech";
import { auraAiClient } from "../lib/auraAiClient";
import {
  ContinuousSpeechController,
  isLowMemoryDevice,
  listAudioOutputDevices,
  supportsAudioOutputSelection,
  supportsSpeechRecognition
} from "../lib/voiceCallEngine";
import { PanditjiPortraitSVG } from "./PanditjiPortraitSVG";
import "./PanditVoiceCall.css";

export const VOICE_CALL_STATES = {
  IDLE: "Idle",
  CONNECTING: "Connecting",
  LISTENING: "Listening",
  THINKING: "Thinking",
  SPEAKING: "Speaking",
  MUTED: "Muted",
  INTERRUPTED: "Interrupted",
  RECONNECTING: "Reconnecting",
  ENDED: "Ended",
  MIC_UNAVAILABLE: "MicUnavailable",
  ERROR: "Error"
};

const STATE_STATUS_LABELS = {
  [VOICE_CALL_STATES.IDLE]: "कॉल तैयार है",
  [VOICE_CALL_STATES.CONNECTING]: "माइक शुरू हो रहा है…",
  [VOICE_CALL_STATES.LISTENING]: "पंडितजी सुन रहे हैं — बोलिए",
  [VOICE_CALL_STATES.THINKING]: "पंडितजी विचार कर रहे हैं...",
  [VOICE_CALL_STATES.SPEAKING]: "पंडितजी बोल रहे हैं",
  [VOICE_CALL_STATES.MUTED]: "माइक म्यूट है",
  [VOICE_CALL_STATES.INTERRUPTED]: "आपकी बात सुनी जा रही है...",
  [VOICE_CALL_STATES.RECONNECTING]: "नेटवर्क पुनः जुड़ रहा है...",
  [VOICE_CALL_STATES.ENDED]: "कॉल समाप्त हुई",
  [VOICE_CALL_STATES.MIC_UNAVAILABLE]: "वॉइस पहचान उपलब्ध नहीं है",
  [VOICE_CALL_STATES.ERROR]: "कनेक्शन में समस्या — पुनः प्रयास करें"
};

function formatTimer(totalSeconds) {
  const mins = String(Math.floor(totalSeconds / 60)).padStart(2, "0");
  const secs = String(totalSeconds % 60).padStart(2, "0");
  return `${mins}:${secs}`;
}

export function PanditVoiceCall({ onClose, onSwitchToText, birthDetails, conversationId }) {
  const [callState, setCallState] = useState(VOICE_CALL_STATES.CONNECTING);
  const [voiceEngine, setVoiceEngine] = useState("loading");
  const [kokoroProvider, setKokoroProvider] = useState("wasm");
  const [notice, setNotice] = useState("");
  const [micNotice, setMicNotice] = useState("");
  const [messages, setMessages] = useState([]);
  const [interimText, setInterimText] = useState("");
  const [muted, setMuted] = useState(false);
  const [sound, setSound] = useState(true);
  const [seconds, setSeconds] = useState(0);
  const [micLevel, setMicLevel] = useState(0);
  const [typed, setTyped] = useState("");
  const [showKeyboard, setShowKeyboard] = useState(false);
  const [isMinimized, setIsMinimized] = useState(false);
  const [isExpanded, setIsExpanded] = useState(false);
  const [copiedTranscript, setCopiedTranscript] = useState(false);

  const [audioOutputs, setAudioOutputs] = useState([]);
  const [selectedSinkId, setSelectedSinkId] = useState("default");
  const [showOutputMenu, setShowOutputMenu] = useState(false);
  const [sinkSelectionSupported] = useState(() => supportsAudioOutputSelection());
  const [sttSupported] = useState(() => supportsSpeechRecognition());

  const dialogRef = useRef(null);
  const speakerCooldown = useRef(null);
  const spokenParts = useRef([]);
  const transcriptRef = useRef(null);
  const outputAudioRef = useRef(null);
  const requestRef = useRef(null);
  const playbackRef = useRef(null);
  const queueRef = useRef([]);
  const workerRef = useRef(null);
  const workerCallsRef = useRef(new Map());
  const audioContextRef = useRef(null);
  const kokoroReadyRef = useRef(false);
  const kokoroProviderRef = useRef("wasm");
  const speechCtrlRef = useRef(null);
  const epochRef = useRef(0);
  const callStateRef = useRef(VOICE_CALL_STATES.CONNECTING);
  const micMutedRef = useRef(false);
  const soundEnabledRef = useRef(true);
  const secondsRef = useRef(0);
  const callIdRef = useRef(`call_${Date.now()}`);
  const callStartedIsoRef = useRef(new Date().toISOString());
  const endedSavedRef = useRef(false);
  const ownerRef = useRef(auraChatStore.getCurrentUserUid());
  const messagesRef = useRef([]);
  const historyRef = useRef(
    auraChatStore
      .getMessages("panditji")
      .filter(message => !message.id?.startsWith("init_"))
      .slice(-8)
  );

  const setStateSafe = useCallback((nextState) => {
    callStateRef.current = nextState;
    setCallState(nextState);
  }, []);

  useEffect(() => {
    messagesRef.current = messages;
    if (transcriptRef.current) {
      transcriptRef.current.scrollTop = transcriptRef.current.scrollHeight;
    }
  }, [messages, interimText]);

  const stopPlayback = useCallback(() => {
    clearTimeout(speakerCooldown.current);
    epochRef.current++;
    queueRef.current = [];
    const active = playbackRef.current;
    playbackRef.current = null;
    if (active?.stop) {
      try {
        active.stop();
      } catch {}
    }
    if (outputAudioRef.current) {
      try {
        outputAudioRef.current.pause();
        outputAudioRef.current.removeAttribute("src");
      } catch {}
    }
  }, []);

  const persistSummaryOnce = useCallback(() => {
    if (endedSavedRef.current) return;
    endedSavedRef.current = true;
    const finalSecs = secondsRef.current;
    const msgs = messagesRef.current.filter(m => String(m?.text || "").trim().length > 0);
    const engineLabel = kokoroReadyRef.current ? `kokoro_psi_${kokoroProviderRef.current}` : "browser_hindi_fallback";
    if (msgs.length > 0 && ownerRef.current === auraChatStore.getCurrentUserUid() && conversationId === auraChatStore.getConversationId()) {
      const existing = auraChatStore.getMessages("panditji");
      const existingIds = new Set(existing.map(m => m.id));
      const toAppend = msgs.filter(m => !existingIds.has(m.id));
      if (toAppend.length > 0) {
        auraChatStore.saveMessages([...existing, ...toAppend], "panditji", true);
      }
    }
    if (msgs.length > 0 || finalSecs > 0) {
      auraChatStore.saveSessionToHistory("panditji", null, conversationId, {
        channel: "voice",
        callDurationSec: finalSecs,
        lastCallAt: new Date().toISOString(),
        voiceEngine: engineLabel
      });
      void auraAiClient.saveVoiceCallSummary(conversationId, {
        callId: callIdRef.current,
        startedAt: callStartedIsoRef.current,
        endedAt: new Date().toISOString(),
        durationSec: finalSecs,
        voiceEngine: engineLabel,
        turnCount: msgs.filter(m => m.sender === "user").length,
        messages: msgs
      });
    }
  }, [conversationId]);

  const cleanupAllResources = useCallback(() => {
    persistSummaryOnce();
    if (requestRef.current) {
      try {
        requestRef.current.abort();
      } catch {}
      requestRef.current = null;
    }
    stopPlayback();
    speechCtrlRef.current?.stop();
    speechCtrlRef.current = null;
    if (workerRef.current) {
      try {
        workerRef.current.terminate();
      } catch {}
      workerRef.current = null;
    }
    workerCallsRef.current.forEach(resolve => resolve(null));
    workerCallsRef.current.clear();
    if (audioContextRef.current) {
      void audioContextRef.current.close().catch(() => {});
      audioContextRef.current = null;
    }
  }, [persistSummaryOnce, stopPlayback]);

  const askWorker = useCallback((text) => {
    if (!workerRef.current) return Promise.resolve(null);
    const id = typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID() : `wk_${Date.now()}_${Math.random()}`;
    return new Promise(resolve => {
      const timer = setTimeout(() => {
        workerCallsRef.current.delete(id);
        resolve(null);
      }, text ? 14_000 : 120_000);
      workerCallsRef.current.set(id, data => {
        clearTimeout(timer);
        resolve(data);
      });
      workerRef.current.postMessage({ id, text, speed: 0.98 });
    });
  }, []);

  const resumeListeningAfterTurn = useCallback(() => {
    if (callStateRef.current === VOICE_CALL_STATES.ENDED) return;
    if (micMutedRef.current) {
      speechCtrlRef.current?.setPaused(true);
      setStateSafe(VOICE_CALL_STATES.MUTED);
      return;
    }
    clearTimeout(speakerCooldown.current);
    const resume = () => {
      if (micMutedRef.current || requestRef.current || playbackRef.current || callStateRef.current === VOICE_CALL_STATES.ENDED) return;
      const speechCtrl = speechCtrlRef.current;
      if (speechCtrl?.recognition) return;
      setStateSafe(speechCtrl?.active ? VOICE_CALL_STATES.CONNECTING : VOICE_CALL_STATES.MIC_UNAVAILABLE);
      speechCtrl?.setPaused(false);
    };
    if (spokenParts.current.length) speakerCooldown.current = setTimeout(resume, 900);
    else resume();
  }, [setStateSafe]);

  const encodeWavBlob = useCallback((float32Samples, sampleRate = 24000) => {
    const buffer = new ArrayBuffer(44 + float32Samples.length * 2);
    const view = new DataView(buffer);
    const writeStr = (offset, str) => {
      for (let i = 0; i < str.length; i++) view.setUint8(offset + i, str.charCodeAt(i));
    };
    writeStr(0, "RIFF");
    view.setUint32(4, 36 + float32Samples.length * 2, true);
    writeStr(8, "WAVE");
    writeStr(12, "fmt ");
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true);
    view.setUint16(22, 1, true);
    view.setUint32(24, sampleRate, true);
    view.setUint32(28, sampleRate * 2, true);
    view.setUint16(32, 2, true);
    view.setUint16(34, 16, true);
    writeStr(36, "data");
    view.setUint32(40, float32Samples.length * 2, true);
    let offset = 44;
    for (let i = 0; i < float32Samples.length; i++, offset += 2) {
      const clamped = Math.max(-1, Math.min(1, float32Samples[i]));
      view.setInt16(offset, clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff, true);
    }
    return new Blob([view], { type: "audio/wav" });
  }, []);

  const playQueue = useCallback(async () => {
    if (playbackRef.current || !soundEnabledRef.current) return;
    const next = queueRef.current.shift();
    if (!next) {
      if (requestRef.current) {
        setStateSafe(VOICE_CALL_STATES.THINKING);
      } else {
        resumeListeningAfterTurn();
      }
      return;
    }

    const generation = epochRef.current;
    const ticket = {};
    playbackRef.current = ticket;

    // Prevent AI from listening to its own loudspeaker output
    speechCtrlRef.current?.setPaused(true);

    const done = () => {
      if (epochRef.current !== generation || playbackRef.current !== ticket) return;
      playbackRef.current = null;
      void playQueue();
    };

    const spokenText = sanitizeTextForSpeech(next);
    if (spokenText) spokenParts.current = [...spokenParts.current, spokenText].slice(-6);
    if (!spokenText) {
      done();
      return;
    }

    if (kokoroReadyRef.current) {
      const result = await askWorker(spokenText);
      if (epochRef.current !== generation || playbackRef.current !== ticket) return;
      if (result?.samples?.length) {
        const useElementSink = sinkSelectionSupported && selectedSinkId !== "default" && outputAudioRef.current;
        if (!useElementSink && audioContextRef.current) {
          try {
            if (audioContextRef.current.state === "suspended") {
              await audioContextRef.current.resume().catch(() => {});
            }
            if (audioContextRef.current.state === "running") {
              const context = audioContextRef.current;
              const buffer = context.createBuffer(1, result.samples.length, 24000);
              buffer.copyToChannel(result.samples, 0);
              const source = context.createBufferSource();
              source.buffer = buffer;
              source.connect(context.destination);
              let completed = false;
              const watchdog = setTimeout(() => {
                if (!completed) {
                  completed = true;
                  done();
                }
              }, Math.max(2500, Math.round(buffer.duration * 1000) + 1800));
              ticket.stop = () => {
                completed = true;
                clearTimeout(watchdog);
                try {
                  source.stop();
                } catch {}
              };
              source.onended = () => {
                if (!completed) {
                  completed = true;
                  clearTimeout(watchdog);
                  done();
                }
              };
              source.start();
              setStateSafe(VOICE_CALL_STATES.SPEAKING);
              return;
            }
          } catch {}
        }

        if (outputAudioRef.current) {
          try {
            const wavUrl = URL.createObjectURL(encodeWavBlob(result.samples, 24000));
            const audioEl = outputAudioRef.current;
            audioEl.src = wavUrl;
            if (sinkSelectionSupported && selectedSinkId !== "default" && typeof audioEl.setSinkId === "function") {
              await audioEl.setSinkId(selectedSinkId).catch(() => {});
            }
            let completed = false;
            const estMs = Math.max(3500, Math.round((result.samples.length / 24000) * 1000) + 2000);
            const watchdog = setTimeout(() => {
              if (!completed) {
                completed = true;
                URL.revokeObjectURL(wavUrl);
                done();
              }
            }, estMs);
            ticket.stop = () => {
              completed = true;
              clearTimeout(watchdog);
              audioEl.pause();
              URL.revokeObjectURL(wavUrl);
            };
            audioEl.onended = () => {
              if (!completed) {
                completed = true;
                clearTimeout(watchdog);
                URL.revokeObjectURL(wavUrl);
                done();
              }
            };
            audioEl.onerror = () => {
              if (!completed) {
                completed = true;
                clearTimeout(watchdog);
                URL.revokeObjectURL(wavUrl);
                done();
              }
            };
            setStateSafe(VOICE_CALL_STATES.SPEAKING);
            await audioEl.play();
            return;
          } catch {}
        }
      }
    }

    if (typeof window === "undefined" || !window.speechSynthesis || !window.SpeechSynthesisUtterance) {
      done();
      return;
    }

    const utterance = new SpeechSynthesisUtterance(spokenText);
    utterance.lang = /[\u0900-\u097f]/.test(spokenText) ? "hi-IN" : "en-IN";
    utterance.rate = 0.98;
    utterance.pitch = 0.96;
    const voices = window.speechSynthesis.getVoices() || [];
    utterance.voice =
      voices.find(v => v.lang?.toLowerCase().startsWith("hi") && /male|hemant|prabhat|madhur|rishi|kalpana/i.test(v.name || "")) ||
      voices.find(v => v.lang?.slice(0, 2) === utterance.lang.slice(0, 2)) ||
      null;

    let synthDone = false;
    const wordCount = spokenText.split(/\s+/).filter(Boolean).length;
    let audioStarted = false;
    utterance.onstart = () => { audioStarted = true; };
    const keepAliveId = setInterval(() => {
      try {
        if (window.speechSynthesis?.paused) window.speechSynthesis.resume();
      } catch {}
    }, 3000);
    const synthWatchdog = setTimeout(() => {
      if (!synthDone) {
        synthDone = true;
        clearInterval(keepAliveId);
        window.speechSynthesis?.cancel();
        if (!audioStarted) setNotice("डिवाइस से आवाज़ नहीं आई। जवाब पढ़ें या दोबारा सुनें।");
        done();
      }
    }, Math.max(5000, wordCount * 950 + 2500));

    ticket.stop = () => {
      synthDone = true;
      clearInterval(keepAliveId);
      clearTimeout(synthWatchdog);
      try {
        window.speechSynthesis?.cancel();
      } catch {}
    };
    utterance.onend = () => {
      if (!synthDone) {
        synthDone = true;
        clearInterval(keepAliveId);
        clearTimeout(synthWatchdog);
        done();
      }
    };
    utterance.onerror = () => {
      if (!synthDone) {
        synthDone = true;
        clearInterval(keepAliveId);
        clearTimeout(synthWatchdog);
        if (epochRef.current === generation) {
          setNotice("आवाज़ नहीं चल पाई। जवाब नीचे पढ़ें या फिर सुनें।");
          done();
        }
      }
    };
    setStateSafe(VOICE_CALL_STATES.SPEAKING);
    window.speechSynthesis.speak(utterance);
  }, [askWorker, encodeWavBlob, resumeListeningAfterTurn, selectedSinkId, setStateSafe, sinkSelectionSupported]);

  const handleUserInterruption = useCallback(() => {
    if (callStateRef.current !== VOICE_CALL_STATES.SPEAKING && callStateRef.current !== VOICE_CALL_STATES.THINKING) {
      return;
    }
    setStateSafe(VOICE_CALL_STATES.INTERRUPTED);
    if (requestRef.current) {
      try {
        requestRef.current.abort();
      } catch {}
      requestRef.current = null;
    }
    stopPlayback();
    setTimeout(() => {
      if (callStateRef.current === VOICE_CALL_STATES.INTERRUPTED) {
        resumeListeningAfterTurn();
      }
    }, 180);
  }, [resumeListeningAfterTurn, setStateSafe, stopPlayback]);

  const submitQuestion = useCallback(async (rawQuestion) => {
    const question = String(rawQuestion || "").trim().slice(0, 1000);
    if (!question) return;

    if (requestRef.current) {
      try {
        requestRef.current.abort();
      } catch {}
      requestRef.current = null;
    }
    stopPlayback();
    speechCtrlRef.current?.setPaused(true);

    const controller = new AbortController();
    requestRef.current = controller;
    const userMsg = {
      id: `v_u_${Date.now()}`,
      sender: "user",
      text: question,
      channel: "voice",
      timestamp: new Date().toISOString()
    };
    const aiMsg = {
      id: `v_a_${Date.now()}`,
      sender: "ai",
      text: "",
      channel: "voice",
      timestamp: new Date().toISOString()
    };

    setNotice("");
    setMicNotice("");
    setTyped("");
    setInterimText("");
    setStateSafe(VOICE_CALL_STATES.THINKING);
    setMessages(prev => [...prev, userMsg, aiMsg]);

    let sentenceCount = 0;
    const updateStreamingReply = (fullText, finished = false) => {
      if (controller.signal.aborted) return;
      const rawVisible = String(fullText || "").split(/\[AURA_KEYWORDS\]/i)[0];
      const visible = sanitizeTextForSpeech(rawVisible) || rawVisible.trim();
      setMessages(prev => prev.map(entry => (entry.id === aiMsg.id ? { ...aiMsg, text: visible } : entry)));
      const sentences = speechSentences(visible, finished);
      if (soundEnabledRef.current && sentences.length > sentenceCount) {
        queueRef.current.push(...sentences.slice(sentenceCount));
        sentenceCount = sentences.length;
        if (queueRef.current.length && !playbackRef.current) {
          void playQueue();
        }
      }
    };

    const result = await auraAiClient.sendMessageStream({
      message: question,
      conversationId,
      mode: "panditji",
      birthDetails,
      history: historyRef.current.slice(-6),
      panditPreferences: { responseStyle: "balanced", chartStyle: "auto" },
      voiceCall: true,
      signal: typeof AbortSignal?.any === "function"
        ? AbortSignal.any([controller.signal, AbortSignal.timeout(30_000)])
        : controller.signal,
      onChunk: (_delta, text) => updateStreamingReply(text, false)
    });

    if (controller.signal.aborted) return;
    requestRef.current = null;

    if (!result?.text || result.isStaticFallback || result.aborted) {
      stopPlayback();
      setMessages(prev => prev.filter(entry => entry.id !== aiMsg.id));
      setNotice("नेटवर्क अस्थायी रूप से धीमा है — कृपया दोबारा बोलें या लिखें।");
      setShowKeyboard(true);
      resumeListeningAfterTurn();
      return;
    }

    const cleanFinalText = sanitizeTextForSpeech(result.text) || result.text.split(/\[AURA_KEYWORDS\]/i)[0].trim();
    const replyMsg = {
      ...aiMsg,
      text: cleanFinalText,
      timestamp: new Date().toISOString(),
      kundali: result.kundali || null
    };
    setMessages(prev => prev.map(entry => (entry.id === aiMsg.id ? replyMsg : entry)));
    historyRef.current = [...historyRef.current, userMsg, replyMsg].slice(-8);

    if (ownerRef.current === auraChatStore.getCurrentUserUid() && conversationId === auraChatStore.getConversationId()) {
      const merged = [...auraChatStore.getMessages("panditji"), userMsg, replyMsg];
      auraChatStore.saveMessages(merged, "panditji", true);
      auraChatStore.saveSessionToHistory("panditji", merged, conversationId, {
        channel: "voice",
        callDurationSec: secondsRef.current,
        lastCallAt: new Date().toISOString()
      });
    }

    updateStreamingReply(replyMsg.text, true);
    if (!playbackRef.current && !queueRef.current.length) {
      resumeListeningAfterTurn();
    }
  }, [birthDetails, conversationId, playQueue, resumeListeningAfterTurn, setStateSafe, stopPlayback]);

  // Ensure <dialog> re-opens cleanly whenever restoring from minimized pill
  useEffect(() => {
    if (isMinimized) return;
    const element = dialogRef.current;
    if (element && typeof element.showModal === "function" && !element.open) {
      try {
        element.showModal();
      } catch {}
    }
  }, [isMinimized]);

  const submitQuestionRef = useRef(submitQuestion);
  submitQuestionRef.current = submitQuestion;
  const resumeListeningAfterTurnRef = useRef(resumeListeningAfterTurn);
  resumeListeningAfterTurnRef.current = resumeListeningAfterTurn;
  const cleanupAllResourcesRef = useRef(cleanupAllResources);
  cleanupAllResourcesRef.current = cleanupAllResources;

  // Lifecycle: load Kokoro Psi and start continuous speech recognition.
  useEffect(() => {
    const element = dialogRef.current;
    if (element && typeof element.showModal === "function" && !element.open) {
      try {
        element.showModal();
      } catch {}
    }

    window.dispatchEvent(new Event("aura:stop-reader"));
    const startedAtMs = Date.now();
    const timerId = setInterval(() => {
      const nextSecs = Math.floor((Date.now() - startedAtMs) / 1000);
      secondsRef.current = nextSecs;
      setSeconds(nextSecs);
    }, 500);

    const onOnline = () => {
      setNotice("");
      resumeListeningAfterTurnRef.current();
    };
    const onOffline = () => {
      setStateSafe(VOICE_CALL_STATES.RECONNECTING);
      setNotice("इंटरनेट कनेक्शन बाधित हुआ — पुनः जुड़ने की प्रतीक्षा है...");
    };
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);

    const onDeviceChange = async () => {
      const outputs = await listAudioOutputDevices();
      setAudioOutputs(outputs);
    };
    navigator.mediaDevices?.addEventListener?.("devicechange", onDeviceChange);

    // 1. Load Kokoro Psi (hm_psi) worker unless low-memory mobile device
    const loadKokoroPsi = async () => {
      if (isLowMemoryDevice() || typeof window === "undefined" || !window.Worker || !window.AudioContext) {
        setVoiceEngine("browser");
        return;
      }
      try {
        const ctx = audioContextRef.current || new (window.AudioContext || window.webkitAudioContext)();
        audioContextRef.current = ctx;
        void ctx.resume().catch(() => {});
        const engine = new Worker(new URL("../lib/kokoroHindi.worker.js", import.meta.url), { type: "module" });
        workerRef.current = engine;
        engine.onmessage = ({ data }) => {
          const resolve = workerCallsRef.current.get(data.id);
          workerCallsRef.current.delete(data.id);
          resolve?.(data.error ? null : data);
        };
        engine.onerror = () => {
          workerCallsRef.current.forEach(resolve => resolve(null));
          workerCallsRef.current.clear();
        };
        const loaded = await askWorker("");
        if (workerRef.current !== engine) return;
        if (loaded) {
          kokoroReadyRef.current = true;
          const provider = loaded.provider || "wasm";
          kokoroProviderRef.current = provider;
          setKokoroProvider(provider);
          setVoiceEngine("kokoro_psi");
        } else {
          kokoroReadyRef.current = false;
          setVoiceEngine("browser");
          engine.terminate();
          workerRef.current = null;
        }
      } catch {
        setVoiceEngine("browser");
      }
    };
    void loadKokoroPsi();

    // 2. Start hands-free recognition
    let mounted = true;
    const initCallAudio = async () => {
      // Speech recognition owns the mic. A second open hardware capture can
      // block recognition on Android or flag the speaker output as speech.
      if (supportsAudioOutputSelection()) void onDeviceChange();

      const speechCtrl = new ContinuousSpeechController({
        lang: "hi-IN",
        onInterim: text => {
          if (mounted) {
            setInterimText(text);
            setMicLevel(text ? 0.55 : 0);
            if (text) setMicNotice("");
          }
        },
        onFinal: text => {
          if (!mounted || micMutedRef.current || requestRef.current || playbackRef.current) return;
          const normalize = value => value.normalize("NFC").toLocaleLowerCase("hi").replace(/[^\p{L}\p{M}\p{N}]+/gu, " ").trim();
          const phrase = normalize(text);
          if (phrase.length >= 9 && spokenParts.current.some(part => normalize(part).includes(phrase))) {
            setInterimText("");
            return;
          }
          void submitQuestionRef.current(text);
        },
        onError: code => {
          if (!mounted) return;
          setShowKeyboard(true);
          if (code === "no-transcript") {
            setMicNotice("अभी कोई शब्द पहचाना नहीं गया। माइक फिर शुरू करें या सवाल लिखें।");
            return;
          }
          setStateSafe(VOICE_CALL_STATES.MIC_UNAVAILABLE);
          if (code === "not-allowed" || code === "service-not-allowed") {
            setMicNotice("माइक्रोफ़ोन की अनुमति दें, फिर माइक शुरू करें। आप सवाल लिख भी सकते हैं।");
          } else if (code === "network") {
            setMicNotice("ब्राउज़र की वॉइस पहचान सेवा से संपर्क नहीं हुआ। माइक फिर शुरू करें या सवाल लिखें।");
          } else {
            setMicNotice("माइक या वॉइस पहचान शुरू नहीं हुई। फिर कोशिश करें या सवाल लिखें।");
          }
        },
        onStateChange: next => {
          if (mounted && next === "listening" && !micMutedRef.current && !requestRef.current && !playbackRef.current) {
            setStateSafe(VOICE_CALL_STATES.LISTENING);
          }
        }
      });
      speechCtrlRef.current = speechCtrl;

      if (speechCtrl.isSupported()) {
        if (!micMutedRef.current && !requestRef.current && !playbackRef.current) speechCtrl.start();
      } else {
        setMicNotice("इस ब्राउज़र में वॉइस पहचान उपलब्ध नहीं है। सवाल लिखें, पंडितजी आवाज़ में जवाब देंगे।");
        setShowKeyboard(true);
        setStateSafe(VOICE_CALL_STATES.MIC_UNAVAILABLE);
      }
    };

    const connectTimer = setTimeout(() => {
      if (mounted) void initCallAudio();
    }, 80);

    return () => {
      mounted = false;
      clearTimeout(connectTimer);
      clearInterval(timerId);
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
      navigator.mediaDevices?.removeEventListener?.("devicechange", onDeviceChange);
      cleanupAllResourcesRef.current();
      if (element && typeof element.close === "function" && element.open) {
        try {
          element.close();
        } catch {}
      }
    };
  }, [askWorker, setStateSafe]);

  const toggleMute = () => {
    const nextMuted = !micMutedRef.current;
    micMutedRef.current = nextMuted;
    setMuted(nextMuted);
    if (nextMuted) {
      speechCtrlRef.current?.setPaused(true);
      setInterimText("");
      setStateSafe(VOICE_CALL_STATES.MUTED);
    } else if (sttSupported && !speechCtrlRef.current?.active && !requestRef.current && !playbackRef.current) {
      restartMicrophone();
    } else {
      resumeListeningAfterTurn();
    }
  };

  const restartMicrophone = () => {
    if (micMutedRef.current || requestRef.current || playbackRef.current) return;
    clearTimeout(speakerCooldown.current);
    setMicNotice("");
    setInterimText("");
    setMicLevel(0);
    setStateSafe(VOICE_CALL_STATES.CONNECTING);
    speechCtrlRef.current?.start();
  };

  const toggleSpeaker = () => {
    const nextSound = !soundEnabledRef.current;
    soundEnabledRef.current = nextSound;
    setSound(nextSound);
    if (!nextSound) {
      stopPlayback();
      if (!micMutedRef.current) resumeListeningAfterTurn();
    }
  };

  const handleSelectAudioOutput = async (deviceId) => {
    setSelectedSinkId(deviceId);
    setShowOutputMenu(false);
    if (outputAudioRef.current && typeof outputAudioRef.current.setSinkId === "function") {
      try {
        await outputAudioRef.current.setSinkId(deviceId);
      } catch {
        setNotice("ऑडियो डिवाइस ब्राउज़र द्वारा बदला नहीं जा सका; सिस्टम सेटिंग से चुनें।");
      }
    }
  };

  const handleCopyTranscript = async () => {
    if (!messages.length) return;
    const text = messages
      .map(m => `${m.sender === "user" ? "आप" : "पंडितजी"}: ${m.text}`)
      .join("\n\n");
    try {
      await navigator.clipboard?.writeText(text);
      setCopiedTranscript(true);
      setTimeout(() => setCopiedTranscript(false), 1800);
    } catch {}
  };

  const handleEndCall = () => {
    setStateSafe(VOICE_CALL_STATES.ENDED);
    cleanupAllResources();
    onClose?.();
  };

  const handleSwitchToTextChat = () => {
    setStateSafe(VOICE_CALL_STATES.ENDED);
    cleanupAllResources();
    if (typeof onSwitchToText === "function") {
      onSwitchToText();
    } else {
      onClose?.();
    }
  };

  const activeWaveformHeight = (barIndex) => {
    const centerWeight = Math.max(0.35, 1 - Math.abs(barIndex - 5) * 0.14);
    if (callState === VOICE_CALL_STATES.MUTED || callState === VOICE_CALL_STATES.ENDED) return 5;
    if (callState === VOICE_CALL_STATES.SPEAKING) {
      const wave = 14 + ((barIndex * 5 + (seconds % 4) * 4) % 14);
      return Math.round(Math.max(7, wave * centerWeight));
    }
    if (callState === VOICE_CALL_STATES.LISTENING) {
      const base = Math.max(8, Math.round(micLevel * 28));
      return Math.min(28, Math.round((base + ((barIndex + 1) % 3) * 4) * centerWeight));
    }
    return Math.round((8 + (barIndex % 2) * 4) * centerWeight);
  };

  const isBluetoothActive = audioOutputs.some(d => d.deviceId === selectedSinkId && d.isBluetooth);
  const voiceBadgeText = voiceEngine === "kokoro_psi"
    ? `Kokoro Psi · ${kokoroProvider.toUpperCase()}`
    : voiceEngine === "loading"
      ? "Kokoro Psi लोड हो रहा है..."
      : "Browser Hindi Voice Fallback";

  const statusLabel = STATE_STATUS_LABELS[callState] || STATE_STATUS_LABELS[VOICE_CALL_STATES.LISTENING];

  if (isMinimized) {
    return (
      <div className="pandit-call-minimized" role="region" aria-label="सक्रिय पंडितजी कॉल">
        <button
          type="button"
          className="pandit-call-min-expand"
          onClick={() => setIsMinimized(false)}
          aria-label="कॉल स्क्रीन बड़ी करें"
        >
          <span className="pandit-call-island-avatar" aria-hidden="true">
            <PanditjiPortraitSVG size={24} />
          </span>
          <span className="pandit-call-min-meta">
            <span className="pandit-call-min-title">AI पंडितजी</span>
            <span className="pandit-call-min-timer">{formatTimer(seconds)}</span>
          </span>
          <span className="pandit-call-island-wave" aria-hidden="true">
            <i />
            <i />
            <i />
            <i />
          </span>
          <Maximize2 size={13} aria-hidden="true" className="pandit-call-min-arrow" />
        </button>
        <button
          type="button"
          className={`pandit-call-min-mute ${muted ? "is-muted" : ""}`}
          onClick={toggleMute}
          aria-pressed={muted}
          aria-label={muted ? "माइक चालू करें" : "माइक बंद करें"}
        >
          {muted ? <MicOff size={15} /> : <Mic size={15} />}
        </button>
        <button
          type="button"
          className="pandit-call-min-end"
          onClick={handleEndCall}
          aria-label="कॉल समाप्त करें"
        >
          <PhoneOff size={15} />
        </button>
      </div>
    );
  }

  return (
    <dialog
      className={`pandit-call ${isExpanded ? "pandit-call-expanded" : ""}`}
      ref={dialogRef}
      tabIndex={-1}
      aria-labelledby="pandit-call-title"
      onCancel={e => {
        e.preventDefault();
        handleEndCall();
      }}
    >
      <div className="pandit-call-backdrop-aura" aria-hidden="true" />
      <audio ref={outputAudioRef} hidden />

      {/* Top iOS-style Window Bar: Quiet Metadata Timer + Compact Frosted Window Controls */}
      <div className="pandit-call-top">
        <div className="pandit-call-top-spacer" aria-hidden="true" />
        <div className="pandit-call-top-timer">
          {callState === VOICE_CALL_STATES.RECONNECTING && <WifiOff size={12} aria-hidden="true" />}
          <time dateTime={`PT${seconds}S`} aria-label="कॉल अवधि">
            {formatTimer(seconds)}
          </time>
        </div>
        <div className="pandit-call-win-btns">
          <button
            type="button"
            className="pandit-call-icon-sm pandit-call-expand-btn"
            onClick={() => setIsExpanded(prev => !prev)}
            title={isExpanded ? "सामान्य आकार" : "बड़ा करें"}
            aria-label={isExpanded ? "कॉल स्क्रीन छोटी करें" : "कॉल स्क्रीन बड़ी करें"}
          >
            <Maximize2 size={14} />
          </button>
          <button
            type="button"
            className="pandit-call-icon-sm"
            onClick={() => setIsMinimized(true)}
            title="कॉल मिनिमाइज़ करें"
            aria-label="कॉल मिनिमाइज़ करें"
          >
            <Minimize2 size={14} />
          </button>
        </div>
      </div>

      {/* Authentic iPhone Contact Poster Header: Large Portrait + Name + Quiet Unboxed Status */}
      <div className="pandit-call-identity">
        <div className="pandit-call-avatar-ring" data-phase={callState.toLowerCase()}>
          <div className="pandit-call-avatar" aria-hidden="true">
            <PanditjiPortraitSVG className="pandit-call-portrait" size={88} />
          </div>
        </div>
        <h2 id="pandit-call-title">AI पंडितजी</h2>
        <div className="pandit-call-meta-line">
          <span>वैदिक ज्योतिष व रुद्राक्ष</span>
          <span aria-hidden="true">·</span>
          <span className="pandit-call-engine-badge" data-engine={voiceEngine}>
            {voiceBadgeText}
          </span>
        </div>
      </div>

      {/* Live Voice Activity Status & iOS-style Symmetric Spectrum Bars */}
      <div className="pandit-call-status-block">
        <p className="pandit-call-status" role="status" aria-live="polite">
          {statusLabel}
        </p>
        <div className={`pandit-call-waveform is-${callState.toLowerCase()}`} aria-hidden="true">
          {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(idx => (
            <span
              key={idx}
              className="pandit-call-wave-bar"
              style={{ height: `${activeWaveformHeight(idx)}px` }}
            />
          ))}
        </div>
      </div>

      {/* Optional Notice */}
      {(notice || micNotice) && (
        <div className="pandit-call-notice" role="alert">
          {notice || micNotice}
        </div>
      )}

      {/* Subtle Frosted Glass Live Transcript */}
      <div className="pandit-call-transcript-wrap">
        <div className="pandit-call-conversation" ref={transcriptRef}>
          {messages.length === 0 && !interimText && (
            <p className="pandit-call-empty-hint">
              आप सहज हिंदी या हिंग्लिश में पूछ सकते हैं — जैसे कुंडली, रुद्राक्ष, आज का पंचांग या अपने ऑर्डर की स्थिति।
            </p>
          )}
          {messages.map(msg => (
            <div key={msg.id} className="pandit-call-bubble" data-sender={msg.sender}>
              <strong>{msg.sender === "user" ? "आप" : "AI पंडितजी"}</strong>
              {msg.text ? (
                <p className="pandit-call-msg-text">{msg.text}</p>
              ) : (
                <span className="pandit-call-thinking-dots">सुन रहे हैं व उत्तर तैयार हो रहा है...</span>
              )}
            </div>
          ))}
          {interimText && (
            <div className="pandit-call-bubble is-interim" data-sender="user">
              <strong>आप (बोल रहे हैं...)</strong>
              <p className="pandit-call-msg-text">{interimText}</p>
            </div>
          )}
        </div>
      </div>

      {/* Audio Output Selection Sheet */}
      {showOutputMenu && (
        <div className="pandit-call-output-menu" role="region" aria-label="ऑडियो आउटपुट विकल्प">
          {sinkSelectionSupported && audioOutputs.length > 0 ? (
            audioOutputs.map(dev => (
              <button
                key={dev.deviceId}
                type="button"
                className={`pandit-call-output-opt ${dev.deviceId === selectedSinkId ? "is-selected" : ""}`}
                onClick={() => void handleSelectAudioOutput(dev.deviceId)}
              >
                {dev.isBluetooth ? <Bluetooth size={14} /> : <Headphones size={14} />}
                <span>{dev.label}</span>
              </button>
            ))
          ) : (
            <p className="pandit-call-output-note">
              ब्राउज़र में ऑडियो आउटपुट (स्पीकर / ब्लूटूथ / इयरपीस) सीधे आपके फ़ोन या कंप्यूटर की OS सेटिंग से नियंत्रित होता है।
            </p>
          )}
        </div>
      )}

      <div className="pandit-call-audio-recovery">
        {!muted && callState === VOICE_CALL_STATES.LISTENING && interimText && (
          <button type="button" onClick={() => speechCtrlRef.current?.finishTurn()}>सवाल भेजें</button>
        )}
        {!muted && sttSupported && (micNotice || callState === VOICE_CALL_STATES.MIC_UNAVAILABLE) && (
          <button type="button" onClick={restartMicrophone}>माइक फिर शुरू करें</button>
        )}
        {(callState === VOICE_CALL_STATES.SPEAKING || callState === VOICE_CALL_STATES.THINKING) && !muted && (
          <button type="button" onClick={handleUserInterruption}>बीच में बोलें</button>
        )}
        {messages.some(message => message.sender === "ai" && message.text) && (
          <button type="button" disabled={callState === VOICE_CALL_STATES.THINKING} onClick={() => {
            const reply = [...messages].reverse().find(message => message.sender === "ai" && message.text);
            if (!reply) return;
            stopPlayback();
            soundEnabledRef.current = true;
            setSound(true);
            void audioContextRef.current?.resume().catch(() => {});
            queueRef.current = [reply.text];
            void playQueue();
          }}>जवाब फिर सुनें</button>
        )}
      </div>

      {/* Optional Keyboard Input */}
      {showKeyboard && (
        <form
          className="pandit-call-form"
          onSubmit={e => {
            e.preventDefault();
            void submitQuestion(typed);
          }}
        >
          <input
            type="text"
            value={typed}
            onChange={e => setTyped(e.target.value)}
            placeholder="अपना प्रश्न लिखें..."
            aria-label="पंडितजी से पूछने के लिए प्रश्न लिखें"
            maxLength={1000}
          />
          <button type="submit" disabled={!typed.trim()} aria-label="भेजें">
            <Send size={15} />
          </button>
        </form>
      )}

      {/* Signature iPhone 3x2 Frosted Glass Action Grid */}
      <div className="pandit-call-ios-grid" role="group" aria-label="कॉल नियंत्रण">
        <button
          type="button"
          className="ios-call-tile"
          onClick={toggleMute}
          aria-pressed={muted}
          aria-label={muted ? "माइक अनम्यूट करें" : "माइक म्यूट करें"}
        >
          <span className="ios-call-circle">
            {muted ? <MicOff size={24} strokeWidth={1.9} aria-hidden="true" /> : <Mic size={24} strokeWidth={1.9} aria-hidden="true" />}
          </span>
          <span className="ios-call-label">{muted ? "अनम्यूट" : "म्यूट"}</span>
        </button>

        <button
          type="button"
          className="ios-call-tile"
          onClick={() => setShowOutputMenu(prev => !prev)}
          aria-pressed={showOutputMenu}
          aria-expanded={showOutputMenu}
          aria-label="ऑडियो आउटपुट डिवाइस चुनें"
        >
          <span className="ios-call-circle">
            {isBluetoothActive ? <Bluetooth size={23} strokeWidth={1.9} aria-hidden="true" /> : <Headphones size={23} strokeWidth={1.9} aria-hidden="true" />}
          </span>
          <span className="ios-call-label">{isBluetoothActive ? "ब्लूटूथ" : "ऑडियो"}</span>
        </button>

        <button
          type="button"
          className="ios-call-tile"
          onClick={toggleSpeaker}
          aria-pressed={!sound}
          aria-label={sound ? "आवाज़ बंद करें" : "आवाज़ चालू करें"}
        >
          <span className="ios-call-circle">
            {sound ? <Volume2 size={24} strokeWidth={1.9} aria-hidden="true" /> : <VolumeX size={24} strokeWidth={1.9} aria-hidden="true" />}
          </span>
          <span className="ios-call-label">{sound ? "स्पीकर" : "मूक"}</span>
        </button>

        <button
          type="button"
          className="ios-call-tile"
          onClick={() => setShowKeyboard(prev => !prev)}
          aria-pressed={showKeyboard}
        >
          <span className="ios-call-circle">
            <Keyboard size={23} strokeWidth={1.85} aria-hidden="true" />
          </span>
          <span className="ios-call-label">{showKeyboard ? "कीबोर्ड छुपाएं" : sttSupported ? "टाइप करें" : "लिखकर पूछें"}</span>
        </button>

        <button
          type="button"
          className="ios-call-tile"
          onClick={handleCopyTranscript}
          disabled={messages.length === 0}
          aria-label="ट्रांसक्रिप्ट कॉपी करें"
        >
          <span className="ios-call-circle">
            <Copy size={21} strokeWidth={1.85} aria-hidden="true" />
          </span>
          <span className="ios-call-label">{copiedTranscript ? "कॉपी हुआ" : "कॉपी"}</span>
        </button>

        <button
          type="button"
          className="ios-call-tile"
          onClick={handleSwitchToTextChat}
        >
          <span className="ios-call-circle">
            <MessageSquare size={22} strokeWidth={1.85} aria-hidden="true" />
          </span>
          <span className="ios-call-label">टेक्स्ट चैट पर जाएं</span>
        </button>
      </div>

      {/* Iconic Centered iPhone Red Hang-Up Button */}
      <div className="pandit-call-hangup-row">
        <button
          type="button"
          className="pandit-call-end"
          onClick={handleEndCall}
          aria-label="कॉल काटें"
        >
          <Phone size={28} strokeWidth={2.2} className="pandit-call-end-handset" aria-hidden="true" />
        </button>
      </div>
    </dialog>
  );
}
