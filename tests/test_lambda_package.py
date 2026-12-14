"""Verifica el contenido del ZIP y el contrato desde una extracción limpia."""

import json
import subprocess
import sys
from zipfile import ZipFile

from frontend.adapter import evaluate
from scripts.package_lambda import build_package


def test_reproducible_package(tmp_path):
    package = build_package(tmp_path / "first.zip")
    assert package.read_bytes() == build_package(tmp_path / "second.zip").read_bytes()
    with ZipFile(package) as archive:
        assert archive.testzip() is None
        assert sorted(archive.namelist()) == sorted([
            "backend/lambda_function.py", "frontend/adapter.py",
            "data/catalog_v1.json", "data/templates_v1.json",
            "data/examples/cheesecake_brownie.json",
            *(f"backend/rendei/{module}.py" for module in (
                "__init__", "catalog", "materials", "models", "production",
                "profitability", "scenarios", "serialization", "units",
            )),
        ])


def test_extracted_handler(tmp_path):
    package = build_package(tmp_path / "lambda.zip")
    extracted = tmp_path / "task"
    with ZipFile(package) as archive:
        archive.extractall(extracted)

    # -I -S excluyen el proyecto, PYTHONPATH y site-packages. Solo se añade la extracción.
    code = """
import json, sys
sys.path.insert(0, sys.argv[1])
from backend.lambda_function import lambda_handler

def invoke(method, path, form):
    event = {
        "version": "2.0", "rawPath": path,
        "requestContext": {"http": {"method": method, "path": path}},
        "headers": {"content-type": "application/json"},
        "body": json.dumps(form), "isBase64Encoded": False,
    }
    response = lambda_handler(event, None)
    assert response["statusCode"] == 200, response
    return json.loads(response["body"])

assert invoke("GET", "/api/health", None) == {"status": "ok"}
print(json.dumps([invoke("POST", "/api/simular", form) for form in json.load(sys.stdin)]))
"""
    forms = [
        {"supplier": "A", "discount": 10},
        {"supplier": "A", "priceMode": "commercial", "commercial": 200},
        {"supplier": "B", "priceMode": "commercial", "commercial": 200},
    ]
    run = subprocess.run(
        [sys.executable, "-I", "-S", "-B", "-c", code, str(extracted)],
        cwd=tmp_path, input=json.dumps(forms), text=True, capture_output=True, timeout=30,
    )
    assert run.returncode == 0, run.stderr
    results = json.loads(run.stdout)
    assert results == [evaluate(form) for form in forms]
    data = results[0]["data"]
    original = data["original"]
    order = original["comparison"]["orders"][0]
    assert (order["total"], order["consumed"], order["inventory_value"]) == (
        "600.00", "400.00", "200.00",
    )
    production = original["production"]
    assert (production["variable_per_piece"], production["full_cost_per_piece"]) == (
        "150.00", "160.00",
    )
    monthly = original["monthly"]
    assert (monthly["suggested_price"], monthly["profit"], monthly["break_even_units"]) == (
        "200.00", "800.00", 4,
    )
    assert data["scenario"]["monthly"]["profit"] == "400.00"
    assert [r["data"]["original"]["monthly"]["profit"] for r in results[1:]] == [
        "800.00", "738.77",
    ]
