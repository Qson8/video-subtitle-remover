#!/usr/bin/env python3
"""本地调试 API：直接调用 inpaint_core，无需 Cloudflare / Replicate。"""
from __future__ import annotations

import json
import os
import sys
import tempfile
import uuid
from http.server import BaseHTTPRequestHandler, HTTPServer
from urllib.parse import urlparse

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
WEB_MODEL = os.path.join(ROOT, "web", "watermark-model")
sys.path.insert(0, WEB_MODEL)
sys.path.insert(0, ROOT)


def _remove_watermark(input_path: str, output_path: str, areas: str, mode: str) -> str:
    """首次请求时再加载 torch / 模型，加快 API 启动。"""
    from inpaint_core import remove_watermark

    return remove_watermark(input_path, output_path, areas=areas, mode=mode)

# BIND：监听地址（可 0.0.0.0）；PUBLIC：返回给浏览器的可访问主机（勿用 0.0.0.0）
BIND_HOST = os.environ.get("LOCAL_API_BIND", os.environ.get("LOCAL_API_HOST", "0.0.0.0"))
PUBLIC_HOST = os.environ.get("LOCAL_API_PUBLIC_HOST", "127.0.0.1")
PORT = int(os.environ.get("LOCAL_API_PORT", "8787"))


def normalize_download(path_or_url: str | None) -> str | None:
    """统一为相对路径 /files/...，由前端按 WATERMARK_API_BASE 拼接。"""
    if not path_or_url:
        return path_or_url
    if path_or_url.startswith("/files/"):
        return path_or_url
    if "/files/" in path_or_url:
        return "/files/" + path_or_url.split("/files/", 1)[-1]
    return path_or_url
MAX_BYTES = 15 * 1024 * 1024
OUT_DIR = os.path.join(tempfile.gettempdir(), "vsr-watermark-local")
os.makedirs(OUT_DIR, exist_ok=True)


def cors_headers(origin: str | None = None) -> dict[str, str]:
    allow = origin or "*"
    return {
        "Access-Control-Allow-Origin": allow,
        "Access-Control-Allow-Methods": "GET,POST,OPTIONS",
        "Access-Control-Allow-Headers": "Content-Type",
        "Access-Control-Max-Age": "86400",
    }


def parse_multipart(body: bytes, boundary: bytes) -> dict:
    parts: dict[str, object] = {}
    for chunk in body.split(b"--" + boundary):
        if b"Content-Disposition" not in chunk:
            continue
        header_end = chunk.find(b"\r\n\r\n")
        if header_end < 0:
            continue
        header = chunk[:header_end].decode("utf-8", errors="ignore")
        data = chunk[header_end + 4 :].rstrip(b"\r\n")
        if 'name="' not in header:
            continue
        name = header.split('name="')[1].split('"')[0]
        if 'filename="' in header:
            parts[name] = data
        else:
            parts[name] = data.decode("utf-8", errors="ignore").strip()
    return parts


class Handler(BaseHTTPRequestHandler):
    def log_message(self, fmt, *args):
        print(f"[local-api] {self.address_string()} - {fmt % args}")

    def _origin(self) -> str | None:
        return self.headers.get("Origin")

    def _send_json(self, code: int, obj: dict):
        body = json.dumps(obj, ensure_ascii=False).encode("utf-8")
        self.send_response(code)
        for k, v in cors_headers(self._origin()).items():
            self.send_header(k, v)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.end_headers()
        self.wfile.write(body)

    def _send_file(self, path: str):
        with open(path, "rb") as f:
            data = f.read()
        self.send_response(200)
        for k, v in cors_headers(self._origin()).items():
            self.send_header(k, v)
        self.send_header("Content-Type", "image/png")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def do_OPTIONS(self):
        self.send_response(204)
        for k, v in cors_headers(self._origin()).items():
            self.send_header(k, v)
        self.end_headers()

    def do_GET(self):
        path = urlparse(self.path).path
        if path == "/api/health":
            self._send_json(
                200,
                {
                    "ok": True,
                    "mode": "local",
                    "turnstile": False,
                    "dailyLimit": 9999,
                    "remaining": 9999,
                },
            )
            return
        if path.startswith("/files/"):
            fname = path.split("/files/", 1)[-1]
            fpath = os.path.join(OUT_DIR, fname)
            if os.path.isfile(fpath):
                self._send_file(fpath)
                return
            self._send_json(404, {"error": "文件不存在"})
            return
        if path.startswith("/api/tasks/"):
            tid = path.rsplit("/", 1)[-1]
            meta_path = os.path.join(OUT_DIR, f"{tid}.json")
            if not os.path.isfile(meta_path):
                self._send_json(404, {"error": "任务不存在"})
                return
            with open(meta_path, encoding="utf-8") as f:
                meta = json.load(f)
            self._send_json(
                200,
                {
                    "taskId": tid,
                    "status": meta.get("status", "succeeded"),
                    "download": normalize_download(meta.get("download")),
                    "error": meta.get("error"),
                },
            )
            return
        self._send_json(404, {"error": "not found"})

    def do_POST(self):
        path = urlparse(self.path).path
        if path != "/api/remove":
            self._send_json(404, {"error": "not found"})
            return

        ctype = self.headers.get("Content-Type", "")
        if "multipart/form-data" not in ctype or "boundary=" not in ctype:
            self._send_json(400, {"error": "需要 multipart/form-data"})
            return

        length = int(self.headers.get("Content-Length", 0))
        if length > MAX_BYTES + 512 * 1024:
            self._send_json(400, {"error": "请求过大"})
            return

        boundary = ctype.split("boundary=")[-1].strip().encode()
        body = self.rfile.read(length)
        form = parse_multipart(body, boundary)

        img = form.get("img")
        if not isinstance(img, (bytes, bytearray)) or len(img) == 0:
            self._send_json(400, {"error": "请上传图片文件"})
            return
        if len(img) > MAX_BYTES:
            self._send_json(400, {"error": "图片不能超过 15MB"})
            return

        areas = str(form.get("areas") or "0.88,0.99,0.15,0.85")
        mode = str(form.get("mode") or "sttn-auto")
        if mode not in ("sttn-auto", "lama"):
            self._send_json(400, {"error": "mode 无效"})
            return

        task_id = uuid.uuid4().hex
        in_path = os.path.join(OUT_DIR, f"{task_id}_in.png")
        out_path = os.path.join(OUT_DIR, f"{task_id}_out.png")
        meta_path = os.path.join(OUT_DIR, f"{task_id}.json")

        with open(in_path, "wb") as f:
            f.write(img)

        try:
            print(f"[local-api] 处理 {task_id} mode={mode} areas={areas}")
            _remove_watermark(in_path, out_path, areas=areas, mode=mode)
            download = f"/files/{task_id}_out.png"
            with open(meta_path, "w", encoding="utf-8") as f:
                json.dump({"status": "succeeded", "download": download}, f)
            self._send_json(
                200,
                {
                    "success": True,
                    "taskId": task_id,
                    "status": "succeeded",
                    "download": download,
                    "remaining": 9998,
                },
            )
        except Exception as e:
            print(f"[local-api] 失败: {e}")
            with open(meta_path, "w", encoding="utf-8") as f:
                json.dump({"status": "failed", "error": str(e)}, f)
            self._send_json(500, {"error": str(e)})


def main():
    server = HTTPServer((BIND_HOST, PORT), Handler)
    print(f"本地 API 监听: {BIND_HOST}:{PORT}")
    print(f"浏览器访问: http://{PUBLIC_HOST}:{PORT}")
    print(f"健康检查: http://{PUBLIC_HOST}:{PORT}/api/health")
    print(f"输出目录: {OUT_DIR}")
    print("前端请指向此地址 (config.js → WATERMARK_API_BASE)")
    server.serve_forever()


if __name__ == "__main__":
    main()
