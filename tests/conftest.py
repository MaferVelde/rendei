import pytest

from backend.rendei import load_project
from backend.rendei.models import Project


@pytest.fixture
def project() -> Project:
    return load_project()
