"""Authenticated CRUD endpoints for farms, fields, crops, equipment, and yields."""

from __future__ import annotations

from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query

from app.auth.jwt_middleware import AuthenticatedUser, get_current_user
from app.models.schemas import (
    CropCreate,
    EquipmentCreate,
    FarmCreate,
    FieldCreate,
    YieldCreate,
)
from app.services.supabase_repo import SupabaseRepo, get_repo
from app.services.task_generator import generate_crop_tasks

router = APIRouter(prefix="/api", tags=["farms"])


@router.get("/farms")
async def list_farms(
    user: AuthenticatedUser = Depends(get_current_user),
    repo: SupabaseRepo = Depends(get_repo),
) -> dict:
    rows = await repo.list_rows(
        "farms", user_token=user.raw_token, user_id_filter=user.user_id
    )
    return {"items": rows}


@router.post("/farms", status_code=201)
async def create_farm(
    payload: FarmCreate,
    user: AuthenticatedUser = Depends(get_current_user),
    repo: SupabaseRepo = Depends(get_repo),
) -> dict:
    row = await repo.insert_row(
        "farms",
        {**payload.model_dump(), "user_id": user.user_id},
        user_token=user.raw_token,
    )
    return {"item": row}


@router.delete("/farms/{farm_id}")
async def delete_farm(
    farm_id: str,
    user: AuthenticatedUser = Depends(get_current_user),
    repo: SupabaseRepo = Depends(get_repo),
) -> dict:
    deleted = await repo.delete_row(
        "farms", farm_id, user_token=user.raw_token, user_id_filter=user.user_id
    )
    if not deleted:
        raise HTTPException(status_code=404, detail="Farm not found.")
    return {"deleted": True, "id": farm_id}


@router.get("/fields")
async def list_fields(
    farm_id: Optional[str] = Query(default=None),
    user: AuthenticatedUser = Depends(get_current_user),
    repo: SupabaseRepo = Depends(get_repo),
) -> dict:
    filters = {"farm_id": f"eq.{farm_id}"} if farm_id else None
    rows = await repo.list_rows(
        "fields",
        user_token=user.raw_token,
        filters=filters,
        user_id_filter=user.user_id,
    )
    return {"items": rows}


@router.post("/fields", status_code=201)
async def create_field(
    payload: FieldCreate,
    user: AuthenticatedUser = Depends(get_current_user),
    repo: SupabaseRepo = Depends(get_repo),
) -> dict:
    row = await repo.insert_row(
        "fields",
        {**payload.model_dump(), "user_id": user.user_id},
        user_token=user.raw_token,
    )
    return {"item": row}


@router.delete("/fields/{field_id}")
async def delete_field(
    field_id: str,
    user: AuthenticatedUser = Depends(get_current_user),
    repo: SupabaseRepo = Depends(get_repo),
) -> dict:
    deleted = await repo.delete_row(
        "fields", field_id, user_token=user.raw_token, user_id_filter=user.user_id
    )
    if not deleted:
        raise HTTPException(status_code=404, detail="Field not found.")
    return {"deleted": True, "id": field_id}


@router.get("/crops")
async def list_crops(
    farm_id: Optional[str] = Query(default=None),
    user: AuthenticatedUser = Depends(get_current_user),
    repo: SupabaseRepo = Depends(get_repo),
) -> dict:
    filters = {"farm_id": f"eq.{farm_id}"} if farm_id else None
    rows = await repo.list_rows(
        "crops",
        user_token=user.raw_token,
        filters=filters,
        user_id_filter=user.user_id,
    )
    return {"items": rows}


@router.post("/crops", status_code=201)
async def create_crop(
    payload: CropCreate,
    auto_generate_tasks: bool = Query(default=True),
    user: AuthenticatedUser = Depends(get_current_user),
    repo: SupabaseRepo = Depends(get_repo),
) -> dict:
    data = payload.model_dump(mode="json")
    crop_row = await repo.insert_row(
        "crops",
        {**data, "user_id": user.user_id},
        user_token=user.raw_token,
    )
    generated_tasks = []
    if auto_generate_tasks:
        tasks = generate_crop_tasks(
            farm_id=payload.farm_id,
            crop_name=payload.crop_name,
            sowing_date=payload.sowing_date,
            crop_id=crop_row.get("id"),
        )
        for t in tasks:
            saved_t = await repo.insert_row(
                "farm_tasks",
                {**t, "user_id": user.user_id},
                user_token=user.raw_token,
            )
            generated_tasks.append(saved_t)
    return {"item": crop_row, "tasks_generated": len(generated_tasks), "tasks": generated_tasks}


@router.get("/equipment")
async def list_equipment(
    farm_id: Optional[str] = Query(default=None),
    user: AuthenticatedUser = Depends(get_current_user),
    repo: SupabaseRepo = Depends(get_repo),
) -> dict:
    filters = {"farm_id": f"eq.{farm_id}"} if farm_id else None
    rows = await repo.list_rows(
        "equipment",
        user_token=user.raw_token,
        filters=filters,
        user_id_filter=user.user_id,
    )
    return {"items": rows}


@router.post("/equipment", status_code=201)
async def create_equipment(
    payload: EquipmentCreate,
    user: AuthenticatedUser = Depends(get_current_user),
    repo: SupabaseRepo = Depends(get_repo),
) -> dict:
    row = await repo.insert_row(
        "equipment",
        {**payload.model_dump(), "user_id": user.user_id},
        user_token=user.raw_token,
    )
    return {"item": row}


@router.get("/yields")
async def list_yields(
    farm_id: Optional[str] = Query(default=None),
    user: AuthenticatedUser = Depends(get_current_user),
    repo: SupabaseRepo = Depends(get_repo),
) -> dict:
    filters = {"farm_id": f"eq.{farm_id}"} if farm_id else None
    rows = await repo.list_rows(
        "yields",
        user_token=user.raw_token,
        filters=filters,
        user_id_filter=user.user_id,
    )
    return {"items": rows}


@router.post("/yields", status_code=201)
async def create_yield_record(
    payload: YieldCreate,
    user: AuthenticatedUser = Depends(get_current_user),
    repo: SupabaseRepo = Depends(get_repo),
) -> dict:
    row = await repo.insert_row(
        "yields",
        {**payload.model_dump(), "user_id": user.user_id},
        user_token=user.raw_token,
    )
    return {"item": row}
