import { createBot } from "@/lib/telegram-bot";

export const runtime = "nodejs";

let botPromise: Promise<ReturnType<typeof createBot>> | null = null;

async function getBot() {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token) throw new Error("missing token");
  if (!botPromise) {
    const bot = createBot(token);
    botPromise = bot.init().then(() => bot);
  }
  return botPromise;
}

export async function POST(request: Request) {
  const secret = process.env.TELEGRAM_WEBHOOK_SECRET;
  if (!secret || request.headers.get("x-telegram-bot-api-secret-token") !== secret) {
    return new Response("unauthorized", { status: 401 });
  }
  if (!process.env.TELEGRAM_BOT_TOKEN) {
    return new Response("bot not configured", { status: 503 });
  }
  try {
    const bot = await getBot();
    const update = await request.json();
    await bot.handleUpdate(update);
    return Response.json({ ok: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : "error";
    console.error("telegram webhook", message);
    return new Response("error", { status: 500 });
  }
}
