"""Regresiones de la fase 3.2. Solo HTTP de bucle local y datos simulados."""

from http.client import HTTPConnection
import json
from threading import Thread

import pytest

from frontend import local
from frontend.adapter import BASE, FieldError, adapt_form, evaluate


@pytest.mark.parametrize("supplier,total,used,stock,variable,full,price,profit", [
    ("A", "600.00", "400.00", "200.00", "600.00", "160.00", "200.00", "800.00"),
    ("B", "620.00", "412.25", "207.75", "612.25", "163.06", "203.83", "815.31"),
])
def test_M01_M03_C01_simulation_contract(
    supplier, total, used, stock, variable, full, price, profit,
):
    response = evaluate({"supplier": supplier, "discount": "10"})
    assert response["kind"] == "simulation" and response["version"] == 1
    data = response["data"]
    base = data["original"]
    order = next(o for o in base["comparison"]["orders"] if o["supplier_id"] == supplier)
    assert (order["total"], order["consumed"], order["inventory_value"]) == (total, used, stock)
    assert base["production"]["variable_per_batch"] == variable
    assert base["production"]["full_cost_per_piece"] == full
    assert base["monthly"]["sale_price"] == price
    assert base["monthly"]["profit"] == profit
    if supplier == "A":
        assert data["scenario"]["monthly"]["profit"] == "400.00"
        assert (data["required_units"], data["required_units_full_batches"]) == (34, 36)


def test_supplier_keys_do_not_leak_between_providers_or_requests():
    for supplier in ["B", "A", "B"]:
        form = {"supplier": supplier, "price_A_base": "240", "price_B_base": "215"}
        base = evaluate(form)["data"]["original"]
        a, b = base["comparison"]["orders"]
        assert base["supplier_id"] == supplier
        assert (a["total"], b["total"]) == ("600.00", "605.00")
        assert b["lines"][0]["applied_price"] == "215.00"
    assert evaluate({})["data"]["original"]["comparison"]["orders"][1]["total"] == "620.00"


@pytest.mark.parametrize("value,expected", [
    ("", "610.00"), (None, "610.00"), ("0", "360.00"), (0, "360.00"),
    ("240,50", "600.50"), ("240.50", "600.50"),
])
def test_M10_M12_custom_price(value, expected):
    order = evaluate({"price_A_base": value})["data"]["original"]["comparison"]["orders"][0]
    assert order["total"] == expected


def test_M14_resize_converts_reference_without_reusing_custom_price():
    project, _ = adapt_form({"pack_A_base": "0,5"})
    a, b = project.suppliers
    assert (a.offers[0].reference_price, a.offers[0].custom_price) == (125, None)
    assert b.offers[0].quantity == 1 and b.offers[0].price == 230


@pytest.mark.parametrize("key,value", [
    ("pieces", "0"), ("pieces", "1,5"), ("batches", "-1"), ("batches", "2.5"),
    ("size", "0"), ("budget", "-1"), ("price_A_base", "-"), ("price_B_base", "-12"),
    ("price_A_base", "12,"), ("price_A_base", "1.000,50"), ("price_A_base", "1,000.50"),
    ("margin", "100"), ("margin", "100.1"), ("margin", "-1"), ("hours", "-2"),
    ("fixed", "-2"), ("energy", "-2"), ("wage", "-2"), ("use_crema", "-1"),
    ("use_empaque", "1.1"), ("pack_A_empaque", "1,5"), ("pack_B_base", "0"),
    ("discount", "100"), ("ship_B", "-1"), ("supplier", "C"), ("size", True),
    ("wage", "1e5"), ("energy", ""), ("hours", "NaN"), ("budget", "10000001"),
])
def test_C03_C07_validation_identifies_field(key, value):
    with pytest.raises(FieldError) as caught:
        evaluate({key: value})
    assert caught.value.field == key


def test_C04_zero_batches_and_costs():
    form = {"batches": "0", "hours": "0", "wage": "0", "energy": "0", "budget": "0"}
    result = evaluate(form)["data"]["original"]
    assert result["monthly"]["profit"] == "-200.00"
    assert result["monthly"]["sale_price"] is None
    assert result["monthly"]["actual_margin"] is None
    assert result["production"]["full_cost_per_piece"] is None
    assert result["production"]["variable_per_batch"] == "400.00"
    with pytest.raises(FieldError, match="ventas"):
        evaluate({**form, "discount": "10"})


def test_pending_shipping_is_not_free():
    prices = {f"price_B_{m.id}": "0" for m in BASE.materials}
    original = evaluate({"supplier": "B", **prices})["data"]["original"]
    assert original["comparison"]["orders"][1]["issues"]
    assert original["production"] is None and original["monthly"] is None


@pytest.fixture(scope="module")
def address():
    with local.ThreadingHTTPServer(("127.0.0.1", 0), local.Handler) as server:
        thread = Thread(target=server.serve_forever, daemon=True)
        thread.start()
        try:
            yield server.server_address
        finally:
            server.shutdown()
            thread.join()


def post(address, body, content_type="application/json"):
    connection = HTTPConnection(*address, timeout=5)
    try:
        connection.request("POST", "/api/simular", body, {"Content-Type": content_type})
        response = connection.getresponse()
        assert response.headers.get_content_type() == "application/json"
        return response.status, json.loads(response.read())
    finally:
        connection.close()


def test_http_request_and_response(address):
    status, body = post(address, b'{"discount":10,"hours":2.5}')
    assert status == 200
    assert body["version"] == 1 and body["kind"] == "simulation"
    assert body["data"]["original"]["production"]["labor"] == "200.00"


@pytest.mark.parametrize("body,expected", [
    (b"", 400), (b"bad", 400), (b"[]", 422), (b'{"margin":"100"}', 422),
])
def test_http_rejects_invalid_requests(address, body, expected):
    status, payload = post(address, body)
    assert status == expected and payload["error"]
    if b"margin" in body:
        assert payload["field"] == "margin"


def test_http_does_not_expose_internal_errors(address, monkeypatch):
    def fail(_form):
        raise RuntimeError("private-internal-diagnostic")

    monkeypatch.setattr(local, "evaluate", fail)
    status, payload = post(address, b"{}")
    assert status == 500 and "private" not in str(payload)
