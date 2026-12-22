"""Supabase JWT authentication middleware for FastAPI."""

from __future__ import annotations

from dataclasses import dataclass
import time
from typing import Optional

import httpx
import jwt
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from app.config import Settings, get_settings

bearer_scheme = HTTPBearer(auto_error=False)

_JWKS_CACHE: dict[str, tuple[float, dict]] = {}
_JWKS_TTL_SECONDS = 3600


@dataclass(frozen=True)
class AuthenticatedUser:
    """Verified user identity extracted from Supabase JWT."""

    user_id: str
    email: Optional[str]
    role: str
    raw_token: str


def _fetch_jwks(supabase_url: str) -> dict:
    now = time.time()
    cached = _JWKS_CACHE.get(supabase_url)
    if cached and (now - cached[0]) < _JWKS_TTL_SECONDS:
        return cached[1]
    jwks_url = f"{supabase_url.rstrip('/')}/auth/v1/.well-known/jwks.json"
    with httpx.Client(timeout=8.0) as client:
        resp = client.get(jwks_url)
        resp.raise_for_status()
        jwks = resp.json()
    _JWKS_CACHE[supabase_url] = (now, jwks)
    return jwks


def verify_supabase_jwt(token: str, settings: Settings) -> AuthenticatedUser:
    """Verify a Supabase JWT via JWKS (RS256/ES256) or HS256 secret."""
    try:
        header = jwt.get_unverified_header(token)
        alg = header.get("alg", "HS256")
        options = {"verify_aud": False}

        if alg.startswith("HS"):
            if not settings.supabase_jwt_secret:
                raise HTTPException(
                    status_code=status.HTTP_401_UNAUTHORIZED,
                    detail="JWT secret not configured on server.",
                )
            payload = jwt.decode(
                token,
                settings.supabase_jwt_secret,
                algorithms=[alg],
                leeway=30,
                options=options,
            )
        else:
            if not settings.supabase_url:
                raise HTTPException(
                    status_code=status.HTTP_401_UNAUTHORIZED,
                    detail="Supabase URL not configured for JWKS verification.",
                )
            jwks = _fetch_jwks(settings.supabase_url)
            kid = header.get("kid")
            signing_key = None
            for key_data in jwks.get("keys", []):
                if not kid or key_data.get("kid") == kid:
                    signing_key = jwt.PyJWK.from_dict(key_data).key
                    break
            if signing_key is None:
                raise HTTPException(
                    status_code=status.HTTP_401_UNAUTHORIZED,
                    detail="Matching JWKS signing key not found.",
                )
            payload = jwt.decode(
                token,
                signing_key,
                algorithms=[alg],
                leeway=30,
                options=options,
            )

        user_id = payload.get("sub")
        if not user_id:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Token missing subject claim.",
            )

        return AuthenticatedUser(
            user_id=str(user_id),
            email=payload.get("email"),
            role=str(payload.get("role", "authenticated")),
            raw_token=token,
        )
    except HTTPException:
        raise
    except jwt.ExpiredSignatureError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication token has expired.",
        ) from exc
    except jwt.PyJWTError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail=f"Invalid authentication token: {exc}",
        ) from exc
    except httpx.HTTPError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Unable to verify token against Supabase JWKS endpoint.",
        ) from exc


def get_current_user(
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(bearer_scheme),
    settings: Settings = Depends(get_settings),
) -> AuthenticatedUser:
    """Require a valid Supabase Bearer JWT."""
    if not credentials or not credentials.credentials:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Missing Authorization Bearer token.",
            headers={"WWW-Authenticate": "Bearer"},
        )
    return verify_supabase_jwt(credentials.credentials, settings)


def get_optional_user(
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(bearer_scheme),
    settings: Settings = Depends(get_settings),
) -> Optional[AuthenticatedUser]:
    """Verify Bearer JWT if provided, otherwise return None for public endpoints."""
    if not credentials or not credentials.credentials:
        return None
    return verify_supabase_jwt(credentials.credentials, settings)
