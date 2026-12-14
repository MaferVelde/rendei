"""Eventos locales de HTTP API v2, sin SDK ni servicios externos."""

import base64
from decimal import Decimal
import json
from types import SimpleNamespace

import pytest

from backend import lambda_function
from frontend.adapter import evaluate


def event(body="{}", method="POST", path="/api/simular", encoded=False):
    return {
        "version": "2.0",
        "rawPath": path,
        "requestContext": {
            "http": {"method": method, "path": path},
            "requestId": "gateway-id=",
        },
        "headers": {"content-type": "application/json; charset=utf-8"},
        "body": body,
        "isBase64Encoded": encoded,
    }


def invoke(request, status=200, context=None):
    response = lambda_function.lambda_handler(request, context)
    assert response["statusCode"] == status
    assert response["headers"]["Content-Type"] == "application/json; charset=utf-8"
    assert not any(k.lower().startswith("access-control-") for k in response["headers"])
    assert response["isBase64Encoded"] is False
    payload = json.loads(response["body"])
    if status >= 400:
        assert payload["error"]
    return payload


def test_health_without_headers_body_or_calculation(monkeypatch, caplog):
    monkeypatch.setattr(lambda_function, "evaluate", lambda _: pytest.fail("Cálculo inesperado"))
    request = event(method="GET", path="/api/health")
    del request["headers"], request["body"], request["isBase64Encoded"]
    assert invoke(request) == {"status": "ok"}
    record = json.loads(caplog.messages[-1])
    assert record.pop("duration_ms") >= 0
    assert record == {
        "method": "GET", "path": "/api/health", "status": 200, "request_id": "gateway-id=",
    }


@pytest.mark.parametrize("form", [
    {"supplier": "A", "discount": "10"},
    {"supplier": "B", "priceMode": "commercial", "commercial": "200"},
    {"category": "artesanias", "scenarioSales": 25, "scenarioPrice": 220},
    {"category": "corte_y_confeccion"},
    {"category": "personalizado", "product": "Pulsera", "materials": ["h1"],
     "name_h1": "Hilo", "unit_h1": "cm", "use_h1": "25", "basis_h1": "piece"},
])
def test_simulation_matches_adapter(form):
    assert invoke(event(json.dumps(form))) == evaluate(form)


def test_base64_utf8_and_decimal():
    raw = '{"product":"Café","hours":2.5}'.encode()
    request = event(base64.b64encode(raw).decode(), encoded=True)
    request["headers"] = {"Content-Type": "Application/JSON"}
    del request["rawPath"]
    assert invoke(request) == evaluate({"product": "Café", "hours": Decimal("2.5")})


@pytest.mark.parametrize("body", [None, "", {}, "{", "NaN", '{"hours":Infinity}', "[" * 2000])
def test_bad_body(body):
    invoke(event(body), 400)


def test_missing_body():
    request = event()
    del request["body"]
    invoke(request, 400)


@pytest.mark.parametrize("body", ["e30=!", "e30", "☕", "/w=="])
def test_invalid_base64_or_utf8(body):
    invoke(event(body, encoded=True), 400)


@pytest.mark.parametrize("encoded", [True, False])
@pytest.mark.parametrize("size,status", [(32767, 200), (32768, 400), (32769, 400)])
def test_size_after_decoding_in_utf8_bytes(encoded, size, status):
    body = '{"product":"Café"}'
    body += " " * (size - len(body.encode()))
    if encoded:
        body = base64.b64encode(body.encode()).decode()
    invoke(event(body, encoded=encoded), status)


@pytest.mark.parametrize("changes", [
    {"version": "1.0"}, {"requestContext": None}, {"requestContext": {"http": {}}},
    {"rawPath": []}, {"headers": {}}, {"headers": {"content-type": "text/plain"}},
    {"headers": {"content-type": "application/json; charset=utf-8,text/plain"}},
    {"isBase64Encoded": "false"},
])
def test_invalid_event_or_media_type(changes):
    invoke({**event(), **changes}, 400)


@pytest.mark.parametrize("path,method,allowed", [
    ("/api/health", "POST", "GET"), ("/api/simular", "GET", "POST"),
])
def test_method_not_allowed(path, method, allowed):
    response = lambda_function.lambda_handler(event(method=method, path=path), None)
    assert response["statusCode"] == 405
    assert response["headers"]["Allow"] == allowed


def test_unknown_path_is_not_logged_or_echoed(caplog):
    payload = invoke(event(path="/api/private@example.org"), 404)
    assert "private" not in str(payload) + caplog.text
    assert json.loads(caplog.messages[-1])["path"] == "unknown"


@pytest.mark.parametrize("body,field", [('{"margin":100}', "margin"), ("[]", "")])
def test_field_validation(body, field):
    assert invoke(event(body), 422)["field"] == field


@pytest.mark.parametrize("exception,status,kind", [
    (ArithmeticError, 422, "validation"), (RuntimeError, 500, "internal"),
])
def test_errors_and_logs_are_sanitized(monkeypatch, caplog, exception, status, kind):
    def fail(_):
        raise exception("private diagnostic C:/hidden/path")

    monkeypatch.setattr(lambda_function, "evaluate", fail)
    request = event('{"description":"personal","budget":987654}')
    request["headers"]["authorization"] = "never-log-this"
    payload = invoke(request, status, SimpleNamespace(aws_request_id="lambda-id"))
    for value in ("private", "hidden", "personal", "987654", "never-log-this", "Traceback"):
        assert value not in str(payload) + caplog.text
    record = json.loads(caplog.messages[-1])
    assert record.pop("duration_ms") >= 0
    assert record == {
        "method": "POST", "path": "/api/simular", "status": status,
        "request_id": "lambda-id", "error_type": kind,
    }
