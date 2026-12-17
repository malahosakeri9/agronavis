"""OpenWeatherMap local weather integration + practical farming tips."""

from __future__ import annotations

from datetime import datetime, timezone
from typing import Any, Optional

import httpx

from app.config import Settings, get_settings
from app.services.soil_fertilizer import find_district_soil


def _build_farming_tips(temp_c: float, humidity: float, wind_mps: float, condition: str) -> list[str]:
    tips = []
    cond_l = condition.lower()
    if "rain" in cond_l or "drizzle" in cond_l or "thunderstorm" in cond_l:
        tips.append("Rain expected: postpone foliar fungicide/pesticide spraying and fertilizer top-dressing to prevent wash-off.")
        tips.append("Check field bund drainage channels to avoid root-zone waterlogging.")
    elif humidity >= 80:
        tips.append("High humidity (>= 80%) elevates fungal/oomycete blight risk. Scout lower leaves with CropScan early.")
    if wind_mps > 5.5:
        tips.append("Windy conditions (> 20 km/h): avoid spraying due to drift; wait for calm morning or evening hours.")
    if temp_c >= 35:
        tips.append("High daytime heat (>= 35 C): irrigate early morning or late evening and apply surface mulch to conserve soil moisture.")
    if not tips:
        tips.append("Favorable spraying and field scouting window in early morning hours.")
    return tips


async def fetch_local_weather(
    lat: Optional[float] = None,
    lon: Optional[float] = None,
    district: Optional[str] = None,
    state: Optional[str] = None,
    settings: Optional[Settings] = None,
) -> dict[str, Any]:
    """Fetch live OpenWeatherMap current conditions + short forecast, or fallback notice."""
    cfg = settings or get_settings()

    # Resolve coordinates from district dataset if lat/lon missing
    district_row = find_district_soil(state, district) if district else None
    if lat is None and district_row:
        lat = float(district_row["latitude"])
        lon = float(district_row["longitude"])

    location_label = district or (district_row["district"] if district_row else "Davanagere")

    if not cfg.openweathermap_api_key or cfg.openweathermap_api_key.startswith("your-"):
        return {
            "source": "offline_fallback",
            "location": location_label,
            "state": state or (district_row["state"] if district_row else "Karnataka"),
            "temperature_c": 27.5,
            "feels_like_c": 29.0,
            "humidity_pct": 68,
            "wind_speed_mps": 3.2,
            "condition": "Partly Cloudy",
            "description": "Moderate warmth and humidity (demo fallback — set OPENWEATHERMAP_API_KEY for live data)",
            "rainfall_mm": 0.0,
            "forecast": [
                {"label": "Today +6h", "temp_c": 28.0, "humidity_pct": 66, "condition": "Clouds"},
                {"label": "Tomorrow", "temp_c": 29.0, "humidity_pct": 64, "condition": "Clear"},
                {"label": "Day +2", "temp_c": 26.5, "humidity_pct": 76, "condition": "Light Rain"},
            ],
            "farming_tips": _build_farming_tips(27.5, 68, 3.2, "Clouds"),
            "updated_at": datetime.now(timezone.utc).isoformat(),
        }

    params: dict[str, Any] = {"appid": cfg.openweathermap_api_key, "units": "metric"}
    if lat is not None and lon is not None:
        params["lat"] = lat
        params["lon"] = lon
    else:
        params["q"] = f"{location_label},IN"

    async with httpx.AsyncClient(timeout=10.0) as client:
        current_resp = await client.get("https://api.openweathermap.org/data/2.5/weather", params=params)
        current_resp.raise_for_status()
        current = current_resp.json()

        forecast_resp = await client.get(
            "https://api.openweathermap.org/data/2.5/forecast",
            params={**params, "cnt": 6},
        )
        forecast_items = []
        if forecast_resp.status_code == 200:
            for entry in forecast_resp.json().get("list", [])[:4]:
                forecast_items.append(
                    {
                        "label": entry.get("dt_txt", ""),
                        "temp_c": round(float(entry["main"]["temp"]), 1),
                        "humidity_pct": int(entry["main"]["humidity"]),
                        "condition": entry["weather"][0]["main"] if entry.get("weather") else "Clear",
                    }
                )

    temp_c = float(current["main"]["temp"])
    humidity = float(current["main"]["humidity"])
    wind_mps = float(current.get("wind", {}).get("speed", 0.0))
    weather_info = current.get("weather", [{}])[0]
    condition = weather_info.get("main", "Clear")
    rain_1h = float(current.get("rain", {}).get("1h", 0.0))

    return {
        "source": "openweathermap",
        "location": current.get("name") or location_label,
        "state": state or (district_row["state"] if district_row else ""),
        "temperature_c": round(temp_c, 1),
        "feels_like_c": round(float(current["main"].get("feels_like", temp_c)), 1),
        "humidity_pct": int(humidity),
        "wind_speed_mps": round(wind_mps, 1),
        "condition": condition,
        "description": weather_info.get("description", condition),
        "rainfall_mm": rain_1h,
        "forecast": forecast_items,
        "farming_tips": _build_farming_tips(temp_c, humidity, wind_mps, condition),
        "updated_at": datetime.now(timezone.utc).isoformat(),
    }
