import { useEffect, useState } from "react";
import { apiFetch, getSession } from "../auth";
import DashboardHeader from "../components/DashboardHeader";

export default function HiringManagerDashboard() {
  const user = getSession().user;
  const [jobs, setJobs] = useState([]);
  const [applications, setApplications] = useState([]);
  const [jobId, setJobId] = useState("");
  const [file, setFile] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState(null);

  const loadDashboard = async () => {
    const [jobData, applicationData] = await Promise.all([apiFetch("/jobs"), apiFetch("/applications")]);
    setJobs(jobData);
    setApplications(applicationData);
    if (!jobId && jobData.length) setJobId(jobData[0].id);
  };

  useEffect(() => {
    loadDashboard().catch((err) => setError(err.message));
  }, []);

  const submitResume = async (event) => {
    event.preventDefault();
    if (!jobId || !file) return;
    setBusy(true);
    setError("");
    setResult(null);
    try {
      const formData = new FormData();
      formData.append("file", file);
      const response = await apiFetch(`/jobs/${encodeURIComponent(jobId)}/applications`, {
        method: "POST",
        body: formData,
      });
      setResult(response.data);
      setFile(null);
      event.target.reset();
      await loadDashboard();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="min-h-screen bg-gradient-to-br from-slate-900 to-gray-800 p-6 text-white">
      <div className="mx-auto max-w-5xl">
        <DashboardHeader title="Hiring manager dashboard" user={user} />
        <section className="rounded-2xl bg-white p-8 text-gray-900 shadow-2xl">
          <h2 className="mb-6 text-2xl font-bold">Submit a candidate resume</h2>
          <form onSubmit={submitResume} className="space-y-5">
            <label className="block font-semibold">Select a recruiter’s job description
              <select required value={jobId} onChange={(event) => setJobId(event.target.value)} className="mt-1 w-full rounded-lg border px-4 py-3">
                <option value="">Choose a job</option>
                {jobs.map((job) => <option key={job.id} value={job.id}>{job.title} — {job.created_by}</option>)}
              </select>
            </label>
            {jobId && jobs.find((job) => job.id === jobId) && (
              <div className="max-h-40 overflow-y-auto rounded-lg bg-gray-50 p-4 text-sm text-gray-700">
                {jobs.find((job) => job.id === jobId).description}
              </div>
            )}
            <label className="block font-semibold">Candidate resume (PDF or DOCX, up to 10 MB)
              <input type="file" accept=".pdf,.docx" required onChange={(event) => setFile(event.target.files?.[0] || null)} className="mt-1 w-full rounded-lg bg-gray-100 p-3" />
            </label>
            {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
            <button disabled={busy || !jobs.length} className="w-full rounded-lg bg-emerald-600 py-3 font-bold text-white hover:bg-emerald-700 disabled:opacity-60">
              {busy ? "Uploading and evaluating…" : "Upload resume"}
            </button>
            {!jobs.length && <p className="text-sm text-amber-700">No jobs are available yet. Ask a recruiter to post a job description.</p>}
          </form>
        </section>

        {result && (
          <section className="mt-6 rounded-xl bg-white p-6 text-gray-900 shadow-lg">
            <h2 className="text-xl font-bold">Evaluation complete: {result.job_title}</h2>
            <p className="mt-2 text-3xl font-extrabold text-indigo-700">{result.score}/100</p>
            <p className="mt-3">{result.feedback}</p>
          </section>
        )}

        <section className="mt-8 rounded-xl bg-white p-6 text-gray-900 shadow-lg">
          <h2 className="mb-4 text-xl font-bold">Your submitted resumes</h2>
          {applications.length === 0 ? <p>You have not submitted any resumes yet.</p> : (
            <div className="overflow-x-auto"><table className="w-full text-left text-sm">
              <thead className="bg-indigo-700 text-white"><tr><th className="p-3">Job</th><th className="p-3">Score</th><th className="p-3">Feedback</th><th className="p-3">Resume</th></tr></thead>
              <tbody>{applications.map((application) => (
                <tr key={application.id} className="border-b align-top"><td className="p-3">{application.job_title}</td><td className="p-3">{application.score}</td><td className="p-3">{application.feedback}</td><td className="p-3"><a href={application.file_url} target="_blank" rel="noreferrer" className="text-indigo-700 underline">View</a></td></tr>
              ))}</tbody>
            </table></div>
          )}
        </section>
      </div>
    </main>
  );
}
