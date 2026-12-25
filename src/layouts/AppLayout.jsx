import { useState } from "react";
import { Link, NavLink, Outlet, useNavigate } from "react-router-dom";
import { signOut } from "firebase/auth";
import {
  Activity, Award, BookOpen, BookOpenCheck, CalendarDays, ChevronDown, ClipboardCheck,
  Home, LogOut, Menu, Moon, Settings, ShieldCheck, Sun, Trophy, UserRound, X
} from "lucide-react";
import { auth } from "../firebase/config.js";
import { updateProfile } from "../services/data.js";
import { useAuth } from "../context/AuthContext.jsx";
import { initials } from "../utils/format.js";

const nav = [
  { label: "Bosh sahifa", path: "/", icon: Home, end: true },
  { label: "Fanlar", path: "/fanlar", icon: BookOpen },
  { label: "Vazifalar", path: "/vazifalar", icon: ClipboardCheck },
  { label: "Testlar", path: "/testlar", icon: Activity },
  { label: "Reyting", path: "/reyting", icon: Trophy },
  { label: "Natijalar", path: "/natijalar", icon: Activity },
  { label: "O‘qish rejasi", path: "/reja", icon: CalendarDays },
  { label: "Yutuqlar", path: "/yutuqlar", icon: Award }
];
export default function AppLayout() {
  const { profile, profileError, user, theme, setTheme, refreshProfile, endDemoSession } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [logoutError, setLogoutError] = useState("");
  const [themeError, setThemeError] = useState("");
  const navigate = useNavigate();
  const switchTheme = async () => {
    const nextTheme = theme === "dark" ? "light" : "dark";
    setTheme(nextTheme);
    setThemeError("");
    setBusy(true);
    try { await updateProfile(user.uid, { theme: nextTheme }); await refreshProfile(); }
    catch (error) { setThemeError(error.message || "Mavzuni profilga saqlab bo‘lmadi."); }
    finally { setBusy(false); }
  };
  const logout = async () => {
    setLogoutError("");
    try {
      if (user?.isDemo) endDemoSession();
      else await signOut(auth);
      navigate("/login", { replace: true });
    } catch (error) {
      setLogoutError(error.message || "Tizimdan chiqib bo‘lmadi.");
    }
  };
  return (
    <div className={`app-shell theme-${theme}`}>
      <div className={`sidebar-overlay ${mobileOpen ? "visible" : ""}`} onClick={() => setMobileOpen(false)} />
      <aside className={`sidebar ${mobileOpen ? "sidebar-open" : ""}`}>
        <div className="sidebar-brand"><span className="brand-mark"><BookOpenCheck size={20} /></span><span>STUDY<span>HERO</span></span><button className="mobile-close icon-button" onClick={() => setMobileOpen(false)}><X size={18} /></button></div>
        <div className="workspace-label">O‘QUV MAYDONI</div>
        <nav className="side-nav">
          {nav.map(({ label, path, icon: Icon, end }) => <NavLink key={path} to={path} end={end} onClick={() => setMobileOpen(false)} className={({ isActive }) => `nav-item ${isActive ? "active" : ""}`}><Icon size={18} strokeWidth={1.8} /><span>{label}</span></NavLink>)}
        </nav>
        <div className="workspace-label settings-label">SHAXSIY</div>
        <nav className="side-nav">
          <NavLink to="/profil" onClick={() => setMobileOpen(false)} className={({ isActive }) => `nav-item ${isActive ? "active" : ""}`}><UserRound size={18} /><span>Profil</span></NavLink>
          <NavLink to="/sozlamalar" onClick={() => setMobileOpen(false)} className={({ isActive }) => `nav-item ${isActive ? "active" : ""}`}><Settings size={18} /><span>Sozlamalar</span></NavLink>
          <NavLink to="/admin" onClick={() => setMobileOpen(false)} className={({ isActive }) => `nav-item ${isActive ? "active" : ""}`}><ShieldCheck size={18} /><span>Admin panel</span></NavLink>
        </nav>
        <div className="sidebar-bottom">
          <div className="sidebar-tip"><span className="tip-icon">✦</span><b>Bugun ham o‘rgan!</b><span>Kichik qadamlar katta natijalarga olib boradi.</span></div>
          <Link className="profile-menu" to="/profil"><span className="avatar">{profile?.avatar ? <img src={profile.avatar} alt="" /> : initials(`${profile?.firstName || ""} ${profile?.lastName || ""}`)}</span><span className="profile-menu-text"><b>{profile?.firstName} {profile?.lastName}</b><small>{profile?.email}</small></span><ChevronDown size={15} /></Link>
          <button className="nav-item logout-button" onClick={logout}><LogOut size={17} /><span>Chiqish</span></button>
        </div>
      </aside>
      <main className="main-area">
        <header className="topbar">
          <button className="icon-button mobile-menu" aria-label="Menyuni ochish" onClick={() => setMobileOpen(true)}><Menu size={20} /></button>
          <div className="breadcrumb"><span>Study Hero</span><span className="crumb-sep">/</span><b>Bilim sari yo‘l</b></div>
          <div className="topbar-right"><div className="top-xp"><span>✦</span>{profile?.xp || 0} XP</div><button className="icon-button theme-toggle" disabled={busy} onClick={switchTheme} aria-label={theme === "dark" ? "Yorug‘ rejimni yoqish" : "Qorong‘i rejimni yoqish"} aria-pressed={theme === "light"} title={theme === "dark" ? "Yorug‘ rejimni yoqish" : "Qorong‘i rejimni yoqish"}>{theme === "dark" ? <Sun size={18} /> : <Moon size={18} />}</button><Link className="top-avatar" to="/profil">{profile?.avatar ? <img src={profile.avatar} alt="Profil" /> : initials(`${profile?.firstName || ""} ${profile?.lastName || ""}`)}</Link></div>
        </header>
        {logoutError && <div className="error-box logout-error" role="alert">{logoutError}</div>}
        {profileError && <div className="error-box logout-error" role="alert">{profileError}</div>}
        {themeError && <div className="error-box logout-error" role="alert">Rejim qurilmada qo‘llandi, ammo profilga saqlanmadi: {themeError}</div>}
        {user?.isDemo && <div className="demo-mode-banner"><b>Demo rejimi</b><span>Ma’lumotlar faqat shu brauzerda saqlanadi; Firebase bulutiga ulanmagan.</span><Link className="demo-mode-link" to="/sozlamalar">Batafsil</Link></div>}
        <div className="page-content"><Outlet /></div>
        <footer className="app-footer"><span>© 2026 STUDY HERO</span><span>Bilim — eng yaxshi sarmoya <span className="footer-star">✦</span></span></footer>
      </main>
    </div>
  );
}
