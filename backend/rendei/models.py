"""Entradas inmutables del motor. Los importes se expresan en la moneda del proyecto."""

from dataclasses import dataclass, fields, replace
from decimal import Decimal

from .units import convert, count, number

ZERO = Decimal(0)


def _decimals(record: object, *names: str) -> None:
    """Normaliza también enteros de JSON para que toda división use Decimal."""
    for name in names:
        object.__setattr__(record, name, number(getattr(record, name), name))


def _unique(ids: list[str], label: str) -> None:
    if any(not isinstance(key, str) or not key.strip() for key in ids) or len(ids) != len(set(ids)):
        raise ValueError(f"Identificador vacío o duplicado en {label}")


@dataclass(frozen=True)
class Product:
    name: str
    category: str
    pieces_per_batch: int
    batches_per_month: int
    units_sold: int
    diameter_cm: Decimal | None = None
    weight_g: Decimal | None = None
    variant: str | None = None

    def __post_init__(self) -> None:
        count(self.pieces_per_batch, "pieces_per_batch", 1)
        count(self.batches_per_month, "batches_per_month")
        count(self.units_sold, "units_sold")
        for name in ("diameter_cm", "weight_g"):
            if getattr(self, name) is not None:
                _decimals(self, name)
                if not getattr(self, name):
                    raise ValueError(f"{name} debe ser positivo")


@dataclass(frozen=True)
class Material:
    id: str
    name: str
    category: str
    usage: Decimal
    unit: str
    packaging: bool = False
    initial_stock: Decimal = ZERO  # En la unidad de uso.
    initial_value: Decimal | None = None  # Valor total de las existencias.
    per_piece: bool | None = None  # En proyectos anteriores lo determina packaging.

    def __post_init__(self) -> None:
        _decimals(self, "usage", "initial_stock")
        convert(self.usage, self.unit, self.unit)
        convert(self.initial_stock, self.unit, self.unit)
        if type(self.packaging) is not bool:
            raise ValueError("packaging debe ser booleano")
        if self.per_piece is not None and type(self.per_piece) is not bool:
            raise ValueError("per_piece debe ser booleano")
        if self.initial_value is not None:
            _decimals(self, "initial_value")
            if not self.initial_stock and self.initial_value:
                raise ValueError("No hay existencias para el valor inicial indicado")


@dataclass(frozen=True)
class Offer:
    material_id: str
    quantity: Decimal
    unit: str
    reference_price: Decimal | None = None
    custom_price: Decimal | None = None

    def __post_init__(self) -> None:
        _decimals(self, "quantity")
        if not convert(self.quantity, self.unit, self.unit):
            raise ValueError("El contenido de la presentación debe ser positivo")
        for name in ("reference_price", "custom_price"):
            if getattr(self, name) is not None:
                _decimals(self, name)

    @property
    def price(self) -> Decimal | None:
        return self.custom_price if self.custom_price is not None else self.reference_price

    @property
    def source(self) -> str:
        if self.custom_price is not None:
            return "personalizado"
        return "estimado" if self.reference_price is not None else "pendiente"

    def resize(self, quantity: Decimal, unit: str) -> "Offer":
        """Una presentación nueva requiere volver a confirmar el precio propio."""
        ratio = convert(quantity, unit, self.unit) / self.quantity
        price = None if self.reference_price is None else self.reference_price * ratio
        return Offer(self.material_id, quantity, unit, price)


@dataclass(frozen=True)
class Supplier:
    id: str
    shipping: Decimal
    offers: tuple[Offer, ...]

    def __post_init__(self) -> None:
        _decimals(self, "shipping")
        _unique([o.material_id for o in self.offers], "ofertas")


@dataclass(frozen=True)
class Costs:
    hours: Decimal = ZERO
    hourly_rate: Decimal = ZERO
    electricity: Decimal = ZERO
    gas: Decimal = ZERO
    water: Decimal = ZERO
    refrigeration: Decimal = ZERO
    transport: Decimal = ZERO
    other: Decimal = ZERO
    monthly_fixed: Decimal = ZERO

    def __post_init__(self) -> None:
        _decimals(self, *(f.name for f in fields(self)))


@dataclass(frozen=True)
class Project:
    product: Product
    materials: tuple[Material, ...]
    suppliers: tuple[Supplier, ...]
    supplier_id: str
    costs: Costs
    budget: Decimal
    target_margin: Decimal
    sale_price: Decimal | None = None
    currency: str = "MXN"
    simulated: bool = True

    def __post_init__(self) -> None:
        _decimals(self, "budget", "target_margin")
        if self.target_margin >= 100:
            raise ValueError("El margen debe ser menor a 100 %")
        if self.sale_price is not None:
            _decimals(self, "sale_price")
        _unique([s.id for s in self.suppliers], "proveedores")
        _unique([m.id for m in self.materials], "materiales")
        if self.supplier_id not in {s.id for s in self.suppliers}:
            raise ValueError("Proveedor desconocido")
        if not any(m.usage for m in self.materials):
            raise ValueError("Se requiere al menos un insumo con uso positivo")

    def with_price(self, supplier_id: str, material_id: str, price: Decimal | None) -> "Project":
        """Edita solo la oferta activa de este insumo para el proveedor indicado."""
        if not any(s.id == supplier_id and any(o.material_id == material_id for o in s.offers)
                   for s in self.suppliers):
            raise ValueError("Oferta desconocida")
        suppliers = []
        for supplier in self.suppliers:
            if supplier.id == supplier_id:
                offers = tuple(
                    replace(o, custom_price=price) if o.material_id == material_id else o
                    for o in supplier.offers
                )
                supplier = replace(supplier, offers=offers)
            suppliers.append(supplier)
        return replace(self, suppliers=tuple(suppliers))
