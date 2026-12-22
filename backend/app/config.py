"""Application settings loaded from environment variables."""

from __future__ import annotations

from functools import lru_cache
from pathlib import Path
from typing import List

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Configuration for AgroNavis FastAPI service."""

    app_name: str = "AgroNavis Precision Agriculture API"
    app_version: str = "1.0.0"
    app_env: str = "development"
    port: int = 8000
    cors_origins: str = "http://localhost:3000,http://127.0.0.1:3000"

    supabase_url: str = ""
    supabase_anon_key: str = ""
    supabase_service_role_key: str = ""
    supabase_jwt_secret: str = ""

    openweathermap_api_key: str = ""
    gemini_api_key: str = ""
    gemini_model: str = "gemini-3.5-flash-lite"

    clip_model_id: str = "openai/clip-vit-base-patch32"
    clip_non_plant_threshold: float = 0.85
    enable_clip_gate: bool = True
    prefer_onnx: bool = False
    resnet_weights_path: str = "ml/checkpoints/resnet18_plant_86.pth"
    onnx_model_path: str = "ml/models/resnet18_plant_86.onnx"
    enable_ml_preload: bool = False

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    @property
    def cors_origin_list(self) -> List[str]:
        origins = [o.strip() for o in self.cors_origins.split(",") if o.strip()]
        return origins or ["http://localhost:3000"]

    @property
    def backend_root(self) -> Path:
        return Path(__file__).resolve().parents[1]


@lru_cache
def get_settings() -> Settings:
    return Settings()
