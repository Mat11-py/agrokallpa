"use client";

import { useMemo, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { HourlyChart } from "@/components/hourly-chart";
import { IconFrost, IconLeaf, LevelIcon } from "@/components/icons";
import { OtherCropDialog } from "@/components/other-crop-dialog";
import { CROPS, getCrop, type CropId } from "@/lib/crops";
import { getDemoConsult, LEVEL_LABEL, LEVEL_LABEL_S2 } from "@/lib/demo";
import { DISTRICTS, getDistrict } from "@/lib/districts";

function formatC(value: number) {
  return `${value.toFixed(1).replace(".", ",")} °C`;
}

export function ConsultBoard() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const district = getDistrict(params.get("d") ?? undefined);
  const crop = getCrop(params.get("c") ?? undefined);
  const demo = useMemo(() => getDemoConsult(crop.id), [crop.id]);
  const [copied, setCopied] = useState(false);

  function setQuery(nextDistrict: string, nextCrop: CropId) {
    const q = new URLSearchParams();
    q.set("d", nextDistrict);
    q.set("c", nextCrop);
    router.replace(`${pathname}?${q.toString()}`, { scroll: false });
  }

  const preview = [
    `${demo.s1 === "rojo" || demo.s2 === "rojo" ? "🔴" : demo.s1 === "amarillo" || demo.s2 === "amarillo" ? "🟡" : "🟢"} AgroKallpa · ${district.name} · ${crop.name}`,
    `Helada: mínima esperada ${formatC(demo.tMin2m)} a las ${demo.tMinHour}${demo.tCanopy !== null ? ` (dosel ${formatC(demo.tCanopy)})` : ""}. Viento: ${demo.windLabel.toLowerCase()}.`,
    demo.clearSky ? "Cielo despejado: mayor probabilidad de helada radiativa." : null,
    `${crop.pathogen}: ${demo.streakHours} h seguidas favorables (${LEVEL_LABEL_S2[demo.s2].toLowerCase()}).`,
    "Umbrales referenciales. Más info: agrokallpa.vercel.app",
  ]
    .filter(Boolean)
    .join("\n");

  async function copyPreview() {
    await navigator.clipboard.writeText(preview);
    setCopied(true);
  }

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
            <article className="diagnostic anden-active p-3 sm:p-4" aria-labelledby="paso-helada">
              <div className="flex items-start justify-between gap-3">
                <h2 id="paso-helada" className="flex items-center gap-2 text-lg font-extrabold">
                  <IconFrost className="h-5 w-5" />
                  Helada nocturna
                </h2>
                <p className={`level-chip level-${demo.s1}`}>
                  <LevelIcon level={demo.s1} className="h-5 w-5" />
                  {LEVEL_LABEL[demo.s1]}
                </p>
              </div>
              <p className="mt-1 text-xs text-ink-soft sm:text-sm">Próximas 48 h · 00:00–07:00, hora Perú</p>
              <dl className="mt-3 grid grid-cols-2 gap-2">
                <div>
                  <dt className="text-[0.7rem] font-bold uppercase tracking-wide text-ink-soft">Mínima a 2 m</dt>
                  <dd className="text-xl font-extrabold">{formatC(demo.tMin2m)}</dd>
                </div>
                {demo.tCanopy !== null ? (
                  <div>
                    <dt className="text-[0.7rem] font-bold uppercase tracking-wide text-ink-soft">Mínima a ras de dosel</dt>
                    <dd className="text-xl font-extrabold">{formatC(demo.tCanopy)}</dd>
                  </div>
                ) : (
                  <div>
                    <dt className="text-[0.7rem] font-bold uppercase tracking-wide text-ink-soft">Evaluación</dt>
                    <dd className="text-sm font-extrabold">T a 2 m</dd>
                  </div>
                )}
                <div>
                  <dt className="text-[0.7rem] font-bold uppercase tracking-wide text-ink-soft">Hora de la mínima</dt>
                  <dd className="text-base font-extrabold">{demo.tMinHour}</dd>
                </div>
                <div>
                  <dt className="text-[0.7rem] font-bold uppercase tracking-wide text-ink-soft">Viento nocturno</dt>
                  <dd className="text-base font-extrabold">{demo.windLabel}</dd>
                </div>
              </dl>
              {demo.clearSky ? (
                <p className="mt-2 text-sm font-bold">Cielo despejado: mayor probabilidad de helada radiativa</p>
              ) : null}
              <div className="shelf mt-3" aria-label="Comparación de mínima IA a 3 km y referencia global a 27 km">
                <p className="shelf-upper text-sm font-semibold">Ref. global (27 km): {formatC(demo.tRef27)}</p>
                <p className="shelf-lower text-sm font-extrabold">
                  Mínima IA (3 km): {formatC(demo.tMin2m)}
                  <span className="mt-0.5 block sm:mt-0 sm:inline"> · corrección local: {formatC(demo.correction)}</span>
                </p>
              </div>
              <p className="mt-2 max-w-[70ch] text-xs leading-relaxed text-ink-soft sm:text-sm">{demo.s1Note}</p>
            </article>

            <article className="diagnostic p-3 sm:p-4" aria-labelledby="paso-fito">
              <div className="flex items-start justify-between gap-3">
                <h2 id="paso-fito" className="flex items-center gap-2 text-lg font-extrabold">
                  <IconLeaf className="h-5 w-5" />
                  Presión fitosanitaria
                </h2>
                <p className={`level-chip level-${demo.s2}`}>
                  <LevelIcon level={demo.s2} className="h-5 w-5" />
                  {LEVEL_LABEL_S2[demo.s2]}
                </p>
              </div>
              <p className="mt-1 text-xs text-ink-soft sm:text-sm">
                {crop.pathogen} · racha en las próximas 72 h
              </p>
              <p className="mt-2 text-2xl font-extrabold">{demo.streakHours} h seguidas</p>
              {demo.rainFlag ? (
                <p className="mt-1 text-sm font-bold">Posible lluvia en las próximas 24 h.</p>
              ) : null}
            </article>
          </div>
        </div>
        <div className="mx-auto mt-3 w-full max-w-6xl">
          <p className="text-sm text-ink-soft">
            Guías oficiales: TODO_URL_SENAMHI · TODO_URL_MIDAGRI · TODO_URL_CIP
          </p>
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
          <p className="mt-1 text-sm text-ink-soft">
            24 h de ejemplo, hora Perú. La serie de 72 h llega con la corrida real.
          </p>
          <div className="mt-3">
            <HourlyChart hours={demo.hours} />
          </div>
        </div>
      </section>

      <section className="anden px-3 py-4 sm:px-4" aria-labelledby="paso-mapa">
        <div className="mx-auto w-full max-w-6xl">
          <h2 id="paso-mapa" className="text-lg font-extrabold">
            Mapa a 3 km
          </h2>
          <p className="mt-1 max-w-[65ch] text-sm leading-relaxed text-ink-soft">
            El mapa interactivo se carga después. En esta fase solo queda el lugar del mapa.
          </p>
          <div className="mt-3 flex min-h-28 items-center justify-center bg-[color:color-mix(in_srgb,var(--brand-blue-700)_8%,var(--snow))] px-4 text-center text-sm font-bold text-ink-soft">
            Dominio del modelo · 8 distritos · sin localidades fuera de la grilla
          </div>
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
            <p className="mb-2 text-xs font-extrabold uppercase tracking-wide text-ink-soft">Vista previa · ejemplo</p>
            <div className="tg-bubble text-sm leading-relaxed">{preview}</div>
            <button
              type="button"
              className="mt-3 rounded-lg border border-brand-green-900 px-3 py-2 text-sm font-extrabold"
              onClick={copyPreview}
            >
              {copied ? "Mensaje copiado" : "Copiar mensaje"}
            </button>
          </div>
        </div>
      </section>
    </main>
  );
}
