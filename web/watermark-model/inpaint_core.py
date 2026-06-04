"""图片去水印核心逻辑（无 GUI）。"""
import os
import sys

import bootstrap  # noqa: F401 — must run before backend imports

import cv2
import numpy as np
import torch

def _resolve_root() -> str:
    here = os.path.dirname(os.path.abspath(__file__))
    repo_root = os.path.abspath(os.path.join(here, "..", ".."))
    if os.path.isdir(os.path.join(repo_root, "backend", "models")):
        return repo_root
    if os.path.isdir(os.path.join(here, "models")):
        return here
    return repo_root


ROOT = _resolve_root()
if ROOT not in sys.path:
    sys.path.insert(0, ROOT)

from backend.inpaint.lama_inpaint import LamaInpaint
from backend.inpaint.sttn_auto_inpaint import STTNInpaint
from backend.tools.inpaint_tools import (
    create_mask,
    expand_faint_watermark_mask,
    sub_areas_to_mask_coords,
)


def _model_path(*parts: str) -> str:
    bundled = os.path.join(ROOT, "models", *parts)
    if os.path.isfile(bundled):
        return bundled
    return os.path.join(ROOT, "backend", "models", *parts)


STTN_MODEL = _model_path("sttn-auto", "infer_model.pth")
LAMA_MODEL = _model_path("big-lama", "big-lama.pt")

_sttn = None
_lama = None
_device = None


def _get_device():
    global _device
    if _device is None:
        _device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
    return _device


def _get_sttn():
    global _sttn
    if _sttn is None:
        _sttn = STTNInpaint(_get_device(), STTN_MODEL)
    return _sttn


def _get_lama():
    global _lama
    if _lama is None:
        _lama = LamaInpaint(_get_device(), LAMA_MODEL)
    return _lama


def areas_from_ratios(frame_h: int, frame_w: int, areas_str: str):
    sub_areas = []
    for area in (areas_str or "").split(";"):
        area = area.strip()
        if not area:
            continue
        ymin_r, ymax_r, xmin_r, xmax_r = map(float, area.split(","))
        sub_areas.append(
            (
                int(ymin_r * frame_h),
                int(ymax_r * frame_h),
                int(xmin_r * frame_w),
                int(xmax_r * frame_w),
            )
        )
    return sub_areas


def remove_watermark(
    input_path: str,
    output_path: str,
    areas: str = "0.88,0.99,0.15,0.85",
    mode: str = "sttn-auto",
) -> str:
    frame = cv2.imdecode(np.fromfile(input_path, dtype=np.uint8), cv2.IMREAD_COLOR)
    if frame is None:
        raise ValueError(f"无法读取图片: {input_path}")

    h, w = frame.shape[:2]
    sub_areas = areas_from_ratios(h, w, areas)
    if not sub_areas:
        sub_areas = [(0, h, 0, w)]

    mask = create_mask((h, w), sub_areas_to_mask_coords(sub_areas))
    mask = expand_faint_watermark_mask(frame, mask)

    if mode == "lama":
        result = _get_lama()([frame], mask)[0]
    else:
        result = _get_sttn()([frame], mask)[0]

    ext = os.path.splitext(output_path)[1] or ".png"
    os.makedirs(os.path.dirname(os.path.abspath(output_path)) or ".", exist_ok=True)
    cv2.imencode(ext, result)[1].tofile(output_path)
    return output_path
