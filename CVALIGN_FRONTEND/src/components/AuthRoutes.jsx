import { Navigate, Outlet, useLocation } from "react-router-dom";
import { clearSession, getSession } from "../auth";

const dashboardByRole = {
  admin: "/admin-dashboard",
  recruiter: "/recruiter-dashboard",
  hiring_manager: "/hiring-manager-dashboard",
};

export function RequireAuth() {
  const session = getSession();
  const location = useLocation();
  if (!session) return <Navigate to="/login" replace state={{ from: location }} />;
  return <Outlet />;
}

export function RequireRole({ role }) {
  const session = getSession();
  if (!session) return <Navigate to="/login" replace />;
  if (session.user.role !== role) {
    return <Navigate to={dashboardByRole[session.user.role] || "/login"} replace />;
  }
  return <Outlet />;
}

export function DashboardRedirect() {
  const session = getSession();
  return <Navigate to={dashboardByRole[session?.user.role] || "/login"} replace />;
}

export function signOut() {
  clearSession();
  window.location.assign("/login");
}
