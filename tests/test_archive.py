import zipfile, json
import pytest
from neertrace.finalize import unpack
from neertrace.domain import sha


def test_boundary(tmp_path):
    path = tmp_path / "file.zip"
    data = {k: b"{}" for k in ["predictions.json", "metrics.json", "manifest.json"]}

    def make(d):
        with zipfile.ZipFile(path, "w", 8) as z:
            for k, v in d.items():
                z.writestr(k, v)
            z.writestr(
                "checksums.json", json.dumps({k: sha(v) for k, v in data.items()})
            )

    make(data)
    assert unpack(path) == [{}, {}, {}]
    for d in [
        {**data, "../private.txt": b"x"},
        {**data, "model.pkl": b"x"},
        {**data, "metrics.json": b"1"},
        {**data, "manifest.json": b" " * 1000000},
    ]:
        make(d)
        with pytest.raises(ValueError):
            unpack(path)
    with zipfile.ZipFile(path, "w") as z:
        for n in [*data, "checksums.json"]:
            f = zipfile.ZipInfo(n)
            f.external_attr = 0o120777 << 16
            z.writestr(f, "{}")
    with pytest.raises(ValueError):
        unpack(path)
