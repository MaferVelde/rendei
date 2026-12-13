"""Fase 3.3. Los casos pasan por la misma adaptación que el formulario."""
from decimal import Decimal as D

import pytest

from backend.rendei import calculate
from frontend.adapter import BASE, FieldError, adapt_form, evaluate


def result(**fields):
    return evaluate(fields)["data"]["original"]


@pytest.fixture
def vanilla():
    return {
        "materials": [m.id for m in BASE.materials] + ["vanilla"],
        "name_vanilla": "Vainilla", "use_vanilla": "10", "unit_vanilla": "ml",
        "pack_A_vanilla": "0,1", "packUnit_A_vanilla": "l", "price_A_vanilla": "50",
    }


@pytest.mark.parametrize("category,name,material,usage", [
    ("corte_y_confeccion", "Vestido casual", "tela", "180"),
    ("artesanias", "Vela aromática", "cera", "900"),
])
def test_templates(category, name, material, usage):
    data = result(category=category)
    assert data["product"]["name"] == name
    assert data["product"]["diameter_cm"] is None
    for order in data["comparison"]["orders"]:
        assert len(order["lines"]) == 6 and not order["issues"]
        assert order["lines"][0]["material"]["id"] == material
        assert order["lines"][0]["batch_usage"] == usage
    assert data["monthly"]["profit"] != "800.00"


def test_M13_vanilla_then_restore(vanilla):
    data = result(**vanilla)
    a, b = data["comparison"]["orders"]
    line = a["lines"][-1]
    assert (line["consumed"], line["cost_per_piece"]) == ("5.00", "1.25")
    assert (D(line["remaining_quantity"]), line["capacity"]) == (D(90), 40)
    assert (a["total"], a["inventory_value"]) == ("650.00", "245.00")
    p = data["production"]
    assert (p["variable_per_piece"], p["full_cost_per_piece"]) == ("151.25", "161.25")
    assert b["total"] is None and b["issues"] and not data["comparison"]["cheapest_ids"]
    pending = result(**vanilla, supplier="B", discount="10")
    assert pending["monthly"] is None
    free = result(**vanilla, supplier="B", price_B_vanilla=0)
    assert free["comparison"]["orders"][1]["total"] == "620.00"
    assert free["monthly"]["profit"] == "815.31"
    vanilla["materials"].pop()
    assert result(**vanilla) == result()


def test_empty_then_create_per_piece_and_stock():
    form = dict(category="personalizado", product="Pulsera", materials=[])
    with pytest.raises(FieldError, match="Agrega"):
        result(**form)
    form.update(materials=["h1"], name_h1="Hilo", unit_h1="cm", use_h1="25",
                basis_h1="piece", pieces=4, packUnit_A_h1="m", stock_h1="200")
    data = result(**form)
    assert data["production"] is None and not data["comparison"]["cheapest_ids"]
    order = result(**form, value_h1="40")["comparison"]["orders"][0]
    assert (order["total"], order["consumed"], order["inventory_value"]) == ("0.00", "20.00", "20.00")
    assert order["lines"][0]["batch_usage"] == "100"
    assert order["capacity"] == 8 and order["limiting_ids"] == ["h1"]


@pytest.mark.parametrize("key,value", [
    ("unit_vanilla", "kg"), ("packUnit_A_vanilla", "pieza"), ("unit_vanilla", "oz"),
    ("name_vanilla", " "), ("basis_vanilla", "other"), ("materials", ["base", "base"]),
    ("stock_empaque", "0.5"), ("value_vanilla", "1"), ("gas", "-2"), ("sales", "0.4"),
    ("scenarioPrice", "-1"), ("scenarioSales", "1.2"), ("category", "unknown"),
    ("priceMode", "commercial"),
])
def test_invalid_edits(vanilla, key, value):
    with pytest.raises(FieldError):
        result(**{**vanilla, key: value})


def test_commercial_constant_preserves_precision():
    for supplier, expected in [("A", D(800)), ("B", D("738.771929824561403508771930"))]:
        form = dict(priceMode="commercial", commercial="200", sales="20", supplier=supplier)
        project, _ = adapt_form(form)
        monthly = calculate(project).monthly
        assert (monthly.sale_price, monthly.revenue, monthly.profit) == (200, 4000, expected)
        m = result(**form)["monthly"]
        if supplier == "B":
            assert (m["suggested_price"], m["profit"], m["profit_per_piece"]) == ("203.83", "738.77", "36.94")
            assert m["margin_gap"] == "-1.53" and m["warnings"] == ["below_target"]
        else:
            assert m["break_even_units"] == 4 and m["margin_gap"] == "0.00"


def test_C01_S01_S03_costs_and_capacity():
    p = result(gas=10, water=5, refrigeration=8, transport=12, other=15)["production"]
    assert (p["other_variable_costs"], p["variable_per_batch"]) == ("90.00", "650.00")
    data = evaluate({"scenarioSales": 25, "scenarioPrice": 200, "discount": 10})["data"]
    base, scenario = data["original"], data["scenario"]
    assert base["monthly"]["profit"] == "800.00"
    assert base["production"]["variable_per_piece"] == "150.00"
    assert base["production"]["additional_batches"] == 0
    assert scenario["production"]["additional_batches"] == 2
    assert scenario["monthly"]["profit"] == "550.00"
    assert (data["required_units"], data["required_units_full_batches"]) == (34, 36)
    assert result(sales=21)["production"]["additional_batches"] == 1
    assert result(sales=10)["monthly"]["suggested_price"] == "212.50"


def test_price_warnings_and_zero():
    m = result(priceMode="commercial", commercial=0)["monthly"]
    assert m["profit"] == "-3200.00" and m["actual_margin"] is None
    assert m["warnings"] == ["below_variable", "loss", "below_target"]
    assert result(sales=0)["monthly"]["profit"] == "-200.00"
    with pytest.raises(FieldError, match="precio"):
        evaluate({"sales": 0, "scenarioSales": 2})
