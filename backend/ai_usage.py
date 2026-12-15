"""Reservar justo antes de cada invocación. Nunca autorizar ante un fallo."""
from datetime import datetime, timedelta, timezone
import os
import re
from uuid import uuid4

from . import dynamo

OPERATIONS = {"materiales": 5, "precios": 10, "consejo": 5}


class QuotaExceeded(Exception):
    """Responder 429."""


class DuplicateRequest(Exception):
    """Una reserva previa nunca se convierte en permiso para volver a invocar."""


class ReservationUnavailable(Exception):
    """Responder 503. Ni invocar ni reintentar automáticamente."""


def _limit(name: str, default: int) -> int:
    value = int(os.getenv("RENDEI_AI_" + name, str(default)))
    if not 0 <= value <= 1_000_000:
        raise ValueError
    return value


def reserve(sub: str, operation: str, *, request_id=None, fingerprint=None, client=None, now=None) -> None:
    """Un retorno normal autoriza una sola llamada. sub procede del autorizador."""
    if operation not in OPERATIONS or not re.fullmatch(r"[a-zA-Z0-9-]{1,128}", sub):
        raise ValueError("Identidad u operación inválida")
    if request_id is not None or fingerprint is not None:
        if not (isinstance(request_id, str) and re.fullmatch(
                r"[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}", request_id)
                and isinstance(fingerprint, str) and re.fullmatch("[0-9a-f]{64}", fingerprint)):
            raise ValueError("Identificador de reserva inválido")
    try:
        instant = now or datetime.now(timezone.utc)
        if instant.utcoffset() is None:
            raise ValueError
        midnight = instant.astimezone(timezone.utc).replace(hour=0, minute=0, second=0, microsecond=0)
        day = midnight.date().isoformat()
        expires = int((midnight + timedelta(days=2)).timestamp())
        table = os.getenv("RENDEI_AI_USAGE_TABLE", "rendei-ai-usage")
        limits = [
            (f"USER#{sub}", f"DAY#{day}#{operation}", _limit(operation.upper(), OPERATIONS[operation])),
            ("GLOBAL", f"DAY#{day}", _limit("DAILY", 200)),
            ("GLOBAL", "HACKATHON", _limit("TOTAL", 1000)),
        ]
        writes = []
        if request_id:
            # La clave no incluye la huella. Cambiar el contenido tampoco permite repetir el ID.
            second = int(instant.timestamp())
            writes.append({"Put": {
                "TableName": table,
                "Item": {**dynamo.key(f"USER#{sub}", f"REQUEST#{operation}#{request_id}"),
                         "fingerprint": {"S": fingerprint}, "expiresAt": {"N": str(second + 86400)}},
                "ConditionExpression": "attribute_not_exists(pk) OR expiresAt <= :now",
                "ExpressionAttributeValues": {":now": {"N": str(second)}},
            }})
        for pk, sk, maximum in limits:
            if maximum == 0:
                raise QuotaExceeded
            values = {":one": {"N": "1"}, ":max": {"N": str(maximum)}}
            expression = "ADD callsMade :one"
            if sk.startswith("DAY#"):
                expression = "SET expiresAt = :ttl " + expression
                values[":ttl"] = {"N": str(expires)}
            writes.append({"Update": {
                "TableName": table, "Key": dynamo.key(pk, sk),
                "UpdateExpression": expression,
                "ConditionExpression": "attribute_not_exists(callsMade) OR callsMade < :max",
                "ExpressionAttributeValues": values,
            }})
        db = client if client is not None else dynamo.client()
        result = db.transact_write_items(TransactItems=writes, ClientRequestToken=str(uuid4()))
        if result.get("ResponseMetadata", {}).get("HTTPStatusCode") != 200:
            raise ReservationUnavailable
    except QuotaExceeded:
        raise
    except Exception as exc:
        index = dynamo.failed_condition(exc)
        if request_id and index == 0:
            raise DuplicateRequest from None
        if index is not None:
            raise QuotaExceeded from None
        raise ReservationUnavailable from None
