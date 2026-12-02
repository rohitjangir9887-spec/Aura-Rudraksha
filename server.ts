import "./server/utils/urlParser.js";
import path from "path";
import fs from "fs";
import express from "express";
import { createServer as createViteServer } from "vite";
import { createApp } from "./server/app.js";
import { connectDB } from "./server/config/db.js";
import { reconcileAllOrders } from "./server/services/orderReconciliationService.js";
import { renderSsrHtml, getHtmlTemplate } from "./server/services/seoService.js";
import { buildStoreRagIndex } from "./server/services/ragService.js";
import dotenv from "dotenv";

dotenv.config();

// Prevent transient async network/DB rejections from crashing the live HTTP server process
if (!(globalThis as any).__aura_process_guards_attached) {
  (globalThis as any).__aura_process_guards_attached = true;
  process.on("unhandledRejection", (reason: any) => {
    console.warn("[Server Unhandled Rejection Notice]:", reason?.message || reason);
  });
  process.on("uncaughtException", (err: any) => {
    console.error("[Server Uncaught Exception Notice]:", err?.message || err);
  });
}

const NO_HMR_VITE_CLIENT_SHIM = `
const sheetsMap = new Map();
export function updateStyle(id, content) {
  if (typeof document === "undefined") return;
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement("style");
    style.setAttribute("type", "text/css");
    style.setAttribute("data-vite-dev-id", id);
    document.head.appendChild(style);
    sheetsMap.set(id, style);
  }
  style.textContent = content;
}
export function removeStyle(id) {
  const style = sheetsMap.get(id);
  if (style) {
    style.remove();
    sheetsMap.delete(id);
  }
}
export function createHotContext() {
  return {
    data: {},
    accept() {},
    acceptExports() {},
    dispose() {},
    prune() {},
    decline() {},
    invalidate() {},
    on() {},
    off() {},
    send() {}
  };
}
export function injectQuery(url) { return url; }
export class ErrorOverlay {}
`;

async function safeInjectSeo(html: string, reqPath: string, req: express.Request): Promise<{ html: string; status: number; redirectUrl?: string; seo?: any }> {
  try {
    return await Promise.race([
      renderSsrHtml(reqPath, req, html),
      new Promise<{ html: string; status: number }>((resolve) => setTimeout(() => resolve({ html, status: 200 }), 2500))
    ]);
  } catch (err: any) {
    console.warn("[SEO Injection Fallback Notice]:", err?.message || err);
    return { html, status: 200 };
  }
}

async function startServer() {
  const app = createApp();
  const PORT = Number(process.env.PORT) || 3000;

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false, ws: false },
      appType: "spa",
    });

    // Serve a clean no-HMR shim for /@vite/client so CSS modules inject styles
    // without attempting a WebSocket connection to port 24678
    app.get("/@vite/client", (_req, res) => {
      res.setHeader("Content-Type", "application/javascript; charset=utf-8");
      res.setHeader("Cache-Control", "no-cache");
      return res.status(200).send(NO_HMR_VITE_CLIENT_SHIM);
    });

    // Intercept HTML navigation requests and crawlers (WhatsApp, Facebook, Googlebot)
    // so dynamic SEO, Schema.org JSON-LD, and OpenGraph preview tags are fully rendered
    app.use(async (req, res, next) => {
      if (req.method !== "GET" && req.method !== "HEAD") return next();
      if (
        req.path.startsWith("/api") ||
        req.path.startsWith("/@") ||
        req.path.startsWith("/src/") ||
        req.path.startsWith("/shared/") ||
        req.path.startsWith("/node_modules/")
      ) {
        return next();
      }
      if (/\.(js|jsx|ts|tsx|mjs|cjs|css|png|jpg|jpeg|gif|svg|webp|ico|woff2?|json|txt|xml|map)$/i.test(req.path)) {
        return next();
      }

      // Any navigation request that is not an API route or static asset should render index.html
      try {
        const rawTemplate = await fs.promises.readFile(path.join(process.cwd(), "index.html"), "utf-8");
        let transformedHtml = await vite.transformIndexHtml(req.originalUrl || req.url, rawTemplate);
        // Remove @vite/client script tag in no-HMR preview environments
        transformedHtml = transformedHtml.replace(/<script\b[^>]*src=["']\/@vite\/client["'][^>]*><\/script>\s*/gi, "");
        const { html, status, redirectUrl, seo } = await safeInjectSeo(transformedHtml, req.path, req);
        if (status === 301 && redirectUrl) {
          return res.redirect(301, redirectUrl);
        }
        if (seo?.noindex || status === 404) {
          res.setHeader("X-Robots-Tag", "noindex, nofollow");
        }
        res.setHeader("Content-Type", "text/html; charset=utf-8");
        res.setHeader("Cache-Control", "public, max-age=0, must-revalidate");
        return res.status(status).send(html);
      } catch (err: any) {
        console.warn("[Dev HTML Render Notice]:", err?.message || err);
        return next();
      }
    });

    app.use(vite.middlewares);

    // Warm up core entry modules so first browser load has 0ms transform delay
    if (typeof (vite as any).warmupRequest === "function") {
      setTimeout(() => {
        (vite as any).warmupRequest("/src/main.jsx").catch(() => {});
        (vite as any).warmupRequest("/src/App.jsx").catch(() => {});
        (vite as any).warmupRequest("/src/pages/Home.jsx").catch(() => {});
      }, 50);
    }
  } else {
    const distCandidates = [
      path.join(process.cwd(), "dist"),
      ...(typeof __dirname !== "undefined" ? [__dirname, path.resolve(__dirname, "..", "dist")] : [])
    ];
    const distPath = distCandidates.find((d) => fs.existsSync(path.join(d, "index.html"))) || path.join(process.cwd(), "dist");

    app.use(express.static(distPath, {
      index: false, // Let GET / fall through to safeInjectSeo so Homepage always has dynamic SEO & JSON-LD
      maxAge: '7d', // Cache static assets for 7 days
      setHeaders: (res, filePath) => {
        if (filePath.endsWith('.html')) {
          res.setHeader('Cache-Control', 'public, max-age=0, must-revalidate');
        } else if (/\.(jpg|jpeg|png|gif|svg|webp|ico|avif)$/i.test(filePath)) {
          // High-performance image caching with stale-while-revalidate
          res.setHeader('Cache-Control', 'public, max-age=604800, stale-while-revalidate=86400');
        } else if (/\.(css|js|woff2?)$/i.test(filePath)) {
          // Bundled hashed assets can be cached aggressively
          res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
        }
      }
    }));
    // Unknown API routes return 404 JSON instead of SPA HTML
    app.use("/api", (req, res) => {
      res.status(404).json({ success: false, error: "Not Found", message: "API endpoint not found" });
    });
    // SPA fallback with server-side SEO & Schema injection for all public routes
    let cachedDistHtml = "";
    app.use(async (req, res) => {
      if (req.path.startsWith("/api")) {
        return res.status(404).json({ success: false, error: "Not Found", message: "API endpoint not found" });
      }
      try {
        if (!cachedDistHtml) {
          const distHtmlPath = path.join(distPath, "index.html");
          cachedDistHtml = fs.existsSync(distHtmlPath)
            ? await fs.promises.readFile(distHtmlPath, "utf-8")
            : getHtmlTemplate();
        }
        const { html, status, redirectUrl, seo } = await safeInjectSeo(cachedDistHtml, req.path, req);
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
        console.warn("[Prod SEO HTML Fallback Notice]:", err);
        const distHtmlPath = path.join(distPath, "index.html");
        if (fs.existsSync(distHtmlPath)) {
          return res.sendFile(distHtmlPath);
        }
        res.setHeader("Content-Type", "text/html; charset=utf-8");
        return res.status(200).send(getHtmlTemplate());
      }
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`✨ Aura Rudraksha Server running on http://localhost:${PORT}`);
  });

  // Attempt database connection in background & warm up RAG index + public trends
  connectDB()
    .then(() => {
      reconcileAllOrders().catch(() => {});
      buildStoreRagIndex(true).catch((err) => {
        console.warn("[RAG Warmup] Startup training notice:", err?.message || err);
      });
    })
    .catch((err) => {
      console.warn("MongoDB initial connection attempt completed with notice:", err?.message || err);
      reconcileAllOrders().catch(() => {});
      buildStoreRagIndex(true).catch(() => {});
    });
}

startServer().catch((err) => {
  console.error("Failed to start Aura Rudraksha server:", err);
  process.exit(1);
});
