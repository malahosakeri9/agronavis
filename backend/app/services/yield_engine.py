"""Transparent rule-based yield estimation engine across 15 crop types."""

from __future__ import annotations

from typing import Any, Optional

from app.services.soil_fertilizer import (
    SOIL_DISCLAIMER,
    find_district_soil,
    get_crop_baseline,
    load_crop_advisory,
)

YIELD_DISCLAIMER = (
    "Yield output is an indicative rule-based estimate (area × crop base yield × soil quality factor), "
    "not a guaranteed harvest forecast. Actual harvest depends on rainfall, cultivar, pests, and management."
)


def _score_band(value: float, optimal_low: float, optimal_high: float) -> float:
    if value >= optimal_low and value <= optimal_high:
        return 1.05
    if value < optimal_low:
        ratio = max(0.65, value / max(optimal_low, 1e-6))
        return round(min(1.0, 0.72 + 0.28 * ratio), 3)
    # Slightly above high cutoff
    return 1.0


def _score_ph(ph: float, opt_range: list[float]) -> float:
    low, high = opt_range[0], opt_range[1]
    if low <= ph <= high:
        return 1.05
    distance = (low - ph) if ph < low else (ph - high)
    return round(max(0.70, 1.0 - distance * 0.12), 3)


def estimate_crop_yield(
    crop_name: str,
    area_hectares: float,
    state: Optional[str] = None,
    district: Optional[str] = None,
    nitrogen_kg_ha: Optional[float] = None,
    phosphorus_kg_ha: Optional[float] = None,
    potassium_kg_ha: Optional[float] = None,
    ph: Optional[float] = None,
) -> dict[str, Any]:
    """Compute: field area × crop base yield × soil quality factor."""
    district_row = find_district_soil(state, district)

    n_val = nitrogen_kg_ha if nitrogen_kg_ha is not None else (district_row["nitrogen_kg_ha"] if district_row else 240.0)
    p_val = phosphorus_kg_ha if phosphorus_kg_ha is not None else (district_row["phosphorus_kg_ha"] if district_row else 18.0)
    k_val = potassium_kg_ha if potassium_kg_ha is not None else (district_row["potassium_kg_ha"] if district_row else 200.0)
    ph_val = ph if ph is not None else (district_row["ph"] if district_row else 6.8)

    crop = get_crop_baseline(crop_name)
    base_yield = float(crop["base_yield_t_ha"])

    n_factor = _score_band(n_val, 240.0, 480.0)
    p_factor = _score_band(p_val, 14.0, 30.0)
    k_factor = _score_band(k_val, 140.0, 300.0)
    ph_factor = _score_ph(ph_val, crop["optimal_ph"])

    # Weighted transparent soil quality factor clamped to [0.70, 1.15]
    raw_factor = (0.35 * n_factor) + (0.25 * p_factor) + (0.20 * k_factor) + (0.20 * ph_factor)
    soil_quality_factor = round(min(1.15, max(0.70, raw_factor)), 3)

    estimated_tonnes = round(area_hectares * base_yield * soil_quality_factor, 2)
    estimated_quintals = round(estimated_tonnes * 10.0, 1)

    return {
        "crop_name": crop["crop_name"],
        "supported_crop_count": len(load_crop_advisory()),
        "area_hectares": round(area_hectares, 4),
        "base_yield_t_ha": base_yield,
        "soil_quality_factor": soil_quality_factor,
        "factor_breakdown": {
            "nitrogen_factor": n_factor,
            "phosphorus_factor": p_factor,
            "potassium_factor": k_factor,
            "ph_factor": ph_factor,
        },
        "formula": "field_area_ha × crop_base_yield_t_ha × soil_quality_factor",
        "estimated_yield_tonnes": estimated_tonnes,
        "estimated_yield_quintals": estimated_quintals,
        "range_tonnes": {
            "conservative": round(estimated_tonnes * 0.90, 2),
            "optimistic": round(estimated_tonnes * 1.10, 2),
        },
        "soil_used": {
            "state": district_row["state"] if district_row else state,
            "district": district_row["district"] if district_row else district,
            "nitrogen_kg_ha": n_val,
            "phosphorus_kg_ha": p_val,
            "potassium_kg_ha": k_val,
            "ph": ph_val,
        },
        "disclaimer": f"{YIELD_DISCLAIMER} {SOIL_DISCLAIMER}",
    }
