import { useEffect, useState } from "react";
import { apiFetch, getSession } from "../auth";
import DashboardHeader from "../components/DashboardHeader";
import PdfViewer from "./PdfViewer";

export default function RecruiterDashboard() {
  const user = getSession().user;
  const [jobs, setJobs] = useState([]);
  const [applications, setApplications] = useState([]);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [selectedPdfUrl, setSelectedPdfUrl] = useState(null);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const loadDashboard = async () => {
    const [jobData, applicationData] = await Promise.all([apiFetch("/jobs"), apiFetch("/applications")]);
    setJobs(jobData);
    setApplications(applicationData);
  };

  useEffect(() => {
    loadDashboard().catch((err) => setError(err.message));
  }, []);

  const createJob = async (event) => {
    event.preventDefault();
    setError("");
    setMessage("");
    try {
      await apiFetch("/jobs", { method: "POST", body: JSON.stringify({ title, description }) });
      setTitle("");
      setDescription("");
      setMessage("Job description posted. Hiring managers can now submit resumes for it.");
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
    <main className="min-h-screen bg-gradient-to-tr from-gray-900 to-slate-800 p-6 text-white">
      <div className="mx-auto max-w-7xl">
        <DashboardHeader title="Recruiter dashboard" user={user} />
        <section className="mb-8 rounded-xl bg-white p-6 text-gray-900 shadow-lg">
          <h2 className="mb-4 text-2xl font-bold">Post a job description</h2>
          <form onSubmit={createJob} className="space-y-4">
            <label className="block font-semibold">Job title
              <input required minLength={2} maxLength={120} value={title} onChange={(event) => setTitle(event.target.value)} className="mt-1 w-full rounded-lg border px-4 py-3" placeholder="e.g. Backend Engineer" />
            </label>
            <label className="block font-semibold">Job description and requirements
              <textarea required minLength={20} maxLength={12000} rows={6} value={description} onChange={(event) => setDescription(event.target.value)} className="mt-1 w-full rounded-lg border px-4 py-3" placeholder="Responsibilities, required skills, experience, and qualifications" />
            </label>
            {message && <p className="text-sm text-green-700">{message}</p>}
            {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
            <button className="rounded-lg bg-indigo-600 px-5 py-3 font-semibold text-white hover:bg-indigo-700">Publish job</button>
          </form>
        </section>

        <section className="mb-8 grid gap-4 md:grid-cols-2">
          <article className="rounded-xl bg-white p-5 text-gray-900"><p className="text-sm text-gray-500">Your jobs</p><p className="text-3xl font-bold">{jobs.length}</p></article>
          <article className="rounded-xl bg-white p-5 text-gray-900"><p className="text-sm text-gray-500">Applications to your jobs</p><p className="text-3xl font-bold">{applications.length}</p></article>
        </section>

        <section className="mb-8 rounded-xl bg-white p-6 text-gray-900 shadow-lg">
          <h2 className="mb-4 text-xl font-bold">Your job descriptions</h2>
          {jobs.length === 0 ? <p>You have not posted a job yet.</p> : (
            <div className="grid gap-4 md:grid-cols-2">{jobs.map((job) => (
              <article key={job.id} className="rounded-lg border p-4"><h3 className="font-bold">{job.title}</h3><p className="mt-2 whitespace-pre-wrap text-sm">{job.description}</p></article>
            ))}</div>
          )}
        </section>

        <section className="rounded-xl bg-white p-6 text-gray-900 shadow-lg">
          <h2 className="mb-4 text-xl font-bold">Candidate applications</h2>
          {applications.length === 0 ? <p>No resumes have been submitted for your jobs yet.</p> : (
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
