import type { Tx } from "@/lib/db";
import { examKindFor, type Status, type Track } from "./curriculum";
import { makePlan, thisWeek, type Settings } from "./plan";

export type FullSettings = Settings & { target: string; exam_date: string };

export async function loadSettings(tx: Tx, uid: string): Promise<FullSettings> {
  const r = await tx.query<{ grade: number; track: Track; target: string; hours_weekday: string; hours_weekend: string; exam_date: string }>(
    "select grade, track, target, hours_weekday::text, hours_weekend::text, exam_date::text from public.student_settings where student_id = $1",
    [uid],
  );
  const s = r.rows[0];
  return {
    grade: s?.grade ?? 11,
    track: s?.track ?? "SAY",
    target: s?.target ?? "",
    hours_weekday: Number(s?.hours_weekday ?? 3),
    hours_weekend: Number(s?.hours_weekend ?? 5),
    exam_date: s?.exam_date ?? "2028-06-17",
  };
}

export async function loadStatus(tx: Tx, uid: string) {
  const r = await tx.query<{ subject_id: string; topic: string; status: Status }>(
    "select subject_id, topic, status from public.topic_progress where student_id = $1",
    [uid],
  );
  return new Map(r.rows.map((x) => [`${x.subject_id}|${x.topic}`, x.status]));
}

export type Progress = { status: Status; ai_status: Status; ai_note: string; student_note: string; ai_updated_at: string | null; lesson_count: number };
/** Konu başına öğrencinin ve AI öğretmenin durumu, notlar. Anahtar: "ders|konu". */
export async function loadProgress(tx: Tx, uid: string) {
  const r = await tx.query<Progress & { subject_id: string; topic: string }>(
    `select subject_id, topic, status, ai_status, ai_note, student_note, ai_updated_at::text, lesson_count
     from public.topic_progress where student_id = $1`,
    [uid],
  );
  return new Map(r.rows.map((x) => [`${x.subject_id}|${x.topic}`, x as Progress]));
}

async function lastSections(tx: Tx, uid: string, kind: string) {
  const r = await tx.query<{ name: string; questions: number; net: string }>(
    `select s.name, s.questions, s.net::text from public.exam_sections s
     where s.exam_id = (select id from public.exams where student_id = $1 and kind = $2
                        order by taken_on desc, created_at desc limit 1)`,
    [uid, kind],
  );
  return r.rows.map((x) => ({ name: x.name, questions: x.questions, net: Number(x.net) }));
}

/** Bu haftanın planını döndürür; yoksa (veya regenerate ise) oluşturur. */
export async function ensurePlan(tx: Tx, uid: string, regenerate = false) {
  const { monday, weekIndex } = thisWeek();
  let plan = (
    await tx.query<{ id: string }>("select id from public.study_plans where student_id = $1 and week_start = $2", [uid, monday])
  ).rows[0];
  if (plan && regenerate) {
    await tx.query("delete from public.plan_items where plan_id = $1", [plan.id]);
  }
  if (!plan || regenerate) {
    if (!plan) {
      plan = (
        await tx.query<{ id: string }>(
          "insert into public.study_plans (student_id, week_start, created_by) values ($1, $2, $1) returning id",
          [uid, monday],
        )
      ).rows[0];
    }
    const settings = await loadSettings(tx, uid);
    const kind = examKindFor(settings.grade) ?? "TYT";
    const items = makePlan(settings, await loadStatus(tx, uid), await lastSections(tx, uid, kind), weekIndex);
    for (const [i, it] of items.entries()) {
      await tx.query(
        "insert into public.plan_items (plan_id, day, position, label, subject_id, topic) values ($1, $2, $3, $4, $5, $6)",
        [plan.id, it.day, i, it.label, it.subject_id, it.topic],
      );
    }
  }
  const items = await tx.query<{ id: string; day: number; label: string; subject_id: string | null; topic: string | null; done: boolean }>(
    "select id, day, label, subject_id, topic, done from public.plan_items where plan_id = $1 order by day, position",
    [plan.id],
  );
  return items.rows;
}
