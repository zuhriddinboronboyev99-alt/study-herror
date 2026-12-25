import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import cors from "cors";
import express from "express";
import rateLimit from "express-rate-limit";
import helmet from "helmet";
import { config, isSmtpConfigured } from "./config.js";
import { getAdminAuth } from "./firebaseAdmin.js";
import authRouter from "./routes/auth.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DIST_DIR = path.resolve(__dirname, "../../dist");
const INDEX_HTML = path.join(DIST_DIR, "index.html");
const hasFrontendBuild = fs.existsSync(INDEX_HTML);

const app = express();

app.set("trust proxy", 1);
app.use(
  helmet({
    // Firebase Auth, Google Fonts va tashqi avatarlar bloklanmasligi uchun
    contentSecurityPolicy: false,
    // Google Sign-In popup oynasi to‘g‘ri ishlashi uchun
    crossOriginOpenerPolicy: { policy: "same-origin-allow-popups" }
  })
);
app.use(
  cors((req, callback) => {
    const origin = req.header("Origin");
    const host = req.header("Host");
    const isSameOrigin =
      !origin ||
      (host && (() => {
        try { return new URL(origin).host === host; }
        catch { return false; }
      })());
    if (isSameOrigin || config.clientOrigins.includes(origin)) {
      return callback(null, { origin: true });
    }
    return callback(new Error("CORS: Ruxsat etilmagan origin."));
  })
);
app.use(express.json({ limit: "16kb" }));

const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 60,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Juda ko‘p so‘rov yuborildi. Birozdan keyin qayta urinib ko‘ring." }
});

app.use("/api", apiLimiter);

app.get("/api/health", (_req, res) => {
  res.json({
    ok: true,
    smtpConfigured: isSmtpConfigured(),
    firebaseAdminConfigured: Boolean(getAdminAuth())
  });
});

app.use("/api/auth", authRouter);

app.use("/api", (_req, res) => {
  res.status(404).json({ error: "API endpoint topilmadi." });
});

if (hasFrontendBuild) {
  app.use(express.static(DIST_DIR));
  app.get("*", (_req, res) => {
    res.sendFile(INDEX_HTML);
  });
} else {
  app.use((_req, res) => {
    res.status(404).json({ error: "API endpoint topilmadi." });
  });
}

app.use((error, _req, res, _next) => {
  const status = error.statusCode || (error.message?.startsWith("CORS:") ? 403 : 500);
  if (status >= 500) {
    console.error("Server error:", error.message);
  }
  const message =
    status === 500
      ? "Email yuborishda server xatosi yuz berdi. EMAIL_USER va EMAIL_PASS sozlamalarini tekshiring."
      : error.message;
  res.status(status).json({ error: message });
});

app.listen(config.port, "0.0.0.0", () => {
  console.log(`🚀 Study Hero server ishga tushdi: http://localhost:${config.port}`);
  console.log(`📦 Frontend dist: ${hasFrontendBuild ? "ulandi" : "topilmadi (faqat API)"}`);
  console.log(`📧 SMTP holati: ${isSmtpConfigured() ? "sozlangan" : "SOZLANMAGAN (EMAIL_USER / EMAIL_PASS ni to‘ldiring)"}`);
  getAdminAuth();
});
