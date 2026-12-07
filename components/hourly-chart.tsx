import type { HourPoint } from "@/lib/demo";

export function HourlyChart({ hours }: { hours: HourPoint[] }) {
  const width = 640;
  const height = 220;
  const pad = { l: 36, r: 36, t: 16, b: 28 };
  const innerW = width - pad.l - pad.r;
  const innerH = height - pad.t - pad.b;
  const tMin = Math.min(...hours.map((h) => h.t), 0);
  const tMax = Math.max(...hours.map((h) => h.t), 16);
  const x = (i: number) => pad.l + (i / (hours.length - 1)) * innerW;
  const yT = (v: number) => pad.t + ((tMax - v) / (tMax - tMin || 1)) * innerH;
  const yR = (v: number) => pad.t + ((100 - v) / 100) * innerH;
  const tLine = hours.map((h, i) => `${x(i)},${yT(h.t)}`).join(" ");
  const rLine = hours.map((h, i) => `${x(i)},${yR(h.rh)}`).join(" ");
  const refLine = hours.map((h, i) => `${x(i)},${yT(h.tRef)}`).join(" ");

  return (
    <figure className="m-0">
      <svg viewBox={`0 0 ${width} ${height}`} className="h-auto w-full" role="img" aria-label="Evolución horaria de ejemplo de temperatura y humedad">
        {hours.map((h, i) =>
          h.frost || h.pathogen ? (
            <rect
              key={h.hour}
              x={x(i) - innerW / hours.length / 2}
              y={pad.t}
              width={innerW / hours.length}
              height={innerH}
              fill={h.frost ? "rgb(217 48 37 / 0.12)" : "rgb(0 120 204 / 0.12)"}
            />
          ) : null,
        )}
        <polyline fill="none" stroke="#8aa08c" strokeWidth="1.5" strokeDasharray="5 4" points={refLine} />
        <polyline fill="none" stroke="#00540C" strokeWidth="2.4" points={tLine} />
        <polyline fill="none" stroke="#0078CC" strokeWidth="2.4" points={rLine} />
        {hours.map((h, i) =>
          i % 3 === 0 ? (
            <text key={h.hour} x={x(i)} y={height - 8} textAnchor="middle" fontSize="10" fill="#2a4a2e">
              {h.hour}
            </text>
          ) : null,
        )}
      </svg>
      <figcaption className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs font-semibold text-ink-soft">
        <span>
          <i className="mr-1 inline-block h-0.5 w-4 align-middle bg-brand-green-900" /> T (°C)
        </span>
        <span>
          <i className="mr-1 inline-block h-0.5 w-4 align-middle bg-brand-blue-700" /> Humedad (%)
        </span>
        <span>
          <i className="mr-1 inline-block h-0.5 w-4 align-middle border-t border-dashed border-[#8aa08c]" /> Ref. 27 km
        </span>
        <span>Sombra: horas que cruzan umbral del cultivo</span>
      </figcaption>
    </figure>
  );
}
