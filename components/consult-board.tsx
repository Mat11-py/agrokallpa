"use client";

import dynamic from "next/dynamic";
import { useEffect, useMemo, useRef, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { IconFrost, IconLeaf, LevelIcon } from "@/components/icons";
import { OtherCropDialog } from "@/components/other-crop-dialog";
import { CROPS, getCrop, type CropId } from "@/lib/crops";
import { DISTRICTS, getDistrict } from "@/lib/districts";
import { templateMessage } from "@/lib/message";
import { hourFlags } from "@/lib/shading";
import { formatHourPe } from "@/lib/time";
import { LEVEL_LABEL, LEVEL_LABEL_S2, type ConsultBundle, type HourPoint } from "@/lib/types";

const HourlyChart = dynamic(() => import("@/components/hourly-chart").then((m) => m.HourlyChart), {
  ssr: false,
  loading: () => <p className="text-sm font-semibold">Cargando evolución horaria…</p>,
});

const ForecastMap = dynamic(() => import("@/components/forecast-map").then((m) => m.ForecastMap), {
  ssr: false,
  loading: () => <p className="text-sm font-semibold">El mapa se carga al llegar a este andén.</p>,
});

function formatC(value: number) {
  return `${value.toFixed(1).replace(".", ",")} °C`;
}

export function ConsultBoard({ bundle }: { bundle: ConsultBundle }) {
  const pathname = usePathname();
  const params = useSearchParams();
  const [districtId, setDistrictId] = useState(() => getDistrict(params.get("d") ?? undefined).id);
  const [cropId, setCropId] = useState(() => getCrop(params.get("c") ?? undefined).id);
  const district = getDistrict(districtId);
  const crop = getCrop(cropId);
  const [copied, setCopied] = useState(false);
  const [preview, setPreview] = useState("");
  const [previewSource, setPreviewSource] = useState<"plantilla" | "groq">("plantilla");
  const mapHost = useRef<HTMLDivElement>(null);
  const [showMap, setShowMap] = useState(false);

  const semaforo = useMemo(
    () => bundle.semaforos.find((row) => row.district_id === district.id && row.crop_id === crop.id),
    [bundle.semaforos, district.id, crop.id],
  );

  const hours: HourPoint[] = useMemo(() => {
    const start = bundle.run.created_at;
    return bundle.forecasts
      .filter((row) => row.district_id === district.id)
      .map((row) => {
        const flags = hourFlags(row, crop.id, start);
        return {
          hour: formatHourPe(row.valid_utc),
          stamp: row.valid_utc,
          t: row.t_c,
          rh: row.rh,
          tRef: row.t_ref27_c,
          frost: flags.frost,
          pathogen: flags.pathogen,
        };
      });
  }, [bundle.forecasts, bundle.run.created_at, crop.id, district.id]);

  function setQuery(nextDistrict: string, nextCrop: CropId) {
    setDistrictId(nextDistrict);
    setCropId(nextCrop);
    const q = new URLSearchParams();
    q.set("d", nextDistrict);
    q.set("c", nextCrop);
    window.history.replaceState(null, "", `${pathname}?${q.toString()}`);
  }

  useEffect(() => {
    function onPop() {
      const q = new URLSearchParams(window.location.search);
      setDistrictId(getDistrict(q.get("d") ?? undefined).id);
      setCropId(getCrop(q.get("c") ?? undefined).id);
    }
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  useEffect(() => {
    if (!semaforo) return;
    const local = templateMessage(district.name, semaforo.details);
    setPreview(local);
    setPreviewSource("plantilla");
    const ctrl = new AbortController();
    fetch(`/api/preview?d=${district.id}&c=${crop.id}`, { signal: ctrl.signal })
      .then((res) => (res.ok ? res.json() : null))
      .then((json: { text?: string; source?: "plantilla" | "groq" } | null) => {
        if (json?.text) {
          setPreview(json.text);
          setPreviewSource(json.source === "groq" ? "groq" : "plantilla");
        }
      })
      .catch(() => undefined);
    return () => ctrl.abort();
  }, [crop.id, district.id, district.name, semaforo]);

  useEffect(() => {
    const node = mapHost.current;
    if (!node) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) setShowMap(true);
      },
      { rootMargin: "200px" },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  async function copyPreview() {
    await navigator.clipboard.writeText(preview);
    setCopied(true);
  }

  const details = semaforo?.details;

  return (
    <main id="contenido" className="flex w-full flex-1 flex-col">
      <section className="anden px-3 py-3 sm:px-4" aria-labelledby="paso-lugar">
        <div className="mx-auto grid w-full max-w-6xl gap-4 lg:grid-cols-[minmax(0,0.92fr)_minmax(0,1.08fr)] lg:items-start">
          <div>
            <h1 id="paso-lugar" className="text-lg font-extrabold tracking-tight sm:text-xl">
              Lugar y cultivo
            </h1>
            <p className="mt-1 max-w-[65ch] text-sm leading-relaxed text-ink-soft">
              Distrito de la grilla y cultivo con reglas. Elevación promedio de la zona (celda 3 km): {district.elevationM} m.
            </p>
            <div className="mt-3 grid grid-cols-4 gap-1.5 sm:gap-2">
              {DISTRICTS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className="district-cell rounded-lg border border-[color:color-mix(in_srgb,var(--brand-green-900)_28%,white)] bg-snow px-1.5 py-1.5 text-left sm:px-2"
                  aria-pressed={item.id === district.id}
                  onClick={() => setQuery(item.id, crop.id)}
                >
                  <span className="block text-xs font-extrabold sm:text-sm">{item.name}</span>
                  <span className="block text-[0.7rem] font-semibold opacity-80">{item.elevationM} m</span>
                </button>
              ))}
            </div>
            <fieldset className="mt-3">
              <legend className="text-sm font-extrabold">Cultivo</legend>
              <div className="mt-1.5 grid gap-1.5 sm:grid-cols-3">
                {CROPS.map((item) => (
                  <label
                    key={item.id}
                    className={`flex min-h-10 cursor-pointer items-center rounded-lg border px-2 py-1.5 text-xs font-bold sm:text-sm ${
                      item.id === crop.id
                        ? "border-brand-green-900 bg-brand-green-900 text-snow"
                        : "border-[color:color-mix(in_srgb,var(--brand-green-900)_28%,white)] bg-snow"
                    }`}
                  >
                    <input
                      className="sr-only"
                      type="radio"
                      name="cultivo"
                      checked={item.id === crop.id}
                      onChange={() => setQuery(district.id, item.id)}
                    />
                    {item.name}
                  </label>
                ))}
              </div>
            </fieldset>
            <div className="mt-2">
              <OtherCropDialog districtId={district.id} />
            </div>
          </div>

          <div className="grid gap-3">
            {details ? (
              <>
                <article className="diagnostic anden-active p-3 sm:p-4" aria-labelledby="paso-helada">
                  <div className="flex items-start justify-between gap-3">
                    <h2 id="paso-helada" className="flex items-center gap-2 text-lg font-extrabold">
                      <IconFrost className="h-5 w-5" />
                      Helada nocturna
                    </h2>
                    <p className={`level-chip level-${details.s1.level}`}>
                      <LevelIcon level={details.s1.level} className="h-5 w-5" />
                      {LEVEL_LABEL[details.s1.level]}
                    </p>
                  </div>
                  <p className="mt-1 text-xs text-ink-soft sm:text-sm">Próximas 48 h · 00:00–07:00, hora Perú</p>
                  <dl className="mt-3 grid grid-cols-2 gap-2">
                    <div>
                      <dt className="text-[0.7rem] font-bold uppercase tracking-wide text-ink-soft">Mínima a 2 m</dt>
                      <dd className="text-xl font-extrabold">{formatC(details.s1.t_min_2m)}</dd>
                    </div>
                    {details.s1.t_canopy !== null ? (
                      <div>
                        <dt className="text-[0.7rem] font-bold uppercase tracking-wide text-ink-soft">Mínima a ras de dosel</dt>
                        <dd className="text-xl font-extrabold">{formatC(details.s1.t_canopy)}</dd>
                      </div>
                    ) : (
                      <div>
                        <dt className="text-[0.7rem] font-bold uppercase tracking-wide text-ink-soft">Evaluación</dt>
                        <dd className="text-sm font-extrabold">T a 2 m</dd>
                      </div>
                    )}
                    <div>
                      <dt className="text-[0.7rem] font-bold uppercase tracking-wide text-ink-soft">Hora de la mínima</dt>
                      <dd className="text-base font-extrabold">{details.s1.t_min_hour_pe}</dd>
                    </div>
                    <div>
                      <dt className="text-[0.7rem] font-bold uppercase tracking-wide text-ink-soft">Viento nocturno</dt>
                      <dd className="text-base font-extrabold">{details.s1.wind_label}</dd>
                    </div>
                  </dl>
                  {details.s1.clear_sky ? (
                    <p className="mt-2 text-sm font-bold">Cielo despejado: mayor probabilidad de helada radiativa</p>
                  ) : null}
                  <div className="shelf mt-3" aria-label="Comparación de mínima IA a 3 km y referencia global a 27 km">
                    <p className="shelf-upper text-sm font-semibold">
                      Ref. global (27 km): {details.s1.t_ref27_c === null ? "sin dato" : formatC(details.s1.t_ref27_c)}
                    </p>
                    <p className="shelf-lower text-sm font-extrabold">
                      Mínima IA (3 km): {formatC(details.s1.t_min_2m)}
                      {details.s1.correction_c !== null ? (
                        <span className="mt-0.5 block sm:mt-0 sm:inline">
                          {" "}
                          · corrección local: {formatC(details.s1.correction_c)}
                        </span>
                      ) : null}
                    </p>
                  </div>
                  <p className="mt-2 max-w-[70ch] text-xs leading-relaxed text-ink-soft sm:text-sm">{details.s1.note}</p>
                </article>

                <article className="diagnostic p-3 sm:p-4" aria-labelledby="paso-fito">
                  <div className="flex items-start justify-between gap-3">
                    <h2 id="paso-fito" className="flex items-center gap-2 text-lg font-extrabold">
                      <IconLeaf className="h-5 w-5" />
                      Presión fitosanitaria
                    </h2>
                    <p className={`level-chip level-${details.s2.level}`}>
                      <LevelIcon level={details.s2.level} className="h-5 w-5" />
                      {LEVEL_LABEL_S2[details.s2.level]}
                    </p>
                  </div>
                  <p className="mt-1 text-xs text-ink-soft sm:text-sm">{details.s2.pathogen} · racha en las próximas 72 h</p>
                  <p className="mt-2 text-2xl font-extrabold">{details.s2.streak_hours} h seguidas</p>
                  {details.s2.rain_flag ? <p className="mt-1 text-sm font-bold">{details.s2.rain_note}</p> : null}
                </article>
              </>
            ) : (
              <p className="diagnostic p-3 text-sm font-bold">No hay semáforo para esta combinación en la última corrida.</p>
            )}
          </div>
        </div>
        <div className="mx-auto mt-3 w-full max-w-6xl">
          <p className="text-sm text-ink-soft">Guías oficiales: TODO_URL_SENAMHI · TODO_URL_MIDAGRI · TODO_URL_CIP</p>
          <p className="mt-1 text-sm font-semibold">Umbrales referenciales, calibrables por variedad local.</p>
          <details className="mt-2 bg-snow px-3 py-2">
            <summary className="cursor-pointer text-sm font-extrabold">¿Qué tan confiable es?</summary>
            <p className="mt-2 max-w-[70ch] text-sm leading-relaxed text-ink-soft">
              El modelo reduce el error frente al pronóstico global. En validación, el error típico de temperatura es cerca de 1,0 °C contra cerca de 2,0 °C de la referencia climatológica. El viento sigue siendo la variable más difícil (±1,6 m/s). Por eso no se recomiendan ventanas de fumigación.
            </p>
          </details>
        </div>
      </section>

      <section className="anden px-3 py-4 sm:px-4" aria-labelledby="paso-horas">
        <div className="mx-auto w-full max-w-6xl">
          <h2 id="paso-horas" className="text-lg font-extrabold">
            Evolución horaria
          </h2>
          <p className="mt-1 text-sm text-ink-soft">72 h, hora Perú. Temperatura y humedad de la celda del distrito.</p>
          <div className="mt-3">
            <HourlyChart hours={hours} />
          </div>
        </div>
      </section>

      <section className="anden px-3 py-4 sm:px-4" aria-labelledby="paso-mapa" ref={mapHost}>
        <div className="mx-auto w-full max-w-6xl">
          <h2 id="paso-mapa" className="text-lg font-extrabold">
            Mapa a 3 km
          </h2>
          <p className="mt-1 max-w-[65ch] text-sm leading-relaxed text-ink-soft">
            Solo el modelo del equipo. El color del mapa no es un semáforo.
          </p>
          <div className="mt-3">{showMap ? <ForecastMap selectedDistrict={district.id} onSelectDistrict={(id) => setQuery(id, crop.id)} /> : <p className="text-sm font-semibold">Baja hasta aquí para cargar el mapa.</p>}</div>
        </div>
      </section>

      <section className="anden px-3 py-4 sm:px-4" aria-labelledby="paso-telegram">
        <div className="mx-auto w-full max-w-6xl">
          <h2 id="paso-telegram" className="text-lg font-extrabold">
            Alertas por Telegram
          </h2>
          <p className="mt-1 max-w-[65ch] text-sm leading-relaxed text-ink-soft">
            El aviso usa solo las cifras de esta combinación. Si la redacción automática falla, llega la plantilla.
          </p>
          <a
            className="telegram-cta mt-3"
            href={`https://t.me/AgroKallpaBot?start=${district.id}_${crop.id}`}
            target="_blank"
            rel="noreferrer"
          >
            Recibir alertas en Telegram
          </a>
          <div className="mt-3">
            <p className="mb-2 text-xs font-extrabold uppercase tracking-wide text-ink-soft">
              Vista previa · {previewSource === "groq" ? "redacción validada" : "plantilla"}
            </p>
            <div className="tg-bubble text-sm leading-relaxed">{preview || "Armando el mensaje de esta combinación…"}</div>
            <button type="button" className="mt-3 rounded-lg border border-brand-green-900 px-3 py-2 text-sm font-extrabold" onClick={copyPreview}>
              {copied ? "Mensaje copiado" : "Copiar mensaje"}
            </button>
          </div>
        </div>
      </section>
    </main>
  );
}
