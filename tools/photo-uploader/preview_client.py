"""Restricted client for the existing news-image preview endpoint.
No news-table writes; no browser or third-party dependencies.
"""
import argparse
import json
import os
from pathlib import Path
import urllib.request
import urllib.error
import uuid

URL = "https://aikxbgixitaaatkmcols.supabase.co/functions/v1/retrophone-news-image-preview"
LIMIT = 5 * 1024 * 1024

def image_type(data):
    if not 1024 <= len(data) <= LIMIT:
        raise ValueError("Image size outside preview limits")
    if data.startswith(b"\x89PNG\r\n\x1a\n"):
        return "image/png"
    if data.startswith(b"\xff\xd8\xff"):
        return "image/jpeg"
    if data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return "image/webp"
    raise ValueError("Unsupported image signature")

def build_request(data, jwt, token, upload=False):
    mime = image_type(data)
    if not jwt or not token or any(c in jwt + token for c in "\r\n"):
        raise ValueError("Authorized JWT and news token are required")
    boundary = uuid.uuid4().hex
    prefix = (
        f"--{boundary}\r\nContent-Disposition: form-data; name=\"upload\"\r\n\r\n"
        f"{str(upload).lower()}\r\n--{boundary}\r\n"
        f"Content-Disposition: form-data; name=\"image\"; filename=\"preview\"\r\n"
        f"Content-Type: {mime}\r\n\r\n"
    ).encode()
    body = prefix + data + f"\r\n--{boundary}--\r\n".encode()
    return urllib.request.Request(URL, data=body, method="POST", headers={
        "Authorization": "Bearer " + jwt, "x-retro-news-token": token,
        "Content-Type": "multipart/form-data; boundary=" + boundary
    })

class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None

def submit(data, jwt, token, upload=False):
    request = build_request(data, jwt, token, upload)
    try:
        with urllib.request.build_opener(NoRedirect()).open(request, timeout=30) as response:
            result = json.loads(response.read(65536))
    except urllib.error.HTTPError as exc:
        raise RuntimeError(f"Preview HTTP {exc.code}") from None
    expected = "preview_upload" if upload else "validation_only"
    if result.get("ok") is not True or result.get("mode") != expected:
        raise RuntimeError("Preview result did not confirm requested operation")
    if upload and not str(result.get("path", "")).startswith("preview/"):
        raise RuntimeError("Unexpected preview object path")
    return {k: result[k] for k in ("ok", "mode", "path", "size", "format") if k in result}

def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("image", type=Path)
    parser.add_argument("--preview-upload", action="store_true")
    args = parser.parse_args()
    if args.image.stat().st_size > LIMIT:
        raise SystemExit("Image too large")
    try:
        result = submit(args.image.read_bytes(), os.environ.get("RETRO_NEWS_PREVIEW_JWT", ""),
                        os.environ.get("RETRO_NEWS_PUBLISH_TOKEN", ""), args.preview_upload)
        print(json.dumps(result))
    except (ValueError, RuntimeError, OSError) as exc:
        raise SystemExit(str(exc)) from None

if __name__ == "__main__":
    main()
