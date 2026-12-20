import React, { useMemo, useState } from "react";
import {
  ChevronDown,
  ChevronRight,
  RefreshCw,
  Sparkles,
  Tag,
  Calculator,
  BookOpen,
  ShoppingBag,
  Compass,
  GraduationCap,
  ShieldCheck,
  Package,
  Gift
} from "lucide-react";

const QUICK_AI_POOLS = [
  { label: "1-14 मुखी रुद्राक्ष व कीमत", query: "1-14 मुखी रुद्राक्ष की जानकारी और कीमत बताओ", icon: Sparkles },
  { label: "7 मुखी रुद्राक्ष की कीमत बताओ", query: "7 मुखी रुद्राक्ष की कीमत बताओ", icon: Tag },
  { label: "2 पीस 5 मुखी का total calculate करो", query: "2 पीस 5 मुखी रुद्राक्ष का total calculate करो", icon: Calculator },
  { label: "आज के एक्टिव डिस्काउंट कूपन", query: "आज के एक्टिव डिस्काउंट कूपन बताओ", icon: Gift },
  { label: "5 मुखी नेपाली ब्रेसलेट व रेट", query: "5 मुखी नेपाली रुद्राक्ष ब्रेसलेट की कीमत और लाभ बताओ", icon: ShoppingBag },
  { label: "X-Ray लैब सर्टिफिकेट कैसे चेक करें?", query: "रुद्राक्ष का असली नकली और X-Ray लैब सर्टिफिकेट कैसे चेक करें?", icon: ShieldCheck },
  { label: "मेरा ऑर्डर ट्रैक करें", query: "मेरा ऑर्डर ट्रैक करें", icon: Package },
  { label: "राशि अनुसार सबसे शुभ रुद्राक्ष", query: "मेरी राशि के अनुसार सबसे शुभ रुद्राक्ष कौन सा है?", icon: Compass },
  { label: "₹1000 के अंदर बेस्ट रुद्राक्ष", query: "₹1000 के अंदर बेस्ट असली रुद्राक्ष दिखाओ", icon: Tag },
  { label: "रुद्राक्ष धारण विधि व बीज मंत्र", query: "रुद्राक्ष धारण विधि और बीज मंत्र बताओ", icon: BookOpen },
  { label: "108 दाने सिद्ध माला जाप के लिए", query: "दैनिक जाप के लिए 108 दाने सिद्ध रुद्राक्ष माला दिखाओ", icon: Sparkles },
  { label: "करियर व धन वृद्धि कॉम्बो", query: "करियर और धन वृद्धि के लिए बेस्ट रुद्राक्ष कॉम्बो बताओ", icon: ShoppingBag }
];

const STUDY_POOLS = [
  { label: "इसके नोट्स का PDF बना दो", query: "इसके नोट्स का PDF बना दो", icon: BookOpen },
  { label: "इस पर 5 MCQ Quiz दो", query: "इसी विषय पर 5 exam-level MCQ quiz (answer key सहित) दो", icon: GraduationCap },
  { label: "Flashcards बना दो (Q/A)", query: "इसी विषय के quick revision flashcards (Q/A) बना दो", icon: Sparkles },
  { label: "Diagram / Photo दिखाओ", query: "इसी विषय की clear educational photo / diagram दिखाओ", icon: Compass },
  { label: "Short revision summary दो", query: "इसी विषय की short 1-page revision summary बना दो", icon: BookOpen },
  { label: "Real-life examples समझाओ", query: "इसी विषय को आसान real-life examples के साथ समझाओ", icon: GraduationCap },
  { label: "Step-by-step practice problem", query: "इसी विषय पर 2 solved practice questions step-by-step दो", icon: Calculator },
  { label: "Comparison table बनाओ", query: "इसी विषय की एक clear comparison table बनाओ", icon: Tag }
];

function getPanditPool(canonicalMukhi) {
  const mukhi = (canonicalMukhi && String(canonicalMukhi).trim()) || "5 Mukhi Rudraksha";
  return [
    { label: `${mukhi} धारण विधि व बीज मंत्र`, query: `कृपया ${mukhi} की संपूर्ण वैदिक धारण विधि व बीज मंत्र बताएं`, icon: BookOpen },
    { label: `कुंडली अनुसार ${mukhi} लाभ`, query: `मेरी कुंडली अनुसार ${mukhi} के प्रमुख लाभ क्या हैं?`, icon: Sparkles },
    { label: `सिद्ध ${mukhi} स्टोर में देखें`, query: `सिद्ध ${mukhi} स्टोर में दिखाएं`, icon: ShoppingBag },
    { label: "विंशोत्तरी महादशा व ग्रह उपाय", query: "मेरी वर्तमान विंशोत्तरी महादशा और ग्रह शांति के उपाय बताएं", icon: Compass },
    { label: "विवाह योग व सही समय", query: "मेरी कुंडली के अनुसार विवाह योग और सही समय कब है?", icon: Sparkles },
    { label: "नौकरी व व्यापार वृद्धि योग", query: "मेरी कुंडली में नौकरी, करियर व व्यापार वृद्धि के योग बताएं", icon: Compass },
    { label: "शनि साढ़े साती व सरल उपाय", query: "शनि साढ़े साती या ग्रह दोष के सबसे सरल वैदिक उपाय बताएं", icon: ShieldCheck },
    { label: "आज का शुभ मुहूर्त व पंचांग", query: "आज का शुभ मुहूर्त और पंचांग बताएं", icon: BookOpen },
    { label: "नवग्रह शांति मंत्र व दान", query: "मेरे कमजोर ग्रहों की शांति के लिए सरल मंत्र व दान उपाय बताएं", icon: Sparkles },
    { label: "धन योग व आर्थिक मजबूती", query: "धन योग और आर्थिक स्थिति मजबूत करने के लिए क्या उपाय करें?", icon: Tag }
  ];
}

function hashSeed(str = "") {
  let h = 2166136261;
  const s = String(str || "");
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

function pickIconForLabel(label) {
  const s = String(label || "").toLowerCase();
  if (s.includes("कूपन") || s.includes("coupon") || s.includes("कीमत") || s.includes("price")) return Tag;
  if (s.includes("calculate") || s.includes("टोटल") || s.includes("पीस") || s.includes("math")) return Calculator;
  if (s.includes("स्टोर") || s.includes("देखें") || s.includes("खरीद")) return ShoppingBag;
  if (s.includes("मंत्र") || s.includes("विधि") || s.includes("notes") || s.includes("pdf")) return BookOpen;
  if (s.includes("दशा") || s.includes("ग्रह") || s.includes("कुंडली") || s.includes("diagram")) return Compass;
  if (s.includes("quiz") || s.includes("mcq") || s.includes("study")) return GraduationCap;
  return Sparkles;
}

function pickDynamicItems({ mode, parsedKeywords, canonicalMukhi, messageId, messageText, rotation, isWelcome }) {
  const pool =
    mode === "study"
      ? STUDY_POOLS
      : mode === "panditji"
        ? getPanditPool(canonicalMukhi)
        : QUICK_AI_POOLS;

  const baseFromKeywords = Array.isArray(parsedKeywords)
    ? parsedKeywords
        .map((kw) => String(kw || "").replace(/^[📿🪐🛍️✨🔍🔎•🎁📦]+\s*/, "").trim())
        .filter((kw) => kw.length >= 2)
        .map((kw) => ({ label: kw, query: kw, icon: pickIconForLabel(kw) }))
    : [];

  const merged = [];
  const seen = new Set();
  for (const item of [...baseFromKeywords, ...pool]) {
    const key = item.label.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    merged.push(item);
  }

  if (merged.length <= 4) return merged;

  // On initial static welcome before shuffling, show the crisp top 4 defaults
  if (isWelcome && rotation === 0 && !messageId && !messageText) {
    return merged.slice(0, 4);
  }

  // Contextual rotate: every new messageId or shuffle tap automatically shows a fresh combination
  const seed = hashSeed(`${mode}|${messageId}|${(messageText || "").slice(0, 60)}`) + rotation * 3;
  const start = seed % merged.length;
  const out = [];
  for (let i = 0; i < 4; i++) {
    out.push(merged[(start + i * 2) % merged.length]);
  }
  return out;
}

export function AuraSuggestedActionsAccordion({
  mode = "standard",
  parsedKeywords = [],
  canonicalMukhi = null,
  isLatest = false,
  isWelcome = false,
  loading = false,
  messageId = "",
  messageText = "",
  onSelectSuggestion
}) {
  const [isOpen, setIsOpen] = useState(Boolean(isLatest));
  const [rotation, setRotation] = useState(0);
  const [spinning, setSpinning] = useState(false);

  const items = useMemo(
    () => pickDynamicItems({ mode, parsedKeywords, canonicalMukhi, messageId, messageText, rotation, isWelcome }),
    [mode, parsedKeywords, canonicalMukhi, messageId, messageText, rotation, isWelcome]
  );

  if (loading && isLatest) {
    return null;
  }

  if (!items.length || (!isLatest && !isWelcome && !parsedKeywords.length)) {
    return null;
  }

  const isPandit = mode === "panditji";
  const headingText =
    mode === "study"
      ? "🎓 आगे की पढ़ाई व क्विक रिसर्च"
      : isPandit
        ? "✨ सुझाए गए विषय व आगे का परामर्श (Suggested Actions)"
        : "🔎 सुझाए गए विषय व आगे का परामर्श";

  const handleShuffle = (e) => {
    e.stopPropagation();
    setRotation((prev) => prev + 1);
    setSpinning(true);
    setTimeout(() => setSpinning(false), 380);
  };

  return (
    <div className="aura-suggest-accordion">
      <div className="aura-suggest-accordion-headrow">
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setIsOpen((prev) => !prev);
          }}
          aria-expanded={isOpen}
          className={`aura-suggest-accordion-trigger ${isOpen ? "is-open" : ""}`}
        >
          <span className="aura-suggest-accordion-heading">
            <span>{headingText}</span>
          </span>
          <ChevronDown
            size={14}
            strokeWidth={2.3}
            className={`aura-suggest-accordion-chevron ${isOpen ? "is-open" : ""}`}
            aria-hidden="true"
          />
        </button>

        {isOpen && (
          <button
            type="button"
            onClick={handleShuffle}
            className={`aura-suggest-shuffle-btn ${spinning ? "is-spinning" : ""}`}
            title="नए सुझाव दिखाएं (Shuffle)"
            aria-label="Shuffle suggestions"
          >
            <RefreshCw size={11} strokeWidth={2.3} />
          </button>
        )}
      </div>

      {isOpen && (
        <div key={`sug-${rotation}-${messageId}`} className="aura-suggest-accordion-list aura-gpu-slide-in">
          {items.map((item, idx) => {
            const Icon = item.icon || Sparkles;
            return (
              <button
                key={`${item.label}-${idx}-${rotation}`}
                type="button"
                style={{ animationDelay: `${idx * 35}ms` }}
                onClick={(e) => {
                  e.stopPropagation();
                  if (typeof onSelectSuggestion === "function") {
                    onSelectSuggestion(item.query || item.label);
                  }
                }}
                className="aura-suggest-row aura-suggest-row-animated"
              >
                <span className="aura-suggest-row-left">
                  <span className="aura-suggest-row-icon" aria-hidden="true">
                    <Icon size={13} strokeWidth={2.1} />
                  </span>
                  <span className="aura-suggest-row-text">{item.label}</span>
                </span>
                <ChevronRight
                  size={13}
                  strokeWidth={2.2}
                  className="aura-suggest-row-arrow"
                  aria-hidden="true"
                />
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
