"""Soil health, fertilizer (Urea/SSP/MOP), yield estimator, and task timeline routers."""

from __future__ import annotations

from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query

from app.auth.jwt_middleware import AuthenticatedUser, get_current_user
from app.models.schemas import (
    FertilizerRequest,
    SoilRecordCreate,
    TaskGenerateRequest,
    TaskStatusUpdate,
    YieldEstimateRequest,
)
from app.services.soil_fertilizer import (
    SOIL_DISCLAIMER,
    calculate_fertilizer_plan,
    get_districts_for_state,
    get_states,
    load_crop_advisory,
)
from app.services.supabase_repo import SupabaseRepo, get_repo
from app.services.task_generator import generate_crop_tasks
from app.services.yield_engine import estimate_crop_yield

router = APIRouter(prefix="/api", tags=["advisory"])


@router.get("/soil/states")
async def list_soil_states() -> dict:
    states = get_states()
    return {"total_states": len(states), "states": states}


@router.get("/soil")
async def get_district_soil(
    state: Optional[str] = Query(default=None),
    district: Optional[str] = Query(default=None),
) -> dict:
    rows = get_districts_for_state(state)
    if district:
        d_low = district.strip().lower()
        rows = [r for r in rows if d_low in r["district"].lower()]
    return {
        "total": len(rows),
        "states": get_states(),
        "disclaimer": SOIL_DISCLAIMER,
        "districts": rows,
    }


@router.get("/soil/records")
async def list_user_soil_records(
    farm_id: Optional[str] = Query(default=None),
    user: AuthenticatedUser = Depends(get_current_user),
    repo: SupabaseRepo = Depends(get_repo),
) -> dict:
    filters = {"farm_id": f"eq.{farm_id}"} if farm_id else None
    rows = await repo.list_rows(
        "soil_records",
        user_token=user.raw_token,
        filters=filters,
        user_id_filter=user.user_id,
        order_by="recorded_at.desc",
    )
    return {"items": rows}


@router.post("/soil/records", status_code=201)
async def create_soil_record(
    payload: SoilRecordCreate,
    user: AuthenticatedUser = Depends(get_current_user),
    repo: SupabaseRepo = Depends(get_repo),
) -> dict:
    row = await repo.insert_row(
        "soil_records",
        {**payload.model_dump(), "user_id": user.user_id},
        user_token=user.raw_token,
    )
    return {"item": row}


@router.post("/fertilizer")
async def calculate_fertilizer(payload: FertilizerRequest) -> dict:
    return calculate_fertilizer_plan(**payload.model_dump())


@router.get("/yield/crops")
async def list_yield_crops() -> dict:
    crops = load_crop_advisory()
    return {"total": len(crops), "crops": crops}


@router.post("/yield")
async def calculate_yield_estimate(payload: YieldEstimateRequest) -> dict:
    return estimate_crop_yield(**payload.model_dump())


@router.get("/tasks")
async def list_tasks(
    farm_id: Optional[str] = Query(default=None),
    user: AuthenticatedUser = Depends(get_current_user),
    repo: SupabaseRepo = Depends(get_repo),
) -> dict:
    filters = {"farm_id": f"eq.{farm_id}"} if farm_id else None
    rows = await repo.list_rows(
        "farm_tasks",
        user_token=user.raw_token,
        filters=filters,
        user_id_filter=user.user_id,
        order_by="due_date.asc",
    )
    return {"items": rows}


@router.post("/tasks/generate", status_code=201)
async def generate_tasks_endpoint(
    payload: TaskGenerateRequest,
    user: AuthenticatedUser = Depends(get_current_user),
    repo: SupabaseRepo = Depends(get_repo),
) -> dict:
    tasks = generate_crop_tasks(
        farm_id=payload.farm_id,
        crop_name=payload.crop_name,
        sowing_date=payload.sowing_date,
        crop_id=payload.crop_id,
    )
    saved = []
    if payload.save_to_db:
        for t in tasks:
            created = await repo.insert_row(
                "farm_tasks",
                {**t, "user_id": user.user_id},
                user_token=user.raw_token,
            )
            saved.append(created)
    return {"items": saved or tasks}


@router.patch("/tasks/{task_id}")
async def update_task_status(
    task_id: str,
    payload: TaskStatusUpdate,
    user: AuthenticatedUser = Depends(get_current_user),
    repo: SupabaseRepo = Depends(get_repo),
) -> dict:
    updated = await repo.update_row(
        "farm_tasks",
        task_id,
        {"status": payload.status},
        user_token=user.raw_token,
        user_id_filter=user.user_id,
    )
    if not updated:
        raise HTTPException(status_code=404, detail="Task not found.")
    return {"item": updated}
