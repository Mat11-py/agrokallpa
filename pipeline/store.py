"""Persistencia en Supabase. Si faltan credenciales, solo escribe artefactos locales."""

from __future__ import annotations

import gzip
import os
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any


def supabase_configured() -> bool:
    url = os.environ.get("SUPABASE_URL") or os.environ.get("NEXT_PUBLIC_SUPABASE_URL")
    key = os.environ.get("SUPABASE_SERVICE_ROLE_KEY")
    return bool(url and key)


def _client():
    from supabase import create_client

    url = os.environ.get("SUPABASE_URL") or os.environ.get("NEXT_PUBLIC_SUPABASE_URL")
    key = os.environ.get("SUPABASE_SERVICE_ROLE_KEY")
    if not url or not key:
        raise RuntimeError("Faltan SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY.")
    return create_client(url, key)


def insert_run(gfs_cycle_utc: datetime) -> str:
    sb = _client()
    row = (
        sb.table("runs")
        .insert(
            {
                "gfs_cycle_utc": gfs_cycle_utc.astimezone(timezone.utc).isoformat(),
                "status": "running",
                "model_version": "V8",
            }
        )
        .execute()
    )
    return row.data[0]["id"]


def mark_run(run_id: str, status: str, grid_path: str | None = None, error: str | None = None) -> None:
    sb = _client()
    payload: dict[str, Any] = {"status": status}
    if grid_path is not None:
        payload["grid_path"] = grid_path
    if error is not None:
        payload["error"] = error[:2000]
    sb.table("runs").update(payload).eq("id", run_id).execute()


def insert_forecasts(run_id: str, rows: list[dict[str, Any]]) -> None:
    sb = _client()
    payload = [{**row, "run_id": run_id} for row in rows]
    for i in range(0, len(payload), 500):
        sb.table("district_forecast").insert(payload[i : i + 500]).execute()


def insert_semaforos(run_id: str, rows: list[dict[str, Any]]) -> None:
    sb = _client()
    payload = [{**row, "run_id": run_id} for row in rows]
    sb.table("semaforos").insert(payload).execute()


def upload_grid(run_id: str, grid_file: Path) -> str:
    sb = _client()
    data = grid_file.read_bytes()
    latest = "latest/grid.json"
    copy = f"{run_id}/grid.json"
    gz = gzip.compress(data, compresslevel=6)
    latest_opts = {
        "content-type": "application/octet-stream",
        "content-encoding": "gzip",
        "upsert": "true",
        "cache-control": "public, max-age=1800",
    }
    copy_opts = {
        "content-type": "application/octet-stream",
        "upsert": "true",
        "cache-control": "public, max-age=1800",
    }
    sb.storage.from_("forecasts").upload(latest, gz, latest_opts)
    sb.storage.from_("forecasts").upload(copy, data, copy_opts)
    return latest


def prune_old_runs(keep_days: int = 7) -> int:
    """Borra corridas de más de keep_days: DB (cascade) + Storage runs/<id>/grid.json.
    Nunca toca latest/grid.json ni la última corrida ok.
    """
    if not supabase_configured():
        return 0
    sb = _client()
    latest_rows = (
        sb.table("runs")
        .select("id")
        .eq("status", "ok")
        .order("created_at", desc=True)
        .limit(1)
        .execute()
        .data
        or []
    )
    keep_id = latest_rows[0]["id"] if latest_rows else None
    cutoff = (datetime.now(timezone.utc) - timedelta(days=keep_days)).isoformat()
    old = sb.table("runs").select("id").lt("created_at", cutoff).execute().data or []
    deleted = 0
    for row in old:
        rid = row["id"]
        if keep_id and rid == keep_id:
            continue
        try:
            sb.storage.from_("forecasts").remove([f"{rid}/grid.json"])
        except Exception:  # noqa: BLE001
            pass
        # district_forecast y semaforos tienen ON DELETE CASCADE
        sb.table("runs").delete().eq("id", rid).execute()
        deleted += 1
    return deleted
