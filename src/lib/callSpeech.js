export function sanitizeTextForSpeech(rawText = "") {
  return String(rawText || "")
    .split(/\[AURA_KEYWORDS\]/i)[0]
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, " ")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/https?:\/\/\S+/gi, " ")
    .replace(/[#*_`|~>•]/g, " ")
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\uFE00-\uFE0F]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function speechSentences(text, finished = false) {
  const parts = [];
  const content = sanitizeTextForSpeech(text);
  let end = 0;
  for (const match of content.matchAll(/(?:[।!?]+(?:\s+|$)|\.(?=\s|$)(?:\s+|$)|,\s+)/gu)) {
    const cut = match.index + match[0].length;
    const unit = content.slice(end, cut).trim();
    if (unit) parts.push(unit);
    end = cut;
  }
  const remainder = content.slice(end).trim();
  if (finished && remainder) parts.push(remainder);
  return parts;
}
