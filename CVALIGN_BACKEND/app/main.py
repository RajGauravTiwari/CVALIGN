from contextlib import asynccontextmanager
from datetime import datetime, timezone
from io import BytesIO
import time
from typing import Literal
import uuid

import cloudinary
import cloudinary.uploader
import cloudinary.utils
from fastapi import Depends, FastAPI, File, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field
from starlette.concurrency import run_in_threadpool

from app import config, rag_model, utils
from app.mongodb import applications_collection, jobs_collection, users_collection
from app.security import create_access_token, hash_password, require_roles, verify_password


cloudinary.config(
    cloud_name=config.CLOUDINARY_CLOUD_NAME,
    api_key=config.CLOUDINARY_API_KEY,
    api_secret=config.CLOUDINARY_API_SECRET,
)


@asynccontextmanager
async def lifespan(_app: FastAPI):
    if len(config.JWT_SECRET_KEY) < 32:
        raise RuntimeError("Set JWT_SECRET_KEY to a random secret of at least 32 characters.")
    if not config.ADMIN_EMAIL or len(config.ADMIN_PASSWORD) < 10:
        raise RuntimeError("Set ADMIN_EMAIL and an ADMIN_PASSWORD of at least 10 characters to seed the first admin.")

    await users_collection.create_index("email", unique=True)
    await jobs_collection.create_index("id", unique=True)
    await applications_collection.create_index("id", unique=True)

    # Bootstrap the initial administrator once. Restarting the API will not reset its password.
    if not await users_collection.find_one({"email": config.ADMIN_EMAIL}):
        await users_collection.insert_one({
            "id": str(uuid.uuid4()),
            "email": config.ADMIN_EMAIL,
            "password_hash": hash_password(config.ADMIN_PASSWORD),
            "role": "admin",
            "is_active": True,
            "created_at": datetime.now(timezone.utc).isoformat(),
        })
    yield


app = FastAPI(title="CVAlign API", lifespan=lifespan)
app.add_middleware(
    CORSMiddleware,
    allow_origins=config.CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


class LoginRequest(BaseModel):
    email: str
    password: str


class CreateUserRequest(BaseModel):
    email: str
    password: str = Field(min_length=10, max_length=72)
    role: Literal["admin", "recruiter", "hiring_manager"]


class CreateJobRequest(BaseModel):
    title: str = Field(min_length=2, max_length=120)
    description: str = Field(min_length=20, max_length=12000)


def public_user(user):
    return {"id": user["id"], "email": user["email"], "role": user["role"]}


def clean_doc(doc, *, include_resume_text=False):
    if "_id" in doc:
        doc["_id"] = str(doc["_id"])
    if not include_resume_text:
        doc.pop("cv_text", None)
    return doc


def application_for_response(application):
    result = clean_doc(application)
    result["file_url"] = cloudinary.utils.private_download_url(
        application["file_public_id"],
        application["file_format"],
        resource_type="raw",
        type="private",
        expires_at=int(time.time()) + 900,
    )
    return result


@app.post("/auth/login")
async def login(body: LoginRequest):
    email = body.email.strip().lower()
    user = await users_collection.find_one({"email": email, "is_active": True})
    if not user or not verify_password(body.password, user.get("password_hash", "")):
        raise HTTPException(status_code=401, detail="Invalid email or password.")
    return {
        "access_token": create_access_token(email),
        "token_type": "bearer",
        "user": public_user(user),
    }


@app.get("/auth/me")
async def get_me(user=Depends(require_roles("admin", "recruiter", "hiring_manager"))):
    return public_user(user)


@app.post("/admin/users", status_code=201)
async def create_user(body: CreateUserRequest, _admin=Depends(require_roles("admin"))):
    email = body.email.strip().lower()
    if "@" not in email or len(email) > 254:
        raise HTTPException(status_code=422, detail="Enter a valid email address.")
    if len(body.password.encode("utf-8")) > 72:
        raise HTTPException(status_code=422, detail="Password must be at most 72 bytes.")
    if await users_collection.find_one({"email": email}):
        raise HTTPException(status_code=409, detail="An account with this email already exists.")

    user = {
        "id": str(uuid.uuid4()),
        "email": email,
        "password_hash": hash_password(body.password),
        "role": body.role,
        "is_active": True,
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    await users_collection.insert_one(user)
    return public_user(user)


@app.get("/admin/users")
async def list_users(_admin=Depends(require_roles("admin"))):
    users = await users_collection.find({}, {"password_hash": 0}).to_list(length=500)
    return [clean_doc(user) for user in users]


@app.post("/jobs", status_code=201)
async def create_job(body: CreateJobRequest, recruiter=Depends(require_roles("recruiter"))):
    job = {
        "id": str(uuid.uuid4()),
        "title": body.title.strip(),
        "description": body.description.strip(),
        "created_by": recruiter["email"],
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    await jobs_collection.insert_one(job)
    return clean_doc(job)


@app.get("/jobs")
async def list_jobs(user=Depends(require_roles("admin", "recruiter", "hiring_manager"))):
    query = {"created_by": user["email"]} if user["role"] == "recruiter" else {}
    jobs = await jobs_collection.find(query).sort("created_at", -1).to_list(length=500)
    return [clean_doc(job) for job in jobs]


MAX_RESUME_BYTES = 10 * 1024 * 1024


@app.post("/jobs/{job_id}/applications", status_code=201)
async def upload_application(
    job_id: str,
    file: UploadFile = File(...),
    hiring_manager=Depends(require_roles("hiring_manager")),
):
    job = await jobs_collection.find_one({"id": job_id})
    if not job:
        raise HTTPException(status_code=404, detail="Job description not found.")
    if not all((config.CLOUDINARY_CLOUD_NAME, config.CLOUDINARY_API_KEY, config.CLOUDINARY_API_SECRET)):
        raise HTTPException(status_code=503, detail="Cloudinary is not configured on the server.")
    filename = file.filename or ""
    if not filename.lower().endswith((".pdf", ".docx")):
        raise HTTPException(status_code=400, detail="Upload a PDF or DOCX resume.")

    contents = await file.read(MAX_RESUME_BYTES + 1)
    if not contents:
        raise HTTPException(status_code=400, detail="The uploaded file is empty.")
    if len(contents) > MAX_RESUME_BYTES:
        raise HTTPException(status_code=413, detail="Resume must be 10 MB or smaller.")

    try:
        cloud_result = cloudinary.uploader.upload(contents, resource_type="raw", type="private")
    except Exception as exc:
        raise HTTPException(status_code=502, detail="Resume storage upload failed.") from exc
    public_id = cloud_result.get("public_id")
    if not public_id:
        raise HTTPException(status_code=502, detail="Resume storage did not return an asset ID.")

    cv_text = await utils.extract_text_from_bytes(BytesIO(contents), filename)
    if not cv_text.strip() or cv_text == "Unsupported file format.":
        raise HTTPException(status_code=422, detail="No readable text was found in the resume.")

    score, feedback = await run_in_threadpool(rag_model.evaluate_cv, cv_text, job["description"])
    application = {
        "id": str(uuid.uuid4()),
        "job_id": job["id"],
        "job_title": job["title"],
        "job_description": job["description"],
        "recruiter_email": job["created_by"],
        "uploader_email": hiring_manager["email"],
        "file_public_id": public_id,
        "file_format": filename.rsplit(".", 1)[-1].lower(),
        "file_name": filename,
        "score": score,
        "feedback": feedback,
        "cv_text": cv_text,
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    await applications_collection.insert_one(application)
    return {"message": "Resume uploaded and evaluated.", "data": application_for_response(application)}


@app.get("/applications")
async def list_applications(user=Depends(require_roles("admin", "recruiter", "hiring_manager"))):
    if user["role"] == "admin":
        query = {}
    elif user["role"] == "hiring_manager":
        query = {"uploader_email": user["email"]}
    else:
        owned_jobs = await jobs_collection.find({"created_by": user["email"]}, {"id": 1}).to_list(length=500)
        owned_job_ids = [job["id"] for job in owned_jobs]
        query = {"job_id": {"$in": owned_job_ids}}

    applications = await applications_collection.find(query).sort("created_at", -1).to_list(length=500)
    return [application_for_response(application) for application in applications]
