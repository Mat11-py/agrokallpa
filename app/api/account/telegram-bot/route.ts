/** Expone solo el bot_id numérico para Telegram.Login.auth (no el token). */
export async function GET() {
  const token = process.env.TELEGRAM_BOT_TOKEN || "";
  const botId = Number(token.split(":")[0]);
  if (!Number.isFinite(botId) || botId <= 0) {
    return Response.json({ error: "Bot no configurado." }, { status: 503 });
  }
  return Response.json({
    bot_id: botId,
    username: process.env.NEXT_PUBLIC_TELEGRAM_BOT_USERNAME || "AgroKallpaBot",
  });
}
