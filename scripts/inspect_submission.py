"""Raster inspection sheets and publication gates."""

from pathlib import Path
import json
from PIL import Image
import pypdfium2 as pdf

root = Path("submission")
meta = json.loads((root / "manifest.json").read_bytes())
Path("artifacts").mkdir(exist_ok=True)
for k, (name, spec) in enumerate(meta["files"].items()):
    raw = (root / "upload" / name).read_bytes()
    assert b"/FontFile" in raw, "unembedded font"
    with pdf.PdfDocument(raw) as d:
        assert len(d) == spec["pages"] and len(d) <= [10, 8, 6][k]
        if k == 1:
            assert len(d) == 8
        width, height = d[0].get_size()
        w = 570 if k == 1 else 365
        h = round(height * w / width)
        cols = 2 if k == 1 else 3
        sheet = Image.new(
            "RGB", (cols * (w + 6), ((len(d) + cols - 1) // cols) * (h + 6)), "#a4b4b1"
        )
        for i, page in enumerate(d):
            text = page.get_textpage().get_text_bounded()
            assert (
                "NeerTrace" in text
                and len(text) > 130
                and not any(
                    t in text for t in ("NaN", "undefined", "TODO", "placeholder")
                )
            )
            bmp = page.render(scale=w / width)
            im = bmp.to_pil().convert("RGB")
            sheet.paste(im, ((w + 6) * (i % cols), (h + 6) * (i // cols)))
        sheet.save(f"artifacts/pages-{k}.png")
