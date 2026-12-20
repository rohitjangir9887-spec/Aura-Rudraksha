import { beforeEach, describe, expect, it } from "vitest";
import {
  estimateTokens,
  recordAuraAiTurn,
  getAuraUsageSnapshot,
  resetAuraUsage,
  formatUsageNumber,
  formatUsageSummaryText
} from "../auraUsageStore.js";

describe("auraUsageStore", () => {
  beforeEach(() => {
    const map = new Map();
    globalThis.localStorage = {
      getItem: (k) => map.get(k) ?? null,
      setItem: (k, v) => map.set(k, String(v)),
      removeItem: (k) => map.delete(k)
    };
    resetAuraUsage();
  });

  it("estimates tokens cleanly from text length", () => {
    expect(estimateTokens("")).toBe(0);
    expect(estimateTokens("hello world")).toBe(3);
  });

  it("records real usage turns, speed, mode split, 7-day graph & unlimited flag", () => {
    recordAuraAiTurn({
      mode: "standard",
      userText: "5 mukhi price batao",
      aiText: "5 Mukhi Nepali Rudraksha price is 499 INR with Lab Certificate.",
      durationMs: 1200
    });
    const snap = recordAuraAiTurn({
      mode: "study",
      userText: "Explain photosynthesis in detail",
      aiText: "Photosynthesis converts light energy into chemical energy in plants using chlorophyll, CO2 and water.",
      durationMs: 2000
    });

    expect(snap.unlimited).toBe(true);
    expect(snap.totalMessages).toBe(2);
    expect(snap.todayMessages).toBe(2);
    expect(snap.todayTokens).toBeGreaterThan(20);
    expect(snap.lastSpeedTokPerSec).toBeGreaterThan(0);
    expect(snap.modeBreakdown.standard).toBeGreaterThan(0);
    expect(snap.modeBreakdown.study).toBeGreaterThan(0);
    expect(snap.last7Days).toHaveLength(7);
    expect(snap.last7Days[6].tokens).toBe(snap.todayTokens);
    expect(snap.activeDaysStreak).toBe(1);
    expect(formatUsageSummaryText(snap)).toContain("Unlimited");
  });

  it("formats compact token numbers & resets cleanly", () => {
    expect(formatUsageNumber(950)).toBe("950");
    expect(formatUsageNumber(2400)).toBe("2.4k");
    expect(formatUsageNumber(1500000)).toBe("1.5M");
    const resetSnap = resetAuraUsage();
    expect(resetSnap.totalTokens).toBe(0);
    expect(getAuraUsageSnapshot().totalMessages).toBe(0);
  });
});
