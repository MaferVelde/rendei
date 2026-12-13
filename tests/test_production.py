from dataclasses import replace
from decimal import Decimal as D

import pytest

from backend.rendei import calculate, simulate
from backend.rendei.models import Costs, Project


def test_C01_batch_and_month_are_separate(project: Project) -> None:
    result = calculate(project)
    p = result.production
    assert (p.materials_including_packaging, p.packaging_per_piece) == (400, 10)
    assert (p.labor, p.other_variable_costs, p.inputs.monthly_fixed) == (160, 40, 200)
    assert (p.variable_per_batch, p.variable_per_piece, p.full_cost_per_piece) == (600, 150, 160)
    assert p.planned_monthly_units == 20
    order = result.comparison.orders[0]
    assert [row.monthly_packages for row in order.lines] == [3, 5, 4, 4, 4, 2]
    assert order.total == 600
    assert result.monthly.monthly_cost == 3200


@pytest.mark.parametrize("batches,sold,expected", [(4, 20, 132), (5, 25, 130)])
def test_M15_M16_five_pieces(project: Project, batches: int, sold: int, expected: int) -> None:
    result = simulate(
        project, pieces_per_batch=5, batches_per_month=batches, units_sold=sold,
    ).scenario
    a, b = result.comparison.orders
    base, packaging = a.lines[0], a.lines[-1]
    assert (base.usage_per_piece, base.cost_per_piece) == (100, 24)
    assert (packaging.batch_usage, packaging.consumed) == (5, 50)
    assert packaging.monthly_packages == (2 if sold == 20 else 3)
    assert b.lines[-1].batch_usage == 5
    assert (a.total, a.consumed, a.inventory_value) == (600, 410, 190)
    assert result.production.variable_per_piece == 122
    assert result.production.full_cost_per_piece == expected
    assert result.production.planned_monthly_units == sold


def test_independent_costs_and_shipping(project: Project) -> None:
    costs = Costs(
        hours=D("1.5"), hourly_rate=D(100), electricity=D(10), gas=D(15),
        water=D(5), refrigeration=D(3), transport=D(12), other=D(4), monthly_fixed=D(300),
    )
    result = calculate(replace(project, costs=costs, supplier_id="B"))
    consumed = result.comparison.orders[1].consumed
    assert result.production.variable_per_batch == consumed + 150 + 49
    assert result.monthly.monthly_cost == (consumed + 199) * 5 + 300


@pytest.mark.parametrize("record,field,value", [
    ("product", "pieces_per_batch", 0), ("product", "units_sold", D("2.5")),
    ("product", "units_sold", -1), ("product", "batches_per_month", -1),
    ("product", "diameter_cm", 0), ("product", "pieces_per_batch", True),
    ("offer", "quantity", 0), ("offer", "custom_price", -1), ("offer", "reference_price", -1),
    ("material", "usage", -1), ("material", "initial_stock", -1),
    ("material", "initial_value", -1), ("costs", "hourly_rate", -1),
    ("costs", "gas", -1), ("costs", "hours", -2), ("costs", "monthly_fixed", -10),
    ("project", "budget", -10), ("project", "sale_price", -1), ("supplier", "shipping", -1),
])
def test_C07_reject_invalid_inputs(project: Project, record: str, field: str, value: object) -> None:
    records = {
        "product": project.product, "offer": project.suppliers[0].offers[0],
        "material": project.materials[0], "costs": project.costs, "project": project,
        "supplier": project.suppliers[0],
    }
    with pytest.raises(ValueError):
        replace(records[record], **{field: value})
