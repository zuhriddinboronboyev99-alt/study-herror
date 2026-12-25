import { createContext, useContext, useEffect, useMemo, useRef, useState } from "react";
import { onAuthStateChanged } from "firebase/auth";
import { auth, firebaseReady, missingFirebaseKeys } from "../firebase.js";
import { getProfile, syncProfileChanges } from "../services/data.js";
import { deactivateDemoSession, DEMO_UID, readDemoProfile, saveDemoProfile } from "../utils/demoStorage.js";
import { supportedLanguages, translate } from "../utils/i18n.js";

const AuthContext = createContext(null);
const themeKey = (uid) => `studyHeroTheme:${uid}`;
const languageKey = "studyHeroLanguage";
const readLanguagePreference = () => {
  const savedLanguage = localStorage.getItem(languageKey);
  return supportedLanguages.some(({ value }) => value === savedLanguage) ? savedLanguage : "uz";
};
const readThemePreference = (uid) => {
  const savedTheme = uid ? localStorage.getItem(themeKey(uid)) : null;
  return savedTheme === "light" || savedTheme === "dark" ? savedTheme : null;
};

export function AuthProvider({ children }) {
  const [initialDemo] = useState(() => readDemoProfile());
  const [user, setUser] = useState(() => initialDemo ? {
    uid: initialDemo.uid || DEMO_UID, email: initialDemo.email, displayName: `${initialDemo.firstName} ${initialDemo.lastName}`, isDemo: true
  } : null);
  const [profile, setProfile] = useState(initialDemo);
  const [theme, setThemeState] = useState(() => readThemePreference(initialDemo?.uid) || initialDemo?.theme || "dark");
  const [language, setLanguageState] = useState(readLanguagePreference);
  const [emailVerified, setEmailVerified] = useState(Boolean(initialDemo));
  const [loading, setLoading] = useState(firebaseReady && !initialDemo);
  const [profileError, setProfileError] = useState("");
  const [isSettingUpProfile, setIsSettingUpProfile] = useState(false);
  const hadFirebaseSession = useRef(false);
  const settingUpRef = useRef(false);
  const beginProfileSetup = () => {
    settingUpRef.current = true;
    setIsSettingUpProfile(true);
    setProfileError("");
  };
  const endProfileSetup = () => {
    settingUpRef.current = false;
    setIsSettingUpProfile(false);
  };

  useEffect(() => {
    if (!firebaseReady) return;
    let active = true;
    let generation = 0;
    const unsubscribe = onAuthStateChanged(auth, async (nextUser) => {
      const currentGeneration = ++generation;
      if (!active) return;
      if (!nextUser) {
        if (hadFirebaseSession.current) deactivateDemoSession();
        else if (initialDemo) { setLoading(false); return; }
        setUser(null);
        setProfile(null);
        setThemeState("dark");
        setEmailVerified(false);
        setProfileError("");
        setLoading(false);
        return;
      }
      hadFirebaseSession.current = true;
      setUser(nextUser);
      setThemeState(readThemePreference(nextUser.uid) || "dark");
      setEmailVerified(Boolean(nextUser.emailVerified));
      setProfile(null);
      setProfileError("");
      setLoading(true);
      try {
        const record = await getProfile(nextUser.uid);
        if (!active || currentGeneration !== generation) return;
        if (record) {
          setProfile(record);
          const preferredTheme = readThemePreference(nextUser.uid) || record.theme || "dark";
          setThemeState(preferredTheme);
          if (!readThemePreference(nextUser.uid)) localStorage.setItem(themeKey(nextUser.uid), preferredTheme);
        }
        else if (!settingUpRef.current) setProfileError("Profil ma’lumoti topilmadi. Administrator bilan bog‘laning.");
      } catch (error) {
        if (active && currentGeneration === generation) setProfileError(error.message || "Profilni yuklashda xatolik yuz berdi.");
      } finally {
        if (active && currentGeneration === generation) setLoading(false);
      }
    });
    return () => { active = false; unsubscribe(); };
  }, [firebaseReady, initialDemo]);

  useEffect(() => {
    if (!firebaseReady || !user || user.isDemo) return;
    let active = true;
    const syncPendingProfile = () => {
      syncProfileChanges(user.uid).then((synced) => {
        if (active && synced) setProfileError("");
      }).catch((error) => {
        if (active) setProfileError(error.message || "Profilni Firebase bilan sinxronlab bo‘lmadi.");
      });
    };
    syncPendingProfile();
    window.addEventListener("online", syncPendingProfile);
    return () => {
      active = false;
      window.removeEventListener("online", syncPendingProfile);
    };
  }, [firebaseReady, user?.uid, user?.isDemo]);

  const reloadUser = async () => {
    if (!auth?.currentUser) return false;
    await auth.currentUser.reload();
    const verified = Boolean(auth.currentUser.emailVerified);
    setUser(auth.currentUser);
    setEmailVerified(verified);
    return verified;
  };

  const refreshProfile = async (uidOverride) => {
    const targetUid = uidOverride || user?.uid;
    if (!targetUid) return;
    const record = await getProfile(targetUid);
    setProfile(record);
    if (record) setProfileError("");
    if (user?.isDemo && record) saveDemoProfile(record);
  };
  const setTheme = (nextTheme) => {
    if (nextTheme !== "dark" && nextTheme !== "light") throw new Error("Ko‘rinish rejimi noto‘g‘ri.");
    setThemeState(nextTheme);
    const uid = user?.uid || initialDemo?.uid;
    if (uid) localStorage.setItem(themeKey(uid), nextTheme);
  };
  const applyLocalProfileChanges = (changes) => {
    setProfile((current) => current ? { ...current, ...changes } : current);
  };
  const setLanguage = (nextLanguage) => {
    if (!supportedLanguages.some(({ value }) => value === nextLanguage)) throw new Error("Interfeys tili noto‘g‘ri.");
    setLanguageState(nextLanguage);
    localStorage.setItem(languageKey, nextLanguage);
  };
  const startDemoSession = (demoProfile) => {
    saveDemoProfile(demoProfile);
    setUser({
      uid: demoProfile.uid || DEMO_UID,
      email: demoProfile.email,
      displayName: `${demoProfile.firstName} ${demoProfile.lastName}`,
      isDemo: true
    });
    setProfile(demoProfile);
    setThemeState(readThemePreference(demoProfile.uid) || demoProfile.theme || "dark");
    setEmailVerified(true);
  };
  const endDemoSession = () => {
    deactivateDemoSession();
    setUser(null);
    setProfile(null);
    setThemeState("dark");
    setEmailVerified(false);
  };
  const value = useMemo(() => ({
    user, profile, theme, setTheme, language, setLanguage,
    t: (text, values) => translate(text, language, values),
    emailVerified, loading, profileError, refreshProfile, reloadUser, startDemoSession, endDemoSession,
    isSettingUpProfile, beginProfileSetup, endProfileSetup, applyLocalProfileChanges,
    firebaseReady, missingFirebaseKeys
  }), [user, profile, theme, language, emailVerified, loading, profileError, isSettingUpProfile]);
  useEffect(() => { document.documentElement.lang = language; }, [language]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used inside AuthProvider.");
  return context;
};
