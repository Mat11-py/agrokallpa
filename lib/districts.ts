export type District = {
  id: string;
  name: string;
  lat: number;
  lon: number;
  row: number;
  col: number;
  elevationM: number;
};

export const DISTRICTS: District[] = [
  { id: "caraz", name: "Caraz", lat: -9.048, lon: -77.81, row: 45, col: 8, elevationM: 2293 },
  { id: "yungay", name: "Yungay", lat: -9.139, lon: -77.745, row: 42, col: 11, elevationM: 2952 },
  { id: "carhuaz", name: "Carhuaz", lat: -9.282, lon: -77.645, row: 36, col: 14, elevationM: 2871 },
  { id: "marcara", name: "Marcará", lat: -9.322, lon: -77.604, row: 35, col: 16, elevationM: 2882 },
  { id: "huaraz", name: "Huaraz", lat: -9.527, lon: -77.528, row: 27, col: 18, elevationM: 3187 },
  { id: "pamparomas", name: "Pamparomás", lat: -9.075, lon: -77.982, row: 44, col: 2, elevationM: 3290 },
  { id: "pariacoto", name: "Pariacoto", lat: -9.558, lon: -77.889, row: 26, col: 5, elevationM: 1293 },
  { id: "yautan", name: "Yaután", lat: -9.51, lon: -77.997, row: 28, col: 1, elevationM: 887 },
];

export const DISTRICT_IDS = new Set(DISTRICTS.map((d) => d.id));

export function getDistrict(id: string | undefined): District {
  return DISTRICTS.find((d) => d.id === id) ?? DISTRICTS.find((d) => d.id === "huaraz")!;
}
