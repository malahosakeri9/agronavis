"""Fine-tune ResNet18 (86 plant disease classes across 19 crops) on real Hugging Face leaf datasets.

Usage (from backend/):
    python -m ml.train_resnet18
"""

from __future__ import annotations

import argparse
import asyncio
import csv
from dataclasses import dataclass
import hashlib
import io
import json
from pathlib import Path
import random
from typing import Any, Optional
from urllib.parse import quote

import httpx
from huggingface_hub import hf_hub_download
from PIL import Image
import torch
import torch.nn as nn
from torch.utils.data import DataLoader, Dataset
from torchvision import models, transforms

from ml.class_labels import load_disease_catalog
from ml.resnet18_model import NUM_CLASSES

ML_DIR = Path(__file__).resolve().parent
CACHE_DIR = ML_DIR / "dataset_cache"
CKPT_DIR = ML_DIR / "checkpoints"
CKPT_PATH = CKPT_DIR / "resnet18_plant_86.pth"
REPORT_PATH = CKPT_DIR / "training_report.json"

IMAGENET_MEAN = [0.485, 0.456, 0.406]
IMAGENET_STD = [0.229, 0.224, 0.225]

# Exact 38-class order of BrandonFors/Plant-Diseases-PlantVillage-Dataset and resnet18_plant_disease.pth
PLANTVILLAGE_38_LABELS = [
    "Apple___Apple_scab",
    "Apple___Black_rot",
    "Apple___Cedar_apple_rust",
    "Apple___healthy",
    "Blueberry___healthy",
    "Cherry_(including_sour)___Powdery_mildew",
    "Cherry_(including_sour)___healthy",
    "Corn_(maize)___Cercospora_leaf_spot Gray_leaf_spot",
    "Corn_(maize)___Common_rust_",
    "Corn_(maize)___Northern_Leaf_Blight",
    "Corn_(maize)___healthy",
    "Grape___Black_rot",
    "Grape___Esca_(Black_Measles)",
    "Grape___Leaf_blight_(Isariopsis_Leaf_Spot)",
    "Grape___healthy",
    "Orange___Haunglongbing_(Citrus_greening)",
    "Peach___Bacterial_spot",
    "Peach___healthy",
    "Pepper,_bell___Bacterial_spot",
    "Pepper,_bell___healthy",
    "Potato___Early_blight",
    "Potato___Late_blight",
    "Potato___healthy",
    "Raspberry___healthy",
    "Soybean___healthy",
    "Squash___Powdery_mildew",
    "Strawberry___Leaf_scorch",
    "Strawberry___healthy",
    "Tomato___Bacterial_spot",
    "Tomato___Early_blight",
    "Tomato___Late_blight",
    "Tomato___Leaf_Mold",
    "Tomato___Septoria_leaf_spot",
    "Tomato___Spider_mites Two-spotted_spider_mite",
    "Tomato___Target_Spot",
    "Tomato___Tomato_Yellow_Leaf_Curl_Virus",
    "Tomato___Tomato_mosaic_virus",
    "Tomato___healthy",
]

PV_TO_CLASS_KEY: dict[int, str] = {
    0: "Apple___Apple_scab",
    1: "Apple___Black_rot",
    2: "Apple___Cedar_apple_rust",
    3: "Apple___Healthy",
    5: "Cherry___Powdery_mildew",
    6: "Cherry___Healthy",
    7: "Corn___Cercospora_gray_leaf_spot",
    8: "Corn___Common_rust",
    9: "Corn___Northern_leaf_blight",
    10: "Corn___Healthy",
    11: "Grape___Black_rot",
    12: "Grape___Esca_black_measles",
    13: "Grape___Isariopsis_leaf_blight",
    14: "Grape___Healthy",
    15: "Citrus___Huanglongbing",
    16: "Peach___Bacterial_spot",
    17: "Peach___Healthy",
    18: "Bell_Pepper___Bacterial_spot",
    19: "Bell_Pepper___Healthy",
    20: "Potato___Early_blight",
    21: "Potato___Late_blight",
    22: "Potato___Healthy",
    24: "Soybean___Healthy",
    28: "Tomato___Bacterial_spot",
    29: "Tomato___Early_blight",
    30: "Tomato___Late_blight",
    31: "Tomato___Leaf_mold",
    32: "Tomato___Septoria_leaf_spot",
    33: "Tomato___Spider_mites",
    34: "Tomato___Target_spot",
    35: "Tomato___Yellow_leaf_curl_virus",
    36: "Tomato___Tomato_mosaic_virus",
    37: "Tomato___Healthy",
}


@dataclass(frozen=True)
class DatasetSpec:
    repo_id: str
    config: str
    split: str
    label_map: dict[int, str]
    label_kind: str = "label"  # "label" | "objects_category" | "constant"
    probes: int = 36
    sorted_labels: bool = False


DATASET_SPECS: list[DatasetSpec] = [
    DatasetSpec(
        repo_id="Project-AgML/rice_leaf_disease_classification",
        config="default",
        split="train",
        label_map={
            0: "Rice___Bacterial_leaf_blight",
            1: "Rice___Brown_spot",
            2: "Rice___Healthy",
            3: "Rice___Leaf_blast",
            5: "Rice___Sheath_blight",
        },
        probes=24,
    ),
    DatasetSpec(
        repo_id="Project-AgML/MangoLeafBD_disease_classification",
        config="default",
        split="train",
        label_map={
            0: "Mango___Anthracnose",
            1: "Mango___Bacterial_canker",
            5: "Mango___Healthy",
            6: "Mango___Powdery_mildew",
            7: "Mango___Sooty_mould",
        },
        probes=24,
    ),
    DatasetSpec(
        repo_id="Project-AgML/citrus_fruit_leaf_disease_classification",
        config="default",
        split="train",
        label_map={
            0: "Citrus___Black_spot",
            1: "Citrus___Canker",
            2: "Citrus___Huanglongbing",
            3: "Citrus___Healthy",
        },
        probes=28,
    ),
    DatasetSpec(
        repo_id="Project-AgML/cotton_leaf_disease_classification",
        config="raw",
        split="train",
        label_map={
            0: "Cotton___Alternaria_leaf_blight",
            1: "Cotton___Bacterial_blight",
            2: "Cotton___Fusarium_wilt",
            3: "Cotton___Healthy",
        },
        probes=24,
    ),
    DatasetSpec(
        repo_id="Project-AgML/sugarcane_leaf_disease_classification",
        config="default",
        split="train",
        label_map={
            2: "Sugarcane___Rust",
            5: "Sugarcane___Healthy",
            7: "Sugarcane___Red_rot",
            9: "Sugarcane___Mosaic",
            10: "Sugarcane___Yellow_leaf",
        },
        probes=32,
    ),
    DatasetSpec(
        repo_id="Project-AgML/groundnut_leaf_disease_classification_2",
        config="default",
        split="train",
        label_map={
            0: "Groundnut___Early_leaf_spot",
            1: "Groundnut___Healthy",
            2: "Groundnut___Late_leaf_spot",
            4: "Groundnut___Rust",
        },
        probes=22,
    ),
    DatasetSpec(
        repo_id="Project-AgML/arabica_coffee_leaf_disease_classification",
        config="default",
        split="train",
        label_map={
            1: "Coffee___Healthy",
            2: "Coffee___Leaf_rust",
            4: "Coffee___Phoma_leaf_spot",
        },
        probes=28,
    ),
    DatasetSpec(
        repo_id="Project-AgML/banana_leaf_disease_classification",
        config="default",
        split="train",
        label_map={
            0: "Banana___Healthy",
            1: "Banana___Sigatoka_leaf_spot",
        },
        probes=24,
    ),
    DatasetSpec(
        repo_id="Project-AgML/banana_disease_classification_tanzania",
        config="default",
        split="train",
        label_map={
            0: "Banana___Sigatoka_leaf_spot",
            1: "Banana___Panama_wilt",
            2: "Banana___Healthy",
        },
        probes=16,
    ),
    DatasetSpec(
        repo_id="Project-AgML/cotton_leaf_disease_classification_bangladesh_2",
        config="raw",
        split="train",
        label_map={
            1: "Cotton___Cotton_leaf_curl_virus",
        },
        probes=22,
    ),
    DatasetSpec(
        repo_id="InriaXagriscienceFM/bread_wheat_wheat_powdery_mildew_detection",
        config="default",
        split="train",
        label_map={0: "Wheat___Powdery_mildew"},
        label_kind="constant",
        probes=2,
    ),
    DatasetSpec(
        repo_id="InriaXagriscienceFM/maize_corn_corn_leaf_disease_detection",
        config="default",
        split="train",
        label_map={4: "Corn___Fall_armyworm_damage"},
        probes=28,
    ),
    DatasetSpec(
        repo_id="Project-AgML/COLD_chili_leaf_disease_classification",
        config="raw",
        split="train",
        label_map={
            0: "Chili___Cercospora_leaf_spot",
            1: "Chili___Healthy",
            4: "Chili___Powdery_mildew",
        },
        probes=16,
    ),
    DatasetSpec(
        repo_id="Project-AgML/chili_leaf_curl_detection",
        config="default",
        split="train",
        label_map={2: "Chili___Leaf_curl_virus"},
        label_kind="objects_category",
        probes=16,
    ),
    DatasetSpec(
        repo_id="Project-AgML/potato_disease_classification",
        config="default",
        split="train",
        label_map={0: "Potato___Black_scurf"},
        probes=39,
    ),
    DatasetSpec(
        repo_id="Project-AgML/soybean_leaf_disease_classification",
        config="default",
        split="train",
        label_map={
            0: "Soybean___Bacterial_pustule",
            2: "Soybean___Healthy",
            4: "Soybean___Frogeye_leaf_spot",
        },
        probes=24,
    ),
    DatasetSpec(
        repo_id="dante-ferr/soybean-rust-100-images",
        config="default",
        split="train",
        label_map={0: "Soybean___Rust"},
        label_kind="constant",
        probes=2,
    ),
    DatasetSpec(
        repo_id="InriaXagriscienceFM/bread_wheat_wheat_leaf_ethiopia_stripe_rust_classification",
        config="default",
        split="train",
        label_map={
            0: "Wheat___Healthy",
            1: "Wheat___Septoria_blotch",
            2: "Wheat___Yellow_rust",
        },
        probes=24,
    ),
    DatasetSpec(
        repo_id="BrandonFors/Plant-Diseases-PlantVillage-Dataset",
        config="default",
        split="train",
        label_map=PV_TO_CLASS_KEY,
        probes=42,
        sorted_labels=True,
    ),
]

WOUNDRITE_NAME_TO_CLASS_KEY: dict[str, str] = {
    "Apple___Apple scab": "Apple___Apple_scab",
    "Apple___Black rot": "Apple___Black_rot",
    "Apple___Cedar apple rust": "Apple___Cedar_apple_rust",
    "Apple___Healthy": "Apple___Healthy",
    "Banana___Panama disease": "Banana___Panama_wilt",
    "Bell pepper___Bacterial spot": "Bell_Pepper___Bacterial_spot",
    "Bell pepper___Healthy": "Bell_Pepper___Healthy",
    "Cherry___Healthy": "Cherry___Healthy",
    "Cherry___Powdery mildew": "Cherry___Powdery_mildew",
    "Citrus___Canker": "Citrus___Canker",
    "Citrus___Huanglongbing (Citrus greening)": "Citrus___Huanglongbing",
    "Coffee___Leaf rust": "Coffee___Leaf_rust",
    "Corn___Cercospora leaf spot / Gray leaf spot": "Corn___Cercospora_gray_leaf_spot",
    "Corn___Common rust": "Corn___Common_rust",
    "Corn___Healthy": "Corn___Healthy",
    "Corn___Northern Leaf Blight": "Corn___Northern_leaf_blight",
    "Grape___Black rot": "Grape___Black_rot",
    "Grape___Esca (Black Measles)": "Grape___Esca_black_measles",
    "Grape___Healthy": "Grape___Healthy",
    "Grape___Leaf blight (Isariopsis Leaf Spot)": "Grape___Isariopsis_leaf_blight",
    "Mango___Anthracnose": "Mango___Anthracnose",
    "Mango___Healthy": "Mango___Healthy",
    "Mango___Powdery mildew": "Mango___Powdery_mildew",
    "Peach___Bacterial spot": "Peach___Bacterial_spot",
    "Peach___Healthy": "Peach___Healthy",
    "Potato___Early blight": "Potato___Early_blight",
    "Potato___Healthy": "Potato___Healthy",
    "Potato___Late blight": "Potato___Late_blight",
    "Rice___Blast": "Rice___Leaf_blast",
    "Rice___Sheath blight": "Rice___Sheath_blight",
    "Soybean___Frogeye leaf spot": "Soybean___Frogeye_leaf_spot",
    "Soybean___Healthy": "Soybean___Healthy",
    "Soybean___Rust": "Soybean___Rust",
    "Tomato___Bacterial spot": "Tomato___Bacterial_spot",
    "Tomato___Early blight": "Tomato___Early_blight",
    "Tomato___Healthy": "Tomato___Healthy",
    "Tomato___Late blight": "Tomato___Late_blight",
    "Tomato___Leaf mold": "Tomato___Leaf_mold",
    "Tomato___Septoria leaf spot": "Tomato___Septoria_leaf_spot",
    "Tomato___Target spot": "Tomato___Target_spot",
    "Tomato___Tomato mosaic virus": "Tomato___Tomato_mosaic_virus",
    "Tomato___Tomato Yellow Leaf Curl Virus": "Tomato___Yellow_leaf_curl_virus",
    "Wheat___Leaf rust": "Wheat___Brown_rust",
    "Wheat___Loose smut": "Wheat___Loose_smut",
    "Wheat___Powdery mildew": "Wheat___Powdery_mildew",
    "Wheat___Septoria blotch": "Wheat___Septoria_blotch",
    "Wheat___Stripe rust": "Wheat___Yellow_rust",
}


def _extract_label_id(row: dict[str, Any], label_kind: str) -> Optional[int]:
    if label_kind == "constant":
        return 0
    if label_kind == "objects_category":
        cats = (row.get("objects") or {}).get("categories") or []
        return int(cats[0]) if cats else None
    val = row.get("label")
    return int(val) if val is not None else None


async def _get_with_retry(
    client: httpx.AsyncClient,
    url: str,
    params: Optional[dict[str, Any]] = None,
    timeout: float = 15.0,
    retries: int = 4,
) -> Optional[httpx.Response]:
    for attempt in range(retries):
        try:
            resp = await client.get(url, params=params, timeout=timeout)
            if resp.status_code == 429:
                retry_after = float(resp.headers.get("Retry-After", 4 + attempt * 3))
                await asyncio.sleep(min(12.0, max(2.0, retry_after)))
                continue
            if resp.status_code >= 500:
                await asyncio.sleep(1.5 * (attempt + 1))
                continue
            return resp
        except Exception:
            await asyncio.sleep(0.8 * (attempt + 1))
    return None


async def _gather_urls_for_spec(
    client: httpx.AsyncClient,
    spec: DatasetSpec,
    max_per_class: int,
    already_full: set[str],
    sem: asyncio.Semaphore,
) -> dict[str, list[str]]:
    url_map: dict[str, list[str]] = {}
    needed_targets = set(spec.label_map.values()) - already_full
    if not needed_targets:
        return url_map

    info_resp = await _get_with_retry(
        client,
        "https://datasets-server.huggingface.co/info",
        params={"dataset": spec.repo_id},
        timeout=15.0,
    )
    if not info_resp or info_resp.status_code != 200:
        print(f"  [skip] {spec.repo_id} info status={getattr(info_resp, 'status_code', 'err')}", flush=True)
        return url_map
    ds_info = info_resp.json().get("dataset_info", {}).get(spec.config)
    if not ds_info:
        return url_map
    total_rows = int(ds_info.get("splits", {}).get(spec.split, {}).get("num_examples", 0))
    if total_rows <= 0:
        return url_map

    if spec.sorted_labels and spec.label_kind == "label":
        # Binary-search sorted label blocks directly so small classes are never skipped.
        needed_lids = sorted(lid for lid, ck in spec.label_map.items() if ck in needed_targets)
        for target_lid in needed_lids:
            class_key = spec.label_map[target_lid]
            lo, hi = 0, total_rows - 1
            for _ in range(17):
                mid = (lo + hi) // 2
                async with sem:
                    rm = await _get_with_retry(
                        client,
                        "https://datasets-server.huggingface.co/rows",
                        params={
                            "dataset": spec.repo_id,
                            "config": spec.config,
                            "split": spec.split,
                            "offset": mid,
                            "length": 1,
                        },
                        timeout=15.0,
                    )
                    await asyncio.sleep(0.45)
                if not rm or rm.status_code != 200 or not rm.json().get("rows"):
                    break
                cur_lid = _extract_label_id(rm.json()["rows"][0]["row"], spec.label_kind)
                if cur_lid is None:
                    break
                if cur_lid < target_lid:
                    lo = mid + 1
                else:
                    hi = mid
            async with sem:
                rb = await _get_with_retry(
                    client,
                    "https://datasets-server.huggingface.co/rows",
                    params={
                        "dataset": spec.repo_id,
                        "config": spec.config,
                        "split": spec.split,
                        "offset": max(0, min(total_rows - 1, lo)),
                        "length": min(96, max(1, total_rows - lo)),
                    },
                    timeout=15.0,
                )
                await asyncio.sleep(0.25)
            if not rb or rb.status_code != 200:
                continue
            for entry in rb.json().get("rows", []):
                row = entry.get("row", {})
                if _extract_label_id(row, spec.label_kind) != target_lid:
                    continue
                img_src = (row.get("image") or {}).get("src")
                if not img_src:
                    continue
                bucket = url_map.setdefault(class_key, [])
                if len(bucket) < max_per_class and img_src not in bucket:
                    bucket.append(img_src)
        print(
            f"  [ok] {spec.repo_id} (binary): sampled {len(url_map)} classes ({sum(len(v) for v in url_map.values())} urls)",
            flush=True,
        )
        return url_map

    batch_len = 100
    probes = max(1, spec.probes)
    offsets = sorted({min(max(0, total_rows - batch_len), int(i * total_rows / probes)) for i in range(probes)})

    for off in offsets:
        async with sem:
            r = await _get_with_retry(
                client,
                "https://datasets-server.huggingface.co/rows",
                params={
                    "dataset": spec.repo_id,
                    "config": spec.config,
                    "split": spec.split,
                    "offset": off,
                    "length": min(batch_len, max(1, total_rows - off)),
                },
                timeout=15.0,
            )
            await asyncio.sleep(0.35)
        if not r or r.status_code != 200:
            continue
        for entry in r.json().get("rows", []):
            row = entry.get("row", {})
            lid = _extract_label_id(row, spec.label_kind)
            if lid is None or lid not in spec.label_map:
                continue
            class_key = spec.label_map[lid]
            if class_key in already_full:
                continue
            img_src = (row.get("image") or {}).get("src")
            if not img_src:
                continue
            bucket = url_map.setdefault(class_key, [])
            if len(bucket) < max_per_class and img_src not in bucket:
                bucket.append(img_src)
        if needed_targets.issubset(url_map.keys()) and all(
            len(url_map[k]) >= max_per_class for k in needed_targets
        ):
            break

    print(
        f"  [ok] {spec.repo_id}: sampled {len(url_map)} classes ({sum(len(v) for v in url_map.values())} urls)",
        flush=True,
    )
    return url_map


async def download_balanced_dataset(max_per_class: int = 36) -> dict[str, list[Path]]:
    """Fetch balanced real leaf photographs for covered classes and cache locally."""
    CACHE_DIR.mkdir(parents=True, exist_ok=True)
    catalog_keys = {c["class_key"] for c in load_disease_catalog()}
    saved: dict[str, list[Path]] = {}
    already_full: set[str] = set()
    seen_hashes: dict[str, set[str]] = {}

    for key in catalog_keys:
        cls_dir = CACHE_DIR / key
        if cls_dir.exists():
            imgs = sorted(p for p in cls_dir.glob("*.jpg") if p.stat().st_size > 256)
            if imgs:
                saved[key] = imgs[:max_per_class]
                seen_hashes[key] = {hashlib.md5(p.read_bytes()).hexdigest() for p in imgs}
                if len(imgs) >= max_per_class:
                    already_full.add(key)

    sem = asyncio.Semaphore(1)
    img_sem = asyncio.Semaphore(16)

    async def fetch_and_save(
        client: httpx.AsyncClient, class_key: str, idx: int, img_url: str
    ) -> Optional[Path]:
        cls_dir = CACHE_DIR / class_key
        cls_dir.mkdir(parents=True, exist_ok=True)
        out_path = cls_dir / f"{idx:03d}.jpg"
        while out_path.exists() and out_path.stat().st_size > 256:
            idx += 1
            out_path = cls_dir / f"{idx:03d}.jpg"
        async with img_sem:
            resp = await _get_with_retry(client, img_url, timeout=20.0, retries=3)
            if not resp or resp.status_code != 200 or not resp.content:
                return None
            try:
                img = Image.open(io.BytesIO(resp.content)).convert("RGB")
                img.thumbnail((320, 320), Image.Resampling.BILINEAR)
                buf = io.BytesIO()
                img.save(buf, format="JPEG", quality=92)
                raw_jpg = buf.getvalue()
                digest = hashlib.md5(raw_jpg).hexdigest()
                bucket = seen_hashes.setdefault(class_key, set())
                if digest in bucket:
                    return None
                bucket.add(digest)
                out_path.write_bytes(raw_jpg)
                return out_path
            except Exception:
                return None

    next_index: dict[str, int] = {}
    for key in catalog_keys:
        stems = [int(p.stem) for p in saved.get(key, []) if p.stem.isdigit()]
        next_index[key] = (max(stems) + 1) if stems else len(saved.get(key, []))

    # Direct CDN download from Woundrite/PlantDiseaseClasification labels.csv (bypasses /rows 429 limits)
    needed_woundrite = {k for k in WOUNDRITE_NAME_TO_CLASS_KEY.values() if k not in already_full}
    if needed_woundrite:
        try:
            labels_csv = hf_hub_download(
                "Woundrite/PlantDiseaseClasification",
                "labels.csv",
                repo_type="dataset",
            )
            grouped_urls: dict[str, list[str]] = {}
            with open(labels_csv, encoding="utf-8") as fh:
                for row in csv.DictReader(fh):
                    ck = WOUNDRITE_NAME_TO_CLASS_KEY.get(row.get("class_name", ""))
                    if not ck or ck in already_full or ck not in catalog_keys:
                        continue
                    rel_path = f"{row['split']}/{row['class_folder']}/{row['image_id']}.jpg"
                    url = f"https://huggingface.co/datasets/Woundrite/PlantDiseaseClasification/resolve/main/{quote(rel_path)}"
                    grouped_urls.setdefault(ck, []).append(url)

            rng = random.Random(42)
            async with httpx.AsyncClient(timeout=25.0, follow_redirects=True) as client:
                tasks = []
                task_keys = []
                for ck, urls in sorted(grouped_urls.items()):
                    rng.shuffle(urls)
                    need = max(0, max_per_class - len(saved.get(ck, [])))
                    pick = urls[: min(len(urls), need + 12)]
                    for u in pick:
                        idx_val = next_index[ck]
                        next_index[ck] += 1
                        tasks.append(fetch_and_save(client, ck, idx_val, u))
                        task_keys.append(ck)
                if tasks:
                    paths = await asyncio.gather(*tasks)
                    saved_now = 0
                    for ck, p in zip(task_keys, paths):
                        if p is not None:
                            if len(saved.get(ck, [])) < max_per_class:
                                saved.setdefault(ck, []).append(p)
                                saved_now += 1
                                if len(saved[ck]) >= max_per_class:
                                    already_full.add(ck)
                            else:
                                p.unlink(missing_ok=True)
                    print(f"  [ok] Woundrite/PlantDiseaseClasification (direct CDN): saved {saved_now} images", flush=True)
        except Exception as exc:
            print(f"  [skip] Woundrite direct index ({exc})", flush=True)

    for spec in DATASET_SPECS:
        needed = set(spec.label_map.values()) - already_full
        if not needed:
            continue
        async with httpx.AsyncClient(timeout=25.0, follow_redirects=True) as client:
            partial = await _gather_urls_for_spec(
                client, spec, max(max_per_class * 2, max_per_class + 20), already_full, sem
            )
            tasks = []
            task_keys = []
            for class_key, urls in sorted(partial.items()):
                if class_key not in catalog_keys:
                    continue
                existing_count = len(saved.get(class_key, []))
                need = max(0, max_per_class - existing_count)
                candidate_urls = urls[existing_count:] + urls[:existing_count]
                for u in candidate_urls[:need]:
                    idx_val = next_index[class_key]
                    next_index[class_key] += 1
                    tasks.append(fetch_and_save(client, class_key, idx_val, u))
                    task_keys.append(class_key)
            if tasks:
                paths = await asyncio.gather(*tasks)
                saved_now = 0
                for key, p in zip(task_keys, paths):
                    if p is not None and len(saved.get(key, [])) < max_per_class:
                        saved.setdefault(key, []).append(p)
                        saved_now += 1
                        if len(saved[key]) >= max_per_class:
                            already_full.add(key)
                print(f"    saved {saved_now} images immediately from {spec.repo_id}", flush=True)
        await asyncio.sleep(0.5)

    return saved


class CachedLeafDataset(Dataset):
    """PyTorch Dataset backed by RAM-cached multi-crop RGB leaf images."""

    def __init__(self, samples: list[tuple[Path, int]], transform: transforms.Compose) -> None:
        self.samples = [(Image.open(path).convert("RGB"), label) for path, label in samples]
        self.transform = transform

    def __len__(self) -> int:
        return len(self.samples)

    def __getitem__(self, idx: int) -> tuple[torch.Tensor, int]:
        img, label = self.samples[idx]
        return self.transform(img), label


def _build_base_model_with_plant_transfer(key_to_idx: dict[str, int], covered_indices: set[int]) -> nn.Module:
    """Initialize ResNet18 from PlantVillage fine-tuned checkpoint (or ImageNet backbone)."""
    model = models.resnet18(weights=models.ResNet18_Weights.DEFAULT)
    in_features = model.fc.in_features
    model.fc = nn.Linear(in_features, NUM_CLASSES)

    try:
        try:
            pv_ckpt_path = hf_hub_download(
                "BrandonFors/resnet18_plant_disease",
                "resnet18_plant_disease.pth",
                local_files_only=True,
            )
        except Exception:
            pv_ckpt_path = hf_hub_download(
                "BrandonFors/resnet18_plant_disease",
                "resnet18_plant_disease.pth",
            )
        pv_sd = torch.load(pv_ckpt_path, map_location="cpu", weights_only=True)
        if isinstance(pv_sd, dict) and "state_dict" in pv_sd:
            pv_sd = pv_sd["state_dict"]

        backbone_sd = {k: v for k, v in pv_sd.items() if not k.startswith("fc.")}
        model.load_state_dict(backbone_sd, strict=False)

        with torch.no_grad():
            nn.init.xavier_uniform_(model.fc.weight)
            model.fc.bias.fill_(-4.0)
            for idx in covered_indices:
                model.fc.bias[idx] = 0.0
            pv_w = pv_sd["fc.weight"]
            pv_b = pv_sd["fc.bias"]
            for pv_idx, class_key in PV_TO_CLASS_KEY.items():
                if class_key in key_to_idx:
                    target_idx = key_to_idx[class_key]
                    model.fc.weight[target_idx].copy_(pv_w[pv_idx])
                    model.fc.bias[target_idx].copy_(pv_b[pv_idx])
        print(f"Transferred PlantVillage backbone + {len(PV_TO_CLASS_KEY)} class heads from BrandonFors/resnet18_plant_disease.")
    except Exception as exc:
        print(f"Using ImageNet ResNet18 backbone fallback ({exc}).")
        with torch.no_grad():
            for idx in range(NUM_CLASSES):
                if idx not in covered_indices:
                    model.fc.bias[idx] = -4.0

    return model


def _evaluate(model: nn.Module, loader: DataLoader) -> tuple[float, float]:
    model.eval()
    correct_top1 = 0
    correct_top3 = 0
    total = 0
    with torch.no_grad():
        for xb, yb in loader:
            logits = model(xb)
            top3 = torch.topk(logits, k=3, dim=1).indices
            correct_top1 += int((top3[:, 0] == yb).sum().item())
            correct_top3 += int((top3 == yb.unsqueeze(1)).any(dim=1).sum().item())
            total += int(yb.size(0))
    if total == 0:
        return 0.0, 0.0
    return round(correct_top1 / total, 4), round(correct_top3 / total, 4)


def load_cached_only(max_per_class: int = 36) -> dict[str, list[Path]]:
    """Read already-cached multi-crop leaf images from dataset_cache without network calls."""
    catalog_keys = {c["class_key"] for c in load_disease_catalog()}
    saved: dict[str, list[Path]] = {}
    if not CACHE_DIR.exists():
        return saved
    for key in catalog_keys:
        cls_dir = CACHE_DIR / key
        if cls_dir.exists():
            imgs = sorted(p for p in cls_dir.glob("*.jpg") if p.stat().st_size > 256)
            if imgs:
                saved[key] = imgs[:max_per_class]
    return saved


def train_model(
    max_per_class: int = 36,
    epochs: int = 10,
    cached_only: bool = False,
) -> dict[str, Any]:
    """Download multi-crop dataset (or load cache), fine-tune ResNet18, and save checkpoint."""
    torch.set_num_threads(min(12, torch.get_num_threads() or 8))
    rng = random.Random(42)

    catalog = load_disease_catalog()
    key_to_idx = {c["class_key"]: int(c["class_index"]) for c in catalog}

    if cached_only:
        print(f"Loading cached multi-crop leaf dataset (up to {max_per_class} images/class)...", flush=True)
        saved_map = load_cached_only(max_per_class=max_per_class)
    else:
        print(f"Collecting multi-crop leaf dataset (up to {max_per_class} images/class)...", flush=True)
        saved_map = asyncio.run(download_balanced_dataset(max_per_class=max_per_class))

    train_samples: list[tuple[Path, int]] = []
    val_samples: list[tuple[Path, int]] = []
    covered_indices: set[int] = set()
    class_counts: dict[str, int] = {}

    for class_key, paths in sorted(saved_map.items()):
        if len(paths) < 4 or class_key not in key_to_idx:
            continue
        cls_idx = key_to_idx[class_key]
        covered_indices.add(cls_idx)
        shuffled = list(paths)
        rng.shuffle(shuffled)
        n_val = max(1, round(len(shuffled) * 0.2))
        val_samples.extend((p, cls_idx) for p in shuffled[:n_val])
        train_samples.extend((p, cls_idx) for p in shuffled[n_val:])
        class_counts[class_key] = len(shuffled)

    if not train_samples or not val_samples:
        raise RuntimeError("No training/validation images collected for ResNet18 fine-tuning.")

    print(
        f"Collected {len(train_samples)} train + {len(val_samples)} val images "
        f"across {len(covered_indices)}/{NUM_CLASSES} classes.",
        flush=True,
    )

    train_tf = transforms.Compose(
        [
            transforms.Resize((244, 244)),
            transforms.RandomResizedCrop(224, scale=(0.78, 1.0)),
            transforms.RandomHorizontalFlip(),
            transforms.RandomVerticalFlip(p=0.25),
            transforms.RandomRotation(20),
            transforms.ColorJitter(brightness=0.15, contrast=0.15, saturation=0.12),
            transforms.ToTensor(),
            transforms.Normalize(IMAGENET_MEAN, IMAGENET_STD),
        ]
    )
    val_tf = transforms.Compose(
        [
            transforms.Resize((224, 224)),
            transforms.ToTensor(),
            transforms.Normalize(IMAGENET_MEAN, IMAGENET_STD),
        ]
    )

    train_loader = DataLoader(
        CachedLeafDataset(train_samples, train_tf),
        batch_size=48,
        shuffle=True,
        num_workers=0,
    )
    val_loader = DataLoader(
        CachedLeafDataset(val_samples, val_tf),
        batch_size=48,
        shuffle=False,
        num_workers=0,
    )

    model = _build_base_model_with_plant_transfer(key_to_idx, covered_indices)
    init_top1, init_top3 = _evaluate(model, val_loader)
    print(f"Initial transferred validation accuracy: top1={init_top1:.2%}, top3={init_top3:.2%}", flush=True)

    loss_fn = nn.CrossEntropyLoss(label_smoothing=0.05)

    def _persist_best(sd: dict[str, torch.Tensor], top1_val: float, top3_val: float) -> dict[str, Any]:
        CKPT_DIR.mkdir(parents=True, exist_ok=True)
        torch.save(sd, CKPT_PATH)
        rep = {
            "base_initialization": "BrandonFors/resnet18_plant_disease + ImageNet",
            "datasets": ["Woundrite/PlantDiseaseClasification"] + [s.repo_id for s in DATASET_SPECS],
            "classes_total": NUM_CLASSES,
            "classes_trained": len(covered_indices),
            "train_images": len(train_samples),
            "val_images": len(val_samples),
            "val_top1_accuracy": top1_val,
            "val_top3_accuracy": top3_val,
            "class_sample_counts": class_counts,
            "checkpoint_path": str(CKPT_PATH),
        }
        REPORT_PATH.write_text(json.dumps(rep, indent=2, ensure_ascii=False), encoding="utf-8")
        return rep

    # Phase 1: Train layer4 + fc while keeping early leaf filters stable
    for name, param in model.named_parameters():
        param.requires_grad = name.startswith("layer4.") or name.startswith("fc.")

    phase1_epochs = min(3, epochs)
    opt1 = torch.optim.AdamW(
        [
            {"params": model.layer4.parameters(), "lr": 2.5e-4},
            {"params": model.fc.parameters(), "lr": 1.0e-3},
        ],
        weight_decay=1e-4,
    )

    best_top1 = init_top1
    best_top3 = init_top3
    best_sd = {k: v.clone() for k, v in model.state_dict().items()}
    report: dict[str, Any] = {}

    for ep in range(1, phase1_epochs + 1):
        model.train()
        running_loss = 0.0
        for xb, yb in train_loader:
            opt1.zero_grad()
            loss = loss_fn(model(xb), yb)
            loss.backward()
            opt1.step()
            running_loss += float(loss.item())
        top1, top3 = _evaluate(model, val_loader)
        print(f"[Phase 1 Ep {ep}/{phase1_epochs}] loss={running_loss/len(train_loader):.4f} val_top1={top1:.2%} val_top3={top3:.2%}", flush=True)
        if top1 > best_top1 or (top1 == best_top1 and top3 > best_top3):
            best_top1, best_top3 = top1, top3
            best_sd = {k: v.clone() for k, v in model.state_dict().items()}
            report = _persist_best(best_sd, best_top1, best_top3)

    # Phase 2: Restore best Phase 1 weights and unfreeze layer2 + layer3 + layer4 + fc
    remaining_epochs = max(0, epochs - phase1_epochs)
    if remaining_epochs > 0:
        model.load_state_dict(best_sd)
        for name, param in model.named_parameters():
            param.requires_grad = (
                name.startswith("layer2.")
                or name.startswith("layer3.")
                or name.startswith("layer4.")
                or name.startswith("fc.")
            )
        opt2 = torch.optim.AdamW(
            [
                {"params": model.layer2.parameters(), "lr": 4.0e-5},
                {"params": model.layer3.parameters(), "lr": 1.0e-4},
                {"params": model.layer4.parameters(), "lr": 1.8e-4},
                {"params": model.fc.parameters(), "lr": 4.0e-4},
            ],
            weight_decay=1e-4,
        )
        sched = torch.optim.lr_scheduler.CosineAnnealingLR(opt2, T_max=remaining_epochs)
        for ep in range(1, remaining_epochs + 1):
            model.train()
            running_loss = 0.0
            for xb, yb in train_loader:
                opt2.zero_grad()
                loss = loss_fn(model(xb), yb)
                loss.backward()
                opt2.step()
                running_loss += float(loss.item())
            sched.step()
            top1, top3 = _evaluate(model, val_loader)
            print(f"[Phase 2 Ep {ep}/{remaining_epochs}] loss={running_loss/len(train_loader):.4f} val_top1={top1:.2%} val_top3={top3:.2%}", flush=True)
            if top1 > best_top1 or (top1 == best_top1 and top3 > best_top3):
                best_top1, best_top3 = top1, top3
                best_sd = {k: v.clone() for k, v in model.state_dict().items()}
                report = _persist_best(best_sd, best_top1, best_top3)

    model.load_state_dict(best_sd)
    model.eval()
    if not report:
        report = _persist_best(best_sd, best_top1, best_top3)

    print(f"Saved fine-tuned checkpoint to {CKPT_PATH} (val_top1={best_top1:.2%}, val_top3={best_top3:.2%})", flush=True)
    return report


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Fine-tune ResNet18 on multi-crop leaf datasets.")
    parser.add_argument("--max-per-class", type=int, default=36)
    parser.add_argument("--epochs", type=int, default=8)
    parser.add_argument("--cached-only", action="store_true")
    parser.add_argument("--download-only", action="store_true")
    args = parser.parse_args()
    if args.download_only:
        res = asyncio.run(download_balanced_dataset(max_per_class=args.max_per_class))
        print(
            f"Download finished: {len(res)} classes populated, {sum(len(v) for v in res.values())} total images.",
            flush=True,
        )
    else:
        train_model(max_per_class=args.max_per_class, epochs=args.epochs, cached_only=args.cached_only)
