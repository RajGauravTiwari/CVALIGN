export const API_BASE = import.meta.env.VITE_API_URL || "http://localhost:8000";

export function getSession() {
  try {
    const user = JSON.parse(localStorage.getItem("authUser") || "null");
    const token = localStorage.getItem("authToken");
    return token && user ? { token, user } : null;
  } catch {
    return null;
  }
}

export function saveSession(payload) {
  localStorage.setItem("authToken", payload.access_token);
  localStorage.setItem("authUser", JSON.stringify(payload.user));
}

export function clearSession() {
  localStorage.removeItem("authToken");
  localStorage.removeItem("authUser");
}

export async function apiFetch(path, options = {}) {
  const session = getSession();
  const headers = new Headers(options.headers || {});
  if (session?.token) headers.set("Authorization", `Bearer ${session.token}`);
  if (options.body && !(options.body instanceof FormData)) {
    headers.set("Content-Type", "application/json");
  }

  const response = await fetch(`${API_BASE}${path}`, { ...options, headers });
  if (response.status === 401 && session?.token) {
    clearSession();
    window.location.assign("/login");
  }
  if (!response.ok) {
    const detail = await response.json().catch(() => ({}));
    throw new Error(detail.detail || "The request failed.");
  }
  return response.json();
}
