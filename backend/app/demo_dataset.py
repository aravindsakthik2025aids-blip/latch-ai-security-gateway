"""Central Static Synthetic Demo Dataset Loader (`backend/data/latch_demo/`).

Reads the 19 JSON files under `backend/data/latch_demo/` as the clean initial demo dataset.
Original JSON files are never mutated at runtime; runtime state lives in SQLite and is
restored cleanly on demo reset.
"""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

DEMO_DATA_DIR = Path(__file__).resolve().parents[1] / "data" / "latch_demo"

EXPECTED_DATASET_FILES: tuple[str, ...] = (
    "organization.json",
    "demo_user.json",
    "agents.json",
    "roles_permissions.json",
    "policies.json",
    "employees.json",
    "customers.json",
    "vendors.json",
    "emails.json",
    "documents.json",
    "purchase_orders.json",
    "invoices.json",
    "payments.json",
    "company_records.json",
    "canary_secrets.json",
    "trust_baselines.json",
    "behavior_baselines.json",
    "attack_scenarios.json",
    "demo_workflows.json",
)


def load_demo_file(filename: str) -> Any:
    path = DEMO_DATA_DIR / filename
    if not path.is_file():
        return None
    return json.loads(path.read_text(encoding="utf-8"))


def load_demo_dataset_summary() -> dict[str, Any]:
    counts: dict[str, int] = {}
    missing: list[str] = []
    for fname in EXPECTED_DATASET_FILES:
        data = load_demo_file(fname)
        if data is None:
            missing.append(fname)
            counts[fname] = 0
        elif isinstance(data, list):
            counts[fname] = len(data)
        elif isinstance(data, dict):
            counts[fname] = 1
        else:
            counts[fname] = 0

    return {
        "data_classification": "DEMO_DATA",
        "dataset_dir": "backend/data/latch_demo",
        "total_files": len(EXPECTED_DATASET_FILES) - len(missing),
        "missing_files": missing,
        "record_counts": counts,
        "organization": load_demo_file("organization.json"),
        "demo_user": load_demo_file("demo_user.json"),
        "demo_workflows": load_demo_file("demo_workflows.json") or [],
    }
