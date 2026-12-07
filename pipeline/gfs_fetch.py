"""Descarga GFS de Open-Meteo para la grilla 17×13 y extras por distrito."""

from __future__ import annotations

import json
import time
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import numpy as np
import requests

ROOT = Path(__file__).resolve().parent
STATIC_PATH = ROOT / "static.npz"
DISTRICTS_PATH = ROOT / "config" / "districts.json"
OPEN_METEO_GFS = "https://api.open-meteo.com/v1/gfs"
GRID_HOURLY = "temperature_2m,relative_humidity_2m,wind_speed_10m,wind_direction_10m"
DISTRICT_HOURLY = "cloud_cover,precipitation_probability,precipitation"
RETRIES = 3


def load_static(path: Path = STATIC_PATH) -> dict[str, np.ndarray]:
    data = np.load(path)
    return {key: data[key] for key in data.files}


def load_districts(path: Path = DISTRICTS_PATH) -> list[dict[str, Any]]:
    return json.loads(path.read_text(encoding="utf-8"))


def wind_components(speed_ms: np.ndarray, direction_deg: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    """Convención meteorológica: la dirección indica de dónde viene el viento."""
    rad = np.deg2rad(direction_deg.astype(np.float64))
    speed = speed_ms.astype(np.float64)
    u = -speed * np.sin(rad)
    v = -speed * np.cos(rad)
    return u.astype(np.float32), v.astype(np.float32)


def iso_to_stamp(value: str) -> str:
    stamp = value.replace("-", "").replace(":", "").replace("T", "")
    return stamp[:10]


def request_json(params: dict[str, Any], timeout: int = 60) -> Any:
    last_error: Exception | None = None
    for attempt in range(RETRIES):
        try:
            response = requests.get(OPEN_METEO_GFS, params=params, timeout=timeout)
            response.raise_for_status()
            return response.json()
        except Exception as exc:  # noqa: BLE001 — reintentos de red
            last_error = exc
            if attempt < RETRIES - 1:
                time.sleep(2**attempt)
    raise RuntimeError(f"Open-Meteo GFS falló tras {RETRIES} intentos: {last_error}") from last_error


def _as_location_list(payload: Any) -> list[dict[str, Any]]:
    if isinstance(payload, list):
        return payload
    if isinstance(payload, dict) and "hourly" in payload:
        return [payload]
    raise RuntimeError("Respuesta de Open-Meteo sin series horarias.")


def _series(location: dict[str, Any], key: str) -> np.ndarray:
    hourly = location.get("hourly") or {}
    values = hourly.get(key)
    if values is None:
        raise RuntimeError(f"Open-Meteo no devolvió {key}.")
    arr = np.array([np.nan if v is None else v for v in values], dtype=np.float32)
    return arr


def fetch_gfs_grid(static: dict[str, np.ndarray] | None = None) -> dict[str, Any]:
    static = static or load_static()
    lats = np.asarray(static["gfs_lats"], dtype=np.float64)
    lons = np.asarray(static["gfs_lons"], dtype=np.float64)
    if lats.shape != (17,) or lons.shape != (13,):
        raise RuntimeError(f"Grilla GFS inesperada: lats {lats.shape}, lons {lons.shape}")

    lat_list: list[str] = []
    lon_list: list[str] = []
    for lat in lats:
        for lon in lons:
            lat_list.append(f"{lat:.5f}")
            lon_list.append(f"{lon:.5f}")

    payload = request_json(
        {
            "latitude": ",".join(lat_list),
            "longitude": ",".join(lon_list),
            "hourly": GRID_HOURLY,
            "wind_speed_unit": "ms",
            "elevation": ",".join(["nan"] * len(lat_list)),
            "cell_selection": "nearest",
            "timezone": "UTC",
            "past_days": 1,
            "forecast_days": 4,
        }
    )
    locations = _as_location_list(payload)
    if len(locations) != 17 * 13:
        raise RuntimeError(f"Se esperaban 221 puntos GFS y llegaron {len(locations)}.")

    times = [iso_to_stamp(t) for t in locations[0]["hourly"]["time"]]
    n = len(times)
    cube = np.empty((n, 17, 13, 4), dtype=np.float32)
    for i_lat in range(17):
        for i_lon in range(13):
            loc = locations[i_lat * 13 + i_lon]
            t_c = _series(loc, "temperature_2m")
            rh = _series(loc, "relative_humidity_2m")
            ws = _series(loc, "wind_speed_10m")
            wd = _series(loc, "wind_direction_10m")
            if not (len(t_c) == len(rh) == len(ws) == len(wd) == n):
                raise RuntimeError("Las series GFS no tienen la misma longitud.")
            u, v = wind_components(ws, wd)
            cube[:, i_lat, i_lon, 0] = rh
            cube[:, i_lat, i_lon, 1] = t_c + 273.15
            cube[:, i_lat, i_lon, 2] = u
            cube[:, i_lat, i_lon, 3] = v

    if not np.isfinite(cube).all():
        raise RuntimeError("El cubo GFS contiene valores no finitos.")

    return {
        "X": cube,
        "times": np.array(times, dtype=str),
        "gfs_lats": lats,
        "gfs_lons": lons,
        "fetched_at_utc": datetime.now(timezone.utc).isoformat(),
    }


def fetch_district_extras(districts: list[dict[str, Any]] | None = None) -> dict[str, dict[str, Any]]:
    districts = districts or load_districts()
    payload = request_json(
        {
            "latitude": ",".join(f"{d['lat']:.5f}" for d in districts),
            "longitude": ",".join(f"{d['lon']:.5f}" for d in districts),
            "hourly": DISTRICT_HOURLY,
            "elevation": ",".join(["nan"] * len(districts)),
            "cell_selection": "nearest",
            "timezone": "UTC",
            "past_days": 1,
            "forecast_days": 4,
        }
    )
    locations = _as_location_list(payload)
    if len(locations) != len(districts):
        raise RuntimeError("Open-Meteo no devolvió extras para todos los distritos.")

    extras: dict[str, dict[str, Any]] = {}
    for district, loc in zip(districts, locations, strict=True):
        times = [iso_to_stamp(t) for t in loc["hourly"]["time"]]
        cloud = _series(loc, "cloud_cover")
        precip = _series(loc, "precipitation")
        raw_prob = (loc.get("hourly") or {}).get("precipitation_probability")
        if raw_prob is None or all(v is None for v in raw_prob):
            # GFS a veces no trae probabilidad: estima suave desde precipitación (mm).
            precip_arr = np.array([np.nan if v is None else float(v) for v in (precip.tolist() if hasattr(precip, "tolist") else precip)], dtype=np.float32)
            if not np.isfinite(precip_arr).any():
                prob = np.full(len(times), np.nan, dtype=np.float32)
            else:
                # 0 mm → 0 %, ≥2 mm → ~80 %, tope 95 % (nunca inventar 100 % plano).
                prob = np.clip(precip_arr * 40.0, 0.0, 95.0).astype(np.float32)
                prob[~np.isfinite(precip_arr)] = np.nan
        else:
            prob = np.array([np.nan if v is None else float(v) for v in raw_prob], dtype=np.float32)
            finite = prob[np.isfinite(prob)]
            # Algunas series vienen en fracción 0–1.
            if finite.size and float(np.nanmax(finite)) <= 1.0:
                prob = prob * 100.0
            prob = np.clip(prob, 0.0, 100.0).astype(np.float32)
        extras[district["id"]] = {
            "times": times,
            "cloud_cover": cloud,
            "precip_prob": prob,
            "precip_mm": precip,
        }
    return extras
