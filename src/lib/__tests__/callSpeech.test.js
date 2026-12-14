import { describe, expect, it } from "vitest";
import { shouldRetryQuietListen, speechSentences, voicePlainText } from "../callSpeech";

describe("Panditji voice turn boundaries", () => {
  const active = { handsFree: true, muted: false, retryUsed: false, stopped: false };
  it.each(["", "no-speech"])("resumes once when an active listen ends quietly (%s)", error => {
    expect(shouldRetryQuietListen({ ...active, error })).toBe(true);
    expect(shouldRetryQuietListen({ ...active, error, retryUsed: true })).toBe(false);
  });
  it.each(["not-allowed", "service-not-allowed", "audio-capture", "network", "aborted"])(
    "does not restart after %s", error => expect(shouldRetryQuietListen({ ...active, error })).toBe(false)
  );
  it.each([{ stopped: true }, { muted: true }, { handsFree: false }])(
    "does not restart when the user paused or muted (%j)",
    changes => expect(shouldRetryQuietListen({ ...active, ...changes, error: "no-speech" })).toBe(false)
  );
  it("does not read headings, links, emoji or raw Markdown aloud", () => {
    expect(voicePlainText("### Section\n**नमस्ते** 🙏 [और पढ़ें](https://example.com) https://example.com")).toBe("नमस्ते और पढ़ें");
  });
  it("queues complete Hindi sentences, then a final fragment, without private metadata", () => {
    expect(speechSentences("नमस्ते। कैसे हैं")).toEqual(["नमस्ते।"]);
    expect(speechSentences("नमस्ते। कैसे हैं [AURA_KEYWORDS]internal", true)).toEqual(["नमस्ते।", "कैसे हैं"]);
  });
});
