#!/usr/bin/env python3
"""VSR 桌面版推理 API 入口（产品边界层，实现复用 web/local_api）。"""
from __future__ import annotations

import runpy
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT))

if __name__ == "__main__":
    runpy.run_path(str(ROOT / "web" / "local_api.py"), run_name="__main__")
