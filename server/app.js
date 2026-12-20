import "./utils/urlParser.js";
import express from "express";
import compression from "compression";
import dotenv from "dotenv";
import { connectDB, isDbConnected, getLastDbSync, measureDbPing } from "./config/db.js";
import { rateLimit } from "./middleware/rateLimit.js";

// Routes
import productsRoute from "./routes/products.js";
import ordersRoute from "./routes/orders.js";
import customersRoute from "./routes/customers.js";
import couponsRoute from "./routes/coupons.js";
import promotionsRoute from "./routes/promotions.js";
import offersRoute from "./routes/offers.js";
import activeOfferRoute from "./routes/activeOffer.js";
import bannersRoute from "./routes/banners.js";
import reviewsRoute from "./routes/reviews.js";
import settingsRoute from "./routes/settings.js";
import ticketsRoute from "./routes/tickets.js";
import analyticsRoute from "./routes/analytics.js";
import seedRoute from "./routes/seed.js";
import addressesRoute from "./routes/addresses.js";
import wishlistRoute from "./routes/wishlist.js";
import authRoute from "./routes/auth.js";
import auraAiRoute from "./routes/auraAi.js";
import cartRoute from "./routes/cart.js";
import paymentRoute from "./routes/payment.js";
import uploadRoute from "./routes/upload.js";
import seoRoute from "./routes/seo.js";
import metaRoute from "./routes/meta.js";
import adminDbStatusRoute from "./routes/adminDbStatus.js";
import { handlePayuCallback, handlePayuCancel } from "./controllers/paymentController.js";
import { renderSsrHtml, getHtmlTemplate } from "./services/seoService.js";

import { errorHandler } from "./middleware/errorHandler.js";

dotenv.config();

// Rate limiters tuned for high-traffic Facebook / Instagram Ad campaigns & Indian mobile carrier CGNAT
const publicLimit = rateLimit({ windowMs: 60_000, max: 3000, message: "Too many requests from your network. Please try again shortly.", prefix: "pub" });
const userReadLimit = rateLimit({ windowMs: 60_000, max: 1200, message: "Too many requests. Please wait a moment.", prefix: "user_read" });
const strictLimit = rateLimit({ windowMs: 60_000, max: 200, message: "Too many attempts. Please wait a minute and try again.", prefix: "strict" });
const loginLimit = rateLimit({ windowMs: 60_000, max: 40, message: "Too many login attempts. Please try again later.", prefix: "login" });
const adminLoginLimit = rateLimit({ windowMs: 60_000, max: 25, message: "Too many admin login attempts. Access temporarily restricted.", prefix: "admin_login" });
const auraAiLimit = rateLimit({ windowMs: 60_000, max: 250, message: "Aura AI rate limit reached. Please wait a moment before sending another prompt.", prefix: "aura_ai" });
const searchLimit = rateLimit({ windowMs: 60_000, max: 800, message: "Too many search queries. Please slow down.", prefix: "search" });
const couponLimit = rateLimit({ windowMs: 60_000, max: 400, message: "Too many coupon validation requests. Please wait.", prefix: "coupon" });
const orderLimit = rateLimit({ windowMs: 60_000, max: 150, message: "Too many order creation attempts. Please verify your details.", prefix: "order" });
const paymentLimit = rateLimit({ windowMs: 60_000, max: 200, message: "Too many payment requests.", prefix: "payment" });
const reviewsLimit = rateLimit({ windowMs: 60_000, max: 80, message: "Review submission limit reached.", prefix: "reviews" });
const ticketsLimit = rateLimit({ windowMs: 60_000, max: 60, message: "Support ticket submission limit reached.", prefix: "tickets" });
const adminApiLimit = rateLimit({ windowMs: 60_000, max: 600, message: "Admin API rate limit reached.", prefix: "admin_api" });
const uploadLimit = rateLimit({ windowMs: 60_000, max: 200, message: "Media upload registration rate limit reached. Please wait a moment before uploading more images.", prefix: "upload_reg" });

// Allowed cross-origin frontends, per CORS_ORIGINS (comma-separated) in .env.
// Empty = same-origin only, which matches the default single-server deploy
// (Node serves dist/). Set CORS_ORIGINS for a split Pages+API deployment.
export function resolveAllowedOrigins() {
  const fromEnv = (process.env.CORS_ORIGINS || "")
    .split(",")
    .map(o => o.trim())
    .filter(Boolean);
  const isDev = process.env.NODE_ENV !== "production";
  const devOrigins = isDev ? ["http://localhost:5173", "http://localhost:3000", "http://127.0.0.1:5173", "http://127.0.0.1:3000"] : [];
  return [...new Set([...fromEnv, ...devOrigins])];
}

export function createApp(options = {}) {
  const { enableSsr = false } = options;
  const app = express();

  // Bounded trust proxy for containerized environments (Cloud Run / reverse proxy)
  const proxyHops = parseInt(process.env.TRUST_PROXY_HOPS || "1", 10);
  app.set("trust proxy", isNaN(proxyHops) ? 1 : proxyHops);

  // Canonical Host Redirection Middleware (strict 301 to apex domain)
  app.use((req, res, next) => {
    const rawHost = req.headers["x-forwarded-host"] || req.headers.host || "";
    const host = rawHost.toLowerCase().split(":")[0];
    if (host === "www.aurarudraksha.bond" || host === "www.aurarudraksha.com" || host === "aurarudraksha.com") {
      const targetUrl = `https://aurarudraksha.bond${req.originalUrl || req.url}`;
      return res.redirect(301, targetUrl);
    }

    // Redirect bare /product or /product/ to /shop with 301
    const cleanReqPath = String(req.path || "").replace(/\/+$/, "").toLowerCase();
    if (cleanReqPath === "/product") {
      return res.redirect(301, "/shop");
    }

    // Enforce X-Robots-Tag noindex header on admin/control routes without leaking paths in robots.txt
    if (cleanReqPath.startsWith("/aura-control-8740") || cleanReqPath.startsWith("/admin")) {
      res.setHeader("X-Robots-Tag", "noindex, nofollow");
    }
    next();
  });

  // CORS Middleware - strictly enforce allowed origins allowlist & handle preflights
  app.use((req, res, next) => {
    const origin = req.headers.origin;
    const allowedOrigins = resolveAllowedOrigins();

    // Check same-origin via host header for same-domain API requests
    const reqHost = req.headers["x-forwarded-host"] || req.headers.host;
    const isSameOrigin = Boolean(
      origin && reqHost && (
        origin === `https://${reqHost}` ||
        origin === `http://${reqHost}`
      )
    );

    const isAllowed = Boolean(origin && (allowedOrigins.includes(origin) || isSameOrigin));

    res.vary("Origin");
    if (origin && isAllowed) {
      res.setHeader("Access-Control-Allow-Origin", origin);
      res.setHeader("Access-Control-Allow-Credentials", "true");
      res.setHeader("Access-Control-Allow-Methods", "GET,POST,PUT,PATCH,DELETE,OPTIONS");
      res.setHeader("Access-Control-Allow-Headers", "Content-Type,Authorization,X-Requested-With,Accept,Cache-Control,X-Idempotency-Key,Idempotency-Key,X-Guest-Token,X-PayU-TxnId,X-Device-Id");
      res.setHeader("Access-Control-Max-Age", "86400");
    }

    if (req.method === "OPTIONS") {
      if (origin && !isAllowed) {
        return res.status(403).json({ success: false, message: "CORS origin not allowed" });
      }
      return res.sendStatus(204);
    }

    next();
  });

  // Performance: Fast Gzip/Deflate compression for all responses > 1KB (NEVER buffer SSE streams)
  app.use(compression({
    threshold: 1024,
    filter: (req, res) => {
      if (req.headers["x-no-compression"]) return false;
      const accept = String(req.headers.accept || "");
      const contentType = String(res.getHeader("Content-Type") || "");
      if (
        contentType.includes("text/event-stream") ||
        accept.includes("text/event-stream") ||
        req.query?.stream === "true" ||
        req.body?.stream === true
      ) {
        return false;
      }
      return compression.filter(req, res);
    }
  }));

  app.use("/api/upload", express.json({ limit: "64mb" }));
  app.use(express.json({ limit: "8mb" }));
  app.use(express.urlencoded({ extended: true, limit: "8mb" }));

  // -------------------------------------------------------------------------
  // Security headers (hardened CSP, nosniff, HSTS, XSS protection)
  // -------------------------------------------------------------------------
  app.use((req, res, next) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("X-XSS-Protection", "1; mode=block");
    res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
    // Allow Meta Event Setup Tool (eventsmanager.facebook.com) to communicate with the opened tab via window.opener
    res.setHeader("Cross-Origin-Opener-Policy", "unsafe-none");
    res.setHeader("Permissions-Policy", "camera=(), microphone=(self), geolocation=()");
    const isDev = process.env.NODE_ENV !== "production";
    const isHttps = Boolean(req.secure || req.headers["x-forwarded-proto"] === "https");

    // Only enforce Strict-Transport-Security on HTTPS in production (never on HTTP dev / sandbox previews)
    if (!isDev && isHttps) {
      res.setHeader("Strict-Transport-Security", "max-age=31536000; includeSubDomains; preload");
    }

    const cspDirectives = [
      "default-src 'self' https: data: blob:",
      "script-src 'self' 'unsafe-inline' 'unsafe-eval' blob: https://www.googletagmanager.com https://www.google-analytics.com https://ssl.google-analytics.com https://connect.facebook.net https://*.facebook.com https://*.facebook.net https://*.fbcdn.net https://static.xx.fbcdn.net https://instant.page https://apis.google.com https://accounts.google.com https://checkout.razorpay.com https://sdk.cashfree.com https://static.payu.in https://js.payu.in",
      "style-src 'self' 'unsafe-inline' https: data:",
      "font-src 'self' https: https://fonts.gstatic.com data:",
      "img-src 'self' data: blob: https: http:",
      "connect-src 'self' https: http: wss: ws:",
      "frame-src 'self' https: http: https://www.facebook.com https://web.facebook.com https://business.facebook.com https://eventsmanager.facebook.com https://connect.facebook.net https://*.facebook.com https://accounts.google.com https://checkout.razorpay.com https://sdk.cashfree.com https://test.cashfree.com https://secure.payu.in https://test.payu.in",
      "object-src 'none'",
      "base-uri 'self'",
      "frame-ancestors *"
    ].join("; ");

    res.setHeader("Content-Security-Policy", cspDirectives);

    // For API endpoints, enforce X-Frame-Options: DENY against framing attacks
    if (req.path && req.path.startsWith("/api")) {
      res.setHeader("X-Frame-Options", "DENY");
    } else {
      res.removeHeader("X-Frame-Options");
    }
    next();
  });

  // Rate limiting with fine-grained protection for sensitive routes.
  // Fail-safe default: rate limiting is ALWAYS on, including in
  // dev/staging/test, unless a developer explicitly opts out locally with
  // DISABLE_RATE_LIMIT=true (and NODE_ENV is not production — this flag is
  // ignored in production regardless of its value, so it can never silently
  // disable abuse protection on a real deploy that forgets to set it back).
  const isProd = process.env.NODE_ENV === "production";
  const rateLimitDisabled = !isProd && process.env.DISABLE_RATE_LIMIT === "true";
  if (!rateLimitDisabled) {
    // Exclude /upload routes from publicLimit so general /api browsing/polling does not throttle media registration
    app.use("/api", (req, res, next) => {
      if (req.path && req.path.startsWith("/upload")) {
        return next();
      }
      return publicLimit(req, res, next);
    });
    app.use("/api/auth/login", loginLimit);
    app.use("/api/auth/admin-login", adminLoginLimit);
    app.use("/api/aura-ai", auraAiLimit);
    app.use("/api/products/search", searchLimit);
    app.use("/api/coupons/validate", couponLimit);
    app.use("/api/orders", (req, res, next) => (req.method === "POST" ? orderLimit(req, res, next) : next()));
    app.use("/api/orders/payment", paymentLimit);
    app.use("/api/reviews", reviewsLimit);
    app.use("/api/tickets", ticketsLimit);
    app.use("/api/addresses", userReadLimit);
    app.use("/api/wishlist", userReadLimit);
    app.use("/api/customers/me", userReadLimit);
    app.use("/api/auth", userReadLimit);
    app.use("/api/upload/register", uploadLimit);
    app.use("/api/upload/register-batch", uploadLimit);
    app.use("/api/analytics", adminApiLimit);
    app.use("/api/settings", adminApiLimit);
    app.use("/api/admin/db-status", adminApiLimit);
  }

  // Database Connection Middleware for Serverless & Long-running instances
  app.use("/api", async (req, res, next) => {
    if (!isDbConnected()) {
      try {
        await Promise.race([
          connectDB(),
          new Promise((resolve) => setTimeout(resolve, 3500))
        ]);
      } catch (err) {
        console.warn("⚠️ [MongoDB] Request-time connection notice:", err?.message || err);
      }
    }
    next();
  });

  // The API middleware above already attempted the connection.
  app.get("/api/health", async (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    const dbConnected = isDbConnected();
    const lastSync = getLastDbSync();
    if (dbConnected) {
      const pingMs = await measureDbPing(1500);
      return res.json({
        status: "ok",
        database: "connected",
        pingMs,
        store: "Aura Rudraksha API",
        lastSync: lastSync || new Date().toISOString(),
        timestamp: new Date().toISOString()
      });
    }
    return res.status(503).json({
      status: "degraded",
      database: "disconnected",
      message: "Database is unavailable. MongoDB connection required for persistent operations.",
      store: "Aura Rudraksha API",
      lastSync: lastSync,
      timestamp: new Date().toISOString()
    });
  });

  // Public categories endpoint
  app.get("/api/categories", async (req, res) => {
    try {
      let setting = null;
      if (isDbConnected()) {
        const { Setting } = await import("./models/Setting.js");
        setting = await Setting.findOne({ id: "STORE_SETTINGS" }).select("shopCategories").lean().catch(() => null);
      }
      const categories = (Array.isArray(setting?.shopCategories) && setting.shopCategories.length > 0)
        ? setting.shopCategories
        : [
            { name: "Rudraksha Beads", path: "/shop?category=Rudraksha" },
            { name: "Jaap Mala", path: "/shop?category=Mala" },
            { name: "Siddha Mala & Combinations", path: "/shop?category=Combinations" },
            { name: "Puja Samagri & Murti", path: "/shop?category=Puja" },
            { name: "Sphatik & Gemstones", path: "/shop?category=Gemstones" }
          ];
      return res.json({ success: true, categories });
    } catch (err) {
      return res.status(500).json({ success: false, error: err?.message || "Internal server error" });
    }
  });

  // Strict no-cache headers for sensitive payment and order transactions
  const noCacheMiddleware = (req, res, next) => {
    res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, proxy-revalidate, max-age=0");
    res.setHeader("Pragma", "no-cache");
    res.setHeader("Expires", "0");
    res.setHeader("Surrogate-Control", "no-store");
    next();
  };

  // API Routes Mount
  app.use("/api/admin/db-status", adminDbStatusRoute);
  app.use("/api/upload", uploadRoute);
  app.use("/api/admin/storage", uploadRoute);
  app.use("/api/admin/me", authRoute);
  app.use("/api/cart", cartRoute);
  app.use("/api/products", productsRoute);
  app.use("/api/orders", noCacheMiddleware, ordersRoute);
  app.use("/api/customers", customersRoute);
  app.use("/api/coupons", couponsRoute);
  app.use("/api/promotions", promotionsRoute);
  app.use("/api/offers", offersRoute);
  app.use("/api/active-offer", activeOfferRoute);
  app.use("/api/banners", bannersRoute);
  app.use("/api/reviews", reviewsRoute);
  app.use("/api/settings", settingsRoute);
  app.use("/api/tickets", ticketsRoute);
  app.use("/api/analytics", analyticsRoute);
  app.use("/api/seed", seedRoute);
  app.use("/api/addresses", addressesRoute);
  app.use("/api/wishlist", wishlistRoute);
  app.use("/api/auth", authRoute);
  app.use("/api/aura-ai", auraAiRoute);
  app.use("/api/payment", noCacheMiddleware, paymentRoute);
  app.use("/api/meta", metaRoute);

  // Top-level SEO endpoints (/sitemap.xml, /robots.txt, /google-merchant-feed.xml, IndexNow verification)
  app.use("/", seoRoute);

  // Top-level PayU callback URL aliases (surl / furl / curl redirects from PayU)
  app.all(["/payu-cancel", "/payment/cancel", "/checkout/cancel", "/api/payment/payu-cancel"], handlePayuCancel);
  app.all(["/payu-callback", "/payment/callback", "/checkout/callback", "/api/payment/payu-callback"], handlePayuCallback);

  // Prevent HTTP 405 Method Not Allowed when PayU or external gateways POST directly to SPA client routes
  app.use((req, res, next) => {
    if (!req.path.startsWith("/api")) {
      if (req.method === "POST" || req.method === "PUT") {
        if (req.body && (req.body.mihpayid || req.body.txnid || req.body.status || req.body.hash || req.body.udf1 || req.body.amount || req.body.key)) {
          return handlePayuCallback(req, res);
        }
        const targetUrl = req.originalUrl || req.url || "/checkout";
        return res.redirect(303, targetUrl);
      }
    }
    next();
  });

  // Fallback for unhandled API routes: return JSON 404 (strictly prevents returning SPA HTML for any API call)
  app.use("/api", (req, res) => {
    res.status(404).json({ success: false, error: "Not Found", message: "API endpoint not found" });
  });

  // Server-Side Rendered (SSR) HTML Handler for serverless / explicit SSR environments
  if (enableSsr) {
    app.use(async (req, res, next) => {
      if (req.method !== "GET" && req.method !== "HEAD") {
        return next();
      }

      if (req.path.startsWith("/api")) {
        return res.status(404).json({ success: false, error: "Not Found", message: "API endpoint not found" });
      }

      // Skip static asset files and internal dev bundling paths
      if (
        req.path.startsWith("/@") ||
        req.path.startsWith("/src/") ||
        req.path.startsWith("/node_modules/") ||
        /\.(js|jsx|ts|tsx|mjs|cjs|css|png|jpg|jpeg|gif|svg|webp|ico|woff2?|json|txt|xml|map)$/i.test(req.path)
      ) {
        return next();
      }

      try {
        const { html, status, redirectUrl, seo } = await renderSsrHtml(req.path, req);
        if (status === 301 && redirectUrl) {
          return res.redirect(301, redirectUrl);
        }
        if (seo?.noindex || status === 404) {
          res.setHeader("X-Robots-Tag", "noindex, nofollow");
        }
        res.setHeader("Content-Type", "text/html; charset=utf-8");
        res.setHeader("Cache-Control", "public, max-age=0, must-revalidate");
        return res.status(status).send(html);
      } catch (err) {
        console.warn("[SSR Page Rendering Notice]:", err?.message || err);
        const template = getHtmlTemplate();
        res.setHeader("Content-Type", "text/html; charset=utf-8");
        return res.status(200).send(template);
      }
    });
  }

  // Mongoose / Database error handler
  app.use((err, req, res, next) => {
    const isDbErr =
      err.name === 'MongooseError' ||
      err.name === 'MongooseServerSelectionError' ||
      err.name === 'MongoNetworkError' ||
      err.name === 'MongoServerSelectionError' ||
      err.name === 'MongoTopologyClosedError' ||
      err.name === 'MongoTimeoutError' ||
      (err.message && (
        err.message.includes('buffering timed out') ||
        err.message.includes('timed out') ||
        err.message.includes('ReplicaSetNoPrimary') ||
        err.message.includes('PoolClearedOnNetworkError') ||
        err.message.includes('Topology is closed') ||
        err.message.includes('Client must be connected') ||
        err.message.includes('MongoDB Atlas cluster')
      ));

    if (isDbErr) {
      console.warn('[Database Error Handler] Database offline/unavailable:', err.message);
      res.setHeader("Cache-Control", "no-cache, no-store, must-revalidate");
      return res.status(503).json({
        success: false,
        error: 'Database unavailable',
        message: 'Database is temporarily unavailable. Please try again shortly.',
        databaseUnavailable: true
      });
    }
    next(err);
  });

  // Global Error Handler (friendly client messages, detailed server logs)
  app.use(errorHandler);

  return app;
}
