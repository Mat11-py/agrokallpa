"use client";

import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { useFarm } from "@/components/farm-provider";
import { getCrop } from "@/lib/crops";
import { getDistrict } from "@/lib/districts";
import { templateMessage } from "@/lib/message";

export function AlertsBoard() {
  const { districtId, cropId, bundle } = useFarm();
  const district = getDistrict(districtId);
  const crop = getCrop(cropId);
  const semaforo = bundle.semaforos.find((row) => row.district_id === district.id && row.crop_id === crop.id);
  const [preview, setPreview] = useState("");
  const [qr, setQr] = useState<string | null>(null);
  const deepLink = `https://t.me/AgroKallpaBot?start=${district.id}_${crop.id}`;

  useEffect(() => {
    let cancelled = false;
    QRCode.toDataURL(deepLink, { width: 180, margin: 1 })
      .then((url) => {
        if (!cancelled) setQr(url);
      })
      .catch(() => {
        if (!cancelled) setQr(null);
      });
    return () => {
      cancelled = true;
    };
  }, [deepLink]);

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

  return (
    <main id="contenido" className="mx-auto w-full max-w-5xl px-4 py-5 sm:py-8">
      <h1 className="text-2xl font-extrabold tracking-tight">Alertas</h1>
      <p className="mt-1 max-w-[65ch] text-sm text-ink-soft">
        Recibe el aviso de {district.name} · {crop.name} en Telegram.
      </p>

      <ol className="mt-6 grid gap-3 sm:grid-cols-3">
        {[
          "Abre Telegram con el botón de abajo",
          "Pulsa Iniciar en el chat del bot",
          "Listo: te llega el resumen de tu chacra",
        ].map((step, index) => (
          <li key={step} className="card p-4">
            <p className="text-sm font-extrabold text-brand-lime-500">Paso {index + 1}</p>
            <p className="mt-2 text-sm font-semibold leading-relaxed">{step}</p>
          </li>
        ))}
      </ol>

      <div className="mt-6 grid gap-4 lg:grid-cols-[minmax(0,1fr)_240px]">
        <div className="card mx-auto w-full max-w-sm overflow-hidden bg-[#0f1a12] p-3 text-cream">
          <div className="rounded-[1.5rem] bg-[#1c2b20] p-3">
            <p className="text-center text-xs font-bold opacity-80">AgroKallpaBot</p>
            <div className="mt-4 rounded-2xl rounded-bl-sm bg-[#2f4a34] p-3 text-sm leading-relaxed whitespace-pre-wrap">
              {preview || "Armando el aviso…"}
            </div>
          </div>
        </div>
        <div className="card flex flex-col items-center justify-center p-4 text-center">
          <p className="text-sm font-extrabold">Desde la computadora</p>
          <p className="mt-1 text-xs text-ink-soft">Escanea el código con el celular</p>
          {qr ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={qr} alt="Código QR para abrir AgroKallpaBot en Telegram" className="mt-3 h-40 w-40 rounded-xl border border-card-border bg-white p-2" />
          ) : (
            <div className="skeleton mt-3 h-40 w-40 rounded-xl" aria-label="Generando QR" />
          )}
        </div>
      </div>

      <a className="telegram-cta mt-6" href={deepLink} target="_blank" rel="noreferrer">
        Recibir avisos en Telegram
      </a>
      <p className="mt-3 text-xs text-ink-soft">Así te llegará el aviso</p>
    </main>
  );
}
