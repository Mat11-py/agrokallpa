"""Grilla compacta del mapa: int16, deltas 3D, gzip, ≤ 1.5 MB."""

from __future__ import annotations

import gzip
import json
import struct
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any

import numpy as np

from rules import NIGHT_HOURS, parse_utc, to_peru

MAX_BYTES = 1_500_000
MAGIC = b"AKG1"
FIELD_ORDER = ("t_c", "rh", "wind_speed", "u", "v", "tmin_night", "dem_m")


def _quantize(values: np.ndarray) -> tuple[np.ndarray, float, float]:
    finite = values[np.isfinite(values)]
    if finite.size == 0:
        raise RuntimeError("Campo vacío al cuantizar la grilla.")
    vmin = float(finite.min())
    vmax = float(finite.max())
    scale = 0.01 if vmax - vmin < 1e-6 else (vmax - vmin) / 30000.0
    q = np.clip(np.round((values - vmin) / scale), -32767, 32767).astype(np.int16)
    return q, scale, vmin


def _delta_encode(q: np.ndarray) -> np.ndarray:
    """Keep the leading sample on each axis; store neighbor deltas after it."""
    d = q.astype(np.int32).copy()
    if d.ndim == 3:
        d[:, :, 1:] = np.diff(d, axis=2)
        d[:, 1:, :] = np.diff(d, axis=1)
        d[1:, :, :] = np.diff(d, axis=0)
    elif d.ndim == 2:
        d[:, 1:] = np.diff(d, axis=1)
        d[1:, :] = np.diff(d, axis=0)
    if d.min() < -32767 or d.max() > 32767:
        raise RuntimeError("Un delta de la grilla no cabe en int16.")
    return d.astype(np.int16)


def next_night_mask(times: list[str], now_utc: datetime) -> np.ndarray:
    start = now_utc.replace(minute=0, second=0, microsecond=0)
    mask = []
    for stamp in times:
        peru = to_peru(stamp)
        in_horizon = start <= parse_utc(stamp) < start + timedelta(hours=48)
        mask.append(in_horizon and peru.hour in NIGHT_HOURS)
    arr = np.array(mask, dtype=bool)
    if not arr.any():
        raise RuntimeError("No hay horas nocturnas para tmin_night.")
    return arr


def build_grid_payload(
    pred: np.ndarray,
    times: list[str],
    static: dict[str, np.ndarray],
    now_utc: datetime | None = None,
) -> dict[str, Any]:
    now = now_utc or datetime.now(timezone.utc)
    rh = pred[..., 0].astype(np.float32)
    t_c = pred[..., 1].astype(np.float32) - 273.15
    u = pred[..., 2].astype(np.float32)
    v = pred[..., 3].astype(np.float32)
    wind = np.hypot(u, v).astype(np.float32)
    night = next_night_mask(times, now)
    tmin_night = np.min(t_c[night], axis=0)
    arrays = {
        "t_c": t_c,
        "rh": rh,
        "wind_speed": wind,
        "u": u,
        "v": v,
        "tmin_night": tmin_night,
        "dem_m": np.asarray(static["dem"], dtype=np.float32),
    }

    wrf_lats = np.asarray(static["wrf_lats"], dtype=np.float64)
    wrf_lons = np.asarray(static["wrf_lons"], dtype=np.float64)
    fields: dict[str, Any] = {}
    chunks: list[bytes] = []
    offset = 0
    for name in FIELD_ORDER:
        q, scale, origin = _quantize(arrays[name])
        delta = _delta_encode(q)
        raw = delta.tobytes(order="C")
        fields[name] = {
            "scale": scale,
            "offset": origin,
            "shape": list(q.shape),
            "byte_offset": offset,
            "byte_length": len(raw),
        }
        chunks.append(raw)
        offset += len(raw)

    meta = {
        "model_version": "V8",
        "row0": "south",
        "encoding": "akg1-delta-int16-gzip",
        "hours_utc": times,
        "bounds": {
            "lat_min": float(wrf_lats.min()),
            "lat_max": float(wrf_lats.max()),
            "lon_min": float(wrf_lons.min()),
            "lon_max": float(wrf_lons.max()),
        },
        "wrf_lats": [round(float(x), 6) for x in wrf_lats],
        "wrf_lons": [round(float(x), 6) for x in wrf_lons],
        "fields": fields,
    }
    packed = MAGIC + struct.pack("<I", len(json.dumps(meta, separators=(",", ":")).encode("utf-8")))
    meta_bytes = json.dumps(meta, separators=(",", ":")).encode("utf-8")
    packed = MAGIC + struct.pack("<I", len(meta_bytes)) + meta_bytes + gzip.compress(b"".join(chunks), compresslevel=9)
    if len(packed) > MAX_BYTES:
        raise RuntimeError(f"grid.json pesa {len(packed)} bytes; el máximo es {MAX_BYTES}.")
    return {"meta": meta, "_packed": packed, "_bytes": len(packed)}


def write_grid(payload: dict[str, Any], path: Path) -> int:
    packed = payload["_packed"]
    if len(packed) > MAX_BYTES:
        raise RuntimeError(f"grid.json pesa {len(packed)} bytes; el máximo es {MAX_BYTES}.")
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(packed)
    return len(packed)
