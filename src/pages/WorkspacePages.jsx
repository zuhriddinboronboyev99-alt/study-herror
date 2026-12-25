import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import {
  Activity, ArrowRight, Award, BookOpen, CalendarDays, ClipboardCheck,
  Check, CheckCircle2, ChevronLeft, ChevronRight, Circle, Clock3, Flame, GraduationCap,
  ListChecks, LockKeyhole, Medal, Moon, Plus, Save, Search, Sparkles, Sun, Target, Trash2, Trophy,
  Users, X
} from "lucide-react";
import {
  Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis
} from "recharts";
import { useAuth } from "../context/AuthContext.jsx";
import { subjects, getSubject } from "../data/subjects.js";
import {
  addTask, completeTask, editTask, getLeaderboard, getProgress, listCollection,
  completeLesson, getWeeklyLeaderboard, removeTask, savePlan, saveResult, updateProfile, editPlan, removePlan,
  saveProfileChangesLocally, syncProfileChanges
} from "../services/data.js";
import { dateLabel, initials, levelProgress } from "../utils/format.js";
import Loading from "../components/Loading.jsx";
import { collection, getDocs, orderBy, query } from "firebase/firestore";
import { db } from "../firebase/config.js";

function PageHeading({ eyebrow, title, description, action }) {
  const { t } = useAuth();
  return <div className="page-heading"><div><div className="eyebrow">{t(eyebrow)}</div><h1>{t(title)}</h1><p>{t(description)}</p></div>{action}</div>;
}
function Panel({ title, subtitle, action, children, className = "" }) {
  const { t } = useAuth();
  return <section className={`panel ${className}`}><div className="panel-heading"><div><h3>{t(title)}</h3>{subtitle && <p>{t(subtitle)}</p>}</div>{action}</div>{children}</section>;
}
function Notice({ children, type = "error" }) {
  const { t } = useAuth();
  const [dismissed, setDismissed] = useState(false);
  useEffect(() => setDismissed(false), [children]);
  if (!children || dismissed) return null;
  return <div className={`${type === "error" ? "error-box notice-error" : "success-box"}`} role={type === "error" ? "alert" : "status"}>
    <span>{typeof children === "string" ? t(children) : children}</span>
    {type === "error" && <button className="notice-close" type="button" aria-label={t("Yopish")} onClick={() => setDismissed(true)}><X size={14} /></button>}
  </div>;
}
function useRecords(name, sort = "createdAt") {
  const { user } = useAuth();
  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const reload = useCallback(async () => {
    if (!user) return;
    setLoading(true); setError("");
    try { setRecords(await listCollection(user.uid, name, sort)); }
    catch (cause) { setError(cause.message || "Ma’lumotlarni yuklab bo‘lmadi."); }
    finally { setLoading(false); }
  }, [user, name, sort]);
  useEffect(() => { reload(); }, [reload]);
  return { records, setRecords, loading, error, reload };
}
function subjectById(id) { return getSubject(id) || { id, name: id || "Fan", color: "#8474ff", icon: "✦" }; }
function quizTitleLabel(result, t) {
  const subject = getSubject(result.subjectId);
  return subject ? `${t(subject.name)} ${t("bilim testi")}` : t(result.quizTitle);
}

export function DashboardPage() {
  const { user, profile, t, language } = useAuth();
  const tasks = useRecords("tasks");
  const results = useRecords("results");
  const [progress, setProgress] = useState({});
  const [progressError, setProgressError] = useState("");
  const [weekly, setWeekly] = useState([]);
  const [weeklyBusy, setWeeklyBusy] = useState(true);
  useEffect(() => {
    let active = true;
    getProgress(user.uid, "study")
      .then((data) => { if (active) setProgress(data); })
      .catch((e) => { if (active) setProgressError(e.message); })
      .finally(() => { if (active) setWeeklyBusy(false); });
    return () => { active = false; };
  }, [user.uid]);
  useEffect(() => {
    const days = ["Du", "Se", "Ch", "Pa", "Ju", "Sh", "Ya"].map(t);
    const now = new Date();
    const monday = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
    monday.setUTCDate(monday.getUTCDate() - ((monday.getUTCDay() + 6) % 7));
    setWeekly(days.map((day, index) => {
      const date = new Date(monday);
      date.setUTCDate(monday.getUTCDate() + index);
      return { day, minutes: Number(progress[date.toISOString().slice(0, 10)] || 0) };
    }));
  }, [progress, t]);
  const openTasks = tasks.records.filter((task) => !task.completed);
  const doneTasks = tasks.records.filter((task) => task.completed);
  const today = new Date().toISOString().slice(0, 10);
  const todayMinutes = Number(progress[today] || 0);
  const goalPercent = Math.min(100, Math.round(todayMinutes / (profile?.dailyGoal || 60) * 100));
  return <>
    <PageHeading eyebrow="SHAXSIY O‘QUV MAYDONI" title={t("Xush kelibsan, {name}!", { name: profile?.firstName || t("o‘quvchi") })} description="Bugun yangi bilim sari yana bir qadam tashla." action={<div className="date-chip"><CalendarDays size={16} />{new Date().toLocaleDateString(language === "en" ? "en-US" : language === "ru" ? "ru-RU" : "uz-UZ", { weekday: "long", day: "numeric", month: "long" })}</div>} />
    <Notice>{tasks.error || results.error || progressError}</Notice>
    <div className="hero-banner">
      <div className="hero-copy"><span className="hero-kicker"><Sparkles size={14} /> {t("HAR KUNI O‘SISH")}</span><h2>{t("Bilim sari yo‘lingni")}<br />{t("davom ettir.")}</h2><p>{t("Bugungi kichik harakating — ertangi katta yutug‘ing.")}</p><Link className="button button-white" to="/fanlar/matematika"><BookOpen size={17} /> {t("O‘rganishni davom ettir")} <ArrowRight size={17} /></Link></div>
      <div className="hero-art"><div className="hero-ring ring-a" /><div className="hero-ring ring-b" /><div className="hero-book">✦</div><div className="floating-badge badge-xp">✦ {profile?.xp || 0} XP</div><div className="floating-badge badge-level">LVL {profile?.level || 1}</div></div>
    </div>
    <div className="stats-grid">
      <div className="stat-card"><span className="stat-icon violet"><Sparkles size={19} /></span><span className="stat-label">{t("Jami XP")}</span><b>{profile?.xp || 0}</b><small>{t("{xp}/500 keyingi levelgacha", { xp: (profile?.xp || 0) % 500 })}</small><div className="mini-progress"><span style={{ width: `${levelProgress(profile?.xp)}%` }} /></div></div>
      <div className="stat-card"><span className="stat-icon orange"><Flame size={19} /></span><span className="stat-label">{t("Ketma-ket kunlar")}</span><b>{profile?.streak || 0} <small>{t("kun")}</small></b><small>{t("Har kuni o‘rganishni davom et")}</small></div>
      <div className="stat-card"><span className="stat-icon green"><CheckCircle2 size={19} /></span><span className="stat-label">{t("Bajarilgan vazifalar")}</span><b>{profile?.completedTasks || doneTasks.length}</b><small>{t("{count} ta vazifa kutilmoqda", { count: openTasks.length })}</small></div>
      <div className="stat-card"><span className="stat-icon blue"><Clock3 size={19} /></span><span className="stat-label">{t("O‘qish vaqti")}</span><b>{profile?.studyMinutes || 0} <small>{t("daq")}</small></b><small>{t("Jami o‘rganilgan vaqt")}</small></div>
    </div>
    <div className="dashboard-grid">
      <Panel title="Haftalik o‘qish" subtitle="Kunlik o‘qish vaqtingiz (daqiqa)" className="chart-panel">
        <div className="chart-legend"><span className="legend-dot" /> {t("O‘qish vaqti")}</div>
        <div className="chart-wrap">{weeklyBusy ? <Loading /> : <ResponsiveContainer width="100%" height={220}><AreaChart data={weekly} margin={{ top: 10, right: 8, left: -24, bottom: 0 }}><defs><linearGradient id="minutesGradient" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#8c78ff" stopOpacity={0.32} /><stop offset="100%" stopColor="#8c78ff" stopOpacity={0.01} /></linearGradient></defs><CartesianGrid strokeDasharray="3 5" vertical={false} stroke="var(--line)" /><XAxis dataKey="day" axisLine={false} tickLine={false} tick={{ fill: "var(--muted)", fontSize: 12 }} /><YAxis axisLine={false} tickLine={false} tick={{ fill: "var(--muted)", fontSize: 11 }} /><Tooltip contentStyle={{ background: "var(--surface)", border: "1px solid var(--line)", borderRadius: 12, color: "var(--text)" }} /><Area type="monotone" dataKey="minutes" name="Daqiqa" stroke="#9482ff" strokeWidth={3} fill="url(#minutesGradient)" /></AreaChart></ResponsiveContainer>}</div>
      </Panel>
      <Panel title="Kunlik maqsad" subtitle={`${todayMinutes} / ${profile?.dailyGoal || 60} daqiqa`}>
        <div className="goal-ring" style={{ "--goal": `${goalPercent * 3.6}deg` }}><div><b>{goalPercent}%</b><small>{t("bajarildi")}</small></div></div>
        <p className="goal-caption">{goalPercent >= 100 ? t("Ajoyib! Bugungi maqsadingizga yetdingiz.") : t("Maqsadingizga yetish uchun yana {minutes} daqiqa o‘qing.", { minutes: Math.max(0, (profile?.dailyGoal || 60) - todayMinutes) })}</p>
        <Link className="button button-secondary full-button" to="/fanlar/matematika">{t("15 daqiqa o‘qish")} <ArrowRight size={16} /></Link>
      </Panel>
    </div>
    <div className="dashboard-grid lower-grid">
      <Panel title="Bugungi vazifalar" subtitle={openTasks.length ? t("{count} ta bajarilmagan vazifa", { count: openTasks.length }) : "Yangi vazifalarni rejalashtiring"} action={<Link className="text-link" to="/vazifalar">{t("Barchasi")} <ArrowRight size={14} /></Link>}>
        {tasks.loading ? <Loading /> : openTasks.length ? <div className="compact-list">{openTasks.slice(0, 4).map((task) => <div className="compact-row" key={task.id}><span className="task-dot" /><span className="row-main"><b>{task.title}</b><small>{t(task.subjectName)} · {dateLabel(task.dueDate, language)}</small></span><span className="xp-pill">+{task.xpReward} XP</span></div>)}</div> : <div className="empty-state"><ListChecks size={27} /><b>{t("Hozircha vazifa yo‘q")}</b><Link to="/vazifalar">{t("Vazifa qo‘shish")}</Link></div>}
      </Panel>
      <Panel title="Oxirgi natijalar" subtitle="Yaqinda topshirgan testlaringiz" action={<Link className="text-link" to="/natijalar">{t("Barchasi")} <ArrowRight size={14} /></Link>}>
        {results.loading ? <Loading /> : results.records.length ? <div className="compact-list">{results.records.slice(0, 4).map((result) => <div className="compact-row" key={result.id}><span className="result-grade">{result.percentage}%</span><span className="row-main"><b>{quizTitleLabel(result, t)}</b><small>{t(result.subjectName)} · {dateLabel(result.createdAt?.toDate?.() || result.createdAt, language)}</small></span><span className="result-score">{result.correct}/{result.total}</span></div>)}</div> : <div className="empty-state"><Activity size={27} /><b>{t("Natijalar hali yo‘q")}</b><Link to="/testlar">{t("Testni boshlash")}</Link></div>}
      </Panel>
    </div>
    <Panel title="Fanlarni kashf et" subtitle="Qiziqishingizga mos yo‘nalishni tanlang" action={<Link className="text-link" to="/fanlar">{t("Barcha fanlar")} <ArrowRight size={14} /></Link>} className="recommended-panel">
      <div className="subject-card-grid compact-subjects">{subjects.slice(0, 4).map((subject) => <Link to={`/fanlar/${subject.id}`} className="subject-card small-subject" key={subject.id} style={{ "--subject-color": subject.color }}><span className="subject-symbol">{subject.icon}</span><b>{t(subject.name)}</b><small>{subject.lessons.length} {t("ta dars")}</small><span className="subject-arrow"><ArrowRight size={16} /></span></Link>)}</div>
    </Panel>
    <div className="achievement-strip"><div className="achievement-icon"><Award size={21} /></div><div><b>{t("Yangi yutuqlar seni kutmoqda")}</b><p>{t("O‘rganishni davom ettirib, bilim to‘plamingni kengaytir.")}</p></div><Link to="/yutuqlar" className="button button-secondary">{t("Yutuqlarni ko‘rish")} <ArrowRight size={15} /></Link></div>
  </>;
}

export function SubjectsPage() {
  const { t } = useAuth();
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("Barchasi");
  const categories = ["Barchasi", ...new Set(subjects.map((subject) => subject.category))];
  const visible = subjects.filter((subject) => (category === "Barchasi" || subject.category === category) && `${subject.name} ${t(subject.name)}`.toLowerCase().includes(search.toLowerCase()));
  return <>
    <PageHeading eyebrow="BILIM OLAMI" title="Fanlar" description="O‘rganmoqchi bo‘lgan faningni tanla va yangi mavzularni kashf et." />
    <div className="subject-controls"><label className="search-field"><Search size={17} /><input value={search} onChange={(e) => setSearch(e.target.value)} placeholder={t("Fan qidirish...")} /></label><div className="filter-pills">{categories.map((item) => <button key={item} onClick={() => setCategory(item)} className={`filter-pill ${category === item ? "selected" : ""}`}>{t(item)}</button>)}</div></div>
    <div className="subject-card-grid">{visible.map((subject) => <Link to={`/fanlar/${subject.id}`} key={subject.id} className="subject-card" style={{ "--subject-color": subject.color }}><div className="subject-card-top"><span className="subject-symbol">{subject.icon}</span><span className="subject-category">{t(subject.category)}</span></div><h3>{t(subject.name)}</h3><p>{t(subject.description)}</p><div className="subject-card-bottom"><span><BookOpen size={14} /> {subject.lessons.length} {t("ta dars")}</span><span className="arrow-circle"><ArrowRight size={16} /></span></div></Link>)}</div>
    {!visible.length && <div className="empty-state large-empty"><Search size={30} /><b>{t("Fan topilmadi")}</b><span>{t("Boshqa nom yoki toifani sinab ko‘ring.")}</span></div>}
  </>;
}

export function SubjectPage() {
  const { subjectId } = useParams();
  const subject = getSubject(subjectId);
  const { user, refreshProfile, t } = useAuth();
  const [progress, setProgress] = useState({});
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");
  const [activeLesson, setActiveLesson] = useState(null);
  useEffect(() => {
    let active = true;
    setProgress({});
    setActiveLesson(null);
    setError("");
    if (subject) {
      getProgress(user.uid, subjectId)
        .then((data) => { if (active) setProgress(data); })
        .catch((e) => { if (active) setError(e.message); });
    }
    return () => { active = false; };
  }, [user.uid, subject, subjectId]);
  if (!subject) return <div className="empty-state large-empty"><BookOpen size={30} /><b>{t("Fan topilmadi")}</b><Link to="/fanlar">{t("Fanlar ro‘yxatiga qaytish")}</Link></div>;
  const done = subject.lessons.filter((lesson) => progress[lesson.id]).length;
  const markDone = async (lesson) => {
    setBusy(lesson.id); setError("");
    try {
      const response = await completeLesson(user.uid, subjectId, lesson.id, lesson.duration);
      setProgress((old) => ({ ...old, [lesson.id]: true }));
      if (response.data.alreadyCompleted) setError("Bu dars avval o‘rganilgan.");
      else await refreshProfile();
    }
    catch (e) { setError(e.message || "Mavzuni saqlab bo‘lmadi."); }
    finally { setBusy(""); }
  };
  const currentLesson = activeLesson || subject.lessons.find((lesson) => !progress[lesson.id]) || subject.lessons[0];
  return <>
    <div className="subject-hero" style={{ "--subject-color": subject.color }}><Link to="/fanlar" className="back-link"><ChevronLeft size={16} /> {t("Fanlar")}</Link><div className="subject-hero-content"><span className="subject-symbol hero-subject-symbol">{subject.icon}</span><div><span className="eyebrow">{t(subject.category).toUpperCase()}</span><h1>{t(subject.name)}</h1><p>{t(subject.description)}</p></div></div><div className="subject-hero-progress"><span>{done}/{subject.lessons.length} {t("dars o‘rganildi")}</span><div className="progress-track"><span style={{ width: `${done / subject.lessons.length * 100}%` }} /></div></div></div>
    <Notice>{error}</Notice>
    <div className="lesson-layout">
      <Panel title="Mavzular va darslar" subtitle="Tartib bilan o‘rganing — bilimlaringiz mustahkam bo‘lsin." className="lesson-list-panel">
        <div className="lesson-list">{subject.lessons.map((lesson, index) => <button key={lesson.id} className={`lesson-row ${currentLesson.id === lesson.id ? "selected" : ""}`} onClick={() => setActiveLesson(lesson)}><span className={`lesson-number ${progress[lesson.id] ? "lesson-done" : ""}`}>{progress[lesson.id] ? <Check size={15} /> : String(index + 1).padStart(2, "0")}</span><span className="lesson-row-text"><b>{t(lesson.title)}</b><small>{lesson.duration} {t("daqiqa")} · {t(lesson.level)}</small></span><ChevronRight size={16} /></button>)}</div>
        <Link to={`/testlar/${subject.id}`} className="button button-secondary full-button quiz-link-button"><Activity size={16} /> {t(subject.name)} {t("testi")} <ArrowRight size={16} /></Link>
      </Panel>
      <section className="panel lesson-content"><div className="lesson-topline"><span className="lesson-chip">{t("DARS")} · {t(currentLesson.level.toUpperCase())}</span><span><Clock3 size={14} /> {currentLesson.duration} {t("daqiqa")}</span></div><h2>{t(currentLesson.title)}</h2><div className="lesson-section"><h4>{t("Bugungi nazariya")}</h4><p>{currentLesson.theory}</p></div><div className="example-box"><b>{t("Misol")}</b><p>{currentLesson.example}</p></div><div className="lesson-section practice-section"><h4><Target size={16} /> {t("Amaliy mashq")}</h4><p>{currentLesson.exercise}</p></div><div className="lesson-actions">{progress[currentLesson.id] ? <span className="completed-label"><CheckCircle2 size={17} /> {t("O‘rganilgan")}</span> : <button disabled={busy === currentLesson.id} className="button button-primary" onClick={() => markDone(currentLesson)}>{busy === currentLesson.id ? t("Saqlanmoqda...") : t("O‘rganildi deb belgilash")} <Check size={17} /></button>}<button className="button button-ghost" onClick={() => setActiveLesson(subject.lessons[(subject.lessons.findIndex((l) => l.id === currentLesson.id) + 1) % subject.lessons.length])}>{t("Keyingi dars")} <ArrowRight size={16} /></button></div></section>
    </div>
  </>;
}

export function QuizPage() {
  const { subjectId } = useParams();
  const { user, t } = useAuth();
  const [selectedSubject, setSelectedSubject] = useState(subjectId || "");
  const [answers, setAnswers] = useState([]);
  const [index, setIndex] = useState(0);
  const [finished, setFinished] = useState(false);
  const [review, setReview] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState(null);
  const subject = getSubject(selectedSubject);
  const questions = subject?.quiz || [];
  useEffect(() => { setSelectedSubject(subjectId || ""); setAnswers([]); setIndex(0); setFinished(false); setReview(false); setResult(null); setError(""); }, [subjectId]);
  const correctCount = questions.reduce((sum, question, i) => sum + (answers[i] === question.answer ? 1 : 0), 0);
  const finish = async () => {
    if (answers.length !== questions.length || questions.some((_, questionIndex) => answers[questionIndex] === undefined)) { setError("Testni yakunlashdan oldin barcha savollarga javob bering."); return; }
    setBusy(true); setError("");
    const correct = correctCount;
    const record = {
      subjectId: subject.id, subjectName: subject.name, quizTitle: `${subject.name} bilim testi`,
      score: correct, total: questions.length, percentage: Math.round(correct / questions.length * 100),
      correct, wrong: questions.length - correct, answers
    };
    setResult(record); setFinished(true);
    try {
      await saveResult(user.uid, record);
    } catch (e) { setError(t("Natija hisoblandi, ammo saqlanmadi. {error}", { error: e.message || t("Keyinroq qayta urinib ko‘ring.") })); }
    finally { setBusy(false); }
  };
  if (!subject) return <>
    <PageHeading eyebrow="BILIMINGNI SINAB KO‘R" title="Interaktiv testlar" description="O‘rganganlaringni tekshir va natijalaringni kuzat." />
    <div className="quiz-subject-grid">{subjects.map((item) => <Link key={item.id} to={`/testlar/${item.id}`} className="quiz-subject-card" style={{ "--subject-color": item.color }}><span className="subject-symbol">{item.icon}</span><b>{t(item.name)}</b><small>{item.quiz.length} {t("ta savol")} · {t("Oson")}</small><ArrowRight size={17} /></Link>)}</div>
  </>;
  if (finished) return <div className="quiz-result-wrap"><div className="result-confetti"><span>✦</span><span>✧</span><span>✦</span></div><section className="panel quiz-result-card"><Notice>{error}</Notice><div className={`result-medal ${result.percentage >= 70 ? "passed" : ""}`}><Trophy size={31} /></div><span className="eyebrow">{t("TEST YAKUNLANDI")}</span><h1>{t(result.percentage >= 70 ? "Ajoyib natija!" : "Yaxshi urinish!")}</h1><p className="muted">{t(subject.name)} {t("bo‘yicha bilim darajangiz")}</p><div className="result-percent">{result.percentage}<small>%</small></div><div className="result-counts"><span><CheckCircle2 size={17} /> {t("To‘g‘ri:")} <b>{result.correct}</b></span><span><X size={17} /> {t("Xato:")} <b>{result.wrong}</b></span></div><div className="result-actions"><button className="button button-primary" onClick={() => { setAnswers([]); setIndex(0); setFinished(false); setReview(false); setResult(null); setError(""); }}>{t("Qayta topshirish")} <Activity size={16} /></button><button className="button button-secondary" onClick={() => setReview(!review)}>{t(review ? "Natija ko‘rsat" : "Xatolarni ko‘rib chiq")} <ArrowRight size={16} /></button><Link className="button button-ghost" to={`/fanlar/${subject.id}`}>{t("Darslarga qaytish")}</Link></div>{review && <div className="review-list">{questions.map((question, i) => <div className={`review-item ${answers[i] === question.answer ? "review-correct" : "review-wrong"}`} key={i}><b>{i + 1}. {question.question}</b><span>{t("Sizning javobingiz:")} {t(question.options[answers[i]] ?? "Javob berilmadi")}</span>{answers[i] !== question.answer && <span className="correct-answer">{t("To‘g‘ri javob:")} {t(question.options[question.answer])}</span>}</div>)}</div>}</section></div>;
  const question = questions[index];
  return <div className="quiz-page"><div className="quiz-top-nav"><Link className="back-link" to="/testlar"><ChevronLeft size={16} /> {t("Fanlar ro‘yxati")}</Link><span className="quiz-subject-label" style={{ "--subject-color": subject.color }}>{t(subject.name)}</span></div><Notice>{error}</Notice><section className="panel quiz-card"><div className="quiz-card-heading"><div><span className="eyebrow">{t("BILIMNI TEKSHIRISH")}</span><h1>{t(subject.name)} {t("testi")}</h1></div><span className="quiz-level">{t("Oson").toUpperCase()} · {questions.length} {t("ta savol").toUpperCase()}</span></div><div className="quiz-progress-label"><span>{t("Savol {current} / {total}", { current: index + 1, total: questions.length })}</span><span>{Math.round((index + 1) / questions.length * 100)}%</span></div><div className="progress-track"><span style={{ width: `${(index + 1) / questions.length * 100}%` }} /></div><div className="quiz-question"><span className="question-number">{String(index + 1).padStart(2, "0")}</span><h2>{question.question}</h2></div><div className="answer-options">{question.options.map((option, optionIndex) => <button key={optionIndex} onClick={() => { setError(""); setAnswers((old) => { const next = [...old]; next[index] = optionIndex; return next; }); }} className={`answer-option ${answers[index] === optionIndex ? "answer-selected" : ""}`}><span className="option-letter">{String.fromCharCode(65 + optionIndex)}</span>{option}<span className="option-check">{answers[index] === optionIndex && <Check size={16} />}</span></button>)}</div><div className="quiz-navigation"><button disabled={index === 0} className="button button-ghost" onClick={() => setIndex(index - 1)}><ChevronLeft size={17} /> {t("Oldingi")}</button>{index < questions.length - 1 ? <button className="button button-primary" onClick={() => { if (answers[index] === undefined) setError("Davom etishdan oldin javob variantini tanlang."); else { setError(""); setIndex(index + 1); } }}>{t("Keyingi savol")} <ChevronRight size={17} /></button> : <button disabled={busy} className="button button-primary" onClick={finish}>{busy ? t("Saqlanmoqda...") : t("Testni yakunlash")} <Check size={17} /></button>}</div></section><div className="quiz-dot-row">{questions.map((_, i) => <button aria-label={t("Savol {current} / {total}", { current: i + 1, total: questions.length })} key={i} onClick={() => setIndex(i)} className={`quiz-dot ${index === i ? "current" : ""} ${answers[i] !== undefined ? "answered" : ""}`} />)}</div></div>;
}

export function TasksPage() {
  const { user, refreshProfile, t, language } = useAuth();
  const { records, loading, error, reload } = useRecords("tasks");
  const [status, setStatus] = useState("Barchasi");
  const [subjectFilter, setSubjectFilter] = useState("Barchasi");
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({ title: "", subjectId: subjects[0].id, dueDate: "", notes: "", xpReward: 15 });
  const [notice, setNotice] = useState("");
  const [actionError, setActionError] = useState("");
  const [formError, setFormError] = useState("");
  const [busy, setBusy] = useState("");
  const filterList = records.filter((task) => (status === "Barchasi" || (status === "Bajarilgan" ? task.completed : !task.completed)) && (subjectFilter === "Barchasi" || task.subjectId === subjectFilter));
  const openForm = (task = null) => {
    setEditing(task);
    setForm(task ? { title: task.title, subjectId: task.subjectId, dueDate: task.dueDate || "", notes: task.notes || "", xpReward: task.xpReward || 15 } : { title: "", subjectId: subjects[0].id, dueDate: "", notes: "", xpReward: 15 });
    setShowForm(true); setFormError(""); setNotice(""); setActionError("");
  };
  const submit = async (event) => {
    event.preventDefault(); setBusy("form"); setFormError("");
    const subject = subjectById(form.subjectId);
    const data = { ...form, title: form.title.trim(), subjectName: subject.name, xpReward: Number(form.xpReward) };
    try {
      if (editing) await editTask(user.uid, editing.id, data);
      else await addTask(user.uid, data);
      setShowForm(false); setFormError(""); await reload();
    } catch (e) { setFormError(e.message || "Vazifani saqlab bo‘lmadi."); }
    finally { setBusy(""); }
  };
  const markComplete = async (task) => {
    setBusy(task.id); setNotice(""); setActionError("");
    try {
      const response = await completeTask(user.uid, task.id);
      await Promise.all([reload(), refreshProfile()]);
      setNotice(response.data.alreadyCompleted ? t("Bu vazifa avval bajarilgan. XP qayta berilmadi.") : t("Vazifa bajarildi! +{xp} XP olindi.", { xp: response.data.earned }));
    } catch (e) { setActionError(e.message || "Vazifani yakunlab bo‘lmadi."); }
    finally { setBusy(""); }
  };
  const deleteTask = async (task) => {
    if (!window.confirm(t("“{title}” vazifasini o‘chirasizmi?", { title: task.title }))) return;
    setBusy(task.id); setNotice(""); setActionError("");
    try { await removeTask(user.uid, task.id); await reload(); }
    catch (e) { setActionError(e.message || "Vazifani o‘chirib bo‘lmadi."); }
    finally { setBusy(""); }
  };
  return <>
    <PageHeading eyebrow="O‘QUV ISHLARI" title="Vazifalar" description="Rejalaringni tartibga sol va har bir bajarilgan vazifadan XP ol." action={<button className="button button-primary" onClick={() => openForm()}><Plus size={17} /> {t("Vazifa qo‘shish")}</button>} />
    <Notice>{error || actionError}</Notice>
    <Notice type="success">{notice}</Notice>
    <div className="task-summary"><div><span className="stat-icon violet"><ListChecks size={18} /></span><span><b>{records.length}</b><small>{t("Jami vazifa")}</small></span></div><div><span className="stat-icon green"><CheckCircle2 size={18} /></span><span><b>{records.filter((item) => item.completed).length}</b><small>{t("Bajarilgan")}</small></span></div><div><span className="stat-icon orange"><Target size={18} /></span><span><b>{records.filter((item) => !item.completed).length}</b><small>{t("Kutilmoqda")}</small></span></div></div>
    <div className="task-toolbar"><div className="filter-pills">{["Barchasi", "Bajarilmagan", "Bajarilgan"].map((item) => <button className={`filter-pill ${status === item ? "selected" : ""}`} key={item} onClick={() => setStatus(item)}>{t(item)}</button>)}</div><select aria-label={t("Fan bo‘yicha filtrlash")} value={subjectFilter} onChange={(e) => setSubjectFilter(e.target.value)}><option value="Barchasi">{t("Barchasi")}</option>{subjects.map((item) => <option key={item.id} value={item.id}>{t(item.name)}</option>)}</select></div>
    <Panel title="Vazifalar ro‘yxati" subtitle="Yakunlangan vazifa uchun XP bir marta beriladi.">
      {loading ? <Loading /> : filterList.length ? <div className="task-list">{filterList.map((task) => <div className={`task-card ${task.completed ? "task-is-done" : ""}`} key={task.id}><button disabled={task.completed || busy === task.id} aria-label={t("Vazifani bajarilgan deb belgilash")} className={`task-check ${task.completed ? "checked" : ""}`} onClick={() => markComplete(task)}>{task.completed ? <Check size={16} /> : <Circle size={19} />}</button><div className="task-content"><b>{task.title}</b><p>{task.notes || t("Qo‘shimcha izoh berilmagan.")}</p><div className="task-meta"><span className="subject-tag" style={{ "--subject-color": subjectById(task.subjectId).color }}>{t(task.subjectName)}</span><span><CalendarDays size={13} /> {task.dueDate ? dateLabel(task.dueDate, language) : t("Muddat belgilanmagan")}</span>{task.completed && <span className="completed-label"><CheckCircle2 size={14} /> {t("Bajarildi")}</span>}</div></div><span className="xp-pill">✦ {task.xpReward} XP</span>{!task.completed && <div className="task-actions"><button className="icon-button" onClick={() => openForm(task)} aria-label={t("Tahrirlash")}><Save size={16} /></button><button className="icon-button danger-icon" onClick={() => deleteTask(task)} aria-label={t("O‘chirish")}><Trash2 size={16} /></button></div>}</div>)}</div> : <div className="empty-state large-empty"><ClipboardCheck size={32} /><b>{t("Bu filtrda vazifalar yo‘q")}</b><span>{t("O‘qish rejangizga yangi vazifa qo‘shing.")}</span><button className="button button-secondary" onClick={() => openForm()}><Plus size={16} /> {t("Vazifa qo‘shish")}</button></div>}
    </Panel>
    {showForm && <div className="modal-backdrop" onClick={() => setShowForm(false)}><section className="modal-card" onClick={(e) => e.stopPropagation()}><div className="modal-heading"><div><span className="eyebrow">{editing ? "VAZIFANI YANGILASH" : "YANGI VAZIFA"}</span><h2>{editing ? "Vazifani tahrirlash" : "Vazifa qo‘shish"}</h2></div><button className="icon-button" onClick={() => setShowForm(false)}><X size={19} /></button></div><form className="modal-form" onSubmit={submit}><label>Vazifa nomi<input required maxLength={100} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="Masalan: 3-mavzu mashqlarini bajarish" /></label><label>Fan<select value={form.subjectId} onChange={(e) => setForm({ ...form, subjectId: e.target.value })}>{subjects.map((item) => <option value={item.id} key={item.id}>{item.name}</option>)}</select></label><div className="form-row"><label>Muddati<input type="date" value={form.dueDate} onChange={(e) => setForm({ ...form, dueDate: e.target.value })} /></label><label>XP mukofoti<select value={form.xpReward} onChange={(e) => setForm({ ...form, xpReward: e.target.value })}>{[5, 10, 15, 20, 25, 30, 40, 50].map((xp) => <option value={xp} key={xp}>{xp} XP</option>)}</select></label></div><label>Izoh<textarea rows="3" maxLength="400" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} placeholder="Vazifa haqida qisqacha..." /></label><Notice>{formError}</Notice><button disabled={busy === "form"} className="button button-primary full-button">{busy === "form" ? "Saqlanmoqda..." : editing ? "O‘zgarishlarni saqlash" : "Vazifani yaratish"} <ArrowRight size={16} /></button></form></section></div>}
  </>;
}

export function ResultsPage() {
  const { t, language } = useAuth();
  const { records, loading, error } = useRecords("results");
  const data = [...records].reverse().slice(-12).map((result, index) => ({ name: `${index + 1}`, foiz: result.percentage }));
  const average = records.length ? Math.round(records.reduce((sum, item) => sum + item.percentage, 0) / records.length) : 0;
  return <>
    <PageHeading eyebrow="BILIMLAR TAHLILI" title="Natijalar" description="Testlar bo‘yicha o‘zgarishlaring va yutuqlaringni kuzat." action={<Link to="/testlar" className="button button-primary"><Activity size={17} /> {t("Test topshirish")}</Link>} />
    <Notice>{error}</Notice>
    <div className="stats-grid result-stats"><div className="stat-card"><span className="stat-icon violet"><Activity size={18} /></span><span className="stat-label">{t("Topshirilgan testlar")}</span><b>{records.length}</b><small>{t("Jami yakunlangan")}</small></div><div className="stat-card"><span className="stat-icon green"><Target size={18} /></span><span className="stat-label">{t("O‘rtacha natija")}</span><b>{average}<small>%</small></b><small>{t("Barcha testlar bo‘yicha")}</small></div><div className="stat-card"><span className="stat-icon blue"><CheckCircle2 size={18} /></span><span className="stat-label">{t("To‘g‘ri javoblar")}</span><b>{records.reduce((sum, item) => sum + (item.correct || 0), 0)}</b><small>{t("To‘plangan to‘g‘ri javob")}</small></div></div>
    <Panel title="Natijalar dinamikasi" subtitle="Testlardagi foiz natijalari" className="chart-panel results-chart">{loading ? <Loading /> : data.length ? <ResponsiveContainer width="100%" height={250}><AreaChart data={data}><defs><linearGradient id="scoreGradient" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#53d6ad" stopOpacity={0.28} /><stop offset="100%" stopColor="#53d6ad" stopOpacity={0.01} /></linearGradient></defs><CartesianGrid strokeDasharray="3 5" vertical={false} stroke="var(--line)" /><XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fill: "var(--muted)", fontSize: 12 }} /><YAxis domain={[0, 100]} axisLine={false} tickLine={false} tick={{ fill: "var(--muted)", fontSize: 11 }} /><Tooltip contentStyle={{ background: "var(--surface)", border: "1px solid var(--line)", borderRadius: 12, color: "var(--text)" }} /><Area type="monotone" dataKey="foiz" name={t("Natija %")} stroke="#53d6ad" strokeWidth={3} fill="url(#scoreGradient)" /></AreaChart></ResponsiveContainer> : <div className="empty-state"><Activity size={28} /><b>{t("Grafik uchun natijalar yo‘q")}</b><Link to="/testlar">{t("Birinchi testni topshirish")}</Link></div>}</Panel>
    <Panel title="Testlar tarixi" subtitle="Haqiqiy saqlangan test natijalari">{loading ? <Loading /> : records.length ? <div className="table-scroll"><table className="data-table"><thead><tr><th>{t("Test")}</th><th>{t("Fan")}</th><th>{t("Sana")}</th><th>{t("To‘g‘ri")}</th><th>{t("Natija")}</th></tr></thead><tbody>{records.map((record) => <tr key={record.id}><td><b>{quizTitleLabel(record, t)}</b></td><td>{t(record.subjectName)}</td><td>{dateLabel(record.createdAt?.toDate?.() || record.createdAt, language)}</td><td>{record.correct}/{record.total}</td><td><span className={`score-badge ${record.percentage >= 70 ? "score-good" : ""}`}>{record.percentage}%</span></td></tr>)}</tbody></table></div> : <div className="empty-state"><b>{t("Hali topshirilgan testlar yo‘q")}</b><Link to="/testlar">{t("Testlar sahifasiga o‘tish")}</Link></div>}</Panel>
  </>;
}

export function LeaderboardPage() {
  const { user, profile, t } = useAuth();
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [period, setPeriod] = useState("weekly");
  useEffect(() => {
    let active = true;
    setLoading(true); setError("");
    const request = period === "weekly" ? getWeeklyLeaderboard(user.uid).then((response) => response.data.rows) : getLeaderboard(user.uid);
    request.then((list) => { if (active) setRows(list); })
      .catch((e) => { if (active) setError(e.message || "Reytingni yuklab bo‘lmadi."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [period, user.uid]);
  const myRank = rows.findIndex((row) => row.id === user.uid) + 1;
  return <>
    <PageHeading eyebrow="BILIM MAYDONI" title="Reyting" description="O‘quvchilarning saqlangan umumiy XP natijalarini ko‘ring." />
    <Notice>{error}</Notice>
    <div className="task-toolbar leaderboard-toolbar"><div className="filter-pills">{[{ id: "weekly", label: "Haftalik" }, { id: "all", label: "Umumiy" }].map((item) => <button className={`filter-pill ${period === item.id ? "selected" : ""}`} key={item.id} onClick={() => setPeriod(item.id)}>{t(item.label)}</button>)}</div></div>
    <div className="leaderboard-callout"><Trophy size={21} /><div><b>{t(period === "weekly" ? "Haftalik reyting" : "Umumiy reyting")}</b><span>{t(period === "weekly" ? "Bu haftada vazifalarni yakunlab topilgan XP. Hafta dushanba kuni yangilanadi." : "O‘rinlar profillarda yig‘ilgan jami XP bo‘yicha hisoblanadi.")}</span></div>{myRank > 0 && <span className="my-rank">{t("Siz: #{rank}", { rank: myRank })}</span>}</div>
    <Panel title="O‘quvchilar jadvali" subtitle={t("{count} ta faol profil", { count: rows.length })} className="leaderboard-panel">{loading ? <Loading /> : rows.length ? <div className="leaderboard-list">{rows.map((row, index) => <div className={`leaderboard-row ${row.id === user.uid ? "current-user-row" : ""}`} key={row.id}><span className={`rank-number ${index < 3 ? `rank-${index + 1}` : ""}`}>{index === 0 ? <Trophy size={17} /> : index + 1}</span><span className="avatar leaderboard-avatar">{row.avatar ? <img src={row.avatar} alt="" /> : initials(row.displayName)}</span><span className="row-main"><b>{row.id === user.uid ? `${profile?.firstName} ${profile?.lastName} (${t("Siz")})` : row.displayName || t("O‘quvchi")}</b><small>{row.level || Math.floor((row.xp || 0) / 500) + 1}-{t("level")}</small></span><span className="leader-xp">✦ {period === "weekly" ? row.weeklyXp || 0 : row.xp || 0} XP</span></div>)}</div> : <div className="empty-state"><Users size={28} /><b>{t(period === "weekly" ? "Bu haftada reyting yo‘q" : "Reyting hozircha bo‘sh")}</b><span>{t(period === "weekly" ? "Vazifalarni bajarib haftalik XP yig‘ing." : "Hisob yaratilganda profil reytingga qo‘shiladi.")}</span></div>}</Panel>
  </>;
}

export function PlanPage() {
  const { user, t } = useAuth();
  const { records, loading, error, reload } = useRecords("plans");
  const [form, setForm] = useState({ subjectId: subjects[0].id, topic: "", day: "Dushanba", time: "17:00", reminder: "" });
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const days = ["Dushanba", "Seshanba", "Chorshanba", "Payshanba", "Juma", "Shanba", "Yakshanba"];
  const sorted = [...records].sort((a, b) => days.indexOf(a.day) - days.indexOf(b.day) || (a.time || "").localeCompare(b.time || ""));
  const create = async (event) => {
    event.preventDefault(); setBusy(true); setNotice("");
    try { await savePlan(user.uid, { ...form, topic: form.topic.trim(), subjectName: subjectById(form.subjectId).name }); setForm({ ...form, topic: "", reminder: "" }); await reload(); }
    catch (e) { setNotice(e.message || "Rejani saqlab bo‘lmadi."); }
    finally { setBusy(false); }
  };
  const toggle = async (plan) => {
    setBusy(true);
    try { await editPlan(user.uid, plan.id, { completed: !plan.completed }); await reload(); }
    catch (e) { setNotice(e.message || "Reja holatini yangilab bo‘lmadi."); }
    finally { setBusy(false); }
  };
  const remove = async (plan) => {
    if (!window.confirm("Ushbu rejani o‘chirasizmi?")) return;
    try { await removePlan(user.uid, plan.id); await reload(); }
    catch (e) { setNotice(e.message || "Rejani o‘chirib bo‘lmadi."); }
  };
  const weekDone = records.filter((item) => item.completed).length;
  return <>
    <PageHeading eyebrow="SHAXSIY REJA" title="O‘qish rejasi" description="Haftalik mashg‘ulotlaringni rejalashtir va muntazamlikni saqla." />
    <Notice>{error || notice}</Notice>
    <div className="plan-layout"><Panel title="Yangi mashg‘ulot" subtitle="Rejangni kun va vaqt bilan belgilab qo‘y."><form className="modal-form plan-form" onSubmit={create}><label>{t("Fan")}<select value={form.subjectId} onChange={(e) => setForm({ ...form, subjectId: e.target.value })}>{subjects.map((item) => <option value={item.id} key={item.id}>{t(item.name)}</option>)}</select></label><label>{t("Mavzu")}<input required maxLength={120} value={form.topic} onChange={(e) => setForm({ ...form, topic: e.target.value })} placeholder={t("Masalan: Tenglamalar")} /></label><div className="form-row"><label>{t("Hafta kuni")}<select value={form.day} onChange={(e) => setForm({ ...form, day: e.target.value })}>{days.map((day) => <option key={day} value={day}>{t(day)}</option>)}</select></label><label>{t("Vaqt")}<input type="time" value={form.time} onChange={(e) => setForm({ ...form, time: e.target.value })} required /></label></div><label>{t("Eslatma (ixtiyoriy)")}<input maxLength={140} value={form.reminder} onChange={(e) => setForm({ ...form, reminder: e.target.value })} placeholder={t("Masalan: 20 daqiqa takrorlash")} /></label><button disabled={busy} className="button button-primary full-button"><Plus size={16} /> {t("Rejaga qo‘shish")}</button></form></Panel><Panel title="Haftalik reja" subtitle={t("{done}/{total} mashg‘ulot bajarildi", { done: weekDone, total: records.length })} className="plan-list-panel">{loading ? <Loading /> : sorted.length ? <div className="plan-list">{sorted.map((plan) => <div className={`plan-row ${plan.completed ? "plan-completed" : ""}`} key={plan.id}><button className={`task-check ${plan.completed ? "checked" : ""}`} onClick={() => toggle(plan)} aria-label={t("Reja bajarildi")}>{plan.completed ? <Check size={15} /> : <Circle size={18} />}</button><div className="plan-time"><b>{plan.time}</b><small>{t(plan.day)}</small></div><div className="row-main"><b>{plan.topic}</b><small>{t(plan.subjectName)}{plan.reminder ? ` · ${plan.reminder}` : ""}</small></div><button className="icon-button danger-icon" onClick={() => remove(plan)} aria-label={t("Rejani o‘chirish")}><Trash2 size={16} /></button></div>)}</div> : <div className="empty-state"><CalendarDays size={28} /><b>{t("Reja hali tuzilmagan")}</b><span>{t("Chapdagi shakl orqali ilk o‘quv mashg‘ulotingizni qo‘shing.")}</span></div>}</Panel></div>
  </>;
}

export function AchievementsPage() {
  const { profile, user, t } = useAuth();
  const results = useRecords("results");
  const lessons = useMemo(() => subjects.reduce((sum, subject) => sum + subject.lessons.length, 0), []);
  const [learned, setLearned] = useState(0);
  const [completedAnySubject, setCompletedAnySubject] = useState(false);
  const [progressError, setProgressError] = useState("");
  useEffect(() => {
    let active = true;
    Promise.all(subjects.map((subject) => getProgress(user.uid, subject.id)))
      .then((all) => {
        if (!active) return;
        setLearned(all.reduce((sum, item) => sum + Object.values(item).filter(Boolean).length, 0));
        setCompletedAnySubject(all.some((item, index) => subjects[index].lessons.every((lesson) => item[lesson.id])));
      })
      .catch((error) => { if (active) setProgressError(error.message || "O‘quv jarayonini yuklab bo‘lmadi."); });
    return () => { active = false; };
  }, [user.uid]);
  const milestones = [
    { icon: Sparkles, title: t("Birinchi qadam"), desc: t("Birinchi XP ballaringni ol"), earned: (profile?.xp || 0) >= 5 },
    { icon: BookOpen, title: t("Bilim izlovchi"), desc: t("Birinchi darsni o‘rgan"), earned: learned >= 1 },
    { icon: CheckCircle2, title: t("Vazifa ustasi"), desc: t("3 ta vazifani yakunla"), earned: (profile?.completedTasks || 0) >= 3 },
    { icon: Activity, title: t("Sinovdan o‘tuvchi"), desc: t("Birinchi testni topshir"), earned: results.records.length >= 1 },
    { icon: Medal, title: t("Mukammallik"), desc: t("Testdan 100% natija ol"), earned: results.records.some((item) => item.percentage === 100) },
    { icon: Flame, title: t("Muntazam o‘quvchi"), desc: t("7 kunlik streakga erish"), earned: (profile?.streak || 0) >= 7 },
    { icon: GraduationCap, title: t("Fan bilimdoni"), desc: t("Bitta fanning barcha darslarini o‘rgan"), earned: completedAnySubject },
    { icon: Trophy, title: t("Tajriba to‘plovchi"), desc: t("500 XP to‘pla"), earned: (profile?.xp || 0) >= 500 }
  ];
  const earned = milestones.filter((item) => item.earned).length;
  return <>
    <PageHeading eyebrow="YUTUQLAR GALEREYASI" title="Yutuqlar" description="Har bir o‘rganilgan mavzu — yangi yutug‘ingga yaqin qadam." />
    <Notice>{results.error || progressError}</Notice>
    <div className="achievement-overview"><span className="large-achievement-icon"><Award size={30} /></span><div><span className="eyebrow">{t("SENING NATIJANG")}</span><h2>{t("{count} / {total} yutuq ochildi", { count: earned, total: milestones.length })}</h2><p>{t("Bilim yo‘lingda izchil davom et — yangi mukofotlar seni kutmoqda.")}</p></div><div className="achievement-progress"><b>{Math.round(earned / milestones.length * 100)}%</b><div className="progress-track"><span style={{ width: `${earned / milestones.length * 100}%` }} /></div></div></div>
    <div className="achievement-grid">{milestones.map(({ icon: Icon, title, desc, earned: unlocked }) => <article key={title} className={`achievement-card ${unlocked ? "unlocked" : "locked"}`}><span className="achievement-card-icon"><Icon size={23} /></span><span className="achievement-status">{unlocked ? <CheckCircle2 size={16} /> : <LockKeyhole size={15} />}</span><h3>{title}</h3><p>{desc}</p>{unlocked && <span className="unlocked-tag">{t("OCHILDI")}</span>}</article>)}</div>
    <p className="small muted achievement-footnote">{t("{learned} / {total} namunaviy darsdan o‘rganilgan.", { learned, total: lessons })}</p>
  </>;
}
export function ProfilePage() {
  const { user, profile, profileError, applyLocalProfileChanges, t } = useAuth();
  const results = useRecords("results");
  const [form, setForm] = useState({ firstName: profile?.firstName || "", lastName: profile?.lastName || "", avatar: profile?.avatar || "", dailyGoal: profile?.dailyGoal || 60 });
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const saveRequest = useRef(0);
  useEffect(() => setForm({ firstName: profile?.firstName || "", lastName: profile?.lastName || "", avatar: profile?.avatar || "", dailyGoal: profile?.dailyGoal || 60 }), [profile]);
  const save = async (event) => {
    event.preventDefault(); setBusy(true); setError(""); setNotice("");
    const request = ++saveRequest.current;
    const changes = { ...form, firstName: form.firstName.trim(), lastName: form.lastName.trim(), avatar: form.avatar.trim(), dailyGoal: Number(form.dailyGoal) };
    try {
      if (user.isDemo) {
        await updateProfile(user.uid, changes);
        applyLocalProfileChanges(changes);
        setNotice("Profilingiz muvaffaqiyatli yangilandi.");
        return;
      }
      saveProfileChangesLocally(user.uid, changes);
      applyLocalProfileChanges(changes);
      const cloudSave = syncProfileChanges(user.uid).then(
        () => ({ saved: true }),
        (cause) => ({ error: cause })
      );
      let timeoutId;
      const result = await Promise.race([
        cloudSave,
        new Promise((resolve) => { timeoutId = window.setTimeout(() => resolve({ timedOut: true }), 10000); })
      ]);
      window.clearTimeout(timeoutId);
      if (result.timedOut) {
        setError(t("Qurilmaga saqlandi, ammo Firebase hali tasdiqlamadi. Internetni tekshiring; tasdiqlangach boshqa qurilmalarda ham ko‘rinadi."));
        cloudSave.then((lateResult) => {
          if (request !== saveRequest.current) return;
          if (lateResult.saved) {
            setError("");
            setNotice("Profil Firebase’da saqlandi. Boshqa qurilmalarda ham ko‘rinadi.");
          } else {
            setError(t("Qurilmada saqlandi, lekin Firebase bilan sinxronlab bo‘lmadi: {error}", { error: lateResult.error.message || "Profilni yangilab bo‘lmadi." }));
          }
        });
      } else if (result.error) {
        setError(t("Qurilmada saqlandi, lekin Firebase bilan sinxronlab bo‘lmadi: {error}", { error: result.error.message || "Profilni yangilab bo‘lmadi." }));
      } else {
        setNotice("Profil Firebase’da saqlandi. Boshqa qurilmalarda ham ko‘rinadi.");
      }
    }
    catch (e) { setError(e.message || "Profilni yangilab bo‘lmadi."); }
    finally { setBusy(false); }
  };
  return <>
    <PageHeading eyebrow="SHAXSIY MA’LUMOTLAR" title="Profil" description="Hisobingiz va o‘quv maqsadlaringizni boshqaring." />
    <Notice>{error || profileError}</Notice>{notice && <Notice type="success">{notice}</Notice>}
    <div className="profile-layout"><Panel title="Profil ma’lumotlari" subtitle={t(user.isDemo ? "O‘zgarishlar shu brauzerda saqlanadi." : "O‘zgarishlar qurilmada saqlanadi va internet qaytganda Firebase bilan sinxronlanadi.")}><form className="modal-form profile-form" onSubmit={save}><div className="profile-avatar-edit"><span className="avatar profile-avatar-large">{form.avatar ? <img src={form.avatar} alt="" /> : initials(`${profile?.firstName} ${profile?.lastName}`)}</span><label className="avatar-input-label">{t("Avatar rasmi URL")}<input type="url" value={form.avatar} onChange={(e) => setForm({ ...form, avatar: e.target.value })} placeholder="https://..." /></label></div><div className="form-row"><label>{t("Ism")}<input value={form.firstName} onChange={(e) => setForm({ ...form, firstName: e.target.value })} required maxLength={50} /></label><label>{t("Familiya")}<input value={form.lastName} onChange={(e) => setForm({ ...form, lastName: e.target.value })} required maxLength={50} /></label></div><label>{t("Email")}<input value={profile?.email || user.email || ""} disabled /></label><label>{t("Kunlik maqsad (daqiqa)")}<select value={form.dailyGoal} onChange={(e) => setForm({ ...form, dailyGoal: e.target.value })}>{[15, 30, 45, 60, 90, 120].map((minute) => <option key={minute} value={minute}>{minute} {t("daqiqa")}</option>)}</select></label><button className="button button-primary" disabled={busy}>{busy ? t("Saqlanmoqda...") : t("O‘zgarishlarni saqlash")} <Save size={16} /></button></form></Panel><div className="profile-right"><Panel title="O‘quv statistikasi"><div className="profile-stat-list"><div><span>{t("Joriy daraja")}</span><b>{t("Level")} {profile?.level || 1}</b></div><div><span>{t("Jami XP")}</span><b>{profile?.xp || 0} XP</b></div><div><span>{t("Bajarilgan vazifalar")}</span><b>{profile?.completedTasks || 0}</b></div><div><span>{t("O‘qish vaqti")}</span><b>{profile?.studyMinutes || 0} {t("daqiqa")}</b></div><div><span>{t("Ketma-ket kunlar")}</span><b>{profile?.streak || 0} {t("kun")}</b></div><div><span>{t("Topshirilgan testlar")}</span><b>{results.records.length}</b></div></div></Panel><Panel title="O‘rganilayotgan fanlar"><div className="profile-subject-tags">{subjects.slice(0, 11).map((item) => <Link key={item.id} to={`/fanlar/${item.id}`} className="subject-tag" style={{ "--subject-color": item.color }}>{item.icon} {t(item.name)}</Link>)}</div></Panel></div></div>
  </>;
}

export function SettingsPage() {
  const { user, profile, theme, setTheme, emailVerified, language, setLanguage, t } = useAuth();
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const themeRequest = useRef(0);
  const updateTheme = async (theme) => {
    const request = ++themeRequest.current;
    setNotice(""); setError("");
    setTheme(theme);
    try {
      await updateProfile(user.uid, { theme });
      if (request === themeRequest.current) setNotice("Ko‘rinish sozlamasi saqlandi.");
    } catch (e) {
      if (request === themeRequest.current) setError(t("Rejim qurilmada qo‘llandi, ammo profilga saqlanmadi: {error}", { error: e.message || t("Sozlamani saqlab bo‘lmadi.") }));
    }
  };
  return <>
    <PageHeading eyebrow="PLATFORMA SOZLAMALARI" title="Sozlamalar" description="Study Hero tajribasini o‘zingizga moslang." />
    <Notice>{error}</Notice>{notice && <Notice type="success">{notice}</Notice>}
    <div className="settings-list"><Panel title="Ko‘rinish" subtitle="Interfeys rang mavzusini tanlang."><div className="theme-options"><button onClick={() => updateTheme("dark")} className={`theme-option ${theme !== "light" ? "theme-option-active" : ""}`}><span className="theme-preview dark-preview"><Moon size={21} /></span><span><b>{t("Qorong‘i rejim")}</b><small>{t("Ko‘zga qulay, zamonaviy")}</small></span>{theme !== "light" && <CheckCircle2 size={19} />}</button><button onClick={() => updateTheme("light")} className={`theme-option ${theme === "light" ? "theme-option-active" : ""}`}><span className="theme-preview light-preview"><Sun size={21} /></span><span><b>{t("Yorug‘ rejim")}</b><small>{t("Yorqin va sodda ko‘rinish")}</small></span>{theme === "light" && <CheckCircle2 size={19} />}</button></div></Panel><Panel title="Til" subtitle="Platforma tili hozircha o‘zbekcha."><div className="setting-row"><div><b>{t("Interfeys tili")}</b><small>{t("Yangi tillar keyingi versiyalarda qo‘shiladi.")}</small></div><select value={language} onChange={(event) => setLanguage(event.target.value)} aria-label={t("Interfeys tili")}><option value="uz">O‘zbekcha</option><option value="en">English</option><option value="ru">Русский</option></select></div></Panel><Panel title="Hisob xavfsizligi" subtitle="Firebase Authentication hisobingizni himoyalaydi."><div className="setting-row"><div><b>{t("Email manzil")}</b><small>{user.email}</small></div><span className="verified-chip"><CheckCircle2 size={15} /> {t(user.isDemo ? "Demo rejim" : emailVerified ? "Tasdiqlangan" : "Tasdiqlanmagan")}</span></div><div className="setting-row"><div><b>{t("Admin huquqlari")}</b><small>{t("Faqat ishonchli Firebase custom claim orqali beriladi.")}</small></div><span className="verified-chip">{t("Himoyalangan")}</span></div></Panel></div>
  </>;
}

export function AdminPage() {
  const { user, t } = useAuth();
  const [admin, setAdmin] = useState(false);
  const [checking, setChecking] = useState(true);
  const [users, setUsers] = useState([]);
  const [error, setError] = useState("");
  const [stats, setStats] = useState({ users: 0, tasks: 0, results: 0 });
  useEffect(() => {
    let active = true;
    if (user.isDemo) {
      setAdmin(false);
      setChecking(false);
      return () => { active = false; };
    }
    user.getIdTokenResult(true).then(async (token) => {
      if (!active) return;
      const allowed = token.claims.admin === true;
      setAdmin(allowed);
      if (!allowed) { setChecking(false); return; }
      try {
        const userSnap = await getDocs(query(collection(db, "users"), orderBy("createdAt", "desc")));
        const list = userSnap.docs.map((record) => ({ id: record.id, ...record.data() }));
        const totalTasks = await Promise.all(list.map((record) => getDocs(collection(db, "users", record.id, "tasks"))));
        const totalResults = await Promise.all(list.map((record) => getDocs(collection(db, "users", record.id, "results"))));
        if (!active) return;
        setUsers(list);
        setStats({ users: list.length, tasks: totalTasks.reduce((sum, snap) => sum + snap.size, 0), results: totalResults.reduce((sum, snap) => sum + snap.size, 0) });
      } catch (e) { if (active) setError(e.message || "Admin ma’lumotlarini yuklab bo‘lmadi."); }
      finally { if (active) setChecking(false); }
    }).catch((e) => { if (active) { setError(e.message || "Ruxsatni tekshirib bo‘lmadi."); setChecking(false); } });
    return () => { active = false; };
  }, [user]);
  if (checking) return <Loading label={t("Admin ruxsati tekshirilmoqda...")} />;
  if (!admin) return <><PageHeading eyebrow="HIMOYALANGAN BO‘LIM" title="Admin panel" description="Bu bo‘lim faqat vakolatli administratorlar uchun." /><div className="restricted-panel"><span className="restricted-icon"><LockKeyhole size={25} /></span><h2>{t("Ruxsat mavjud emas")}</h2><p>{t("Admin huquqi foydalanuvchi tomonidan yoqilmaydi. Firebase Admin SDK bilan ishonchli custom claim berilishi kerak.")}</p><code>admin: true</code></div></>;
  return <><PageHeading eyebrow="PLATFORMA BOSHQARUVI" title="Admin panel" description="Platforma foydalanuvchilari va haqiqiy faoliyat statistikasi." /><Notice>{error}</Notice><div className="stats-grid"><div className="stat-card"><span className="stat-icon violet"><Users size={19} /></span><span className="stat-label">{t("Foydalanuvchilar")}</span><b>{stats.users}</b></div><div className="stat-card"><span className="stat-icon green"><ListChecks size={19} /></span><span className="stat-label">{t("Vazifalar")}</span><b>{stats.tasks}</b></div><div className="stat-card"><span className="stat-icon blue"><Activity size={19} /></span><span className="stat-label">{t("Test natijalari")}</span><b>{stats.results}</b></div></div><Panel title="Foydalanuvchilar" subtitle="Shaxsiy ma’lumotlar faqat vakolatli administratorga ko‘rinadi."><div className="table-scroll"><table className="data-table"><thead><tr><th>{t("Ism")}</th><th>Email</th><th>{t("Level")}</th><th>XP</th><th>{t("Vazifalar")}</th></tr></thead><tbody>{users.map((item) => <tr key={item.id}><td><b>{item.firstName} {item.lastName}</b></td><td>{item.email}</td><td>{item.level || 1}</td><td>{item.xp || 0}</td><td>{item.completedTasks || 0}</td></tr>)}</tbody></table></div></Panel></>;
}
