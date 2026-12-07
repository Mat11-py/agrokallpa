"use client";

import {
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ReferenceArea,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { HourPoint } from "@/lib/types";

type Row = HourPoint & { key: string };

function bands(rows: Row[], key: "frost" | "pathogen") {
  const ranges: { x1: string; x2: string }[] = [];
  let start: string | null = null;
  rows.forEach((row, i) => {
    if (row[key] && start === null) start = row.key;
    const closing = start !== null && (!row[key] || i === rows.length - 1);
    if (closing && start) {
      const end = row[key] ? row.key : rows[i - 1]?.key;
      if (end) ranges.push({ x1: start, x2: end });
      start = null;
    }
  });
  return ranges;
}

export function HourlyChart({ hours }: { hours: HourPoint[] }) {
  if (hours.length === 0) {
    return <p className="text-sm font-semibold">No hay horas para este distrito.</p>;
  }

  const data: Row[] = hours.map((h, i) => ({ ...h, key: `${i}` }));
  const frostBands = bands(data, "frost");
  const pathogenBands = bands(data, "pathogen");

  return (
    <figure className="m-0">
      <div className="h-64 w-full sm:h-72">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
            <CartesianGrid stroke="#d5e0d4" strokeDasharray="3 3" />
            {frostBands.map((band) => (
              <ReferenceArea key={`f-${band.x1}-${band.x2}`} x1={band.x1} x2={band.x2} yAxisId="t" fill="#d93025" fillOpacity={0.12} />
            ))}
            {pathogenBands.map((band) => (
              <ReferenceArea key={`p-${band.x1}-${band.x2}`} x1={band.x1} x2={band.x2} yAxisId="t" fill="#0078cc" fillOpacity={0.12} />
            ))}
            <XAxis dataKey="key" tickFormatter={(v) => data[Number(v)]?.hour ?? ""} interval="preserveStartEnd" minTickGap={28} tick={{ fill: "#2a4a2e", fontSize: 11 }} />
            <YAxis yAxisId="t" tick={{ fill: "#00540c", fontSize: 11 }} width={36} />
            <YAxis yAxisId="rh" orientation="right" domain={[0, 100]} tick={{ fill: "#0078cc", fontSize: 11 }} width={32} />
            <Tooltip
              formatter={(value, name) => [
                typeof value === "number" ? value.toFixed(1).replace(".", ",") : String(value ?? ""),
                String(name),
              ]}
              labelFormatter={(label) => {
                const row = data[Number(label)];
                return row ? `${row.hour} hora Perú` : "";
              }}
            />
            <Legend />
            <Line yAxisId="t" type="monotone" dataKey="t" name="T (°C)" stroke="#00540c" strokeWidth={2.4} dot={false} />
            <Line yAxisId="rh" type="monotone" dataKey="rh" name="Humedad (%)" stroke="#0078cc" strokeWidth={2.4} dot={false} />
            <Line
              yAxisId="t"
              type="monotone"
              dataKey="tRef"
              name="Ref. 27 km"
              stroke="#8aa08c"
              strokeWidth={1.5}
              strokeDasharray="5 4"
              dot={false}
              connectNulls
            />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
      <figcaption className="mt-2 text-xs font-semibold text-ink-soft">
        Sombra roja: madrugada bajo el umbral de helada. Sombra azul: hora favorable al patógeno. Horas en Perú.
      </figcaption>
    </figure>
  );
}
