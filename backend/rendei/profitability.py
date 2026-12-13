"""Rentabilidad mensual antes de impuestos, suponiendo producción vendida."""

from dataclasses import dataclass
from decimal import ROUND_CEILING, Decimal, localcontext

from .models import ZERO, Project
from .production import Production


@dataclass(frozen=True)
class Profitability:
    target_margin: Decimal
    suggested_price: Decimal | None
    sale_price: Decimal | None
    units_sold: int
    contribution: Decimal | None
    revenue: Decimal
    monthly_cost: Decimal
    profit: Decimal
    profit_per_piece: Decimal | None
    actual_margin: Decimal | None
    break_even_units: int | None
    margin_gap: Decimal | None = None
    warnings: tuple[str, ...] = ()


def units_for_profit(target: Decimal, fixed: Decimal, contribution: Decimal | None) -> int | None:
    needed = target + fixed
    if needed <= 0:
        return 0
    if contribution is None or contribution <= 0:
        return None
    # Las divisiones periódicas se calculan con 28 cifras. Reservamos las seis
    # últimas como guarda para que 6.000…0001 por ruido aritmético no dé 7.
    with localcontext(prec=22):
        ratio = needed / contribution
    return int(ratio.to_integral_value(rounding=ROUND_CEILING))


def profitability(project: Project, production: Production) -> Profitability:
    sold = project.product.units_sold
    variable = production.variable_per_piece
    fixed = project.costs.monthly_fixed
    full = production.full_cost_per_piece
    retained = 1 - project.target_margin / 100
    suggested = full / retained if full is not None else None
    price = project.sale_price if project.sale_price is not None else suggested
    contribution = None if price is None else price - variable
    monthly_cost = variable * sold + fixed
    if sold and price == suggested:
        # Misma fórmula sobre el total, sin volver a multiplicar un precio periódico.
        revenue = monthly_cost / retained
    else:
        revenue = price * sold if price is not None else ZERO
    profit = revenue - monthly_cost
    margin = profit * 100 / revenue if revenue else None
    gap = margin - project.target_margin if margin is not None else None
    warnings = []
    if contribution is not None and contribution < 0:
        warnings.append("below_variable")
    if profit < 0:
        warnings.append("loss")
    # Comparar precios antes de redondear evita falsas alertas por decimales periódicos.
    if price is not None and suggested is not None and price < suggested:
        warnings.append("below_target")
    return Profitability(
        target_margin=project.target_margin, suggested_price=suggested, sale_price=price,
        units_sold=sold, contribution=contribution, revenue=revenue, monthly_cost=monthly_cost,
        profit=profit, profit_per_piece=profit / sold if sold else None,
        actual_margin=margin, margin_gap=gap, warnings=tuple(warnings),
        break_even_units=units_for_profit(ZERO, fixed, contribution),
    )
