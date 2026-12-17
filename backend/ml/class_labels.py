"""Class label loader for the 86-class, 19-crop plant disease classifier."""

from __future__ import annotations

import json
from functools import lru_cache
from pathlib import Path
from typing import Any

DATA_PATH = Path(__file__).resolve().parents[1] / "app" / "data" / "diseases_86.json"


@lru_cache(maxsize=1)
def load_disease_catalog() -> list[dict[str, Any]]:
    """Load the ordered 86-class disease catalog."""
    raw = json.loads(DATA_PATH.read_text(encoding="utf-8"))
    return sorted(raw, key=lambda item: int(item["class_index"]))


def get_class_keys() -> list[str]:
    """Return ordered list of 86 class keys."""
    return [item["class_key"] for item in load_disease_catalog()]


def get_disease_by_index(class_index: int) -> dict[str, Any]:
    """Fetch disease metadata by class index (0..85)."""
    catalog = load_disease_catalog()
    if 0 <= class_index < len(catalog):
        return catalog[class_index]
    raise IndexError(f"Class index {class_index} out of range (0..{len(catalog) - 1})")
