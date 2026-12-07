import type { AlertRulesTemplate } from "@/lib/alert-rules";
import { clearSession, readSession, writeSession } from "@/lib/account-session";
import { deleteAccount, loadAccount, normalizeHora, saveAccount } from "@/lib/account-store";
import { CROP_IDS, type CropId } from "@/lib/crops";
import { DISTRICT_IDS } from "@/lib/districts";

export async function GET() {
  const session = await readSession();
  if (!session) return Response.json({ linked: false });
  try {
    const account = await loadAccount(session.telegramId);
    return Response.json({ linked: true, account });
  } catch (err) {
    console.error("account GET", err);
    return Response.json({ error: "No se pudo cargar la cuenta." }, { status: 500 });
  }
}

export async function PUT(request: Request) {
  const session = await readSession();
  if (!session) return Response.json({ error: "Conecta Telegram primero." }, { status: 401 });
  let body: {
    nickname?: string | null;
    districtId?: string;
    cropId?: string;
    mode?: "recomendado" | "personalizado";
    helada?: number | null;
    hora?: string;
    inmediato?: boolean;
    promptText?: string | null;
    rules?: AlertRulesTemplate | null;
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
  try {
    const account = await saveAccount(session.telegramId, {
      nickname: body.nickname?.trim() || null,
      districtId,
      cropId,
      prefs: {
        mode,
        helada: mode === "personalizado" ? Number(body.helada ?? 0) : null,
        hora: normalizeHora(body.hora),
        inmediato: body.inmediato !== false,
        promptText: body.promptText ?? null,
        rules: body.rules ?? null,
      },
    });
    await writeSession({ telegramId: session.telegramId, nickname: account.nickname });
    return Response.json({ linked: true, account });
  } catch (err) {
    console.error("account PUT", err);
    return Response.json({ error: "No se pudo guardar." }, { status: 500 });
  }
}

export async function DELETE() {
  const session = await readSession();
  if (!session) return Response.json({ ok: true });
  try {
    await deleteAccount(session.telegramId);
  } catch (err) {
    console.error("account DELETE", err);
    return Response.json({ error: "No se pudo borrar la cuenta." }, { status: 500 });
  }
  await clearSession();
  return Response.json({ ok: true });
}
