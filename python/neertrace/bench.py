import importlib.metadata as md
import json
import platform
import subprocess
import sys
import time
import zipfile
from collections import Counter
from pathlib import Path

import psutil

from .domain import now, sha, values
from .extract import extract, lock, y
from .generate import CFG, ROOT, cohort
from .metrics import aggregate


def encoded(obj):
    return json.dumps(
        obj, sort_keys=True, ensure_ascii=True, allow_nan=False, separators=(",", ":")
    ).encode()


def git(*cmd):
    return subprocess.check_output(["git", *cmd]).decode().strip()


def fingerprint():
    return {
        n: sha(
            Path(n).read_bytes().replace(b"\r\n", b"\n")
            if not n.endswith(".png")
            else Path(n).read_bytes()
        )
        for n in git(
            "ls-files",
            "packages",
            "apps/web/src",
            "python/neertrace",
            "data/labels",
            "configs",
            "package-lock.json",
            "requirements.txt",
            "ocr.txt",
            "scripts/assets.mjs",
            "scripts/sw.js",
        ).splitlines()
        if not n.endswith((".css", ".svg", "finalize.py", "panels.tsx"))
    }


def plan(labels):
    return sha(encoded([{k: v for k, v in x.items() if k != "digest"} for x in labels]))


def predict(raw, engine, adapter):
    t = time.monotonic()
    attempts = []
    d, _ = extract(
        raw,
        ocr=engine != "native",
        attempts=attempts if engine == "rapid" else None,
        adapter=adapter,
    )
    pos = {
        f.key: round(sum(map(y, ts)) / len(ts), 5)
        for f in d.fields
        if (ts := [t for t in d.pages[f.page].tokens if t.id in f.refs])
    }
    return dict(
        status="ok" if d.status == "ok" or engine == "native" else "failed",
        values=values(d),
        uncertain=[f.key for f in d.fields if f.status == "unresolved"],
        positions=pos,
        attempts=attempts,
        ocr=sum(p.method in ["rapidocr", "adapter"] for p in d.pages),
        ms=round(1000 * (time.monotonic() - t)),
        rss=round(psutil.Process().memory_info().rss / 1048576),
    )


def worker(conn, engine):
    adapter = None
    try:
        if engine in ("vlm", "gemini"):
            from .optional import challenger

            adapter = challenger(engine)
        conn.send(adapter.info if adapter else {})
        while True:
            raw = conn.recv()
            if raw is None:
                break
            try:
                conn.send(predict(raw, engine, adapter))
            except Exception as exc:
                conn.send({"error": type(exc).__name__})
    except Exception as exc:
        conn.send({"error": type(exc).__name__})


def empty(status):
    return dict(
        status=status,
        values={},
        uncertain=[],
        positions={},
        attempts=[],
        ocr=0,
        ms=0,
        rss=0,
    )


def bundle(out, header, rows, labels):
    header.update(
        finished=now(),
        counts=dict(Counter(p["status"] for p in rows)),
        expected=len(rows),
    )
    header["complete"] = not any(
        p["status"] != "ok" for p in rows if p["engine"] == "rapid"
    )
    data = {
        "manifest.json": header,
        "predictions.json": rows,
        "metrics.json": aggregate(labels, rows),
    }
    files = {k: encoded(v) for k, v in data.items()}
    files["checksums.json"] = encoded({k: sha(v) for k, v in files.items()})
    with zipfile.ZipFile(out, "w", compression=zipfile.ZIP_DEFLATED) as z:
        for name, raw in files.items():
            z.writestr(name, raw)
    print(
        out,
        header["counts"],
        [(k, v["exact"], v["n"]) for k, v in data["metrics.json"]["metrics"].items()],
        flush=True,
    )


def run(
    profile="standard",
    budget=7200,
    engines=("rapid",),
    resume="",
    output="artifacts/neertrace_artifacts.zip",
):
    import multiprocessing as mp

    deadline = time.monotonic() + budget - 25
    source = git("rev-parse", "HEAD")
    start = now()
    print("Generating", profile, flush=True)
    labels = cohort(profile)
    assert len(set(x["digest"] for x in labels)) == len(labels)
    assert not any(
        len(set(r["split"] for r in labels if r["case"] == x["case"])) > 1
        for x in labels
    )
    spec = dict(
        schema=1,
        source=source,
        profile=profile,
        fingerprint=fingerprint(),
        seed=CFG["seed"],
        plan=plan(labels),
        sources={x["id"]: x["digest"] for x in labels},
        models=lock(),
        engines=list(engines),
    )
    identity = sha(encoded(spec))
    job = Path("artifacts/jobs") / identity
    job.mkdir(parents=True, exist_ok=True)
    Path("artifacts/labels.json").write_bytes(encoded(labels))
    header = dict(
        **spec,
        started=start,
        run=identity[:12] + "-" + sha(start.encode())[:8],
        python=platform.python_version(),
        system=platform.system(),
        cpu=platform.processor()[:80],
        packages={
            n: md.version(n)
            for n in [
                "rapidocr-onnxruntime",
                "pypdfium2",
                "pillow",
                "reportlab",
                "onnxruntime",
            ]
        },
        stages={},
        risk="uncalibrated",
        policy="Always verify. Reread is a paired ablation only.",
    )
    saved = {}
    if resume:
        from .finalize import unpack

        meta, prior, _ = unpack(Path(resume))
        if any(meta[k] != v for k, v in spec.items()):
            raise ValueError("Incompatible resume")
        saved = {(p["engine"], p["id"]): p for p in prior if p["status"] == "ok"}
    rows = []
    for engine in engines:
        parent, child = mp.get_context("spawn").Pipe()
        proc = mp.get_context("spawn").Process(
            target=worker, args=(child, engine), daemon=True
        )
        proc.start()

        def receive(limit):
            try:
                return (
                    parent.recv()
                    if parent.poll(max(0, min(limit, deadline - time.monotonic())))
                    else {"error": "timeout"}
                )
            except (EOFError, OSError):
                return {"error": "terminated"}

        details = receive(480)
        header["stages"][engine] = details
        available = "error" not in details
        if engine in ("vlm", "gemini") and available:
            parent.send((ROOT / labels[0]["file"]).read_bytes())
            smoke = receive(150)
            if smoke.get("status") != "ok":
                details["error"] = smoke.get("error", "smoke_failed")
                available = False
        for i, row in enumerate(labels):
            ident = row["id"]
            if not i % 10:
                print(engine, i, "/", len(labels), flush=True)
            path = job / (engine + "-" + ident + ".json")
            if (engine, ident) in saved:
                p = saved[engine, ident]
            elif not available or time.monotonic() >= deadline:
                p = empty("skipped")
            else:
                parent.send((ROOT / row["file"]).read_bytes())
                p = receive(120)
                if "error" in p:
                    error = p["error"]
                    p = dict(**empty("failed"), error=error)
                    if error in ("timeout", "terminated"):
                        available = False
            p.update(id=ident, engine=engine)
            path.with_suffix(".tmp").write_bytes(encoded(p))
            path.with_suffix(".tmp").replace(path)
            rows.append(p)
        proc.terminate()
        proc.join(5)
    bundle(output, header, rows, labels)


if __name__ == "__main__":
    run(sys.argv[1] if len(sys.argv) > 1 else "standard")
