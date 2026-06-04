"""在导入 backend 前注入 config_lite，避免 qfluentwidgets 依赖。"""
import os
import sys
import types

_here = os.path.dirname(os.path.abspath(__file__))
_repo = os.path.abspath(os.path.join(_here, "..", ".."))
if _repo not in sys.path:
    sys.path.insert(0, _repo)

import backend.config_lite as config_lite

_mod = types.ModuleType("backend.config")
_mod.config = config_lite.config
_mod.tr = config_lite.tr
_mod.BASE_DIR = config_lite.__file__.replace("config_lite.py", "").rstrip("/") or "backend"
sys.modules["backend.config"] = _mod
