"""Genera entradas Converse sintéticas o valida la salida localmente, sin API ni SDK."""
import argparse
import json
import os
from pathlib import Path

from backend import assistants, bedrock
from backend.rendei.references import load_reference


def example(operation):
    if operation == "precios":
        return {"category": "corte_y_confeccion", "items": [
            dict(name="Tela", quantity="1", unit="m", confirmed=False),
            dict(name="Cremallera", quantity="1", unit="pieza", confirmed=False),
            dict(name="Hilo de coser", quantity="200", unit="m", confirmed=False),
        ]}
    form = dict(category="reposteria", product="Cheesecake", supplier="A",
                price_A_base="240", discount="10")
    for row in load_reference("catalog")["materials"]:
        form["name_" + row["id"]] = row["name"]
    return {"formData": form, "costVariationPct": 10}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("operation", choices=("precios", "consejo"))
    parser.add_argument("--response", type=Path, help="Archivo JSON completo de salida de Converse")
    args = parser.parse_args()
    os.environ["RENDEI_CATALOG_SOURCE"] = "local"
    task = assistants.prepare(args.operation, example(args.operation))
    if args.response is None:
        params = bedrock.converse_params(task)
        if not task.context or params is None:
            parser.error("Verifica la configuración del modelo y los datos del ejemplo.")
        path = Path("build") / f"ai-v4-{args.operation}-request.json"
        path.parent.mkdir(exist_ok=True)
        path.write_text(json.dumps(params, indent=2), encoding="utf-8")
        print(path)
        return 0

    try:
        response = json.loads(args.response.read_bytes())
    except (OSError, ValueError):
        parser.error("No se pudo leer el archivo JSON de Converse.")
    log = {}
    try:
        bedrock.validate_response(task, args.operation, response, log)
    except bedrock.InvalidOutput as exc:
        log.update(validation="rejected", error=exc.code)
    print(json.dumps(log))
    return int(log["validation"] == "rejected")


if __name__ == "__main__":
    raise SystemExit(main())
