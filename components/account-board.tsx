"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useFarm } from "@/components/farm-provider";
import { getCrop, type CropId } from "@/lib/crops";
import { getDistrict } from "@/lib/districts";
import { templateMessage } from "@/lib/message";
import { writeFarmSelection } from "@/lib/farm-storage";

const HOURS = [
  { id: "17:00", label: "5 p. m." },
  { id: "18:00", label: "6 p. m." },
  { id: "19:00", label: "7 p. m." },
  { id: "20:00", label: "8 p. m." },
];

const BOT = process.env.NEXT_PUBLIC_TELEGRAM_BOT_USERNAME || "AgroKallpaBot";

type AccountPrefs = {
  nickname: string;
  mode: "recomendado" | "personalizado";
  helada: number;
  hora: string;
  inmediato: boolean;
  linked: boolean;
};

function recommendedFrost(cropId: string) {
  if (cropId === "palta") return 7;
  return 0;
}

function emptyPrefs(cropId: string): AccountPrefs {
  return {
    nickname: "",
    mode: "recomendado",
    helada: recommendedFrost(cropId),
    hora: "18:00",
    inmediato: true,
    linked: false,
  };
}

function isDesktopConnect() {
  if (typeof window === "undefined") return false;
  return window.matchMedia("(pointer: fine)").matches && window.innerWidth >= 1024;
}

declare global {
  interface Window {
    onTelegramAuth?: (user: Record<string, string | number>) => void;
  }
}

export function AccountBoard() {
  const { districtId, cropId, bundle, setFarm } = useFarm();
  const district = getDistrict(districtId);
  const crop = getCrop(cropId);
  const semaforo = bundle.semaforos.find((row) => row.district_id === district.id && row.crop_id === crop.id);
  const [prefs, setPrefs] = useState<AccountPrefs>(() => emptyPrefs(crop.id));
  const [status, setStatus] = useState("");
  const [saving, setSaving] = useState(false);
  const [linking, setLinking] = useState(false);
  const [preview, setPreview] = useState("");
  const [desktop, setDesktop] = useState<boolean | null>(null);
  const [widgetState, setWidgetState] = useState<"off" | "loading" | "ready" | "failed">("off");
  const widgetRef = useRef<HTMLDivElement>(null);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pollTimer = useRef<ReturnType<typeof setInterval> | null>(null);
  const hydrated = useRef(false);
  const prefsRef = useRef(prefs);
  prefsRef.current = prefs;

  const recommended = recommendedFrost(crop.id);
  const lateWarn = prefs.mode === "personalizado" && prefs.helada < recommended - 1;

  useEffect(() => {
    function sync() {
      setDesktop(isDesktopConnect());
    }
    sync();
    window.addEventListener("resize", sync);
    return () => window.removeEventListener("resize", sync);
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/account")
      .then((res) => res.json())
      .then((json: {
        linked?: boolean;
        account?: {
          nickname: string | null;
          farm: { districtId: string; cropId: string } | null;
          prefs: { mode: "recomendado" | "personalizado"; helada: number | null; hora: string; inmediato: boolean } | null;
        };
      }) => {
        if (cancelled) return;
        if (json.linked && json.account) {
          const farm = json.account.farm;
          const p = json.account.prefs;
          if (farm) {
            setFarm(farm.districtId, farm.cropId as CropId);
            writeFarmSelection({ districtId: farm.districtId, cropId: farm.cropId as CropId });
          }
          setPrefs({
            nickname: json.account.nickname || "",
            mode: p?.mode || "recomendado",
            helada: p?.helada ?? recommendedFrost(farm?.cropId || crop.id),
            hora: p?.hora || "18:00",
            inmediato: p?.inmediato !== false,
            linked: true,
          });
        } else {
          setPrefs(emptyPrefs(crop.id));
        }
        hydrated.current = true;
      })
      .catch(() => {
        hydrated.current = true;
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!semaforo) return;
    setPreview(templateMessage(district.name, semaforo.details));
    const ctrl = new AbortController();
    fetch(`/api/preview?d=${district.id}&c=${crop.id}`, { signal: ctrl.signal })
      .then((res) => (res.ok ? res.json() : null))
      .then((json: { text?: string } | null) => {
        if (json?.text) setPreview(json.text);
      })
      .catch(() => undefined);
    return () => ctrl.abort();
  }, [crop.id, district.id, district.name, semaforo]);

  useEffect(() => {
    if (!hydrated.current || !prefs.linked) return;
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => {
      setSaving(true);
      fetch("/api/account", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          nickname: prefs.nickname,
          districtId: district.id,
          cropId: crop.id,
          mode: prefs.mode,
          helada: prefs.helada,
          hora: prefs.hora,
          inmediato: prefs.inmediato,
        }),
      })
        .then((res) => res.json())
        .then((json: { error?: string }) => {
          if (json.error) setStatus(json.error);
          else setStatus("Guardado.");
        })
        .catch(() => setStatus("No se pudo guardar."))
        .finally(() => setSaving(false));
    }, 600);
    return () => {
      if (saveTimer.current) clearTimeout(saveTimer.current);
    };
  }, [prefs, district.id, crop.id]);

  useEffect(() => {
    if (prefs.linked || desktop !== true) {
      setWidgetState("off");
      return;
    }
    const host = widgetRef.current;
    if (!host) return;
    host.innerHTML = "";
    setWidgetState("loading");

    window.onTelegramAuth = (user) => {
      const current = prefsRef.current;
      const payload: Record<string, string | number> = { ...user };
      payload.districtId = district.id;
      payload.cropId = crop.id;
      payload.nickname = current.nickname || String(user.first_name || "");
      payload.mode = current.mode;
      payload.helada = current.helada;
      payload.hora = current.hora;
      payload.inmediato = current.inmediato ? "true" : "false";
      fetch("/api/account/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      })
        .then((res) => res.json())
        .then((json: { linked?: boolean; account?: { nickname: string | null } }) => {
          if (!json.linked) {
            setWidgetState("failed");
            return;
          }
          setPrefs((p) => ({
            ...p,
            linked: true,
            nickname: p.nickname || json.account?.nickname || String(user.first_name || ""),
          }));
        })
        .catch(() => setWidgetState("failed"));
    };

    const script = document.createElement("script");
    script.src = "https://telegram.org/js/telegram-widget.js?22";
    script.async = true;
    script.setAttribute("data-telegram-login", BOT);
    script.setAttribute("data-size", "large");
    script.setAttribute("data-radius", "8");
    script.setAttribute("data-onauth", "onTelegramAuth(user)");
    script.setAttribute("data-request-access", "write");
    script.onload = () => {
      window.setTimeout(() => {
        setWidgetState(host.querySelector("iframe") ? "ready" : "failed");
      }, 900);
    };
    script.onerror = () => setWidgetState("failed");
    host.appendChild(script);

    const fallback = window.setTimeout(() => {
      setWidgetState((prev) => (prev === "ready" || host.querySelector("iframe") ? "ready" : "failed"));
    }, 2800);

    return () => {
      window.clearTimeout(fallback);
      delete window.onTelegramAuth;
      host.innerHTML = "";
    };
  }, [prefs.linked, desktop, district.id, crop.id]);

  useEffect(() => {
    return () => {
      if (pollTimer.current) clearInterval(pollTimer.current);
    };
  }, []);

  const explain = useMemo(() => {
    if (prefs.mode === "recomendado") {
      return `Te avisamos si las hojas pueden bajar de ${recommended} °C: 1 °C antes del daño típico de ${crop.name.toLowerCase()}.`;
    }
    return `Aviso personalizado cuando la temperatura de referencia cruce ${prefs.helada} °C.`;
  }, [prefs.mode, prefs.helada, recommended, crop.name]);

  async function connectViaLink() {
    setLinking(true);
    setStatus("Abre Telegram y confirma…");
    try {
      const res = await fetch("/api/account/link", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          nickname: prefs.nickname,
          districtId: district.id,
          cropId: crop.id,
          mode: prefs.mode,
          helada: prefs.helada,
          hora: prefs.hora,
          inmediato: prefs.inmediato,
        }),
      });
      const json = (await res.json()) as { url?: string; code?: string; error?: string };
      if (!res.ok || !json.url || !json.code) {
        setStatus(json.error || "No se pudo crear el enlace.");
        setLinking(false);
        return;
      }
      window.open(json.url, "_blank", "noopener,noreferrer");
      if (pollTimer.current) clearInterval(pollTimer.current);
      let tries = 0;
      pollTimer.current = setInterval(async () => {
        tries += 1;
        if (tries > 60) {
          if (pollTimer.current) clearInterval(pollTimer.current);
          setLinking(false);
          setStatus("Tiempo agotado. Vuelve a intentar conectar.");
          return;
        }
        const poll = await fetch(`/api/account/link?code=${encodeURIComponent(json.code!)}`);
        const body = (await poll.json()) as {
          status?: string;
          linked?: boolean;
          account?: { nickname: string | null };
        };
        if (body.status === "ready" && body.linked) {
          if (pollTimer.current) clearInterval(pollTimer.current);
          setPrefs((p) => ({ ...p, linked: true, nickname: p.nickname || body.account?.nickname || "" }));
          setLinking(false);
          setStatus("Cuenta asociada.");
        } else if (body.status === "expired") {
          if (pollTimer.current) clearInterval(pollTimer.current);
          setLinking(false);
          setStatus("El enlace venció. Genera otro.");
        }
      }, 2500);
    } catch {
      setStatus("No se pudo conectar.");
      setLinking(false);
    }
  }

  async function disconnect() {
    await fetch("/api/account/logout", { method: "POST" });
    setPrefs((p) => ({ ...p, linked: false }));
    setStatus("Sesión cerrada en este navegador.");
  }

  async function eraseAccount() {
    if (!prefs.linked) {
      setPrefs(emptyPrefs(crop.id));
      setStatus("Preferencias locales borradas.");
      return;
    }
    const res = await fetch("/api/account", { method: "DELETE" });
    if (!res.ok) {
      setStatus("No se pudo borrar la cuenta.");
      return;
    }
    setPrefs(emptyPrefs(crop.id));
    setStatus("Datos borrados.");
  }

  const showWidget = !prefs.linked && desktop === true && (widgetState === "loading" || widgetState === "ready");
  const showLink = !prefs.linked && (desktop === false || (desktop === true && widgetState === "failed"));

  return (
    <main id="contenido" className="mx-auto w-full max-w-3xl px-4 py-5 sm:py-8">
      <h1 className="text-2xl font-extrabold tracking-tight">Mi cuenta</h1>
      <p className="mt-1 text-sm text-ink-soft">Configura tu chacra y tus avisos. Sin teléfono ni contraseña.</p>

      <section className="card mt-5 p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-extrabold">Perfil</h2>
            {saving ? <p className="mt-1 text-xs font-semibold text-ink-soft">Guardando…</p> : null}
          </div>
          {prefs.linked ? (
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-sm font-extrabold text-semaforo-verde">
                Conectado como {prefs.nickname || "Telegram"}
              </p>
              <button type="button" className="rounded-xl border border-card-border px-3 py-2 text-sm font-extrabold" onClick={disconnect}>
                Desconectar
              </button>
            </div>
          ) : null}
        </div>

        <div ref={widgetRef} className={showWidget ? "mt-4 min-h-10" : "hidden"} />

        {showLink ? (
          <button type="button" className="telegram-cta mt-4 disabled:opacity-60" disabled={linking} onClick={connectViaLink}>
            {linking ? "Esperando Telegram…" : "Conectar con Telegram"}
          </button>
        ) : null}

        <label className="mt-4 block text-sm font-extrabold">
          Apodo
          <input
            className="mt-1 w-full rounded-xl border border-card-border bg-cream px-3 py-2 text-sm font-semibold"
            value={prefs.nickname}
            placeholder="Don Mateo"
            onChange={(e) => setPrefs((p) => ({ ...p, nickname: e.target.value }))}
          />
        </label>
        {status ? <p className="mt-2 text-xs font-semibold text-ink-soft">{status}</p> : null}
      </section>

      <section className="card mt-4 p-4">
        <h2 className="text-sm font-extrabold">Mi chacra</h2>
        <p className="mt-2 text-base font-extrabold">
          {district.name} · {crop.name}
        </p>
        <p className="mt-1 text-xs font-semibold text-ink-soft">Hasta 3 chacras: próximamente</p>
      </section>

      <section className="card mt-4 p-4">
        <h2 className="text-sm font-extrabold">Modo de alerta</h2>
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          {(["recomendado", "personalizado"] as const).map((mode) => (
            <button
              key={mode}
              type="button"
              aria-pressed={prefs.mode === mode}
              className={`rounded-xl border px-3 py-3 text-left text-sm font-extrabold transition-colors duration-150 ${
                prefs.mode === mode ? "border-brand-green-900 bg-brand-lime-soft" : "border-card-border hover:bg-brand-lime-soft/50"
              }`}
              onClick={() =>
                setPrefs((p) => ({
                  ...p,
                  mode,
                  helada: mode === "recomendado" ? recommended : p.helada,
                }))
              }
            >
              {mode === "recomendado" ? "Recomendado" : "Personalizado"}
            </button>
          ))}
        </div>
        <p className="mt-3 text-sm leading-relaxed text-ink-soft">{explain}</p>
        {prefs.mode === "personalizado" ? (
          <label className="mt-4 block text-sm font-extrabold">
            Helada en las hojas ({prefs.helada} °C)
            <input
              type="range"
              min={-3}
              max={Math.max(recommended + 2, 5)}
              step={0.5}
              value={prefs.helada}
              className="mt-2 w-full"
              onChange={(e) => setPrefs((p) => ({ ...p, helada: Number(e.target.value) }))}
            />
            <span className="mt-1 block text-xs font-semibold text-ink-soft">Marca recomendada: {recommended} °C</span>
            {lateWarn ? (
              <span className="mt-2 block text-xs font-extrabold text-semaforo-rojo">
                Con {prefs.helada} °C el aviso podría llegar cuando el cultivo ya se dañó.
              </span>
            ) : null}
          </label>
        ) : null}
        <p className="mt-3 text-xs font-semibold text-ink-soft">Hongo y lluvia personalizados: próximamente</p>
      </section>

      <section className="card mt-4 p-4">
        <h2 className="text-sm font-extrabold">Horario</h2>
        <div className="mt-3 flex flex-wrap gap-2">
          {HOURS.map((h) => (
            <button
              key={h.id}
              type="button"
              aria-pressed={prefs.hora === h.id}
              className={`rounded-full border px-3 py-1.5 text-xs font-extrabold ${
                prefs.hora === h.id ? "border-brand-green-900 bg-brand-lime-soft" : "border-card-border"
              }`}
              onClick={() => setPrefs((p) => ({ ...p, hora: h.id }))}
            >
              {h.label}
            </button>
          ))}
        </div>
        <label className="mt-4 flex items-center gap-2 text-sm font-semibold">
          <input
            type="checkbox"
            checked={prefs.inmediato}
            onChange={(e) => setPrefs((p) => ({ ...p, inmediato: e.target.checked }))}
          />
          Aviso inmediato si el semáforo sube
        </label>
        <p className="mt-2 text-xs font-semibold text-ink-soft">Horas de silencio: próximamente</p>
      </section>

      <section className="card mt-4 p-4">
        <h2 className="text-sm font-extrabold">Vista previa</h2>
        <div className="mt-3 rounded-2xl bg-[#1c2b20] p-3 text-cream">
          <div className="tg-bubble bg-[#2f4a34] text-sm whitespace-pre-wrap">{preview || "Armando el aviso…"}</div>
        </div>
        <a className="telegram-cta mt-4" href={`https://t.me/${BOT}?start=${district.id}_${crop.id}`} target="_blank" rel="noreferrer">
          Enviarme una prueba
        </a>
      </section>

      <section className="card mt-4 p-4">
        <h2 className="text-sm font-extrabold">Privacidad</h2>
        <p className="mt-2 text-sm leading-relaxed text-ink-soft">
          Guardamos solo el id de Telegram, el apodo y la chacra. No pedimos número de teléfono.
        </p>
        <button
          type="button"
          className="mt-3 rounded-xl border border-semaforo-rojo px-3 py-2 text-sm font-extrabold text-semaforo-rojo"
          onClick={eraseAccount}
        >
          {prefs.linked ? "Borrar mi cuenta" : "Borrar mis datos de este celular"}
        </button>
      </section>
    </main>
  );
}
