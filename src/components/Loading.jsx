import { useAuth } from "../context/AuthContext.jsx";

export default function Loading({ label = "Yuklanmoqda..." }) {
  const { t } = useAuth();
  return <div className="loading-state"><span className="spinner" />{t(label)}</div>;
}
