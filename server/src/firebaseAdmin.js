import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import admin from "firebase-admin";
import { config } from "./config.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
let adminAuthInstance = null;
let initAttempted = false;

function initFirebaseAdmin() {
  if (initAttempted) return adminAuthInstance;
  initAttempted = true;

  try {
    let serviceAccount = null;

    if (config.firebaseServiceAccountJson) {
      serviceAccount = JSON.parse(config.firebaseServiceAccountJson);
    } else if (config.firebaseServiceAccountPath) {
      const resolved = path.isAbsolute(config.firebaseServiceAccountPath)
        ? config.firebaseServiceAccountPath
        : path.resolve(__dirname, "..", config.firebaseServiceAccountPath);
      if (fs.existsSync(resolved)) {
        serviceAccount = JSON.parse(fs.readFileSync(resolved, "utf8"));
      }
    }

    if (!serviceAccount) {
      console.log("ℹ️  Firebase Admin SDK ulanmagan (ixtiyoriy serviceAccountKey.json topilmadi).");
      return null;
    }

    if (!admin.apps.length) {
      admin.initializeApp({
        credential: admin.credential.cert(serviceAccount)
      });
    }
    adminAuthInstance = admin.auth();
    console.log("✅ Firebase Admin SDK ulandi.");
    return adminAuthInstance;
  } catch (error) {
    console.warn("⚠️  Firebase Admin SDK ishga tushmadi:", error.message);
    return null;
  }
}

export const getAdminAuth = () => initFirebaseAdmin();
