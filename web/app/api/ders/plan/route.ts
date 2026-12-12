// Konunun tahtalı ders planını döndürür; yoksa üretir, AI ile denetler ve saklar (bir kez).
import { asService, asUser } from "@/lib/db";
import { currentUserId } from "@/lib/session";
import { GATE_TEXT, aiGate, friendlyError } from "@/lib/ai";
import { loadSettings } from "@/lib/student";
import { findLesson } from "@/lib/lesson";
import { createPlan, latestPlan } from "@/lib/lesson-plan";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

const json = (b: unknown, status = 200) => Response.json(b, { status });
// Aynı konu için aynı anda gelen istekler tek üretimi paylaşır.
const running = new Map<string, Promise<string>>();

export async function POST(req: Request) {
  const uid = await currentUserId();
  if (!uid) return json({ error: "Giriş yapın." }, 401);
  const b = (await req.json().catch(() => null)) as { teacher?: string; subject?: string; topic?: string } | null;
  const { gate, ctx, settings } = await asUser(uid, async (tx) => ({ ...(await aiGate(tx, uid)), settings: await loadSettings(tx, uid) }));
  if (gate !== "ok" || !ctx) return json({ error: GATE_TEXT[gate as Exclude<typeof gate, "ok">] }, 403);
  const found = findLesson(settings.grade, settings.track, String(b?.teacher ?? ""), b?.subject, b?.topic);
  if (!found) return json({ error: "Konu bulunamadı." }, 400);

  const existing = await asService((tx) => latestPlan(tx, found.subject.id, found.topic));
  if (existing) return json({ id: existing.id });
  const key = `${found.subject.id}|${found.topic}`;
  try {
    let p = running.get(key);
    if (!p) {
      p = createPlan(uid, ctx, found.subject.id, found.topic).finally(() => running.delete(key));
      running.set(key, p);
    }
    return json({ id: await p });
  } catch (e) {
    const m = e instanceof Error && /Ders planı/.test(e.message) ? e.message : friendlyError(e);
    return json({ error: m }, 502);
  }
}
