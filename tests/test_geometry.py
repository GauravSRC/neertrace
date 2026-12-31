"""Known synthetic words on a nonzero crop. Verify every corner survives orientation."""

import io
import pypdfium2 as pdf
from PIL import Image
from reportlab.pdfgen.canvas import Canvas
from neertrace.extract import extract
import pytest


def rotated(angle):
    out = io.BytesIO()
    c = Canvas(out, pagesize=(620, 800), invariant=True)
    c.setFont("Helvetica", 20)
    c.drawString(110, 630, "Marker")
    c.save()
    out.seek(0)
    with pdf.PdfDocument(out.getvalue()) as doc:
        page = doc[0]
        page.set_cropbox(30, 40, 550, 750)
        page.set_rotation(angle)
        dst = io.BytesIO()
        doc.save(dst)
        return dst.getvalue()


@pytest.mark.parametrize("angle", [0, 90, 180, 270])
def test_pdf_crop(angle):
    d, images = extract(rotated(angle), ocr=False)
    page = d.pages[0]
    assert page.rotation == angle and page.crop[:2] == [30, 40]
    token = page.tokens[0]
    assert token.text == "Marker"
    a, b, c, f, x, y = page.transform
    points = [
        (
            x + a * u * page.rendered[0] + c * v * page.rendered[1],
            y + b * u * page.rendered[0] + f * v * page.rendered[1],
        )
        for u, v in token.polygon
    ]
    assert abs(min(t[0] for t in points) - 111.5) < 2
    assert abs(min(t[1] for t in points) - 630) < 2
    pix = images[0].convert("L").point(lambda p: 255 if p < 160 else 0).getbbox()
    xs = [p[0] * images[0].width for p in token.polygon]
    ys = [p[1] * images[0].height for p in token.polygon]
    assert (
        max(abs(p - q) for p, q in zip(pix, [min(xs), min(ys), max(xs), max(ys)])) < 4
    )


def test_image_exif():
    img = Image.new("RGB", (360, 170), "white")
    exif = Image.Exif()
    exif[274] = 6
    buf = io.BytesIO()
    img.save(buf, "JPEG", exif=exif)
    d, views = extract(buf.getvalue(), ocr=False)
    assert views[0].size == (170, 360) and d.status == "adapter_unavailable"
