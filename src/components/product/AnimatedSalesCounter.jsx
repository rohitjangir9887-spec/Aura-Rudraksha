import React, { useState, useEffect } from "react";

/**
 * AnimatedSalesCounter
 * Renders a crisp, comma-formatted sales counter (e.g. "4,556+ Sold")
 * using tabular-nums with a smooth count-up animation and zero broken digit spacing.
 */
export function AnimatedSalesCounter({ salesText, salesCount }) {
  const rawString = String(salesText || (salesCount ? `${salesCount}+ Sold` : "180+ Sold")).trim();
  const numberMatch = rawString.match(/[\d,]+/);
  const targetNum = Math.max(
    1,
    parseInt(
      numberMatch ? numberMatch[0].replace(/,/g, "") : String(salesCount || 180),
      10
    ) || 180
  );
  const suffix = rawString.replace(/[\d,]+/, "").trim() || "+ Sold";
  const normalizedSuffix = suffix.startsWith("+") ? suffix : ` ${suffix}`;

  const [displayNum, setDisplayNum] = useState(targetNum);
  const [isCompleted, setIsCompleted] = useState(true);

  useEffect(() => {
    if (typeof window === "undefined") {
      setDisplayNum(targetNum);
      setIsCompleted(true);
      return;
    }

    const prefersReduced =
      window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (prefersReduced) {
      setDisplayNum(targetNum);
      setIsCompleted(true);
      return;
    }

    let rafId = null;
    const startVal = Math.max(0, Math.floor(targetNum * 0.88));
    const durationMs = 520;
    const startTime = performance.now();
    setIsCompleted(false);

    const tick = (now) => {
      const elapsed = now - startTime;
      const progress = Math.min(1, elapsed / durationMs);
      const eased = 1 - Math.pow(1 - progress, 3);
      const current = Math.round(startVal + (targetNum - startVal) * eased);
      setDisplayNum(current);
      if (progress < 1) {
        rafId = requestAnimationFrame(tick);
      } else {
        setDisplayNum(targetNum);
        setIsCompleted(true);
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [targetNum]);

  const formattedNumber = displayNum.toLocaleString("en-IN");

  return (
    <div
      className={`aura-sales-counter-badge ${isCompleted ? "aura-sales-locked" : ""}`}
      title={`${targetNum.toLocaleString("en-IN")} authentic items blessed & delivered`}
      id="product-sales-counter-badge"
    >
      <span className="aura-sales-flame-icon" aria-hidden="true">🔥</span>
      <span
        className="aura-sales-digits-wrapper"
        style={{
          fontVariantNumeric: "tabular-nums",
          fontWeight: 800,
          fontSize: "12.5px",
          color: "#9a3412",
          letterSpacing: "0",
          whiteSpace: "nowrap"
        }}
      >
        {formattedNumber}
        {normalizedSuffix}
      </span>
      <span className="aura-sales-live-dot" aria-hidden="true" />
    </div>
  );
}
