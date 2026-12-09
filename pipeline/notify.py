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
S2_WORD = {"verde": "Sin riesgo", "amarillo": "Atento", "rojo": "Peligro"}
RECOVERY_MINUTES = 90
DEFAULT_LLUVIA_UMBRAL = 50.0
DEFAULT_VIENTO_UMBRAL = 7.0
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
NBSP = "\u00a0"
MINUS = "\u2212"
NUMBER_RE = re.compile(r"[-\u2212]?\d+(?:[.,]\d+)?")
DISTRICTS_PATH = Path(__file__).resolve().parent / "config" / "districts.json"


def log(message: str) -> None:
    print(message, flush=True)


def highest_level(s1: str, s2: str) -> str:
    return s1 if RANK[s1] >= RANK[s2] else s2


def format_temp_c(value: float) -> str:
    n = round(float(value))
    if n < 0:
        return f"{MINUS}{abs(n)}{NBSP}°C"
    return f"{n}{NBSP}°C"


def format_hour_ampm(hhmm: str) -> str:
    """Misma forma que la web: '5 a. m.' / '6:30 p. m.'."""
    text = str(hhmm).strip()
    m = re.fullmatch(r"(\d{1,2}):(\d{2})", text)
    if m:
        hour, minute = int(m.group(1)), int(m.group(2))
    elif re.fullmatch(r"\d{1,2}", text):
        hour, minute = int(text), 0
    else:
        return text
    hour = hour % 24
    suffix = "a. m." if hour < 12 else "p. m."
    hour12 = hour % 12 or 12
    if minute == 0:
        return f"{hour12}{NBSP}{suffix}"
    return f"{hour12}:{minute:02d}{NBSP}{suffix}"


def format_hours_seguidas(n: int | float) -> str:
    v = int(round(float(n)))
    if v == 1:
        return f"1{NBSP}hora seguida"
    return f"{v}{NBSP}horas seguidas"


def _nicknames_map(sb: Any) -> dict[int, str]:
    rows = sb.table("profiles").select("telegram_id, nickname").execute().data or []
    out: dict[int, str] = {}
    for row in rows:
        nick = str(row.get("nickname") or "").strip()
        if nick:
            out[int(row["telegram_id"])] = nick
    return out


def _with_greeting(text: str, nickname: str | None) -> str:
    nick = (nickname or "").strip()
    if not nick:
        return text
    return f"Hola, {nick}.\n{text}"


def template_message(
    district_name: str,
    details: dict[str, Any],
    *,
    district_id: str | None = None,
    crop_id: str | None = None,
    tipos: set[str] | None = None,
    nickname: str | None = None,
) -> str:
    """Plantilla fija de Telegram. `tipos` filtra líneas (recomendado = helada+hongo)."""
    s1 = details["s1"]
    s2 = details["s2"]
    top = highest_level(s1["level"], s2["level"])
    want = tipos if tipos is not None else {"helada", "hongo"}
    phrase = (
        "todo tranquilo por ahora"
        if top == "verde"
        else "hay que estar atento esta noche"
        if top == "amarillo"
        else "protege tu cultivo esta tarde"
    )
    canopy = "" if s1.get("t_canopy") is None else f" (hojas {format_temp_c(float(s1['t_canopy']))})"
    nick = (nickname or "").strip()
    lines = [
        *([f"Hola, {nick}."] if nick else []),
        f"🌱 AgroKallpa · {district_name} · {details['crop_name']}",
        f"{EMOJI[top]} {S2_WORD[top]}: {phrase}",
        "",
    ]
    if "helada" in want:
        lines.append(
            f"❄️ Helada: {S2_WORD[s1['level']]} — lo más frío {format_temp_c(float(s1['t_min_2m']))}"
            f" a las {format_hour_ampm(str(s1['t_min_hour_pe']))}{canopy}"
        )
    if "hongo" in want:
        lines.append(
            f"🍄 {s2['pathogen']}: {S2_WORD[s2['level']]} — {format_hours_seguidas(s2['streak_hours'])} de humedad"
        )
    if s2.get("rain_flag") and "lluvia" in want:
        lines.append("🌧️ Lluvia: posible en las próximas 24 horas")
    d = district_id or ""
    c = crop_id or ""
    lines.append("")
    lines.append(f"Ver detalle: agrokallpa.vercel.app/?d={d}&c={c}" if d and c else "Ver detalle: agrokallpa.vercel.app")
    return "\n".join(lines)


def _collect_numbers(value: Any, out: list[float]) -> None:
    if isinstance(value, bool) or value is None:
        return
    if isinstance(value, (int, float)):
        out.append(float(value))
        return
    if isinstance(value, str):
        for match in NUMBER_RE.findall(value):
            out.append(float(match.replace(MINUS, "-").replace(",", ".")))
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
    if len([line for line in text.strip().splitlines() if line.strip()]) > 8:
        return False
    stripped = text.strip()
    if not (stripped.startswith(EMOJI[top]) or stripped.startswith("🌱")):
        return False
    if re.search(r"fumig|dosis|producto", text, re.I):
        return False
    allowed: list[float] = []
    _collect_numbers(details, allowed)
    found = [float(m.replace(MINUS, "-").replace(",", ".")) for m in NUMBER_RE.findall(text)]
    return all(any(abs(ok - num) <= 0.05 for ok in allowed) for num in found)


def compose_alert(
    district_name: str,
    details: dict[str, Any],
    *,
    district_id: str | None = None,
    crop_id: str | None = None,
    tipos: set[str] | None = None,
    nickname: str | None = None,
) -> tuple[str, str]:
    fallback = template_message(
        district_name,
        details,
        district_id=district_id,
        crop_id=crop_id,
        tipos=tipos,
        nickname=nickname,
    )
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


def _hora_to_minutes(hhmm: str) -> int:
    h, m = hhmm.split(":")
    return int(h) * 60 + int(m)


def resumen_due(
    hora: str,
    peru: datetime,
    *,
    recovery_minutes: int = RECOVERY_MINUTES,
) -> bool:
    """hora_resumen ya pasó hoy y el atraso es ≤ recovery_minutes (ventana de recuperación)."""
    target = _hora_to_minutes(hora)
    now_m = peru.hour * 60 + peru.minute
    if now_m < target:
        return False
    return (now_m - target) <= recovery_minutes


def _tipo_umbral(pref: dict[str, Any], tipo: str) -> float | None:
    defaults = {"lluvia": DEFAULT_LLUVIA_UMBRAL, "viento": DEFAULT_VIENTO_UMBRAL}
    for r in _rules_obj(pref).get("rules") or []:
        if str(r.get("tipo")) == tipo and r.get("umbral") is not None:
            return float(r["umbral"])
    return defaults.get(tipo)


def _lluvia_level(peak_pct: float, umbral: float) -> str:
    peligro = 70.0 if umbral <= 70 else umbral
    if peak_pct >= peligro:
        return "rojo"
    if peak_pct >= umbral:
        return "amarillo"
    return "verde"


def _viento_level(avg_ms: float, umbral: float) -> str:
    peligro = 7.0 if umbral <= 7 else umbral
    if avg_ms >= peligro:
        return "rojo"
    if avg_ms >= umbral:
        return "amarillo"
    return "verde"


def _peak_rain_pct(hours: list[dict[str, Any]]) -> float:
    vals = [float(h["precip_prob"]) for h in hours if h.get("precip_prob") is not None]
    return max(vals) if vals else 0.0


def _avg_wind_ms(hours: list[dict[str, Any]]) -> float:
    speeds: list[float] = []
    for h in hours:
        u, v = h.get("u"), h.get("v")
        if u is None or v is None:
            continue
        speeds.append((float(u) ** 2 + float(v) ** 2) ** 0.5)
    return sum(speeds) / len(speeds) if speeds else 0.0


def _metric_rose(prev: dict[str, Any] | None, key: str, level: str) -> bool:
    if not prev or prev.get(key) is None:
        return True
    return RANK[level] > RANK.get(str(prev.get(key)), -1)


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
            "rules_json": pref.get("rules_json"),
        }
    return out


def _default_pref() -> dict[str, Any]:
    return {
        "hora_resumen": "18:00",
        "inmediato": True,
        "mode": "recomendado",
        "helada_umbral_c": None,
        "rules_json": None,
    }


def _rules_obj(pref: dict[str, Any]) -> dict[str, Any]:
    rules = pref.get("rules_json")
    return rules if isinstance(rules, dict) else {}


def _wanted_tipos(pref: dict[str, Any]) -> set[str]:
    rows = _rules_obj(pref).get("rules")
    if not rows:
        return {"helada", "hongo"}
    return {str(r.get("tipo")) for r in rows if r.get("tipo")}


def _wants_tipo(pref: dict[str, Any], tipo: str) -> bool:
    return tipo in _wanted_tipos(pref)


def _avisar_rank(pref: dict[str, Any], tipo: str) -> int:
    """Mínimo RANK para avisar ese tipo (atento=1, peligro=2)."""
    rows = _rules_obj(pref).get("rules") or []
    for r in rows:
        if str(r.get("tipo")) == tipo:
            return 2 if str(r.get("avisar_desde")) == "peligro" else 1
    return 1


def _level_triggers(pref: dict[str, Any], tipo: str, level: str) -> bool:
    if not _wants_tipo(pref, tipo):
        return False
    return RANK.get(level, 0) >= _avisar_rank(pref, tipo)


def _pref_inmediato(pref: dict[str, Any]) -> bool:
    rules = _rules_obj(pref)
    if "inmediato" in rules:
        return bool(rules["inmediato"])
    return bool(pref.get("inmediato", True))


def _normalize_hora_slot(raw: str) -> str:
    """Acepta '18', '18:00', '18:30' y redondea a :00/:30 entre 05:00 y 21:00."""
    text = (raw or "").strip()
    if re.fullmatch(r"\d{2}", text):
        text = f"{text}:00"
    m = re.fullmatch(r"(\d{1,2}):(\d{2})", text)
    if not m:
        return "18:00"
    minutes = int(m.group(1)) * 60 + int(m.group(2))
    minutes = max(5 * 60, min(21 * 60, minutes))
    slot = int(round(minutes / 30) * 30)
    slot = max(5 * 60, min(21 * 60, slot))
    return f"{slot // 60:02d}:{'00' if slot % 60 == 0 else '30'}"


def _pref_hora_resumen(pref: dict[str, Any]) -> str | None:
    """None = no enviar resumen (resumen.activo false)."""
    rules = _rules_obj(pref)
    resumen = rules.get("resumen") if isinstance(rules.get("resumen"), dict) else None
    if resumen is not None:
        if not resumen.get("activo", True):
            return None
        return _normalize_hora_slot(str(resumen.get("hora") or "18:00"))
    return _normalize_hora_slot(str(pref.get("hora_resumen") or "18:00"))


def _resumen_solo_si_riesgo(pref: dict[str, Any]) -> bool:
    resumen = _rules_obj(pref).get("resumen")
    if isinstance(resumen, dict):
        return bool(resumen.get("solo_si_riesgo"))
    return False


def _has_alert_risk(
    pref: dict[str, Any],
    s1: str,
    s2: str,
    lluvia_level: str = "verde",
    viento_level: str = "verde",
) -> bool:
    """True si algún tipo activo está en Atento o Peligro."""
    want = _wanted_tipos(pref)
    if "helada" in want and RANK.get(s1, 0) > 0:
        return True
    if "hongo" in want and RANK.get(s2, 0) > 0:
        return True
    if "lluvia" in want and RANK.get(lluvia_level, 0) > 0:
        return True
    if "viento" in want and RANK.get(viento_level, 0) > 0:
        return True
    return False


def _parse_hhmm(raw: str | None) -> int | None:
    if not raw:
        return None
    m = re.fullmatch(r"(\d{1,2}):(\d{2})", str(raw).strip())
    if not m:
        return None
    return int(m.group(1)) * 60 + int(m.group(2))


def in_silence_window(peru: datetime, desde: str | None, hasta: str | None) -> bool:
    """True si la hora Perú está en [desde, hasta) (soporta cruce de medianoche)."""
    a = _parse_hhmm(desde)
    b = _parse_hhmm(hasta)
    if a is None or b is None:
        return False
    now_m = peru.hour * 60 + peru.minute
    if a == b:
        return False
    if a < b:
        return a <= now_m < b
    return now_m >= a or now_m < b


def _pref_silence(pref: dict[str, Any]) -> tuple[str | None, str | None]:
    rules = _rules_obj(pref)
    return (
        rules.get("silencio_desde") if isinstance(rules.get("silencio_desde"), str) else None,
        rules.get("silencio_hasta") if isinstance(rules.get("silencio_hasta"), str) else None,
    )


def _peligro_siempre(pref: dict[str, Any]) -> bool:
    rules = _rules_obj(pref)
    if "peligro_siempre" in rules:
        return bool(rules["peligro_siempre"])
    return True


def _any_peligro(
    helada_ok: bool,
    hongo_ok: bool,
    lluvia_ok: bool,
    viento_ok: bool,
    s1: str,
    s2: str,
    lluvia_level: str,
    viento_level: str,
) -> bool:
    if helada_ok and s1 == "rojo":
        return True
    if hongo_ok and s2 == "rojo":
        return True
    if lluvia_ok and lluvia_level == "rojo":
        return True
    if viento_ok and viento_level == "rojo":
        return True
    return False


def notify_after_run(run_id: str, now_utc: datetime | None = None) -> None:
    """Avisos inmediatos cuando helada/hongo/lluvia/viento alcanzan umbral (respeta inmediato)."""
    token = os.environ.get("TELEGRAM_BOT_TOKEN")
    if not token or not supabase_configured():
        log("notify: sin token de Telegram o sin Supabase; no se envían alertas.")
        return

    now = now_utc or datetime.now(timezone.utc)
    sb = _client()
    districts = _district_names()
    prefs = _prefs_map(sb)
    nicks = _nicknames_map(sb)
    sem_rows = sb.table("semaforos").select("district_id, crop_id, s1_level, s2_level, details").eq("run_id", run_id).execute().data or []
    by_key = {(r["district_id"], r["crop_id"]): r for r in sem_rows}
    fc_rows = (
        sb.table("district_forecast")
        .select("district_id, precip_prob, u, v")
        .eq("run_id", run_id)
        .execute()
        .data
        or []
    )
    hours_by_district: dict[str, list[dict[str, Any]]] = {}
    for row in fc_rows:
        hours_by_district.setdefault(row["district_id"], []).append(row)
    subs = sb.table("subscriptions").select("*").eq("active", True).execute().data or []

    sent = 0
    for sub in subs:
        key = (sub["district_id"], sub["crop_id"])
        sem = by_key.get(key)
        if not sem:
            continue
        pref = prefs.get((int(sub["chat_id"]), sub["district_id"], sub["crop_id"]), _default_pref())
        if not _pref_inmediato(pref):
            continue
        details = sem["details"]
        prev = sub.get("last_levels") or {}
        is_first = not prev or (prev.get("s1") is None and prev.get("s2") is None)
        hours = hours_by_district.get(sub["district_id"], [])
        lluvia_umbral = _tipo_umbral(pref, "lluvia") or DEFAULT_LLUVIA_UMBRAL
        viento_umbral = _tipo_umbral(pref, "viento") or DEFAULT_VIENTO_UMBRAL
        lluvia_level = _lluvia_level(_peak_rain_pct(hours), lluvia_umbral)
        viento_level = _viento_level(_avg_wind_ms(hours), viento_umbral)

        last_alert = sub.get("last_alert_at")
        recent = False
        if last_alert:
            stamp = datetime.fromisoformat(str(last_alert).replace("Z", "+00:00"))
            recent = now - stamp < timedelta(hours=12)

        helada_ok = _level_triggers(pref, "helada", sem["s1_level"]) and (
            is_first or RANK[sem["s1_level"]] > RANK.get(str(prev.get("s1")), -1)
        )
        hongo_ok = _level_triggers(pref, "hongo", sem["s2_level"]) and (
            is_first or RANK[sem["s2_level"]] > RANK.get(str(prev.get("s2")), -1)
        )
        lluvia_ok = _level_triggers(pref, "lluvia", lluvia_level) and _metric_rose(
            None if is_first else prev, "lluvia", lluvia_level
        )
        viento_ok = _level_triggers(pref, "viento", viento_level) and _metric_rose(
            None if is_first else prev, "viento", viento_level
        )
        any_fire = helada_ok or hongo_ok or lluvia_ok or viento_ok
        same_levels = (
            prev.get("s1") == sem["s1_level"]
            and prev.get("s2") == sem["s2_level"]
            and prev.get("lluvia") == lluvia_level
            and prev.get("viento") == viento_level
        )
        next_levels = {
            "s1": sem["s1_level"],
            "s2": sem["s2_level"],
            "lluvia": lluvia_level,
            "viento": viento_level,
            "daily_on": prev.get("daily_on"),
        }
        if not any_fire or (recent and same_levels):
            sb.table("subscriptions").update({"last_levels": next_levels}).eq("chat_id", sub["chat_id"]).eq(
                "district_id", sub["district_id"]
            ).eq("crop_id", sub["crop_id"]).execute()
            continue
        peru = now.astimezone(PERU)
        silencio_desde, silencio_hasta = _pref_silence(pref)
        if in_silence_window(peru, silencio_desde, silencio_hasta):
            allow_peligro = _peligro_siempre(pref) and _any_peligro(
                helada_ok,
                hongo_ok,
                lluvia_ok,
                viento_ok,
                sem["s1_level"],
                sem["s2_level"],
                lluvia_level,
                viento_level,
            )
            if not allow_peligro:
                sb.table("subscriptions").update({"last_levels": next_levels}).eq("chat_id", sub["chat_id"]).eq(
                    "district_id", sub["district_id"]
                ).eq("crop_id", sub["crop_id"]).execute()
                continue
        nick = nicks.get(int(sub["chat_id"]))
        text, source = compose_alert(
            districts.get(sub["district_id"], sub["district_id"]),
            details,
            district_id=sub["district_id"],
            crop_id=sub["crop_id"],
            tipos=_wanted_tipos(pref),
        )
        _send(token, int(sub["chat_id"]), _with_greeting("El semáforo subió de nivel.\n" + text, nick))
        sent += 1
        time.sleep(0.05)
        log(f"notify: aviso chat={sub['chat_id']} {key} via {source}")
        sb.table("subscriptions").update(
            {"last_levels": next_levels, "last_alert_at": now.isoformat()}
        ).eq("chat_id", sub["chat_id"]).eq("district_id", sub["district_id"]).eq("crop_id", sub["crop_id"]).execute()
    log(f"notify: {sent} avisos inmediatos")


def notify_hourly(now_utc: datetime | None = None) -> None:
    """Resúmenes diarios: ventana de recuperación ≤90 min tras hora_resumen (hora Perú)."""
    token = os.environ.get("TELEGRAM_BOT_TOKEN")
    if not token or not supabase_configured():
        log("notify_hourly: sin token o Supabase.")
        return

    now = now_utc or datetime.now(timezone.utc)
    peru = now.astimezone(PERU)
    today = peru.date().isoformat()

    sb = _client()
    run = _latest_ok_run(sb)
    if not run:
        log("notify_hourly: no hay corrida ok.")
        return

    districts = _district_names()
    prefs = _prefs_map(sb)
    nicks = _nicknames_map(sb)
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
        hora = _pref_hora_resumen(pref)
        if hora is None or not resumen_due(hora, peru):
            continue
        key = (sub["district_id"], sub["crop_id"])
        sem = by_key.get(key)
        if not sem:
            continue
        prev = sub.get("last_levels") or {}
        if prev.get("daily_on") == today:
            continue
        if _resumen_solo_si_riesgo(pref) and not _has_alert_risk(
            pref, sem["s1_level"], sem["s2_level"]
        ):
            # Sin riesgo: no enviar; no marcar daily_on para reintentar si aparece riesgo en la ventana.
            continue
        nick = nicks.get(int(sub["chat_id"]))
        text, source = compose_alert(
            districts.get(sub["district_id"], sub["district_id"]),
            sem["details"],
            district_id=sub["district_id"],
            crop_id=sub["crop_id"],
            tipos=_wanted_tipos(pref),
        )
        _send(token, int(sub["chat_id"]), _with_greeting("Resumen del día.\n" + text, nick))
        sent += 1
        time.sleep(0.05)
        log(f"notify_hourly: resumen chat={sub['chat_id']} {key} hora={hora} via {source}")
        next_levels = {
            "s1": sem["s1_level"],
            "s2": sem["s2_level"],
            "lluvia": prev.get("lluvia"),
            "viento": prev.get("viento"),
            "daily_on": today,
        }
        sb.table("subscriptions").update(
            {"last_levels": next_levels, "last_alert_at": now.isoformat()}
        ).eq("chat_id", sub["chat_id"]).eq("district_id", sub["district_id"]).eq("crop_id", sub["crop_id"]).execute()
    log(f"notify_hourly: {sent} resúmenes (ventana ≤{RECOVERY_MINUTES} min)")


if __name__ == "__main__":
    notify_hourly()
