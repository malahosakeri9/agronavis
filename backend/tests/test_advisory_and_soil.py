"""Tests for disease catalog (86 classes), district soil (162 districts / 5 states), fertilizer, and yield."""

from __future__ import annotations

from fastapi.testclient import TestClient


def test_disease_wiki_86_classes_19_crops(client: TestClient) -> None:
    resp = client.get("/api/diseases")
    assert resp.status_code == 200
    data = resp.json()
    assert data["total"] == 86
    assert data["total_catalog_classes"] == 86
    assert data["total_crops"] == 19

    # Filter by crop and keyword
    rice_resp = client.get("/api/diseases", params={"crop": "Rice (Paddy)", "q": "blast"})
    assert rice_resp.status_code == 200
    rice_items = rice_resp.json()["items"]
    assert len(rice_items) == 1
    assert rice_items[0]["class_key"] == "Rice___Leaf_blast"


def test_district_soil_162_districts_5_states(client: TestClient) -> None:
    states_resp = client.get("/api/soil/states")
    assert states_resp.status_code == 200
    assert states_resp.json()["total_states"] == 5

    soil_resp = client.get("/api/soil")
    assert soil_resp.status_code == 200
    data = soil_resp.json()
    assert data["total"] == 162
    assert len(data["states"]) == 5
    assert "regional baseline estimates" in data["disclaimer"].lower()

    dav_resp = client.get("/api/soil", params={"state": "Karnataka", "district": "Davanagere"})
    assert dav_resp.status_code == 200
    assert dav_resp.json()["districts"][0]["district"] == "Davanagere"


def test_fertilizer_urea_ssp_mop_calculation(client: TestClient) -> None:
    resp = client.post(
        "/api/fertilizer",
        json={
            "crop_name": "Rice (Paddy)",
            "area_hectares": 2.0,
            "state": "Karnataka",
            "district": "Davanagere",
        },
    )
    assert resp.status_code == 200
    data = resp.json()
    recs = data["recommendations"]
    assert recs["urea"]["kg"] > 0
    assert recs["ssp"]["kg"] > 0
    assert recs["mop"]["kg"] > 0
    assert recs["urea"]["bags_50kg"] == round(recs["urea"]["kg"] / 50.0, 2)
    assert "disclaimer" in data


def test_yield_estimator_15_crops_transparent_formula(client: TestClient) -> None:
    crops_resp = client.get("/api/yield/crops")
    assert crops_resp.status_code == 200
    assert crops_resp.json()["total"] == 15

    resp = client.post(
        "/api/yield",
        json={
            "crop_name": "Wheat",
            "area_hectares": 2.5,
            "state": "Punjab",
            "district": "Ludhiana",
        },
    )
    assert resp.status_code == 200
    data = resp.json()
    expected = round(data["area_hectares"] * data["base_yield_t_ha"] * data["soil_quality_factor"], 2)
    assert data["estimated_yield_tonnes"] == expected
    assert "area × crop base yield × soil quality factor" in data["disclaimer"].lower()
