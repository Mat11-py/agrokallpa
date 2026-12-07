/** Isolíneas ligeras sobre la grilla WRF (marching squares sin d3). */

export type ContourSeg = { level: number; a: [number, number]; b: [number, number] };

function at(field: Float32Array, rows: number, cols: number, r: number, c: number, hour: number, rank3: boolean) {
  if (rank3) return field[(hour * rows + r) * cols + c];
  return field[r * cols + c];
}

function edge(
  r0: number,
  c0: number,
  v0: number,
  r1: number,
  c1: number,
  v1: number,
  level: number,
): [number, number] | null {
  const above0 = v0 >= level;
  const above1 = v1 >= level;
  if (above0 === above1) return null;
  const t = Math.abs(v1 - v0) < 1e-9 ? 0.5 : (level - v0) / (v1 - v0);
  return [r0 + t * (r1 - r0), c0 + t * (c1 - c0)];
}

/** Segmentos en coordenadas (fila, col) fraccionarias. */
export function buildContours(
  field: Float32Array,
  shape: number[],
  hour: number,
  levels: number[],
): ContourSeg[] {
  const rank3 = shape.length === 3;
  const rows = rank3 ? shape[1] : shape[0];
  const cols = rank3 ? shape[2] : shape[1];
  const segs: ContourSeg[] = [];

  for (const level of levels) {
    for (let r = 0; r < rows - 1; r++) {
      for (let c = 0; c < cols - 1; c++) {
        const v00 = at(field, rows, cols, r, c, hour, rank3);
        const v10 = at(field, rows, cols, r + 1, c, hour, rank3);
        const v01 = at(field, rows, cols, r, c + 1, hour, rank3);
        const v11 = at(field, rows, cols, r + 1, c + 1, hour, rank3);
        const pts = [
          edge(r, c, v00, r, c + 1, v01, level),
          edge(r, c + 1, v01, r + 1, c + 1, v11, level),
          edge(r + 1, c, v10, r + 1, c + 1, v11, level),
          edge(r, c, v00, r + 1, c, v10, level),
        ].filter(Boolean) as [number, number][];
        if (pts.length === 2) {
          segs.push({ level, a: pts[0], b: pts[1] });
        } else if (pts.length === 4) {
          segs.push({ level, a: pts[0], b: pts[1] }, { level, a: pts[2], b: pts[3] });
        }
      }
    }
  }
  return segs;
}

export function contourLevels(variable: "t_c" | "rh" | "wind_speed" | "tmin_night"): number[] {
  if (variable === "rh") return [30, 40, 50, 60, 70, 80, 90];
  if (variable === "wind_speed") return [2, 4, 6, 8, 10];
  if (variable === "tmin_night") return [-4, -2, 0, 2, 4, 6, 8, 10];
  return [-4, -2, 0, 2, 4, 6, 8, 10, 12, 14, 16, 18, 20, 22, 24];
}

export function legendBands(variable: "t_c" | "rh" | "wind_speed" | "tmin_night") {
  const ranges: Record<string, { min: number; max: number; step: number }> = {
    t_c: { min: -6, max: 28, step: 2 },
    tmin_night: { min: -6, max: 14, step: 2 },
    rh: { min: 20, max: 100, step: 10 },
    wind_speed: { min: 0, max: 12, step: 2 },
  };
  const { min, max, step } = ranges[variable];
  const bands: { lo: number; hi: number; mid: number }[] = [];
  for (let lo = min; lo < max; lo += step) {
    bands.push({ lo, hi: lo + step, mid: lo + step / 2 });
  }
  return bands;
}
