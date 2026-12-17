"""Disease Wiki & 86-class catalog endpoints."""

from __future__ import annotations

from typing import Optional

from fastapi import APIRouter, HTTPException, Query

from ml.class_labels import load_disease_catalog

router = APIRouter(prefix="/api/diseases", tags=["diseases"])


@router.get("")
async def list_diseases(
    crop: Optional[str] = Query(default=None, description="Filter by crop name"),
    q: Optional[str] = Query(default=None, description="Search keyword"),
    include_healthy: bool = Query(default=True),
) -> dict:
    catalog = load_disease_catalog()
    items = catalog
    if crop and crop.lower() != "all":
        c_low = crop.strip().lower()
        items = [d for d in items if d["crop_name"].lower() == c_low]
    if not include_healthy:
        items = [d for d in items if not d["is_healthy"]]
    if q:
        q_low = q.strip().lower()
        items = [
            d
            for d in items
            if q_low in d["crop_name"].lower()
            or q_low in d["disease_name"].lower()
            or q_low in d["symptoms"].lower()
            or q_low in d["treatment"].lower()
        ]
    crops = sorted({d["crop_name"] for d in catalog})
    return {
        "total": len(items),
        "total_catalog_classes": len(catalog),
        "total_crops": len(crops),
        "crops": crops,
        "items": items,
    }


@router.get("/{class_key}")
async def get_disease_detail(class_key: str) -> dict:
    for item in load_disease_catalog():
        if item["class_key"].lower() == class_key.lower():
            return item
    raise HTTPException(status_code=404, detail=f"Disease class '{class_key}' not found.")
