import { fileURLToPath } from "node:url";
import express from "express";
import compression from "compression";

const dist = fileURLToPath(new URL("../dist/", import.meta.url));
const app = express();
const product = {
  id: "performance-fixture",
  slug: "performance-fixture",
  name: "5 Mukhi Rudraksha",
  category: "Rudraksha",
  price: 1299,
  mrp: 1499,
  stock: 10,
  status: "Published",
  img: "/images/product-5mukhi.jpg",
  images: ["/images/product-5mukhi.jpg"],
  showOnHome: true
};

app.use(compression());
app.get(["/api/products", "/api/products/public/catalog"], (_req, res) => {
  res.json({ success: true, data: [product], count: 1 });
});
app.get("/api/products/:id", (_req, res) => res.json({ success: true, data: product }));
app.get("/api/banners", (_req, res) => res.json({ success: true, data: [
  { id: "performance-banner", url: "/images/product-5mukhi.jpg", position: "hero", isActive: true }
] }));
app.get("/api/settings", (_req, res) => res.json({ success: true, data: {} }));
app.get("/api/health", (_req, res) => res.json({ status: "ok", database: "connected" }));
app.post("/api/aura-ai/chat", express.json(), (req, res) => {
  if (req.body?.message?.startsWith("1-14 मुखी रुद्राक्ष की जानकारी")) {
    return res.json({ success: true, data: {
      text: "See **[5 Mukhi listing](/product/performance-fixture)** and [Rudraksha reference](https://en.wikipedia.org/wiki/Rudraksha).",
      products: [product, { id: "unrelated", name: "9 Mukhi Rudraksha", price: 1499 }]
    } });
  }
  if (req.query.stream !== "true") {
    return res.json({ success: true, data: { text: "The chat fixture reply is complete." } });
  }
  res.setHeader("Content-Type", "text/event-stream");
  res.write('data: {"type":"chunk","delta":"The chat fixture reply is still streaming."}\n\n');
  res.flush();
  const timer = setTimeout(() => {
    res.end('data: {"type":"final","data":{"text":"The chat fixture reply is complete."}}\n\n');
  }, 12000);
  res.once("close", () => clearTimeout(timer));
});
app.use("/api", (_req, res) => res.json({ success: true, data: [] }));
app.use(express.static(dist));
app.get(["/shop", "/product/:id", "/cart", "/aura-ai"], (_req, res) => res.sendFile("index.html", { root: dist }));
app.listen(process.env.PORT || 4173, "127.0.0.1");
