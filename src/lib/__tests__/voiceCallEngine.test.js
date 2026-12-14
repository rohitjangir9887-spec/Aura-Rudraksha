import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ContinuousSpeechController } from "../voiceCallEngine";

describe("Panditji speech recognition turns", () => {
  let recognition;
  let controller;
  let onFinal;
  let onError;

  function hear(text, isFinal = false) {
    const result = Object.assign([{ transcript: text }], { isFinal });
    recognition.onresult({ resultIndex: 0, results: [result] });
  }

  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal("window", {
      SpeechRecognition: class {
        start() { recognition = this; }
        abort() {}
      }
    });
    onFinal = vi.fn();
    onError = vi.fn();
    controller = new ContinuousSpeechController({ onFinal, onError });
    controller.start();
    recognition.onstart();
  });

  afterEach(() => {
    controller.stop();
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it("submits an interim-only question once, even if the browser never ends recognition", () => {
    expect(recognition.continuous).toBe(false);
    hear("मुझे रुद्राक्ष");
    vi.advanceTimersByTime(1_600);
    hear("मुझे रुद्राक्ष के बारे में बताइए");
    vi.advanceTimersByTime(1_600);
    expect(onFinal).not.toHaveBeenCalled();
    vi.advanceTimersByTime(600);
    expect(onFinal).toHaveBeenCalledExactlyOnceWith("मुझे रुद्राक्ष के बारे में बताइए");
    expect(recognition.onresult).toBeNull();
  });

  it("prefers the browser's finalized question and automatically rearms", () => {
    const first = recognition;
    hear("कुंडली");
    hear("मेरी कुंडली बताइए", true);
    vi.advanceTimersByTime(2_500);
    expect(onFinal).toHaveBeenCalledExactlyOnceWith("मेरी कुंडली बताइए");
    expect(recognition).not.toBe(first);
  });

  it("submits the interim question when recognition ends or the user sends it", () => {
    hear("पंचांग समझाइए");
    recognition.onend();
    vi.advanceTimersByTime(160);
    hear("आज का मुहूर्त");
    controller.finishTurn();
    expect(onFinal.mock.calls).toEqual([["पंचांग समझाइए"], ["आज का मुहूर्त"]]);
  });

  it("clears pending speech when the mic is paused for playback", () => {
    hear("यह सवाल नहीं भेजना");
    controller.setPaused(true);
    vi.advanceTimersByTime(10_000);
    expect(onFinal).not.toHaveBeenCalled();
    expect(onError).not.toHaveBeenCalled();
  });

  it("reports silent recognition and stops looping on service errors", () => {
    vi.advanceTimersByTime(10_000);
    expect(onError).toHaveBeenCalledExactlyOnceWith("no-transcript");
    recognition.onerror({ error: "network" });
    expect(onError).toHaveBeenLastCalledWith("network");
    const failed = recognition;
    vi.advanceTimersByTime(20_000);
    expect(recognition).toBe(failed);
    controller.start();
    expect(recognition).not.toBe(failed);
    vi.advanceTimersByTime(6_000);
    expect(onError).toHaveBeenLastCalledWith("start-timeout");
  });
});
