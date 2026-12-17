"""Tests for /health and Supabase JWT authentication middleware."""

from __future__ import annotations

import time

import jwt
from fastapi.testclient import TestClient

from tests.conftest import TEST_JWT_SECRET


def test_health_endpoint(client: TestClient) -> None:
    resp = client.get("/health")
    assert resp.status_code == 200
    data = resp.json()
    assert data["status"] == "ok"
    assert data["disease_classes"] == 86
    assert data["crops_supported"] == 19


def test_protected_routes_require_jwt(client: TestClient) -> None:
    for method, path in [
        ("GET", "/api/farms"),
        ("GET", "/api/fields"),
        ("GET", "/api/crops"),
        ("GET", "/api/tasks"),
        ("GET", "/api/scans"),
        ("POST", "/api/community"),
    ]:
        resp = client.request(method, path, json={})
        assert resp.status_code == 401


def test_expired_jwt_is_rejected(client: TestClient) -> None:
    expired_token = jwt.encode(
        {
            "sub": "user-123",
            "role": "authenticated",
            "exp": int(time.time()) - 100,
        },
        TEST_JWT_SECRET,
        algorithm="HS256",
    )
    resp = client.get("/api/farms", headers={"Authorization": f"Bearer {expired_token}"})
    assert resp.status_code == 401


def test_valid_jwt_allows_authenticated_access(
    client: TestClient, auth_headers: dict[str, str]
) -> None:
    resp = client.get("/api/farms", headers=auth_headers)
    assert resp.status_code == 200
    assert resp.json()["items"] == []
