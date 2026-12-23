import os
from datetime import datetime, timedelta, timezone

from fastapi import Cookie, Depends, HTTPException, Response, status
from jose import JWTError, jwt
from typing import TypedDict

from tools.shared import db
from tools.shared.config import super_admin_email

_SECRET = os.getenv("JWT_SECRET", "dev-only-secret-set-JWT_SECRET-in-env")
import warnings as _warnings
if _SECRET == "dev-only-secret-set-JWT_SECRET-in-env":
    _warnings.warn(
        "JWT_SECRET is using the insecure default. Set JWT_SECRET in your .env before deploying.",
        stacklevel=2,
    )
_ALGORITHM = "HS256"
_EXPIRE_HOURS = int(os.getenv("JWT_EXPIRE_HOURS", "720"))


class CurrentUser(TypedDict):
    sub: str           # student_id (UUID)
    role: str          # "student" | "trainer" | "admin"
    student_role: str  # "OA" | "OT" | "PSA" | ""


def create_access_token(student_id: str, role: str, student_role: str = "") -> str:
    payload = {
        "sub": student_id,
        "role": role,
        "student_role": student_role,
        "exp": datetime.now(timezone.utc) + timedelta(hours=_EXPIRE_HOURS),
    }
    return jwt.encode(payload, _SECRET, algorithm=_ALGORITHM)


def decode_token(token: str) -> CurrentUser:
    try:
        payload = jwt.decode(token, _SECRET, algorithms=[_ALGORITHM])
        sub = payload.get("sub")
        if not sub:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid or expired token",
                headers={"WWW-Authenticate": "Bearer"},
            )
        return CurrentUser(
            sub=sub,
            role=payload.get("role", "student"),
            student_role=payload.get("student_role", ""),
        )
    except JWTError:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired token",
            headers={"WWW-Authenticate": "Bearer"},
        )


def get_current_user(eyebot_token: str | None = Cookie(None)) -> CurrentUser:
    """FastAPI dependency: extracts and verifies JWT from the eyebot_token cookie."""
    if not eyebot_token:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Not authenticated",
            headers={"WWW-Authenticate": "Bearer"},
        )
    return decode_token(eyebot_token)


async def _current_staff_role(current_user: CurrentUser) -> str:
    """The caller's role as the database holds it now: "admin", "trainer", or "student".

    The token keeps the role it was issued with for JWT_EXPIRE_HOURS, so on its own it
    outlives a demotion by weeks. Same rules as login: SUPER_ADMIN_EMAIL is an admin with
    no supervisors row, and any row that isn't 'admin' is a trainer. Read per request and
    never cached, because a per-worker cache would keep a removed account alive in it.

    A token issued to a student is answered without a read, so students pay nothing here.
    """
    if current_user["role"] not in ("admin", "trainer"):
        return "student"
    try:
        consent = await db.get_consent_by_student_id(current_user["sub"])
        email = ((consent or {}).get("email") or "").strip().lower()
        if not email:
            return "student"
        if email == super_admin_email():
            return "admin"
        row = await db.get_supervisor(email)
    except Exception:
        # Fail closed: an unverifiable role is not a role.
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Could not check your access. Please try again.",
        )
    if not row:
        return "student"
    return "admin" if (row.get("role") or "").strip().lower() == "admin" else "trainer"


async def require_staff(current_user: CurrentUser = Depends(get_current_user)) -> CurrentUser:
    """FastAPI dependency: requires staff (trainer or admin) role, checked in the database.

    Gates every /api/supervisor/* route and the read-only /api/admin/* analytics
    endpoints. Provisioning stays admin-only via require_admin.
    """
    role = await _current_staff_role(current_user)
    if role == "student":
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Staff access required")
    return CurrentUser(sub=current_user["sub"], role=role, student_role=current_user["student_role"])


async def require_admin(current_user: CurrentUser = Depends(get_current_user)) -> CurrentUser:
    """FastAPI dependency: requires admin role, checked in the database."""
    role = await _current_staff_role(current_user)
    if role != "admin":
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Admin access required")
    return CurrentUser(sub=current_user["sub"], role=role, student_role=current_user["student_role"])


def set_auth_cookie(response: Response, token: str) -> None:
    """Write the JWT to an HttpOnly session cookie (no max_age = expires on browser close)."""
    is_production = os.getenv("ENVIRONMENT", "development") == "production"
    response.set_cookie(
        key="eyebot_token",
        value=token,
        httponly=True,
        secure=is_production,
        samesite="lax",
        path="/",
    )


def clear_auth_cookie(response: Response) -> None:
    """Delete the eyebot_token cookie."""
    response.delete_cookie(key="eyebot_token", path="/")
