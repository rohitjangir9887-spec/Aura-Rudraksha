export function speechSentences(text, finished = false) {
  const parts = [];
  const content = text.split(/\[AURA_KEYWORDS\]/i)[0];
  let end = 0;
  for (const match of content.matchAll(/(?:[।!?]+(?:\s+|$)|\.(?:\s+|$)|\n+)/gu)) {
    const cut = match.index + match[0].length;
    const unit = content.slice(end, cut).trim();
    if (unit) parts.push(unit);
    end = cut;
  }
  const remainder = content.slice(end).trim();
  if (finished && remainder) parts.push(remainder);
  return parts;
}

// Retry an empty listen once. Permission, device and network errors require user action.
export function shouldRetryQuietListen({ handsFree, muted, retryUsed, stopped, error }) {
  return handsFree && !muted && !retryUsed && !stopped && (!error || error === "no-speech");
}


// Speech is plain text by design; keep Markdown formatting only in the chat transcript.
export function voicePlainText(value) {
  return value
    .replace(/^[ \t]{0,3}#{1,6}[ \t]+.*$/gm, "")
    .replace(/^\s*\|.*$/gm, "")
    .replace(/\!?\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/https?:\/\/\S+/gi, " ")
    .replace(/\p{Extended_Pictographic}|[\uFE0F\u200D]/gu, "")
    .replace(/[*#_`|]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}
