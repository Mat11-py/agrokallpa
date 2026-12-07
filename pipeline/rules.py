"""Semáforos por distrito × cultivo. Única fuente de verdad de las reglas del PRD."""

from __future__ import annotations

import json
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any

import numpy as np

ROOT = Path(__file__).resolve().parent
CROPS_PATH = ROOT / "config" / "crops.json"
PERU = timezone(timedelta(hours=-5))
CANOPY_OFFSET = 1.8
DEW_A = 17.62
DEW_B = 243.12
NIGHT_HOURS = set(range(0, 8))  # 00:00–07:00 hora Perú
RAIN_NOTE = (
    "Posible lluvia en las próximas 24 h: considerar riesgo de lavado en aplicaciones de contacto."
)
CLEAR_SKY_NOTE = "Cielo despejado: mayor probabilidad de helada radiativa."


def load_crops(path: Path = CROPS_PATH) -> dict[str, Any]:
    return json.loads(path.read_text(encoding="utf-8"))


def dew_point_c(t_c: float, rh: float) -> float:
    rh_c = min(100.0, max(1.0, float(rh)))
    t = float(t_c)
    gamma = np.log(rh_c / 100.0) + DEW_A * t / (DEW_B + t)
    return float(DEW_B * gamma / (DEW_A - gamma))


def wind_speed(u: float, v: float) -> float:
    return float(np.hypot(u, v))


def wind_label(speed_ms: float) -> str:
    if speed_ms < 2.0:
        return "Calma"
    if speed_ms > 4.0:
        return "Ventilado"
    return "Moderado"


def canopy_t(t_2m: float, uses_canopy: bool) -> float | None:
    if not uses_canopy:
        return None
    return float(t_2m) - CANOPY_OFFSET


def parse_utc(stamp: str) -> datetime:
    return datetime.strptime(stamp, "%Y%m%d%H").replace(tzinfo=timezone.utc)


def to_peru(stamp: str) -> datetime:
    return parse_utc(stamp).astimezone(PERU)


def s1_level(t_min: float, crop: dict[str, Any]) -> str:
    spec = crop["s1"]
    if t_min > spec["verde_gt"]:
        return "verde"
    if t_min <= spec["rojo_lte"]:
        return "rojo"
    return "amarillo"


def s2_level(streak_hours: int, crop: dict[str, Any]) -> str:
    spec = crop["s2"]
    if streak_hours < spec["verde_lt"]:
        return "verde"
    if streak_hours >= spec["rojo_gte"]:
        return "rojo"
    return "amarillo"


def hour_favorable(t_c: float, rh: float, crop: dict[str, Any]) -> bool:
    spec = crop["s2"]
    if not (spec["t_min"] <= t_c <= spec["t_max"]):
        return False
    humid = rh >= spec["rh_min"]
    dew = spec["use_dew"] and (t_c - dew_point_c(t_c, rh) <= 1.5)
    return bool(humid or dew)


def max_streak(flags: list[bool]) -> int:
    best = current = 0
    for flag in flags:
        if flag:
            current += 1
            best = max(best, current)
        else:
            current = 0
    return best


def _in_window(stamp: str, start: datetime, hours: int) -> bool:
    instant = parse_utc(stamp)
    return start <= instant < start + timedelta(hours=hours)


def _night_mask(stamps: list[str], start: datetime, hours: int) -> list[bool]:
    return [_in_window(stamp, start, hours) and to_peru(stamp).hour in NIGHT_HOURS for stamp in stamps]


def evaluate_crop(
    crop_id: str,
    hours: list[dict[str, Any]],
    now_utc: datetime | None = None,
    crops: dict[str, Any] | None = None,
) -> dict[str, Any]:
    crops = crops or load_crops()
    crop = crops[crop_id]
    now = now_utc or datetime.now(timezone.utc)
    start = now.replace(minute=0, second=0, microsecond=0)

    stamps = [h["valid_utc"] for h in hours]
    night = [h for h, flag in zip(hours, _night_mask(stamps, start, 48), strict=True) if flag]
    if not night:
        raise RuntimeError("No hay horas nocturnas en las próximas 48 h.")

    t_values = [float(h["t_c"]) for h in night]
    min_idx = int(np.argmin(t_values))
    cold = night[min_idx]
    t_min = float(cold["t_c"])
    uses_canopy = bool(crop["uses_canopy"])
    t_canopy = canopy_t(t_min, uses_canopy)
    speed = wind_speed(float(cold["u"]), float(cold["v"]))
    clouds = [h.get("cloud_cover") for h in night if h.get("cloud_cover") is not None]
    cloud_night = float(np.mean(clouds)) if clouds else None
    clear_sky = cloud_night is not None and cloud_night < 30.0
    t_ref = cold.get("t_ref27_c")
    correction = None if t_ref is None else float(t_min) - float(t_ref)

    window_72 = [h for h in hours if _in_window(h["valid_utc"], start, 72)]
    flags = [hour_favorable(float(h["t_c"]), float(h["rh"]), crop) for h in window_72]
    streak = max_streak(flags)

    next_24 = [h for h in hours if _in_window(h["valid_utc"], start, 24)]
    probs = [h.get("precip_prob") for h in next_24 if h.get("precip_prob") is not None]
    if probs:
        rain_flag = max(float(p) for p in probs) >= 50.0
    else:
        rain_flag = any(float(h.get("precip_mm") or 0) > 0 for h in next_24)

    details = {
        "crop_id": crop_id,
        "crop_name": crop["name"],
        "s1": {
            "level": s1_level(t_min, crop),
            "t_min_2m": round(t_min, 2),
            "t_canopy": None if t_canopy is None else round(t_canopy, 2),
            "t_min_hour_pe": to_peru(cold["valid_utc"]).strftime("%H:%M"),
            "wind_ms": round(speed, 2),
            "wind_label": wind_label(speed),
            "t_ref27_c": None if t_ref is None else round(float(t_ref), 2),
            "correction_c": None if correction is None else round(correction, 2),
            "cloud_cover_night": None if cloud_night is None else round(cloud_night, 1),
            "clear_sky": clear_sky,
            "clear_sky_note": CLEAR_SKY_NOTE if clear_sky else None,
            "note": crop["s1"]["note"],
        },
        "s2": {
            "level": s2_level(streak, crop),
            "pathogen": crop["s2"]["pathogen"],
            "streak_hours": streak,
            "rain_flag": rain_flag,
            "rain_note": RAIN_NOTE if rain_flag else None,
        },
    }
    return {
        "s1_level": details["s1"]["level"],
        "s2_level": details["s2"]["level"],
        "details": details,
    }


def evaluate_all(
    series_by_district: dict[str, list[dict[str, Any]]],
    now_utc: datetime | None = None,
    crops: dict[str, Any] | None = None,
) -> list[dict[str, Any]]:
    crops = crops or load_crops()
    rows: list[dict[str, Any]] = []
    for district_id, hours in series_by_district.items():
        for crop_id in crops:
            result = evaluate_crop(crop_id, hours, now_utc=now_utc, crops=crops)
            rows.append(
                {
                    "district_id": district_id,
                    "crop_id": crop_id,
                    "s1_level": result["s1_level"],
                    "s2_level": result["s2_level"],
                    "details": result["details"],
                }
            )
    return rows
