// Öğretmen, dijital kopyasına bir konunun tahtalı dersini hazırlatır. Ders taslak olarak kaydedilir; öğretmen önizleyip yayınlar.
import { asUser } from "@/lib/db";
import { currentUserId } from "@/lib/session";
import { GATE_TEXT, aiGate, friendlyError } from "@/lib/ai";
import { SUBJECTS } from "@/lib/curriculum";
import { createTwinPlan } from "@/lib/lesson-plan";
import { loadTwin, twinPersona } from "@/lib/twin";
import { hasMaterialFor, knowledgePrompt, loadKnowledge, relevant } from "@/lib/twin-knowledge";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

const json = (b: unknown, status = 200) => Response.json(b, { status });

export async function POST(req: Request) {
  const uid = await currentUserId();
  if (!uid) return json({ error: "Giriş yapın." }, 401);
  const b = (await req.json().catch(() => null)) as { subject?: string; topic?: string } | null;
  const twin = await loadTwin(uid);
  if (!twin) return json({ error: "Önce dijital kopyanızı kaydedin." }, 400);
  const subject = SUBJECTS.find((s) => s.id === b?.subject);
  if (!subject || !twin.subjects.includes(subject.id) || !subject.topics.includes(String(b?.topic))) {
    return json({ error: "Konu profilinizdeki derslerden biri olmalı." }, 400);
  }
  const topic = String(b!.topic);
  const k = await loadKnowledge(uid);
  if (twin.strict && !hasMaterialFor(k, subject.id, topic)) {
    return json({ error: "Bu konu için bilgi bankanızda materyal yok. Kopyanız yalnızca sizin materyalinize dayandığı için önce bu konunun notlarını yükleyin (ya da sıkı modu kapatın)." }, 400);
  }
  const { gate, ctx } = await asUser(uid, (tx) => aiGate(tx, uid, { studentOnly: false }));
  if (gate !== "ok" || !ctx) return json({ error: GATE_TEXT[gate as Exclude<typeof gate, "ok">] }, 403);
  try {
    const persona = `${twinPersona(twin)}\n\n${knowledgePrompt(k, twin.strict, topic, { subject: subject.id, topic, forLesson: true })}`;
    const r = relevant(k, topic, { subject: subject.id, topic });
    const material = r.chunks.map((c) => `[${c.title}]\n${c.text}`).join("\n\n");
    const id = await createTwinPlan(uid, ctx, uid, persona, subject.id, topic, material || undefined);
    return json({ id });
  } catch (e) {
    const m = e instanceof Error && /Ders planı/.test(e.message) ? e.message : friendlyError(e);
    return json({ error: m }, 502);
  }
}
