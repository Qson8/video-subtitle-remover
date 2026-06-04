#!/usr/bin/env python3
"""VSR 桌面版 — 离线客户端启动器（与 web/ 在线产品并行）。"""
from __future__ import annotations

import mimetypes
import os
import socket
import subprocess
import sys
import threading
import time
import urllib.error
import urllib.request
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path
from urllib.parse import unquote, urlparse

ROOT = Path(__file__).resolve().parents[1]
DESKTOP_UI = ROOT / "desktop" / "ui"
SHARED_WEB = ROOT / "web" / "watermark-web"
API_ENTRY = ROOT / "desktop" / "api" / "server.py"
ICON_PATH = ROOT / "design" / "vsr.ico"
ICON_PNG = ROOT / "design" / "icon_1024.PNG"


def find_free_port() -> int:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as sock:
        sock.bind(("127.0.0.1", 0))
        return int(sock.getsockname()[1])


def python_executable() -> Path:
    venv_py = ROOT / ".venv" / "bin" / "python"
    if venv_py.is_file():
        return venv_py
    return Path(sys.executable)


def build_config_js(api_port: int, web_port: int) -> str:
    return "\n".join(
        [
            "// VSR Desktop — runtime config (do not commit)",
            f'window.WATERMARK_API_BASE = "http://127.0.0.1:{api_port}";',
            f'window.LOCAL_API_PORT = "{api_port}";',
            f'window.SITE_URL = "http://127.0.0.1:{web_port}";',
            'window.TURNSTILE_SITE_KEY = "";',
            "window.POLL_MAX_ATTEMPTS = 120;",
            "window.IS_OFFLINE_CLIENT = true;",
            'window.PRODUCT_MODE = "desktop";',
            'window.WEB_PRODUCT_URL = "";',
            "",
        ]
    )


def resolve_static_path(url_path: str) -> Path | None:
    clean = unquote(url_path.split("?", 1)[0]).lstrip("/")
    if not clean or clean == "index.html":
        return DESKTOP_UI / "index.html"
    desktop_file = (DESKTOP_UI / clean).resolve()
    if desktop_file.is_file() and str(desktop_file).startswith(str(DESKTOP_UI.resolve())):
        return desktop_file
    shared_file = (SHARED_WEB / clean).resolve()
    if shared_file.is_file() and str(shared_file).startswith(str(SHARED_WEB.resolve())):
        return shared_file
    return None


class DesktopHandler(BaseHTTPRequestHandler):
    api_port = 0
    web_port = 0

    def log_message(self, fmt, *args):
        pass

    def _cors(self):
        self.send_header("Access-Control-Allow-Origin", "*")

    def _send_bytes(self, code: int, body: bytes, content_type: str):
        self.send_response(code)
        self._cors()
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        path = urlparse(self.path).path
        if path == "/config.js":
            body = build_config_js(self.api_port, self.web_port).encode("utf-8")
            self._send_bytes(200, body, "application/javascript; charset=utf-8")
            return

        file_path = resolve_static_path(path)
        if not file_path or not file_path.is_file():
            self.send_error(404)
            return

        data = file_path.read_bytes()
        mime, _ = mimetypes.guess_type(str(file_path))
        self._send_bytes(200, data, mime or "application/octet-stream")


def start_web_server(port: int, api_port: int) -> HTTPServer:
    handler = type(
        "BoundDesktopHandler",
        (DesktopHandler,),
        {"api_port": api_port, "web_port": port},
    )
    server = HTTPServer(("127.0.0.1", port), handler)
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    return server


def start_api(port: int) -> subprocess.Popen:
    env = os.environ.copy()
    env["LOCAL_API_BIND"] = "127.0.0.1"
    env["LOCAL_API_PUBLIC_HOST"] = "127.0.0.1"
    env["LOCAL_API_PORT"] = str(port)
    env.setdefault("MPLCONFIGDIR", os.path.join(os.path.expanduser("~"), ".vsr-desktop", "mpl-cache"))
    os.makedirs(env["MPLCONFIGDIR"], exist_ok=True)
    return subprocess.Popen(
        [str(python_executable()), str(API_ENTRY)],
        cwd=str(ROOT),
        env=env,
    )


def wait_for_api(port: int, timeout: float = 180.0) -> bool:
    url = f"http://127.0.0.1:{port}/api/health"
    deadline = time.time() + timeout
    while time.time() < deadline:
        try:
            with urllib.request.urlopen(url, timeout=2) as resp:
                if resp.status == 200:
                    return True
        except (urllib.error.URLError, TimeoutError, OSError):
            pass
        time.sleep(0.4)
    return False


def _is_local_host(host: str | None) -> bool:
    return (host or "").lower() in ("127.0.0.1", "localhost", "::1", "")


def create_offline_web_view(web_port: int):
    """WebEngine 仅允许访问本机 UI，阻断一切外网请求。"""
    from PySide6.QtCore import QUrl
    from PySide6.QtWebEngineCore import QWebEnginePage, QWebEngineProfile, QWebEngineUrlRequestInterceptor
    from PySide6.QtWebEngineWidgets import QWebEngineView

    class OfflineInterceptor(QWebEngineUrlRequestInterceptor):
        def interceptRequest(self, info):
            if not _is_local_host(info.requestUrl().host()):
                info.block(True)

    class OfflinePage(QWebEnginePage):
        def acceptNavigationRequest(self, url, nav_type, is_main_frame):
            if is_main_frame and not _is_local_host(url.host()):
                return False
            return super().acceptNavigationRequest(url, nav_type, is_main_frame)

    profile = QWebEngineProfile.defaultProfile()
    profile.setHttpCacheType(QWebEngineProfile.HttpCacheType.MemoryHttpCache)
    profile.setUrlRequestInterceptor(OfflineInterceptor())

    view = QWebEngineView()
    view.setPage(OfflinePage(profile, view))
    view.setUrl(QUrl(f"http://127.0.0.1:{web_port}/"))
    return view


def run_qt_app(web_port: int, api_port: int) -> int:
    from PySide6 import QtCore, QtGui, QtWidgets

    app = QtWidgets.QApplication(sys.argv)
    app.setApplicationName("VSR Desktop")
    app.setOrganizationName("VSR")

    icon_path = ICON_PNG if ICON_PNG.is_file() else ICON_PATH
    splash = QtWidgets.QSplashScreen(
        QtGui.QPixmap(str(icon_path)) if icon_path.is_file() else QtGui.QPixmap(128, 128)
    )
    splash.showMessage(
        "正在启动本地 AI 引擎…\nStarting local AI engine…",
        QtCore.Qt.AlignmentFlag.AlignBottom | QtCore.Qt.AlignmentFlag.AlignHCenter,
        QtGui.QColor("#2563eb"),
    )
    splash.show()
    app.processEvents()

    if not wait_for_api(api_port):
        splash.close()
        QtWidgets.QMessageBox.critical(
            None,
            "启动失败 / Startup failed",
            "本地推理服务未能就绪。请确认依赖与模型权重已安装。\n"
            "Local inference service is not ready. Check dependencies and model files.",
        )
        return 1

    splash.finish(None)

    window = QtWidgets.QMainWindow()
    window.setWindowTitle("VSR 桌面版 · 图片去水印")
    if icon_path.is_file():
        window.setWindowIcon(QtGui.QIcon(str(icon_path)))

    view = create_offline_web_view(web_port)
    window.setCentralWidget(view)
    window.resize(1180, 860)
    window.show()

    return app.exec()


def main() -> int:
    if not DESKTOP_UI.is_dir() or not SHARED_WEB.is_dir():
        print("桌面版 UI 或共享资源目录缺失", file=sys.stderr)
        return 1

    api_port = find_free_port()
    web_port = find_free_port()
    while web_port == api_port:
        web_port = find_free_port()

    web_server = start_web_server(web_port, api_port)
    api_proc = start_api(api_port)

    exit_code = 0
    try:
        if api_proc.poll() is not None:
            print("推理服务启动失败", file=sys.stderr)
            return 1
        exit_code = run_qt_app(web_port, api_port)
    finally:
        web_server.shutdown()
        if api_proc.poll() is None:
            api_proc.terminate()
            try:
                api_proc.wait(timeout=5)
            except subprocess.TimeoutExpired:
                api_proc.kill()

    return exit_code


if __name__ == "__main__":
    raise SystemExit(main())
