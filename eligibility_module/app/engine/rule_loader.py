import json
from pathlib import Path
from typing import Any

DEFAULT_RULES_DIR = Path(__file__).resolve().parents[2] / "rules"


def load_reference_lists(rules_dir: Path = DEFAULT_RULES_DIR) -> dict[str, list[str]]:
    """Load shared reference lists (MP districts, crop lists, land keywords)."""
    ref_path = rules_dir / "reference_lists.json"
    if not ref_path.exists():
        return {}
    with ref_path.open("r", encoding="utf-8") as fh:
        data = json.load(fh)
    return {k: [str(item).lower() for item in v] for k, v in data.items()}


def load_scheme_rules(rules_dir: Path = DEFAULT_RULES_DIR) -> dict[str, dict[str, Any]]:
    """
    Load all scheme JSON files from rules_dir (skipping schema.json and reference_lists.json).
    Returns a dict keyed by scheme_id.
    """
    ignored = {"schema.json", "reference_lists.json"}
    schemes: dict[str, dict[str, Any]] = {}

    for path in sorted(rules_dir.glob("*.json")):
        if path.name in ignored:
            continue
        with path.open("r", encoding="utf-8") as fh:
            data = json.load(fh)
        scheme_id = data["scheme_id"]
        schemes[scheme_id] = data

    return schemes
