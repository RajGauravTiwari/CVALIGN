# app/mongodb.py
from motor.motor_asyncio import AsyncIOMotorClient
from app.config import MONGO_URL

client = AsyncIOMotorClient(MONGO_URL)
db = client.cv_align  # your database name
users_collection = db.users
jobs_collection = db.jobs
applications_collection = db.applications
