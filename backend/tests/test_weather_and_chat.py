"""Tests for OpenWeatherMap weather service and Gemini agronomy chatbot proxy."""

from __future__ import annotations

from fastapi.testclient import TestClient


def test_weather_fallback_when_no_api_key(client: TestClient) -> None:
    resp = client.get("/api/weather", params={"state": "Karnataka", "district": "Davanagere"})
    assert resp.status_code == 200
    data = resp.json()
    assert data["location"] == "Davanagere"
    assert data["source"] == "offline_fallback"
    assert len(data["farming_tips"]) >= 1


def test_chat_multilingual_fallback(client: TestClient) -> None:
    for lang in ("en", "hi", "bn"):
        resp = client.post(
            "/api/chat",
            json={
                "message": "How do I treat leaf blast?",
                "language": lang,
                "farm_context": {"district": "Davanagere", "crop": "Rice (Paddy)"},
                "recent_scan": {"crop_name": "Rice (Paddy)", "disease_name": "Rice Leaf Blast"},
            },
        )
        assert resp.status_code == 200
        data = resp.json()
        assert data["language"] == lang
        assert len(data["reply"]) > 20
