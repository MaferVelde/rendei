"""Cálculo y comparación de escenarios sin modificar las entradas."""

from dataclasses import dataclass, replace
from decimal import Decimal
from typing import Mapping

from .materials import Comparison, compare
from .models import ZERO, Product, Project
from .production import Production, production_costs
from .profitability import Profitability, profitability, units_for_profit
from .units import number


@dataclass(frozen=True)
class Result:
    simulated: bool
    currency: str
    product: Product
    budget: Decimal
    supplier_id: str
    comparison: Comparison
    production: Production | None
    monthly: Profitability | None


@dataclass(frozen=True)
class Simulation:
    original: Result
    scenario: Result
    discount: Decimal
    price_change: Decimal | None
    revenue_change: Decimal | None
    cost_change: Decimal | None
    profit_change: Decimal | None
    profit_reduction_percent: Decimal | None
    required_units: int | None
    required_batches: int | None
    required_units_full_batches: int | None


def calculate(project: Project) -> Result:
    comparison = compare(project)
    selected = next(o for o in comparison.orders if o.supplier_id == project.supplier_id)
    production = production_costs(selected, project.product, project.costs)
    monthly = profitability(project, production) if production is not None else None
    return Result(
        project.simulated, project.currency, project.product, project.budget,
        project.supplier_id, comparison, production, monthly,
    )


def simulate(
    project: Project, *, discount: Decimal = ZERO, sale_price: Decimal | None = None,
    units_sold: int | None = None, pieces_per_batch: int | None = None,
    batches_per_month: int | None = None, hours: Decimal | None = None,
    hourly_rate: Decimal | None = None,
    material_prices: Mapping[str, Decimal | None] | None = None,
) -> Simulation:
    """Los cambios de volumen conservan el precio original salvo reemplazo explícito."""
    discount = number(discount, "discount")
    if discount >= 100:
        raise ValueError("El descuento debe ser menor a 100 %")
    original = calculate(project)
    product = project.product
    costs = project.costs
    product = replace(
        product,
        units_sold=product.units_sold if units_sold is None else units_sold,
        pieces_per_batch=product.pieces_per_batch if pieces_per_batch is None else pieces_per_batch,
        batches_per_month=product.batches_per_month if batches_per_month is None else batches_per_month,
    )
    costs = replace(
        costs, hours=costs.hours if hours is None else hours,
        hourly_rate=costs.hourly_rate if hourly_rate is None else hourly_rate,
    )
    changed = replace(project, product=product, costs=costs)
    for key, material_price in (material_prices or {}).items():
        changed = changed.with_price(project.supplier_id, key, material_price)

    base = original.monthly
    price = base.sale_price if base else None
    if sale_price is not None:
        price = number(sale_price, "sale_price")
    if price is not None:
        changed = replace(changed, sale_price=price * (1 - discount / 100))
    elif discount and base is not None:
        raise ValueError("No hay un precio de venta para descontar")

    return _differences(original, calculate(changed), discount, costs.monthly_fixed)


def _differences(
    original: Result, scenario: Result, discount: Decimal, fixed: Decimal,
) -> Simulation:
    base = original.monthly
    current = scenario.monthly
    price_delta = revenue_delta = cost_delta = profit_delta = reduction = None
    required = batches = full_units = None
    if base is not None and current is not None:
        if base.sale_price is not None and current.sale_price is not None:
            price_delta = current.sale_price - base.sale_price
        revenue_delta = current.revenue - base.revenue
        cost_delta = current.monthly_cost - base.monthly_cost
        profit_delta = current.profit - base.profit
        if base.profit > 0:
            reduction = -profit_delta * 100 / base.profit
        required = units_for_profit(base.profit, fixed, current.contribution)
        if required is not None:
            pieces = scenario.product.pieces_per_batch
            batches = (required + pieces - 1) // pieces
            full_units = batches * pieces
    return Simulation(
        original, scenario, discount, price_delta, revenue_delta, cost_delta, profit_delta,
        reduction, required, batches, full_units,
    )
