"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  GeoJSONSource,
  Map,
  MapMouseEvent,
  NavigationControl,
  setWorkerUrl,
  type FilterSpecification,
  type ImageSource,
} from "maplibre-gl";

setWorkerUrl("/maplibre-gl-worker.mjs");
import "maplibre-gl/dist/maplibre-gl.css";
import { cellPolygon } from "@/lib/district-geo";
import { DISTRICTS } from "@/lib/districts";

/** Nombres de nuestros distritos (con y sin tilde) para ocultarlos en el mapa base. */
const DISTRICT_PLACE_NAMES = Array.from(
  new Set(
    DISTRICTS.flatMap((d) => {
      const bare = d.name.normalize("NFD").replace(/\p{M}/gu, "");
      return bare === d.name ? [d.name] : [d.name, bare];
    }),
  ),
);

function hideDistrictBaseLabels(map: Map, layerId: string) {
  try {
    const prev = map.getFilter(layerId);
    const exclude: FilterSpecification = ["!", ["in", ["get", "name"], ["literal", DISTRICT_PLACE_NAMES]]];
    map.setFilter(layerId, prev ? (["all", prev, exclude] as FilterSpecification) : exclude);
  } catch {
    /* ignore */
  }
}
import { decodeGrid, gridIndex, sampleHourBlend, type DecodedGrid } from "@/lib/grid";
import {
  colorFor,
  formatMapValue,
  legendValues,
  MAP_LABEL,
  MAP_LEGEND_ENDS,
  MAP_UNIT,
  scaleRange,
  type MapVariable,
} from "@/lib/map-colors";
import { gridCorners, renderGridRaster } from "@/lib/map-raster";
import { formatHourAmPm } from "@/lib/format";
import { gridPublicUrl } from "@/lib/supabase/public";

type Props = {
  selectedDistrict: string;
  onSelectDistrict: (id: string) => void;
};

type PointInfo = {
  time: string;
  t: string;
  rh: string;
  wind: string;
  windDeg: number;
  tmin: string;
  elev: string;
  nearest: string;
  series: { h: string; v: number }[];
};

const VARS: { id: MapVariable; short: string }[] = [
  { id: "t_c", short: "Temp." },
  { id: "tmin_night", short: "Mín." },
  { id: "rh", short: "Hum." },
  { id: "wind_speed", short: "Viento" },
];
const PARTICLE_COUNT = 2400;
const HOUR_MS = 450;

type Particle = { x: number; y: number; life: number };

function isoFromStamp(stamp: string) {
  return `${stamp.slice(0, 4)}-${stamp.slice(4, 6)}-${stamp.slice(6, 8)}T${stamp.slice(8, 10)}:00:00Z`;
}

function dayLabel(stamp: string) {
  const iso = isoFromStamp(stamp);
  const key = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Lima", year: "numeric", month: "2-digit", day: "2-digit" }).format(
    new Date(iso),
  );
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Lima", year: "numeric", month: "2-digit", day: "2-digit" }).format(
    new Date(),
  );
  const tmr = new Date();
  tmr.setDate(tmr.getDate() + 1);
  const tmrKey = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Lima", year: "numeric", month: "2-digit", day: "2-digit" }).format(tmr);
  if (key === today) return "Hoy";
  if (key === tmrKey) return "Mañana";
  const raw = new Intl.DateTimeFormat("es-PE", { timeZone: "America/Lima", weekday: "long" }).format(new Date(iso));
  return raw.charAt(0).toLocaleUpperCase("es-PE") + raw.slice(1);
}

function windDeg(u: number, v: number) {
  return (((Math.atan2(-u, -v) * 180) / Math.PI) + 360) % 360;
}

function townsGeoJson(grid: DecodedGrid | null, variable: MapVariable, hourF: number, selected: string) {
  return {
    type: "FeatureCollection" as const,
    features: DISTRICTS.map((d) => {
      let valueLabel = d.name;
      if (grid?.fields[variable] && grid.meta.fields[variable]) {
        const idx = gridIndex(grid, d.lat, d.lon);
        const v = sampleHourBlend(grid.fields[variable]!, grid.meta.fields[variable].shape, idx.row, idx.col, hourF);
        valueLabel = `${d.name} · ${formatMapValue(variable, v)}`;
      }
      return {
        type: "Feature" as const,
        properties: {
          id: d.id,
          name: d.name,
          label: valueLabel,
          active: d.id === selected ? 1 : 0,
        },
        geometry: { type: "Point" as const, coordinates: [d.lon, d.lat] },
      };
    }),
  };
}

export function ForecastMap({ selectedDistrict, onSelectDistrict }: Props) {
  const hostRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<Map | null>(null);
  const windRef = useRef<HTMLCanvasElement>(null);
  const gridRef = useRef<DecodedGrid | null>(null);
  const mapReadyRef = useRef(false);
  const particlesRef = useRef<Particle[]>([]);
  const rafRef = useRef(0);
  const hourFRef = useRef(0);
  const variableRef = useRef<MapVariable>("t_c");
  const compareRef = useRef({ on: false, split: 0.5 });
  const [grid, setGrid] = useState<DecodedGrid | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [variable, setVariable] = useState<MapVariable>("t_c");
  const [hour, setHour] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [sheet, setSheet] = useState<PointInfo | null>(null);
  const [hover, setHover] = useState<{ x: number; y: number; text: string } | null>(null);
  const [compareOn, setCompareOn] = useState(false);
  const [compareSplit, setCompareSplit] = useState(0.5);

  variableRef.current = variable;
  compareRef.current = { on: compareOn, split: compareSplit };
  if (!playing) hourFRef.current = hour;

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
            decoded.meta.fields.dem_m = { scale: 1, offset: 0, shape: [70, 35], byte_offset: 0, byte_length: 0 };
          }
        }
        if (!cancelled) {
          gridRef.current = decoded;
          const hoursUtc = decoded.meta.hours_utc;
          const nowMs = Date.now();
          let best = 0;
          let bestDist = Infinity;
          hoursUtc.forEach((h, i) => {
            const dist = Math.abs(new Date(isoFromStamp(h)).getTime() - nowMs);
            if (dist < bestDist) {
              bestDist = dist;
              best = i;
            }
          });
          hourFRef.current = best;
          setHour(best);
          setGrid(decoded);
        }
      })
      .catch(() => {
        if (!cancelled) setError("No se pudo cargar el mapa del modelo.");
      });
    return () => {
      cancelled = true;
    };
  }, []);

  function updateRaster() {
    const map = mapRef.current;
    const current = gridRef.current;
    if (!map || !current || !mapReadyRef.current) return;
    const dataUrl = renderGridRaster(current, variableRef.current, hourFRef.current, {
      useRefLeft: compareRef.current.on,
      compareSplit: compareRef.current.split,
    });
    if (!dataUrl) return;
    const corners = gridCorners(current);
    const src = map.getSource("ak-data") as ImageSource | undefined;
    if (src) {
      src.updateImage({ url: dataUrl, coordinates: corners });
    } else {
      map.addSource("ak-data", { type: "image", url: dataUrl, coordinates: corners });
      map.addLayer(
        {
          id: "ak-data-layer",
          type: "raster",
          source: "ak-data",
          paint: { "raster-opacity": 1, "raster-resampling": "linear", "raster-fade-duration": 0 },
        },
        map.getLayer("hillshade") ? "hillshade" : undefined,
      );
      // Lugares del estilo base por encima de los datos; distritos encima de todo.
      map.getStyle().layers?.forEach((layer) => {
        const id = layer.id.toLowerCase();
        if (layer.type !== "symbol") return;
        const isPlace =
          id.includes("place") ||
          id.includes("city") ||
          id.includes("town") ||
          id.includes("village") ||
          id.includes("hamlet") ||
          id.includes("settlement");
        if (isPlace) {
          try {
            map.moveLayer(layer.id);
          } catch {
            /* ignore */
          }
        }
      });
      for (const id of ["ak-cell-fill", "ak-cell-outline", "ak-towns-dot", "ak-towns-label"]) {
        if (map.getLayer(id)) {
          try {
            map.moveLayer(id);
          } catch {
            /* ignore */
          }
        }
      }
    }
  }

  function updateTowns() {
    const map = mapRef.current;
    if (!map?.getSource("ak-towns")) return;
    (map.getSource("ak-towns") as GeoJSONSource).setData(
      townsGeoJson(gridRef.current, variableRef.current, hourFRef.current, selectedDistrict),
    );
  }

  useEffect(() => {
    if (!hostRef.current || mapRef.current) return;
    const host = hostRef.current;
    const map = new Map({
      container: host,
      style: "https://tiles.openfreemap.org/styles/positron",
      center: [-77.57, -9.33],
      zoom: 8.2,
      minZoom: 7.5,
      maxZoom: 13,
      maxBounds: [
        [-78.033 - 0.5, -10.264 - 0.5],
        [-77.104 + 0.5, -8.403 + 0.5],
      ],
      attributionControl: { compact: true },
    });
    map.addControl(new NavigationControl({ showCompass: false }), "bottom-right");
    mapRef.current = map;

    const ro = new ResizeObserver(() => {
      map.resize();
    });
    ro.observe(host);

    map.on("load", () => {
      mapReadyRef.current = true;
      map.fitBounds(
        [
          [-78.033, -10.264],
          [-77.104, -8.403],
        ],
        { padding: 24, duration: 0 },
      );
      map.resize();

      map.addSource("terrain-dem", {
        type: "raster-dem",
        tiles: ["https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png"],
        encoding: "terrarium",
        tileSize: 256,
        maxzoom: 15,
      });
      map.addLayer({
        id: "hillshade",
        type: "hillshade",
        source: "terrain-dem",
        paint: {
          "hillshade-exaggeration": 0.15,
          "hillshade-shadow-color": "#14301B",
          "hillshade-highlight-color": "#ffffff",
          "hillshade-accent-color": "#5B6B5E",
        },
      });

      map.getStyle().layers?.forEach((layer) => {
        const id = layer.id.toLowerCase();
        if (layer.type === "symbol") {
          const isPlace =
            id.includes("place") ||
            id.includes("city") ||
            id.includes("town") ||
            id.includes("village") ||
            id.includes("hamlet") ||
            id.includes("settlement");
          try {
            if (isPlace) {
              map.setLayoutProperty(layer.id, "visibility", "visible");
              map.setPaintProperty(layer.id, "text-color", "#1B1B1B");
              map.setPaintProperty(layer.id, "text-halo-color", "#FFFFFF");
              map.setPaintProperty(layer.id, "text-halo-width", 1.5);
              hideDistrictBaseLabels(map, layer.id);
            } else {
              map.setLayoutProperty(layer.id, "visibility", "none");
            }
          } catch {
            /* ignore */
          }
        }
        if (layer.type === "line" && (id.includes("boundary") || id.includes("admin"))) {
          try {
            map.setPaintProperty(layer.id, "line-color", "#FFFFFF");
            map.setPaintProperty(layer.id, "line-width", 0.8);
            map.setPaintProperty(layer.id, "line-opacity", 0.6);
          } catch {
            /* ignore */
          }
        }
        if (layer.type === "line" && (id.includes("water") || id.includes("river"))) {
          try {
            map.setPaintProperty(layer.id, "line-color", "#B8D9F0");
            map.setPaintProperty(layer.id, "line-width", 1);
            map.setPaintProperty(layer.id, "line-opacity", 0.85);
          } catch {
            /* ignore */
          }
        }
      });

      const selected = DISTRICTS.find((d) => d.id === selectedDistrict) ?? DISTRICTS[0]!;
      map.addSource("ak-cell", {
        type: "geojson",
        data: {
          type: "FeatureCollection",
          features: [
            {
              type: "Feature",
              properties: {},
              geometry: { type: "Polygon", coordinates: [cellPolygon(selected.row, selected.col)] },
            },
          ],
        },
      });
      map.addLayer({
        id: "ak-cell-fill",
        type: "fill",
        source: "ak-cell",
        paint: { "fill-color": "#78C000", "fill-opacity": 0.28 },
      });
      map.addLayer({
        id: "ak-cell-outline",
        type: "line",
        source: "ak-cell",
        paint: { "line-color": "#00540C", "line-width": 1.5 },
      });

      map.addSource("ak-towns", { type: "geojson", data: townsGeoJson(null, "t_c", 0, selectedDistrict) });
      map.addLayer({
        id: "ak-towns-dot",
        type: "circle",
        source: "ak-towns",
        paint: {
          "circle-radius": ["case", ["==", ["get", "active"], 1], 7, 4],
          "circle-color": ["case", ["==", ["get", "active"], 1], "#00540C", "#1B1B1B"],
          "circle-stroke-width": 1.5,
          "circle-stroke-color": "#FFFFFF",
        },
      });
      map.addLayer({
        id: "ak-towns-label",
        type: "symbol",
        source: "ak-towns",
        layout: {
          "text-field": ["get", "label"],
          "text-font": ["Noto Sans Regular"],
          "text-size": ["case", ["==", ["get", "active"], 1], 13, 11],
          "text-offset": [0, 1.2],
          "text-anchor": "top",
          "text-allow-overlap": false,
        },
        paint: {
          "text-color": "#1B1B1B",
          "text-halo-color": "#FFFFFF",
          "text-halo-width": 1.5,
        },
      });

      updateRaster();
      updateTowns();
      // Lugares base encima de datos; distritos encima de todo.
      map.getStyle().layers?.forEach((layer) => {
        const id = layer.id.toLowerCase();
        if (layer.type !== "symbol") return;
        const isPlace =
          id.includes("place") ||
          id.includes("city") ||
          id.includes("town") ||
          id.includes("village") ||
          id.includes("hamlet") ||
          id.includes("settlement");
        if (isPlace) {
          try {
            map.moveLayer(layer.id);
          } catch {
            /* ignore */
          }
        }
      });
      for (const id of ["ak-cell-fill", "ak-cell-outline", "ak-towns-dot", "ak-towns-label"]) {
        try {
          map.moveLayer(id);
        } catch {
          /* ignore */
        }
      }
      map.once("idle", () => {
        updateRaster();
        updateTowns();
      });
    });

    map.on("click", (event: MapMouseEvent) => {
      const current = gridRef.current;
      if (!current) return;
      const features = map.queryRenderedFeatures(event.point, { layers: ["ak-towns-dot", "ak-towns-label"] });
      if (features[0]?.properties?.id) {
        onSelectDistrict(String(features[0].properties.id));
        return;
      }
      const { lat, lng } = event.lngLat;
      const b = current.meta.bounds;
      if (lat < b.lat_min || lat > b.lat_max || lng < b.lon_min || lng > b.lon_max) return;
      const idx = gridIndex(current, lat, lng);
      const hourNow = hourFRef.current;
      const t = current.fields.t_c!;
      const rh = current.fields.rh!;
      const wind = current.fields.wind_speed!;
      const tmin = current.fields.tmin_night!;
      const dem = current.fields.dem_m;
      const u = current.fields.u;
      const v = current.fields.v;
      const uu = u ? sampleHourBlend(u, current.meta.fields.u.shape, idx.row, idx.col, hourNow) : 0;
      const vv = v ? sampleHourBlend(v, current.meta.fields.v.shape, idx.row, idx.col, hourNow) : 0;
      const nearest = DISTRICTS.reduce(
        (best, d) => {
          const dist = (d.lat - lat) ** 2 + (d.lon - lng) ** 2;
          return dist < best.dist ? { dist, d } : best;
        },
        { dist: Infinity, d: DISTRICTS[0] },
      ).d;
      const field = current.fields[variableRef.current]!;
      const spec = current.meta.fields[variableRef.current];
      const series = current.meta.hours_utc.slice(0, 24).map((stamp, i) => ({
        h: formatHourAmPm(isoFromStamp(stamp)),
        v: sampleHourBlend(field, spec.shape, idx.row, idx.col, variableRef.current === "tmin_night" ? 0 : i),
      }));
      const elev = dem ? sampleHourBlend(dem, current.meta.fields.dem_m.shape, idx.row, idx.col, 0) : null;
      const stamp = current.meta.hours_utc[Math.floor(hourNow)] ?? current.meta.hours_utc[0];
      setSheet({
        time: formatHourAmPm(isoFromStamp(stamp)),
        t: formatMapValue("t_c", sampleHourBlend(t, current.meta.fields.t_c.shape, idx.row, idx.col, hourNow)),
        rh: formatMapValue("rh", sampleHourBlend(rh, current.meta.fields.rh.shape, idx.row, idx.col, hourNow)),
        wind: formatMapValue("wind_speed", sampleHourBlend(wind, current.meta.fields.wind_speed.shape, idx.row, idx.col, hourNow)),
        windDeg: windDeg(uu, vv),
        tmin: formatMapValue("tmin_night", sampleHourBlend(tmin, current.meta.fields.tmin_night.shape, idx.row, idx.col, 0)),
        elev: elev === null ? "sin dato" : `${Math.round(elev)} m`,
        nearest: nearest.name,
        series,
      });
    });

    map.on("mousemove", (event: MapMouseEvent) => {
      if (window.matchMedia("(pointer: coarse)").matches) {
        setHover(null);
        return;
      }
      const current = gridRef.current;
      if (!current) return;
      const { lat, lng } = event.lngLat;
      const b = current.meta.bounds;
      if (lat < b.lat_min || lat > b.lat_max || lng < b.lon_min || lng > b.lon_max) {
        setHover(null);
        return;
      }
      const field = current.fields[variableRef.current];
      const spec = current.meta.fields[variableRef.current];
      if (!field || !spec) return;
      const idx = gridIndex(current, lat, lng);
      const value = sampleHourBlend(field, spec.shape, idx.row, idx.col, variableRef.current === "tmin_night" ? 0 : hourFRef.current);
      const p = map.project(event.lngLat);
      setHover({ x: p.x, y: p.y, text: formatMapValue(variableRef.current, value) });
    });
    map.on("mouseout", () => setHover(null));

    return () => {
      cancelAnimationFrame(rafRef.current);
      ro.disconnect();
      map.remove();
      mapRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    updateRaster();
    updateTowns();
  }, [grid, hour, variable, compareOn, compareSplit, selectedDistrict]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const active = DISTRICTS.find((d) => d.id === selectedDistrict);
    if (active) {
      map.easeTo({ center: [active.lon, active.lat], zoom: Math.max(map.getZoom(), 9), duration: 450 });
      const cellSrc = map.getSource("ak-cell") as GeoJSONSource | undefined;
      if (cellSrc) {
        cellSrc.setData({
          type: "FeatureCollection",
          features: [
            {
              type: "Feature",
              properties: {},
              geometry: { type: "Polygon", coordinates: [cellPolygon(active.row, active.col)] },
            },
          ],
        });
      }
    }
    updateTowns();
  }, [selectedDistrict]);

  function ensureParticles(w: number, h: number) {
    if (particlesRef.current.length) return;
    particlesRef.current = Array.from({ length: PARTICLE_COUNT }, () => ({
      x: Math.random() * w,
      y: Math.random() * h,
      life: Math.random(),
    }));
  }

  function tickWind() {
    const map = mapRef.current;
    const canvas = windRef.current;
    const current = gridRef.current;
    if (!map || !canvas || !current?.fields.u || !current.fields.v) {
      rafRef.current = requestAnimationFrame(tickWind);
      return;
    }
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      canvas.getContext("2d")?.clearRect(0, 0, canvas.width, canvas.height);
      rafRef.current = requestAnimationFrame(tickWind);
      return;
    }
    const host = map.getCanvas();
    const cssW = host.clientWidth;
    const cssH = host.clientHeight;
    const dpr = window.devicePixelRatio || 1;
    if (canvas.width !== Math.round(cssW * dpr) || canvas.height !== Math.round(cssH * dpr)) {
      canvas.width = Math.round(cssW * dpr);
      canvas.height = Math.round(cssH * dpr);
      canvas.style.width = `${cssW}px`;
      canvas.style.height = `${cssH}px`;
      particlesRef.current = [];
    }
    ensureParticles(cssW, cssH);
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      rafRef.current = requestAnimationFrame(tickWind);
      return;
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.globalCompositeOperation = "destination-out";
    ctx.fillStyle = "rgba(0,0,0,0.14)";
    ctx.fillRect(0, 0, cssW, cssH);
    ctx.globalCompositeOperation = "source-over";
    const dense = variableRef.current === "wind_speed";
    const alpha = dense ? 0.55 : 0.35;
    const b = current.meta.bounds;
    const u = current.fields.u!;
    const v = current.fields.v!;
    for (const p of particlesRef.current) {
      if (!dense && Math.random() > 0.55) continue;
      const lngLat = map.unproject([p.x, p.y]);
      if (lngLat.lat < b.lat_min || lngLat.lat > b.lat_max || lngLat.lng < b.lon_min || lngLat.lng > b.lon_max) {
        p.x = Math.random() * cssW;
        p.y = Math.random() * cssH;
        continue;
      }
      const idx = gridIndex(current, lngLat.lat, lngLat.lng);
      const uu = sampleHourBlend(u, current.meta.fields.u.shape, idx.row, idx.col, hourFRef.current);
      const vv = sampleHourBlend(v, current.meta.fields.v.shape, idx.row, idx.col, hourFRef.current);
      ctx.strokeStyle = `rgba(255,255,255,${alpha})`;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      p.x += uu * 1.6;
      p.y -= vv * 1.6;
      ctx.lineTo(p.x, p.y);
      ctx.stroke();
      p.life += 0.02;
      if (p.life > 1 || p.x < 0 || p.y < 0 || p.x > cssW || p.y > cssH) {
        p.x = Math.random() * cssW;
        p.y = Math.random() * cssH;
        p.life = 0;
      }
    }
    rafRef.current = requestAnimationFrame(tickWind);
  }

  useEffect(() => {
    rafRef.current = requestAnimationFrame(tickWind);
    return () => cancelAnimationFrame(rafRef.current);
  }, []);

  useEffect(() => {
    if (!playing || !grid) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setPlaying(false);
      return;
    }
    let last = performance.now();
    let lastPaint = 0;
    let raf = 0;
    const step = (now: number) => {
      hourFRef.current += (now - last) / HOUR_MS;
      last = now;
      const n = grid.meta.hours_utc.length;
      if (hourFRef.current >= n) hourFRef.current -= n;
      const discrete = Math.floor(hourFRef.current) % n;
      if (discrete !== hour) setHour(discrete);
      if (now - lastPaint > 160) {
        lastPaint = now;
        updateRaster();
        updateTowns();
      }
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [playing, grid, hour]);

  const hours = grid?.meta.hours_utc ?? [];
  const stamp = hours[hour];
  const range = scaleRange(variable);
  const legend = useMemo(() => legendValues(variable), [variable]);
  const dayMarks = hours
    .map((h, i) => ({ i, label: dayLabel(h) }))
    .filter((m, idx, arr) => idx === 0 || m.label !== arr[idx - 1].label);
  const nowHourIdx = useMemo(() => {
    if (!hours.length) return 0;
    const nowMs = Date.now();
    let best = 0;
    let bestDist = Infinity;
    hours.forEach((h, i) => {
      const dist = Math.abs(new Date(isoFromStamp(h)).getTime() - nowMs);
      if (dist < bestDist) {
        bestDist = dist;
        best = i;
      }
    });
    return best;
  }, [hours]);

  function peruHourOf(stampUtc: string) {
    return Number(
      new Intl.DateTimeFormat("en-GB", { timeZone: "America/Lima", hour: "2-digit", hour12: false }).format(
        new Date(isoFromStamp(stampUtc)),
      ),
    );
  }

  function jumpToHour(predicate: (stampUtc: string, index: number) => boolean) {
    if (!hours.length) return;
    const idx = hours.findIndex(predicate);
    if (idx >= 0) {
      setPlaying(false);
      setHour(idx);
    }
  }

  function jumpNow() {
    if (!hours.length) return;
    const now = Date.now();
    let best = 0;
    let bestDist = Infinity;
    hours.forEach((h, i) => {
      const dist = Math.abs(new Date(isoFromStamp(h)).getTime() - now);
      if (dist < bestDist) {
        bestDist = dist;
        best = i;
      }
    });
    setPlaying(false);
    setHour(best);
  }

  function jumpColdest() {
    const current = gridRef.current;
    if (!current?.fields.t_c || !hours.length) return;
    const active = DISTRICTS.find((d) => d.id === selectedDistrict) ?? DISTRICTS[0];
    const idx = gridIndex(current, active.lat, active.lon);
    let best = 0;
    let bestT = Infinity;
    hours.forEach((_, i) => {
      const t = sampleHourBlend(current.fields.t_c!, current.meta.fields.t_c.shape, idx.row, idx.col, i);
      if (t < bestT) {
        bestT = t;
        best = i;
      }
    });
    setPlaying(false);
    setHour(best);
  }

  return (
    <div className="map-fullscreen relative overflow-hidden bg-[#d8d8d8]">
      <div ref={hostRef} className="absolute inset-0" style={{ position: "absolute", inset: 0, width: "100%", height: "100%" }} />
      <canvas ref={windRef} className="pointer-events-none absolute inset-0 z-[1]" />

      {hover ? (
        <div
          className="pointer-events-none absolute z-20 rounded-md bg-[#1B1B1B]/90 px-2 py-1 text-xs font-extrabold text-white"
          style={{ left: hover.x + 12, top: hover.y + 12 }}
        >
          {hover.text}
        </div>
      ) : null}

      {/* Capas: columna en escritorio; chips blancos arriba en celular */}
      <div className="absolute inset-x-0 top-0 z-20 md:inset-x-auto md:left-3 md:top-3 md:right-auto">
        <div className="flex gap-2 overflow-x-auto px-3 py-3 scrollbar-none md:flex-col md:gap-1.5 md:overflow-visible md:px-0 md:py-0">
          {VARS.map((item) => (
            <button
              key={item.id}
              type="button"
              aria-pressed={variable === item.id && !compareOn}
              className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-3 py-2 text-left text-[11px] font-extrabold shadow-[0_4px_14px_rgb(20_48_27/0.12)] transition-colors duration-150 md:gap-1.5 md:px-3 md:py-2 md:text-xs md:shadow-sm ${
                variable === item.id && !compareOn
                  ? "border-brand-green-900 bg-white text-brand-green-900"
                  : "border-white bg-white text-ink"
              }`}
              onClick={() => {
                setCompareOn(false);
                setVariable(item.id);
              }}
            >
              <span className="md:hidden">{item.short}</span>
              <span className="hidden md:inline">{MAP_LABEL[item.id]}</span>
            </button>
          ))}
          <button
            type="button"
            aria-pressed={compareOn}
            className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-3 py-2 text-[11px] font-extrabold shadow-[0_4px_14px_rgb(20_48_27/0.12)] md:gap-1.5 md:px-3 md:py-2 md:text-xs md:shadow-sm ${
              compareOn ? "border-brand-green-900 bg-white text-brand-green-900" : "border-white bg-white text-ink"
            }`}
            onClick={() => {
              setCompareOn(true);
              setVariable("t_c");
            }}
          >
            <span className="md:hidden">Antes/ahora</span>
            <span className="hidden md:inline">Antes y ahora</span>
          </button>
          <button
            type="button"
            className="hidden rounded-full border border-white/80 bg-card/95 px-3 py-2 text-xs font-extrabold shadow-sm md:inline-flex"
            onClick={() => {
              const active = DISTRICTS.find((d) => d.id === selectedDistrict);
              if (active && mapRef.current) mapRef.current.easeTo({ center: [active.lon, active.lat], zoom: 9.2, duration: 500 });
            }}
          >
            Ir a mi chacra
          </button>
        </div>
      </div>

      {/* Leyenda vertical (escritorio) */}
      <div className="absolute right-3 top-3 z-20 hidden rounded-xl bg-card/95 p-2.5 shadow-sm md:block">
        <p className="mb-1.5 text-center text-xs font-extrabold text-ink">{MAP_UNIT[variable]}</p>
        <p className="mb-1 text-center text-[11px] font-extrabold leading-none text-ink-soft">
          {MAP_LEGEND_ENDS[variable].top}
        </p>
        <div className="flex items-stretch gap-1.5">
          <div
            className="w-3.5 shrink-0 rounded-full"
            style={{
              height: 240,
              background: `linear-gradient(to top, ${legend
                .map((v) => {
                  const [r, g, b] = colorFor(variable, v, range.min, range.max);
                  return `rgb(${r},${g},${b})`;
                })
                .join(",")})`,
            }}
          />
          <div className="relative w-8 shrink-0" style={{ height: 240 }} aria-hidden="true">
            {[...legend].reverse().map((v, i, arr) => (
              <span
                key={`${variable}-${v}`}
                className="absolute right-0 -translate-y-1/2 text-right text-xs font-extrabold tabular-nums leading-none text-ink"
                style={{ top: `${(i / Math.max(1, arr.length - 1)) * 100}%` }}
              >
                {Math.round(v)}
              </span>
            ))}
          </div>
        </div>
        <p className="mt-1 text-center text-[11px] font-extrabold leading-none text-ink-soft">
          {MAP_LEGEND_ENDS[variable].bottom}
        </p>
      </div>

      {/* Ir a mi chacra: icono junto al zoom (celular) */}
      <button
        type="button"
        aria-label="Ir a mi chacra"
        title="Ir a mi chacra"
        className="map-chacra-btn absolute z-20 flex h-[29px] w-[29px] items-center justify-center rounded border border-[#ddd] bg-white text-brand-green-900 shadow-sm md:hidden"
        onClick={() => {
          const active = DISTRICTS.find((d) => d.id === selectedDistrict);
          if (active && mapRef.current) mapRef.current.easeTo({ center: [active.lon, active.lat], zoom: 9.2, duration: 500 });
        }}
      >
        <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" aria-hidden="true">
          <path
            d="M4 10.5 12 4l8 6.5V20a1 1 0 0 1-1 1h-5v-6H10v6H5a1 1 0 0 1-1-1v-9.5Z"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinejoin="round"
          />
        </svg>
      </button>

      {compareOn ? (
        <label className="absolute bottom-24 left-3 right-3 z-20 mx-auto max-w-md rounded-xl bg-card/95 px-3 py-2 text-xs font-bold shadow-sm">
          Corte global ↔ AgroKallpa
          <input
            type="range"
            min={0.15}
            max={0.85}
            step={0.01}
            value={compareSplit}
            onChange={(e) => setCompareSplit(Number(e.target.value))}
            className="mt-1 w-full"
            aria-label="Corte del comparador"
          />
        </label>
      ) : null}

      {sheet ? (
        <div className="absolute inset-x-0 bottom-20 z-30 mx-auto max-w-md rounded-t-2xl border border-card-border bg-card p-4 shadow-lg sm:bottom-24 sm:rounded-2xl" role="dialog">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-xs font-bold text-ink-soft">{sheet.time}</p>
              <p className="text-lg font-extrabold">{sheet.nearest}</p>
            </div>
            <button type="button" className="rounded-lg border border-card-border px-2 py-1 text-xs font-extrabold" onClick={() => setSheet(null)}>
              Cerrar
            </button>
          </div>
          <dl className="mt-2 grid grid-cols-2 gap-2 text-sm">
            <div>
              <dt className="text-xs text-ink-soft">Temperatura</dt>
              <dd className="font-extrabold">{sheet.t}</dd>
            </div>
            <div>
              <dt className="text-xs text-ink-soft">Humedad</dt>
              <dd className="font-extrabold">{sheet.rh}</dd>
            </div>
            <div>
              <dt className="text-xs text-ink-soft">Viento</dt>
              <dd className="font-extrabold">
                {sheet.wind} <span style={{ display: "inline-block", transform: `rotate(${sheet.windDeg}deg)` }}>↑</span>
              </dd>
            </div>
            <div>
              <dt className="text-xs text-ink-soft">Mínima / altitud</dt>
              <dd className="font-extrabold">
                {sheet.tmin} · {sheet.elev}
              </dd>
            </div>
          </dl>
          <div className="mt-3 flex h-12 items-end gap-px">
            {sheet.series.map((pt, i) => {
              const { min, max } = scaleRange(variable);
              const h = Math.max(4, ((pt.v - min) / (max - min || 1)) * 44);
              const [r, g, b] = colorFor(variable, pt.v, min, max);
              return <span key={`${pt.h}-${i}`} title={`${pt.h}: ${formatMapValue(variable, pt.v)}`} className="min-w-0 flex-1 rounded-t-sm" style={{ height: h, background: `rgb(${r},${g},${b})` }} />;
            })}
          </div>
          <p className="mt-1 text-[10px] font-semibold text-ink-soft">24 h · {MAP_LABEL[variable]}</p>
        </div>
      ) : null}

      <div className="map-timeline absolute inset-x-0 bottom-0 z-20 border-t border-card-border bg-card/95 px-3 pt-1.5 backdrop-blur-sm md:pt-2">
        {/* Leyenda horizontal delgada (celular), encima de la línea de tiempo */}
        <div className="mb-1.5 md:hidden" aria-label={`Escala ${MAP_UNIT[variable]}`}>
          <div className="flex items-center justify-between text-[11px] font-extrabold tabular-nums leading-none text-ink">
            <span>{MAP_LEGEND_ENDS[variable].bottom}</span>
            <span className="font-bold text-ink-soft">{MAP_UNIT[variable]}</span>
            <span>{MAP_LEGEND_ENDS[variable].top}</span>
          </div>
          <div
            className="mt-1 h-[10px] w-full rounded-full border border-card-border"
            style={{
              background: `linear-gradient(to right, ${legend
                .map((v) => {
                  const [r, g, b] = colorFor(variable, v, range.min, range.max);
                  return `rgb(${r},${g},${b})`;
                })
                .join(",")})`,
            }}
          />
          <div className="mt-0.5 flex justify-between text-[11px] font-extrabold tabular-nums leading-none text-ink">
            <span>{Math.round(range.min)}</span>
            <span>{Math.round(range.max)}</span>
          </div>
        </div>
        <div className="mb-1 flex items-center justify-between gap-2 text-[11px] font-extrabold text-ink-soft">
          {dayMarks.map((m) => (
            <button key={m.i} type="button" className="hover:text-brand-green-900" onClick={() => { setPlaying(false); setHour(m.i); }}>
              {m.label}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            className="rounded-lg border border-card-border p-1.5 text-ink"
            onClick={() => setHour((h) => Math.max(0, h - 1))}
            aria-label="Hora anterior"
          >
            <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" aria-hidden="true">
              <path d="M14.5 6 8.5 12l6 6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
          <button
            type="button"
            className="rounded-lg border border-card-border p-1.5 text-brand-green-900"
            onClick={() => setPlaying((v) => !v)}
            aria-label={playing ? "Pausar" : "Reproducir"}
          >
            {playing ? (
              <svg viewBox="0 0 24 24" className="h-4 w-4" fill="currentColor" aria-hidden="true">
                <rect x="6" y="5" width="4" height="14" rx="1" />
                <rect x="14" y="5" width="4" height="14" rx="1" />
              </svg>
            ) : (
              <svg viewBox="0 0 24 24" className="h-4 w-4" fill="currentColor" aria-hidden="true">
                <path d="M8 5.5v13l11-6.5-11-6.5Z" />
              </svg>
            )}
          </button>
          <button
            type="button"
            className="rounded-lg border border-card-border p-1.5 text-ink"
            onClick={() => setHour((h) => (hours.length ? Math.min(hours.length - 1, h + 1) : h))}
            aria-label="Hora siguiente"
          >
            <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" aria-hidden="true">
              <path d="M9.5 6 15.5 12l-6 6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
          <label className="flex min-w-0 flex-1 flex-col text-[11px] font-bold">
            <span className="mb-1">{stamp ? formatHourAmPm(isoFromStamp(stamp)) : "Hora"}</span>
            <span className="relative block h-3 overflow-hidden rounded-full bg-[#ece6d8]">
              <span className="pointer-events-none absolute inset-0 flex">
                {hours.map((h, i) => {
                  const night = [0, 1, 2, 3, 4, 5, 6, 7, 19, 20, 21, 22, 23].includes(peruHourOf(h));
                  return <span key={h} className={`min-w-0 flex-1 ${night ? "bg-[#cfc8b8]/80" : "bg-transparent"}`} style={{ opacity: i === hour ? 1 : 0.85 }} />;
                })}
              </span>
              {hours.length > 1 ? (
                <span
                  className="pointer-events-none absolute top-1/2 z-[5] h-3 w-0.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-brand-orange-500"
                  style={{ left: `${(nowHourIdx / (hours.length - 1)) * 100}%` }}
                  title="Hora actual"
                />
              ) : null}
              <input
                type="range"
                min={0}
                max={Math.max(0, hours.length - 1)}
                value={hour}
                onChange={(e) => {
                  setPlaying(false);
                  setHour(Number(e.target.value));
                }}
                aria-label="Hora del mapa"
                className="absolute inset-0 z-10 h-full w-full appearance-none bg-transparent"
              />
            </span>
          </label>
        </div>
        <div className="mt-1.5 flex gap-1.5 overflow-x-auto pb-0.5 scrollbar-none md:mt-2 md:flex-wrap md:overflow-visible">
          {[
            { label: "Ahora", go: jumpNow },
            {
              label: "Esta noche",
              go: () => {
                const today22 = hours.findIndex((h) => dayLabel(h) === "Hoy" && peruHourOf(h) === 22);
                if (today22 >= 0) {
                  setPlaying(false);
                  setHour(today22);
                  return;
                }
                jumpToHour((h) => peruHourOf(h) === 22);
              },
            },
            { label: "Madrugada más fría", go: jumpColdest },
            {
              label: "Mañana tarde",
              go: () => {
                const idx = hours.findIndex((h) => dayLabel(h) === "Mañana" && peruHourOf(h) === 14);
                if (idx >= 0) {
                  setPlaying(false);
                  setHour(idx);
                  return;
                }
                jumpToHour((h) => peruHourOf(h) === 14);
              },
            },
          ].map((btn) => (
            <button
              key={btn.label}
              type="button"
              className="shrink-0 rounded-full border border-card-border bg-card px-2.5 py-1 text-[10px] font-extrabold text-ink"
              onClick={btn.go}
            >
              {btn.label}
            </button>
          ))}
        </div>
      </div>

      {!grid && !error ? <div className="skeleton absolute inset-0 z-10" aria-label="Cargando mapa" /> : null}
      {error ? <p className="absolute left-3 top-1/2 z-20 rounded-xl bg-card px-3 py-2 text-sm font-bold shadow">{error}</p> : null}
    </div>
  );
}
