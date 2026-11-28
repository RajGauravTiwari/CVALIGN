"""Password hashing, bearer tokens, and role checks for API routes."""

from datetime import datetime, timedelta, timezone
from typing import Callable, Set

import bcrypt
import jwt
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from jwt import InvalidTokenError

from app import config
from app.mongodb import users_collection


bearer_scheme = HTTPBearer(auto_error=False)
ALLOWED_ROLES = {"admin", "recruiter", "hiring_manager"}


def hash_password(password: str) -> str:
    if len(password.encode("utf-8")) > 72:
        raise ValueError("Password must be at most 72 bytes.")
    return bcrypt.hashpw(password.encode("utf-8"), bcrypt.gensalt()).decode("utf-8")


def verify_password(password: str, password_hash: str) -> bool:
    try:
        return bcrypt.checkpw(password.encode("utf-8"), password_hash.encode("utf-8"))
    except (ValueError, TypeError):
        return False


def create_access_token(email: str) -> str:
    expires = datetime.now(timezone.utc) + timedelta(minutes=config.JWT_EXPIRE_MINUTES)
    return jwt.encode({"sub": email, "exp": expires}, config.JWT_SECRET_KEY, algorithm="HS256")


async def get_current_user(
    credentials: HTTPAuthorizationCredentials = Depends(bearer_scheme),
):
    unauthorized = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Authentication required.",
        headers={"WWW-Authenticate": "Bearer"},
    )
    if credentials is None:
        raise unauthorized
    try:
        payload = jwt.decode(credentials.credentials, config.JWT_SECRET_KEY, algorithms=["HS256"])
        email = payload.get("sub")
        if not email:
            raise unauthorized
    except InvalidTokenError:
        raise unauthorized

    user = await users_collection.find_one({"email": email, "is_active": True})
    if not user:
        raise unauthorized
    return user


def require_roles(*roles: str) -> Callable:
    allowed: Set[str] = set(roles)

    async def role_guard(user=Depends(get_current_user)):
        if user.get("role") not in allowed:
            raise HTTPException(status_code=403, detail="You do not have permission to perform this action.")
        return user

    return role_guard
