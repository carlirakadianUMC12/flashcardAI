/** Daftar rute aplikasi dan penjaga halaman yang wajib login. */
import { lazy, Suspense } from "react";
import { Navigate, Outlet, Route, Routes } from "react-router-dom";
import { useAuth } from "./auth.jsx";
import NavBar from "./components/NavBar.jsx";
import PageTransition from "./components/PageTransition.jsx";
const OrbitBackground = lazy(() => import("./components/OrbitBackground.jsx"));
import DashboardPage from "./pages/DashboardPage.jsx";
import DeckPage from "./pages/DeckPage.jsx";
import ForgotPage from "./pages/ForgotPage.jsx";
import GeneratePage from "./pages/GeneratePage.jsx";
import LoginPage from "./pages/LoginPage.jsx";
import RegisterPage from "./pages/RegisterPage.jsx";
import ResetPage from "./pages/ResetPage.jsx";
import StudyPage from "./pages/StudyPage.jsx";

function RequireAuth({ children }) {
  const { user } = useAuth();
  if (user === undefined) return <p className="page-note">Memuat…</p>;
  if (!user) return <Navigate to="/login" replace />;
  return children;
}

/** Kerangka halaman yang sudah login: navigasi di atas, konten di bawah. */
function Layout() {
  return (
    <>
      <Suspense fallback={null}>
        <OrbitBackground />
      </Suspense>
      <NavBar />
      <PageTransition>
        <main className="page">
          <Outlet />
        </main>
      </PageTransition>
    </>
  );
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/register" element={<RegisterPage />} />
      <Route path="/forgot" element={<ForgotPage />} />
      <Route path="/reset" element={<ResetPage />} />

      <Route
        element={
          <RequireAuth>
            <Layout />
          </RequireAuth>
        }
      >
        <Route index element={<DashboardPage />} />
        <Route path="/decks/:deckId" element={<DeckPage />} />
        <Route path="/study" element={<StudyPage />} />
        <Route path="/generate" element={<GeneratePage />} />
      </Route>

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
