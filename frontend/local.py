"""Servidor exclusivo de desarrollo. Ejecutar desde frontend con Python 3.11+."""

from decimal import Decimal
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import json
from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parent
if __name__ == "__main__":
    sys.path.insert(0, str(ROOT.parent))

from frontend.adapter import FieldError, evaluate


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(ROOT / "dist"), **kwargs)

    def list_directory(self, path):
        self.send_error(404)

    def _respond(self, status: int, body: dict) -> None:
        raw = json.dumps(body, ensure_ascii=False, allow_nan=False).encode("utf-8")
        try:
            self.send_response(status)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Content-Length", str(len(raw)))
            self.end_headers()
            self.wfile.write(raw)
        except (BrokenPipeError, ConnectionResetError, ConnectionAbortedError):
            # Es normal que el navegador cancele una edición anterior.
            return

    def do_POST(self) -> None:
        if self.path != "/api/simular" or self.headers.get_content_type() != "application/json":
            self._respond(400, {"error": "Solicitud no válida."})
            return
        try:
            length = int(self.headers.get("Content-Length", 0))
            if not 0 < length < 32768:
                raise ValueError
            form = json.loads(self.rfile.read(length), parse_float=Decimal)
        except (ValueError, RecursionError, ArithmeticError):
            self._respond(400, {"error": "Revisa el formato y tamaño de la solicitud."})
            return
        try:
            payload = evaluate(form)
        except FieldError as exc:
            self._respond(422, {"error": str(exc), "field": exc.field})
        except (ValueError, ArithmeticError):
            self._respond(422, {"error": "Revisa los datos del cálculo."})
        except Exception:
            self._respond(500, {"error": "No se pudo calcular el resultado."})
        else:
            self._respond(200, payload)


if __name__ == "__main__":
    if not (ROOT / "dist/index.html").is_file():
        sys.exit("Primero ejecuta npm.cmd run build en frontend.")
    print("Rendei en http://127.0.0.1:8765", flush=True)
    ThreadingHTTPServer(("127.0.0.1", 8765), Handler).serve_forever()
