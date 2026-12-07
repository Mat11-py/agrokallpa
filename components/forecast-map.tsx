"use client";

import { useEffect, useRef, useState } from "react";
import { Map, MapMouseEvent, Marker, NavigationControl, setWorkerUrl } from "maplibre-gl";

setWorkerUrl("/maplibre-gl-worker.mjs");
import "maplibre-gl/dist/maplibre-gl.css";
import { DISTRICTS } from "@/lib/districts";
import { decodeGrid, gridIndex, sampleBilinear, type DecodedGrid } from "@/lib/grid";
import { colorFor, legendStops, MAP_LABEL, scaleRange, type MapVariable } from "@/lib/map-colors";
import { formatHourPe } from "@/lib/time";
import { gridPublicUrl } from "@/lib/supabase/public";

type Props = {
  selectedDistrict: string;
  onSelectDistrict: (id: string) => void;
};

const VARS: MapVariable[] = ["t_c", "rh", "wind_speed", "tmin_night"];

export function ForecastMap({ selectedDistrict, onSelectDistrict }: Props) {
  const hostRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<Map | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const gridRef = useRef<DecodedGrid | null>(null);
  const [grid, setGrid] = useState<DecodedGrid | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [variable, setVariable] = useState<MapVariable>("t_c");
  const [hour, setHour] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [popup, setPopup] = useState<string | null>(null);

  useEffect(() => {
    const url = gridPublicUrl();
    if (!url) {
      setError("Falta la URL pública de la grilla.");
      return;
    }
    let cancelled = false;
    fetch(`${url}?v=${Date.now()}`, { cache: "no-store" })
      .then((res) => {
        if (!res.ok) throw new Error("grilla");
        return res.arrayBuffer();
      })
      .then(decodeGrid)
      .then(async (decoded) => {
        if (!decoded.fields.dem_m) {
          const demRes = await fetch("/dem-grid.json");
          if (demRes.ok) {
            const dem = (await demRes.json()) as { values: number[] };
            decoded.fields.dem_m = Float32Array.from(dem.values);
            decoded.meta.fields.dem_m = {
              scale: 1,
              offset: 0,
              shape: [70, 35],
              byte_offset: 0,
              byte_length: 0,
            };
          }
        }
        if (!cancelled) {
          gridRef.current = decoded;
          setGrid(decoded);
        }
      })
      .catch(() => {
        if (!cancelled) setError("No se pudo cargar el mapa del modelo. La consulta de arriba sigue disponible.");
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!hostRef.current || mapRef.current) return;
    const map = new Map({
      container: hostRef.current,
      style: "https://tiles.openfreemap.org/styles/positron",
      center: [-77.57, -9.33],
      zoom: 8.1,
      maxZoom: 11,
      maxBounds: [
        [-78.08, -10.31],
        [-77.05, -8.35],
      ],
      attributionControl: { compact: true },
    });
    map.addControl(new NavigationControl({ showCompass: false }), "top-right");
    mapRef.current = map;
    const draw = () => paint();
    map.on("load", draw);
    map.on("move", draw);
    map.on("resize", draw);
    map.on("click", (event: MapMouseEvent) => {
      const current = gridRef.current;
      if (!current) return;
      const { lat, lng } = event.lngLat;
      const b = current.meta.bounds;
      if (lat < b.lat_min || lat > b.lat_max || lng < b.lon_min || lng > b.lon_max) {
        setPopup("Ese punto queda fuera del dominio del modelo.");
        return;
      }
      const idx = gridIndex(current, lat, lng);
      const t = current.fields.t_c;
      const rh = current.fields.rh;
      const wind = current.fields.wind_speed;
      const tmin = current.fields.tmin_night;
      const dem = current.fields.dem_m;
      if (!t || !rh || !wind || !tmin) return;
      const tShape = current.meta.fields.t_c.shape;
      const hourNow = hourRef.current;
      const elev = dem
        ? sampleBilinear(dem, current.meta.fields.dem_m.shape, idx.row, idx.col)
        : null;
      const stamp = current.meta.hours_utc[hourNow];
      setPopup(
        [
          `${formatHourPe(isoFromStamp(stamp))} hora Perú`,
          `T ${sampleBilinear(t, tShape, idx.row, idx.col, hourNow).toFixed(1).replace(".", ",")} °C`,
          `Humedad ${sampleBilinear(rh, current.meta.fields.rh.shape, idx.row, idx.col, hourNow).toFixed(0)} %`,
          `Viento ${sampleBilinear(wind, current.meta.fields.wind_speed.shape, idx.row, idx.col, hourNow).toFixed(1).replace(".", ",")} m/s`,
          `Mínima nocturna ${sampleBilinear(tmin, current.meta.fields.tmin_night.shape, idx.row, idx.col).toFixed(1).replace(".", ",")} °C`,
          elev === null ? "Altitud: sin dato" : `Altitud: ${Math.round(elev)} m`,
        ].join(" · "),
      );
    });
    for (const district of DISTRICTS) {
      const el = document.createElement("button");
      el.type = "button";
      el.className = "map-pin";
      el.dataset.district = district.id;
      el.textContent = district.name;
      el.setAttribute("aria-label", `Elegir ${district.name}`);
      el.addEventListener("click", (ev) => {
        ev.stopPropagation();
        onSelectDistrict(district.id);
      });
      new Marker({ element: el, anchor: "bottom" }).setLngLat([district.lon, district.lat]).addTo(map);
    }
    return () => {
      map.remove();
      mapRef.current = null;
    };
    // Map is created once; paint reads latest refs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const hourRef = useRef(hour);
  const variableRef = useRef(variable);
  hourRef.current = hour;
  variableRef.current = variable;

  function isoFromStamp(stamp: string) {
    return `${stamp.slice(0, 4)}-${stamp.slice(4, 6)}-${stamp.slice(6, 8)}T${stamp.slice(8, 10)}:00:00Z`;
  }

  function paint() {
    const map = mapRef.current;
    const canvas = canvasRef.current;
    const current = gridRef.current;
    if (!map || !canvas || !current) return;
    const fieldName = variableRef.current;
    const field = current.fields[fieldName];
    const spec = current.meta.fields[fieldName];
    if (!field || !spec) return;
    const host = map.getCanvas();
    const cssW = host.clientWidth;
    const cssH = host.clientHeight;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.round(cssW * dpr);
    canvas.height = Math.round(cssH * dpr);
    canvas.style.width = `${cssW}px`;
    canvas.style.height = `${cssH}px`;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, cssW, cssH);
    const { min, max } = scaleRange(fieldName, field);
    const image = ctx.createImageData(canvas.width, canvas.height);
    const b = current.meta.bounds;
    const step = 2;
    const hourNow = fieldName === "tmin_night" ? 0 : hourRef.current;
    for (let y = 0; y < cssH; y += step) {
      for (let x = 0; x < cssW; x += step) {
        const lngLat = map.unproject([x, y]);
        const outside =
          lngLat.lat < b.lat_min || lngLat.lat > b.lat_max || lngLat.lng < b.lon_min || lngLat.lng > b.lon_max;
        let r = 251;
        let g = 248;
        let bl = 241;
        let a = outside ? 210 : 0;
        if (!outside) {
          const idx = gridIndex(current, lngLat.lat, lngLat.lng);
          const value = sampleBilinear(field, spec.shape, idx.row, idx.col, hourNow);
          [r, g, bl] = colorFor(fieldName, value, min, max);
          a = 178;
        }
        for (let dy = 0; dy < step; dy++) {
          for (let dx = 0; dx < step; dx++) {
            const px = Math.round((x + dx) * dpr);
            const py = Math.round((y + dy) * dpr);
            if (px >= canvas.width || py >= canvas.height) continue;
            const o = (py * canvas.width + px) * 4;
            image.data[o] = r;
            image.data[o + 1] = g;
            image.data[o + 2] = bl;
            image.data[o + 3] = a;
          }
        }
      }
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.putImageData(image, 0, 0);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (fieldName === "wind_speed" && current.fields.u && current.fields.v) {
      ctx.strokeStyle = "#143016";
      ctx.lineWidth = 1.2;
      const u = current.fields.u;
      const v = current.fields.v;
      const uShape = current.meta.fields.u.shape;
      for (let row = 2; row < current.meta.wrf_lats.length; row += 6) {
        for (let col = 2; col < current.meta.wrf_lons.length; col += 4) {
          const lat = current.meta.wrf_lats[row];
          const lon = current.meta.wrf_lons[col];
          const p = map.project([lon, lat]);
          const uu = sampleBilinear(u, uShape, row, col, hourRef.current);
          const vv = sampleBilinear(v, current.meta.fields.v.shape, row, col, hourRef.current);
          const scale = 8;
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(p.x + uu * scale, p.y - vv * scale);
          ctx.stroke();
        }
      }
    }
  }

  useEffect(() => {
    paint();
  }, [grid, hour, variable]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const host = map.getContainer();
    host.querySelectorAll<HTMLButtonElement>(".map-pin").forEach((el) => {
      el.classList.toggle("is-active", el.dataset.district === selectedDistrict);
    });
    const active = DISTRICTS.find((d) => d.id === selectedDistrict);
    if (active) map.easeTo({ center: [active.lon, active.lat], duration: 450 });
  }, [selectedDistrict]);

  useEffect(() => {
    if (!playing || !grid) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setPlaying(false);
      return;
    }
    const id = window.setInterval(() => {
      setHour((h) => (h + 1) % grid.meta.hours_utc.length);
    }, 450);
    return () => window.clearInterval(id);
  }, [playing, grid]);

  const hours = grid?.meta.hours_utc ?? [];
  const stamp = hours[hour];
  const range = grid?.fields[variable] ? scaleRange(variable, grid.fields[variable]!) : null;
  const stops = legendStops(variable);

  return (
    <div>
      <div className="flex flex-wrap gap-2">
        {VARS.map((item) => (
          <button
            key={item}
            type="button"
            className={`rounded-xl border px-2 py-1.5 text-xs font-extrabold transition-colors duration-150 sm:text-sm ${
              item === variable
                ? "border-brand-lime-500 bg-brand-lime-soft text-brand-green-900"
                : "border-card-border bg-card text-ink"
            }`}
            aria-pressed={item === variable}
            onClick={() => setVariable(item)}
          >
            {MAP_LABEL[item]}
          </button>
        ))}
      </div>
      <div className="relative mt-3 min-h-72 overflow-hidden rounded-2xl bg-cream">
        <div ref={hostRef} className="h-[70vh] min-h-[420px] w-full" />
        <canvas ref={canvasRef} className="pointer-events-none absolute inset-0" />
        {!grid && !error ? <div className="skeleton absolute inset-0" aria-label="Cargando mapa" /> : null}
      </div>
      {error ? <p className="mt-2 text-sm font-bold">{error}</p> : null}
      {range ? (
        <div className="mt-2">
          <div
            className="h-2 w-full"
            style={{
              background: `linear-gradient(90deg, ${stops
                .map((s) => `rgb(${s.rgb.join(",")})`)
                .join(", ")})`,
            }}
            aria-hidden
          />
          <p className="mt-1 flex justify-between text-xs font-semibold text-ink-soft">
            <span>{range.min.toFixed(1).replace(".", ",")}</span>
            <span>{MAP_LABEL[variable]}</span>
            <span>{range.max.toFixed(1).replace(".", ",")}</span>
          </p>
        </div>
      ) : null}
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <button type="button" className="rounded-xl border border-card-border px-3 py-2 text-sm font-extrabold" onClick={() => setHour((h) => Math.max(0, h - 1))}>
          Hora anterior
        </button>
        <button type="button" className="rounded-xl bg-brand-green-900 px-3 py-2 text-sm font-extrabold text-white" onClick={() => setPlaying((v) => !v)}>
          {playing ? "Pausar" : "Reproducir 72 h"}
        </button>
        <button
          type="button"
          className="rounded-xl border border-card-border px-3 py-2 text-sm font-extrabold"
          onClick={() => setHour((h) => (hours.length ? Math.min(hours.length - 1, h + 1) : h))}
        >
          Hora siguiente
        </button>
        <button
          type="button"
          className="rounded-xl border border-card-border px-3 py-2 text-sm font-extrabold text-brand-green-900"
          onClick={() => {
            const active = DISTRICTS.find((d) => d.id === selectedDistrict);
            if (active && mapRef.current) mapRef.current.easeTo({ center: [active.lon, active.lat], zoom: 9.2, duration: 500 });
          }}
        >
          Centrar en mi chacra
        </button>
        <label className="flex min-w-40 flex-1 flex-col gap-1 text-xs font-bold">
          {stamp ? `${formatHourPe(isoFromStamp(stamp))}` : "Hora"}
          <input
            type="range"
            min={0}
            max={Math.max(0, hours.length - 1)}
            value={hour}
            onChange={(e) => setHour(Number(e.target.value))}
            aria-label="Hora del mapa"
          />
        </label>
      </div>
      {popup ? <p className="card mt-2 px-3 py-2 text-sm font-semibold">{popup}</p> : null}
      <p className="mt-2 text-xs text-ink-soft">
        Distrito activo: {DISTRICTS.find((d) => d.id === selectedDistrict)?.name}. Toca un pueblo para ver su pronóstico.
      </p>
    </div>
  );
}
