"use client";

import { useEffect, useRef, useState } from "react";
import { Map, NavigationControl, setWorkerUrl, type MapMouseEvent } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import {
  cellPolygon,
  districtAtCell,
  DOMAIN,
  formatKm,
  latLonToCell,
  nearestDistrict,
} from "@/lib/district-geo";
import { DISTRICTS } from "@/lib/districts";

setWorkerUrl("/maplibre-gl-worker.mjs");

type Props = {
  selectedId: string;
  onSelect: (id: string) => void;
};

function districtGeoJson() {
  return {
    type: "FeatureCollection" as const,
    features: DISTRICTS.map((d) => ({
      type: "Feature" as const,
      properties: { id: d.id, name: d.name, elevation: d.elevationM },
      geometry: { type: "Polygon" as const, coordinates: [cellPolygon(d.row, d.col)] },
    })),
  };
}

function gridLinesGeoJson() {
  const features: Array<{
    type: "Feature";
    properties: Record<string, never>;
    geometry: { type: "LineString"; coordinates: [number, number][] };
  }> = [];
  for (let r = 0; r < DOMAIN.rows; r += 2) {
    const lat = DOMAIN.latMin + (r / (DOMAIN.rows - 1)) * (DOMAIN.latMax - DOMAIN.latMin);
    features.push({
      type: "Feature",
      properties: {},
      geometry: {
        type: "LineString",
        coordinates: [
          [DOMAIN.lonMin, lat],
          [DOMAIN.lonMax, lat],
        ],
      },
    });
  }
  for (let c = 0; c < DOMAIN.cols; c += 2) {
    const lon = DOMAIN.lonMin + (c / (DOMAIN.cols - 1)) * (DOMAIN.lonMax - DOMAIN.lonMin);
    features.push({
      type: "Feature",
      properties: {},
      geometry: {
        type: "LineString",
        coordinates: [
          [lon, DOMAIN.latMin],
          [lon, DOMAIN.latMax],
        ],
      },
    });
  }
  return { type: "FeatureCollection" as const, features };
}

export function DistrictGridMap({ selectedId, onSelect }: Props) {
  const hostRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<Map | null>(null);
  const onSelectRef = useRef(onSelect);
  useEffect(() => {
    onSelectRef.current = onSelect;
  }, [onSelect]);
  const [tip, setTip] = useState<{
    x: number;
    y: number;
    title: string;
    subtitle: string;
    actionId?: string;
    actionLabel?: string;
  } | null>(null);

  useEffect(() => {
    if (!hostRef.current || mapRef.current) return;
    const map = new Map({
      container: hostRef.current,
      style: {
        version: 8,
        sources: {
          osm: {
            type: "raster",
            tiles: ["https://tile.openstreetmap.org/{z}/{x}/{y}.png"],
            tileSize: 256,
            attribution: "© OpenStreetMap",
          },
        },
        layers: [{ id: "osm", type: "raster", source: "osm" }],
      },
      bounds: [
        [DOMAIN.lonMin, DOMAIN.latMin],
        [DOMAIN.lonMax, DOMAIN.latMax],
      ],
      fitBoundsOptions: { padding: 24 },
      attributionControl: false,
    });
    map.addControl(new NavigationControl({ showCompass: false }), "top-right");
    mapRef.current = map;

    map.on("load", () => {
      map.addSource("grid-lines", { type: "geojson", data: gridLinesGeoJson() });
      map.addLayer({
        id: "grid-lines",
        type: "line",
        source: "grid-lines",
        paint: { "line-color": "#0B3D2E", "line-opacity": 0.12, "line-width": 0.8 },
      });
      map.addSource("district-cells", { type: "geojson", data: districtGeoJson() });
      map.addLayer({
        id: "district-fill",
        type: "fill",
        source: "district-cells",
        paint: {
          "fill-color": ["case", ["==", ["get", "id"], selectedId], "#1E8E3E", "#8FBF4A"],
          "fill-opacity": 0.45,
        },
      });
      map.addLayer({
        id: "district-outline",
        type: "line",
        source: "district-cells",
        paint: { "line-color": "#0B3D2E", "line-width": 1.2 },
      });
      map.addLayer({
        id: "district-label",
        type: "symbol",
        source: "district-cells",
        layout: {
          "text-field": ["get", "name"],
          "text-size": 11,
        },
        paint: { "text-color": "#0B3D2E", "text-halo-color": "#FBF8F1", "text-halo-width": 1.2 },
      });
    });

    function onMove(e: MapMouseEvent) {
      const { lng, lat } = e.lngLat;
      if (lat < DOMAIN.latMin || lat > DOMAIN.latMax || lng < DOMAIN.lonMin || lng > DOMAIN.lonMax) {
        setTip(null);
        map.getCanvas().style.cursor = "";
        return;
      }
      const { row, col } = latLonToCell(lat, lng);
      const hit = districtAtCell(row, col);
      const point = map.project([lng, lat]);
      if (hit) {
        map.getCanvas().style.cursor = "pointer";
        setTip({
          x: point.x,
          y: point.y,
          title: `${hit.name} · ${hit.elevationM} m`,
          subtitle: "Toca para elegir",
          actionId: hit.id,
        });
      } else {
        map.getCanvas().style.cursor = "";
        const nearest = nearestDistrict(lat, lng);
        setTip({
          x: point.x,
          y: point.y,
          title: "Aún no disponible",
          subtitle: `El más cercano es ${nearest.district.name} (${formatKm(nearest.km)})`,
          actionId: nearest.district.id,
          actionLabel: `Elegir ${nearest.district.name}`,
        });
      }
    }

    function onClick(e: MapMouseEvent) {
      const { lng, lat } = e.lngLat;
      if (lat < DOMAIN.latMin || lat > DOMAIN.latMax || lng < DOMAIN.lonMin || lng > DOMAIN.lonMax) return;
      const { row, col } = latLonToCell(lat, lng);
      const hit = districtAtCell(row, col);
      if (hit) onSelectRef.current(hit.id);
    }

    map.on("mousemove", onMove);
    map.on("click", onClick);
    map.on("mouseout", () => setTip(null));

    return () => {
      map.remove();
      mapRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map?.getLayer("district-fill")) return;
    map.setPaintProperty("district-fill", "fill-color", [
      "case",
      ["==", ["get", "id"], selectedId],
      "#1E8E3E",
      "#8FBF4A",
    ]);
  }, [selectedId]);

  return (
    <div className="relative overflow-hidden rounded-xl border border-card-border">
      <div ref={hostRef} className="h-64 w-full sm:h-72" />
      {tip ? (
        <div
          className="pointer-events-none absolute z-10 max-w-[14rem] -translate-x-1/2 -translate-y-full rounded-lg bg-card px-2.5 py-2 text-xs shadow-[var(--shadow-card)]"
          style={{ left: tip.x, top: tip.y - 8 }}
        >
          <p className="font-extrabold text-ink">{tip.title}</p>
          <p className="mt-0.5 font-semibold text-ink-soft">{tip.subtitle}</p>
          {tip.actionLabel && tip.actionId ? (
            <button
              type="button"
              className="pointer-events-auto mt-2 rounded-lg bg-brand-green-900 px-2 py-1 text-[11px] font-extrabold text-white"
              onClick={() => onSelect(tip.actionId!)}
            >
              {tip.actionLabel}
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
