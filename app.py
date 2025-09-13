import os
import json
import time
from pathlib import Path
from typing import Dict, Any, List, Optional
from flask import Flask, render_template, request, jsonify, redirect, abort
import requests
from yt_dlp import YoutubeDL

BASE_DIR = Path(__file__).resolve().parent
DATA_DIR = BASE_DIR / "data"
LIBRARY_PATH = DATA_DIR / "library.json"

app = Flask(__name__)

# Ensure data dir and files
DATA_DIR.mkdir(parents=True, exist_ok=True)
if not LIBRARY_PATH.exists():
    LIBRARY_PATH.write_text("[]", encoding="utf-8")

FIXED_YOUTUBE_API_KEY = (os.environ.get("YOUTUBE_API_KEY", "").strip()
                         or "AIzaSyBnEIx2846v9O_VVm4Z1XxNDAz03gh4ToU")

def load_json(path: Path):
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except Exception:
        return []

def save_json(path: Path, data: Any):
    path.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")

def get_api_key() -> str:
    return FIXED_YOUTUBE_API_KEY

def set_api_key(key: str):
    pass  # No-op since the key is fixed

# Quick cache for extracted audio URLs (they expire quickly)
_stream_cache: Dict[str, Dict[str, Any]] = {}
STREAM_CACHE_TTL_SECONDS = 8 * 60

def get_cached_stream(video_id: str) -> Optional[str]:
    entry = _stream_cache.get(video_id)
    if not entry:
        return None
    if time.time() - entry["ts"] > STREAM_CACHE_TTL_SECONDS:
        _stream_cache.pop(video_id, None)
        return None
    return entry.get("url")

def set_cached_stream(video_id: str, url: str):
    _stream_cache[video_id] = {"url": url, "ts": time.time()}

def extract_audio_url(video_id: str) -> str:
    cached = get_cached_stream(video_id)
    if cached:
        return cached

    ydl_opts = {
        "format": "bestaudio[ext=m4a]/bestaudio/best",
        "quiet": True,
        "noplaylist": True,
        "skip_download": True,
    }
    with YoutubeDL(ydl_opts) as ydl:
        info = ydl.extract_info(f"https://www.youtube.com/watch?v={video_id}", download=False)
        audio_url = info.get("url")
        if not audio_url:
            fmts = info.get("formats", []) or []
            audio_formats = [f for f in fmts if f.get("acodec") != "none" and f.get("vcodec") == "none"]
            if not audio_formats and fmts:
                audio_formats = [f for f in fmts if f.get("acodec") != "none"]
            if not audio_formats:
                raise RuntimeError("No audio format found")
            audio_formats.sort(key=lambda f: (f.get("abr") or 0), reverse=True)
            audio_url = audio_formats[0].get("url")
        if not audio_url:
            raise RuntimeError("Failed to extract audio URL")
        set_cached_stream(video_id, audio_url)
        return audio_url

@app.route("/")
def index():
    return render_template("index.html", page="home")

@app.route("/library")
def library_page():
    return render_template("library.html", page="library")

# Settings
@app.get("/api/settings")
def get_settings():
    key = get_api_key()
    masked = "*" * max(0, len(key) - 4) + key[-4:] if key else ""
    return jsonify({"youtube_api_key_masked": masked, "has_key": bool(key), "fixed": True})

@app.post("/api/settings")
def save_settings():
    return jsonify({
        "ok": False,
        "error": "API key is fixed in code. Change FIXED_YOUTUBE_API_KEY in app.py or set YOUTUBE_API_KEY env var."
    }), 403

# Search via YouTube Data API v3
@app.get("/api/search")
def api_search():
    q = request.args.get("q", "").strip()
    if not q:
        return jsonify({"ok": False, "error": "Missing query parameter 'q'."}), 400

    api_key = get_api_key()
    if not api_key:
        return jsonify({"ok": False, "error": "YouTube API key not configured. Go to Settings."}), 400

    params = {
        "part": "snippet",
        "type": "video",
        "q": q,
        "maxResults": 12,
        "key": api_key,
    }
    try:
        resp = requests.get("https://www.googleapis.com/youtube/v3/search", params=params, timeout=12)
        if resp.status_code != 200:
            return jsonify({"ok": False, "error": f"YouTube API error: {resp.text}"}), 502
        data = resp.json()
        items = data.get("items", [])
        results = []
        for it in items:
            vid = ((it.get("id") or {}).get("videoId")) or ""
            sn = it.get("snippet") or {}
            if not vid:
                continue
            results.append({
                "videoId": vid,
                "title": sn.get("title", ""),
                "channelTitle": sn.get("channelTitle", ""),
                "thumbnail": ((sn.get("thumbnails") or {}).get("medium") or {}).get("url") or "",
            })
        return jsonify({"ok": True, "results": results})
    except Exception as e:
        return jsonify({"ok": False, "error": f"Search failed: {e}"}), 500

# Return extracted audio URL (for debugging or client logic)
@app.get("/api/stream-url")
def api_stream_url():
    video_id = request.args.get("video_id", "").strip()
    if not video_id:
        return jsonify({"ok": False, "error": "Missing 'video_id'."}), 400
    try:
        audio_url = extract_audio_url(video_id)
        return jsonify({"ok": True, "audio_url": audio_url})
    except Exception as e:
        return jsonify({"ok": False, "error": f"Extraction error: {e}"}), 500

# Redirect audio endpoint (the audio element points here)
@app.get("/play")
def play_redirect():
    video_id = request.args.get("video_id", "").strip()
    if not video_id:
        abort(400, description="Missing 'video_id'")
    try:
        audio_url = extract_audio_url(video_id)
        return redirect(audio_url, code=302)
    except Exception as e:
        abort(502, description=f"Failed to extract audio: {e}")

# Library
@app.get("/api/library")
def get_library():
    lib = load_json(LIBRARY_PATH) or []
    return jsonify({"ok": True, "items": lib})

@app.post("/api/library")
def add_to_library():
    data = request.get_json(silent=True) or {}
    required = ["videoId", "title", "channelTitle", "thumbnail"]
    if not all(k in data and str(data[k]).strip() for k in required):
        return jsonify({"ok": False, "error": "Missing required fields."}), 400

    lib: List[Dict[str, Any]] = load_json(LIBRARY_PATH) or []
    vid = data["videoId"]
    if not any(item.get("videoId") == vid for item in lib):
        data["savedAt"] = int(time.time())
        lib.append(data)
        save_json(LIBRARY_PATH, lib)
    return jsonify({"ok": True})

@app.delete("/api/library/<video_id>")
def delete_from_library(video_id: str):
    lib: List[Dict[str, Any]] = load_json(LIBRARY_PATH) or []
    new_lib = [it for it in lib if it.get("videoId") != video_id]
    save_json(LIBRARY_PATH, new_lib)
    return jsonify({"ok": True})

if __name__ == "__main__":
    app.run(host="127.0.0.1", port=5000, debug=True)
