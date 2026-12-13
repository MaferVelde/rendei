from copy import deepcopy
from dataclasses import replace
from decimal import Decimal as D

import pytest

from backend.rendei import calculate, simulate
from backend.rendei.models import Project


def test_S01_discount_and_deltas(project: Project) -> None:
    result = simulate(project, discount=D(10))
    assert result.original.monthly.profit == 800
    m = result.scenario.monthly
    assert (m.sale_price, m.units_sold, m.revenue, m.monthly_cost) == (180, 20, 3600, 3200)
    assert m.profit == 400
    assert m.actual_margin.quantize(D(".01")) == D("11.11")
    assert (result.price_change, result.revenue_change, result.cost_change) == (-20, -400, 0)
    assert (result.profit_change, result.profit_reduction_percent) == (-400, 50)


@pytest.mark.parametrize("sold,profit", [(33, 790), (34, 820)])
def test_S02_recover_profit_by_unit(project: Project, sold: int, profit: int) -> None:
    result = simulate(project, discount=D(10), units_sold=sold)
    assert result.scenario.monthly.profit == profit
    assert result.required_units == 34


@pytest.mark.parametrize("batches,profit", [(8, 760), (9, 880)])
def test_S03_recover_profit_in_batches(project: Project, batches: int, profit: int) -> None:
    result = simulate(project, discount=D(10), units_sold=4 * batches, batches_per_month=batches)
    assert result.scenario.monthly.profit == profit
    assert (result.required_batches, result.required_units_full_batches) == (9, 36)


def test_S04_reset_does_not_mutate_original(project: Project) -> None:
    saved = deepcopy(project)
    altered = simulate(
        project, discount=D(10), units_sold=25, pieces_per_batch=5, hours=D(3),
        hourly_rate=D(90), material_prices={"base": D(220)},
    )
    assert project == saved
    reset = simulate(project)
    assert reset.original == reset.scenario == altered.original == calculate(saved)
    assert (reset.discount, reset.scenario.monthly.units_sold) == (0, 20)
    assert (reset.scenario.monthly.sale_price, reset.scenario.monthly.profit) == (200, 800)
    assert (reset.profit_change, reset.profit_reduction_percent) == (0, 0)


def test_material_and_labor_change_without_repricing(project: Project) -> None:
    result = simulate(project, material_prices={"base": None}, hours=D(3), hourly_rate=D(100))
    changed = result.scenario
    assert changed.comparison.orders[0].total == 610
    assert changed.production.labor == 300
    assert changed.production.variable_per_batch == 745
    assert changed.monthly.sale_price == 200
    assert (changed.monthly.profit, result.profit_change) == (75, -725)
    assert result.required_units == 73
    assert result.required_units_full_batches == 76


@pytest.mark.parametrize("discount", [D("-0.01"), D(100), D(101), D("NaN")])
def test_invalid_discount(project: Project, discount: D) -> None:
    with pytest.raises(ValueError):
        simulate(project, discount=discount)


def test_explicit_price_then_discount(project: Project) -> None:
    result = simulate(project, sale_price=D(250), discount=D(20))
    assert result.scenario.monthly.sale_price == 200
    assert result.profit_change == 0


@pytest.mark.parametrize("supplier,sold", [("A", 6), ("A", 7), ("B", 4), ("B", 11)])
def test_no_extra_unit_from_repeating_decimals(project: Project, supplier: str, sold: int) -> None:
    product = replace(project.product, units_sold=sold)
    scenario = simulate(replace(project, product=product, supplier_id=supplier))
    assert scenario.required_units == sold
    assert scenario.profit_change == 0


def test_real_fraction_above_integer_requires_next_sale(project: Project) -> None:
    scenario = simulate(project, sale_price=D("199.9999999"))
    assert scenario.required_units == 21
    assert scenario.required_units_full_batches == 24
