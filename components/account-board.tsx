"use client";

import { useEffect, useRef, useState } from "react";
import QRCode from "qrcode";
import { AlertSettings } from "@/components/alert-settings";
import { DistrictChooser } from "@/components/district-chooser";
import { FarmOption } from "@/components/farm-option";
import { useFarm } from "@/components/farm-provider";
import { clearAlertDraft, readAlertDraft } from "@/lib/alert-draft";
import { clampAlertRules, recommendedRules, type AlertRulesTemplate } from "@/lib/alert-rules";
import { CROPS, getCrop, type CropId } from "@/lib/crops";
import { getDistrict } from "@/lib/districts";
import { writeFarmSelection } from "@/lib/farm-storage";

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

export function AccountBoard() {
  const { districtId, cropId, bundle, setFarm, setPickerOpen } = useFarm();
  const district = getDistrict(districtId);
  const crop = getCrop(cropId);
  const semaforo = bundle.semaforos.find((r) => r.district_id === district.id && r.crop_id === crop.id);
  const hours = bundle.forecasts.filter((r) => r.district_id === district.id).slice(0, 24);

  const [linked, setLinked] = useState(false);
  const [nickname, setNickname] = useState("");
  const [mode, setMode] = useState<"recomendado" | "personalizado">("recomendado");
  const [rules, setRules] = useState<AlertRulesTemplate>(recommendedRules());
  const [settingsKey, setSettingsKey] = useState(0);
  const [status, setStatus] = useState("");
  const [linking, setLinking] = useState(false);
  const [linkUrl, setLinkUrl] = useState<string | null>(null);
  const [linkCode, setLinkCode] = useState<string | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [linkExpiresAt, setLinkExpiresAt] = useState<number | null>(null);
  const [remainMs, setRemainMs] = useState(LINK_MS);
  const [desktop, setDesktop] = useState(false);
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
            void applyDraftAfterLink(draft.mode, draft.rules, draft.nickname || json.account.nickname || "");
          }
          setSettingsKey((k) => k + 1);
        } else {
          const draft = readAlertDraft();
          if (draft) {
            setMode(draft.mode);
            setRules(draft.rules);
            if (draft.nickname) setNickname(draft.nickname);
            setSettingsKey((k) => k + 1);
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
            setMode(draft.mode);
            setRules(draft.rules);
            if (draft.nickname) setNickname(draft.nickname);
            void applyDraftAfterLink(draft.mode, draft.rules, draft.nickname || acc.account?.nickname || "");
          }
          setSettingsKey((k) => k + 1);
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

  return (
    <main id="contenido" className="mx-auto w-full max-w-3xl px-4 py-5 sm:py-8">
      <h1 className="text-2xl font-extrabold tracking-tight">Mi cuenta</h1>
      <p className="mt-1 text-sm text-ink-soft">Configura tu chacra y tus avisos. Sin teléfono ni contraseña.</p>

      <section className="card mt-5 p-4">
        <h2 className="text-sm font-extrabold">Datos personales</h2>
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
            {linking ? (
              <div className="rounded-xl border border-card-border bg-cream p-3">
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
        <p className="mt-3 text-sm leading-relaxed text-ink-soft">
          Guardamos solo el id de Telegram, el apodo y la chacra. No pedimos número de teléfono ni correo.
        </p>
        <button
          type="button"
          className="mt-3 rounded-xl border border-semaforo-rojo px-3 py-2 text-sm font-extrabold text-semaforo-rojo"
          onClick={async () => {
            if (linked) await fetch("/api/account", { method: "DELETE" });
            clearAlertDraft();
            setLinked(false);
            setNickname("");
            setMode("recomendado");
            setRules(recommendedRules());
            setSettingsKey((k) => k + 1);
            setStatus("Datos borrados.");
          }}
        >
          {linked ? "Borrar mis datos" : "Borrar datos locales"}
        </button>
      </section>

      <section className="card mt-4 p-4">
        <h2 className="text-sm font-extrabold">Mi chacra y cultivo</h2>
        <p className="mt-2 text-base font-extrabold">
          {district.name} · {crop.name}
        </p>
        <div className="mt-3">
          <p className="text-xs font-extrabold uppercase tracking-wide text-ink-soft">Distrito</p>
          <div className="mt-2">
            <DistrictChooser
              selectedId={district.id}
              onSelect={(id) => {
                setFarm(id, crop.id);
                writeFarmSelection({ districtId: id, cropId: crop.id });
              }}
            />
          </div>
        </div>
        <div className="mt-4">
          <p className="text-xs font-extrabold uppercase tracking-wide text-ink-soft">Cultivo</p>
          <div className="mt-2 grid gap-2 sm:grid-cols-3">
            {CROPS.map((item) => (
              <FarmOption
                key={item.id}
                selected={item.id === crop.id}
                onSelect={() => {
                  setFarm(district.id, item.id);
                  writeFarmSelection({ districtId: district.id, cropId: item.id });
                }}
                className="min-h-[4.5rem] p-3"
              >
                <span className="block pr-5 text-sm font-extrabold">{item.name}</span>
                <span className="mt-1 block text-xs font-semibold text-ink-soft">{item.watches}</span>
              </FarmOption>
            ))}
          </div>
        </div>
        <button
          type="button"
          className="mt-4 w-full rounded-xl border border-card-border px-3 py-2 text-sm font-extrabold text-brand-green-900"
          onClick={() => setPickerOpen(true)}
        >
          Cambiar
        </button>
      </section>

      <section className="card mt-4 p-4">
        <h2 className="text-sm font-extrabold">Avisos</h2>
        <div className="mt-3">
          <AlertSettings
            key={settingsKey}
            cropId={crop.id}
            cropName={crop.name}
            districtId={district.id}
            districtName={district.name}
            details={semaforo?.details ?? null}
            hours={hours}
            linked={linked}
            nickname={nickname}
            initialMode={mode}
            initialRules={rules}
            onConnectRequest={() => void connectLink(!desktop)}
          />
        </div>
      </section>

    </main>
  );
}
