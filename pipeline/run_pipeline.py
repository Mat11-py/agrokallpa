"""Orquestador del pipeline: GFS → V8 → reglas → grilla → Supabase."""

from __future__ import annotations

import argparse
import json
import os
import sys
import time
from datetime import datetime, timedelta, timezone
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parent
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from gfs_fetch import fetch_district_extras, fetch_gfs_grid, load_districts, load_static
from grid_export import build_grid_payload, resample_gfs_to_wrf, write_grid
from rules import dew_point_c, evaluate_all, parse_utc
from notify import notify_after_run
from store import (
    insert_forecasts,
    insert_run,
    insert_semaforos,
    mark_run,
    prune_old_runs,
    supabase_configured,
    upload_grid,
)

OUT_DIR = ROOT / "out"
DISPLAY_HOURS = 72


def log(message: str) -> None:
    print(message, flush=True)


def smooth_hour_spikes(
    pred: np.ndarray,
    times: np.ndarray,
    channel: int = 1,
    min_jump_k: float = 3.0,
) -> np.ndarray:
    """Corrige picos aislados en una hora (p. ej. 00 UTC) sin tocar v8_inference.

    Si T[h] se aparta ≥ min_jump_k del promedio de sus vecinos y esos vecinos
    están cerca entre sí, reemplaza T[h] por la interpolación lineal.
    """
    out = np.array(pred, copy=True, dtype=np.float32)
    stamps = [str(t) for t in times]
    n = len(stamps)
    if n < 3:
        return out
    field = out[..., channel]
    fixed = 0
    for i in range(1, n - 1):
        # El artefacto observado cae siempre en 00 UTC (19:00 hora Perú).
        if not stamps[i].endswith("00"):
            continue
        prev = field[i - 1]
        cur = field[i]
        nxt = field[i + 1]
        expected = 0.5 * (prev + nxt)
        jump = np.abs(cur - expected)
        neighbor_gap = np.abs(prev - nxt)
        mask = (jump >= min_jump_k) & (neighbor_gap < jump)
        if not np.any(mask):
            continue
        field[i] = np.where(mask, expected, cur)
        fixed += int(np.count_nonzero(mask))
    if fixed:
        log(f"suavizado: {fixed} celdas con pico aislado a las 00 UTC")
    return out


def gfs_cycle(now: datetime) -> datetime:
    hour = (now.hour // 6) * 6
    return now.replace(hour=hour, minute=0, second=0, microsecond=0)


def resolve_weights() -> Path:
    override = os.environ.get("AGROKALLPA_WEIGHTS")
    if override:
        path = Path(override)
        if not path.is_file():
            raise FileNotFoundError(f"No está el archivo de pesos: {path}")
        return path
    from huggingface_hub import hf_hub_download

    repo = os.environ.get("HF_REPO_ID", "Mat11py/agrokallpa-v8")
    token = os.environ.get("HF_TOKEN") or None
    downloaded = hf_hub_download(repo_id=repo, filename="v8_downscaling.pt", token=token)
    return Path(downloaded)


def bilinear(field: np.ndarray, lats: np.ndarray, lons: np.ndarray, lat: float, lon: float) -> float:
    lat_axis = np.asarray(lats, dtype=np.float64)
    lon_axis = np.asarray(lons, dtype=np.float64)
    values = np.asarray(field, dtype=np.float64)
    if lat_axis[0] > lat_axis[-1]:
        lat_axis = lat_axis[::-1]
        values = values[::-1, :]
    if lon_axis[0] > lon_axis[-1]:
        lon_axis = lon_axis[::-1]
        values = values[:, ::-1]
    lat_c = min(max(lat, float(lat_axis[0])), float(lat_axis[-1]))
    lon_c = min(max(lon, float(lon_axis[0])), float(lon_axis[-1]))
    i = int(np.searchsorted(lat_axis, lat_c) - 1)
    j = int(np.searchsorted(lon_axis, lon_c) - 1)
    i = min(max(i, 0), len(lat_axis) - 2)
    j = min(max(j, 0), len(lon_axis) - 2)
    lat0, lat1 = lat_axis[i], lat_axis[i + 1]
    lon0, lon1 = lon_axis[j], lon_axis[j + 1]
    ty = 0.0 if lat1 == lat0 else (lat_c - lat0) / (lat1 - lat0)
    tx = 0.0 if lon1 == lon0 else (lon_c - lon0) / (lon1 - lon0)
    v00 = values[i, j]
    v01 = values[i, j + 1]
    v10 = values[i + 1, j]
    v11 = values[i + 1, j + 1]
    return float((1 - ty) * ((1 - tx) * v00 + tx * v01) + ty * ((1 - tx) * v10 + tx * v11))


def display_indices(times: np.ndarray, now: datetime) -> list[int]:
    start = now.replace(minute=0, second=0, microsecond=0)
    end = start + timedelta(hours=DISPLAY_HOURS)
    idx = [i for i, stamp in enumerate(times) if start <= parse_utc(str(stamp)) < end]
    if len(idx) < DISPLAY_HOURS:
        raise RuntimeError(f"Solo hay {len(idx)} horas de pronóstico; se necesitan {DISPLAY_HOURS}.")
    return idx[:DISPLAY_HOURS]


def extras_lookup(extras: dict, district_id: str, stamp: str) -> dict:
    block = extras[district_id]
    try:
        i = block["times"].index(stamp)
    except ValueError:
        return {"cloud_cover": None, "precip_prob": None, "precip_mm": None}
    prob = block["precip_prob"][i]
    cloud = block["cloud_cover"][i]
    precip = block["precip_mm"][i]
    return {
        "cloud_cover": None if not np.isfinite(cloud) else float(cloud),
        "precip_prob": None if not np.isfinite(prob) else float(prob),
        "precip_mm": None if not np.isfinite(precip) else float(precip),
    }


def build_series(
    pred: np.ndarray,
    gfs: dict,
    extras: dict,
    districts: list[dict],
    indices: list[int],
) -> tuple[dict[str, list[dict]], list[dict]]:
    times = [str(gfs["times"][i]) for i in indices]
    series: dict[str, list[dict]] = {}
    rows: list[dict] = []
    t_gfs_c = gfs["X"][:, :, :, 1] - 273.15
    for district in districts:
        hours: list[dict] = []
        for local_i, src_i in enumerate(indices):
            stamp = times[local_i]
            cell = pred[local_i, district["row"], district["col"]]
            t_c = float(cell[1] - 273.15)
            rh = float(cell[0])
            u = float(cell[2])
            v = float(cell[3])
            t_ref = bilinear(t_gfs_c[src_i], gfs["gfs_lats"], gfs["gfs_lons"], district["lat"], district["lon"])
            extra = extras_lookup(extras, district["id"], stamp)
            hour = {
                "valid_utc": stamp,
                "t_c": t_c,
                "rh": rh,
                "u": u,
                "v": v,
                "td_c": dew_point_c(t_c, rh),
                "t_ref27_c": t_ref,
                **extra,
            }
            hours.append(hour)
            rows.append(
                {
                    "district_id": district["id"],
                    "valid_utc": parse_utc(stamp).isoformat(),
                    "t_c": t_c,
                    "rh": rh,
                    "u": u,
                    "v": v,
                    "td_c": hour["td_c"],
                    "t_ref27_c": t_ref,
                    "cloud_cover": extra["cloud_cover"],
                    "precip_prob": extra["precip_prob"],
                    "precip_mm": extra["precip_mm"],
                }
            )
        series[district["id"]] = hours
    return series, rows


def run(local_only: bool = False) -> int:
    started = time.perf_counter()
    now = datetime.now(timezone.utc)
    cycle = gfs_cycle(now)
    run_id: str | None = None
    persist = supabase_configured() and not local_only

    def stage(name: str, t0: float) -> float:
        log(f"{name}: {time.perf_counter() - t0:.1f}s")
        return time.perf_counter()

    try:
        if persist:
            run_id = insert_run(cycle)
            log(f"corrida {run_id} en running")

        t0 = time.perf_counter()
        static = load_static()
        districts = load_districts()
        gfs = fetch_gfs_grid(static)
        extras = fetch_district_extras(districts)
        t0 = stage("gfs", t0)

        import torch
        import v8_inference as v8

        weights = resolve_weights()
        art = torch.load(weights, map_location="cpu", weights_only=False)
        pred_all = v8.infer(gfs["X"], gfs["times"], art, device="cpu")
        pred_all = smooth_hour_spikes(pred_all, gfs["times"], channel=1, min_jump_k=3.0)
        pred_all = smooth_hour_spikes(pred_all, gfs["times"], channel=0, min_jump_k=12.0)
        pred_all = smooth_hour_spikes(pred_all, gfs["times"], channel=2, min_jump_k=3.0)
        pred_all = smooth_hour_spikes(pred_all, gfs["times"], channel=3, min_jump_k=3.0)
        OUT_DIR.mkdir(parents=True, exist_ok=True)
        np.savez_compressed(OUT_DIR / "pred.npz", pred=pred_all, times=gfs["times"])
        t0 = stage("inferencia", t0)

        indices = display_indices(gfs["times"], now)
        pred = pred_all[indices]
        times = [str(gfs["times"][i]) for i in indices]
        series, forecast_rows = build_series(pred, gfs, extras, districts, indices)
        semaforos = evaluate_all(series, now_utc=now)
        t0 = stage("reglas", t0)

        t_gfs_c = gfs["X"][indices, :, :, 1] - 273.15
        t_ref_grid = resample_gfs_to_wrf(
            t_gfs_c,
            gfs["gfs_lats"],
            gfs["gfs_lons"],
            static["wrf_lats"],
            static["wrf_lons"],
        )
        payload = build_grid_payload(pred, times, static, now_utc=now, t_ref27_c=t_ref_grid)
        OUT_DIR.mkdir(parents=True, exist_ok=True)
        grid_path = OUT_DIR / "grid.json"
        nbytes = write_grid(payload, grid_path)
        (OUT_DIR / "semaforos.json").write_text(json.dumps(semaforos, ensure_ascii=False, indent=2), encoding="utf-8")
        (OUT_DIR / "forecast.json").write_text(json.dumps(forecast_rows, ensure_ascii=False), encoding="utf-8")
        log(f"grid.json {nbytes} bytes")
        t0 = stage("grilla", t0)

        if persist and run_id:
            stored = upload_grid(run_id, grid_path)
            insert_forecasts(run_id, forecast_rows)
            insert_semaforos(run_id, semaforos)
            mark_run(run_id, "ok", grid_path=stored)
            try:
                n_pruned = prune_old_runs(keep_days=7)
                if n_pruned:
                    log(f"prune: {n_pruned} corridas >7d eliminadas")
            except Exception as prune_exc:  # noqa: BLE001
                log(f"prune falló sin tumbar la corrida: {prune_exc}")
            stage("supabase", t0)
            try:
                notify_after_run(run_id, now_utc=now)
            except Exception as notify_exc:  # noqa: BLE001
                log(f"notify falló sin tumbar la corrida: {notify_exc}")
            stage("alertas", t0)
        else:
            log("Sin credenciales de Supabase: la corrida quedó solo en pipeline/out.")

        log(f"total: {time.perf_counter() - started:.1f}s")
        return 0
    except Exception as exc:
        log(f"corrida fallida: {exc}")
        if persist and run_id:
            try:
                mark_run(run_id, "failed", error=str(exc))
            except Exception as mark_exc:  # noqa: BLE001
                log(f"no se pudo marcar failed: {mark_exc}")
        return 1


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--local", action="store_true", help="No escribe en Supabase.")
    args = parser.parse_args()
    return run(local_only=args.local)


if __name__ == "__main__":
    raise SystemExit(main())
