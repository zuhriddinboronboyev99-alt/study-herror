import crypto from "crypto";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.resolve(__dirname, "../data");
const STORE_FILE = path.join(DATA_DIR, "pending-registrations.json");

const records = new Map();

const hashEmail = (email) =>
  crypto.createHash("sha256").update(email.trim().toLowerCase()).digest("hex");

function loadStore() {
  try {
    if (!fs.existsSync(STORE_FILE)) return;
    const raw = fs.readFileSync(STORE_FILE, "utf8");
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return;
    const now = Date.now();
    for (const [key, value] of Object.entries(parsed)) {
      if (value && (value.expiresAt > now || value.verifiedUntil > now)) {
        records.set(key, value);
      }
    }
  } catch {
    // Buzilgan fayl bo‘lsa, bo‘sh xotiradan boshlaymiz.
  }
}

function saveStore() {
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    const tmpFile = `${STORE_FILE}.tmp`;
    const serialized = JSON.stringify(Object.fromEntries(records.entries()), null, 2);
    fs.writeFileSync(tmpFile, serialized, "utf8");
    fs.renameSync(tmpFile, STORE_FILE);
  } catch (error) {
    console.error("OTP store write error:", error.message);
  }
}

function pruneExpired() {
  const now = Date.now();
  let changed = false;
  for (const [key, value] of records.entries()) {
    const codeExpired = !value.expiresAt || value.expiresAt <= now;
    const tokenExpired = !value.verifiedUntil || value.verifiedUntil <= now;
    if (codeExpired && tokenExpired) {
      records.delete(key);
      changed = true;
    }
  }
  if (changed) saveStore();
}

loadStore();
setInterval(pruneExpired, 60 * 1000).unref();

export function getPending(email) {
  pruneExpired();
  return records.get(hashEmail(email)) || null;
}

export function setPending(email, record) {
  records.set(hashEmail(email), record);
  saveStore();
}

export function deletePending(email) {
  const deleted = records.delete(hashEmail(email));
  if (deleted) saveStore();
}
