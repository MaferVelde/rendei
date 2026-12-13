import json
from dataclasses import replace
from decimal import Decimal as D

import pytest

from backend.rendei import build_project, calculate, simulate, to_payload
from backend.rendei.catalog import DATA, read_json
from backend.rendei.models import Project


def test_catalog_is_simulated_and_price_is_local(project: Project) -> None:
    catalog = read_json(DATA / "catalog_v1.json")
    assert catalog["categories"] == ["reposteria", "corte_y_confeccion", "artesanias"]
    assert catalog["simulated"] and project.simulated
    assert project.currency == "MXN"
    assert catalog["locality"] == "Los Mochis, Sinaloa"
    assert project.materials[-1].name == "Caja, cordón y etiqueta"
    a, b = project.suppliers
    assert a.offers[0].reference_price == 250
    assert a.offers[0].price == 240
    assert b.offers[0].price == 230
    assert a.offers[0].source == "personalizado"
    assert b.offers[0].source == "estimado"


@pytest.mark.parametrize("change", ["version", "simulated", "size", "unknown", "duplicate"])
def test_invalid_catalog_or_example(change: str) -> None:
    catalog = read_json(DATA / "catalog_v1.json")
    example = read_json(DATA / "examples" / "cheesecake_brownie.json")
    if change == "version":
        example["catalog_version"] = 2
    elif change == "simulated":
        catalog["simulated"] = False
    elif change == "size":
        example["custom_prices"][0]["quantity"] = 2
    elif change == "unknown":
        example["materials"][0]["id"] = "desconocido"
    else:
        example["materials"].append(example["materials"][0])
    with pytest.raises(ValueError):
        build_project(catalog, example)


def test_V06_size_does_not_change_yield(project: Project) -> None:
    changed = replace(project.product, diameter_cm=12, weight_g=350, variant="mediano")
    result = calculate(replace(project, product=changed))
    assert result.product.pieces_per_batch == 4
    assert result.product.diameter_cm == 12
    assert result.product.weight_g == 350
    assert project.product.diameter_cm == 10


def test_json_contract_and_rounding(project: Project) -> None:
    result = calculate(replace(project, sale_price=D("160.005")))
    payload = json.loads(json.dumps(to_payload(result), allow_nan=False))
    assert (payload["version"], payload["kind"]) == (1, "calculation")
    data = payload["data"]
    assert data["simulated"] is True
    assert data["monthly"]["sale_price"] == "160.01"
    assert data["monthly"]["revenue"] == "3200.10"
    assert result.monthly.sale_price == D("160.005")
    assert data["comparison"]["orders"][1]["consumed"] == "412.25"
    assert data["production"]["planned_monthly_units"] == 20
    assert data["product"]["variant"] is None
    assert data["comparison"]["orders"][0]["lines"][2]["applied_price"] == "25.00"


def test_simulation_is_json_serializable(project: Project) -> None:
    payload = to_payload(simulate(project, discount=10))
    assert payload["kind"] == "simulation"
    data = json.loads(json.dumps(payload, allow_nan=False))["data"]
    assert data["scenario"]["monthly"]["actual_margin"] == "11.11"
    assert data["original"]["monthly"]["profit"] == "800.00"
    assert data["required_units"] == 34
