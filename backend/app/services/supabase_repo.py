"""Supabase PostgREST data access layer with user-scoped JWT forwarding + test fallback."""

from __future__ import annotations

from datetime import datetime, timezone
from typing import Any, Optional
import uuid

from fastapi import HTTPException, status
import httpx

from app.config import Settings, get_settings

# Thread/process in-memory store used strictly when Supabase URL/key is not configured (e.g. unit tests)
_MEMORY_STORE: dict[str, list[dict[str, Any]]] = {
    "farms": [],
    "fields": [],
    "crops": [],
    "equipment": [],
    "soil_records": [],
    "yields": [],
    "farm_tasks": [],
    "crop_scans": [],
    "community_posts": [
        {
            "id": "demo-post-1",
            "user_id": "00000000-0000-0000-0000-000000000001",
            "author_name": "Ramesh Gowda",
            "author_location": "Davanagere, Karnataka",
            "title": "Early signs of Leaf Blast in Paddy — Trichoderma + Tricyclazole tips?",
            "content": "Spotted diamond-shaped gray spots on lower rice leaves after 3 days of morning dew. Should I drain water slightly before spraying?",
            "crop_tag": "Rice (Paddy)",
            "disease_tag": "Rice___Leaf_blast",
            "likes_count": 7,
            "created_at": "2026-12-12T08:30:00Z",
        },
        {
            "id": "demo-post-2",
            "user_id": "00000000-0000-0000-0000-000000000002",
            "author_name": "Ananya Mondal",
            "author_location": "Hooghly, West Bengal",
            "title": "Preventing Late Blight in Winter Potato during cloudy fog",
            "content": "Humidity crossed 85% for two nights. Sharing our preventive Bordeaux/Cymoxanil schedule that protected our 1.2 ha ridge plot.",
            "crop_tag": "Potato",
            "disease_tag": "Potato___Late_blight",
            "likes_count": 12,
            "created_at": "2026-12-14T11:15:00Z",
        },
    ],
    "community_comments": [
        {
            "id": "demo-comment-1",
            "post_id": "demo-post-1",
            "user_id": "00000000-0000-0000-0000-000000000003",
            "author_name": "KVK Agronomy Volunteer",
            "content": "Yes, avoid excess nitrogen top-dressing immediately and apply Tricyclazole 75 WP (0.6 g/L) in calm morning weather.",
            "is_expert_tip": True,
            "created_at": "2026-12-12T10:00:00Z",
        }
    ],
}


class SupabaseRepo:
    """Data repository calling Supabase PostgREST with the caller's JWT (RLS enforced)."""

    def __init__(self, settings: Optional[Settings] = None) -> None:
        self.settings = settings or get_settings()

    @property
    def is_configured(self) -> bool:
        return bool(
            self.settings.supabase_url
            and self.settings.supabase_anon_key
            and not self.settings.supabase_url.startswith("https://your-project")
        )

    def _headers(self, user_token: Optional[str] = None) -> dict[str, str]:
        anon_key = self.settings.supabase_anon_key.strip()
        headers = {
            "apikey": anon_key,
            "Content-Type": "application/json",
            "Prefer": "return=representation",
        }
        if user_token:
            headers["Authorization"] = f"Bearer {user_token}"
        elif anon_key and not anon_key.startswith("sb_publishable_"):
            headers["Authorization"] = f"Bearer {anon_key}"
        return headers

    @staticmethod
    def _raise_upstream_error(action: str, exc: Exception) -> None:
        if isinstance(exc, httpx.HTTPStatusError):
            detail = exc.response.text[:250] if exc.response is not None else str(exc)
            code = exc.response.status_code if exc.response is not None else 502
            raise HTTPException(
                status_code=status.HTTP_502_BAD_GATEWAY,
                detail=f"Supabase {action} failed ({code}): {detail}",
            ) from exc
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"Supabase {action} error: {exc}",
        ) from exc

    async def list_rows(
        self,
        table: str,
        user_token: Optional[str] = None,
        filters: Optional[dict[str, str]] = None,
        user_id_filter: Optional[str] = None,
        order_by: str = "created_at.desc",
    ) -> list[dict[str, Any]]:
        if not self.is_configured:
            rows = list(_MEMORY_STORE.get(table, []))
            if user_id_filter:
                rows = [r for r in rows if r.get("user_id") == user_id_filter]
            if filters:
                for k, v in filters.items():
                    eq_val = v.removeprefix("eq.")
                    rows = [r for r in rows if str(r.get(k)) == eq_val]
            return rows

        params: dict[str, str] = {"select": "*", "order": order_by}
        if filters:
            params.update(filters)
        url = f"{self.settings.supabase_url.rstrip('/')}/rest/v1/{table}"
        try:
            async with httpx.AsyncClient(timeout=10.0) as client:
                resp = await client.get(url, headers=self._headers(user_token), params=params)
                resp.raise_for_status()
                return resp.json()
        except Exception as exc:
            self._raise_upstream_error(f"select({table})", exc)

    async def insert_row(
        self,
        table: str,
        payload: dict[str, Any],
        user_token: Optional[str] = None,
    ) -> dict[str, Any]:
        if not self.is_configured:
            row = {
                "id": str(uuid.uuid4()),
                "created_at": datetime.now(timezone.utc).isoformat(),
                **payload,
            }
            _MEMORY_STORE.setdefault(table, []).insert(0, row)
            return row

        url = f"{self.settings.supabase_url.rstrip('/')}/rest/v1/{table}"
        try:
            async with httpx.AsyncClient(timeout=10.0) as client:
                resp = await client.post(url, headers=self._headers(user_token), json=payload)
                resp.raise_for_status()
                data = resp.json()
                return data[0] if isinstance(data, list) and data else data
        except Exception as exc:
            self._raise_upstream_error(f"insert({table})", exc)

    async def update_row(
        self,
        table: str,
        row_id: str,
        payload: dict[str, Any],
        user_token: Optional[str] = None,
        user_id_filter: Optional[str] = None,
    ) -> Optional[dict[str, Any]]:
        if not self.is_configured:
            for item in _MEMORY_STORE.get(table, []):
                if item.get("id") == row_id and (
                    not user_id_filter or item.get("user_id") == user_id_filter
                ):
                    item.update(payload)
                    return item
            return None

        url = f"{self.settings.supabase_url.rstrip('/')}/rest/v1/{table}"
        try:
            async with httpx.AsyncClient(timeout=10.0) as client:
                resp = await client.patch(
                    url,
                    headers=self._headers(user_token),
                    params={"id": f"eq.{row_id}"},
                    json=payload,
                )
                resp.raise_for_status()
                data = resp.json()
                return data[0] if isinstance(data, list) and data else None
        except Exception as exc:
            self._raise_upstream_error(f"update({table})", exc)

    async def delete_row(
        self,
        table: str,
        row_id: str,
        user_token: Optional[str] = None,
        user_id_filter: Optional[str] = None,
    ) -> bool:
        if not self.is_configured:
            rows = _MEMORY_STORE.get(table, [])
            for idx, item in enumerate(rows):
                if item.get("id") == row_id and (
                    not user_id_filter or item.get("user_id") == user_id_filter
                ):
                    rows.pop(idx)
                    return True
            return False

        url = f"{self.settings.supabase_url.rstrip('/')}/rest/v1/{table}"
        try:
            async with httpx.AsyncClient(timeout=10.0) as client:
                resp = await client.delete(
                    url,
                    headers=self._headers(user_token),
                    params={"id": f"eq.{row_id}"},
                )
                resp.raise_for_status()
                return True
        except Exception as exc:
            self._raise_upstream_error(f"delete({table})", exc)


def get_repo() -> SupabaseRepo:
    return SupabaseRepo()
