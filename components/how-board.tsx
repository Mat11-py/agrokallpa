"use client";

import { useFarm } from "@/components/farm-provider";
import { formatTempC } from "@/lib/format";
import { getCrop } from "@/lib/crops";
import { getDistrict } from "@/lib/districts";

export function HowBoard() {
  const { bundle, districtId, cropId } = useFarm();
  const district = getDistrict(districtId);
  const crop = getCrop(cropId);
  const semaforo = bundle.semaforos.find((row) => row.district_id === district.id && row.crop_id === crop.id);
  const details = semaforo?.details;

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

      {details ? (
        <section className="card mt-6 p-5">
          <h2 className="text-lg font-extrabold">Comparación para {district.name}</h2>
          <p className="mt-2 text-sm text-ink-soft">
            El modelo corrige el pronóstico global. En esta corrida, la mínima local es {formatTempC(details.s1.t_min_2m)}
            {details.s1.t_ref27_c === null ? "." : ` frente a ${formatTempC(details.s1.t_ref27_c)} del global.`}
          </p>
          <div className="mt-4 grid gap-2 sm:grid-cols-2">
            <div className="rounded-xl bg-[color:#e3f1fc] px-3 py-3">
              <p className="text-xs font-bold uppercase tracking-wide text-ink-soft">Pronóstico global</p>
              <p className="mt-1 text-xl font-extrabold">
                {details.s1.t_ref27_c === null ? "sin dato" : formatTempC(details.s1.t_ref27_c)}
              </p>
            </div>
            <div className="rounded-xl bg-brand-lime-soft px-3 py-3">
              <p className="text-xs font-bold uppercase tracking-wide text-ink-soft">AgroKallpa</p>
              <p className="mt-1 text-xl font-extrabold">{formatTempC(details.s1.t_min_2m)}</p>
            </div>
          </div>
        </section>
      ) : null}

      <section className="card mt-6 p-5">
        <p className="mt-4 text-sm leading-relaxed text-ink-soft">
          Se corrige un salto artificial a las 7 p. m. (00 UTC) que aparece en temperatura, humedad y viento.
        </p>
        <h2 className="mt-6 text-lg font-extrabold">¿Qué tan confiable es?</h2>
        <p className="mt-2 max-w-[70ch] text-sm leading-relaxed text-ink-soft">
          En validación, el error típico de temperatura del modelo es cerca de 1 °C, frente a cerca de 2 °C de la
          referencia climatológica. El viento sigue siendo lo más difícil (±1,6 m/s). Por eso no recomendamos ventanas
          de fumigación. Los umbrales son referenciales y se pueden calibrar por variedad local.
        </p>
      </section>

      <section className="card mt-6 p-5">
        <h2 className="text-lg font-extrabold">Guías oficiales</h2>
        <p className="mt-2 text-sm text-ink-soft">
          Cuando el equipo confirme las URLs públicas, aquí aparecerán los avisos de SENAMHI, MIDAGRI y el CIP.
        </p>
      </section>
    </main>
  );
}
