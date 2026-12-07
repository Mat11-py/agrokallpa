import { verifyTelegramLogin, writeSession } from "@/lib/account-session";
import { ensureProfile, loadAccount, saveAccount } from "@/lib/account-store";
import { CROP_IDS, type CropId } from "@/lib/crops";
import { DISTRICT_IDS } from "@/lib/districts";

export async function POST(request: Request) {
  let body: Record<string, string> & {
    districtId?: string;
    cropId?: string;
    nickname?: string;
    mode?: string;
    helada?: string | number;
    hora?: string;
    inmediato?: string | boolean;
  };
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "JSON inválido." }, { status: 400 });
  }

  const auth: Record<string, string> = {};
  for (const key of ["id", "first_name", "last_name", "username", "photo_url", "auth_date", "hash"]) {
    if (body[key] != null && body[key] !== "") auth[key] = String(body[key]);
  }
  if (!verifyTelegramLogin(auth)) {
    return Response.json({ error: "Firma de Telegram inválida." }, { status: 401 });
  }
  const authDate = Number(auth.auth_date || 0);
  if (!authDate || Math.abs(Date.now() / 1000 - authDate) > 86400) {
    return Response.json({ error: "El inicio de sesión expiró. Intenta otra vez." }, { status: 401 });
  }

  const telegramId = Number(auth.id);
  if (!Number.isFinite(telegramId)) {
    return Response.json({ error: "id de Telegram inválido." }, { status: 400 });
  }

  const nick = (body.nickname || auth.first_name || auth.username || "").trim() || null;
  const districtId = body.districtId;
  const cropId = body.cropId;

  try {
    if (districtId && cropId && DISTRICT_IDS.has(districtId) && CROP_IDS.has(cropId as CropId)) {
      const mode = body.mode === "personalizado" ? "personalizado" : "recomendado";
      await saveAccount(telegramId, {
        nickname: nick,
        districtId,
        cropId,
        prefs: {
          mode,
          helada: mode === "personalizado" ? Number(body.helada ?? 0) : null,
          hora: String(body.hora || "18:00"),
          inmediato: body.inmediato !== false && body.inmediato !== "false",
        },
      });
    } else {
      await ensureProfile(telegramId, nick);
    }
    await writeSession({ telegramId, nickname: nick });
    const account = await loadAccount(telegramId);
    return Response.json({ linked: true, account });
  } catch (err) {
    console.error("account login", err);
    return Response.json({ error: "No se pudo iniciar sesión." }, { status: 500 });
  }
}
