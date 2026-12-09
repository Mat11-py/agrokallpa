"use client";

import { useEffect, useRef, useState } from "react";
import { GeoJSONSource, Map, NavigationControl, setWorkerUrl, type MapMouseEvent } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import {
  cellPolygon,
  districtAtCell,
  DOMAIN,
  latLonToCell,
  nearestDistrict,
} from "@/lib/district-geo";
import { DISTRICTS, ZONE_LABEL, getDistrict } from "@/lib/districts";
import { formatMeters } from "@/lib/format";

setWorkerUrl("/maplibre-gl-worker.mjs");

type Props = {
  selectedId: string;
  onSelect: (id: string) => void;
  className?: string;
};

const BOUNDS: [[number, number], [number, number]] = [
  [DOMAIN.lonMin, DOMAIN.latMin],
  [DOMAIN.lonMax, DOMAIN.latMax],
];

const MAX_BOUNDS: [[number, number], [number, number]] = [
  [DOMAIN.lonMin - 0.15, DOMAIN.latMin - 0.15],
  [DOMAIN.lonMax + 0.15, DOMAIN.latMax + 0.15],
];

function pointsGeoJson(selectedId: string, hoverId: string | null) {
  return {
    type: "FeatureCollection" as const,
    features: DISTRICTS.map((d) => ({
      type: "Feature" as const,
      properties: {
        id: d.id,
        name: d.name,
        elevation: d.elevationM,
        zone: ZONE_LABEL[d.zone],
        selected: d.id === selectedId ? 1 : 0,
        hover: d.id === hoverId ? 1 : 0,
      },
      geometry: { type: "Point" as const, coordinates: [d.lon, d.lat] },
    })),
  };
}

function emptyCellFc() {
  return {
    type: "FeatureCollection" as const,
    features: [] as Array<{
      type: "Feature";
      properties: { id: string };
      geometry: { type: "Polygon"; coordinates: [number, number][][] };
    }>,
  };
}

function cellFc(row: number, col: number, id: string) {
  return {
    type: "FeatureCollection" as const,
    features: [
      {
        type: "Feature" as const,
        properties: { id },
        geometry: { type: "Polygon" as const, coordinates: [cellPolygon(row, col)] },
      },
    ],
  };
}

function gridLinesGeoJson() {
  const features: Array<{
    type: "Feature";
    properties: Record<string, never>;
    geometry: { type: "LineString"; coordinates: [number, number][] };
  }> = [];
  const dLat = (DOMAIN.latMax - DOMAIN.latMin) / (DOMAIN.rows - 1);
  const dLon = (DOMAIN.lonMax - DOMAIN.lonMin) / (DOMAIN.cols - 1);
  for (let r = 0; r <= DOMAIN.rows; r += 1) {
    const lat = DOMAIN.latMin - dLat / 2 + r * dLat;
    features.push({
      type: "Feature",
      properties: {},
      geometry: {
        type: "LineString",
        coordinates: [
          [DOMAIN.lonMin - dLon / 2, lat],
          [DOMAIN.lonMax + dLon / 2, lat],
        ],
      },
    });
  }
  for (let c = 0; c <= DOMAIN.cols; c += 1) {
    const lon = DOMAIN.lonMin - dLon / 2 + c * dLon;
    features.push({
      type: "Feature",
      properties: {},
      geometry: {
        type: "LineString",
        coordinates: [
          [lon, DOMAIN.latMin - dLat / 2],
          [lon, DOMAIN.latMax + dLat / 2],
        ],
      },
    });
  }
  return { type: "FeatureCollection" as const, features };
}

function maskGeoJson() {
  const ringOuter: [number, number][] = [
    [-180, -85],
    [180, -85],
    [180, 85],
    [-180, 85],
    [-180, -85],
  ];
  const hole: [number, number][] = [
    [DOMAIN.lonMin, DOMAIN.latMin],
    [DOMAIN.lonMax, DOMAIN.latMin],
    [DOMAIN.lonMax, DOMAIN.latMax],
    [DOMAIN.lonMin, DOMAIN.latMax],
    [DOMAIN.lonMin, DOMAIN.latMin],
  ];
  return {
    type: "FeatureCollection" as const,
    features: [
      {
        type: "Feature" as const,
        properties: {},
        geometry: { type: "Polygon" as const, coordinates: [ringOuter, hole] },
      },
    ],
  };
}

export function DistrictGridMap({ selectedId, onSelect, className = "" }: Props) {
  const hostRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<Map | null>(null);
  const onSelectRef = useRef(onSelect);
  const selectedRef = useRef(selectedId);
  const hoverIdRef = useRef<string | null>(null);
  const readyRef = useRef(false);
  const prevSelectedRef = useRef<string | null>(null);
  useEffect(() => {
    onSelectRef.current = onSelect;
  }, [onSelect]);
  useEffect(() => {
    selectedRef.current = selectedId;
  }, [selectedId]);

  const [tip, setTip] = useState<{
    x: number;
    y: number;
    name: string;
    elevation: number;
    zone: string;
  } | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const noticeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  function showNotice(msg: string) {
    setNotice(msg);
    if (noticeTimer.current) clearTimeout(noticeTimer.current);
    noticeTimer.current = setTimeout(() => setNotice(null), 2800);
  }

  function setSelectedCell(map: Map, id: string) {
    const d = getDistrict(id);
    const src = map.getSource("selected-cell") as GeoJSONSource | undefined;
    if (src) src.setData(cellFc(d.row, d.col, d.id));
  }

  useEffect(() => {
    if (!hostRef.current || mapRef.current) return;
    const host = hostRef.current;
    const map = new Map({
      container: host,
      style: "https://tiles.openfreemap.org/styles/positron",
      bounds: BOUNDS,
      fitBoundsOptions: { padding: 28, duration: 0 },
      maxBounds: MAX_BOUNDS,
      minZoom: 7.2,
      maxZoom: 12,
      attributionControl: { compact: true },
    });
    map.addControl(new NavigationControl({ showCompass: false }), "top-right");
    mapRef.current = map;

    const ro = new ResizeObserver(() => map.resize());
    ro.observe(host);

    map.on("load", () => {
      readyRef.current = true;
      map.fitBounds(BOUNDS, { padding: 28, duration: 0 });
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
          try {
            map.setLayoutProperty(layer.id, "visibility", "none");
          } catch {
            /* ignore */
          }
        }
      });

      map.addSource("domain-mask", { type: "geojson", data: maskGeoJson() });
      map.addLayer({
        id: "domain-mask",
        type: "fill",
        source: "domain-mask",
        paint: { "fill-color": "#FBF8F1", "fill-opacity": 0.7 },
      });

      map.addSource("grid-lines", { type: "geojson", data: gridLinesGeoJson() });
      map.addLayer({
        id: "grid-lines",
        type: "line",
        source: "grid-lines",
        paint: { "line-color": "#FFFFFF", "line-opacity": 0.4, "line-width": 1 },
      });

      map.addSource("selected-cell", { type: "geojson", data: emptyCellFc() });
      map.addLayer({
        id: "selected-fill",
        type: "fill",
        source: "selected-cell",
        paint: { "fill-color": "#78C000", "fill-opacity": 0.35 },
      });
      map.addLayer({
        id: "selected-outline",
        type: "line",
        source: "selected-cell",
        paint: { "line-color": "#00540C", "line-width": 1.5 },
      });

      map.addSource("hover-cell", { type: "geojson", data: emptyCellFc() });
      map.addLayer({
        id: "hover-fill",
        type: "fill",
        source: "hover-cell",
        paint: { "fill-color": "#78C000", "fill-opacity": 0.35 },
      });
      map.addLayer({
        id: "hover-outline",
        type: "line",
        source: "hover-cell",
        paint: { "line-color": "#00540C", "line-width": 1.5 },
      });

      map.addSource("district-points", {
        type: "geojson",
        data: pointsGeoJson(selectedRef.current, null),
      });
      map.addLayer({
        id: "district-dot",
        type: "circle",
        source: "district-points",
        paint: {
          "circle-radius": [
            "case",
            ["==", ["get", "hover"], 1],
            8,
            ["==", ["get", "selected"], 1],
            7,
            5.5,
          ],
          "circle-color": "#00540C",
          "circle-stroke-width": 2,
          "circle-stroke-color": "#FFFFFF",
        },
      });
      map.addLayer({
        id: "district-label",
        type: "symbol",
        source: "district-points",
        layout: {
          "text-field": ["get", "name"],
          "text-size": 12,
          "text-offset": [0, 1.15],
          "text-anchor": "top",
          "text-font": ["Noto Sans Regular"],
          "text-allow-overlap": true,
        },
        paint: {
          "text-color": "#14301B",
          "text-halo-color": "#FFFFFF",
          "text-halo-width": 2,
        },
      });

      setSelectedCell(map, selectedRef.current);
      // Vista inicial: grilla completa con los 18 puntos nombrados (sin zoom a un distrito).
      map.fitBounds(BOUNDS, { padding: 36, duration: 0, maxZoom: 9.5 });
      prevSelectedRef.current = selectedRef.current;
    });

    function syncPoints(hoverId: string | null) {
      const src = map.getSource("district-points") as GeoJSONSource | undefined;
      if (src) src.setData(pointsGeoJson(selectedRef.current, hoverId));
    }

    function clearHover() {
      hoverIdRef.current = null;
      const src = map.getSource("hover-cell") as GeoJSONSource | undefined;
      if (src) src.setData(emptyCellFc());
      syncPoints(null);
      setTip(null);
      map.getCanvas().style.cursor = "";
    }

    function onMove(e: MapMouseEvent) {
      const { lng, lat } = e.lngLat;
      if (lat < DOMAIN.latMin || lat > DOMAIN.latMax || lng < DOMAIN.lonMin || lng > DOMAIN.lonMax) {
        clearHover();
        return;
      }
      const { row, col } = latLonToCell(lat, lng);
      const hit = districtAtCell(row, col);
      if (!hit) {
        if (hoverIdRef.current) clearHover();
        return;
      }
      const point = map.project([lng, lat]);
      if (hoverIdRef.current !== hit.id) {
        hoverIdRef.current = hit.id;
        const src = map.getSource("hover-cell") as GeoJSONSource | undefined;
        if (src) src.setData(cellFc(row, col, hit.id));
        syncPoints(hit.id);
      }
      map.getCanvas().style.cursor = "pointer";
      setTip({
        x: point.x,
        y: point.y,
        name: hit.name,
        elevation: hit.elevationM,
        zone: ZONE_LABEL[hit.zone],
      });
    }

    function onClick(e: MapMouseEvent) {
      const { lng, lat } = e.lngLat;
      if (lat < DOMAIN.latMin || lat > DOMAIN.latMax || lng < DOMAIN.lonMin || lng > DOMAIN.lonMax) return;
      const { row, col } = latLonToCell(lat, lng);
      const hit = districtAtCell(row, col);
      if (hit) {
        onSelectRef.current(hit.id);
        return;
      }
      const nearest = nearestDistrict(lat, lng);
      showNotice(`Elige un punto verde. El más cercano es ${nearest.district.name}`);
    }

    map.on("mousemove", onMove);
    map.on("click", onClick);
    map.on("mouseout", clearHover);

    return () => {
      if (noticeTimer.current) clearTimeout(noticeTimer.current);
      ro.disconnect();
      readyRef.current = false;
      map.remove();
      mapRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !readyRef.current) return;
    const d = getDistrict(selectedId);
    (map.getSource("district-points") as GeoJSONSource | undefined)?.setData(
      pointsGeoJson(selectedId, hoverIdRef.current),
    );
    setSelectedCell(map, selectedId);
    // Solo flyTo cuando el usuario (o la página) cambia de distrito, no en la carga inicial.
    if (prevSelectedRef.current != null && prevSelectedRef.current !== selectedId) {
      map.flyTo({ center: [d.lon, d.lat], zoom: 10, duration: 800 });
    }
    prevSelectedRef.current = selectedId;
  }, [selectedId]);

  return (
    <div className={`relative min-h-0 overflow-hidden rounded-xl border border-card-border ${className}`}>
      <div ref={hostRef} className="h-full min-h-[280px] w-full" />
      {tip ? (
        <div
          className="pointer-events-none absolute z-10 max-w-[13rem] -translate-x-1/2 -translate-y-full rounded-xl bg-white px-3 py-2.5 shadow-[0_8px_24px_rgb(20_48_27/0.12)]"
          style={{ left: tip.x, top: tip.y - 10 }}
        >
          <p className="text-[15px] font-extrabold leading-tight text-ink">{tip.name}</p>
          <p className="mt-0.5 text-xs font-semibold text-ink-soft">
            {formatMeters(tip.elevation)} · {tip.zone}
          </p>
        </div>
      ) : null}
      {notice ? (
        <p
          role="status"
          className="absolute inset-x-3 bottom-3 z-10 rounded-xl bg-brand-green-900/95 px-3 py-2 text-center text-sm font-extrabold text-white shadow-[var(--shadow-card)]"
        >
          {notice}
        </p>
      ) : null}
    </div>
  );
}
