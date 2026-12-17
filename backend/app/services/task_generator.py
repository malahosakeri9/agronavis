"""Auto-generate agronomic crop task timelines from sowing date."""

from __future__ import annotations

from datetime import date, timedelta
from typing import Any, Optional

from app.services.soil_fertilizer import get_crop_baseline


def generate_crop_tasks(
    farm_id: str,
    crop_name: str,
    sowing_date: date,
    crop_id: Optional[str] = None,
) -> list[dict[str, Any]]:
    """Build sowing, irrigation, fertilizer, scouting, and harvesting schedule."""
    baseline = get_crop_baseline(crop_name)
    duration = int(baseline.get("duration_days", 120))
    crop_label = baseline.get("crop_name", crop_name)

    stages = [
        (
            0,
            "sowing",
            "high",
            f"Seedbed prep, seed treatment & sowing ({crop_label})",
            "Incorporate basal SSP/MOP/compost, treat seeds with Trichoderma/biofertilizer, and sow at recommended spacing.",
        ),
        (
            max(12, int(duration * 0.14)),
            "irrigation",
            "high",
            f"First critical irrigation & thinning ({crop_label})",
            "Provide light uniform irrigation at crown root / early establishment stage and gap-fill missing hills.",
        ),
        (
            max(22, int(duration * 0.24)),
            "fertilizer",
            "high",
            f"First split Urea top-dressing & weeding ({crop_label})",
            "Weed inter-rows before applying first top-dress Urea split when soil moisture is adequate.",
        ),
        (
            max(35, int(duration * 0.36)),
            "scouting",
            "medium",
            f"Vegetative pest & foliar disease scouting ({crop_label})",
            "Inspect lower and upper leaf surfaces with CropScan for early blight, rust, or sucking pests.",
        ),
        (
            max(48, int(duration * 0.48)),
            "fertilizer",
            "medium",
            f"Pre-flowering Urea + Potash booster ({crop_label})",
            "Apply final nitrogen/potash split prior to flowering or panicle initiation to support grain/fruit set.",
        ),
        (
            max(65, int(duration * 0.62)),
            "irrigation",
            "high",
            f"Flowering / pod-fill moisture check ({crop_label})",
            "Avoid moisture stress during reproductive flowering and early grain/fruit development.",
        ),
        (
            max(78, int(duration * 0.75)),
            "scouting",
            "medium",
            f"Late-season disease & boll/panicle check ({crop_label})",
            "Scout for late-stage fungal spots and check weather window before any protective sprays.",
        ),
        (
            duration,
            "harvesting",
            "high",
            f"Physiological maturity check & harvest ({crop_label})",
            "Stop irrigation 10-14 days before harvest (where applicable), harvest at optimal moisture, and dry safely.",
        ),
    ]

    tasks = []
    for offset_days, task_type, priority, title, description in stages:
        due = sowing_date + timedelta(days=offset_days)
        tasks.append(
            {
                "farm_id": farm_id,
                "crop_id": crop_id,
                "title": title,
                "task_type": task_type,
                "due_date": due.isoformat(),
                "status": "pending",
                "priority": priority,
                "description": description,
            }
        )
    return tasks
