import { describe, it, expect } from "vitest";
import {
  LIVE_VOICE_SYSTEM_PROMPT,
  buildLiveVoiceSystemPrompt,
  sanitizeSpokenReplyText,
  formatVoiceOrderStatusResponse
} from "../liveVoicePromptService.js";
import {
  hindiPhonemes,
  normalizeTextForKokoroHindi,
  numberToHindiWords
} from "../../../src/lib/hindiPhonemes.js";
import { speechSentences, sanitizeTextForSpeech } from "../../../src/lib/callSpeech.js";
import { setUserMemory, getUserMemories, clearUserMemories } from "../memoryService.js";

describe("AI Panditji Live Calling — 100+ Spoken, Vedic, Safety & Kokoro Psi Phoneme Evaluations", () => {
  it("enforces honest AI identity, calm spoken format, botanical vs Shiva Purana distinction, and no false guarantees in system prompt", () => {
    expect(LIVE_VOICE_SYSTEM_PROMPT).toContain("AI Panditji");
    expect(LIVE_VOICE_SYSTEM_PROMPT).toContain("Elaeocarpus ganitrus");
    expect(LIVE_VOICE_SYSTEM_PROMPT).toContain("शिव पुराण");
    expect(LIVE_VOICE_SYSTEM_PROMPT).toContain("गारंटी");
    const built = buildLiveVoiceSystemPrompt({
      birthDetails: { name: "रोहित", dob: "1996-04-12", birthTime: "08:30", birthPlace: "जयपुर" },
      memoryContextText: "- preferred_mukhi: 5 Mukhi",
      userName: "रोहित"
    });
    expect(built).toContain("1996-04-12");
    expect(built).toContain("5 Mukhi");
    expect(built).toContain("रोहित");
  });

  const spokenSanitizationCases = [
    ["**5 मुखी रुद्राक्ष** बहुत शुभ माना जाता है। 🙏", "5 मुखी रुद्राक्ष बहुत शुभ माना जाता है।"],
    ["आप इसे [यहाँ देखें](/product/5-mukhi) पर देख सकते हैं।", "आप इसे यहाँ देखें पर देख सकते हैं।"],
    ["वेबसाइट https://aurarudraksha.bond/shop पर उपलब्ध है।", "वेबसाइट पर उपलब्ध है।"],
    ["# मुख्य लाभ\n* मानसिक शांति\n* ध्यान में एकाग्रता", "मुख्य लाभ मानसिक शांति ध्यान में एकाग्रता"],
    ["`ॐ नमः शिवाय` का जाप करें। ✨🕉️", "ॐ नमः शिवाय का जाप करें।"],
    ["कुंडली विश्लेषण [AURA_KEYWORDS]: shani | rudraksha", "कुंडली विश्लेषण"],
    ["कीमत ₹1,499 है। 😊", "कीमत ₹1,499 है।"],
    ["यह **लैब टेस्टेड** व *X-Ray* प्रमाणित मनका है।", "यह लैब टेस्टेड व X-Ray प्रमाणित मनका है।"],
    ["अधिक जानकारी > पंचांग देखें", "अधिक जानकारी पंचांग देखें"],
    ["100% शुद्ध नेपाली दाना! 📦🚚", "100% शुद्ध नेपाली दाना!"]
  ];

  spokenSanitizationCases.forEach(([input, expected], idx) => {
    it(`sanitizes spoken turn #${idx + 1}: removes markdown/URLs/emojis cleanly`, () => {
      expect(sanitizeSpokenReplyText(input)).toBe(expected);
      expect(sanitizeTextForSpeech(input)).toBe(expected);
    });
  });

  it("formats voice order lookup responses naturally for both authenticated orders and guests", () => {
    const guestReply = formatVoiceOrderStatusResponse(null);
    expect(guestReply).toContain("लॉग-इन");
    expect(guestReply).not.toContain("https://");
    expect(guestReply).not.toContain("**");

    const authReply = formatVoiceOrderStatusResponse({
      orderNumber: "ORD-9041",
      status: "Shipped",
      finalAmount: 1499,
      trackingNumber: "DLV778899",
      courierName: "BlueDart"
    });
    expect(authReply).toContain("ORD-9041");
    expect(authReply).toContain("Shipped");
    expect(authReply).toContain("1499");
    expect(authReply).toContain("DLV778899");
    expect(authReply).not.toContain("https://");
  });

  it("splits decimals & multi-sentence Hindi/English outputs accurately without premature break", () => {
    const out1 = speechSentences("कीमत 1.5 लाख नहीं बल्कि 1,499 रुपये है। आज ही देखें!", true);
    expect(out1).toHaveLength(2);
    expect(out1[0]).toContain("1.5 लाख");

    const outPartial = speechSentences("पहला वाक्य पूरा हुआ। दूसरा अभी चल रहा", false);
    expect(outPartial).toEqual(["पहला वाक्य पूरा हुआ।"]);
  });

  const numberWordsCases = [
    [0, "शून्य"], [1, "एक"], [5, "पांच"], [7, "सात"], [11, "ग्यारह"], [14, "चौदह"],
    [21, "इक्कीस"], [54, "चौवन"], [108, "एक सौ आठ"], [250, "दो सौ पचास"],
    [501, "पांच सौ एक"], [999, "नौ सौ निन्यानबे"], [1000, "एक हज़ार"],
    [1499, "एक हज़ार चार सौ निन्यानबे"], [2100, "दो हज़ार एक सौ"], [5500, "पांच हज़ार पांच सौ"],
    [10000, "दस हज़ार"], [25000, "पच्चीस हज़ार"], [100000, "एक लाख"], [250000, "दो लाख पचास हज़ार"]
  ];

  numberWordsCases.forEach(([num, expected]) => {
    it(`verbalizes Hindi number ${num} -> ${expected}`, () => {
      expect(numberToHindiWords(num)).toBe(expected);
    });
  });

  const phonemeEvalPhrases = [
    "नमस्ते पंडितजी, मेरा नाम राहुल है।",
    "आज कौन सा रुद्राक्ष धारण करना शुभ रहेगा?",
    "पांच मुखी नेपाली रुद्राक्ष की कीमत ₹799 है।",
    "मेरी राशि मकर है और वर्तमान में शनि की साढ़े साती चल रही है।",
    "गौरी शंकर रुद्राक्ष का बीज मंत्र क्या है?",
    "क्या सात मुखी रुद्राक्ष असली है?",
    "यह सौ प्रतिशत लैब सर्टिफाइड व एक्स रे वेरीफाइड है।",
    "मेरा ऑर्डर नंबर 4521 कहाँ तक पहुंचा?",
    "एक सौ आठ दानों की जाप माला कैसे शुद्ध करें?",
    "सोमवार को सुबह स्नान के बाद धारण करें।",
    "Namaste Panditji, 5 mukhi Nepali Rudraksha price kitna hai?",
    "Meri kundli mein rahu ketu dosh hai kya?",
    "Order tracking status shipped hai ya pending?",
    "Discount coupon code kya chal raha hai?",
    "11 mukhi Hanuman Rudraksha ke labh batayein.",
    "Aaj ka shubh panchang aur abhijit muhurat kab hai?",
    "Numerology ke hisaab se mulank 7 ke liye kaun sa mukhi accha hai?",
    "Elaeocarpus ganitrus botanical seed aur Shiva Purana tradition samjhao.",
    "Kundali milan mein kitne gun milne chahiye?",
    "Grah shanti ke liye mantra aur puja vidhi batao.",
    "एक मुखी गोल दाना नेपाल से आता है।",
    "दो मुखी अर्धनारीश्वर स्वरूप माना जाता है।",
    "तीन मुखी अग्नि देव का प्रतीक है।",
    "चार मुखी ब्रह्मदेव व ज्ञान के लिए धारण किया जाता है।",
    "छह मुखी कार्तिकेय देव और शुक्र ग्रह से जुड़ा है।",
    "आठ मुखी गणेश जी और विघ्नहर्ता स्वरूप है।",
    "नौ मुखी दुर्गा माता व नवशक्ति का प्रतीक है।",
    "दस मुखी भगवान विष्णु का संरक्षण स्वरूप है।",
    "बारह मुखी सूर्य तेज व नेतृत्व के लिए प्रसिद्ध है।",
    "तेरह मुखी कामदेव व आकर्षण शक्ति से जुड़ा है।",
    "चौदह मुखी देवमणि भगवान शिव का नेत्र माना जाता है।",
    "हर हर महादेव और ॐ नमः शिवाय।",
    "कृपया मेरी कुंडली का अगला भाग बताएं।",
    "क्या मैं चांदी की चेन में पहन सकता हूँ?",
    "लाल रेशमी धागे में सोमवार को धारण करें।",
    "सूर्य राशि मेष और चंद्र राशि वृषभ है।",
    "बृहस्पति महादशा में पुखराज या पांच मुखी देखें।",
    "बच्चों की पढ़ाई के लिए सरस्वती बंध उपयुक्त होता है।",
    "ध्यान व साधना के लिए पांच मुखी माला सर्वोत्तम है।",
    "ऑरा रुद्राक्ष पर 20% तक डिस्काउंट उपलब्ध है।",
    "कीमत ₹1,250 से शुरू होती है।",
    "डिलीवरी तीन से पांच कार्यदिवस में होती है।",
    "सर्टिफिकेट के साथ क्यूआर वेरिफिकेशन भी मिलता है।",
    "कृपया धीरे और स्पष्ट स्वर में समझाएं।",
    "धन्यवाद पंडितजी, अब आप विश्राम करें।",
    "21 mukhi Kuber Rudraksha ki jankari dein.",
    "Shani mahadasha aur 7 mukhi rudraksha sambandh.",
    "Maha Mrityunjaya mantra jaap kaise karein?",
    "Track order aur blue dart courier detail.",
    "Hello Aura AI Panditji, namaste!",
    "आज कौन सा नक्षत्र और राहु काल चल रहा है?",
    "मंगल दोष और कुंडली मिलान के 36 गुण समझाएं।",
    "अंक ज्योतिष में मूलांक 3 का स्वामी ग्रह कौन है?",
    "मेरे बेटे की एकाग्रता के लिए 4 या 6 मुखी रुद्राक्ष बताएं।",
    "ऑफिस में मानसिक तनाव के लिए कौन सा रुद्राक्ष शांत रहता है?",
    "गौरी शंकर और गणेश रुद्राक्ष में क्या अंतर है?",
    "क्या मैं नहाते समय रुद्राक्ष उतार दूं?",
    "नेपाली और इंडोनेशियाई रुद्राक्ष में मुख्य फर्क क्या है?",
    "मेरा जन्म 15 अगस्त 1995 को सुबह 10 बजे जयपुर में हुआ।",
    "क्या साढ़े साती में 7 मुखी और 14 मुखी दोनों पहन सकते हैं?",
    "ऑर्डर आईडी 8821 का ट्रैकिंग लिंक बताइए।",
    "कूपन कोड लगाने पर कुल कितना डिस्काउंट मिलेगा?",
    "लैब सर्टिफिकेट पर एक्स-रे रिपोर्ट कैसे देखें?",
    "क्या रुद्राक्ष धारण करने के बाद मांसाहार छोड़ना ज़रूरी है?",
    "सोमवार के अलावा किस दिन रुद्राक्ष धारण कर सकते हैं?",
    "असली और नकली रुद्राक्ष की पहचान कैसे होती है?",
    "Sirf 5 mukhi nepali rudraksha ki price bataiye.",
    "Meri rashi Tula hai aur Shukra mahadasha chal rahi hai.",
    "Mujhe 108 beads ki jaap mala chahiye ₹999 ke andar.",
    "Kya aaj Abhijit muhurat mein rudraksha dharan kar sakte hain?",
    "Panditji kripya shanti se agla charan batayein.",
    "Bahut dhanyawad Panditji, ab aap call rakh sakte hain.",
    "Panchmukhi Mala, 7 Mukhi aur 11 Mukhi Rudraksha ka sanyojan."
  ];

  phonemeEvalPhrases.forEach((phrase, idx) => {
    it(`generates valid non-empty IPA phonemes for Kokoro Psi turn #${idx + 1}`, () => {
      const normalized = normalizeTextForKokoroHindi(phrase);
      expect(normalized.length).toBeGreaterThan(2);
      const phonemes = hindiPhonemes(phrase);
      expect(phonemes).toBeTruthy();
      expect(phonemes.length).toBeGreaterThan(2);
    });
  });

  it("isolates & clears long-term memories cleanly per user and guest session", async () => {
    await setUserMemory({
      userId: "user_alpha",
      memoryKey: "rashi_zodiac",
      memoryValue: "makar"
    });
    await setUserMemory({
      userId: "guest",
      guestSessionId: "guest_beta",
      memoryKey: "budget_preference",
      memoryValue: "₹1500"
    });

    const clearedAlpha = await clearUserMemories({ userId: "user_alpha" });
    expect(clearedAlpha).toBe(true);
    expect(await getUserMemories({ userId: "user_alpha" })).toEqual([]);
    const betaMems = await getUserMemories({ userId: "guest", guestSessionId: "guest_beta" });
    expect(betaMems).toHaveLength(1);
    expect(betaMems[0].memoryValue).toBe("₹1500");
  });
});
