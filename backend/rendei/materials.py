"""Compra de un lote, capacidad que cubre el pedido y plan mensual independiente."""

from dataclasses import dataclass, replace
from decimal import Decimal
from typing import Iterable

from .models import ZERO, Material, Offer, Product, Project, Supplier
from .units import base_unit, ceiling_ratio, convert


@dataclass(frozen=True)
class Line:
    material: Material
    offer: Offer | None
    price_source: str
    applied_price: Decimal | None
    unit: str
    batch_usage: Decimal
    usage_per_piece: Decimal
    initial_quantity: Decimal
    packages: int | None
    purchased_quantity: Decimal | None
    purchase: Decimal | None
    remaining_quantity: Decimal | None
    capacity: int | None
    monthly_packages: int | None
    allocated_shipping: Decimal | None = None
    consumed_before_shipping: Decimal | None = None
    consumed: Decimal | None = None
    cost_per_piece: Decimal | None = None
    remaining_value: Decimal | None = None


@dataclass(frozen=True)
class Order:
    supplier_id: str
    lines: tuple[Line, ...]
    subtotal: Decimal | None
    shipping: Decimal | None
    total: Decimal | None
    cash_remaining: Decimal | None
    shortfall: Decimal | None
    consumed_before_shipping: Decimal | None
    consumed: Decimal | None
    inventory_value: Decimal | None
    capacity: int | None
    complete_batches: int | None
    limiting_ids: tuple[str, ...]
    issues: tuple[str, ...]


@dataclass(frozen=True)
class Comparison:
    orders: tuple[Order, ...]
    cheapest_ids: tuple[str, ...]
    extra_cost: dict[str, Decimal]
    max_savings: Decimal | None


def _line(material: Material, offer: Offer | None, product: Product) -> Line:
    unit = base_unit(material.unit)
    pieces = product.pieces_per_batch
    usage = convert(material.usage, material.unit, unit)
    per_piece = material.packaging if material.per_piece is None else material.per_piece
    if per_piece:
        usage *= pieces
    stock = convert(material.initial_stock, material.unit, unit)
    size = convert(offer.quantity, offer.unit, unit) if offer else None
    price = offer.price if offer else None

    def packages_for(batches: int) -> int | None:
        missing = max(ZERO, usage * batches - stock)
        if not missing:
            return 0
        return ceiling_ratio(missing, size) if size is not None else None

    packages = packages_for(1)
    purchased = None if packages is None else (size or ZERO) * packages
    cost = ZERO if packages == 0 else None
    if price is not None and packages is not None:
        cost = price * packages
    remaining = None if purchased is None else stock + purchased - usage
    capacity = None
    if usage and purchased is not None:
        # Multiplicar primero evita truncar una capacidad exacta al dividir por pieza.
        capacity = int(((stock + purchased) * pieces) // usage)
    return Line(
        material=material, offer=offer, price_source=offer.source if offer else "pendiente",
        applied_price=price, unit=unit, batch_usage=usage, usage_per_piece=usage / pieces,
        initial_quantity=stock, packages=packages, purchased_quantity=purchased,
        purchase=cost, remaining_quantity=remaining, capacity=capacity,
        monthly_packages=packages_for(product.batches_per_month),
    )


def _sum_known(values: Iterable[Decimal | None]) -> Decimal | None:
    """Una fila pendiente impide presentar el total como definitivo."""
    total = ZERO
    for value in values:
        if value is None:
            return None
        total += value
    return total


def _value(line: Line, subtotal: Decimal, delivery: Decimal, pieces: int) -> Line:
    """Primero se consume el inventario histórico y luego la compra nueva."""
    purchase = line.purchase
    if purchase is None:
        return line
    shipping = delivery * purchase / subtotal if subtotal else ZERO
    stock = line.initial_quantity
    initial_value = line.material.initial_value
    line = replace(line, allocated_shipping=shipping)
    if stock and initial_value is None:
        return line

    used_stock = min(stock, line.batch_usage)
    used_new = line.batch_usage - used_stock
    old_cost = (initial_value or ZERO) * used_stock / stock if stock else ZERO
    quantity = line.purchased_quantity
    before = old_cost + (purchase * used_new / quantity if quantity else ZERO)
    consumed = old_cost + ((purchase + shipping) * used_new / quantity if quantity else ZERO)
    return replace(
        line, consumed_before_shipping=before, consumed=consumed,
        cost_per_piece=consumed / pieces,
        remaining_value=(initial_value or ZERO) + purchase + shipping - consumed,
    )


def quote(project: Project, supplier: Supplier) -> Order:
    product = project.product
    offers = {offer.material_id: offer for offer in supplier.offers}
    lines = tuple(_line(m, offers.get(m.id), product) for m in project.materials)
    issues = []
    for line in lines:
        if line.purchase is None:
            issues.append(f"{line.material.id}: falta presentación o precio")
        if line.initial_quantity and line.material.initial_value is None:
            issues.append(f"{line.material.id}: falta valoración inicial")

    capacity = None
    if all(line.capacity is not None for line in lines if line.batch_usage):
        capacity = min(line.capacity for line in lines if line.capacity is not None)
    limiting = tuple(
        line.material.id for line in lines if capacity is not None and line.capacity == capacity
    )
    subtotal = _sum_known(line.purchase for line in lines)
    shipping = total = cash = shortfall = None
    if all(line.packages is not None for line in lines):
        shipping = supplier.shipping if any(line.packages for line in lines) else ZERO
    if subtotal is not None and shipping is not None:
        total = subtotal + shipping
        cash = max(ZERO, project.budget - total)
        shortfall = max(ZERO, total - project.budget)
        if not subtotal and shipping:
            issues.append("Envío sin base para prorratear")
        else:
            lines = tuple(_value(line, subtotal, shipping, product.pieces_per_batch) for line in lines)

    return Order(
        supplier_id=supplier.id, lines=lines, subtotal=subtotal, shipping=shipping, total=total,
        cash_remaining=cash, shortfall=shortfall,
        consumed_before_shipping=_sum_known(line.consumed_before_shipping for line in lines),
        consumed=_sum_known(line.consumed for line in lines),
        inventory_value=_sum_known(line.remaining_value for line in lines), capacity=capacity,
        complete_batches=None if capacity is None else capacity // product.pieces_per_batch,
        limiting_ids=limiting, issues=tuple(issues),
    )


def compare(project: Project) -> Comparison:
    """Misma receta y existencias para todos. Un pedido incierto impide declarar ganador."""
    orders = tuple(quote(project, supplier) for supplier in project.suppliers)
    totals = {o.supplier_id: o.total for o in orders if o.total is not None}
    if len(totals) != len(orders) or any(o.issues for o in orders):
        return Comparison(orders, (), {}, None)
    minimum = min(totals.values())
    extra = {key: value - minimum for key, value in totals.items()}
    cheapest = tuple(key for key, delta in extra.items() if delta == 0)
    return Comparison(orders, cheapest, extra, max(extra.values()))
