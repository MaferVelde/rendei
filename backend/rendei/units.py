"""Unidades compatibles y cantidades no negativas, sin aritmética binaria."""

from decimal import Decimal


# Unidad base y factor de conversión dentro de cada dimensión.
_UNITS = {
    "g": ("g", 1), "kg": ("g", 1000),
    "ml": ("ml", 1), "l": ("ml", 1000),
    "cm": ("cm", 1), "m": ("cm", 100),
    "pieza": ("pieza", 1), "piezas": ("pieza", 1),
    "juego": ("juego", 1), "juegos": ("juego", 1),
}


def number(value: Decimal | int, name: str) -> Decimal:
    if type(value) not in (Decimal, int):
        raise ValueError(f"{name} debe ser un entero o Decimal")
    result = Decimal(value)
    if not result.is_finite() or result < 0:
        raise ValueError(f"{name} debe ser finito y no negativo")
    return result


def count(value: int, name: str, minimum: int = 0) -> None:
    if type(value) is not int or value < minimum:
        raise ValueError(f"{name} debe ser un entero de al menos {minimum}")


def _unit(unit: str) -> tuple[str, int]:
    if not isinstance(unit, str) or unit.strip().lower() not in _UNITS:
        raise ValueError(f"Unidad desconocida: {unit}")
    return _UNITS[unit.strip().lower()]


def base_unit(unit: str) -> str:
    return _unit(unit)[0]


def convert(quantity: Decimal | int, source: str, target: str) -> Decimal:
    value = number(quantity, "cantidad")
    base, factor = _unit(source)
    other, divisor = _unit(target)
    if base != other:
        raise ValueError(f"Unidades incompatibles: {source} y {target}")
    if base in ("pieza", "juego") and value != value.to_integral_value():
        raise ValueError(f"La cantidad de {base} debe ser entera")
    return value * factor / divisor


def ceiling_ratio(numerator: Decimal, denominator: Decimal) -> int:
    """Techo de una razón no negativa sin redondear antes de dividir."""
    if denominator <= 0 or numerator < 0:
        raise ValueError("Se requiere un numerador no negativo y divisor positivo")
    quotient, remainder = divmod(numerator, denominator)
    return int(quotient) + int(remainder > 0)
