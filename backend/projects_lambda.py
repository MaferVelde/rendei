"""HTTP API v2. Solo el autorizador de API Gateway establece la identidad."""
import base64
import json
import logging
import os
import re

from .projects import ID, Problem, Projects, encode

LOG = logging.getLogger(__name__)
LOG.setLevel(logging.INFO)
ROOT = "/api/proyectos"
SCOPE = "rendei-api/access"
MAX_BODY = 32 * 1024


def _owner(event):
    try:
        jwt = event["requestContext"]["authorizer"]["jwt"]
        claims = jwt["claims"]
        sub = claims["sub"]
        if not isinstance(sub, str) or not re.fullmatch(r"[a-zA-Z0-9-]{1,128}", sub):
            raise KeyError
        if claims["token_use"] != "access":
            raise KeyError
        issuer = os.getenv("RENDEI_COGNITO_ISSUER")
        client = os.getenv("RENDEI_COGNITO_CLIENT_ID")
        if not issuer or not client:
            raise Problem(503, "Falta configurar el servicio de proyectos.")
        if claims["iss"] != issuer or claims["client_id"] != client:
            raise KeyError
        scopes = claims.get("scope", "")
        if not isinstance(scopes, str) or SCOPE not in scopes.split():
            raise Problem(403, "Falta permiso para acceder a proyectos.")
        return sub
    except (KeyError, TypeError):
        raise Problem(401, "Inicia sesión para continuar.") from None


def _unique(pairs):
    obj = dict(pairs)
    if len(obj) != len(pairs):
        raise ValueError
    return obj


def _invalid(_):
    raise ValueError


def _body(event):
    try:
        headers = event.get("headers")
        if not isinstance(headers, dict):
            raise ValueError
        types = [v for k, v in headers.items() if k.lower() == "content-type"]
        if len(types) != 1 or types[0].partition(";")[0].strip().lower() != "application/json":
            raise ValueError
        raw = event["body"]
        b64 = event.get("isBase64Encoded", False)
        if not isinstance(raw, str) or len(raw) > MAX_BODY * 2 or type(b64) is not bool:
            raise ValueError
        raw = base64.b64decode(raw, validate=True) if b64 else raw.encode("utf-8")
        if not 0 < len(raw) <= MAX_BODY:
            raise ValueError
        data = json.loads(raw.decode("utf-8"), object_pairs_hook=_unique, parse_float=_invalid,
                          parse_constant=_invalid)
        if not isinstance(data, dict):
            raise ValueError
        encode(data).encode("utf-8")
        return data
    except (KeyError, AttributeError, ValueError, TypeError, RecursionError):
        raise Problem(400, "Revisa el formato y tamaño de la solicitud.") from None


def _dispatch(event, client):
    if not isinstance(event, dict) or event.get("version") != "2.0":
        raise Problem(400, "Solicitud no válida.")
    sub = _owner(event)
    http = event["requestContext"].get("http")
    method = http.get("method") if isinstance(http, dict) else None
    path = event.get("rawPath")
    params = event.get("queryStringParameters") or {}
    if not isinstance(path, str) or not isinstance(params, dict):
        raise Problem(400, "Solicitud no válida.")
    project_id = path.removeprefix(ROOT + "/")
    if path != ROOT and (not path.startswith(ROOT + "/") or not ID.fullmatch(project_id)):
        raise Problem(404, "Ruta no encontrada.")
    if event.get("pathParameters") is not None and event["pathParameters"] != (
            {} if path == ROOT else {"id": project_id}):
        raise Problem(400, "Ruta no válida.")
    allowed = {"cursor"} if path == ROOT and method == "GET" else (
        {"revision"} if method == "DELETE" else set())
    if params.keys() - allowed:
        raise Problem(400, "Parámetros no válidos.")
    if path == ROOT and method == "GET":
        cursor = params.get("cursor")
        if cursor is not None and (not isinstance(cursor, str) or not ID.fullmatch(cursor)):
            raise Problem(400, "Cursor no válido.")
        return 200, Projects(sub, client).list(cursor)
    if path == ROOT and method == "POST":
        body = _body(event)
        return 201, Projects(sub, client).create(body)
    if path != ROOT:
        if method == "GET":
            return 200, Projects(sub, client).get(project_id)
        if method == "PUT":
            body = _body(event)
            return 200, Projects(sub, client).change(project_id, body.get("revision"), body)
        if method == "DELETE":
            revision = params.get("revision")
            if not isinstance(revision, str) or not re.fullmatch(r"[1-9][0-9]{0,15}", revision):
                raise Problem(400, "Indica la revisión que deseas eliminar.")
            return 200, Projects(sub, client).change(project_id, int(revision))
    raise Problem(404, "Ruta no encontrada.")


def lambda_handler(event, context, *, client=None):
    try:
        status, result = _dispatch(event, client)
        body = encode(result)
    except Problem as exc:
        status, body = exc.status, encode({"error": str(exc)})
    except Exception:
        status, body = 503, encode({"error": "No se pudo confirmar la operación. Revisa tus proyectos."})
    LOG.info(encode({"service": "projects", "status": status}))
    return {"statusCode": status, "headers": {"Content-Type": "application/json; charset=utf-8",
            "Cache-Control": "no-store"}, "body": body, "isBase64Encoded": False}
