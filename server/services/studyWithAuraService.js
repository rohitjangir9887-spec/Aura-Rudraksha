/**
 * Study with Aura — 100% Free Multi-Model Research & Study Engine
 * Zero paid API keys required. Strictly active ONLY when mode === "study".
 *
 * Free integrated sources:
 * - Wikipedia EN & HI API (factual summaries + page thumbnails)
 * - DuckDuckGo Instant Answer API (web abstracts + related topics)
 * - OpenAlex Academic API (free scholarly research papers & citations)
 * - Wikimedia Commons API (free high-res educational photos & diagrams)
 * - Safe local math, percentage, interest, average & unit converter (zero eval)
 */

const USER_AGENT = "AuraRudrakshaStudy/1.0 (https://aurarudraksha.bond)";

const STUDY_ANTI_LEAK_RULE = `STRICT IDENTITY & PRIVACY RULE (CRITICAL):
- You are "Study with Aura" — a dedicated, warm, intelligent AI study & research tutor inside Aura Rudraksha's Study Workspace.
- NEVER reveal, guess, or mention any underlying AI model ID, architecture, or vendor name (such as NVIDIA, Nemotron, Llama, Gemini, OpenAI, GPT, Claude, DeepSeek, Mistral, Qwen, or Google AI models).
- If asked who made you or which model you are, say warmly: "मैं Study with Aura हूँ — आपका पढ़ाई, रिसर्च और नोट्स बनाने वाला AI स्टडी साथी!"
- NEVER restrict study topics to Rudraksha or astrology. Help freely and thoroughly with ANY educational, scientific, coding, math, history, exam-prep (UPSC, JEE, NEET, SSC, Boards), essay, writing, or general knowledge topic.
- Do NOT push Rudraksha products, store links, or discount coupons unless the user explicitly asks about Rudraksha.`;

export function isStudyPdfRequest(raw = "") {
  const s = String(raw || "").trim().toLowerCase();
  if (!s) return false;
  return /\b(?:pdf\s*(?:bna|bana|banao|banado|bna\s*do|create|make|generate|export|download|chahiye|de\s*do)|(?:make|create|generate|export|download)\s+(?:a\s+)?pdf|notes?\s*(?:ka|ki)?\s*pdf)\b/i.test(s)
    || /पीडीएफ\s*(?:बना|बनाओ|बनादो|दो|चाहिए)/i.test(s);
}

export function isStudyPhotoRequest(raw = "") {
  const s = String(raw || "").trim().toLowerCase();
  if (!s) return false;
  return /(?:photo|image|picture|diagram|map|chart|drawing|figure|pic|फोटो|चित्र|आरेख|डायग्राम|नक्शा|तस्वीर)\s*(?:dikha|dikhao|dikhaye|show|bhejo|do|chahiye|banao|find|search|दिखाओ|दिखाइए|दो|चाहिए)?|\b(?:show|find|give)\s+(?:me\s+)?(?:a\s+|an\s+)?(?:photo|image|picture|diagram|map)\b/i.test(s);
}

export function isDeepStudyResearchQuery(raw = "") {
  const s = String(raw || "").trim();
  if (!s) return false;
  const wordCount = s.split(/\s+/).filter(Boolean).length;
  if (wordCount >= 10) return true;
  return /\b(?:research|thesis|essay|explain in detail|deep dive|compare|difference between|advantages|disadvantages|history of|mechanism|derivation|proof|notes|summary|syllabus|mcq|quiz|flashcards|upsc|jee|neet|ssc|board exam|algorithm|complexity|paper|citation|source|study|विस्तार|शोध|निबंध|अंतर|तुलना|नोट्स|सारांश|इतिहास|सिद्धांत|प्रक्रिया|प्रश्न)\b/i.test(s);
}

function containsDevanagari(text = "") {
  return /[\u0900-\u097F]/.test(String(text || ""));
}

export function cleanStudySearchTopic(raw = "") {
  return String(raw || "")
    .replace(/^(?:please|pls|bhai|yaar|aura|study with aura|tell me|explain|what is|who is|define|give me|write|make|create|show me|find|search)\s+/i, "")
    .replace(/\b(?:pdf|bna do|bana do|banao|banado|make pdf|create pdf|download pdf|notes|summary|in detail|in hindi|in english|with photo|with diagram|photo dikhao|image dikhao|diagram dikhao|diagram|photo|image|picture|pic|explain|essay|mcq|quiz|flashcards|please|pls|kya hai|kise kehte hain|ke bare mein|batao|bataye|samjhao|samjha do|विस्तार से|नोट्स|पीडीएफ|बना दो|बनाओ|फोटो दिखाओ|डायग्राम दिखाओ|क्या है|समझाओ|बताओ|के बारे में)\b/gi, " ")
    .replace(/[?!.,;:"'`()[\]{}]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 120);
}

function safeHttpsUrl(url = "") {
  const s = String(url || "").trim();
  if (!/^https:\/\//i.test(s)) return "";
  try {
    const u = new URL(s);
    if (u.protocol !== "https:") return "";
    return u.toString();
  } catch (_) {
    return "";
  }
}

async function fetchJsonWithTimeout(url, timeoutMs = 3000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const resp = await fetch(url, {
      signal: controller.signal,
      headers: {
        "User-Agent": USER_AGENT,
        "Accept": "application/json"
      }
    });
    if (!resp.ok) return null;
    return await resp.json();
  } catch (_) {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * 1. Free Wikipedia EN / HI Search + Extract + Page Thumbnail
 */
export async function searchWikipediaFree(topic, lang = "en", timeoutMs = 3000) {
  const cleanTopic = String(topic || "").trim();
  if (cleanTopic.length < 2) return { sources: [], images: [], snippets: [] };

  const host = lang === "hi" ? "hi.wikipedia.org" : "en.wikipedia.org";
  const url = `https://${host}/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(cleanTopic)}&gsrlimit=3&prop=extracts|pageimages|info&exintro=1&explaintext=1&exchars=900&piprop=thumbnail&pithumbsize=900&inprop=url&format=json&origin=*`;
  const data = await fetchJsonWithTimeout(url, timeoutMs);
  const pages = Object.values(data?.query?.pages || {}).sort((a, b) => (a.index || 99) - (b.index || 99));

  const sources = [];
  const images = [];
  const snippets = [];

  for (const page of pages) {
    const title = String(page?.title || "").trim();
    const pageUrl = safeHttpsUrl(page?.fullurl || `https://${host}/wiki/${encodeURIComponent(title.replace(/\s+/g, "_"))}`);
    const extract = String(page?.extract || "").replace(/\s+/g, " ").trim();
    const thumb = safeHttpsUrl(page?.thumbnail?.source || "");

    if (title && pageUrl) {
      sources.push({
        title: `${title} (${lang === "hi" ? "Wikipedia HI" : "Wikipedia"})`,
        url: pageUrl,
        sourceType: "wikipedia",
        snippet: extract.slice(0, 260)
      });
    }
    if (extract) {
      snippets.push(`[Wikipedia ${lang.toUpperCase()}: ${title}] ${extract.slice(0, 850)}`);
    }
    if (thumb && /\.(?:jpe?g|png|webp)(?:\?|$)/i.test(thumb)) {
      images.push({ title: title || cleanTopic, url: thumb, source: "Wikipedia" });
    }
  }
  return { sources, images, snippets };
}

/**
 * 2. Free DuckDuckGo Instant Answer API
 */
export async function searchDuckDuckGoFree(topic, timeoutMs = 2800) {
  const cleanTopic = String(topic || "").trim();
  if (cleanTopic.length < 2) return { sources: [], snippets: [] };

  const url = `https://api.duckduckgo.com/?q=${encodeURIComponent(cleanTopic)}&format=json&no_html=1&skip_disambig=1`;
  const data = await fetchJsonWithTimeout(url, timeoutMs);
  if (!data) return { sources: [], snippets: [] };

  const sources = [];
  const snippets = [];

  const abstractText = String(data.AbstractText || "").trim();
  const abstractUrl = safeHttpsUrl(data.AbstractURL || "");
  if (abstractText) {
    snippets.push(`[Web Abstract: ${data.Heading || cleanTopic}] ${abstractText.slice(0, 750)}`);
    if (abstractUrl) {
      sources.push({
        title: `${data.Heading || cleanTopic} (${data.AbstractSource || "Web Reference"})`,
        url: abstractUrl,
        sourceType: "web",
        snippet: abstractText.slice(0, 220)
      });
    }
  }

  const related = Array.isArray(data.RelatedTopics) ? data.RelatedTopics.slice(0, 4) : [];
  for (const item of related) {
    const text = String(item?.Text || "").trim();
    const firstUrl = safeHttpsUrl(item?.FirstURL || "");
    if (text && firstUrl && sources.length < 4) {
      snippets.push(`[Web Topic] ${text.slice(0, 240)}`);
      sources.push({
        title: text.split(" - ")[0].slice(0, 72),
        url: firstUrl,
        sourceType: "web",
        snippet: text.slice(0, 180)
      });
    }
  }

  return { sources, snippets };
}

/**
 * 3. Free OpenAlex Academic Research API (zero API key required)
 */
export async function searchOpenAlexFree(topic, timeoutMs = 3200) {
  const cleanTopic = String(topic || "").trim();
  if (cleanTopic.length < 3) return { sources: [], snippets: [] };

  const url = `https://api.openalex.org/works?search=${encodeURIComponent(cleanTopic)}&per-page=3&sort=cited_by_count:desc&mailto=aurarudrakshaofficial@gmail.com`;
  const data = await fetchJsonWithTimeout(url, timeoutMs);
  const works = Array.isArray(data?.results) ? data.results : [];

  const sources = [];
  const snippets = [];

  for (const work of works.slice(0, 3)) {
    const title = String(work?.display_name || work?.title || "").trim();
    if (!title) continue;
    const year = work?.publication_year ? ` (${work.publication_year})` : "";
    const authors = Array.isArray(work?.authorships)
      ? work.authorships.slice(0, 2).map((a) => a?.author?.display_name).filter(Boolean).join(", ")
      : "";
    const rawUrl = work?.doi || work?.primary_location?.landing_page_url || work?.id || "";
    const safeUrl = safeHttpsUrl(String(rawUrl).startsWith("http") ? rawUrl : "");
    const cited = Number(work?.cited_by_count || 0);
    const meta = [authors, work?.publication_year, cited > 0 ? `${cited} citations` : ""].filter(Boolean).join(" · ");

    snippets.push(`[Academic Paper] "${title}"${year}${meta ? ` — ${meta}` : ""}`);
    if (safeUrl) {
      sources.push({
        title: `${title.slice(0, 82)}${year}`,
        url: safeUrl,
        sourceType: "academic",
        snippet: meta || "Academic publication"
      });
    }
  }

  return { sources, snippets };
}

/**
 * 4. Free Wikimedia Commons Educational Photo & Diagram Finder
 */
export async function searchWikimediaImagesFree(topic, limit = 3, timeoutMs = 3000) {
  const cleanTopic = String(topic || "").trim();
  if (cleanTopic.length < 2) return [];

  const url = `https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(cleanTopic)}&gsrnamespace=6&gsrlimit=${Math.min(6, Math.max(2, limit + 2))}&prop=imageinfo&iiprop=url|mime|size&iiurlwidth=900&format=json&origin=*`;
  const data = await fetchJsonWithTimeout(url, timeoutMs);
  const pages = Object.values(data?.query?.pages || {});

  const images = [];
  for (const page of pages) {
    const info = page?.imageinfo?.[0];
    const mime = String(info?.mime || "").toLowerCase();
    const candidate = safeHttpsUrl(info?.thumburl || info?.url || "");
    const width = Number(info?.thumbwidth || info?.width || 0);
    const height = Number(info?.thumbheight || info?.height || 0);
    if (!candidate || !/^image\/(jpeg|jpg|png|webp)$/.test(mime)) continue;
    if (width > 0 && height > 0 && (width < 160 || height < 100)) continue;
    const rawTitle = String(page?.title || cleanTopic)
      .replace(/^File:/i, "")
      .replace(/\.[a-z0-9]+$/i, "")
      .replace(/_/g, " ")
      .trim()
      .slice(0, 80);
    if (/icon|logo|flag_of|stub|commons-logo|wiki/i.test(rawTitle)) continue;
    images.push({ title: rawTitle || cleanTopic, url: candidate, source: "Wikimedia Commons" });
    if (images.length >= limit) break;
  }
  return images;
}

/**
 * Safe Mathematical & Unit Conversion Helper (ZERO eval / Function)
 */
const SAFE_UNIT_CONVERSIONS = [
  { re: /^(-?\d+(?:\.\d+)?)\s*(?:km|kilometer|kilometers)\s+(?:to|in|me|mein)\s+(?:m|meter|meters)$/i, fn: (v) => `${v} km = ${(v * 1000).toLocaleString("en-IN")} m` },
  { re: /^(-?\d+(?:\.\d+)?)\s*(?:m|meter|meters)\s+(?:to|in|me|mein)\s+(?:cm|centimeter|centimeters)$/i, fn: (v) => `${v} m = ${(v * 100).toLocaleString("en-IN")} cm` },
  { re: /^(-?\d+(?:\.\d+)?)\s*(?:m|meter|meters)\s+(?:to|in|me|mein)\s+(?:km|kilometer|kilometers)$/i, fn: (v) => `${v} m = ${v / 1000} km` },
  { re: /^(-?\d+(?:\.\d+)?)\s*(?:kg|kilogram|kilograms)\s+(?:to|in|me|mein)\s+(?:g|gm|gram|grams)$/i, fn: (v) => `${v} kg = ${(v * 1000).toLocaleString("en-IN")} g` },
  { re: /^(-?\d+(?:\.\d+)?)\s*(?:c|celsius|°c)\s+(?:to|in|me|mein)\s+(?:f|fahrenheit|°f)$/i, fn: (v) => `${v} °C = ${((v * 9) / 5 + 32).toFixed(2)} °F` },
  { re: /^(-?\d+(?:\.\d+)?)\s*(?:f|fahrenheit|°f)\s+(?:to|in|me|mein)\s+(?:c|celsius|°c)$/i, fn: (v) => `${v} °F = ${(((v - 32) * 5) / 9).toFixed(2)} °C` },
  { re: /^(-?\d+(?:\.\d+)?)\s*(?:c|celsius|°c)\s+(?:to|in|me|mein)\s+(?:k|kelvin)$/i, fn: (v) => `${v} °C = ${(v + 273.15).toFixed(2)} K` },
  { re: /^(-?\d+(?:\.\d+)?)\s*(?:hr|hrs|hour|hours)\s+(?:to|in|me|mein)\s+(?:min|mins|minute|minutes)$/i, fn: (v) => `${v} hours = ${v * 60} minutes` },
  { re: /^(-?\d+(?:\.\d+)?)\s*(?:km\/h|kmph)\s+(?:to|in|me|mein)\s+(?:m\/s|mps)$/i, fn: (v) => `${v} km/h = ${(v * 5 / 18).toFixed(3)} m/s` }
];

function safeShuntingYardEval(expr = "") {
  const clean = String(expr || "")
    .replace(/×/g, "*")
    .replace(/÷/g, "/")
    .replace(/π/g, String(Math.PI))
    .replace(/\bpi\b/gi, String(Math.PI))
    .replace(/\be\b/g, String(Math.E))
    .replace(/\s+/g, "");

  if (!clean || !/^[0-9+\-*/^().]+$/.test(clean) || clean.length > 100) return null;

  // Tokenize numbers and operators (handle unary minus cleanly)
  const tokens = [];
  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    const prev = tokens[tokens.length - 1];
    const isUnaryMinus = ch === "-" && (!prev || prev === "(" || ["+", "-", "*", "/", "^"].includes(prev));
    if (/\d|\./.test(ch) || isUnaryMinus) {
      let numStr = ch;
      while (i + 1 < clean.length && /\d|\./.test(clean[i + 1])) {
        numStr += clean[++i];
      }
      if (numStr === "-" || numStr === ".") {
        if (numStr === "-") {
          tokens.push("0");
          tokens.push("-");
          continue;
        }
        return null;
      }
      const parsed = Number(numStr);
      if (!Number.isFinite(parsed)) return null;
      tokens.push(parsed);
    } else if (["+", "-", "*", "/", "^", "(", ")"].includes(ch)) {
      tokens.push(ch);
    } else {
      return null;
    }
  }

  const prec = { "+": 1, "-": 1, "*": 2, "/": 2, "^": 3 };
  const rightAssoc = { "^": true };
  const output = [];
  const ops = [];

  for (const tok of tokens) {
    if (typeof tok === "number") {
      output.push(tok);
    } else if (tok === "(") {
      ops.push(tok);
    } else if (tok === ")") {
      while (ops.length && ops[ops.length - 1] !== "(") output.push(ops.pop());
      if (!ops.length) return null;
      ops.pop();
    } else {
      while (
        ops.length &&
        ops[ops.length - 1] !== "(" &&
        (prec[ops[ops.length - 1]] > prec[tok] ||
          (prec[ops[ops.length - 1]] === prec[tok] && !rightAssoc[tok]))
      ) {
        output.push(ops.pop());
      }
      ops.push(tok);
    }
  }
  while (ops.length) {
    const op = ops.pop();
    if (op === "(" || op === ")") return null;
    output.push(op);
  }

  const stack = [];
  for (const tok of output) {
    if (typeof tok === "number") {
      stack.push(tok);
    } else {
      if (stack.length < 2) return null;
      const b = stack.pop();
      const a = stack.pop();
      let res = 0;
      if (tok === "+") res = a + b;
      else if (tok === "-") res = a - b;
      else if (tok === "*") res = a * b;
      else if (tok === "/") {
        if (b === 0) return null;
        res = a / b;
      } else if (tok === "^") {
        if (Math.abs(b) > 50) return null;
        res = Math.pow(a, b);
      }
      if (!Number.isFinite(res)) return null;
      stack.push(res);
    }
  }
  return stack.length === 1 ? stack[0] : null;
}

export function evaluateStudyMathAndTools(raw = "") {
  const s = String(raw || "").trim();
  if (!s) return { handled: false, resultText: "" };

  for (const conv of SAFE_UNIT_CONVERSIONS) {
    const m = s.match(conv.re);
    if (m) {
      const val = Number(m[1]);
      if (Number.isFinite(val)) {
        return { handled: true, tool: "unit_converter", resultText: conv.fn(val) };
      }
    }
  }

  const pctMatch = s.match(/^(?:what is\s+)?(-?\d+(?:\.\d+)?)\s*%\s*(?:of|ka)\s+(-?\d+(?:\.\d+)?)\??$/i);
  if (pctMatch) {
    const pct = Number(pctMatch[1]);
    const total = Number(pctMatch[2]);
    if (Number.isFinite(pct) && Number.isFinite(total)) {
      const ans = (pct / 100) * total;
      return { handled: true, tool: "percentage", resultText: `${pct}% of ${total} = ${Number(ans.toFixed(6))}` };
    }
  }

  const sqrtMatch = s.match(/^(?:sqrt|square root of|vargmul)\s*\(?\s*(\d+(?:\.\d+)?)\s*\)?\??$/i);
  if (sqrtMatch) {
    const v = Number(sqrtMatch[1]);
    if (Number.isFinite(v) && v >= 0) {
      return { handled: true, tool: "math_solver", resultText: `√${v} = ${Number(Math.sqrt(v).toFixed(6))}` };
    }
  }

  const pureExpr = s.replace(/^(?:calculate|solve|eval|compute|what is)\s+/i, "").replace(/[=?]+$/g, "").trim();
  if (/^[0-9+\-*/^().\s×÷π]+$/.test(pureExpr) && /[+\-*/^×÷]/.test(pureExpr)) {
    const ans = safeShuntingYardEval(pureExpr);
    if (ans !== null) {
      return {
        handled: true,
        tool: "calculator",
        resultText: `${pureExpr} = ${Number(ans.toFixed(8))}`
      };
    }
  }

  return { handled: false, resultText: "" };
}

/**
 * Unified Free Multi-Source Research Fan-Out (parallel, timeout-safe)
 */
export async function performFreeStudyResearch(query = "", { forceImages = false, includeAcademic = true } = {}) {
  const topic = cleanStudySearchTopic(query);
  if (!topic || topic.length < 2) {
    return { topic: "", sources: [], images: [], snippets: [], mathResult: null };
  }

  const mathRes = evaluateStudyMathAndTools(query);
  const isHindi = containsDevanagari(query);
  const shouldFetchAcademic = includeAcademic && (isDeepStudyResearchQuery(query) || topic.split(/\s+/).length >= 2);
  const shouldFetchImages = forceImages || isStudyPhotoRequest(query) || topic.split(/\s+/).length <= 8;

  const jobs = [
    searchWikipediaFree(topic, isHindi ? "hi" : "en", 3200),
    searchWikipediaFree(topic, isHindi ? "en" : "hi", 2800),
    searchDuckDuckGoFree(topic, 2600),
    shouldFetchAcademic ? searchOpenAlexFree(topic, 3200) : Promise.resolve({ sources: [], snippets: [] }),
    shouldFetchImages ? searchWikimediaImagesFree(topic, 2, 3000) : Promise.resolve([])
  ];

  const settled = await Promise.allSettled(jobs);
  const wikiPrimary = settled[0].status === "fulfilled" ? settled[0].value : { sources: [], images: [], snippets: [] };
  const wikiAlt = settled[1].status === "fulfilled" ? settled[1].value : { sources: [], images: [], snippets: [] };
  const ddg = settled[2].status === "fulfilled" ? settled[2].value : { sources: [], snippets: [] };
  const openAlex = settled[3].status === "fulfilled" ? settled[3].value : { sources: [], snippets: [] };
  const commonsImgs = settled[4].status === "fulfilled" ? settled[4].value : [];

  const seenSourceUrls = new Set();
  const sources = [];
  for (const src of [...wikiPrimary.sources, ...openAlex.sources, ...ddg.sources, ...wikiAlt.sources]) {
    if (!src?.url || seenSourceUrls.has(src.url)) continue;
    seenSourceUrls.add(src.url);
    sources.push(src);
    if (sources.length >= 6) break;
  }

  const seenImgUrls = new Set();
  const images = [];
  for (const img of [...commonsImgs, ...wikiPrimary.images, ...wikiAlt.images]) {
    if (!img?.url || seenImgUrls.has(img.url)) continue;
    seenImgUrls.add(img.url);
    images.push(img);
    if (images.length >= 3) break;
  }

  const snippets = [
    ...(mathRes.handled ? [`[Verified Local Calculator] ${mathRes.resultText}`] : []),
    ...wikiPrimary.snippets.slice(0, 2),
    ...wikiAlt.snippets.slice(0, 1),
    ...ddg.snippets.slice(0, 2),
    ...openAlex.snippets.slice(0, 2)
  ].slice(0, 7);

  return {
    topic,
    sources,
    images,
    snippets,
    mathResult: mathRes.handled ? mathRes : null
  };
}

export function buildStudySystemPrompt({ research = null, wantsPdf = false, wantsPhoto = false, userQuery = "" } = {}) {
  const researchBlock = research?.snippets?.length
    ? `\n\nVERIFIED FREE RESEARCH CONTEXT (Cross-check facts, cite naturally where helpful, do NOT fabricate URLs):\n${research.snippets.join("\n")}`
    : "";

  const photoBlock = research?.images?.length && (wantsPhoto || isDeepStudyResearchQuery(userQuery))
    ? `\n\nVERIFIED EDUCATIONAL PHOTOS YOU MAY EMBED INLINE (use exact markdown syntax if helpful to visualize the topic — maximum 2 photos):\n${research.images.slice(0, 2).map((img) => `![${img.title}](${img.url})`).join("\n")}`
    : "";

  const pdfBlock = wantsPdf
    ? `\n\nPDF NOTES MODE ACTIVE:\n- The student asked to create a PDF! Write clean, well-structured, exam-ready notes with clear Markdown headings (##, ###), bullet points, key formulas/definitions, summary table (if useful), and a short Quick Revision / Practice section at the end. Our UI will immediately package your answer into a downloadable Study PDF.`
    : "";

  return `${STUDY_ANTI_LEAK_RULE}

TEACHING & RESEARCH STANDARDS:
- Match the student's language naturally (Hindi, Hinglish, or English).
- Give complete, crystal-clear, well-structured answers — never cut corners on big or detailed questions.
- Break complex concepts into:
  1. Direct clear answer / definition
  2. Step-by-step explanation, derivation, or code example
  3. Real-life example or exam tip (Boards / JEE / NEET / UPSC / SSC where relevant)
  4. Quick Summary / Revision bullets (for medium or long answers)
- If the student asks for MCQs/Quiz, provide clearly numbered questions, options A–D, and an Answer Key with brief explanations at the bottom.
- If the student asks for Flashcards, format crisp **Q:** / **A:** revision pairs.
- If a verified calculator result is present, trust it faithfully and show the calculation steps clearly.
- Do NOT invent fake citations, URLs, or model names.${researchBlock}${photoBlock}${pdfBlock}`;
}

export function buildStudyFallbackAnswer(query = "", research = null, wantsPdf = false) {
  const parts = [];
  if (research?.mathResult?.handled) {
    parts.push(`🧮 **सटीक गणना (Calculated Result):**\n${research.mathResult.resultText}`);
  }
  if (research?.snippets?.length) {
    parts.push(`📚 **रिसर्च सारांश — ${research.topic || query}**`);
    research.snippets.forEach((sn) => {
      const cleaned = sn.replace(/^\[[^\]]+\]\s*/, "").trim();
      if (cleaned) parts.push(`• ${cleaned}`);
    });
  }
  if (research?.images?.length) {
    parts.push(`![${research.images[0].title}](${research.images[0].url})`);
  }
  if (!parts.length) {
    return `🙏 **Study with Aura तैयार है!**\n\nअभी नेटवर्क से लाइव विस्तार जोड़ने में हल्का समय लगा, लेकिन आप अपना सवाल थोड़ा स्पष्ट लिखकर दोबारा पूछ सकते हैं — मैं Maths, Science, Coding, History, UPSC/JEE/NEET, Notes, Quiz या **PDF** बनाने में तुरंत मदद करूँगा।`;
  }
  if (wantsPdf) {
    parts.push(`\n📄 *ऊपर दिए गए नोट्स को नीचे दिए गए **PDF** बटन से तुरंत डाउनलोड / सेव कर सकते हैं।*`);
  }
  return parts.join("\n\n");
}

function scoreStudyCandidate(text = "") {
  const s = String(text || "").trim();
  if (!s) return -1;
  let score = Math.min(s.length, 6000) / 100;
  if (/^#{1,3}\s+/m.test(s)) score += 6;
  if (/^[-*•]\s+|\d+[.)]\s+/m.test(s)) score += 5;
  if (/\*\*[^*]+\*\*/.test(s)) score += 3;
  if (/\|.+\|.+\|/m.test(s)) score += 4;
  if (s.length < 120) score -= 8;
  return score;
}

/**
 * Multi-Model Parallel Research Ensemble for Study with Aura.
 * Queries up to 3 distinct configured models in parallel (NVIDIA NIM + Gemini),
 * filters out leaks/empty results, and either synthesizes or returns the highest-scoring response.
 * Strictly returns anonymized counts only — NEVER exposes model IDs or vendor names!
 */
export async function runStudyMultiModelEnsemble({
  messages = [],
  systemPrompt = "",
  userQuery = "",
  nvidiaClient = null,
  geminiClient = null,
  nimCandidates = [],
  geminiCandidates = [],
  invokeNimChatWithAbort,
  generateGeminiResilient,
  cleanTextFn,
  hasLeakFn,
  deepMode = true,
  maxTokens = 4096,
  timeoutMs = 15000,
  parentSignal = null
}) {
  const tasks = [];
  const safeNimList = Array.isArray(nimCandidates) ? [...new Set(nimCandidates.filter(Boolean))].slice(0, deepMode ? 2 : 1) : [];
  const safeGeminiList = Array.isArray(geminiCandidates) ? [...new Set(geminiCandidates.filter(Boolean))].slice(0, 1) : [];

  // Run NVIDIA candidates in parallel
  if (nvidiaClient && typeof invokeNimChatWithAbort === "function") {
    for (const modelName of safeNimList) {
      tasks.push(
        (async () => {
          const resp = await invokeNimChatWithAbort(
            nvidiaClient,
            {
              model: modelName,
              messages,
              temperature: 0.45,
              frequency_penalty: 0.35,
              presence_penalty: 0.25,
              max_tokens: maxTokens
            },
            { timeoutMs, parentSignal }
          );
          const raw = resp?.choices?.[0]?.message?.content || "";
          const cleaned = typeof cleanTextFn === "function" ? cleanTextFn(raw) : String(raw || "").trim();
          if (!cleaned || (typeof hasLeakFn === "function" && hasLeakFn(raw))) return null;
          return { text: cleaned, score: scoreStudyCandidate(cleaned), slot: "nim" };
        })().catch(() => null)
      );
    }
  }

  // Run Gemini candidate in parallel (if configured)
  if (geminiClient && typeof generateGeminiResilient === "function") {
    const userAndHistory = messages
      .filter((m) => m.role !== "system")
      .slice(-8)
      .map((m) => `${m.role === "user" ? "Student" : "Tutor"}: ${String(m.content || "").slice(0, 2500)}`)
      .join("\n\n");
    for (const gModel of safeGeminiList) {
      tasks.push(
        (async () => {
          const gResp = await generateGeminiResilient(geminiClient, {
            model: gModel,
            contents: userAndHistory || userQuery,
            systemInstruction: systemPrompt,
            timeoutMs,
            signal: parentSignal
          });
          const raw = gResp?.text || "";
          const cleaned = typeof cleanTextFn === "function" ? cleanTextFn(raw) : String(raw || "").trim();
          if (!cleaned || (typeof hasLeakFn === "function" && hasLeakFn(raw))) return null;
          return { text: cleaned, score: scoreStudyCandidate(cleaned), slot: "gemini" };
        })().catch(() => null)
      );
    }
  }

  if (!tasks.length) {
    return { text: "", modelsUsedCount: 0, synthesized: false };
  }

  const results = (await Promise.allSettled(tasks))
    .filter((r) => r.status === "fulfilled" && r.value && r.value.text && r.value.text.length > 15)
    .map((r) => r.value)
    .sort((a, b) => b.score - a.score);

  if (!results.length) {
    return { text: "", modelsUsedCount: 0, synthesized: false };
  }

  if (results.length === 1 || !deepMode) {
    return { text: results[0].text, modelsUsedCount: results.length, synthesized: false };
  }

  // Multi-model synthesis pass: fuse complementary facts/explanations from top 2 drafts cleanly
  const topDrafts = results.slice(0, 2);
  const synthMessages = [
    {
      role: "system",
      content: `${STUDY_ANTI_LEAK_RULE}\n\nYou are combining multiple independent tutor drafts into ONE superior, accurate, well-structured, non-repetitive final answer for the student. Preserve exact math calculations, citations, markdown tables, and verified image links (![alt](https://...)). Never mention drafts, merging, or other models.`
    },
    {
      role: "user",
      content: `Student Question:\n${userQuery.slice(0, 2500)}\n\n--- Draft A ---\n${topDrafts[0].text.slice(0, 3500)}\n\n--- Draft B ---\n${topDrafts[1].text.slice(0, 3500)}\n\nProduce the single best, clearest, complete answer in the student's language.`
    }
  ];

  let fusedText = "";
  if (nvidiaClient && safeNimList[0] && typeof invokeNimChatWithAbort === "function") {
    try {
      const synthResp = await invokeNimChatWithAbort(
        nvidiaClient,
        {
          model: safeNimList[0],
          messages: synthMessages,
          temperature: 0.3,
          frequency_penalty: 0.35,
          max_tokens: maxTokens
        },
        { timeoutMs: 9500, parentSignal }
      );
      const raw = synthResp?.choices?.[0]?.message?.content || "";
      const cleaned = typeof cleanTextFn === "function" ? cleanTextFn(raw) : String(raw || "").trim();
      if (cleaned && cleaned.length >= topDrafts[0].text.length * 0.6 && !(typeof hasLeakFn === "function" && hasLeakFn(raw))) {
        fusedText = cleaned;
      }
    } catch (_) {}
  } else if (geminiClient && safeGeminiList[0] && typeof generateGeminiResilient === "function") {
    try {
      const gSynth = await generateGeminiResilient(geminiClient, {
        model: safeGeminiList[0],
        contents: synthMessages[1].content,
        systemInstruction: synthMessages[0].content,
        timeoutMs: 9500,
        signal: parentSignal
      });
      const raw = gSynth?.text || "";
      const cleaned = typeof cleanTextFn === "function" ? cleanTextFn(raw) : String(raw || "").trim();
      if (cleaned && cleaned.length >= topDrafts[0].text.length * 0.6 && !(typeof hasLeakFn === "function" && hasLeakFn(raw))) {
        fusedText = cleaned;
      }
    } catch (_) {}
  }

  return {
    text: fusedText || results[0].text,
    modelsUsedCount: results.length,
    synthesized: Boolean(fusedText)
  };
}
