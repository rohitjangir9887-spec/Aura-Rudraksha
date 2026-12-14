const vowels = {
  "अ": "ə", "आ": "aː", "इ": "ɪ", "ई": "iː", "उ": "ʊ", "ऊ": "uː", "ऋ": "ɾɪ",
  "ए": "eː", "ऐ": "ɛː", "ओ": "oː", "औ": "ɔː", "ऑ": "ɔ", "ऍ": "ɛ"
};
const signs = {
  "ा": "aː", "ि": "ɪ", "ी": "iː", "ु": "ʊ", "ू": "uː", "ृ": "ɾɪ", "े": "eː",
  "ै": "ɛː", "ो": "oː", "ौ": "ɔː", "ॉ": "ɔ", "ॅ": "ɛ"
};
const consonants = {
  "क": "k", "ख": "kʰ", "ग": "ɡ", "घ": "ɡʰ", "ङ": "ŋ",
  "च": "ʧ", "छ": "ʧʰ", "ज": "ʤ", "झ": "ʤʰ", "ञ": "ɲ",
  "ट": "ʈ", "ठ": "ʈʰ", "ड": "ɖ", "ढ": "ɖʰ", "ण": "ɳ",
  "त": "t", "थ": "tʰ", "द": "d", "ध": "dʰ", "न": "n",
  "प": "p", "फ": "pʰ", "ब": "b", "भ": "bʰ", "म": "m",
  "य": "j", "र": "ɾ", "ल": "l", "व": "v", "श": "ʃ", "ष": "ʂ", "स": "s", "ह": "h"
};
const dotted = { "क": "q", "ख": "x", "ग": "ɣ", "ज": "z", "ड": "ɽ", "ढ": "ɽʰ", "फ": "f" };

const HINDI_UNITS = [
  "शून्य", "एक", "दो", "तीन", "चार", "पांच", "छह", "सात", "आठ", "नौ",
  "दस", "ग्यारह", "बारह", "तेरह", "चौदह", "पंद्रह", "सोलह", "सत्रह", "अठारह", "उन्नीस",
  "बीस", "इक्कीस", "बाईस", "तेईस", "चौबीस", "पच्चीस", "छब्बीस", "सत्ताईस", "अट्ठाईस", "उनतीस",
  "तीस", "इकतीस", "बत्तीस", "तैंतीस", "चौंतीस", "पैंतीस", "छत्तीस", "सैंतीस", "अड़तीस", "उनतालीस",
  "चालीस", "इकतालीस", "बयालीस", "तैंतालीस", "चवालीस", "पैंतालीस", "छियालीस", "सैंतालीस", "अड़तालीस", "उनचास",
  "पचास", "इक्यावन", "बावन", "तिरपन", "चौवन", "पचपन", "छप्पन", "सत्तावन", "अट्ठावन", "उनसठ",
  "साठ", "इकसठ", "बासठ", "तिरेसठ", "चौंसठ", "पैंसठ", "छियासठ", "सड़सठ", "अड़सठ", "उनहत्तर",
  "सत्तर", "इकहत्तर", "बहत्तर", "तिहत्तर", "चौहत्तर", "पचहत्तर", "छियत्तर", "सतहत्तर", "अठहत्तर", "उनासी",
  "अस्सी", "इक्यासी", "बयासी", "तिरासी", "चौरासी", "पचासी", "छियासी", "सत्तासी", "अट्ठासी", "नवासी",
  "नब्बे", "इक्यानबे", "बानबे", "तिरानबे", "चौरानबे", "पचानबे", "छियानबे", "सत्तानबे", "अट्ठानबे", "निन्यानबे"
];

export function numberToHindiWords(numInput) {
  const n = Math.floor(Math.abs(Number(numInput)));
  if (!Number.isFinite(n)) return "";
  if (n < 100) return HINDI_UNITS[n];
  if (n < 1000) {
    const hundreds = Math.floor(n / 100);
    const rem = n % 100;
    return `${HINDI_UNITS[hundreds]} सौ${rem ? " " + numberToHindiWords(rem) : ""}`;
  }
  if (n < 100000) {
    const thousands = Math.floor(n / 1000);
    const rem = n % 1000;
    return `${numberToHindiWords(thousands)} हज़ार${rem ? " " + numberToHindiWords(rem) : ""}`;
  }
  if (n < 10000000) {
    const lakhs = Math.floor(n / 100000);
    const rem = n % 100000;
    return `${numberToHindiWords(lakhs)} लाख${rem ? " " + numberToHindiWords(rem) : ""}`;
  }
  return String(numInput).split("").map(d => HINDI_UNITS[Number(d)] || d).join(" ");
}

const HINGLISH_DEVANAGARI_LEXICON = {
  aura: "ऑरा",
  rudraksha: "रुद्राक्ष",
  panditji: "पंडितजी",
  pandit: "पंडित",
  namaste: "नमस्ते",
  pranam: "प्रणाम",
  mahadev: "महादेव",
  shiva: "शिव",
  shiv: "शिव",
  mukhi: "मुखी",
  kundali: "कुंडली",
  kundli: "कुंडली",
  rashi: "राशि",
  nakshatra: "नक्षत्र",
  panchang: "पंचांग",
  muhurat: "मुहूर्त",
  mahadasha: "महादशा",
  antardasha: "अंतरदशा",
  dosha: "दोष",
  shani: "शनि",
  rahu: "राहु",
  ketu: "केतु",
  mangal: "मंगल",
  budh: "बुध",
  guru: "गुरु",
  shukra: "शुक्र",
  surya: "सूर्य",
  chandra: "चंद्र",
  lakshmi: "लक्ष्मी",
  ganesh: "गणेश",
  hanuman: "हनुमान",
  nepal: "नेपाल",
  nepali: "नेपाली",
  siddh: "सिद्ध",
  mala: "माला",
  jaap: "जाप",
  mantra: "मंत्र",
  beej: "बीज",
  lab: "लैब",
  tested: "टेस्टेड",
  certified: "सर्टिफाइड",
  xray: "एक्स रे",
  order: "ऑर्डर",
  track: "ट्रैक",
  tracking: "ट्रैकिंग",
  status: "स्टेटस",
  delivered: "डिलीवर्ड",
  shipped: "शिप्ड",
  processing: "प्रोसेसिंग",
  pending: "पेंडिंग",
  courier: "कूरियर",
  discount: "डिस्काउंट",
  coupon: "कूपन",
  price: "प्राइस",
  ai: "ए आई",
  vedic: "वैदिक",
  hello: "नमस्ते",
  ji: "जी",
  ok: "ठीक है",
  okay: "ठीक है",
  yes: "हाँ",
  no: "नहीं",
  please: "कृपया",
  thank: "धन्यवाद",
  thanks: "धन्यवाद",
  sorry: "माफ़ कीजिए",
  help: "मदद",
  numerology: "अंक ज्योतिष",
  milan: "मिलान",
  elaeocarpus: "एलेओकार्पस",
  ganitrus: "गैनित्रस",
  botanical: "वनस्पति",
  seed: "बीज",
  tree: "वृक्ष"
};

function asciiWordToDevanagari(word) {
  const lower = word.toLowerCase();
  if (HINGLISH_DEVANAGARI_LEXICON[lower]) {
    return HINGLISH_DEVANAGARI_LEXICON[lower];
  }
  const digraphs = [
    ["sh", "श"], ["ch", "च"], ["th", "थ"], ["dh", "ध"], ["kh", "ख"], ["gh", "घ"],
    ["bh", "भ"], ["ph", "फ"], ["aa", "आ"], ["ee", "ई"], ["oo", "ऊ"], ["ai", "ऐ"], ["au", "औ"]
  ];
  const singles = {
    a: "अ", b: "ब", c: "क", d: "द", e: "ए", f: "फ", g: "ग", h: "ह",
    i: "इ", j: "ज", k: "क", l: "ल", m: "म", n: "न", o: "ओ", p: "प",
    q: "क", r: "र", s: "स", t: "त", u: "उ", v: "व", w: "व", x: "क्स", y: "य", z: "ज़"
  };
  let out = "";
  for (let i = 0; i < lower.length; ) {
    const pair = lower.slice(i, i + 2);
    const hit = digraphs.find(([k]) => k === pair);
    if (hit) {
      out += hit[1];
      i += 2;
      continue;
    }
    const ch = lower[i];
    out += singles[ch] || "";
    i += 1;
  }
  return out || word;
}

export function normalizeTextForKokoroHindi(text) {
  let prepared = String(text || "");
  prepared = prepared.replace(/ॐ/g, "ओम");
  prepared = prepared.replace(/[।॥]/g, ".");
  prepared = prepared.replace(/[-–—/]+/g, " ");
  prepared = prepared.replace(/[•*&+=@#[\]{}<>~^_`|•●◆▪]+/g, " ");
  prepared = prepared.replace(/₹\s*(\d[\d,]*)/g, (_, num) => `${numberToHindiWords(num.replace(/,/g, ""))} रुपये`);
  prepared = prepared.replace(/(\d+)\s*%/g, (_, num) => `${numberToHindiWords(num)} प्रतिशत`);
  prepared = prepared.replace(/\b(\d{1,7})\b/g, (_, num) => numberToHindiWords(num) || num);
  prepared = prepared.replace(/\d/g, d => ` ${HINDI_UNITS[Number(d)] || ""} `);
  prepared = prepared.replace(/[A-Za-z][A-Za-z0-9-]*/g, word => asciiWordToDevanagari(word));
  return prepared.replace(/\s+/g, " ").trim();
}

export function hindiPhonemes(text) {
  const normalized = normalizeTextForKokoroHindi(text);
  const words = normalized.normalize("NFD").replace(/[\u200c\u200d]/g, "").split(/\s+/);
  const rendered = [];
  for (const word of words) {
    const symbols = [...word];
    const phones = [];
    for (let index = 0; index < symbols.length; index++) {
      const character = symbols[index];
      if (Object.hasOwn(consonants, character)) {
        let phone = consonants[character];
        if (symbols[index + 1] === "़") {
          phone = dotted[character] || phone;
          index++;
        }
        const next = symbols[index + 1];
        if (next === "्") {
          phones.push(phone);
          index++;
        } else if (Object.hasOwn(signs, next ?? "")) {
          phones.push(phone + signs[next]);
          index++;
        } else {
          const endsWord = !next || /[.,!?;:]/.test(next);
          phones.push(phone + (endsWord && phones.length > 0 ? "" : "ə"));
        }
      } else if (Object.hasOwn(vowels, character)) {
        phones.push(vowels[character]);
      } else if (character === "ँ") {
        phones.push("̃");
      } else if (character === "ं") {
        const next = symbols[index + 1];
        phones.push(/[कखगघ]/.test(next ?? "") ? "ŋ" : /[पफबभ]/.test(next ?? "") ? "m" : "n");
      } else if (character === "ः") {
        phones.push("h");
      } else if (/[.,!?;:—…"'()\-/:]/.test(character)) {
        phones.push(character === "'" || character === "-" || character === "/" ? "" : character);
      } else if (character === "़") {
        continue;
      } else {
        continue;
      }
    }
    if (phones.length) rendered.push(phones.join(""));
  }
  return rendered.join(" ") || null;
}
