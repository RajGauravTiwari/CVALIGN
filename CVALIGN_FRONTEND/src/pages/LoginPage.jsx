import { useState } from "react";
import { Navigate, useLocation, useNavigate } from "react-router-dom";
import { API_BASE, getSession, saveSession } from "../auth";

const dashboardByRole = {
  admin: "/admin-dashboard",
  recruiter: "/recruiter-dashboard",
  hiring_manager: "/hiring-manager-dashboard",
};

export default function LoginPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();
  const session = getSession();

  if (session) return <Navigate to={dashboardByRole[session.user.role] || "/login"} replace />;

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError("");
    setBusy(true);
    try {
      const response = await fetch(`${API_BASE}/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.detail || "Could not sign in.");
      saveSession(payload);
      const intended = location.state?.from?.pathname;
      navigate(intended || dashboardByRole[payload.user.role] || "/", { replace: true });
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="flex min-h-screen items-center justify-center bg-gradient-to-br from-blue-700 to-indigo-900 px-4 py-10">
      <form onSubmit={handleSubmit} className="w-full max-w-md space-y-5 rounded-2xl bg-white p-8 text-gray-900 shadow-2xl">
        <div className="text-center">
          <h1 className="text-4xl font-extrabold text-indigo-700">CVAlign</h1>
          <p className="mt-2 text-gray-600">Sign in with your assigned account.</p>
        </div>
        <div>
          <label htmlFor="email" className="mb-1 block font-semibold">Email</label>
          <input id="email" type="email" autoComplete="username" required value={email}
            onChange={(event) => setEmail(event.target.value)} className="w-full rounded-lg border px-4 py-3" />
        </div>
        <div>
          <label htmlFor="password" className="mb-1 block font-semibold">Password</label>
          <input id="password" type="password" autoComplete="current-password" required value={password}
            onChange={(event) => setPassword(event.target.value)} className="w-full rounded-lg border px-4 py-3" />
        </div>
        {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
        <button disabled={busy} className="w-full rounded-lg bg-indigo-600 py-3 font-semibold text-white hover:bg-indigo-700 disabled:opacity-60">
          {busy ? "Signing in…" : "Sign in"}
        </button>
        <p className="text-center text-xs text-gray-500">Accounts are created by an administrator.</p>
      </form>
    </main>
  );
}
