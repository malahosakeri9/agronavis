"""FastAPI entrypoint for AgroNavis Precision Agriculture Platform."""

from __future__ import annotations

from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config import get_settings
from app.routers import advisory, community, diagnose, diseases, farms, health, weather_chat
from app.services.ml_pipeline import get_pipeline


@asynccontextmanager
async def lifespan(_: FastAPI):
    settings = get_settings()
    if settings.enable_ml_preload:
        pipeline = get_pipeline()
        pipeline._ensure_classifier()
        pipeline._ensure_clip()
    yield


def create_app() -> FastAPI:
    settings = get_settings()
    app = FastAPI(
        title=settings.app_name,
        version=settings.app_version,
        description=(
            "Multilingual, offline-capable AI Crop Disease Detection & Farm Advisory API "
            "(AgroNavis — aligned with UN SDG 2, SDG 9, and SDG 12)."
        ),
        lifespan=lifespan,
    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origin_list,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    app.include_router(health.router)
    app.include_router(diseases.router)
    app.include_router(advisory.router)
    app.include_router(farms.router)
    app.include_router(diagnose.router)
    app.include_router(weather_chat.router)
    app.include_router(community.router)

    return app


app = create_app()
