// AI dersini bitirir: dökümü değerlendirir, konunun AI durumunu ve kısa notu kaydeder.
// Sohbetin kendisi saklanmaz; yalnızca durum ve not yazılır.
import { asService, asUser } from "@/lib/db";
import { currentUserId } from "@/lib/session";
import { FALLBACK, GATE_TEXT, MODEL, aiGate, friendlyError, recordUsage } from "@/lib/ai";
import { loadSettings } from "@/lib/student";
import { LESSON_EVAL_PROMPT, LESSON_EVAL_SCHEMA, findLesson } from "@/lib/lesson";

export const dynamic = "force-dynamic";

type Msg = { role: "user" | "assistant"; content: string };
type Eval = { status: "calisiyor" | "bitti" | "tekrar"; note: string; asked: number; correct: number };
const json = (b: unknown, status = 200) => Response.json(b, { status });

export async function POST(req: Request) {
  const uid = await currentUserId();
  if (!uid) return json({ error: "Giriş yapın." }, 401);
  const body = (await req.json().catch(() => null)) as { teacher?: string; lesson?: { subject?: string; topic?: string }; messages?: Msg[] } | null;
  const messages = (body?.messages ?? [])
    .filter((m) => (m.role === "user" || m.role === "assistant") && typeof m.content === "string" && m.content.trim())
    .slice(-60);
  if (messages.filter((m) => m.role === "user").length < 2) return json({ error: "Ders çok kısa; biraz daha çalışınca bitirebilirsin." }, 400);

  const { gate, ctx, settings } = await asUser(uid, async (tx) => ({ ...(await aiGate(tx, uid)), settings: await loadSettings(tx, uid) }));
  if (gate !== "ok" || !ctx) return json({ error: GATE_TEXT[gate as Exclude<typeof gate, "ok">] }, 403);
  const found = findLesson(settings.grade, settings.track, String(body?.teacher ?? ""), body?.lesson?.subject, body?.lesson?.topic);
  if (!found) return json({ error: "Konu bulunamadı." }, 400);

  const transcript = messages
    .map((m) => `${m.role === "user" ? "ÖĞRENCİ" : "ÖĞRETMEN"}: ${m.content.slice(0, 3000)}`)
    .join("\n\n");
  let ev: Eval;
  try {
    const msg = await ctx.client.beta.messages.create({
      ...FALLBACK,
      model: MODEL,
      max_tokens: 4000,
      thinking: { type: "adaptive" },
      output_config: { effort: "low", format: { type: "json_schema", schema: LESSON_EVAL_SCHEMA as unknown as Record<string, unknown> } },
      system: [{ type: "text", text: LESSON_EVAL_PROMPT }],
      messages: [{ role: "user", content: `Konu: ${found.subject.exam} ${found.subject.name} · ${found.topic}\n\nDers dökümü:\n${transcript}` }],
    });
    await recordUsage(uid, ctx, "ders", msg.model, msg.usage);
    const out = msg.content.find((b) => b.type === "text");
    if (msg.stop_reason !== "end_turn" || !out || out.type !== "text") return json({ error: "Değerlendirme yapılamadı, tekrar dene." }, 502);
    ev = JSON.parse(out.text) as Eval;
  } catch (e) {
    return json({ error: friendlyError(e) }, 502);
  }
  const note = String(ev.note ?? "").trim().slice(0, 600);
  const status = ["calisiyor", "bitti", "tekrar"].includes(ev.status) ? ev.status : "calisiyor";
  // AI alanları öğrencinin kendi oturumuyla yazılamaz (veritabanı tetikleyicisi); sunucu, doğrulanmış kişi adına yazar.
  await asService((tx) =>
    tx.query(
      `insert into public.topic_progress (student_id, subject_id, topic, status, ai_status, ai_note, ai_updated_at, lesson_count, updated_at)
       values ($1, $2, $3, 'calisiyor', $4, $5, now(), 1, now())
       on conflict (student_id, subject_id, topic) do update set
         ai_status = excluded.ai_status, ai_note = excluded.ai_note, ai_updated_at = now(),
         lesson_count = public.topic_progress.lesson_count + 1,
         status = case when public.topic_progress.status = 'yok' then 'calisiyor' else public.topic_progress.status end,
         updated_at = now()`,
      [uid, found.subject.id, found.topic, status, note],
    ),
  );
  return json({ status, note, asked: ev.asked, correct: ev.correct });
}
