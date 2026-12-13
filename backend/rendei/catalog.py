"""Lectura local de JSON. El motor no depende de archivos ni de servicios externos."""

import json
from decimal import Decimal
from pathlib import Path
from typing import Any

from .models import Costs, Material, Offer, Product, Project, Supplier

DATA = Path(__file__).resolve().parents[2] / "data"


def read_json(path: Path) -> dict[str, Any]:
    data = json.loads(path.read_text(encoding="utf-8"), parse_float=Decimal)
    if not isinstance(data, dict) or data.get("simulated") is not True:
        raise ValueError("Se requiere un objeto JSON con datos simulados")
    return data


def build_project(catalog: dict[str, Any], example: dict[str, Any]) -> Project:
    """Combina referencias y entradas del proyecto sin modificar los documentos."""
    if catalog["version"] != example["catalog_version"]:
        raise ValueError("Versión de catálogo incompatible")
    if catalog.get("simulated") is not True or example.get("simulated") is not True:
        raise ValueError("El catálogo y el ejemplo deben ser simulados")
    product = Product(**example["product"])
    if product.category not in catalog["categories"]:
        raise ValueError("Categoría de producto desconocida")

    definitions = {m["id"]: m for m in catalog["materials"]}
    if len(definitions) != len(catalog["materials"]):
        raise ValueError("Material duplicado en el catálogo")
    materials = []
    for row in example["materials"]:
        if row["id"] not in definitions:
            raise ValueError(f"Insumo desconocido: {row['id']}")
        definition = definitions[row["id"]]
        materials.append(Material(name=definition["name"], category=definition["category"], **row))

    suppliers = tuple(
        Supplier(s["id"], s["shipping"], tuple(Offer(**o) for o in s["offers"]))
        for s in catalog["suppliers"]
    )
    project = Project(
        product=product, materials=tuple(materials), suppliers=suppliers,
        supplier_id=example["supplier_id"], costs=Costs(**example["costs"]),
        budget=example["budget"], target_margin=example["target_margin"],
        sale_price=example.get("sale_price"), currency=catalog["currency"],
    )
    presentations = {
        (s.id, o.material_id, o.quantity, o.unit) for s in suppliers for o in s.offers
    }
    for row in example.get("custom_prices", []):
        key = (row["supplier_id"], row["material_id"], row["quantity"], row["unit"])
        if key not in presentations:
            raise ValueError("Precio propio duplicado o presentación sin confirmar")
        presentations.remove(key)
        project = project.with_price(row["supplier_id"], row["material_id"], row["price"])
    return project


def load_project(
    catalog_path: Path = DATA / "catalog_v1.json",
    example_path: Path = DATA / "examples" / "cheesecake_brownie.json",
) -> Project:
    return build_project(read_json(catalog_path), read_json(example_path))
