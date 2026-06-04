#!/usr/bin/env python3
"""命令行快速去水印（使用 config 中的选区与算法）。"""
import argparse
import multiprocessing
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
sys.path.insert(0, os.path.join(ROOT, "backend"))

from backend.config import config, tr, qconfig
from backend.main import SubtitleRemover
from backend.tools.constant import InpaintMode


def _areas_from_config(frame_h: int, frame_w: int):
    areas_str = config.subtitleSelectionAreas.value or ""
    sub_areas = []
    for area in areas_str.split(";"):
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
    multiprocessing.set_start_method("spawn", force=True)
    parser = argparse.ArgumentParser()
    parser.add_argument("-i", "--input", required=True, help="输入图片或视频路径")
    parser.add_argument("-o", "--output", default=None, help="输出路径（可选）")
    parser.add_argument(
        "--mode",
        default=None,
        help="算法：sttn-auto / lama / sttn-det 等，默认读 config",
    )
    args = parser.parse_args()

    if args.mode:
        mode = InpaintMode[args.mode.replace("-", "_").upper()]
        config.set(config.inpaintMode, mode)

    sr = SubtitleRemover(args.input, gui_mode=False)
    sub_areas = _areas_from_config(sr.frame_height, sr.frame_width)
    if sub_areas:
        sr.sub_areas = sub_areas
    if args.output:
        sr.video_out_path = os.path.abspath(args.output)
    print(f"输入: {args.input}")
    print(f"输出: {sr.video_out_path}")
    print(f"算法: {config.inpaintMode.value}")
    print(f"选区: {sr.sub_areas}")
    sr.run()
    print(f"完成: {sr.video_out_path}")


if __name__ == "__main__":
    main()
