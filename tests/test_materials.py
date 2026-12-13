from dataclasses import replace
from decimal import Decimal as D

import pytest

from backend.rendei import calculate, simulate, to_payload
from backend.rendei.materials import compare, quote
from backend.rendei.models import Material, Offer, Project, Supplier


def test_M01_compare_delivered_orders(project: Project) -> None:
    result = compare(project)
    a, b = result.orders
    assert (a.subtotal, a.shipping, a.total, a.cash_remaining) == (600, 0, 600, 200)
    assert (b.subtotal, b.shipping, b.total, b.cash_remaining) == (570, 50, 620, 180)
    assert result.cheapest_ids == ("A",)
    assert result.extra_cost == {"A": 0, "B": 20}
    assert result.max_savings == 20


def test_M02_consumption_and_inventory(project: Project) -> None:
    a = compare(project).orders[0]
    assert [row.consumed for row in a.lines] == [120, 160, 20, 40, 20, 40]
    assert [row.remaining_quantity for row in a.lines] == [500, 0, 20, 50, 20, 6]
    assert [row.remaining_value for row in a.lines] == [120, 0, 5, 10, 5, 60]
    assert (a.consumed, a.inventory_value) == (400, 200)


def test_M03_proportional_shipping(project: Project) -> None:
    result = calculate(replace(project, supplier_id="B"))
    b = result.comparison.orders[1]
    assert (b.subtotal, b.shipping, b.total) == (570, 50, 620)
    assert b.consumed_before_shipping == 379
    assert abs(b.consumed - D(379) * 620 / 570) < D("1e-23")
    assert b.consumed.quantize(D(".01")) == D("412.25")
    assert b.inventory_value.quantize(D(".01")) == D("207.75")
    assert result.production.variable_per_batch == b.consumed + 200
    assert abs(sum(line.allocated_shipping for line in b.lines) - 50) < D("1e-23")


@pytest.mark.parametrize("amount,unit", [(D(500), "g"), (D("0.5"), "kg")])
def test_M04_capacity_and_units(project: Project, amount: D, unit: str) -> None:
    base = replace(project.materials[0], usage=amount, unit=unit)
    edited = replace(project, materials=(base, *project.materials[1:]))
    a = compare(edited).orders[0]
    line = a.lines[0]
    assert (line.packages, line.purchased_quantity, line.unit) == (1, 1000, "g")
    assert (line.usage_per_piece, line.cost_per_piece) == (125, 30)
    assert [row.capacity for row in a.lines] == [8, 4, 5, 5, 5, 10]
    assert (a.capacity, a.complete_batches, a.limiting_ids) == (4, 1, ("mezcla",))


def test_all_limiting_materials_and_partial_batch(project: Project) -> None:
    base, mix, *others = project.materials
    tied = replace(project, materials=(replace(base, usage=1000), mix, *others))
    assert compare(tied).orders[0].limiting_ids == ("base", "mezcla")
    extra = replace(project, materials=(base, replace(mix, usage=600), *others))
    order = compare(extra).orders[0]
    assert (order.capacity, order.complete_batches) == (5, 1)
    assert order.limiting_ids == ("mezcla", "crema", "fresas", "chocolate")


def test_M05_liters_in_cream(project: Project) -> None:
    a = project.suppliers[0]
    offers = list(a.offers)
    offers[2] = replace(offers[2], quantity=D("0.1"), unit="L")
    cream = quote(project, replace(a, offers=tuple(offers))).lines[2]
    assert (cream.purchased_quantity, cream.usage_per_piece, cream.consumed) == (100, 20, 20)


def test_M06_cannot_quote_an_incompatible_basket(project: Project) -> None:
    base = replace(project.materials[0], unit="ml")
    with pytest.raises(ValueError, match="incompatibles"):
        compare(replace(project, materials=(base,)))


@pytest.mark.parametrize("stock,packages", [(0, 2), (1, 1), (1001, 0), (1002, 0)])
def test_M07_whole_packages(project: Project, stock: int, packages: int) -> None:
    base = replace(project.materials[0], usage=1001, initial_stock=stock, initial_value=stock)
    order = compare(replace(project, materials=(base,))).orders[1]
    assert order.lines[0].packages == packages
    assert order.shipping == (50 if packages else 0)
    assert order.lines[0].remaining_quantity == stock + 1000 * packages - 1001


def test_M08_insufficient_budget(project: Project) -> None:
    a, b = compare(replace(project, budget=590)).orders
    assert (a.shortfall, b.shortfall) == (10, 30)
    assert a.cash_remaining == b.cash_remaining == 0


def test_M09_add_edit_remove_material(project: Project) -> None:
    a = project.suppliers[0]
    item = Material("extra", "Extra", "reposteria", D(50), "g")
    plus = replace(a, offers=(*a.offers, Offer(item.id, D(100), "g", D(10))))
    edited = replace(project, materials=(*project.materials, item), suppliers=(plus,))
    order = compare(edited).orders[0]
    assert (order.total, order.consumed) == (610, 405)
    more = replace(edited, materials=(*project.materials, replace(item, usage=100)))
    assert compare(more).orders[0].consumed == 410
    restored = compare(replace(more, materials=more.materials[:-1])).orders[0]
    assert (restored.total, restored.consumed) == (600, 400)


def test_M10_remove_custom_price(project: Project) -> None:
    changed = project.with_price("A", "base", None)
    result = simulate(changed).scenario
    a, b = result.comparison.orders
    assert (a.lines[0].price_source, a.lines[0].applied_price) == ("estimado", 250)
    assert (a.total, b.total, result.comparison.max_savings, a.consumed) == (610, 620, 10, 405)
    assert result.production.variable_per_piece == D("151.25")
    assert result.production.full_cost_per_piece == D("161.25")
    assert result.monthly.suggested_price == D("201.5625")
    assert to_payload(result)["data"]["monthly"]["sale_price"] == "201.56"


def test_M11_restore_custom_price(project: Project) -> None:
    changed = project.with_price("A", "base", None).with_price("A", "base", D(240))
    result = calculate(changed)
    a, b = result.comparison.orders
    assert (a.lines[0].offer.reference_price, b.lines[0].applied_price) == (250, 230)
    assert (a.total, a.consumed, result.production.full_cost_per_piece) == (600, 400, 160)
    assert result.monthly.suggested_price == 200


def test_M12_free_is_not_missing(project: Project) -> None:
    free = project.with_price("A", "base", D(0))
    a = compare(free).orders[0]
    assert (a.lines[0].applied_price, a.total, a.consumed) == (0, 360, 280)
    restored = compare(free.with_price("A", "base", None)).orders[0]
    assert (restored.total, restored.lines[0].applied_price) == (610, 250)


def test_M13_S09_missing_reference_and_custom_price(project: Project) -> None:
    a, b = project.suppliers
    blank = replace(a.offers[0], custom_price=None, reference_price=None)
    changed = replace(a, offers=(blank, *a.offers[1:]))
    incomplete = replace(project, suppliers=(changed, b))
    result = calculate(incomplete)
    order = result.comparison.orders[0]
    assert order.lines[0].price_source == "pendiente"
    assert order.total is None and order.issues
    assert result.production is result.monthly is None
    assert result.comparison.cheapest_ids == ()
    assert result.comparison.max_savings is None
    assert calculate(replace(incomplete, supplier_id="B")).monthly is not None
    assert calculate(project).monthly.profit == 800


def test_M14_changed_presentation_resets_custom_price(project: Project) -> None:
    a, b = project.suppliers
    new = a.offers[0].resize(D(500), "g")
    assert (new.reference_price, new.custom_price) == (125, None)
    assert (a.offers[0].price, b.offers[0].price) == (240, 230)
    changed = replace(a, offers=(new, *a.offers[1:]))
    assert quote(project, changed).lines[0].purchase == 125


def test_valued_stock_without_purchase(project: Project) -> None:
    base = replace(project.materials[0], initial_stock=1000, initial_value=220)
    order = compare(replace(project, materials=(base,))).orders[1]
    assert (order.total, order.shipping, order.consumed, order.inventory_value) == (0, 0, 110, 110)
    assert order.cash_remaining == 800


def test_stock_then_new_units_with_shipping(project: Project) -> None:
    base = replace(project.materials[0], initial_stock=200, initial_value=30)
    order = compare(replace(project, materials=(base,))).orders[1]
    assert order.total == 280
    assert order.consumed_before_shipping == 30 + 69
    assert order.consumed == 30 + 84
    assert order.inventory_value == 196
    assert order.inventory_value + order.consumed == base.initial_value + order.total


@pytest.mark.parametrize("quantity,total", [(500, 0), (250, 240)])
def test_stock_missing_valuation(project: Project, quantity: int, total: int) -> None:
    base = replace(project.materials[0], initial_stock=quantity)
    result = calculate(replace(project, materials=(base,)))
    order = result.comparison.orders[0]
    assert order.total == total
    assert "valoración" in order.issues[0]
    assert order.consumed is order.inventory_value is None
    assert result.production is result.monthly is None


def test_zero_subtotal_and_paid_delivery(project: Project) -> None:
    free = replace(project, materials=(project.materials[0],))
    for supplier in free.suppliers:
        free = free.with_price(supplier.id, "base", D(0))
    a, b = compare(free).orders
    assert a.total == a.consumed == a.inventory_value == 0
    assert b.total == 50 and b.issues and b.consumed is None


def test_different_presentations_and_tied_totals(project: Project) -> None:
    a, b = project.suppliers
    other = Supplier("B", D(20), (Offer("base", D(250), "g", D(110)),))
    result = compare(replace(project, materials=(project.materials[0],), suppliers=(a, other)))
    assert result.orders[1].lines[0].packages == 2
    assert result.cheapest_ids == ("A", "B")
    assert result.max_savings == 0
    incomplete = compare(replace(project, suppliers=(replace(other, id="A"), b)))
    assert incomplete.orders[0].total is None and not incomplete.cheapest_ids
    with pytest.raises(ValueError, match="duplicado"):
        replace(project, suppliers=(other, b))
