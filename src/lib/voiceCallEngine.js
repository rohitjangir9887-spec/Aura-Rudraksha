// Voice Activity Detection (VAD), Continuous Speech Recognition, Audio Output Selection & Hardware Helpers
// Designed for hands-free live AI Panditji phone calling.

export function isLowMemoryDevice() {
  if (typeof navigator === "undefined") return false;
  const mem = Number(navigator.deviceMemory || 0);
  const cores = Number(navigator.hardwareConcurrency || 0);
  if (mem > 0 && mem <= 2) return true;
  if (cores > 0 && cores <= 2 && mem <= 4) return true;
  return false;
}

export function supportsSpeechRecognition() {
  if (typeof window === "undefined") return false;
  return Boolean(window.SpeechRecognition || window.webkitSpeechRecognition);
}

export function supportsAudioOutputSelection() {
  if (typeof document === "undefined" || typeof navigator === "undefined") return false;
  const audioProto = typeof HTMLMediaElement !== "undefined" ? HTMLMediaElement.prototype : null;
  return Boolean(
    audioProto &&
    typeof audioProto.setSinkId === "function" &&
    navigator.mediaDevices &&
    typeof navigator.mediaDevices.enumerateDevices === "function"
  );
}

export async function listAudioOutputDevices() {
  if (typeof navigator === "undefined" || !navigator.mediaDevices?.enumerateDevices) return [];
  try {
    const devices = await navigator.mediaDevices.enumerateDevices();
    return devices
      .filter(d => d.kind === "audiooutput")
      .map((d, idx) => ({
        deviceId: d.deviceId || "default",
        label: d.label || (idx === 0 ? "डिफ़ॉल्ट स्पीकर / हेडफ़ोन" : `ऑडियो आउटपुट ${idx + 1}`),
        isBluetooth: /bluetooth|airpods|buds|headset|wh-|wf-/i.test(d.label || "")
      }));
  } catch {
    return [];
  }
}

export class VoiceVadMonitor {
  constructor({ onLevel, onSpeechStart, onSilence, bargeInThreshold = 0.085, speechThreshold = 0.032, silenceMs = 700 } = {}) {
    this.onLevel = onLevel;
    this.onSpeechStart = onSpeechStart;
    this.onSilence = onSilence;
    this.bargeInThreshold = bargeInThreshold;
    this.speechThreshold = speechThreshold;
    this.silenceMs = silenceMs;
    this.stream = null;
    this.context = null;
    this.analyser = null;
    this.rafId = null;
    this.speaking = false;
    this.lastSpeechAt = 0;
    this.muted = false;
    this.destroyed = false;
  }

  setMuted(flag) {
    this.muted = Boolean(flag);
    if (this.stream) {
      this.stream.getAudioTracks().forEach(track => {
        track.enabled = !this.muted;
      });
    }
    if (this.muted) {
      this.speaking = false;
      this.onLevel?.(0);
    }
  }

  async start() {
    if (this.destroyed || typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      return { ok: false, reason: "unsupported" };
    }
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true
        }
      });
      if (this.destroyed) {
        this.stop();
        return { ok: false, reason: "destroyed" };
      }
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        this.context = new AudioCtx();
        const src = this.context.createMediaStreamSource(this.stream);
        this.analyser = this.context.createAnalyser();
        this.analyser.fftSize = 512;
        this.analyser.smoothingTimeConstant = 0.72;
        src.connect(this.analyser);
        const buf = new Uint8Array(this.analyser.fftSize);
        const tick = () => {
          if (this.destroyed || !this.analyser) return;
          if (!this.muted) {
            this.analyser.getByteTimeDomainData(buf);
            let sum = 0;
            for (let i = 0; i < buf.length; i++) {
              const v = (buf[i] - 128) / 128;
              sum += v * v;
            }
            const rms = Math.min(1, Math.sqrt(sum / buf.length) * 2.2);
            this.onLevel?.(rms);
            const now = Date.now();
            if (rms >= this.speechThreshold) {
              this.lastSpeechAt = now;
              if (!this.speaking) {
                this.speaking = true;
                this.onSpeechStart?.(rms);
              }
            } else if (this.speaking && now - this.lastSpeechAt >= this.silenceMs) {
              this.speaking = false;
              this.onSilence?.();
            }
          }
          this.rafId = requestAnimationFrame(tick);
        };
        this.rafId = requestAnimationFrame(tick);
      }
      return { ok: true, stream: this.stream };
    } catch (err) {
      return { ok: false, reason: err?.name || "permission_denied" };
    }
  }

  stop() {
    this.destroyed = true;
    if (this.rafId) cancelAnimationFrame(this.rafId);
    this.rafId = null;
    if (this.stream) {
      this.stream.getTracks().forEach(t => {
        try { t.stop(); } catch {}
      });
      this.stream = null;
    }
    if (this.context) {
      void this.context.close().catch(() => {});
      this.context = null;
    }
    this.analyser = null;
  }
}

export class ContinuousSpeechController {
  constructor({ lang = "hi-IN", onInterim, onFinal, onError, onStateChange } = {}) {
    this.lang = lang;
    this.onInterim = onInterim;
    this.onFinal = onFinal;
    this.onError = onError;
    this.onStateChange = onStateChange;
    this.recognition = null;
    this.active = false;
    this.paused = false;
    this.transcript = "";
    this.destroyed = false;
  }

  isSupported() {
    return supportsSpeechRecognition();
  }

  setPaused(flag) {
    this.paused = Boolean(flag);
    if (this.paused) {
      this._reset();
    } else if (this.active && !this.recognition) {
      this._watchForInput();
      this._scheduleRestart(140);
    }
  }

  start() {
    if (!this.isSupported() || this.destroyed) return false;
    this._reset();
    this.active = true;
    this.paused = false;
    this._watchForInput();
    this._spawn();
    return true;
  }

  _watchForInput() {
    clearTimeout(this.inputTimer);
    this.inputTimer = setTimeout(() => this.onError?.("no-transcript"), 10_000);
  }

  _scheduleRestart(delayMs = 280) {
    clearTimeout(this.restartTimer);
    if (!this.active || this.paused || this.destroyed) return;
    this.restartTimer = setTimeout(() => this._spawn(), delayMs);
  }

  finishTurn() {
    const text = this.transcript;
    if (!text || !this.active || this.paused || this.destroyed) return;
    this._reset();
    this.onInterim?.("");
    this.onFinal?.(text);
    if (!this.paused && this.active) {
      this._watchForInput();
      this._scheduleRestart(160);
    }
  }

  _teardownInstance() {
    const inst = this.recognition;
    if (!inst) return;
    this.recognition = null;
    inst.onstart = inst.onresult = inst.onspeechend = inst.onerror = inst.onend = null;
    try { inst.abort(); } catch {}
  }

  _reset() {
    clearTimeout(this.commitTimer);
    clearTimeout(this.restartTimer);
    clearTimeout(this.startTimer);
    clearTimeout(this.inputTimer);
    this.transcript = "";
    this._teardownInstance();
  }

  _fail(code) {
    this.active = false;
    this._reset();
    this.onInterim?.("");
    this.onError?.(code);
  }

  _spawn() {
    const SR = typeof window !== "undefined" ? (window.SpeechRecognition || window.webkitSpeechRecognition) : null;
    if (!SR || this.recognition || !this.active || this.paused || this.destroyed) return;
    let inst;
    try {
      inst = new SR();
      inst.lang = this.lang;
      // Finish recognition after one utterance, then rearm for hands-free calling.
      inst.continuous = false;
      inst.interimResults = true;
      inst.maxAlternatives = 1;
      this.recognition = inst;

      inst.onstart = () => {
        clearTimeout(this.startTimer);
        this.onStateChange?.("listening");
      };

      inst.onresult = event => {
        const results = Array.from(event.results).filter(result => result[0]?.transcript?.trim());
        const text = results.map(result => result[0].transcript.trim()).join(" ");
        if (!text) return;
        clearTimeout(this.inputTimer);
        const changed = this.transcript !== text;
        this.transcript = text;
        if (results.every(result => result.isFinal)) {
          this.finishTurn();
        } else if (changed) {
          this.onInterim?.(text);
          clearTimeout(this.commitTimer);
          this.commitTimer = setTimeout(() => this.finishTurn(), 2_200);
        }
      };

      inst.onspeechend = () => {
        if (!this.transcript) return;
        clearTimeout(this.commitTimer);
        this.commitTimer = setTimeout(() => this.finishTurn(), 900);
      };

      inst.onerror = event => {
        const code = event?.error || "speech_error";
        if (code !== "aborted" && code !== "no-speech") {
          this._fail(code);
        } else if (this.transcript) {
          this.finishTurn();
        } else {
          clearTimeout(this.startTimer);
          this._teardownInstance();
          this._scheduleRestart();
        }
      };

      inst.onend = () => {
        clearTimeout(this.startTimer);
        if (this.transcript) {
          this.finishTurn();
        } else {
          this._teardownInstance();
          this._scheduleRestart();
        }
      };

      this.startTimer = setTimeout(() => this._fail("start-timeout"), 6_000);
      inst.start();
    } catch {
      this._fail("start-failed");
    }
  }

  stop() {
    this.destroyed = true;
    this.active = false;
    this._reset();
  }
}
