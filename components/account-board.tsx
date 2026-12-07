"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useFarm } from "@/components/farm-provider";
import type { AlertRulesTemplate } from "@/lib/alert-rules";
import { recommendedRules } from "@/lib/alert-rules";
import { recommendedUmbral } from "@/lib/crop-thresholds";
import { getCrop, type CropId } from "@/lib/crops";
import { getDistrict } from "@/lib/districts";
import { writeFarmSelection } from "@/lib/farm-storage";
import { buildTelegramAlertMessage } from "@/lib/telegram-alert-message";

const EXAMPLES = [
  "Avísame si va a helar",
  "Solo si es peligroso",
  "Si va a llover fuerte",
  "A las 6 de la tarde",
  "También en la mañana",
];

const HOUR_OPTS = [
  { id: "05", label: "5 a. m." },
  { id: "06", label: "6 a. m." },
  { id: "17", label: "5 p. m." },
  { id: "18", label: "6 p. m." },
  { id: "19", label: "7 p. m." },
  { id: "20", label: "8 p. m." },
];

const UMBRAL_RANGE: Record<AlertRulesTemplate["rules"][number]["tipo"], { min: number; max: number; unit: string }> = {
  helada: { min: -3, max: 5, unit: "°C" },
  hongo: { min: 4, max: 12, unit: "h" },
  lluvia: { min: 40, max: 90, unit: "%" },
  viento: { min: 4, max: 12, unit: "m/s" },
};

const BOT = process.env.NEXT_PUBLIC_TELEGRAM_BOT_USERNAME || "AgroKallpaBot";

function TelegramIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden="true" fill="currentColor">
      <path d="M21.5 3.6 2.9 11.1c-1.3.5-1.3 1.2-.2 1.5l4.7 1.5 1.8 5.5c.2.7.4.9 1 .9.6 0 .8-.3 1.1-.6l2.7-2.6 5.6 4.1c1 .6 1.8.3 2-.9L22.9 5c.4-1.5-.5-2.2-1.4-1.4Z" />
    </svg>
  );
}

export function AccountBoard() {
  const { districtId, cropId, bundle, setFarm } = useFarm();
  const district = getDistrict(districtId);
  const crop = getCrop(cropId);
  const semaforo = bundle.semaforos.find((r) => r.district_id === district.id && r.crop_id === crop.id);
  const hours = bundle.forecasts.filter((r) => r.district_id === district.id).slice(0, 24);

  const [linked, setLinked] = useState(false);
  const [nickname, setNickname] = useState("");
  const [mode, setMode] = useState<"recomendado" | "personalizado">("recomendado");
  const [promptText, setPromptText] = useState("");
  const [rules, setRules] = useState<AlertRulesTemplate>(recommendedRules());
  const [draftStage, setDraftStage] = useState<"edit" | "review">("edit");
  const [interpreting, setInterpreting] = useState(false);
  const [status, setStatus] = useState("");
  const [linking, setLinking] = useState(false);
  const [linkUrl, setLinkUrl] = useState<string | null>(null);
  const [linkCode, setLinkCode] = useState<string | null>(null);
  const [desktop, setDesktop] = useState(false);
  const hydrated = useRef(false);
  const pollTimer = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    function sync() {
      setDesktop(window.matchMedia("(pointer: fine)").matches && window.innerWidth >= 1024);
    }
    sync();
    window.addEventListener("resize", sync);
    return () => window.removeEventListener("resize", sync);
  }, []);

  useEffect(() => {
    fetch("/api/account")
      .then((r) => r.json())
      .then((json: {
        linked?: boolean;
        account?: {
          nickname: string | null;
          farm: { districtId: string; cropId: string } | null;
          prefs: {
            mode: "recomendado" | "personalizado";
            hora: string;
            inmediato: boolean;
            promptText?: string | null;
            rules?: AlertRulesTemplate | null;
          } | null;
        };
      }) => {
        if (json.linked && json.account) {
          setLinked(true);
          setNickname(json.account.nickname || "");
          if (json.account.farm) {
            setFarm(json.account.farm.districtId, json.account.farm.cropId as CropId);
            writeFarmSelection({
              districtId: json.account.farm.districtId,
              cropId: json.account.farm.cropId as CropId,
            });
          }
          const p = json.account.prefs;
          if (p) {
            setMode(p.mode);
            setPromptText(p.promptText || "");
            if (p.rules) {
              setRules(p.rules);
              setDraftStage("review");
            }
          }
        }
        hydrated.current = true;
      })
      .catch(() => {
        hydrated.current = true;
      });

    return () => {
      if (pollTimer.current) clearInterval(pollTimer.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const preview = useMemo(() => {
    if (!semaforo) return "Sin semáforo para previsualizar.";
    const activeRules = mode === "recomendado" ? recommendedRules() : rules;
    return buildTelegramAlertMessage({
      districtId: district.id,
      districtName: district.name,
      cropId: crop.id,
      details: semaforo.details,
      rules: activeRules,
      hours,
    });
  }, [semaforo, mode, rules, district, crop.id, hours]);

  async function persist(next: {
    mode: "recomendado" | "personalizado";
    rules: AlertRulesTemplate;
    promptText: string;
  }) {
    if (!linked) return;
    const res = await fetch("/api/account", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        nickname,
        districtId: district.id,
        cropId: crop.id,
        mode: next.mode,
        helada: next.rules.rules.find((r) => r.tipo === "helada")?.umbral ?? null,
        hora: `${next.rules.resumen.hora}:00`,
        inmediato: next.rules.inmediato,
        promptText: next.promptText,
        rules: next.rules,
      }),
    });
    const json = (await res.json()) as { error?: string };
    setStatus(json.error || "Guardado.");
  }

  function stopPolling() {
    if (pollTimer.current) {
      clearInterval(pollTimer.current);
      pollTimer.current = null;
    }
  }

  function startPolling(code: string) {
    stopPolling();
    let tries = 0;
    const maxTries = Math.floor((10 * 60) / 2); // 10 min cada 2 s
    pollTimer.current = setInterval(async () => {
      tries += 1;
      if (tries > maxTries) {
        stopPolling();
        setLinking(false);
        setLinkUrl(null);
        setLinkCode(null);
        setStatus("El enlace venció, genera otro");
        return;
      }
      try {
        // El GET del código escribe la sesión cuando el bot ya consumió el link.
        const poll = await fetch(`/api/account/link?code=${encodeURIComponent(code)}`);
        if (poll.status === 410) {
          stopPolling();
          setLinking(false);
          setLinkUrl(null);
          setLinkCode(null);
          setStatus("El enlace venció, genera otro");
          return;
        }
        const acc = (await fetch("/api/account").then((r) => r.json())) as {
          linked?: boolean;
          account?: { nickname: string | null };
        };
        if (acc.linked) {
          stopPolling();
          setLinked(true);
          setNickname((n) => n || acc.account?.nickname || "");
          setLinking(false);
          setLinkUrl(null);
          setLinkCode(null);
          setStatus("");
        }
      } catch {
        /* keep polling */
      }
    }, 2000);
  }

  async function connectLink(openMobile: boolean) {
    setLinking(true);
    setStatus(desktop ? "Escanéalo con tu celular" : "Abre Telegram y confirma…");
    try {
      const res = await fetch("/api/account/link", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          nickname,
          districtId: district.id,
          cropId: crop.id,
          mode,
          hora: `${rules.resumen.hora}:00`,
          inmediato: rules.inmediato,
        }),
      });
      const json = (await res.json()) as { url?: string; code?: string; error?: string };
      if (!json.url || !json.code) {
        setStatus(json.error || "No se pudo crear el enlace.");
        setLinking(false);
        return;
      }
      setLinkUrl(json.url);
      setLinkCode(json.code);
      if (openMobile) {
        window.open(json.url, "_blank", "noopener,noreferrer");
      }
      startPolling(json.code);
    } catch {
      setLinking(false);
      setStatus("No se pudo conectar.");
    }
  }

  async function interpret() {
    setInterpreting(true);
    setStatus("");
    try {
      const res = await fetch("/api/alerts/interpret", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: promptText, cropName: crop.name }),
      });
      const json = (await res.json()) as { rules?: AlertRulesTemplate; error?: string };
      if (!res.ok || !json.rules) {
        setStatus(json.error || "No entendimos bien, ¿puedes decirlo de otra forma?");
        return;
      }
      setRules(json.rules);
      setDraftStage("review");
    } catch {
      setStatus("No entendimos bien, ¿puedes decirlo de otra forma?");
    } finally {
      setInterpreting(false);
    }
  }

  return (
    <main id="contenido" className="mx-auto w-full max-w-3xl px-4 py-5 sm:py-8">
      <h1 className="text-2xl font-extrabold tracking-tight">Mi cuenta</h1>
      <p className="mt-1 text-sm text-ink-soft">Configura tu chacra y tus avisos. Sin teléfono ni contraseña.</p>

      <section className="card mt-5 p-4">
        <h2 className="text-sm font-extrabold">Perfil</h2>
        {linked ? (
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <p className="flex items-center gap-2 text-sm font-extrabold text-semaforo-verde">
              <span className="h-2.5 w-2.5 rounded-full bg-semaforo-verde" aria-hidden />
              Conectado como {nickname || "Telegram"}
            </p>
            <button
              type="button"
              className="text-sm font-extrabold text-brand-green-900 underline"
              onClick={async () => {
                await fetch("/api/account/logout", { method: "POST" });
                setLinked(false);
              }}
            >
              Desconectar
            </button>
          </div>
        ) : (
          <div className="mt-3 space-y-3">
            <button
              type="button"
              className="telegram-connect disabled:opacity-60"
              disabled={linking}
              onClick={() => void connectLink(!desktop)}
            >
              <TelegramIcon />
              {linking ? "Esperando Telegram…" : "Conectar con Telegram"}
            </button>
            {linking && linkUrl && desktop ? (
              <div className="rounded-xl border border-card-border bg-cream p-3">
                <p className="text-sm font-extrabold text-ink">Escanéalo con tu celular</p>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={`https://api.qrserver.com/v1/create-qr-code/?size=200x200&data=${encodeURIComponent(linkUrl)}`}
                  alt="Código QR para conectar Telegram"
                  className="mx-auto mt-3 h-[200px] w-[200px] rounded-lg bg-white p-2"
                  width={200}
                  height={200}
                />
                <a
                  href={`tg://resolve?domain=${BOT}&start=link_${linkCode ?? ""}`}
                  className="mt-3 inline-flex min-h-10 items-center justify-center rounded-xl border border-card-border px-3 text-sm font-extrabold text-brand-green-900"
                >
                  Abrir Telegram Desktop
                </a>
              </div>
            ) : null}
          </div>
        )}
        <label className="mt-4 block text-sm font-extrabold">
          Apodo
          <input
            className="mt-1 w-full rounded-xl border border-card-border bg-cream px-3 py-2 text-sm font-semibold"
            value={nickname}
            placeholder="Don Eladio"
            onChange={(e) => setNickname(e.target.value)}
          />
        </label>
        {status ? <p className="mt-2 text-sm font-semibold text-ink-soft">{status}</p> : null}
      </section>

      <section className="card mt-4 p-4">
        <h2 className="text-sm font-extrabold">Mi chacra</h2>
        <p className="mt-2 text-base font-extrabold">
          {district.name} · {crop.name}
        </p>
      </section>

      <section className="card mt-4 p-4">
        <h2 className="text-sm font-extrabold">Modo de alerta</h2>
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          <button
            type="button"
            aria-pressed={mode === "recomendado"}
            className={`rounded-xl border px-3 py-3 text-left text-sm transition-colors ${
              mode === "recomendado" ? "border-brand-green-900 bg-brand-lime-soft" : "border-card-border"
            }`}
            onClick={() => {
              setMode("recomendado");
              setRules(recommendedRules());
              setDraftStage("edit");
            }}
          >
            <span className="font-extrabold">Recomendado</span>
            <span className="mt-1 block text-ink-soft">
              Te avisamos si tus {crop.name.toLowerCase()} pueden helarse o si viene mucha humedad. Resumen diario a las 6 p. m.
            </span>
          </button>
          <button
            type="button"
            aria-pressed={mode === "personalizado"}
            className={`rounded-xl border px-3 py-3 text-left text-sm transition-colors ${
              mode === "personalizado" ? "border-brand-green-900 bg-brand-lime-soft" : "border-card-border"
            }`}
            onClick={() => setMode("personalizado")}
          >
            <span className="font-extrabold">Personalizado</span>
            <span className="mt-1 block text-ink-soft">Dinos con tus palabras qué quieres que te avisemos.</span>
          </button>
        </div>

        {mode === "personalizado" && draftStage === "edit" ? (
          <div className="mt-4">
            <textarea
              className="min-h-28 w-full rounded-xl border border-card-border bg-cream px-3 py-2 text-sm font-semibold"
              value={promptText}
              maxLength={500}
              placeholder="Ej.: Avísame si va a helar y si llueve fuerte…"
              onChange={(e) => setPromptText(e.target.value.slice(0, 500))}
            />
            <div className="mt-2 flex flex-wrap gap-2">
              {EXAMPLES.map((ex) => (
                <button
                  key={ex}
                  type="button"
                  className="rounded-full border border-card-border px-3 py-1 text-xs font-extrabold"
                  onClick={() => setPromptText((t) => (t ? `${t}. ${ex}` : ex))}
                >
                  {ex}
                </button>
              ))}
            </div>
            <button type="button" className="telegram-cta mt-3" disabled={interpreting || promptText.trim().length < 4} onClick={interpret}>
              {interpreting ? "Interpretando…" : "Interpretar"}
            </button>
            {interpreting ? <div className="skeleton mt-3 h-24 rounded-xl" aria-label="Cargando interpretación" /> : null}
          </div>
        ) : null}

        {mode === "personalizado" && draftStage === "review" ? (
          <div className="mt-4">
            <h3 className="text-sm font-extrabold">Entendí esto</h3>
            <ul className="mt-2 space-y-2">
              {rules.rules.map((rule, idx) => (
                <li key={`${rule.tipo}-${idx}`} className="rounded-xl border border-card-border p-3 text-sm">
                  <div className="flex flex-wrap gap-2">
                    <label className="font-extrabold">
                      Tipo
                      <select
                        className="ml-2 rounded-lg border border-card-border px-2 py-1"
                        value={rule.tipo}
                        onChange={(e) => {
                          const tipo = e.target.value as AlertRulesTemplate["rules"][number]["tipo"];
                          setRules((r) => ({
                            ...r,
                            rules: r.rules.map((x, i) => (i === idx ? { ...x, tipo } : x)),
                          }));
                        }}
                      >
                        <option value="helada">Helada</option>
                        <option value="hongo">Hongo</option>
                        <option value="lluvia">Lluvia</option>
                        <option value="viento">Viento</option>
                      </select>
                    </label>
                    <label className="font-extrabold">
                      Avisar desde
                      <select
                        className="ml-2 rounded-lg border border-card-border px-2 py-1"
                        value={rule.avisar_desde}
                        onChange={(e) => {
                          const avisar_desde = e.target.value as "atento" | "peligro";
                          setRules((r) => ({
                            ...r,
                            rules: r.rules.map((x, i) => (i === idx ? { ...x, avisar_desde } : x)),
                          }));
                        }}
                      >
                        <option value="atento">Atento</option>
                        <option value="peligro">Peligro</option>
                      </select>
                    </label>
                  </div>
                  {(() => {
                    const range = UMBRAL_RANGE[rule.tipo];
                    const recommended = recommendedUmbral(rule.tipo, crop.id);
                    const value = rule.umbral ?? recommended;
                    const markPct = ((recommended - range.min) / (range.max - range.min)) * 100;
                    return (
                      <label className="mt-3 block text-xs font-extrabold text-ink-soft">
                        Umbral ({range.unit})
                        <div className="relative mt-2">
                          <input
                            type="range"
                            min={range.min}
                            max={range.max}
                            step={rule.tipo === "helada" ? 0.5 : 1}
                            value={value}
                            className="w-full accent-brand-green-900"
                            onChange={(e) => {
                              const umbral = Number(e.target.value);
                              setRules((r) => ({
                                ...r,
                                rules: r.rules.map((x, i) => (i === idx ? { ...x, umbral } : x)),
                              }));
                            }}
                          />
                          <span
                            className="pointer-events-none absolute top-0 h-3 w-0.5 -translate-x-1/2 bg-brand-orange-500"
                            style={{ left: `${markPct}%` }}
                            title={`Recomendado: ${recommended}`}
                          />
                        </div>
                        <span className="mt-1 flex justify-between font-semibold text-ink">
                          <span>
                            {value} {range.unit}
                          </span>
                          <span className="text-ink-soft">Recomendado: {recommended}</span>
                        </span>
                      </label>
                    );
                  })()}
                </li>
              ))}
            </ul>
            {rules.no_atendido.length ? (
              <p className="mt-2 text-sm text-ink-soft">
                Por ahora solo avisamos sobre clima: helada, hongo, lluvia y viento. No atendido: {rules.no_atendido.join("; ")}.
              </p>
            ) : null}
            <label className="mt-3 block text-sm font-extrabold">
              Hora del resumen
              <select
                className="mt-1 w-full rounded-xl border border-card-border px-3 py-2"
                value={rules.resumen.hora}
                onChange={(e) =>
                  setRules((r) => ({
                    ...r,
                    resumen: { ...r.resumen, hora: e.target.value as AlertRulesTemplate["resumen"]["hora"] },
                  }))
                }
              >
                {HOUR_OPTS.map((h) => (
                  <option key={h.id} value={h.id}>
                    {h.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="mt-3 flex items-center gap-2 text-sm font-semibold">
              <input
                type="checkbox"
                checked={rules.inmediato}
                onChange={(e) => setRules((r) => ({ ...r, inmediato: e.target.checked }))}
              />
              Aviso inmediato si el semáforo sube
            </label>
            <div className="mt-3 flex flex-wrap gap-2">
              <button
                type="button"
                className="rounded-xl bg-brand-green-900 px-4 py-2 text-sm font-extrabold text-white"
                onClick={() => persist({ mode: "personalizado", rules, promptText })}
              >
                Aceptar
              </button>
              <button type="button" className="rounded-xl border border-card-border px-4 py-2 text-sm font-extrabold" onClick={() => setDraftStage("edit")}>
                Editar
              </button>
              <button
                type="button"
                className="text-sm font-extrabold text-brand-green-900 underline"
                onClick={() => {
                  setMode("recomendado");
                  setRules(recommendedRules());
                  setPromptText("");
                  setDraftStage("edit");
                  void persist({ mode: "recomendado", rules: recommendedRules(), promptText: "" });
                }}
              >
                Volver a recomendado
              </button>
            </div>
          </div>
        ) : null}

        {mode === "recomendado" ? (
          <button
            type="button"
            className="mt-4 rounded-xl bg-brand-green-900 px-4 py-2 text-sm font-extrabold text-white"
            onClick={() => persist({ mode: "recomendado", rules: recommendedRules(), promptText: "" })}
          >
            Guardar recomendado
          </button>
        ) : null}
      </section>

      <section className="card mt-4 p-4">
        <h2 className="text-sm font-extrabold">Vista previa</h2>
        <div className="mt-3 rounded-2xl bg-[#1c2b20] p-3 text-cream">
          <div className="tg-bubble bg-[#2f4a34] whitespace-pre-wrap text-sm">{preview}</div>
        </div>
      </section>

      <section className="card mt-4 p-4">
        <h2 className="text-sm font-extrabold">Privacidad</h2>
        <p className="mt-2 text-sm leading-relaxed text-ink-soft">
          Guardamos solo el id de Telegram, el apodo y la chacra. No pedimos número de teléfono.
        </p>
        <button
          type="button"
          className="mt-3 rounded-xl border border-semaforo-rojo px-3 py-2 text-sm font-extrabold text-semaforo-rojo"
          onClick={async () => {
            if (linked) await fetch("/api/account", { method: "DELETE" });
            setLinked(false);
            setNickname("");
            setMode("recomendado");
            setRules(recommendedRules());
            setStatus("Datos borrados.");
          }}
        >
          {linked ? "Borrar mi cuenta" : "Borrar datos locales"}
        </button>
      </section>
    </main>
  );
}
