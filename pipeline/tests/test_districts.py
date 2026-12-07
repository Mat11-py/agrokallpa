import json
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[1]


def test_districts_inside_grid_and_match_nearest_pixel():
    static = np.load(ROOT / "static.npz")
    lats = static["wrf_lats"]
    lons = static["wrf_lons"]
    dem = static["dem"]
    districts = json.loads((ROOT / "config" / "districts.json").read_text(encoding="utf-8"))
    assert len(districts) == 8
    forbidden = {"chimbote", "casma", "huarmey", "moro", "jimbe"}
    for item in districts:
        assert item["id"] not in forbidden
        row = int(np.argmin(np.abs(lats - item["lat"])))
        col = int(np.argmin(np.abs(lons - item["lon"])))
        assert 0 <= item["row"] < 70
        assert 0 <= item["col"] < 35
        assert item["row"] == row
        assert item["col"] == col
        assert abs(float(dem[row, col]) - item["elevation_m"]) < 1.0


def test_gfs_grid_shape_and_north_first():
    static = np.load(ROOT / "static.npz")
    assert static["gfs_lats"].shape == (17,)
    assert static["gfs_lons"].shape == (13,)
    assert static["gfs_lats"][0] > static["gfs_lats"][-1]
    assert static["wrf_lats"][0] < static["wrf_lats"][-1]
