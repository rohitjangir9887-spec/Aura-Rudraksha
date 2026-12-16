const storeHosts = new Set([
  "aurarudraksha.bond", "www.aurarudraksha.bond",
  "aurarudraksha.com", "www.aurarudraksha.com"
]);

// Keep explicit link labels and their destinations together in both the parser and catalog filter.
export const auraChatLinkPattern = /\[[^\]\r\n]+\]\([^)\s]+\)|https?:\/\/[^\s<>"')\]]+|www\.[a-z\d.-]+(?:\/[^\s<>"')\]]*)?|\b(?:[a-z\d-]+\.)+[a-z]{2,15}\/[^\s<>"')\]]*|\/?(?:product|shop|categories|cart|checkout|wishlist|account|zodiac|panditji)\/[a-z\d_-]+/gi;
export const auraMarkdownLink = /^\[([^\]\r\n]+)\]\(([^)\s]+)\)$/;

export function parseAuraChatLink(value, currentHost = "") {
  const href = String(value || "").trim().replace(/[.,;:!?]+$/, "");
  if (!href || /[\\\u0000-\u0020]/.test(href) || href.startsWith("//")) return null;
  if (href.startsWith("/") || /^(product|shop|categories|cart|checkout|wishlist|account|zodiac|panditji)(?:\/|\?|$)/i.test(href)) {
    return { route: href.startsWith("/") ? href : `/${href}` };
  }

  const hasScheme = /^https?:\/\//i.test(href);
  if (!hasScheme && !/^(?:[a-z\d-]+\.)+[a-z]{2,15}(?:[/?#]|$)/i.test(href)) return null;
  try {
    const url = new URL(hasScheme ? href : `https://${href}`);
    if (url.username || url.password) return null;
    if (url.host === currentHost || storeHosts.has(url.host)) {
      const route = url.pathname + url.search + url.hash;
      return route.startsWith("//") ? null : { route };
    }
    return { url };
  } catch {
    return null;
  }
}

export function getAuraProductRef(route) {
  const match = /^\/product\/([^/?#]+)\/?(?:[?#]|$)/i.exec(route || "");
  if (!match) return null;
  try {
    const ref = decodeURIComponent(match[1]).toLowerCase();
    return /^[a-z0-9][a-z0-9_-]*$/.test(ref) ? ref : null;
  } catch {
    return null;
  }
}

export function getAuraLinkedProductRefs(text, currentHost = "") {
  const refs = new Set();
  for (const [token] of String(text || "").matchAll(auraChatLinkPattern)) {
    const link = parseAuraChatLink(auraMarkdownLink.exec(token)?.[2] || token, currentHost);
    const ref = getAuraProductRef(link?.route);
    if (ref) refs.add(ref);
  }
  return refs;
}

export function auraProductMatchesRef(product, ref) {
  return Boolean(ref) && [product?.id, product?._id, product?.slug].some(value => String(value || "").toLowerCase() === ref);
}

function normalizeProductText(value) {
  return String(value || "").toLowerCase()
    .replace(/[०-९]/g, digit => String(digit.charCodeAt(0) - 0x966))
    .replace(/[_–—-]+/g, " ")
    .replace(/[^\p{L}\p{M}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function beadKey(value) {
  const text = normalizeProductText(value);
  const mukhi = /(?:^|\s)([1-9]|1[0-9]|2[01])\s*(?:mukhi|मुखी)(?=\s|$)/i.exec(text);
  if (mukhi) return `mukhi-${mukhi[1]}`;
  if (/garbh gauri|गर्भ गौरी/u.test(text)) return "garbh-gauri";
  if (/gauri shankar|गौरी शंकर/u.test(text)) return "gauri-shankar";
  if (/ganesh rudraksh|गणेश रुद्राक्ष/u.test(text)) return "ganesh-rudraksha";
  return "";
}

export function selectAuraChatProducts(text, candidates = [], catalog = candidates, limit = 3) {
  if (!text) return [];
  const refs = getAuraLinkedProductRefs(text);
  const prose = ` ${normalizeProductText(String(text).replace(auraChatLinkPattern, token => auraMarkdownLink.exec(token)?.[1] || " "))} `;
  const mukhis = new Set(Array.from(prose.matchAll(/(?:^|\s)([1-9]|1[0-9]|2[01])\s*(?:mukhi|मुखी)(?=\s|$)/gi), match => `mukhi-${match[1]}`));
  const result = [];
  const seen = new Set();

  const add = (product, exact = false) => {
    if (!product) return;
    const id = String(product.id || product._id || product.slug || "");
    const key = beadKey(product.name || product.slug) || id;
    if (!id || seen.has(id) || (!exact && seen.has(key)) || result.length >= limit) return;
    result.push(product);
    seen.add(id);
    seen.add(key);
  };

  for (const ref of refs) add(catalog.find(product => auraProductMatchesRef(product, ref)), true);
  for (const product of candidates) {
    if (result.length >= limit) break;
    const name = normalizeProductText(product?.name);
    const key = beadKey(name || product?.slug);
    // Mukhi-only mentions refer to a bead. Malas, pendants and other variants need an exact name or link.
    const isVariant = /mala|bracelet|pendant|combo|pack|माला|कंगन|पेंडेंट/.test(name);
    if ((name && prose.includes(` ${name} `)) || (!isVariant && (mukhis.has(key) ||
      (key && !key.startsWith("mukhi-") && beadKey(prose) === key)))) {
      add(product);
    }
  }
  return result;
}

const recommendationCache = new WeakMap();

export function getAuraChatRecommendationCards(message, currentHost = "") {
  if (!message.products?.length) return [];
  const cached = recommendationCache.get(message);
  if (cached?.host === currentHost) return cached.products;
  const previews = [...getAuraLinkedProductRefs(message.text, currentHost)];
  const products = selectAuraChatProducts(message.text, message.products)
    .filter(product => !previews.some(ref => auraProductMatchesRef(product, ref)));
  recommendationCache.set(message, { host: currentHost, products });
  return products;
}
