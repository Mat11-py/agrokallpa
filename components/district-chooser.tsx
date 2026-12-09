"use client";

import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";
import { FarmOption } from "@/components/farm-option";
import { formatKm, inDomain, nearestDistrict } from "@/lib/district-geo";
import { districtsByZone } from "@/lib/districts";
import { formatMeters } from "@/lib/format";

const DistrictGridMap = dynamic(
  () => import("@/components/district-grid-map").then((m) => m.DistrictGridMap),
  {
    ssr: false,
    loading: () => <div className="skeleton h-full min-h-[280px] w-full rounded-xl" aria-label="Cargando mapa" />,
  },
);

type Props = {
  selectedId: string;
  onSelect: (id: string) => void;
  /** Llena el alto disponible del padre (onboarding / picker). */
  fill?: boolean;
};

export function DistrictChooser({ selectedId, onSelect, fill = false }: Props) {
  const [geoNote, setGeoNote] = useState<string | null>(null);
  const [geoBusy, setGeoBusy] = useState(false);
  const [mobileTab, setMobileTab] = useState<"mapa" | "lista">("mapa");
  const itemRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const groups = districtsByZone();

  useEffect(() => {
    const el = itemRefs.current[selectedId];
    if (el) el.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [selectedId]);

  function useLocation() {
    if (!navigator.geolocation) {
      setGeoNote("Tu navegador no permite ubicación.");
      setMobileTab("lista");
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
          setMobileTab("mapa");
          return;
        }
        const { district, km } = nearestDistrict(lat, lon);
        onSelect(district.id);
        setGeoNote(`Estás a ${formatKm(km)} de ${district.name}; te mostramos ${district.name}.`);
      },
      () => {
        setGeoBusy(false);
        setGeoNote("No pudimos usar tu ubicación. Elige en el mapa o en la lista.");
        setMobileTab("lista");
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 60_000 },
    );
  }

  const list = (
    <div className="space-y-4">
      {groups.map((g) => (
        <div key={g.zone}>
          <p className="text-xs font-extrabold uppercase tracking-wide text-ink-soft">{g.label}</p>
          <div className="mt-2 grid grid-cols-2 gap-2 lg:grid-cols-3">
            {g.items.map((item) => (
              <div
                key={item.id}
                ref={(node) => {
                  itemRefs.current[item.id] = node;
                }}
                className="min-h-0 min-w-0 w-full"
              >
                <FarmOption
                  selected={item.id === selectedId}
                  onSelect={() => onSelect(item.id)}
                  className="flex h-full min-h-[4.75rem] w-full min-w-0 flex-col justify-between p-3"
                >
                  <span className="block pr-4 text-sm font-extrabold leading-snug [overflow-wrap:anywhere]">
                    {item.name}
                  </span>
                  <span className="mt-1 block text-xs font-semibold text-ink-soft">{formatMeters(item.elevationM)}</span>
                </FarmOption>
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );

  const shell = fill ? "flex h-full min-h-0 flex-col gap-3" : "flex flex-col gap-3";

  return (
    <div className={shell}>
      <button
        type="button"
        className="inline-flex w-full shrink-0 items-center justify-center gap-2 rounded-xl bg-brand-green-900 px-4 py-3 text-sm font-extrabold text-white disabled:opacity-60 sm:w-auto"
        disabled={geoBusy}
        onClick={useLocation}
      >
        <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
          <circle cx="12" cy="12" r="3" />
          <path d="M12 2v3M12 19v3M2 12h3M19 12h3" />
          <path d="M5.6 5.6 7.7 7.7M16.3 16.3l2.1 2.1M16.3 7.7l2.1-2.1M5.6 18.4l2.1-2.1" />
        </svg>
        {geoBusy ? "Buscando…" : "Usar mi ubicación"}
      </button>
      {geoNote ? <p className="shrink-0 text-sm font-semibold text-ink-soft">{geoNote}</p> : null}

      <div className="flex shrink-0 gap-2 lg:hidden" role="tablist" aria-label="Vista de lugares">
        {(
          [
            { id: "mapa" as const, label: "Mapa" },
            { id: "lista" as const, label: "Lista" },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={mobileTab === tab.id}
            className={`flex-1 rounded-xl px-3 py-2 text-sm font-extrabold ${
              mobileTab === tab.id
                ? "bg-brand-green-900 text-white"
                : "border border-card-border text-brand-green-900"
            }`}
            onClick={() => setMobileTab(tab.id)}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <div className={`hidden min-h-0 flex-1 gap-4 lg:grid lg:grid-cols-[3fr_2fr] ${fill ? "" : "lg:min-h-[360px]"}`}>
        <DistrictGridMap selectedId={selectedId} onSelect={onSelect} className="h-full min-h-[360px]" />
        <div className="h-full min-h-0 overflow-y-auto pr-1">{list}</div>
      </div>

      <div className={`min-h-0 flex-1 lg:hidden ${fill ? "" : "min-h-[320px]"}`}>
        {mobileTab === "mapa" ? (
          <DistrictGridMap selectedId={selectedId} onSelect={onSelect} className="h-full min-h-[320px]" />
        ) : (
          <div className="h-full overflow-y-auto">{list}</div>
        )}
      </div>
    </div>
  );
}
