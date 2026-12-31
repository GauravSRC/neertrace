"""Treat bundles as data. Never unpack paths or render submitted prose."""

import argparse, json, re, stat, subprocess, zipfile, os, shutil
from pathlib import Path
from urllib.parse import urlsplit
from collections import Counter
from .bench import encoded, fingerprint, git, plan
from .domain import sha, require
from .extract import lock
from .generate import cohort, CFG
from .metrics import aggregate

NAMES = {"manifest.json", "predictions.json", "metrics.json", "checksums.json"}
OUT = Path("evidence")


def unique(pairs):
    require(len(dict(pairs)) == len(pairs), "duplicate JSON key")
    return dict(pairs)


def unpack(path):
    require(path.stat().st_size < 8000000, "oversize archive")
    with zipfile.ZipFile(path) as z:
        require(
            len(z.infolist()) == 4 and set(z.namelist()) == NAMES,
            "unexpected ZIP members",
        )
        for f in z.infolist():
            require(
                f.orig_filename == f.filename
                and not stat.S_ISLNK(f.external_attr >> 16)
                and not f.flag_bits & 1
                and f.file_size <= 5000000
                and f.file_size < max(1, f.compress_size) * 150
                and f.compress_type in (0, 8),
                "unsafe archive",
            )
        data = {n: z.read(n) for n in NAMES}
    checks = json.loads(data.pop("checksums.json"), object_pairs_hook=unique)
    require(checks == {k: sha(v) for k, v in data.items()}, "checksum mismatch")
    return [
        json.loads(
            data[n],
            object_pairs_hook=unique,
            parse_constant=lambda n: (_ for _ in ()).throw(ValueError(n)),
        )
        for n in ["manifest.json", "predictions.json", "metrics.json"]
    ]


def verify(path):
    meta, rows, original = unpack(path)
    require(
        meta["schema"] == 1
        and meta["profile"] in ("standard", "extended")
        and meta["seed"] == CFG["seed"],
        "schema, profile or seed",
    )
    source = meta["source"]
    require(
        re.fullmatch("[0-9a-f]{40}", source)
        and re.fullmatch("[0-9a-f]{12}-[0-9a-f]{8}", meta["run"]),
        "invalid run",
    )
    git("merge-base", "--is-ancestor", source, "HEAD")
    critical = fingerprint()
    changed = [
        n
        for n in set(critical) | set(meta["fingerprint"])
        if critical.get(n) != meta["fingerprint"].get(n)
    ]
    require(not changed, "rerun needed for " + str(changed))
    paths = git("diff", "--name-only", source, "HEAD").splitlines()
    require(not any(n in critical for n in paths), "critical source changed since run")
    spec = {
        k: meta[k]
        for k in [
            "schema",
            "source",
            "profile",
            "fingerprint",
            "seed",
            "plan",
            "sources",
            "models",
            "engines",
        ]
    }
    require(
        meta["run"]
        == sha(encoded(spec))[:12] + "-" + sha(meta["started"].encode())[:8],
        "run identity",
    )
    require(meta["models"] == lock(), "different ONNX weights")
    for n, v in meta["packages"].items():
        require(
            n
            in (
                "rapidocr-onnxruntime",
                "onnxruntime",
                "pillow",
                "reportlab",
                "pypdfium2",
            )
            and n + "==" + v
            in (
                Path("requirements.txt").read_text() + Path("ocr.txt").read_text()
            ).splitlines(),
            "package lock",
        )
    require(len(meta["packages"]) == 5, "missing dependencies")
    engines = meta["engines"]
    require(
        len(set(engines)) == len(engines)
        and "rapid" in engines
        and set(engines) == set(meta["stages"])
        and set(engines) <= {"rapid", "vlm", "gemini"},
        "engine mismatch",
    )
    for e, info in meta["stages"].items():
        if e == "vlm" and not info.get("error"):
            require(
                info["revision"] == "5c755096c2bda47ca448794fb842f758dd959a58"
                and any(k.endswith(".safetensors") for k in info["weights"])
                and all(
                    re.fullmatch("[a-f0-9]{64}", v) for v in info["weights"].values()
                ),
                "invalid VLM lock",
            )
        if e == "gemini" and not info.get("error"):
            require(info["model"] == CFG["models"][e], "provider mismatch")
    frozen = Path("data/benchmark") / (meta["profile"] + ".json")
    labels = (
        json.loads(frozen.read_bytes()) if frozen.exists() else cohort(meta["profile"])
    )
    require(plan(labels) == meta["plan"], "truth or split mismatch")
    ids = {x["id"] for x in labels}
    require(
        set(meta["sources"]) == ids
        and all(re.fullmatch("[a-f0-9]{64}", h) for h in meta["sources"].values()),
        "unknown source",
    )
    require(len(set(meta["sources"].values())) == len(ids), "duplicate sources")
    if meta["system"] == __import__("platform").system():
        require(
            meta["sources"] == {x["id"]: x["digest"] for x in labels}, "source mismatch"
        )
    require(
        {(p["engine"], p["id"]) for p in rows} == {(e, i) for e in engines for i in ids}
        and len(rows) == meta["expected"] == len(ids) * len(engines),
        "missing/duplicate predictions",
    )
    counts = Counter(p["status"] for p in rows)
    require(
        counts == meta["counts"] and set(counts) <= {"ok", "skipped", "failed"},
        "status mismatch",
    )
    require(
        meta["complete"]
        == all(p["status"] == "ok" for p in rows if p["engine"] == "rapid"),
        "baseline status",
    )
    require(meta["complete"], "incomplete primary cohort, resume first")
    for p in rows:
        require(
            set(p)
            <= {
                "status",
                "id",
                "engine",
                "ms",
                "rss",
                "values",
                "positions",
                "attempts",
                "uncertain",
                "ocr",
                "error",
            },
            "unexpected payload",
        )
        require(
            all(
                type(p[k]) is int and 0 <= p[k] <= 1000000 for k in ["ms", "rss", "ocr"]
            ),
            "resource bounds",
        )
        require(
            len(p["attempts"]) <= 2
            and all(
                type(v) in (float, int) and -1 < v < 2 for v in p["positions"].values()
            ),
            "invalid geometry",
        )
        require(
            len(p["values"]) < 100
            and all(isinstance(v, str) and len(v) < 500 for v in p["values"].values()),
            "oversize prediction",
        )
        for a in p["attempts"]:
            require(
                type(a["ms"]) in (float, int)
                and 0 <= a["ms"] <= p["ms"] + 2
                and len(a["first"]) < 500,
                "invalid attempt",
            )
        if p["status"] != "ok":
            require(not p["values"], "failed prediction has values")
    computed = aggregate(labels, rows)
    require(encoded(computed) == encoded(original), "metric recomputation failed")
    # Never promote free-form OCR, log messages, model-supplied content or source files.
    current = {
        k: meta[k]
        for k in [
            "run",
            "source",
            "profile",
            "plan",
            "packages",
            "models",
            "counts",
            "fingerprint",
        ]
    }
    current["artifact"] = sha(path.read_bytes())
    current["sourceSet"] = sha(encoded(meta["sources"]))
    current["runStarted"] = (
        meta["started"]
        if re.fullmatch(r"[0-9T:+.Z-]{19,40}", meta["started"])
        else None
    )
    current["hardware"] = (
        "Windows CPU" if meta["system"] == "Windows" else "Linux runtime"
    )
    current["firstOCRms"] = next(
        (p["ms"] for p in rows if p["engine"] == "rapid" and p["ocr"]), None
    )
    current["stages"] = {
        e: dict(Counter(p["status"] for p in rows if p["engine"] == e)) for e in engines
    }
    current["metrics"] = {
        k: v
        for k, v in computed["metrics"].items()
        if k not in engines or current["stages"][k].get("ok") == len(ids)
    }
    # The separately timed, text-only control is valid only on exactly the same source bytes.
    reference = OUT / "native.json"
    if (
        reference.exists()
        and meta["profile"] == "standard"
        and meta["sources"] == {x["id"]: x["digest"] for x in labels}
    ):
        ref = json.loads(reference.read_bytes())
        if ref["plan"] == meta["plan"] and ref["fingerprint"] == critical:
            require(
                len(ref["rows"]) == len(ids) and {r["id"] for r in ref["rows"]} == ids,
                "text-only denominator",
            )
            native = aggregate(labels, ref["rows"])
            require(native == ref["summary"], "invalid native control")
            current["metrics"]["native"] = native["metrics"]["native"]
            current["nativeSource"] = ref["source"]
            browser_file = OUT / "browser-standard.json"
            if browser_file.exists():
                browser = json.loads(browser_file.read_bytes())
                test_ids = {
                    x["id"]: x["digest"] for x in labels if x["split"] == "test"
                }
                require(
                    len(browser["rows"]) == len(test_ids)
                    and {r["id"]: r["digest"] for r in browser["rows"]} == test_ids
                    and browser["plan"] == meta["plan"],
                    "unmatched browser data",
                )
                require(
                    browser["source"] == ref["source"],
                    "browser and native versions differ",
                )
                bm = aggregate(labels, browser["rows"])["metrics"]["browser"]
                bm["maxSampledMiB"] = None
                require(bm == browser["metrics"], "invalid browser result")
                current["metrics"]["browser"] = bm
                current["chromium"] = browser["version"]
    current["examples"] = [
        dict(
            engine=x["engine"],
            id=x["id"],
            expected=x["expected"],
            predicted="mismatch" if x["predicted"] else "unresolved",
        )
        for x in computed["examples"]
        if x["engine"] in current["metrics"]
    ]
    current["scope"] = (
        f"{len(set(x['case'] for x in labels))} synthetic cases · {len(labels)} single-page documents · {sum(x['split'] == 'test' for x in labels)} held-out documents · 3 held-out layouts"
    )
    current["status"] = {
        "benchmark": "measured_synthetic",
        "partner": "planned",
        "human": "not_run",
        "authority": "not_run",
        "calibration": "not_run",
    }
    return current


def link(s):
    u = urlsplit(s)
    require(
        u.scheme == "https"
        and u.hostname
        and not u.username
        and not u.password
        and not u.query
        and not u.fragment
        and re.fullmatch(r"https://[A-Za-z0-9./_~-]+", s)
        and "example." not in s,
        "Use a public HTTPS URL without credentials",
    )
    return s


def save(path, obj):
    path.parent.mkdir(exist_ok=True, parents=True)
    path.write_bytes(
        json.dumps(obj, indent=2, sort_keys=True, ensure_ascii=False).encode() + b"\n"
    )


def main():
    p = argparse.ArgumentParser()
    p.add_argument("--bundle", required=True, type=Path)
    for k in ["demo-url", "video-url"]:
        p.add_argument("--" + k)
    for k in ["commit", "push", "dry-run", "local"]:
        p.add_argument("--" + k, action="store_true")
    args = p.parse_args()
    if args.push:
        require(
            args.commit
            and git("remote", "get-url", "origin")
            == "https://github.com/GauravSRC/neertrace.git"
            and git("branch", "--show-current") == "main",
            "confirm main and origin",
        )
    if args.commit:
        require(not git("status", "--porcelain"), "commit requires a clean tree")
    data = verify(args.bundle)
    if args.dry_run:
        print("Verified only", data["run"])
        return
    base = OUT / "runs" / data["run"] / "public.json"
    if base.exists():
        require(json.loads(base.read_bytes()) == data, "run ID collision")
    else:
        save(base, data)
    claims = OUT / "claims.json"
    prev = json.loads(claims.read_bytes()) if claims.exists() else {}
    for k, v in [("demo", args.demo_url), ("video", args.video_url)]:
        data[k] = link(v) if v else prev.get(k, "")
    if args.demo_url and data["demo"] != prev.get("demo"):
        require(
            urlsplit(data["demo"]).hostname.endswith(".vercel.app"),
            "verify the Vercel app",
        )
        subprocess.run(["node", "scripts/journey.mjs", data["demo"]], check=True)
    data["origin"] = (
        "local CPU"
        if args.local
        or prev.get("run") == data["run"]
        and prev.get("origin") == "local CPU"
        else "imported run"
    )
    if data == prev and Path("submission/manifest.json").exists():
        subprocess.run(["node", "scripts/report.mjs", "--verify"], check=True)
        print("Already current", git("rev-parse", "HEAD"))
        return
    save(claims, data)
    npm = shutil.which("npm.cmd" if os.name == "nt" else "npm")
    subprocess.run([npm, "run", "check"], check=True)
    subprocess.run(["node", "scripts/report.mjs"], check=True)
    if args.commit:
        subprocess.run(["node", "scripts/budget.mjs", "--release"], check=True)
        git(
            "add",
            "--",
            str(base),
            str(claims),
            "README.md",
            "submission/manifest.json",
            "submission/final_summary.txt",
            "submission/upload/NeerTrace_Final_Report.pdf",
            "submission/upload/NeerTrace_Final_Deck.pdf",
            "submission/upload/NeerTrace_Evidence_Appendix.pdf",
        )
        diff = git("diff", "--cached", "--stat")
        print(diff)
        if diff:
            git("commit", "-m", "Publish verified synthetic run " + data["run"])
        if args.push:
            git("push", "origin", "main")
    print(
        "Source",
        data["source"],
        "Publication base / HEAD",
        git("rev-parse", "HEAD"),
        "demo",
        data["demo"],
        "video",
        data["video"] or "pending",
        "See docs/MANUAL_STEPS.md",
    )


if __name__ == "__main__":
    main()
