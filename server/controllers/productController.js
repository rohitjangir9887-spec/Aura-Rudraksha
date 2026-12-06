import mongoose from "mongoose";
import { Product } from "../models/Product.js";
import { Media } from "../models/Media.js";
import { deleteFromPcloud } from "../services/pcloudService.js";
import { connectDB, isDbConnected, waitForDatabaseInit } from "../config/db.js";
import { pickFields, removeMongoInternals, toPublicProductDTO } from "../utils/sanitize.js";
import { isAdminUser, hasAdminRole } from "../middleware/auth.js";
import { invalidateRagCache } from "../services/ragService.js";
import { inMemoryStore } from "../data/inMemoryStore.js";
import { logAuditEvent } from "../services/auditService.js";
import { submitToIndexNow } from "../services/indexNowService.js";
import { generateProductSeoMetadata } from "../services/keywordIntelligenceService.js";
import { matchProductQuery } from "../../src/lib/searchUtils.js";
import { clearSettingsCache } from "./settingController.js";
import {
  invalidateSeoProductCache,
  stripSeoSlugMarketingModifiers,
  matchProductFromCatalog,
  pickBestProductCandidate,
  slugifyProductName,
  isProductSlugHealthy,
  buildHealthyProductSlug
} from "../services/seoService.js";

function getEffectiveOrderValue(p, layoutIndexMap = null) {
  if (!p) return Number.MAX_SAFE_INTEGER;
  const hOrder = Number(p.homeOrder);
  const sOrder = Number(p.sortOrder);
  const dOrder = Number(p.displayOrder);
  if (!isNaN(hOrder) && hOrder > 0) return hOrder;
  if (!isNaN(sOrder) && sOrder > 0) return sOrder;
  if (!isNaN(dOrder) && dOrder > 0) return dOrder;
  if (layoutIndexMap) {
    const pid = String(p.id || p._id || "");
    if (pid && layoutIndexMap.has(pid)) {
      return layoutIndexMap.get(pid) + 1;
    }
  }
  return Number.MAX_SAFE_INTEGER;
}

function sortProductsByAdminSequence(products = [], layoutIds = []) {
  if (!Array.isArray(products)) return [];
  const layoutIndexMap = Array.isArray(layoutIds) && layoutIds.length > 0
    ? new Map(layoutIds.map((id, idx) => [String(id), idx]))
    : null;

  return [...products].sort((a, b) => {
    const orderA = getEffectiveOrderValue(a, layoutIndexMap);
    const orderB = getEffectiveOrderValue(b, layoutIndexMap);
    if (orderA !== orderB) return orderA - orderB;

    if (layoutIndexMap) {
      const idxA = layoutIndexMap.has(String(a?.id || a?._id || "")) ? layoutIndexMap.get(String(a?.id || a?._id || "")) : Number.MAX_SAFE_INTEGER;
      const idxB = layoutIndexMap.has(String(b?.id || b?._id || "")) ? layoutIndexMap.get(String(b?.id || b?._id || "")) : Number.MAX_SAFE_INTEGER;
      if (idxA !== idxB) return idxA - idxB;
    }

    const timeA = a?.createdAt ? new Date(a.createdAt).getTime() : 0;
    const timeB = b?.createdAt ? new Date(b.createdAt).getTime() : 0;
    if (timeA !== timeB && !isNaN(timeA) && !isNaN(timeB)) return timeB - timeA;
    return String(a?.id || "").localeCompare(String(b?.id || ""), undefined, { numeric: true });
  });
}

function applySearchQueryFilter(items = [], rawSearch = "") {
  const q = String(rawSearch || "").trim();
  if (!q) return items;
  return items
    .map((p) => ({ product: p, score: matchProductQuery(p, q) }))
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score)
    .map((entry) => entry.product);
}

const PRODUCT_FIELDS = {
  id: "string", name: "string", slug: "string", price: "number",
  comparePrice: "number", mrp: "number", discount: "number", discountPercent: "number",
  description: "richText", category: "string", subCategory: "string", images: "url[]", img: "url",
  stock: "number", status: "string", tags: "string[]", keywords: "string[]", searchKeywords: "string[]",
  highlight: "string", badge: "string", homeBadge: "string", showOnHome: "bool", homeOrder: "number",
  displayOrder: "number", sortOrder: "number", productType: "string", isRudraksha: "bool",
  material: "string", netWeight: "string", purity: "string", sanctification: "string",
  usageGuide: "string", hasCertificate: "bool",
  isPopular: "bool", rating: "number", reviews: "number", reviewCount: "number",
  totalSold: "string", salesCount: "number", timesPurchased: "number", autoIncrementSales: "bool",
  lastSalesUpdateDate: "string", dailySalesMin: "number", dailySalesMax: "number",
  customOffer: "object", origin: "string", hasIndonesianVariant: "bool",
  indonesianTitle: "string", indonesianPrice: "number", indonesianMrp: "number",
  indonesianStock: "number", indonesianImages: "url[]", indonesianImg: "url",
  indonesianSize: "string", indonesianHighlight: "string",
  mukhi: "string", rulingPlanet: "string", deity: "string",
  zodiac: "string[]", metaTitle: "string", metaDescription: "string", freeShipping: "bool", shippingFee: "number",
  variants: "array", sizes: "array"
};

/**
 * Daily sales helper - automatically increments product total sales count
 * without mutating or reverting any admin-configured product details
 */
export async function applyDailySalesIncrement(products = []) {
  if (!Array.isArray(products) || products.length === 0) return products;
  const todayStr = new Date().toISOString().split("T")[0];
  const bulkOps = [];
  let updatedAny = false;

  const result = products.map(p => {
    if (!p) return p;
    // Only auto-increment sales if admin explicitly enabled autoIncrementSales on this product
    if (p.autoIncrementSales !== true) return p;

    const curCount = Number(p.salesCount) || (p.totalSold ? parseInt(String(p.totalSold).replace(/\D/g, ""), 10) || 0 : 0);
    const lastDate = p.lastSalesUpdateDate || "";

    if (lastDate !== todayStr || curCount === 0) {
      const minInc = Number(p.dailySalesMin) || 1;
      const maxInc = Number(p.dailySalesMax) || 6;
      const dailyInc = Math.floor(Math.random() * (maxInc - minInc + 1)) + minInc;
      const baseCount = curCount > 0 ? curCount : 150;
      const newCount = baseCount + dailyInc;
      const formattedTotalSold = `${newCount.toLocaleString("en-IN")}+ Sold`;

      updatedAny = true;
      const cleanId = String(p.id || p._id || "").trim();
      const isMongoId = /^[0-9a-fA-F]{24}$/.test(cleanId) || (p._id && /^[0-9a-fA-F]{24}$/.test(String(p._id)));
      if (cleanId) {
        bulkOps.push({
          updateOne: {
            filter: {
              $or: [
                { id: cleanId },
                ...(p.id ? [{ id: String(p.id) }] : []),
                ...(p.slug ? [{ slug: String(p.slug) }] : []),
                ...(isMongoId ? [{ _id: p._id || cleanId }] : [])
              ]
            },
            update: {
              $set: {
                salesCount: newCount,
                timesPurchased: newCount,
                totalSold: formattedTotalSold,
                lastSalesUpdateDate: todayStr
              }
            }
          }
        });
      }

      return {
        ...p,
        salesCount: newCount,
        timesPurchased: newCount,
        totalSold: formattedTotalSold,
        lastSalesUpdateDate: todayStr
      };
    }
    return p;
  });

  if (updatedAny && isDbConnected() && bulkOps.length > 0) {
    Product.bulkWrite(bulkOps).catch(err => console.warn("[Daily Sales Sync Notice]:", err?.message));
  }
  return result;
}

/**
 * Check if the current request is from an authenticated admin
 */
async function checkIsAdmin(req) {
  if (!req.user) return false;
  try {
    const { isInitialAdmin } = isAdminUser(req.user);
    if (isInitialAdmin) return true;
    if (req.user.authUserId) {
      const hasRole = await hasAdminRole(req.user.authUserId);
      if (hasRole) return true;
    }
  } catch (_) {}
  return false;
}

/**
 * Normalize and validate status values
 * Allowed normalized values: "Published", "Draft"
 */
function normalizeProductStatus(rawStatus, defaultStatus = "Published") {
  if (!rawStatus || typeof rawStatus !== "string") return defaultStatus;
  const s = rawStatus.trim().toLowerCase();
  if (s === "published" || s === "active") return "Published";
  if (s === "draft" || s === "inactive" || s === "archived") return "Draft";
  return defaultStatus;
}

// Fast in-memory cache for public products list
let publicProductsCache = null;
let publicProductsCacheExpiry = 0;

export function invalidateProductCache() {
  publicProductsCache = null;
  publicProductsCacheExpiry = 0;
  try {
    invalidateSeoProductCache();
  } catch (_) {}
}

export async function ensureHealthyCatalogSlugs(products = []) {
  if (!Array.isArray(products) || products.length === 0) return products;
  const usedSlugs = new Set();
  const bulkOps = [];

  const healed = products.map((p) => {
    if (!p || typeof p !== "object") return p;
    const currentSlug = String(p.slug || "").trim().toLowerCase();
    const nextSlug = buildHealthyProductSlug(p, usedSlugs);
    if (nextSlug && nextSlug !== currentSlug) {
      const filter = p._id
        ? { _id: p._id }
        : p.id
        ? { id: String(p.id) }
        : null;
      if (filter) {
        bulkOps.push({
          updateOne: {
            filter,
            update: { $set: { slug: nextSlug } }
          }
        });
      }
      return { ...p, slug: nextSlug };
    }
    return p;
  });

  if (bulkOps.length > 0 && isDbConnected()) {
    Product.bulkWrite(bulkOps).catch((err) =>
      console.warn("[Slug Auto-Heal Notice]:", err?.message)
    );
  }
  return healed;
}

export function getPublicCatalog(req, res, next) {
  return getProducts(req, res, next, true);
}

export async function getProducts(req, res, next, publicCatalog = false) {
  const canCacheAtEdge = publicCatalog && Object.keys(req.query).length === 0
    && !/no-cache|no-store|max-age=0/i.test(req.headers["cache-control"] || "")
    && !/no-cache/i.test(req.headers.pragma || "");

  function sendPublicCatalog(data) {
    if (canCacheAtEdge) {
      res.setHeader("Cache-Control", "public, max-age=0, must-revalidate");
      res.setHeader("CDN-Cache-Control", "public, s-maxage=15, stale-while-revalidate=15");
    }
    return res.json({ success: true, data, count: data.length });
  }

  try {
    const isAdmin = !publicCatalog && await checkIsAdmin(req);
    const isNoCache = Boolean(
      req.query._t || 
      req.query.nocache || 
      req.headers["cache-control"]?.includes("no-cache") || 
      req.headers["pragma"]?.includes("no-cache")
    );

    const searchQuery = String(req.query.q || req.query.search || "").trim();

    if (publicCatalog || isAdmin || isNoCache || searchQuery) {
      res.setHeader("Cache-Control", "no-cache, no-store, must-revalidate, max-age=0");
    } else {
      res.setHeader("Cache-Control", "no-cache, must-revalidate");
    }

    const canUseLocalCache = !isAdmin && !isNoCache && !searchQuery && !req.query.status && !req.query.category;
    if (canUseLocalCache && publicProductsCache && Date.now() < publicProductsCacheExpiry) {
      return sendPublicCatalog(publicProductsCache);
    }

    if (!isDbConnected()) {
      await Promise.race([
        connectDB().catch(() => false),
        new Promise(resolve => setTimeout(resolve, 1500))
      ]);
    }

    if (!isDbConnected()) {
      if (inMemoryStore.isProductsSyncedFromDb && Array.isArray(inMemoryStore.products)) {
        const publicItems = applySearchQueryFilter(toPublicProductDTO(inMemoryStore.products), searchQuery);
        return res.json({
          success: true,
          data: publicItems,
          count: publicItems.length,
          isSyncedCache: true
        });
      }
      return res.status(503).json({
        success: false,
        databaseUnavailable: true,
        error: "Database unavailable",
        message: "Live store catalog is temporarily reconnecting. Please retry in a moment."
      });
    }

    await waitForDatabaseInit(2500);

    let filter = {};

    if (isAdmin) {
      if (req.query.status) {
        const queryStatus = String(req.query.status).trim();
        if (queryStatus.toLowerCase() === "draft") {
          filter.status = { $in: ["Draft", "draft", "Inactive", "inactive"] };
        } else if (queryStatus.toLowerCase() === "published" || queryStatus.toLowerCase() === "active") {
          filter.status = { $in: ["Published", "published", "Active", "active"] };
        } else {
          filter.status = queryStatus;
        }
      }
    } else {
      filter = {
        $and: [
          {
            $or: [
              { status: { $in: ["Published", "published", "Active", "active"] } },
              { status: { $exists: false } },
              { status: null },
              { status: "" }
            ]
          },
          {
            status: { $nin: ["Draft", "draft", "Inactive", "inactive", "Archived", "archived"] }
          }
        ]
      };
    }

    const rawProducts = await Product.find(filter).lean();
    let liveLayoutIds = [];
    try {
      const { Setting } = await import("../models/Setting.js");
      const settingDoc = await Setting.findOne({ id: "STORE_SETTINGS" }).select("homeProductLayout").lean();
      if (Array.isArray(settingDoc?.homeProductLayout?.live)) {
        liveLayoutIds = settingDoc.homeProductLayout.live.map(String);
      }
    } catch (_) {}

    const sortedProducts = sortProductsByAdminSequence(rawProducts, liveLayoutIds);
    const products = await ensureHealthyCatalogSlugs(sortedProducts);
    if (Array.isArray(products) && products.length > 0 && !isAdmin && !req.query.status && !req.query.category) {
      inMemoryStore.products = products;
      inMemoryStore.isProductsSyncedFromDb = true;
    }
    const productsWithUpdatedSales = await applyDailySalesIncrement(products);
    const sanitizedProducts = toPublicProductDTO(productsWithUpdatedSales);

    if (!isAdmin && !isNoCache && !req.query.status && !req.query.category && !searchQuery && sanitizedProducts.length > 0) {
      publicProductsCache = sanitizedProducts;
      publicProductsCacheExpiry = Date.now() + 3000;
    }

    return sendPublicCatalog(applySearchQueryFilter(sanitizedProducts, searchQuery));
  } catch (err) {
    console.warn("Notice in getProducts:", err.message);
    const searchQuery = String(req.query.q || req.query.search || "").trim();
    if (inMemoryStore.isProductsSyncedFromDb && Array.isArray(inMemoryStore.products)) {
      const publicFallback = applySearchQueryFilter(toPublicProductDTO(inMemoryStore.products), searchQuery);
      return res.json({
        success: true,
        data: publicFallback,
        count: publicFallback.length,
        isSyncedCache: true
      });
    }
    return res.status(503).json({
      success: false,
      databaseUnavailable: true,
      error: "Database unavailable",
      message: "Live store catalog is temporarily unavailable."
    });
  }
}

export async function getProductById(req, res, next) {
  try {
    const { id } = req.params;
    let cleanId = String(id || "").trim();
    try {
      cleanId = decodeURIComponent(cleanId);
    } catch (_) {}

    const cleanTarget = cleanId.toLowerCase();
    const slugTarget = cleanTarget.replace(/^\/+|\/+$/g, "");
    const strippedTarget = stripSeoSlugMarketingModifiers(slugTarget);

    res.setHeader("Cache-Control", "no-cache, must-revalidate");

    const isAdmin = await checkIsAdmin(req);
    if (!isAdmin && publicProductsCache && Date.now() < publicProductsCacheExpiry) {
      const cachedMatch =
        matchProductFromCatalog(publicProductsCache, cleanTarget) ||
        matchProductFromCatalog(publicProductsCache, strippedTarget);
      if (cachedMatch) {
        return res.json({ success: true, data: cachedMatch });
      }
    }

    if (!isDbConnected()) {
      await Promise.race([
        connectDB().catch(() => false),
        new Promise(resolve => setTimeout(resolve, 1500))
      ]);
    }

    if (!isDbConnected()) {
      if (inMemoryStore.isProductsSyncedFromDb && Array.isArray(inMemoryStore.products)) {
        const product =
          matchProductFromCatalog(inMemoryStore.products, cleanTarget) ||
          matchProductFromCatalog(inMemoryStore.products, strippedTarget);
        if (product) {
          return res.json({ success: true, data: toPublicProductDTO(product), isSyncedCache: true });
        }
        return res.status(404).json({ success: false, message: "Product not found" });
      }
      return res.status(503).json({
        success: false,
        databaseUnavailable: true,
        error: "Database unavailable",
        message: "Live store catalog is temporarily reconnecting."
      });
    }

    const isMongoId = /^[0-9a-fA-F]{24}$/.test(cleanId) || /^[0-9a-fA-F]{24}$/.test(strippedTarget);
    const mongoIdToUse = /^[0-9a-fA-F]{24}$/.test(cleanId) ? cleanId : strippedTarget;

    const escapeForRegex = (str) => String(str).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const publicFilter = !isAdmin
      ? { status: { $nin: ["Draft", "draft", "Inactive", "inactive", "Archived", "archived"] } }
      : {};

    let candidates = await Product.find({
      ...publicFilter,
      $or: [
        { id: cleanId },
        { id: strippedTarget },
        { slug: cleanId },
        { slug: slugTarget },
        { slug: strippedTarget },
        { slug: { $regex: new RegExp(`^${escapeForRegex(slugTarget)}$`, "i") } },
        ...(strippedTarget ? [{ slug: { $regex: new RegExp(`^${escapeForRegex(strippedTarget)}$`, "i") } }] : []),
        ...(isMongoId ? [{ _id: mongoIdToUse }] : [])
      ]
    }).limit(20).lean();

    let product = pickBestProductCandidate(candidates, slugTarget, strippedTarget);

    if (!product) {
      const rawAllProds = await Product.find(publicFilter).lean();
      const allProds = await ensureHealthyCatalogSlugs(rawAllProds);
      product =
        matchProductFromCatalog(allProds, cleanTarget) ||
        matchProductFromCatalog(allProds, strippedTarget);
    }

    if (!product) {
      return res.status(404).json({ success: false, message: "Product not found" });
    }

    if (!isAdmin) {
      const currentStatus = (product.status || "Published").toLowerCase();
      if (currentStatus === "draft" || currentStatus === "inactive" || currentStatus === "archived") {
        return res.status(404).json({ success: false, message: "Product not found" });
      }
    }

    return res.json({ success: true, data: toPublicProductDTO(product) });
  } catch (err) {
    console.warn("Error in getProductById:", err.message);
    res.setHeader("Cache-Control", "no-cache, no-store, must-revalidate");
    return res.status(503).json({
      success: false,
      databaseUnavailable: true,
      error: "Database unavailable",
      message: "Database is temporarily unavailable."
    });
  }
}

function extractStringValue(item) {
  if (item === null || item === undefined) return "";
  if (typeof item === "string") return item.trim();
  if (typeof item === "number" || typeof item === "boolean") return String(item);
  if (typeof item === "object") {
    const val = item.keyword ?? item.term ?? item.text ?? item.value ?? item.name ?? item.tag ?? "";
    if (typeof val === "string") return val.trim();
    if (typeof val === "number") return String(val);
  }
  return "";
}

function normalizeArrayField(val) {
  if (Array.isArray(val)) {
    return val.map(item => extractStringValue(item)).filter(Boolean);
  }
  if (typeof val === "string" && val.trim()) {
    return val.split(/[,;\n]+/).map(s => s.trim()).filter(Boolean);
  }
  if (typeof val === "object" && val !== null) {
    const str = extractStringValue(val);
    return str ? [str] : [];
  }
  return [];
}

export async function createProduct(req, res, next) {
  try {
    const rawBody = { ...req.body };
    if (rawBody.tags !== undefined) rawBody.tags = normalizeArrayField(rawBody.tags);
    if (rawBody.keywords !== undefined) rawBody.keywords = normalizeArrayField(rawBody.keywords);
    if (rawBody.searchKeywords !== undefined) rawBody.searchKeywords = normalizeArrayField(rawBody.searchKeywords);
    if (rawBody.zodiac !== undefined) rawBody.zodiac = normalizeArrayField(rawBody.zodiac);

    const data = pickFields(rawBody, PRODUCT_FIELDS);
    if (!data.name || data.price === undefined) {
      return res.status(400).json({ success: false, message: "Name and Price are required" });
    }

    if (!isDbConnected()) {
      return res.status(503).json({
        success: false,
        databaseUnavailable: true,
        error: "Database unavailable",
        message: "Cannot create product while database is disconnected."
      });
    }

    const id = data.id || Date.now().toString();
    const cleanId = String(id).trim();
    const normalizedStatus = normalizeProductStatus(data.status, "Published");
    let computedSlug = buildHealthyProductSlug({ ...data, id: cleanId });

    // Prevent slug collision with any other product in MongoDB
    const slugCollision = await Product.findOne({
      id: { $ne: cleanId },
      slug: computedSlug
    }).select("_id id slug").lean();
    if (slugCollision) {
      const suffix = slugifyProductName(cleanId) || Date.now().toString().slice(-5);
      computedSlug = `${computedSlug}-${suffix}`;
    }

    const salesCountNum = Number(data.salesCount ?? data.timesPurchased) || (data.totalSold ? parseInt(String(data.totalSold).replace(/\D/g, ""), 10) || 0 : 0);
    const totalSoldStr = data.totalSold !== undefined && String(data.totalSold).trim() ? String(data.totalSold).trim() : (salesCountNum > 0 ? `${salesCountNum}+ Sold` : "");

    // Deterministic SEO Intelligence auto-generation for new products
    const autoSeo = generateProductSeoMetadata({ ...data, name: data.name, slug: computedSlug });

    const rawKeywords = Array.isArray(data.keywords) && data.keywords.length > 0
      ? data.keywords
      : (Array.isArray(data.searchKeywords) && data.searchKeywords.length > 0 ? data.searchKeywords : autoSeo.keywords);

    const isRudrakshaDetected = data.isRudraksha !== undefined 
      ? Boolean(data.isRudraksha) 
      : (/rudraksha|mukhi|gauri\s*shankar|garbh\s*gauri/i.test(data.name || "") && !/spatika|sphatik|karungali|crystal|parad/i.test(data.name || ""));
    const hasCertificateDetected = data.hasCertificate !== undefined 
      ? Boolean(data.hasCertificate) 
      : false;

    const explicitOrder = Number(data.homeOrder) > 0
      ? Number(data.homeOrder)
      : Number(data.sortOrder) > 0
      ? Number(data.sortOrder)
      : Number(data.displayOrder) > 0
      ? Number(data.displayOrder)
      : 0;

    const productPayload = {
      ...data,
      id: cleanId,
      slug: computedSlug,
      status: normalizedStatus,
      isRudraksha: isRudrakshaDetected,
      hasCertificate: hasCertificateDetected,
      productType: data.productType || (isRudrakshaDetected ? "rudraksha" : "general"),
      showOnHome: data.showOnHome !== undefined ? Boolean(data.showOnHome) : true,
      homeOrder: explicitOrder,
      sortOrder: explicitOrder,
      displayOrder: explicitOrder,
      isPopular: data.isPopular !== undefined ? Boolean(data.isPopular) : true,
      homeBadge: data.homeBadge || data.badge || "New Arrival",
      badge: data.badge || data.homeBadge || "New Arrival",
      variants: Array.isArray(data.variants) ? data.variants : [],
      sizes: Array.isArray(data.sizes) ? data.sizes : [],
      tags: Array.isArray(data.tags) && data.tags.length > 0 ? data.tags : (isRudrakshaDetected ? autoSeo.tags : autoSeo.tags.filter(t => !t.toLowerCase().includes("rudraksha") && !t.toLowerCase().includes("lab certified"))),
      keywords: rawKeywords,
      searchKeywords: rawKeywords,
      metaTitle: data.metaTitle || autoSeo.metaTitle,
      metaDescription: data.metaDescription || autoSeo.metaDescription,
      deity: data.deity || autoSeo.deity || "",
      rulingPlanet: data.rulingPlanet || autoSeo.rulingPlanet || "",
      mrp: data.mrp || data.comparePrice || data.price,
      comparePrice: data.comparePrice || data.mrp || data.price,
      images: Array.isArray(data.images) && data.images.length > 0 ? data.images : (data.img ? [data.img] : ["/images/placeholder.svg"]),
      img: (Array.isArray(data.images) && data.images[0]) || data.img || "/images/placeholder.svg",
      stock: data.stock !== undefined ? Number(data.stock) : 25,
      rating: Number(data.rating) || 4.9,
      reviews: Number(data.reviews || data.reviewCount) || 12,
      totalSold: totalSoldStr,
      salesCount: salesCountNum,
      timesPurchased: salesCountNum,
      autoIncrementSales: false,
      lastSalesUpdateDate: data.lastSalesUpdateDate || new Date().toISOString().split("T")[0],
      dailySalesMin: 0,
      dailySalesMax: 0
    };

    const isMongoId = /^[0-9a-fA-F]{24}$/.test(cleanId);
    const created = await Product.findOneAndUpdate(
      { 
        $or: [
          { id: cleanId },
          ...(isMongoId ? [{ _id: cleanId }] : [])
        ]
      },
      { $set: productPayload },
      { upsert: true, returnDocument: "after", setDefaultsOnInsert: true }
    );
    if (created && inMemoryStore.products && Array.isArray(inMemoryStore.products)) {
      const freshDoc = created.toObject ? created.toObject() : created;
      const exIdx = inMemoryStore.products.findIndex(p => String(p.id) === cleanId || (created._id && String(p._id) === String(created._id)));
      if (exIdx >= 0) inMemoryStore.products[exIdx] = freshDoc;
      else inMemoryStore.products.unshift(freshDoc);
    }

    // If Home Product Layout is active in Settings and showOnHome is enabled, insert new product ID at its homeOrder position (or end if unset)
    if (productPayload.showOnHome !== false) {
      try {
        const { Setting } = await import("../models/Setting.js");
        const settingDoc = await Setting.findOne({ id: "STORE_SETTINGS" }).lean();
        if (settingDoc?.homeProductLayout) {
          const liveArr = Array.isArray(settingDoc.homeProductLayout.live) ? settingDoc.homeProductLayout.live.map(String) : [];
          const draftArr = Array.isArray(settingDoc.homeProductLayout.draft) ? settingDoc.homeProductLayout.draft.map(String) : [];
          const filteredLive = liveArr.filter(x => x !== cleanId);
          const filteredDraft = draftArr.filter(x => x !== cleanId);
          const insertIdx = explicitOrder > 0 ? Math.max(0, Math.min(explicitOrder - 1, filteredLive.length)) : filteredLive.length;
          filteredLive.splice(insertIdx, 0, cleanId);
          filteredDraft.splice(Math.min(insertIdx, filteredDraft.length), 0, cleanId);
          await Setting.updateOne(
            { id: "STORE_SETTINGS" },
            { $set: { "homeProductLayout.live": filteredLive, "homeProductLayout.draft": filteredDraft } }
          );
          clearSettingsCache();
        }
      } catch (_) {}
    }

    invalidateRagCache();
    invalidateProductCache();

    await logAuditEvent({
      actor: req.user?.email || "admin",
      actorRole: "admin",
      action: "PRODUCT_CREATED",
      entityType: "Product",
      entityId: String(id),
      newState: created,
      req
    });

    submitToIndexNow([`/product/${created.slug || created.id}`, "/sitemap.xml"], req).catch(() => {});
    res.setHeader("Cache-Control", "no-cache, no-store, must-revalidate");
    return res.status(201).json({ success: true, data: toPublicProductDTO(created) });
  } catch (err) {
    next(err);
  }
}

export async function updateProduct(req, res, next) {
  try {
    const { id } = req.params;
    const rawBody = { ...req.body };
    if (rawBody.tags !== undefined) rawBody.tags = normalizeArrayField(rawBody.tags);
    if (rawBody.keywords !== undefined) rawBody.keywords = normalizeArrayField(rawBody.keywords);
    if (rawBody.searchKeywords !== undefined) rawBody.searchKeywords = normalizeArrayField(rawBody.searchKeywords);
    if (rawBody.zodiac !== undefined) rawBody.zodiac = normalizeArrayField(rawBody.zodiac);

    const data = pickFields(rawBody, PRODUCT_FIELDS);

    if (!isDbConnected()) {
      return res.status(503).json({
        success: false,
        databaseUnavailable: true,
        error: "Database unavailable",
        message: "Cannot update product while database is disconnected."
      });
    }

    const cleanId = String(id).trim();
    const isMongoId = /^[0-9a-fA-F]{24}$/.test(cleanId);
    const numericIdFilter = /^\d+$/.test(cleanId) ? [{ id: Number(cleanId) }] : [];

    const oldProduct = await Product.findOne({
      $or: [
        { id: cleanId },
        ...numericIdFilter,
        { slug: cleanId },
        ...(isMongoId ? [{ _id: cleanId }] : [])
      ]
    }).lean();

    const mergedCandidate = { ...(oldProduct || {}), ...data, id: String(oldProduct?.id || id) };
    const updatePayload = { ...data, id: String(oldProduct?.id || id) };

    const nameChanged = Boolean(
      data.name &&
      oldProduct?.name &&
      String(data.name).trim().toLowerCase() !== String(oldProduct.name).trim().toLowerCase()
    );
    const slugUnchangedFromOld = !data.slug || (oldProduct?.slug && String(data.slug).trim() === String(oldProduct.slug).trim());

    if (nameChanged && slugUnchangedFromOld) {
      updatePayload.slug = slugifyProductName(data.name);
    } else if (!isProductSlugHealthy({ ...mergedCandidate, slug: updatePayload.slug || oldProduct?.slug })) {
      updatePayload.slug = buildHealthyProductSlug({ ...mergedCandidate, slug: "" });
    } else if (data.name && !updatePayload.slug && !oldProduct?.slug) {
      updatePayload.slug = slugifyProductName(data.name);
    }

    if (updatePayload.slug && oldProduct?._id) {
      const collision = await Product.findOne({
        _id: { $ne: oldProduct._id },
        slug: updatePayload.slug
      }).select("_id id slug").lean();
      if (collision) {
        const suffix = slugifyProductName(updatePayload.id);
        updatePayload.slug = suffix && !updatePayload.slug.endsWith(`-${suffix}`)
          ? `${updatePayload.slug}-${suffix}`
          : `${updatePayload.slug}-${Date.now().toString().slice(-4)}`;
      }
    }

    if (data.tags !== undefined) updatePayload.tags = Array.isArray(data.tags) ? data.tags : [];
    if (data.keywords !== undefined) {
      updatePayload.keywords = Array.isArray(data.keywords) ? data.keywords : [];
      updatePayload.searchKeywords = updatePayload.keywords;
    }
    if (data.status !== undefined) {
      updatePayload.status = normalizeProductStatus(data.status, "Published");
    }
    if (data.mrp) updatePayload.comparePrice = data.mrp;
    if (data.comparePrice) updatePayload.mrp = data.comparePrice;
    if (Array.isArray(data.images) && data.images.length > 0) {
      updatePayload.img = data.images[0];
    }
    if (data.salesCount !== undefined && Number(data.salesCount) >= 0) {
      updatePayload.salesCount = Number(data.salesCount);
      updatePayload.timesPurchased = Number(data.salesCount);
      updatePayload.totalSold = `${updatePayload.salesCount}+ Sold`;
      updatePayload.lastSalesUpdateDate = new Date().toISOString().split("T")[0];
    } else if (data.timesPurchased !== undefined && Number(data.timesPurchased) >= 0) {
      updatePayload.salesCount = Number(data.timesPurchased);
      updatePayload.timesPurchased = Number(data.timesPurchased);
      updatePayload.totalSold = `${updatePayload.salesCount}+ Sold`;
      updatePayload.lastSalesUpdateDate = new Date().toISOString().split("T")[0];
    } else if (data.totalSold !== undefined) {
      updatePayload.totalSold = String(data.totalSold).trim();
      const extractedCount = parseInt(String(data.totalSold).replace(/\D/g, ""), 10);
      if (!isNaN(extractedCount) && extractedCount > 0) {
        updatePayload.salesCount = extractedCount;
        updatePayload.timesPurchased = extractedCount;
      }
      updatePayload.lastSalesUpdateDate = new Date().toISOString().split("T")[0];
    }
    if (data.autoIncrementSales !== undefined) {
      updatePayload.autoIncrementSales = !!data.autoIncrementSales;
    }
    if (data.dailySalesMin !== undefined) {
      updatePayload.dailySalesMin = Number(data.dailySalesMin) || 1;
    }
    if (data.dailySalesMax !== undefined) {
      updatePayload.dailySalesMax = Number(data.dailySalesMax) || 10;
    }
    if (data.variants !== undefined) {
      updatePayload.variants = Array.isArray(data.variants) ? data.variants : [];
    }
    if (data.sizes !== undefined) {
      updatePayload.sizes = Array.isArray(data.sizes) ? data.sizes : [];
    }
    if (data.homeOrder !== undefined || data.sortOrder !== undefined || data.displayOrder !== undefined) {
      const nextOrder = data.homeOrder !== undefined
        ? Math.max(0, Number(data.homeOrder) || 0)
        : data.sortOrder !== undefined
        ? Math.max(0, Number(data.sortOrder) || 0)
        : Math.max(0, Number(data.displayOrder) || 0);
      updatePayload.homeOrder = nextOrder;
      updatePayload.sortOrder = nextOrder;
      updatePayload.displayOrder = nextOrder;
    }

    updatePayload.updatedAt = new Date().toISOString();

    let updated = await Product.findOneAndUpdate(
      oldProduct?._id
        ? { _id: oldProduct._id }
        : {
            $or: [
              { id: cleanId },
              ...numericIdFilter,
              { slug: cleanId },
              ...(isMongoId ? [{ _id: cleanId }] : [])
            ]
          },
      { $set: updatePayload },
      { returnDocument: "after" }
    );
    if (!updated) {
      return res.status(404).json({ success: false, message: "Product not found" });
    }
    if (updated && inMemoryStore.products && Array.isArray(inMemoryStore.products)) {
      const freshDoc = updated.toObject ? updated.toObject() : updated;
      const exIdx = inMemoryStore.products.findIndex(p => String(p.id) === String(updated.id) || (updated._id && String(p._id) === String(updated._id)));
      if (exIdx >= 0) inMemoryStore.products[exIdx] = freshDoc;
      else inMemoryStore.products.unshift(freshDoc);
    }

    // If order or showOnHome changed, keep Setting.homeProductLayout synchronized
    if (updatePayload.homeOrder !== undefined || updatePayload.showOnHome !== undefined) {
      try {
        const { Setting } = await import("../models/Setting.js");
        const settingDoc = await Setting.findOne({ id: "STORE_SETTINGS" }).lean();
        if (settingDoc?.homeProductLayout) {
          const prodIdStr = String(updated.id || cleanId);
          let liveArr = Array.isArray(settingDoc.homeProductLayout.live) ? settingDoc.homeProductLayout.live.map(String) : [];
          let draftArr = Array.isArray(settingDoc.homeProductLayout.draft) ? settingDoc.homeProductLayout.draft.map(String) : [];
          liveArr = liveArr.filter(x => x !== prodIdStr && x !== cleanId);
          draftArr = draftArr.filter(x => x !== prodIdStr && x !== cleanId);
          if (updated.showOnHome !== false) {
            const targetOrder = Number(updated.homeOrder);
            const targetIdx = targetOrder > 0 ? Math.max(0, Math.min(targetOrder - 1, liveArr.length)) : liveArr.length;
            liveArr.splice(targetIdx, 0, prodIdStr);
            draftArr.splice(Math.min(targetIdx, draftArr.length), 0, prodIdStr);
          }
          await Setting.updateOne(
            { id: "STORE_SETTINGS" },
            { $set: { "homeProductLayout.live": liveArr, "homeProductLayout.draft": draftArr } }
          );
          clearSettingsCache();
        }
      } catch (_) {}
    }

    invalidateRagCache();
    invalidateProductCache();

    // Check for removed images to cleanup after successful product update
    if (oldProduct && Array.isArray(oldProduct.images) && Array.isArray(updatePayload.images)) {
      const removedImages = oldProduct.images.filter(img => !updatePayload.images.includes(img));
      if (removedImages.length > 0) {
        // Trigger async cleanup
        import('../models/Media.js').then(({ Media }) => {
          removedImages.forEach(async (imgUrl) => {
             try {
                // Determine provider based on url and delete
                const media = await Media.findOne({ $or: [{ readURL: imgUrl }, { url: imgUrl }] });
                if (media && media.provider === "imagekit" && media.fileId) {
                   const { deleteFromImagekit } = await import('../services/imagekitService.js');
                   const delRes = await deleteFromImagekit(media.fileId);
                   if (!delRes.success && (!delRes.message || (!delRes.message.includes("404") && !delRes.message.includes("not found")))) {
                       media.reconciliationState = 'failed_delete';
                       await media.save();
                   } else {
                       await Media.deleteOne({ _id: media._id });
                   }
                } else if (media && media.provider === "pcloud" && media.fileId) {
                   const { deleteFromPcloud } = await import('../services/pcloudService.js');
                   const delRes = await deleteFromPcloud(media.fileId);
                   if (!delRes.success && (!delRes.message || (!delRes.message.includes("404") && !delRes.message.includes("not found")))) {
                       media.reconciliationState = 'failed_delete';
                       await media.save();
                   } else {
                       await Media.deleteOne({ _id: media._id });
                   }
                } else if (media) {
                   await Media.deleteOne({ _id: media._id });
                }
             } catch (cleanupErr) {
                 console.warn("Image cleanup error:", cleanupErr);
             }
          });
        }).catch(err => console.warn("Failed to load Media module for cleanup", err));
      }
    }

    await logAuditEvent({
      actor: req.user?.email || "admin",
      actorRole: "admin",
      action: "PRODUCT_UPDATED",
      entityType: "Product",
      entityId: cleanId,
      oldState: oldProduct,
      newState: updatePayload,
      req
    });

    submitToIndexNow([`/product/${updated.slug || updated.id}`, "/sitemap.xml"], req).catch(() => {});
    res.setHeader("Cache-Control", "no-cache, no-store, must-revalidate");
    return res.json({ success: true, data: toPublicProductDTO(updated) });
  } catch (err) {
    next(err);
  }
}

export async function deleteProduct(req, res, next) {
  try {
    const { id } = req.params;
    const cleanId = String(id).trim();
    const cleanSlug = cleanId.toLowerCase();

    if (Array.isArray(inMemoryStore.products)) {
      inMemoryStore.products = inMemoryStore.products.filter(p => {
        if (!p) return false;
        const pId = String(p.id || "").trim();
        const pMongoId = String(p._id || "").trim();
        const pSlug = String(p.slug || "").trim().toLowerCase();
        return pId !== cleanId && pMongoId !== cleanId && pSlug !== cleanSlug;
      });
    }

    if (!isDbConnected()) {
      await connectDB().catch(() => {});
    }

    if (!isDbConnected()) {
      invalidateRagCache();
      invalidateProductCache();
      return res.json({
        success: true,
        message: "Product deleted from store",
        id: cleanId
      });
    }

    const isMongoId = /^[0-9a-fA-F]{24}$/.test(cleanId);

    let deleted = await Product.findOneAndDelete({
      $or: [
        { id: cleanId },
        { slug: cleanId },
        { slug: cleanSlug },
        ...(isMongoId ? [{ _id: cleanId }] : [])
      ]
    });

    if (!deleted) {
      // Secondary search for ID string or slugified name match
      const allProds = await Product.find().lean();
      const target = allProds.find(p => {
        if (!p) return false;
        const pId = String(p.id || "").trim();
        const pMongoId = String(p._id || "").trim();
        const pSlug = String(p.slug || "").trim().toLowerCase();
        return pId === cleanId || pMongoId === cleanId || pSlug === cleanSlug;
      });
      if (target) {
        deleted = await Product.findByIdAndDelete(target._id);
      }
    }

    if (inMemoryStore.products && Array.isArray(inMemoryStore.products)) {
      inMemoryStore.products = inMemoryStore.products.filter(p => String(p.id) !== cleanId && String(p._id) !== cleanId && String(p.slug) !== cleanSlug);
    }

    invalidateRagCache();
    invalidateProductCache();

    submitToIndexNow(["/sitemap.xml", "/merchant-feed.xml"], req).catch(() => {});

    if (deleted) {
      const productUrls = Array.from(new Set([
        ...(deleted.images || []),
        ...(deleted.img ? [deleted.img] : [])
      ].filter(Boolean)));

      if (productUrls.length > 0) {
        try {
          const mediaItems = await Media.find({
            $or: [
              { readURL: { $in: productUrls } },
              { url: { $in: productUrls } }
            ]
          });

          const pcloudDeletions = mediaItems
            .filter(media => media.provider === "pcloud" && media.fileId)
            .map(media => deleteFromPcloud(media.fileId).catch(() => {}));

          await Promise.all(pcloudDeletions);

          const mediaIds = mediaItems.map(media => media._id);
          if (mediaIds.length > 0) {
            await Media.deleteMany({ _id: { $in: mediaIds } }).catch(() => {});
          }
        } catch (_) {}
      }
    }

    await logAuditEvent({
      actor: req.user?.email || "admin",
      actorRole: "admin",
      action: "PRODUCT_DELETED",
      entityType: "Product",
      entityId: cleanId,
      req
    }).catch(() => {});

    return res.json({
      success: true,
      message: "Product permanently deleted",
      id: cleanId,
      deletedProduct: deleted ? toPublicProductDTO(deleted) : null
    });
  } catch (err) {
    next(err);
  }
}

/**
 * Batch reorder products (for both Home and Shop displays)
 */
export async function reorderProducts(req, res, next) {
  try {
    const { items } = req.body;
    if (!Array.isArray(items)) {
      return res.status(400).json({ error: "Invalid items array for reordering" });
    }

    const bulkOps = [];
    const orderedHomeIds = [];

    for (let idx = 0; idx < items.length; idx++) {
      const item = items[idx];
      if (!item || (item.id === undefined && item._id === undefined)) continue;
      const cleanId = String(item.id ?? item._id).trim();
      if (!cleanId) continue;

      const seqNum = typeof item.homeOrder === "number" && item.homeOrder > 0
        ? item.homeOrder
        : typeof item.sortOrder === "number" && item.sortOrder > 0
        ? item.sortOrder
        : typeof item.displayOrder === "number" && item.displayOrder > 0
        ? item.displayOrder
        : idx + 1;

      const updateData = {
        sortOrder: seqNum,
        displayOrder: seqNum,
        homeOrder: seqNum,
        updatedAt: new Date().toISOString()
      };
      if (typeof item.showOnHome === "boolean") {
        updateData.showOnHome = item.showOnHome;
      }

      if (item.showOnHome !== false) {
        orderedHomeIds.push({ id: cleanId, order: seqNum });
      }

      const isMongoId = /^[0-9a-fA-F]{24}$/.test(cleanId);
      const numericIdFilter = /^\d+$/.test(cleanId) ? [{ id: Number(cleanId) }] : [];

      bulkOps.push({
        updateOne: {
          filter: {
            $or: [
              { id: cleanId },
              ...numericIdFilter,
              { slug: cleanId },
              ...(isMongoId ? [{ _id: cleanId }] : [])
            ]
          },
          update: { $set: updateData }
        }
      });

      if (inMemoryStore.products && Array.isArray(inMemoryStore.products)) {
        const memItem = inMemoryStore.products.find(
          p => String(p.id) === cleanId || String(p._id) === cleanId || String(p.slug) === cleanId
        );
        if (memItem) {
          Object.assign(memItem, updateData);
        }
      }
    }

    if (bulkOps.length > 0 && isDbConnected()) {
      await Product.bulkWrite(bulkOps);
    }

    if (orderedHomeIds.length > 0 && isDbConnected()) {
      try {
        orderedHomeIds.sort((a, b) => a.order - b.order);
        const sortedIds = orderedHomeIds.map(x => x.id);
        const { Setting } = await import("../models/Setting.js");
        const settingDoc = await Setting.findOne({ id: "STORE_SETTINGS" }).lean();
        const existingLive = Array.isArray(settingDoc?.homeProductLayout?.live) ? settingDoc.homeProductLayout.live.map(String) : [];
        const remainingIds = existingLive.filter(id => !sortedIds.includes(id));
        const finalLayout = [...sortedIds, ...remainingIds];
        await Setting.findOneAndUpdate(
          { id: "STORE_SETTINGS" },
          { $set: { "homeProductLayout.live": finalLayout, "homeProductLayout.draft": finalLayout } },
          { upsert: true }
        );
        clearSettingsCache();
      } catch (_) {}
    }

    invalidateRagCache();
    invalidateProductCache();

    return res.json({ success: true, message: "Product sequence updated successfully" });
  } catch (err) {
    next(err);
  }
}

/**
 * Manually trigger daily sales auto-increment (1-10 sales per product)
 */
export async function triggerDailySalesIncrement(req, res, next) {
  try {
    if (!isDbConnected()) {
      await connectDB().catch(() => {});
    }
    if (!isDbConnected()) {
      return res.status(503).json({
        success: false,
        databaseUnavailable: true,
        error: "Database unavailable",
        message: "Database is unavailable. MongoDB connection required."
      });
    }

    const allProds = await Product.find({}).lean();
    const todayStr = new Date().toISOString().split("T")[0];
    const bulkOps = [];
    let updatedCount = 0;

    for (const p of allProds) {
      if (p.autoIncrementSales === false) continue;
      const minInc = Number(p.dailySalesMin) || 1;
      const maxInc = Number(p.dailySalesMax) || 10;
      const dailyInc = Math.floor(Math.random() * (maxInc - minInc + 1)) + minInc;
      const curCount = Number(p.salesCount) || (p.totalSold ? parseInt(String(p.totalSold).replace(/\D/g, ""), 10) || 0 : 0);
      const newCount = (curCount > 0 ? curCount : 180) + dailyInc;
      const formattedTotalSold = `${newCount.toLocaleString("en-IN")}+ Sold`;

      p.salesCount = newCount;
      p.timesPurchased = newCount;
      p.totalSold = formattedTotalSold;
      p.lastSalesUpdateDate = todayStr;
      updatedCount++;

      const cleanId = String(p.id || p._id || "").trim();
      const isMongoId = /^[0-9a-fA-F]{24}$/.test(cleanId) || (p._id && /^[0-9a-fA-F]{24}$/.test(String(p._id)));
      bulkOps.push({
        updateOne: {
          filter: {
            $or: [
              ...(cleanId ? [{ id: cleanId }] : []),
              ...(p.id ? [{ id: String(p.id) }] : []),
              ...(p.slug ? [{ slug: String(p.slug) }] : []),
              ...(isMongoId ? [{ _id: p._id || cleanId }] : [])
            ]
          },
          update: {
            $set: {
              salesCount: newCount,
              timesPurchased: newCount,
              totalSold: formattedTotalSold,
              lastSalesUpdateDate: todayStr,
              updatedAt: new Date().toISOString()
            }
          }
        }
      });
    }

    if (bulkOps.length > 0) {
      await Product.bulkWrite(bulkOps);
    }

    invalidateProductCache();
    invalidateRagCache();

    const rawFreshProducts = await Product.find({}).lean();
    const freshProducts = sortProductsByAdminSequence(rawFreshProducts);

    return res.json({
      success: true,
      message: `Daily sales successfully incremented by 1-10 for ${updatedCount} products.`,
      updatedCount,
      data: toPublicProductDTO(freshProducts)
    });
  } catch (err) {
    next(err);
  }
}

/**
 * Increment sales and 'times purchased' count automatically for purchased items when an order or payment is completed
 * Persists count directly into the MongoDB product collection for instant storefront & dashboard updates
 */
export async function recordProductSalesIncrement(items) {
  if (!Array.isArray(items) || items.length === 0) return;
  try {
    const todayStr = new Date().toISOString().split("T")[0];
    for (const item of items) {
      const pId = item.id || item.productId || item._id || item.slug;
      const qty = Math.max(1, Number(item.quantity || item.qty || 1));
      if (!pId) continue;
      
      const cleanId = String(pId).trim();
      const isMongoId = /^[0-9a-fA-F]{24}$/.test(cleanId);
      const filter = {
        $or: [
          { id: cleanId },
          { slug: cleanId },
          ...(isMongoId ? [{ _id: cleanId }] : [])
        ]
      };
        
      const product = await Product.findOne(filter);
      if (!product) continue;
      
      const curCount = Number(product.salesCount ?? product.timesPurchased) || (product.totalSold ? parseInt(String(product.totalSold).replace(/\D/g, ""), 10) || 0 : 0);
      const base = curCount > 0 ? curCount : 180;
      const newCount = base + qty;
      const formattedTotalSold = `${newCount.toLocaleString("en-IN")}+ Sold`;
      
      await Product.updateOne(
        { _id: product._id },
        {
          $set: {
            salesCount: newCount,
            timesPurchased: newCount,
            totalSold: formattedTotalSold,
            lastSalesUpdateDate: todayStr,
            updatedAt: new Date().toISOString()
          }
        }
      );
    }
    invalidateProductCache();
    invalidateRagCache();
  } catch (err) {
    console.warn("[SalesIncrement] Failed to increment product sales:", err?.message || err);
  }
}
