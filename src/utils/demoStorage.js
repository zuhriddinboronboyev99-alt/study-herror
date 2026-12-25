export const DEMO_UID = "study-hero-demo";
const PROFILE_KEY = "studyHeroDemoProfile";
const ACTIVE_PROFILE_KEY = "studyHeroActiveDemoProfile";

export function demoUidForEmail(email = "") {
  let hash = 2166136261;
  for (const character of email.trim().toLowerCase()) {
    hash = Math.imul(hash ^ character.charCodeAt(0), 16777619);
  }
  return `study-hero-demo-${(hash >>> 0).toString(36)}`;
}

export function isDemoUid(uid) {
  return uid === DEMO_UID || (typeof uid === "string" && uid.startsWith(`${DEMO_UID}-`));
}

const scopedProfileKey = (uid) => `${PROFILE_KEY}:${uid}`;
const collectionKey = (uid, name) => `studyHeroDemo:${uid}:${name}`;

const safeParse = (value, fallback) => {
  if (!value) return fallback;
  try { return JSON.parse(value); }
  catch { return fallback; }
};

export function readDemoProfile(uid) {
  if (uid) {
    const scoped = localStorage.getItem(scopedProfileKey(uid));
    if (scoped) return safeParse(scoped, null);
    if (uid !== DEMO_UID) return null;
  } else {
    const activeUid = localStorage.getItem(ACTIVE_PROFILE_KEY);
    if (activeUid) {
      const activeProfile = localStorage.getItem(scopedProfileKey(activeUid));
      if (activeProfile) return safeParse(activeProfile, null);
    }
  }
  const legacyProfile = localStorage.getItem(PROFILE_KEY);
  return safeParse(legacyProfile, null);
}

export function saveDemoProfile(profile) {
  const uid = profile.uid || DEMO_UID;
  const storedProfile = { ...profile, uid };
  localStorage.setItem(scopedProfileKey(uid), JSON.stringify(storedProfile));
  localStorage.setItem(ACTIVE_PROFILE_KEY, uid);
}

export function clearDemoProfile(uid = DEMO_UID) {
  localStorage.removeItem(scopedProfileKey(uid));
  if (localStorage.getItem(ACTIVE_PROFILE_KEY) === uid) localStorage.removeItem(ACTIVE_PROFILE_KEY);
  if (uid === DEMO_UID) localStorage.removeItem(PROFILE_KEY);
}

export function deactivateDemoSession() {
  localStorage.removeItem(ACTIVE_PROFILE_KEY);
  localStorage.removeItem(PROFILE_KEY);
}

export function readDemoCollection(name, uid = DEMO_UID) {
  const stored = localStorage.getItem(collectionKey(uid, name));
  if (stored) return safeParse(stored, []);
  if (uid === DEMO_UID) {
    const legacy = localStorage.getItem(`studyHeroDemo:${name}`);
    return safeParse(legacy, []);
  }
  return [];
}

export function saveDemoCollection(name, records, uid = DEMO_UID) {
  localStorage.setItem(collectionKey(uid, name), JSON.stringify(records));
}

export function readDemoProgress(subjectId, uid = DEMO_UID) {
  const stored = localStorage.getItem(collectionKey(uid, `progress:${subjectId}`));
  if (stored) return safeParse(stored, {});
  if (uid === DEMO_UID) {
    const legacy = localStorage.getItem(`studyHeroDemo:progress:${subjectId}`);
    return safeParse(legacy, {});
  }
  return {};
}

export function saveDemoProgress(subjectId, progress, uid = DEMO_UID) {
  localStorage.setItem(collectionKey(uid, `progress:${subjectId}`), JSON.stringify(progress));
}
