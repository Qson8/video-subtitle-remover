"""轻量配置：供 Web / Replicate / CLI 脚本使用，不依赖 qfluentwidgets。"""
import configparser
from types import SimpleNamespace


class _ConfigItem:
    def __init__(self, value):
        self.value = value


class LiteConfig:
    subtitleAreaDeviationPixel = _ConfigItem(10)
    sttnNeighborStride = _ConfigItem(5)
    sttnReferenceLength = _ConfigItem(10)
    sttnMaxLoadNum = _ConfigItem(50)

    def getSttnMaxLoadNum(self):
        return max(
            self.sttnMaxLoadNum.value,
            self.sttnNeighborStride.value * self.sttnReferenceLength.value,
        )


config = LiteConfig()

tr = configparser.ConfigParser()
tr.read_string(
    """
[Main]
OnnxExectionProviderNotSupportedSkipped = Skipped unsupported ONNX provider: {0}
OnnxExecutionProviderDetected = ONNX provider: {0}
OnnxRuntimeNotInstall = onnxruntime is not installed
ReadImageFailed = Failed to read image: {0}
"""
)
