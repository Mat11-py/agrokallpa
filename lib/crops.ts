export type CropId = "papa" | "flores" | "palta";

export type Crop = {
  id: CropId;
  name: string;
  pathogen: string;
  usesCanopy: boolean;
};

export const CROPS: Crop[] = [
  { id: "papa", name: "Papa comercial", pathogen: "Rancha", usesCanopy: true },
  { id: "flores", name: "Flores de corte", pathogen: "Moho gris", usesCanopy: true },
  { id: "palta", name: "Palta Hass de altura", pathogen: "Antracnosis", usesCanopy: false },
];

export const CROP_IDS = new Set(CROPS.map((c) => c.id));

export function getCrop(id: string | undefined): Crop {
  return CROPS.find((c) => c.id === id) ?? CROPS[0];
}
