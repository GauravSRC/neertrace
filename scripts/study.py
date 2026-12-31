"""Validate consented study data locally. Never promote automated data as human outcomes."""

import csv, json, sys
from pathlib import Path
from uuid import UUID
from pydantic import BaseModel, ConfigDict, Field
from typing import Literal


class Session(BaseModel):
    model_config = ConfigDict(extra="forbid")
    id: UUID
    condition: Literal["manual", "assisted"]
    task: Literal["a", "b"]
    activeMs: int = Field(gt=0)
    startupMs: int = Field(ge=0)
    interruptions: int = Field(ge=0)
    corrections: int = Field(ge=0, le=9)
    correct: bool


p = Path(sys.argv[1])
with p.open(encoding="utf-8-sig") as h:
    rows = [
        Session.model_validate(v)
        for v in (csv.DictReader(h) if p.suffix == ".csv" else json.load(h))
    ]
assert rows
for u in {r.id for r in rows}:
    pair = [r for r in rows if r.id == u]
    if (
        len(pair) != 2
        or len({r.condition for r in pair}) != 2
        or len({r.task for r in pair}) != 2
    ):
        raise ValueError("Unmatched participant")
print(
    "Validated paired sessions",
    len(rows) // 2,
    "Confirm consent and recruitment independently.",
)
