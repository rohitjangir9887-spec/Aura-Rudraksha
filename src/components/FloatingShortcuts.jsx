import React, { useLayoutEffect, useRef, useState } from "react";
import {
  Bookmark, Calendar, ChevronRight, Plus, Clock, Compass, Gift, GraduationCap, Hash, HeartHandshake,
  History, MessageCircle, Package, Search, ShieldCheck, ShoppingCart, Sparkles, SquarePen,
  Orbit, PanelsTopLeft, X
} from "lucide-react";
import { AuraUsageStatsCard } from "./AuraUsageStatsCard";
import "./FloatingShortcuts.css";

export function FloatingShortcuts({
  mode, onNew, onKundli, onSaved, onNotes, onHistory, onStudy, onVedic, onAsk, prefs, onPreference,
  birthOpen, toolsActive, suggestions, sessions, onSession, conversationId
}) {
  const [open, setOpen] = useState(false);
  const root = useRef(null);
  const trigger = useRef(null);
  const menu = useRef(null);
  const pandit = mode === "panditji";

  useLayoutEffect(() => {
    if (!open) return;
    const anchor = root.current;
    const popup = menu.current;
    const panel = anchor?.closest(".aura-ai-panel");
    if (!panel || !popup) return;
    const fit = () => {
      popup.style.maxHeight = Math.max(0,
        panel.getBoundingClientRect().bottom - popup.getBoundingClientRect().top - 8
      ) + "px";
    };
    fit();
    const observer = typeof ResizeObserver === "function" ? new ResizeObserver(fit) : null;
    observer?.observe(panel);
    observer?.observe(anchor);
    const outside = e => {
      if (!anchor.contains(e.target)) setOpen(false);
    };
    const escape = e => {
      if (e.key === "Escape") {
        e.stopPropagation();
        setOpen(false);
        trigger.current?.focus();
      }
    };
    document.addEventListener("keydown", escape, true);
    document.addEventListener("pointerdown", outside);
    document.addEventListener("focusin", outside);
    return () => {
      observer?.disconnect();
      document.removeEventListener("keydown", escape, true);
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("focusin", outside);
    };
  }, [open]);

  const kundli = ["Kundli", Orbit, onKundli];
  const saved = ["Saved", Bookmark, onSaved];
  const notes = ["Notes", SquarePen, onNotes];
  const search = ["Search", Search, () => onAsk("Find a product")];
  const orders = ["Orders", Package, () => onAsk("Mera recent order status track karo")];
  const shortcuts = [
    ["New", Plus, onNew], ...(pandit ? [kundli, saved] : [search, orders]),
    ["Tools", PanelsTopLeft, () => setOpen(!open)], notes
  ];
  const groups = [
    ["Vedic & Spiritual Tools", PanelsTopLeft, [
      kundli, ["Guna Milan", HeartHandshake, () => onVedic("milan")],
      ["Numerology", Hash, () => onVedic("numerology")],
      ["Panchang", Calendar, () => onVedic("panchang")],
      ["Muhurat", Clock, () => onVedic("panchang")],
      ["Rudraksha 1–21", Compass, () => onVedic("rudraksha")]
    ]],
    ["Shopping Tools", ShoppingCart, [
      ["Find products", ...search.slice(1)], orders,
      ["Offers", Gift, () => onAsk("Aaj ke active discount coupon codes aur offers batao")],
      ["Certificates", ShieldCheck, () => onAsk("Rudraksha lab testing and authenticity certificate details")],
      ["Prices", Sparkles, () => onAsk("1-14 मुखी रुद्राक्ष की जानकारी और कीमत बताओ")]
    ]],
    ["Workspace", MessageCircle, [
      ...(typeof onStudy === "function" ? [["Study with Aura", GraduationCap, onStudy]] : []),
      ["History", History, onHistory], saved, notes,
      ["Human support", HeartHandshake, () => onAsk("Talk to human support")]]]
  ];
  const run = action => {
    setOpen(false);
    action();
  };
  return <div ref={root} className="aura-shortcuts">
    <div className="aura-shortcuts-row" role="group" aria-label="Chat shortcuts">
      {shortcuts.map(([label, Icon, action]) => {
        const tools = label === "Tools";
        return <button key={label} type="button" ref={tools ? trigger : undefined}
          data-active={tools && toolsActive || undefined}
          aria-expanded={tools ? open : label === "Kundli" ? birthOpen : undefined}
          onClick={tools ? action : () => run(action)}>
          <span className="aura-shortcut-glyph"><Icon size={15} aria-hidden="true"/></span><span>{label}</span>
        </button>;
      })}
    </div>
    {open && <section ref={menu} className="aura-tools-popup" aria-label="Chat tools">
      <button type="button" className="aura-tools-close" aria-label="Close tools" onClick={() => {
        setOpen(false);
        trigger.current.focus();
      }}><X size={16}/></button>
      {groups.map(([heading, Symbol, tools]) => <div key={heading}>
        <h4><Symbol size={16}/>{heading}</h4>
        <div className="aura-tools-grid">
          {tools.map(([name, Icon, action]) => <button type="button" key={name} onClick={() => run(action)}>
            <Icon size={14}/>{name}<ChevronRight size={12}/>
          </button>)}
        </div>
      </div>)}
      <AuraUsageStatsCard compact />
      <details>
        <summary>सुझाव</summary>
        {suggestions.map(({label, query}) => <button type="button" key={query} onClick={() => run(() => onAsk(query))}>{label}</button>)}
        {pandit && ["नमस्ते पंडित जी", "नमस्ते पंडित"].map((label, i) => {
          const existing = sessions.find(s => s.id !== conversationId && s.title?.includes(label));
          return <button key={label} type="button" onClick={() => run(() => existing ? onSession(existing.id) :
            onAsk(i ? "नमस्ते पंडित 🙏 मुझे वैदिक उपाय व रुद्राक्ष परामर्श चाहिए।" : "नमस्ते पंडित जी 🙏 कृपया मेरी कुंडली व जीवन का मार्गदर्शन करें।")
          )}>{label}</button>;
        })}
      </details>
    </section>}
    {pandit && !birthOpen && !toolsActive && <div className="aura-shortcuts-prefs">
      <label>Style<select aria-label="Response detail" value={prefs.responseStyle} onChange={e => onPreference({ responseStyle: e.target.value })}>
        <option value="detailed">Detailed</option><option value="balanced">Balanced</option><option value="concise">Concise</option>
      </select></label>
      <label>Chart<select aria-label="Chart format" value={prefs.chartStyle} onChange={e => onPreference({ chartStyle: e.target.value })}>
        <option value="auto">Auto</option><option value="chart">Chart + graph</option><option value="cards">Cards</option><option value="table">Table</option>
      </select></label>
    </div>}
  </div>;
}
