"""Export the 86-class ResNet18 model to ONNX and metadata JSON for offline PWA inference.

Usage (from backend/):
    python -m ml.export_onnx
"""

from __future__ import annotations

import argparse
import json
from pathlib import Path

import numpy as np
import onnxruntime as ort
import torch

from ml.class_labels import load_disease_catalog
from ml.resnet18_model import NUM_CLASSES, build_resnet18_86

ROOT = Path(__file__).resolve().parents[2]
DEFAULT_OUT_ONNX = ROOT / "frontend" / "public" / "models" / "resnet18_plant_86.onnx"
DEFAULT_OUT_META = ROOT / "frontend" / "public" / "models" / "resnet18_plant_86_meta.json"
DEFAULT_CKPT = Path(__file__).resolve().parent / "checkpoints" / "resnet18_plant_86.pth"


def export_model(
    output_onnx: Path = DEFAULT_OUT_ONNX,
    output_meta: Path = DEFAULT_OUT_META,
    weights_path: Path = DEFAULT_CKPT,
    use_pretrained_backbone: bool = False,
) -> dict:
    """Export ResNet18 (86 classes) to ONNX and write browser-ready metadata JSON."""
    output_onnx.parent.mkdir(parents=True, exist_ok=True)
    output_meta.parent.mkdir(parents=True, exist_ok=True)

    ckpt_arg = weights_path if weights_path.exists() else None
    model = build_resnet18_86(
        num_classes=NUM_CLASSES,
        pretrained_backbone=use_pretrained_backbone and ckpt_arg is None,
        weights_path=ckpt_arg,
    )

    dummy_input = torch.randn(1, 3, 224, 224, dtype=torch.float32)
    with torch.no_grad():
        pt_logits = model(dummy_input).numpy()

    torch.onnx.export(
        model,
        dummy_input,
        str(output_onnx),
        export_params=True,
        opset_version=17,
        do_constant_folding=True,
        input_names=["input"],
        output_names=["logits"],
        dynamic_axes={"input": {0: "batch_size"}, "logits": {0: "batch_size"}},
        dynamo=False,
    )

    # Verify numerical parity using onnxruntime
    sess = ort.InferenceSession(str(output_onnx), providers=["CPUExecutionProvider"])
    ort_logits = sess.run(["logits"], {"input": dummy_input.numpy()})[0]
    max_abs_diff = float(np.max(np.abs(pt_logits - ort_logits)))
    assert ort_logits.shape == (1, NUM_CLASSES), f"Unexpected ONNX output shape {ort_logits.shape}"

    catalog = load_disease_catalog()
    report_path = weights_path.parent / "training_report.json"
    training_summary = None
    if ckpt_arg is not None and report_path.exists():
        try:
            training_summary = json.loads(report_path.read_text(encoding="utf-8"))
        except Exception:
            training_summary = None

    meta = {
        "model_name": "resnet18_plant_86",
        "architecture": "ResNet18",
        "num_classes": len(catalog),
        "num_crops": len({c["crop_name"] for c in catalog}),
        "input_shape": [1, 3, 224, 224],
        "mean": [0.485, 0.456, 0.406],
        "std": [0.229, 0.224, 0.225],
        "weights_loaded_from_checkpoint": ckpt_arg is not None,
        "max_onnx_pytorch_diff": max_abs_diff,
        "training_summary": training_summary,
        "classes": catalog,
    }
    output_meta.write_text(json.dumps(meta, indent=2, ensure_ascii=False), encoding="utf-8")
    return {
        "onnx_path": str(output_onnx),
        "meta_path": str(output_meta),
        "size_mb": round(output_onnx.stat().st_size / (1024 * 1024), 2),
        "max_abs_diff": max_abs_diff,
    }


def main() -> None:
    parser = argparse.ArgumentParser(description="Export AgroNavis ResNet18 model to ONNX.")
    parser.add_argument("--weights", type=Path, default=DEFAULT_CKPT)
    parser.add_argument("--output", type=Path, default=DEFAULT_OUT_ONNX)
    parser.add_argument("--meta", type=Path, default=DEFAULT_OUT_META)
    parser.add_argument("--pretrained-backbone", action="store_true")
    args = parser.parse_args()

    result = export_model(
        output_onnx=args.output,
        output_meta=args.meta,
        weights_path=args.weights,
        use_pretrained_backbone=args.pretrained_backbone,
    )
    print(json.dumps(result, indent=2))


if __name__ == "__main__":
    main()
