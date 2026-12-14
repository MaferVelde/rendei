"""Construye el ZIP de Lambda con fuentes y datos de ejecución exclusivamente."""

from io import BytesIO
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo


ROOT = Path(__file__).resolve().parents[1]
OUTPUT = ROOT / "build" / "rendei-lambda.zip"
FILES = (
    "backend/lambda_function.py",
    "backend/rendei/__init__.py",
    "backend/rendei/catalog.py",
    "backend/rendei/materials.py",
    "backend/rendei/models.py",
    "backend/rendei/production.py",
    "backend/rendei/profitability.py",
    "backend/rendei/references.py",
    "backend/rendei/scenarios.py",
    "backend/rendei/serialization.py",
    "backend/rendei/units.py",
    "frontend/adapter.py",
    "data/catalog_v1.json",
    "data/examples/cheesecake_brownie.json",
    "data/templates_v1.json",
)


PROJECT_FILES = (
    "backend/projects_lambda.py", "backend/projects.py", "backend/dynamo.py",
    *(name for name in FILES if name != "backend/lambda_function.py"),
)
PROJECT_OUTPUT = ROOT / "build" / "rendei-lambda-projects.zip"
AI_FILES = (
    *PROJECT_FILES, "backend/ai_lambda.py", "backend/ai_usage.py", "backend/assistants.py",
    "backend/bedrock.py", "data/price_references_v1.json",
)
AI_OUTPUT = ROOT / "build" / "rendei-lambda-ai-v4.zip"


def build_package(output: Path = OUTPUT, *, files=FILES) -> Path:
    buffer = BytesIO()
    with ZipFile(buffer, "w") as archive:
        for name in files:
            # Fijar fecha, permisos Unix y saltos de línea incluso en Windows.
            entry = ZipInfo(name, date_time=(1980, 1, 1, 0, 0, 0))
            entry.create_system = 3
            entry.external_attr = 0o100644 << 16
            content = (ROOT / name).read_text(encoding="utf-8")
            archive.writestr(entry, content, compress_type=ZIP_DEFLATED, compresslevel=9)
    output.parent.mkdir(parents=True, exist_ok=True)
    output.write_bytes(buffer.getvalue())
    return output


if __name__ == "__main__":
    import argparse
    parser = argparse.ArgumentParser()
    targets = parser.add_mutually_exclusive_group()
    targets.add_argument("--projects", action="store_true")
    targets.add_argument("--ai", action="store_true")
    args = parser.parse_args()
    output, files = (PROJECT_OUTPUT, PROJECT_FILES) if args.projects else (OUTPUT, FILES)
    if args.ai:
        output, files = AI_OUTPUT, AI_FILES
    package = build_package(output, files=files)
    print(f"{package.relative_to(ROOT)} ({len(files)} archivos, {package.stat().st_size} bytes)")
