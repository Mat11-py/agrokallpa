export type CropId = "papa" | "flores" | "palta";

export type Crop = {
  id: CropId;
  name: string;
  pathogen: string;
  usesCanopy: boolean;
  /** Descripción corta para tarjetas de elección. */
  blurb: string;
  /** Texto técnico legado (umbrales / ayuda). */
  watches: string;
};

export const CROPS: Crop[] = [
  {
    id: "papa",
    name: "Papa comercial",
    pathogen: "Rancha",
    usesCanopy: true,
    blurb: "Papa para venta",
    watches: "Helada y rancha",
  },
  {
    id: "flores",
    name: "Flores de corte",
    pathogen: "Moho gris",
    usesCanopy: true,
    blurb: "Flores para corte",
    watches: "Helada y moho gris",
  },
  {
    id: "palta",
    name: "Palta Hass de altura",
    pathogen: "Antracnosis",
    usesCanopy: false,
    blurb: "Palta de altura",
    watches: "Helada y antracnosis",
  },
];

export const CROP_IDS = new Set(CROPS.map((c) => c.id));

export function getCrop(id: string | undefined): Crop {
  return CROPS.find((c) => c.id === id) ?? CROPS[0];
}
