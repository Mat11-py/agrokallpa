"use client";

import { useEffect, useRef, useState } from "react";
import { Map, MapMouseEvent, Marker, NavigationControl, setWorkerUrl } from "maplibre-gl";

setWorkerUrl("/maplibre-gl-worker.mjs");
import "maplibre-gl/dist/maplibre-gl.css";
import { DISTRICTS } from "@/lib/districts";
import { decodeGrid, gridIndex, sampleBilinear, sampleHourBlend, type DecodedGrid } from "@/lib/grid";
import { buildContours, contourLevels, legendBands } from "@/lib/map-contours";
import { colorFor, formatMapValue, MAP_LABEL, scaleRange, type MapVariable } from "@/lib/map-colors";
import { formatHourPe } from "@/lib/time";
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
};

const VARS: MapVariable[] = ["t_c", "rh", "wind_speed", "tmin_night"];
const PARTICLE_COUNT = 2200;
const HOUR_MS = 450;

type Particle = { x: number; y: number; life: number };

function isoFromStamp(stamp: string) {
  return `${stamp.slice(0, 4)}-${stamp.slice(4, 6)}-${stamp.slice(6, 8)}T${stamp.slice(8, 10)}:00:00Z`;
}

function dayLabel(stamp: string) {
  const d = new Date(isoFromStamp(stamp));
  const pe = new Date(d.getTime() - 5 * 3600_000);
  const today = new Date();
  const todayPe = new Date(today.getTime() - 5 * 3600_000);
  const startToday = Date.UTC(todayPe.getUTCFullYear(), todayPe.getUTCMonth(), todayPe.getUTCDate());
  const startDay = Date.UTC(pe.getUTCFullYear(), pe.getUTCMonth(), pe.getUTCDate());
  const diff = Math.round((startDay - startToday) / 86400_000);
  if (diff === 0) return "Hoy";
  if (diff === 1) return "Mañana";
  if (diff === 2) return "Pasado";
  return pe.toLocaleDateString("es-PE", { weekday: "short", timeZone: "UTC" });
}

function coarseSample(field: Float32Array, shape: number[], row: number, col: number, hour: number, block = 9) {
  const h = shape.length === 3 ? shape[1] : shape[0];
  const w = shape.length === 3 ? shape[2] : shape[1];
  const br = Math.min(h - 1, Math.max(0, Math.floor(row / block) * block + Math.floor(block / 2)));
  const bc = Math.min(w - 1, Math.max(0, Math.floor(col / block) * block + Math.floor(block / 2)));
  return sampleBilinear(field, shape, br, bc, hour);
}

function windDeg(u: number, v: number) {
  return (((Math.atan2(-u, -v) * 180) / Math.PI) + 360) % 360;
}

function readPoint(current: DecodedGrid, lat: number, lng: number, hourNow: number): PointInfo | null {
  const t = current.fields.t_c;
  const rh = current.fields.rh;
  const wind = current.fields.wind_speed;
  const tmin = current.fields.tmin_night;
  const dem = current.fields.dem_m;
  const u = current.fields.u;
  const v = current.fields.v;
  if (!t || !rh || !wind || !tmin) return null;
  const idx = gridIndex(current, lat, lng);
  const elev = dem ? sampleBilinear(dem, current.meta.fields.dem_m.shape, idx.row, idx.col) : null;
  const uu = u ? sampleHourBlend(u, current.meta.fields.u.shape, idx.row, idx.col, hourNow) : 0;
  const vv = v ? sampleHourBlend(v, current.meta.fields.v.shape, idx.row, idx.col, hourNow) : 0;
  const nearest = DISTRICTS.reduce(
    (best, d) => {
      const dist = (d.lat - lat) ** 2 + (d.lon - lng) ** 2;
      return dist < best.dist ? { dist, d } : best;
    },
    { dist: Infinity, d: DISTRICTS[0] },
  ).d;
  const stamp = current.meta.hours_utc[Math.min(current.meta.hours_utc.length - 1, Math.floor(hourNow))];
  return {
    time: formatHourPe(isoFromStamp(stamp)),
    t: formatMapValue("t_c", sampleHourBlend(t, current.meta.fields.t_c.shape, idx.row, idx.col, hourNow)),
    rh: formatMapValue("rh", sampleHourBlend(rh, current.meta.fields.rh.shape, idx.row, idx.col, hourNow)),
    wind: formatMapValue(
      "wind_speed",
      sampleHourBlend(wind, current.meta.fields.wind_speed.shape, idx.row, idx.col, hourNow),
    ),
    windDeg: windDeg(uu, vv),
    tmin: formatMapValue("tmin_night", sampleBilinear(tmin, current.meta.fields.tmin_night.shape, idx.row, idx.col)),
    elev: elev === null ? "sin dato" : `${Math.round(elev)} m`,
    nearest: nearest.name,
  };
}

export function ForecastMap({ selectedDistrict, onSelectDistrict }: Props) {
  const hostRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<Map | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const windRef = useRef<HTMLCanvasElement>(null);
  const gridRef = useRef<DecodedGrid | null>(null);
  const particlesRef = useRef<Particle[]>([]);
  const rafRef = useRef<number>(0);
  const compareRef = useRef(0.5);
  const compareOnRef = useRef(false);
  const hourFRef = useRef(0);
  const fadeTimer = useRef<number>(0);
  const [grid, setGrid] = useState<DecodedGrid | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [variable, setVariable] = useState<MapVariable>("t_c");
  const [hour, setHour] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [sheet, setSheet] = useState<PointInfo | null>(null);
  const [hover, setHover] = useState<{ x: number; y: number; text: string } | null>(null);
  const [compareOn, setCompareOn] = useState(false);
  const [compareSplit, setCompareSplit] = useState(0.5);
  const [highlightBand, setHighlightBand] = useState<{ lo: number; hi: number } | null>(null);
  const [fadeOn, setFadeOn] = useState(false);
  const highlightRef = useRef<{ lo: number; hi: number } | null>(null);
  highlightRef.current = highlightBand;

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
    map.on("load", () => {
      if (!map.getSource("terrain-dem")) {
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
            "hillshade-exaggeration": 0.4,
            "hillshade-shadow-color": "#14301B",
            "hillshade-highlight-color": "#FBF8F1",
            "hillshade-accent-color": "#5B6B5E",
          },
        });
      }
      const style = map.getStyle();
      style?.layers?.forEach((layer) => {
        const id = layer.id.toLowerCase();
        if (layer.type === "symbol") {
          try {
            map.setLayoutProperty(layer.id, "visibility", "none");
          } catch {
            /* ignore */
          }
        }
        if (layer.type === "line" && (id.includes("boundary") || id.includes("admin") || id.includes("border"))) {
          try {
            map.setPaintProperty(layer.id, "line-color", "#FFFFFF");
            map.setPaintProperty(layer.id, "line-width", 1);
            map.setPaintProperty(layer.id, "line-opacity", 0.85);
          } catch {
            /* ignore */
          }
        }
        if (layer.type === "line" && (id.includes("water") || id.includes("river") || id.includes("stream"))) {
          try {
            map.setPaintProperty(layer.id, "line-color", "#E8F4FC");
            map.setPaintProperty(layer.id, "line-width", 1.2);
            map.setPaintProperty(layer.id, "line-opacity", 0.9);
          } catch {
            /* ignore */
          }
        }
      });
      if (!map.getSource("ak-boundaries")) {
        map.addSource("ak-boundaries", { type: "geojson", data: "/map-boundaries.geojson" });
        map.addLayer({
          id: "ak-boundaries-halo",
          type: "line",
          source: "ak-boundaries",
          paint: { "line-color": "#14301B", "line-width": 3, "line-opacity": 0.35 },
        });
        map.addLayer({
          id: "ak-boundaries-line",
          type: "line",
          source: "ak-boundaries",
          paint: {
            "line-color": ["match", ["get", "kind"], "river", "#E3F1FC", "#FFFFFF"],
            "line-width": ["match", ["get", "kind"], "river", 2, "province", 1, 1.2],
            "line-opacity": 0.95,
          },
        });
      }
      draw();
    });
    map.on("move", draw);
    map.on("resize", draw);
    map.on("click", (event: MapMouseEvent) => {
      const current = gridRef.current;
      if (!current) return;
      const { lat, lng } = event.lngLat;
      const b = current.meta.bounds;
      if (lat < b.lat_min || lat > b.lat_max || lng < b.lon_min || lng > b.lon_max) {
        setSheet({
          time: "—",
          t: "—",
          rh: "—",
          wind: "—",
          windDeg: 0,
          tmin: "—",
          elev: "—",
          nearest: "Fuera del dominio",
        });
        return;
      }
      const info = readPoint(current, lat, lng, hourFRef.current);
      if (info) setSheet(info);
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
      const fieldName = variableRef.current;
      const field = current.fields[fieldName];
      const spec = current.meta.fields[fieldName];
      if (!field || !spec) return;
      const idx = gridIndex(current, lat, lng);
      const hourNow = fieldName === "tmin_night" ? 0 : hourFRef.current;
      const value = sampleHourBlend(field, spec.shape, idx.row, idx.col, hourNow);
      const point = map.project(event.lngLat);
      setHover({ x: point.x, y: point.y, text: formatMapValue(fieldName, value) });
    });
    map.on("mouseout", () => setHover(null));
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
      cancelAnimationFrame(rafRef.current);
      window.clearTimeout(fadeTimer.current);
      map.remove();
      mapRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const hourRef = useRef(hour);
  const variableRef = useRef(variable);
  hourRef.current = hour;
  hourFRef.current = playing ? hourFRef.current : hour;
  variableRef.current = variable;
  compareRef.current = compareSplit;
  compareOnRef.current = compareOn;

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
    const hourNow = fieldName === "tmin_night" ? 0 : hourFRef.current;
    const dem = current.fields.dem_m;
    const demShape = current.meta.fields.dem_m?.shape;
    const refField = current.fields.t_ref27_c;
    const refSpec = current.meta.fields.t_ref27_c;
    const splitX = compareOnRef.current ? cssW * compareRef.current : cssW;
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
          let value: number;
          const useGlobal = compareOnRef.current && x < splitX && fieldName === "t_c";
          if (useGlobal) {
            value =
              refField && refSpec
                ? sampleHourBlend(refField, refSpec.shape, idx.row, idx.col, hourNow)
                : coarseSample(field, spec.shape, idx.row, idx.col, Math.floor(hourNow));
          } else {
            value = sampleHourBlend(field, spec.shape, idx.row, idx.col, hourNow);
          }
          [r, g, bl] = colorFor(fieldName, value, min, max);
          if (dem && demShape) {
            const e0 = sampleBilinear(dem, demShape, idx.row, idx.col);
            const eE = sampleBilinear(dem, demShape, idx.row, Math.min(demShape[1] - 1, idx.col + 1));
            const eN = sampleBilinear(dem, demShape, Math.min(demShape[0] - 1, idx.row + 1), idx.col);
            const shade = 1 - Math.max(-0.25, Math.min(0.25, (eE - e0 + (e0 - eN)) * 0.0015));
            r = Math.round(r * shade);
            g = Math.round(g * shade);
            bl = Math.round(bl * shade);
          }
          if (
            fieldName === "tmin_night" &&
            value < 0 &&
            (Math.floor(x / step) + Math.floor(y / step)) % 2 === 0
          ) {
            r = Math.round(r * 0.75 + 255 * 0.25);
            g = Math.round(g * 0.75 + 255 * 0.25);
            bl = Math.round(bl * 0.75 + 255 * 0.25);
          }
          const band = highlightRef.current;
          a = band && (value < band.lo || value >= band.hi) ? 45 : 178;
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
    if (compareOnRef.current && fieldName === "t_c") {
      ctx.strokeStyle = "#143016";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(splitX, 0);
      ctx.lineTo(splitX, cssH);
      ctx.stroke();
      ctx.fillStyle = "rgba(20,48,22,0.75)";
      ctx.font = "700 12px Nunito Sans, sans-serif";
      ctx.fillText("Global ~27 km", 8, 18);
      ctx.fillText("AgroKallpa 3 km", Math.min(cssW - 110, splitX + 8), 18);
    }

    if (!compareOnRef.current) {
      const levels = contourLevels(fieldName);
      const segs = buildContours(field, spec.shape, Math.floor(hourNow), levels);
      const lats = current.meta.wrf_lats;
      const lons = current.meta.wrf_lons;
      const labeled = new Set<number>();
      for (const seg of segs) {
        const latA = lats[0] + (seg.a[0] / (lats.length - 1)) * (lats[lats.length - 1] - lats[0]);
        const lonA = lons[0] + (seg.a[1] / (lons.length - 1)) * (lons[lons.length - 1] - lons[0]);
        const latB = lats[0] + (seg.b[0] / (lats.length - 1)) * (lats[lats.length - 1] - lats[0]);
        const lonB = lons[0] + (seg.b[1] / (lons.length - 1)) * (lons[lons.length - 1] - lons[0]);
        const pA = map.project([lonA, latA]);
        const pB = map.project([lonB, latB]);
        ctx.strokeStyle = seg.level === 0 ? "rgba(20,48,22,0.85)" : "rgba(251,248,241,0.55)";
        ctx.lineWidth = seg.level === 0 ? 2.2 : 1;
        ctx.beginPath();
        ctx.moveTo(pA.x, pA.y);
        ctx.lineTo(pB.x, pB.y);
        ctx.stroke();
        const labelKey = Math.round(seg.a[0] * 3 + seg.a[1] * 5 + seg.level * 11);
        if (!labeled.has(seg.level) && labelKey % 23 === 0) {
          labeled.add(seg.level);
          const midX = (pA.x + pB.x) / 2;
          const midY = (pA.y + pB.y) / 2;
          if (midX > 8 && midY > 8 && midX < cssW - 8 && midY < cssH - 8) {
            ctx.fillStyle = "rgba(20,48,22,0.8)";
            ctx.font = "700 10px Nunito Sans, sans-serif";
            const text =
              fieldName === "rh" ? `${seg.level}%` : fieldName === "wind_speed" ? `${seg.level}` : `${seg.level}°`;
            ctx.fillText(text, midX + 2, midY - 2);
          }
        }
      }
    }
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduceMotion && current.fields.u && current.fields.v) {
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
          const uu = sampleHourBlend(u, uShape, row, col, hourFRef.current);
          const vv = sampleHourBlend(v, current.meta.fields.v.shape, row, col, hourFRef.current);
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(p.x + uu * 8, p.y - vv * 8);
          ctx.stroke();
        }
      }
    }
  }

  function refreshPins() {
    const map = mapRef.current;
    const current = gridRef.current;
    if (!map) return;
    const fieldName = variableRef.current;
    const field = current?.fields[fieldName];
    const spec = current?.meta.fields[fieldName];
    const hourNow = fieldName === "tmin_night" ? 0 : hourFRef.current;
    map.getContainer().querySelectorAll<HTMLButtonElement>(".map-pin").forEach((el) => {
      const id = el.dataset.district ?? "";
      const district = DISTRICTS.find((d) => d.id === id);
      el.classList.toggle("is-active", id === selectedDistrict);
      if (!district || !current || !field || !spec) {
        el.textContent = district?.name ?? id;
        el.setAttribute("aria-label", `Elegir ${district?.name ?? id}`);
        return;
      }
      const idx = gridIndex(current, district.lat, district.lon);
      const value = sampleHourBlend(field, spec.shape, idx.row, idx.col, hourNow);
      const label = `${district.name} ${formatMapValue(fieldName, value)}`;
      el.textContent = label;
      el.setAttribute("aria-label", `Elegir ${label}`);
    });
  }

  function ensureParticles(w: number, h: number) {
    if (particlesRef.current.length === PARTICLE_COUNT) return;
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
      const ctx = canvas.getContext("2d");
      ctx?.clearRect(0, 0, canvas.width, canvas.height);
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
    ctx.fillStyle = "rgba(0,0,0,0.12)";
    ctx.fillRect(0, 0, cssW, cssH);
    ctx.globalCompositeOperation = "source-over";
    const u = current.fields.u!;
    const v = current.fields.v!;
    const uShape = current.meta.fields.u.shape;
    const vShape = current.meta.fields.v.shape;
    const b = current.meta.bounds;
    const hourNow = hourFRef.current;
    const fieldName = variableRef.current;
    const alpha = fieldName === "wind_speed" ? 0.85 : 0.28;
    const { min, max } = scaleRange("wind_speed");
    for (const p of particlesRef.current) {
      const lngLat = map.unproject([p.x, p.y]);
      if (
        lngLat.lat < b.lat_min ||
        lngLat.lat > b.lat_max ||
        lngLat.lng < b.lon_min ||
        lngLat.lng > b.lon_max
      ) {
        p.x = Math.random() * cssW;
        p.y = Math.random() * cssH;
        p.life = 0;
        continue;
      }
      const idx = gridIndex(current, lngLat.lat, lngLat.lng);
      const uu = sampleHourBlend(u, uShape, idx.row, idx.col, hourNow);
      const vv = sampleHourBlend(v, vShape, idx.row, idx.col, hourNow);
      const speed = Math.hypot(uu, vv);
      const [cr, cg, cb] = colorFor("wind_speed", speed, min, max);
      ctx.fillStyle = `rgba(${cr},${cg},${cb},${alpha})`;
      ctx.fillRect(p.x, p.y, 1.6, 1.6);
      p.x += uu * 1.8;
      p.y -= vv * 1.8;
      p.life += 0.01 + speed * 0.01;
      if (p.life > 1 || p.x < 0 || p.y < 0 || p.x > cssW || p.y > cssH) {
        p.x = Math.random() * cssW;
        p.y = Math.random() * cssH;
        p.life = 0;
      }
    }
    rafRef.current = requestAnimationFrame(tickWind);
  }

  function goToHour(next: number) {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    hourFRef.current = next;
    setHour(next);
    if (reduce) {
      paint();
      refreshPins();
      return;
    }
    setFadeOn(true);
    window.clearTimeout(fadeTimer.current);
    fadeTimer.current = window.setTimeout(() => {
      paint();
      refreshPins();
      setFadeOn(false);
    }, 150);
  }

  useEffect(() => {
    paint();
    refreshPins();
  }, [grid, variable, selectedDistrict, compareOn, compareSplit, highlightBand]);

  useEffect(() => {
    rafRef.current = requestAnimationFrame(tickWind);
    return () => cancelAnimationFrame(rafRef.current);
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const active = DISTRICTS.find((d) => d.id === selectedDistrict);
    if (active) map.easeTo({ center: [active.lon, active.lat], duration: 450 });
  }, [selectedDistrict]);

  useEffect(() => {
    if (!playing || !grid) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setPlaying(false);
      return;
    }
    let last = performance.now();
    let raf = 0;
    const step = (now: number) => {
      const dt = now - last;
      last = now;
      hourFRef.current += dt / HOUR_MS;
      const n = grid.meta.hours_utc.length;
      if (hourFRef.current >= n) hourFRef.current -= n;
      const discrete = Math.floor(hourFRef.current) % n;
      if (discrete !== hourRef.current) {
        hourRef.current = discrete;
        setHour(discrete);
        setFadeOn(true);
        window.clearTimeout(fadeTimer.current);
        fadeTimer.current = window.setTimeout(() => setFadeOn(false), 280);
      }
      if (Math.floor(now / 120) !== Math.floor((now - dt) / 120)) {
        paint();
        refreshPins();
      }
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => {
      cancelAnimationFrame(raf);
      window.clearTimeout(fadeTimer.current);
    };
  }, [playing, grid]);

  const hours = grid?.meta.hours_utc ?? [];
  const stamp = hours[hour];
  const range = grid?.fields[variable] ? scaleRange(variable, grid.fields[variable]!) : null;
  const bands = legendBands(variable);
  const dayMarks = hours
    .map((h, i) => ({ i, label: dayLabel(h) }))
    .filter((m, idx, arr) => idx === 0 || m.label !== arr[idx - 1].label);
  const nightSlots = hours.map((h) => {
    const peHour = (Number(h.slice(8, 10)) - 5 + 24) % 24;
    return peHour >= 18 || peHour < 6;
  });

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
            onClick={() => {
              setVariable(item);
              setHighlightBand(null);
            }}
          >
            {MAP_LABEL[item]}
          </button>
        ))}
        <button
          type="button"
          className={`rounded-xl border px-2 py-1.5 text-xs font-extrabold sm:text-sm ${
            compareOn ? "border-brand-lime-500 bg-brand-lime-soft text-brand-green-900" : "border-card-border bg-card"
          }`}
          aria-pressed={compareOn}
          onClick={() => {
            setCompareOn((v) => !v);
            setVariable("t_c");
          }}
        >
          Comparar global
        </button>
      </div>
      <div className="relative mt-3 min-h-72 overflow-hidden rounded-2xl bg-cream">
        <div ref={hostRef} className="h-[70vh] min-h-[420px] w-full" />
        <canvas
          ref={canvasRef}
          className={`pointer-events-none absolute inset-0 transition-opacity duration-300 ${fadeOn ? "opacity-40" : "opacity-100"}`}
        />
        <canvas ref={windRef} className="pointer-events-none absolute inset-0" />
        {hover ? (
          <div
            className="pointer-events-none absolute z-20 rounded-md bg-brand-green-900 px-2 py-1 text-xs font-extrabold text-white shadow-sm"
            style={{ left: hover.x + 12, top: hover.y + 12 }}
          >
            {hover.text}
          </div>
        ) : null}
        {compareOn ? (
          <label className="absolute bottom-3 left-3 right-3 z-10 flex flex-col gap-1 rounded-xl bg-card/90 px-3 py-2 text-xs font-bold shadow-sm">
            Arrastra el corte · izquierda global · derecha AgroKallpa
            <input
              type="range"
              min={0.15}
              max={0.85}
              step={0.01}
              value={compareSplit}
              onChange={(e) => setCompareSplit(Number(e.target.value))}
              aria-label="Corte del comparador"
            />
          </label>
        ) : null}
        {sheet ? (
          <div
            className="absolute inset-x-0 bottom-0 z-30 rounded-t-2xl border border-card-border bg-card p-4 shadow-[0_-8px_24px_rgb(20_48_22_/12%)] sm:inset-x-auto sm:bottom-3 sm:left-3 sm:max-w-sm sm:rounded-2xl"
            role="dialog"
            aria-label="Detalle del punto"
          >
            <div className="mb-2 flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-bold uppercase tracking-wide text-ink-soft">{sheet.time}</p>
                <p className="text-lg font-extrabold text-brand-green-900">{sheet.nearest}</p>
              </div>
              <button
                type="button"
                className="rounded-lg border border-card-border px-2 py-1 text-xs font-extrabold"
                onClick={() => setSheet(null)}
              >
                Cerrar
              </button>
            </div>
            <dl className="grid grid-cols-2 gap-x-3 gap-y-2 text-sm">
              <div>
                <dt className="text-xs font-semibold text-ink-soft">Temperatura</dt>
                <dd className="font-extrabold">{sheet.t}</dd>
              </div>
              <div>
                <dt className="text-xs font-semibold text-ink-soft">Humedad</dt>
                <dd className="font-extrabold">{sheet.rh}</dd>
              </div>
              <div>
                <dt className="text-xs font-semibold text-ink-soft">Viento</dt>
                <dd className="flex items-center gap-2 font-extrabold">
                  {sheet.wind}
                  <span
                    aria-hidden
                    className="inline-block text-brand-green-900"
                    style={{ transform: `rotate(${sheet.windDeg}deg)` }}
                  >
                    ↑
                  </span>
                </dd>
              </div>
              <div>
                <dt className="text-xs font-semibold text-ink-soft">Mínima noche</dt>
                <dd className="font-extrabold">{sheet.tmin}</dd>
              </div>
              <div className="col-span-2">
                <dt className="text-xs font-semibold text-ink-soft">Altitud</dt>
                <dd className="font-extrabold">{sheet.elev}</dd>
              </div>
            </dl>
          </div>
        ) : null}
        {!grid && !error ? <div className="skeleton absolute inset-0" aria-label="Cargando mapa" /> : null}
      </div>
      {error ? <p className="mt-2 text-sm font-bold">{error}</p> : null}
      {range ? (
        <div className="mt-2">
          <p className="mb-1 text-xs font-semibold text-ink-soft">{MAP_LABEL[variable]} · toca una banda</p>
          <div className="flex h-3 w-full overflow-hidden rounded-md border border-card-border" role="list">
            {bands.map((band) => {
              const [cr, cg, cb] = colorFor(variable, band.mid, range.min, range.max);
              const active = highlightBand?.lo === band.lo;
              return (
                <button
                  key={`${band.lo}-${band.hi}`}
                  type="button"
                  role="listitem"
                  title={`${Math.round(band.lo)} a ${Math.round(band.hi)}`}
                  aria-pressed={active}
                  className={`min-w-0 flex-1 transition-opacity duration-150 ${active ? "opacity-100 ring-2 ring-inset ring-brand-green-900" : "opacity-90 hover:opacity-100"}`}
                  style={{ background: `rgb(${cr},${cg},${cb})` }}
                  onMouseEnter={() => setHighlightBand(band)}
                  onMouseLeave={() => setHighlightBand(null)}
                  onFocus={() => setHighlightBand(band)}
                  onBlur={() => setHighlightBand(null)}
                  onClick={() => setHighlightBand((cur) => (cur?.lo === band.lo ? null : band))}
                />
              );
            })}
          </div>
          <p className="mt-1 flex justify-between text-xs font-semibold text-ink-soft">
            <span>{Math.round(range.min)}</span>
            <span>
              {highlightBand
                ? `${Math.round(highlightBand.lo)} – ${Math.round(highlightBand.hi)}`
                : MAP_LABEL[variable]}
            </span>
            <span>{Math.round(range.max)}</span>
          </p>
        </div>
      ) : null}
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <button
          type="button"
          className="rounded-xl border border-card-border px-3 py-2 text-sm font-extrabold"
          onClick={() => goToHour(Math.max(0, hour - 1))}
        >
          Hora anterior
        </button>
        <button
          type="button"
          className="rounded-xl bg-brand-green-900 px-3 py-2 text-sm font-extrabold text-white"
          onClick={() => setPlaying((v) => !v)}
        >
          {playing ? "Pausar" : "Reproducir 72 h"}
        </button>
        <button
          type="button"
          className="rounded-xl border border-card-border px-3 py-2 text-sm font-extrabold"
          onClick={() => goToHour(hours.length ? Math.min(hours.length - 1, hour + 1) : hour)}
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
      </div>
      <div className="mt-2">
        <div className="mb-1 flex justify-between text-[11px] font-extrabold text-ink-soft">
          {dayMarks.map((m) => (
            <button key={m.i} type="button" className="hover:text-brand-green-900" onClick={() => goToHour(m.i)}>
              {m.label}
            </button>
          ))}
        </div>
        {hours.length ? (
          <div className="mb-1 flex h-2 overflow-hidden rounded-full border border-card-border" aria-hidden>
            {nightSlots.map((isNight, i) => (
              <span
                key={hours[i]}
                className={`min-w-0 flex-1 ${isNight ? "bg-brand-green-900/25" : "bg-brand-lime-soft"} ${
                  i === hour ? "outline outline-2 outline-brand-lime-500" : ""
                }`}
              />
            ))}
          </div>
        ) : null}
        <label className="flex flex-col gap-1 text-xs font-bold">
          {stamp ? `${formatHourPe(isoFromStamp(stamp))}` : "Hora"}
          <input
            type="range"
            min={0}
            max={Math.max(0, hours.length - 1)}
            value={hour}
            onChange={(e) => {
              setPlaying(false);
              goToHour(Number(e.target.value));
            }}
            aria-label="Hora del mapa"
          />
        </label>
      </div>
      <p className="mt-2 text-xs text-ink-soft">
        Distrito activo: {DISTRICTS.find((d) => d.id === selectedDistrict)?.name}. Toca el mapa para ver el detalle del
        punto.
      </p>
    </div>
  );
}
