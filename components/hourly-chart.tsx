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
      <div className="h-72 w-full sm:h-80">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
            <CartesianGrid stroke="#ECE6D8" strokeDasharray="3 3" />
            {frostBands.map((band) => (
              <ReferenceArea key={`f-${band.x1}-${band.x2}`} x1={band.x1} x2={band.x2} yAxisId="t" fill="#d93025" fillOpacity={0.12} />
            ))}
            {pathogenBands.map((band) => (
              <ReferenceArea key={`p-${band.x1}-${band.x2}`} x1={band.x1} x2={band.x2} yAxisId="t" fill="#0078cc" fillOpacity={0.12} />
            ))}
            <XAxis
              dataKey="key"
              tickFormatter={(v) => data[Number(v)]?.hour ?? ""}
              interval="preserveStartEnd"
              minTickGap={28}
              tick={{ fill: "#5B6B5E", fontSize: 11, fontFamily: "inherit" }}
            />
            <YAxis yAxisId="t" tick={{ fill: "#14301B", fontSize: 11, fontFamily: "inherit" }} width={36} />
            <YAxis yAxisId="rh" orientation="right" domain={[0, 100]} tick={{ fill: "#0078CC", fontSize: 11, fontFamily: "inherit" }} width={32} />
            <Tooltip
              formatter={(value, name) => [
                typeof value === "number"
                  ? name === "Humedad (%)"
                    ? `${Math.round(value)} %`
                    : `${Math.round(value)} °C`
                  : String(value ?? ""),
                String(name),
              ]}
              labelFormatter={(label) => {
                const row = data[Number(label)];
                return row ? row.hour : "";
              }}
            />
            <Legend />
            <Line yAxisId="t" type="monotone" dataKey="t" name="Temperatura (°C)" stroke="#00540C" strokeWidth={2.4} dot={false} />
            <Line yAxisId="rh" type="monotone" dataKey="rh" name="Humedad (%)" stroke="#0078CC" strokeWidth={2.4} dot={false} />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
    </figure>
  );
}
