const vowels = {
  "अ": "ə", "आ": "aː", "इ": "ɪ", "ई": "iː", "उ": "ʊ", "ऊ": "uː", "ऋ": "ɾɪ",
  "ए": "eː", "ऐ": "ɛː", "ओ": "oː", "औ": "ɔː"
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

// Compact Devanagari front end. Return null for unsupported text so the caller can
// use the browser's locale voice rather than silently dropping words.
export function hindiPhonemes(text) {
  const words = text.normalize("NFD").replace(/[\u200c\u200d]/g, "").replace(/[।॥]/g, ".").split(/\s+/);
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
      } else if (/[.,!?;:—…"'()]/.test(character)) {
        phones.push(character === "'" ? "" : character);
      } else {
        return null;
      }
    }
    if (phones.length) rendered.push(phones.join(""));
  }
  return rendered.join(" ") || null;
}
