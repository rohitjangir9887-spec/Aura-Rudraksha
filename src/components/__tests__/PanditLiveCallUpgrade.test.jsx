// @vitest-environment jsdom
import React, { act } from "react";
import { createRoot } from "react-dom/client";
import fs from "fs";
import path from "path";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { AuraQuickAiAssistantCard } from "../AuraQuickAiAssistantCard";
import { PanditVoiceCall, VOICE_CALL_STATES } from "../PanditVoiceCall";
import { AuraAIChatHistoryModal } from "../AuraAIChatHistoryModal";
import { auraAiClient } from "../../lib/auraAiClient";

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

describe("AI Panditji Live Call Upgrade — UI, Kokoro Psi & History", () => {
  let container;
  let root;

  beforeEach(() => {
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
    HTMLDialogElement.prototype.showModal = HTMLDialogElement.prototype.showModal || function () { this.open = true; };
    HTMLDialogElement.prototype.close = HTMLDialogElement.prototype.close || function () { this.open = false; };
  });

  afterEach(() => {
    if (root) {
      act(() => root.unmount());
      root = null;
    }
    if (container?.parentNode) container.parentNode.removeChild(container);
    vi.restoreAllMocks();
  });

  it("renders clearly visible 'पंडितजी से बात करें' call button inside AuraQuickAiAssistantCard", async () => {
    const onStartVoiceCall = vi.fn();
    await act(async () => {
      root.render(
        <AuraQuickAiAssistantCard
          onSendPrompt={vi.fn()}
          onStartVoiceCall={onStartVoiceCall}
        />
      );
    });
    const callBtn = container.querySelector(".aura-quick-call-cta");
    expect(callBtn).toBeTruthy();
    expect(callBtn.textContent).toContain("पंडितजी से बात करें");
    await act(async () => {
      callBtn.click();
    });
    expect(onStartVoiceCall).toHaveBeenCalledTimes(1);
  });

  it("configures kokoroHindi.worker.js to use Kokoro Psi (hm_psi) and never hm_omega", () => {
    const workerSrc = fs.readFileSync(
      path.resolve(process.cwd(), "src/lib/kokoroHindi.worker.js"),
      "utf8"
    );
    expect(workerSrc).toContain('KOKORO_PRIMARY_VOICE_ID = "hm_psi"');
    expect(workerSrc).toContain("voices/${KOKORO_PRIMARY_VOICE_ID}.bin");
    expect(workerSrc).not.toContain("hm_omega");
  });

  it("exposes all required voice state machine states", () => {
    expect(Object.values(VOICE_CALL_STATES)).toEqual([
      "Idle",
      "Connecting",
      "Listening",
      "Thinking",
      "Speaking",
      "Muted",
      "Interrupted",
      "Reconnecting",
      "Ended",
      "MicUnavailable",
      "Error"
    ]);
  });

  it("renders PanditVoiceCall with connecting status, timer, honest fallback badge, output info, mute, minimize, and switch-to-text", async () => {
    const onClose = vi.fn();
    const onSwitchToText = vi.fn();
    await act(async () => {
      root.render(
        <PanditVoiceCall
          onClose={onClose}
          onSwitchToText={onSwitchToText}
          conversationId="conv_test_voice"
        />
      );
    });

    expect(container.textContent).toContain("AI पंडितजी");
    expect(container.textContent).toContain("माइक शुरू हो रहा है…");
    expect(container.querySelector("time").textContent).toBe("00:00");
    // Ensure we never have a manual "बात शुरू करें" start blocker button
    expect(container.textContent).not.toContain("बात शुरू करें");

    const muteBtn = container.querySelector('button[aria-label="माइक म्यूट करें"]');
    expect(muteBtn).toBeTruthy();
    await act(async () => {
      muteBtn.click();
    });
    expect(container.textContent).toContain("माइक म्यूट है");

    const outputBtn = container.querySelector('button[aria-label="ऑडियो आउटपुट डिवाइस चुनें"]');
    await act(async () => {
      outputBtn.click();
    });
    expect(container.textContent).toContain("ऑडियो आउटपुट");

    const minBtn = container.querySelector('button[aria-label="कॉल मिनिमाइज़ करें"]');
    await act(async () => {
      minBtn.click();
    });
    expect(container.querySelector(".pandit-call-minimized")).toBeTruthy();

    const expandBtn = container.querySelector('button[aria-label="कॉल स्क्रीन बड़ी करें"]');
    await act(async () => {
      expandBtn.click();
    });
    expect(container.querySelector("dialog.pandit-call")?.open).toBe(true);
    const textBtn = Array.from(container.querySelectorAll("button")).find(b => b.textContent.includes("टेक्स्ट चैट पर जाएं"));
    await act(async () => {
      textBtn.click();
    });
    expect(onSwitchToText).toHaveBeenCalledTimes(1);
  });

  it("shows voice call duration badge & memory clear button in AuraAIChatHistoryModal", async () => {
    vi.spyOn(auraAiClient, "getVoiceHistory").mockResolvedValue([
      {
        id: "conv_v_1",
        timestamp: new Date().toISOString(),
        durationSec: 125,
        messages: [{ id: "m1", sender: "user", text: "5 मुखी रुद्राक्ष लाभ बताएं", channel: "voice" }]
      }
    ]);
    const clearSpy = vi.spyOn(auraAiClient, "clearUserMemories").mockResolvedValue({ success: true });

    await act(async () => {
      root.render(
        <AuraAIChatHistoryModal
          isOpen={true}
          onClose={vi.fn()}
          onSelectSession={vi.fn()}
          currentMode="panditji"
        />
      );
    });
    await act(async () => {
      await Promise.resolve();
    });

    expect(container.textContent).toContain("AI कॉल · 02:05");
    expect(container.textContent).toContain("टेक्स्ट में जारी रखें");
    const clearBtn = Array.from(container.querySelectorAll("button")).find(b =>
      b.textContent.includes("पसंद व पुरानी AI स्मृति साफ़ करें")
    );
    expect(clearBtn).toBeTruthy();
    await act(async () => {
      clearBtn.click();
    });
    expect(clearSpy).toHaveBeenCalledTimes(1);
  });
});
