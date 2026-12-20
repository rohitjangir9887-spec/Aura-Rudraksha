import React, { useEffect, useState } from "react";
import { Activity, Infinity as InfinityIcon, Zap, Flame, Copy, Check, RotateCcw } from "lucide-react";
import {
  getAuraUsageSnapshot,
  subscribeAuraUsage,
  resetAuraUsage,
  formatUsageNumber,
  formatUsageSummaryText
} from "../lib/auraUsageStore";
import "./AuraUsageStatsCard.css";

export function AuraUsageStatsCard({ compact = false }) {
  const [snap, setSnap] = useState(() => getAuraUsageSnapshot());
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    return subscribeAuraUsage(setSnap);
  }, []);

  const maxDayTokens = Math.max(10, ...snap.last7Days.map((d) => d.tokens));

  const handleCopy = async (e) => {
    e.stopPropagation();
    try {
      await navigator.clipboard.writeText(formatUsageSummaryText(snap));
    } catch (_) {}
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  };

  const handleReset = (e) => {
    e.stopPropagation();
    setSnap(resetAuraUsage());
  };

  const totalModeTok = Math.max(
    1,
    (snap.modeBreakdown.standard || 0) +
      (snap.modeBreakdown.panditji || 0) +
      (snap.modeBreakdown.study || 0)
  );

  return (
    <div className={`aura-usage-card ${compact ? "is-compact" : ""}`} role="region" aria-label="AI Usage and Speed">
      <div className="aura-usage-head">
        <div className="aura-usage-title">
          <Activity size={13} strokeWidth={2.2} className="text-[#a54d2b]" />
          <span>AI Usage & Speed</span>
        </div>
        <span className="aura-usage-unlimited-badge" title="No usage cap — live counter only">
          <InfinityIcon size={11} strokeWidth={2.4} />
          <span>Unlimited</span>
        </span>
      </div>

      {/* 4 Live KPI Counters */}
      <div className="aura-usage-kpis">
        <div className="aura-usage-kpi">
          <span className="aura-usage-kpi-label">Today</span>
          <strong className="aura-usage-kpi-val tabular-nums">{formatUsageNumber(snap.todayTokens)}</strong>
          <span className="aura-usage-kpi-sub tabular-nums">{snap.todayMessages} msgs</span>
        </div>
        <div className="aura-usage-kpi">
          <span className="aura-usage-kpi-label">Total</span>
          <strong className="aura-usage-kpi-val tabular-nums">{formatUsageNumber(snap.totalTokens)}</strong>
          <span className="aura-usage-kpi-sub tabular-nums">{snap.totalMessages} msgs</span>
        </div>
        <div className="aura-usage-kpi">
          <span className="aura-usage-kpi-label">
            <Zap size={9} strokeWidth={2.4} className="inline -mt-0.5 text-[#c99a45]" /> Speed
          </span>
          <strong className="aura-usage-kpi-val tabular-nums">
            {snap.lastSpeedTokPerSec > 0 ? `${snap.lastSpeedTokPerSec}` : "—"}
          </strong>
          <span className="aura-usage-kpi-sub">tok/s</span>
        </div>
        <div className="aura-usage-kpi">
          <span className="aura-usage-kpi-label">
            <Flame size={9} strokeWidth={2.4} className="inline -mt-0.5 text-[#a54d2b]" /> Streak
          </span>
          <strong className="aura-usage-kpi-val tabular-nums">{snap.activeDaysStreak}d</strong>
          <span className="aura-usage-kpi-sub">active</span>
        </div>
      </div>

      {/* 7-Day Daily Usage Mini SVG Bar Graph */}
      <div className="aura-usage-graph-wrap">
        <div className="aura-usage-graph-head">
          <span>Daily Usage (7 Days)</span>
          <span className="tabular-nums">
            {snap.avgLatencySec > 0 ? `Avg ${snap.avgLatencySec}s` : "Live ready"}
          </span>
        </div>
        <div className="aura-usage-bars" role="img" aria-label="Last 7 days AI token usage bar graph">
          {snap.last7Days.map((day, idx) => {
            const pct = day.tokens > 0 ? Math.max(12, Math.round((day.tokens / maxDayTokens) * 100)) : 4;
            const isToday = idx === snap.last7Days.length - 1;
            return (
              <div
                key={day.date}
                className="aura-usage-bar-col"
                title={`${day.date}: ${day.tokens.toLocaleString("en-IN")} tokens (${day.messages} msgs)`}
              >
                <div className="aura-usage-bar-track">
                  <div
                    className={`aura-usage-bar-fill ${isToday ? "is-today" : ""} ${day.tokens === 0 ? "is-empty" : ""}`}
                    style={{ height: `${pct}%` }}
                  />
                </div>
                <span className={`aura-usage-bar-lbl ${isToday ? "is-today" : ""}`}>
                  {day.label === "Today" ? "Td" : day.label}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Mode Breakdown Bar */}
      <div className="aura-usage-modes">
        <div className="aura-usage-mode-bar" aria-hidden="true">
          <span
            className="seg-quick"
            style={{ width: `${Math.round(((snap.modeBreakdown.standard || 0) / totalModeTok) * 100)}%` }}
          />
          <span
            className="seg-pandit"
            style={{ width: `${Math.round(((snap.modeBreakdown.panditji || 0) / totalModeTok) * 100)}%` }}
          />
          <span
            className="seg-study"
            style={{ width: `${Math.round(((snap.modeBreakdown.study || 0) / totalModeTok) * 100)}%` }}
          />
        </div>
        <div className="aura-usage-mode-legend">
          <span><i className="dot-quick" />Quick {formatUsageNumber(snap.modeBreakdown.standard)}</span>
          <span><i className="dot-pandit" />Pandit {formatUsageNumber(snap.modeBreakdown.panditji)}</span>
          <span><i className="dot-study" />Study {formatUsageNumber(snap.modeBreakdown.study)}</span>
        </div>
      </div>

      {/* Actions */}
      <div className="aura-usage-actions">
        <button type="button" onClick={handleCopy} className={`aura-usage-action-btn ${copied ? "is-copied" : ""}`}>
          {copied ? <Check size={11} strokeWidth={2.6} /> : <Copy size={11} strokeWidth={2.2} />}
          <span>{copied ? "Copied!" : "Copy Stats"}</span>
        </button>
        <button type="button" onClick={handleReset} className="aura-usage-action-btn" title="Reset local counters">
          <RotateCcw size={11} strokeWidth={2.2} />
          <span>Reset</span>
        </button>
      </div>
    </div>
  );
}
