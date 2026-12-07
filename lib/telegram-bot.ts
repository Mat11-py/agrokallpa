import { Bot, InlineKeyboard } from "grammy";
import { consumeLinkCode } from "@/lib/account-store";
import { CROPS, CROP_IDS, getCrop, type CropId } from "@/lib/crops";
import { DISTRICTS, DISTRICT_IDS, getDistrict } from "@/lib/districts";
import { loadLatestConsult } from "@/lib/load-consult";
import { composeAlert } from "@/lib/message";
import { adminSupabase } from "@/lib/supabase/admin";
import type { SemaforoRow } from "@/lib/types";

const MAX_SUBS = 3;

function districtKeyboard(prefix: string) {
  const kb = new InlineKeyboard();
  DISTRICTS.forEach((d, i) => {
    kb.text(d.name, `${prefix}:${d.id}`);
    if (i % 2 === 1) kb.row();
  });
  return kb;
}

function cropKeyboard(prefix: string, districtId: string) {
  const kb = new InlineKeyboard();
  for (const crop of CROPS) kb.text(crop.name, `${prefix}:${districtId}:${crop.id}`).row();
  return kb;
}

async function activeSubs(chatId: number) {
  const sb = adminSupabase();
  const { data, error } = await sb
    .from("subscriptions")
    .select("district_id, crop_id, active")
    .eq("chat_id", chatId);
  if (error) throw error;
  return data ?? [];
}

async function upsertSub(chatId: number, districtId: string, cropId: string) {
  const rows = await activeSubs(chatId);
  const existing = rows.find((r) => r.district_id === districtId && r.crop_id === cropId);
  const activeCount = rows.filter((r) => r.active).length;
  if ((!existing || !existing.active) && activeCount >= MAX_SUBS) {
    return "Ya tienes 3 combinaciones. Usa /cambiar, /pausar o /baja antes de agregar otra.";
  }
  const sb = adminSupabase();
  const { error } = await sb.from("subscriptions").upsert(
    {
      chat_id: chatId,
      district_id: districtId,
      crop_id: cropId,
      active: true,
    },
    { onConflict: "chat_id,district_id,crop_id" },
  );
  if (error) throw error;
  return null;
}

async function statusText(chatId: number) {
  const rows = (await activeSubs(chatId)).filter((r) => r.active);
  if (rows.length === 0) return "No tienes alertas activas. Envía /start para elegir distrito y cultivo.";
  const loaded = await loadLatestConsult();
  if (!loaded.ok) return loaded.reason;
  const parts: string[] = [];
  for (const row of rows) {
    const sem = loaded.bundle.semaforos.find((s) => s.district_id === row.district_id && s.crop_id === row.crop_id) as
      | SemaforoRow
      | undefined;
    if (!sem) continue;
    const composed = await composeAlert({
      districtName: getDistrict(row.district_id).name,
      details: sem.details,
      groqKey: process.env.GROQ_API_KEY,
    });
    parts.push(composed.text);
  }
  return parts.join("\n\n") || "No hay semáforos para tus suscripciones.";
}

export function createBot(token: string) {
  const bot = new Bot(token);

  bot.command("start", async (ctx) => {
    const chatId = ctx.chat.id;
    const payload = ctx.match?.trim() ?? "";
    if (payload.startsWith("link_")) {
      const code = payload.slice("link_".length);
      const from = ctx.from;
      const nick = [from?.first_name, from?.last_name].filter(Boolean).join(" ").trim() || from?.username || null;
      try {
        const result = await consumeLinkCode(code, chatId, nick);
        if (!result.ok) {
          await ctx.reply(result.reason);
          return;
        }
        const text = await statusText(chatId);
        await ctx.reply(
          `Listo: tu cuenta web quedó asociada a este chat. Recibirás el resumen a la hora que elegiste y un aviso si el semáforo sube.\n\n${text}`,
        );
      } catch (err) {
        console.error("link_ consume", err);
        await ctx.reply("No pude asociar tu cuenta ahora. Genera otro enlace desde agrokallpa.vercel.app/mi-cuenta.");
      }
      return;
    }
    if (payload) {
      const [districtId, cropId] = payload.split("_");
      if (!DISTRICT_IDS.has(districtId) || !CROP_IDS.has(cropId as CropId)) {
        await ctx.reply("Ese enlace no corresponde a un distrito y cultivo de AgroKallpa.");
        return;
      }
      const limit = await upsertSub(chatId, districtId, cropId);
      if (limit) {
        await ctx.reply(limit);
        return;
      }
      const text = await statusText(chatId);
      await ctx.reply(
        `Quedaste suscrito a ${getDistrict(districtId).name} · ${getCrop(cropId).name}. Recibirás un resumen diario y un aviso si algún semáforo sube de nivel.\n\n${text}`,
      );
      return;
    }
    await ctx.reply("Elige el distrito de la grilla.", { reply_markup: districtKeyboard("d") });
  });

  bot.command("estado", async (ctx) => {
    await ctx.reply(await statusText(ctx.chat.id));
  });

  bot.command("cambiar", async (ctx) => {
    await ctx.reply("Elige el distrito de la nueva combinación.", { reply_markup: districtKeyboard("chg") });
  });

  bot.command("pausar", async (ctx) => {
    const sb = adminSupabase();
    await sb.from("subscriptions").update({ active: false }).eq("chat_id", ctx.chat.id);
    await ctx.reply("Alertas en pausa. Usa /reanudar cuando quieras volver a recibirlas.");
  });

  bot.command("reanudar", async (ctx) => {
    const sb = adminSupabase();
    await sb.from("subscriptions").update({ active: true }).eq("chat_id", ctx.chat.id);
    await ctx.reply("Alertas reanudadas.");
  });

  bot.command("baja", async (ctx) => {
    const sb = adminSupabase();
    await sb.from("subscriptions").update({ active: false }).eq("chat_id", ctx.chat.id);
    await ctx.reply("Listo: dejaste de recibir alertas. Puedes volver con /start.");
  });

  bot.on("callback_query:data", async (ctx) => {
    const data = ctx.callbackQuery.data;
    const chatId = ctx.chat?.id;
    if (!chatId) return;
    await ctx.answerCallbackQuery();
    if (data.startsWith("d:") || data.startsWith("chg:")) {
      const districtId = data.split(":")[1];
      if (!DISTRICT_IDS.has(districtId)) return;
      const prefix = data.startsWith("chg:") ? "set" : "c";
      await ctx.reply(`Cultivo para ${getDistrict(districtId).name}:`, {
        reply_markup: cropKeyboard(prefix, districtId),
      });
      return;
    }
    if (data.startsWith("c:") || data.startsWith("set:")) {
      const [, districtId, cropId] = data.split(":");
      if (!DISTRICT_IDS.has(districtId) || !CROP_IDS.has(cropId as CropId)) return;
      if (data.startsWith("set:")) {
        const sb = adminSupabase();
        await sb.from("subscriptions").update({ active: false }).eq("chat_id", chatId);
      }
      const limit = await upsertSub(chatId, districtId, cropId);
      if (limit) {
        await ctx.reply(limit);
        return;
      }
      await ctx.reply(await statusText(chatId));
    }
  });

  return bot;
}
