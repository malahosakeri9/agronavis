"""Shared fixtures for AgroNavis backend pytest suite."""

from __future__ import annotations

import io
import time
from typing import Generator

import jwt
import pytest
from fastapi.testclient import TestClient
from PIL import Image

from app.config import get_settings
from app.main import create_app
from app.services.supabase_repo import _MEMORY_STORE

TEST_JWT_SECRET = "test-super-secret-signing-key-at-least-32-bytes"
TEST_USER_ID = "11111111-1111-1111-1111-111111111111"


@pytest.fixture(autouse=True)
def configure_test_env(monkeypatch: pytest.MonkeyPatch) -> Generator[None, None, None]:
    monkeypatch.setenv("SUPABASE_JWT_SECRET", TEST_JWT_SECRET)
    monkeypatch.setenv("SUPABASE_URL", "")
    monkeypatch.setenv("SUPABASE_ANON_KEY", "")
    monkeypatch.setenv("OPENWEATHERMAP_API_KEY", "")
    monkeypatch.setenv("GEMINI_API_KEY", "")
    get_settings.cache_clear()
    # Keep demo community posts intact and reset user tables between tests
    for table in ("farms", "fields", "crops", "equipment", "soil_records", "yields", "farm_tasks", "crop_scans"):
        _MEMORY_STORE[table] = []
    yield
    get_settings.cache_clear()


@pytest.fixture
def client() -> TestClient:
    return TestClient(create_app())


@pytest.fixture
def auth_headers() -> dict[str, str]:
    now = int(time.time())
    token = jwt.encode(
        {
            "sub": TEST_USER_ID,
            "email": "farmer@agronavis.test",
            "role": "authenticated",
            "iat": now,
            "exp": now + 3600,
        },
        TEST_JWT_SECRET,
        algorithm="HS256",
    )
    return {"Authorization": f"Bearer {token}"}


def make_test_image_bytes(color: tuple[int, int, int] = (46, 125, 50), size: tuple[int, int] = (256, 256)) -> bytes:
    """Create an RGB image with subtle texture so it isn't a zero-variance blank image."""
    img = Image.new("RGB", size, color)
    px = img.load()
    for x in range(0, size[0], 4):
        for y in range(0, size[1], 4):
            px[x, y] = (
                min(255, color[0] + 20),
                min(255, color[1] + 25),
                max(0, color[2] - 10),
            )
    buf = io.BytesIO()
    img.save(buf, format="JPEG")
    return buf.getvalue()
