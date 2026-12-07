import { createHash, createHmac, timingSafeEqual } from "crypto";
import { cookies } from "next/headers";

const COOKIE = "ak_session";
const MAX_AGE_SEC = 60 * 60 * 24 * 30;

function secret() {
  return process.env.ACCOUNT_SESSION_SECRET || process.env.TELEGRAM_BOT_TOKEN || "";
}

function sign(payload: string) {
  return createHmac("sha256", secret()).update(payload).digest("base64url");
}

export type SessionPayload = {
  telegramId: number;
  nickname: string | null;
  exp: number;
};

export function encodeSession(data: Omit<SessionPayload, "exp">) {
  const body: SessionPayload = { ...data, exp: Math.floor(Date.now() / 1000) + MAX_AGE_SEC };
  const json = Buffer.from(JSON.stringify(body)).toString("base64url");
  return `${json}.${sign(json)}`;
}

export function decodeSession(token: string | undefined | null): SessionPayload | null {
  if (!token || !secret()) return null;
  const [json, sig] = token.split(".");
  if (!json || !sig) return null;
  const expected = sign(json);
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  try {
    const body = JSON.parse(Buffer.from(json, "base64url").toString("utf8")) as SessionPayload;
    if (!body.telegramId || body.exp < Math.floor(Date.now() / 1000)) return null;
    return body;
  } catch {
    return null;
  }
}

export async function readSession() {
  const jar = await cookies();
  return decodeSession(jar.get(COOKIE)?.value);
}

export async function writeSession(data: Omit<SessionPayload, "exp">) {
  const jar = await cookies();
  jar.set(COOKIE, encodeSession(data), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: MAX_AGE_SEC,
  });
}

export async function clearSession() {
  const jar = await cookies();
  jar.delete(COOKIE);
}

/** Verifica hash del Telegram Login Widget. */
export function verifyTelegramLogin(data: Record<string, string>) {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token) return false;
  const { hash, ...rest } = data;
  if (!hash) return false;
  const check = Object.keys(rest)
    .sort()
    .map((k) => `${k}=${rest[k]}`)
    .join("\n");
  const widgetSecret = createHash("sha256").update(token).digest();
  const computed = createHmac("sha256", widgetSecret).update(check).digest("hex");
  try {
    return timingSafeEqual(Buffer.from(computed, "hex"), Buffer.from(hash, "hex"));
  } catch {
    return false;
  }
}
