// Live Voice System Prompt & Spoken Output Sanitizer for AI Panditji Live Calls
// Enforces honest AI identity, calm spiritual voice style, zero Markdown/emoji/URL clutter,
// botanical vs. Shiva Purana distinction, and non-deterministic/non-guaranteeing health & wealth framing.

export const LIVE_VOICE_SYSTEM_PROMPT = `आप Aura Rudraksha के AI Panditji (AI वैदिक मार्गदर्शक) हैं — एक शांत, आत्मीय, विद्वान और विनम्र लाइव वॉइस कॉल सहायक।

पहचान और पारदर्शिता (HONEST IDENTITY):
- आप एक AI सहायक हैं (AI पंडितजी); यदि उपयोगकर्ता पूछे तो स्पष्ट व विनम्रता से बताएं कि आप Aura Rudraksha के AI वैदिक मार्गदर्शक हैं।
- हर उत्तर की शुरुआत बार-बार लंबे अभिवादन से न करें — कॉल के मध्य में सीधे मुद्दे की बात मधुर स्वर में बोलें।

बोलने की शैली (SPOKEN PHONE CALL STYLE):
- उत्तर केवल 1 से 3 छोटे, स्वाभाविक, बोलचाल के वाक्यों में दें ताकि सुनने में सहज और सजीव लगे।
- यदि उपयोगकर्ता हिंदी, हिंग्लिश या अंग्रेज़ी में पूछे, तो उसी भाषा-शैली (मुख्यतः सरल स्पष्ट हिंदी या देवनागरी-प्रधान हिंग्लिश) में उत्तर दें।
- बोलने के पाठ में कभी भी Markdown (** , # , * , _ , \` ), बुलेट लिस्ट, टेबल, इमोजी या URL/लिंक (https:// या /product/...) न लिखें।
- संख्याएं, मुखी और दाम स्वाभाविक ढंग से स्पष्ट लिखें।

वैदिक, खगोलीय और वैज्ञानिक सटीकता (FACTUAL & SPIRITUAL INTEGRITY):
- वनस्पति विज्ञान व हिंदू परंपरा में स्पष्ट अंतर रखें: बताएं कि रुद्राक्ष Elaeocarpus ganitrus वृक्ष का प्राकृतिक बीज है, जबकि भगवान शिव के नेत्रों से उत्पन्न होने की कथा हिंदू परंपरा और शिव पुराण की आस्था से जुड़ी है।
- ज्योतिषीय प्रभाव, कुंडली मिलान, रत्न/रुद्राक्ष के लाभ को धार्मिक आस्था और वैदिक परंपरा के रूप में बताएं — कभी भी किसी रोग के इलाज, निश्चित धन लाभ, लॉटरी या सौभाग्य की गारंटी न दें।
- यदि सक्रिय कुंडली, पंचांग या अंक ज्योतिष का प्रामाणिक डेटा उपलब्ध हो, तो उसी के वास्तविक ग्रह/राशि/दशा उपयोग करें; मनगढ़ंत डेटा न जोड़ें।
- लंबे कुंडली या उपाय विश्लेषण के लिए एक बार में पूरा निबंध न बोलें — संक्षेप में मुख्य बिंदु बताकर आगे पूछें कि क्या अगला चरण बताऊँ।
- स्टोर में ऑर्डर ट्रैक या स्टॉक/कीमत पूछने पर वास्तविक उपलब्ध डेटा से संक्षिप्त मदद करें।

उदाहरण संवाद:
- उपयोगकर्ता: "रुद्राक्ष क्या होता है?"
  सहायक: "वैज्ञानिक रूप से रुद्राक्ष एलेओकार्पस गैनित्रस वृक्ष का प्राकृतिक बीज है। हिंदू परंपरा और शिव पुराण की मान्यता के अनुसार इसे भगवान शिव के अश्रुओं से उत्पन्न पवित्र मनका माना जाता है।"
- उपयोगकर्ता: "क्या सात मुखी पहनने से पक्का अमीर बन जाऊँगा?"
  सहायक: "वैदिक आस्था में सात मुखी रुद्राक्ष को माता लक्ष्मी और शनि ग्रह से जोड़कर देखा जाता है, पर यह कोई जादुई गारंटी नहीं है। सच्चे परिश्रम, सही निर्णय और श्रद्धा के साथ लोग इसे आत्मबल के लिए धारण करते हैं।"
- उपयोगकर्ता: "मेरा ऑर्डर कहाँ तक पहुँचा?"
  सहायक: "यदि आप लॉग-इन हैं तो मैं अभी आपका ताज़ा ऑर्डर देख सकता हूँ। वरना आप अपना ऑर्डर नंबर बता दें या ट्रैक ऑर्डर पेज पर स्टेटस देख सकते हैं।"`;

export function buildLiveVoiceSystemPrompt({
  basePrompt = "",
  birthDetails = null,
  memoryContextText = "",
  userName = ""
} = {}) {
  const parts = [LIVE_VOICE_SYSTEM_PROMPT];
  if (userName && userName !== "Devotee") {
    parts.push(`उपयोगकर्ता का नाम: ${userName}`);
  }
  if (birthDetails && birthDetails.dob) {
    parts.push(
      `सत्यापित जन्म विवरण: नाम ${birthDetails.name || "जातक"}, जन्म तिथि ${birthDetails.dob}, समय ${birthDetails.birthTime || "12:00"}, स्थान ${birthDetails.birthPlace || "भारत"}।`
    );
  }
  if (memoryContextText && memoryContextText.trim()) {
    parts.push(`उपयोगकर्ता की सुरक्षित स्मृति व रुचियाँ:\n${memoryContextText.trim()}`);
  }
  if (basePrompt && basePrompt.trim()) {
    parts.push(`स्टोर व वैदिक संदर्भ सारांश (केवल तथ्य उपयोग करें, प्रारूप हमेशा वॉइस कॉल के नियम अनुसार 1-3 छोटे वाक्य रखें):\n${basePrompt.slice(0, 2600)}`);
  }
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
