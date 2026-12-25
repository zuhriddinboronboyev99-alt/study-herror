import crypto from "crypto";
import express from "express";
import bcrypt from "bcryptjs";
import rateLimit from "express-rate-limit";
import { config } from "../config.js";
import { getAdminAuth } from "../firebaseAdmin.js";
import { sendVerificationCodeEmail } from "../mailer.js";
import { deletePending, getPending, setPending } from "../store.js";

const router = express.Router();

const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const codeRegex = /^\d{4}$/;

const sha256 = (value) =>
  crypto.createHash("sha256").update(String(value)).digest("hex");

const safeEqualHex = (a, b) => {
  if (typeof a !== "string" || typeof b !== "string") return false;
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  return bufA.length === bufB.length && crypto.timingSafeEqual(bufA, bufB);
};

const normalizeEmail = (value) => String(value || "").trim().toLowerCase();

const sendLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Juda ko‘p kod so‘rovi yuborildi. 15 daqiqadan keyin qayta urinib ko‘ring." }
});

const verifyLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 15,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Juda ko‘p tekshirish urinishi. Biroz kutib qayta urinib ko‘ring." }
});

// POST /api/auth/send-code
router.post("/send-code", sendLimiter, async (req, res, next) => {
  try {
    const firstName = String(req.body?.firstName || "").trim();
    const lastName = String(req.body?.lastName || "").trim();
    const email = normalizeEmail(req.body?.email);
    const password = String(req.body?.password || "");

    if (!firstName || firstName.length > 60) {
      return res.status(400).json({ error: "Ismingizni to‘g‘ri kiriting." });
    }
    if (lastName.length > 60) {
      return res.status(400).json({ error: "Familiya juda uzun." });
    }
    if (!emailRegex.test(email)) {
      return res.status(400).json({ error: "Gmail manzili noto‘g‘ri." });
    }
    if (password.length < 8 || password.length > 128) {
      return res.status(400).json({ error: "Parol kamida 8 ta belgidan iborat bo‘lsin." });
    }

    const adminAuth = getAdminAuth();
    if (adminAuth) {
      try {
        await adminAuth.getUserByEmail(email);
        return res.status(409).json({ error: "Bu email bilan hisob allaqachon mavjud." });
      } catch (error) {
        if (error.code !== "auth/user-not-found") throw error;
      }
    }

    const existing = getPending(email);
    const now = Date.now();
    if (existing?.lastSentAt && now - existing.lastSentAt < config.otp.resendCooldownMs) {
      const retryAfter = Math.ceil((config.otp.resendCooldownMs - (now - existing.lastSentAt)) / 1000);
      return res.status(429).json({
        error: `Yangi kodni ${retryAfter} soniyadan keyin so‘rashingiz mumkin.`,
        retryAfter
      });
    }

    const code = String(crypto.randomInt(1000, 10000));
    const [codeHash, passwordHash] = await Promise.all([
      bcrypt.hash(code, config.bcryptRounds),
      bcrypt.hash(password, config.bcryptRounds)
    ]);

    const record = {
      firstName,
      lastName,
      email,
      passwordHash,
      codeHash,
      expiresAt: now + config.otp.ttlMs,
      lastSentAt: now,
      attempts: 0,
      verifiedTokenHash: null,
      verifiedUntil: null
    };

    await sendVerificationCodeEmail({ to: email, firstName, code });
    setPending(email, record);

    return res.status(200).json({
      sent: true,
      email,
      expiresIn: Math.floor(config.otp.ttlMs / 1000),
      retryAfter: Math.floor(config.otp.resendCooldownMs / 1000)
    });
  } catch (error) {
    return next(error);
  }
});

// POST /api/auth/resend-code
router.post("/resend-code", sendLimiter, async (req, res, next) => {
  try {
    const email = normalizeEmail(req.body?.email);
    if (!emailRegex.test(email)) {
      return res.status(400).json({ error: "Gmail manzili noto‘g‘ri." });
    }

    const existing = getPending(email);
    if (!existing) {
      return res.status(404).json({
        error: "Faol ro‘yxatdan o‘tish so‘rovi topilmadi. Formani qayta to‘ldirib yuboring."
      });
    }

    const now = Date.now();
    if (existing.lastSentAt && now - existing.lastSentAt < config.otp.resendCooldownMs) {
      const retryAfter = Math.ceil((config.otp.resendCooldownMs - (now - existing.lastSentAt)) / 1000);
      return res.status(429).json({
        error: `Yangi kodni ${retryAfter} soniyadan keyin qayta yuborishingiz mumkin.`,
        retryAfter
      });
    }

    const code = String(crypto.randomInt(1000, 10000));
    const codeHash = await bcrypt.hash(code, config.bcryptRounds);

    await sendVerificationCodeEmail({ to: email, firstName: existing.firstName, code });

    setPending(email, {
      ...existing,
      codeHash,
      expiresAt: now + config.otp.ttlMs,
      lastSentAt: now,
      attempts: 0,
      verifiedTokenHash: null,
      verifiedUntil: null
    });

    return res.status(200).json({
      sent: true,
      email,
      expiresIn: Math.floor(config.otp.ttlMs / 1000),
      retryAfter: Math.floor(config.otp.resendCooldownMs / 1000)
    });
  } catch (error) {
    return next(error);
  }
});

// POST /api/auth/verify-code
router.post("/verify-code", verifyLimiter, async (req, res, next) => {
  try {
    const email = normalizeEmail(req.body?.email);
    const code = String(req.body?.code || "").trim();

    if (!emailRegex.test(email) || !codeRegex.test(code)) {
      return res.status(400).json({ error: "Email yoki 4 xonali kod noto‘g‘ri." });
    }

    const record = getPending(email);
    if (!record || !record.codeHash) {
      return res.status(404).json({
        error: "Tasdiqlash kodi topilmadi. Yangi kod so‘rang."
      });
    }

    const now = Date.now();
    if (!record.expiresAt || record.expiresAt <= now) {
      deletePending(email);
      return res.status(410).json({
        error: "Kodning 5 daqiqalik muddati tugagan. Yangi kod so‘rang."
      });
    }

    if ((record.attempts || 0) >= config.otp.maxAttempts) {
      deletePending(email);
      return res.status(429).json({
        error: "Urinishlar soni tugadi. Yangi kod so‘rang."
      });
    }

    const matched = await bcrypt.compare(code, record.codeHash);
    if (!matched) {
      const nextAttempts = (record.attempts || 0) + 1;
      if (nextAttempts >= config.otp.maxAttempts) {
        deletePending(email);
        return res.status(429).json({
          error: "Noto‘g‘ri urinishlar limiti tugadi. Yangi kod so‘rang."
        });
      }
      setPending(email, { ...record, attempts: nextAttempts });
      const remaining = config.otp.maxAttempts - nextAttempts;
      return res.status(400).json({
        error: `Tasdiqlash kodi noto‘g‘ri. Yana ${remaining} ta urinish qoldi.`
      });
    }

    const verificationToken = crypto.randomBytes(32).toString("hex");
    setPending(email, {
      ...record,
      codeHash: null,
      verifiedTokenHash: sha256(verificationToken),
      verifiedUntil: now + config.otp.verifiedTokenTtlMs
    });

    return res.status(200).json({
      verified: true,
      verificationToken,
      email: record.email,
      firstName: record.firstName,
      lastName: record.lastName,
      adminEnabled: Boolean(getAdminAuth())
    });
  } catch (error) {
    return next(error);
  }
});

// POST /api/auth/complete-registration
// Firebase user yaratilgandan keyin tokenni tekshiradi va agar Firebase Admin SDK
// sozlangan bo‘lsa emailVerified: true qilib tasdiqlaydi.
router.post("/complete-registration", verifyLimiter, async (req, res, next) => {
  try {
    const email = normalizeEmail(req.body?.email);
    const verificationToken = String(req.body?.verificationToken || "");
    const idToken = String(req.body?.idToken || "");

    if (!emailRegex.test(email) || !verificationToken) {
      return res.status(400).json({ error: "Tasdiqlash ma’lumotlari noto‘g‘ri." });
    }

    const record = getPending(email);
    if (!record || !record.verifiedTokenHash) {
      return res.status(403).json({ error: "Email tasdiqlanmagan. Kodni qayta tasdiqlang." });
    }

    if (!record.verifiedUntil || record.verifiedUntil <= Date.now()) {
      deletePending(email);
      return res.status(410).json({ error: "Tasdiqlash muddati tugagan. Qaytadan boshlang." });
    }

    if (!safeEqualHex(record.verifiedTokenHash, sha256(verificationToken))) {
      return res.status(403).json({ error: "Tasdiqlash tokeni noto‘g‘ri." });
    }

    let emailVerified = false;
    const adminAuth = getAdminAuth();
    if (adminAuth && idToken) {
      const decoded = await adminAuth.verifyIdToken(idToken);
      if (normalizeEmail(decoded.email) !== email) {
        return res.status(403).json({ error: "Token email manzili mos kelmadi." });
      }
      await adminAuth.updateUser(decoded.uid, { emailVerified: true });
      emailVerified = true;
    }

    deletePending(email);
    return res.status(200).json({ completed: true, emailVerified });
  } catch (error) {
    return next(error);
  }
});

export default router;
