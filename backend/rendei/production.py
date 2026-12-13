"""Del consumo del lote a los costos unitarios y el plan del mes."""

from dataclasses import dataclass
from decimal import Decimal

from .materials import Order
from .models import ZERO, Costs, Product
from .units import ceiling_ratio


@dataclass(frozen=True)
class Production:
    inputs: Costs
    materials_including_packaging: Decimal
    packaging_per_piece: Decimal
    labor: Decimal
    other_variable_costs: Decimal
    variable_per_batch: Decimal
    variable_per_piece: Decimal
    planned_monthly_units: int
    full_cost_per_piece: Decimal | None
    additional_batches: int = 0


def production_costs(order: Order, product: Product, costs: Costs) -> Production | None:
    if order.consumed is None:
        return None
    packaging = ZERO
    for line in order.lines:
        if line.material.packaging:
            if line.consumed is None:
                return None
            packaging += line.consumed
    labor = costs.hours * costs.hourly_rate
    overhead = (
        costs.electricity + costs.gas + costs.water + costs.refrigeration
        + costs.transport + costs.other
    )
    variable = order.consumed + labor + overhead
    unit = variable / product.pieces_per_batch
    full = unit + costs.monthly_fixed / product.units_sold if product.units_sold else None
    planned = product.pieces_per_batch * product.batches_per_month
    excess = max(0, product.units_sold - planned)
    return Production(
        inputs=costs, materials_including_packaging=order.consumed,
        packaging_per_piece=packaging / product.pieces_per_batch, labor=labor,
        other_variable_costs=overhead, variable_per_batch=variable, variable_per_piece=unit,
        planned_monthly_units=planned,
        full_cost_per_piece=full,
        additional_batches=ceiling_ratio(Decimal(excess), Decimal(product.pieces_per_batch)),
    )
