"""Job-description-driven CV matching with retrieved evidence for LLM feedback.

The numeric score is computed in Python so it is reproducible. A local LLaMA
is optional and is used only to turn the retrieved CV evidence into readable
feedback; it does not decide the score.
"""

import os
import re
from functools import lru_cache
from pathlib import Path
from threading import Lock
from typing import List, Tuple


# Canonical skills and common spellings. Extend this list for the roles you
# recruit for; matching is case-insensitive and respects word boundaries.
SKILL_ALIASES = {
    "python": ("python",), "java": ("java",), "javascript": ("javascript", "js"),
    "typescript": ("typescript", "ts"), "c++": ("c++", "cpp"), "c#": ("c#", "c sharp"),
    "go": ("golang",), "rust": ("rust",), "sql": ("sql",), "mongodb": ("mongodb", "mongo db"),
    "postgresql": ("postgresql", "postgres"), "mysql": ("mysql",), "redis": ("redis",),
    "react": ("react", "react.js", "reactjs"), "next.js": ("next.js", "nextjs"),
    "angular": ("angular",), "vue": ("vue", "vue.js"), "html": ("html",), "css": ("css",),
    "tailwind": ("tailwind", "tailwind css"), "node.js": ("node.js", "nodejs", "node js"),
    "express": ("express", "express.js"), "fastapi": ("fastapi",), "django": ("django",),
    "flask": ("flask",), "rest api": ("rest api", "restful api"), "graphql": ("graphql",),
    "docker": ("docker",), "kubernetes": ("kubernetes", "k8s"), "aws": ("aws", "amazon web services"),
    "azure": ("azure",), "gcp": ("gcp", "google cloud platform"), "linux": ("linux",),
    "git": ("git",), "ci/cd": ("ci/cd", "continuous integration", "continuous delivery"),
    "machine learning": ("machine learning", "ml"), "deep learning": ("deep learning",),
    "natural language processing": ("natural language processing", "nlp"),
    "llm": ("llm", "large language model", "large language models"),
    "rag": ("rag", "retrieval augmented generation"), "pytorch": ("pytorch", "torch"),
    "tensorflow": ("tensorflow",), "scikit-learn": ("scikit-learn", "sklearn"),
    "pandas": ("pandas",), "numpy": ("numpy",), "data analysis": ("data analysis", "data analytics"),
    "tableau": ("tableau",), "power bi": ("power bi",), "excel": ("excel",),
    "statistics": ("statistics", "statistical analysis"), "airflow": ("airflow", "apache airflow"),
    "spark": ("spark", "apache spark", "pyspark"), "hadoop": ("hadoop",),
    "communication": ("communication", "stakeholder communication"),
    "leadership": ("leadership", "team leadership"), "project management": ("project management",),
}

_MODEL_LOCK = Lock()


def _chunks(text: str, max_chars: int = 900, overlap: int = 120) -> List[str]:
    """Split CV text into overlapping chunks while preferring paragraph edges."""
    text = re.sub(r"\s+", " ", text or "").strip()
    if not text:
        return []
    chunks = []
    start = 0
    while start < len(text):
        end = min(start + max_chars, len(text))
        if end < len(text):
            boundary = text.rfind(". ", start + max_chars // 2, end)
            if boundary > start:
                end = boundary + 1
        chunk = text[start:end].strip()
        if chunk:
            chunks.append(chunk)
        if end >= len(text):
            break
        start = max(end - overlap, start + 1)
    return chunks


def _contains_term(text: str, term: str) -> bool:
    return bool(re.search(r"(?<!\w)" + re.escape(term) + r"(?!\w)", text, re.IGNORECASE))


def _find_skills(text: str) -> List[str]:
    found = []
    for canonical, aliases in SKILL_ALIASES.items():
        if any(_contains_term(text, alias) for alias in aliases):
            found.append(canonical)
    return found


def _load_embedder():
    """Load the local sentence-transformer lazily; lexical retrieval is fallback."""
    try:
        from sentence_transformers import SentenceTransformer
        name = os.getenv("EMBEDDING_MODEL_NAME", "all-MiniLM-L6-v2")
        return SentenceTransformer(name)
    except Exception:
        return None


@lru_cache(maxsize=1)
def _embedder():
    return _load_embedder()


def _retrieve_evidence(cv_chunks: List[str], job_description: str, requirements: List[str]) -> Tuple[List[str], float]:
    """Return the most relevant CV chunks and a 0..1 semantic/lexical fit."""
    if not cv_chunks:
        return [], 0.0

    query = " ".join([job_description, "Required skills: " + ", ".join(requirements)])
    model = _embedder()
    if model is not None:
        try:
            import numpy as np
            vectors = model.encode([query, *cv_chunks], normalize_embeddings=True)
            similarities = np.dot(vectors[1:], vectors[0])
            ranked = sorted(range(len(cv_chunks)), key=lambda i: float(similarities[i]), reverse=True)
            # Cosine similarity can be negative; clamp before converting to fit.
            fit = max(0.0, min(1.0, float(max(similarities))))
            return [cv_chunks[i] for i in ranked[:4]], fit
        except Exception:
            pass

    # Dependency-free fallback: rank chunks by overlap with meaningful JD terms.
    terms = set(re.findall(r"[a-zA-Z][a-zA-Z+#.]{2,}", query.lower()))
    stop = {"the", "and", "for", "with", "you", "our", "are", "will", "this", "that", "from", "have", "has", "your", "job", "role", "years", "experience", "required", "skills"}
    terms -= stop
    if not terms:
        return cv_chunks[:4], 0.0
    ranked = []
    for chunk in cv_chunks:
        words = set(re.findall(r"[a-zA-Z][a-zA-Z+#.]{2,}", chunk.lower()))
        ranked.append((len(terms & words) / len(terms), chunk))
    ranked.sort(key=lambda item: item[0], reverse=True)
    return [chunk for _, chunk in ranked[:4]], ranked[0][0]


def _local_llm_feedback(job_description: str, evidence: List[str], score: int, strengths: List[str], gaps: List[str]) -> str:
    model_path = os.getenv("LLAMA_MODEL_PATH", "").strip()
    if not model_path or not Path(model_path).is_file():
        return _fallback_feedback(score, strengths, gaps)

    try:
        from llama_cpp import Llama
        with _MODEL_LOCK:
            llm = _get_llm(model_path)
            retrieved_text = "\n---\n".join(evidence)[:5000]
            prompt = (
                "You are assisting a recruiter. Use only the supplied CV evidence. "
                "Do not invent qualifications or make a hiring decision. In 3-5 sentences, "
                "summarize role fit, evidence-backed strengths, and gaps/uncertainties.\n\n"
                f"Job description:\n{job_description[:3500]}\n\n"
                f"Retrieved CV evidence:\n{retrieved_text}\n\n"
                f"Computed match score: {score}/100. Identified strengths: {', '.join(strengths) or 'none found'}. "
                f"Unmatched required skills: {', '.join(gaps) or 'none identified'}.\nFeedback:"
            )
            result = llm.create_completion(prompt=prompt, max_tokens=350, temperature=0.2, stop=["</s>"])
        return result["choices"][0]["text"].strip() or _fallback_feedback(score, strengths, gaps)
    except Exception:
        return _fallback_feedback(score, strengths, gaps)


@lru_cache(maxsize=1)
def _get_llm(model_path: str):
    from llama_cpp import Llama
    return Llama(model_path=model_path, n_ctx=4096, verbose=False)


def _fallback_feedback(score: int, strengths: List[str], gaps: List[str]) -> str:
    strength_text = ", ".join(strengths) if strengths else "no listed required skills were found in the CV text"
    gap_text = ", ".join(gaps) if gaps else "no unmatched skills from the supported skill list were identified"
    return (
        f"Computed match score: {score}/100. The CV provides evidence of {strength_text}. "
        f"The CV text does not show {gap_text}. Treat this as a screening aid and verify the evidence during review."
    )


def evaluate_cv(cv_text: str, job_description: str):
    """Score CV alignment to the supplied JD and return (score, grounded feedback).

    The score weights explicit skill coverage at 70% and retrieved semantic fit
    at 30%. If the JD contains no recognized skills, semantic fit supplies the
    full score. This is a transparent heuristic, not a validated hiring model.
    """
    cv_text = cv_text or ""
    job_description = job_description or ""
    jd_skills = _find_skills(job_description)
    cv_skills = _find_skills(cv_text)
    matched = [skill for skill in jd_skills if skill in cv_skills]
    gaps = [skill for skill in jd_skills if skill not in cv_skills]
    skill_coverage = len(matched) / len(jd_skills) if jd_skills else None

    chunks = _chunks(cv_text)
    evidence, semantic_fit = _retrieve_evidence(chunks, job_description, jd_skills)
    if skill_coverage is None:
        raw_score = semantic_fit * 100
    else:
        raw_score = (0.70 * skill_coverage + 0.30 * semantic_fit) * 100
    score = max(0, min(100, round(raw_score)))

    # Include a small transparent score summary in the feedback regardless of LLM availability.
    feedback = _local_llm_feedback(job_description, evidence, score, matched, gaps)
    if jd_skills:
        feedback += f" Skill coverage: {len(matched)}/{len(jd_skills)} recognized JD skills."
    return score, feedback
