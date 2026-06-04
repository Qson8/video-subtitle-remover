#!/usr/bin/env python3
"""轻量去水印脚本，不依赖 GUI 库。"""
import argparse
import json
import os
import sys

import cv2
import numpy as np
import torch

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
sys.path.insert(0, os.path.join(ROOT, "web", "watermark-model"))
import bootstrap  # noqa: E402,F401 — 使用 config_lite，避免 GUI 依赖

from backend.inpaint.sttn_auto_inpaint import STTNInpaint
from backend.inpaint.lama_inpaint import LamaInpaint
from backend.tools.hardware_accelerator import HardwareAccelerator
from backend.tools.inpaint_tools import (
    create_mask,
    expand_faint_watermark_mask,
    sub_areas_to_mask_coords,
)

STTN_AUTO_MODEL = os.path.join(ROOT, "backend", "models", "sttn-auto", "infer_model.pth")


def areas_from_config(frame_h: int, frame_w: int, areas_str: str):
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


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("-i", "--input", required=True)
    parser.add_argument("-o", "--output", required=True)
    parser.add_argument("--areas", default=None, help="ymin,ymax,xmin,xmax 比例，分号分隔")
    parser.add_argument(
        "--mode", default="sttn-auto", choices=("sttn-auto", "lama"), help="修复算法"
    )
    args = parser.parse_args()

    cfg_path = os.path.join(ROOT, "config", "config.json")
    with open(cfg_path, encoding="utf-8") as f:
        cfg = json.load(f)
    areas_str = args.areas or cfg.get("Main", {}).get("SubtitleSelectionAreas", "0.88,0.99,0.15,0.85")

    frame = cv2.imdecode(np.fromfile(args.input, dtype=np.uint8), cv2.IMREAD_COLOR)
    if frame is None:
        raise SystemExit(f"无法读取: {args.input}")

    h, w = frame.shape[:2]
    sub_areas = areas_from_config(h, w, areas_str)
    if not sub_areas:
        sub_areas = [(0, h, 0, w)]

    mask = create_mask((h, w), sub_areas_to_mask_coords(sub_areas))
    mask = expand_faint_watermark_mask(frame, mask)

    hw = HardwareAccelerator.instance()
    hw.set_enabled(True)
    device = hw.device
    print(f"设备: {device}")
    print(f"算法: {args.mode}")
    print(f"选区: {sub_areas}")

    if args.mode == "lama":
        lama_path = os.path.join(ROOT, "backend", "models", "big-lama", "big-lama.pt")
        model = LamaInpaint(device, lama_path)
    else:
        model = STTNInpaint(device, STTN_AUTO_MODEL)
    result = model([frame], mask)[0]

    os.makedirs(os.path.dirname(os.path.abspath(args.output)) or ".", exist_ok=True)
    cv2.imencode(os.path.splitext(args.output)[1] or ".png", result)[1].tofile(args.output)
    print(f"已保存: {args.output}")


if __name__ == "__main__":
    main()
