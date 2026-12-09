"use client";

import dynamic from "next/dynamic";
import { useState } from "react";
import { FarmOption } from "@/components/farm-option";
import { formatKm, inDomain, nearestDistrict } from "@/lib/district-geo";
import { districtsByZone } from "@/lib/districts";

const DistrictGridMap = dynamic(
  () => import("@/components/district-grid-map").then((m) => m.DistrictGridMap),
  {
    ssr: false,
    loading: () => <div className="skeleton h-64 w-full rounded-xl" aria-label="Cargando mapa" />,
  },
);

type Props = {
  selectedId: string;
  onSelect: (id: string) => void;
};

export function DistrictChooser({ selectedId, onSelect }: Props) {
  const [geoNote, setGeoNote] = useState<string | null>(null);
  const [showGrid, setShowGrid] = useState(false);
  const [geoBusy, setGeoBusy] = useState(false);
  const groups = districtsByZone();

  function useLocation() {
    if (!navigator.geolocation) {
      setGeoNote("Tu navegador no permite ubicación.");
      setShowGrid(true);
      return;
    }
    setGeoBusy(true);
    setGeoNote(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setGeoBusy(false);
        const { latitude: lat, longitude: lon } = pos.coords;
        if (!inDomain(lat, lon)) {
          setGeoNote("Por ahora cubrimos el Callejón de Huaylas y Conchucos.");
          setShowGrid(true);
          return;
        }
        const { district, km } = nearestDistrict(lat, lon);
        onSelect(district.id);
        setGeoNote(`Estás a ${formatKm(km)} de ${district.name}; te mostramos ${district.name}.`);
        setShowGrid(false);
      },
      () => {
        setGeoBusy(false);
        setGeoNote("No pudimos usar tu ubicación. Elige en el mapa o en la lista.");
        setShowGrid(true);
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 60_000 },
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          className="rounded-xl border border-card-border px-3 py-2 text-sm font-extrabold text-brand-green-900 disabled:opacity-60"
          disabled={geoBusy}
          onClick={useLocation}
        >
          {geoBusy ? "Buscando…" : "Usar mi ubicación"}
        </button>
        <button
          type="button"
          className="rounded-xl border border-card-border px-3 py-2 text-sm font-extrabold text-brand-green-900"
          onClick={() => setShowGrid((v) => !v)}
        >
          {showGrid ? "Ocultar mapa" : "Elegir en el mapa"}
        </button>
      </div>
      {geoNote ? <p className="text-sm font-semibold text-ink-soft">{geoNote}</p> : null}
      {showGrid ? <DistrictGridMap selectedId={selectedId} onSelect={onSelect} /> : null}

      <div className="space-y-4">
        {groups.map((g) => (
          <div key={g.zone}>
            <p className="text-xs font-extrabold uppercase tracking-wide text-ink-soft">{g.label}</p>
            <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">
              {g.items.map((item) => (
                <FarmOption key={item.id} selected={item.id === selectedId} onSelect={() => onSelect(item.id)}>
                  <span className="block pr-5 text-sm font-extrabold">{item.name}</span>
                  <span className="mt-1 block text-xs font-semibold text-ink-soft">{item.elevationM} m</span>
                </FarmOption>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
