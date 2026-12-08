import type { DecodedGrid } from "@/lib/grid";
import { sampleHourBlend } from "@/lib/grid";
import { colorFor, scaleRange, type MapVariable } from "@/lib/map-colors";

const OUT_W = 700;
const OUT_H = 1400;

function sampleNearest(field: Float32Array, shape: number[], row: number, col: number, hour = 0) {
  const h = shape.length === 3 ? shape[1] : shape[0];
  const w = shape.length === 3 ? shape[2] : shape[1];
  const hourI = Math.max(0, Math.min(shape.length === 3 ? shape[0] - 1 : 0, Math.floor(hour)));
  const r = Math.max(0, Math.min(h - 1, Math.round(row)));
  const c = Math.max(0, Math.min(w - 1, Math.round(col)));
  if (shape.length === 3) return field[(hourI * h + r) * w + c];
  return field[r * w + c];
}

const GFS_STEP = 0.25;

/** Índice más cercano en un eje lat/lon (ordenado ascendente o descendente). */
function nearestAxisIndex(axis: number[], value: number) {
  if (!axis.length) return 0;
  let best = 0;
  let bestD = Math.abs(axis[0] - value);
  for (let i = 1; i < axis.length; i += 1) {
    const d = Math.abs(axis[i] - value);
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  }
  return best;
}

/** Genera PNG data-URL de la grilla (no se recalcula al mover el mapa). */
export function renderGridRaster(
  grid: DecodedGrid,
  variable: MapVariable,
  hourF: number,
  options?: { compareSplit?: number; useRefLeft?: boolean; nearest?: boolean; gfsBlocks?: boolean },
): string {
  const canvas = document.createElement("canvas");
  canvas.width = OUT_W;
  canvas.height = OUT_H;
  const ctx = canvas.getContext("2d");
  if (!ctx) return "";
  const field = grid.fields[variable];
  const spec = grid.meta.fields[variable];
  if (!field || !spec) return "";
  const { min, max } = scaleRange(variable);
  const rows = spec.shape.length === 3 ? spec.shape[1] : spec.shape[0];
  const cols = spec.shape.length === 3 ? spec.shape[2] : spec.shape[1];
  const hourNow = variable === "tmin_night" ? 0 : hourF;
  const ref = grid.fields.t_ref27_c;
  const refSpec = grid.meta.fields.t_ref27_c;
  const img = ctx.createImageData(OUT_W, OUT_H);
  const splitX = options?.useRefLeft ? OUT_W * (options.compareSplit ?? 0.5) : -1;
  const nearest = Boolean(options?.nearest);
  const gfsBlocks = Boolean(options?.gfsBlocks);
  const lats = grid.meta.wrf_lats;
  const lons = grid.meta.wrf_lons;
  const b = grid.meta.bounds;

  for (let y = 0; y < OUT_H; y++) {
    // Image source: y=0 is north (top). Grid row0 is south → invert.
    const lat = b.lat_max - (y / (OUT_H - 1)) * (b.lat_max - b.lat_min);
    const row = ((OUT_H - 1 - y) / (OUT_H - 1)) * (rows - 1);
    for (let x = 0; x < OUT_W; x++) {
      const lon = b.lon_min + (x / (OUT_W - 1)) * (b.lon_max - b.lon_min);
      const col = (x / (OUT_W - 1)) * (cols - 1);
      let value: number;
      const useRef = Boolean(options?.useRefLeft && x < splitX && variable === "t_c" && ref && refSpec);
      if (gfsBlocks && useRef && ref && refSpec) {
        // Cuadros nativos ~0,25°: bloque GFS sobre t_ref27 remuestreado a WRF.
        const snapLat = Math.round(lat / GFS_STEP) * GFS_STEP;
        const snapLon = Math.round(lon / GFS_STEP) * GFS_STEP;
        const rr = nearestAxisIndex(lats, snapLat);
        const cc = nearestAxisIndex(lons, snapLon);
        value = sampleNearest(ref, refSpec.shape, rr, cc, Math.floor(hourNow));
      } else if (useRef && ref && refSpec) {
        value = nearest
          ? sampleNearest(ref, refSpec.shape, row, col, Math.floor(hourNow))
          : sampleHourBlend(ref, refSpec.shape, row, col, hourNow);
      } else if (nearest) {
        value = sampleNearest(field, spec.shape, row, col, Math.floor(hourNow));
      } else {
        value = sampleHourBlend(field, spec.shape, row, col, hourNow);
      }
      const [cr, cg, cb] = colorFor(variable, value, min, max);
      const o = (y * OUT_W + x) * 4;
      img.data[o] = cr;
      img.data[o + 1] = cg;
      img.data[o + 2] = cb;
      img.data[o + 3] = 255;
    }
  }

  // Línea 0 °C en mínima nocturna
  if (variable === "tmin_night") {
    ctx.putImageData(img, 0, 0);
    ctx.strokeStyle = "rgba(255,255,255,0.9)";
    ctx.lineWidth = 2;
    for (let x = 0; x < OUT_W - 1; x++) {
      const col0 = (x / (OUT_W - 1)) * (cols - 1);
      const col1 = ((x + 1) / (OUT_W - 1)) * (cols - 1);
      for (let y = 0; y < OUT_H - 1; y++) {
        const row0 = ((OUT_H - 1 - y) / (OUT_H - 1)) * (rows - 1);
        const row1 = ((OUT_H - 1 - (y + 1)) / (OUT_H - 1)) * (rows - 1);
        const v00 = sampleHourBlend(field, spec.shape, row0, col0, 0);
        const v10 = sampleHourBlend(field, spec.shape, row1, col0, 0);
        const v01 = sampleHourBlend(field, spec.shape, row0, col1, 0);
        if ((v00 >= 0) !== (v10 >= 0) || (v00 >= 0) !== (v01 >= 0)) {
          ctx.fillStyle = "rgba(255,255,255,0.85)";
          ctx.fillRect(x, y, 2, 2);
        }
      }
    }
    return canvas.toDataURL("image/png");
  }

  ctx.putImageData(img, 0, 0);
  if (options?.useRefLeft && variable === "t_c") {
    const sx = Math.round(OUT_W * (options.compareSplit ?? 0.5));
    ctx.strokeStyle = "#14301B";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(sx, 0);
    ctx.lineTo(sx, OUT_H);
    ctx.stroke();
  }
  return canvas.toDataURL("image/png");
}

export function gridCorners(grid: DecodedGrid): [[number, number], [number, number], [number, number], [number, number]] {
  const b = grid.meta.bounds;
  // top-left, top-right, bottom-right, bottom-left (MapLibre image source)
  return [
    [b.lon_min, b.lat_max],
    [b.lon_max, b.lat_max],
    [b.lon_max, b.lat_min],
    [b.lon_min, b.lat_min],
  ];
}
