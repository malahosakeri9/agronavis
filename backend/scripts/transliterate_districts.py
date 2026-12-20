"""Generate clean Unicode transliterations of all 162 district names in hi, bn, kn, te, ta, ml."""

from __future__ import annotations

import json
from pathlib import Path
import re

ROOT = Path(__file__).resolve().parents[2]
SOIL_JSON = ROOT / "backend" / "app" / "data" / "district_soil.json"
OUT_JSON = ROOT / "frontend" / "src" / "data" / "district_names_i18n.json"

# Unicode block base offsets for Indic scripts:
# Devanagari (hi): 0x0900, Bengali (bn): 0x0980, Tamil (ta): 0x0B80,
# Telugu (te): 0x0C00, Kannada (kn): 0x0C80, Malayalam (ml): 0x0D00
BASES = {
    "hi": 0x0900,
    "bn": 0x0980,
    "ta": 0x0B80,
    "te": 0x0C00,
    "kn": 0x0C80,
    "ml": 0x0D00,
}

# Offsets relative to script base
VOWEL_INDEP = {
    "a": 0x05, "aa": 0x06, "i": 0x07, "ee": 0x08, "u": 0x09, "oo": 0x0A,
    "e": 0x0F, "ai": 0x10, "o": 0x13, "au": 0x14,
}
VOWEL_MATRA = {
    "a": None, "aa": 0x3E, "i": 0x3F, "ee": 0x40, "u": 0x41, "oo": 0x42,
    "e": 0x47, "ai": 0x48, "o": 0x4B, "au": 0x4C,
}
CONSONANTS = {
    "k": 0x15, "kh": 0x16, "g": 0x17, "gh": 0x18,
    "ch": 0x1A, "j": 0x1C, "jh": 0x1D,
    "t": 0x24, "th": 0x25, "d": 0x26, "dh": 0x27, "n": 0x28,
    "T": 0x1F, "D": 0x21, "N": 0x23,
    "p": 0x2A, "ph": 0x2B, "f": 0x2B, "b": 0x2C, "bh": 0x2D, "m": 0x2E,
    "y": 0x2F, "r": 0x30, "l": 0x32, "v": 0x35, "w": 0x35,
    "sh": 0x36, "s": 0x38, "h": 0x39, "L": 0x33,
}
VIRAMA = 0x4D
ANUSVARA = 0x02

# Fallback offsets for Tamil / Bengali
TAMIL_MAP = {
    0x16: 0x15, 0x17: 0x15, 0x18: 0x15,  # kh, g, gh -> ka
    0x1D: 0x1C,                          # jh -> ja
    0x20: 0x1F, 0x21: 0x1F, 0x22: 0x1F,  # retroflex -> ta
    0x25: 0x24, 0x26: 0x24, 0x27: 0x24,  # th, d, dh -> ta
    0x2B: 0x2A, 0x2C: 0x2A, 0x2D: 0x2A,  # ph, b, bh -> pa
}
BENGALI_MAP = {
    0x35: 0x2C,  # va -> ba (Bengali has no separate va glyph)
    0x33: 0x32,  # retroflex La -> la
}

# Pre-normalized phonetic spellings for Indian districts
WORD_ALIASES = {
    "bengaluru": "beMgaLuuru",
    "davanagere": "daavaNagere",
    "mysuru": "maisuuru",
    "belagavi": "beLagaavi",
    "ballari": "baLLaari",
    "kalaburagi": "kalaburagi",
    "shivamogga": "shivamogga",
    "chikkamagaluru": "chikkamagaLuuru",
    "chikkaballapur": "chikkabaLLaapura",
    "tumakuru": "tumakuuru",
    "vijayapura": "vijayapura",
    "vijayanagara": "vijayanagara",
    "chamarajanagar": "chaamaraajanagara",
    "chitradurga": "chitradurga",
    "dakshina": "dakshiNa",
    "kannada": "kannaDa",
    "uttara": "uttara",
    "dharwad": "dhaaravaaDa",
    "gadag": "gadaga",
    "hassan": "haasana",
    "haveri": "haaveri",
    "kodagu": "koDagu",
    "kolar": "kolaara",
    "koppal": "koppaLa",
    "mandya": "maMDya",
    "raichur": "raayachuuru",
    "ramanagara": "raamanagara",
    "udupi": "uDupi",
    "yadgir": "yaadagiri",
    "bagalkot": "baagalakoTe",
    "bidar": "beedara",
    "rural": "graamaaMtara",
    "urban": "nagara",
    "hooghly": "hugli",
    "howrah": "haaoraa",
    "kolkata": "kolkaataa",
    "darjeeling": "daarjiling",
    "cooch": "koch",
    "behar": "bihaara",
    "north": "uttara",
    "south": "dakshiNa",
    "parganas": "paragaNaa",
    "purba": "puurba",
    "paschim": "pashchima",
    "bardhaman": "bardhamaana",
    "medinipur": "medineepura",
    "ludhiana": "ludhiyaanaa",
    "amritsar": "amritasara",
    "jalandhar": "jaalandhara",
    "patiala": "paTiyaalaa",
    "bathinda": "baThinDaa",
    "ferozepur": "firojapura",
    "fazilka": "faajilkaa",
    "hoshiarpur": "hoshiyaarapura",
    "kapurthala": "kapuurathalaa",
    "sas": "es.e.es.",
    "sbs": "es.bi.es.",
    "nagar": "nagara",
    "mohali": "mohaali",
    "nawanshahr": "navaanshahara",
    "sri": "shree",
    "muktsar": "muktasara",
    "sahib": "saahiba",
    "tarn": "tarana",
    "taran": "taarana",
    "bhopal": "bhopaala",
    "indore": "indaura",
    "gwalior": "gvaaliyara",
    "jabalpur": "jabalapura",
    "ujjain": "ujjaina",
    "cuttack": "kaTaka",
    "khordha": "khordhaa",
    "puri": "puree",
    "balasore": "baaleshvara",
    "sambalpur": "sambalapura",
    "koraput": "koraapuTa",
}


def _script_char(lang: str, offset: int) -> str:
    base = BASES[lang]
    if lang == "ta" and offset in TAMIL_MAP:
        offset = TAMIL_MAP[offset]
    if lang == "bn" and offset in BENGALI_MAP:
        offset = BENGALI_MAP[offset]
    if lang in ("ta", "te", "kn", "ml") and offset in (0x0F, 0x13, 0x47, 0x4B):
        offset -= 1
    return chr(base + offset)


def _transliterate_word(word: str, lang: str) -> str:
    if not word or not re.search(r"[a-zA-Z]", word):
        return word
    low = word.lower()
    src = WORD_ALIASES.get(low, word)

    out: list[str] = []
    i = 0
    n = len(src)
    cons_keys = sorted(CONSONANTS.keys(), key=len, reverse=True)
    vowel_keys = sorted(VOWEL_INDEP.keys(), key=len, reverse=True)

    while i < n:
        ch = src[i]
        if not ch.isalpha():
            out.append(ch)
            i += 1
            continue
        if ch == "M":
            if lang == "ta":
                out.append(chr(BASES["ta"] + 0x19) + chr(BASES["ta"] + VIRAMA))
            else:
                out.append(_script_char(lang, ANUSVARA))
            i += 1
            continue

        matched_c = None
        for ck in cons_keys:
            if src[i : i + len(ck)].lower() == ck.lower():
                # Respect explicit uppercase D/T/N/L for retroflexes
                if ck in ("D", "T", "N", "L") and src[i : i + len(ck)] != ck:
                    continue
                matched_c = ck
                break

        if matched_c:
            c_off = CONSONANTS[matched_c]
            out.append(_script_char(lang, c_off))
            i += len(matched_c)

            matched_v = None
            for vk in vowel_keys:
                if src[i : i + len(vk)].lower() == vk:
                    matched_v = vk
                    break

            if matched_v:
                matra = VOWEL_MATRA[matched_v]
                if matra is not None:
                    out.append(_script_char(lang, matra))
                i += len(matched_v)
            else:
                if i < n and src[i].isalpha():
                    out.append(_script_char(lang, VIRAMA))
        else:
            matched_v = None
            for vk in vowel_keys:
                if src[i : i + len(vk)].lower() == vk:
                    matched_v = vk
                    break
            if matched_v:
                out.append(_script_char(lang, VOWEL_INDEP[matched_v]))
                i += len(matched_v)
            else:
                i += 1

    return "".join(out)


def transliterate_phrase(phrase: str, lang: str) -> str:
    tokens = re.split(r"(\s+|[()-])", phrase)
    return "".join(_transliterate_word(tok, lang) for tok in tokens)


def main() -> None:
    rows = json.loads(SOIL_JSON.read_text(encoding="utf-8"))
    mapping: dict[str, dict[str, str]] = {}
    for row in rows:
        name = row["district"]
        mapping[name] = {"en": name}
        for lang in BASES:
            mapping[name][lang] = transliterate_phrase(name, lang)

    OUT_JSON.write_text(json.dumps(mapping, indent=2, ensure_ascii=False), encoding="utf-8")
    print(f"Generated 7-language district map for {len(mapping)} districts at {OUT_JSON}")


if __name__ == "__main__":
    main()
