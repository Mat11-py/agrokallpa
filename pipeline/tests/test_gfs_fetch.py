import numpy as np

from gfs_fetch import iso_to_stamp, wind_components


def test_north_wind_components():
    u, v = wind_components(np.array([5.0]), np.array([0.0]))
    assert abs(float(u[0])) < 1e-6
    assert abs(float(v[0]) + 5.0) < 1e-6


def test_east_wind_components():
    u, v = wind_components(np.array([4.0]), np.array([90.0]))
    assert abs(float(u[0]) + 4.0) < 1e-5
    assert abs(float(v[0])) < 1e-5


def test_iso_stamp():
    assert iso_to_stamp("2026-12-07T05:00") == "2026120705"
