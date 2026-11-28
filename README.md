# CVAlign: CV-to-job matching platform

CVAlign is a React and FastAPI application for uploading a resume with a job description, storing the submission, and showing a match score with evidence-based feedback. MongoDB stores submission metadata and Cloudinary stores the uploaded document.

## Evaluation pipeline

1. FastAPI extracts text from the uploaded PDF or DOCX.
2. The evaluator splits the resume into overlapping chunks and retrieves chunks related to the job description. It uses the local `all-MiniLM-L6-v2` sentence-transformer when available, with lexical retrieval as a fallback.
3. The score is computed in Python: 70% recognized required-skill coverage and 30% semantic fit. When the description has no recognized skills, semantic fit supplies the full score.
4. If `LLAMA_MODEL_PATH` points to a local GGUF model, LLaMA writes feedback using the retrieved resume evidence. Without the model, the API returns deterministic feedback from the same match results.
5. The score and feedback are stored with the application and displayed in the recruiter dashboard.

The score is a screening heuristic, not a hiring decision or a validated measure of candidate quality. The skill vocabulary lives in `CVALIGN_BACKEND/app/rag_model.py` and should be expanded for the target roles. A ranking metric such as NDCG must be measured against a labeled evaluation set; this repository does not include such a dataset or reproduce an NDCG@10 result.

## Run locally

Install the backend dependencies from this directory:

```bash
pip install -r requirements.txt
```

Configure the environment variables shown in `.env.example` in your shell or deployment environment. Set Cloudinary values to enable resume uploads, point `MONGO_URL` to MongoDB, and set `LLAMA_MODEL_PATH` to a local GGUF file to enable LLaMA feedback. Embeddings use `all-MiniLM-L6-v2` by default; its first use may download the model. `EMBEDDING_MODEL_NAME` can select a different sentence-transformer.

Start the backend from `CVALIGN_BACKEND`:

```bash
uvicorn app.main:app --reload
```

Start the frontend from `CVALIGN_FRONTEND`:

```bash
npm install
npm run dev
```

The current frontend role selector controls which dashboard is shown; it is not authentication or server-enforced authorization. Add real authentication and backend role checks before treating the app as a production role-based access-control system.
