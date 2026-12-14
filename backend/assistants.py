"""Bedrock elige identificadores. Rendei valida, calcula y redacta las salidas."""
from dataclasses import dataclass
from decimal import Decimal, ROUND_HALF_UP
import re
import unicodedata
from typing import Callable

from .projects import Problem, _form, require
from .rendei.references import load_reference
from .rendei.units import base_unit, convert


@dataclass
class Task:
    instructions: str
    context: dict
    fallback: dict
    render: Callable[[dict], dict]


def _text(value, limit=100, optional=False):
    require(isinstance(value, str) and len(value) <= limit and (optional or value.strip()))
    # Omitir datos de contacto, enlaces y cadenas que parezcan secretos.
    cleaned = re.sub(r"(?i)bearer\s+\S+|\S*@\S+|https?://\S+|[\w./+=-]{28,}|\+?\d[\d ()-]{7,}\d",
                     " ", value)
    return " ".join(cleaned.split())


def _name(text):
    return "".join(c for c in unicodedata.normalize("NFKD", text.casefold()) if c.isalnum())


def _selection(value, options, maximum, minimum=1):
    if (not isinstance(value, list) or not minimum <= len(value) <= maximum
            or any(not isinstance(k, str) or k not in options for k in value)
            or len(set(value)) != len(value)):
        raise ValueError
    return value


# Vocabulario revisado sin precios. Un equipo nunca aparece como gasto por lote.
SUPPLIES = {
    "reposteria": [
        ("harina", "Harina", "principal", "g"), ("huevo", "Huevo", "principal", "pieza"),
        ("azucar", "Azúcar", "principal", "g"), ("leche", "Leche", "principal", "ml"),
        ("mantequilla", "Mantequilla", "principal", "g"),
        ("papel", "Papel para hornear", "consumible", "pieza"),
        ("molde", "Molde para hornear", "herramienta", "pieza"),
        ("batidora", "Batidora", "herramienta", "pieza"),
    ],
    "corte_y_confeccion": [
        ("boton", "Botón", "principal", "pieza"), ("elastico", "Elástico", "principal", "cm"),
        ("gis", "Gis de sastre", "consumible", "pieza"), ("tijeras", "Tijeras", "herramienta", "pieza"),
        ("maquina", "Máquina de coser", "herramienta", "pieza"),
    ],
    "artesanias": [
        ("cuentas", "Cuentas", "principal", "pieza"), ("cordon", "Cordón", "principal", "cm"),
        ("pintura", "Pintura", "consumible", "ml"), ("pegamento", "Pegamento", "consumible", "ml"),
        ("pincel", "Pincel", "herramienta", "pieza"), ("pinzas", "Pinzas", "herramienta", "pieza"),
    ],
    "personalizado": [
        ("envase", "Envase", "empaque", "pieza"), ("bolsa", "Bolsa", "empaque", "pieza"),
        ("cinta", "Cinta adhesiva", "consumible", "cm"), ("balanza", "Balanza", "herramienta", "pieza"),
    ],
}
REASONS = {
    "principal": "Forma parte del producto. Mide cuánto necesitas por lote.",
    "consumible": "Se gasta durante el proceso. Cuenta solo la parte utilizada.",
    "empaque": "Protege o identifica la entrega. Revisa la cantidad por pieza.",
    "herramienta": "Es reutilizable. Revisa si ya la tienes antes de comprarla.",
}
CHECKS = {
    "merma": "Mide la merma en un lote de prueba antes de ajustar cantidades.",
    "unidad": "Comprueba que la unidad de compra sea compatible con la de consumo.",
    "empaque": "Confirma si el empaque se usa por pieza o por pedido.",
    "equipo": "Separa las herramientas reutilizables de los consumibles.",
}


def _materials(body):
    category = body["category"]
    product, description = _text(body["product"]), _text(body["description"], 500, True)
    existing = body.get("materials", [])
    require(product and isinstance(existing, list) and len(existing) <= 40)
    names = [_text(item, optional=True) for item in existing]
    used = {_name(n) for n in names}
    options = {}
    preferred = []
    for ref in load_reference("prices")["references"]:
        if ref["category"] != category and category != "personalizado":
            continue
        key = ref["id"]
        kind = "empaque" if key.endswith((".empaque", ".etiqueta")) else "principal"
        if _name(ref["name"]) not in used:
            options[key] = (ref["name"], kind, base_unit(ref["unit"]))
            preferred.append(key)
            used.add(_name(ref["name"]))
    for group, rows in SUPPLIES.items():
        if category != "personalizado" and group not in (category, "personalizado"):
            continue
        for key, name, kind, unit in rows:
            if _name(name) not in used:
                options[key] = (name, kind, unit)
                used.add(_name(name))

    def result(ids, checks):
        items = []
        for key in ids:
            name, kind, unit = options[key]
            items.append({"name": name, "type": kind, "unit": unit, "reason": REASONS[kind],
                          "requiresReview": True})
        return {"summary": f"{product} · Lista para revisar", "items": items,
                "observations": [CHECKS[k] for k in checks]}

    def render(answer):
        if not isinstance(answer, dict) or set(answer) != {"ids", "checks"}:
            raise ValueError
        return result(_selection(answer["ids"], options, 8, 0),
                      _selection(answer["checks"], CHECKS, 3))

    defaults = preferred[:6] if category != "personalizado" else []
    context = {"category": category, "product": product, "description": description,
               "existing": names, "options": options, "checks": list(CHECKS)}
    return Task(
        'Sugiere solo insumos y equipo pertinentes para elaborar este producto. '
        'Evita lo que ya existe. Prioriza los principales, luego consumibles, empaque y equipo. '
        'Devuelve {"ids":[],"checks":[]} con hasta 8 claves de options y 1 a 3 de checks, '
        'sin repetir. Si no hay coincidencias deja ids vacío.',
        context if options else {}, result(defaults, ["unidad", "equipo"]), render)


def _pack(quantity, unit):
    require(isinstance(quantity, str) and len(quantity) <= 14 and
            re.fullmatch(r"[0-9]+(?:[.,][0-9]+)?|[.,][0-9]+", quantity))
    require(unit in ("g", "kg", "l", "ml", "cm", "m", "pieza", "juego"))
    value = Decimal(quantity.replace(",", "."))
    require(0 < value <= 10_000_000 and (unit not in ("pieza", "juego") or value == int(value)))
    return value


def _range(ref, quantity, unit):
    factor = convert(quantity, unit, ref["unit"]) / Decimal(ref["quantity"])
    amounts = [(Decimal(ref[k]) * factor).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
               for k in ("minimum", "base", "maximum")]
    if amounts[0] <= 0 or amounts[-1] > 10_000_000:
        return None
    return dict(zip(("minimum", "base", "maximum"), map(str, amounts)))


# Solo equivalencias lingüísticas revisadas. Una palabra compartida no basta.
ALIASES = {
    "reposteria.fresas": {"fresa"},
    "corte_y_confeccion.hilo": {"hilodecoser", "hiloparacoser"},
    "corte_y_confeccion.cierre": {"cremallera"},
    "artesanias.mecha": {"pabilo", "pabiloparavela"},
    "artesanias.fragancia": {"fraganciaparavelas"},
}


def _prices(body):
    items = body["items"]
    require(isinstance(items, list) and 1 <= len(items) <= 40)
    document = load_reference("prices")
    refs = {r["id"]: r for r in document["references"]
            if body["category"] in ("personalizado", r["category"])}
    candidates, exact, inputs, rows = {}, {}, [], []
    for index, item in enumerate(items):
        require(isinstance(item, dict) and set(item) == {"name", "quantity", "unit", "confirmed"})
        name = _text(item["name"])
        require(name and type(item["confirmed"]) is bool)
        unit = item["unit"]
        quantity = _pack(item["quantity"], unit)
        rows.append({"index": index, "origin": "confirmed" if item["confirmed"] else "pending",
                     "price": None})
        if item["confirmed"]:
            continue
        # El modelo puede descartar coincidencias aproximadas, nunca ampliar la evidencia.
        matches = {}
        for key, ref in refs.items():
            if base_unit(ref["unit"]) != base_unit(unit):
                continue
            same = _name(name) == _name(ref["name"])
            if not same and _name(name) not in ALIASES.get(key, set()):
                continue
            amounts = _range(ref, quantity, unit)
            if amounts:
                matches[key] = amounts
        if len(matches) == 1:
            match = next(iter(matches))
            if _name(name) == _name(refs[match]["name"]):
                exact[index] = match
            candidates[index] = matches
            inputs.append({"index": index, "name": name, "unit": unit,
                           "options": {k: refs[k]["name"] for k in matches}})

    def result(selected):
        output = list(rows)
        for index, key in selected.items():
            ref = refs[key]
            amounts = candidates[index][key]
            output[index] = {"index": index, "origin": "simulated", "referenceId": key,
                             "referenceName": ref["name"], "source": ref["source"],
                             "price": amounts["base"], "range": amounts}
        return {"currency": "MXN", "items": output, "uncertainty": document["uncertainty"],
                "method": document["method"]}

    def render(answer):
        if not isinstance(answer, dict) or set(answer) != {"matches"}:
            raise ValueError
        matches = answer["matches"]
        if not isinstance(matches, list) or len(matches) > len(inputs):
            raise ValueError
        selected = {}
        for row in matches:
            if not isinstance(row, dict) or set(row) != {"index", "id"}:
                raise ValueError
            index, key = row["index"], row["id"]
            if (type(index) is not int or index in selected or not isinstance(key, str)
                    or key not in candidates.get(index, {})):
                raise ValueError
            selected[index] = key
        return result(selected)

    return Task(
        'Relaciona únicamente insumos equivalentes. Usa solo las claves en options de cada fila. '
        'Si cambia el tipo de producto o hay duda, omite la fila. Devuelve {"matches":[{"index":0,'
        '"id":"clave"}]} sin repetir índices ni añadir precios.',
        {"items": inputs} if inputs else {}, result(exact), render)


def _sensitivity(form, plan):
    """Comparación opcional con el mismo volumen y precio. Solo coincidencias exactas."""
    if plan["sale_price"] is None:
        return None
    refs = load_reference("prices")["references"]
    patches = {key: {} for key in ("minimum", "base", "maximum")}
    for name in form:
        if not name.startswith("name_"):
            continue
        suffix = form["supplier"] + "_" + name[5:]
        if form.get("price_" + suffix):
            continue
        unit = form.get("packUnit_" + suffix)
        matches = [r for r in refs if form["category"] in ("personalizado", r["category"])
                   and _name(form[name]) == _name(r["name"]) and unit
                   and base_unit(r["unit"]) == base_unit(unit)]
        if len(matches) != 1:
            return None
        amounts = _range(matches[0], _pack(form.get("pack_" + suffix), unit), unit)
        if not amounts:
            return None
        for key in patches:
            patches[key]["price_" + suffix] = amounts[key]
    if not patches["base"]:
        return None
    results = {}
    for key, patch in patches.items():
        variant = {**form, **patch, "priceMode": "commercial",
                   "commercial": form["commercial"] if form.get("priceMode") == "commercial"
                   else plan["sale_price"]}
        _, summary = _form(variant, True)
        results[key] = summary["profit"]
    return results


def _advice(body):
    form = body["formData"]
    require(type(body.get("compareRanges", False)) is bool)
    simulation, _ = _form(form, True)
    data = simulation["data"]
    original, scenario = data["original"], data["scenario"]["monthly"]
    plan, production = original["monthly"], original["production"]
    orders = original["comparison"]["orders"]
    order = next(o for o in orders if o["supplier_id"] == original["supplier_id"])
    metrics = {
        "budget": original["budget"], "order": order["total"], "consumed": order["consumed"],
        "yield": original["product"]["pieces_per_batch"], "capacity": production["planned_monthly_units"],
        "variable": production["variable_per_piece"], "cost": production["full_cost_per_piece"],
        "price": plan["sale_price"], "margin": plan["actual_margin"], "profit": plan["profit"],
        "breakEven": plan["break_even_units"], "sales": plan["units_sold"],
        "scenarioProfit": scenario["profit"], "scenarioSales": scenario["units_sold"],
        "scenarioPrice": scenario["sale_price"], "discount": data["discount"],
        "limitingCount": len(order["limiting_ids"]),
        "orders": {o["supplier_id"]: o["total"] for o in orders},
    }
    # Cada recomendación está ligada a hechos verificados. No se devuelve prosa del modelo.
    actions = {}
    if Decimal(plan["profit"]) < 0:
        actions["loss"] = ("profit", "El plan da pérdida. Revisa el precio y los costos antes de aceptar pedidos.")
    if order["shortfall"] and Decimal(order["shortfall"]) > 0:
        actions["budget"] = ("order", "La compra supera tu presupuesto. Cotiza paquetes más pequeños.")
    if Decimal(scenario["profit"]) < Decimal(plan["profit"]):
        actions["discount"] = ("scenarioProfit", "El escenario reduce la ganancia. Prueba un descuento menor o revisa las ventas previstas.")
    if production["additional_batches"]:
        actions["capacity"] = ("capacity", "Las ventas superan la capacidad prevista. Confirma tiempo e insumos para los lotes adicionales.")
    if len({o["total"] for o in orders if o["total"] is not None}) > 1:
        actions["suppliers"] = ("order", "Compara el desembolso de ambos proveedores con el valor de los sobrantes y el envío.")
    if plan["break_even_units"] is not None:
        actions["breakEven"] = ("breakEven", "Compara las piezas necesarias para cubrir costos con los pedidos que ya tienes.")
    if order["limiting_ids"]:
        actions["stock"] = ("limitingCount", "Revisa los insumos marcados como limitantes antes de programar otro lote.")
    actions["cost"] = ("variable", "Incluye tu tiempo y los gastos del lote al revisar el costo variable por pieza.")
    actions["sales"] = ("profit", "Comprueba la ganancia con menos ventas en el simulador. La demanda puede cambiar.")
    ranges = None
    if body.get("compareRanges"):
        try:
            ranges = _sensitivity(form, plan)
        except (ValueError, ArithmeticError, KeyError, Problem):
            # Si faltan presentaciones, conservar el consejo sin extrapolar precios.
            pass

    def result(keys):
        return {"metrics": metrics, "ranges": ranges, "recommendations": [
            {"metric": actions[key][0], "text": actions[key][1]} for key in keys]}

    def render(answer):
        if not isinstance(answer, dict) or set(answer) != {"priorities"}:
            raise ValueError
        return result(_selection(answer["priorities"], actions, 3))

    return Task(
        'Interpreta las métricas financieras en MXN y prioriza de una a tres recomendaciones '
        'aplicables. Da preferencia a pérdidas, falta de presupuesto y riesgos del descuento. '
        'Devuelve {"priorities":[]} solo con claves de actions ordenadas por su utilidad. '
        'No recalcules ni prometas resultados.',
        {"metrics": metrics, "actions": actions}, result(list(actions)[:3]), render)


def prepare(operation, body):
    fields = set(body) - {"requestId"}
    if operation == "consejo":
        require(fields in ({"formData"}, {"formData", "compareRanges"}))
        return _advice(body)
    require(isinstance(body.get("category"), str) and body["category"] in SUPPLIES)
    if operation == "materiales":
        required = {"category", "product", "description"}
        require(fields in (required, required | {"materials"}))
        return _materials(body)
    require(fields == {"category", "items"})
    return _prices(body)
