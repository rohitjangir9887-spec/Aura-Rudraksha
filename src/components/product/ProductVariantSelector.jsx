import React from "react";
import { Check, Sparkles, Globe, Award, ShieldCheck, Leaf } from "lucide-react";
import { isRudrakshaProduct, safePrice } from "../../lib/productHelper";
import { triggerHaptic } from "../../lib/haptics";

export function ProductVariantSelector({ 
  product, 
  selectedVariant, 
  onSelectVariant,
  selectedSize,
  onSelectSize,
  selectedOrigin = "Nepal",
  onSelectOrigin
}) {
  if (!product) return null;

  const isRudraksha = isRudrakshaProduct(product);
  const hasIndonesian = isRudraksha && (!!product.hasIndonesianVariant || (Number(product.indonesianPrice) > 0));
  const hasVariants = Array.isArray(product.variants) && product.variants.length > 0;
  const hasSizes = product.hasSizes !== false && product.hasCustomSizes !== false && Array.isArray(product.sizes) && product.sizes.length > 0;

  const nepalPrice = Math.max(0, safePrice(product.price, 0));
  const indoPrice = Math.max(0, safePrice(product.indonesianPrice, 0));

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '14px', margin: '10px 0', width: '100%', maxWidth: '100%', minWidth: 0, boxSizing: 'border-box' }}>
      {/* 1. Origin Selector (Nepal vs Indonesian) - ONLY for Rudraksha beads */}
      {hasIndonesian && (
        <div className="aura-origin-selector-container">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '6px', marginBottom: '8px' }}>
            <label style={{ fontSize: '13px', fontWeight: '700', color: '#7c2d12', display: 'flex', alignItems: 'center', gap: '6px', minWidth: 0 }}>
              <Globe size={15} style={{ color: '#c2410c', flexShrink: 0 }} />
              <span>Select Rudraksha Origin (उत्पत्ति चुनें):</span>
            </label>
            <span style={{ fontSize: '11px', color: '#9a3412', fontWeight: '600' }}>
              {selectedOrigin === "Indonesia" ? "🇮🇩 Indonesian Selected" : "🇳🇵 Nepali Selected"}
            </span>
          </div>

          <div className="aura-origin-selector-grid">
            {/* Nepali Option */}
            <button
              type="button"
              onClick={() => {
                triggerHaptic("selection");
                onSelectOrigin && onSelectOrigin("Nepal");
              }}
              style={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'flex-start',
                textAlign: 'left',
                padding: '10px 12px',
                borderRadius: '8px',
                border: selectedOrigin !== "Indonesia" ? '2px solid #b44b1c' : '1px solid #e2e8f0',
                background: selectedOrigin !== "Indonesia" ? '#fff' : '#fafaf9',
                boxShadow: selectedOrigin !== "Indonesia" ? '0 2px 8px rgba(180, 75, 28, 0.15)' : 'none',
                cursor: 'pointer',
                position: 'relative',
                transition: 'all 0.2s ease',
                width: '100%',
                maxWidth: '100%',
                minWidth: 0,
                boxSizing: 'border-box'
              }}
            >
              {selectedOrigin !== "Indonesia" && (
                <span style={{
                  position: 'absolute', top: '-7px', right: '8px',
                  background: '#b44b1c', color: '#fff', fontSize: '9.5px',
                  padding: '1px 6px', borderRadius: '4px', fontWeight: '700'
                }}>
                  Popular Choice
                </span>
              )}
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', width: '100%', marginBottom: '4px', minWidth: 0 }}>
                <span style={{ fontSize: '16px', flexShrink: 0 }}>🇳🇵</span>
                <span style={{ fontSize: '13px', fontWeight: '700', color: '#2b170d', wordBreak: 'break-word' }}>Nepal Origin</span>
                {selectedOrigin !== "Indonesia" && <Check size={14} style={{ marginLeft: 'auto', color: '#b44b1c', flexShrink: 0 }} />}
              </div>
              <div style={{ fontSize: '13px', fontWeight: '800', color: '#8c2b10', marginBottom: '2px' }}>
                ₹{nepalPrice.toLocaleString("en-IN")}
              </div>
              <div style={{ fontSize: '11px', color: '#78685c', wordBreak: 'break-word', whiteSpace: 'normal' }}>
                Large Mukhi • Deep Grooves (18–22 mm)
              </div>
            </button>

            {/* Indonesian Option */}
            <button
              type="button"
              onClick={() => {
                triggerHaptic("selection");
                onSelectOrigin && onSelectOrigin("Indonesia");
              }}
              style={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'flex-start',
                textAlign: 'left',
                padding: '10px 12px',
                borderRadius: '8px',
                border: selectedOrigin === "Indonesia" ? '2px solid #d97706' : '1px solid #e2e8f0',
                background: selectedOrigin === "Indonesia" ? '#fff' : '#fafaf9',
                boxShadow: selectedOrigin === "Indonesia" ? '0 2px 8px rgba(217, 119, 6, 0.15)' : 'none',
                cursor: 'pointer',
                position: 'relative',
                transition: 'all 0.2s ease',
                width: '100%',
                maxWidth: '100%',
                minWidth: 0,
                boxSizing: 'border-box'
              }}
            >
              {selectedOrigin === "Indonesia" && (
                <span style={{
                  position: 'absolute', top: '-7px', right: '8px',
                  background: '#d97706', color: '#fff', fontSize: '9.5px',
                  padding: '1px 6px', borderRadius: '4px', fontWeight: '700'
                }}>
                  Budget Friendly
                </span>
              )}
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', width: '100%', marginBottom: '4px', minWidth: 0 }}>
                <span style={{ fontSize: '16px', flexShrink: 0 }}>🇮🇩</span>
                <span style={{ fontSize: '13px', fontWeight: '700', color: '#2b170d', wordBreak: 'break-word' }}>Indonesian (Java)</span>
                {selectedOrigin === "Indonesia" && <Check size={14} style={{ marginLeft: 'auto', color: '#d97706', flexShrink: 0 }} />}
              </div>
              <div style={{ fontSize: '13px', fontWeight: '800', color: '#b45309', marginBottom: '2px' }}>
                ₹{indoPrice.toLocaleString("en-IN")}
              </div>
              <div style={{ fontSize: '11px', color: '#78685c', wordBreak: 'break-word', whiteSpace: 'normal' }}>
                {product.indonesianSize || "Small Java Bead (10–14 mm)"}
              </div>
            </button>
          </div>
        </div>
      )}

      {/* 2. Variants if present */}
      {hasVariants && (
        <div className="aura-variant-selector-block">
          <label className="aura-variant-label">
            Choose your Variant (विकल्प चुनें):
          </label>
          <div className="aura-variant-chips">
            {product.variants.map((v, idx) => {
              const vName = typeof v === "string" ? v : (v.name || v.label || `Option ${idx + 1}`);
              const isSelected = selectedVariant === vName || (!selectedVariant && idx === 0);
              const vPrice = typeof v === "object" && v.price ? Math.max(0, safePrice(v.price, 0)) : null;
              return (
                <button
                  key={idx}
                  type="button"
                  className={`aura-variant-chip ${isSelected ? "selected" : ""}`}
                  onClick={() => {
                    triggerHaptic("selection");
                    onSelectVariant && onSelectVariant(vName);
                  }}
                >
                  {isSelected && <Check size={13} strokeWidth={2.5} style={{ flexShrink: 0 }} />}
                  <span style={{ minWidth: 0, wordBreak: "break-word", whiteSpace: "normal" }}>{vName}</span>
                  {vPrice ? <span className="variant-price">₹{vPrice.toLocaleString("en-IN")}</span> : null}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* 3. Sizes / Quantity if present */}
      {hasSizes && (
        <div className="aura-variant-selector-block">
          <label className="aura-variant-label">
            {isRudraksha ? "Select Bead Dimension / Size:" : "Select Size / Quantity:"}
          </label>
          <div className="aura-variant-chips">
            {product.sizes.map((s, idx) => {
              const sName = typeof s === "string" ? s : (s.size || s.name || s.label || `Size ${idx + 1}`);
              const sPrice = typeof s === "object" && s.price ? Math.max(0, safePrice(s.price, 0)) : null;
              const isSelected = selectedSize === sName || (!selectedSize && idx === 0);
              return (
                <button
                  key={idx}
                  type="button"
                  className={`aura-variant-chip ${isSelected ? "selected" : ""}`}
                  onClick={() => {
                    triggerHaptic("selection");
                    onSelectSize && onSelectSize(sName);
                  }}
                >
                  {isSelected && <Check size={13} strokeWidth={2.5} style={{ flexShrink: 0 }} />}
                  <span style={{ minWidth: 0, wordBreak: "break-word", whiteSpace: "normal" }}>{sName}</span>
                  {sPrice ? <span className="variant-price" style={{ marginLeft: "4px", color: isSelected ? "#eed9b8" : "#7c2d12", fontWeight: "700" }}>₹{sPrice.toLocaleString("en-IN")}</span> : null}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Single Authentic Specification showcase */}
      {!hasVariants && !hasSizes && (() => {
        const catL = (product.category || "").toLowerCase();
        const nameL = (product.name || "").toLowerCase();
        const isSphatik = nameL.includes("sphatik") || nameL.includes("spatika") || nameL.includes("crystal");
        const isMalaProd = catL.includes("mala") || nameL.includes("mala") || nameL.includes("108");
        const isIdolOrYantra = catL.includes("idol") || catL.includes("statue") || catL.includes("murti") || catL.includes("yantra") || nameL.includes("idol") || nameL.includes("yantra");
        const isPuja = catL.includes("puja") || catL.includes("samagri") || nameL.includes("camphor") || nameL.includes("kapoor") || nameL.includes("dhoop") || nameL.includes("agarbatti");

        if (isSphatik) {
          return (
            <div className="aura-natural-spec-chip">
              <div className="spec-icon-box">💎</div>
              <div className="spec-text-box">
                <div className="spec-title">100% NATURAL SPHATIK (QUARTZ) SPECIFICATION{" "}</div>
                <div className="spec-desc">
                  <strong>{product.size || "108+1 Knotted Beads (6–8 mm)"}</strong> • Certified Natural Quartz • Calming Bio-Resonance
                </div>
              </div>
            </div>
          );
        }

        if (isRudraksha && !isSphatik) {
          const specTitle = selectedOrigin === "Indonesia"
            ? "AUTHENTIC JAVA / INDONESIAN BEAD SPECIFICATION"
            : "AUTHENTIC HIMALAYAN SEED SPECIFICATION";
          const specSize = selectedOrigin === "Indonesia"
            ? (product.indonesianSize || "Small Java Bead (10–14 mm)")
            : (product.size || "Authentic Nepal Size (16–20 mm)");
          return (
            <div className="aura-natural-spec-chip">
              <div className="spec-icon-box">📿</div>
              <div className="spec-text-box">
                <div className="spec-title">{specTitle}{" "}</div>
                <div className="spec-desc">
                  <strong>{specSize}</strong> • 100% Genuine, Natural &amp; Energized
                </div>
              </div>
            </div>
          );
        }

        if (isMalaProd) {
          return (
            <div className="aura-natural-spec-chip">
              <div className="spec-icon-box">📿</div>
              <div className="spec-text-box">
                <div className="spec-title">SACRED JAPA &amp; MEDITATION MALA SPECIFICATION{" "}</div>
                <div className="spec-desc">
                  <strong>{product.size || "108+1 Consecrated Beads"}</strong> • Traditional Hand-Knotted • Pre-Energized
                </div>
              </div>
            </div>
          );
        }

        if (isIdolOrYantra) {
          return (
            <div className="aura-natural-spec-chip">
              <div className="spec-icon-box">🪔</div>
              <div className="spec-text-box">
                <span className="spec-title">CONSECRATED VEDIC CRAFT SPECIFICATION</span>
                <span className="spec-desc">
                  <strong>{product.size || product.dimensions || "Sacred Temple Proportions"}</strong> • Traditional Devotional Alloy • Consecrated
                </span>
              </div>
            </div>
          );
        }

        if (isPuja) {
          return (
            <div className="aura-natural-spec-chip">
              <div className="spec-icon-box">🌿</div>
              <div className="spec-text-box">
                <span className="spec-title">100% SATTVIC &amp; CHEMICAL-FREE ESSENTIAL</span>
                <span className="spec-desc">
                  <strong>{product.netWeight || product.size || "Auspicious Devotional Grade"}</strong> • Pure, Natural &amp; Non-Toxic
                </span>
              </div>
            </div>
          );
        }

        return (
          <div className="aura-natural-spec-chip">
            <div className="spec-icon-box">🪔</div>
            <div className="spec-text-box">
              <span className="spec-title">100% PURE &amp; VEDIC SANCTIFIED SPECIFICATION</span>
              <span className="spec-desc">
                <strong>{product.netWeight || product.size || "Auspicious Devotional Grade"}</strong> • 100% Pure, Natural &amp; Sanctified
              </span>
            </div>
          </div>
        );
      })()}
    </div>
  );
}


