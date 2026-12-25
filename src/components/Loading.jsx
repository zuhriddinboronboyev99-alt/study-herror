export default function Loading({ label = "Yuklanmoqda..." }) {
  return <div className="loading-state"><span className="spinner" />{label}</div>;
}
