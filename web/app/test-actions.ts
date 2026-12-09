"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { asUser } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { GATE_TEXT, aiGate, friendlyError } from "@/lib/ai";
import { generateChecked } from "@/lib/ai-questions";
import { SUBJECTS } from "@/lib/curriculum";
import type { FormState } from "./actions";

const validTopic = (s: string, t: string) => SUBJECTS.some((x) => x.id === s && x.topics.includes(t));

/** Öğrenci için AI mini test: üret, ikinci AI ile denetle, geçen sorularla testi başlat. */
export async function createMiniTest(_prev: FormState, formData: FormData): Promise<FormState> {
  const uid = await requireUser();
  const subject = String(formData.get("ders") ?? "");
  const topic = String(formData.get("konu") ?? "");
  const count = Math.min(10, Math.max(3, Number(formData.get("adet") ?? 5)));
  const difficulty = Math.min(3, Math.max(1, Number(formData.get("zorluk") ?? 2)));
  if (!validTopic(subject, topic)) return { error: "Ders ve konu seçin." };

  const { gate, ctx } = await asUser(uid, (tx) => aiGate(tx, uid));
  if (gate !== "ok" || !ctx) return { error: GATE_TEXT[gate as Exclude<typeof gate, "ok">] };

  let attempt: string;
  try {
    const { passed, failed } = await generateChecked(uid, ctx, "mini_test", subject, topic, count, difficulty);
    if (!passed.length) {
      return { error: `Üretilen ${failed.length} sorunun hiçbiri denetimden geçemedi. Tekrar deneyin.` };
    }
    attempt = await asUser(uid, async (tx) => {
      const qs = passed.map((q) => ({
        stem: q.stem, choices: q.choices, answer: q.answer, explanation: q.explanation, difficulty: q.difficulty, review: q.review,
      }));
      const t = (await tx.query<{ id: string }>("select public.create_mini_test($1, $2, $3) as id", [subject, topic, JSON.stringify(qs)])).rows[0].id;
      return (await tx.query<{ id: string }>("select public.start_attempt($1) as id", [t])).rows[0].id;
    });
  } catch (e) {
    return { error: e instanceof Error && !("status" in e) ? e.message : friendlyError(e) };
  }
  redirect(`/test/${attempt}`);
}

export async function startTest(testId: string) {
  const uid = await requireUser();
  let attempt: string;
  try {
    attempt = await asUser(uid, async (tx) => (await tx.query<{ id: string }>("select public.start_attempt($1) as id", [testId])).rows[0].id);
  } catch {
    redirect("/testler?hata=yetki");
  }
  redirect(`/test/${attempt}`);
}

export async function buyTest(testId: string) {
  const uid = await requireUser();
  await asUser(uid, (tx) => tx.query("select public.buy_test($1)", [testId]));
  revalidatePath("/testler");
}

/** Cevapları gönderir; puanı veritabanı hesaplar. Yanlış yapılan konular "tekrar" olarak işaretlenir. */
export async function submitAttempt(attemptId: string, answers: Record<string, number | null>) {
  const uid = await requireUser();
  await asUser(uid, async (tx) => {
    await tx.query("select public.submit_attempt($1, $2)", [attemptId, JSON.stringify(answers)]);
    const wrong = await tx.query<{ subject_id: string; topic: string }>(
      `select distinct q.subject_id, q.topic from public.attempt_questions($1) q where q.choice is not null and q.choice <> q.answer`,
      [attemptId],
    );
    for (const w of wrong.rows) {
      if (!validTopic(w.subject_id, w.topic)) continue;
      await tx.query(
        `insert into public.topic_progress (student_id, subject_id, topic, status, updated_at) values ($1, $2, $3, 'tekrar', now())
         on conflict (student_id, subject_id, topic) do update set status = 'tekrar', updated_at = now()`,
        [uid, w.subject_id, w.topic],
      );
    }
  });
  revalidatePath(`/test/${attemptId}`);
}
