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
    "kn": "Kannada (written naturally in Kannada script)",
    "te": "Telugu (written naturally in Telugu script)",
    "ta": "Tamil (written naturally in Tamil script)",
    "ml": "Malayalam (written naturally in Malayalam script)",
}

FALLBACK_MODELS = (
    "gemini-3.5-flash-lite",
    "gemini-3.1-flash-lite",
    "gemini-flash-lite-latest",
    "gemini-flash-latest",
    "gemini-3.5-flash",
    "gemini-2.5-flash",
)
RETRYABLE_STATUSES = {404, 429, 500, 503}
_EXCLUDED_DISCOVERY_TOKENS = ("tts", "image", "transcribe", "computer-use", "robotics", "lyria", "nano-banana", "gemma")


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
        "You are AgroNavis Gemini Krishi Sahayak, a knowledgeable, empathetic, conversational AI agronomy assistant.",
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
        "generationConfig": {"temperature": 0.5, "maxOutputTokens": 2048},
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

    if q in {"hi", "hello", "hey", "namaste", "namaskar", "good morning", "good evening", "vanakkam", "namaskara"}:
        greetings = {
            "hi": "नमस्ते! मैं **AgroNavis कृषि सहायक** हूँ। आप मुझसे फसल के रोग, उर्वरक या मौसम के बारे में पूछ सकते हैं।",
            "bn": "নমস্কার! আমি **AgroNavis কৃষি সহায়ক**। আপনি ফসলের রোগ, সার বা আবহাওয়া সম্পর্কে প্রশ্ন করতে পারেন।",
            "kn": "ನಮಸ್ಕಾರ! ನಾನು **AgroNavis ಕೃಷಿ ಸಹಾಯಕ**. ಬೆಳೆ ರೋಗಗಳು, ಗೊಬ್ಬರ ಪ್ರಮಾಣ ಅಥವಾ ಹವಾಮಾನದ ಬಗ್ಗೆ ಕೇಳಿ.",
            "te": "నమస్కారం! నేను **AgroNavis కృషి సహాయకుడిని**. పంట రోగాలు, ఎరువులు లేదా వాతావరణం గురించి అడగండి.",
            "ta": "வணக்கம்! நான் **AgroNavis வேளாண் உதவியாளர்**. பயிர் நோய்கள், உர அளவு அல்லது வானிலை குறித்துக் கேளுங்கள்.",
            "ml": "നമസ്കാരം! ഞാൻ **AgroNavis കൃഷി സഹായകൻ** ആണ്. വിള രോഗങ്ങൾ, വളം, അല്ലെങ്കിൽ കാലാവസ്ഥ എന്നിവയെക്കുറിച്ച് ചോദിക്കാം.",
        }
        return greetings.get(
            language,
            "Hello! I am **AgroNavis Krishi Sahayak**. Ask me about crop leaf symptoms, organic or chemical disease treatments, Urea/SSP/MOP fertilizer splits, or weather spray timing.",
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
        headers_by_lang = {
            "hi": ("लक्षण", "उपचार", "जैविक उपाय", "रासायनिक विकल्प", "रोकथाम"),
            "bn": ("লক্ষণ", "চিকিৎসা", "জৈব প্রতিকার", "রাসায়নিক নির্দেশিকা", "প্রতিরোধ"),
            "kn": ("ಲಕ್ಷಣಗಳು", "ಚಿಕಿತ್ಸೆ", "ಸಾವಯವ ಪರಿಹಾರ", "ರಾಸಾಯನಿಕ ಮಾರ್ಗದರ್ಶನ", "ತಡೆಗಟ್ಟುವಿಕೆ"),
            "te": ("లక్షణాలు", "చికిత్స", "సేంద్రీయ నివారణ", "రసాయన మార్గదర్శకం", "నివారణ"),
            "ta": ("அறிகுறிகள்", "சிகிச்சை", "இயற்கை தீர்வு", "வேதியியல் வழிகாட்டுதல்", "தடுப்பு"),
            "ml": ("ലക്ഷണങ്ങൾ", "ചികിത്സ", "ജൈവ പരിഹാരം", "രാസ നിർദ്ദേശം", "പ്രതിരോധം"),
        }
        lbl = headers_by_lang.get(
            language,
            ("Symptoms", "Recommended Treatment", "Organic / Bio-Control", "Chemical Guidance", "Prevention"),
        )
        return (
            f"### {matched_disease['crop_name']} — {matched_disease['disease_name']}\n"
            f"- **{lbl[0]}:** {matched_disease['symptoms']}\n"
            f"- **{lbl[1]}:** {matched_disease['treatment']}\n"
            f"- **{lbl[2]}:** {matched_disease['organic_remedy']}\n"
            f"- **{lbl[3]}:** {matched_disease['chemical_remedy']}\n"
            f"- **{lbl[4]}:** {matched_disease['prevention']}"
        )

    if any(k in q for k in ("urea", "ssp", "mop", "fertilizer", "soil", "npk", "ph", "यूरिया", "उर्वरक", "সার", "ಗೊಬ್ಬರ", "ఎరువు", "உரம்", "വളം")):
        crop_hint = get_crop_baseline(q)
        soil_line = (
            f"{soil['district']}, {soil['state']} (N: {soil['nitrogen_kg_ha']}, P: {soil['phosphorus_kg_ha']}, K: {soil['potassium_kg_ha']} kg/ha, pH {soil['ph']})"
            if soil
            else "selected district"
        )
        fert_templates = {
            "hi": f"### मिट्टी व उर्वरक सलाह ({soil_line})\n- **यूरिया (46% N):** 50% बुवाई पर, 25% वृद्धि पर, 25% फूल आने से पहले।\n- **एसएसपी (16% P₂O₅):** 100% बुवाई के समय जड़ क्षेत्र में।\n- **एमओपी (60% K₂O):** 75% बुवाई + 25% फूल अवस्था में।\n- **{crop_hint['crop_name']}** की सटीक मात्रा के लिए **मिट्टी व उपज** पृष्ठ खोलें।",
            "bn": f"### মাটি ও সার পরামর্শ ({soil_line})\n- **ইউরিয়া (46% N):** ৫০% রোপণে, ২৫% বৃদ্ধি পর্যায়ে, ২৫% ফুল আসার আগে।\n- **এসএসপি (16% P₂O₅):** ১০০% রোপণের সময় মূলের কাছে প্রয়োগ করুন।\n- **এমওপি (60% K₂O):** ৭৫% রোপণে + ২৫% ফুল ও দানা গঠনের সময়।\n- **{crop_hint['crop_name']}**-এর সঠিক বস্তা হিসাব দেখতে **মাটি ও ফলন** পাতায় যান।",
            "kn": f"### ಮಣ್ಣು ಮತ್ತು ಗೊಬ್ಬರ ಮಾರ್ಗದರ್ಶನ ({soil_line})\n- **ಯೂರಿಯಾ (46% N):** 50% ಬಿತ್ತನೆ ಸಮಯದಲ್ಲಿ, 25% ಬೆಳವಣಿಗೆ ಹಂತದಲ್ಲಿ, 25% ಹೂವು ಬಿಡುವ ಮೊದಲು.\n- **SSP (16% P₂O₅):** 100% ಬಿತ್ತನೆ ಸಮಯದಲ್ಲಿ ಬೇರಿನ ಬಳಿ.\n- **MOP (60% K₂O):** 75% ಬಿತ್ತನೆ ಸಮಯದಲ್ಲಿ + 25% ಹೂವು/ಕಾಳು ಕಟ್ಟುವ ಹಂತದಲ್ಲಿ.\n- **{crop_hint['crop_name']}** ನಿಖರ ಪ್ರಮಾಣಕ್ಕಾಗಿ **ಮಣ್ಣು ಮತ್ತು ಇಳುವರಿ** ಪುಟ ನೋಡಿ.",
            "te": f"### నేల & ఎరువుల సూచనలు ({soil_line})\n- **యూరియా (46% N):** 50% విత్తేటప్పుడు, 25% పెరుగుదల దశలో, 25% పూతకు ముందు.\n- **SSP (16% P₂O₅):** 100% విత్తేటప్పుడు వేరు మండలంలో వేయండి.\n- **MOP (60% K₂O):** 75% విత్తేటప్పుడు + 25% పూత దశలో.\n- **{crop_hint['crop_name']}** ఖచ్చితమైన బస్తాల కోసం **నేల & దిగుబడి** విభాగం చూడండి.",
            "ta": f"### மண் மற்றும் உர வழிகாட்டுதல் ({soil_line})\n- **யூரியா (46% N):** 50% விதைப்பின்போது, 25% வளர்ச்சிப் பருவத்தில், 25% பூக்கும் முன்.\n- **SSP (16% P₂O₅):** 100% விதைப்பின்போது வேர்ப் பகுதியில் இடவும்.\n- **MOP (60% K₂O):** 75% விதைப்பு + 25% பூக்கும் பருவத்தில்.\n- **{crop_hint['crop_name']}** சரியான உர அளவிற்கு **மண் & விளைச்சல்** பக்கத்தைப் பார்க்கவும்.",
            "ml": f"### മണ്ണും വളപ്രയോഗ നിർദ്ദേശവും ({soil_line})\n- **യൂറിയ (46% N):** 50% വിതയ്ക്കുമ്പോൾ, 25% വളർച്ചാ ഘട്ടത്തിൽ, 25% പൂവിടുന്നതിന് മുമ്പ്.\n- **SSP (16% P₂O₅):** 100% വിതയ്ക്കുമ്പോൾ വേരുപടലത്തിൽ.\n- **MOP (60% K₂O):** 75% വിതയ്ക്കുമ്പോൾ + 25% പൂവിടുമ്പോൾ.\n- **{crop_hint['crop_name']}** കൃത്യമായ അളവിനായി **മണ്ണും വിളവും** പേജ് സന്ദർശിക്കുക.",
        }
        return fert_templates.get(
            language,
            f"### Soil & Fertilizer Guidance ({soil_line})\n"
            f"- **Split Nitrogen (Urea 46% N):** Apply 50% basal, 25% active vegetative stage, and 25% before flowering.\n"
            f"- **Phosphorus (SSP 16% P₂O₅):** Incorporate 100% into root zone at sowing.\n"
            f"- **Potash (MOP 60% K₂O):** Apply 75% basal + 25% at flowering/grain fill.\n"
            f"- Open **Soil & Yield** to compute exact kg and 50 kg bags for **{crop_hint['crop_name']}**.",
        )

    scan_note = ""
    if recent_scan and recent_scan.get("disease_name"):
        scan_note = f" ({recent_scan.get('crop_name', 'crop')}: {recent_scan.get('disease_name')})"

    if language == "hi":
        return (
            f"एग्रोनाविस सलाह{scan_note}: कृपया पत्तियों की जांच सुबह करें, जल निकासी साफ रखें, "
            "संतुलित उर्वरक (यूरिया/एसएसपी/एमओपी) मिट्टी परीक्षण के अनुसार दें और लक्षण बढ़ने पर नजदीकी कृषि विज्ञान केंद्र (KVK) से पुष्टि करें।"
        )
    if language == "bn":
        return (
            f"এগ্রোনাভিস পরামর্শ{scan_note}: সকালে ফসলের পাতা পর্যবেক্ষণ করুন, জমিতে জল নিকাশির ব্যবস্থা রাখুন, "
            "মাটির পরীক্ষা অনুযায়ী সুষম সার (ইউরিয়া/এসএসপি/এমওপি) ব্যবহার করুন এবং রোগ বাড়লে নিকটস্থ কৃষি দপ্তরের পরামর্শ নিন।"
        )
    if language == "kn":
        return (
            f"ಆಗ್ರೋನಾವಿಸ್ ಸಲಹೆ{scan_note}: ಬೆಳಗಿನ ಬೆಳಕಿನಲ್ಲಿ ಎಲೆಗಳನ್ನು ಪರಿಶೀಲಿಸಿ, ಹೊಲದಲ್ಲಿ ನೀರು ನಿಲ್ಲದಂತೆ ನೋಡಿಕೊಳ್ಳಿ, "
            "ಮಣ್ಣಿನ ಪರೀಕ್ಷೆಯ ಪ್ರಕಾರ ಸಮತೋಲಿತ ಯೂರಿಯಾ/SSP/MOP ಗೊಬ್ಬರ ಬಳಸಿ ಮತ್ತು ರೋಗ ಹೆಚ್ಚಾದರೆ ಸಮೀಪದ ಕೃಷಿ ವಿಜ್ಞಾನ ಕೇಂದ್ರ (KVK) ಸಲಹೆ ಪಡೆಯಿರಿ."
        )
    if language == "te":
        return (
            f"ఆగ్రోనావిస్ సలహా{scan_note}: ఉదయం వెలుతురులో ఆకులను పరిశీలించండి, పొలంలో నీరు నిల్వ ఉండకుండా చూడండి, "
            "నేల ఆధారంగా సమతుల్య యూరియా/SSP/MOP ఎరువులు వేసి, లక్షణాలు పెరిగితే సమీప కృషి విజ్ఞాన కేంద్రం (KVK) అధికారిని సంప్రదించండి."
        )
    if language == "ta":
        return (
            f"அக்ரோநாவிஸ் ஆலோசனை{scan_note}: காலை வெளிச்சத்தில் இலைகளைப் பரிசோதிக்கவும், வயலில் வடிகால் வசதியைச் சீராக வைக்கவும், "
            "மண் வளத்திற்கு ஏற்ப யூரியா/SSP/MOP உரமிட்டு, அறிகுறிகள் அதிகரித்தால் அருகிலுள்ள வேளாண் அறிவியல் நிலையத்தை (KVK) அணுகவும்."
        )
    if language == "ml":
        return (
            f"അഗ്രോനാവിസ് നിർദ്ദേശം{scan_note}: പ്രഭാത വെളിച്ചത്തിൽ ഇലകൾ പരിശോധിക്കുക, പാടത്ത് വെള്ളക്കെട്ട് ഒഴിവാക്കുക, "
            "മണ്ണിന്റെ ഗുണനിലവാരം അനുസരിച്ച് യൂറിയ/SSP/MOP വളങ്ങൾ ഉപയോഗിച്ച് ലക്ഷണങ്ങൾ കൂടിയാൽ അടുത്തുള്ള കൃഷി വിജ്ഞാന കേന്ദ്രവുമായി (KVK) ബന്ധപ്പെടുക."
        )
    return (
        f"AgroNavis Advisory{scan_note}: Inspect lower and upper leaves in morning daylight, ensure clean field drainage, "
        "apply balanced Urea/SSP/MOP based on district soil values, and consult your nearest Krishi Vigyan Kendra (KVK) "
        "before high-dose chemical sprays."
    )


def _model_candidates(preferred: str) -> list[str]:
    models = [preferred] if preferred else []
    for m in FALLBACK_MODELS:
        if m not in models:
            models.append(m)
    return models


def _extract_parts_text(data: dict[str, Any]) -> str:
    """Extract user-visible text tokens while skipping internal thought blocks."""
    candidates = data.get("candidates") or []
    if not candidates:
        return ""
    parts = candidates[0].get("content", {}).get("parts") or []
    return "".join(
        p.get("text", "")
        for p in parts
        if isinstance(p, dict) and not p.get("thought")
    )


async def _discover_available_models(
    client: httpx.AsyncClient,
    api_key: str,
    already_tried: set[str],
) -> list[str]:
    """Discover active Gemini generateContent models if static candidates fail."""
    try:
        resp = await client.get(
            "https://generativelanguage.googleapis.com/v1beta/models",
            params={"key": api_key},
            timeout=10.0,
        )
        if resp.status_code != 200:
            return []
        discovered: list[str] = []
        for item in resp.json().get("models", []):
            raw_name = str(item.get("name", ""))
            model_id = raw_name.removeprefix("models/")
            methods = item.get("supportedGenerationMethods") or []
            if (
                not model_id
                or model_id in already_tried
                or "generateContent" not in methods
                or "gemini" not in model_id.lower()
                or any(tok in model_id.lower() for tok in _EXCLUDED_DISCOVERY_TOKENS)
            ):
                continue
            discovered.append(model_id)
        return discovered[:6]
    except Exception:
        return []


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

    api_key = cfg.gemini_api_key.strip()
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
    tried: set[str] = set()
    async with httpx.AsyncClient(timeout=30.0) as client:
        candidates = _model_candidates(cfg.gemini_model)
        idx = 0
        discovered_checked = False
        while idx < len(candidates):
            model_name = candidates[idx]
            idx += 1
            tried.add(model_name)
            url = f"https://generativelanguage.googleapis.com/v1beta/models/{model_name}:generateContent"
            try:
                resp = await client.post(url, params={"key": api_key}, json=payload)
            except httpx.TimeoutException as exc:
                last_error = exc
                if idx == len(candidates) and not discovered_checked:
                    discovered_checked = True
                    candidates.extend(await _discover_available_models(client, api_key, tried))
                continue

            if resp.status_code in RETRYABLE_STATUSES:
                last_error = httpx.HTTPStatusError(
                    f"Model {model_name} unavailable ({resp.status_code})",
                    request=resp.request,
                    response=resp,
                )
                if idx == len(candidates) and not discovered_checked:
                    discovered_checked = True
                    candidates.extend(await _discover_available_models(client, api_key, tried))
                continue

            resp.raise_for_status()
            text = _extract_parts_text(resp.json()).strip()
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

    api_key = cfg.gemini_api_key.strip()
    payload = _build_gemini_payload(
        message,
        language,
        farm_context,
        recent_scan,
        history,
        image_base64=image_base64,
        image_mime_type=image_mime_type,
    )

    last_status_note = ""
    tried: set[str] = set()
    async with httpx.AsyncClient(timeout=45.0) as client:
        candidates = _model_candidates(cfg.gemini_model)
        idx = 0
        discovered_checked = False
        while idx < len(candidates):
            model_name = candidates[idx]
            idx += 1
            tried.add(model_name)
            url = (
                f"https://generativelanguage.googleapis.com/v1beta/models/"
                f"{model_name}:streamGenerateContent"
            )
            emitted_any_token = False
            try:
                async with client.stream(
                    "POST",
                    url,
                    params={"alt": "sse", "key": api_key},
                    json=payload,
                ) as resp:
                    if resp.status_code in RETRYABLE_STATUSES:
                        err_body = (await resp.aread()).decode("utf-8", errors="ignore")
                        last_status_note = f"{model_name}: HTTP {resp.status_code} {err_body[:160]}".strip()
                        if idx == len(candidates) and not discovered_checked:
                            discovered_checked = True
                            candidates.extend(await _discover_available_models(client, api_key, tried))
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
                            token = _extract_parts_text(chunk_json)
                            if token:
                                emitted_any_token = True
                                yield f"data: {json.dumps({'token': token, 'done': False}, ensure_ascii=False)}\n\n"
                        except Exception:
                            continue
                    yield f"data: {json.dumps({'done': True, 'mode': 'gemini_live', 'model': model_name})}\n\n"
                    return
            except (httpx.TimeoutException, httpx.HTTPError):
                last_status_note = f"{model_name}: stream interrupted"
                if emitted_any_token:
                    yield f"data: {json.dumps({'done': True, 'mode': 'gemini_live', 'model': model_name})}\n\n"
                    return
                if idx == len(candidates) and not discovered_checked:
                    discovered_checked = True
                    candidates.extend(await _discover_available_models(client, api_key, tried))
                continue

    err_msg = (
        f"No supported Gemini model available ({last_status_note})."
        if last_status_note
        else "No supported Gemini model available."
    )
    yield f"data: {json.dumps({'error': err_msg, 'done': True})}\n\n"
