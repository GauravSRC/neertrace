"""Matched text-only ablation. Does native PDF text alone cover this cohort?"""

from pathlib import Path
import json
from neertrace.bench import predict, plan, encoded, fingerprint, git
from neertrace.generate import ROOT
from neertrace.domain import sha
from neertrace.metrics import aggregate

labels = json.loads(Path("data/benchmark/standard.json").read_bytes())
rows = []
for l in labels:
    raw = (ROOT / l["file"]).read_bytes()
    if sha(raw) != l["digest"]:
        raise ValueError("Source mismatch")
    result = predict(raw, "native", None)
    rows.append(dict(**result, id=l["id"], engine="native"))
out = dict(
    source=git("rev-parse", "HEAD"),
    fingerprint=fingerprint(),
    plan=plan(labels),
    rows=rows,
    summary=aggregate(labels, rows),
)
Path("evidence/native.json").write_bytes(encoded(out) + b"\n")
m = out["summary"]["metrics"]["native"]
print("Native only", m["exact"], m["n"])
