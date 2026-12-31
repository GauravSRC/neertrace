import json
from pathlib import Path
from neertrace.bench import encoded, git, plan
from neertrace.metrics import aggregate
from neertrace.domain import require

labels = json.loads(Path("data/benchmark/standard.json").read_bytes())
data = json.loads(Path("artifacts/browser-rows.json").read_bytes())
rows = data["rows"]
identities = {v["id"]: v["digest"] for v in labels if v["split"] == "test"}
require(
    len(rows) == len(identities) and {r["id"]: r["digest"] for r in rows} == identities
)
require(all(r["status"] == "ok" and r["engine"] == "browser" for r in rows))
metrics = aggregate(labels, rows)["metrics"]["browser"]
metrics["maxSampledMiB"] = None
print("Browser test split", metrics["exact"], metrics["n"])
Path("evidence/browser-standard.json").write_bytes(
    encoded(
        dict(
            rows=rows,
            metrics=metrics,
            version=data["version"],
            source=git("rev-parse", "HEAD"),
            plan=plan(labels),
        )
    )
    + b"\n"
)
