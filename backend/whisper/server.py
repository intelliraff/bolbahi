import json
import os
import tempfile
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

from faster_whisper import WhisperModel

MODEL_NAME = os.environ.get("WHISPER_MODEL", "base")
MODEL_DIR = os.environ.get("WHISPER_MODEL_DIR", "/models")
model = None
model_lock = threading.Lock()


class Handler(BaseHTTPRequestHandler):
    def send_json(self, status, payload):
        body = json.dumps(payload).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        if self.path == "/health":
            return self.send_json(200, {"status": "ok", "model_loaded": model is not None})
        self.send_json(404, {"error": "Not found"})

    def do_POST(self):
        global model
        if self.path != "/transcribe":
            return self.send_json(404, {"error": "Not found"})
        try:
            length = int(self.headers.get("Content-Length", "0"))
            if length < 44 or length > 20 * 1024 * 1024:
                return self.send_json(400, {"error": "Audio must be a WAV recording under 20 MB."})
            audio = self.rfile.read(length)
            if audio[:4] != b"RIFF" or audio[8:12] != b"WAVE":
                return self.send_json(400, {"error": "The recording must be a WAV file."})
            language = self.headers.get("X-Voice-Language", "en")
            language = language if language in ("en", "hi", "te") else "en"
            with tempfile.NamedTemporaryFile(suffix=".wav") as audio_file:
                audio_file.write(audio)
                audio_file.flush()
                with model_lock:
                    if model is None:
                        model = WhisperModel(MODEL_NAME, device="cpu", compute_type="int8", download_root=MODEL_DIR)
                    segments, info = model.transcribe(audio_file.name, language=language, task="transcribe", vad_filter=True)
                    transcript = "".join(segment.text for segment in segments).strip()
            self.send_json(200, {"transcript": transcript, "language": info.language or language})
        except Exception as error:
            print(f"Whisper transcription failed: {error}", flush=True)
            self.send_json(502, {"error": "Whisper could not transcribe this recording."})

    def log_message(self, format, *args):
        print(format % args, flush=True)


server = ThreadingHTTPServer(("0.0.0.0", 5000), Handler)
print(f"Whisper service ready; model {MODEL_NAME} will load on first transcription", flush=True)
server.serve_forever()
