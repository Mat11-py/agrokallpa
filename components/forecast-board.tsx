"use client";

import dynamic from "next/dynamic";
import { useMemo, useState } from "react";
import { useFarm } from "@/components/farm-provider";
import { getCrop } from "@/lib/crops";
import { getDistrict } from "@/lib/districts";
import { dayKeyPe, dayLabelPe, formatHourAmPm, formatTempC } from "@/lib/format";
import { hourFlags } from "@/lib/shading";
import type { HourPoint } from "@/lib/types";

const HourlyChart = dynamic(() => import("@/components/hourly-chart").then((m) => m.HourlyChart), {
  ssr: false,
  loading: () => <div className="skeleton h-64 w-full" aria-label="Cargando gráfico" />,
});

export function ForecastBoard() {
  const { bundle, districtId, cropId } = useFarm();
  const district = getDistrict(districtId);
  const crop = getCrop(cropId);
  const [mobileDay, setMobileDay] = useState(0);

  const hours: HourPoint[] = useMemo(() => {
    const start = bundle.run.created_at;
    return bundle.forecasts
      .filter((row) => row.district_id === district.id)
      .map((row) => {
        const flags = hourFlags(row, crop.id, start);
        return {
          hour: formatHourAmPm(row.valid_utc),
          stamp: row.valid_utc,
          t: row.t_c,
          rh: row.rh,
          tRef: row.t_ref27_c,
          frost: flags.frost,
          pathogen: flags.pathogen,
        };
      });
  }, [bundle.forecasts, bundle.run.created_at, crop.id, district.id]);

  const groups = useMemo(() => {
    const map = new Map<string, HourPoint[]>();
    for (const hour of hours) {
      const key = dayKeyPe(hour.stamp);
      const list = map.get(key) ?? [];
      list.push(hour);
      map.set(key, list);
    }
    return [...map.entries()].map(([key, list]) => ({
      key,
      label: dayLabelPe(list[0].stamp, bundle.run.created_at),
      list,
    }));
  }, [hours, bundle.run.created_at]);

  const active = groups[Math.min(mobileDay, Math.max(groups.length - 1, 0))];

  return (
    <main id="contenido" className="mx-auto w-full max-w-5xl px-4 py-5 sm:py-8">
      <h1 className="text-2xl font-extrabold tracking-tight">Pronóstico</h1>
      <p className="mt-1 max-w-[65ch] text-sm text-ink-soft">
        Cómo cambia el clima en {district.name} los próximos 3 días.
      </p>

      <div className="mt-5 hidden md:block">
        <div className="card p-4">
          <HourlyChart hours={hours} />
          <div className="mt-4 flex flex-wrap gap-4 text-xs font-semibold text-ink-soft">
            <span className="inline-flex items-center gap-2">
              <span className="h-3 w-5 rounded bg-[color:#fde7e5]" /> Horas con riesgo de helada
            </span>
            <span className="inline-flex items-center gap-2">
              <span className="h-3 w-5 rounded bg-[color:#e3f1fc]" /> Horas con riesgo de humedad alta
            </span>
          </div>
        </div>
      </div>

      <div className="mt-5 md:hidden">
        <div className="flex gap-2 overflow-x-auto pb-1">
          {groups.map((group, index) => (
            <button
              key={group.key}
              type="button"
              className={`rounded-xl px-3 py-2 text-sm font-extrabold transition-colors duration-150 ${
                index === mobileDay ? "bg-brand-lime-soft text-brand-green-900" : "bg-card border border-card-border"
              }`}
              onClick={() => setMobileDay(index)}
            >
              {group.label}
            </button>
          ))}
        </div>
        <div className="card mt-3 divide-y divide-card-border">
          {active?.list.map((hour) => (
            <div key={hour.stamp} className={`flex items-center justify-between gap-3 px-3 py-3 ${hour.frost ? "bg-[color:#fde7e5]" : hour.pathogen ? "bg-[color:#e3f1fc]" : ""}`}>
              <div>
                <p className="text-sm font-extrabold">{hour.hour}</p>
                <p className="text-xs text-ink-soft">Humedad {Math.round(hour.rh)} %</p>
              </div>
              <p className="text-lg font-extrabold">{formatTempC(hour.t)}</p>
            </div>
          ))}
        </div>
      </div>
    </main>
  );
}
