"""Weather and Gemini Agronomy Chatbot endpoints."""

from __future__ import annotations

from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.responses import StreamingResponse

from app.auth.jwt_middleware import AuthenticatedUser, get_optional_user
from app.config import get_settings
from app.models.schemas import ChatRequest
from app.services.gemini_service import (
    generate_agronomy_chat_reply,
    is_gemini_configured,
    stream_agronomy_chat_reply,
)
from app.services.weather_service import fetch_local_weather

router = APIRouter(prefix="/api", tags=["weather-and-chat"])


@router.get("/weather")
async def get_weather(
    lat: Optional[float] = Query(default=None, ge=-90, le=90),
    lon: Optional[float] = Query(default=None, ge=-180, le=180),
    district: Optional[str] = Query(default="Davanagere"),
    state: Optional[str] = Query(default="Karnataka"),
) -> dict:
    try:
        return await fetch_local_weather(lat=lat, lon=lon, district=district, state=state)
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"Weather fetch failed: {exc}") from exc


@router.get("/chat/status")
async def get_chat_status() -> dict:
    cfg = get_settings()
    return {
        "gemini_configured": is_gemini_configured(cfg),
        "model": cfg.gemini_model if is_gemini_configured(cfg) else "local-knowledge-base",
    }


@router.post("/chat")
async def agronomy_chat(
    payload: ChatRequest,
    user: Optional[AuthenticatedUser] = Depends(get_optional_user),
) -> dict:
    try:
        result = await generate_agronomy_chat_reply(
            message=payload.message,
            language=payload.language,
            farm_context=payload.farm_context,
            recent_scan=payload.recent_scan,
            history=payload.history,
            image_base64=payload.image_base64,
            image_mime_type=payload.image_mime_type,
        )
        result["authenticated"] = user is not None
        return result
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"Gemini proxy failed: {exc}") from exc


@router.post("/chat/stream")
async def agronomy_chat_stream(
    payload: ChatRequest,
    _user: Optional[AuthenticatedUser] = Depends(get_optional_user),
) -> StreamingResponse:
    return StreamingResponse(
        stream_agronomy_chat_reply(
            message=payload.message,
            language=payload.language,
            farm_context=payload.farm_context,
            recent_scan=payload.recent_scan,
            history=payload.history,
            image_base64=payload.image_base64,
            image_mime_type=payload.image_mime_type,
        ),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "X-Accel-Buffering": "no",
        },
    )
