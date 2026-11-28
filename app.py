"""ArchiDaddy: your AI architect for Toronto homes.

Run it (in Terminal, from this folder):
    python3 app.py
Then open http://localhost:8020 . Press Control-C to stop.

Say (or type) what you want to build, and ArchiDaddy designs it in 3D, sized to fit your lot.
The AI turns your words into a design; the design engine (checker/studio.py) sizes every part so it fits.

Uses only what comes with Python, plus the "anthropic" library for the AI (see requirements.txt).
The AI key lives in .env (never shared, never on GitHub).
"""

import json
import os
import sys
import threading
import webbrowser
from http.server import ThreadingHTTPServer, BaseHTTPRequestHandler

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

from checker.core import load_city  # noqa: E402

PORT = int(os.environ.get("PORT", "8020"))
HOST = os.environ.get("HOST", "127.0.0.1")
PUBLIC = HOST != "127.0.0.1"          # on a public server: each visitor designs alone, VoiceOS control stays on your own computer
WEB = os.path.join(HERE, "web")
TYPES = {".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8",
         ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png"}

# The latest design, shared by the browser and VoiceOS (talking to VoiceOS updates the 3D view live)
STATE = {"version": 0, "result": None, "client": "", "said": "", "reply": ""}
_lock = threading.Lock()


# ElevenLabs voice (American male). The key stays in .env on this computer; the browser only gets audio back.
_TTS_CACHE = {}


_TTS_DAY = {"day": None, "chars": 0, "visitors": {}}
TTS_LAST_ERROR = {"error": ""}
TTS_SITE_CHARS = int(os.environ.get("TTS_SITE_DAILY_CHARS", "8000"))   # public site: ElevenLabs characters a day
TTS_VISITOR = int(os.environ.get("TTS_VISITOR_DAILY", "40"))           # public site: spoken replies per visitor a day


def tts_allowed(visitor, text):
    """On the public site, keep ElevenLabs spending small. Over the limit, the page uses the browser's own voice."""
    if not PUBLIC:
        return True
    import time
    day = time.strftime("%Y-%m-%d")
    with _lock:
        if _TTS_DAY["day"] != day:
            _TTS_DAY.update(day=day, chars=0, visitors={})
        n = len(" ".join(str(text or "").split())[:400])
        used = _TTS_DAY["visitors"].get(visitor, 0)
        if _TTS_DAY["chars"] + n > TTS_SITE_CHARS or used >= TTS_VISITOR:
            return False
        _TTS_DAY["chars"] += n
        _TTS_DAY["visitors"][visitor] = used + 1
        return True


def tts(text):
    import urllib.request
    from checker.ai_client import load_env
    env = load_env()
    key = os.environ.get("ELEVENLABS_API_KEY") or env.get("ELEVENLABS_API_KEY", "")
    voice = os.environ.get("ELEVENLABS_VOICE_ID") or env.get("ELEVENLABS_VOICE_ID") or "nPczCjzI2devNBz1zQrb"   # Brian
    text = " ".join(str(text or "").split())[:400]
    if not key or not text:
        return None
    if text in _TTS_CACHE:
        return _log_voice(text, _TTS_CACHE[text])
    req = urllib.request.Request(f"https://api.elevenlabs.io/v1/text-to-speech/{voice}?output_format=mp3_44100_128",
                                 data=json.dumps({"text": text, "model_id": "eleven_flash_v2_5",
                                                  "voice_settings": {"stability": 0.5, "similarity_boost": 0.75, "speed": 1.15}}).encode(),
                                 headers={"xi-api-key": key, "Content-Type": "application/json", "Accept": "audio/mpeg"})
    import ssl
    try:
        import certifi
        ctx = ssl.create_default_context(cafile=certifi.where())
    except ImportError:                                   # Mac Python without certificates: use the system ones
        ctx = ssl.create_default_context(cafile="/etc/ssl/cert.pem") if os.path.isfile("/etc/ssl/cert.pem") else ssl.create_default_context()
    with urllib.request.urlopen(req, timeout=15, context=ctx) as r:
        audio = r.read()
    if len(_TTS_CACHE) > 100:
        _TTS_CACHE.clear()
    _TTS_CACHE[text] = audio
    return _log_voice(text, audio)


def _log_voice(text, audio):
    """Keep a clean copy of everything ArchiDaddy says (data/voice_log), with the time, for cutting demo videos."""
    if PUBLIC:
        return audio
    try:
        import time
        folder = os.path.join(HERE, "data", "voice_log")
        os.makedirs(folder, exist_ok=True)
        stamp = time.strftime("%Y%m%d-%H%M%S") + f"-{int(time.time() * 1000) % 1000:03d}"
        with open(os.path.join(folder, stamp + ".mp3"), "wb") as f:
            f.write(audio)
        with open(os.path.join(folder, "log.txt"), "a", encoding="utf-8") as f:
            f.write(f"{stamp}\t{text}\n")
    except Exception:
        pass
    return audio


def store(result, client, said="", reply=""):
    if PUBLIC:                         # never push one visitor's design onto everyone else's screen
        return
    with _lock:
        STATE.update(version=STATE["version"] + 1, result=result, client=client or "", said=said, reply=reply)
        if isinstance(result, dict) and result.get("reality"):
            STATE["reality"] = result["reality"]          # the last Reality Check, kept until the next AI design


def lookup_cached(address):
    """Saved demo addresses load instantly (even offline); others try the City's map for up to 3 seconds."""
    import concurrent.futures
    key = " ".join(address.lower().replace(",", " ").split()).replace(" toronto", "").replace(" on", "")
    try:
        cache = json.load(open(os.path.join(HERE, "data", "address_cache.json"), encoding="utf-8"))
    except (OSError, ValueError):
        cache = {}
    for k, v in cache.items():
        if key.startswith(k) or k.startswith(key) and len(key) > 6:
            return {**v, "cached": True}
    from checker import lookup
    pool = concurrent.futures.ThreadPoolExecutor(max_workers=1)
    try:
        r = pool.submit(lookup.lookup_address, address).result(timeout=3.5)
        if not (r.get("values") or {}).get("zone"):
            return {"values": {}, "messages": ["Couldn't load that lot. Try another address."], "summary": "Couldn't load that lot. Try another address."}
        return r
    except Exception:
        return {"values": {}, "messages": ["Couldn't load that lot. Try another address."], "summary": "Couldn't load that lot. Try another address."}
    finally:
        pool.shutdown(wait=False)


class Handler(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def send(self, body, content_type="application/json", status=200):
        if isinstance(body, (dict, list)):
            body = json.dumps(body, ensure_ascii=False, default=str)
        data = body.encode("utf-8") if isinstance(body, str) else body
        self.send_response(status)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(data)

    def read_json(self):
        length = int(self.headers.get("Content-Length") or 0)
        if length > 2_000_000:
            raise ValueError("That request is too big.")
        return json.loads(self.rfile.read(length) or b"{}")

    def mcp(self, body):
        """VoiceOS can connect here by URL (MCP over Streamable HTTP): http://localhost:8020/mcp"""
        sys.path.insert(0, os.path.join(HERE, "voiceos"))
        import server as voice
        msgs = body if isinstance(body, list) else [body]
        try:                                     # a small log, so we can see what VoiceOS asks for
            import time
            with open(os.path.join(HERE, "data", "mcp.log"), "a", encoding="utf-8") as f:
                for m in msgs:
                    f.write(f"{time.strftime('%H:%M:%S')} {m.get('method')} {json.dumps(m.get('params', {}))[:300]}\n")
        except Exception:
            pass
        replies = [r for r in (voice.handle(m) for m in msgs) if r is not None]
        if not replies:
            self.send_response(202); self.send_header("Content-Length", "0"); self.end_headers(); return
        return self.send(replies if isinstance(body, list) else replies[0])

    def visitor(self):
        fwd = self.headers.get("X-Forwarded-For", "")
        return (fwd.split(",")[0].strip() if fwd else self.client_address[0]) or "?"

    def do_GET(self):
        path = self.path.split("?")[0]
        if path in ("/", "/index.html"):
            return self.static("index.html")
        if path.startswith("/web/"):
            return self.static(path[len("/web/"):])
        if path == "/mcp":
            return self.send({"error": "Use POST for MCP messages."}, status=405)
        if path == "/api/state":
            return self.send(STATE)
        if path == "/api/voice-status":        # is the ElevenLabs voice set up? (says yes/no, never shows the key)
            from checker.ai_client import load_env
            has = bool(os.environ.get("ELEVENLABS_API_KEY") or load_env().get("ELEVENLABS_API_KEY"))
            return self.send({"key_set": has, "last_error": TTS_LAST_ERROR["error"]})
        self.send({"error": "not found"}, status=404)

    def do_POST(self):
        path = self.path.split("?")[0]
        try:
            body = self.read_json()
            if PUBLIC and path in ("/mcp", "/api/map", "/api/reality", "/api/view", "/api/voiceos"):
                return self.send({"error": "VoiceOS control works on the ArchiDaddy app running on your own computer."}, status=403)
            if path == "/mcp":                   # VoiceOS connects here
                return self.mcp(body)
            if path == "/api/tts":               # ElevenLabs voice: text -> mp3
                try:
                    audio = tts(body.get("text")) if tts_allowed(self.visitor(), body.get("text")) else None
                except Exception as e:                # keep the reason (never the key) so problems can be fixed
                    detail = ""
                    try:
                        detail = e.read().decode("utf-8", "replace")[:200]
                    except Exception:
                        pass
                    TTS_LAST_ERROR.update(error=f"{type(e).__name__}: {getattr(e, 'code', '')} {detail or e}"[:300])
                    print("voice error:", TTS_LAST_ERROR["error"], file=sys.stderr, flush=True)
                    audio = None
                if not audio:
                    return self.send({"error": "voice unavailable"}, status=503)
                self.send_response(200); self.send_header("Content-Type", "audio/mpeg")
                self.send_header("Content-Length", str(len(audio))); self.end_headers()
                self.wfile.write(audio); return
            client = body.get("client")
            if path == "/api/design":            # size a design to fit the lot
                from checker.studio import check
                r = check(body.get("design", {}))
                store(r, client)
                return self.send(r)
            if path == "/api/autofit":           # shrink only what doesn't fit
                from checker.studio import solve
                r = solve(body.get("design", {}))
                store(r, client, said="Auto-fit my design")
                return self.send(r)
            if path == "/api/lotcheck":          # Explore map: the biggest design that fits a lot
                from checker.studio import solve
                lot = body.get("lot", {})
                d = {"lot": lot, "house": {"front": 6, "side": 1.2, "depth": 13, "storeys": 2, "height": 10},
                     "addition": {"depth": 20, "storeys": 1, "height": 3.6}, "suite": {"width": 20, "depth": 20, "storeys": 2}}
                r = solve(d)
                return self.send({"design": r.get("design"), "boxes": r.get("boxes"), "stats": r.get("stats"),
                                  "counts": r.get("counts"), "stop": r.get("stop")})
            if path == "/api/map":               # VoiceOS asks the map to fly somewhere / filter lots
                store(STATE["result"], "voiceos-map", said=body.get("said", ""), reply=body.get("reply", ""))
                STATE["map"] = {"version": STATE["version"], **{k: body.get(k) for k in ("area", "max_price", "lot_id", "view")}}
                return self.send({"ok": True})
            if path == "/api/reality":           # VoiceOS: show / hide the Reality Check in the web app
                STATE["reality_ui"] = {"n": (STATE.get("reality_ui") or {}).get("n", 0) + 1, "show": bool(body.get("show", True))}
                return self.send({"ok": True, "reality": STATE.get("reality")})
            if path == "/api/view":              # VoiceOS: switch the web app's view (blueprint, real world, design)
                STATE["view"] = {"n": (STATE.get("view") or {}).get("n", 0) + 1, "mode": body.get("mode", "blueprint"), "sheet": body.get("sheet", "plan")}
                return self.send({"ok": True})
            if path == "/api/voiceos":           # VoiceOS status for the web app: connected / heard "..."
                import time
                STATE["voiceos"] = {"t": time.time(), "event": body.get("event"), "text": body.get("text", ""),
                                    "n": (STATE.get("voiceos") or {}).get("n", 0) + 1}
                return self.send({"ok": True})
            if path == "/api/lookup":            # a Toronto address -> lot details (cached demo addresses first)
                return self.send(lookup_cached(body.get("address", "")))
            if path == "/api/ai/design":         # words -> design (the AI proposes, the engine sizes it)
                from checker.ai_client import AIError
                from checker.studio_ai import design_from_words
                try:
                    from checker.ai_client import limits_check
                    limits_check(self.visitor())             # public site: daily AI limits per visitor and for the site
                    r = design_from_words(body.get("said", ""), body.get("design", {}))
                except AIError as e:
                    return self.send({"error": str(e), "friendly": True}, status=400)
                if not r.get("error"):
                    store(r, client, said=r.get("said", ""), reply=r.get("reply", ""))
                return self.send(r)
        except Exception as e:
            return self.send({"error": f"{type(e).__name__}: {e}"}, status=500)
        self.send({"error": "not found"}, status=404)

    def static(self, name):
        full = os.path.normpath(os.path.join(WEB, name))
        if not full.startswith(WEB + os.sep) or not os.path.isfile(full):
            return self.send({"error": "not found"}, status=404)
        with open(full, "rb") as f:
            self.send(f.read(), TYPES.get(os.path.splitext(full)[1], "application/octet-stream"))


def main():
    load_city("toronto")
    server = ThreadingHTTPServer((HOST, PORT), Handler)
    url = f"http://localhost:{PORT}"
    print(f"ArchiDaddy running at {url}  (press Control-C to stop)", flush=True)
    if "--no-browser" not in sys.argv and HOST == "127.0.0.1":
        threading.Timer(0.8, lambda: webbrowser.open(url)).start()
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nStopped.")


if __name__ == "__main__":
    main()
