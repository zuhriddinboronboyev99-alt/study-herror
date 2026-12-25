const { onCall, HttpsError } = require("firebase-functions/v2/https");
const { initializeApp } = require("firebase-admin/app");
const { getFirestore, FieldValue } = require("firebase-admin/firestore");
const { getAuth } = require("firebase-admin/auth");
const { defineSecret } = require("firebase-functions/params");
const nodemailer = require("nodemailer");
const crypto = require("crypto");

const SMTP_HOST = defineSecret("SMTP_HOST");
const SMTP_PORT = defineSecret("SMTP_PORT");
const SMTP_USER = defineSecret("SMTP_USER");
const SMTP_PASS = defineSecret("SMTP_PASS");
const SMTP_FROM = defineSecret("SMTP_FROM");

initializeApp();
const db = getFirestore();
const validId = (value) => typeof value === "string" && /^[a-z0-9-]{1,80}$/i.test(value);
const validTaskId = (value) => typeof value === "string" && /^[a-z0-9_-]{1,120}$/i.test(value);
const hashesEqual = (a, b) => {
  if (typeof a !== "string" || typeof b !== "string") return false;
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  return bufA.length === bufB.length && crypto.timingSafeEqual(bufA, bufB);
};
const utcDay = () => new Date().toISOString().slice(0, 10);
const weekKey = (date = new Date()) => {
  const monday = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  monday.setUTCDate(monday.getUTCDate() - ((monday.getUTCDay() + 6) % 7));
  return monday.toISOString().slice(0, 10);
};

exports.completeTask = onCall(async (request) => {
  if (!request.auth) throw new HttpsError("unauthenticated", "Davom etish uchun tizimga kiring.");
  const uid = request.auth.uid;
  const taskId = request.data && request.data.taskId;
  if (!validTaskId(taskId)) throw new HttpsError("invalid-argument", "Vazifa identifikatori noto‘g‘ri.");

  const taskRef = db.doc(`users/${uid}/tasks/${taskId}`);
  const userRef = db.doc(`users/${uid}`);
  const profileRef = db.doc(`publicProfiles/${uid}`);
  const weeklyRef = db.doc(`weeklyXp/${weekKey()}/users/${uid}`);
  const outcome = await db.runTransaction(async (tx) => {
    const [taskSnap, userSnap, weeklySnap, publicSnap] = await Promise.all([
      tx.get(taskRef), tx.get(userRef), tx.get(weeklyRef), tx.get(profileRef)
    ]);
    if (!taskSnap.exists || !userSnap.exists) throw new HttpsError("not-found", "Vazifa yoki profil topilmadi.");
    if (taskSnap.data().completed) return { alreadyCompleted: true, xp: userSnap.data().xp || 0 };

    const reward = taskSnap.data().xpReward;
    if (!Number.isInteger(reward) || reward < 5 || reward > 50) throw new HttpsError("failed-precondition", "Vazifa mukofoti noto‘g‘ri.");
    const currentXp = userSnap.data().xp || 0;
    const xp = currentXp + reward;
    const level = Math.floor(xp / 500) + 1;
    tx.update(taskRef, { completed: true, completedAt: FieldValue.serverTimestamp() });
    tx.update(userRef, {
      xp,
      level,
      completedTasks: (userSnap.data().completedTasks || 0) + 1,
      updatedAt: FieldValue.serverTimestamp()
    });
    tx.set(weeklyRef, { xp: (weeklySnap.data()?.xp || 0) + reward, updatedAt: FieldValue.serverTimestamp() }, { merge: true });
    if (publicSnap.exists) tx.update(profileRef, { xp, level, updatedAt: FieldValue.serverTimestamp() });
    return { alreadyCompleted: false, xp, level, earned: reward };
  });
  return outcome;
});

exports.completeLesson = onCall(async (request) => {
  if (!request.auth) throw new HttpsError("unauthenticated", "Davom etish uchun tizimga kiring.");
  const { subjectId, lessonId, minutes } = request.data || {};
  if (!validId(subjectId) || !validId(lessonId) || !Number.isInteger(minutes) || minutes < 1 || minutes > 120) {
    throw new HttpsError("invalid-argument", "Dars ma’lumotlari noto‘g‘ri.");
  }
  const uid = request.auth.uid;
  const lessonRef = db.doc(`users/${uid}/progress/${subjectId}`);
  const studyRef = db.doc(`users/${uid}/progress/study`);
  const userRef = db.doc(`users/${uid}`);
  return db.runTransaction(async (tx) => {
    const [lessonSnap, studySnap, userSnap] = await Promise.all([tx.get(lessonRef), tx.get(studyRef), tx.get(userRef)]);
    if (!userSnap.exists) throw new HttpsError("not-found", "Profil topilmadi.");
    if (lessonSnap.data()?.[lessonId]) return { alreadyCompleted: true };
    const today = utcDay();
    const study = studySnap.data() || {};
    const user = userSnap.data();
    const lastDay = user.lastStudyDate || "";
    const previous = new Date(`${today}T00:00:00Z`);
    previous.setUTCDate(previous.getUTCDate() - 1);
    const yesterday = previous.toISOString().slice(0, 10);
    const streak = lastDay === today ? (user.streak || 0) : lastDay === yesterday ? (user.streak || 0) + 1 : 1;
    tx.set(lessonRef, { [lessonId]: true }, { merge: true });
    tx.set(studyRef, { [today]: (study[today] || 0) + minutes }, { merge: true });
    tx.update(userRef, {
      studyMinutes: (user.studyMinutes || 0) + minutes,
      streak,
      lastStudyDate: today,
      updatedAt: FieldValue.serverTimestamp()
    });
    return { alreadyCompleted: false, minutes, streak };
  });
});

exports.getWeeklyLeaderboard = onCall(async (request) => {
  if (!request.auth) throw new HttpsError("unauthenticated", "Davom etish uchun tizimga kiring.");
  const week = weekKey();
  const snapshot = await db.collection(`weeklyXp/${week}/users`).orderBy("xp", "desc").limit(100).get();
  const rows = await Promise.all(snapshot.docs.map(async (entry) => {
    const profileSnap = await db.doc(`publicProfiles/${entry.id}`).get();
    if (!profileSnap.exists) return null;
    return { id: entry.id, ...profileSnap.data(), weeklyXp: entry.data().xp || 0 };
  }));
  return { week, rows: rows.filter(Boolean) };
});


// Email orqali 4 xonali ro‘yxatdan o‘tish kodini yuborish.
const emailKey = (email) => crypto.createHash("sha256").update(email.toLowerCase()).digest("hex");
const codeHash = (email, code) => crypto.createHash("sha256")
  .update(`${email.toLowerCase()}:${code}:${SMTP_PASS.value().trim()}`).digest("hex");

const createTransporter = () => {
  const host = SMTP_HOST.value().trim();
  const port = Number((SMTP_PORT.value() || "587").trim());
  const user = SMTP_USER.value().trim();
  const pass = SMTP_PASS.value().trim();
  return nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    auth: { user, pass }
  });
};

exports.sendRegistrationCode = onCall({
  secrets: [SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, SMTP_FROM]
}, async (request) => {
  const email = String(request.data?.email || "").trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new HttpsError("invalid-argument", "Email manzili noto‘g‘ri.");
  }

  try {
    await getAuth().getUserByEmail(email);
    throw new HttpsError("already-exists", "Bu email bilan hisob allaqachon mavjud.");
  } catch (error) {
    if (error instanceof HttpsError) throw error;
    if (error.code !== "auth/user-not-found") throw error;
  }

  const ref = db.doc(`registrationCodes/${emailKey(email)}`);
  const previous = await ref.get();
  const now = Date.now();
  if (previous.exists && previous.data().lastSentAt && now - previous.data().lastSentAt.toMillis() < 60_000) {
    throw new HttpsError("resource-exhausted", "Yangi kodni 1 daqiqadan keyin yuborishingiz mumkin.");
  }

  const code = String(crypto.randomInt(1000, 10000));
  await ref.set({
    email,
    codeHash: codeHash(email, code),
    expiresAt: new Date(now + 10 * 60_000),
    lastSentAt: FieldValue.serverTimestamp(),
    attempts: 0,
    verifiedTokenHash: null,
    verifiedUntil: null
  });

  const transporter = createTransporter();

  try {
    await transporter.sendMail({
      from: SMTP_FROM.value().trim() || SMTP_USER.value().trim(),
      to: email,
      subject: "StudyHero — tasdiqlash kodi",
      text: `StudyHero ro‘yxatdan o‘tish kodingiz: ${code}. Kod 10 daqiqa amal qiladi. Uni hech kimga bermang.`,
      html: `<div style="font-family:Arial,sans-serif;padding:24px"><h2>StudyHero</h2><p>Ro‘yxatdan o‘tishni yakunlash uchun ushbu kodni kiriting:</p><div style="font-size:32px;font-weight:bold;letter-spacing:8px">${code}</div><p>Kod 10 daqiqa amal qiladi. Uni hech kimga bermang.</p></div>`
    });
  } catch (error) {
    await ref.delete();
    console.error("Registration email failed:", error);
    throw new HttpsError("internal", "Email yuborilmadi. SMTP sozlamalarini tekshiring.");
  }
  return { sent: true };
});

exports.sendLoginCode = onCall({
  secrets: [SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, SMTP_FROM]
}, async (request) => {
  const email = String(request.data?.email || "").trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new HttpsError("invalid-argument", "Email manzili noto‘g‘ri.");
  }

  let user;
  try {
    user = await getAuth().getUserByEmail(email);
  } catch (error) {
    if (error.code === "auth/user-not-found") {
      throw new HttpsError("not-found", "Bu email bilan ro‘yxatdan o‘tgan hisob topilmadi.");
    }
    throw error;
  }

  const ref = db.doc(`loginCodes/${emailKey(email)}`);
  const previous = await ref.get();
  const now = Date.now();
  if (previous.exists && previous.data().lastSentAt && now - previous.data().lastSentAt.toMillis() < 60_000) {
    throw new HttpsError("resource-exhausted", "Yangi kodni 1 daqiqadan keyin yuborishingiz mumkin.");
  }

  const code = String(crypto.randomInt(1000, 10000));
  const hash = crypto.createHash("sha256")
    .update(`${email}:${code}:${SMTP_PASS.value().trim()}`).digest("hex");
  await ref.set({
    email,
    uid: user.uid,
    codeHash: hash,
    expiresAt: new Date(now + 10 * 60_000),
    lastSentAt: FieldValue.serverTimestamp(),
    attempts: 0
  });

  const transporter = createTransporter();

  try {
    await transporter.sendMail({
      from: SMTP_FROM.value().trim() || SMTP_USER.value().trim(),
      to: email,
      subject: "StudyHero — kirish kodi",
      text: `StudyHero kirish kodingiz: ${code}. Kod 10 daqiqa amal qiladi. Uni hech kimga bermang.`,
      html: `<div style="font-family:Arial,sans-serif;padding:24px"><h2>StudyHero</h2><p>Hisobingizga kirish uchun 4 xonali kod:</p><div style="font-size:32px;font-weight:bold;letter-spacing:8px">${code}</div><p>Kod 10 daqiqa amal qiladi. Uni hech kimga bermang.</p></div>`
    });
  } catch (error) {
    await ref.delete();
    console.error("Login email failed:", error);
    throw new HttpsError("internal", "Email yuborilmadi. SMTP sozlamalarini tekshiring.");
  }
  return { sent: true };
});

exports.verifyLoginCode = onCall({
  secrets: [SMTP_PASS]
}, async (request) => {
  const email = String(request.data?.email || "").trim().toLowerCase();
  const code = String(request.data?.code || "").trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !/^\d{4}$/.test(code)) {
    throw new HttpsError("invalid-argument", "Email yoki 4 xonali kod noto‘g‘ri.");
  }

  const ref = db.doc(`loginCodes/${emailKey(email)}`);
  const snap = await ref.get();
  if (!snap.exists) throw new HttpsError("not-found", "Kirish kodi topilmadi. Yangi kod so‘rang.");
  const data = snap.data();
  if (!data.expiresAt || data.expiresAt.toMillis() < Date.now()) {
    await ref.delete();
    throw new HttpsError("deadline-exceeded", "Kod muddati tugagan. Yangi kod so‘rang.");
  }
  if ((data.attempts || 0) >= 5) {
    await ref.delete();
    throw new HttpsError("resource-exhausted", "Urinishlar soni tugadi. Yangi kod so‘rang.");
  }

  const hash = crypto.createHash("sha256")
    .update(`${email}:${code}:${SMTP_PASS.value().trim()}`).digest("hex");
  if (!hashesEqual(data.codeHash, hash)) {
    await ref.update({ attempts: FieldValue.increment(1) });
    throw new HttpsError("permission-denied", "Tasdiqlash kodi noto‘g‘ri.");
  }

  await getAuth().updateUser(data.uid, { emailVerified: true });
  const customToken = await getAuth().createCustomToken(data.uid);
  await ref.delete();
  return { customToken };
});

exports.verifyRegistrationCode = onCall({
  secrets: [SMTP_PASS]
}, async (request) => {
  const email = String(request.data?.email || "").trim().toLowerCase();
  const code = String(request.data?.code || "").trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !/^\d{4}$/.test(code)) {
    throw new HttpsError("invalid-argument", "Email yoki 4 xonali kod noto‘g‘ri.");
  }

  const ref = db.doc(`registrationCodes/${emailKey(email)}`);
  const snap = await ref.get();
  if (!snap.exists) throw new HttpsError("not-found", "Tasdiqlash kodi topilmadi. Yangi kod so‘rang.");
  const data = snap.data();
  if (!data.expiresAt || data.expiresAt.toMillis() < Date.now()) {
    await ref.delete();
    throw new HttpsError("deadline-exceeded", "Kod muddati tugagan. Yangi kod so‘rang.");
  }
  if ((data.attempts || 0) >= 5) {
    await ref.delete();
    throw new HttpsError("resource-exhausted", "Urinishlar soni tugadi. Yangi kod so‘rang.");
  }
  if (!hashesEqual(data.codeHash, codeHash(email, code))) {
    await ref.update({ attempts: FieldValue.increment(1) });
    throw new HttpsError("permission-denied", "Tasdiqlash kodi noto‘g‘ri.");
  }

  const token = crypto.randomBytes(32).toString("hex");
  await ref.update({
    verifiedTokenHash: crypto.createHash("sha256").update(token).digest("hex"),
    verifiedUntil: new Date(Date.now() + 10 * 60_000),
    codeHash: FieldValue.delete()
  });
  return { verificationToken: token };
});

exports.finalizeRegistration = onCall(async (request) => {
  if (!request.auth) throw new HttpsError("unauthenticated", "Avval hisob yarating.");
  const email = String(request.auth.token.email || "").trim().toLowerCase();
  if (!email) throw new HttpsError("permission-denied", "Email manzili topilmadi.");

  const ref = db.doc(`registrationCodes/${emailKey(email)}`);
  const snap = await ref.get();
  if (!snap.exists) throw new HttpsError("permission-denied", "Email tasdiqlanmagan. Kodni qayta tasdiqlang.");
  const data = snap.data();
  const verificationToken = String(request.data?.verificationToken || "");
  const suppliedHash = crypto.createHash("sha256").update(verificationToken).digest("hex");
  if (!data.verifiedTokenHash || !verificationToken || !hashesEqual(data.verifiedTokenHash, suppliedHash)
      || !data.verifiedUntil || data.verifiedUntil.toMillis() < Date.now()) {
    throw new HttpsError("permission-denied", "Tasdiqlash muddati tugagan yoki token noto‘g‘ri. Yangi kod so‘rang.");
  }

  // Hisob faqat serverdagi tasdiqlangan email yozuvi mavjud bo‘lganda tasdiqlanadi.
  await getAuth().updateUser(request.auth.uid, { emailVerified: true });
  await ref.delete();
  return { verified: true };
});
