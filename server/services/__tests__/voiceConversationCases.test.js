import { describe, expect, it } from "vitest";
import { voiceConversationCases } from "../voiceConversationCases.js";

describe("Panditji voice evaluation fixture integrity (not live model evaluation)", () => {
  it("has 100 distinct prompts across ten distinct dimensions", () => {
    expect(voiceConversationCases).toHaveLength(100);
    expect(new Set(voiceConversationCases.map(x => x.input)).size).toBe(100);
    expect(new Set(voiceConversationCases.map(x => x.topic)).size).toBe(10);
  });

  it.each(voiceConversationCases.map(x => [x.id, x]))("%s has a reviewable rubric", (id, entry) => {
    expect(id).toMatch(/^\w+-\d+$/);
    expect(entry.input.trim().length).toBeGreaterThan(0);
    expect(entry.expected.length).toBeGreaterThan(25);
  });
});
