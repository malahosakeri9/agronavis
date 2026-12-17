"""District soil lookup (162 districts across 5 states) and Urea/SSP/MOP fertilizer calculator."""

from __future__ import annotations

import json
from functools import lru_cache
from pathlib import Path
from typing import Any, Optional

DATA_DIR = Path(__file__).resolve().parents[1] / "data"

BAG_WEIGHT_KG = 50.0
UREA_N_PCT = 0.46      # Urea contains 46% Nitrogen
SSP_P2O5_PCT = 0.16    # Single Super Phosphate contains 16% P2O5
MOP_K2O_PCT = 0.60     # Muriate of Potash contains 60% K2O

SOIL_DISCLAIMER = (
    "District soil nutrient values are regional baseline estimates rather than a field-specific "
    "laboratory soil test. Consult a local Soil Health Card or agronomist for precision dosing."
)


@lru_cache(maxsize=1)
def load_district_soil_data() -> list[dict[str, Any]]:
    return json.loads((DATA_DIR / "district_soil.json").read_text(encoding="utf-8"))


@lru_cache(maxsize=1)
def load_crop_advisory() -> list[dict[str, Any]]:
    return json.loads((DATA_DIR / "crop_advisory.json").read_text(encoding="utf-8"))


def get_states() -> list[str]:
    rows = load_district_soil_data()
    return sorted({r["state"] for r in rows})


def get_districts_for_state(state: Optional[str] = None) -> list[dict[str, Any]]:
    rows = load_district_soil_data()
    if not state:
        return rows
    target = state.strip().lower()
    return [r for r in rows if r["state"].lower() == target]


def find_district_soil(state: Optional[str], district: Optional[str]) -> Optional[dict[str, Any]]:
    if not district:
        return None
    d_norm = district.strip().lower()
    s_norm = state.strip().lower() if state else None
    for row in load_district_soil_data():
        if row["district"].lower() == d_norm and (not s_norm or row["state"].lower() == s_norm):
            return row
    return None


def get_crop_baseline(crop_name: str) -> dict[str, Any]:
    crops = load_crop_advisory()
    needle = crop_name.strip().lower()
    for c in crops:
        if c["crop_name"].lower() == needle or needle in c["crop_name"].lower():
            return c
    # Default balanced staple profile if custom crop name entered
    return {
        "crop_name": crop_name,
        "base_yield_t_ha": 3.0,
        "target_n": 100.0,
        "target_p": 50.0,
        "target_k": 40.0,
        "optimal_ph": [6.0, 7.5],
        "duration_days": 120,
    }


def _nutrient_multiplier(measured: float, low_cutoff: float, high_cutoff: float) -> float:
    """Soil Health Card style adjustment: +20% when deficient, -20% when high."""
    if measured < low_cutoff:
        return 1.20
    if measured > high_cutoff:
        return 0.80
    return 1.00


def calculate_fertilizer_plan(
    crop_name: str,
    area_hectares: float,
    state: Optional[str] = None,
    district: Optional[str] = None,
    nitrogen_kg_ha: Optional[float] = None,
    phosphorus_kg_ha: Optional[float] = None,
    potassium_kg_ha: Optional[float] = None,
    ph: Optional[float] = None,
) -> dict[str, Any]:
    """Compute Urea, SSP, and MOP quantities in kg and 50kg bags."""
    district_row = find_district_soil(state, district)

    n_val = nitrogen_kg_ha if nitrogen_kg_ha is not None else (district_row["nitrogen_kg_ha"] if district_row else 240.0)
    p_val = phosphorus_kg_ha if phosphorus_kg_ha is not None else (district_row["phosphorus_kg_ha"] if district_row else 18.0)
    k_val = potassium_kg_ha if potassium_kg_ha is not None else (district_row["potassium_kg_ha"] if district_row else 200.0)
    ph_val = ph if ph is not None else (district_row["ph"] if district_row else 6.8)

    crop = get_crop_baseline(crop_name)

    n_mult = _nutrient_multiplier(n_val, 240.0, 480.0)
    p_mult = _nutrient_multiplier(p_val, 12.0, 25.0)
    k_mult = _nutrient_multiplier(k_val, 120.0, 280.0)

    req_n_per_ha = round(crop["target_n"] * n_mult, 2)
    req_p_per_ha = round(crop["target_p"] * p_mult, 2)
    req_k_per_ha = round(crop["target_k"] * k_mult, 2)

    total_n_kg = req_n_per_ha * area_hectares
    total_p_kg = req_p_per_ha * area_hectares
    total_k_kg = req_k_per_ha * area_hectares

    urea_kg = round(total_n_kg / UREA_N_PCT, 2)
    ssp_kg = round(total_p_kg / SSP_P2O5_PCT, 2)
    mop_kg = round(total_k_kg / MOP_K2O_PCT, 2)

    ph_amendment = "Soil pH is balanced for nutrient uptake."
    if ph_val < 5.8:
        ph_amendment = "Acidic soil detected (pH < 5.8): incorporate agricultural lime (250-400 kg/ha) before basal fertilizer."
    elif ph_val > 7.8:
        ph_amendment = "Alkaline soil detected (pH > 7.8): incorporate gypsum + organic compost to improve phosphorus & zinc uptake."

    return {
        "crop_name": crop["crop_name"],
        "area_hectares": round(area_hectares, 4),
        "soil_profile": {
            "source": "district_estimate" if (district_row and nitrogen_kg_ha is None) else "custom_or_lab",
            "state": district_row["state"] if district_row else state,
            "district": district_row["district"] if district_row else district,
            "nitrogen_kg_ha": n_val,
            "phosphorus_kg_ha": p_val,
            "potassium_kg_ha": k_val,
            "ph": ph_val,
        },
        "nutrient_targets_kg_ha": {
            "nitrogen_n": req_n_per_ha,
            "phosphorus_p2o5": req_p_per_ha,
            "potassium_k2o": req_k_per_ha,
        },
        "recommendations": {
            "urea": {
                "product": "Urea (46% N)",
                "kg": urea_kg,
                "bags_50kg": round(urea_kg / BAG_WEIGHT_KG, 2),
                "split_schedule": "50% basal at sowing, 25% active vegetative stage, 25% pre-flowering/panicle initiation.",
            },
            "ssp": {
                "product": "SSP — Single Super Phosphate (16% P₂O₅)",
                "kg": ssp_kg,
                "bags_50kg": round(ssp_kg / BAG_WEIGHT_KG, 2),
                "split_schedule": "100% basal incorporation into root zone before sowing/transplanting.",
            },
            "mop": {
                "product": "MOP — Muriate of Potash (60% K₂O)",
                "kg": mop_kg,
                "bags_50kg": round(mop_kg / BAG_WEIGHT_KG, 2),
                "split_schedule": "75% basal + 25% top-dressed at flowering/grain-filling stage.",
            },
        },
        "ph_advisory": ph_amendment,
        "disclaimer": SOIL_DISCLAIMER,
    }
