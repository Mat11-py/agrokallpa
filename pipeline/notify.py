"""Alertas de Telegram: avisos inmediatos tras corrida y resúmenes por hora_resumen."""

from __future__ import annotations

import json
import os
import re
import time
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any

import requests

from store import _client, supabase_configured

PERU = timezone(timedelta(hours=-5))
RANK = {"verde": 0, "amarillo": 1, "rojo": 2}
EMOJI = {"verde": "🟢", "amarillo": "🟡", "rojo": "🔴"}
S2_WORD = {"verde": "bajo", "amarillo": "vigilancia", "rojo": "riesgo alto"}
GROQ_SYSTEM = (
    "Redacta en español llano una alerta de máximo 6 líneas para un productor. "
    "Usa SOLO las cifras ya formateadas del JSON (como '12 °C' o '6 a. m.'), sin inventar números. "
    "No recomiendes productos, dosis ni fumigación. "
    "Empieza con el emoji del nivel más alto (🟢/🟡/🔴). "
    "Incluye la mínima, la hora, la racha de humedad y, si existen, "
    "las frases de cielo despejado y lluvia. "
    "Cierra solo con: 'Más info: agrokallpa.vercel.app'. "
    "No escribas 'Umbrales referenciales' ni 'Etiquetas:'."
)
NUMBER_RE = re.compile(r"-?\d+(?:[.,]\d+)?")
DISTRICTS_PATH = Path(__file__).resolve().parent / "config" / "districts.json"


def log(message: str) -> None:
    print(message, flush=True)


def highest_level(s1: str, s2: str) -> str:
    return s1 if RANK[s1] >= RANK[s2] else s2


def template_message(district_name: str, details: dict[str, Any]) -> str:
    s1 = details["s1"]
    s2 = details["s2"]
    top = highest_level(s1["level"], s2["level"])
    canopy = "" if s1.get("t_canopy") is None else f" (en las hojas {round(float(s1['t_canopy']))} °C)"
    lines = [
        f"{EMOJI[top]} AgroKallpa · {district_name} · {details['crop_name']}",
        (
            f"Helada: lo más frío {round(float(s1['t_min_2m']))} °C a las {s1['t_min_hour_pe']}"
            f"{canopy}. Viento: {str(s1['wind_label']).lower()}."
        ),
    ]
    if s1.get("clear_sky"):
        lines.append("Cielo despejado: más chance de helada radiativa.")
    lines.append(f"{s2['pathogen']}: {s2['streak_hours']} h seguidas de humedad alta ({S2_WORD[s2['level']]}).")
    if s2.get("rain_flag"):
        lines.append("Posible lluvia en las próximas 24 horas.")
    lines.append("Más info: agrokallpa.vercel.app")
    return "\n".join(lines)


def _collect_numbers(value: Any, out: list[float]) -> None:
    if isinstance(value, bool) or value is None:
        return
    if isinstance(value, (int, float)):
        out.append(float(value))
        return
    if isinstance(value, str):
        for match in NUMBER_RE.findall(value):
            out.append(float(match.replace(",", ".")))
        return
    if isinstance(value, dict):
        for item in value.values():
            _collect_numbers(item, out)
        return
    if isinstance(value, list):
        for item in value:
            _collect_numbers(item, out)


def validate_alert_text(text: str, details: dict[str, Any], top: str) -> bool:
    if not text or len(text) > 700:
        return False
    if len([line for line in text.strip().splitlines() if line.strip()]) > 6:
        return False
    if not text.strip().startswith(EMOJI[top]):
        return False
    if re.search(r"fumig|dosis|producto", text, re.I):
        return False
    allowed: list[float] = []
    _collect_numbers(details, allowed)
    found = [float(m.replace(",", ".")) for m in NUMBER_RE.findall(text)]
    return all(any(abs(ok - num) <= 0.05 for ok in allowed) for num in found)


def compose_alert(district_name: str, details: dict[str, Any]) -> tuple[str, str]:
    fallback = template_message(district_name, details)
    key = os.environ.get("GROQ_API_KEY")
    top = highest_level(details["s1"]["level"], details["s2"]["level"])
    if not key:
        return fallback, "plantilla"
    try:
        res = requests.post(
            "https://api.groq.com/openai/v1/chat/completions",
            headers={"Authorization": f"Bearer {key}", "Content-Type": "application/json"},
            json={
                "model": "openai/gpt-oss-120b",
                "temperature": 0.2,
                "messages": [
                    {"role": "system", "content": GROQ_SYSTEM},
                    {
                        "role": "user",
                        "content": json.dumps(
                            {"distrito": district_name, "nivel_mas_alto": top, **details},
                            ensure_ascii=False,
                        ),
                    },
                ],
            },
            timeout=8,
        )
        if res.status_code != 200:
            return fallback, "plantilla"
        text = (((res.json().get("choices") or [{}])[0].get("message") or {}).get("content") or "").strip()
        if not validate_alert_text(text, details, top):
            return fallback, "plantilla"
        return text, "groq"
    except requests.RequestException:
        return fallback, "plantilla"


def _send(token: str, chat_id: int, text: str) -> None:
    url = f"https://api.telegram.org/bot{token}/sendMessage"
    for attempt in range(4):
        res = requests.post(url, json={"chat_id": chat_id, "text": text}, timeout=20)
        if res.status_code == 429:
            wait = int((res.json().get("parameters") or {}).get("retry_after") or 1)
            time.sleep(wait)
            continue
        if res.status_code >= 500 and attempt < 3:
            time.sleep(1 + attempt)
            continue
        res.raise_for_status()
        return
    raise RuntimeError("Telegram no aceptó el mensaje después de reintentos.")


def _levels_up(prev: dict[str, Any] | None, s1: str, s2: str) -> bool:
    if not prev:
        return False
    return RANK[s1] > RANK.get(str(prev.get("s1")), -1) or RANK[s2] > RANK.get(str(prev.get("s2")), -1)


def _district_names() -> dict[str, str]:
    return {row["id"]: row["name"] for row in json.loads(DISTRICTS_PATH.read_text(encoding="utf-8"))}


def _latest_ok_run(sb: Any) -> dict[str, Any] | None:
    rows = (
        sb.table("runs")
        .select("id, created_at")
        .eq("status", "ok")
        .order("created_at", desc=True)
        .limit(1)
        .execute()
        .data
        or []
    )
    return rows[0] if rows else None


def _prefs_map(sb: Any) -> dict[tuple[int, str, str], dict[str, Any]]:
    """Mapa (chat_id, district_id, crop_id) -> prefs; default si no hay fila."""
    out: dict[tuple[int, str, str], dict[str, Any]] = {}
    farms = sb.table("farms").select("id, telegram_id, district_id, crop_id").execute().data or []
    prefs_rows = sb.table("alert_prefs").select("*").execute().data or []
    by_farm = {p["farm_id"]: p for p in prefs_rows}
    for farm in farms:
        pref = by_farm.get(farm["id"]) or {}
        out[(int(farm["telegram_id"]), farm["district_id"], farm["crop_id"])] = {
            "hora_resumen": pref.get("hora_resumen") or "18:00",
            "inmediato": True if pref.get("inmediato") is None else bool(pref.get("inmediato")),
            "mode": pref.get("mode") or "recomendado",
            "helada_umbral_c": pref.get("helada_umbral_c"),
        }
    return out


def _default_pref() -> dict[str, Any]:
    return {"hora_resumen": "18:00", "inmediato": True, "mode": "recomendado", "helada_umbral_c": None}


def notify_after_run(run_id: str, now_utc: datetime | None = None) -> None:
    """Solo avisos inmediatos cuando el semáforo sube (respeta alert_prefs.inmediato)."""
    token = os.environ.get("TELEGRAM_BOT_TOKEN")
    if not token or not supabase_configured():
        log("notify: sin token de Telegram o sin Supabase; no se envían alertas.")
        return

    now = now_utc or datetime.now(timezone.utc)
    sb = _client()
    districts = _district_names()
    prefs = _prefs_map(sb)
    sem_rows = sb.table("semaforos").select("district_id, crop_id, s1_level, s2_level, details").eq("run_id", run_id).execute().data or []
    by_key = {(r["district_id"], r["crop_id"]): r for r in sem_rows}
    subs = sb.table("subscriptions").select("*").eq("active", True).execute().data or []

    sent = 0
    for sub in subs:
        key = (sub["district_id"], sub["crop_id"])
        sem = by_key.get(key)
        if not sem:
            continue
        pref = prefs.get((int(sub["chat_id"]), sub["district_id"], sub["crop_id"]), _default_pref())
        if not pref["inmediato"]:
            continue
        details = sem["details"]
        prev = sub.get("last_levels") or {}
        last_alert = sub.get("last_alert_at")
        recent = False
        if last_alert:
            stamp = datetime.fromisoformat(str(last_alert).replace("Z", "+00:00"))
            recent = now - stamp < timedelta(hours=12)
        rose = _levels_up(prev if prev else None, sem["s1_level"], sem["s2_level"])
        if not rose or (recent and prev.get("s1") == sem["s1_level"] and prev.get("s2") == sem["s2_level"]):
            next_levels = {"s1": sem["s1_level"], "s2": sem["s2_level"], "daily_on": prev.get("daily_on")}
            sb.table("subscriptions").update({"last_levels": next_levels}).eq("chat_id", sub["chat_id"]).eq(
                "district_id", sub["district_id"]
            ).eq("crop_id", sub["crop_id"]).execute()
            continue
        text, source = compose_alert(districts.get(sub["district_id"], sub["district_id"]), details)
        _send(token, int(sub["chat_id"]), "El semáforo subió de nivel.\n" + text)
        sent += 1
        time.sleep(0.05)
        log(f"notify: aviso chat={sub['chat_id']} {key} via {source}")
        next_levels = {
            "s1": sem["s1_level"],
            "s2": sem["s2_level"],
            "daily_on": prev.get("daily_on"),
        }
        sb.table("subscriptions").update(
            {"last_levels": next_levels, "last_alert_at": now.isoformat()}
        ).eq("chat_id", sub["chat_id"]).eq("district_id", sub["district_id"]).eq("crop_id", sub["crop_id"]).execute()
    log(f"notify: {sent} avisos inmediatos")


def notify_hourly(now_utc: datetime | None = None) -> None:
    """Resúmenes diarios a la hora_resumen elegida (hora Perú)."""
    token = os.environ.get("TELEGRAM_BOT_TOKEN")
    if not token or not supabase_configured():
        log("notify_hourly: sin token o Supabase.")
        return

    now = now_utc or datetime.now(timezone.utc)
    peru = now.astimezone(PERU)
    hour_label = f"{peru.hour:02d}:00"
    today = peru.date().isoformat()

    sb = _client()
    run = _latest_ok_run(sb)
    if not run:
        log("notify_hourly: no hay corrida ok.")
        return

    districts = _district_names()
    prefs = _prefs_map(sb)
    sem_rows = (
        sb.table("semaforos")
        .select("district_id, crop_id, s1_level, s2_level, details")
        .eq("run_id", run["id"])
        .execute()
        .data
        or []
    )
    by_key = {(r["district_id"], r["crop_id"]): r for r in sem_rows}
    subs = sb.table("subscriptions").select("*").eq("active", True).execute().data or []

    sent = 0
    for sub in subs:
        pref = prefs.get((int(sub["chat_id"]), sub["district_id"], sub["crop_id"]), _default_pref())
        if pref["hora_resumen"] != hour_label:
            continue
        key = (sub["district_id"], sub["crop_id"])
        sem = by_key.get(key)
        if not sem:
            continue
        prev = sub.get("last_levels") or {}
        if prev.get("daily_on") == today:
            continue
        text, source = compose_alert(districts.get(sub["district_id"], sub["district_id"]), sem["details"])
        _send(token, int(sub["chat_id"]), "Resumen del día.\n" + text)
        sent += 1
        time.sleep(0.05)
        log(f"notify_hourly: resumen chat={sub['chat_id']} {key} hora={hour_label} via {source}")
        next_levels = {
            "s1": sem["s1_level"],
            "s2": sem["s2_level"],
            "daily_on": today,
        }
        sb.table("subscriptions").update(
            {"last_levels": next_levels, "last_alert_at": now.isoformat()}
        ).eq("chat_id", sub["chat_id"]).eq("district_id", sub["district_id"]).eq("crop_id", sub["crop_id"]).execute()
    log(f"notify_hourly: {sent} resúmenes a las {hour_label}")


if __name__ == "__main__":
    notify_hourly()
