"""6-Stage Crop Disease Detection Pipeline (CLIP ViT-B/32 + ResNet18 86-Class)."""

from __future__ import annotations

import io
import json
from pathlib import Path
from typing import Any, Optional

import numpy as np
from PIL import Image, ImageStat

from app.config import Settings, get_settings
from ml.class_labels import get_disease_by_index, load_disease_catalog

NUM_CLASSES = 86
IMAGENET_MEAN = np.array([0.485, 0.456, 0.406], dtype=np.float32)
IMAGENET_STD = np.array([0.229, 0.224, 0.225], dtype=np.float32)

CLIP_PROMPTS: list[tuple[str, bool]] = [
    ("a close-up photograph of a plant leaf or agricultural crop", True),
    ("a photograph of a person, human face, or animal", False),
    ("a photograph of an indoor object, vehicle, building, or text screen", False),
    ("an empty sky, blank wall, or blurry non-plant background", False),
]

LOW_CONFIDENCE_THRESHOLD = 0.65


class CropDiseasePipeline:
    """Encapsulates the 6-stage disease detection pipeline."""

    def __init__(self, settings: Optional[Settings] = None) -> None:
        self.settings = settings or get_settings()
        self._clip_model = None
        self._clip_processor = None
        self._clip_load_failed = False
        self._resnet_model = None
        self._ort_session = None

    def _ensure_clip(self) -> tuple[Any, Any] | tuple[None, None]:
        if not self.settings.enable_clip_gate:
            self._clip_load_failed = True
            return None, None
        if self._clip_model is not None and self._clip_processor is not None:
            return self._clip_model, self._clip_processor
        if self._clip_load_failed:
            return None, None
        try:
            import os
            from transformers import CLIPModel, CLIPProcessor

            # First check local Hugging Face cache instantaneously
            try:
                self._clip_processor = CLIPProcessor.from_pretrained(
                    self.settings.clip_model_id, local_files_only=True
                )
                self._clip_model = CLIPModel.from_pretrained(
                    self.settings.clip_model_id, local_files_only=True
                )
                self._clip_model.eval()
                return self._clip_model, self._clip_processor
            except Exception:
                if os.environ.get("HF_HUB_OFFLINE", "").lower() in ("1", "true"):
                    self._clip_load_failed = True
                    return None, None

            self._clip_processor = CLIPProcessor.from_pretrained(self.settings.clip_model_id)
            self._clip_model = CLIPModel.from_pretrained(self.settings.clip_model_id)
            self._clip_model.eval()
            return self._clip_model, self._clip_processor
        except Exception:
            self._clip_load_failed = True
            return None, None

    def _resolve_onnx_path(self) -> Optional[Path]:
        candidates = [
            (self.settings.backend_root / self.settings.onnx_model_path).resolve(),
            (self.settings.backend_root / "ml" / "models" / "resnet18_plant_86.onnx").resolve(),
            (self.settings.backend_root.parent / "frontend" / "public" / "models" / "resnet18_plant_86.onnx").resolve(),
        ]
        for candidate in candidates:
            if candidate.exists():
                return candidate
        return None

    def _ensure_classifier(self) -> None:
        if self._resnet_model is not None or self._ort_session is not None:
            return

        onnx_path = self._resolve_onnx_path()
        weights_path = (self.settings.backend_root / self.settings.resnet_weights_path).resolve()

        if onnx_path is not None and (self.settings.prefer_onnx or not weights_path.exists()):
            try:
                import onnxruntime as ort

                self._ort_session = ort.InferenceSession(
                    str(onnx_path), providers=["CPUExecutionProvider"]
                )
                return
            except Exception:
                pass

        try:
            from ml.resnet18_model import build_resnet18_86

            if weights_path.exists() or onnx_path is None:
                self._resnet_model = build_resnet18_86(
                    num_classes=NUM_CLASSES,
                    pretrained_backbone=False,
                    weights_path=weights_path if weights_path.exists() else None,
                )
                return
        except Exception:
            pass

        if onnx_path is not None:
            import onnxruntime as ort

            self._ort_session = ort.InferenceSession(
                str(onnx_path), providers=["CPUExecutionProvider"]
            )
        else:
            from ml.resnet18_model import build_resnet18_86

            self._resnet_model = build_resnet18_86(num_classes=NUM_CLASSES, pretrained_backbone=False)

    def check_plant_scope(self, image: Image.Image) -> dict[str, Any]:
        """Stage 3: CLIP ViT-B/32 4-prompt out-of-scope filter (reject non-plant > 0.85 or dominant human/non-plant)."""
        model, processor = self._ensure_clip()
        if model is not None and processor is not None:
            import torch

            texts = [prompt for prompt, _ in CLIP_PROMPTS]
            inputs = processor(text=texts, images=image, return_tensors="pt", padding=True)
            with torch.no_grad():
                outputs = model(**inputs)
                probs = outputs.logits_per_image.softmax(dim=1).squeeze(0).tolist()
            scores = {
                text: round(float(prob), 4)
                for (text, _), prob in zip(CLIP_PROMPTS, probs)
            }
            plant_score = float(probs[0])
            person_score = float(probs[1])
            non_plant_max = max(float(p) for p in probs[1:])
            non_plant_total = sum(float(p) for p in probs[1:])
            threshold = self.settings.clip_non_plant_threshold
            rejected = (
                non_plant_max > threshold
                or non_plant_total > threshold
                or (person_score > 0.45 and person_score > plant_score)
            )
            return {
                "method": "clip_vit_b32",
                "plant_score": round(plant_score, 4),
                "non_plant_max_score": round(non_plant_max, 4),
                "non_plant_total_score": round(non_plant_total, 4),
                "rejected": rejected,
                "prompt_scores": scores,
            }

        # Lightweight color/texture/skin-tone heuristic fallback if CLIP weights aren't loaded
        small = image.convert("RGB").resize((128, 128), Image.Resampling.BILINEAR)
        arr = np.asarray(small, dtype=np.float32)
        r, g, b = arr[:, :, 0], arr[:, :, 1], arr[:, :, 2]
        std_sum = float(np.std(r) + np.std(g) + np.std(b))
        is_flat_blank = std_sum < 9.0

        green_mask = (g > r * 0.96) & (g > b * 1.04) & ((2.0 * g - r - b) > 12.0)
        amber_mask = (~green_mask) & (g > b * 1.05) & (r > 60) & (r >= b * 1.12) & ((r - b) > 18.0)
        skin_mask = (r > 95) & (g > 40) & (b > 20) & (r > g) & (r > b) & ((r - g) > 12) & ((r - b) > 20)
        green_ratio = float(np.mean(green_mask))
        foliage_score = float(green_ratio + np.mean(amber_mask) * 0.65)
        skin_ratio = float(np.mean(skin_mask))

        if is_flat_blank:
            plant_score = 0.05
            non_plant_max = 0.91
            non_plant_total = 0.95
        elif skin_ratio > 0.12 and skin_ratio > green_ratio * 1.5:
            plant_score = 0.06
            non_plant_max = 0.89
            non_plant_total = 0.94
        elif green_ratio >= 0.015 or foliage_score >= 0.06:
            plant_score = min(0.95, 0.55 + foliage_score * 0.6)
            non_plant_max = 0.08
            non_plant_total = 0.14
        else:
            plant_score = 0.12
            non_plant_max = 0.86
            non_plant_total = 0.88

        rejected = non_plant_max > self.settings.clip_non_plant_threshold or non_plant_total > self.settings.clip_non_plant_threshold
        return {
            "method": "heuristic_fallback",
            "plant_score": round(plant_score, 4),
            "non_plant_max_score": round(non_plant_max, 4),
            "non_plant_total_score": round(non_plant_total, 4),
            "rejected": rejected,
            "prompt_scores": {
                CLIP_PROMPTS[0][0]: round(plant_score, 4),
                CLIP_PROMPTS[1][0]: round(non_plant_max if skin_ratio > 0.12 else (1.0 - plant_score) * 0.35, 4),
                CLIP_PROMPTS[2][0]: round((1.0 - plant_score) * 0.35, 4),
                CLIP_PROMPTS[3][0]: round(non_plant_max if is_flat_blank else (1.0 - plant_score) * 0.30, 4),
            },
        }

    def preprocess_image(self, image: Image.Image) -> np.ndarray:
        """Stage 4: Resize to 224x224 and normalize using ImageNet mean & std."""
        resized = image.convert("RGB").resize((224, 224), Image.Resampling.BILINEAR)
        arr = np.asarray(resized, dtype=np.float32) / 255.0
        normalized = (arr - IMAGENET_MEAN) / IMAGENET_STD
        # HWC -> NCHW
        chw = np.transpose(normalized, (2, 0, 1))
        return np.expand_dims(chw, axis=0).astype(np.float32)

    def classify(self, tensor: np.ndarray) -> np.ndarray:
        """Stage 5: Run ResNet18 (86 classes) + softmax."""
        self._ensure_classifier()
        if self._resnet_model is not None:
            import torch

            with torch.no_grad():
                logits = self._resnet_model(torch.from_numpy(tensor)).numpy()[0]
        elif self._ort_session is not None:
            logits = self._ort_session.run(["logits"], {"input": tensor})[0][0]
        else:
            raise RuntimeError("No ResNet18 classifier runtime available.")

        shifted = logits - np.max(logits)
        exp = np.exp(shifted)
        return (exp / np.sum(exp)).astype(np.float32)

    def run_pipeline(
        self,
        image_bytes: bytes,
        inference_mode: str = "online",
    ) -> dict[str, Any]:
        """Execute stages 1-6 on uploaded crop image bytes."""
        try:
            image = Image.open(io.BytesIO(image_bytes)).convert("RGB")
        except Exception as exc:
            raise ValueError("Invalid or unreadable image file.") from exc

        # Stage 3: Out-of-scope CLIP filter
        scope = self.check_plant_scope(image)
        if scope["rejected"]:
            score_val = max(
                float(scope.get("non_plant_max_score", 0.0)),
                float(scope.get("non_plant_total_score", 0.0)),
            )
            return {
                "status": "rejected",
                "error_code": "NO_CROP_FOUND",
                "message": "No Crop Found",
                "detail": (
                    "Stage 3 visual screening detected a non-plant subject (human, object, or background) "
                    f"with non-plant confidence {score_val:.1%}. Please capture a clear close-up of a crop leaf."
                ),
                "clip_check": scope,
                "inference_mode": inference_mode,
                "pipeline_stages": [
                    {"stage": 1, "name": "Image Capture", "status": "completed"},
                    {"stage": 2, "name": "Mode Selection", "status": "completed"},
                    {"stage": 3, "name": "CLIP Plant Check", "status": "rejected"},
                    {"stage": 4, "name": "224x224 Preprocessing", "status": "skipped"},
                    {"stage": 5, "name": "ResNet18 Classification", "status": "skipped"},
                    {"stage": 6, "name": "Advice & Storage", "status": "skipped"},
                ],
            }

        # Stage 4: 224x224 ImageNet normalization
        tensor = self.preprocess_image(image)

        # Stage 5: ResNet18 86-class softmax
        probs = self.classify(tensor)
        top_indices = np.argsort(probs)[::-1][:3]
        best_idx = int(top_indices[0])
        best_conf = float(probs[best_idx])
        disease = get_disease_by_index(best_idx)

        top_predictions = []
        for idx in top_indices:
            item = get_disease_by_index(int(idx))
            top_predictions.append(
                {
                    "class_index": int(idx),
                    "class_key": item["class_key"],
                    "crop_name": item["crop_name"],
                    "disease_name": item["disease_name"],
                    "confidence": round(float(probs[int(idx)]), 4),
                }
            )

        # Stage 6: Advice & low-confidence advisory
        low_confidence_warning = best_conf < LOW_CONFIDENCE_THRESHOLD
        confidence_notice = (
            "Low confidence score detected. Neural network softmax outputs can be overconfident on ambiguous "
            "or out-of-distribution leaf photos. Please retake the photo in bright natural daylight with the "
            "affected leaf centered, or consult an agronomist / community forum before applying chemicals."
            if low_confidence_warning
            else "Softmax probability reflects relative confidence among the 86 trained plant classes and is intended as a decision aid."
        )

        weights_ckpt = (self.settings.backend_root / self.settings.resnet_weights_path).resolve()
        return {
            "status": "diagnosed",
            "message": f"{disease['crop_name']} — {disease['disease_name']}",
            "inference_mode": inference_mode,
            "weights_trained_checkpoint": weights_ckpt.exists() or self._ort_session is not None,
            "clip_check": scope,
            "preprocessing": {
                "target_size": [224, 224],
                "mean": [0.485, 0.456, 0.406],
                "std": [0.229, 0.224, 0.225],
                "tensor_shape": list(tensor.shape),
            },
            "prediction": {
                "class_index": best_idx,
                "class_key": disease["class_key"],
                "crop_name": disease["crop_name"],
                "disease_name": disease["disease_name"],
                "is_healthy": disease["is_healthy"],
                "severity": disease["severity"],
                "pathogen_type": disease["pathogen_type"],
                "confidence": round(best_conf, 4),
                "low_confidence_warning": low_confidence_warning,
                "confidence_notice": confidence_notice,
                "top_predictions": top_predictions,
            },
            "advisory": {
                "symptoms": disease["symptoms"],
                "treatment": disease["treatment"],
                "prevention": disease["prevention"],
                "organic_remedy": disease["organic_remedy"],
                "chemical_remedy": disease["chemical_remedy"],
                "disclaimer": (
                    "AI diagnosis covers only 86 trained classes across 19 crops. "
                    "Verify with a local agricultural officer before high-dose chemical application."
                ),
            },
            "pipeline_stages": [
                {"stage": 1, "name": "Image Capture", "status": "completed"},
                {"stage": 2, "name": "Mode Selection", "status": "completed"},
                {"stage": 3, "name": "CLIP Plant Check", "status": "passed"},
                {"stage": 4, "name": "224x224 Preprocessing", "status": "completed"},
                {"stage": 5, "name": "ResNet18 Classification", "status": "completed"},
                {"stage": 6, "name": "Advice & Storage", "status": "completed"},
            ],
        }


_pipeline_instance: Optional[CropDiseasePipeline] = None


def get_pipeline() -> CropDiseasePipeline:
    global _pipeline_instance
    if _pipeline_instance is None:
        _pipeline_instance = CropDiseasePipeline()
    return _pipeline_instance
