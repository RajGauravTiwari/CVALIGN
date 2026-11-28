"""Runtime configuration is supplied through environment variables."""

import os


def _csv_env(name: str, default: str):
    return [value.strip() for value in os.getenv(name, default).split(",") if value.strip()]


MONGO_URL = os.getenv("MONGO_URL", "mongodb://localhost:27017")
CLOUDINARY_CLOUD_NAME = os.getenv("CLOUDINARY_CLOUD_NAME", "")
CLOUDINARY_API_KEY = os.getenv("CLOUDINARY_API_KEY", "")
CLOUDINARY_API_SECRET = os.getenv("CLOUDINARY_API_SECRET", "")
CORS_ORIGINS = _csv_env("CORS_ORIGINS", "http://localhost:5173")
