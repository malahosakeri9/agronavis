"""Google Gemini API agronomy chatbot proxy with SSE streaming, multimodal vision, and smart offline lookup."""

from __future__ import annotations

import asyncio
import json
from typing import Any, AsyncIterator, Optional

import httpx

from app.config import Settings, get_settings
from app.models.schemas import ChatMessage
from app.services.soil_fertilizer import find_district_soil, get_crop_baseline
from ml.class_labels import load_disease_catalog

LANGUAGE_NAMES = {
    "en": "English",
    "hi": "Hindi (written naturally in Devanagari script)",
    "bn": "Bengali (written naturally in Bengali script)",
}

FALLBACK_MODELS = ("gemini-2.5-flash", "gemini-2.0-flash", "gemini-1.5-flash")


def is_gemini_configured(settings: Optional[Settings] = None) -> bool:
    cfg = settings or get_settings()
    key = (cfg.gemini_api_key or "").strip()
    return bool(key and not key.startswith("your-"))


def _build_system_instruction(
    language: str,
    farm_context: Optional[dict[str, Any]],
    recent_scan: Optional[dict[str, Any]],
) -> str:
    lang_label = LANGUAGE_NAMES.get(language, "English")
    ctx_parts = [
        "You are AgroNavis Gemini Krishi Sahayak, a knowledgeable, empathetic, conversational AI agronomy assistant aligned with UN SDGs 2, 9, and 12.",
        f"Always respond strictly in {lang_label} using clear markdown structure (short headings, bullet points, bold key dosages/actions).",
        "Answer both quick greetings naturally and detailed agronomy/crop-health/soil/weather questions thoroughly like Gemini.",
        "For crop diseases or pests, prioritize cultural and organic/IPM interventions first, then responsible label-compliant chemical options, and remind farmers to confirm high-dose sprays with their local Krishi Vigyan Kendra (KVK) or agriculture officer.",
    ]
    if farm_context:
        ctx_parts.append(f"Farmer's active farm/weather/soil context: {json.dumps(farm_context, ensure_ascii=False)}")
    if recent_scan:
        ctx_parts.append(f"Farmer's latest CropScan diagnosis: {json.dumps(recent_scan, ensure_ascii=False)}")
    return "\n".join(ctx_parts)


def _build_gemini_payload(
    message: str,
    language: str,
    farm_context: Optional[dict[str, Any]],
    recent_scan: Optional[dict[str, Any]],
    history: Optional[list[ChatMessage]],
    image_base64: Optional[str] = None,
    image_mime_type: Optional[str] = "image/jpeg",
) -> dict[str, Any]:
    system_text = _build_system_instruction(language, farm_context, recent_scan)
    contents = []
    for item in (history or [])[-10:]:
        role = "model" if item.role == "assistant" else "user"
        contents.append({"role": role, "parts": [{"text": item.content}]})

    user_parts: list[dict[str, Any]] = [{"text": message}]
    if image_base64:
        clean_b64 = image_base64.split(",", 1)[-1].strip()
        user_parts.append(
            {
                "inline_data": {
                    "mime_type": image_mime_type or "image/jpeg",
                    "data": clean_b64,
                }
            }
        )
    contents.append({"role": "user", "parts": user_parts})

    return {
        "system_instruction": {"parts": [{"text": system_text}]},
        "contents": contents,
        "generationConfig": {"temperature": 0.5, "maxOutputTokens": 1200},
    }


def _smart_local_agronomy_reply(
    message: str,
    language: str,
    farm_context: Optional[dict[str, Any]],
    recent_scan: Optional[dict[str, Any]],
) -> str:
    """Context-aware local lookup over 86 diseases, 162 districts, and 15 crops when Gemini key is unset."""
    q = message.strip().lower()
    district = (farm_context or {}).get("district")
    state = (farm_context or {}).get("state")
    soil = find_district_soil(state, district)

    if q in {"hi", "hello", "hey", "namaste", "namaskar", "good morning", "good evening"}:
        if language == "hi":
            return (
                "नमस्ते! मैं **AgroNavis कृषि सहायक** हूँ। आप मुझसे किसी भी फसल के रोग, "
                "यूरिया/एसएसपी/एमओपी की मात्रा, या मौसम के अनुसार छिड़काव के बारे में पूछ सकते हैं।\n\n"
                "> **नोट:** अभी लोकल ऑफ़लाइन नॉलेज मोड सक्रिय है। पूर्ण कन्वर्सेशनल **Google Gemini AI** चालू करने के लिए `backend/.env` में `GEMINI_API_KEY` जोड़ें।"
            )
        if language == "bn":
            return (
                "নমস্কার! আমি **AgroNavis কৃষি সহায়ক**। আপনি ফসলের রোগ, ইউরিয়া/এসএসপি/এমওপি সার, "
                "বা আবহাওয়া অনুযায়ী স্প্রে পরামর্শ সম্পর্কে যেকোনো প্রশ্ন করতে পারেন।\n\n"
                "> **নোট:** এখন লোকাল অফলাইন নলেজ মোড চালু আছে। পূর্ণাঙ্গ **Google Gemini AI** ব্যবহার করতে `backend/.env`-এ `GEMINI_API_KEY` যোগ করুন।"
            )
        return (
            "Hello! I am **AgroNavis Krishi Sahayak**. Ask me about crop leaf symptoms, "
            "organic or chemical disease treatments, Urea/SSP/MOP fertilizer splits, or weather spray timing.\n\n"
            "> **Note:** Currently running in local knowledge mode. Add `GEMINI_API_KEY` in `backend/.env` to enable live **Google Gemini** responses."
        )

    matched_disease = None
    best_score = 0
    for item in load_disease_catalog():
        hay = f"{item['crop_name']} {item['disease_name']} {item['symptoms']}".lower()
        words = [w for w in q.replace("?", "").split() if len(w) > 3]
        score = sum(1 for w in words if w in hay)
        if item["disease_name"].lower() in q:
            score += 4
        if item["crop_name"].lower() in q:
            score += 2
        if score > best_score and not item["is_healthy"]:
            best_score = score
            matched_disease = item

    if matched_disease and best_score >= 2:
        if language == "hi":
            return (
                f"### {matched_disease['crop_name']} — {matched_disease['disease_name']}\n"
                f"- **लक्षण:** {matched_disease['symptoms']}\n"
                f"- **उपचार:** {matched_disease['treatment']}\n"
                f"- **जैविक उपाय:** {matched_disease['organic_remedy']}\n"
                f"- **रासायनिक विकल्प:** {matched_disease['chemical_remedy']}\n"
                f"- **रोकथाम:** {matched_disease['prevention']}\n\n"
                "> पूर्ण संवादात्मक Gemini उत्तरों के लिए `backend/.env` में `GEMINI_API_KEY` सेट करें।"
            )
        if language == "bn":
            return (
                f"### {matched_disease['crop_name']} — {matched_disease['disease_name']}\n"
                f"- **লক্ষণ:** {matched_disease['symptoms']}\n"
                f"- **চিকিৎসা:** {matched_disease['treatment']}\n"
                f"- **জৈব প্রতিকার:** {matched_disease['organic_remedy']}\n"
                f"- **রাসায়নিক নির্দেশিকা:** {matched_disease['chemical_remedy']}\n"
                f"- **প্রতিরোধ:** {matched_disease['prevention']}\n\n"
                "> লাইভ Google Gemini উত্তরের জন্য `backend/.env`-এ `GEMINI_API_KEY` সেট করুন।"
            )
        return (
            f"### {matched_disease['crop_name']} — {matched_disease['disease_name']}\n"
            f"- **Symptoms:** {matched_disease['symptoms']}\n"
            f"- **Recommended Treatment:** {matched_disease['treatment']}\n"
            f"- **Organic / Bio-Control:** {matched_disease['organic_remedy']}\n"
            f"- **Chemical Guidance:** {matched_disease['chemical_remedy']}\n"
            f"- **Prevention:** {matched_disease['prevention']}\n\n"
            "*Verify high-dose sprays with your local KVK officer. (Add `GEMINI_API_KEY` in `backend/.env` for live Google Gemini conversations.)*"
        )

    if any(k in q for k in ("urea", "ssp", "mop", "fertilizer", "soil", "npk", "ph", "यूरिया", "उर्वरक", "সার")):
        crop_hint = get_crop_baseline(q)
        soil_line = (
            f"{soil['district']}, {soil['state']} (N: {soil['nitrogen_kg_ha']}, P: {soil['phosphorus_kg_ha']}, K: {soil['potassium_kg_ha']} kg/ha, pH {soil['ph']})"
            if soil
            else "your selected district"
        )
        return (
            f"### Soil & Fertilizer Guidance ({soil_line})\n"
            f"- **Split Nitrogen (Urea 46% N):** Apply 50% basal, 25% active vegetative stage, and 25% before flowering.\n"
            f"- **Phosphorus (SSP 16% P₂O₅):** Incorporate 100% into root zone at sowing.\n"
            f"- **Potash (MOP 60% K₂O):** Apply 75% basal + 25% at flowering/grain fill.\n"
            f"- Open **Soil & Yield** (`/advisory`) to compute exact kg and 50 kg bags for **{crop_hint['crop_name']}**.\n\n"
            "*(Add `GEMINI_API_KEY` in `backend/.env` for full live Google Gemini responses.)*"
        )

    scan_note = ""
    if recent_scan and recent_scan.get("disease_name"):
        scan_note = f" ({recent_scan.get('crop_name', 'crop')}: {recent_scan.get('disease_name')})"

    if language == "hi":
        return (
            f"एग्रोनाविस सलाह{scan_note}: कृपया पत्तियों की जांच सुबह करें, जल निकासी साफ रखें, "
            "संतुलित उर्वरक (यूरिया/एसएसपी/एमओपी) मिट्टी परीक्षण के अनुसार दें और लक्षण बढ़ने पर "
            "नजदीकी कृषि विज्ञान केंद्र (KVK) से पुष्टि करें।\n\n"
            "*(लाइव Google Gemini उत्तर के लिए `backend/.env` में `GEMINI_API_KEY` सेट करें।)*"
        )
    if language == "bn":
        return (
            f"এগ্রোনাভিস পরামর্শ{scan_note}: সকালে ফসলের পাতা পর্যবেক্ষণ করুন, জমিতে জল নিকাশির ব্যবস্থা রাখুন, "
            "মাটির পরীক্ষা অনুযায়ী সুষম সার (ইউরিয়া/এসএসপি/এমওপি) ব্যবহার করুন এবং রোগ বাড়লে "
            "নিকটস্থ কৃষি দপ্তরের পরামর্শ নিন।\n\n"
            "*(লাইভ Google Gemini উত্তরের জন্য `backend/.env`-এ `GEMINI_API_KEY` সেট করুন।)*"
        )
    return (
        f"AgroNavis Advisory{scan_note}: Inspect lower and upper leaves in morning daylight, ensure clean field drainage, "
        "apply balanced Urea/SSP/MOP based on district soil values, and consult your nearest Krishi Vigyan Kendra (KVK) "
        "before high-dose chemical sprays.\n\n"
        "*(Add `GEMINI_API_KEY` in `backend/.env` to enable live Google Gemini responses.)*"
    )


def _model_candidates(preferred: str) -> list[str]:
    models = [preferred] if preferred else []
    for m in FALLBACK_MODELS:
        if m not in models:
            models.append(m)
    return models


async def generate_agronomy_chat_reply(
    message: str,
    language: str = "en",
    farm_context: Optional[dict[str, Any]] = None,
    recent_scan: Optional[dict[str, Any]] = None,
    history: Optional[list[ChatMessage]] = None,
    image_base64: Optional[str] = None,
    image_mime_type: Optional[str] = "image/jpeg",
    settings: Optional[Settings] = None,
) -> dict[str, Any]:
    """Proxy conversation safely to Google Gemini API."""
    cfg = settings or get_settings()

    if not is_gemini_configured(cfg):
        return {
            "reply": _smart_local_agronomy_reply(message, language, farm_context, recent_scan),
            "language": language,
            "mode": "offline_fallback",
            "model": "local-knowledge-base",
        }

    payload = _build_gemini_payload(
        message,
        language,
        farm_context,
        recent_scan,
        history,
        image_base64=image_base64,
        image_mime_type=image_mime_type,
    )

    last_error: Optional[Exception] = None
    async with httpx.AsyncClient(timeout=30.0) as client:
        for model_name in _model_candidates(cfg.gemini_model):
            url = f"https://generativelanguage.googleapis.com/v1beta/models/{model_name}:generateContent"
            resp = await client.post(url, params={"key": cfg.gemini_api_key.strip()}, json=payload)
            if resp.status_code == 404:
                last_error = httpx.HTTPStatusError("Model not found", request=resp.request, response=resp)
                continue
            resp.raise_for_status()
            data = resp.json()
            candidates = data.get("candidates", [])
            text = ""
            if candidates:
                parts = candidates[0].get("content", {}).get("parts", [])
                text = "".join(p.get("text", "") for p in parts).strip()
            if not text:
                text = _smart_local_agronomy_reply(message, language, farm_context, recent_scan)
            return {
                "reply": text,
                "language": language,
                "mode": "gemini_live",
                "model": model_name,
            }

    if last_error:
        raise last_error
    raise RuntimeError("No Gemini model responded.")


async def stream_agronomy_chat_reply(
    message: str,
    language: str = "en",
    farm_context: Optional[dict[str, Any]] = None,
    recent_scan: Optional[dict[str, Any]] = None,
    history: Optional[list[ChatMessage]] = None,
    image_base64: Optional[str] = None,
    image_mime_type: Optional[str] = "image/jpeg",
    settings: Optional[Settings] = None,
) -> AsyncIterator[str]:
    """Yield SSE lines (`data: {...}\\n\\n`) streaming Gemini tokens live (or word-streamed local fallback)."""
    cfg = settings or get_settings()

    if not is_gemini_configured(cfg):
        reply = _smart_local_agronomy_reply(message, language, farm_context, recent_scan)
        words = reply.split(" ")
        for idx in range(0, len(words), 4):
            chunk = " ".join(words[idx : idx + 4]) + (" " if idx + 4 < len(words) else "")
            yield f"data: {json.dumps({'token': chunk, 'done': False}, ensure_ascii=False)}\n\n"
            await asyncio.sleep(0.025)
        yield f"data: {json.dumps({'done': True, 'mode': 'offline_fallback', 'model': 'local-knowledge-base'})}\n\n"
        return

    payload = _build_gemini_payload(
        message,
        language,
        farm_context,
        recent_scan,
        history,
        image_base64=image_base64,
        image_mime_type=image_mime_type,
    )

    async with httpx.AsyncClient(timeout=45.0) as client:
        for model_name in _model_candidates(cfg.gemini_model):
            url = (
                f"https://generativelanguage.googleapis.com/v1beta/models/"
                f"{model_name}:streamGenerateContent"
            )
            async with client.stream(
                "POST",
                url,
                params={"alt": "sse", "key": cfg.gemini_api_key.strip()},
                json=payload,
            ) as resp:
                if resp.status_code == 404:
                    continue
                if resp.status_code >= 400:
                    err_body = (await resp.aread()).decode("utf-8", errors="ignore")
                    yield f"data: {json.dumps({'error': f'Gemini API error ({resp.status_code}): {err_body[:300]}', 'done': True})}\n\n"
                    return
                async for line in resp.aiter_lines():
                    if not line or not line.startswith("data:"):
                        continue
                    raw = line[5:].strip()
                    if not raw or raw == "[DONE]":
                        continue
                    try:
                        chunk_json = json.loads(raw)
                        candidates = chunk_json.get("candidates", [])
                        if candidates:
                            parts = candidates[0].get("content", {}).get("parts", [])
                            token = "".join(p.get("text", "") for p in parts)
                            if token:
                                yield f"data: {json.dumps({'token': token, 'done': False}, ensure_ascii=False)}\n\n"
                    except Exception:
                        continue
                yield f"data: {json.dumps({'done': True, 'mode': 'gemini_live', 'model': model_name})}\n\n"
                return

    yield f"data: {json.dumps({'error': 'No supported Gemini model available.', 'done': True})}\n\n"
