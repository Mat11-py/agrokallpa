"use client";

import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";
import QRCode from "qrcode";
import { cropArtFor } from "@/components/crop-art";
import { useFarm } from "@/components/farm-provider";
import { clearAlertDraft, readAlertDraft } from "@/lib/alert-draft";
import { clampAlertRules, recommendedRules, type AlertRulesTemplate } from "@/lib/alert-rules";
import { getCrop, type CropId } from "@/lib/crops";
import { getDistrict, ZONE_LABEL } from "@/lib/districts";
import { formatMeters } from "@/lib/format";
import { writeFarmSelection, writeLocalNickname } from "@/lib/farm-storage";

const DistrictGridMap = dynamic(
  () => import("@/components/district-grid-map").then((m) => m.DistrictGridMap),
  {
    ssr: false,
    loading: () => <div className="skeleton h-[280px] w-full rounded-xl" aria-label="Cargando mapa" />,
  },
);

const BOT = process.env.NEXT_PUBLIC_TELEGRAM_BOT_USERNAME || "AgroKallpaBot";
const LINK_MS = 10 * 60 * 1000;

function formatRemain(ms: number) {
  const s = Math.max(0, Math.ceil(ms / 1000));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${String(r).padStart(2, "0")}`;
}

export function AccountBoard() {
  const { districtId, cropId, setFarm, setPickerOpen, restartSession, setNickname: setFarmNickname, nickname: farmNick } =
    useFarm();
  const district = getDistrict(districtId);
  const crop = getCrop(cropId);
  const Art = cropArtFor(crop.id);

  const [linked, setLinked] = useState(false);
  const [nickname, setNickname] = useState(farmNick || "");
  const [mode, setMode] = useState<"recomendado" | "personalizado">("recomendado");
  const [rules, setRules] = useState<AlertRulesTemplate>(recommendedRules());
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
        } else {
          const draft = readAlertDraft();
          if (draft) {
            setMode(draft.mode);
            setRules(draft.rules);
            if (draft.nickname) setNickname(draft.nickname);
          } else if (farmNick) {
            setNickname(farmNick);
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
    setFarmNickname(nickname);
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

  async function startOver() {
    if (linked) await fetch("/api/account", { method: "DELETE" });
    clearAlertDraft();
    setLinked(false);
    setNickname("");
    setMode("recomendado");
    setRules(recommendedRules());
    restartSession();
  }

  return (
    <main id="contenido" className="mx-auto w-full max-w-[1200px] px-4 py-5 sm:py-8">
      <h1 className="text-2xl font-extrabold tracking-tight">Mi cuenta</h1>
      <p className="mt-1 text-sm text-ink-soft">Tu perfil y tu chacra. Sin teléfono ni contraseña.</p>

      <div className="mt-5 grid gap-4 lg:grid-cols-2 lg:items-start">
        <section className="card flex flex-col gap-4 p-5 sm:p-6">
          <div className="flex flex-col items-center text-center sm:items-start sm:text-left">
            <span className="flex h-20 w-20 items-center justify-center rounded-full bg-brand-green-900 text-2xl font-extrabold text-white">
              {initial}
            </span>
            <label className="mt-4 w-full text-xs font-extrabold uppercase tracking-wide text-ink-soft">
              Apodo
              <input
                className="mt-1 w-full rounded-xl border border-card-border bg-cream px-3 py-2 text-base font-extrabold text-ink"
                value={nickname}
                placeholder="Don Eladio"
                onChange={(e) => setNickname(e.target.value)}
                onBlur={() => void saveNickname()}
              />
            </label>
          </div>

          <div className="rounded-xl border border-card-border bg-cream/60 px-3 py-3 text-sm font-semibold text-ink-soft">
            {linked ? (
              <p>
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
              </p>
            ) : (
              <div className="space-y-3">
                <button
                  type="button"
                  className="telegram-connect w-full disabled:opacity-60"
                  disabled={linking}
                  onClick={() => void connectLink(!desktop)}
                >
                  {linking ? "Esperando Telegram…" : "Conectar con Telegram"}
                </button>
                {linking ? (
                  <div className="rounded-xl border border-card-border bg-card p-3">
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
                          className="mt-3 inline-flex min-h-10 w-full items-center justify-center rounded-xl border border-card-border px-3 text-sm font-extrabold text-brand-green-900"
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
            {status ? <p className="mt-2 text-sm font-semibold text-ink-soft">{status}</p> : null}
          </div>

          <p className="text-xs leading-relaxed text-ink-soft">
            Guardamos solo el id de Telegram, el apodo y la chacra. No pedimos número de teléfono ni correo.
          </p>
          <button
            type="button"
            className="w-full rounded-xl border border-card-border px-3 py-2.5 text-sm font-extrabold text-brand-green-900 hover:bg-brand-lime-soft"
            onClick={() => void startOver()}
          >
            Empezar de nuevo
          </button>
        </section>

        <section className="card space-y-4 p-5 sm:p-6">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-sm font-extrabold">Tu chacra</h2>
            <button
              type="button"
              className="rounded-xl border border-card-border px-3 py-2 text-sm font-extrabold text-brand-green-900"
              onClick={() => setPickerOpen(true)}
            >
              Cambiar
            </button>
          </div>
          <DistrictGridMap
            selectedId={district.id}
            onSelect={(id) => {
              setFarm(id, crop.id);
            }}
            className="h-[280px]"
          />
          <div className="flex items-center gap-4 rounded-xl border border-card-border bg-cream/50 p-4">
            <Art className="h-[7.5rem] w-[7.5rem] shrink-0" />
            <div className="min-w-0">
              <p className="text-lg font-extrabold">{crop.name}</p>
              <p className="mt-1 text-sm font-semibold text-ink-soft">{crop.blurb}</p>
              <p className="mt-2 text-sm font-semibold text-ink-soft">
                {district.name} · {formatMeters(district.elevationM)} · {ZONE_LABEL[district.zone]}
              </p>
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}
