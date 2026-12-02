/**
 * Input sanitization helpers.
 *
 * Mongoose casting stops most NoSQL-injection, but write endpoints that
 * forward a whole req.body into $set can still be polluted with operator
 * keys ($set/$ne/...). pickFields() keeps ONLY the allowed keys with
 * plausibly-shaped values, so the database only ever sees clean input.
 */

import { isSafeImageValue } from "./imageValidation.js";

export function isPlainObject(v) {
  return v !== null && typeof v === "object" && !Array.isArray(v);
}

/**
 * Pick only whitelisted keys from `input`, coerced by `types`:
 *   types = { name: "string", price: "number", tags: "array", flags: "bool", meta: "object", ids: "string[]" }
 * Unknown keys (including $-operator keys) are dropped.
 */
export function pickFields(input, types) {
  const out = {};
  if (!isPlainObject(input)) return out;
  for (const [key, type] of Object.entries(types)) {
    if (!(key in input)) continue;
    const v = input[key];
    switch (type) {
      case "string":
        if (typeof v === "string" && v.length <= 50000) out[key] = v.trim();
        break;
      case "richText":
        if (typeof v === "string" && v.length <= 100000) out[key] = v.trim();
        break;
      case "webUrl":
        if (typeof v === "string" && v.length <= 2000) {
          const trimmed = v.trim();
          if (!trimmed || trimmed.startsWith("http://") || trimmed.startsWith("https://") || trimmed.startsWith("/")) {
            out[key] = trimmed;
          }
        }
        break;
      case "url":
        // Same allowlist as review photos: http(s) links, same-origin
        // relative paths, or data:image/* URLs restricted to a real
        // raster-image MIME allowlist (rejects e.g. image/svg+xml, which
        // can carry embedded script). See utils/imageValidation.js.
        if (isSafeImageValue(v)) out[key] = v.trim();
        break;
      case "url[]":
        // Array of image references (e.g. a product gallery), each held to
        // the same allowlist as a single "url" field, plus a sane count cap.
        if (Array.isArray(v) && v.length <= 20 && v.every((x) => isSafeImageValue(x))) {
          out[key] = v.map((x) => x.trim());
        }
        break;
      case "number":
        if (typeof v === "number" && Number.isFinite(v)) out[key] = v;
        else if (typeof v === "string" && v.trim() !== "" && Number.isFinite(Number(v))) out[key] = Number(v);
        break;
      case "bool":
        if (typeof v === "boolean") out[key] = v;
        else if (v === "true" || v === 1 || v === "1") out[key] = true;
        else if (v === "false" || v === 0 || v === "0") out[key] = false;
        break;
      case "array":
        if (Array.isArray(v) && v.length <= 200) out[key] = v;
        break;
      case "string[]":
        if (Array.isArray(v) && v.length <= 100 && v.every((x) => typeof x === "string" && x.length <= 500)) {
          out[key] = v.map((x) => x.trim());
        }
        break;
      case "object":
        if (isPlainObject(v) && JSON.stringify(v).length <= 10000) out[key] = v;
        break;
      case "nullableString":
        if (v === null || v === "") out[key] = null;
        else if (typeof v === "string" && v.length <= 5000) out[key] = v.trim();
        break;
      default:
        if (v !== undefined) out[key] = v;
    }
  }
  return out;
}

/**
 * Strips internal MongoDB fields (_id, __v) recursively from documents/arrays before returning API responses.
 */
export function removeMongoInternals(doc) {
  if (!doc) return doc;
  if (Array.isArray(doc)) return doc.map(removeMongoInternals);
  if (typeof doc !== "object" || doc instanceof Date) return doc;

  const plainObj = typeof doc.toObject === "function" ? doc.toObject() : { ...doc };
  delete plainObj._id;
  delete plainObj.__v;

  for (const key of Object.keys(plainObj)) {
    if (plainObj[key] && typeof plainObj[key] === "object" && !(plainObj[key] instanceof Date)) {
      plainObj[key] = removeMongoInternals(plainObj[key]);
    }
  }

  return plainObj;
}

/**
 * Transforms product object(s) into an explicit public DTO.
 * Excludes _id, __v, and internal/admin-only fields while preserving all public product data.
 */
export function toPublicProductDTO(doc) {
  if (!doc) return doc;
  if (Array.isArray(doc)) return doc.map(toPublicProductDTO);
  if (typeof doc !== "object" || doc instanceof Date) return doc;

  const finalId = String(doc.id || doc._id || "");
  const cleaned = removeMongoInternals(doc);

  const INTERNAL_FIELDS = [
    "_id",
    "__v",
    "autoIncrementSales",
    "lastSalesUpdateDate",
    "dailySalesMin",
    "dailySalesMax"
  ];

  for (const field of INTERNAL_FIELDS) {
    delete cleaned[field];
  }

  if (finalId) {
    cleaned.id = finalId;
  }

  const isDemoPath = (u) => typeof u === "string" && (/^\/images\/product-.*mukhi/i.test(u.trim()) || /^\/images\/product-mala/i.test(u.trim()));

  if (Array.isArray(cleaned.images)) {
    const realImages = cleaned.images.filter(u => u && typeof u === "string" && !isDemoPath(u));
    cleaned.images = realImages.length > 0 ? realImages : ["/images/placeholder.svg"];
  }
  if (cleaned.img && isDemoPath(cleaned.img)) {
    cleaned.img = (Array.isArray(cleaned.images) && cleaned.images[0]) || "/images/placeholder.svg";
  }

  if (typeof cleaned.name === "string" && /\b(bracelet|wristlet|kada|bangle)\b/i.test(cleaned.name)) {
    cleaned.category = "Bracelets";
  }

  return cleaned;
}


