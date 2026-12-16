import React, { createContext, useContext, useEffect, useState } from "react";
import { ArrowUpRight, Globe, ShoppingBag } from "lucide-react";
import { Link } from "react-router-dom";
import { auraProductMatchesRef, getAuraProductRef, parseAuraChatLink } from "../../shared/auraChatLinks.js";
import { db } from "../lib/db";
import { getOptimizedImageUrl, getProductPrimaryImage } from "../lib/imageUtils";

export const AuraLinkPreviewsReady = createContext(true);

const storeTitles = {
  "/": "Aura Rudraksha", "/shop": "Shop Rudraksha", "/categories": "Shop by Category",
  "/contact": "Contact Aura Rudraksha", "/track-order": "Track your order",
  "/vedic-tools": "Vedic tools", "/compare": "Compare Rudraksha"
};

function getPublicPreviewSource(url) {
  if (!url || url.protocol !== "https:" || url.port) return {};
  if (/^[a-z-]{2,15}\.wikipedia\.org$/.test(url.hostname) && url.pathname.startsWith("/wiki/")) {
    const article = url.pathname.slice(6);
    if (article && !article.includes("/")) {
      return { summaryUrl: `${url.origin}/api/rest_v1/page/summary/${article}` };
    }
  }
  if (["youtube.com", "www.youtube.com", "youtu.be"].includes(url.hostname)) {
    const id = url.hostname === "youtu.be" ? url.pathname.slice(1) : url.searchParams.get("v");
    if (id && /^[\w-]{11}$/.test(id)) return { image: `https://i.ytimg.com/vi/${id}/mqdefault.jpg` };
  }
  return {};
}

export function AuraChatLinkPreview({ href, label, products }) {
  const ready = useContext(AuraLinkPreviewsReady);
  const [catalogPreview, setCatalogPreview] = useState(null);
  const [sourcePreview, setSourcePreview] = useState(null);
  const link = parseAuraChatLink(href, typeof window === "undefined" ? "" : window.location.host);
  const ref = getAuraProductRef(link?.route);
  const suppliedProduct = ref ? products.find(product => auraProductMatchesRef(product, ref)) : null;
  const { summaryUrl, image: publicImage } = getPublicPreviewSource(link?.url);

  useEffect(() => {
    if (!ready || !ref || suppliedProduct) return;
    let current = true;
    db.getProductAsync(ref).then(product => {
      if (current && auraProductMatchesRef(product, ref) && db.isPublicProduct(product)) {
        setCatalogPreview({ ref, product });
      }
    }).catch(() => {});
    return () => { current = false; };
  }, [ready, ref, suppliedProduct]);

  useEffect(() => {
    if (!ready || !summaryUrl) return;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 4000);
    fetch(summaryUrl, { signal: controller.signal, credentials: "omit", redirect: "error", referrerPolicy: "no-referrer" })
      .then(response => response.ok ? response.json() : null)
      .then(summary => {
        if (!summary || controller.signal.aborted) return;
        const image = summary.thumbnail?.source;
        setSourcePreview({
          summaryUrl,
          title: typeof summary.title === "string" ? summary.title.slice(0, 160) : "",
          description: typeof summary.description === "string" ? summary.description.slice(0, 160) : "",
          image: typeof image === "string" && image.startsWith("https://upload.wikimedia.org/") ? image : ""
        });
      })
      .catch(() => {})
      .finally(() => clearTimeout(timeout));
    return () => { clearTimeout(timeout); controller.abort(); };
  }, [ready, summaryUrl]);

  if (!link) return label || href;
  const product = suppliedProduct || (catalogPreview?.ref === ref ? catalogPreview.product : null);
  const source = sourcePreview?.summaryUrl === summaryUrl ? sourcePreview : null;
  const host = link.url?.hostname || "Aura Rudraksha";
  const path = link.route?.split(/[?#]/)[0];
  const title = product?.name || source?.title || label || storeTitles[path] || (ref ? ref.replace(/[-_]/g, " ") : host);
  const price = Number(product?.price) || 0;
  const image = product ? getOptimizedImageUrl(getProductPrimaryImage(product), { width: 144, quality: 80 }) : (source?.image || publicImage);
  const body = (
    <>
      <span className="aura-chat-link-icon" aria-hidden="true">
        {image && ready ? <img src={image} alt="" loading="lazy" decoding="async" referrerPolicy="no-referrer" /> : product || ref ? <ShoppingBag size={17} /> : <Globe size={17} />}
      </span>
      <span className="aura-chat-link-details">
        <strong>{title}</strong>
        <small>{price > 0 ? `₹${price.toLocaleString("en-IN")}` : source?.description || host}</small>
      </span>
      <ArrowUpRight className="aura-chat-link-arrow" size={15} aria-hidden="true" />
    </>
  );

  if (link.route) {
    return <Link to={link.route} className="aura-chat-link-preview" onClick={() => window.dispatchEvent(new CustomEvent("aura-ai-navigate"))}>{body}</Link>;
  }
  return <a href={link.url.href} className="aura-chat-link-preview" target="_blank" rel="noopener noreferrer">{body}</a>;
}
