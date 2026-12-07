"use client";

import dynamic from "next/dynamic";
import { useFarm } from "@/components/farm-provider";
import { getCrop } from "@/lib/crops";
import { getDistrict } from "@/lib/districts";

const ForecastMap = dynamic(() => import("@/components/forecast-map").then((m) => m.ForecastMap), {
  ssr: false,
  loading: () => <div className="skeleton map-fullscreen w-full" aria-label="Cargando mapa" />,
});

export function MapBoard() {
  const { districtId, cropId, setFarm } = useFarm();
  const district = getDistrict(districtId);
  const crop = getCrop(cropId);

  return (
    <main id="contenido" className="relative flex min-h-0 w-full flex-1 flex-col lg:min-h-screen">
      <h1 className="sr-only">
        Mapa · {district.name} · {crop.name}
      </h1>
      <ForecastMap selectedDistrict={district.id} onSelectDistrict={(id) => setFarm(id, crop.id)} />
    </main>
  );
}
