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
    payload = build_grid_payload(pred, times, static, now_utc=now)
    path = tmp_path / "grid.json"
    size = write_grid(payload, path)
    assert size <= MAX_BYTES
    assert path.read_bytes()[:4] == MAGIC
