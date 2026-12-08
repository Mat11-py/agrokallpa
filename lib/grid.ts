export type GridFieldName =
  | "t_c"
  | "t_ref27_c"
  | "rh"
  | "wind_speed"
  | "u"
  | "v"
  | "tmin_night"
  | "dem_m";

export type GridMeta = {
  hours_utc: string[];
  bounds: { lat_min: number; lat_max: number; lon_min: number; lon_max: number };
  wrf_lats: number[];
  wrf_lons: number[];
  fields: Record<
    string,
    { scale: number; offset: number; shape: number[]; byte_offset: number; byte_length: number }
  >;
};

export type DecodedGrid = {
  meta: GridMeta;
  fields: Partial<Record<GridFieldName, Float32Array>>;
};

const MAGIC = [0x41, 0x4b, 0x47, 0x31];

function cumsumAxis(data: Int32Array, shape: number[], axis: number) {
  const [t, h, w] = shape.length === 3 ? shape : [1, shape[0], shape[1]];
  const src = data;
  if (shape.length === 2) {
    if (axis === 1) {
      for (let y = 0; y < h; y++) {
        for (let x = 1; x < w; x++) src[y * w + x] += src[y * w + x - 1];
      }
    } else {
      for (let y = 1; y < h; y++) {
        for (let x = 0; x < w; x++) src[y * w + x] += src[(y - 1) * w + x];
      }
    }
    return;
  }
  if (axis === 2) {
    for (let i = 0; i < t; i++) {
      for (let y = 0; y < h; y++) {
        const base = (i * h + y) * w;
        for (let x = 1; x < w; x++) src[base + x] += src[base + x - 1];
      }
    }
  } else if (axis === 1) {
    for (let i = 0; i < t; i++) {
      for (let y = 1; y < h; y++) {
        const base = (i * h + y) * w;
        const prev = (i * h + y - 1) * w;
        for (let x = 0; x < w; x++) src[base + x] += src[prev + x];
      }
    }
  } else {
    const plane = h * w;
    for (let i = 1; i < t; i++) {
      const base = i * plane;
      const prev = (i - 1) * plane;
      for (let k = 0; k < plane; k++) src[base + k] += src[prev + k];
    }
  }
}

/** Si el cuerpo sigue gzip (p. ej. sin Content-Encoding), descomprime; si no, pasa tal cual. */
async function maybeGunzipWhole(buffer: ArrayBuffer): Promise<ArrayBuffer> {
  const head = new Uint8Array(buffer, 0, Math.min(2, buffer.byteLength));
  if (head.length >= 2 && head[0] === 0x1f && head[1] === 0x8b) {
    const stream = new Blob([buffer]).stream().pipeThrough(new DecompressionStream("gzip"));
    return await new Response(stream).arrayBuffer();
  }
  return buffer;
}

export async function decodeGrid(buffer: ArrayBuffer): Promise<DecodedGrid> {
  const unpacked = await maybeGunzipWhole(buffer);
  const bytes = new Uint8Array(unpacked);
  if (bytes.length < 8 || MAGIC.some((b, i) => bytes[i] !== b)) {
    throw new Error("La grilla no tiene el formato esperado.");
  }
  const view = new DataView(unpacked);
  const metaLen = view.getUint32(4, true);
  const metaJson = new TextDecoder().decode(bytes.subarray(8, 8 + metaLen));
  const meta = JSON.parse(metaJson) as GridMeta;
  const gz = bytes.subarray(8 + metaLen);
  const stream = new Blob([gz]).stream().pipeThrough(new DecompressionStream("gzip"));
  const raw = new Uint8Array(await new Response(stream).arrayBuffer());

  const fields: DecodedGrid["fields"] = {};
  for (const [name, spec] of Object.entries(meta.fields)) {
    const slice = raw.subarray(spec.byte_offset, spec.byte_offset + spec.byte_length);
    const aligned = slice.slice();
    const q = new Int16Array(aligned.buffer, aligned.byteOffset, aligned.byteLength / 2);
    const acc = new Int32Array(q.length);
    for (let i = 0; i < q.length; i++) acc[i] = q[i];
    if (spec.shape.length === 3) {
      cumsumAxis(acc, spec.shape, 2);
      cumsumAxis(acc, spec.shape, 1);
      cumsumAxis(acc, spec.shape, 0);
    } else {
      cumsumAxis(acc, spec.shape, 1);
      cumsumAxis(acc, spec.shape, 0);
    }
    const out = new Float32Array(acc.length);
    for (let i = 0; i < acc.length; i++) out[i] = spec.offset + acc[i] * spec.scale;
    fields[name as GridFieldName] = out;
  }
  return { meta, fields };
}

export function gridIndex(grid: DecodedGrid, lat: number, lon: number) {
  const lats = grid.meta.wrf_lats;
  const lons = grid.meta.wrf_lons;
  const rowF = ((lat - lats[0]) / (lats[lats.length - 1] - lats[0])) * (lats.length - 1);
  const colF = ((lon - lons[0]) / (lons[lons.length - 1] - lons[0])) * (lons.length - 1);
  return {
    row: Math.min(lats.length - 1, Math.max(0, rowF)),
    col: Math.min(lons.length - 1, Math.max(0, colF)),
  };
}

export function sampleBilinear(field: Float32Array, shape: number[], row: number, col: number, hour = 0) {
  const h = shape.length === 3 ? shape[1] : shape[0];
  const w = shape.length === 3 ? shape[2] : shape[1];
  const hourI = Math.max(0, Math.min(shape.length === 3 ? shape[0] - 1 : 0, Math.floor(hour)));
  const r0 = Math.floor(row);
  const c0 = Math.floor(col);
  const r1 = Math.min(h - 1, r0 + 1);
  const c1 = Math.min(w - 1, c0 + 1);
  const fr = row - r0;
  const fc = col - c0;
  const at = (r: number, c: number) => {
    if (shape.length === 3) return field[(hourI * h + r) * w + c];
    return field[r * w + c];
  };
  const v00 = at(r0, c0);
  const v01 = at(r0, c1);
  const v10 = at(r1, c0);
  const v11 = at(r1, c1);
  return v00 * (1 - fr) * (1 - fc) + v01 * (1 - fr) * fc + v10 * fr * (1 - fc) + v11 * fr * fc;
}

/** Interpola entre horas consecutivas (para reproducción suave). */
export function sampleHourBlend(
  field: Float32Array,
  shape: number[],
  row: number,
  col: number,
  hourF: number,
) {
  if (shape.length !== 3) return sampleBilinear(field, shape, row, col, 0);
  const maxH = shape[0] - 1;
  const h0 = Math.max(0, Math.min(maxH, Math.floor(hourF)));
  const h1 = Math.min(maxH, h0 + 1);
  const t = Math.min(1, Math.max(0, hourF - h0));
  const a = sampleBilinear(field, shape, row, col, h0);
  if (t < 1e-4 || h0 === h1) return a;
  const b = sampleBilinear(field, shape, row, col, h1);
  return a * (1 - t) + b * t;
}
