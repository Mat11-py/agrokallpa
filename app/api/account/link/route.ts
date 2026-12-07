import { writeSession } from "@/lib/account-session";
import {
  createLinkCode,
  getLinkCode,
  loadAccount,
  normalizeHora,
  type AlertPrefsDraft,
} from "@/lib/account-store";
import { CROP_IDS, type CropId } from "@/lib/crops";
import { DISTRICT_IDS } from "@/lib/districts";

const BOT = process.env.NEXT_PUBLIC_TELEGRAM_BOT_USERNAME || "AgroKallpaBot";

export async function POST(request: Request) {
  let body: {
    nickname?: string | null;
    districtId?: string;
    cropId?: string;
    mode?: "recomendado" | "personalizado";
    helada?: number | null;
    hora?: string;
    inmediato?: boolean;
  };
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "JSON inválido." }, { status: 400 });
  }
  const districtId = body.districtId ?? "";
  const cropId = body.cropId ?? "";
  if (!DISTRICT_IDS.has(districtId) || !CROP_IDS.has(cropId as CropId)) {
    return Response.json({ error: "Distrito o cultivo fuera de la grilla." }, { status: 400 });
  }
  const mode = body.mode === "personalizado" ? "personalizado" : "recomendado";
  const prefs: AlertPrefsDraft = {
    mode,
    helada: mode === "personalizado" ? Number(body.helada ?? 0) : null,
    hora: normalizeHora(body.hora),
    inmediato: body.inmediato !== false,
  };
  try {
    const code = await createLinkCode({
      nickname: body.nickname?.trim() || null,
      districtId,
      cropId,
      prefs,
    });
    return Response.json({
      code,
      url: `https://t.me/${BOT}?start=link_${code}`,
    });
  } catch (err) {
    console.error("account link POST", err);
    return Response.json({ error: "No se pudo crear el enlace." }, { status: 500 });
  }
}

export async function GET(request: Request) {
  const code = new URL(request.url).searchParams.get("code")?.trim() ?? "";
  if (!code) return Response.json({ error: "Falta el código." }, { status: 400 });
  try {
    const row = await getLinkCode(code);
    if (!row) return Response.json({ error: "Código no encontrado." }, { status: 404 });
    if (new Date(row.expires_at).getTime() < Date.now() && !row.consumed_at) {
      return Response.json({ status: "expired" }, { status: 410 });
    }
    if (!row.consumed_at || !row.consumed_by) {
      return Response.json({ status: "pending" });
    }
    const telegramId = Number(row.consumed_by);
    const account = await loadAccount(telegramId);
    await writeSession({ telegramId, nickname: account.nickname });
    return Response.json({ status: "ready", linked: true, account });
  } catch (err) {
    console.error("account link GET", err);
    return Response.json({ error: "No se pudo consultar el enlace." }, { status: 500 });
  }
}
