"""API privada de asistentes. CORS y verificación criptográfica en HTTP API."""
import logging
from time import perf_counter

from . import ai_usage, assistants, bedrock
from .projects import ID, Problem, encode
from .projects_lambda import _body, _owner

LOG = logging.getLogger(__name__)
LOG.setLevel(logging.INFO)
ROUTES = {"/api/ia/" + name: name for name in ai_usage.OPERATIONS}


def _handle(event, log, client, usage):
    if not isinstance(event, dict) or event.get("version") != "2.0":
        raise Problem(400, "Solicitud no válida.")
    owner = _owner(event)
    http = event["requestContext"].get("http")
    path = event.get("rawPath")
    if not isinstance(path, str) or path not in ROUTES:
        raise Problem(404, "Ruta no encontrada.")
    if not isinstance(http, dict) or http.get("method") != "POST":
        raise Problem(405, "Se requiere POST.")
    operation = log["operation"] = ROUTES[path]
    body = _body(event)
    if (event.get("queryStringParameters") or event.get("rawQueryString")
            or not isinstance(body.get("requestId"), str) or not ID.fullmatch(body["requestId"])):
        raise Problem(400, "Se necesita una solicitud con identificador UUID v4.")
    task = assistants.prepare(operation, body)
    return {"version": 1, "operation": operation,
            **bedrock.answer(task, owner, operation, body, log, client, usage)}


def lambda_handler(event, context, *, client=None, usage=None):
    started = perf_counter()
    log = {"operation": "unknown", "fallback": False, "validation": "not_run"}
    try:
        result = _handle(event, log, client, usage)
        status = 200
    except Problem as exc:
        status, result = exc.status, {"error": str(exc)}
    except ai_usage.DuplicateRequest:
        status, result = 409, {"error": "Esta solicitud ya se reservó."}
    except ai_usage.QuotaExceeded:
        status, result = 429, {"code": "ai_quota_exceeded", "error": "Se agotó una cuota de IA."}
    except ai_usage.ReservationUnavailable:
        status, result = 503, {"error": "No se pudo confirmar la reserva de IA."}
    except Exception:
        status, result = 503, {"error": "El asistente no está disponible."}
    if status != 200:
        log["error"] = {409: "duplicate", 429: "quota", 503: "unavailable"}.get(status, "request")
    log.update(status=status, duration_ms=round((perf_counter() - started) * 1000))
    LOG.info(encode(log))
    return {"statusCode": status, "headers": {"Content-Type": "application/json; charset=utf-8",
            "Cache-Control": "no-store"}, "body": encode(result), "isBase64Encoded": False}
