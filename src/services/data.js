import {
  addDoc, collection, deleteDoc, doc, getDoc, getDocs, limit, orderBy, query, serverTimestamp, setDoc, updateDoc
} from "firebase/firestore";
import { httpsCallable } from "firebase/functions";
import { db, functions } from "../firebase/config.js";
import {
  DEMO_UID, isDemoUid, readDemoCollection, readDemoProfile, readDemoProgress,
  saveDemoCollection, saveDemoProfile, saveDemoProgress
} from "../utils/demoStorage.js";

const userRef = (uid) => doc(db, "users", uid);
const subcollection = (uid, name) => collection(db, "users", uid, name);
const pendingProfileKey = (uid) => `studyHeroPendingProfile:${uid}`;
const isDemo = isDemoUid;
const requireFirebase = () => {
  if (!db || !functions) throw new Error("Firebase sozlanmagan. .env.local qiymatlarini tekshirib, ilovani qayta ishga tushiring.");
};
const createId = () => globalThis.crypto?.randomUUID?.() || `demo-${Date.now()}-${Math.random().toString(36).slice(2)}`;
const now = () => new Date().toISOString();
const dateKey = () => now().slice(0, 10);
const weekKey = () => {
  const monday = new Date(`${dateKey()}T00:00:00Z`);
  monday.setUTCDate(monday.getUTCDate() - ((monday.getUTCDay() + 6) % 7));
  return monday.toISOString().slice(0, 10);
};
const sortByDate = (records, field, descending = true) => [...records].sort((a, b) => {
  const value = (record) => {
    const date = record[field];
    return date?.toMillis ? date.toMillis() : new Date(date || 0).getTime();
  };
  return descending ? value(b) - value(a) : value(a) - value(b);
});
const updateDemoCollection = (name, update, uid) => {
  const records = readDemoCollection(name, uid);
  const next = update(records);
  saveDemoCollection(name, next, uid);
  return next;
};
const updateDemoRecord = (name, recordId, changes, uid) => updateDemoCollection(name, (records) => {
  let found = false;
  const next = records.map((record) => {
    if (record.id !== recordId) return record;
    found = true;
    return { ...record, ...changes };
  });
  if (!found) throw new Error("Ma’lumot topilmadi yoki o‘chirib yuborilgan.");
  return next;
});
const getPendingProfileChanges = (uid) => {
  const stored = localStorage.getItem(pendingProfileKey(uid));
  return stored ? JSON.parse(stored) : {};
};
export function saveProfileChangesLocally(uid, changes) {
  const pending = { ...getPendingProfileChanges(uid), ...changes };
  localStorage.setItem(pendingProfileKey(uid), JSON.stringify(pending));
}
export async function syncProfileChanges(uid) {
  const pending = getPendingProfileChanges(uid);
  if (!Object.keys(pending).length) return false;
  requireFirebase();
  await updateDoc(userRef(uid), { ...pending, updatedAt: serverTimestamp() });
  if (pending.firstName !== undefined || pending.lastName !== undefined || pending.avatar !== undefined) {
    const profile = await getProfile(uid);
    if (profile) {
      await updateDoc(doc(db, "publicProfiles", uid), {
        displayName: `${profile.firstName || ""} ${profile.lastName || ""}`.trim(),
        avatar: profile.avatar || "", updatedAt: serverTimestamp()
      });
    }
  }
  const latest = getPendingProfileChanges(uid);
  const remaining = Object.fromEntries(
    Object.entries(latest).filter(([key, value]) => !Object.is(value, pending[key]))
  );
  if (Object.keys(remaining).length) localStorage.setItem(pendingProfileKey(uid), JSON.stringify(remaining));
  else localStorage.removeItem(pendingProfileKey(uid));
  return true;
}

export async function getProfile(uid) {
  if (isDemo(uid)) return readDemoProfile(uid);
  requireFirebase();
  const snapshot = await getDoc(userRef(uid));
  return snapshot.exists() ? { ...snapshot.data(), ...getPendingProfileChanges(uid) } : null;
}

export async function createProfile(user, firstName, lastName) {
  requireFirebase();
  const safeFirstName = (firstName || "").trim();
  const safeLastName = (lastName || "").trim();
  const avatar = user.photoURL || "";
  const profile = {
    uid: user.uid, firstName: safeFirstName, lastName: safeLastName, email: user.email || "", avatar,
    dailyGoal: 60, theme: "dark", xp: 0, level: 1, streak: 0, completedTasks: 0, studyMinutes: 0,
    createdAt: serverTimestamp()
  };
  await setDoc(userRef(user.uid), profile);
  await setDoc(doc(db, "publicProfiles", user.uid), {
    displayName: `${safeFirstName} ${safeLastName}`.trim() || user.email || "O‘quvchi",
    avatar, xp: 0, level: 1, updatedAt: serverTimestamp()
  });
  return profile;
}

export async function ensureProfile(user, fallbackFirstName = "", fallbackLastName = "") {
  requireFirebase();
  const existing = await getProfile(user.uid);
  if (existing) return existing;
  const parts = (user.displayName || "").trim().split(/\s+/).filter(Boolean);
  const firstName = fallbackFirstName.trim() || parts[0] || user.email?.split("@")[0] || "O‘quvchi";
  const lastName = fallbackLastName.trim() || parts.slice(1).join(" ") || "";
  return createProfile(user, firstName, lastName);
}

export async function updateProfile(uid, changes) {
  if (isDemo(uid)) {
    const profile = readDemoProfile(uid);
    if (!profile) throw new Error("Demo profilingiz topilmadi. Qayta kiring.");
    saveDemoProfile({ ...profile, ...changes, updatedAt: now() });
    return;
  }
  requireFirebase();
  saveProfileChangesLocally(uid, changes);
  await syncProfileChanges(uid);
}

export async function listCollection(uid, name, sortField = "createdAt") {
  if (isDemo(uid)) return sortByDate(readDemoCollection(name, uid), sortField);
  requireFirebase();
  const ref = subcollection(uid, name);
  const snapshot = await getDocs(query(ref, orderBy(sortField, "desc")));
  return snapshot.docs.map((item) => ({ id: item.id, ...item.data() }));
}

export async function addTask(uid, task) {
  if (isDemo(uid)) {
    const record = { ...task, id: createId(), completed: false, createdAt: now() };
    updateDemoCollection("tasks", (records) => [record, ...records], uid);
    return { id: record.id };
  }
  requireFirebase();
  return addDoc(subcollection(uid, "tasks"), { ...task, completed: false, createdAt: serverTimestamp() });
}

export async function editTask(uid, taskId, changes) {
  if (isDemo(uid)) return updateDemoRecord("tasks", taskId, changes, uid);
  requireFirebase();
  return updateDoc(doc(db, "users", uid, "tasks", taskId), changes);
}

export async function removeTask(uid, taskId) {
  if (isDemo(uid)) {
    const records = readDemoCollection("tasks", uid);
    if (!records.some((record) => record.id === taskId)) throw new Error("Vazifa topilmadi.");
    saveDemoCollection("tasks", records.filter((record) => record.id !== taskId), uid);
    return;
  }
  requireFirebase();
  return deleteDoc(doc(db, "users", uid, "tasks", taskId));
}

export async function completeTask(uid, taskId) {
  if (isDemo(uid)) {
    const task = readDemoCollection("tasks", uid).find((record) => record.id === taskId);
    const profile = readDemoProfile(uid);
    if (!task || !profile) throw new Error("Vazifa yoki demo profil topilmadi.");
    if (task.completed) return { data: { alreadyCompleted: true, xp: profile.xp || 0 } };
    const reward = Number(task.xpReward);
    if (!Number.isInteger(reward) || reward < 5 || reward > 50) throw new Error("Vazifa XP mukofoti noto‘g‘ri.");
    const xp = (profile.xp || 0) + reward;
    updateDemoRecord("tasks", taskId, { completed: true, completedAt: now() }, uid);
    saveDemoProfile({ ...profile, xp, level: Math.floor(xp / 500) + 1, completedTasks: (profile.completedTasks || 0) + 1 });
    updateDemoCollection("weeklyXp", (records) => {
      const week = weekKey();
      const weekly = records.find((record) => record.week === week);
      if (weekly) return records.map((record) => record.week === week ? { ...record, xp: weekly.xp + reward } : record);
      return [...records, { week, xp: reward }];
    }, uid);
    return { data: { alreadyCompleted: false, xp, level: Math.floor(xp / 500) + 1, earned: reward } };
  }
  requireFirebase();
  return httpsCallable(functions, "completeTask")({ taskId });
}

export async function completeLesson(uid, subjectId, lessonId, minutes) {
  if (isDemo(uid)) {
    if (!Number.isInteger(minutes) || minutes < 1 || minutes > 120) throw new Error("Dars davomiyligi noto‘g‘ri.");
    const progress = readDemoProgress(subjectId, uid);
    if (progress[lessonId]) return { data: { alreadyCompleted: true } };
    const today = dateKey();
    const study = readDemoProgress("study", uid);
    const profile = readDemoProfile(uid);
    if (!profile) throw new Error("Demo profilingiz topilmadi. Qayta kiring.");
    const lastDay = profile.lastStudyDate || "";
    const yesterday = new Date(`${today}T00:00:00Z`);
    yesterday.setUTCDate(yesterday.getUTCDate() - 1);
    const streak = lastDay === today ? (profile.streak || 0)
      : lastDay === yesterday.toISOString().slice(0, 10) ? (profile.streak || 0) + 1 : 1;
    saveDemoProgress(subjectId, { ...progress, [lessonId]: true }, uid);
    saveDemoProgress("study", { ...study, [today]: (study[today] || 0) + minutes }, uid);
    saveDemoProfile({
      ...profile, studyMinutes: (profile.studyMinutes || 0) + minutes,
      streak, lastStudyDate: today
    });
    return { data: { alreadyCompleted: false, minutes, streak } };
  }
  requireFirebase();
  return httpsCallable(functions, "completeLesson")({ subjectId, lessonId, minutes });
}

export async function saveResult(uid, result) {
  if (isDemo(uid)) {
    const record = { ...result, id: createId(), createdAt: now() };
    updateDemoCollection("results", (records) => [record, ...records], uid);
    return { id: record.id };
  }
  requireFirebase();
  return addDoc(subcollection(uid, "results"), { ...result, createdAt: serverTimestamp() });
}

export async function savePlan(uid, plan) {
  if (isDemo(uid)) {
    const record = { ...plan, id: createId(), completed: false, createdAt: now() };
    updateDemoCollection("plans", (records) => [record, ...records], uid);
    return { id: record.id };
  }
  requireFirebase();
  return addDoc(subcollection(uid, "plans"), { ...plan, completed: false, createdAt: serverTimestamp() });
}

export async function editPlan(uid, planId, changes) {
  if (isDemo(uid)) return updateDemoRecord("plans", planId, changes, uid);
  requireFirebase();
  return updateDoc(doc(db, "users", uid, "plans", planId), changes);
}

export async function removePlan(uid, planId) {
  if (isDemo(uid)) {
    const records = readDemoCollection("plans", uid);
    if (!records.some((record) => record.id === planId)) throw new Error("Reja topilmadi.");
    saveDemoCollection("plans", records.filter((record) => record.id !== planId), uid);
    return;
  }
  requireFirebase();
  return deleteDoc(doc(db, "users", uid, "plans", planId));
}

export async function getLeaderboard(uid) {
  if (isDemo(uid)) {
    const profile = readDemoProfile(uid);
    return profile ? [{
      id: uid, displayName: `${profile.firstName || ""} ${profile.lastName || ""}`.trim(),
      avatar: profile.avatar || "", xp: profile.xp || 0, level: profile.level || 1
    }] : [];
  }
  requireFirebase();
  const snapshot = await getDocs(query(collection(db, "publicProfiles"), orderBy("xp", "desc"), limit(100)));
  return snapshot.docs.map((item) => ({ id: item.id, ...item.data() }));
}

export async function getWeeklyLeaderboard(uid) {
  if (isDemo(uid)) {
    const profile = readDemoProfile(uid);
    const week = weekKey();
    const totals = readDemoCollection("weeklyXp", uid);
    const weeklyXp = totals.find((entry) => entry.week === week)?.xp || 0;
    const rows = profile && weeklyXp ? [{
      id: uid, displayName: `${profile.firstName || ""} ${profile.lastName || ""}`.trim(),
      avatar: profile.avatar || "", xp: profile.xp || 0, level: profile.level || 1, weeklyXp
    }] : [];
    return { data: { week, rows } };
  }
  requireFirebase();
  return httpsCallable(functions, "getWeeklyLeaderboard")({});
}

export async function markLesson(uid, subjectId, lessonId) {
  if (isDemo(uid)) {
    const progress = readDemoProgress(subjectId, uid);
    saveDemoProgress(subjectId, { ...progress, [lessonId]: true }, uid);
    return;
  }
  requireFirebase();
  await setDoc(doc(db, "users", uid, "progress", subjectId), { [lessonId]: true }, { merge: true });
}

export async function getProgress(uid, subjectId) {
  if (isDemo(uid)) return readDemoProgress(subjectId, uid);
  requireFirebase();
  const snapshot = await getDoc(doc(db, "users", uid, "progress", subjectId));
  return snapshot.exists() ? snapshot.data() : {};
}
