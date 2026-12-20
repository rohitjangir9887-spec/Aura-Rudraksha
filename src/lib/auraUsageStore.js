// Client-local, privacy-safe Aura AI usage & live token/speed tracker.
// Always shows real measured numbers with ∞ Unlimited status (never blocks the user).

const STORAGE_KEY = "aura_ai_usage_stats_v1";
const EVENT_NAME = "aura_ai_usage_updated";

function getDateKey(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function estimateTokens(text = "") {
  const s = String(text || "").trim();
  if (!s) return 0;
  return Math.max(1, Math.ceil(s.length / 4));
}

function createEmptyStore() {
  return {
    totalTokens: 0,
    totalInputTokens: 0,
    totalOutputTokens: 0,
    totalMessages: 0,
    totalDurationMs: 0,
    lastSpeedTokPerSec: 0,
    peakSpeedTokPerSec: 0,
    modeBreakdown: { standard: 0, panditji: 0, study: 0 },
    daily: {}
  };
}

function readStore() {
  try {
    if (typeof localStorage === "undefined") return createEmptyStore();
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createEmptyStore();
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return createEmptyStore();
    return {
      ...createEmptyStore(),
      ...parsed,
      modeBreakdown: {
        standard: Number(parsed.modeBreakdown?.standard || 0),
        panditji: Number(parsed.modeBreakdown?.panditji || 0),
        study: Number(parsed.modeBreakdown?.study || 0)
      },
      daily: parsed.daily && typeof parsed.daily === "object" ? parsed.daily : {}
    };
  } catch (_) {
    return createEmptyStore();
  }
}

function writeStore(data) {
  try {
    if (typeof localStorage === "undefined") return;
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent(EVENT_NAME));
    }
  } catch (_) {}
}

export function recordAuraAiTurn({ mode = "standard", userText = "", aiText = "", durationMs = 0 } = {}) {
  const inTok = estimateTokens(userText);
  const outTok = estimateTokens(aiText);
  const turnTok = inTok + outTok;
  if (turnTok <= 0) return null;

  const safeMode = mode === "study" ? "study" : (mode === "panditji" ? "panditji" : "standard");
  const safeMs = Math.max(250, Math.min(Number(durationMs) || 1200, 120000));
  const speed = outTok > 0 ? Math.min(999, Math.round((outTok / (safeMs / 1000)) * 10) / 10) : 0;

  const store = readStore();
  const todayKey = getDateKey();
  const existingDay = store.daily[todayKey] || { tokens: 0, inputTokens: 0, outputTokens: 0, messages: 0, durationMs: 0 };

  store.totalTokens += turnTok;
  store.totalInputTokens += inTok;
  store.totalOutputTokens += outTok;
  store.totalMessages += 1;
  store.totalDurationMs += safeMs;
  if (speed > 0) {
    store.lastSpeedTokPerSec = speed;
    store.peakSpeedTokPerSec = Math.max(store.peakSpeedTokPerSec || 0, speed);
  }
  store.modeBreakdown[safeMode] = (store.modeBreakdown[safeMode] || 0) + turnTok;

  store.daily[todayKey] = {
    tokens: existingDay.tokens + turnTok,
    inputTokens: existingDay.inputTokens + inTok,
    outputTokens: existingDay.outputTokens + outTok,
    messages: existingDay.messages + 1,
    durationMs: existingDay.durationMs + safeMs
  };

  // Prune to latest 30 days to keep localStorage tiny
  const keys = Object.keys(store.daily).sort();
  if (keys.length > 30) {
    keys.slice(0, keys.length - 30).forEach((k) => delete store.daily[k]);
  }

  writeStore(store);
  return getAuraUsageSnapshot();
}

export function getAuraUsageSnapshot() {
  const store = readStore();
  const now = new Date();
  const todayKey = getDateKey(now);
  const today = store.daily[todayKey] || { tokens: 0, inputTokens: 0, outputTokens: 0, messages: 0, durationMs: 0 };

  const last7Days = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date(now);
    d.setDate(now.getDate() - i);
    const key = getDateKey(d);
    const dayData = store.daily[key] || { tokens: 0, messages: 0 };
    const label = i === 0 ? "Today" : d.toLocaleDateString("en-IN", { weekday: "short" }).slice(0, 2);
    last7Days.push({
      date: key,
      label,
      tokens: Number(dayData.tokens || 0),
      messages: Number(dayData.messages || 0)
    });
  }

  let streak = 0;
  for (let i = 0; i < 30; i++) {
    const d = new Date(now);
    d.setDate(now.getDate() - i);
    const key = getDateKey(d);
    if ((store.daily[key]?.messages || 0) > 0) {
      streak += 1;
    } else if (i > 0) {
      break;
    }
  }

  const todaySpeed = today.durationMs > 0 && today.outputTokens > 0
    ? Math.round((today.outputTokens / (today.durationMs / 1000)) * 10) / 10
    : store.lastSpeedTokPerSec || 0;

  const avgLatencySec = store.totalMessages > 0
    ? Math.round((store.totalDurationMs / store.totalMessages / 1000) * 10) / 10
    : 0;

  return {
    unlimited: true,
    todayTokens: Number(today.tokens || 0),
    todayMessages: Number(today.messages || 0),
    todaySpeed,
    totalTokens: Number(store.totalTokens || 0),
    totalMessages: Number(store.totalMessages || 0),
    avgLatencySec,
    lastSpeedTokPerSec: Number(store.lastSpeedTokPerSec || 0),
    peakSpeedTokPerSec: Number(store.peakSpeedTokPerSec || 0),
    modeBreakdown: store.modeBreakdown,
    last7Days,
    activeDaysStreak: streak
  };
}

export function resetAuraUsage() {
  writeStore(createEmptyStore());
  return getAuraUsageSnapshot();
}

export function subscribeAuraUsage(listener) {
  if (typeof window === "undefined" || typeof listener !== "function") return () => {};
  const handler = () => listener(getAuraUsageSnapshot());
  window.addEventListener(EVENT_NAME, handler);
  window.addEventListener("storage", handler);
  return () => {
    window.removeEventListener(EVENT_NAME, handler);
    window.removeEventListener("storage", handler);
  };
}

export function formatUsageNumber(num = 0) {
  const n = Number(num || 0);
  if (n >= 1000000) return `${(n / 1000000).toFixed(1)}M`;
  if (n >= 1000) return `${(n / 1000).toFixed(1)}k`;
  return String(Math.round(n));
}

export function formatUsageSummaryText(snap) {
  if (!snap) return "";
  return [
    "Aura AI Live Usage (∞ Unlimited)",
    `Today: ${snap.todayTokens.toLocaleString("en-IN")} tokens (${snap.todayMessages} msgs)`,
    `Total: ${snap.totalTokens.toLocaleString("en-IN")} tokens (${snap.totalMessages} msgs)`,
    `Speed: ${snap.lastSpeedTokPerSec || 0} tok/s (Peak: ${snap.peakSpeedTokPerSec || 0} tok/s)`,
    `Streak: ${snap.activeDaysStreak} day(s)`
  ].join("\n");
}
