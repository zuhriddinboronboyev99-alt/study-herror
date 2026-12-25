import path from "path";
import { fileURLToPath } from "url";
import dotenv from "dotenv";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, "../.env") });

const parseOrigins = (value) =>
  String(value || "http://localhost:5173,http://127.0.0.1:5173")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);

const emailUser = (process.env.EMAIL_USER || process.env.SMTP_USER || "").trim();
const emailPass = (process.env.EMAIL_PASS || process.env.SMTP_PASS || "").replace(/\s+/g, "");

export const config = {
  port: Number(process.env.PORT || 5000),
  clientOrigins: parseOrigins(process.env.CLIENT_ORIGIN),
  smtp: {
    host: (process.env.SMTP_HOST || "smtp.gmail.com").trim(),
    port: Number((process.env.SMTP_PORT || "465").trim()),
    user: emailUser,
    pass: emailPass,
    from: (process.env.SMTP_FROM || (emailUser ? `Study Hero <${emailUser}>` : "")).trim()
  },
  firebaseServiceAccountPath: (process.env.FIREBASE_SERVICE_ACCOUNT_PATH || "").trim(),
  firebaseServiceAccountJson: (process.env.FIREBASE_SERVICE_ACCOUNT_JSON || "").trim(),
  otp: {
    ttlMs: 5 * 60 * 1000, // 5 daqiqa
    resendCooldownMs: 60 * 1000, // 60 soniya
    maxAttempts: 5,
    verifiedTokenTtlMs: 10 * 60 * 1000 // 10 daqiqa
  },
  bcryptRounds: 10
};

export const isSmtpConfigured = () => {
  if (!config.smtp.host || !config.smtp.user || !config.smtp.pass) return false;
  if (config.smtp.user === "meninggmailim@gmail.com") return false;
  if (/^x+$/i.test(config.smtp.pass)) return false;
  return true;
};
