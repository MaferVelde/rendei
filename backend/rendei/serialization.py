"""Contrato JSON v1. El redondeo se realiza solo en esta frontera."""

from dataclasses import asdict
from decimal import ROUND_HALF_UP, Decimal
from typing import Any

from .scenarios import Result, Simulation

# Conservar cantidades fraccionarias pequeñas. El resto de los Decimal son MXN o porcentajes.
_QUANTITIES = {
    "diameter_cm", "weight_g", "hours", "usage", "initial_stock", "quantity",
    "batch_usage", "usage_per_piece", "initial_quantity", "purchased_quantity",
    "remaining_quantity",
}


def _encode(value: Any, key: str = "") -> Any:
    if isinstance(value, Decimal):
        if key in _QUANTITIES:
            return format(value, "f")
        rounded = value.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
        return format(rounded or Decimal("0.00"), "f")
    if isinstance(value, dict):
        return {k: _encode(v, k) for k, v in value.items()}
    if isinstance(value, (tuple, list)):
        return [_encode(item) for item in value]
    return value


def to_payload(result: Result | Simulation) -> dict[str, Any]:
    """Devuelve datos listos para json.dumps sin exponer Decimal ni usar float."""
    kind = "simulation" if isinstance(result, Simulation) else "calculation"
    return {"version": 1, "kind": kind, "data": _encode(asdict(result))}
