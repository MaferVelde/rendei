"""Adaptación del formulario al motor. No depende del servidor HTTP."""

from dataclasses import replace
from decimal import Decimal
import re

from backend.rendei import load_project, simulate, to_payload
from backend.rendei.catalog import DATA, read_json
from backend.rendei.models import Costs, Material, Offer, Product, Project, Supplier
from backend.rendei.units import base_unit

BASE = load_project()
_templates = read_json(DATA / "templates_v1.json")
if _templates["version"] != 1:
    raise ValueError("Versión de plantillas incompatible")
TEMPLATES = _templates["templates"]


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


def _text(form: dict, key: str, default: str = "", required: bool = True) -> str:
    value = form.get(key, default)
    if not isinstance(value, str) or len(value) > 100 or (required and not value.strip()):
        raise FieldError(key, "Revisa el texto de este campo.")
    return value.strip()


def _unit(form: dict, key: str, default: str) -> str:
    unit = _text(form, key, default).lower()
    try:
        base_unit(unit)
    except ValueError as exc:
        raise FieldError(key, "Unidad desconocida.") from exc
    return unit


def _optional(form: dict, key: str) -> Decimal | None:
    return None if form.get(key) in ("", None) else number(form, key, 0)


def _materials(form: dict, category: str, template: dict) -> tuple[Material, ...]:
    if category == "reposteria":
        rows = {m.id: m for m in BASE.materials}
    else:
        rows = {
            row["id"]: Material(
                row["id"], row["name"], category, row["usage"], row["unit"],
                packaging=row["id"] == "empaque", per_piece=row.get("perPiece", False),
            )
            for row in template["materials"]
        }
    ids = form.get("materials", list(rows))
    if not isinstance(ids, list) or not ids:
        raise FieldError("materials", "Agrega al menos un material.")
    materials = []
    seen = set()
    for key in ids:
        if not isinstance(key, str) or not re.fullmatch(r"[a-zA-Z0-9-]{1,64}", key) or key in seen:
            raise FieldError("materials", "Identificador de material inválido o repetido.")
        seen.add(key)
        original = rows.get(key)
        name = _text(form, "name_" + key, original.name if original else "")
        unit = _unit(form, "unit_" + key, original.unit if original else "")
        integer = base_unit(unit) in ("pieza", "juego")
        usage = number(form, "use_" + key, original.usage if original else 0, integer=integer)
        stock = number(form, "stock_" + key, 0, integer=integer)
        value = _optional(form, "value_" + key)
        if value and not stock:
            raise FieldError("value_" + key, "Indica las existencias antes de valorarlas.")
        per_piece = original and (original.per_piece if original.per_piece is not None else original.packaging)
        basis = form.get("basis_" + key, "piece" if per_piece else "batch")
        if basis not in ("piece", "batch"):
            raise FieldError("basis_" + key, "Elige consumo por pieza o por lote.")
        materials.append(Material(
            key, name, category, usage, unit, packaging=bool(original and original.packaging),
            initial_stock=stock, initial_value=value, per_piece=basis == "piece",
        ))
    if not any(m.usage for m in materials):
        raise FieldError("use_" + materials[0].id, "Indica el uso de al menos un insumo.")
    return tuple(materials)


def _supplier(
    form: dict, supplier: Supplier, template: dict, materials: tuple[Material, ...],
) -> Supplier:
    if "example" in template:
        catalog = {offer.material_id: offer for offer in supplier.offers}
        shipping = supplier.shipping
    else:
        catalog = {
            row["id"]: Offer(row["id"], row["pack"], row["packUnit"], row[supplier.id])
            for row in template["materials"]
        }
        shipping = template["shipping"] if supplier.id == "B" else 0
    offers = []
    for material in materials:
        suffix = f"{supplier.id}_{material.id}"
        offer = catalog.get(material.id)
        if offer and base_unit(offer.unit) != base_unit(material.unit):
            offer = None
        unit = _unit(form, "packUnit_" + suffix, offer.unit if offer else material.unit)
        if base_unit(unit) != base_unit(material.unit):
            raise FieldError("packUnit_" + suffix, "La presentación y el consumo no son compatibles.")
        quantity = number(
            form, "pack_" + suffix, offer.quantity if offer else 1, positive=True,
            integer=base_unit(unit) in ("pieza", "juego"),
        )
        if offer is None:
            offer = Offer(material.id, quantity, unit)
        elif (quantity, unit) != (offer.quantity, offer.unit):
            offer = offer.resize(quantity, unit)
        key = "price_" + suffix
        if key in form:
            offer = replace(offer, custom_price=_optional(form, key))
        offers.append(offer)
    return Supplier(supplier.id, number(form, "ship_" + supplier.id, shipping), tuple(offers))


def adapt_form(form: dict) -> tuple[Project, Decimal]:
    if not isinstance(form, dict):
        raise FieldError("", "Se esperaba un formulario.")
    selected = form.get("supplier", BASE.supplier_id)
    if selected not in tuple(s.id for s in BASE.suppliers):
        raise FieldError("supplier", "Selecciona un proveedor disponible.")
    category = _text(form, "category", BASE.product.category)
    if category not in TEMPLATES:
        raise FieldError("category", "Selecciona una plantilla disponible.")
    template = TEMPLATES[category]
    example = category == "reposteria"
    pieces = int(number(form, "pieces", template.get("pieces", BASE.product.pieces_per_batch),
                        positive=True, integer=True))
    batches = int(number(form, "batches", template.get("batches", BASE.product.batches_per_month),
                         integer=True))
    units = pieces * batches if form.get("sales") in (None, "") else int(number(form, "sales", 0, integer=True))
    discount = number(form, "discount", 0)
    if not units and discount:
        raise FieldError("discount", "Para aplicar un descuento se requieren ventas.")
    product = Product(
        name=_text(form, "product", template.get("product", BASE.product.name)),
        category=category, pieces_per_batch=pieces, batches_per_month=batches, units_sold=units,
        diameter_cm=number(form, "size", BASE.product.diameter_cm, positive=True) if example else None,
        weight_g=number(form, "weight", template["weight"], positive=True) if "weight" in template else None,
        variant=_text(form, "variant", template.get("variant", ""), required=False) or None,
    )
    costs = Costs(
        hours=number(form, "hours", template.get("hours", BASE.costs.hours)),
        hourly_rate=number(form, "wage", template.get("wage", BASE.costs.hourly_rate)),
        electricity=number(form, "energy", template.get("energy", BASE.costs.electricity)),
        monthly_fixed=number(form, "fixed", template.get("fixed", BASE.costs.monthly_fixed)),
        gas=number(form, "gas", 0), water=number(form, "water", 0),
        refrigeration=number(form, "refrigeration", 0), transport=number(form, "transport", 0),
        other=number(form, "other", 0),
    )
    materials = _materials(form, category, template)
    mode = form.get("priceMode", "suggested")
    if mode not in ("suggested", "commercial"):
        raise FieldError("priceMode", "Selecciona la modalidad de precio.")
    commercial = _optional(form, "commercial") if mode == "commercial" else None
    if mode == "commercial" and commercial is None:
        raise FieldError("commercial", "Indica el precio comercial.")
    project = replace(
        BASE, product=product, costs=costs, materials=materials, sale_price=commercial,
        suppliers=tuple(_supplier(form, s, template, materials) for s in BASE.suppliers),
        supplier_id=selected, target_margin=number(form, "margin", BASE.target_margin),
        budget=number(form, "budget", template.get("budget", BASE.budget)),
    )
    return project, discount


def evaluate(form: dict) -> dict:
    project, discount = adapt_form(form)
    sales = form.get("scenarioSales")
    volume = None if sales in ("", None) else int(number(form, "scenarioSales", 0, integer=True))
    price = _optional(form, "scenarioPrice")
    if volume and not project.product.units_sold and project.sale_price is None and price is None:
        raise FieldError("scenarioPrice", "Especifica un precio para simular ventas sin precio base.")
    return to_payload(simulate(project, discount=discount, sale_price=price, units_sold=volume))
