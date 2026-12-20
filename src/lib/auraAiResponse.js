/**
 * Normalize Aura AI API payloads so customers never see internal JSON, thinking, or raw debug data.
 */

const INTERNAL_KEYS = [
  "recommendedProductIds",
  "couponCodes",
  "requiresHuman",
  "quickReplies",
  "products",
  "coupons"
];

function looksLikeInternalJson(obj) {
  if (!obj || typeof obj !== "object" || Array.isArray(obj)) return false;
  return (
    "text" in obj ||
    "recommendedProductIds" in obj ||
    "couponCodes" in obj ||
    "requiresHuman" in obj ||
    "quickReplies" in obj
  );
}

export function stripThinkingAndReasoning(raw) {
  if (typeof raw !== "string") return "";
  let text = raw;

  // 1. Remove closed thinking / reasoning / analysis tags
  text = text.replace(/<think>[\s\S]*?<\/think>/gi, "");
  text = text.replace(/<reasoning>[\s\S]*?<\/reasoning>/gi, "");
  text = text.replace(/<analysis>[\s\S]*?<\/analysis>/gi, "");

  // 2. If unclosed <think> / <reasoning> / <analysis> tag appears anywhere (active thinking phase before response), strip from open tag onward
  text = text.replace(/<(?:think|reasoning|analysis)>[\s\S]*$/gi, "");

  // 3. Remove internal chain-of-thought phrases & line narrations
  const reasoningRegexes = [
    /^[\s\n]*okay,?\s+the\s+user[\s\S]*?(?=\n\n|namaste|hello|hii|aap|haaye|haan|kaise|rudraksha|1000|pranam|har har|$)/i,
    /^[\s\n]*let\s+me\s+check[\s\S]*?(?=\n\n|namaste|hello|hii|aap|haaye|haan|kaise|rudraksha|1000|pranam|har har|$)/i,
    /^[\s\n]*looking\s+at\s+the\s+context[\s\S]*?(?=\n\n|namaste|hello|hii|aap|haaye|haan|kaise|rudraksha|1000|pranam|har har|$)/i,
    /^[\s\n]*first,?\s+they\s+started[\s\S]*?(?=\n\n|namaste|hello|hii|aap|haaye|haan|kaise|rudraksha|1000|pranam|har har|$)/i
  ];

  for (const reg of reasoningRegexes) {
    text = text.replace(reg, "");
  }

  // Filter individual lines that are internal narration
  const lines = text.split("\n").filter((line) => {
    const trimmed = line.trim().toLowerCase();
    if (
      trimmed.startsWith("okay, the user") ||
      trimmed.startsWith("let me check") ||
      trimmed.startsWith("looking at the context") ||
      trimmed.startsWith("looking at the history") ||
      trimmed.startsWith("first, they started") ||
      trimmed.startsWith("first, the user") ||
      trimmed.startsWith("thought process:") ||
      trimmed.startsWith("internal reasoning:") ||
      trimmed.startsWith("thinking:")
    ) {
      return false;
    }
    return true;
  });

  return lines.join("\n").trim();
}

export function cleanDevanagariAndForeignCharacters(text) {
  if (!text || typeof text !== "string") return "";
  let cleaned = text;

  // 1. Remove unintended Chinese (Hanzi / CJK), Japanese (Hiragana/Katakana), Korean (Hangul), and fullwidth artifacts
  cleaned = cleaned.replace(/[\u4e00-\u9fff\u3400-\u4dbf\u2e80-\u2fd5\uf900-\ufaff\u3040-\u30ff\uac00-\ud7af\uff01-\uffee]/g, "");

  // 2. Fix disconnected spaces before Devanagari matras, viramas (halant), nukta, anusvara, visarga
  // e.g. "क ा" -> "का", "र ु" -> "रु", "क ् ष" -> "क्ष"
  cleaned = cleaned.replace(/([\u0900-\u097F])\s+([\u093E-\u094D\u0962\u0963\u093C\u0901-\u0903])/g, "$1$2");
  cleaned = cleaned.replace(/([\u0900-\u097F]\u094D)\s+([\u0900-\u097F])/g, "$1$2");

  // 3. Repair common accidentally split Hindi / Vedic words
  cleaned = cleaned.replace(/रु\s+द्रा\s+क्ष/g, "रुद्राक्ष");
  cleaned = cleaned.replace(/रुद्र\s+ाक्ष/g, "रुद्राक्ष");
  cleaned = cleaned.replace(/ने\s+पा\s+ली/g, "नेपाली");
  cleaned = cleaned.replace(/कुं\s+ड\s+ली/g, "कुंडली");
  cleaned = cleaned.replace(/कं\s+ुडली/g, "कुंडली");
  cleaned = cleaned.replace(/कुण्ड\s+ली/g, "कुण्डली");
  cleaned = cleaned.replace(/महा\s+दशा/g, "महादशा");
  cleaned = cleaned.replace(/म\s+हा\s+द\s+शा/g, "महादशा");
  cleaned = cleaned.replace(/अं\s+तर्दशा/g, "अंतर्दशा");
  cleaned = cleaned.replace(/अंतर\s+दशा/g, "अंतर्दशा");
  cleaned = cleaned.replace(/प्र\s+त्यंतर\s+दशा/g, "प्रत्यंतर्दशा");
  cleaned = cleaned.replace(/प्र\s+णाम/g, "प्रणाम");
  cleaned = cleaned.replace(/ज्यो\s+तिष/g, "ज्योतिष");
  cleaned = cleaned.replace(/क\s+ल्याण\s+कारी/g, "कल्याणकारी");
  cleaned = cleaned.replace(/विं\s+शोत्तरी/g, "विंशोत्तरी");
  cleaned = cleaned.replace(/प्रा\s+ण\s*-\s*प्रति\s+ष्ठा/g, "प्राण-प्रतिष्ठा");
  cleaned = cleaned.replace(/धार\s+ण/g, "धारण");
  cleaned = cleaned.replace(/वि\s+धि/g, "विधि");

  // 4. Collapse accidental multiple spaces (preserve single spaces and newlines)
  cleaned = cleaned.replace(/[ \t]{2,}/g, " ");

  return cleaned;
}

const MODEL_IDENTITY_LEAK_PATTERNS = [
  /नेमोट्रॉन/i,
  /\bnemotron\b/i,
  /nvidia\s*(?:के\s*शोध|द्वारा|रिसर्च|मॉडल|$)/i,
  /मेरा\s+निर्माण\s+(?:nvidia|openai|google|meta|deepseek|mistral)/i,
  /(?:एरा|ऑरा|aura)\s*रुद्राक्ष\s*के\s*लिए\s*एक\s*भाषा\s*मॉडल/i,
  /एक\s+भाषा\s+मॉडल\s*(?:हूँ|जिसे|है)?/i,
  /भाषा\s*मॉडल\s*हूँ/i,
  /\bi\s*(?:am|'m)\s+(?:nemotron|llama|deepseek|mistral|chatgpt|gpt-?\d|claude)\b/i,
  /\b(?:trained|developed|created|built|made)\s+by\s+(?:nvidia|openai|meta|deepseek|mistral|anthropic)(?:\s+researchers)?\b/i,
  /\bas\s+(?:a\s+large\s+language\s+model|an\s+ai\s+language\s+model)\b/i
];

export function isContinuationPromptText(raw = "") {
  const s = String(raw || "");
  if (!s) return false;
  return /कृपया\s+पिछले\s+उत्तर\s+को|जहाँ\s+से\s+रुका\s+था|please\s+continue\s+the\s+rest|seamlessly\s+right\s+from\s+where\s+it\s+stopped|without\s+repeating\s+any\s+previous\s+text/i.test(s);
}

export function hasModelIdentityLeak(raw = "") {
  const s = String(raw || "");
  if (!s) return false;
  return MODEL_IDENTITY_LEAK_PATTERNS.some((re) => re.test(s));
}

function normalizeSegmentForDedup(seg = "") {
  return String(seg || "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, "")
    .replace(/\s+/g, " ")
    .trim();
}

function wordJaccard(a, b) {
  const setA = new Set(a.split(" ").filter((w) => w.length > 1));
  const setB = new Set(b.split(" ").filter((w) => w.length > 1));
  if (!setA.size || !setB.size) return 0;
  let inter = 0;
  for (const w of setA) {
    if (setB.has(w)) inter += 1;
  }
  return inter / (setA.size + setB.size - inter);
}

/**
 * Collapses repeated paragraphs and repeated sentences generated by LLM degeneration loops
 * while preserving legitimate unique content (tables, planetary lists, headings).
 */
export function collapseRepeatedText(raw = "") {
  if (!raw || typeof raw !== "string") return "";
  const paragraphs = raw.split(/\n{2,}/);
  const keptParagraphs = [];
  const seenParaNorms = [];
  const seenLongSentences = new Set();

  for (const para of paragraphs) {
    const trimmed = para.trim();
    if (!trimmed) continue;

    const norm = normalizeSegmentForDedup(trimmed);
    if (norm.length >= 28) {
      const isDuplicatePara = seenParaNorms.some(
        (prev) => prev === norm || (Math.min(prev.length, norm.length) >= 40 && wordJaccard(prev, norm) >= 0.78)
      );
      if (isDuplicatePara) continue;
      seenParaNorms.push(norm);
    }

    // Deduplicate repeated sentences inside long single paragraphs (preserve table/bullet lines)
    if (!trimmed.includes("|") && !/^\s*(?:[-•*]|\d+\.)\s/m.test(trimmed)) {
      const sentences = trimmed.split(/(?<=[।.!?])\s+/);
      if (sentences.length > 1) {
        const uniqueSentences = [];
        for (const sent of sentences) {
          const sNorm = normalizeSegmentForDedup(sent);
          if (sNorm.length >= 35) {
            if (seenLongSentences.has(sNorm)) continue;
            seenLongSentences.add(sNorm);
          }
          uniqueSentences.push(sent);
        }
        if (uniqueSentences.length === 0) continue;
        keptParagraphs.push(uniqueSentences.join(" "));
        continue;
      }
    }

    keptParagraphs.push(para.replace(/\n{3,}/g, "\n\n").trim());
  }

  return keptParagraphs.join("\n\n").trim();
}

export function sanitizeModelIdentityLeaks(raw = "", mode = "standard") {
  if (!raw || typeof raw !== "string") return "";
  let working = raw;

  if (isContinuationPromptText(working)) {
    working = working.replace(/आपके\s+प्रश्न\s*[""'*(]*\s*कृपया\s+पिछले\s+उत्तर\s+को[\s\S]*?(?:without\s+repeating\s+any\s+previous\s+text\)?\.?[""'*)]*\s*के\s+संदर्भ\s+में:?\s*)/gi, "");
    working = working.replace(/कृपया\s+पिछले\s+उत्तर\s+को[\s\S]*?without\s+repeating\s+any\s+previous\s+text\)?\.?/gi, "");
  }

  // Strip cached gibberish demo/junk product bullet for 11-49o
  working = working.replace(/^[•*-]\s*\*\*\[11\]\(\/product\/11-49o\)\*\*[^\n]*\n?/gim, "");

  if (!hasModelIdentityLeak(working)) return working.trim();

  const isPandit = mode === "panditji" || /पंडित|कुंडली|रुद्राक्ष|राशि|नक्षत्र|महादशा/i.test(working);
  const defaultAuraIntro = isPandit
    ? "नमस्ते! 🙏 मैं **AI पंडित जी (Aura AI)** हूँ — **Aura Rudraksha** का वैदिक ज्योतिष व सिद्ध नेपाली रुद्राक्ष मार्गदर्शक।\n\nमैं आपकी **जन्म कुंडली विश्लेषण (नवग्रह, 12 भाव, विंशोत्तरी महादशा)**, जीवन की समस्याओं के शास्त्रीय समाधान और कुंडली-प्रमाणित **नेपाली रुद्राक्ष** के चुनाव में सहायता कर सकता हूँ।\n\nकृपया अपना प्रश्न पूछें या अपनी **जन्म तिथि, जन्म समय और जन्म स्थान** साझा करें।"
    : "नमस्ते! 🙏 मैं **Aura AI** हूँ — **Aura Rudraksha** का व्यक्तिगत शॉपिंग और वैदिक रुद्राक्ष सहायक।\n\nमैं आपको असली **नेपाली रुद्राक्ष (1–21 मुखी)**, जाप माला, लाइव कीमतें, ऑफ़र और ऑर्डर ट्रैकिंग में मदद कर सकता हूँ। बताइए, आज मैं आपकी क्या सहायता करूँ?";

  const separated = working.replace(/\s*(🙏\s*\*\*हर हर महादेव!)/g, "\n\n$1");

  const keptBlocks = separated
    .split(/\n{2,}/)
    .map((block) => block.trim())
    .filter((block) => {
      if (!block) return false;
      if (hasModelIdentityLeak(block)) return false;
      if (/मैं\s+कैसे\s+मदद\s+कर\s+सकता\s+हूँ\??$/i.test(block) && block.length < 40) return false;
      if (/मुझे\s+खुशी\s+है\s+कि\s+मेरा\s+स्वरूप/i.test(block)) return false;
      if (/^🙏\s*\*\*हर हर महादेव!\s*के\s*संदर्भ\s*में/i.test(block)) return false;
      return true;
    });

  // Filter trailing dangling sentence fragments left by truncated loop replies
  const filteredBlocks = keptBlocks.filter((b) => !(b.length < 22 && /^(?:मैं|मुझे|आप|हम|यह)\b/.test(b) && !/[।.!?]$/.test(b)));
  const cleaned = filteredBlocks.join("\n\n").trim();

  if (cleaned.length < 40) {
    return defaultAuraIntro;
  }
  return cleaned;
}

export function sanitizeCustomerText(raw) {
  if (typeof raw !== "string") return "";
  let text = stripThinkingAndReasoning(raw);
  if (!text) return "";

  // 1. Remove Code fences & JSON blobs
  text = text.replace(/^```(?:json|markdown)?\s*/i, "").replace(/\s*```$/i, "").trim();

  // 1b. Replace raw HTML linebreaks with standard newlines
  text = text.replace(/<br\s*\/?>/gi, "\n");

  // 1c. Replace masked date placeholders like 2024-XX-XX or XX-XX with "date not available"
  text = text.replace(/\b\d{4}-XX-XX\b/gi, "(date not available)");
  text = text.replace(/\bXX-XX-\d{4}\b/gi, "(date not available)");
  text = text.replace(/\bXX-XX\b/gi, "(date not available)");

  // 2. Filter any accidental admin email or internal route leakages
  text = text.replace(/rohitjangir\d*@gmail\.com/gi, "aurarudrakshaofficial@gmail.com");
  text = text.replace(/MONGODB_[A-Z0-9_]+/gi, "");
  text = text.replace(/GEMINI_API_[A-Z0-9_]+/gi, "");
  text = text.replace(/NVIDIA_API_[A-Z0-9_]+/gi, "");
  text = text.replace(/OPENAI_API_[A-Z0-9_]+/gi, "");
  text = text.replace(/NEMOTRON_API_[A-Z0-9_]+/gi, "");
  text = text.replace(/admin\s*portal\s*url/gi, "Aura Rudraksha Support");

  // 3. Remove raw JSON object wrapper if entire response is a JSON envelope
  if (/^[\s\n]*\{/.test(text)) {
    const parsed = tryParseJsonObject(text);
    if (parsed && typeof parsed === "object") {
      if (parsed.text) return sanitizeCustomerText(String(parsed.text));
      if (parsed.message) return sanitizeCustomerText(String(parsed.message));
    }
  }

  // 4. Clean Chinese characters and repair Devanagari word spacing
  text = cleanDevanagariAndForeignCharacters(text);

  // 5. Collapse LLM repetition loops & scrub any model-identity leaks (defense-in-depth)
  text = collapseRepeatedText(text);
  text = sanitizeModelIdentityLeaks(text);

  return text.trim();
}

function tryParseJsonObject(s) {
  if (!s || typeof s !== "string") return null;
  const cleaned = s.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "").trim();
  try {
    const v = JSON.parse(cleaned);
    return v && typeof v === "object" ? v : null;
  } catch (_) {}
  const start = cleaned.indexOf("{");
  if (start === -1) return null;
  let depth = 0;
  for (let i = start; i < cleaned.length; i++) {
    if (cleaned[i] === "{") depth += 1;
    else if (cleaned[i] === "}") {
      depth -= 1;
      if (depth === 0) {
        try {
          return JSON.parse(cleaned.slice(start, i + 1));
        } catch (_) {
          return null;
        }
      }
    }
  }
  return null;
}

export function normalizeKundali(k) {
  if (!k || typeof k !== "object") return null;

  const verified = k.verifiedBirthData || {};
  const astro = k.astronomicalKundali || {};
  const lagna = astro.lagna || k.lagna || {};
  const chandra = astro.chandraRashi || k.chandraRashi || {};
  const surya = astro.suryaRashi || k.suryaRashi || {};
  const dasha = astro.vimshottariDasha || k.vimshottariDasha || {};
  const recs = astro.rudrakshaRecommendations || k.rudrakshaRecommendations || [];

  return {
    ...k,
    verifiedBirthData: verified,
    astronomicalKundali: astro,
    devoteeName: verified.name || k.devoteeName || k.name || "Devotee",
    dob: verified.dob || k.dob || "",
    birthTime: verified.birthTime || k.birthTime || "",
    birthPlace: verified.birthPlace || k.birthPlace || "",

    // Lagna (Ascendant)
    lagna: {
      rashiHindi: lagna.rashiHindi || k.lagnaRashiHindi || "",
      rashiEnglish: lagna.rashiEnglish || k.lagnaRashiEng || "",
      rashiSymbol: lagna.rashiSymbol || k.lagnaSymbol || "✨",
      degree: lagna.degree || k.lagnaDegree || "",
      nakshatra: lagna.nakshatra || k.lagnaNakshatra || "",
      pada: lagna.pada || k.lagnaPada || "",
      lord: lagna.lord || k.lagnaLord || ""
    },

    // Chandra Rashi (Moon Sign)
    chandraRashi: {
      rashiHindi: chandra.rashiHindi || k.rashiHindi || "",
      rashiEnglish: chandra.rashiEnglish || k.rashiEng || "",
      rashiSymbol: chandra.rashiSymbol || k.symbol || "✨",
      degree: chandra.degree || k.chandraDegree || "",
      nakshatra: chandra.nakshatra || k.nakshatra || "",
      pada: chandra.pada || k.pada || "",
      lord: chandra.lord || k.lord || ""
    },

    // Surya Rashi (Sun Sign)
    suryaRashi: {
      rashiHindi: surya.rashiHindi || k.suryaRashiHindi || "",
      rashiEnglish: surya.rashiEnglish || k.suryaRashiEng || "",
      degree: surya.degree || k.suryaDegree || "",
      nakshatra: surya.nakshatra || k.suryaNakshatra || ""
    },

    // Flat convenient accessors
    lagnaRashiHindi: lagna.rashiHindi || k.lagnaRashiHindi || "",
    lagnaRashiEng: lagna.rashiEnglish || k.lagnaRashiEng || "",
    lagnaDegree: lagna.degree || k.lagnaDegree || "",
    rashiHindi: chandra.rashiHindi || k.rashiHindi || "",
    rashiEng: chandra.rashiEnglish || k.rashiEng || "",
    symbol: chandra.rashiSymbol || k.symbol || "✨",
    lord: chandra.lord || k.lord || "",
    nakshatra: chandra.nakshatra || k.nakshatra || "",
    pada: chandra.pada || k.pada || "",
    suryaRashiHindi: surya.rashiHindi || k.suryaRashiHindi || "",
    suryaDegree: surya.degree || k.suryaDegree || "",
    mulank: astro.mulank || k.mulank || "",

    // Dasha
    vimshottariDasha: dasha,
    mahadashaHindi: dasha.currentMahadashaHindi || k.mahadashaHindi || "",
    antardashaHindi: dasha.currentAntardashaHindi || k.antardashaHindi || "",
    pratyantardashaHindi: dasha.currentPratyantardashaHindi || k.pratyantardashaHindi || "",
    sookshmaDashaHindi: dasha.currentSookshmaDashaHindi || k.sookshmaDashaHindi || "",
    dashaChainSummary: dasha.dashaChainSummary || k.dashaChainSummary || "",

    // Planets & Houses
    planets: astro.planets || k.planets || [],
    houses: astro.houses || k.houses || [],
    doshaSummary: astro.doshaSummary || k.doshaSummary || null,

    // Classical Calculation Engines
    avakahadaChakra: astro.avakahadaChakra || k.avakahadaChakra || null,
    shodashvarga: astro.shodashvarga || k.shodashvarga || [],
    shadbala: astro.shadbala || k.shadbala || null,
    ashtakvarga: astro.ashtakvarga || k.ashtakvarga || null,
    kpSystem: astro.kpSystem || k.kpSystem || null,
    jaimini: astro.jaimini || k.jaimini || null,
    lalKitab: astro.lalKitab || k.lalKitab || null,
    yoginiDasha: astro.yoginiDasha || k.yoginiDasha || null,
    tajikVarshphal: astro.tajikVarshphal || k.tajikVarshphal || null,
    gochar: astro.gochar || k.gochar || [],
    panchanga: astro.panchanga || k.panchanga || null,
    yogas: astro.yogas || k.yogas || [],
    jaiminiKarakas: astro.jaiminiKarakas || k.jaiminiKarakas || [],
    badhakaMarakaInfo: astro.badhakaMarakaInfo || k.badhakaMarakaInfo || null,

    // Recommendations
    rudrakshaRecommendations: recs,
    recommendedMukhi: recs[0]?.mukhi || k.recommendedMukhi || null,
    beejMantra: recs[0]?.beejMantra || k.beejMantra || "Om Namah Shivaya",
    wearingDay: k.wearingDay || "सोमवार / शिव तिथि",
    aiInterpretation: k.aiInterpretation || ""
  };
}

export function parseAuraAiPayload(raw) {
  const empty = {
    text: "",
    products: [],
    coupons: [],
    recommendedProductIds: [],
    couponCodes: [],
    requiresHuman: false,
    quickReplies: [],
    orderInfo: null,
    kundali: null
  };

  if (raw == null) return empty;

  if (typeof raw === "string") {
    const trimmed = raw.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "").trim();
    if (trimmed.startsWith("{")) {
      const parsed = tryParseJsonObject(trimmed);
      if (parsed) return parseAuraAiPayload(parsed);
    }
    return { ...empty, text: sanitizeCustomerText(raw) };
  }

  if (typeof raw !== "object") {
    return { ...empty, text: sanitizeCustomerText(String(raw)) };
  }

  if (raw.data && typeof raw.data === "object" && (raw.text == null || raw.success)) {
    const inner = parseAuraAiPayload(raw.data);
    if (inner.text || inner.products?.length || inner.kundali) return inner;
  }

  const textSource =
    typeof raw.text === "string"
      ? raw.text
      : typeof raw.message === "string"
        ? raw.message
        : typeof raw.content === "string"
          ? raw.content
          : "";

  const text = sanitizeCustomerText(textSource);

  const products = Array.isArray(raw.products) ? raw.products.filter((p) => p && typeof p === "object" && (p.id || p.name)) : [];
  const coupons = Array.isArray(raw.coupons)
    ? raw.coupons.filter((c) => c && typeof c === "object" && c.code)
    : [];

  let quickReplies = [];
  if (Array.isArray(raw.quickReplies)) {
    quickReplies = raw.quickReplies
      .map((q) => (typeof q === "string" ? q : q?.label || q?.text || ""))
      .filter((q) => q && typeof q === "string")
      .slice(0, 4);
  }

  const rawKundali = raw.kundali || raw.data?.kundali || null;
  const rawStudyMeta = raw.studyMeta || raw.data?.studyMeta || null;
  let safeStudyMeta = null;
  if (rawStudyMeta && typeof rawStudyMeta === "object") {
    const safeSources = Array.isArray(rawStudyMeta.sources)
      ? rawStudyMeta.sources
          .filter((s) => s && typeof s.url === "string" && /^https:\/\//i.test(s.url))
          .slice(0, 6)
          .map((s) => ({
            title: String(s.title || s.url).slice(0, 120),
            url: s.url,
            sourceType: String(s.sourceType || "web"),
            snippet: String(s.snippet || "").slice(0, 260)
          }))
      : [];
    const safeImages = Array.isArray(rawStudyMeta.images)
      ? rawStudyMeta.images
          .filter((img) => img && typeof img.url === "string" && /^https:\/\//i.test(img.url))
          .slice(0, 3)
          .map((img) => ({
            title: String(img.title || "Reference image").slice(0, 100),
            url: img.url,
            source: String(img.source || "Wikimedia")
          }))
      : [];
    safeStudyMeta = {
      modelsUsedCount: Math.max(1, Number(rawStudyMeta.modelsUsedCount || 1)),
      synthesized: Boolean(rawStudyMeta.synthesized),
      sources: safeSources,
      images: safeImages,
      shouldGeneratePdf: Boolean(rawStudyMeta.shouldGeneratePdf),
      pdfTitle: String(rawStudyMeta.pdfTitle || "Study with Aura Notes").slice(0, 100),
      toolUsed: String(rawStudyMeta.toolUsed || "research")
    };
  }

  return {
    text,
    products,
    coupons,
    recommendedProductIds: Array.isArray(raw.recommendedProductIds) ? raw.recommendedProductIds : [],
    couponCodes: Array.isArray(raw.couponCodes) ? raw.couponCodes : [],
    requiresHuman: Boolean(raw.requiresHuman),
    showKundaliDetails: raw.showKundaliDetails,
    quickReplies,
    orderInfo: raw.orderInfo || null,
    conversationId: raw.conversationId,
    kundali: rawKundali ? normalizeKundali(rawKundali) : null,
    showBirthForm: Boolean(raw.showBirthForm || raw.data?.showBirthForm),
    ...(safeStudyMeta ? { studyMeta: safeStudyMeta } : {})
  };
}

export function customerSafeAiText(value) {
  if (value == null) return "";
  if (typeof value === "object") {
    return parseAuraAiPayload(value).text;
  }
  return sanitizeCustomerText(String(value));
}

/**
 * Smartly merge continuation text into existing base text cleanly without broken newlines,
 * repeated greetings, or duplicated overlapping words or duplicate entire sentences.
 */
export function smartMergeContinuation(baseText, continuationText) {
  if (!baseText) return continuationText || "";
  if (!continuationText) return baseText || "";

  let cleanBase = String(baseText).trimEnd();
  let cleanCont = String(continuationText).trimStart();

  // Strip repeated greeting restarts or AI intro prefixes if present at start of continuation
  cleanCont = cleanCont.replace(/^(🙏\s*)?(प्रणाम(\s*भक्त)?|हर\s*हर\s*महादेव|नमस्ते|शुभ\s*आशीर्वाद|जी\s*हाँ|आगे\s*का\s*उत्तर|उत्तर\s*आगे|शेष\s*विवरण)[!।:]?\s*/i, "");

  const trimmedBase = cleanBase.trim();
  const trimmedCont = cleanCont.trim();

  // 1. Exact duplicate or continuation already completely contained inside base text
  if (!trimmedCont || trimmedBase === trimmedCont || trimmedBase.endsWith(trimmedCont) || cleanBase.includes(trimmedCont)) {
    return cleanBase;
  }

  // 2. Continuation is a complete replacement/superset of base
  if (trimmedCont.startsWith(trimmedBase)) {
    return cleanCont;
  }

  // 3. Sentence-level deduplication: If continuation repeats sentences from baseText
  const baseSentences = cleanBase.split(/(?<=[।!?.\n])\s+/).map(s => s.trim()).filter(s => s.length > 8);
  let contSentences = cleanCont.split(/(?<=[।!?.\n])\s+/).map(s => s.trim()).filter(Boolean);
  while (contSentences.length > 0) {
    const firstContSentence = contSentences[0];
    if (firstContSentence.length > 8 && baseSentences.some(bs => bs === firstContSentence || bs.includes(firstContSentence) || (bs.length > 15 && firstContSentence.includes(bs)))) {
      contSentences.shift();
    } else {
      break;
    }
  }
  cleanCont = contSentences.join(" ").trim();
  if (!cleanCont) {
    return cleanBase;
  }

  // 4. Character-level suffix/prefix overlap search (from 250 down to 6 characters)
  const maxOverlap = Math.min(250, cleanBase.length, cleanCont.length);
  for (let len = maxOverlap; len >= 6; len--) {
    const baseSuffix = cleanBase.slice(-len);
    if (cleanCont.startsWith(baseSuffix)) {
      return cleanBase + cleanCont.slice(len);
    }
  }

  // 4b. Avoid repeating the exact last markdown heading present in baseText
  const headingMatches = cleanBase.match(/^(?:#{2,4}|\*\*)\s*[^\n]+/gm);
  if (headingMatches && headingMatches.length > 0) {
    const lastHeading = headingMatches[headingMatches.length - 1].trim();
    const contFirstLine = cleanCont.split("\n")[0]?.trim() || "";
    if (lastHeading && contFirstLine && contFirstLine === lastHeading) {
      cleanCont = cleanCont.split("\n").slice(1).join("\n").trimStart();
      if (!cleanCont) return cleanBase;
    }
  }

  // 5. If continuation starts with markdown heading, bullet, or numbered list, preserve paragraph break
  if (/^(?:#{1,4}\s|[-•*]\s|\d+\.\s|\*\*[^*\n]{2,60}\*\*)/.test(cleanCont)) {
    return cleanBase + "\n\n" + cleanCont;
  }

  // 6. If base ends with a newline or table pipe, join cleanly
  if (/[\n|]$/.test(cleanBase)) {
    return cleanBase + "\n" + cleanCont;
  }

  // 7. If base ends with sentence punctuation (danda । , period , exclamation , question mark)
  if (/[।!?.:]$/.test(cleanBase)) {
    return cleanBase + " " + cleanCont;
  }

  // 8. If base ended mid-word or mid-sentence without punctuation
  const needsSpace = !/\s$/.test(cleanBase) && !/^\s/.test(cleanCont) && !/^[।,.;:!?]/.test(cleanCont);
  return cleanBase + (needsSpace ? " " : "") + cleanCont;
}

export function isAuraResponseIncomplete(text, mode = "standard") {
  if (!text || typeof text !== "string") return false;
  const trimmed = text.trim();
  
  if (trimmed.length < 30) return false;

  // 1. Explicit terminal blessings / greetings closing or keywords = complete
  if (/(\*{0,2}(?:हर\s*हर\s*महादेव|जय\s*श्री\s*राम|ॐ\s*नमः\s*शिवाय|ॐ\s*शांति|शुभम्|अस्तु|शुभकामनाएं)[.!*\s🙏🕉️]*$|\[AURA_KEYWORDS\])/i.test(trimmed)) {
    return false;
  }

  // 2. Unclosed code fences or unclosed bold markdown = incomplete
  const codeBlockCount = (trimmed.match(/```/g) || []).length;
  if (codeBlockCount % 2 !== 0) return true;
  const boldMarkerCount = (trimmed.match(/\*\*/g) || []).length;
  if (boldMarkerCount % 2 !== 0) return true;

  // 3. Unclosed markdown table row cut off mid-cell
  if (/\|[^\n|]+$/.test(trimmed) && !trimmed.endsWith("|")) return true;

  // 3b. In panditji mode, ONLY flag missing Rahu/Ketu if a full Navagraha / 9-planet chart/table was clearly started
  if (mode === "panditji") {
    const hasPlanetChartHeader = /(नवग्रह|Navagraha|Planetary Placement|9 Planets|ग्रह स्थिति तालिका)/i.test(trimmed);
    const mentionedCorePlanets = [
      /सूर्य|\bSun\b/i.test(trimmed),
      /चंद्र|चन्द्र|\bMoon\b/i.test(trimmed),
      /मंगल|\bMars\b/i.test(trimmed),
      /बुध|\bMercury\b/i.test(trimmed),
      /गुरु|बृहस्पति|\bJupiter\b/i.test(trimmed),
      /शुक्र|\bVenus\b/i.test(trimmed),
      /शनि|\bSaturn\b/i.test(trimmed)
    ].filter(Boolean).length;
    const hasRahuOrKetu = /(राहु|Rahu|केतु|Ketu)/i.test(trimmed);
    if ((hasPlanetChartHeader || mentionedCorePlanets >= 4) && !hasRahuOrKetu) {
      return true;
    }
  }

  // 3c. Standalone dangling heading or bullet heading on the last line with no explanation after it
  const lastLine = trimmed.split("\n").pop()?.trim() || "";
  if (/^(?:#{1,4}\s+.+|(?:[-•*]|\d+\.)\s+\*\*[^*\n]+\*\*:?)$/i.test(lastLine)) {
    return true;
  }

  // 4. Check explicit continuation/truncation signals
  if (/(\.\.\.|…|\(जारी\.\.\.\)|\(to be continued\.\.\.\)|अधूरा उत्तर|आगे का उत्तर|अगला भाग)$/i.test(trimmed)) {
    return true;
  }

  // 5. Check true dangling connectors or open punctuation at end of string
  const trueDanglingConnectors = /(तथा|और|एवं|क्योंकि|अर्थात|जैसे कि|किन्तु|परन्तु|जिसमें|जिसके|जिसका|जो कि|यानी|अतः|इसलिए|तदोपरांत|and|or|but|because|with|by|to|for|1\.|2\.|3\.|4\.|5\.|6\.|7\.|8\.|9\.|10\.|•|→|[-–—:/,;]\s*|\.\.\.|\(-)$/i;
  if (trueDanglingConnectors.test(trimmed)) return true;

  // 6. Check proper sentence/blessing/emoji ending (do NOT treat stray trailing * or ) as complete unless preceded by sentence punctuation)
  if (/([।!?.]\s*$|[।!?.]\s*[*_~"'\)\]]+\s*$|[🙏🕉️✨🚩💯🏷️📦📿📞👍😊🌸🍀🔮🌟💎✅🌺👇👉🪔🙌🤝🎯⚡ॐ]\s*$)/.test(trimmed)) {
    return false;
  }

  // If it ends without punctuation (mid-sentence/mid-word), it is incomplete!
  return true;
}

