import { DISTRICT_IDS } from "@/lib/districts";
import { adminSupabase } from "@/lib/supabase/admin";

export async function POST(request: Request) {
  let body: { crop?: string; district_id?: string };
  try {
    body = (await request.json()) as { crop?: string; district_id?: string };
  } catch {
    return Response.json({ error: "Pedido inválido." }, { status: 400 });
  }
  const crop = body.crop?.trim() ?? "";
  const districtId = body.district_id ?? "";
  if (crop.length < 2 || crop.length > 80) {
    return Response.json({ error: "Escribe el nombre del cultivo." }, { status: 400 });
  }
  if (!DISTRICT_IDS.has(districtId)) {
    return Response.json({ error: "Distrito fuera de la grilla." }, { status: 400 });
  }
  try {
    const sb = adminSupabase();
    const { error } = await sb.from("crop_suggestions").insert({ crop, district_id: districtId });
    if (error) return Response.json({ error: "No se pudo guardar." }, { status: 500 });
    return Response.json({ ok: true });
  } catch {
    return Response.json({ error: "No se pudo guardar." }, { status: 500 });
  }
}
