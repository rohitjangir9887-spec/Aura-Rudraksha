// @vitest-environment jsdom
import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PanditVoiceCall } from "../../components/PanditVoiceCall";
import { auraAiClient } from "../auraAiClient";

vi.mock("../auraAiClient", () => ({ auraAiClient: { sendMessageStream: vi.fn() } }));
vi.mock("../auraChatStore", () => ({
  auraChatStore: {
    getCurrentUserUid: () => "test-guest",
    getMessages: () => [],
    getConversationId: () => "voice-test",
    saveMessages: vi.fn(),
    saveSessionToHistory: vi.fn(),
  },
}));

describe("Panditji browser call", () => {
  let root, mount, listeners, spoken;
  const control = text => [...mount.querySelectorAll("button")].find(button => button.textContent.includes(text));
  const click = text => act(() => control(text).click());
  const advance = () => act(() => vi.advanceTimersByTime(500));

  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    listeners = [];
    spoken = [];
    class Recognition {
      constructor() { listeners.push(this); }
      start() { this.onstart?.(); }
      abort() { this.onend?.(); }
      stop() { this.onend?.(); }
    }
    vi.stubGlobal("SpeechRecognition", Recognition);
    vi.stubGlobal("SpeechSynthesisUtterance", class { constructor(text) { this.text = text; } });
    vi.stubGlobal("speechSynthesis", {
      getVoices: () => [],
      speak: utterance => spoken.push(utterance),
      cancel: vi.fn(),
    });
    HTMLDialogElement.prototype.showModal = vi.fn();
    HTMLDialogElement.prototype.close = vi.fn();
    mount = document.createElement("div");
    document.body.append(mount);
    root = createRoot(mount);
    act(() => root.render(<PanditVoiceCall conversationId="voice-test" onClose={() => {}} />));
  });

  afterEach(() => {
    act(() => root.unmount());
    mount.remove();
    vi.unstubAllGlobals();
    vi.useRealTimers();
    vi.clearAllMocks();
  });

  it("restarts the microphone after the spoken reply and tolerates one quiet listen", async () => {
    auraAiClient.sendMessageStream.mockResolvedValue({ text: "नमस्ते।" });
    advance();
    expect(listeners).toHaveLength(1);
    await act(async () => {
      listeners[0].onresult({ resultIndex: 0, results: [[{ transcript: "नमस्ते" }]] });
    });
    expect(auraAiClient.sendMessageStream).toHaveBeenCalledWith(expect.objectContaining({
      mode: "panditji", voiceCall: true, message: "नमस्ते",
    }));
    expect(spoken.map(x => x.text)).toEqual(["नमस्ते।"]);
    expect(listeners).toHaveLength(1);
    act(() => spoken[0].onend());
    advance();
    expect(listeners).toHaveLength(2);

    act(() => { listeners[1].onerror({ error: "no-speech" }); listeners[1].onend(); });
    advance();
    expect(listeners).toHaveLength(3);
    act(() => { listeners[2].onerror({ error: "no-speech" }); listeners[2].onend(); });
    advance();
    expect(listeners).toHaveLength(3);
    expect(mount.textContent).toContain("आवाज़ नहीं मिली");
  });

  it("opens the built-in safe renderer for bold text and interrupts audio without replay", async () => {
    auraAiClient.sendMessageStream.mockResolvedValue({ text: "**नमस्ते**।" });
    advance();
    await act(async () => {
      listeners[0].onresult({ resultIndex: 0, results: [[{ transcript: "नमस्ते" }]] });
    });
    expect(spoken[0].text).toBe("नमस्ते।");
    expect(mount.querySelector(".pandit-call-turn[data-sender=ai] strong:not(.pandit-call-speaker)")?.textContent).toBe("नमस्ते");
    click("बीच में बोलें");
    expect(listeners).toHaveLength(2);
    expect(window.speechSynthesis.cancel).toHaveBeenCalled();
    act(() => spoken[0].onend());
    advance();
    expect(listeners).toHaveLength(2);
  });

  it("does not restart mic after permission denial or a manual stop", () => {
    advance();
    act(() => { listeners[0].onerror({ error: "not-allowed" }); listeners[0].onend(); });
    advance();
    expect(listeners).toHaveLength(1);
    expect(mount.querySelector('input[aria-label="सवाल लिखें"]')).not.toBeNull();
    click("बात शुरू करें");
    click("बोलना पूरा हुआ");
    advance();
    expect(listeners).toHaveLength(2);
  });
});
