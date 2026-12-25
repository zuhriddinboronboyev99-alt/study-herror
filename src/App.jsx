import { Navigate, Route, Routes } from "react-router-dom";
import { useAuth } from "./context/AuthContext.jsx";
import Loading from "./components/Loading.jsx";
import AppLayout from "./layouts/AppLayout.jsx";
import AuthPage from "./pages/AuthPage.jsx";
import VerifyEmailPage from "./pages/VerifyEmailPage.jsx";
import {
  DashboardPage, SubjectsPage, SubjectPage, QuizPage, TasksPage, ResultsPage,
  LeaderboardPage, PlanPage, AchievementsPage, ProfilePage, SettingsPage, AdminPage
} from "./pages/WorkspacePages.jsx";

function Protected({ children }) {
  const { user, emailVerified, loading } = useAuth();
  if (loading) return <Loading label="Hisobingiz tekshirilmoqda..." />;
  if (!user) return <Navigate to="/login" replace />;
  if (!user.isDemo && !emailVerified) return <Navigate to="/verify-email" replace />;
  return children;
}
export default function App() {
  const { user, emailVerified, missingFirebaseKeys } = useAuth();
  const fallbackRoute = user ? (user.isDemo || emailVerified ? "/" : "/verify-email") : "/login";

  return (
    <Routes>
      <Route path="/login" element={<AuthPage configError={missingFirebaseKeys} />} />
      <Route path="/register" element={<AuthPage initialMode="register" configError={missingFirebaseKeys} />} />
      <Route path="/verify-email" element={<VerifyEmailPage />} />
      <Route element={<Protected><AppLayout /></Protected>}>
        <Route index element={<DashboardPage />} />
        <Route path="fanlar" element={<SubjectsPage />} />
        <Route path="fanlar/:subjectId" element={<SubjectPage />} />
        <Route path="testlar" element={<QuizPage />} />
        <Route path="testlar/:subjectId" element={<QuizPage />} />
        <Route path="vazifalar" element={<TasksPage />} />
        <Route path="natijalar" element={<ResultsPage />} />
        <Route path="reyting" element={<LeaderboardPage />} />
        <Route path="reja" element={<PlanPage />} />
        <Route path="yutuqlar" element={<AchievementsPage />} />
        <Route path="profil" element={<ProfilePage />} />
        <Route path="sozlamalar" element={<SettingsPage />} />
        <Route path="admin" element={<AdminPage />} />
      </Route>
      <Route path="*" element={<Navigate to={fallbackRoute} replace />} />
    </Routes>
  );
}
