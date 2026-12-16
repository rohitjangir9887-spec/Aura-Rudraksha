// @vitest-environment jsdom
import React, { act } from "react";
import { createRoot } from "react-dom/client";
import fs from "node:fs";
import path from "node:path";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { MemoryRouter } from "react-router-dom";
import { PanditjiHeader } from "../panditji/PanditjiHeader";
import { ChatPresentationSelector } from "../ChatPresentationTools";
import { WEBSITE_AI_MODEL_OPTIONS } from "../../lib/websiteAiModels";
import { WEBSITE_AI_MODELS } from "../../../server/controllers/auraAiController";
import { onStoreUpdate, emitStoreUpdate } from "../../lib/db";
import { authClient } from "../../lib/authClient";

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

describe("Aura Rudraksha Upgrade Verification (Call Removal, Floating Sketch Removal, AI Models & Auth)", () => {
  let container;
  let root;

  beforeEach(() => {
    localStorage.clear();
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    if (root) {
      act(() => {
        root.unmount();
      });
      root = null;
    }
    if (container && container.parentNode) {
      container.parentNode.removeChild(container);
    }
    localStorage.clear();
  });

  it("permanently deleted voice calling files and removed voice-call UI triggers", () => {
    const deletedPaths = [
      "src/components/PanditVoiceCall.jsx",
      "src/components/PanditVoiceCall.css",
      "src/lib/callSpeech.js",
      "src/lib/hindiPhonemes.js",
      "src/lib/kokoroHindi.worker.js"
    ];
    for (const rel of deletedPaths) {
      expect(fs.existsSync(path.resolve(process.cwd(), rel))).toBe(false);
    }

    const floatingSrc = fs.readFileSync(path.resolve(process.cwd(), "src/components/AuraAIFloating.jsx"), "utf8");
    expect(floatingSrc).not.toContain("PanditVoiceCall");
    expect(floatingSrc).not.toContain("voiceCall");
  });

  it("renders PanditjiHeader without any calling button", async () => {
    await act(async () => {
      root.render(
        <MemoryRouter>
          <PanditjiHeader activeTheme="dark" themes={{ dark: { label: "Dark" } }} onCycleTheme={vi.fn()} />
        </MemoryRouter>
      );
    });
    expect(container.querySelector(".aura-pandit-voice-entry")).toBeNull();
    expect(container.textContent).not.toContain("पंडितजी से बात करें");
  });

  it("removes Sketch & Drawing features only from AuraAIFloating while preserving standalone AuraAIPage", async () => {
    const floatingSrc = fs.readFileSync(path.resolve(process.cwd(), "src/components/AuraAIFloating.jsx"), "utf8");
    const pageSrc = fs.readFileSync(path.resolve(process.cwd(), "src/pages/AuraAIPage.jsx"), "utf8");

    expect(floatingSrc).not.toContain("FloatingDrawing");
    expect(floatingSrc).not.toContain("SketchPhotoTool");
    expect(floatingSrc).not.toContain("requestDrawing");
    expect(pageSrc).toContain("Sketch");

    await act(async () => {
      root.render(
        <ChatPresentationSelector
          value="Auto"
          onChange={vi.fn()}
          modes={["Auto", "Normal Text", "Handwriting"]}
        />
      );
    });
    const labels = Array.from(container.querySelectorAll("button")).map((b) => b.textContent);
    expect(labels).toContain("Auto");
    expect(labels).toContain("Normal Text");
    expect(labels).toContain("Handwriting");
    expect(labels).not.toContain("Sketch");
    expect(labels).not.toContain("Diagram");
    expect(labels).not.toContain("Image");
  });

  it("uses only live NIM model IDs present in models_list.txt alongside supported Gemini options", () => {
    const modelsRaw = fs.readFileSync(path.resolve(process.cwd(), "models_list.txt"), "utf8");
    const validNimIds = new Set(
      Array.from(modelsRaw.matchAll(/"id":"([^"]+)"/g)).map((m) => m[1])
    );

    for (const model of [...WEBSITE_AI_MODEL_OPTIONS, ...WEBSITE_AI_MODELS]) {
      if (model.provider === "nvidia") {
        expect(validNimIds.has(model.id)).toBe(true);
      } else if (model.provider === "gemini") {
        expect(model.id.startsWith("gemini-")).toBe(true);
      }
    }
  });

  it("propagates ai-settings:updated store events cleanly to listeners", () => {
    let receivedType = "";
    let receivedModel = "";
    const unsub = onStoreUpdate((detail, payloadArg, typeArg) => {
      const eventType = typeArg || detail?.type;
      const data = payloadArg ?? detail?.payload;
      receivedType = eventType;
      receivedModel = data?.activeAiModel || "";
    });

    emitStoreUpdate("ai-settings:updated", { activeAiModel: "nvidia/nemotron-3-super-120b-a12b" });
    unsub();

    expect(receivedType).toBe("ai-settings:updated");
    expect(receivedModel).toBe("nvidia/nemotron-3-super-120b-a12b");
  });

  it("does not trust stale localStorage.isAdmin without verified session/token context", () => {
    authClient.clearAdminCache();
    localStorage.setItem("isAdmin", "true");
    expect(authClient.getCachedAdminVerification()).toBeNull();

    localStorage.setItem("aura_cached_admin_verify", JSON.stringify({
      authorized: true,
      user: { email: "admin@example.test" },
      verifiedAt: Date.now()
    }));
    // No active Firebase user, cached user, or auth token present
    expect(authClient.getCachedAdminVerification()).toBeNull();
  });
});
