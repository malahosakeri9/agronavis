"""Google Gemini API agronomy chatbot proxy (supports EN, HI, BN + farm/scan context)."""

from __future__ import annotations

import json
from typing import Any, Optional

import httpx

from app.config import Settings, get_settings
from app.models.schemas import ChatMessage

LANGUAGE_NAMES = {
    "en": "English",
    "hi": "Hindi (written naturally in Devanagari script)",
    "bn": "Bengali (written naturally in Bengali script)",
}


def _build_system_instruction(
    language: str,
    farm_context: Optional[dict[str, Any]],
    recent_scan: Optional[dict[str, Any]],
) -> str:
    lang_label = LANGUAGE_NAMES.get(language, "English")
    ctx_parts = [
        "You are AgroNavis Krishi Sahayak, an expert Indian agronomy assistant aligned with UN SDGs 2, 9, and 12.",
        f"Always respond strictly in {lang_label} using clear, practical, farmer-friendly language.",
        "Give step-by-step advice covering cultural/organic options first and responsible, label-compliant chemical guidance where necessary.",
        "Always remind the farmer to verify high-risk chemical dosages with a local Krishi Vigyan Kendra (KVK) or agriculture officer.",
    ]
    if farm_context:
        ctx_parts.append(f"Farmer's active farm/soil context: {json.dumps(farm_context, ensure_ascii=False)}")
    if recent_scan:
        ctx_parts.append(f"Farmer's latest CropScan diagnosis: {json.dumps(recent_scan, ensure_ascii=False)}")
    return "\n".join(ctx_parts)


def _offline_fallback_reply(
    message: str,
    language: str,
    farm_context: Optional[dict[str, Any]],
    recent_scan: Optional[dict[str, Any]],
) -> str:
    scan_note = ""
    if recent_scan and recent_scan.get("disease_name"):
        crop = recent_scan.get("crop_name", "crop")
        dis = recent_scan.get("disease_name", "issue")
        scan_note = f" ({crop}: {dis})"

    if language == "hi":
        return (
            f"एग्रोनाविस सलाह{scan_note}: कृपया पत्तियों की जांच सुबह करें, जल निकासी साफ रखें, "
            "संतुलित उर्वरक (यूरिया/एसएसपी/एमओपी) मिट्टी परीक्षण के अनुसार दें और लक्षण बढ़ने पर "
            "नजदीकी कृषि विज्ञान केंद्र (KVK) से पुष्टि करें। (लाइव Gemini उत्तर के लिए GEMINI_API_KEY सेट करें।)"
        )
    if language == "bn":
        return (
            f"এগ্রোনাভিস পরামর্শ{scan_note}: সকালে ফসলের পাতা পর্যবেক্ষণ করুন, জমিতে জল নিকাশির ব্যবস্থা রাখুন, "
            "মাটির পরীক্ষা অনুযায়ী সুষম সার (ইউরিয়া/এসএসপি/এমওপি) ব্যবহার করুন এবং রোগ বাড়লে "
            "নিকটস্থ কৃষি দপ্তরের পরামর্শ নিন। (লাইভ Gemini উত্তরের জন্য GEMINI_API_KEY সেট করুন।)"
        )
    return (
        f"AgroNavis Advisory{scan_note}: Inspect lower and upper leaves in morning daylight, ensure clean field drainage, "
        "apply balanced Urea/SSP/MOP based on district soil values, and consult your nearest Krishi Vigyan Kendra (KVK) "
        "before high-dose chemical sprays. (Set GEMINI_API_KEY on the backend for live Gemini AI responses.)"
    )


async def generate_agronomy_chat_reply(
    message: str,
    language: str = "en",
    farm_context: Optional[dict[str, Any]] = None,
    recent_scan: Optional[dict[str, Any]] = None,
    history: Optional[list[ChatMessage]] = None,
    settings: Optional[Settings] = None,
) -> dict[str, Any]:
    """Proxy conversation safely to Google Gemini API."""
    cfg = settings or get_settings()

    if not cfg.gemini_api_key or cfg.gemini_api_key.startswith("your-"):
        return {
            "reply": _offline_fallback_reply(message, language, farm_context, recent_scan),
            "language": language,
            "mode": "offline_fallback",
            "model": "rule-based-fallback",
        }

    system_text = _build_system_instruction(language, farm_context, recent_scan)
    contents = []
    for item in (history or [])[-8:]:
        role = "model" if item.role == "assistant" else "user"
        contents.append({"role": role, "parts": [{"text": item.content}]})
    contents.append({"role": "user", "parts": [{"text": message}]})

    url = f"https://generativelanguage.googleapis.com/v1beta/models/{cfg.gemini_model}:generateContent"
    payload = {
        "system_instruction": {"parts": [{"text": system_text}]},
        "contents": contents,
        "generationConfig": {"temperature": 0.4, "maxOutputTokens": 700},
    }

    async with httpx.AsyncClient(timeout=20.0) as client:
        resp = await client.post(url, params={"key": cfg.gemini_api_key}, json=payload)
        resp.raise_for_status()
        data = resp.json()

    candidates = data.get("candidates", [])
    text = ""
    if candidates:
        parts = candidates[0].get("content", {}).get("parts", [])
        text = "".join(p.get("text", "") for p in parts).strip()

    if not text:
        text = _offline_fallback_reply(message, language, farm_context, recent_scan)

    return {
        "reply": text,
        "language": language,
        "mode": "gemini_live",
        "model": cfg.gemini_model,
    }
