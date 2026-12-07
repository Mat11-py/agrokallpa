from datetime import datetime, timezone

import numpy as np

from gfs_fetch import load_static
from grid_export import MAGIC, MAX_BYTES, build_grid_payload, write_grid


def test_grid_payload_under_size_limit(tmp_path):
    static = load_static()
    now = datetime(2026, 12, 7, 10, 0, tzinfo=timezone.utc)
    times = []
    pred = np.zeros((72, 70, 35, 4), dtype=np.float32)
    yy, xx = np.mgrid[0:70, 0:35]
    for i in range(72):
        hour = (10 + i) % 24
        day = 7 + (10 + i) // 24
        times.append(f"202612{day:02d}{hour:02d}")
        pred[i, ..., 0] = 55 + 20 * np.sin(i / 8) + yy * 0.2
        pred[i, ..., 1] = 275 + 6 * np.cos(i / 10) + xx * 0.05
        pred[i, ..., 2] = 1.2 + yy * 0.01
        pred[i, ..., 3] = -0.4 - xx * 0.01
    t_ref = pred[..., 1] - 273.15 + 1.5
    payload = build_grid_payload(pred, times, static, now_utc=now, t_ref27_c=t_ref)
    path = tmp_path / "grid.json"
    size = write_grid(payload, path)
    assert size <= MAX_BYTES
    assert path.read_bytes()[:4] == MAGIC
    assert "t_ref27_c" in payload["meta"]["fields"]

    import gzip
    import json
    import struct

    raw_file = path.read_bytes()
    meta_len = struct.unpack("<I", raw_file[4:8])[0]
    meta = json.loads(raw_file[8 : 8 + meta_len])
    packed = gzip.decompress(raw_file[8 + meta_len :])
    spec = meta["fields"]["t_c"]
    delta = np.frombuffer(packed[spec["byte_offset"] : spec["byte_offset"] + spec["byte_length"]], dtype="<i2")
    q = delta.reshape(tuple(spec["shape"])).astype(np.int32)
    q = np.cumsum(q, axis=2)
    q = np.cumsum(q, axis=1)
    q = np.cumsum(q, axis=0)
    decoded = spec["offset"] + q * spec["scale"]
    expected = pred[..., 1] - 273.15
    assert np.max(np.abs(decoded - expected)) < 0.05
