import base64
import getpass
import json
import os
import secrets
import sqlite3
import sys
import threading
import time
from io import BytesIO
from pathlib import Path

from argon2 import PasswordHasher
from argon2.exceptions import VerificationError
from fastapi import FastAPI, HTTPException, Request
from fastapi.responses import FileResponse
from starlette.middleware.sessions import SessionMiddleware

from .domain import Record, act, basis, keys, ready, result, sha, uid, values
from .extract import extract

ROOT = Path("private_data")
WEB = Path("apps/web/dist").resolve()
ORIGIN = "http://127.0.0.1:8130"
ph = PasswordHasher()
gate = threading.Lock()
app = FastAPI(openapi_url=None)
app.add_middleware(
    SessionMiddleware,
    secret_key=secrets.token_urlsafe(40),
    max_age=3600,
    same_site="strict",
)


def db():
    ROOT.mkdir(exist_ok=True, parents=True)
    c = sqlite3.connect(ROOT / "records.db", timeout=10)
    c.executescript("""
    pragma secure_delete=ON;
    create table if not exists users(name text primary key,pass text,role text);
    create table if not exists docs(owner text,id text primary key,source blob,views text,doc text,created real);
    create table if not exists ops(owner text,k text,doc text,hash text,reply text,primary key(owner,k));
    """)
    return c


def bootstrap(user, password, role):
    if len(password) < 12 or role not in ["approver", "reviewer"]:
        raise ValueError("Use 12+ characters and role reviewer or approver")
    with db() as c:
        c.execute("insert into users values(?,?,?)", (user, ph.hash(password), role))


def check(test, code=403):
    if not test:
        raise HTTPException(code, "Request denied or revision stale")


def purge(c, user, ident):
    c.execute("delete from docs where owner=? and id=?", (user, ident))
    c.execute("delete from ops where owner=?", (user,))


def encode(im):
    out = BytesIO()
    im.save(out, "PNG")
    return "data:image/png;base64," + base64.b64encode(out.getvalue()).decode()


def public(d):
    return d.model_dump()


def pack(d):
    v = values(d)
    rows = []
    for f in d.fields:
        if f.key.startswith("Analyte"):
            n = f.key[7:]
            raw = v["Result" + n]
            rows.append(
                {
                    **{k.lower(): v[k] for k in keys[:6]},
                    "analyte": f.value,
                    "basis": basis(f.value),
                    "result": raw,
                    "qualifier": result(raw)[0],
                    "unit": v["Unit" + n],
                    "source": d.hash,
                    "revision": d.rev,
                    "status": "reviewed",
                    "reviewer": d.audit[-1].actor,
                    "action": d.audit[-1].op,
                    "concern": d.concern,
                    "disposition": d.disposition,
                }
            )
    return {**public(d), "observations": rows}


@app.middleware("http")
async def guard(req: Request, call_next):
    if (
        req.url.netloc != "127.0.0.1:8130"
        or req.method != "GET"
        and req.headers.get("origin") != ORIGIN
    ):
        from fastapi.responses import Response

        return Response(status_code=403)
    res = await call_next(req)
    res.headers["Cache-Control"] = "no-store"
    res.headers["X-Content-Type-Options"] = "nosniff"
    res.headers["X-Frame-Options"] = "DENY"
    return res


@app.post("/api/{op}")
async def endpoint(op: str, req: Request):
    check(
        0
        < int(req.headers.get("content-length", "0"))
        <= (10000000 if op == "upload" else 8000),
        413,
    )
    if op != "upload":
        check(req.headers.get("content-type") == "application/json")
    raw = await req.body()
    with db() as c:
        if op == "login":
            body = await req.json()
            row = c.execute(
                "select pass,role from users where name=?", (body["name"],)
            ).fetchone()
            check(row, 401)
            try:
                ph.verify(row[0], body["password"])
            except VerificationError:
                raise HTTPException(401, "Sign-in failed")
            req.session.update(user=body["name"], csrf=uid(), role=row[1])
            return dict(req.session)
        user = req.session.get("user")
        check(user, 401)
        check(
            secrets.compare_digest(req.headers.get("x-csrf", ""), req.session["csrf"])
        )
        if op == "logout":
            req.session.clear()
            return {}
        c.execute("BEGIN IMMEDIATE")
        cutoff = time.time() - 86400 * int(os.getenv("NEER_RETENTION", "30"))
        for owner, ident in c.execute(
            "select owner,id from docs where created<?", (cutoff,)
        ).fetchall():
            purge(c, owner, ident)
        docs = {
            i: Record.model_validate_json(j)
            for i, j in c.execute("select id,doc from docs where owner=?", (user,))
        }
        if op == "list":
            return [public(d) for d in docs.values()]
        if op == "upload":
            check(gate.acquire(False), 429)
            try:
                from starlette.concurrency import run_in_threadpool

                d, images = await run_in_threadpool(extract, raw, "document")
            except Exception:
                raise HTTPException(
                    422, "Cannot read file. Check format, encryption and page limits."
                )
            finally:
                gate.release()
            d.classification = "private"
            check(not any(x.hash == d.hash for x in docs.values()), 409)
            c.execute(
                "insert into docs values(?,?,?,?,?,?)",
                (
                    user,
                    d.id,
                    raw,
                    json.dumps(list(map(encode, images))),
                    d.model_dump_json(),
                    time.time(),
                ),
            )
            return public(d)
        body = await req.json()
        ident = body["id"]
        check(ident in docs, 404)
        d = docs[ident]
        if op == "view":
            return json.loads(
                c.execute(
                    "select views from docs where id=? and owner=?", (ident, user)
                ).fetchone()[0]
            )
        k = req.headers.get("idempotency-key")
        check(k and len(k) <= 80, 400)
        digest = sha(op.encode() + raw)
        prior = c.execute(
            "select hash,reply from ops where owner=? and k=?", (user, k)
        ).fetchone()
        if prior:
            check(prior[0] == digest, 409)
            return json.loads(prior[1])
        check(body.get("rev") == d.rev, 409)
        role = req.session["role"]
        if op == "purge":
            check(role == "approver")
            purge(c, user, ident)
            return {}
        if op == "export":
            check(ready(d, docs) and role == "approver")
            reply = {
                "schema": "neertrace/1",
                "id": uid(),
                "scope": "Approved records only",
                "records": [pack(d)]
                + [pack(docs[l.target]) for l in d.links if l.decision == "approved"],
            }
        elif op == "review":
            change = body["change"]
            if change.get("target"):
                check(
                    change["target"] in docs
                    and docs[change["target"]].rev == body.get("targetRev"),
                    409,
                )
            try:
                d = act(d, actor=user, role=role, others=docs, **change)
            except (ValueError, TypeError):
                raise HTTPException(
                    422, "Unsupported decision or insufficient evidence"
                )
            c.execute(
                "update docs set doc=? where id=? and owner=?",
                (d.model_dump_json(), ident, user),
            )
            reply = public(d)
        else:
            raise HTTPException(404)
        c.execute(
            "insert into ops values(?,?,?,?,?)",
            (user, k, ident, digest, json.dumps(reply)),
        )
        return reply


@app.get("/{path:path}")
def static(path: str):
    asset = (WEB / (path if "." in path else "index.html")).resolve()
    check(asset.is_relative_to(WEB) and asset.is_file() and asset.name != "sw.js", 404)
    return FileResponse(asset)


if __name__ == "__main__":
    if len(sys.argv) > 1 and sys.argv[1] == "create":
        bootstrap(
            input("Username: "),
            getpass.getpass("Password (12+): "),
            input("Role (reviewer/approver): "),
        )
    else:
        import uvicorn

        uvicorn.run(
            app, host="127.0.0.1", port=8130, access_log=False, proxy_headers=False
        )
