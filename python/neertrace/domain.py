import hashlib
import json
import re
import uuid
from datetime import UTC, date, datetime
from decimal import Decimal
from pathlib import Path
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field


def now():
    return datetime.now(UTC).isoformat()


def sha(b):
    return hashlib.sha256(b).hexdigest()


def uid():
    return uuid.uuid4().hex


class Base(BaseModel):
    model_config = ConfigDict(extra="forbid", allow_inf_nan=False)


class Token(Base):
    id: str
    text: str
    polygon: list[list[float]]
    level: Literal["word", "span", "line"]
    score: float | None


class Page(Base):
    size: list[float]
    rendered: list[int]
    crop: list[float]
    rotation: int
    transform: list[float]
    tokens: list[Token]
    method: str


class Proposal(Base):
    key: str
    raw: str
    value: str
    page: int
    refs: list[str]
    reason: str
    status: Literal[
        "proposed", "unresolved", "human_confirmed", "rejected", "superseded"
    ]


class Action(Base):
    actor: str
    role: str
    at: str
    before: int
    after: int
    op: str
    reason: str
    key: str
    old: str
    value: str


class Link(Base):
    target: str
    revision: int
    kind: Literal[
        "same_sample_record",
        "corrected_report_for",
        "followup_sample_for",
        "unresolved_candidate",
    ]
    decision: Literal["rejected", "approved"]
    evidence: str
    reviewer: str
    atRevision: int


class Record(Base):
    schemaVersion: Literal["1.0"]
    id: str
    hash: str = Field(pattern="^[a-f0-9]{64}$")
    name: str
    mime: str
    bytes: int
    classification: Literal["synthetic", "public", "private", "unclassified"]
    storage: str
    run: str
    engine: str
    config: str
    language: str
    started: str
    status: str
    pages: list[Page]
    fields: list[Proposal]
    rev: int
    audit: list[Action]
    approved: int | None
    concern: str
    disposition: str
    links: list[Link]


def result(raw):
    s = raw.strip()
    names = {
        "": "blank",
        "?": "unreadable",
        "unreadable": "unreadable",
        "nd": "not_detected",
        "not detected": "not_detected",
        "nt": "not_tested",
        "not tested": "not_tested",
        "bdl": "bdl",
        "blq": "blq",
        "<loq": "blq",
        "below quantification": "blq",
    }
    if s.lower() in names:
        return [names[s.lower()]]
    n = r"([+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[Ee][+-]?\d{1,3})?)"
    m = re.fullmatch(
        r"(<=|>=|<|>|≤|≥|=)?\s*" + n + r"(?:\s*(?:-|–|to)\s*" + n + ")?", s
    )
    if not m:
        return ["unknown"]
    c, a, b = m.groups()
    if b and (c or Decimal(a) > Decimal(b)):
        return ["unknown"]
    return ["range", a, b] if b else [{"≤": "<=", "≥": ">="}.get(c, c or "="), a]


def basis(s):
    return re.sub(r"\s+", " ", s.lower().strip()).replace(" as ", "-as-")


def convert(s, u, a):
    if basis(a) not in (
        "nitrate",
        "nitrite",
        "nitrate-as-n",
        "phosphate-as-p",
        "fluoride",
    ) or u not in ("mg/L", "µg/L", "ug/L"):
        return None
    v = Decimal(s)
    return (
        v
        if u == "mg/L"
        else Decimal(
            (v.as_tuple().sign, v.as_tuple().digits, v.as_tuple().exponent - 3)
        )
    )


def iso(v):
    try:
        return date.fromisoformat(v).isoformat() == v
    except ValueError:
        return False


keys = [
    "Issuer",
    "Sample",
    "Site",
    "Collected",
    "Reported",
    "Kind",
    "Analyte",
    "Result",
    "Unit",
]


def problem(k, v):
    if k in ("Collected", "Reported") and not iso(v):
        return "Resolve date as YYYY-MM-DD"
    if k.startswith("Result") and result(v)[0] in ("unknown", "unreadable", "blank"):
        return "Check result or request retake"
    if k.startswith("Unit") and v not in (
        "mg/L",
        "µg/L",
        "ug/L",
        "MPN/100 mL",
        "CFU/100 mL",
        "NTU",
        "pH",
        "-",
    ):
        return "Unit missing or unknown"
    return "" if v.strip() else "Missing source value"


def values(d):
    return {f.key: f.value for f in d.fields}


def relation(a, b):
    x, y = values(a), values(b)
    if (
        not all(x.get(k) and y.get(k) for k in keys[:4])
        or not all(iso(v["Collected"]) for v in (x, y))
        or x["Site"] != y["Site"]
    ):
        return "unresolved_candidate"
    if y["Collected"] > x["Collected"]:
        return "followup_sample_for"
    if all(x[k] == y[k] for k in keys[:4]):
        return "same_sample_record"
    return "unresolved_candidate"


def require(ok, why="Review required"):
    if not ok:
        raise ValueError(why)


def approved(d):
    return (
        d.approved == d.rev
        and set(keys) <= values(d).keys()
        and all(
            f.status == "human_confirmed" and not problem(f.key, f.value)
            for f in d.fields
        )
    )


def ready(d, others):
    return approved(d) and all(
        l.decision == "rejected"
        or (
            l.target in others
            and others[l.target].rev == l.revision
            and approved(others[l.target])
        )
        for l in d.links
    )


def act(
    doc, op, reason, actor, role, others, key="", value="", target="", kind="", page=0
):
    d = doc.model_copy(deep=True)
    require(
        role in ["reviewer", "approver"]
        and reason.strip()
        and len(reason) <= 500
        and len(value) <= 500
    )
    old = ""
    if op in ("edit", "retake"):
        f = next((f for f in d.fields if f.key == key), None)
        require(f is not None and 0 <= page < len(d.pages))
        old = f.value
        if op == "edit":
            require(not problem(key, value))
            f.value = value
            if page != f.page:
                f.page = page
                f.refs = []
        f.status = "unresolved" if op == "retake" else "human_confirmed"
        f.reason = reason
        d.approved = None
        d.disposition = ""
        d.links = [l for l in d.links if l.decision == "rejected"]
    elif op == "approve":
        require(
            role == "approver"
            and set(keys) <= values(d).keys()
            and all(
                f.status != "unresolved" and not problem(f.key, f.value)
                for f in d.fields
            )
        )
        for f in d.fields:
            f.status = "human_confirmed"
        d.approved = d.rev + 1
    elif op in ("link", "reject"):
        b = others.get(target)
        require(b is not None and b.hash != d.hash)
        if op == "link":
            expected = relation(d, b)
            require(
                role == "approver"
                and approved(d)
                and approved(b)
                and expected != "unresolved_candidate"
                and (
                    kind == expected
                    or (
                        kind == "corrected_report_for"
                        and expected == "same_sample_record"
                    )
                )
            )
        d.links = [l for l in d.links if l.target != target] + [
            Link(
                target=target,
                revision=b.rev,
                kind=kind,
                decision="approved" if op == "link" else "rejected",
                evidence=reason,
                reviewer=actor,
                atRevision=d.rev + 1,
            )
        ]
        key = target
        value = kind
        d.disposition = ""
        if approved(d):
            d.approved = d.rev + 1
    elif op == "dispose":
        require(
            role == "approver"
            and d.concern
            and ready(d, others)
            and any(
                l.kind == "followup_sample_for"
                and l.decision == "approved"
                and l.target == target
                for l in d.links
            )
        )
        key = target
        d.disposition = reason
        d.approved = d.rev + 1
    else:
        raise ValueError("Unknown operation")
    d.audit.append(
        Action(
            actor=actor,
            role=role,
            at=now(),
            op=op,
            before=d.rev,
            after=d.rev + 1,
            reason=reason,
            key=key,
            value=value,
            old=old,
        )
    )
    d.rev += 1
    return d


if __name__ == "__main__":
    Path("packages/contracts/record.json").write_text(
        json.dumps(Record.model_json_schema(), indent=2) + "\n"
    )
