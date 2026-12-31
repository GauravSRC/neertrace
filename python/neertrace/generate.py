"""Deterministic synthetic sources. Only the scorer sees the returned labels."""

import json
import random
from io import BytesIO
from pathlib import Path

import pypdfium2 as pdf
from PIL import Image, ImageDraw, ImageFilter
from reportlab.lib.utils import ImageReader
from reportlab.pdfgen import canvas

from .domain import sha

CFG = json.loads(Path("configs/protocol.json").read_text())
DEMO = Path("data/demo")
ROOT = Path("artifacts/cohort")
W, H = 600, 660


def render(content, scale=2):
    with pdf.PdfDocument(content) as d:
        return d[0].render(scale=scale).to_pil().convert("RGB")


def raster(img):
    b = BytesIO()
    c = canvas.Canvas(b, pagesize=(W, H), invariant=1)
    c.drawImage(ImageReader(img), 0, 0, width=W, height=H)
    c.save()
    return b.getvalue()


def make(
    fields,
    rows,
    *,
    family=0,
    lang="en",
    flag=False,
    mode="native",
    effect="",
    title="",
    mixed=False,
):
    b = BytesIO()
    c = canvas.Canvas(b, pagesize=(W, H), invariant=1)
    c.setTitle("Synthetic source")

    def line(x, y, s, size=15, font="Helvetica", color="#1a3639"):
        c.setFillColor(color)
        c.setFont(font, size)
        c.drawString(x, H - y, s)

    def band(y, h, color):
        c.setFillColor(color)
        c.rect(36, H - y - h, W - 72, h, fill=1, stroke=0)

    def hindi(name, x, y, w):
        c.drawImage(
            str(Path("data/labels") / (name + ".png")), x, H - y, w, w / 6, mask="auto"
        )

    band(34, 4, "#17695e")
    if lang != "hi":
        line(
            40,
            78,
            title
            or [
                "Water analysis",
                "Sample register",
                "Collection record",
                "Test worksheet",
            ][family % 4],
            25,
            "Times-Bold",
        )
    if lang != "en":
        hindi("title", 315, 88, 220)
    order = list(range(6))
    if family % 2:
        order = [1, 0, 2, 5, 3, 4]
    if family >= 6:
        order = order[2:] + order[:2]
    offset = family % 3 * 8
    for i, j in enumerate(order):
        y = 117 + i * (24 + family % 3)
        if lang == "hi":
            hindi(str(j), 40, y + 5, 125)
            line(185, y, fields[j])
        else:
            line(
                44 + offset,
                y,
                ["Issuer", "Sample ID", "Site", "Collected", "Reported", "Kind"][j]
                + ": "
                + fields[j],
                15,
                "Helvetica-Bold" if j == 1 else "Helvetica",
            )
    if flag and title:
        line(320, 254, "Date order DD/MM/YYYY", 13)
    top = 278 + offset
    cols = [46, 300, 442] if family % 4 < 2 else [46, 258, 410]
    seq = [[0, 1, 2], [0, 2, 1], [1, 0, 2], [2, 0, 1]][family % 4]
    band(top - 21, 31, "#d8eae5")
    regions = []
    for i, row in enumerate([("Analyte", "Result", "Unit"), *rows]):
        y = top + 36 * i
        if i:
            regions.append([(y - 20) / H, (y + 8) / H])
        if i % 2:
            band(y - 24, 33, "#f1f5f2")
        if not i and effect == "header":
            continue
        for x, j in zip(cols, seq):
            if not i and lang == "hi":
                hindi(str(6 + j), x, y + 6, 110)
            else:
                line(
                    x,
                    y,
                    row[j],
                    14,
                    "Helvetica-Bold" if not i or j == 1 else "Helvetica",
                )
    if flag:
        band(510, 58, "#f8e7db")
        line(
            46,
            534,
            "Reported concern: laboratory follow-up requested",
            15,
            "Helvetica-Bold",
            "#88392e",
        )
        line(46, 555, "Retain this record with the subsequent collection.", 12)
    band(591, 1, "#a4b8b6")
    line(
        40, 618, "SYNTHETIC DOCUMENT    /    FICTIONAL DATA ONLY", 12, "Helvetica-Bold"
    )
    if mixed:
        img = render(make(fields, rows)[0])
        c.drawImage(ImageReader(img.crop((0, 510, 1200, 1000))), 0, H - 500, W, 245)
    c.save()
    raw = b.getvalue()
    if mode == "native":
        return raw, regions
    im = render(raw)
    if effect == "blur":
        im = im.filter(ImageFilter.GaussianBlur(6))
    if effect == "hidden":
        x = cols[seq.index(1)]
        ImageDraw.Draw(im).rectangle(
            (2 * x - 4, (top + 14) * 2, 2 * x + 210, (top + 40) * 2), fill="#444444"
        )
    if mode == "scan":
        return raster(im), regions
    im = im.rotate(1.1, fillcolor="white", resample=Image.Resampling.BICUBIC)
    mask = Image.linear_gradient("L").resize(im.size).point(lambda v: 205 + v // 6)
    im = Image.composite(im, Image.new("RGB", im.size), mask)
    out = BytesIO()
    im.save(out, "JPEG", quality=82)
    return out.getvalue(), regions


def demos():
    DEMO.mkdir(exist_ok=True, parents=True)
    for name, sample, t, rows in [
        (
            "screen",
            "W-017",
            "03/04/2026",
            [("Nitrate", "12.00", "mg/L"), ("Fluoride", "<0.05", "mg/L")],
        ),
        ("other", "W-071", "2026-04-03", [("Nitrate", "1.0", "mg/L")]),
        (
            "later",
            "L-208",
            "2026-04-10",
            [("Nitrate as N", "0.6", "mg/L"), ("E. coli", "0", "CFU/100 mL")],
        ),
        (
            "states",
            "B-215",
            "03/04/2026",
            [
                ("Nitrite", "not tested", "mg/L"),
                ("Nitrate", "not detected", "mg/L"),
                ("Phosphate as P", "BDL", "mg/L"),
                ("E. coli", "", "MPN/100 mL"),
                ("E. coli", "0", "CFU/100 mL"),
            ],
        ),
        ("retake", "R-17", "2026-04-12", [("Nitrate", "12.4", "mg/L")]),
        ("mixed", "T-512", "2026-04-02", [("Nitrate", "6.1", "mg/L")]),
        ("study-a", "F-380", "2026-04-06", [("Nitrate", "<0.45", "mg/L")]),
        ("study-b", "G-528", "2026-04-09", [("Nitrite", "<0.28", "mg/L")]),
    ]:
        lab = name not in ("screen", "study-a", "study-b")
        fields = [
            "Vale Lab" if lab and name != "other" else "Reed Group",
            sample,
            "East well",
            t,
            "2026-04-14",
            "Laboratory" if lab else "Field screening",
        ]
        raw, _ = make(
            fields,
            rows,
            title="Vale Laboratory" if lab else "Reed Field Register",
            flag=name == "screen",
            lang="bi" if name == "states" else "en",
            mode="photo" if name == "retake" else "native",
            effect="blur" if name == "retake" else "",
            mixed=name == "mixed",
        )
        (DEMO / (name + (".jpg" if name == "retake" else ".pdf"))).write_bytes(raw)
    render((DEMO / "study-b.pdf").read_bytes()).save("artifacts/fresh.png")


def cohort(profile):
    ROOT.mkdir(parents=True, exist_ok=True)
    manifest = []
    for f in range(12):
        for i in range(24) if profile == "extended" else CFG[profile]:
            n = f * 24 + i
            rng = random.Random(CFG["seed"] + n)
            base = sha(f"case-{n}".encode())[:12]
            for k in range(2 if i % 4 == 0 else 1):
                ident = sha(f"{base}/{k}".encode())[:16]
                mode = ["native", "scan", "photo"][(i + k) % 3]
                lang = ["en", "bi", "hi"][(i // 3 + f) % 3]
                effect = {9: "hidden", 13: "header", 17: "blur", 22: "hidden"}.get(
                    i, ""
                )
                kind = "Laboratory" if k or i % 2 else "Field screening"
                fields = [
                    f"Vale {f + 1}",
                    f"W-{n + 101 + k * 500}",
                    f"Well {n + 1}",
                    f"2026-06-{1 + i + k:02}",
                    "2026-06-28",
                    kind,
                ]
                link = "followup_sample_for" if k else ""
                if k and i % 8 == 0:
                    fields[3] = f"2026-06-{1 + i:02}"
                    link = "unresolved_candidate"
                rows = []
                for j in range(2):
                    a = [
                        "Nitrate",
                        "Nitrate as N",
                        "Nitrite",
                        "Phosphate as P",
                        "E. coli",
                        "Fluoride",
                    ][(n + j * 3 + k) % 6]
                    u = (
                        rng.choice(["MPN/100 mL", "CFU/100 mL"])
                        if a == "E. coli"
                        else "mg/L"
                    )
                    v = rng.choice(
                        [
                            "0",
                            "<0.05",
                            "not tested",
                            "not detected",
                            "BDL",
                            "BLQ",
                            ">=1.0",
                            "2.1e-3",
                            "0.1-0.3",
                            "",
                            str(rng.randint(1, 50) / 10),
                        ]
                    )
                    rows.append([a, v, u])
                raw, regions = make(
                    fields,
                    rows,
                    family=f,
                    lang=lang,
                    flag=i % 4 == 0 and not k,
                    mode=mode,
                    effect=effect,
                )
                file = ident + (".jpg" if mode == "photo" else ".pdf")
                (ROOT / file).write_bytes(raw)
                visible = [r[:] for r in rows]
                if effect == "hidden":
                    visible[0][1] = None
                manifest.append(
                    dict(
                        id=ident,
                        file=file,
                        case=base,
                        family=f,
                        split="dev" if f < 6 else "calibration" if f < 9 else "test",
                        mode=mode,
                        language=lang,
                        effect=effect or "standard",
                        digest=sha(raw),
                        fields=fields,
                        rows=visible,
                        latent=rows,
                        regions=regions,
                        link=link,
                        flag=i % 4 == 0 and not k,
                    )
                )
    return manifest


if __name__ == "__main__":
    Path("artifacts").mkdir(exist_ok=True)
    demos()
