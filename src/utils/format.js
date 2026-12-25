export const initials = (name = "") => name.trim().split(/\s+/).slice(0, 2).map((part) => part[0]?.toUpperCase() || "").join("") || "SH";
export const dateLabel = (date, language = "uz") => date ? (typeof date.toDate === "function" ? date.toDate() : new Date(date)).toLocaleDateString(language === "en" ? "en-US" : language === "ru" ? "ru-RU" : "uz-UZ", { day: "numeric", month: "short" }) : "—";
export const levelProgress = (xp = 0) => xp % 500 / 5;
