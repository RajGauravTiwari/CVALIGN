import { Navigate, Route, Routes } from "react-router-dom";
import AdminDashboard from "./pages/AdminDashboard";
import HiringManagerDashboard from "./pages/HiringManagerDashboard";
import LoginPage from "./pages/LoginPage";
import RecruiterDashboard from "./pages/RecruiterDashboard";
import { DashboardRedirect, RequireAuth, RequireRole } from "./components/AuthRoutes";

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route element={<RequireAuth />}>
        <Route path="/" element={<DashboardRedirect />} />
        <Route element={<RequireRole role="admin" />}>
          <Route path="/admin-dashboard" element={<AdminDashboard />} />
        </Route>
        <Route element={<RequireRole role="recruiter" />}>
          <Route path="/recruiter-dashboard" element={<RecruiterDashboard />} />
        </Route>
        <Route element={<RequireRole role="hiring_manager" />}>
          <Route path="/hiring-manager-dashboard" element={<HiringManagerDashboard />} />
        </Route>
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
