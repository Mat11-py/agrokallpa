import { clearSession } from "@/lib/account-session";

export async function POST() {
  await clearSession();
  return Response.json({ ok: true });
}
