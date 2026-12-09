"use client";

import { useEffect, useRef, useState } from "react";
import QRCode from "qrcode";
import { AlertSettings } from "@/components/alert-settings";
import { clearAlertDraft, readAlertDraft } from "@/lib/alert-draft";
import { clampAlertRules, recommendedRules, type AlertRulesTemplate } from "@/lib/alert-rules";
import type { CropId } from "@/lib/crops";
import { writeFarmSelection } from "@/lib/farm-storage";
import type { ForecastHour, SemaforoDetails } from "@/lib/types";

const BOT = process.env.NEXT_PUBLIC_TELEGRAM_BOT_USERNAME || "AgroKallpaBot";
const LINK_MS = 10 * 60 * 1000;

function TelegramIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden fill="currentColor">
      <path d="M21.5 3.6 2.9 11.1c-1.3.5-1.3 1.2-.2 1.5l4.7 1.5 1.8 5.5c.2.7.4.9 1 .9.6 0 .8-.3 1.1-.6l2.7-2.6 5.6 4.1c1 .6 1.8.3 2-.9L22.9 5c.4-1.5-.5-2.2-1.4-1.4Z" />
    </svg>
  );
}

function formatRemain(ms: number) {
  const s = Math.max(0, Math.ceil(ms / 1000));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${String(r).padStart(2, "0")}`;
}

function StepBar({ phase }: { phase: 1 | 2 | 3 }) {
  const items = [
    { n: 1, label: "1 Conectar" },
    { n: 2, label: "2 Avisos" },
    { n: 3, label: "3 Listo" },
  ] as const;
  return (
    <div className="flex flex-wrap items-center gap-2" aria-label={`Paso ${phase} de 3`}>
      {items.map((item, i) => (
        <div key={item.n} className="flex min-w-0 items-center gap-2">
          {i > 0 ? <span className="hidden h-px w-4 bg-card-border sm:block" aria-hidden /> : null}
          <span
            className={`rounded-lg px-2.5 py-1 text-xs font-extrabold ${
              phase === item.n
                ? "bg-brand-green-900 text-white"
                : phase > item.n
                  ? "bg-brand-lime-soft text-brand-green-900"
                  : "bg-cream text-ink-soft"
            }`}
          >
            {item.label}
          </span>
        </div>
      ))}
    </div>
  );
}

export type AlertsModalProps = {
  open: boolean;
  onClose: () => void;
  districtId: string;
  districtName: string;
  cropId: CropId;
  cropName: string;
  details: SemaforoDetails | null;
  hours: ForecastHour[];
  onFarmChange?: (districtId: string, cropId: CropId) => void;
};

export function AlertsModal({
  open,
  onClose,
  districtId,
  districtName,
  cropId,
  cropName,
  details,
  hours,
  onFarmChange,
}: AlertsModalProps) {
  const [linked, setLinked] = useState(false);
  const [nickname, setNickname] = useState("");
  const [mode, setMode] = useState<"recomendado" | "personalizado">("recomendado");
  const [rules, setRules] = useState<AlertRulesTemplate>(recommendedRules());
  const [step, setStep] = useState<"connect" | "configure">("configure");
  const [ready, setReady] = useState(false);
  const [loading, setLoading] = useState(open);
  const [linking, setLinking] = useState(false);
  const [linkUrl, setLinkUrl] = useState<string | null>(null);
  const [linkCode, setLinkCode] = useState<string | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [linkExpiresAt, setLinkExpiresAt] = useState<number | null>(null);
  const [remainMs, setRemainMs] = useState(LINK_MS);
  const [desktop, setDesktop] = useState(false);
  const [status, setStatus] = useState("");
  const pollTimer = useRef<ReturnType<typeof setInterval> | null>(null);
  const dialogRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function sync() {
      setDesktop(window.matchMedia("(pointer: fine)").matches && window.innerWidth >= 1024);
    }
    sync();
    window.addEventListener("resize", sync);
    return () => window.removeEventListener("resize", sync);
  }, []);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setLoading(true);
    setReady(false);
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
        if (cancelled) return;
        if (json.linked && json.account) {
          setLinked(true);
          setNickname(json.account.nickname || "");
          setStep("configure");
          if (json.account.farm && onFarmChange) {
            onFarmChange(json.account.farm.districtId, json.account.farm.cropId as CropId);
            writeFarmSelection({
              districtId: json.account.farm.districtId,
              cropId: json.account.farm.cropId as CropId,
            });
          }
          const p = json.account.prefs;
          if (p) {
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
            setMode(draft.mode);
            setRules(draft.rules);
            if (draft.nickname) setNickname(draft.nickname);
          }
        } else {
          setLinked(false);
          setStep("connect");
          const draft = readAlertDraft();
          if (draft) {
            setMode(draft.mode);
            setRules(draft.rules);
            if (draft.nickname) setNickname(draft.nickname);
          }
        }
      })
      .catch(() => {
        if (cancelled) return;
        setLinked(false);
        setStep("connect");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, onFarmChange]);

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
    if (!open) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [open, onClose]);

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
          setStep("configure");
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
          districtId,
          cropId,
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

  if (!open) return null;

  const phase: 1 | 2 | 3 = ready && linked ? 3 : step === "connect" && !linked ? 1 : 2;

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center lg:items-center lg:p-6" role="presentation">
      <button type="button" className="absolute inset-0 bg-ink/45" aria-label="Cerrar" onClick={onClose} />
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="alerts-modal-title"
        className="relative z-10 flex max-h-[100dvh] w-full max-w-lg flex-col rounded-t-3xl bg-card shadow-[var(--shadow-card)] lg:max-h-[90vh] lg:rounded-3xl"
      >
        <div className="flex shrink-0 items-center justify-between border-b border-card-border px-6 py-4">
          <h2 id="alerts-modal-title" className="text-lg font-extrabold">
            Recibir avisos en Telegram
          </h2>
          <button
            type="button"
            className="rounded-xl px-3 py-2 text-sm font-extrabold text-brand-green-900"
            onClick={onClose}
          >
            Cerrar
          </button>
        </div>
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-6 py-6">
          <StepBar phase={phase} />
          {loading ? (
            <div className="skeleton h-40 rounded-xl" aria-label="Cargando" />
          ) : step === "connect" && !linked ? (
            <div className="flex flex-col gap-4">
              <p className="text-sm text-ink-soft">
                Conecta Telegram una sola vez. Guardamos solo el id de Telegram, el apodo y la chacra.
              </p>
              <label className="block text-sm font-extrabold">
                Apodo
                <input
                  className="mt-1 w-full rounded-xl border border-card-border bg-cream px-3 py-2 text-sm font-semibold"
                  value={nickname}
                  placeholder="Don Eladio"
                  onChange={(e) => setNickname(e.target.value)}
                />
              </label>
              <div className="flex flex-col gap-3">
                <button
                  type="button"
                  className="telegram-connect w-full disabled:opacity-60"
                  disabled={linking}
                  onClick={() => void connectLink(!desktop)}
                >
                  <TelegramIcon />
                  {linking ? "Esperando Telegram…" : "Conectar con Telegram"}
                </button>
                <button
                  type="button"
                  className="text-center text-sm font-extrabold text-brand-green-900 underline underline-offset-4"
                  onClick={() => setStep("configure")}
                >
                  Configurar avisos primero
                </button>
              </div>
              {linking ? (
                <div className="rounded-xl border border-card-border bg-cream p-3">
                  {linkUrl && desktop ? (
                    <>
                      <p className="text-sm font-extrabold">Escanéalo con tu celular</p>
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
                        <div className="skeleton mx-auto mt-3 h-[200px] w-[200px] rounded-lg" />
                      )}
                      <a
                        href={`tg://resolve?domain=${BOT}&start=link_${linkCode ?? ""}`}
                        className="mt-3 inline-flex min-h-10 w-full items-center justify-center rounded-xl border border-card-border px-3 text-sm font-extrabold text-brand-green-900"
                      >
                        Abrir Telegram Desktop
                      </a>
                    </>
                  ) : (
                    <p className="text-sm font-semibold text-ink-soft">Abre Telegram y confirma la conexión.</p>
                  )}
                  <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
                    <p className="text-sm font-extrabold">Quedan {formatRemain(remainMs)}</p>
                    <button
                      type="button"
                      className="rounded-xl border border-card-border px-3 py-2 text-sm font-extrabold"
                      onClick={cancelLink}
                    >
                      Cancelar
                    </button>
                  </div>
                </div>
              ) : null}
              {status ? <p className="text-sm font-semibold text-ink-soft">{status}</p> : null}
            </div>
          ) : (
            <AlertSettings
              cropId={cropId}
              cropName={cropName}
              districtId={districtId}
              districtName={districtName}
              details={details}
              hours={hours}
              linked={linked}
              nickname={nickname}
              initialMode={mode}
              initialRules={rules}
              onConnectRequest={() => setStep("connect")}
              onSaved={() => {
                if (linked) {
                  clearAlertDraft();
                  setReady(true);
                }
              }}
            />
          )}
        </div>
      </div>
    </div>
  );
}
