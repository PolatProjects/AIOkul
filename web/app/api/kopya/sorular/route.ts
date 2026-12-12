// Bilgi bankasındaki bir belgedeki soruları AI ile ayıklayıp öğretmenin soru bankasına ekler.
import { asUser } from "@/lib/db";
import { currentUserId } from "@/lib/session";
import { GATE_TEXT, aiGate, friendlyError } from "@/lib/ai";
import { aiExtractQuestions } from "@/lib/twin-ingest";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

const json = (b: unknown, status = 200) => Response.json(b, { status });

export async function POST(req: Request) {
  const uid = await currentUserId();
  if (!uid) return json({ error: "Giriş yapın." }, 401);
  const b = (await req.json().catch(() => null)) as { source?: string } | null;
  const src = await asUser(uid, async (tx) =>
    (
      await tx.query<{ id: string; subject_id: string | null; topic: string | null; content: string }>(
        "select id, subject_id, topic, content from public.twin_sources where id = $1 and teacher_id = $2",
        [String(b?.source ?? ""), uid],
      )
    ).rows[0],
  ).catch(() => undefined);
  if (!src) return json({ error: "Belge bulunamadı." }, 404);
  const { gate, ctx } = await asUser(uid, (tx) => aiGate(tx, uid, { studentOnly: false }));
  if (gate !== "ok" || !ctx) return json({ error: GATE_TEXT[gate as Exclude<typeof gate, "ok">] }, 403);
  try {
    const qs = await aiExtractQuestions(uid, ctx, src.content);
    await asUser(uid, async (tx) => {
      await tx.query("delete from public.twin_questions where source_id = $1 and teacher_id = $2", [src.id, uid]);
      for (const q of qs) {
        await tx.query(
          `insert into public.twin_questions (teacher_id, subject_id, topic, stem, choices, answer, solution, source_id)
           values ($1, $2, $3, $4, $5, $6, $7, $8)`,
          [uid, src.subject_id, src.topic, q.stem, JSON.stringify(q.choices), q.answer, q.solution, src.id],
        );
      }
    });
    return json({ count: qs.length, noAnswer: qs.filter((q) => q.answer == null && q.choices.length).length });
  } catch (e) {
    return json({ error: friendlyError(e) }, 502);
  }
}
