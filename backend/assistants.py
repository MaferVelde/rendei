"""Rendei valida selecciones y nombres de insumos, calcula y redacta las salidas."""
from dataclasses import dataclass
from decimal import Decimal, ROUND_HALF_UP
import re
import unicodedata
from typing import Callable

from .bedrock import InvalidOutput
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
    if not isinstance(value, list) or not all(isinstance(k, str) for k in value):
        raise InvalidOutput("invalid_schema")
    if not minimum <= len(value) <= maximum or len(set(value)) != len(value):
        raise InvalidOutput("invalid_selection")
    if any(k not in options for k in value):
        raise InvalidOutput("unknown_reference")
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


UNITS = ("g", "kg", "l", "ml", "cm", "m", "pieza", "juego")
_NOUN = re.compile(r"[a-záéíóúüñ]+(?: [a-záéíóúüñ]+){0,4}")
_UNSAFE = re.compile(
    r"\b(?:precio\w*|cost[oa]\w*|mxn|usd|pesos?|dolares?|proveedor\w*|tienda\w*|"
    r"compra\w*|vende\w*|garant\w*|ignora\w*|instruccion\w*|ejecut\w*|descarga\w*|"
    r"instala\w*|abre|visita|envia|borra\w*|elimina\w*|comando\w*|prompt|sistema|"
    r"www|https?|com|script|javascript|html|powershell|python|cmd|bash|sudo|curl|rm|sh|"
    r"amazon|walmart|mercado libre|aliexpress|ebay|wget|eval|exec|del archivo|format|"
    r"shutdown|reboot|drop|select|alert|import|delete|run|node|echo|escribe|clic|click|"
    r"copia|pega|enlace|pag[ao]|marca|distribuidor\w*|cotiza\w*|oferta\w*|gratis|"
    r"docena\w*|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|cien|mil)\b")
_EQUIPMENT = re.compile(
    r"^(?:hornos?|moldes?|tornos?|batidoras?|tijeras|maquinas?|balanzas?|pinzas|"
    r"pincel(?:es)?|basculas?|taladros?|lijadoras?|rodillos?|cortadoras?)\b")


def _new_material(row):
    if (not isinstance(row, dict) or set(row) != {"name", "type", "unit", "requiresReview"}
            or not isinstance(row["name"], str) or len(row["name"]) > 64
            or row["requiresReview"] is not True or not isinstance(row["type"], str)
            or row["type"] not in REASONS or row["unit"] not in UNITS):
        raise InvalidOutput("invalid_schema")
    raw = unicodedata.normalize("NFC", row["name"]).lower()
    name = re.sub(" +", " ", raw.strip(" "))
    plain = "".join(c for c in unicodedata.normalize("NFD", name) if not unicodedata.combining(c))
    if not (2 <= len(name) <= 48 and _NOUN.fullmatch(name)) or _UNSAFE.search(plain):
        raise InvalidOutput("invalid_selection")
    kind = row["type"]
    if (_EQUIPMENT.match(plain) and kind != "herramienta"
            or kind == "herramienta" and row["unit"] not in ("pieza", "juego")):
        raise InvalidOutput("invalid_selection")
    return name.capitalize(), kind, row["unit"]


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

    def result(ids, checks, extra=()):
        items = []
        for name, kind, unit in [*(options[key] for key in ids), *extra]:
            items.append({"name": name, "type": kind, "unit": unit, "reason": REASONS[kind],
                          "requiresReview": True})
        return {"summary": f"{product} · Lista para revisar", "items": items,
                "observations": [CHECKS[k] for k in checks]}

    def render(answer):
        if not isinstance(answer, dict) or set(answer) not in ({"ids", "checks"}, {"ids", "checks", "new"}):
            raise InvalidOutput("invalid_schema")
        ids = _selection(answer["ids"], options, 8, 0)
        checks = _selection(answer["checks"], CHECKS, 3, 0) or ["unidad", "equipo"]
        new = answer.get("new", [])
        if not isinstance(new, list):
            raise InvalidOutput("invalid_schema")
        if len(new) + len(ids) > 8:
            raise InvalidOutput("invalid_selection")
        seen = {_name(n) for n in names} | {_name(options[k][0]) for k in ids}
        known = {_name(row[0]): row for row in options.values()}
        extra = []
        rejected = 0
        for row in new:
            try:
                material = _new_material(row)
            except InvalidOutput:
                rejected += 1
                continue
            key = _name(material[0])
            if key in seen:
                continue
            if key in known:
                canonical = known[key]
                if canonical[1] != material[1] or base_unit(canonical[2]) != base_unit(material[2]):
                    rejected += 1
                    continue
                material = canonical
            extra.append(material)
            seen.add(key)
        # Una lista vacía o formada solo por insumos existentes es válida.
        if rejected and not ids and not extra:
            raise InvalidOutput("invalid_selection")
        return result(ids, checks, extra)

    defaults = preferred[:6] if category != "personalizado" else []
    context = {"category": category, "product": product, "description": description,
               "existing": names, "options": options, "checks": list(CHECKS)}
    return Task(
        'Sugiere solo insumos y equipo pertinentes para elaborar este producto. '
        'Evita lo que ya existe. Prioriza los principales, luego consumibles, empaque y equipo. '
        'Devuelve {"ids":[],"new":[],"checks":[]}. Usa claves de options en ids y de 1 a 3 '
        'claves de checks. Si faltan materiales pertinentes, propónlos en new con estos campos '
        'exactos: name (nombre común en español de hasta 5 palabras, solo letras y espacios), '
        'type (principal, consumible, empaque o herramienta), unit (g, kg, l, ml, cm, m, pieza o juego), '
        'requiresReview (true). Clasifica equipo reutilizable como herramienta en pieza o juego. '
        'Máximo 8 entre ids y new. Sin marcas, proveedores, cantidades, precios ni justificaciones.',
        context, result(defaults, ["unidad", "equipo"]), render)


def _pack(quantity, unit):
    require(isinstance(quantity, str) and len(quantity) <= 14 and
            re.fullmatch(r"[0-9]+(?:[.,][0-9]+)?|[.,][0-9]+", quantity))
    require(unit in UNITS)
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
    candidates, exact, pairs, inputs, rows = {}, {}, {}, {}, []
    for index, item in enumerate(items):
        require(isinstance(item, dict) and set(item) == {"name", "quantity", "unit", "confirmed"})
        name = _text(item["name"])
        require(name and type(item["confirmed"]) is bool)
        unit = item["unit"]
        quantity = _pack(item["quantity"], unit)
        rows.append({"index": index, "origin": "confirmed" if item["confirmed"] else "pending",
                     "price": None})
        # Si se retiró un enlace o dato privado, el fragmento restante no basta
        # para identificar el insumo ni para enviarlo como posible equivalencia.
        if item["confirmed"] or name != " ".join(item["name"].split()):
            continue
        # El modelo puede descartar coincidencias aproximadas, nunca ampliar la evidencia.
        normalized = _name(name)
        matches = {}
        for key, ref in refs.items():
            if base_unit(ref["unit"]) != base_unit(unit):
                continue
            same = normalized == _name(ref["name"])
            if not same and normalized not in ALIASES.get(key, set()):
                continue
            amounts = _range(ref, quantity, unit)
            if amounts:
                matches[key] = amounts
        if len(matches) == 1:
            match = next(iter(matches))
            candidates[index] = matches
            if normalized == _name(refs[match]["name"]):
                exact[index] = match
                continue
            # Una clave local representa una sola pareja ya compatible. No se envían
            # índices del formulario, precios ni opciones que el modelo pueda cruzar.
            token = f"p{len(pairs) + 1}"
            pairs[token] = (index, match)
            inputs[token] = {"input": name, "reference": refs[match]["name"], "unit": unit}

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
            raise InvalidOutput("invalid_schema")
        matches = answer["matches"]
        if not isinstance(matches, list):
            raise InvalidOutput("invalid_schema")
        if len(matches) > 40:
            raise InvalidOutput("invalid_selection")
        selected = dict(pairs[token] for token in matches if isinstance(token, str) and token in pairs)
        if matches and not selected:
            raise InvalidOutput("invalid_price_selection")
        return result({**exact, **selected})

    return Task(
        'En pairs, compara input con reference dentro de cada pareja. Acepta solo si ambos '
        'nombran el mismo insumo. Omite las dudas. Devuelve un objeto con matches, una lista '
        'de claves aceptadas sin repetir. Si solo p1 es equivalente, responde {"matches":["p1"]}. '
        'Si ninguna lo es, responde {"matches":[]}. No incluyas nombres, precios ni explicaciones.',
        {"pairs": inputs} if inputs else {}, result(exact), render)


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


def _cost_sensitivity(form, percent):
    """Variar solo ofertas del proveedor activo, manteniendo el precio del plan original."""
    from frontend.adapter import adapt_form
    from .rendei import simulate

    ids = [key[5:] for key in form if key.startswith("name_")]
    project, _ = adapt_form({**form, "materials": ids})
    supplier = next(s for s in project.suppliers if s.id == project.supplier_id)

    def variant(change):
        factor = Decimal(1) + Decimal(change) / 100
        prices = {o.material_id: o.price * factor for o in supplier.offers if o.price is not None}
        return simulate(project, material_prices=prices)

    def rounded(value):
        return value.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP) or Decimal("0.00")

    favorable = variant(-percent)
    base = favorable.original.monthly.profit

    def row(profit):
        difference = profit - base
        relative = str(rounded(difference * 100 / abs(base))) if rounded(base) else None
        return {"profit": str(rounded(profit)), "difference": str(rounded(difference)), "percentChange": relative}

    return {"percent": percent, "base": row(base), "favorable": row(favorable.scenario.monthly.profit),
            "adverse": row(variant(percent).scenario.monthly.profit)}


def _advice(body):
    form = body["formData"]
    require(type(body.get("compareRanges", False)) is bool)
    if "costVariationPct" in body:
        require(type(body["costVariationPct"]) is int and 1 <= body["costVariationPct"] <= 50)
    simulation, _ = _form(form, True)
    sensitivity = None
    if "costVariationPct" in body:
        try:
            sensitivity = _cost_sensitivity(form, body["costVariationPct"])
        except (ValueError, ArithmeticError):
            raise Problem(422, "Revisa los costos y el porcentaje de variación.") from None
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
        return {"metrics": metrics, "ranges": ranges, "sensitivity": sensitivity, "recommendations": [
            {"metric": actions[key][0], "text": actions[key][1]} for key in keys]}

    def render(answer):
        if not isinstance(answer, dict) or set(answer) != {"priorities"}:
            raise InvalidOutput("invalid_schema")
        try:
            keys = _selection(answer["priorities"], actions, 3)
        except InvalidOutput as exc:
            if exc.code == "unknown_reference":
                raise InvalidOutput("invalid_advice_id") from None
            raise
        return result(keys)

    return Task(
        'Usa metrics (importes en MXN) para elegir de una a tres claves distintas de actions. '
        'Ordénalas por importancia para el negocio. Prioriza pérdidas, falta de presupuesto '
        'y riesgo del descuento cuando correspondan. Devuelve solo priorities con las claves '
        'exactas, sin cifras, cálculos ni explicaciones. Ejemplo válido si importa revisar '
        'el costo variable: {"priorities":["cost"]}.',
        {"metrics": metrics, "actions": {key: text for key, (_, text) in actions.items()}},
        result(list(actions)[:3]), render)


def prepare(operation, body):
    fields = set(body) - {"requestId"}
    if operation == "consejo":
        require({"formData"} <= fields <= {"formData", "compareRanges", "costVariationPct"})
        return _advice(body)
    require(isinstance(body.get("category"), str) and body["category"] in SUPPLIES)
    if operation == "materiales":
        required = {"category", "product", "description"}
        require(fields in (required, required | {"materials"}))
        return _materials(body)
    require(fields == {"category", "items"})
    return _prices(body)
