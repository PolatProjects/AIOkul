// Fotoğrafla çözüm analizi. Fotoğraf yalnızca Claude'a gönderilir, hiçbir yere kaydedilmez;
// veritabanına yalnızca yapılandırılmış sonuç (adımlar, hata türleri) yazılır.
import { asUser } from "@/lib/db";
import { currentUserId } from "@/lib/session";
import { SUBJECTS, subjectsFor } from "@/lib/curriculum";
import { loadSettings } from "@/lib/student";
import {
  analysisPrompt, analysisSchema, ERROR_TYPES, FALLBACK, GATE_TEXT, MODEL,
  aiGate, friendlyError, recordUsage, type Analysis,
} from "@/lib/ai";

export const dynamic = "force-dynamic";

const TYPES = ["image/jpeg", "image/png", "image/webp"] as const;
type ImgType = (typeof TYPES)[number];
const MAX_BYTES = 4 * 1024 * 1024;

const json = (data: unknown, status = 200) => Response.json(data, { status });

export async function POST(req: Request) {
  const uid = await currentUserId();
  if (!uid) return json({ error: "Giriş yapın." }, 401);

  const form = await req.formData().catch(() => null);
  const file = form?.get("foto");
  const note = String(form?.get("not") ?? "").slice(0, 500);
  const subjectHint = String(form?.get("ders") ?? "");
  if (!(file instanceof File) || !TYPES.includes(file.type as ImgType)) {
    return json({ error: "JPEG, PNG veya WebP bir fotoğraf seçin." }, 400);
  }
  if (file.size > MAX_BYTES) return json({ error: "Fotoğraf 4 MB'tan küçük olmalı." }, 400);

  const { gate, ctx, settings } = await asUser(uid, async (tx) => ({ ...(await aiGate(tx, uid)), settings: await loadSettings(tx, uid) }));
  if (gate !== "ok" || !ctx) return json({ error: GATE_TEXT[gate as Exclude<typeof gate, "ok">] }, 403);

  const data = Buffer.from(await file.arrayBuffer()).toString("base64");
  const hint = SUBJECTS.find((s) => s.id === subjectHint);
  // Sınıfın dersleri önce gelir; öğrenci başka sınıfın sorusunu da gönderebilir.
  const own = subjectsFor(settings.grade, settings.track);
  const ids = [...new Set([...own.map((s) => s.id), ...SUBJECTS.map((s) => s.id)])];
  const text = [
    hint ? `Öğrencinin seçtiği ders: ${hint.exam} ${hint.name} (${hint.id}).` : "Ders seçilmedi, fotoğraftan anla.",
    note ? `Öğrencinin notu: ${note}` : "",
  ].filter(Boolean).join("\n");

  let result: Analysis;
  try {
    const msg = await ctx.client.beta.messages.create({
      ...FALLBACK,
      model: MODEL,
      max_tokens: 8000,
      thinking: { type: "adaptive" },
      output_config: { effort: "high", format: { type: "json_schema", schema: analysisSchema(ids) } },
      system: analysisPrompt(settings.grade),
      messages: [
        {
          role: "user",
          content: [
            { type: "image", source: { type: "base64", media_type: file.type as ImgType, data } },
            { type: "text", text },
          ],
        },
      ],
    });
    await recordUsage(uid, ctx, "foto", msg.model, msg.usage);
    if (msg.stop_reason === "refusal") return json({ error: "Bu fotoğraf analiz edilemedi. Başka bir fotoğraf deneyin." }, 422);
    if (msg.stop_reason === "max_tokens") return json({ error: "Analiz yarıda kaldı. Tek bir soru içeren fotoğraf deneyin." }, 422);
    const out = msg.content.find((b) => b.type === "text");
    if (!out || out.type !== "text") return json({ error: "Claude boş cevap verdi." }, 502);
    result = JSON.parse(out.text) as Analysis;
  } catch (e) {
    return json({ error: friendlyError(e) }, 502);
  }

  if (!result.readable) return json({ result, saved: false });

  const subjectId = SUBJECTS.some((s) => s.id === result.subject_id) ? result.subject_id : hint?.id ?? null;
  const topic = result.topic.slice(0, 200) || null;
  await asUser(uid, async (tx) => {
    const sid = (
      await tx.query<{ id: string }>(
        `insert into public.solve_sessions (student_id, source, subject_id, topic, ended_at, summary)
         values ($1, 'foto', $2, $3, now(), $4) returning id`,
        [uid, subjectId, topic, result.summary.slice(0, 2000)],
      )
    ).rows[0].id;
    for (const [i, st] of result.steps.entries()) {
      const step = (
        await tx.query<{ id: string }>(
          `insert into public.solve_steps (session_id, idx, text, correct, ai_comment) values ($1, $2, $3, $4, $5) returning id`,
          [sid, i, st.text.slice(0, 1000), st.correct, st.comment.slice(0, 1000)],
        )
      ).rows[0].id;
      if (!st.correct && (ERROR_TYPES as readonly string[]).includes(st.error_type)) {
        await tx.query(
          `insert into public.error_events (student_id, session_id, step_id, error_type, subject_id, topic)
           values ($1, $2, $3, $4, $5, $6)`,
          [uid, sid, step, st.error_type, subjectId, topic],
        );
      }
    }
  });
  return json({ result, saved: true });
}
