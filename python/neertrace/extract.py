import functools
import math
import re
import time
from importlib.metadata import version
from io import BytesIO
from pathlib import Path

import pypdfium2 as pdf
from PIL import Image, ImageOps

from .domain import Page, Proposal, Record, Token, keys, now, problem, require, sha, uid


@functools.cache
def model():
    from rapidocr_onnxruntime import RapidOCR

    return RapidOCR(intra_op_num_threads=2, inter_op_num_threads=1, use_cls=False)


@functools.cache
def lock():
    import rapidocr_onnxruntime as lib

    root = Path(lib.__file__).parent
    return {
        p.name: sha(p.read_bytes())
        for p in sorted([*root.glob("models/*.onnx"), root / "config.yaml"])
    }


def read(img):
    import numpy as np

    out, _ = model()(np.array(img)[:, :, ::-1].copy(), use_cls=False)
    return [
        Token(
            id=str(i),
            text=v,
            level="line",
            score=float(score),
            polygon=[[x / img.width, y / img.height] for x, y in pts],
        )
        for i, (pts, v, score) in enumerate(out or [])
    ]


def native(p, bm):
    text = p.get_textpage()
    conv = bm.get_posconv(p)
    tokens = []
    word = ""
    points = []

    def flush():
        nonlocal word, points
        if word and points:
            x, y = zip(*points)
            l, r = min(x) / bm.width, max(x) / bm.width
            t, b = min(y) / bm.height, max(y) / bm.height
            tokens.append(
                Token(
                    id=str(len(tokens)),
                    text=word,
                    level="word",
                    score=None,
                    polygon=[[l, t], [r, t], [r, b], [l, b]],
                )
            )
        word = ""
        points = []

    require(text.count_chars() < 30000, "Too many characters")
    for i in range(text.count_chars()):
        ch = text.get_text_range(i, 1)
        if not ch.strip():
            flush()
            continue
        l, b, r, t = text.get_charbox(i)
        word += ch
        points.extend(conv.to_bitmap(x, y) for x, y in [(l, t), (r, b), (l, b), (r, t)])
    flush()
    return tokens


def x(t):
    return min(p[0] for p in t.polygon)


def y(t):
    return sum(p[1] for p in t.polygon) / 4


def group(tokens):
    rows = []
    for t in sorted(tokens, key=y):
        if not rows or abs(y(t) - y(rows[-1][0])) > 0.016:
            rows.append([])
        rows[-1].append(t)
    return [sorted(r, key=x) for r in rows]


def join(ts):
    return " ".join(t.text for t in ts).strip()


aliases = [
    "issuer|laboratory name",
    "sample(?: *id| no.?)?",
    "site|location",
    "collected|collection date",
    "reported|report date",
    "kind|test type",
]


def propose(pages):
    fields = {}
    count = 0
    concern = ""
    for num, page in enumerate(pages):
        header = {}

        def add(k, v, ts):
            reason = problem(k, v)
            if k in fields and fields[k].raw != v:
                fields[k].status = "unresolved"
                fields[k].reason = "Conflicting values"
                return
            if any(t.score is not None and t.score < 0.8 for t in ts):
                reason = reason or "Check OCR reading"
            fields[k] = Proposal(
                key=k,
                raw=v,
                value=v,
                page=num,
                refs=[t.id for t in ts],
                reason=reason,
                status="unresolved" if reason else "proposed",
            )

        for row in group(page.tokens):
            s = join(row)
            if re.search("reported concern|follow.up requested", s, re.IGNORECASE):
                concern = s
                add("Concern", s, row)
                continue
            for k, a in zip(keys, aliases):
                m = re.match("(?:" + a + r")\s*[:#-]?\s*(.+)$", s, re.IGNORECASE)
                if m:
                    add(k, m[1].strip(), row)
                    break
            else:
                found = {
                    k: x(t)
                    for k, pattern in zip(
                        keys[6:], ["analyte|parameter|test", "result|value", "units?"]
                    )
                    for t in row
                    if re.fullmatch(pattern, t.text.strip(), re.IGNORECASE)
                }
                if len(found) == 3:
                    header = found
                    continue
                if (
                    header
                    and not re.search("synthetic|retain this", s, re.IGNORECASE)
                    and len(row) > 1
                ):
                    cells = {a: [] for a in header}
                    for t in row:
                        cells[min(header, key=lambda k: abs(x(t) - header[k]))].append(
                            t
                        )
                    if not cells["Analyte"]:
                        continue
                    count += 1
                    for k, ts in cells.items():
                        add(
                            k + (" " + str(count) if count > 1 else ""),
                            join(ts),
                            ts or row,
                        )
    for k in keys:
        if k not in fields:
            fields[k] = Proposal(
                key=k,
                raw="",
                value="",
                page=0,
                refs=[],
                reason="Missing source or header",
                status="unresolved",
            )
    return [fields[k] for k in keys] + [
        v for k, v in fields.items() if k not in keys
    ], concern


def extract(raw, name="source", ocr=True, attempts=None, adapter=None):
    start = now()
    require(0 < len(raw) <= 10000000, "Check file size")
    ispdf = raw.startswith(b"%PDF-")
    pages = []
    images = []
    status = "ok"
    if ispdf:
        mime = "application/pdf"
        with pdf.PdfDocument(raw) as doc:
            require(1 <= len(doc) <= 5, "PDF needs 1 to 5 pages")
            for p in doc:
                w, h = p.get_size()
                require(0 < w < 12000 and 0 < h < 12000 and max(w / h, h / w) < 20)
                bm = p.render(scale=min(2, math.sqrt(3000000 / (w * h))))
                img = bm.to_pil().convert("RGB")
                c = bm.get_posconv(p)
                x0, y0 = c.to_page(0, 0)
                a, b = c.to_page(1, 0)
                d, e = c.to_page(0, 1)
                tokens = native(p, bm)
                has_image = any(
                    o.type == pdf.raw.FPDF_PAGEOBJ_IMAGE for o in p.get_objects()
                )
                enough = len(tokens) > 12 and re.search(
                    r"\b(result|unit|value)\b", join(tokens), re.IGNORECASE
                )
                pages.append(
                    Page(
                        size=[w, h],
                        rendered=list(img.size),
                        crop=list(p.get_bbox()),
                        rotation=p.get_rotation(),
                        transform=[a - x0, b - y0, d - x0, e - y0, x0, y0],
                        tokens=tokens,
                        method="native" if enough and not has_image else "needs_ocr",
                    )
                )
                images.append(img)
    else:
        source = Image.open(BytesIO(raw), formats=["PNG", "JPEG"])
        require(source.width * source.height <= 16000000 and max(source.size) <= 10000)
        mime = "image/" + source.format.lower()
        im = ImageOps.exif_transpose(source).convert("RGB")
        size = im.size
        im.thumbnail((1800, 1800))
        images = [im]
        pages = [
            Page(
                size=list(size),
                rendered=list(im.size),
                crop=[0, 0, *size],
                rotation=0,
                transform=[size[0] / im.width, 0, 0, size[1] / im.height, 0, 0],
                tokens=[],
                method="needs_ocr",
            )
        ]
    for page, img in zip(pages, images):
        if page.method == "needs_ocr":
            try:
                if not ocr:
                    raise ImportError
                page.tokens = (adapter or read)(img)
                page.method = "adapter" if adapter else "rapidocr"
                if not page.tokens:
                    status = "unreadable"
            except (ImportError, OSError, RuntimeError):
                if adapter:
                    raise
                status = "adapter_unavailable"
    fields, concern = propose(pages)
    if attempts is not None:
        for f in fields:
            if len(attempts) >= 2:
                break
            if (
                not f.refs
                or not f.key.startswith(("Result", "Sample"))
                or pages[f.page].method != "rapidocr"
            ):
                continue
            ts = [t for t in pages[f.page].tokens if t.id in f.refs]
            if f.status != "unresolved" and all(t.score >= 0.96 for t in ts):
                continue
            im = images[f.page]
            xs, ys = zip(*(p for t in ts for p in t.polygon))
            box = [
                max(0, int(min(xs) * im.width) - 9),
                max(0, int(min(ys) * im.height) - 8),
                min(im.width, int(max(xs) * im.width) + 9),
                min(im.height, int(max(ys) * im.height) + 8),
            ]
            entry = dict(key=f.key, box=box, first=f.raw, resolved=False)
            attempts.append(entry)
            t = time.monotonic()
            alt = join(read(ImageOps.autocontrast(im.crop(box))))
            entry.update(second=alt, ms=round((time.monotonic() - t) * 1000, 2))
            if (
                f.key.startswith("Result")
                and f.raw
                and problem(f.key, f.raw)
                and not problem(f.key, alt)
            ):
                entry.update(resolved=True)
                f.value = alt
                f.reason = "Reread needs verification"
    engine = "pdfium " + version("pypdfium2")
    if any(p.method == "rapidocr" for p in pages):
        engine += (
            " / RapidOCR "
            + version("rapidocr-onnxruntime")
            + " "
            + sha(str(lock()).encode())
        )
    return Record(
        schemaVersion="1.0",
        id=uid(),
        hash=sha(raw),
        name=Path(name).name,
        mime=mime,
        bytes=len(raw),
        classification="unclassified",
        storage="sqlite",
        run=uid(),
        engine=engine,
        config=sha((engine + "rules1.0").encode()),
        language="latin",
        started=start,
        status=status,
        pages=pages,
        fields=fields,
        rev=1,
        audit=[],
        approved=None,
        concern=concern,
        disposition="",
        links=[],
    ), images
