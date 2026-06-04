import os
import platform
import shutil
import stat
import subprocess

from .common_tools import merge_big_file_if_not_exists
from backend.config import BASE_DIR


class FFmpegCLI:
    """
    进程管理器类，用于管理子进程的生命周期
    使用弱引用避免内存泄漏
    """
    _instance = None

    @classmethod
    def instance(cls):
        """单例模式获取实例"""
        if cls._instance is None:
            cls._instance = FFmpegCLI()
        return cls._instance

    def __init__(self):
        self._resolved_path = None

    @staticmethod
    def _ffmpeg_works(path):
        if not path or not os.path.isfile(path):
            return False
        try:
            result = subprocess.run(
                [path, '-version'],
                stdin=subprocess.DEVNULL,
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL,
                timeout=15,
            )
            return result.returncode == 0
        except (OSError, subprocess.TimeoutExpired):
            return False

    def _bundled_ffmpeg_path(self):
        system = platform.system()
        if system == 'Windows':
            ffmpeg_dir = os.path.join(BASE_DIR, 'ffmpeg', 'win_x64')
            merge_big_file_if_not_exists(ffmpeg_dir, 'ffmpeg.exe')
            return os.path.join(ffmpeg_dir, 'ffmpeg.exe')
        if system == 'Linux':
            return os.path.join(BASE_DIR, 'ffmpeg', 'linux_x64', 'ffmpeg')
        return os.path.join(BASE_DIR, 'ffmpeg', 'macos', 'ffmpeg')

    def _resolve_ffmpeg_path(self):
        bundled = self._bundled_ffmpeg_path()
        system_ffmpeg = shutil.which('ffmpeg')
        host_arch = platform.machine().lower()
        prefer_system = host_arch in ('arm64', 'aarch64')

        candidates = []
        if prefer_system and system_ffmpeg:
            candidates.append(system_ffmpeg)
        if os.path.isfile(bundled):
            candidates.append(bundled)
        if system_ffmpeg and system_ffmpeg not in candidates:
            candidates.append(system_ffmpeg)

        for candidate in candidates:
            if self._ffmpeg_works(candidate):
                return candidate
        return bundled if os.path.isfile(bundled) else (system_ffmpeg or bundled)

    @property
    def ffmpeg_path(self):
        if self._resolved_path is None:
            self._resolved_path = self._resolve_ffmpeg_path()
            if self._resolved_path.startswith(os.path.join(BASE_DIR, 'ffmpeg')):
                os.chmod(self._resolved_path, stat.S_IRWXU + stat.S_IRWXG + stat.S_IRWXO)
        return self._resolved_path

    @staticmethod
    def run(command, timeout=600):
        subprocess.run(
            command,
            stdin=subprocess.DEVNULL,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.PIPE,
            check=True,
            timeout=timeout,
        )
