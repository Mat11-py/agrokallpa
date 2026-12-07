"use client";

import { useMemo } from "react";
import { useFarm } from "@/components/farm-provider";
import { DISTRICTS } from "@/lib/districts";
import { colorFor, scaleRange } from "@/lib/map-colors";
import { formatTempC } from "@/lib/format";
import { getCrop } from "@/lib/crops";
import { getDistrict } from "@/lib/districts";

function MiniDomain({
  title,
  values,
}: {
  title: string;
  values: { id: string; lat: number; lon: number; t: number | null }[];
}) {
  const range = scaleRange("t_c");
  const latMin = -10.264;
  const latMax = -8.403;
  const lonMin = -78.033;
  const lonMax = -77.104;
  const w = 220;
  const h = 160;

  function x(lon: number) {
    return ((lon - lonMin) / (lonMax - lonMin)) * w;
  }
  function y(lat: number) {
    return ((latMax - lat) / (latMax - latMin)) * h;
  }

  return (
    <figure className="rounded-xl border border-card-border bg-cream/80 p-3">
      <figcaption className="text-xs font-extrabold text-ink">{title}</figcaption>
      <svg viewBox={`0 0 ${w} ${h}`} className="mt-2 h-40 w-full" role="img" aria-label={title}>
        <rect x="0" y="0" width={w} height={h} fill="#d8d8d8" rx="8" />
        {values.map((v) => {
          if (v.t == null) return null;
          const [r, g, b] = colorFor("t_c", v.t, range.min, range.max);
          return <circle key={v.id} cx={x(v.lon)} cy={y(v.lat)} r="7" fill={`rgb(${r},${g},${b})`} stroke="#fff" strokeWidth="1.2" />;
        })}
      </svg>
      <p className="mt-1 text-[10px] font-semibold text-ink-soft">Misma escala de color · °C</p>
    </figure>
  );
}

export function HowBoard() {
  const { bundle, districtId, cropId } = useFarm();
  const district = getDistrict(districtId);
  const crop = getCrop(cropId);
  const semaforo = bundle.semaforos.find((row) => row.district_id === district.id && row.crop_id === crop.id);
  const details = semaforo?.details;

  const mini = useMemo(() => {
    const byDistrict = new Map<string, { tLocal: number | null; tGlobal: number | null }>();
    for (const row of bundle.forecasts) {
      const prev = byDistrict.get(row.district_id) ?? { tLocal: null, tGlobal: null };
      const t = row.t_c;
      prev.tLocal = prev.tLocal == null ? t : Math.min(prev.tLocal, t);
      if (row.t_ref27_c != null) {
        prev.tGlobal = prev.tGlobal == null ? row.t_ref27_c : Math.min(prev.tGlobal, row.t_ref27_c);
      }
      byDistrict.set(row.district_id, prev);
    }
    const global = DISTRICTS.map((d) => ({
      id: d.id,
      lat: d.lat,
      lon: d.lon,
      t: byDistrict.get(d.id)?.tGlobal ?? null,
    }));
    const local = DISTRICTS.map((d) => ({
      id: d.id,
      lat: d.lat,
      lon: d.lon,
      t: byDistrict.get(d.id)?.tLocal ?? null,
    }));
    return { global, local };
  }, [bundle.forecasts]);

  return (
    <main id="contenido" className="mx-auto w-full max-w-5xl px-4 py-5 sm:py-8">
      <h1 className="text-2xl font-extrabold tracking-tight">Cómo funciona</h1>
      <p className="mt-1 max-w-[65ch] text-sm text-ink-soft">
        Para el jurado y para quien quiera entender de dónde sale el aviso.
      </p>

      <section className="mt-6 grid gap-3 md:grid-cols-3">
        {[
          { title: "Pronóstico global", body: "El GFS mira el clima a ~27 km. Mezcla valle, ladera y nevado en una sola celda." },
          { title: "Modelo AgroKallpa", body: "Nuestro modelo V8 baja esa información a ~3 km, celda por celda, con el relieve real." },
          { title: "Tu chacra", body: `Semáforos y frases para ${district.name} · ${crop.name}, sin recetas de agroquímicos.` },
        ].map((item) => (
          <article key={item.title} className="card p-4">
            <h2 className="text-base font-extrabold">{item.title}</h2>
            <p className="mt-2 text-sm leading-relaxed text-ink-soft">{item.body}</p>
          </article>
        ))}
      </section>

      <section className="card mt-6 p-5">
        <h2 className="text-lg font-extrabold">Global vs AgroKallpa</h2>
        <p className="mt-2 text-sm text-ink-soft">
          Dos vistas del mismo dominio, con la misma escala de color. Izquierda: mínima del pronóstico global (~27 km).
          Derecha: mínima AgroKallpa (~3 km).
        </p>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <MiniDomain title="Pronóstico global" values={mini.global} />
          <MiniDomain title="AgroKallpa 3 km" values={mini.local} />
        </div>
        {details ? (
          <p className="mt-4 text-sm text-ink-soft">
            En {district.name}, la mínima local es {formatTempC(details.s1.t_min_2m)}
            {details.s1.t_ref27_c === null ? "." : ` frente a ${formatTempC(details.s1.t_ref27_c)} del global.`}
          </p>
        ) : null}
      </section>

      <section className="card mt-6 p-5">
        <p className="text-sm leading-relaxed text-ink-soft">
          Se corrige un salto artificial a las 7 p. m. que aparece en temperatura, humedad y viento.
        </p>
        <h2 className="mt-6 text-lg font-extrabold">¿Qué tan confiable es?</h2>
        <p className="mt-2 max-w-[70ch] text-sm leading-relaxed text-ink-soft">
          En validación, el error típico de temperatura del modelo es cerca de 1 °C, frente a cerca de 2 °C de la
          referencia climatológica. El viento sigue siendo lo más difícil (±1,6 m/s). Por eso no recomendamos ventanas
          de fumigación. Los umbrales son referenciales y se pueden calibrar por variedad local.
        </p>
      </section>
    </main>
  );
}
