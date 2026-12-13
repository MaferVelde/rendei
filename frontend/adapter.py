"""Adaptación del formulario al motor. No depende del servidor HTTP."""

from dataclasses import replace
from decimal import Decimal
import re

from backend.rendei import load_project, simulate, to_payload
from backend.rendei.models import Project, Supplier
from backend.rendei.units import base_unit

BASE = load_project()


class FieldError(ValueError):
    """Solo expone mensajes de validación definidos por el adaptador."""

    def __init__(self, field: str, message: str):
        self.field = field
        super().__init__(message)


def number(
    form: dict, key: str, default: Decimal | int, *, positive: bool = False,
    integer: bool = False,
) -> Decimal:
    value = form.get(key, default)
    if type(value) not in (str, int, Decimal):
        raise FieldError(key, "Introduce un número válido.")
    raw = str(value)
    if not raw:
        raise FieldError(key, "Completa este campo.")
    if raw.startswith("-"):
        raise FieldError(key, "El valor no puede ser negativo.")
    if len(raw) > 14 or not re.fullmatch(r"[0-9]+(?:[.,][0-9]+)?|[.,][0-9]+", raw):
        raise FieldError(key, "Usa un número sin separadores de miles.")
    parsed = Decimal(raw.replace(",", "."))
    if parsed > 10_000_000:
        raise FieldError(key, "El máximo es 10 000 000.")
    if positive and not parsed:
        raise FieldError(key, "El valor debe ser mayor que cero.")
    if integer and parsed != parsed.to_integral_value():
        raise FieldError(key, "Introduce una cantidad entera.")
    if key in ("margin", "discount") and parsed >= 100:
        raise FieldError(key, "El porcentaje debe ser menor que 100 %.")
    return parsed


def _supplier(form: dict, supplier: Supplier) -> Supplier:
    offers = []
    for offer in supplier.offers:
        suffix = f"{supplier.id}_{offer.material_id}"
        quantity = number(
            form, "pack_" + suffix, offer.quantity, positive=True,
            integer=base_unit(offer.unit) in ("pieza", "juego"),
        )
        if quantity != offer.quantity:
            offer = offer.resize(quantity, offer.unit)
        key = "price_" + suffix
        if key in form:
            price = None if form[key] in ("", None) else number(form, key, 0)
            offer = replace(offer, custom_price=price)
        offers.append(offer)
    shipping = number(form, "ship_" + supplier.id, supplier.shipping)
    return replace(supplier, offers=tuple(offers), shipping=shipping)


def adapt_form(form: dict) -> tuple[Project, Decimal]:
    if not isinstance(form, dict):
        raise FieldError("", "Se esperaba un formulario.")
    selected = form.get("supplier", BASE.supplier_id)
    if selected not in tuple(s.id for s in BASE.suppliers):
        raise FieldError("supplier", "Selecciona un proveedor disponible.")

    product = BASE.product
    pieces = int(number(form, "pieces", product.pieces_per_batch, positive=True, integer=True))
    batches = int(number(form, "batches", product.batches_per_month, integer=True))
    discount = number(form, "discount", 0)
    if not batches and discount:
        raise FieldError("discount", "Para aplicar un descuento se requieren ventas.")
    product = replace(
        product, diameter_cm=number(form, "size", product.diameter_cm, positive=True),
        pieces_per_batch=pieces, batches_per_month=batches, units_sold=pieces * batches,
    )
    costs = replace(
        BASE.costs, hours=number(form, "hours", BASE.costs.hours),
        hourly_rate=number(form, "wage", BASE.costs.hourly_rate),
        electricity=number(form, "energy", BASE.costs.electricity),
        monthly_fixed=number(form, "fixed", BASE.costs.monthly_fixed),
    )
    materials = tuple(
        replace(m, usage=number(
            form, "use_" + m.id, m.usage, integer=base_unit(m.unit) in ("pieza", "juego"),
        ))
        for m in BASE.materials
    )
    if not any(m.usage for m in materials):
        raise FieldError("use_" + materials[0].id, "Indica el uso de al menos un insumo.")
    project = replace(
        BASE, product=product, costs=costs, materials=materials,
        suppliers=tuple(_supplier(form, s) for s in BASE.suppliers),
        supplier_id=selected, target_margin=number(form, "margin", BASE.target_margin),
        budget=number(form, "budget", BASE.budget),
    )
    return project, discount


def evaluate(form: dict) -> dict:
    project, discount = adapt_form(form)
    return to_payload(simulate(project, discount=discount))
