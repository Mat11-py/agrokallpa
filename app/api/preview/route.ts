import { CROP_IDS } from "@/lib/crops";
import { getDistrict } from "@/lib/districts";
import { loadLatestConsult } from "@/lib/load-consult";
import { composeAlert, templateMessage } from "@/lib/message";
import type { CropId } from "@/lib/crops";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const districtId = url.searchParams.get("d") ?? "";
  const cropId = url.searchParams.get("c") ?? "";
  if (!CROP_IDS.has(cropId as CropId)) {
    return Response.json({ error: "Cultivo no reconocido." }, { status: 400 });
  }
  const district = getDistrict(districtId);
  if (district.id !== districtId) {
    return Response.json({ error: "Distrito fuera de la grilla." }, { status: 400 });
  }
  const loaded = await loadLatestConsult();
  if (!loaded.ok) {
    return Response.json({ error: loaded.reason }, { status: 503 });
  }
  const row = loaded.bundle.semaforos.find((item) => item.district_id === district.id && item.crop_id === cropId);
  if (!row) {
    return Response.json({ error: "No hay semáforo para esa combinación." }, { status: 404 });
  }
  const composed = await composeAlert({
    districtName: district.name,
    details: row.details,
    groqKey: process.env.GROQ_API_KEY,
  });
  return Response.json({
    text: composed.text,
    source: composed.source,
    template: templateMessage(district.name, row.details),
  });
}
