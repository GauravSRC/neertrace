"""Run locally after a benchmark. No fixture is promoted."""

import sys, zipfile
from pathlib import Path
from tempfile import TemporaryDirectory
from neertrace.bench import encoded
from neertrace.domain import sha
from neertrace.finalize import verify, unpack

path = Path(sys.argv[1])
assert verify(path)["run"] == verify(path)["run"]
for bad in ["duplicate", "foreign", "critical", "metric", "model", "split", "status"]:
    meta, rows, metrics = unpack(path)
    if bad == "duplicate":
        rows[-1] = rows[0]
    if bad == "foreign":
        rows[0]["id"] = "unclassified"
    if bad == "critical":
        meta["fingerprint"]["python/neertrace/domain.py"] = "f" * 64
    if bad == "metric":
        metrics["metrics"]["one-pass"]["n"] += 1
    if bad == "model":
        meta["models"] = {}
    if bad == "split":
        meta["plan"] = "d" * 64
    if bad == "status":
        meta["counts"] = {}
    with TemporaryDirectory() as tmp:
        zname = Path(tmp) / "invalid.zip"
        payload = {
            name + ".json": encoded(v)
            for name, v in [
                ("manifest", meta),
                ("predictions", rows),
                ("metrics", metrics),
            ]
        }
        with zipfile.ZipFile(zname, "w") as z:
            for key, raw in payload.items():
                z.writestr(key, raw)
            z.writestr(
                "checksums.json", encoded({k: sha(v) for k, v in payload.items()})
            )
        try:
            verify(zname)
        except ValueError:
            print("rejected", bad)
        else:
            raise AssertionError(bad)
