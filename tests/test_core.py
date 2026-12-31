from pathlib import Path
from decimal import Decimal
import json
from fastapi.testclient import TestClient
import pytest
from neertrace import server
from neertrace.domain import (
    act,
    approved,
    ready,
    basis,
    convert,
    result,
    iso,
    relation,
    Record,
)
from neertrace.extract import extract
from neertrace.metrics import aggregate
from neertrace.bench import empty


def demo(name):
    return extract(Path("data/demo/" + name + ".pdf").read_bytes(), ocr=False)[0]


def test_contract():
    assert Record.model_json_schema() == json.loads(
        Path("packages/contracts/record.json").read_text()
    )
    v = json.loads(Path("packages/contracts/vectors.json").read_text())
    for key, fn in [("results", result), ("dates", iso), ("basis", basis)]:
        for s, a in v[key]:
            assert fn(s) == a
    assert convert("1.00001", "µg/L", "Nitrate") == Decimal("0.00100001")
    assert convert("5", "CFU", "E. coli") is None
    a = demo("study-a")
    a.fields[1].value = "W-017"
    a.fields[3].value = "2026-02-01"
    for sample, date, r in v["links"]:
        b = a.model_copy(deep=True)
        b.fields[1].value = sample
        b.fields[3].value = date
        assert relation(a, b) == r


def test_concern():
    a = demo("screen")
    b = demo("other")
    c = demo("later")
    docs = {d.id: d for d in (a, b, c)}

    def apply(d, op, role="approver", **args):
        return act(d, op, "inspected", "Alice", role, docs, **args)

    assert a.fields[10].raw == "<0.05"
    assert a.pages[0].tokens[int(a.fields[10].refs[0])].polygon[0][0] > 0.45
    with pytest.raises(ValueError):
        apply(a, "approve")
    a = apply(a, "edit", key="Collected", value="2026-04-03")
    a = apply(a, "approve")
    docs[b.id] = apply(b, "approve")
    docs[c.id] = apply(c, "approve")
    with pytest.raises(ValueError):
        apply(a, "link", kind="same_sample_record", target=b.id)
    a = apply(a, "link", kind="followup_sample_for", target=c.id)
    assert ready(a, docs) and a.concern and not a.disposition
    with pytest.raises(ValueError):
        apply(a, "dispose", "reviewer", target=c.id)
    assert apply(a, "dispose", target=c.id).disposition
    docs[c.id] = apply(docs[c.id], "retake", key="Unit")
    assert not ready(a, docs) and not approved(docs[c.id]) and a.concern


def test_private(tmp_path, monkeypatch):
    monkeypatch.setattr(server, "ROOT", tmp_path)
    clients = []
    for name, role in [("a", "approver"), ("b", "reviewer")]:
        server.bootstrap(name, "test-fixture-only", role)
        client = TestClient(server.app, base_url=server.ORIGIN)
        assert client.post("/api/list", json={}).status_code == 403
        client.headers.update({"origin": server.ORIGIN})
        assert client.post("/api/list", json={}).status_code == 401
        r = client.post(
            "/api/login", json={"name": name, "password": "test-fixture-only"}
        )
        assert "httponly" in r.headers["set-cookie"].lower()
        assert client.post("/api/list", json={}).status_code == 403
        client.headers.update({"x-csrf": r.json()["csrf"], "idempotency-key": "one"})
        doc = client.post(
            "/api/upload", content=Path("data/demo/study-b.pdf").read_bytes()
        ).json()
        clients.append((client, doc["id"]))
    (a, i), (b, j) = clients
    assert b.post("/api/view", json={"id": i}).status_code == 404
    data = {"id": j, "rev": 1, "change": dict(op="approve", reason="read source")}
    assert b.post("/api/review", json=data).status_code == 422
    data["id"] = i
    assert a.post("/api/export", json=data).status_code == 403
    assert a.post("/api/review", json=data).json()["approved"] == 2
    assert a.post("/api/review", json=data).json()["rev"] == 2
    a.headers["idempotency-key"] = "two"
    assert a.post("/api/review", json=data).status_code == 409
    assert a.post("/api/export", json={"id": i, "rev": 2}).status_code == 200
    assert a.post("/api/purge", json={"id": i, "rev": 2}).status_code == 409
    a.headers["idempotency-key"] = "three"
    assert a.post("/api/purge", json={"id": i, "rev": 2}).status_code == 200
    assert a.post("/api/view", json={"id": i}).status_code == 404


def test_denominator():
    lab = dict(
        split="test",
        case="x",
        id="a",
        family=9,
        language="hi",
        mode="scan",
        effect="standard",
        fields=["V", "X", "P", "2026-01-02"],
        rows=[["Nitrate", "<0.05", "mg/L"]],
        link="",
        regions=[[0.1, 0.2]],
    )
    row = dict(**empty("ok"), id="a", engine="rapid")
    m = aggregate([lab], [row])["metrics"]["abstain"]
    assert m["n"] == 1 and not m["exact"] and not m["proposed"]
    row.update(
        values=dict(
            Issuer="V",
            Sample="X",
            Site="P",
            Collected="2026-01-02",
            Analyte="Nitrate",
            Result="0.05",
            Unit="mg/L",
        ),
        positions={"Result": 0.15},
    )
    m = aggregate([lab], [row])["metrics"]["one-pass"]
    assert m["regions"] == 1 and not m["exact"] and not m["supported"]
