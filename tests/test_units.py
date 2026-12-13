from decimal import Decimal as D

import pytest

from backend.rendei.units import convert


@pytest.mark.parametrize("quantity,source,target,expected", [
    ("0.5", "kg", "g", "500"), ("125", "g", "kg", "0.125"),
    ("0.1", "L", "ml", "100"), ("80", "ml", "L", "0.08"),
    ("2.45", "m", "cm", "245"), ("25", "cm", "m", "0.25"),
    ("3", "piezas", "pieza", "3"), ("4", "juego", "juegos", "4"),
])
def test_convert(quantity: str, source: str, target: str, expected: str) -> None:
    assert convert(D(quantity), source, target) == D(expected)


@pytest.mark.parametrize("source,target", [
    ("kg", "ml"), ("g", "ml"), ("juego", "g"), ("pieza", "juego"), ("m", "g"),
])
def test_M06_incompatible_units(source: str, target: str) -> None:
    with pytest.raises(ValueError, match="incompatibles"):
        convert(500, source, target)


@pytest.mark.parametrize("value,unit", [
    (D("-1"), "kg"), (D("0.5"), "juego"), (D("1.25"), "pieza"),
    (D("NaN"), "g"), (D("Infinity"), "ml"), (D(1), "taza"),
])
def test_invalid_quantities_or_units(value: D, unit: str) -> None:
    with pytest.raises(ValueError):
        convert(value, unit, unit)
