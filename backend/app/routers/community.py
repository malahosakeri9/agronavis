"""Community feed posts and comments endpoints."""

from __future__ import annotations

from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query

from app.auth.jwt_middleware import AuthenticatedUser, get_current_user
from app.models.schemas import CommunityCommentCreate, CommunityPostCreate
from app.services.supabase_repo import SupabaseRepo, get_repo

router = APIRouter(prefix="/api/community", tags=["community"])


@router.get("")
async def list_community_posts(
    crop: Optional[str] = Query(default=None),
    repo: SupabaseRepo = Depends(get_repo),
) -> dict:
    filters = {"crop_tag": f"eq.{crop}"} if crop and crop.lower() != "all" else None
    posts = await repo.list_rows(
        "community_posts", filters=filters, order_by="created_at.desc"
    )
    comments = await repo.list_rows("community_comments", order_by="created_at.asc")
    by_post: dict[str, list] = {}
    for c in comments:
        by_post.setdefault(str(c["post_id"]), []).append(c)
    enriched = [{**p, "comments": by_post.get(str(p["id"]), [])} for p in posts]
    return {"items": enriched}


@router.post("", status_code=201)
async def create_community_post(
    payload: CommunityPostCreate,
    user: AuthenticatedUser = Depends(get_current_user),
    repo: SupabaseRepo = Depends(get_repo),
) -> dict:
    row = await repo.insert_row(
        "community_posts",
        {**payload.model_dump(exclude_none=True), "user_id": user.user_id, "likes_count": 0},
        user_token=user.raw_token,
    )
    return {"item": {**row, "comments": []}}


@router.post("/{post_id}/comments", status_code=201)
async def create_community_comment(
    post_id: str,
    payload: CommunityCommentCreate,
    user: AuthenticatedUser = Depends(get_current_user),
    repo: SupabaseRepo = Depends(get_repo),
) -> dict:
    row = await repo.insert_row(
        "community_comments",
        {**payload.model_dump(), "post_id": post_id, "user_id": user.user_id},
        user_token=user.raw_token,
    )
    return {"item": row}


@router.post("/{post_id}/like")
async def like_community_post(
    post_id: str,
    user: AuthenticatedUser = Depends(get_current_user),
    repo: SupabaseRepo = Depends(get_repo),
) -> dict:
    posts = await repo.list_rows(
        "community_posts", user_token=user.raw_token, filters={"id": f"eq.{post_id}"}
    )
    if not posts:
        raise HTTPException(status_code=404, detail="Community post not found.")
    current_likes = int(posts[0].get("likes_count", 0))
    updated = await repo.update_row(
        "community_posts",
        post_id,
        {"likes_count": current_likes + 1},
        user_token=user.raw_token,
    )
    return {"item": updated or {**posts[0], "likes_count": current_likes + 1}}
