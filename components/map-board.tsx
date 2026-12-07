"use client";

import dynamic from "next/dynamic";
import { useFarm } from "@/components/farm-provider";
import { getCrop } from "@/lib/crops";
import { getDistrict } from "@/lib/districts";

const ForecastMap = dynamic(() => import("@/components/forecast-map").then((m) => m.ForecastMap), {
  ssr: false,
  loading: () => <div className="skeleton h-[70vh] min-h-[420px] w-full" aria-label="Cargando mapa" />,
});

export function MapBoard() {
  const { districtId, cropId, setFarm } = useFarm();
  const district = getDistrict(districtId);
  const crop = getCrop(cropId);

  return (
    <main id="contenido" className="mx-auto flex w-full max-w-6xl flex-1 flex-col px-4 py-5 sm:py-8">
      <h1 className="text-2xl font-extrabold tracking-tight">Mapa</h1>
      <p className="mt-1 max-w-[65ch] text-sm text-ink-soft">
        Mira el clima de todo el Callejón de Huaylas, quebrada por quebrada. El color no es un semáforo.
      </p>
      <p className="mt-2 text-sm font-semibold text-ink-soft">
        Chacra activa: {district.name} · {crop.name}
      </p>
      <div className="card mt-4 flex-1 overflow-hidden p-2 sm:p-3">
        <ForecastMap
          selectedDistrict={district.id}
          onSelectDistrict={(id) => setFarm(id, crop.id)}
        />
      </div>
      <p className="mt-3 text-sm text-ink-soft">Toca un pueblo para ver su pronóstico.</p>
    </main>
  );
}
