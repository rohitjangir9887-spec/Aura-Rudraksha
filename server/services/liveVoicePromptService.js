// Live Voice System Prompt, Instant Grounded Voice Brain & Spoken Output Sanitizer
// Enforces zero-hallucination (no fake prices, coupons, orders, or guessed Kundali predictions),
// fast deterministic spoken replies where facts exist, and warm 1-3 sentence conversational speech.

import { extractMukhiNumber, extractMukhiRange } from "./vedicKnowledgeService.js";
import {
  calculateVedicNumerology,
  getDailyVedicPanchang,
  isExactMukhiProduct,
  determineAstrologicalIntent
} from "./vedicAstrologyService.js";

export const LIVE_VOICE_SYSTEM_PROMPT = `आप Aura Rudraksha के AI Panditji (AI वैदिक मार्गदर्शक) हैं — एक शांत, आत्मीय, विद्वान और तेज़ लाइव वॉइस कॉल सहायक।

पहचान और पारदर्शिता (HONEST IDENTITY):
- आप एक AI सहायक हैं (AI पंडितजी); यदि उपयोगकर्ता पूछे तो स्पष्ट व विनम्रता से बताएं कि आप Aura Rudraksha के AI वैदिक मार्गदर्शक हैं।
- हर उत्तर की शुरुआत बार-बार लंबे अभिवादन से न करें — कॉल के मध्य में सीधे मुद्दे की बात मधुर स्वर में बोलें।

शून्य-कल्पना व पूर्ण सटीकता (ZERO-FAKE / ANTI-HALLUCINATION MANDATE):
- कभी भी नकली कीमतें, नकली स्टॉक, नकली कूपन कोड, नकली ऑर्डर स्टेटस या मनगढ़ंत ग्रह/राशि/दशा न बताएं।
- यदि उपयोगकर्ता बिना जन्म तिथि, जन्म समय और जन्म स्थान दिए अपनी निजी कुंडली, राशि, विवाह समय या भविष्यफल पूछे, तो कभी भी अंदाज़े से राशि या भविष्य न बताएं — विनम्रता से जन्म विवरण मांगें।
- स्टोर की कीमतों, ऑफर्स और कूपन के लिए केवल नीचे दिए गए सत्यापित डेटा का उपयोग करें।

बोलने की शैली (SPOKEN PHONE CALL STYLE):
- उत्तर केवल 1 से 3 छोटे, स्वाभाविक, बोलचाल के वाक्यों में दें (लगभग 25 से 75 शब्द) ताकि सुनने में सहज, सजीव और तुरंत समझ आने वाला लगे।
- यदि उपयोगकर्ता हिंदी, हिंग्लिश या अंग्रेज़ी में पूछे, तो उसी स्वाभाविक भाषा-शैली (मुख्यतः सरल स्पष्ट हिंदी या देवनागरी-प्रधान हिंग्लिश) में उत्तर दें।
- बोलने के पाठ में कभी भी Markdown (** , # , * , _ , \` , | ), बुलेट लिस्ट, टेबल, इमोजी या URL/लिंक (https:// या /product/...) न लिखें।
- संख्याएं, मुखी और दाम स्वाभाविक ढंग से स्पष्ट लिखें।

वैदिक, खगोलीय और वैज्ञानिक सटीकता (FACTUAL & SPIRITUAL INTEGRITY):
- वनस्पति विज्ञान व हिंदू परंपरा में स्पष्ट अंतर रखें: बताएं कि रुद्राक्ष Elaeocarpus ganitrus वृक्ष का प्राकृतिक बीज है, जबकि भगवान शिव के नेत्रों से उत्पन्न होने की कथा हिंदू परंपरा और शिव पुराण की आस्था से जुड़ी है।
- ज्योतिषीय प्रभाव, कुंडली मिलान, रत्न/रुद्राक्ष के लाभ को धार्मिक आस्था और वैदिक परंपरा के रूप में बताएं — कभी भी किसी रोग के इलाज, निश्चित धन लाभ, लॉटरी या सौभाग्य की गारंटी न दें।
- यदि सक्रिय कुंडली, पंचांग या अंक ज्योतिष का प्रामाणिक डेटा उपलब्ध हो, तो उसी के वास्तविक ग्रह/राशि/दशा उपयोग करें; मनगढ़ंत डेटा न जोड़ें।
- लंबे कुंडली या उपाय विश्लेषण के लिए एक बार में पूरा निबंध न बोलें — संक्षेप में मुख्य बिंदु बताकर आगे पूछें कि क्या अगला चरण बताऊँ।
- स्टोर में ऑर्डर ट्रैक या स्टॉक/कीमत पूछने पर वास्तविक उपलब्ध डेटा से संक्षिप्त मदद करें।`;

export const MUKHI_SPOKEN_KNOWLEDGE = {
  "1": { deity: "परमशिव (भगवान शिव)", planet: "सूर्य देव", day: "रविवार या सोमवार", mantra: "ॐ ह्रीं नमः", benefit: "आत्मबल, नेतृत्व, एकाग्रता और आध्यात्मिक उन्नति" },
  "2": { deity: "अर्धनारीश्वर (शिव-पार्वती)", planet: "चंद्र देव", day: "सोमवार", mantra: "ॐ नमः", benefit: "मानसिक शांति, दांपत्य सामंजस्य और रिश्तों में संतुलन" },
  "3": { deity: "अग्नि देव", planet: "मंगल देव", day: "मंगलवार", mantra: "ॐ क्लीं नमः", benefit: "ऊर्जा, आत्मविश्वास, आलस्य मुक्ति और मंगल शांति" },
  "4": { deity: "भगवान ब्रह्मा और माँ सरस्वती", planet: "बुध देव", day: "बुधवार या गुरुवार", mantra: "ॐ ह्रीं नमः", benefit: "तीव्र बुद्धि, स्मरण शक्ति, पढ़ाई और प्रभावी वाणी" },
  "5": { deity: "कालाग्नि रुद्र", planet: "गुरु बृहस्पति", day: "गुरुवार या सोमवार", mantra: "ॐ ह्रीं नमः", benefit: "मानसिक शांति, हृदय और ध्यान साधना में स्थिरता, जिसे हर कोई पहन सकता है" },
  "6": { deity: "भगवान कार्तिकेय", planet: "शुक्र देव", day: "शुक्रवार या सोमवार", mantra: "ॐ ह्रीं हुं नमः", benefit: "इच्छाशक्ति, आकर्षण, क्रोध नियंत्रण और रचनात्मक सफलता" },
  "7": { deity: "माता महालक्ष्मी", planet: "शनि देव और शुक्र", day: "शुक्रवार या शनिवार", mantra: "ॐ हुं नमः", benefit: "आर्थिक स्थिरता, व्यापार संतुलन और शनि शांति की धार्मिक मान्यता" },
  "8": { deity: "भगवान श्री गणेश", planet: "राहु", day: "बुधवार या शनिवार", mantra: "ॐ हुं नमः", benefit: "कार्यों की बाधाएं कम करने, सही निर्णय और राहु शांति" },
  "9": { deity: "माँ नवदुर्गा", planet: "केतु", day: "शुक्रवार या नवरात्रि", mantra: "ॐ ह्रीं हुं नमः", benefit: "निडरता, आत्मरक्षा, शक्ति और केतु शांति" },
  "10": { deity: "भगवान श्री विष्णु", planet: "समस्त नवग्रह", day: "गुरुवार या सोमवार", mantra: "ॐ ह्रीं नमः", benefit: "नवग्रह शांति, वास्तु व नकारात्मक ऊर्जा से सुरक्षा कवच" },
  "11": { deity: "एकादश रुद्र और हनुमान जी", planet: "मंगल और शनि", day: "मंगलवार या शनिवार", mantra: "ॐ ह्रीं हुं नमः", benefit: "अदम्य साहस, भयमुक्ति, ध्यान और संकट से रक्षा" },
  "12": { deity: "द्वादश आदित्य (सूर्य देव)", planet: "सूर्य देव", day: "रविवार", mantra: "ॐ क्रौं क्षौं रौं नमः", benefit: "तेज, यश, प्रशासनिक नेतृत्व और आत्मसम्मान" },
  "13": { deity: "कामदेव और देवराज इंद्र", planet: "शुक्र देव", day: "शुक्रवार", mantra: "ॐ ह्रीं नमः", benefit: "आकर्षण, मान-सम्मान और व्यवसाय व संवाद में प्रभाव" },
  "14": { deity: "भगवान शिव (देवमणि) और हनुमान जी", planet: "शनि देव और मंगल", day: "शनिवार या सोमवार", mantra: "ॐ नमः", benefit: "आज्ञा चक्र जाग्रति, दूरदर्शी निर्णय और शनि साढ़े साती में सुरक्षा" },
  "15": { deity: "भगवान पशुपतिनाथ", planet: "बुध", day: "सोमवार या बुधवार", mantra: "ॐ पशुपतये नमः", benefit: "हृदय शांति, करुणा और दीर्घकालिक समृद्धि" },
  "16": { deity: "महामृत्युंजय शिव (जय रुद्राक्ष)", planet: "चंद्र देव", day: "सोमवार", mantra: "ॐ ह्रीं हुं नमः", benefit: "भयनाश, विजय और स्वास्थ्य-रक्षा का आध्यात्मिक संबल" },
  "17": { deity: "माँ कात्यायनी और विश्वकर्मा", planet: "शनि देव", day: "शुक्रवार या शनिवार", mantra: "ॐ कात्यायन्यै नमः", benefit: "संपत्ति, बड़े कार्य और दीर्घकालिक स्थिरता" },
  "18": { deity: "माता भूमि देवी", planet: "पृथ्वी तत्व और मंगल", day: "शुक्रवार या मंगलवार", mantra: "ॐ ह्रीं श्रीं वसुन्धरायै नमः", benefit: "भूमि, भवन, रियल एस्टेट और निर्माण कार्य में शुभता" },
  "19": { deity: "भगवान लक्ष्मी-नारायण", planet: "बुध", day: "गुरुवार", mantra: "ॐ वं विष्णवे नमः", benefit: "समृद्धि, व्यवसाय उन्नति और पारिवारिक सौहार्द" },
  "20": { deity: "भगवान ब्रह्मा", planet: "समस्त ब्रह्मांडीय ऊर्जा", day: "सोमवार या गुरुवार", mantra: "ॐ ह्रीं ब्रह्माय नमः", benefit: "गहन ज्ञान, शोध और आध्यात्मिक साधना" },
  "21": { deity: "भगवान कुबेर", planet: "सर्व ग्रह", day: "सोमवार या शुक्रवार", mantra: "ॐ यक्षाय कुबेराय नमः", benefit: "वैभव, कुबेर संपदा और सर्व बाधा शांति की परंपरा" }
};

function formatInr(amount) {
  const num = Math.round(Number(amount || 0));
  return `${num.toLocaleString("en-IN")} रुपये`;
}

function preferEnglishVoice(message = "") {
  const msg = String(message || "").trim();
  if (!msg || /[\u0900-\u097f]/.test(msg)) return false;
  // Detect Hinglish words written in Roman script
  if (/\b(kya|hai|hain|kaise|kitna|kitne|kaun|kon|mera|meri|mere|aaj|kal|batao|bataiye|btao|btaiye|pehen|pehne|dharan|kimat|keemat|daam|dam|chahiye|chahie|chhut|sasta|asli|nakli|fack|farzi|kundli|kundali|shadi|shaadi|naukri|nokri|vyapar|paise|paisa|rupaye|mulank|bhagyank|panchang|muhurat|rashi|shani|rahu|ketu|mangal|kahan|pahuncha|order|panditji|namaste|pranam|haan|ji|nahi|mat|karo|trend|train|acha|achha|badiya|dhanyawad|shukriya|sakta|sakti|kab|hogi|hoga)\b/i.test(msg)) {
    return false;
  }
  const letters = (msg.match(/[a-zA-Z]/g) || []).length;
  return letters >= 8;
}

function findMatchingStoreProduct(allStoreProds = [], { mukhiNum = null, lowerQuery = "" } = {}) {
  const pool = Array.isArray(allStoreProds) ? allStoreProds.filter(Boolean) : [];
  if (pool.length === 0) return null;

  const prefersIndonesian = /indones|java|जावा|इंडोनेश/i.test(lowerQuery);
  const prefersNepali = /nepal|नेपाल/i.test(lowerQuery);

  const pickOrigin = (list) => {
    if (!list.length) return null;
    if (prefersIndonesian) {
      return list.find(p => /indones|java/i.test(`${p.origin || ""} ${p.name || ""}`)) || list[0];
    }
    if (prefersNepali) {
      return list.find(p => /nepal/i.test(`${p.origin || ""} ${p.name || ""}`)) || list[0];
    }
    const inStockList = list.filter(p => p.inStock !== false && Number(p.stock ?? 1) > 0);
    const activePool = inStockList.length ? inStockList : list;
    return activePool.find(p => /nepal/i.test(`${p.origin || ""} ${p.name || ""}`)) || activePool[0];
  };

  if (mukhiNum && /^\d+$/.test(String(mukhiNum))) {
    const exactMatches = pool.filter(p => isExactMukhiProduct(p, Number(mukhiNum)));
    return pickOrigin(exactMatches);
  }
  if (mukhiNum === "gauri_shankar") {
    return pickOrigin(pool.filter(p => /gauri/i.test(`${p.name || ""} ${p.slug || ""}`)));
  }
  if (mukhiNum === "ganesh") {
    return pickOrigin(pool.filter(p => /ganesh/i.test(`${p.name || ""} ${p.slug || ""}`)));
  }
  if (mukhiNum === "garbh_gauri") {
    return pickOrigin(pool.filter(p => /garbh/i.test(`${p.name || ""} ${p.slug || ""}`)));
  }
  if (mukhiNum === "mala") {
    return pickOrigin(pool.filter(p => /mala|108|jaap/i.test(`${p.name || ""} ${p.slug || ""} ${p.category || ""}`)));
  }
  if (/sphatik|spatika|crystal|स्फटिक/i.test(lowerQuery)) {
    return pickOrigin(pool.filter(p => /sphatik|spatika|crystal/i.test(`${p.name || ""} ${p.slug || ""}`)));
  }
  return null;
}

const HINDI_MONTHS = ["जनवरी", "फरवरी", "मार्च", "अप्रैल", "मई", "जून", "जुलाई", "अगस्त", "सितंबर", "अक्टूबर", "नवंबर", "दिसंबर"];

function formatSpokenDate(isoOrFormatted = "") {
  const s = String(isoOrFormatted || "").trim();
  let y, m, d;
  if (/^(\d{4})-(\d{2})-(\d{2})$/.test(s)) {
    [, y, m, d] = s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  } else if (/^(\d{2})-(\d{2})-(\d{4})$/.test(s)) {
    [, d, m, y] = s.match(/^(\d{2})-(\d{2})-(\d{4})$/);
  } else {
    return s;
  }
  const monthName = HINDI_MONTHS[parseInt(m, 10) - 1] || m;
  return `${parseInt(d, 10)} ${monthName} ${y}`;
}

function formatSpokenGraha(raw = "") {
  return String(raw || "")
    .replace(/\bSurya\b/gi, "सूर्य")
    .replace(/\bChandra\b/gi, "चंद्र")
    .replace(/\bMangal\b/gi, "मंगल")
    .replace(/\bBudha\b/gi, "बुध")
    .replace(/\bGuru\b|\bBrihaspati\b/gi, "बृहस्पति")
    .replace(/\bShukra\b/gi, "शुक्र")
    .replace(/\bShani\b/gi, "शनि")
    .replace(/\bRahu\b/gi, "राहु")
    .replace(/\bKetu\b/gi, "केतु")
    .trim();
}

function formatSpokenMukhiLabel(raw = "") {
  return String(raw || "")
    .replace(/\b(\d{1,2})\s*Mukhi\s*Rudraksha\b/gi, "$1 मुखी रुद्राक्ष")
    .replace(/\b(\d{1,2})\s*Mukhi\b/gi, "$1 मुखी")
    .replace(/\bGauri\s*Shankar\b/gi, "गौरी शंकर")
    .trim();
}

function formatSpokenTithi(raw = "") {
  return String(raw || "")
    .replace(/Shukla Paksha/gi, "शुक्ल पक्ष")
    .replace(/Krishna Paksha/gi, "कृष्ण पक्ष")
    .replace(/Pratipada/gi, "प्रतिपदा")
    .replace(/Dwitiya/gi, "द्वितीया")
    .replace(/Tritiya/gi, "तृतीया")
    .replace(/Chaturthi/gi, "चतुर्थी")
    .replace(/Panchami/gi, "पंचमी")
    .replace(/Shashthi/gi, "षष्ठी")
    .replace(/Saptami/gi, "सप्तमी")
    .replace(/Ashtami/gi, "अष्टमी")
    .replace(/Navami/gi, "नवमी")
    .replace(/Dashami/gi, "दशमी")
    .replace(/Ekadashi/gi, "एकादशी")
    .replace(/Dwadashi/gi, "द्वादशी")
    .replace(/Trayodashi/gi, "त्रयोदशी")
    .replace(/Chaturdashi/gi, "चतुर्दशी")
    .replace(/Purnima/gi, "पूर्णिमा")
    .replace(/Amavasya/gi, "अमावस्या")
    .trim();
}

function summarizeKundaliForVoice(calculatedKundaliData) {
  const ak = calculatedKundaliData?.astronomicalKundali;
  if (!ak) return "";
  const vb = calculatedKundaliData.verifiedBirthData || {};
  const lagna = ak.lagna || {};
  const chandra = ak.chandraRashi || {};
  const dasha = ak.vimshottariDasha || {};
  const recs = Array.isArray(ak.rudrakshaRecommendations) ? ak.rudrakshaRecommendations : [];
  const dosha = ak.doshaSummary || {};

  const primaryRec = recs[0]?.mukhi ? `${formatSpokenMukhiLabel(recs[0].mukhi)}${recs[0].beejMantra ? ` (मंत्र: ${recs[0].beejMantra})` : ""}` : "";
  const dashaRec = formatSpokenMukhiLabel(recs[2]?.mukhi || recs[1]?.mukhi || "");
  const doshaFlags = [
    dosha.manglik?.present ? "मांगलिक प्रभाव सक्रिय" : "मांगलिक दोष नहीं",
    dosha.kaalSarp?.present ? "कालसर्प योग संकेत" : "",
    dosha.sadeSati?.inSadeSati ? `शनि साढ़े साती (${dosha.sadeSati.phase || "सक्रिय"})` : ""
  ].filter(Boolean).join(", ");

  return [
    `नाम: ${vb.name || "जातक"}, जन्म: ${vb.dob || ""} ${vb.birthTime || ""} (${vb.birthPlace || ""})`,
    `लग्न: ${lagna.rashiHindi || ""} (${lagna.rashiEnglish || ""})`,
    `चंद्र राशि: ${chandra.rashiHindi || ""}, जन्म नक्षत्र: ${chandra.nakshatra || ""}`,
    `सक्रिय विंशोत्तरी दशा: ${formatSpokenGraha(dasha.currentMahadashaHindi)} महादशा में ${formatSpokenGraha(dasha.currentAntardashaHindi)} अंतर्दशा (${formatSpokenDate(dasha.antardashaEndDate)} तक)`,
    doshaFlags ? `दोष स्थिति: ${doshaFlags}` : "",
    primaryRec ? `कुंडली-प्रमाणित मुख्य रुद्राक्ष: ${primaryRec}${dashaRec && dashaRec !== formatSpokenMukhiLabel(recs[0]?.mukhi) ? ` व सहायक ${dashaRec}` : ""}` : ""
  ].filter(Boolean).join(" | ");
}

function buildCompactCatalogSummary(allStoreProds = [], matchedProducts = []) {
  const seen = new Set();
  const ordered = [];
  for (const p of [...(matchedProducts || []), ...(allStoreProds || [])]) {
    if (!p) continue;
    const key = String(p.id || p._id || p.slug || p.name || "");
    if (!key || seen.has(key)) continue;
    seen.add(key);
    ordered.push(p);
    if (ordered.length >= 16) break;
  }
  return ordered
    .map(p => `${p.name}: ₹${Number(p.price || 0)} (${p.inStock === false || Number(p.stock) === 0 ? "Out of Stock" : "In Stock"})`)
    .join(" | ");
}

export function buildLiveVoiceSystemPrompt({
  basePrompt = "",
  birthDetails = null,
  memoryContextText = "",
  userName = "",
  calculatedKundaliData = null,
  allStoreProds = [],
  matchedProducts = [],
  activeCoupons = [],
  hasPriorCallTurns = false
} = {}) {
  const parts = [LIVE_VOICE_SYSTEM_PROMPT];
  if (userName && userName !== "Devotee") {
    parts.push(`उपयोगकर्ता का नाम: ${userName}`);
  }
  if (hasPriorCallTurns) {
    parts.push("कॉल स्थिति: यह चल रही कॉल का अगला संवाद है — बार-बार 'नमस्ते हर हर महादेव' दोहराए बिना सीधे मुद्दे का शांत उत्तर दें।");
  }
  if (birthDetails && birthDetails.dob) {
    parts.push(
      `सत्यापित जन्म विवरण: नाम ${birthDetails.name || "जातक"}, जन्म तिथि ${birthDetails.dob}, समय ${birthDetails.birthTime || "12:00"}, स्थान ${birthDetails.birthPlace || "भारत"}।`
    );
  } else {
    parts.push("कुंडली स्थिति: अभी उपयोगकर्ता का जन्म विवरण उपलब्ध नहीं है — निजी कुंडली या राशि भविष्यवाणी मन से कभी न गढ़ें; पूछने पर जन्म तिथि, समय व शहर मांगें।");
  }

  const kundaliSummary = summarizeKundaliForVoice(calculatedKundaliData);
  if (kundaliSummary) {
    parts.push(`सत्यापित खगोलीय कुंडली सारांश (केवल इन्हीं वास्तविक तथ्यों का उपयोग करें):\n${kundaliSummary}`);
  }

  try {
    const panchang = getDailyVedicPanchang();
    if (panchang?.panchanga) {
      const tithiStr = formatSpokenTithi(panchang.panchanga.tithi || panchang.panchanga.tithiName || "");
      parts.push(
        `आज का वास्तविक पंचांग (${formatSpokenDate(panchang.dateFormatted)}): तिथि ${tithiStr}, नक्षत्र ${panchang.nakshatra?.hindi || panchang.nakshatra?.name}, चंद्र राशि ${panchang.moonRashi}, अभिजीत मुहूर्त ${panchang.abhijitMuhurat}, राहुकाल ${panchang.rahuKaal}।`
      );
    }
  } catch {}

  const catalogLine = buildCompactCatalogSummary(allStoreProds, matchedProducts);
  if (catalogLine) {
    parts.push(`लाइव स्टोर मूल्य सूची (केवल यही वास्तविक दाम बोलें, कभी नकली दाम न बनाएं):\n${catalogLine}`);
  }

  if (Array.isArray(activeCoupons) && activeCoupons.length > 0) {
    const couponLine = activeCoupons
      .slice(0, 4)
      .map(c => `${c.code}: ${c.type === "fixed" ? `₹${c.discount} OFF` : `${c.discount}% OFF`}${c.minAmount > 0 ? ` (Min ₹${c.minAmount})` : ""}`)
      .join(" | ");
    parts.push(`सक्रिय कूपन कोड: ${couponLine}`);
  } else {
    parts.push("सक्रिय कूपन स्थिति: अभी कोई अलग डिस्काउंट कूपन कोड सक्रिय नहीं है (नकली कोड कभी न बोलें); हर ऑर्डर पर निःशुल्क प्राण-प्रतिष्ठा व लैब सर्टिफिकेट शामिल है।");
  }

  if (memoryContextText && memoryContextText.trim()) {
    parts.push(`उपयोगकर्ता की सुरक्षित स्मृति व रुचियाँ:\n${memoryContextText.trim().slice(0, 600)}`);
  }

  if (!catalogLine && basePrompt && basePrompt.trim()) {
    parts.push(`संदर्भ सारांश (प्रारूप हमेशा 1-3 छोटे बोलचाल के वाक्य रखें):\n${basePrompt.slice(0, 1200)}`);
  }

  parts.push("प्रतिलिपि को दोहराने के बजाय सवाल का सीधा जवाब दें।");
  return parts.join("\n\n");
}

export function sanitizeSpokenReplyText(rawText = "") {
  let text = String(rawText || "");
  text = text.split(/\[AURA_KEYWORDS\]/i)[0];
  text = text
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, " ")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/https?:\/\/\S+/gi, " ")
    .replace(/[#*_`~>|]/g, " ")
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\uFE00-\uFE0F]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
  return text;
}

export function formatVoiceOrderStatusResponse(order) {
  if (!order) {
    return "आपका ऑर्डर जानने के लिए कृपया अपने खाते में लॉग-इन करें या अपना ऑर्डर नंबर बताएं। आप वेबसाइट के ट्रैक ऑर्डर पेज पर भी ताज़ा स्थिति देख सकते हैं।";
  }
  const orderIdStr = order.orderNumber || order.id || String(order._id || "");
  const status = order.status || "Processing";
  const amount = Number(order.finalAmount || order.total || 0);
  const trackingPart = order.trackingNumber
    ? ` आपका ट्रैकिंग नंबर ${order.trackingNumber}${order.courierName ? ` (${order.courierName})` : ""} है।`
    : "";
  const amountPart = amount > 0 ? ` जिसकी राशि ${amount} रुपये है।` : "।";
  return `आपका ऑर्डर नंबर ${orderIdStr} मिल गया है, जिसकी वर्तमान स्थिति ${status} है${amountPart}${trackingPart} क्या आपको इस ऑर्डर के बारे में कुछ और जानकारी चाहिए?`;
}

function isPersonalAstrologyPredictionQuery(lower = "", astroIntent = null) {
  const t = astroIntent?.type || "";
  if (["career", "marriage", "finance", "health", "education", "progeny", "property", "travel", "dosha", "dasha_timing", "kundali_milan", "graha_specific"].includes(t)) {
    return true;
  }
  return /(meri\s*(kundli|kundali|rashi|shadi|shaadi|naukri|job|future|dasha)|mera\s*(bhavishya|career|vivah|shadi)|mer[aei]\s*liye\s*(kaun|kon)\s*sa\s*rudraksh|kab\s*hogi\s*(shadi|shaadi|job|naukri)|कुंडली\s*(बताओ|देखो|बनाओ)|मेरी\s*(राशि|शादी|नौकरी|कुंडली|दशा)|मेरे\s*लिए\s*कौन\s*सा\s*रुद्राक्ष|भविष्य)/i.test(lower);
}

/**
 * Decides whether the live voice turn can be answered immediately (< 25ms) with 100% factual truth
 * using verified DB prices, coupons, arithmetic, astronomical Panchang/Kundali/Numerology, or Shastra facts.
 */
const rudrakshaDefinitionQuestion = /^(?:रुद्राक्ष क्या (?:है|होता है)|rudraksha kya (?:hai|hota hai)|what is (?:a )?rudraksha)(?:[?।.!\s]|$)/i;

export function shouldUseInstantVoiceReply({
  message = "",
  intent = "",
  targetMukhi = null,
  mukhiRange = null,
  precomputedCalc = null,
  astroIntent = null,
  calculatedKundaliData = null
} = {}) {
  const lower = String(message || "").toLowerCase().trim();
  if (!lower && calculatedKundaliData) return true;
  if (!lower) return true;

  if (rudrakshaDefinitionQuestion.test(lower)) return true;
  if (precomputedCalc?.handled) return true;
  if (mukhiRange) return true;
  if (intent === "COUPON" || intent === "OFFER" || /(coupon|discount|offer|code|promo|voucher|chhoot|chhut|कूपन|छूट|ऑफर)/i.test(lower)) return true;
  if (/(fake|fack|farzi|nakli|asli|original|x[\s-]*ray|xray|certif|lab|authenti|nakal|नकली|असली|फर्जी|एक्स[\s-]*रे|सर्टिफिकेट|प्रमाणित|ट्रेन|ट्रेंड)/i.test(lower)) return true;
  if (/(kaun ho|who are you|aap kaun|kya kar sakte|kya madad|कौन हो|क्या कर सकते)/i.test(lower)) return true;
  if (astroIntent?.type === "greeting") return true;
  if (astroIntent?.type === "panchang" || /(panchang|muhurat|tithi|rahu\s*kaal|abhijit|aaj ka din|पंचांग|मुहूर्त|तिथि|राहुकाल)/i.test(lower)) return true;
  if (astroIntent?.type === "numerology" || /(numerology|mulank|moolank|bhagyank|lucky\s*number|मूलांक|भाग्यांक|अंक\s*ज्योतिष)/i.test(lower)) return true;
  if (/(botanical|scientific|elaeocarpus|tree|seed|ped|vigyan|वैज्ञानिक|पेड़|बीज)/i.test(lower)) return true;
  if (/(nepal\s*vs|nepali\s*aur\s*indones|indones|नेपाली.*इंडोनेश|फर्क|difference)/i.test(lower)) return true;
  if (/(dharan|vidhi|kaise pehn|rule|niyam|bath|naha|sleep|non[\s-]*veg|meat|alcohol|thread|silver|सोमवार|धारण|पहनने|नियम)/i.test(lower)) return true;
  if (/(deliver|shipping|courier|return|refund|exchange|cod|cash on delivery|dispatch|helpline|support|contact|डिलीवरी|रिटर्न|शिपिंग|हेल्पलाइन|कब आएगा)/i.test(lower)) return true;
  if (/(price|cost|rate|kitne|kitna|kimat|keemat|dam|daam|stock|available|in stock|कीमत|दाम|कितने का|रेट|उपलब्ध)/i.test(lower)) return true;
  if (/(sphatik|spatika|crystal|स्फटिक)/i.test(lower)) return true;
  if (targetMukhi || extractMukhiNumber(lower)) return true;
  if (calculatedKundaliData) return true;
  if (isPersonalAstrologyPredictionQuery(lower, astroIntent)) return true;

  return false;
}

/**
 * Generates an accurate, zero-hallucination, natural 1-3 sentence spoken answer for live phone calls.
 */
export function generateGroundedLiveVoiceReply({
  message = "",
  intent = "",
  targetMukhi = null,
  mukhiRange = null,
  allStoreProds = [],
  matchedProducts = [],
  activeCoupons = [],
  calculatedKundaliData = null,
  precomputedCalc = null,
  astroIntent = null,
  birthDetails = null,
  userName = "",
  history = []
} = {}) {
  const cleanMsg = String(message || "").trim();
  const lower = cleanMsg.toLowerCase();
  const hasPriorTurns = Array.isArray(history) && history.some(h => h && h.sender === "ai" && String(h.text || "").trim().length > 0);
  const en = preferEnglishVoice(cleanMsg);
  const namePrefix = userName && userName !== "Devotee" ? `${userName} जी, ` : "";
  const effectiveAstro = astroIntent || determineAstrologicalIntent(cleanMsg);
  const coupons = Array.isArray(activeCoupons) ? activeCoupons.filter(c => c && c.code) : [];
  const pool = (Array.isArray(allStoreProds) && allStoreProds.length > 0) ? allStoreProds : (matchedProducts || []);

  // 1. Precomputed Math / Catalog Quantity / Percentage Calculations
  if (precomputedCalc?.handled) {
    const cleanCalc = sanitizeSpokenReplyText(precomputedCalc.resultText)
      .replace(/ऑरा रुद्राक्ष मूल्य एवं गणना \(Live Store Calculation\):/g, "")
      .replace(/सटीक प्रतिशत गणना \(Percentage Calculation\):/g, "")
      .replace(/गणना परिणाम \(Calculation Result\):/g, "")
      .replace(/नीचे दिए गए कार्ड पर 'खरीदें \(Buy\)' दबाकर सीधे ऑर्डर कर सकते हैं!/g, "")
      .replace(/₹\s*(\d[\d,]*)/g, "$1 रुपये")
      .trim();
    if (cleanCalc) {
      return sanitizeSpokenReplyText(`${cleanCalc} क्या आपको इस हिसाब में कोई और बदलाव चाहिए?`);
    }
  }

  // 2. Active Coupons / Discounts (Strict Zero-Fake Coupon Policy)
  if (intent === "COUPON" || intent === "OFFER" || /(coupon|discount|offer|code|promo|voucher|chhoot|chhut|कूपन|छूट|ऑफर)/i.test(lower)) {
    if (coupons.length > 0) {
      const top = coupons.slice(0, 2).map(c => {
        const val = c.type === "fixed" ? `${Math.round(c.discount)} रुपये की छूट` : `${c.discount} प्रतिशत की छूट`;
        const min = Number(c.minAmount || 0) > 0 ? `, कम से कम ${Math.round(c.minAmount)} रुपये के ऑर्डर पर` : "";
        return `${c.code} जिस पर ${val} मिलती है${min}`;
      }).join(" और ");
      return sanitizeSpokenReplyText(
        en
          ? `Right now our verified active coupon is ${coupons[0].code} for ${coupons[0].type === "fixed" ? `Rs ${coupons[0].discount} off` : `${coupons[0].discount}% off`}. You also get free Haridwar energization and a QR lab certificate with every bead.`
          : `अभी हमारे स्टोर में सक्रिय कूपन कोड ${top}। इसके अलावा हर असली नेपाली रुद्राक्ष के साथ हरिद्वार प्राण-प्रतिष्ठा और लैब सर्टिफिकेट बिल्कुल मुफ्त मिलता है।`
      );
    }
    return sanitizeSpokenReplyText(
      en
        ? "There is no separate promo coupon active right now, so I will never give you a fake code. Every authentic Nepali bead already includes free Haridwar Pran-Pratishtha, a QR lab certificate, and free prepaid shipping."
        : "अभी स्टोर में कोई अलग कूपन कोड सक्रिय नहीं है, और मैं कोई नकली कोड नहीं बताऊँगा। हालांकि हर असली नेपाली रुद्राक्ष पर हरिद्वार में वैदिक प्राण-प्रतिष्ठा, एक्स-रे लैब सर्टिफिकेट और प्रीपेड ऑर्डर पर मुफ्त डिलीवरी शामिल है।"
    );
  }

  // 3. Authenticity / Anti-Fake / X-Ray / Lab Test Guarantee
  if (/(fake|fack|farzi|nakli|asli|original|x[\s-]*ray|xray|certif|lab|authenti|नकली|असली|फर्जी|एक्स[\s-]*रे|सर्टिफिकेट|प्रमाणित)/i.test(lower) && !/कब|शादी|नौकरी/.test(lower)) {
    return sanitizeSpokenReplyText(
      en
        ? "At Aura Rudraksha, every bead goes through individual X-Ray internal seed inspection and comes with a QR-verified lab certificate plus Haridwar consecration. Also, I never guess fake horoscope predictions without your real birth details."
        : "ऑरा रुद्राक्ष का हर मनका व्यक्तिगत एक्स-रे जांच, सरकारी मान्यता प्राप्त क्यूआर लैब सर्टिफिकेट और हरिद्वार प्राण-प्रतिष्ठा के साथ आता है ताकि नकली की कोई गुंजाइश न रहे। साथ ही, बिना आपकी असली जन्म तिथि, समय और शहर देखे मैं कभी अंदाज़े से या नकली कुंडली सलाह नहीं देता।"
    );
  }

  // 4. Honest AI Identity & Capabilities
  if (/(kaun ho|who are you|aap kaun|kya kar sakte|kya madad|कौन हो|क्या कर सकते)/i.test(lower)) {
    return sanitizeSpokenReplyText(
      en
        ? "I am Aura Rudraksha's AI Panditji, your real-time Vedic and store assistant. You can ask me exact live prices, 1 to 21 Mukhi Rudraksha rules, today's Panchang, or your accurate birth-chart Kundali analysis."
        : "मैं ऑरा रुद्राक्ष का एआई पंडितजी हूँ। आप मुझसे किसी भी रुद्राक्ष की असली स्टोर कीमत, 1 से 21 मुखी जानकारी, आज का पंचांग, ऑर्डर स्थिति या अपनी जन्म कुंडली का सटीक विश्लेषण सीधे पूछ सकते हैं।"
    );
  }

  // 5. Greetings
  if (effectiveAstro.type === "greeting") {
    if (hasPriorTurns) {
      return sanitizeSpokenReplyText(
        en ? "Yes, I am listening clearly. What would you like to know next?" : "जी बताइए, मैं आपकी बात ध्यान से सुन रहा हूँ। आप किस बारे में जानना चाहते हैं?"
      );
    }
    return sanitizeSpokenReplyText(
      en
        ? `Har Har Mahadev${userName && userName !== "Devotee" ? `, ${userName}` : ""}! I am Aura Rudraksha's AI Panditji. Ask me about any Rudraksha price, authentic Kundali guidance, or today's Panchang.`
        : `हर हर महादेव! ${namePrefix}मैं ऑरा रुद्राक्ष का एआई पंडितजी हूँ। बताइए, आज आप किस रुद्राक्ष की कीमत, धारण विधि, पंचांग या कुंडली के बारे में जानना चाहते हैं?`
    );
  }

  // 6. Botanical vs Hindu Tradition / Medical / Wealth Guarantee Questions
  if (rudrakshaDefinitionQuestion.test(lower) || /(botanical|scientific|elaeocarpus|tree|seed|vigyan|वैज्ञानिक|पेड़|बीज|क्या होता है)/i.test(lower)) {
    return sanitizeSpokenReplyText(
      en
        ? "Botanically, Rudraksha is the natural seed of the Elaeocarpus ganitrus tree. In Hindu tradition and the Shiva Purana, it is revered as sacred beads born from Lord Shiva's tears."
        : "वनस्पति विज्ञान के अनुसार रुद्राक्ष एलेओकार्पस गैनित्रस वृक्ष का प्राकृतिक बीज है। वहीं हिंदू परंपरा और शिव पुराण की आस्था में इसे भगवान शिव के करुणा-अश्रुओं से उत्पन्न पवित्र मनका माना जाता है।"
    );
  }

  if (/(pakka|guarantee|guaranteed|100%|amir|crorepati|lottery|bimari|cancer|diabetes|sugar|bp|cure|इलाज|गारंटी|अमीर|करोड़पति)/i.test(lower) && !calculatedKundaliData) {
    return sanitizeSpokenReplyText(
      en
        ? "In Vedic tradition, Rudraksha is worn for mental peace, focus, and spiritual confidence, never as a medical cure or guaranteed wealth shortcut. For health issues always consult a doctor, and let hard work guide your prosperity."
        : "वैदिक आस्था में रुद्राक्ष मन की शांति, आत्मबल और आध्यात्मिक एकाग्रता के लिए धारण किया जाता है, यह किसी बीमारी का डॉक्टरी इलाज या पक्का धन दिलाने की जादुई गारंटी नहीं है। स्वास्थ्य के लिए डॉक्टर की सलाह और उन्नति के लिए सच्चा परिश्रम ज़रूरी है।"
    );
  }

  // 7. Nepali vs Indonesian Comparison
  if (/(nepal.*indones|indones.*nepal|java.*nepal|नेपाली.*इंडोनेश|इंडोनेश.*नेपाली|farak|difference)/i.test(lower)) {
    return sanitizeSpokenReplyText(
      "नेपाली रुद्राक्ष हिमालयी क्षेत्र के होने से बड़े, भारी और गहरी प्राकृतिक धारियों वाले होते हैं, इसलिए ज्योतिष में इन्हें शीघ्र प्रभावी माना जाता है। इंडोनेशियाई या जावा रुद्राक्ष आकार में छोटे और हल्के होने से रोज़ाना पहनने या 108 दानों की माला के लिए आरामदायक और किफायती होते हैं।"
    );
  }

  // 8. Daily Astronomical Panchang / Rahu Kaal / Abhijit Muhurat
  if (effectiveAstro.type === "panchang" || /(panchang|muhurat|tithi|rahu\s*kaal|abhijit|aaj ka din|पंचांग|मुहूर्त|तिथि|राहुकाल)/i.test(lower)) {
    const p = getDailyVedicPanchang();
    const spokenDate = formatSpokenDate(p.dateFormatted);
    const tithiLabel = formatSpokenTithi(p.panchanga?.tithi || p.panchanga?.tithiName || "");
    const nakName = p.nakshatra?.hindi || p.nakshatra?.name || "";
    const moonRashiClean = String(p.moonRashi || "").replace(/\s*\([^)]*\)/g, "").trim();
    const abhijitClean = String(p.abhijitMuhurat || "").replace(/\s*\([^)]*\)/g, "").trim();
    return sanitizeSpokenReplyText(
      `आज ${spokenDate} को ${tithiLabel} तिथि, ${nakName} नक्षत्र और ${moonRashiClean} में चंद्रमा हैं। आज का शुभ अभिजीत मुहूर्त ${abhijitClean} तथा राहुकाल ${p.rahuKaal} रहेगा।`
    );
  }

  // 9. Vedic Numerology (Mulank & Bhagyank)
  if (effectiveAstro.type === "numerology" || /(numerology|mulank|moolank|bhagyank|lucky\s*number|मूलांक|भाग्यांक|अंक\s*ज्योतिष)/i.test(lower)) {
    const explicitMulank = lower.match(/(?:mulank|moolank|मूलांक)\s*(\d)/i);
    if (explicitMulank) {
      const mDigit = Math.min(9, Math.max(1, parseInt(explicitMulank[1], 10)));
      const numRes = calculateVedicNumerology({ dob: `1995-08-${String(mDigit).padStart(2, "0")}`, name: userName });
      return sanitizeSpokenReplyText(
        `मूलांक ${mDigit} का संबंध ${numRes.mulankProfile?.planet || "सूर्य/ग्रह"} से है, जिसके लिए ${numRes.primaryRudraksha} और ${numRes.beejMantra} मंत्र शुभ माना जाता है। यदि आप अपनी पूरी जन्म तिथि बताएं तो मैं भाग्यांक भी सटीक जोड़कर बता दूँगा।`
      );
    }
    if (birthDetails?.dob) {
      const numRes = calculateVedicNumerology({ dob: birthDetails.dob, name: birthDetails.name || userName });
      return sanitizeSpokenReplyText(
        `आपकी जन्म तिथि ${numRes.dob} के अनुसार आपका मूलांक ${numRes.mulank} और भाग्यांक ${numRes.bhagyank} है। आपके लिए ${numRes.primaryRudraksha} के साथ ${numRes.supportRudraksha} तथा मंत्र ${numRes.beejMantra} विशेष अनुकूल है।`
      );
    }
    return sanitizeSpokenReplyText(
      "सटीक मूलांक और भाग्यांक निकालने के लिए कृपया अपनी जन्म तिथि बताएं, ताकि मैं बिना अंदाज़े के आपका सही अंक और उपयुक्त रुद्राक्ष बता सकूँ।"
    );
  }

  // 10. Specific 1-21 Mukhi Range ("1-14 mukhi")
  const range = mukhiRange || extractMukhiRange(lower);
  if (range) {
    const p5 = findMatchingStoreProduct(pool, { mukhiNum: "5" });
    const p7 = findMatchingStoreProduct(pool, { mukhiNum: "7" });
    const p1 = findMatchingStoreProduct(pool, { mukhiNum: "1" });
    const priceSamples = [
      p1 ? `1 मुखी ${formatInr(p1.price)}` : "",
      p5 ? `5 मुखी ${formatInr(p5.price)}` : "",
      p7 ? `7 मुखी ${formatInr(p7.price)}` : ""
    ].filter(Boolean).join(", ");
    return sanitizeSpokenReplyText(
      `हमारे स्टोर में ${range.start} से ${range.end} मुखी तक सभी शुद्ध नेपाली और लैब-सर्टिफाइड रुद्राक्ष उपलब्ध हैं। ${priceSamples ? `उदाहरण के लिए ${priceSamples} से शुरू होते हैं।` : ""} आप जिस विशेष मुखी के लाभ या ताज़ा दाम जानना चाहें, उसका नंबर बोलिए।`
    );
  }

  // 11. Wearing Rules / Dharan Vidhi / Care
  if (/(dharan|vidhi|kaise pehn|rule|niyam|bath|naha|sleep|non[\s-]*veg|meat|alcohol|सोमवार|धारण|पहनने|नियम)/i.test(lower) && !calculatedKundaliData) {
    const mKey = targetMukhi || extractMukhiNumber(lower);
    const kInfo = mKey && MUKHI_SPOKEN_KNOWLEDGE[String(mKey)];
    const dayStr = kInfo ? kInfo.day : "सोमवार";
    const mantraStr = kInfo ? kInfo.mantra : "ॐ नमः शिवाय";
    return sanitizeSpokenReplyText(
      `रुद्राक्ष को ${dayStr} की सुबह स्नान के बाद गंगाजल और साफ जल से शुद्ध करके, ${mantraStr} का कम से कम 11 या 108 बार जाप कर लाल, पीले रेशमी धागे या चांदी में पहनें। स्नान के समय केमिकल साबुन से बचाएं और मांसाहार व मदिरा से दूर रखना परंपरागत नियम है।`
    );
  }

  // 12. Specific Bead / Mukhi Lookup + Live DB Price
  const detectedMukhi = targetMukhi || extractMukhiNumber(lower);
  const asksPrice = /(price|cost|rate|kitne|kitna|kimat|keemat|dam|daam|stock|available|कीमत|दाम|कितने का|रेट|उपलब्ध)/i.test(lower);

  if (/sphatik|spatika|crystal|स्फटिक/i.test(lower)) {
    const prod = findMatchingStoreProduct(pool, { lowerQuery: lower });
    const priceClause = prod
      ? ` हमारे स्टोर में ${prod.name} की कीमत ${formatInr(prod.price)} है और यह अभी ${prod.inStock === false || Number(prod.stock) === 0 ? "स्टॉक में नहीं है" : "उपलब्ध है"}।`
      : " आप स्टोर के शॉप सेक्शन में स्फटिक माला का ताज़ा स्टॉक देख सकते हैं।";
    return sanitizeSpokenReplyText(
      `शुद्ध स्फटिक माला शुक्र और चंद्र से जुड़ी शीतलता, ध्यान और मंत्र जाप के लिए पहनी जाती है।${priceClause} क्या आप इसे धारण करने का सही दिन जानना चाहते हैं?`
    );
  }

  if (detectedMukhi === "gauri_shankar") {
    const prod = findMatchingStoreProduct(pool, { mukhiNum: "gauri_shankar", lowerQuery: lower });
    const priceClause = prod
      ? `हमारे स्टोर में ${prod.name} की वास्तविक कीमत ${formatInr(prod.price)} है। `
      : "यह हमारे विशेष नेपाली कलेक्शन में उपलब्ध रहता है। ";
    return sanitizeSpokenReplyText(
      `गौरी शंकर रुद्राक्ष शिव और माता पार्वती के एकाकार स्वरूप का प्रतीक है, जिसे दांपत्य सामंजस्य और शीघ्र विवाह की आस्था के लिए पहना जाता है। ${priceClause}इसका बीज मंत्र ॐ गौरी शंकराय नमः है और इसे सोमवार या शुक्रवार को पहनते हैं।`
    );
  }

  if (detectedMukhi === "ganesh") {
    const prod = findMatchingStoreProduct(pool, { mukhiNum: "ganesh", lowerQuery: lower });
    const priceClause = prod ? ` इसकी लाइव स्टोर कीमत ${formatInr(prod.price)} है।` : "";
    return sanitizeSpokenReplyText(
      `गणेश रुद्राक्ष भगवान गणेश की सूंड जैसी प्राकृतिक आकृति वाला मनका है, जिसे बुद्धि, एकाग्रता और कार्यों की बाधाएं कम करने के लिए धारण किया जाता है।${priceClause} इसे बुधवार को ॐ गं गणपतये नमः मंत्र के साथ पहनें।`
    );
  }

  if (detectedMukhi === "mala") {
    const prod = findMatchingStoreProduct(pool, { mukhiNum: "mala", lowerQuery: lower });
    const priceClause = prod ? ` हमारे स्टोर में ${prod.name} की कीमत ${formatInr(prod.price)} है।` : "";
    return sanitizeSpokenReplyText(
      `108 दानों की रुद्राक्ष जप माला में एक सुमेरु मनका होता है जिसे जप करते समय कभी लांघा नहीं जाता।${priceClause} यह मंत्र साधना और मानसिक एकाग्रता दोनों के लिए उत्तम मानी जाती है।`
    );
  }

  if (detectedMukhi && MUKHI_SPOKEN_KNOWLEDGE[String(detectedMukhi)]) {
    const mNum = String(detectedMukhi);
    const info = MUKHI_SPOKEN_KNOWLEDGE[mNum];
    const prod = findMatchingStoreProduct(pool, { mukhiNum: mNum, lowerQuery: lower });
    const priceSentence = prod
      ? (prod.inStock === false || Number(prod.stock) === 0
          ? ` अभी स्टोर में ${prod.name} का स्टॉक अस्थायी रूप से खत्म है, हालांकि आप हेल्पलाइन से अगले लॉट की जानकारी ले सकते हैं।`
          : ` हमारे स्टोर में ${prod.origin || "नेपाली"} ${mNum} मुखी रुद्राक्ष की असली कीमत ${formatInr(prod.price)} है और यह स्टॉक में उपलब्ध है।`)
      : ` अभी ${mNum} मुखी मनका सीधे कैटलॉग में सूचीबद्ध नहीं है, आप हमारे हेल्पलाइन नंबर 9672996531 पर कस्टम ऑर्डर की उपलब्धता पूछ सकते हैं।`;

    if (asksPrice) {
      return sanitizeSpokenReplyText(
        `${priceSentence.trim()} यह मनका ${info.deity} तथा ${info.planet} की ऊर्जा से जुड़ा माना जाता है। क्या मैं इसका बीज मंत्र या धारण विधि बताऊँ?`
      );
    }

    return sanitizeSpokenReplyText(
      `${mNum} मुखी रुद्राक्ष ${info.deity} तथा ${info.planet} से जुड़ा पवित्र मनका है, जिसे ${info.benefit} के लिए धारण किया जाता है।${priceSentence} इसे ${info.day} को ${info.mantra} मंत्र के साथ पहनना शुभ माना जाता है।`
    );
  }

  // 13. Delivery / Shipping / Returns / Contact Support
  if (/(deliver|shipping|courier|return|refund|exchange|cod|cash on delivery|dispatch|helpline|support|contact|डिलीवरी|रिटर्न|शिपिंग|हेल्पलाइन|कब आएगा)/i.test(lower)) {
    return sanitizeSpokenReplyText(
      "भारत भर में एक्सप्रेस एयर कूरियर से 2 से 4 कार्यदिवसों में सुरक्षित डिलीवरी होती है और पार्सल में किसी समस्या पर 7 दिनों की आसान रिप्लेसमेंट पॉलिसी मिलती है। सहायता के लिए आप सोम से शनि सुबह 10 से शाम 7 बजे तक 9672996531 पर संपर्क कर सकते हैं।"
    );
  }

  // 14. General Catalog Price Inquiry (without specific mukhi)
  if (asksPrice) {
    const sample = pool.filter(p => p && p.inStock !== false && Number(p.stock ?? 1) > 0).slice(0, 3);
    if (sample.length > 0) {
      const itemsText = sample.map(p => `${p.name} ${formatInr(p.price)}`).join(", ");
      return sanitizeSpokenReplyText(
        `हमारे लाइव स्टोर में प्रमुख असली नेपाली रुद्राक्ष जैसे ${itemsText} में उपलब्ध हैं। आप बताएं किस खास मुखी की कीमत या लाभ जानना चाहते हैं?`
      );
    }
    return sanitizeSpokenReplyText("आप किस मुखी रुद्राक्ष की कीमत जानना चाहते हैं? 1 से 21 मुखी तक जिसका नाम बताएंगे, मैं अभी उसका असली रेट बता दूँगा।");
  }

  // 15. Calculated Kundali Grounded Voice Answer (Exact Lagna, Chandra Rashi, Dasha & Certified Rudraksha)
  if (calculatedKundaliData?.astronomicalKundali) {
    const ak = calculatedKundaliData.astronomicalKundali;
    const vb = calculatedKundaliData.verifiedBirthData || {};
    const lagna = ak.lagna || {};
    const chandra = ak.chandraRashi || {};
    const dasha = ak.vimshottariDasha || {};
    const recs = ak.rudrakshaRecommendations || [];
    const dosha = ak.doshaSummary || {};
    const primary = recs[0] || {};
    const matchedProd = primary.mukhiNumber
      ? findMatchingStoreProduct(pool, { mukhiNum: String(primary.mukhiNumber) })
      : null;
    const prodPriceNote = matchedProd ? ` स्टोर में इसकी कीमत ${formatInr(matchedProd.price)} है।` : "";
    const t = effectiveAstro.type;

    const dashaPlanet = formatSpokenGraha(dasha.currentMahadashaHindi);
    const antarPlanet = formatSpokenGraha(dasha.currentAntardashaHindi);
    const antarEnd = formatSpokenDate(dasha.antardashaEndDate);
    const primaryLabel = formatSpokenMukhiLabel(primary.mukhi || "5 मुखी रुद्राक्ष");

    if (t === "marriage") {
      const manglikNote = dosha.manglik?.present
        ? "आपकी कुंडली में मांगलिक प्रभाव दिखता है, इसलिए कुंडली मिलान और धैर्य जरूरी है।"
        : "आपकी कुंडली में प्रबल मांगलिक दोष नहीं है।";
      return sanitizeSpokenReplyText(
        `${vb.name || "जातक"} जी, आपकी ${lagna.rashiHindi || ""} लग्न और ${chandra.rashiHindi || ""} चंद्र राशि के अनुसार अभी ${dashaPlanet} महादशा में ${antarPlanet} अंतर्दशा ${antarEnd} तक चल रही है। ${manglikNote} वैवाहिक सामंजस्य के लिए गौरी शंकर या ${primaryLabel} और नियमित शिव-पार्वती पूजन शुभ रहेगा।`
      );
    }

    if (t === "career" || t === "finance") {
      return sanitizeSpokenReplyText(
        `${vb.name || "जातक"} जी, आपकी ${lagna.rashiHindi || ""} लग्न और ${chandra.rashiHindi || ""} राशि की कुंडली में अभी ${dashaPlanet} की महादशा और ${antarPlanet} की अंतर्दशा ${antarEnd} तक सक्रिय है। कार्यक्षेत्र और आर्थिक स्थिरता के लिए आपकी कुंडली के अनुसार ${primaryLabel} सबसे उपयुक्त रहेगा।${prodPriceNote} क्या मैं इसके बाद आने वाली अंतर्दशा का समय भी बताऊँ?`
      );
    }

    if (t === "dasha_timing") {
      return sanitizeSpokenReplyText(
        `आपकी कुंडली में अभी ${dashaPlanet} की महादशा के भीतर ${antarPlanet} की अंतर्दशा ${antarEnd} तक चल रही है। इस दशा को संतुलित रखने के लिए ${primaryLabel} और ${primary.beejMantra || "ॐ नमः शिवाय"} का जाप लाभकारी माना जाता है।`
      );
    }

    if (t === "dosha") {
      const manglik = dosha.manglik?.present ? "मांगलिक प्रभाव मौजूद है" : "मांगलिक दोष नहीं है";
      const sade = dosha.sadeSati?.inSadeSati ? `शनि की साढ़े साती (${dosha.sadeSati.phase || "सक्रिय"}) चल रही है` : "शनि साढ़े साती सक्रिय नहीं है";
      return sanitizeSpokenReplyText(
        `आपकी असली कुंडली गणना के अनुसार ${manglik} और अभी ${sade}। ग्रह शांति के लिए आपकी पत्रिका के अनुसार ${primaryLabel} धारण करना और ${primary.beejMantra || "ॐ नमः शिवाय"} जाप उत्तम रहेगा।`
      );
    }

    return sanitizeSpokenReplyText(
      `${vb.name || "जातक"} जी, आपकी सटीक गणना से आपका ${lagna.rashiHindi || ""} लग्न, ${chandra.rashiHindi || ""} चंद्र राशि और ${chandra.nakshatra || ""} नक्षत्र बनता है, तथा अभी ${dashaPlanet} महादशा में ${antarPlanet} अंतर्दशा ${antarEnd} तक है। आपकी कुंडली के अनुसार मुख्य कवच ${primaryLabel} रहेगा।${prodPriceNote} अब आप करियर, विवाह, धन या दशा में से किस विषय पर सुनना चाहेंगे?`
    );
  }

  // 16. Missing Birth Details for Personal Kundali/Prediction (STRICT ZERO-FAKE RULE)
  if (isPersonalAstrologyPredictionQuery(lower, effectiveAstro)) {
    return sanitizeSpokenReplyText(
      en
        ? "I will never give a fake or guessed horoscope prediction without checking your real chart. Please tell me your birth date, birth time, and birth city so I can calculate your true Kundali right now."
        : "बिना आपकी असली कुंडली देखे कोई अंदाज़ा या नकली भविष्यफल बताना सही नहीं होगा। कृपया अपनी जन्म तिथि, जन्म समय और जन्म शहर बताएं, ताकि मैं अभी आपकी सटीक कुंडली देखकर सही रुद्राक्ष और मार्गदर्शन बता सकूँ।"
    );
  }

  // 17. Emotional / Mental Stress Empathy (grounded & calming)
  if (/(mann|man|pareshan|bechain|tension|stress|anxiety|chinta|ghabrahat|neend|udaas|dukh|परेशान|तनाव|चिंता|घबराहट|मन शांत|अशांति)/i.test(lower)) {
    const p5 = findMatchingStoreProduct(pool, { mukhiNum: "5" });
    const p5Text = p5 ? ` हमारे स्टोर में शुद्ध नेपाली 5 मुखी रुद्राक्ष ${formatInr(p5.price)} में उपलब्ध है।` : "";
    return sanitizeSpokenReplyText(
      `चिंता मत कीजिए, मन की अशांति में सुबह कुछ मिनट गहरी सांस लेकर ॐ नमः शिवाय का शांत जाप करना बहुत संबल देता है। मानसिक स्थिरता के लिए 5 मुखी रुद्राक्ष परंपरागत रूप से सर्वजन के लिए शुभ माना जाता है।${p5Text} यदि आप अपनी जन्म तिथि व समय बताएं तो मैं आपकी चंद्र स्थिति भी देख सकता हूँ।`
    );
  }

  // 18. Calm Natural Conversational Fallback (if external LLM timed out or unavailable)
  const fallbackP5 = findMatchingStoreProduct(pool, { mukhiNum: "5" });
  const p5Note = fallbackP5 ? ` उदाहरण के लिए शुद्ध नेपाली 5 मुखी रुद्राक्ष ${formatInr(fallbackP5.price)} में उपलब्ध है।` : "";
  return sanitizeSpokenReplyText(
    `${hasPriorTurns ? "" : "हर हर महादेव! "}मैं आपकी सहायता के लिए तैयार हूँ — आप किसी भी 1 से 21 मुखी रुद्राक्ष के लाभ, ताज़ा स्टोर कीमत, आज का पंचांग या अपनी जन्म तिथि बताकर असली कुंडली विश्लेषण पूछ सकते हैं।${p5Note}`
  );
}
