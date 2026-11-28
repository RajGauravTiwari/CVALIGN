import { useEffect, useState } from "react";
import { apiFetch, getSession } from "../auth";
import DashboardHeader from "../components/DashboardHeader";
import PdfViewer from "./PdfViewer";

export default function AdminDashboard() {
  const user = getSession().user;
  const [accounts, setAccounts] = useState([]);
  const [jobs, setJobs] = useState([]);
  const [applications, setApplications] = useState([]);
  const [selectedPdfUrl, setSelectedPdfUrl] = useState(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState("recruiter");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const loadDashboard = async () => {
    const [accountData, jobData, applicationData] = await Promise.all([
      apiFetch("/admin/users"), apiFetch("/jobs"), apiFetch("/applications"),
    ]);
    setAccounts(accountData);
    setJobs(jobData);
    setApplications(applicationData);
  };

  useEffect(() => {
    loadDashboard().catch((err) => setError(err.message));
  }, []);

  const createAccount = async (event) => {
    event.preventDefault();
    setError("");
    setMessage("");
    try {
      await apiFetch("/admin/users", {
        method: "POST",
        body: JSON.stringify({ email, password, role }),
      });
      setEmail("");
      setPassword("");
      setMessage(`Created ${role.replace("_", " ")} account.`);
      await loadDashboard();
    } catch (err) {
      setError(err.message);
    }
  };

  const viewResume = (application) => {
    if (application.file_name?.toLowerCase().endsWith(".pdf")) setSelectedPdfUrl(application.file_url);
    else window.open(application.file_url, "_blank", "noopener,noreferrer");
  };

  return (
    <main className="min-h-screen bg-gradient-to-br from-gray-800 to-gray-950 p-6 text-white">
      <div className="mx-auto max-w-7xl">
        <DashboardHeader title="Admin dashboard" user={user} />
        <section className="mb-8 grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
          <form onSubmit={createAccount} className="space-y-4 rounded-xl bg-white p-6 text-gray-900 shadow-lg">
            <h2 className="text-xl font-bold">Create an account</h2>
            <label className="block text-sm font-semibold">Email
              <input type="email" required value={email} onChange={(event) => setEmail(event.target.value)} className="mt-1 w-full rounded border px-3 py-2" />
            </label>
            <label className="block text-sm font-semibold">Initial password (10+ characters)
              <input type="password" minLength={10} required value={password} onChange={(event) => setPassword(event.target.value)} className="mt-1 w-full rounded border px-3 py-2" />
            </label>
            <label className="block text-sm font-semibold">Role
              <select value={role} onChange={(event) => setRole(event.target.value)} className="mt-1 w-full rounded border px-3 py-2">
                <option value="admin">Admin</option>
                <option value="recruiter">Recruiter</option>
                <option value="hiring_manager">Hiring manager</option>
              </select>
            </label>
            {message && <p className="text-sm text-green-700">{message}</p>}
            {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
            <button className="rounded-lg bg-indigo-600 px-4 py-2 font-semibold text-white hover:bg-indigo-700">Create account</button>
          </form>
          <section className="rounded-xl bg-white p-6 text-gray-900 shadow-lg">
            <h2 className="mb-4 text-xl font-bold">Accounts ({accounts.length})</h2>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead><tr className="border-b"><th className="py-2">Email</th><th>Role</th><th>Status</th></tr></thead>
                <tbody>{accounts.map((account) => (
                  <tr key={account.id} className="border-b"><td className="py-2">{account.email}</td><td>{account.role.replace("_", " ")}</td><td>{account.is_active ? "Active" : "Disabled"}</td></tr>
                ))}</tbody>
              </table>
            </div>
          </section>
        </section>

        <section className="mb-8 rounded-xl bg-white p-6 text-gray-900 shadow-lg">
          <h2 className="mb-4 text-xl font-bold">Job descriptions ({jobs.length})</h2>
          {jobs.length === 0 ? <p>No jobs have been posted yet.</p> : (
            <div className="grid gap-4 md:grid-cols-2">{jobs.map((job) => (
              <article key={job.id} className="rounded-lg border p-4">
                <h3 className="font-bold">{job.title}</h3>
                <p className="text-sm text-gray-500">Posted by {job.created_by}</p>
                <p className="mt-2 whitespace-pre-wrap text-sm">{job.description}</p>
              </article>
            ))}</div>
          )}
        </section>

        <section className="rounded-xl bg-white p-6 text-gray-900 shadow-lg">
          <h2 className="mb-4 text-xl font-bold">All applications ({applications.length})</h2>
          {applications.length === 0 ? <p>No resumes have been submitted yet.</p> : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-indigo-700 text-white"><tr><th className="p-3">Job</th><th className="p-3">Uploaded by</th><th className="p-3">Score</th><th className="p-3">Feedback</th><th className="p-3">Resume</th></tr></thead>
                <tbody>{applications.map((application) => (
                  <tr key={application.id} className="border-b align-top">
                    <td className="p-3">{application.job_title}</td><td className="p-3">{application.uploader_email}</td>
                    <td className="p-3">{application.score}</td><td className="max-w-xl p-3">{application.feedback}</td>
                    <td className="p-3"><button onClick={() => viewResume(application)} className="text-indigo-700 underline">View</button></td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
          )}
        </section>
      </div>
      {selectedPdfUrl && <PdfViewer fileUrl={selectedPdfUrl} onClose={() => setSelectedPdfUrl(null)} />}
    </main>
  );
}
