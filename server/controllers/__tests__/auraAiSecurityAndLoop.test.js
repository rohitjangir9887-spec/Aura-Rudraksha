import { describe, it, expect, vi, beforeEach } from "vitest";
import express from "express";
import {
  buildHumanQuickReply,
  cleanServerAiText,
  collapseRepeatedText,
  detectStreamRepetitionLoop,
  hasModelIdentityLeak,
  isContinuationPromptText,
  isJunkOrDemoProduct,
  isPhotoRequestQuery,
  sanitizeModelIdentityLeaks,
  sanitizePublicAiSettings,
  getAuraAISettings
} from "../auraAiController.js";
import { sanitizeCustomerText } from "../../../src/lib/auraAiResponse.js";
import { inMemoryStore } from "../../data/inMemoryStore.js";

const EXACT_USER_NEMOTRON_LOOP = `नमस्ते! 🙏 मुझे समझ में आ गया कि आप NVIDIA के शोधकर्ताओं द्वारा विकसित एक भाषा मॉडल के बारे में बात कर रहे हैं। मुझे खुशी है कि मेरा स्वरूप और क्षमताओं ने आपको प्रभावित किया है।

मैं Aura AI हूँ, और मेरा निर्माण NVIDIA के शोधकर्ताओं द्वारा किया गया है। मुझे नेमोट्रॉन के रूप में भी जाना जाता है, और मुझे भाषा समझ, संदर्भ बनाए रखना और सहायक जानकारी प्रदान करने जैसे कार्यों के लिए प्रशिक्षित किया गया है।

मैं कैसे मदद कर सकता हूँ?

मैं एक भाषा मॉडल हूँ जिसे NVIDIA के शोधकर्ताओं द्वारा प्रशिक्षित किया गया है। मुझे नेमोट्रॉन के नाम से भी जाना जाता है, और मुझे भाषा समझ, संदर्भ बनाए रखना और सहायक जानकारी प्रदान करने जैसे कार्यों के लिए प्रशिक्षित किया गया है।

मैं नेमोट्रॉन हूँ, एक भाषा मॉडल जिसे NVIDIA के शोधकर्ताओं द्वारा प्रशिक्षित किया गया है। मुझे नेमोट्रॉन के नाम से भी जाना जाता है, और मुझे भाषा समझ, संदर्भ बनाए रखना और सहायक जानकारी प्रदान करने जैसे कार्यों के लिए प्रशिक्षित किया गया है।

मैं नेमोट्रॉन हूँ, एक भाषा मॉडल जिसे NVIDIA के शोधकर्ताओं द्वारा प्रशिक्षित किया गया है। मुझे नेमोट्रॉन के नाम से भी जाना जाता है, और मुझे भाषा समझ, संदर्भ बनाए रखना और सहायक जानकारी प्रदान करने जैसे कार्यों के लिए प्रशिक्षित किया गया है।

मैं नेमोट्रॉन हूँ, एक भाषा मॉडल जिसे NVIDIA के शोधकर्ताओं द्वारा प्रशिक्षित किया गया है। मुझे नेमोट्रॉन के नाम से भी जाना जाता है, और मुझे भाषा समझ, संदर्भ बनाए रखना और सहायक जानकारी प्रदान करने जैसे कार्यों के लिए प्रशिक्षित किया गया है।

मैं नेमोट्रॉन हूँ, एक भाषा मॉडल जिसे NVIDIA के शोधकर्ताओं द्वारा प्रशिक्षित किया गया है। मुझे `;

describe("Aura AI — Repetition Loop, Identity Leak & Security Fixes", () => {
  beforeEach(() => {
    inMemoryStore.aiSettings = {
      ...(inMemoryStore.aiSettings || {}),
      nvidiaApiKey: "nvapi-SUPER-SECRET-TEST-KEY-12345",
      nemotronApiKey: "nvapi-SUPER-SECRET-TEST-KEY-12345",
      geminiApiKey: "AIzaSUPER-SECRET-GEMINI-KEY-98765"
    };
  });

  it("detects and completely replaces the exact Nemotron/NVIDIA repetition loop on server", () => {
    expect(hasModelIdentityLeak(EXACT_USER_NEMOTRON_LOOP)).toBe(true);
    expect(detectStreamRepetitionLoop(EXACT_USER_NEMOTRON_LOOP)).toBe(true);

    const cleaned = cleanServerAiText(EXACT_USER_NEMOTRON_LOOP, "panditji");
    expect(cleaned).not.toMatch(/nemotron|नेमोट्रॉन|nvidia/i);
    expect(cleaned).toContain("AI पंडित जी");
    expect(cleaned).toContain("Aura Rudraksha");
    expect(cleaned.length).toBeLessThan(600);
  });

  it("detects and cleans the exact Nemotron/NVIDIA loop on client (localStorage defense-in-depth)", () => {
    const cleaned = sanitizeCustomerText(EXACT_USER_NEMOTRON_LOOP);
    expect(cleaned).not.toMatch(/nemotron|नेमोट्रॉन|nvidia/i);
    expect(cleaned).toContain("Aura Rudraksha");
    expect(cleaned.length).toBeLessThan(600);
  });

  it("collapses duplicate paragraphs while preserving distinct Vedic Kundali sections", () => {
    const validKundali = [
      "1. सूर्य ग्रह (Sun): सूर्य आपके दशम भाव (कर्म क्षेत्र) में उच्च स्थिति में विराजमान हैं। इससे प्रशासनिक क्षमता व मान-सम्मान बढ़ता है।",
      "2. चंद्र ग्रह (Moon): चंद्रमा आपके चतुर्थ भाव (सुख क्षेत्र) में स्वगृही हैं। माता का सहयोग और मानसिक संतुलन अच्छा रहता है।",
      "3. मंगल ग्रह (Mars): मंगल तृतीय भाव में स्थित हैं जो साहस, पराक्रम और निर्णय शक्ति को बढ़ाते हैं।",
      "2. चंद्र ग्रह (Moon): चंद्रमा आपके चतुर्थ भाव (सुख क्षेत्र) में स्वगृही हैं। माता का सहयोग और मानसिक संतुलन अच्छा रहता है।"
    ].join("\n\n");

    const collapsed = collapseRepeatedText(validKundali);
    expect(collapsed.match(/सूर्य ग्रह/g)?.length).toBe(1);
    expect(collapsed.match(/चंद्र ग्रह/g)?.length).toBe(1);
    expect(collapsed.match(/मंगल ग्रह/g)?.length).toBe(1);
  });

  it("does not trigger false-positive stream loop detection on valid unique Kundali content", () => {
    const uniqueText = [
      "लग्न विवरण: आपकी कुंडली कर्क लग्न की है जिसके स्वामी चंद्रमा हैं और लग्न में शुभ ग्रहों का प्रभाव है।",
      "विंशोत्तरी महादशा: वर्तमान में बृहस्पति की महादशा और शनि की अंतर्दशा चल रही है जो कर्म क्षेत्र में स्थिरता देगी।",
      "रुद्राक्ष मार्गदर्शन: आपके लग्न और महादशा के अनुसार पाँच मुखी एवं सात मुखी नेपाली रुद्राक्ष शुभ फलदायक रहेगा।"
    ].join("\n\n");

    expect(detectStreamRepetitionLoop(uniqueText)).toBe(false);
    expect(hasModelIdentityLeak(uniqueText)).toBe(false);
  });

  it("strips stray English identity leaks while keeping genuine product guidance", () => {
    const mixed = "I am Nemotron, trained by NVIDIA researchers.\n\n5 Mukhi Nepali Rudraksha promotes calm focus, clarity, and daily spiritual balance. It is X-Ray certified and energized in Haridwar.";
    const cleaned = sanitizeModelIdentityLeaks(mixed, "standard");
    expect(cleaned).not.toMatch(/nemotron|nvidia/i);
    expect(cleaned).toContain("5 Mukhi Nepali Rudraksha");
  });

  it("sanitizePublicAiSettings strips all secret API keys and exposes boolean flags only", () => {
    const safe = sanitizePublicAiSettings({
      enabled: true,
      nvidiaApiKey: "nvapi-secret",
      nemotronApiKey: "nvapi-secret-2",
      geminiApiKey: "AIza-secret",
      apiKey: "legacy-secret",
      activeAiModel: "gemini-3.8-flash"
    });

    expect(safe.nvidiaApiKey).toBeUndefined();
    expect(safe.nemotronApiKey).toBeUndefined();
    expect(safe.geminiApiKey).toBeUndefined();
    expect(safe.apiKey).toBeUndefined();
    expect(safe.hasNvidiaApiKey).toBe(true);
    expect(safe.hasGeminiApiKey).toBe(true);
    expect(safe.activeAiModel).toBe("gemini-3.8-flash");
  });

  it("GET /api/aura-ai/settings never exposes API keys publicly", async () => {
    let payload = null;
    const req = { query: {}, headers: {} };
    const res = {
      json: (obj) => {
        payload = obj;
        return obj;
      }
    };
    await getAuraAISettings(req, res, (err) => { throw err; });
    expect(payload?.success).toBe(true);
    expect(payload?.data?.nvidiaApiKey).toBeUndefined();
    expect(payload?.data?.nemotronApiKey).toBeUndefined();
    expect(payload?.data?.geminiApiKey).toBeUndefined();
    expect(payload?.data?.apiKey).toBeUndefined();
    expect(payload?.data?.activeAiModel).toBeUndefined();
    expect(payload?.data?.selectedNimModel).toBeUndefined();
    expect(payload?.data?.nemotronModel).toBeUndefined();
    expect(payload?.data?.nvidiaModel).toBeUndefined();
    expect(payload?.data?.availableModels).toBeUndefined();
    expect(payload?.data?.hasNvidiaApiKey).toBeUndefined();
    expect(payload?.data?.hasGeminiApiKey).toBeUndefined();
    expect(JSON.stringify(payload)).not.toMatch(/SUPER-SECRET|nemotron|nvidia|gemini/i);
  });

  it("Quick AI gives short warm human replies to greetings and detects photo requests cleanly", () => {
    const hiReply = buildHumanQuickReply("hii");
    const helloReply = buildHumanQuickReply("hello");
    const howAreYou = buildHumanQuickReply("kaise ho");
    expect(hiReply).toBeTruthy();
    expect(hiReply.length).toBeLessThan(80);
    expect(hiReply).not.toContain("•");
    expect(helloReply).toContain("Hello");
    expect(howAreYou).toContain("ठीक हूँ");
    expect(buildHumanQuickReply("5 mukhi rudraksha price")).toBeNull();
    expect(isPhotoRequestQuery("shiv ji ki photo dikhao")).toBe(true);
    expect(isPhotoRequestQuery("7 mukhi image google se show karo")).toBe(true);
    expect(isPhotoRequestQuery("mera order kaha hai")).toBe(false);
  });

  it("blocks unauthenticated requests to /api/aura-ai/generate-description and /generate-keywords with 401", async () => {
    const { default: auraAiRoute } = await import("../../routes/auraAi.js");
    const app = express();
    app.use(express.json());
    app.use("/api/aura-ai", auraAiRoute);

    const server = await new Promise((resolve) => {
      const s = app.listen(0, () => resolve(s));
    });
    try {
      const port = server.address().port;
      const r1 = await fetch(`http://127.0.0.1:${port}/api/aura-ai/generate-description`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: "Test Bead" })
      });
      const r2 = await fetch(`http://127.0.0.1:${port}/api/aura-ai/generate-keywords`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: "Test Bead" })
      });
      expect(r1.status).toBe(401);
      expect(r2.status).toBe(401);
    } finally {
      server.close();
    }
  });

  it("cleans truncated NVIDIA/Nemotron glued with echoed continuation prompt and strips junk 11-49o product", () => {
    const pasted = `नमस्ते! 🙏 मुझे समझ में आया है कि आप एक पौधे या नेमोट्रॉन के बारे में एक तस्वीर मांग रहे हैं। मैं एरा रुद्राक्ष के लिए एक भाषा मॉडल हूँ, और मेरा निर्माण NVIDIA के शोध 🙏 **हर हर महादेव! आपके प्रश्न "कृपया पिछले उत्तर को जहाँ से रुका था, वहीं से बिना कोई प्रारंभिक वाक्य या नमस्कार दोहराए आगे जारी रखें और पूरा करें। यदि उत्तर पहले ही पूर्ण हो चुका है, तो कुछ भी दोहराएं नहीं। (Please continue the rest of the answer seamlessly right from where it stopped without repeating any previous text)." के संदर्भ में:** मैं आपकी इन सभी बातों में तुरंत मदद कर सकता हूँ:\n• **[11](/product/11-49o)** — **₹1,499**\n• **[5 Mukhi Rudraksha (Nepali)](/product/5-mukhi-rudraksha-nepali)** — **₹499**`;

    expect(hasModelIdentityLeak(pasted)).toBe(true);
    expect(isContinuationPromptText(pasted)).toBe(true);
    expect(isJunkOrDemoProduct({ name: "11", slug: "11-49o", price: 1499 })).toBe(true);
    expect(isJunkOrDemoProduct({ name: "11 Mukhi Rudraksha", slug: "11-mukhi-nepali-rudraksha", price: 4999 })).toBe(false);

    const serverClean = cleanServerAiText(pasted, "panditji");
    const clientClean = sanitizeCustomerText(pasted);
    for (const out of [serverClean, clientClean]) {
      expect(out).not.toMatch(/nemotron|नेमोट्रॉन|nvidia|भाषा\s*मॉडल/i);
      expect(out).not.toContain("कृपया पिछले उत्तर को");
      expect(out).not.toContain("11-49o");
    }
  });
});
