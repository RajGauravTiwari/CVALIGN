import { signOut } from "./AuthRoutes";

export default function DashboardHeader({ title, user }) {
  return (
    <header className="mb-8 flex flex-wrap items-center justify-between gap-4 border-b border-white/20 pb-4">
      <div>
        <h1 className="text-3xl font-bold">{title}</h1>
        <p className="mt-1 text-sm text-gray-300">{user.email} · {user.role.replace("_", " ")}</p>
      </div>
      <button onClick={signOut} className="rounded-lg border border-white/40 px-4 py-2 hover:bg-white/10">
        Sign out
      </button>
    </header>
  );
}
