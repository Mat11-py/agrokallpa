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

MAX_BYTES = 1_750_000
MAGIC = b"AKG1"
FIELD_ORDER = ("t_c", "rh", "wind_speed", "u", "v", "tmin_night", "dem_m")
# Sin dem_m: el cliente ya carga /dem-grid.json; así cabe t_ref27 del comparador.
FIELD_ORDER_WITH_REF = ("t_c", "t_ref27_c", "rh", "wind_speed", "u", "v", "tmin_night")


def resample_gfs_to_wrf(
    gfs_t_c: np.ndarray,
    gfs_lats: np.ndarray,
    gfs_lons: np.ndarray,
    wrf_lats: np.ndarray,
    wrf_lons: np.ndarray,
) -> np.ndarray:
    """Interpola temperatura GFS (°C) a la malla WRF (T, H, W)."""
    lat_axis = np.asarray(gfs_lats, dtype=np.float64)
    lon_axis = np.asarray(gfs_lons, dtype=np.float64)
    values = np.asarray(gfs_t_c, dtype=np.float64)
    if lat_axis[0] > lat_axis[-1]:
        lat_axis = lat_axis[::-1]
        values = values[:, ::-1, :]
    if lon_axis[0] > lon_axis[-1]:
        lon_axis = lon_axis[::-1]
        values = values[:, :, ::-1]

    wrf_y = np.asarray(wrf_lats, dtype=np.float64)
    wrf_x = np.asarray(wrf_lons, dtype=np.float64)
    t_count = values.shape[0]
    out = np.empty((t_count, wrf_y.size, wrf_x.size), dtype=np.float32)

    i = np.clip(np.searchsorted(lat_axis, wrf_y) - 1, 0, len(lat_axis) - 2)
    j = np.clip(np.searchsorted(lon_axis, wrf_x) - 1, 0, len(lon_axis) - 2)
    lat0 = lat_axis[i]
    lat1 = lat_axis[i + 1]
    lon0 = lon_axis[j]
    lon1 = lon_axis[j + 1]
    ty = np.where(lat1 == lat0, 0.0, (wrf_y - lat0) / (lat1 - lat0))
    tx = np.where(lon1 == lon0, 0.0, (wrf_x - lon0) / (lon1 - lon0))
    ty2 = ty[:, None]
    tx2 = tx[None, :]
    i0 = i[:, None]
    i1 = (i + 1)[:, None]
    j0 = j[None, :]
    j1 = (j + 1)[None, :]
    for t in range(t_count):
        plane = values[t]
        v00 = plane[i0, j0]
        v01 = plane[i0, j1]
        v10 = plane[i1, j0]
        v11 = plane[i1, j1]
        out[t] = ((1 - ty2) * ((1 - tx2) * v00 + tx2 * v01) + ty2 * ((1 - tx2) * v10 + tx2 * v11)).astype(
            np.float32
        )
    return out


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
    t_ref27_c: np.ndarray | None = None,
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
    }
    order = FIELD_ORDER
    if t_ref27_c is not None:
        arrays["t_ref27_c"] = np.asarray(t_ref27_c, dtype=np.float32)
        order = FIELD_ORDER_WITH_REF
    else:
        arrays["dem_m"] = np.asarray(static["dem"], dtype=np.float32)

    wrf_lats = np.asarray(static["wrf_lats"], dtype=np.float64)
    wrf_lons = np.asarray(static["wrf_lons"], dtype=np.float64)

    def pack(field_order: tuple[str, ...]) -> tuple[dict[str, Any], bytes]:
        fields_local: dict[str, Any] = {}
        chunks_local: list[bytes] = []
        offset_local = 0
        for name in field_order:
            q, scale, origin = _quantize(arrays[name])
            delta = _delta_encode(q)
            raw = delta.tobytes(order="C")
            fields_local[name] = {
                "scale": scale,
                "offset": origin,
                "shape": list(q.shape),
                "byte_offset": offset_local,
                "byte_length": len(raw),
            }
            chunks_local.append(raw)
            offset_local += len(raw)
        meta_local = {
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
            "fields": fields_local,
        }
        meta_bytes = json.dumps(meta_local, separators=(",", ":")).encode("utf-8")
        packed_local = (
            MAGIC + struct.pack("<I", len(meta_bytes)) + meta_bytes + gzip.compress(b"".join(chunks_local), compresslevel=9)
        )
        return meta_local, packed_local

    meta, packed = pack(order)
    if len(packed) > MAX_BYTES and "dem_m" in order:
        # Preferir t_ref27 del comparador; el DEM sigue en /dem-grid.json.
        meta, packed = pack(tuple(n for n in order if n != "dem_m"))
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
