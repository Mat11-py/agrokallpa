"use client";

import { useEffect, useMemo, useState } from "react";
import { useFarm } from "@/components/farm-provider";
import { getCrop } from "@/lib/crops";
import { getDistrict } from "@/lib/districts";
import { templateMessage } from "@/lib/message";

const HOURS = [
  { id: "17:00", label: "5 p. m." },
  { id: "18:00", label: "6 p. m." },
  { id: "19:00", label: "7 p. m." },
  { id: "20:00", label: "8 p. m." },
];

const STORAGE_KEY = "agrokallpa.account.v1";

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

function loadPrefs(cropId: string): AccountPrefs {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return JSON.parse(raw) as AccountPrefs;
  } catch {
    /* ignore */
  }
  return {
    nickname: "",
    mode: "recomendado",
    helada: recommendedFrost(cropId),
    hora: "18:00",
    inmediato: true,
    linked: false,
  };
}

export function AccountBoard() {
  const { districtId, cropId, bundle } = useFarm();
  const district = getDistrict(districtId);
  const crop = getCrop(cropId);
  const semaforo = bundle.semaforos.find((row) => row.district_id === district.id && row.crop_id === crop.id);
  const [prefs, setPrefs] = useState<AccountPrefs>(() => ({
    nickname: "",
    mode: "recomendado",
    helada: 0,
    hora: "18:00",
    inmediato: true,
    linked: false,
  }));
  const [preview, setPreview] = useState("");
  const deepLink = `https://t.me/AgroKallpaBot?start=link_${district.id}_${crop.id}`;

  useEffect(() => {
    setPrefs(loadPrefs(crop.id));
  }, [crop.id]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
  }, [prefs]);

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

  const recommended = recommendedFrost(crop.id);
  const lateWarn = prefs.mode === "personalizado" && prefs.helada < recommended - 1;

  const explain = useMemo(() => {
    if (prefs.mode === "recomendado") {
      return `Te avisamos si las hojas pueden bajar de ${recommended} °C: 1 °C antes del daño típico de ${crop.name.toLowerCase()}.`;
    }
    return `Aviso personalizado cuando la temperatura de referencia cruce ${prefs.helada} °C.`;
  }, [prefs.mode, prefs.helada, recommended, crop.name]);

  return (
    <main id="contenido" className="mx-auto w-full max-w-3xl px-4 py-5 sm:py-8">
      <h1 className="text-2xl font-extrabold tracking-tight">Mi cuenta</h1>
      <p className="mt-1 text-sm text-ink-soft">Configura tu chacra y tus avisos. Sin teléfono ni contraseña.</p>

      <section className="card mt-5 p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-extrabold">Perfil</h2>
            <p className="mt-1 text-sm text-ink-soft">
              Telegram:{" "}
              <span className={prefs.linked ? "font-extrabold text-semaforo-verde" : "font-semibold"}>
                {prefs.linked ? "Conectado" : "Sin conectar"}
              </span>
            </p>
          </div>
          {prefs.linked ? (
            <button
              type="button"
              className="rounded-xl border border-card-border px-3 py-2 text-sm font-extrabold"
              onClick={() => setPrefs((p) => ({ ...p, linked: false }))}
            >
              Desconectar
            </button>
          ) : (
            <a className="telegram-cta" href={deepLink} target="_blank" rel="noreferrer" onClick={() => setPrefs((p) => ({ ...p, linked: true }))}>
              Conectar con Telegram
            </a>
          )}
        </div>
        <label className="mt-4 block text-sm font-extrabold">
          Apodo
          <input
            className="mt-1 w-full rounded-xl border border-card-border bg-cream px-3 py-2 text-sm font-semibold"
            value={prefs.nickname}
            placeholder="Don Mateo"
            onChange={(e) => setPrefs((p) => ({ ...p, nickname: e.target.value }))}
          />
        </label>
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
              max={5}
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
        <a className="telegram-cta mt-4" href={deepLink} target="_blank" rel="noreferrer">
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
          onClick={() => {
            localStorage.removeItem(STORAGE_KEY);
            setPrefs(loadPrefs(crop.id));
          }}
        >
          Borrar mis datos de este celular
        </button>
      </section>
    </main>
  );
}
