"""Proyectos por propietario. El navegador solo propone entradas, nunca resultados."""
from datetime import datetime, timezone
from decimal import Decimal
import json
import os
import re
from uuid import uuid4

from . import dynamo

MAX_PROJECTS = 20
MAX_QUERIES = 10
MAX_ITEM = 192 * 1024
ID = re.compile(r"[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}")
FIELDS = set("""category supplier business city description priceMode commercial margin sales
    scenarioPrice scenarioSales discount gas water refrigeration transport other product
    size weight variant pieces batches hours wage energy fixed budget ship_A ship_B""".split())
MATERIAL = re.compile(r"(name|use|unit|basis|stock|value|(?:pack|packUnit|price)_[AB])_([a-zA-Z0-9-]{1,64})")
SUMMARY = ("projectId", "title", "category", "status", "updatedAt", "revision", "summary")


class Problem(Exception):
    def __init__(self, status: int, message: str):
        super().__init__(message)
        self.status = status


def encode(value) -> str:
    def decimal_string(v):
        if not isinstance(v, Decimal) or not v.is_finite():
            raise ValueError
        return str(v)
    return json.dumps(value, ensure_ascii=False, allow_nan=False, separators=(",", ":"),
                      default=decimal_string)


def require(ok):
    if not ok:
        raise Problem(422, "Revisa los datos del emprendimiento.")


def _form(form, completed):
    require(isinstance(form, dict))
    require(form.get("category") in ("reposteria", "artesanias", "corte_y_confeccion", "personalizado"))
    require(form.get("supplier", "A") in ("A", "B"))
    require(form.get("priceMode", "suggested") in ("suggested", "commercial"))
    ids = []
    for name, value in form.items():
        require(isinstance(value, str) and len(value) <= (500 if name == "description" else 100))
        require(not re.search(r"[\x00-\x08\x0b\x0c\x0e-\x1f]", value))
        if name not in FIELDS:
            match = MATERIAL.fullmatch(name)
            require(match and "name_" + match[2] in form)
            if match[1] == "name":
                ids.append(match[2])
            if match[1] == "basis":
                require(value in ("piece", "batch"))
    require(len(ids) <= 40)
    if not completed:
        return None, None
    require(ids and form.get("product", "").strip() and "supplier" in form)
    from frontend.adapter import evaluate
    try:
        simulation = evaluate({**form, "materials": ids})
    except (ValueError, ArithmeticError):
        raise Problem(422, "Completa el cálculo o guarda un borrador.") from None
    data = simulation["data"]
    plan, scenario = data["original"]["monthly"], data["scenario"]["monthly"]
    require(plan and scenario)
    return simulation, {"profit": plan["profit"], "salePrice": plan["sale_price"],
                        "scenarioProfit": scenario["profit"]}


def _document(body, previous=None):
    fields = {"title", "status", "formData", "saveQuery"}
    if previous:
        fields.add("revision")
    require(isinstance(body, dict) and body.keys() <= fields)
    title, status = body.get("title"), body.get("status")
    require(isinstance(title, str) and 0 < len(title.strip()) <= 100 and title.isprintable())
    require(status in ("draft", "completed"))
    save = body.get("saveQuery", False)
    require(type(save) is bool and (not save or status == "completed"))
    form = body.get("formData")
    simulation, summary = _form(form, status == "completed")
    now = datetime.now(timezone.utc).isoformat(timespec="milliseconds")
    old = previous or {}
    queries = list(old.get("savedQueries", []))
    if save:
        if len(queries) >= MAX_QUERIES:
            raise Problem(429, "Este emprendimiento ya tiene 10 consultas.")
        queries.append({"kind": "simulation", "version": 1, "createdAt": now,
                        "catalogVersion": 1, "formData": form, "summary": summary})
    return {
        "projectId": old.get("projectId") or str(uuid4()), "schemaVersion": 1,
        "revision": old.get("revision", 0) + 1, "title": title.strip(), "status": status,
        "category": form["category"], "createdAt": old.get("createdAt", now), "updatedAt": now,
        "formData": form, "simulation": simulation, "catalogVersion": 1,
        "savedQueries": queries, "summary": summary,
    }


# JSON compacto conserva orden de materiales, cadenas decimales y el contrato v1.
JSON_FIELDS = {"formData", "simulation", "savedQueries", "summary"}


def _item(pk, doc):
    item = dynamo.key(pk, "PROJECT#" + doc["projectId"])
    for name, value in doc.items():
        if name in JSON_FIELDS:
            item[name] = {"S": encode(value)}
        elif type(value) is int:
            item[name] = {"N": str(value)}
        else:
            item[name] = {"S": value}
    if len(encode(item).encode("utf-8")) > MAX_ITEM:
        raise Problem(422, "El proyecto es demasiado grande. Reduce materiales o consultas.")
    return item


def _read(item):
    return {k: json.loads(v["S"]) if k in JSON_FIELDS else int(v["N"]) if "N" in v else v["S"]
            for k, v in item.items() if k not in ("pk", "sk")}


class Projects:
    def __init__(self, sub, client=None):
        self.pk = "USER#" + sub
        self.table = os.getenv("RENDEI_PROJECTS_TABLE", "rendei-projects")
        self.client = client if client is not None else dynamo.client()

    def list(self, cursor):
        options = {}
        if cursor:
            options["ExclusiveStartKey"] = dynamo.key(self.pk, "PROJECT#" + cursor)
        names = {f"#f{i}": field for i, field in enumerate(SUMMARY)}
        response = self.client.query(
            TableName=self.table, ConsistentRead=True, Limit=5,
            KeyConditionExpression="pk = :owner AND begins_with(sk, :prefix)",
            ExpressionAttributeValues={":owner": {"S": self.pk}, ":prefix": {"S": "PROJECT#"}},
            ProjectionExpression=", ".join(names), ExpressionAttributeNames=names, **options,
        )
        last = response.get("LastEvaluatedKey")
        return {"items": [_read(row) for row in response["Items"]],
                "nextCursor": last["sk"]["S"].removeprefix("PROJECT#") if last else None}

    def get(self, project_id):
        response = self.client.get_item(TableName=self.table, ConsistentRead=True,
                                        Key=dynamo.key(self.pk, "PROJECT#" + project_id))
        if "Item" not in response:
            raise Problem(404, "Emprendimiento no encontrado.")
        return _read(response["Item"])

    def _transaction(self, action, creating):
        counter = {
            "TableName": self.table, "Key": dynamo.key(self.pk, "META#PROJECTS"),
            "UpdateExpression": "ADD projectCount :delta",
            "ConditionExpression": ("attribute_not_exists(projectCount) OR projectCount < :limit"
                                    if creating else "projectCount > :limit"),
            "ExpressionAttributeValues": {
                ":limit": {"N": str(MAX_PROJECTS) if creating else "0"},
                ":delta": {"N": "1" if creating else "-1"},
            },
        }
        try:
            self.client.transact_write_items(TransactItems=[action, {"Update": counter}],
                                             ClientRequestToken=str(uuid4()))
        except Exception as exc:
            index = dynamo.failed_condition(exc)
            if index == 1 and creating:
                raise Problem(429, "Puedes guardar hasta 20 emprendimientos.") from None
            if index == 0:
                raise Problem(409, "El proyecto cambió. Vuelve a abrirlo.") from None
            raise

    def create(self, body):
        doc = _document(body)
        self._transaction({"Put": {"TableName": self.table, "Item": _item(self.pk, doc),
                                   "ConditionExpression": "attribute_not_exists(pk)"}}, True)
        return doc

    def change(self, project_id, revision, body=None):
        require(type(revision) is int and 1 <= revision <= 2**53 - 1)
        previous = self.get(project_id)
        if previous["revision"] != revision:
            raise Problem(409, "El proyecto cambió. Vuelve a abrirlo.")
        condition = dict(TableName=self.table, ConditionExpression="#rev = :rev",
                         ExpressionAttributeNames={"#rev": "revision"},
                         ExpressionAttributeValues={":rev": {"N": str(revision)}})
        if body is None:
            self._transaction({"Delete": {**condition, "Key": dynamo.key(self.pk, "PROJECT#" + project_id)}}, False)
            return {"deleted": True}
        doc = _document(body, previous)
        try:
            self.client.put_item(Item=_item(self.pk, doc), **condition)
        except Exception as exc:
            if dynamo.failed_condition(exc) is not None:
                raise Problem(409, "El proyecto cambió. Vuelve a abrirlo.") from None
            raise
        return doc
