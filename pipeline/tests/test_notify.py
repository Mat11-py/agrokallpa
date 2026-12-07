from notify import template_message, validate_alert_text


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
    assert text.startswith("🔴")
    assert "0.8" in text
    assert "fumig" not in text.lower()


def test_validator_rejects_invented_number():
    text = template_message("Huaraz", DETAILS).replace("0.8", "9.9")
    assert validate_alert_text(text, DETAILS, "rojo") is False
