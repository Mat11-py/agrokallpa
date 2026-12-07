from datetime import datetime, timedelta, timezone

from rules import (
    canopy_t,
    dew_point_c,
    evaluate_crop,
    hour_favorable,
    load_crops,
    max_streak,
    s1_level,
    s2_level,
    wind_label,
)

CROPS = load_crops()
NOW = datetime(2026, 12, 7, 10, 0, tzinfo=timezone.utc)  # 05:00 hora Perú


def hours_from(start: datetime, n: int, **defaults):
    rows = []
    for i in range(n):
        instant = start + timedelta(hours=i)
        row = {
            "valid_utc": instant.strftime("%Y%m%d%H"),
            "t_c": defaults.get("t_c", 12.0),
            "rh": defaults.get("rh", 70.0),
            "u": defaults.get("u", 1.0),
            "v": defaults.get("v", 0.0),
            "t_ref27_c": defaults.get("t_ref27_c", 14.0),
            "cloud_cover": defaults.get("cloud_cover", 80.0),
            "precip_prob": defaults.get("precip_prob", 10.0),
            "precip_mm": defaults.get("precip_mm", 0.0),
        }
        rows.append(row)
    return rows


def test_dew_point_known_range():
    td = dew_point_c(20.0, 50.0)
    assert 9.0 < td < 10.0


def test_canopy_offset():
    assert canopy_t(1.2, True) == 1.2 - 1.8
    assert canopy_t(4.4, False) is None


def test_wind_labels():
    assert wind_label(1.9) == "Calma"
    assert wind_label(2.0) == "Moderado"
    assert wind_label(4.0) == "Moderado"
    assert wind_label(4.1) == "Ventilado"


def test_s1_papa_boundaries():
    crop = CROPS["papa"]
    assert s1_level(3.51, crop) == "verde"
    assert s1_level(3.5, crop) == "amarillo"
    assert s1_level(1.01, crop) == "amarillo"
    assert s1_level(1.0, crop) == "rojo"


def test_s1_flores_boundaries():
    crop = CROPS["flores"]
    assert s1_level(4.01, crop) == "verde"
    assert s1_level(4.0, crop) == "amarillo"
    assert s1_level(2.01, crop) == "amarillo"
    assert s1_level(2.0, crop) == "rojo"


def test_s1_palta_boundaries():
    crop = CROPS["palta"]
    assert s1_level(7.01, crop) == "verde"
    assert s1_level(7.0, crop) == "amarillo"
    assert s1_level(0.01, crop) == "amarillo"
    assert s1_level(0.0, crop) == "rojo"


def test_s2_streak_boundaries():
    assert s2_level(4, CROPS["papa"]) == "verde"
    assert s2_level(5, CROPS["papa"]) == "amarillo"
    assert s2_level(7, CROPS["papa"]) == "amarillo"
    assert s2_level(8, CROPS["papa"]) == "rojo"
    assert s2_level(5, CROPS["flores"]) == "verde"
    assert s2_level(6, CROPS["flores"]) == "amarillo"
    assert s2_level(9, CROPS["flores"]) == "amarillo"
    assert s2_level(10, CROPS["flores"]) == "rojo"
    assert s2_level(5, CROPS["palta"]) == "verde"
    assert s2_level(6, CROPS["palta"]) == "amarillo"
    assert s2_level(10, CROPS["palta"]) == "rojo"


def test_favorable_hours():
    assert hour_favorable(15.0, 90.0, CROPS["papa"])
    assert not hour_favorable(15.0, 70.0, CROPS["papa"])
    assert hour_favorable(18.0, 86.0, CROPS["palta"])
    assert not hour_favorable(18.0, 80.0, CROPS["palta"])
    assert not hour_favorable(9.0, 95.0, CROPS["papa"])


def test_max_streak():
    assert max_streak([True, True, False, True, True, True]) == 3
    assert max_streak([False, False]) == 0


def test_evaluate_uses_night_window_and_notes():
    start = NOW
    hours = hours_from(start, 72, t_c=8.0, rh=60.0, cloud_cover=20.0, precip_prob=55.0)
    # Forzar una mínima nocturna de papa en rojo: 05:00 UTC = 00:00 Perú el día 7, y siguientes noches.
    for row in hours:
        peru_hour = (int(row["valid_utc"][-2:]) - 5) % 24
        if peru_hour <= 7:
            row["t_c"] = 0.8
            row["u"] = 0.4
            row["v"] = 0.2
    result = evaluate_crop("papa", hours, now_utc=NOW, crops=CROPS)
    assert result["s1_level"] == "rojo"
    assert result["details"]["s1"]["t_canopy"] == round(0.8 - 1.8, 2)
    assert result["details"]["s1"]["clear_sky"] is True
    assert result["details"]["s2"]["rain_flag"] is True
    assert "lavado" in result["details"]["s2"]["rain_note"]
    assert result["details"]["s1"]["note"].startswith("A T 2 m")
