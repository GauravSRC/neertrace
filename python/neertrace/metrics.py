import random
from collections import Counter, defaultdict
from decimal import Decimal
from math import ceil

from .domain import basis, keys, result


def exact(v):
    q, *parts = result(v)
    return [q, *map(Decimal, parts)]


def percentile(seq, p):
    return sorted(seq)[max(0, ceil(len(seq) * p) - 1)] if seq else None


def score(labels, pred, method):
    counts = Counter()
    conf = defaultdict(Counter)
    cases = defaultdict(list)
    slices = {
        k: defaultdict(lambda: [0, 0]) for k in ["family", "mode", "language", "effect"]
    }
    failures = []
    times = []
    memory = []
    previous = {}
    fields = Counter()
    field_n = Counter()
    for row in labels:
        if row["split"] != "test":
            continue
        p = pred[row["id"]]
        counts["documents"] += 1
        if p["status"] != "ok":
            counts["failed"] += 1
        if p["status"] not in ("skipped", "failed"):
            times.append(
                max(
                    0,
                    round(
                        p["ms"]
                        - (
                            sum(a["ms"] for a in p["attempts"])
                            if method in ("rules", "one-pass")
                            else 0
                        )
                    ),
                )
            )
            memory.append(p["rss"])
        counts["ocrCalls"] += p["ocr"]
        counts["rereads"] += len(p["attempts"])
        v = p["values"].copy()
        if method == "abstain":
            v = {}
        if method == "naive":
            v = {"Analyte": "Nitrate", "Result": "0", "Unit": "mg/L"}
        if method == "one-pass":
            for a in p["attempts"]:
                v[a["key"]] = a["first"]
        if method == "rules":
            for k in p["uncertain"]:
                v.pop(k, None)
        if row["link"]:
            prior = previous[row["case"]]
            counts["pairs"] += 1
            counts["concernKept"] += bool(prior.get("Concern"))
            left = [prior.get(k) for k in keys[:4]]
            right = [v.get(k) for k in keys[:4]]
            from .domain import iso

            context = (
                all(left + right)
                and left[2] == right[2]
                and iso(left[3])
                and iso(right[3])
            )
            same = context and left == right
            later = context and left[3] < right[3]
            counts["wrongSame"] += bool(same)
            counts["positive"] += row["link"] == "followup_sample_for"
            counts["links"] += bool(later)
            counts["correctLinks"] += bool(
                later and row["link"] == "followup_sample_for"
            )
            counts["unresolvedLinks"] += not (later or same)
        previous[row["case"]] = v
        correct_context = True
        for k, g in zip(keys[:6], row["fields"]):
            fields[k] += v.get(k) == g
            field_n[k] += 1
            if k in keys[:4]:
                correct_context &= v.get(k) == g
        for j, (a, b, u) in enumerate(row["rows"]):
            suf = " " + str(j + 1) if j else ""
            name, r, unit = (v.get(k + suf, "") for k in keys[6:])
            if b is None or row["effect"] == "blur":
                counts["stress"] += 1
                counts["stressAssertions"] += bool(r)
                continue
            conf[result(b)[0]][result(r)[0] if "Result" + suf in v else "missing"] += 1
            if not b:
                counts["blanks"] += 1
                counts["falseFill"] += bool(r)
                continue
            counts["n"] += 1
            complete = (
                all(v.get(k) for k in keys[:4])
                and bool(name and r and unit)
                and result(r)[0] != "unknown"
            )
            ok = (
                correct_context
                and basis(name) == basis(a)
                and exact(r) == exact(b)
                and u == unit
            )
            for k, s in [
                ("Analyte", basis(name) == basis(a)),
                ("Result", exact(r) == exact(b)),
                ("Unit", u == unit),
            ]:
                fields[k] += s
                field_n[k] += 1
            counts["exact"] += ok
            counts["proposed"] += complete
            pos = p["positions"].get("Result" + suf)
            loc = bool(
                pos is not None
                and row["regions"][j][0] <= pos <= row["regions"][j][1]
                and r
            )
            counts["regions"] += loc
            counts["supported"] += loc and ok
            cases[row["case"]].append(int(ok))
            for k, sl in slices.items():
                pair = sl[str(row[k])]
                pair[0] += ok
                pair[1] += 1
            if not ok and len(failures) < 4:
                failures.append(
                    dict(
                        engine=method,
                        id=row["id"],
                        expected=b,
                        predicted=r if r != b else "context / unit mismatch",
                    )
                )
    rng = random.Random(41709)
    groups = list(cases.values())
    boot = []
    for _ in range(1000):
        sampled = rng.choices(groups, k=len(groups))
        boot.append(sum(map(sum, sampled)) / max(1, sum(map(len, sampled))))
    return {
        **{
            k: counts[k]
            for k in [
                "n",
                "exact",
                "proposed",
                "regions",
                "failed",
                "supported",
                "rereads",
            ]
        },
        **counts,
        **slices,
        "cases": len(cases),
        "perField": {k: [fields[k], n] for k, n in field_n.items()},
        "confusion": conf,
        "p50": percentile(times, 0.5),
        "p95": percentile(times, 0.95),
        "maxSampledMiB": max(memory, default=0),
        "interval": [round(percentile(boot, q), 4) for q in [0.025, 0.975]],
    }, failures


def aggregate(labels, rows):
    metrics = {}
    examples = []
    for engine in sorted(set(x["engine"] for x in rows)):
        byid = {x["id"]: x for x in rows if x["engine"] == engine}
        if not any(x["status"] == "ok" for x in byid.values()):
            continue
        for method in (
            ["one-pass", "rules", "reread", "abstain", "naive"]
            if engine == "rapid"
            else [engine]
        ):
            m, f = score(labels, byid, method)
            if method in ("naive", "abstain"):
                m.update(p50=None, p95=None, ocrCalls=0, regions=0, supported=0)
            if method in ("one-pass", "rules", "naive", "abstain"):
                m["rereads"] = 0
            metrics[method] = m
            if method not in ("abstain", "naive", "rules"):
                examples.extend(f[:2])
    return dict(metrics=metrics, examples=examples)
