export type DistrictZone = "callejon" | "conchucos" | "vertiente_oeste";

export type District = {
  id: string;
  name: string;
  lat: number;
  lon: number;
  row: number;
  col: number;
  elevationM: number;
  zone: DistrictZone;
};

export const ZONE_LABEL: Record<DistrictZone, string> = {
  callejon: "Callejón de Huaylas",
  conchucos: "Conchucos",
  vertiente_oeste: "Vertiente oeste",
};

export const ZONE_ORDER: DistrictZone[] = ["callejon", "conchucos", "vertiente_oeste"];

/** Mismo orden que pipeline/config/districts.json. */
export const DISTRICTS: District[] = [
  { id: "caraz", name: "Caraz", lat: -9.048, lon: -77.81, row: 45, col: 8, elevationM: 2293, zone: "callejon" },
  { id: "yungay", name: "Yungay", lat: -9.139, lon: -77.745, row: 42, col: 11, elevationM: 2952, zone: "callejon" },
  { id: "mancos", name: "Mancos", lat: -9.1903, lon: -77.7163, row: 40, col: 12, elevationM: 2672, zone: "callejon" },
  { id: "carhuaz", name: "Carhuaz", lat: -9.282, lon: -77.645, row: 36, col: 14, elevationM: 2871, zone: "callejon" },
  { id: "marcara", name: "Marcará", lat: -9.322, lon: -77.604, row: 35, col: 16, elevationM: 2882, zone: "callejon" },
  { id: "jangas", name: "Jangas", lat: -9.4019, lon: -77.5797, row: 32, col: 17, elevationM: 2980, zone: "callejon" },
  { id: "huaraz", name: "Huaraz", lat: -9.527, lon: -77.528, row: 27, col: 18, elevationM: 3187, zone: "callejon" },
  { id: "recuay", name: "Recuay", lat: -9.7225, lon: -77.4547, row: 20, col: 21, elevationM: 3533, zone: "callejon" },
  { id: "catac", name: "Cátac", lat: -9.8, lon: -77.43, row: 17, col: 22, elevationM: 3644, zone: "callejon" },
  { id: "pomabamba", name: "Pomabamba", lat: -8.82, lon: -77.4606, row: 54, col: 21, elevationM: 3116, zone: "conchucos" },
  { id: "san-luis", name: "San Luis", lat: -9.0944, lon: -77.3297, row: 43, col: 26, elevationM: 3432, zone: "conchucos" },
  { id: "chacas", name: "Chacas", lat: -9.1617, lon: -77.3653, row: 41, col: 24, elevationM: 3347, zone: "conchucos" },
  { id: "huari", name: "Huari", lat: -9.3478, lon: -77.1708, row: 34, col: 32, elevationM: 3095, zone: "conchucos" },
  { id: "chavin", name: "Chavín de Huántar", lat: -9.5869, lon: -77.1772, row: 25, col: 31, elevationM: 3703, zone: "conchucos" },
  { id: "huaylas", name: "Huaylas", lat: -8.8722, lon: -77.8939, row: 52, col: 5, elevationM: 2717, zone: "vertiente_oeste" },
  { id: "pamparomas", name: "Pamparomás", lat: -9.075, lon: -77.982, row: 44, col: 2, elevationM: 3290, zone: "vertiente_oeste" },
  { id: "pariacoto", name: "Pariacoto", lat: -9.558, lon: -77.889, row: 26, col: 5, elevationM: 1293, zone: "vertiente_oeste" },
  { id: "yautan", name: "Yaután", lat: -9.51, lon: -77.997, row: 28, col: 1, elevationM: 887, zone: "vertiente_oeste" },
];

export const DISTRICT_IDS = new Set(DISTRICTS.map((d) => d.id));

export function getDistrict(id: string | undefined): District {
  return DISTRICTS.find((d) => d.id === id) ?? DISTRICTS.find((d) => d.id === "huaraz")!;
}

export function districtsByZone() {
  return ZONE_ORDER.map((zone) => ({
    zone,
    label: ZONE_LABEL[zone],
    items: DISTRICTS.filter((d) => d.zone === zone),
  }));
}
