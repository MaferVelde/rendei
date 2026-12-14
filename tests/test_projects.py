"""Doble de las operaciones DynamoDB usadas por ambas lambdas, sin SDK."""
import base64
from concurrent.futures import ThreadPoolExecutor
from copy import deepcopy
from datetime import datetime, timedelta, timezone
from decimal import Decimal
import json
import os
import subprocess
import sys
from threading import Lock
from unittest.mock import Mock
from zipfile import ZipFile

import pytest

from backend.ai_usage import QuotaExceeded, ReservationUnavailable, reserve
from backend.projects import encode
from backend.projects_lambda import lambda_handler
from scripts.package_lambda import PROJECT_FILES, build_package


def pair(row):
    return row["pk"]["S"], row["sk"]["S"]


class Condition(Exception):
    def __init__(self, index):
        self.response = {"Error": {"Code": "TransactionCanceledException"},
                         "CancellationReasons": [{}] * index + [{"Code": "ConditionalCheckFailed"}]}


class DB:
    def __init__(self):
        self.rows = {}
        self.lock = Lock()
        self.transactions = []

    def get_item(self, Key, **kw):
        assert kw["ConsistentRead"]
        row = self.rows.get(pair(Key))
        return {"Item": row} if row else {}

    def put_item(self, Item, **kw):
        with self.lock:
            assert kw["ConditionExpression"] == "#rev = :rev"
            if self.rows.get(pair(Item), {}).get("revision") != kw["ExpressionAttributeValues"][":rev"]:
                raise Condition(0)
            self.rows[pair(Item)] = Item

    def query(self, **kw):
        assert kw["KeyConditionExpression"] == "pk = :owner AND begins_with(sk, :prefix)"
        pk = kw["ExpressionAttributeValues"][":owner"]["S"]
        start = pair(kw["ExclusiveStartKey"])[1] if "ExclusiveStartKey" in kw else ""
        keys = sorted(k for k in self.rows if k[0] == pk and k[1].startswith("PROJECT#") and k[1] > start)
        fields = kw["ExpressionAttributeNames"].values()
        result = {"Items": [{f: self.rows[k][f] for f in fields} for k in keys[:kw["Limit"]]]}
        if len(keys) > kw["Limit"]:
            result["LastEvaluatedKey"] = self.rows[keys[kw["Limit"] - 1]]
        return result

    def transact_write_items(self, TransactItems, ClientRequestToken):
        assert len(ClientRequestToken) == 36
        with self.lock:
            self.transactions.append(TransactItems)
            rows = deepcopy(self.rows)
            for index, write in enumerate(TransactItems):
                op, args = next(iter(write.items()))
                key = pair(args.get("Key") or args["Item"])
                condition = args["ConditionExpression"]
                values = args.get("ExpressionAttributeValues", {})
                if op == "Put":
                    assert condition == "attribute_not_exists(pk)"
                    if key in rows:
                        raise Condition(index)
                    rows[key] = args["Item"]
                elif op == "Delete":
                    assert condition == "#rev = :rev"
                    if rows.get(key, {}).get("revision") != values[":rev"]:
                        raise Condition(index)
                    del rows[key]
                else:
                    assert op == "Update"
                    name = "callsMade" if ":max" in values else "projectCount"
                    count = rows.get(key, 0)
                    limit = int((values.get(":max") or values[":limit"])["N"])
                    if ("<" in condition and count >= limit) or (">" in condition and count <= limit):
                        raise Condition(index)
                    assert "ADD " + name in args["UpdateExpression"]
                    rows[key] = count + int((values.get(":one") or values[":delta"])["N"])
            self.rows = rows
        return {"ResponseMetadata": {"HTTPStatusCode": 200}}


@pytest.fixture(autouse=True)
def config(monkeypatch):
    monkeypatch.setenv("RENDEI_COGNITO_ISSUER", "issuer")
    monkeypatch.setenv("RENDEI_COGNITO_CLIENT_ID", "client")
    for name in list(os.environ):
        if name.startswith("RENDEI_AI_"):
            monkeypatch.delenv(name)


def event(method="GET", path="", body=None, user="alice", params=None):
    return {"version": "2.0", "rawPath": "/api/proyectos" + path, "queryStringParameters": params,
            "headers": {"content-type": "application/json", "authorization": "never-log"},
            "body": json.dumps(body), "requestContext": {"http": {"method": method}, "authorizer": {
                "jwt": {"claims": {"sub": user, "scope": "openid rendei-api/access", "token_use": "access",
                                   "iss": "issuer", "client_id": "client"}}}}}


def call(db, *args, status=200, **kwargs):
    response = lambda_handler(event(*args, **kwargs), None, client=db)
    assert response["statusCode"] == status, response
    assert response["headers"]["Cache-Control"] == "no-store"
    return json.loads(response["body"])


DRAFT = {"title": "Mi idea", "status": "draft", "formData": {"category": "personalizado"}}
PLAN = {"title": "Pastelería", "status": "completed", "saveQuery": True,
        "formData": {"category": "reposteria", "supplier": "A", "product": "Cheesecake",
                     "discount": "10", **{"name_" + i: i for i in
                     ("base", "mezcla", "crema", "fresas", "chocolate", "empaque")}}}


@pytest.mark.parametrize("change,status", [
    (None, 401), ({"sub": ""}, 401), ({"token_use": "id"}, 401), ({"scope": "rendei-api/access2"}, 403),
    ({"iss": "other"}, 401), ({"client_id": "other"}, 401),
])
def test_identity(change, status):
    request = event()
    if change:
        request["requestContext"]["authorizer"]["jwt"]["claims"].update(change)
    else:
        del request["requestContext"]["authorizer"]
    db = Mock()
    assert lambda_handler(request, None, client=db)["statusCode"] == status
    assert not db.mock_calls


def test_crud_and_queries(caplog):
    db = DB()
    project = call(db, "POST", body=DRAFT, status=201)
    path = "/" + project["projectId"]
    assert project["simulation"] is None and "pk" not in project
    assert call(db, "GET", path) == project
    plan = call(db, "PUT", path, {**PLAN, "revision": 1})
    assert plan["summary"] == {"profit": "800.00", "scenarioProfit": "400.00", "salePrice": "200.00"}
    assert plan["simulation"]["version"] == 1
    assert call(db, "GET", path)["savedQueries"][0]["formData"] == PLAN["formData"]
    assert json.loads(encode(Decimal("0.10000000000000001"))) == "0.10000000000000001"
    call(db, "PUT", path, {**DRAFT, "revision": 1}, status=409)
    call(db, "DELETE", path, params={"revision": "1"}, status=409)
    call(db, "DELETE", path, params={"revision": "2"})
    call(db, "GET", path, status=404)
    assert not any(s in caplog.text for s in ("alice", "never-log", "Pastelería", "800.00"))


def test_isolation_and_cursor():
    db = DB()
    for _ in range(6):
        doc = call(db, "POST", body=DRAFT, status=201)
    page = call(db)
    assert len(page["items"]) == 5 and "formData" not in page["items"][0]
    assert len(call(db, params={"cursor": page["nextCursor"]})["items"]) == 1
    assert not call(db, user="bob")["items"]
    for method in ("GET", "PUT", "DELETE"):
        call(db, method, "/" + doc["projectId"], {**DRAFT, "revision": 1}, user="bob",
             params={"revision": "1"} if method == "DELETE" else None, status=404)
    assert call(db, "GET", "/" + doc["projectId"]) == doc
    call(db, params={"cursor": "USER#alice"}, status=400)
    call(db, path="/../../private", status=404)


def test_saved_commercial_price_and_custom_material():
    db = DB()
    form = {**PLAN["formData"], "supplier": "B", "priceMode": "commercial", "commercial": "200",
            "discount": "0", "business": "Mi negocio", "description": "Receta de prueba"}
    project = call(db, "POST", body={**PLAN, "formData": form}, status=201)
    assert project["summary"]["profit"] == "738.77"
    custom = {
        "category": "personalizado", "product": "Pulsera", "supplier": "A", "budget": "750",
        "name_h1": "Hilo", "use_h1": "25", "unit_h1": "cm", "basis_h1": "piece",
        "pack_A_h1": "1", "packUnit_A_h1": "m", "price_A_h1": "10,005",
        "pack_B_h1": "1", "packUnit_B_h1": "m", "price_B_h1": "12",
    }
    second = call(db, "POST", body={**PLAN, "formData": custom}, status=201)
    restored = call(db, path="/" + second["projectId"])
    assert restored["formData"] == restored["savedQueries"][0]["formData"] == custom
    assert restored["simulation"]["data"]["original"]["comparison"]["orders"][0]["lines"][0][
        "applied_price"] == "10.01"


def test_missing_configuration_and_inconsistent_path(monkeypatch):
    request = event("GET", "/12345678-1234-4123-8123-123456789abc")
    request["pathParameters"] = {"id": "other"}
    db = Mock()
    assert lambda_handler(request, None, client=db)["statusCode"] == 400
    monkeypatch.delenv("RENDEI_COGNITO_ISSUER")
    assert lambda_handler(event(), None, client=db)["statusCode"] == 503
    assert not db.mock_calls


@pytest.mark.parametrize("field", ["ownerId", "userId", "pk", "sk", "simulation", "savedQueries"])
def test_no_authority_from_browser(field):
    call(DB(), "POST", body={**DRAFT, field: "other"}, status=422)


def test_sizes_and_storage_failure(monkeypatch, caplog):
    db = DB()
    call(db, "POST", body={**DRAFT, "title": "a" * 32768}, status=400)
    call(db, "POST", body={**DRAFT, "status": "completed"}, status=422)
    request = event("POST", body=DRAFT)
    request.update(body=base64.b64encode(request["body"].encode()).decode(), isBase64Encoded=True)
    assert lambda_handler(request, None, client=db)["statusCode"] == 201
    monkeypatch.setattr("backend.projects.MAX_ITEM", 200)
    call(db, "POST", body=DRAFT, status=422)
    broken = Mock()
    broken.query.side_effect = TimeoutError("secret")
    assert "secret" not in str(call(broken, status=503)) + caplog.text


def test_queries_bounded():
    db = DB()
    doc = call(db, "POST", body=PLAN, status=201)
    for revision in range(1, 11):
        call(db, "PUT", "/" + doc["projectId"], {**PLAN, "revision": revision},
             status=429 if revision == 10 else 200)
    assert len(call(db, path="/" + doc["projectId"])["savedQueries"]) == 10


def test_concurrent_creation_and_deletion():
    db = DB()
    with ThreadPoolExecutor(6) as pool:
        results = list(pool.map(lambda _: lambda_handler(event("POST", body=DRAFT), None, client=db), range(25)))
        assert sorted(r["statusCode"] for r in results) == [201] * 20 + [429] * 5
        path = "/" + call(db)["items"][0]["projectId"]
        request = event("DELETE", path, params={"revision": "1"})
        statuses = list(pool.map(lambda _: lambda_handler(request, None, client=db)["statusCode"], range(5)))
        assert statuses.count(200) == 1 and set(statuses) <= {200, 404, 409}
    assert db.rows["USER#alice", "META#PROJECTS"] == 19
    call(db, "POST", body=DRAFT, status=201)


@pytest.mark.parametrize("limit", ["MATERIALES", "DAILY", "TOTAL"])
def test_quota_atomic(limit, monkeypatch):
    db = DB()
    monkeypatch.setenv("RENDEI_AI_" + limit, "1")
    now = datetime(2026, 12, 14, 23, 59, tzinfo=timezone.utc)
    reserve("alice", "materiales", client=db, now=now)
    writes = db.transactions[0]
    assert len(writes) == 3 and len(db.rows) == 3
    for write in writes[:2]:
        assert int(write["Update"]["ExpressionAttributeValues"][":ttl"]["N"]) == int(
            datetime(2026, 12, 16, tzinfo=timezone.utc).timestamp())
    assert "expiresAt" not in str(writes[2]) and ":ttl" not in str(writes[2])
    before = deepcopy(db.rows)
    with pytest.raises(QuotaExceeded):
        reserve("alice", "materiales", client=db, now=now)
    assert db.rows == before
    if limit != "TOTAL":
        reserve("alice", "materiales", client=db, now=now + timedelta(minutes=1))
        assert db.rows["GLOBAL", "HACKATHON"] == 2


def test_concurrent_ai_and_closed_failure():
    db = DB()
    def attempt(_):
        try:
            reserve("alice", "consejo", client=db)
            return True
        except QuotaExceeded:
            return False
    with ThreadPoolExecutor(8) as pool:
        assert sum(pool.map(attempt, range(20))) == 5
    for error in (None, TimeoutError()):
        client = Mock()
        client.transact_write_items.return_value = {}
        client.transact_write_items.side_effect = error
        with pytest.raises(ReservationUnavailable):
            reserve("alice", "precios", client=client)
        client.transact_write_items.assert_called_once()


def test_projects_zip(tmp_path):
    package = build_package(tmp_path / "projects.zip", files=PROJECT_FILES)
    assert package.read_bytes() == build_package(tmp_path / "again.zip", files=PROJECT_FILES).read_bytes()
    with ZipFile(package) as z:
        assert z.testzip() is None
        assert len(z.namelist()) == 17
        assert not any("ai_usage" in n or "lambda_function" in n or ".env" in n for n in z.namelist())
        z.extractall(tmp_path)
    code = """import sys
sys.path.insert(0, sys.argv[1])
from backend.projects_lambda import lambda_handler
from frontend.adapter import evaluate
assert evaluate({})['kind'] == 'simulation'
assert lambda_handler({'version':'2.0'}, None)['statusCode'] == 401
assert 'boto3' not in sys.modules
"""
    subprocess.run([sys.executable, "-I", "-S", "-B", "-c", code, str(tmp_path)], cwd=tmp_path, check=True)
