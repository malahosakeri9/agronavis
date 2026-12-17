"""Tests for 6-stage /api/diagnose pipeline and ONNX export parity."""

from __future__ import annotations

from pathlib import Path

from fastapi.testclient import TestClient

from app.services.ml_pipeline import CropDiseasePipeline, get_pipeline
from ml.export_onnx import export_model
from tests.conftest import make_test_image_bytes


def test_diagnose_rejects_non_plant_above_085(
    client: TestClient, monkeypatch
) -> None:
    pipeline = CropDiseasePipeline()

    def fake_clip(_image):
        return {
            "method": "clip_vit_b32",
            "plant_score": 0.04,
            "non_plant_max_score": 0.91,
            "rejected": True,
            "prompt_scores": {
                "a close-up photograph of a plant leaf or agricultural crop": 0.04,
                "a photograph of a person, human face, or animal": 0.91,
                "a photograph of an indoor object, vehicle, building, or text screen": 0.03,
                "an empty sky, blank wall, or blurry non-plant background": 0.02,
            },
        }

    monkeypatch.setattr(pipeline, "check_plant_scope", fake_clip)
    client.app.dependency_overrides[get_pipeline] = lambda: pipeline

    try:
        resp = client.post(
            "/api/diagnose",
            files={"file": ("selfie.jpg", make_test_image_bytes((200, 160, 140)), "image/jpeg")},
        )
        assert resp.status_code == 200
        data = resp.json()
        assert data["status"] == "rejected"
        assert data["error_code"] == "NO_CROP_FOUND"
        assert data["message"] == "No Crop Found"
        assert data["clip_check"]["non_plant_max_score"] > 0.85
    finally:
        client.app.dependency_overrides.clear()


def test_diagnose_rejects_human_portrait_via_heuristic_or_split_clip(
    client: TestClient, monkeypatch
) -> None:
    """Ensure human portraits cannot pass Stage 3 even when CLIP isn't loaded or splits probability."""
    pipeline = CropDiseasePipeline()
    monkeypatch.setattr(pipeline, "_ensure_clip", lambda: (None, None))
    client.app.dependency_overrides[get_pipeline] = lambda: pipeline

    try:
        # Warm skin-toned portrait image (R=205, G=150, B=120)
        resp = client.post(
            "/api/diagnose",
            files={"file": ("human.jpg", make_test_image_bytes((205, 150, 120)), "image/jpeg")},
        )
        assert resp.status_code == 200
        data = resp.json()
        assert data["status"] == "rejected"
        assert data["message"] == "No Crop Found"
    finally:
        client.app.dependency_overrides.clear()


def test_diagnose_valid_leaf_224x224_and_resnet18_86_classes(
    client: TestClient, monkeypatch
) -> None:
    pipeline = CropDiseasePipeline()
    monkeypatch.setattr(
        pipeline,
        "check_plant_scope",
        lambda _img: {
            "method": "clip_vit_b32",
            "plant_score": 0.94,
            "non_plant_max_score": 0.03,
            "rejected": False,
            "prompt_scores": {},
        },
    )
    client.app.dependency_overrides[get_pipeline] = lambda: pipeline

    try:
        resp = client.post(
            "/api/diagnose",
            files={"file": ("leaf.jpg", make_test_image_bytes((34, 139, 34)), "image/jpeg")},
        )
        assert resp.status_code == 200
        data = resp.json()
        assert data["status"] == "diagnosed"
        assert data["preprocessing"]["target_size"] == [224, 224]
        assert data["preprocessing"]["tensor_shape"] == [1, 3, 224, 224]
        assert data["preprocessing"]["mean"] == [0.485, 0.456, 0.406]
        assert data["preprocessing"]["std"] == [0.229, 0.224, 0.225]
        pred = data["prediction"]
        assert 0 <= pred["class_index"] < 86
        assert 0.0 <= pred["confidence"] <= 1.0
        assert pred["low_confidence_warning"] is True
        assert "softmax" in pred["confidence_notice"].lower()
        assert len(pred["top_predictions"]) == 3
        assert len(data["pipeline_stages"]) == 6
    finally:
        client.app.dependency_overrides.clear()


def test_diagnose_rejects_corrupt_image(client: TestClient) -> None:
    resp = client.post(
        "/api/diagnose",
        files={"file": ("bad.jpg", b"not-an-image", "image/jpeg")},
    )
    assert resp.status_code == 400


def test_onnx_export_roundtrip(tmp_path: Path) -> None:
    onnx_out = tmp_path / "resnet18_plant_86.onnx"
    meta_out = tmp_path / "resnet18_plant_86_meta.json"
    result = export_model(output_onnx=onnx_out, output_meta=meta_out)
    assert onnx_out.exists()
    assert meta_out.exists()
    assert result["max_abs_diff"] < 1e-4
