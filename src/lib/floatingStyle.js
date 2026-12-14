// Personal charts must use the verified birth-data tools, never invented placements.
export function floatingStyle(selection, prompt, birth) {
  if (birth || /kundal?i|kundli|birth chart|कुंडली|कुण्डली|lo shu|numerology|अंक ज्योतिष/i.test(prompt)) {
    return selection === "Handwriting" ? selection : "Normal Text";
  }
  if (selection !== "Auto") return selection;
  if (/plain text|text only|सिर्फ टेक्स्ट|without (?:a )?(?:diagram|sketch)/i.test(prompt)) return "Normal Text";
  if (/diagram|flow[ -]?chart|आरेख|डायग्राम|फ्लोचार्ट/i.test(prompt)) return "Diagram";
  if (/\b(?:sketch|draw|portrait|illustrate|drawing)\b|स्केच|रेखाचित्र|चित्र बना|तस्वीर बना/i.test(prompt)) return "Sketch";
  if (/(?:generate|create|make) (?:an? )?(?:image|picture)|इमेज बना|तस्वीर जनरेट/i.test(prompt)) return "Image";
  if (/hand[ -]?writ|हस्तलिखित|हैंडराइटिंग|हाथ से लिख/i.test(prompt)) return "Handwriting";
  return "Normal Text";
}
