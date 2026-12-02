import "./utils/urlParser.js";
import { createApp } from "./app.js";
import { connectDB } from "./config/db.js";
import dotenv from "dotenv";

dotenv.config();

const PORT = 3000;
const app = createApp();

async function start() {
  app.listen(PORT, "0.0.0.0", () => {
    console.log(`✨ [Aura Rudraksha Backend] Running on http://0.0.0.0:${PORT}`);
  });
  connectDB().catch((err) => {
    console.warn("MongoDB initial connection notice:", err?.message || err);
  });
}

start();

export default app;
