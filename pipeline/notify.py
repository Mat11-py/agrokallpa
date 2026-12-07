"""Alertas de Telegram después de una corrida ok. Groq con plantilla de respaldo."""

from __future__ import annotations

import json
import os
import re
import time
from datetime import datetime, timedelta, timezone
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


def notify_after_run(run_id: str, now_utc: datetime | None = None) -> None:
    token = os.environ.get("TELEGRAM_BOT_TOKEN")
    if not token or not supabase_configured():
        log("notify: sin token de Telegram o sin Supabase; no se envían alertas.")
        return

    now = now_utc or datetime.now(timezone.utc)
    peru = now.astimezone(PERU)
    daily = 16 <= peru.hour <= 19
    today = peru.date().isoformat()

    sb = _client()
    districts = {
        row["id"]: row["name"]
        for row in json.loads((__import__("pathlib").Path(__file__).resolve().parent / "config" / "districts.json").read_text(encoding="utf-8"))
    }
    sem_rows = sb.table("semaforos").select("district_id, crop_id, s1_level, s2_level, details").eq("run_id", run_id).execute().data or []
    by_key = {(r["district_id"], r["crop_id"]): r for r in sem_rows}
    subs = sb.table("subscriptions").select("*").eq("active", True).execute().data or []

    sent = 0
    for sub in subs:
        key = (sub["district_id"], sub["crop_id"])
        sem = by_key.get(key)
        if not sem:
            continue
        details = sem["details"]
        prev = sub.get("last_levels") or {}
        last_alert = sub.get("last_alert_at")
        recent = False
        if last_alert:
            stamp = datetime.fromisoformat(str(last_alert).replace("Z", "+00:00"))
            recent = now - stamp < timedelta(hours=12)
        rose = _levels_up(prev if prev else None, sem["s1_level"], sem["s2_level"])
        already_daily = prev.get("daily_on") == today
        kind = None
        if rose and not (recent and prev.get("s1") == sem["s1_level"] and prev.get("s2") == sem["s2_level"]):
            kind = "aviso"
        elif daily and not already_daily:
            kind = "resumen"
        text, source = compose_alert(districts.get(sub["district_id"], sub["district_id"]), details)
        if kind:
            prefix = "Resumen del día.\n" if kind == "resumen" else "El semáforo subió de nivel.\n"
            _send(token, int(sub["chat_id"]), prefix + text)
            sent += 1
            time.sleep(0.05)
            log(f"notify: {kind} chat={sub['chat_id']} {key} via {source}")
        next_levels = {
            "s1": sem["s1_level"],
            "s2": sem["s2_level"],
            "daily_on": today if (daily and not already_daily) or already_daily else prev.get("daily_on"),
        }
        update: dict[str, Any] = {"last_levels": next_levels}
        if kind:
            update["last_alert_at"] = now.isoformat()
        sb.table("subscriptions").update(update).eq("chat_id", sub["chat_id"]).eq("district_id", sub["district_id"]).eq(
            "crop_id", sub["crop_id"]
        ).execute()
    log(f"notify: {sent} mensajes")
