"""Persistencia en Supabase. Si faltan credenciales, solo escribe artefactos locales."""

from __future__ import annotations

import os
from datetime import datetime, timezone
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
    opts = {"content-type": "application/octet-stream", "upsert": "true", "cache-control": "60"}
    sb.storage.from_("forecasts").upload(latest, data, opts)
    sb.storage.from_("forecasts").upload(copy, data, opts)
    return latest
