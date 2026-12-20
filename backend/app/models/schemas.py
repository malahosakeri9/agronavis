"""Pydantic request and response models for AgroNavis API."""

from __future__ import annotations

from datetime import date, datetime
from typing import Any, Literal, Optional

from pydantic import BaseModel, Field


class FarmCreate(BaseModel):
    name: str = Field(..., min_length=1, max_length=120)
    state: str = Field(..., min_length=1, max_length=80)
    district: str = Field(..., min_length=1, max_length=80)
    village: Optional[str] = None
    total_area_ha: float = Field(default=1.0, ge=0)
    latitude: Optional[float] = Field(default=None, ge=-90, le=90)
    longitude: Optional[float] = Field(default=None, ge=-180, le=180)


class FieldCreate(BaseModel):
    farm_id: str
    name: str = Field(..., min_length=1, max_length=120)
    boundary_geojson: dict[str, Any]
    centroid_lat: Optional[float] = None
    centroid_lng: Optional[float] = None
    area_hectares: float = Field(..., ge=0)
    area_acres: float = Field(..., ge=0)
    soil_type: str = "Loamy"
    irrigation_type: str = "Rainfed"


class CropCreate(BaseModel):
    farm_id: str
    field_id: Optional[str] = None
    crop_name: str = Field(..., min_length=1, max_length=80)
    variety: Optional[str] = None
    season: str = "Kharif"
    sowing_date: date
    expected_harvest_date: Optional[date] = None
    area_hectares: float = Field(default=1.0, gt=0)
    status: Literal["planned", "active", "harvested"] = "active"
    notes: Optional[str] = None


class EquipmentCreate(BaseModel):
    farm_id: str
    name: str = Field(..., min_length=1, max_length=120)
    category: str = Field(..., min_length=1, max_length=80)
    quantity: int = Field(default=1, ge=0)
    condition: Literal["excellent", "good", "needs_repair", "out_of_service"] = "good"
    notes: Optional[str] = None


class YieldCreate(BaseModel):
    farm_id: str
    field_id: Optional[str] = None
    crop_id: Optional[str] = None
    crop_name: str
    season: str = "Kharif"
    harvest_year: int = Field(..., ge=2000, le=2100)
    area_hectares: float = Field(..., gt=0)
    actual_yield_tonnes: Optional[float] = Field(default=None, ge=0)
    estimated_yield_tonnes: Optional[float] = Field(default=None, ge=0)
    notes: Optional[str] = None


class SoilRecordCreate(BaseModel):
    farm_id: str
    field_id: Optional[str] = None
    state: Optional[str] = None
    district: Optional[str] = None
    nitrogen_kg_ha: float = Field(..., ge=0)
    phosphorus_kg_ha: float = Field(..., ge=0)
    potassium_kg_ha: float = Field(..., ge=0)
    ph: float = Field(..., ge=0, le=14)
    organic_carbon_pct: Optional[float] = Field(default=None, ge=0, le=20)
    source: Literal["district_estimate", "lab_test", "manual"] = "manual"


class TaskGenerateRequest(BaseModel):
    farm_id: str
    crop_id: Optional[str] = None
    crop_name: str
    sowing_date: date
    save_to_db: bool = True


class TaskStatusUpdate(BaseModel):
    status: Literal["pending", "in_progress", "completed", "skipped"]


class FertilizerRequest(BaseModel):
    crop_name: str
    area_hectares: float = Field(..., gt=0)
    state: Optional[str] = None
    district: Optional[str] = None
    nitrogen_kg_ha: Optional[float] = Field(default=None, ge=0)
    phosphorus_kg_ha: Optional[float] = Field(default=None, ge=0)
    potassium_kg_ha: Optional[float] = Field(default=None, ge=0)
    ph: Optional[float] = Field(default=None, ge=0, le=14)


class YieldEstimateRequest(BaseModel):
    crop_name: str
    area_hectares: float = Field(..., gt=0)
    state: Optional[str] = None
    district: Optional[str] = None
    nitrogen_kg_ha: Optional[float] = Field(default=None, ge=0)
    phosphorus_kg_ha: Optional[float] = Field(default=None, ge=0)
    potassium_kg_ha: Optional[float] = Field(default=None, ge=0)
    ph: Optional[float] = Field(default=None, ge=0, le=14)


class ScanSyncRecord(BaseModel):
    client_scan_id: str
    farm_id: Optional[str] = None
    field_id: Optional[str] = None
    crop_name: str
    disease_name: str
    class_key: str
    confidence: float = Field(..., ge=0, le=1)
    low_confidence_warning: bool = False
    inference_mode: Literal["online", "offline_onnx"] = "offline_onnx"
    clip_plant_score: Optional[float] = None
    treatment_summary: Optional[str] = None
    created_at: Optional[datetime] = None


class ChatMessage(BaseModel):
    role: Literal["user", "assistant"]
    content: str


class ChatRequest(BaseModel):
    message: str = Field(..., min_length=1, max_length=2000)
    language: Literal["en", "hi", "bn", "kn", "te", "ta", "ml"] = "en"
    farm_context: Optional[dict[str, Any]] = None
    recent_scan: Optional[dict[str, Any]] = None
    image_base64: Optional[str] = None
    image_mime_type: Optional[str] = "image/jpeg"
    history: list[ChatMessage] = Field(default_factory=list)


class CommunityPostCreate(BaseModel):
    author_name: str = Field(..., min_length=1, max_length=100)
    author_location: Optional[str] = None
    title: str = Field(..., min_length=2, max_length=180)
    content: str = Field(..., min_length=2, max_length=4000)
    crop_tag: Optional[str] = None
    disease_tag: Optional[str] = None
    scan_id: Optional[str] = None


class CommunityCommentCreate(BaseModel):
    author_name: str = Field(..., min_length=1, max_length=100)
    content: str = Field(..., min_length=1, max_length=2000)
    is_expert_tip: bool = False
