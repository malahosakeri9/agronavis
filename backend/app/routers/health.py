"""Health check router."""

from __future__ import annotations

from fastapi import APIRouter

from app.config import get_settings
from ml.class_labels import load_disease_catalog

router = APIRouter(tags=["health"])


@router.get("/")
async def root() -> dict:
    settings = get_settings()
    return {
        "service": settings.app_name,
        "status": "ok",
        "docs": "/docs",
        "health": "/health",
        "frontend_url": settings.cors_origin_list[0],
    }


@router.get("/health")
async def health_check() -> dict:
    settings = get_settings()
    catalog = load_disease_catalog()
    return {
        "status": "ok",
        "service": settings.app_name,
        "version": settings.app_version,
        "environment": settings.app_env,
        "disease_classes": len(catalog),
        "crops_supported": len({c["crop_name"] for c in catalog}),
        "supabase_configured": bool(
            settings.supabase_url and not settings.supabase_url.startswith("https://your-project")
        ),
    }
