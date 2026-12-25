import { useEffect, useState } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import {
  createUserWithEmailAndPassword, sendEmailVerification, sendPasswordResetEmail,
  signInWithCustomToken, signInWithEmailAndPassword, signInWithPopup, updateProfile as updateAuthProfile
} from "firebase/auth";
import { ArrowRight, BookOpenCheck, Eye, EyeOff, Sparkles } from "lucide-react";
import { auth, firebaseReady, functions, googleProvider } from "../firebase/config.js";
import { httpsCallable } from "firebase/functions";
import { createProfile, ensureProfile } from "../services/data.js";
import {
  completeEmailRegistration, resendEmailOtp, sendEmailOtp, verifyEmailOtp
} from "../services/authApi.js";
import { useAuth } from "../context/AuthContext.jsx";
import { demoUidForEmail, readDemoProfile } from "../utils/demoStorage.js";
import { visibleErrorMessage } from "../utils/errorMessage.js";

function GoogleIcon() {
  return (
    <svg width="17" height="17" viewBox="0 0 48 48" aria-hidden="true">
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2c-2 1.5-4.5 2.4-7.2 2.4-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.1-4.1 5.6l6.2 5.2C41.1 35.3 44 30.1 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>
  );
}

const mapAuthError = (cause) => {
  const known = {
    "functions/invalid-argument": cause.message,
    "functions/resource-exhausted": cause.message,
    "functions/not-found": cause.message,
    "functions/already-exists": cause.message,
    "functions/permission-denied": cause.message,
    "functions/deadline-exceeded": cause.message,
    "backend/unreachable": cause.message,
    "auth/email-already-in-use": "Bu email bilan hisob mavjud.",
    "auth/invalid-credential": "Email yoki parol noto‘g‘ri.",
    "auth/user-not-found": "Bu email bilan hisob topilmadi.",
    "auth/wrong-password": "Parol noto‘g‘ri.",
    "auth/invalid-email": "Email manzili noto‘g‘ri.",
    "auth/weak-password": "Parol juda sodda. Kamida 6–8 belgi kiriting.",
    "auth/too-many-requests": "Urinishlar ko‘payib ketdi. Keyinroq qayta urinib ko‘ring.",
    "auth/popup-closed-by-user": "Google oynasi yopildi. Qayta urinib ko‘ring.",
    "auth/popup-blocked": "Brauzer qalqib chiquvchi oynani blokladi. Ruxsat berib qayta urinib ko‘ring.",
    "auth/cancelled-popup-request": "Google kirish bekor qilindi.",
    "auth/account-exists-with-different-credential": "Bu email boshqa kirish usuli bilan ro‘yxatdan o‘tgan. Email va parol bilan kiring.",
    "auth/unauthorized-domain": "Bu domen Firebase Authentication ruxsat etilgan domenlar ro‘yxatida yo‘q.",
    "auth/operation-not-allowed": "Bu kirish usuli Firebase Console’da yoqilmagan.",
    "auth/network-request-failed": "Internet aloqasini tekshiring.",
    "permission-denied": "Profilni saqlashga ruxsat yo‘q. Firestore qoidalarini tekshiring."
  };
  return known[cause.code] || cause.message || "Amalni bajarib bo‘lmadi.";
};

export default function AuthPage({ initialMode = "login", configError }) {
  const [mode, setMode] = useState(initialMode);
  const [useOtpMode, setUseOtpMode] = useState(false);
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [verificationStep, setVerificationStep] = useState(false);
  const [verificationCode, setVerificationCode] = useState("");
  const [verificationToken, setVerificationToken] = useState("");
  const [registrationEmail, setRegistrationEmail] = useState("");
  const [loginEmail, setLoginEmail] = useState("");
  const [resendCooldown, setResendCooldown] = useState(0);
  const navigate = useNavigate();
  const {
    user, emailVerified, startDemoSession, isSettingUpProfile,
    beginProfileSetup, endProfileSetup, refreshProfile, reloadUser, t
  } = useAuth();

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = setTimeout(() => setResendCooldown((value) => value - 1), 1000);
    return () => clearTimeout(timer);
  }, [resendCooldown]);
  const displayError = visibleErrorMessage(error);

  const enterDemo = () => {
    const normalizedEmail = email.trim().toLowerCase() || "demo@studyhero.uz";
    const uid = demoUidForEmail(normalizedEmail);
    const existing = readDemoProfile(uid);
    const profile = existing || {
      uid,
      firstName: firstName.trim() || normalizedEmail.split("@")[0] || "Demo",
      lastName: lastName.trim() || "O‘quvchi",
      email: normalizedEmail,
      avatar: "",
      dailyGoal: 60,
      theme: "dark",
      xp: 0,
      level: 1,
      streak: 0,
      completedTasks: 0,
      studyMinutes: 0,
      createdAt: new Date().toISOString()
    };
    startDemoSession(profile);
    navigate("/", { replace: true });
  };

  const resetVerification = () => {
    setVerificationStep(false);
    setVerificationCode("");
    setVerificationToken("");
    setRegistrationEmail("");
    setLoginEmail("");
    setResendCooldown(0);
  };

  const switchMode = (nextMode) => {
    setError("");
    setNotice("");
    resetVerification();
    setMode(nextMode);
  };

  const toggleOtpMode = () => {
    setError("");
    setNotice("");
    resetVerification();
    setUseOtpMode((value) => !value);
  };

  useEffect(() => setMode(initialMode), [initialMode]);
  if (user && !isSettingUpProfile) {
    return <Navigate to={user.isDemo || emailVerified ? "/" : "/verify-email"} replace />;
  }

  const handleGoogleSignIn = async () => {
    if (!firebaseReady || !auth || !googleProvider) {
      setError("Google orqali kirish uchun avval Firebase sozlamalarini (.env.local) ulang.");
      return;
    }
    setBusy(true);
    setError("");
    setNotice("");
    beginProfileSetup();
    try {
      const credential = await signInWithPopup(auth, googleProvider);
      await ensureProfile(credential.user);
      await refreshProfile(credential.user.uid);
      navigate(credential.user.emailVerified ? "/" : "/verify-email", { replace: true });
    } catch (cause) {
      setError(mapAuthError(cause));
    } finally {
      endProfileSetup();
      setBusy(false);
    }
  };

  const resendCode = async () => {
    if (resendCooldown > 0) return;
    const targetEmail = mode === "register" ? registrationEmail : loginEmail;
    if (!targetEmail) return;
    setBusy(true); setError(""); setNotice("");
    try {
      if (!useOtpMode && mode === "register") {
        const result = await resendEmailOtp({ email: targetEmail });
        setResendCooldown(result.retryAfter || 60);
      } else {
        const functionName = mode === "register" ? "sendRegistrationCode" : "sendLoginCode";
        await httpsCallable(functions, functionName)({ email: targetEmail });
        setResendCooldown(60);
      }
      setVerificationCode("");
      setVerificationToken("");
      setNotice("Yangi 4 xonali kod Gmail manzilingizga qayta yuborildi.");
    } catch (cause) {
      if (cause.retryAfter) setResendCooldown(cause.retryAfter);
      setError(mapAuthError(cause));
    } finally {
      setBusy(false);
    }
  };

  const submit = async (event) => {
    event.preventDefault();
    setError(""); setNotice("");
    if (!email.trim()) { setError("Email manzilni kiriting."); return; }
    if ((mode === "register" || (!useOtpMode && mode === "login")) && !password) {
      setError("Parolni kiriting."); return;
    }
    if (mode === "register") {
      if (!firstName.trim() || !lastName.trim()) { setError("Ism va familiyangizni kiriting."); return; }
      if (password.length < 8) { setError("Parol kamida 8 ta belgidan iborat bo‘lsin."); return; }
      if (password !== confirm) { setError("Parollar mos kelmadi."); return; }
    }
    if ((mode === "register" || (useOtpMode && mode === "login")) && verificationStep && (!/^\d{4}$/.test(verificationCode))) {
      setError("Emailga yuborilgan 4 xonali kodni kiriting."); return;
    }
    if (!firebaseReady || !auth) {
      setError("Firebase sozlamalari ulanmagan. .env.local fayliga Firebase qiymatlarini kiriting yoki demo rejimidan foydalaning.");
      return;
    }
    if (useOtpMode && mode !== "forgot" && !functions) {
      setError("4 xonali email kodi uchun Firebase Functions sozlamalarini ulang.");
      return;
    }
    setBusy(true);
    try {
      if (mode === "forgot") {
        await sendPasswordResetEmail(auth, email.trim());
        setNotice("Parolni tiklash havolasi emailingizga yuborildi.");
      } else if (!useOtpMode && mode === "login") {
        const credential = await signInWithEmailAndPassword(auth, email.trim(), password);
        await ensureProfile(credential.user);
        await refreshProfile(credential.user.uid);
        navigate(credential.user.emailVerified ? "/" : "/verify-email", { replace: true });
      } else if (!useOtpMode && mode === "register" && !verificationStep) {
        const normalizedEmail = email.trim().toLowerCase();
        const result = await sendEmailOtp({
          firstName: firstName.trim(),
          lastName: lastName.trim(),
          email: normalizedEmail,
          password
        });
        setRegistrationEmail(normalizedEmail);
        setVerificationStep(true);
        setResendCooldown(result.retryAfter || 60);
        setNotice("4 xonali tasdiqlash kodi Gmail manzilingizga yuborildi. Kod 5 daqiqa amal qiladi.");
      } else if (!useOtpMode && mode === "register") {
        let token = verificationToken;
        if (!token) {
          const verification = await verifyEmailOtp({
            email: registrationEmail,
            code: verificationCode.trim()
          });
          token = verification.verificationToken;
          setVerificationToken(token);
        }
        beginProfileSetup();
        try {
          const credential = await createUserWithEmailAndPassword(auth, registrationEmail, password);
          await updateAuthProfile(credential.user, { displayName: `${firstName.trim()} ${lastName.trim()}` });
          await createProfile(credential.user, firstName.trim(), lastName.trim());
          let verifiedOnFirebase = false;
          try {
            const idToken = await credential.user.getIdToken();
            const completed = await completeEmailRegistration({
              email: registrationEmail,
              verificationToken: token,
              idToken
            });
            verifiedOnFirebase = Boolean(completed?.emailVerified);
          } catch {
            // Firebase Admin SDK ulanmagan bo‘lsa, quyida oddiy Firebase tasdiqlash havolasi yuboriladi.
          }
          if (verifiedOnFirebase) {
            await reloadUser();
            await refreshProfile(credential.user.uid);
            navigate("/", { replace: true });
          } else {
            try {
              await sendEmailVerification(credential.user);
            } catch {
              // Tasdiqlash sahifasidan qayta yuborish mumkin.
            }
            await refreshProfile(credential.user.uid);
            navigate("/verify-email", { replace: true });
          }
        } finally {
          endProfileSetup();
        }
      } else if (mode === "login" && !verificationStep) {
        const normalizedEmail = email.trim();
        await httpsCallable(functions, "sendLoginCode")({ email: normalizedEmail });
        setLoginEmail(normalizedEmail);
        setVerificationStep(true);
        setResendCooldown(60);
        setNotice("4 xonali kirish kodi emailingizga yuborildi.");
      } else if (mode === "login") {
        const verification = await httpsCallable(functions, "verifyLoginCode")({
          email: loginEmail, code: verificationCode.trim()
        });
        await signInWithCustomToken(auth, verification.data.customToken);
        navigate("/", { replace: true });
      } else if (mode === "register" && !verificationStep) {
        const normalizedEmail = email.trim();
        await httpsCallable(functions, "sendRegistrationCode")({ email: normalizedEmail });
        setRegistrationEmail(normalizedEmail);
        setVerificationStep(true);
        setResendCooldown(60);
        setNotice("4 xonali tasdiqlash kodi emailingizga yuborildi.");
      } else if (mode === "register") {
        let token = verificationToken;
        if (!token) {
          const verification = await httpsCallable(functions, "verifyRegistrationCode")({
            email: registrationEmail, code: verificationCode.trim()
          });
          token = verification.data.verificationToken;
          setVerificationToken(token);
        }
        beginProfileSetup();
        try {
          const credential = await createUserWithEmailAndPassword(auth, registrationEmail, password);
          await httpsCallable(functions, "finalizeRegistration")({
            verificationToken: token
          });
          await updateAuthProfile(credential.user, { displayName: `${firstName.trim()} ${lastName.trim()}` });
          await createProfile(credential.user, firstName.trim(), lastName.trim());
          await refreshProfile(credential.user.uid);
          navigate("/", { replace: true });
        } finally {
          endProfileSetup();
        }
      }
    } catch (cause) {
      if (cause.retryAfter) setResendCooldown(cause.retryAfter);
      setError(mapAuthError(cause));
    } finally { setBusy(false); }
  };

  const showCodeStep = (mode === "register" || (useOtpMode && mode === "login")) && verificationStep;
  const submitLabel = !firebaseReady
    ? "Firebase sozlamasi kerak"
    : mode === "forgot"
      ? "Tiklash havolasini yuborish"
      : mode === "register"
        ? verificationStep ? "Kodni tasdiqlash va hisob yaratish" : "Ro‘yxatdan o‘tish va kod yuborish"
        : !useOtpMode
          ? "Kirish"
          : verificationStep ? "Kodni tasdiqlash va kirish" : "Kirish kodi yuborish";

  return (
    <main className="auth-screen">
      <div className="auth-brand"><span className="brand-mark"><BookOpenCheck size={21} /></span><span>STUDY<span>HERO</span></span></div>
      <section className="auth-hero">
        <div className="auth-orb orb-one" /><div className="auth-orb orb-two" />
        <div className="auth-hero-content">
          <span className="eyebrow"><Sparkles size={15} /> {t("BILIMINGNI KASHF ET")}</span>
          <h1>{t("Har kuni bir")}<br /><span>{t("qadam oldinda.")}</span></h1>
          <p>{t("O‘rganish odatini shakllantir, maqsadlaringga erish va o‘z salohiyatingni namoyon qil.")}</p>
          <div className="auth-metric"><div className="avatar-stack"><span>✦</span><span>◉</span><span>∑</span></div><span>{t("Kelajagingni bugun qurishni boshlagin")}</span></div>
        </div>
        <div className="auth-hero-footer">{t("Bilim — eng yaxshi sarmoya.")}</div>
      </section>
      <section className="auth-panel">
        <div className="auth-panel-inner">
          <>
            <span className="auth-kicker">{t(mode === "register" ? "YANGI HISOB" : mode === "forgot" ? "HISOBNI TIKLASH" : "XUSH KELIBSIZ")}</span>
            <h2>{t(mode === "register" ? "Sayohatni boshlang" : mode === "forgot" ? "Parolni tiklash" : "Hisobingizga kiring")}</h2>
            <p className="muted">{t(mode === "register" ? "Bepul hisob yarating va o‘rganishni boshlang." : "Bilim sari yo‘lingizni davom ettiring.")}</p>
            {!firebaseReady && <div className="demo-notice" role="status">
              <b>{t("Firebase ulanmagan")}</b>
              <span>{t("Haqiqiy kirish, Google Sign-In va email tasdiqlash ishlashi uchun")} <code>.env</code> {t("yoki")} <code>.env.local</code> {t("fayliga Firebase qiymatlarini kiriting.")}</span>
              <span>{t("Yetishmayotgan kalitlar:")} {(configError || []).map((key) => key.replace("VITE_FIREBASE_", "")).join(", ") || t("Firebase Web app qiymatlari")}.</span>
            </div>}
            <form onSubmit={submit} className="auth-form">
              {mode === "register" && (
                <div className="form-row">
                  <label>{t("Ism")}<input value={firstName} disabled={showCodeStep} onChange={(e) => setFirstName(e.target.value)} autoComplete="given-name" required /></label>
                  <label>{t("Familiya")}<input value={lastName} disabled={showCodeStep} onChange={(e) => setLastName(e.target.value)} autoComplete="family-name" required /></label>
                </div>
              )}
              <label>{t("Email manzil")}<input type="email" value={email} disabled={showCodeStep && !useOtpMode && mode === "register"} onChange={(e) => { setEmail(e.target.value); if (verificationStep) { resetVerification(); setNotice(""); setError(""); } }} autoComplete="email" placeholder="ism@gmail.com" required /></label>
              {(mode === "register" || (!useOtpMode && mode === "login")) && (
                <label>{t("Parol")}<span className="password-wrap"><input type={showPassword ? "text" : "password"} value={password} disabled={showCodeStep} onChange={(e) => setPassword(e.target.value)} autoComplete={mode === "register" ? "new-password" : "current-password"} required /><button type="button" className="password-toggle" onClick={() => setShowPassword(!showPassword)} aria-label={t(showPassword ? "Parolni yashirish" : "Parolni ko‘rsatish")}>{showPassword ? <EyeOff size={17} /> : <Eye size={17} />}</button></span></label>
              )}
              {mode === "register" && (
                <label>{t("Parolni tasdiqlang")}<input type={showPassword ? "text" : "password"} value={confirm} disabled={showCodeStep} onChange={(e) => setConfirm(e.target.value)} autoComplete="new-password" required /></label>
              )}
              {showCodeStep && (
                <div className="verification-block">
                  <label htmlFor="verification-code">{t("{email} ga yuborilgan 4 xonali kod", { email: mode === "register" ? registrationEmail : loginEmail })}
                    <input id="verification-code" className="verification-code" inputMode="numeric" maxLength={4} pattern="[0-9]{4}" value={verificationCode} onChange={(e) => setVerificationCode(e.target.value.replace(/\D/g, "").slice(0, 4))} placeholder="----" autoComplete="one-time-code" autoFocus required />
                  </label>
                  <div className="otp-meta">
                    <span>{t("Kod 5 daqiqa amal qiladi.")}</span>
                    <span>{t("Spam papkasini ham tekshiring.")}</span>
                  </div>
                  <div className="otp-actions-row">
                    <button type="button" className="text-button otp-change-email" disabled={busy} onClick={() => { resetVerification(); setNotice(""); setError(""); }}>
                      ← {t("Emailni o‘zgartirish")}
                    </button>
                    <button type="button" className="text-button resend-code" disabled={busy || resendCooldown > 0} onClick={resendCode}>
                      {busy ? t("Yuborilmoqda...") : resendCooldown > 0 ? `${t("Qayta yuborish")} (${resendCooldown}s)` : t("Kodni qayta yuborish")}
                    </button>
                  </div>
                </div>
              )}
              {mode === "login" && <button type="button" className="text-button forgot-link" onClick={() => switchMode("forgot")}>{t("Parolni unutdingizmi?")}</button>}
              {displayError && <div className="error-box" role="alert">{t(displayError)}</div>}
              {notice && <div className="success-box">{t(notice)}</div>}
              <button disabled={busy || !firebaseReady} className="button button-primary auth-submit">{busy ? t("Bajarilmoqda...") : t(submitLabel)} <ArrowRight size={17} /></button>
            </form>
            {mode !== "forgot" && (
              <>
                <div className="auth-divider"><span>{t("yoki")}</span></div>
                <button type="button" disabled={busy || !firebaseReady} className="button button-secondary google-button" onClick={handleGoogleSignIn}>
                  <GoogleIcon /> {t(mode === "register" ? "Google bilan ro‘yxatdan o‘tish" : "Google bilan kirish")}
                </button>
                {firebaseReady && (
                  <button type="button" className="text-button otp-toggle-link" onClick={toggleOtpMode}>
                    {t(useOtpMode ? "Standart backend / parol rejimiga qaytish" : "Firebase Cloud Functions OTP orqali kirish")}
                  </button>
                )}
              </>
            )}
            {!firebaseReady && (
              <button type="button" className="button button-secondary demo-enter-button" style={{ marginTop: 10 }} onClick={enterDemo}>
                {t("Demo sifatida kirish")} <ArrowRight size={16} />
              </button>
            )}
            {mode !== "forgot" && <div className="auth-switch">{t(mode === "register" ? "Hisobingiz bormi?" : "Hali hisobingiz yo‘qmi?")} <button className="text-button" onClick={() => switchMode(mode === "register" ? "login" : "register")}>{t(mode === "register" ? "Kirish" : "Ro‘yxatdan o‘tish")}</button></div>}
            {mode === "forgot" && <button className="text-button back-link" onClick={() => switchMode("login")}>← {t("Kirish")}</button>}
            <div className="auth-legal">{t("Davom etish orqali platforma qoidalariga rozilik bildirasiz.")}</div>
          </>
        </div>
      </section>
    </main>
  );
}
