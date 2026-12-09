"use client";

import { useEffect, useRef, useState } from "react";
import QRCode from "qrcode";
import { AlertsModal } from "@/components/alerts-modal";
import { cropArtFor } from "@/components/crop-art";
import { useFarm } from "@/components/farm-provider";
import { clearAlertDraft, readAlertDraft } from "@/lib/alert-draft";
import { clampAlertRules, formatHoraPedido, recommendedRules, type AlertRulesTemplate } from "@/lib/alert-rules";
import { getCrop, type CropId } from "@/lib/crops";
import { getDistrict } from "@/lib/districts";
import { formatMeters } from "@/lib/format";
import { writeFarmSelection, writeLocalNickname } from "@/lib/farm-storage";

const BOT = process.env.NEXT_PUBLIC_TELEGRAM_BOT_USERNAME || "AgroKallpaBot";
const LINK_MS = 10 * 60 * 1000;

function formatRemain(ms: number) {
  const s = Math.max(0, Math.ceil(ms / 1000));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${String(r).padStart(2, "0")}`;
}

export function AccountBoard() {
  const { districtId, cropId, bundle, setFarm, setPickerOpen, restartSession } = useFarm();
  const district = getDistrict(districtId);
  const crop = getCrop(cropId);
  const Art = cropArtFor(crop.id);
  const semaforo = bundle.semaforos.find((r) => r.district_id === district.id && r.crop_id === crop.id);
  const hours = bundle.forecasts.filter((r) => r.district_id === district.id).slice(0, 24);

  const [linked, setLinked] = useState(false);
  const [nickname, setNickname] = useState("");
  const [mode, setMode] = useState<"recomendado" | "personalizado">("recomendado");
  const [rules, setRules] = useState<AlertRulesTemplate>(recommendedRules());
  const [configured, setConfigured] = useState(false);
  const [alertsOpen, setAlertsOpen] = useState(false);
  const [status, setStatus] = useState("");
  const [linking, setLinking] = useState(false);
  const [linkUrl, setLinkUrl] = useState<string | null>(null);
  const [linkCode, setLinkCode] = useState<string | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [linkExpiresAt, setLinkExpiresAt] = useState<number | null>(null);
  const [remainMs, setRemainMs] = useState(LINK_MS);
  const [desktop, setDesktop] = useState(false);
  const pollTimer = useRef<ReturnType<typeof setInterval> | null>(null);
  const initial = (nickname || "A").trim().charAt(0).toUpperCase();

  useEffect(() => {
    function sync() {
      setDesktop(window.matchMedia("(pointer: fine)").matches && window.innerWidth >= 1024);
    }
    sync();
    window.addEventListener("resize", sync);
    return () => window.removeEventListener("resize", sync);
  }, []);

  useEffect(() => {
    if (!linkUrl) return;
    let cancelled = false;
    QRCode.toDataURL(linkUrl, { width: 200, margin: 1, errorCorrectionLevel: "M" })
      .then((url) => {
        if (!cancelled) setQrDataUrl(url);
      })
      .catch(() => {
        if (!cancelled) setQrDataUrl(null);
      });
    return () => {
      cancelled = true;
    };
  }, [linkUrl]);

  useEffect(() => {
    if (!linking || linkExpiresAt == null) return;
    function tick() {
      const left = linkExpiresAt! - Date.now();
      setRemainMs(left);
      if (left <= 0) {
        stopPolling();
        setLinking(false);
        setLinkUrl(null);
        setLinkCode(null);
        setLinkExpiresAt(null);
        setStatus("El enlace venció, genera otro");
      }
    }
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [linking, linkExpiresAt]);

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
            setConfigured(true);
            setMode(p.mode);
            if (p.rules) {
              try {
                setRules(clampAlertRules(p.rules));
              } catch {
                setRules(recommendedRules());
              }
            }
          }
          const draft = readAlertDraft();
          if (draft) {
            setConfigured(true);
            setMode(draft.mode);
            setRules(draft.rules);
            if (draft.nickname) setNickname(draft.nickname);
            void applyDraftAfterLink(draft.mode, draft.rules, draft.nickname || json.account.nickname || "");
          }
        } else {
          const draft = readAlertDraft();
          if (draft) {
            setConfigured(true);
            setMode(draft.mode);
            setRules(draft.rules);
            if (draft.nickname) setNickname(draft.nickname);
          } else {
            setConfigured(false);
          }
        }
      })
      .catch(() => undefined);

    return () => {
      if (pollTimer.current) clearInterval(pollTimer.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function applyDraftAfterLink(
    nextMode: "recomendado" | "personalizado",
    nextRules: AlertRulesTemplate,
    nick: string,
  ) {
    try {
      const res = await fetch("/api/account", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          nickname: nick,
          districtId: district.id,
          cropId: crop.id,
          mode: nextMode,
          helada: nextRules.rules.find((r) => r.tipo === "helada")?.umbral ?? null,
          hora: nextRules.resumen.hora,
          inmediato: nextRules.inmediato,
          promptText: null,
          rules: nextRules,
        }),
      });
      if (res.ok) {
        clearAlertDraft();
        setStatus("Configuración aplicada al conectar Telegram.");
      }
    } catch {
      /* ignore */
    }
  }

  function stopPolling() {
    if (pollTimer.current) {
      clearInterval(pollTimer.current);
      pollTimer.current = null;
    }
  }

  function cancelLink() {
    stopPolling();
    setLinking(false);
    setLinkUrl(null);
    setLinkCode(null);
    setLinkExpiresAt(null);
    setQrDataUrl(null);
  }

  function startPolling(code: string) {
    stopPolling();
    let tries = 0;
    const maxTries = Math.floor(LINK_MS / 2000);
    pollTimer.current = setInterval(async () => {
      tries += 1;
      if (tries > maxTries) {
        cancelLink();
        setStatus("El enlace venció, genera otro");
        return;
      }
      try {
        const poll = await fetch(`/api/account/link?code=${encodeURIComponent(code)}`);
        if (poll.status === 410) {
          cancelLink();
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
          setLinkExpiresAt(null);
          setStatus("");
          const draft = readAlertDraft();
          if (draft) {
            setConfigured(true);
            setMode(draft.mode);
            setRules(draft.rules);
            if (draft.nickname) setNickname(draft.nickname);
            void applyDraftAfterLink(draft.mode, draft.rules, draft.nickname || acc.account?.nickname || "");
          }
        }
      } catch {
        /* keep polling */
      }
    }, 2000);
  }

  async function connectLink(openMobile: boolean) {
    setLinking(true);
    setStatus("");
    try {
      const draft = readAlertDraft();
      const res = await fetch("/api/account/link", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          nickname: nickname || draft?.nickname || "",
          districtId: district.id,
          cropId: crop.id,
          mode: draft?.mode || mode,
          hora: (draft?.rules || rules).resumen.hora,
          inmediato: (draft?.rules || rules).inmediato,
          rules: draft?.rules || rules,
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
      setLinkExpiresAt(Date.now() + LINK_MS);
      setRemainMs(LINK_MS);
      if (openMobile) window.open(json.url, "_blank", "noopener,noreferrer");
      startPolling(json.code);
    } catch {
      setLinking(false);
      setStatus("No se pudo conectar.");
    }
  }

  async function saveNickname() {
    writeLocalNickname(nickname);
    if (!linked) return;
    try {
      await fetch("/api/account", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          nickname,
          districtId: district.id,
          cropId: crop.id,
          mode,
          hora: rules.resumen.hora,
          inmediato: rules.inmediato,
          rules,
        }),
      });
    } catch {
      /* ignore */
    }
  }

  const avisosSummary = (() => {
    if (!configured && !linked) return { text: "Sin configurar", tone: "muted" as const };
    if (configured && !linked) {
      return {
        text: `Configurados · falta conectar Telegram · Resumen a las ${formatHoraPedido(rules.resumen.hora)} · ${mode === "recomendado" ? "Recomendado" : "Personalizado"}`,
        tone: "amber" as const,
      };
    }
    return {
      text: `🟢 Activos · Resumen a las ${formatHoraPedido(rules.resumen.hora)} · ${mode === "recomendado" ? "Recomendado" : "Personalizado"}`,
      tone: "ok" as const,
    };
  })();

  return (
    <main id="contenido" className="mx-auto w-full max-w-3xl px-4 py-5 sm:py-8">
      <h1 className="sr-only">Mi cuenta</h1>

      <section className="card flex items-center gap-4 p-4 sm:p-5">
        <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-brand-green-900 text-xl font-extrabold text-white">
          {initial}
        </span>
        <div className="min-w-0 flex-1">
          <label className="block text-xs font-extrabold uppercase tracking-wide text-ink-soft">
            Apodo
            <input
              className="mt-1 w-full rounded-xl border border-card-border bg-cream px-3 py-2 text-base font-extrabold text-ink"
              value={nickname}
              placeholder="Don Eladio"
              onChange={(e) => setNickname(e.target.value)}
              onBlur={() => void saveNickname()}
            />
          </label>
          <p className="mt-1 text-sm font-semibold text-ink-soft">
            {district.name} · {crop.name}
          </p>
        </div>
        <Art className="hidden h-16 w-16 shrink-0 sm:block" />
      </section>

      <section className="card mt-4 p-4">
        <h2 className="text-sm font-extrabold">Tu chacra</h2>
        <dl className="mt-3 grid gap-2 text-sm sm:grid-cols-3">
          <div>
            <dt className="text-xs font-bold uppercase tracking-wide text-ink-soft">Distrito</dt>
            <dd className="font-extrabold">{district.name}</dd>
          </div>
          <div>
            <dt className="text-xs font-bold uppercase tracking-wide text-ink-soft">Cultivo</dt>
            <dd className="font-extrabold">{crop.name}</dd>
          </div>
          <div>
            <dt className="text-xs font-bold uppercase tracking-wide text-ink-soft">Altitud</dt>
            <dd className="font-extrabold">{formatMeters(district.elevationM)}</dd>
          </div>
        </dl>
        <button
          type="button"
          className="mt-4 w-full rounded-xl border border-card-border px-3 py-2 text-sm font-extrabold text-brand-green-900"
          onClick={() => setPickerOpen(true)}
        >
          Cambiar
        </button>
      </section>

      <section className="card mt-4 p-4">
        <h2 className="text-sm font-extrabold">Tus avisos</h2>
        <p
          className={`mt-3 text-sm font-semibold ${
            avisosSummary.tone === "amber"
              ? "text-[#7a5a00]"
              : avisosSummary.tone === "ok"
                ? "text-ink"
                : "text-ink-soft"
          }`}
        >
          {avisosSummary.text}
        </p>
        <button
          type="button"
          className="mt-3 w-full rounded-xl border border-card-border px-3 py-2 text-sm font-extrabold text-brand-green-900"
          onClick={() => setAlertsOpen(true)}
        >
          Editar avisos
        </button>
        <p className="mt-3 text-sm font-semibold text-ink-soft">
          {linked ? (
            <>
              Telegram: Conectado como {nickname || "Telegram"} ·{" "}
              <button
                type="button"
                className="font-extrabold text-brand-green-900 underline"
                onClick={async () => {
                  await fetch("/api/account/logout", { method: "POST" });
                  setLinked(false);
                }}
              >
                Desconectar
              </button>
            </>
          ) : (
            <>
              Telegram: sin conectar ·{" "}
              <button
                type="button"
                className="font-extrabold text-brand-green-900 underline"
                disabled={linking}
                onClick={() => void connectLink(!desktop)}
              >
                {linking ? "Esperando…" : "Conectar"}
              </button>
            </>
          )}
        </p>
        {linking ? (
          <div className="mt-3 rounded-xl border border-card-border bg-cream p-3">
            {linkUrl && desktop ? (
              <>
                <p className="text-sm font-extrabold text-ink">Escanéalo con tu celular</p>
                {qrDataUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={qrDataUrl}
                    alt="Código QR para conectar Telegram"
                    className="mx-auto mt-3 h-[200px] w-[200px] rounded-lg bg-white p-2"
                    width={200}
                    height={200}
                  />
                ) : (
                  <div className="skeleton mx-auto mt-3 h-[200px] w-[200px] rounded-lg" aria-label="Generando QR" />
                )}
                <a
                  href={`tg://resolve?domain=${BOT}&start=link_${linkCode ?? ""}`}
                  className="mt-3 inline-flex min-h-10 items-center justify-center rounded-xl border border-card-border px-3 text-sm font-extrabold text-brand-green-900"
                >
                  Abrir Telegram Desktop
                </a>
              </>
            ) : (
              <p className="text-sm font-semibold text-ink-soft">Abre Telegram y confirma la conexión.</p>
            )}
            <div className="mt-3 flex flex-wrap items-center gap-3">
              <p className="text-sm font-extrabold text-ink">Quedan {formatRemain(remainMs)}</p>
              <button
                type="button"
                className="rounded-xl border border-card-border px-3 py-2 text-sm font-extrabold text-brand-green-900"
                onClick={cancelLink}
              >
                Cancelar
              </button>
            </div>
          </div>
        ) : null}
        {status ? <p className="mt-2 text-sm font-semibold text-ink-soft">{status}</p> : null}
      </section>

      <p className="mt-6 text-xs leading-relaxed text-ink-soft">
        Guardamos solo el id de Telegram, el apodo y la chacra. No pedimos número de teléfono ni correo.{" "}
        <button
          type="button"
          className="font-semibold underline underline-offset-2 hover:text-brand-green-900"
          onClick={async () => {
            if (linked) await fetch("/api/account", { method: "DELETE" });
            clearAlertDraft();
            setLinked(false);
            setConfigured(false);
            setNickname("");
            setMode("recomendado");
            setRules(recommendedRules());
            restartSession();
          }}
        >
          Empezar de nuevo
        </button>
      </p>

      {alertsOpen ? (
        <AlertsModal
          open
          onClose={() => {
            setAlertsOpen(false);
            const draft = readAlertDraft();
            if (draft) {
              setConfigured(true);
              setMode(draft.mode);
              setRules(draft.rules);
            } else if (linked) {
              setConfigured(true);
            }
          }}
          districtId={district.id}
          districtName={district.name}
          cropId={crop.id}
          cropName={crop.name}
          details={semaforo?.details ?? null}
          hours={hours}
          onFarmChange={setFarm}
        />
      ) : null}
    </main>
  );
}
