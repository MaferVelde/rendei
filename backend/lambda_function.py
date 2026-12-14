"""Entrada de API Gateway HTTP API v2. CORS se configura en API Gateway."""

import base64
from decimal import Decimal
import json
import logging
import re
from time import perf_counter


LOGGER = logging.getLogger(__name__)
LOGGER.setLevel(logging.INFO)
BODY_LIMIT = 32 * 1024  # Límite exclusivo, igual que en frontend/local.py.
ROUTES = {"/api/health": "GET", "/api/simular": "POST"}
LOG_METHODS = {"GET", "POST", "PUT", "DELETE", "PATCH", "HEAD", "OPTIONS"}
ERROR_TYPES = {400: "request", 404: "route", 405: "method", 422: "validation", 500: "internal"}


def _response(status: int, payload: dict, **headers: str) -> dict:
    return {
        "statusCode": status,
        "headers": {"Content-Type": "application/json; charset=utf-8", **headers},
        "body": json.dumps(payload, allow_nan=False, separators=(",", ":")),
        "isBase64Encoded": False,
    }


def _reject_constant(_value: str) -> None:
    # json.loads acepta NaN e Infinity por defecto, aunque no son JSON.
    raise ValueError


def _parse_body(event: dict):
    headers = event.get("headers")
    if not isinstance(headers, dict):
        raise ValueError
    types = [v for k, v in headers.items() if isinstance(k, str) and k.lower() == "content-type"]
    if len(types) != 1 or not isinstance(types[0], str):
        raise ValueError
    if "," in types[0] or types[0].partition(";")[0].strip().lower() != "application/json":
        raise ValueError

    body = event.get("body")
    encoded = event.get("isBase64Encoded", False)
    if not isinstance(body, str) or not body or not isinstance(encoded, bool):
        raise ValueError
    if encoded:
        if len(body) > 4 * ((BODY_LIMIT + 2) // 3):
            raise ValueError
        raw = base64.b64decode(body, validate=True)
    else:
        if len(body) >= BODY_LIMIT:
            raise ValueError
        raw = body.encode("utf-8")
    if not 0 < len(raw) < BODY_LIMIT:
        raise ValueError
    return json.loads(raw.decode("utf-8"), parse_float=Decimal, parse_constant=_reject_constant)


def _dispatch(event: dict, method: str, path: str) -> dict:
    if event.get("version") != "2.0" or not method or not path.startswith("/"):
        return _response(400, {"error": "Solicitud no válida."})
    if path not in ROUTES:
        return _response(404, {"error": "Ruta no encontrada."})
    if method != ROUTES[path]:
        return _response(405, {"error": "Método no permitido."}, Allow=ROUTES[path])
    if path == "/api/health":
        return _response(200, {"status": "ok"})

    try:
        form = _parse_body(event)
    except (ValueError, RecursionError, ArithmeticError):
        return _response(400, {"error": "Revisa el formato y tamaño de la solicitud."})

    # El adaptador construye BASE al importarse. Salud nunca necesita el catálogo.
    from frontend.adapter import FieldError, evaluate

    try:
        payload = evaluate(form)
    except FieldError as exc:
        return _response(422, {"error": str(exc), "field": exc.field})
    except (ValueError, ArithmeticError):
        return _response(422, {"error": "Revisa los datos del cálculo."})
    return _response(200, payload)


def lambda_handler(event, context):
    started = perf_counter()
    if not isinstance(event, dict):
        event = {}
    request = event.get("requestContext")
    if not isinstance(request, dict):
        request = {}
    http = request.get("http")
    if not isinstance(http, dict):
        http = {}
    method = http.get("method")
    path = event.get("rawPath", http.get("path"))
    if not isinstance(method, str) or not isinstance(path, str):
        method = path = ""

    try:
        response = _dispatch(event, method, path)
    except Exception:
        response = _response(500, {"error": "No se pudo calcular el resultado."})

    # Nunca registrar segmentos de ruta arbitrarios, cabeceras o mensajes de excepción.
    status = response["statusCode"]
    record = {
        "path": path if path in ROUTES else "unknown",
        "method": method if method in LOG_METHODS else "other",
        "status": status,
        "duration_ms": round((perf_counter() - started) * 1000, 3),
    }
    request_id = getattr(context, "aws_request_id", None) or request.get("requestId")
    if isinstance(request_id, str) and re.fullmatch(r"[a-zA-Z0-9_=+/-]{1,128}", request_id):
        record["request_id"] = request_id
    if status in ERROR_TYPES:
        record["error_type"] = ERROR_TYPES[status]
    LOGGER.log(logging.ERROR if status == 500 else logging.INFO, json.dumps(record))
    return response
