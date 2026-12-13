from dataclasses import replace
from decimal import Decimal as D

import pytest

from backend.rendei import calculate, simulate
from backend.rendei.models import Project


def test_C01_margin_on_sales_and_break_even(project: Project) -> None:
    m = calculate(project).monthly
    assert (m.units_sold, m.target_margin, m.suggested_price, m.sale_price) == (20, 20, 200, 200)
    assert (m.revenue, m.monthly_cost, m.profit, m.profit_per_piece) == (4000, 3200, 800, 40)
    assert (m.actual_margin, m.contribution, m.break_even_units) == (20, 50, 4)


@pytest.mark.parametrize("sold,profit", [(3, -50), (4, 0)])
def test_C02_break_even_at_fixed_price(project: Project, sold: int, profit: int) -> None:
    m = simulate(project, units_sold=sold).scenario.monthly
    assert (m.sale_price, m.profit, m.break_even_units) == (200, profit, 4)


@pytest.mark.parametrize("margin", [-1, 100, 105])
def test_C03_invalid_margin(project: Project, margin: int) -> None:
    with pytest.raises(ValueError):
        replace(project, target_margin=margin)


def test_C03_zero_margin(project: Project) -> None:
    m = calculate(replace(project, target_margin=0)).monthly
    assert (m.suggested_price, m.profit, m.actual_margin) == (160, 0, 0)


def test_C04_no_production_or_sales(project: Project) -> None:
    product = replace(project.product, units_sold=0, batches_per_month=0)
    result = calculate(replace(project, product=product))
    assert result.production.full_cost_per_piece is None
    assert result.production.planned_monthly_units == 0
    assert all(line.monthly_packages == 0 for line in result.comparison.orders[0].lines)
    m = result.monthly
    assert (m.revenue, m.monthly_cost, m.profit) == (0, 200, -200)
    assert m.actual_margin is m.suggested_price is m.profit_per_piece is None
    assert m.break_even_units is None


def test_C05_price_below_full_cost(project: Project) -> None:
    m = calculate(replace(project, sale_price=155)).monthly
    assert (m.contribution, m.profit, m.break_even_units) == (5, -100, 40)


@pytest.mark.parametrize("price,profit", [(140, -400), (150, -200), (0, -3200)])
def test_C06_no_break_even(project: Project, price: int, profit: int) -> None:
    result = simulate(project, sale_price=D(price))
    m = result.scenario.monthly
    assert m.profit == profit and m.break_even_units is None
    assert result.required_units is result.required_units_full_batches is None
    if not price:
        assert m.actual_margin is None


def test_no_fixed_costs(project: Project) -> None:
    costs = replace(project.costs, monthly_fixed=0)
    m = calculate(replace(project, costs=costs, sale_price=150)).monthly
    assert m.break_even_units == 0 and m.profit == 0


@pytest.mark.parametrize("supplier", ["A", "B"])
def test_zero_margin_with_repeating_unit_cost(project: Project, supplier: str) -> None:
    product = replace(project.product, pieces_per_batch=3, units_sold=15)
    result = calculate(replace(project, product=product, supplier_id=supplier, target_margin=0))
    assert result.monthly.profit == 0
    assert result.monthly.break_even_units == 15
