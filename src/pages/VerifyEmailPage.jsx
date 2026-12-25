import { useEffect, useState } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import { sendEmailVerification, signOut } from "firebase/auth";
import { BookOpenCheck, CheckCircle2, LogOut, MailCheck, RefreshCw, Sparkles } from "lucide-react";
import { auth } from "../firebase/config.js";
import { useAuth } from "../context/AuthContext.jsx";
import Loading from "../components/Loading.jsx";
import { visibleErrorMessage } from "../utils/errorMessage.js";

export default function VerifyEmailPage() {
  const { user, emailVerified, loading, reloadUser, t } = useAuth();
  const [busy, setBusy] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const navigate = useNavigate();
  const displayError = visibleErrorMessage(error);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setTimeout(() => setCooldown((value) => value - 1), 1000);
    return () => clearTimeout(timer);
  }, [cooldown]);

  if (loading) return <Loading label="Hisobingiz tekshirilmoqda..." />;
  if (!user) return <Navigate to="/login" replace />;
  if (user.isDemo || emailVerified) return <Navigate to="/" replace />;

  const checkVerification = async () => {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const verified = await reloadUser();
      if (verified) {
        navigate("/", { replace: true });
      } else {
        setError("Emailingiz hali tasdiqlanmagan. Pochtadagi (yoki Spam papkasidagi) havolani bosing va qayta tekshiring.");
      }
    } catch (cause) {
      setError(cause.message || "Tasdiqlash holatini tekshirib bo‘lmadi.");
    } finally {
      setBusy(false);
    }
  };

  const resendVerification = async () => {
    if (!auth?.currentUser || cooldown > 0) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await sendEmailVerification(auth.currentUser);
      setCooldown(60);
      setNotice("Tasdiqlash havolasi emailingizga qayta yuborildi. Spam papkasini ham tekshiring.");
    } catch (cause) {
      const known = {
        "auth/too-many-requests": "Juda ko‘p so‘rov yuborildi. Biroz kutib qayta urinib ko‘ring.",
        "auth/network-request-failed": "Internet aloqasini tekshiring."
      };
      setError(known[cause.code] || cause.message || "Xabarni yuborib bo‘lmadi.");
    } finally {
      setBusy(false);
    }
  };

  const handleLogout = async () => {
    setError("");
    try {
      await signOut(auth);
      navigate("/login", { replace: true });
    } catch (cause) {
      setError(cause.message || "Tizimdan chiqib bo‘lmadi.");
    }
  };

  return (
    <main className="auth-screen">
      <div className="auth-brand"><span className="brand-mark"><BookOpenCheck size={21} /></span><span>STUDY<span>HERO</span></span></div>
      <section className="auth-hero">
        <div className="auth-orb orb-one" /><div className="auth-orb orb-two" />
        <div className="auth-hero-content">
          <span className="eyebrow"><Sparkles size={15} /> {t("XAVFSIZ KIRISH")}</span>
          <h1>{t("Emailingizni")}<br /><span>{t("tasdiqlang.")}</span></h1>
          <p>{t("Hisobingiz xavfsizligi uchun pochtangizga yuborilgan havolani bosib tasdiqlashingiz kerak.")}</p>
        </div>
        <div className="auth-hero-footer">{t("Bilim — eng yaxshi sarmoya.")}</div>
      </section>
      <section className="auth-panel">
        <div className="auth-panel-inner">
          <span className="verify-icon-badge"><MailCheck size={26} /></span>
          <span className="auth-kicker">{t("EMAIL TASDIQLASH")}</span>
          <h2>{t("Pochtangizni tekshiring")}</h2>
          <p className="muted">
            <b>{user.email}</b> {t("manziliga tasdiqlash havolasi yuborildi. Davom etish uchun havolani bosing, so‘ng pastdagi tugmani bosing.")}
          </p>
          {displayError && <div className="error-box" role="alert">{t(displayError)}</div>}
          {notice && <div className="success-box" role="status">{t(notice)}</div>}
          <div className="verify-actions">
            <button type="button" disabled={busy} className="button button-primary auth-submit" onClick={checkVerification}>
              <CheckCircle2 size={17} /> {t(busy ? "Tekshirilmoqda..." : "Tasdiqladim, davom etish")}
            </button>
            <button type="button" disabled={busy || cooldown > 0} className="button button-secondary google-button" onClick={resendVerification}>
              <RefreshCw size={16} /> {cooldown > 0 ? `${t("Qayta yuborish")} (${cooldown}s)` : t("Tasdiqlash xabarini qayta yuborish")}
            </button>
            <button type="button" disabled={busy} className="text-button verify-logout" onClick={handleLogout}>
              <LogOut size={15} /> {t("Boshqa hisob bilan kirish")}
            </button>
          </div>
          <div className="auth-legal">{t("Xabar kelmasa, Spam yoki Promotions papkasini tekshiring.")}</div>
        </div>
      </section>
    </main>
  );
}
