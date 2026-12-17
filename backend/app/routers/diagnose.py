"""6-Stage CropScan Disease Detection & Offline Scan Sync endpoints."""

from __future__ import annotations

from typing import Optional

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile

from app.auth.jwt_middleware import AuthenticatedUser, get_current_user, get_optional_user
from app.models.schemas import ScanSyncRecord
from app.services.ml_pipeline import CropDiseasePipeline, get_pipeline
from app.services.supabase_repo import SupabaseRepo, get_repo

router = APIRouter(prefix="/api", tags=["diagnose"])


@router.post("/diagnose")
async def diagnose_crop(
    file: UploadFile = File(...),
    farm_id: Optional[str] = Form(default=None),
    field_id: Optional[str] = Form(default=None),
    save_scan: bool = Form(default=True),
    user: Optional[AuthenticatedUser] = Depends(get_optional_user),
    pipeline: CropDiseasePipeline = Depends(get_pipeline),
    repo: SupabaseRepo = Depends(get_repo),
) -> dict:
    contents = await file.read()
    if not contents:
        raise HTTPException(status_code=400, detail="Empty image upload.")

    try:
        result = pipeline.run_pipeline(contents, inference_mode="online")
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    if result["status"] == "diagnosed" and save_scan and user is not None:
        pred = result["prediction"]
        advisory = result["advisory"]
        saved = await repo.insert_row(
            "crop_scans",
            {
                "user_id": user.user_id,
                "farm_id": farm_id,
                "field_id": field_id,
                "crop_name": pred["crop_name"],
                "disease_name": pred["disease_name"],
                "class_key": pred["class_key"],
                "confidence": pred["confidence"],
                "low_confidence_warning": pred["low_confidence_warning"],
                "inference_mode": "online",
                "clip_plant_score": result["clip_check"]["plant_score"],
                "treatment_summary": advisory["treatment"],
                "synced_from_offline": False,
            },
            user_token=user.raw_token,
        )
        result["saved_scan_id"] = saved.get("id")

    return result


@router.get("/scans")
async def list_scans(
    user: AuthenticatedUser = Depends(get_current_user),
    repo: SupabaseRepo = Depends(get_repo),
) -> dict:
    rows = await repo.list_rows(
        "crop_scans",
        user_token=user.raw_token,
        user_id_filter=user.user_id,
        order_by="created_at.desc",
    )
    return {"items": rows}


@router.post("/scans/sync", status_code=201)
async def sync_offline_scans(
    records: list[ScanSyncRecord],
    user: AuthenticatedUser = Depends(get_current_user),
    repo: SupabaseRepo = Depends(get_repo),
) -> dict:
    synced = []
    for rec in records:
        row = await repo.insert_row(
            "crop_scans",
            {
                **rec.model_dump(mode="json", exclude_none=True),
                "user_id": user.user_id,
                "synced_from_offline": True,
            },
            user_token=user.raw_token,
        )
        synced.append(row)
    return {"synced_count": len(synced), "items": synced}
