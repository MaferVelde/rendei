"""Solo referencias empaquetadas y un cliente S3 simulado."""

from decimal import Decimal
from io import BytesIO
import json
import sys
from unittest.mock import Mock

import pytest

from backend.rendei import load_project, references as refs
from backend.rendei.catalog import DATA, read_json


@pytest.fixture(autouse=True)
def isolated(monkeypatch):
    refs._load.cache_clear()
    monkeypatch.setitem(sys.modules, "boto3", None)
    for var in ("CATALOG_SOURCE", "CATALOG_BUCKET", "CATALOG_KEY", "TEMPLATES_KEY"):
        monkeypatch.delenv("RENDEI_" + var, raising=False)
    yield
    refs._load.cache_clear()


@pytest.fixture
def s3(monkeypatch):
    monkeypatch.setenv("RENDEI_CATALOG_SOURCE", "s3")
    monkeypatch.setenv("RENDEI_CATALOG_BUCKET", "private-test")
    monkeypatch.setenv("RENDEI_CATALOG_KEY", "catalog-key")
    monkeypatch.setenv("RENDEI_TEMPLATES_KEY", "templates-key")
    client = Mock()
    monkeypatch.setattr(refs, "_s3_client", lambda: client)
    return client


def respond(client, raw, size=None):
    body = BytesIO(raw)
    client.get_object.return_value = {
        "Body": body, "ContentLength": len(raw) if size is None else size,
    }
    return body


def record(caplog):
    events = [json.loads(r.message) for r in caplog.records if r.name == refs.__name__]
    assert len(events) == 1
    return events[0]


def test_default_local_without_sdk(monkeypatch, caplog):
    monkeypatch.setattr(refs, "_s3_client", lambda: pytest.fail("SDK inesperado"))
    assert refs.load_reference("catalog") == read_json(DATA / "catalog_v1.json")
    assert record(caplog) == {
        "event": "reference_cached", "reference": "catalog", "source": "local",
        "validation": "ok", "version": 1, "fallback": None,
    }


def test_explicit_path_stays_local(s3, caplog):
    assert load_project(DATA / "catalog_v1.json").currency == "MXN"
    s3.get_object.assert_not_called()
    assert not caplog.records


def test_sdk_settings_and_lazy_import(monkeypatch, caplog):
    monkeypatch.setenv("RENDEI_CATALOG_SOURCE", "s3")
    monkeypatch.setenv("RENDEI_CATALOG_BUCKET", "test")
    monkeypatch.setenv("RENDEI_CATALOG_KEY", "key")
    sdk, config = Mock(), Mock()
    monkeypatch.setitem(sys.modules, "boto3", sdk)
    monkeypatch.setitem(sys.modules, "botocore.config", config)
    respond(sdk.client.return_value, (DATA / "catalog_v1.json").read_bytes())
    refs.load_reference("catalog")
    config.Config.assert_called_once_with(
        connect_timeout=1, read_timeout=2, retries={"total_max_attempts": 1},
    )
    sdk.client.assert_called_once_with("s3", config=config.Config.return_value)
    assert record(caplog)["source"] == "s3"


@pytest.mark.parametrize("name", ["catalog", "templates"])
def test_semantic_equivalence_cache_and_isolation(name, s3, caplog):
    approved = read_json(DATA / f"{name}_v1.json")
    text = json.dumps(approved, sort_keys=True, indent=1).replace("\n", "\r\n")
    raw = text.replace('"reference_price": 250', '"reference_price": 250.00').encode()
    body = respond(s3, raw)
    remote = refs.load_reference(name)
    assert remote == approved and body.closed
    if name == "catalog":
        assert isinstance(remote["suppliers"][0]["offers"][0]["reference_price"], Decimal)
    remote.clear()
    assert refs.load_reference(name) == approved
    s3.get_object.assert_called_once_with(Bucket="private-test", Key=name + "-key")
    assert record(caplog)["source"] == "s3"


@pytest.mark.parametrize("error", [
    FileNotFoundError("NoSuchKey"), PermissionError("AccessDenied"),
    TimeoutError("private timeout"), ConnectionError("private endpoint"),
])
def test_failure_cached_without_sensitive_logs(error, s3, caplog):
    s3.get_object.side_effect = error
    local = load_project(DATA / "catalog_v1.json")
    assert load_project() == load_project() == local
    s3.get_object.assert_called_once()
    event = record(caplog)
    assert (event["source"], event["fallback"]) == ("local", "download_failed")
    assert all(value not in caplog.text for value in (str(error), "private-test", "catalog-key"))


@pytest.mark.parametrize("variable", ["CATALOG_BUCKET", "CATALOG_KEY", "CATALOG_SOURCE"])
def test_incomplete_or_unknown_config(variable, s3, monkeypatch, caplog):
    monkeypatch.setenv("RENDEI_" + variable, " ")
    assert refs.load_reference("catalog") == read_json(DATA / "catalog_v1.json")
    s3.get_object.assert_not_called()
    assert record(caplog)["fallback"] == "invalid_configuration"


@pytest.mark.parametrize("raw,size", [
    (b"\xff", None), (b"{", None), (b"[]", None),
    (b"{}", refs.MAX_BYTES + 1), (b"x" * (refs.MAX_BYTES + 1), 2),
    (b"{}", 3), (b"[" * 1500, None),
], ids=["utf8", "json", "root", "size", "overflow", "truncated", "depth"])
def test_bad_stream_or_document(raw, size, s3, caplog):
    body = respond(s3, raw, size)
    assert refs.load_reference("catalog") == read_json(DATA / "catalog_v1.json")
    assert body.closed and record(caplog)["source"] == "local"


@pytest.mark.parametrize("old,new", [
    ('"version": 1', '"version": 2'), ('"version": 1', '"version": true'),
    ('"version": 1', '"version": 2, "version": 1'),
    ('"simulated": true', '"simulated": 1'), ('"materials"', '"other"'),
    ('"id": "mezcla"', '"id": "base"'), ('"material_id": "base"', '"material_id": "x"'),
    ('"quantity": 1,', '"quantity": true,'), ('"kg"', '"unknown"'),
    *[("250", price) for price in ("-1", "NaN", "Infinity", "-Infinity", "null", '"250"')],
])
def test_invalid_catalog(old, new, s3, caplog):
    text = (DATA / "catalog_v1.json").read_text(encoding="utf-8")
    assert old in text
    respond(s3, text.replace(old, new, 1).encode())
    assert refs.load_reference("catalog") == read_json(DATA / "catalog_v1.json")
    assert record(caplog)["fallback"] == "invalid_reference"


@pytest.mark.parametrize("name,old,new,reason", [
    ("catalog", "250", "250.00000000000000000000001", "content_mismatch"),
    ("catalog", '"version"', '"extra": 0, "version"', "content_mismatch"),
    ("templates", '"A":85', '"A":86', "content_mismatch"),
    ("templates", '"A":85', '"A":-1', "invalid_reference"),
    ("templates", '"perPiece":true', '"perPiece":1', "invalid_reference"),
    ("templates", '"packUnit":"m"', '"packUnit":"kg"', "invalid_reference"),
])
def test_incompatible_references(name, old, new, reason, s3, caplog):
    path = DATA / f"{name}_v1.json"
    text = path.read_text(encoding="utf-8")
    assert old in text
    respond(s3, text.replace(old, new, 1).encode())
    assert refs.load_reference(name) == read_json(path)
    assert record(caplog)["fallback"] == reason
