"""Referencias v1 privadas. La copia empaquetada fija los datos aprobados."""

from contextlib import closing
from copy import deepcopy
from decimal import Decimal
from functools import lru_cache
import json
import logging
import os
import re
from pathlib import Path

from .units import convert, count, number

DATA = Path(__file__).resolve().parents[2] / "data"
MAX_BYTES = 64 * 1024
LOGGER = logging.getLogger(__name__)
LOGGER.setLevel(logging.INFO)


def _require(condition) -> None:
    if not condition:
        raise ValueError("Referencia v1 inválida")


def _unique_object(pairs):
    obj = dict(pairs)
    _require(len(obj) == len(pairs))
    return obj


def _reject_constant(_value):
    raise ValueError("Constante no válida en JSON")


def _decimal(text: str) -> Decimal:
    # Simulation v1 conserva la escala de las cantidades al escribirlas como texto.
    # Las cantidades enteras v1 deben dar el mismo resultado con 1, 1.00 o 1e0.
    value = Decimal(text)
    if not value:
        return Decimal(0)
    return value.quantize(Decimal(1)) if value == value.to_integral_value() else value


def _ids(rows, key="id") -> set[str]:
    _require(isinstance(rows, list) and rows)
    ids = [row[key] for row in rows]
    _require(all(isinstance(i, str) and i.strip() for i in ids))
    _require(len(set(ids)) == len(ids))
    return set(ids)


def _validate_catalog(doc: dict) -> None:
    _require(doc["currency"] == "MXN" and doc["locality"].strip())
    categories = doc["categories"]
    _require(isinstance(categories, list) and len(set(categories)) == len(categories))
    _require(all(isinstance(c, str) and c.strip() for c in categories))
    materials = _ids(doc["materials"])
    for row in doc["materials"]:
        _require(row["name"].strip() and row["category"] in categories)
    _require(_ids(doc["suppliers"]) == {"A", "B"})
    for supplier in doc["suppliers"]:
        number(supplier["shipping"], "shipping")
        _require(_ids(supplier["offers"], "material_id") == materials)
        for offer in supplier["offers"]:
            _require(convert(offer["quantity"], offer["unit"], offer["unit"]) > 0)
            number(offer["reference_price"], "reference_price")


def _validate_templates(doc: dict) -> None:
    templates = doc["templates"]
    _require(set(templates) == {"reposteria", "artesanias", "corte_y_confeccion", "personalizado"})
    for category, template in templates.items():
        _require(template["label"].strip() and isinstance(template["description"], str))
        if category == "reposteria":
            _require(template["example"] == "examples/cheesecake_brownie.json")
            continue
        _require(isinstance(template["product"], str))
        if category == "artesanias":
            _require(number(template["weight"], "weight") > 0)
        else:
            _require(isinstance(template["variant"], str))
        count(template["pieces"], "pieces", 1)
        count(template["batches"], "batches")
        for key in ("budget", "hours", "wage", "energy", "fixed", "shipping"):
            number(template[key], key)
        rows = template["materials"]
        if category == "personalizado":
            _require(rows == [])
            continue
        _ids(rows)
        for row in rows:
            _require(row["name"].strip() and isinstance(row.get("perPiece", False), bool))
            _require(convert(row["pack"], row["packUnit"], row["packUnit"]) > 0)
            convert(row["usage"], row["unit"], row["packUnit"])
            for supplier in ("A", "B"):
                number(row[supplier], supplier)


def _validate_prices(doc: dict) -> None:
    _require(doc["currency"] == "MXN" and doc["origin"] == "simulated")
    _require(doc["method"].strip() and doc["uncertainty"].strip())
    _ids(doc["references"])
    for row in doc["references"]:
        _require(row["category"] in ("reposteria", "corte_y_confeccion", "artesanias"))
        _require(re.fullmatch(row["category"] + r"\.[a-z0-9_-]{1,48}", row["id"]))
        _require(row["name"].strip() and row["source"] in ("catalog_v1.json", "templates_v1.json"))
        _require(convert(row["quantity"], row["unit"], row["unit"]) > 0)
        low, base, high = (number(row[k], k) for k in ("minimum", "base", "maximum"))
        _require(0 < low <= base <= high)


_REFERENCES = {
    "prices": ("price_references_v1.json", "RENDEI_PRICE_REFERENCES_KEY", _validate_prices),
    "catalog": ("catalog_v1.json", "RENDEI_CATALOG_KEY", _validate_catalog),
    "templates": ("templates_v1.json", "RENDEI_TEMPLATES_KEY", _validate_templates),
}


def _parse(raw: bytes, validate) -> dict:
    _require(0 < len(raw) <= MAX_BYTES)
    doc = json.loads(raw.decode("utf-8"), parse_float=_decimal,
                     parse_constant=_reject_constant, object_pairs_hook=_unique_object)
    _require(isinstance(doc, dict) and doc["simulated"] is True)
    _require(type(doc["version"]) is int and doc["version"] == 1)
    validate(doc)
    return doc


def _s3_client():
    import boto3
    from botocore.config import Config

    return boto3.client("s3", config=Config(
        connect_timeout=1, read_timeout=2, retries={"total_max_attempts": 1},
    ))


def _download(bucket: str, key: str) -> bytes:
    response = _s3_client().get_object(Bucket=bucket, Key=key)
    with closing(response["Body"]) as body:
        size = response["ContentLength"]
        _require(type(size) is int and 0 < size <= MAX_BYTES)
        raw = body.read(MAX_BYTES + 1)
        _require(len(raw) == size)
        return raw


@lru_cache(maxsize=4)
def _load(name: str, source: str, bucket: str, key: str) -> dict:
    filename, _, validate = _REFERENCES[name]
    approved = _parse((DATA / filename).read_bytes(), validate)
    selected = approved
    reason = None
    if source == "s3" and bucket and key:
        # Separar el límite del SDK de la validación. Nunca registrar la excepción.
        try:
            raw = _download(bucket, key)
        except Exception:
            reason = "download_failed"
        else:
            try:
                remote = _parse(raw, validate)
            except (ValueError, KeyError, TypeError, AttributeError, ArithmeticError, RecursionError):
                reason = "invalid_reference"
            else:
                if remote == approved:
                    selected = remote
                else:
                    reason = "content_mismatch"
    elif source != "local":
        reason = "invalid_configuration"

    LOGGER.log(logging.WARNING if reason else logging.INFO, json.dumps({
        "event": "reference_cached", "reference": name,
        "source": "local" if selected is approved else "s3",
        "validation": "ok", "version": selected["version"], "fallback": reason,
    }))
    return selected


def load_reference(name: str) -> dict:
    """Copia independiente del resultado, incluido el respaldo en caso de fallo."""
    _, key_var, _ = _REFERENCES[name]
    source = os.getenv("RENDEI_CATALOG_SOURCE", "local").strip()
    bucket = os.getenv("RENDEI_CATALOG_BUCKET", "").strip()
    key = os.getenv(key_var, "").strip()
    return deepcopy(_load(name, source, bucket, key))
