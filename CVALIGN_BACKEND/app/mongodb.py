# app/mongodb.py
from motor.motor_asyncio import AsyncIOMotorClient
from app.config import MONGO_URL

client = AsyncIOMotorClient(MONGO_URL)
db = client.cv_align  # your database name
collection = db.uploads  # your collection (like a table)
