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


def test_chat_status_and_multilingual_fallback(client: TestClient) -> None:
    status_resp = client.get("/api/chat/status")
    assert status_resp.status_code == 200
    assert status_resp.json()["gemini_configured"] is False

    for lang in ("en", "hi", "bn", "kn", "te", "ta", "ml"):
        resp = client.post(
            "/api/chat",
            json={
                "message": "How do I treat rice leaf blast?",
                "language": lang,
                "farm_context": {"district": "Davanagere", "crop": "Rice (Paddy)"},
                "recent_scan": {"crop_name": "Rice (Paddy)", "disease_name": "Rice Leaf Blast"},
            },
        )
        assert resp.status_code == 200
        data = resp.json()
        assert data["language"] == lang
        assert len(data["reply"]) > 15


def test_chat_sse_stream_endpoint(client: TestClient) -> None:
    with client.stream(
        "POST",
        "/api/chat/stream",
        json={"message": "hello", "language": "en"},
    ) as resp:
        assert resp.status_code == 200
        body = "".join(resp.iter_text())
        assert "AgroNavis" in body
        assert '"done": true' in body


async def test_gemini_fallback_from_retired_model_and_thought_filtering(monkeypatch) -> None:
    import json as _json
    import httpx
    from app.config import Settings
    from app.services import gemini_service

    requested_urls: list[str] = []

    def handler(request: httpx.Request) -> httpx.Response:
        requested_urls.append(str(request.url))
        if "gemini-2.5-flash:" in str(request.url):
            return httpx.Response(
                404,
                json={"error": {"code": 404, "message": "retired model"}},
                request=request,
            )
        if ":streamGenerateContent" in str(request.url):
            sse = (
                'data: {"candidates":[{"content":{"parts":[{"text":"internal","thought":true}]}}]}\n\n'
                'data: {"candidates":[{"content":{"parts":[{"text":"Use Neem oil spray."}]}}]}\n\n'
            ).encode("utf-8")
            return httpx.Response(200, content=sse, request=request)
        return httpx.Response(
            200,
            json={
                "candidates": [
                    {
                        "content": {
                            "parts": [
                                {"text": "internal thinking", "thought": True},
                                {"text": "Apply Neem oil in early morning."},
                            ]
                        }
                    }
                ]
            },
            request=request,
        )

    transport = httpx.MockTransport(handler)
    orig_async_client = gemini_service.httpx.AsyncClient

    def mock_client(*args, **kwargs):
        kwargs["transport"] = transport
        return orig_async_client(*args, **kwargs)

    monkeypatch.setattr(gemini_service.httpx, "AsyncClient", mock_client)
    cfg = Settings(gemini_api_key="test-key-value", gemini_model="gemini-2.5-flash")

    reply = await gemini_service.generate_agronomy_chat_reply("help", language="en", settings=cfg)
    assert reply["mode"] == "gemini_live"
    assert reply["model"] == "gemini-3.5-flash-lite"
    assert reply["reply"] == "Apply Neem oil in early morning."

    streamed_chunks = [
        line
        async for line in gemini_service.stream_agronomy_chat_reply("help", language="en", settings=cfg)
    ]
    joined = "".join(streamed_chunks)
    assert "Use Neem oil spray." in joined
    assert "internal" not in joined
    assert _json.dumps({"done": True, "mode": "gemini_live", "model": "gemini-3.5-flash-lite"}) in joined
    assert any("gemini-2.5-flash:" in u for u in requested_urls)


async def test_weather_open_meteo_live_provider(monkeypatch) -> None:
    import httpx
    from app.services import weather_service

    monkeypatch.delenv("PYTEST_CURRENT_TEST", raising=False)

    def handler(request: httpx.Request) -> httpx.Response:
        if "api.open-meteo.com" in str(request.url):
            return httpx.Response(
                200,
                json={
                    "current": {
                        "temperature_2m": 31.2,
                        "relative_humidity_2m": 72,
                        "precipitation": 0.0,
                        "weather_code": 2,
                        "wind_speed_10m": 10.8,
                    },
                    "daily": {
                        "temperature_2m_max": [32.0, 31.0, 29.5],
                        "relative_humidity_2m_mean": [70, 68, 82],
                        "weather_code": [1, 0, 61],
                    },
                },
                request=request,
            )
        return httpx.Response(404, request=request)

    transport = httpx.MockTransport(handler)
    orig_client = weather_service.httpx.AsyncClient
    monkeypatch.setattr(
        weather_service.httpx,
        "AsyncClient",
        lambda *a, **kw: orig_client(*a, **{**kw, "transport": transport}),
    )

    res = await weather_service.fetch_local_weather(district="Davanagere", state="Karnataka")
    assert res["source"] == "open_meteo"
    assert res["temperature_c"] == 31.2
    assert res["condition"] == "Partly Cloudy"
    assert res["forecast"][0]["label_key"] == "today_6h"
    assert "updated_at" in res
