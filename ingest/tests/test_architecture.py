"""Imports must point inward: domain <- application <- infrastructure <- bootstrap/cli."""

import ast
from pathlib import Path

import pytest

PACKAGE = Path(__file__).resolve().parents[1] / "src" / "tracker"

# What each layer may not import (prefix match on module names).
FORBIDDEN = {
    "domain": ["tracker.application", "tracker.infrastructure", "tracker.bootstrap", "tracker.cli",
               "google", "googleapiclient", "psycopg"],
    "application": ["tracker.infrastructure", "tracker.bootstrap", "tracker.cli",
                    "google", "googleapiclient", "psycopg"],
    "infrastructure": ["tracker.bootstrap", "tracker.cli"],
}


def imports(path: Path) -> set[str]:
    found = set()
    for node in ast.walk(ast.parse(path.read_text(encoding="utf-8"))):
        if isinstance(node, ast.Import):
            found |= {alias.name for alias in node.names}
        elif isinstance(node, ast.ImportFrom) and node.module:
            found.add(node.module)
    return found


@pytest.mark.parametrize("layer", FORBIDDEN)
def test_layer_imports_point_inward(layer):
    bad = [
        f"{path.relative_to(PACKAGE)} imports {module}"
        for path in (PACKAGE / layer).rglob("*.py")
        for module in imports(path)
        if any(module == f or module.startswith(f + ".") for f in FORBIDDEN[layer])
    ]
    assert not bad, bad
