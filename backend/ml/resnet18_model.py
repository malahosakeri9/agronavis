"""ResNet18 86-class plant disease classification model definition."""

from __future__ import annotations

from pathlib import Path
from typing import Optional

import torch
import torch.nn as nn
from torchvision import models

NUM_CLASSES = 86


def build_resnet18_86(
    num_classes: int = NUM_CLASSES,
    pretrained_backbone: bool = False,
    weights_path: Optional[str | Path] = None,
) -> nn.Module:
    """Create a ResNet18 model with an 86-class head and optionally load checkpoint weights."""
    weights = models.ResNet18_Weights.DEFAULT if pretrained_backbone else None
    model = models.resnet18(weights=weights)
    in_features = model.fc.in_features
    model.fc = nn.Linear(in_features, num_classes)

    if weights_path:
        ckpt = Path(weights_path)
        if ckpt.exists():
            state = torch.load(ckpt, map_location="cpu", weights_only=True)
            if isinstance(state, dict) and "state_dict" in state:
                state = state["state_dict"]
            model.load_state_dict(state, strict=False)
    else:
        # Deterministic initialization when checkpoint is not supplied
        gen = torch.Generator().manual_seed(42)
        nn.init.xavier_uniform_(model.fc.weight, generator=gen)
        nn.init.zeros_(model.fc.bias)

    model.eval()
    return model
