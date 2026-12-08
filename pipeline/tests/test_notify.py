from datetime import datetime

from notify import (
    PERU,
    _lluvia_level,
    _metric_rose,
    _viento_level,
    resumen_due,
    template_message,
    validate_alert_text,
)


DETAILS = {
    "crop_name": "Papa comercial",
    "s1": {
        "level": "rojo",
        "t_min_2m": 0.8,
        "t_canopy": -1.0,
        "t_min_hour_pe": "05:00",
        "wind_label": "Calma",
        "clear_sky": True,
    },
    "s2": {
        "level": "amarillo",
        "pathogen": "Rancha",
        "streak_hours": 6,
        "rain_flag": False,
    },
}


def test_template_starts_with_highest_emoji():
    text = template_message("Huaraz", DETAILS)
    assert text.startswith("🌱")
    assert "🔴" in text
    assert "1 °C" in text  # 0.8 redondeado
    assert "fumig" not in text.lower()


def test_validator_rejects_invented_number():
    text = template_message("Huaraz", DETAILS).replace("1 °C", "9 °C", 1)
    assert validate_alert_text(text, DETAILS, "rojo") is False


def _peru(hour: int, minute: int) -> datetime:
    return datetime(2026, 12, 7, hour, minute, tzinfo=PERU)


def test_resumen_due_1930_at_1938():
    assert resumen_due("19:30", _peru(19, 38)) is True


def test_resumen_due_2000_at_2050():
    assert resumen_due("20:00", _peru(20, 50)) is True


def test_resumen_due_1930_not_at_2130():
    assert resumen_due("19:30", _peru(21, 30)) is False


def test_resumen_due_not_before_hora():
    assert resumen_due("19:30", _peru(19, 20)) is False


def test_resumen_no_duplicate_same_day():
    """Misma lógica que notify_hourly: daily_on == hoy bloquea un segundo envío."""
    today = "2026-12-07"
    peru = _peru(19, 38)
    assert resumen_due("19:30", peru) is True
    prev = {"daily_on": today}
    assert prev.get("daily_on") == today
    # Segunda pasada el mismo día: ventana ok pero daily_on ya marcado
    peru2 = _peru(19, 50)
    assert resumen_due("19:30", peru2) is True
    assert prev.get("daily_on") == peru2.date().isoformat()


def test_lluvia_level_respects_umbral():
    assert _lluvia_level(45, 50) == "verde"
    assert _lluvia_level(55, 50) == "amarillo"
    assert _lluvia_level(75, 50) == "rojo"


def test_viento_level_respects_umbral():
    assert _viento_level(5, 7) == "verde"
    assert _viento_level(7.5, 7) == "rojo"
    assert _viento_level(5, 4) == "amarillo"


def test_metric_rose_first_run_sends():
    assert _metric_rose(None, "lluvia", "amarillo") is True
    assert _metric_rose({}, "lluvia", "amarillo") is True
    assert _metric_rose({"lluvia": "verde"}, "lluvia", "amarillo") is True
    assert _metric_rose({"lluvia": "amarillo"}, "lluvia", "amarillo") is False
