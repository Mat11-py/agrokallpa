"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  applyRecommendedTipos,
  clampAlertRules,
  formatHoraPedido,
  recommendedRules,
  resumenHoraOptions,
  silencioHoraOptions,
  UMBRAL_RANGE,
  type AlertRulesTemplate,
  type ResumenHora,
  type SilencioHora,
} from "@/lib/alert-rules";
import { clearAlertDraft, writeAlertDraft } from "@/lib/alert-draft";
import { recommendedUmbral } from "@/lib/crop-thresholds";
import type { CropId } from "@/lib/crops";
import { formatHourAmPm } from "@/lib/format";
import { buildTelegramAlertMessage } from "@/lib/telegram-alert-message";
import type { ForecastHour, SemaforoDetails } from "@/lib/types";

const HOUR_OPTS = resumenHoraOptions();
const SILENCIO_OPTS = silencioHoraOptions();
const TIPOS = ["helada", "hongo", "lluvia", "viento"] as const;

type Tipo = (typeof TIPOS)[number];

export type AlertSettingsProps = {
  cropId: CropId;
  cropName: string;
  districtId: string;
  districtName: string;
  details: SemaforoDetails | null;
  hours?: ForecastHour[];
  linked: boolean;
  nickname: string;
  initialMode?: "recomendado" | "personalizado";
  initialRules?: AlertRulesTemplate | null;
  onConnectRequest?: () => void;
  onSaved?: () => void;
};

export function AlertSettings({
  cropId,
  cropName,
  districtId,
  districtName,
  details,
  hours = [],
  linked,
  nickname,
  initialMode = "recomendado",
  initialRules = null,
  onConnectRequest,
  onSaved,
}: AlertSettingsProps) {
  const [mode, setMode] = useState<"recomendado" | "personalizado">(initialMode);
  const [rules, setRules] = useState<AlertRulesTemplate>(() =>
    initialRules ? clampAlertRules(initialRules) : recommendedRules(),
  );
  const [fineOpen, setFineOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveOk, setSaveOk] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [toastError, setToastError] = useState(false);
  const saveOkTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (saveOkTimer.current) clearTimeout(saveOkTimer.current);
    };
  }, []);

  const activeRules = useMemo(() => {
    if (mode === "recomendado") return applyRecommendedTipos(rules);
    return rules;
  }, [mode, rules]);

  const preview = useMemo(() => {
    if (!details) return "Sin semáforo para previsualizar.";
    return buildTelegramAlertMessage({
      districtId,
      districtName,
      cropId,
      details,
      rules: activeRules,
      hours,
      nickname,
    });
  }, [details, districtId, districtName, cropId, activeRules, hours, nickname]);

  const heladaRule = rules.rules.find((r) => r.tipo === "helada");
  const recommendedFrost = recommendedUmbral("helada", cropId);

  function setTipoEnabled(tipo: Tipo, on: boolean) {
    setRules((prev) => {
      const exists = prev.rules.some((r) => r.tipo === tipo);
      if (on && !exists) {
        return {
          ...prev,
          rules: [...prev.rules, { tipo, avisar_desde: "atento" as const, umbral: recommendedUmbral(tipo, cropId) }],
        };
      }
      if (!on && exists) {
        return { ...prev, rules: prev.rules.filter((r) => r.tipo !== tipo) };
      }
      return prev;
    });
  }

  function patchTipo(tipo: Tipo, patch: Partial<AlertRulesTemplate["rules"][number]>) {
    setRules((prev) => ({
      ...prev,
      rules: prev.rules.map((r) => (r.tipo === tipo ? { ...r, ...patch } : r)),
    }));
  }

  function showToast(message: string, isError = false) {
    setToast(message);
    setToastError(isError);
  }

  async function persist() {
    const toSave = mode === "recomendado" ? applyRecommendedTipos(rules) : rules;
    if (!linked) {
      writeAlertDraft({
        mode,
        rules: toSave,
        nickname,
        districtId,
        cropId,
      });
      showToast("Guardamos tu configuración. Conecta Telegram para activarla.", false);
      onConnectRequest?.();
      return;
    }
    setSaving(true);
    setSaveOk(false);
    try {
      const res = await fetch("/api/account", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          nickname,
          districtId,
          cropId,
          mode,
          helada: toSave.rules.find((r) => r.tipo === "helada")?.umbral ?? null,
          hora: toSave.resumen.hora,
          inmediato: toSave.inmediato,
          promptText: null,
          rules: toSave,
        }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok || json.error) {
        showToast(json.error || "No se pudo guardar.", true);
        return;
      }
      clearAlertDraft();
      setSaveOk(true);
      if (saveOkTimer.current) clearTimeout(saveOkTimer.current);
      saveOkTimer.current = setTimeout(() => setSaveOk(false), 3000);
      showToast(`Listo. Te escribiremos alrededor de las ${formatHourAmPm(toSave.resumen.hora)}`, false);
      onSaved?.();
    } catch {
      showToast("No se pudo guardar.", true);
    } finally {
      setSaving(false);
    }
  }

  const silenceOn = Boolean(rules.silencio_desde && rules.silencio_hasta);

  return (
    <div className="space-y-4">
      <section>
        <h3 className="text-sm font-extrabold">Tipos de envío</h3>
        <div className="mt-3 space-y-3 rounded-xl border border-card-border p-3">
          <label className="flex items-start gap-3 text-sm font-semibold">
            <input
              type="checkbox"
              className="mt-1"
              checked={rules.resumen.activo}
              onChange={(e) =>
                setRules((r) => ({ ...r, resumen: { ...r.resumen, activo: e.target.checked } }))
              }
            />
            <span className="min-w-0 flex-1">
              <span className="font-extrabold">Resumen diario</span>
              {rules.resumen.activo ? (
                <span className="mt-2 block space-y-2">
                  <label className="block text-xs font-extrabold text-ink-soft">
                    Hora
                    <select
                      className="mt-1 w-full rounded-xl border border-card-border bg-cream px-3 py-2 text-sm font-semibold text-ink"
                      value={rules.resumen.hora}
                      onChange={(e) =>
                        setRules((r) => ({
                          ...r,
                          resumen: { ...r.resumen, hora: e.target.value as ResumenHora },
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
                  <label className="flex items-center gap-2 text-sm font-semibold">
                    <input
                      type="checkbox"
                      checked={rules.resumen.solo_si_riesgo}
                      onChange={(e) =>
                        setRules((r) => ({
                          ...r,
                          resumen: { ...r.resumen, solo_si_riesgo: e.target.checked },
                        }))
                      }
                    />
                    Solo enviarlo si hay algo en Atento o Peligro
                  </label>
                </span>
              ) : null}
            </span>
          </label>

          <label className="flex items-start gap-3 border-t border-card-border pt-3 text-sm font-semibold">
            <input
              type="checkbox"
              className="mt-1"
              checked={rules.inmediato}
              onChange={(e) => setRules((r) => ({ ...r, inmediato: e.target.checked }))}
            />
            <span className="min-w-0 flex-1">
              <span className="font-extrabold">Aviso inmediato</span>
              {rules.inmediato ? (
                <span className="mt-2 block space-y-2">
                  <label className="flex items-center gap-2 text-sm font-semibold">
                    <input
                      type="checkbox"
                      checked={silenceOn}
                      onChange={(e) => {
                        if (e.target.checked) {
                          setRules((r) => ({
                            ...r,
                            silencio_desde: (r.silencio_desde || "22:00") as SilencioHora,
                            silencio_hasta: (r.silencio_hasta || "06:00") as SilencioHora,
                          }));
                        } else {
                          setRules((r) => ({ ...r, silencio_desde: null, silencio_hasta: null }));
                        }
                      }}
                    />
                    No molestar
                  </label>
                  {silenceOn ? (
                    <div className="grid grid-cols-2 gap-2">
                      <label className="text-xs font-extrabold text-ink-soft">
                        Desde
                        <select
                          className="mt-1 w-full rounded-xl border border-card-border bg-cream px-2 py-2 text-sm font-semibold text-ink"
                          value={rules.silencio_desde ?? "22:00"}
                          onChange={(e) =>
                            setRules((r) => ({ ...r, silencio_desde: e.target.value as SilencioHora }))
                          }
                        >
                          {SILENCIO_OPTS.map((h) => (
                            <option key={h.id} value={h.id}>
                              {h.label}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="text-xs font-extrabold text-ink-soft">
                        Hasta
                        <select
                          className="mt-1 w-full rounded-xl border border-card-border bg-cream px-2 py-2 text-sm font-semibold text-ink"
                          value={rules.silencio_hasta ?? "06:00"}
                          onChange={(e) =>
                            setRules((r) => ({ ...r, silencio_hasta: e.target.value as SilencioHora }))
                          }
                        >
                          {SILENCIO_OPTS.map((h) => (
                            <option key={h.id} value={h.id}>
                              {h.label}
                            </option>
                          ))}
                        </select>
                      </label>
                    </div>
                  ) : null}
                  <label className="flex items-center gap-2 text-sm font-semibold">
                    <input
                      type="checkbox"
                      checked={rules.peligro_siempre}
                      onChange={(e) => setRules((r) => ({ ...r, peligro_siempre: e.target.checked }))}
                    />
                    Los avisos de Peligro siempre llegan
                  </label>
                </span>
              ) : null}
            </span>
          </label>
        </div>
      </section>

      <section>
        <h3 className="text-sm font-extrabold">Modo</h3>
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          <button
            type="button"
            aria-pressed={mode === "recomendado"}
            className={`rounded-xl border px-3 py-3 text-left text-sm transition-colors ${
              mode === "recomendado" ? "border-brand-green-900 bg-brand-lime-soft" : "border-card-border"
            }`}
            onClick={() => {
              setMode("recomendado");
              setRules((r) => applyRecommendedTipos(r));
            }}
          >
            <span className="font-extrabold">Recomendado</span>
            <span className="mt-1 block text-ink-soft">
              Te avisamos si tus {cropName.toLowerCase()} pueden helarse o si viene mucha humedad.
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
            <span className="mt-1 block text-ink-soft">Elige helada, hongo, lluvia y viento a tu medida.</span>
          </button>
        </div>

        {mode === "personalizado" ? (
          <div className="mt-3 space-y-3 rounded-xl border border-card-border p-3">
            {TIPOS.map((tipo) => {
              const rule = rules.rules.find((r) => r.tipo === tipo);
              const on = Boolean(rule);
              const label = tipo === "helada" ? "Helada" : tipo === "hongo" ? "Hongo" : tipo === "lluvia" ? "Lluvia" : "Viento";
              return (
                <div key={tipo} className="border-b border-card-border pb-3 last:border-b-0 last:pb-0">
                  <label className="flex items-center gap-2 text-sm font-extrabold">
                    <input type="checkbox" checked={on} onChange={(e) => setTipoEnabled(tipo, e.target.checked)} />
                    {label}
                  </label>
                  {on && rule ? (
                    <div className="mt-2 flex flex-wrap gap-2">
                      <button
                        type="button"
                        aria-pressed={rule.avisar_desde === "atento"}
                        className={`rounded-lg px-3 py-1.5 text-xs font-extrabold ${
                          rule.avisar_desde === "atento"
                            ? "bg-brand-green-900 text-white"
                            : "border border-card-border text-ink"
                        }`}
                        onClick={() => patchTipo(tipo, { avisar_desde: "atento" })}
                      >
                        Desde Atento
                      </button>
                      <button
                        type="button"
                        aria-pressed={rule.avisar_desde === "peligro"}
                        className={`rounded-lg px-3 py-1.5 text-xs font-extrabold ${
                          rule.avisar_desde === "peligro"
                            ? "bg-brand-green-900 text-white"
                            : "border border-card-border text-ink"
                        }`}
                        onClick={() => patchTipo(tipo, { avisar_desde: "peligro" })}
                      >
                        Solo si es Peligro
                      </button>
                    </div>
                  ) : null}
                </div>
              );
            })}

            {heladaRule ? (
              <div>
                <button
                  type="button"
                  className="text-sm font-extrabold text-brand-green-900 underline"
                  onClick={() => setFineOpen((v) => !v)}
                  aria-expanded={fineOpen}
                >
                  Ajuste fino {fineOpen ? "▴" : "▾"}
                </button>
                {fineOpen ? (
                  <label className="mt-2 block text-xs font-extrabold text-ink-soft">
                    Umbral de helada (°C en hojas / aire según cultivo)
                    <div className="relative mt-2">
                      <input
                        type="range"
                        min={UMBRAL_RANGE.helada.min}
                        max={UMBRAL_RANGE.helada.max}
                        step={0.5}
                        value={heladaRule.umbral ?? recommendedFrost}
                        className="w-full accent-brand-green-900"
                        onChange={(e) => patchTipo("helada", { umbral: Number(e.target.value) })}
                      />
                      <span
                        className="pointer-events-none absolute top-0 h-3 w-0.5 -translate-x-1/2 bg-brand-orange-500"
                        style={{
                          left: `${((recommendedFrost - UMBRAL_RANGE.helada.min) / (UMBRAL_RANGE.helada.max - UMBRAL_RANGE.helada.min)) * 100}%`,
                        }}
                        title={`Recomendado: ${recommendedFrost}`}
                      />
                    </div>
                    <span className="mt-1 flex justify-between font-semibold text-ink">
                      <span>{heladaRule.umbral ?? recommendedFrost} °C</span>
                      <span className="text-ink-soft">Recomendado: {recommendedFrost} °C</span>
                    </span>
                    {(heladaRule.umbral ?? recommendedFrost) < recommendedFrost ? (
                      <p className="mt-2 text-xs font-semibold text-semaforo-rojo">
                        Con este valor el aviso puede llegar tarde frente al umbral recomendado ({recommendedFrost} °C).
                      </p>
                    ) : null}
                  </label>
                ) : null}
              </div>
            ) : null}
          </div>
        ) : null}
      </section>

      <section>
        <h3 className="text-sm font-extrabold">Vista previa</h3>
        <div className="mt-3 rounded-2xl bg-[#1c2b20] p-3 text-cream">
          <div className="tg-bubble whitespace-pre-wrap bg-[#2f4a34] text-sm">{preview}</div>
        </div>
      </section>

      <button
        type="button"
        className={`w-full rounded-xl px-4 py-3 text-sm font-extrabold text-white disabled:opacity-60 ${
          saveOk ? "bg-semaforo-verde" : "bg-brand-green-900"
        }`}
        disabled={saving}
        onClick={() => void persist()}
      >
        {saving ? "Guardando…" : saveOk ? "✓ Guardado" : "Guardar"}
      </button>
      {rules.resumen.activo ? (
        <p className="text-center text-xs font-semibold text-ink-soft">
          Resumen alrededor de las {formatHoraPedido(rules.resumen.hora)}.
        </p>
      ) : null}

      {toast ? (
        <div
          role="status"
          className={`fixed inset-x-4 bottom-[calc(72px+env(safe-area-inset-bottom))] z-[60] mx-auto max-w-md rounded-2xl px-4 py-3 text-sm font-extrabold shadow-[var(--shadow-card)] lg:bottom-6 ${
            toastError ? "bg-semaforo-rojo text-white" : "bg-brand-green-900 text-white"
          }`}
        >
          <div className="flex items-start justify-between gap-3">
            <p>{toast}</p>
            <button type="button" className="shrink-0 underline" onClick={() => setToast(null)}>
              Cerrar
            </button>
          </div>
          {toastError ? (
            <button
              type="button"
              className="mt-2 rounded-lg bg-white/15 px-3 py-1.5 text-xs font-extrabold"
              onClick={() => void persist()}
            >
              Reintentar
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
