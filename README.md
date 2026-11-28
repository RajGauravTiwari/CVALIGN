# CVAlign

CVAlign is a React/Tailwind and FastAPI resume screening prototype. Recruiters publish job descriptions, hiring managers submit resumes against those jobs, and authorized reviewers see the resulting match score and feedback.

## Role workflow

- **Admin:** The first admin account is seeded from `ADMIN_EMAIL` and `ADMIN_PASSWORD`. Admins can create accounts for any role and see every job and application.
- **Recruiter:** Posts a job title and description. Recruiters can see their own jobs and the applications submitted to those jobs.
- **Hiring manager:** Selects an available job and uploads a PDF or DOCX resume. Hiring managers can see their own submissions and evaluation results.

There is no public signup or role picker. Passwords are stored as bcrypt hashes. Login returns an expiring JWT, and protected API routes verify the token and role. The frontend also guards dashboard routes, while authorization is enforced by the backend. Resume files are uploaded as private Cloudinary assets; authorized API responses include a signed URL that expires after 15 minutes.

## Evaluation pipeline

1. FastAPI extracts resume text from the uploaded PDF or DOCX.
2. The evaluator splits the resume into overlapping chunks and retrieves chunks related to the job description using `all-MiniLM-L6-v2` embeddings when available, with lexical retrieval as a fallback.
3. Python calculates a heuristic score: 70% recognized JD-skill coverage and 30% semantic fit. If the JD has no recognized skills, semantic fit supplies the full score.
4. If `LLAMA_MODEL_PATH` points to a local GGUF model, LLaMA writes feedback using the JD and retrieved resume evidence. Without a configured model, deterministic feedback is returned.
5. MongoDB stores users, jobs, applications, and evaluation results. Cloudinary stores resume files.

The score is a screening aid, not a hiring decision or validated measure of candidate quality. The skill vocabulary lives in `CVALIGN_BACKEND/app/rag_model.py` and should be expanded for target roles. The repository does not include a labeled ranking benchmark or reproduce an NDCG@10 result.

## Run locally

1. Copy `.env.example` to `.env`. Replace `JWT_SECRET_KEY` with a random secret of at least 32 characters and replace the initial admin password. Configure MongoDB and Cloudinary; Cloudinary is required for resume uploads.
2. From `CVALIGN`, install backend dependencies with `pip install -r requirements.txt`.
3. Start the API from `CVALIGN/CVALIGN_BACKEND`:

   ```bash
   uvicorn app.main:app --reload
   ```

4. Start the frontend from `CVALIGN/CVALIGN_FRONTEND`:

   ```bash
   npm install
   npm run dev
   ```

Sign in with the seeded admin account. Create recruiter and hiring-manager accounts in the admin dashboard, then sign in to each role to use its workflow. The JWT is stored by the frontend for the session and expires after `JWT_EXPIRE_MINUTES`.
