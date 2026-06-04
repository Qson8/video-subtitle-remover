import os
import tempfile
import uuid

from cog import BasePredictor, Input, Path

from inpaint_core import remove_watermark


class Predictor(BasePredictor):
    def setup(self):
        """预加载 STTN 模型，降低首请求延迟。"""
        from inpaint_core import _get_sttn

        _get_sttn()

    def predict(
        self,
        image: Path = Input(description="待去水印图片"),
        areas: str = Input(
            description="去水印区域，相对坐标 ymin,ymax,xmin,xmax（0~1），多区域用分号分隔",
            default="0.88,0.99,0.15,0.85",
        ),
        mode: str = Input(
            description="修复算法：sttn-auto（推荐）或 lama",
            default="sttn-auto",
            choices=["sttn-auto", "lama"],
        ),
    ) -> Path:
        if mode not in ("sttn-auto", "lama"):
            raise ValueError("mode 必须是 sttn-auto 或 lama")

        out_path = os.path.join(tempfile.gettempdir(), f"{uuid.uuid4().hex}.png")
        remove_watermark(str(image), out_path, areas=areas, mode=mode)
        return Path(out_path)
