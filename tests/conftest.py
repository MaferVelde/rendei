import os

import pytest

from backend.rendei import load_project
from backend.rendei.models import Project

# El adaptador construye BASE durante la colección. Aislar incluso un entorno
# de desarrollo que ya tenga configurado S3.
os.environ["RENDEI_CATALOG_SOURCE"] = "local"


@pytest.fixture
def project() -> Project:
    return load_project()
