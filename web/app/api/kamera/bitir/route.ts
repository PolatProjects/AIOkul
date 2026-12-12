// Canlı kamera oturumunu bitirir: yalnızca yapılandırılmış sonuç (adımlar, hata türleri, süre) kaydedilir.
import { asUser } from "@/lib/db";
import { currentUserId } from "@/lib/session";
import { SUBJECTS } from "@/lib/curriculum";
import { ERROR_LABEL, ERROR_TYPES } from "@/lib/ai";
import { SEEN_HABITS } from "@/lib/ai-camera";

export const dynamic = "force-dynamic";

type Step = { text: string; correct: boolean; error_type: string; comment: string; t?: number };
type Body = { subject_id?: string; topic?: string; question?: string; started_ms?: number; steps?: Step[]; checks?: number; status?: string; habits?: Record<string, string> };

export async function POST(req: Request) {
  const uid = await currentUserId();
  if (!uid) return Response.json({ error: "Giriş yapın." }, { status: 401 });
  const b = ((await req.json().catch(() => null)) ?? {}) as Body;
  const steps = (Array.isArray(b.steps) ? b.steps : [])
    .filter((s) => typeof s?.text === "string" && s.text.trim())
    .slice(0, 60);
  if (!steps.length) return Response.json({ saved: false });
  const subjectId = SUBJECTS.some((s) => s.id === b.subject_id) ? b.subject_id! : null;
  const topic = String(b.topic ?? "").slice(0, 200) || null;
  const now = Date.now();
  const started = Number(b.started_ms) > now - 12 * 3600e3 && Number(b.started_ms) <= now ? Number(b.started_ms) : now;
  const wrong = steps.filter((s) => !s.correct);
  const types = [...new Set(wrong.map((s) => s.error_type).filter((t) => (ERROR_TYPES as readonly string[]).includes(t)))];
  const summary =
    `${b.question ? `${String(b.question).slice(0, 300)} · ` : ""}${steps.length} adım, ${wrong.length} hatalı` +
    (types.length ? ` (${types.map((t) => ERROR_LABEL[t]).join(", ")})` : "") +
    `. ${b.status === "bitti" ? "Doğru tamamlandı." : b.status === "yanlis_bitti" ? "Sonuç yanlış." : "Yarıda bırakıldı."}` +
    ` ${Math.max(1, Math.round((now - started) / 60000))} dk, ${Math.max(0, Math.round(Number(b.checks) || 0))} kontrol.`;

  // Kameranın gördüğü alışkanlıklar + adım zamanlarından çıkan iki alışkanlık.
  const habits: [string, boolean][] = [];
  for (const h of SEEN_HABITS) {
    const v = b.habits?.[h];
    if (v === "evet" || v === "hayir") habits.push([h, v === "evet"]);
  }
  const times = steps.map((s) => Number(s.t)).filter((t) => t >= started && t <= now).sort((x, y) => x - y);
  if (times.length) {
    habits.push(["hizli_baslar", times[0] - started <= 120_000]);
    const gaps = times.slice(1).map((t, i) => t - times[i]);
    if (times.length >= 2) habits.push(["akici_calisir", gaps.every((g) => g <= 180_000)]);
  }

  await asUser(uid, async (tx) => {
    const sid = (
      await tx.query<{ id: string }>(
        `insert into public.solve_sessions (student_id, source, subject_id, topic, started_at, ended_at, summary)
         values ($1, 'kamera', $2, $3, to_timestamp($4 / 1000.0), now(), $5) returning id`,
        [uid, subjectId, topic, started, summary],
      )
    ).rows[0].id;
    let prev = started;
    for (const [i, st] of steps.entries()) {
      const t = Number(st.t) >= prev && Number(st.t) <= now ? Number(st.t) : prev;
      const step = (
        await tx.query<{ id: string }>(
          `insert into public.solve_steps (session_id, idx, text, correct, ai_comment, duration_s) values ($1, $2, $3, $4, $5, $6) returning id`,
          [sid, i, st.text.slice(0, 1000), Boolean(st.correct), String(st.comment ?? "").slice(0, 1000), Math.round((t - prev) / 1000)],
        )
      ).rows[0].id;
      prev = t;
      if (!st.correct && (ERROR_TYPES as readonly string[]).includes(st.error_type)) {
        await tx.query(
          `insert into public.error_events (student_id, session_id, step_id, error_type, subject_id, topic) values ($1, $2, $3, $4, $5, $6)`,
          [uid, sid, step, st.error_type, subjectId, topic],
        );
      }
    }
    for (const [h, ok] of habits) {
      await tx.query(`insert into public.solve_habits (student_id, session_id, habit, positive) values ($1, $2, $3, $4)`, [uid, sid, h, ok]);
    }
  });
  return Response.json({ saved: true, summary });
}
