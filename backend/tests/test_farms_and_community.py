"""Tests for authenticated Farm CRUD, Turf fields, Task timeline, Offline sync, and Community."""

from __future__ import annotations

from fastapi.testclient import TestClient


def test_farm_field_crop_task_timeline_flow(
    client: TestClient, auth_headers: dict[str, str]
) -> None:
    # 1. Create farm
    farm_resp = client.post(
        "/api/farms",
        headers=auth_headers,
        json={
            "name": "Bhadra Demo Plot",
            "state": "Karnataka",
            "district": "Davanagere",
            "total_area_ha": 2.4,
            "latitude": 14.4644,
            "longitude": 75.9218,
        },
    )
    assert farm_resp.status_code == 201
    farm_id = farm_resp.json()["item"]["id"]

    # 2. Save Leaflet GeoJSON field polygon
    field_resp = client.post(
        "/api/fields",
        headers=auth_headers,
        json={
            "farm_id": farm_id,
            "name": "North Paddy Block",
            "boundary_geojson": {
                "type": "Polygon",
                "coordinates": [[[75.92, 14.46], [75.922, 14.46], [75.922, 14.462], [75.92, 14.462], [75.92, 14.46]]],
            },
            "area_hectares": 4.82,
            "area_acres": 11.91,
        },
    )
    assert field_resp.status_code == 201

    # 3. Create crop -> auto-generates 8 task timeline entries
    crop_resp = client.post(
        "/api/crops",
        headers=auth_headers,
        json={
            "farm_id": farm_id,
            "crop_name": "Rice (Paddy)",
            "variety": "Sona Masuri",
            "season": "Kharif",
            "sowing_date": "2026-06-20",
            "area_hectares": 2.4,
        },
    )
    assert crop_resp.status_code == 201
    assert crop_resp.json()["tasks_generated"] == 8
    first_task_id = crop_resp.json()["tasks"][0]["id"]

    # 4. Update task status
    patch_resp = client.patch(
        f"/api/tasks/{first_task_id}",
        headers=auth_headers,
        json={"status": "completed"},
    )
    assert patch_resp.status_code == 200
    assert patch_resp.json()["item"]["status"] == "completed"


def test_offline_scan_sync_and_community_flow(
    client: TestClient, auth_headers: dict[str, str]
) -> None:
    sync_resp = client.post(
        "/api/scans/sync",
        headers=auth_headers,
        json=[
            {
                "client_scan_id": "offline-scan-1",
                "crop_name": "Tomato",
                "disease_name": "Early Blight",
                "class_key": "Tomato___Early_blight",
                "confidence": 0.88,
                "low_confidence_warning": False,
                "inference_mode": "offline_onnx",
            }
        ],
    )
    assert sync_resp.status_code == 201
    assert sync_resp.json()["synced_count"] == 1

    post_resp = client.post(
        "/api/community",
        headers=auth_headers,
        json={
            "author_name": "Mala",
            "author_location": "Davanagere",
            "title": "Need copper spray interval advice",
            "content": "Scanned Tomato Early Blight offline on my field.",
            "crop_tag": "Tomato",
        },
    )
    assert post_resp.status_code == 201
    post_id = post_resp.json()["item"]["id"]

    comment_resp = client.post(
        f"/api/community/{post_id}/comments",
        headers=auth_headers,
        json={
            "author_name": "Agronomy Peer",
            "content": "Prune bottom leaves and spray Mancozeb after dew dries.",
            "is_expert_tip": True,
        },
    )
    assert comment_resp.status_code == 201
