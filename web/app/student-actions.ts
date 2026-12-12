"use server";

import { revalidatePath } from "next/cache";
import { asUser } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { ensurePlan } from "@/lib/student";
import { GRADES, SUBJECTS, STATUSES, TRACKS, type Status } from "@/lib/curriculum";
import type { FormState } from "./actions";

const validTopic = (s: string, t: string) => SUBJECTS.some((x) => x.id === s && x.topics.includes(t));

export async function setTopic(subjectId: string, topic: string, status: Status) {
  const uid = await requireUser();
  if (!validTopic(subjectId, topic) || !STATUSES.some(([k]) => k === status)) return;
  await asUser(uid, (tx) =>
    tx.query(
      `insert into public.topic_progress (student_id, subject_id, topic, status, updated_at) values ($1, $2, $3, $4, now())
       on conflict (student_id, subject_id, topic) do update set status = excluded.status, updated_at = now()`,
      [uid, subjectId, topic, status],
    ),
  );
  revalidatePath("/konular");
}

export async function togglePlanItem(id: string, done: boolean) {
  const uid = await requireUser();
  await asUser(uid, async (tx) => {
    const r = await tx.query<{ subject_id: string | null; topic: string | null }>(
      "update public.plan_items set done = $2 where id = $1 returning subject_id, topic",
      [id, done],
    );
    const it = r.rows[0];
    // Plandaki bir konu tamamlanınca, hiç başlanmamışsa "çalışıyorum" olur.
    if (done && it?.subject_id && it.topic && validTopic(it.subject_id, it.topic)) {
      await tx.query(
        `insert into public.topic_progress (student_id, subject_id, topic, status) values ($1, $2, $3, 'calisiyor')
         on conflict (student_id, subject_id, topic) do nothing`,
        [uid, it.subject_id, it.topic],
      );
    }
  });
  revalidatePath("/plan");
}

export async function regeneratePlan() {
  const uid = await requireUser();
  await asUser(uid, (tx) => ensurePlan(tx, uid, true));
  revalidatePath("/plan");
}

export async function saveSettings(_prev: FormState, formData: FormData): Promise<FormState> {
  const uid = await requireUser();
  const grade = Number(formData.get("grade"));
  const track = String(formData.get("track"));
  const hw = Number(formData.get("hours_weekday"));
  const he = Number(formData.get("hours_weekend"));
  const exam = String(formData.get("exam_date") ?? "");
  const target = String(formData.get("target") ?? "").trim().slice(0, 120);
  if (!GRADES.includes(grade)) return { error: "Sınıf seçin." };
  if (!(track in TRACKS)) return { error: "Alan seçin." };
  if (!(hw >= 0.5 && hw <= 14 && he >= 0.5 && he <= 14)) return { error: "Günlük saat 0,5 ile 14 arasında olmalı." };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(exam)) return { error: "Sınav tarihini seçin." };
  try {
    await asUser(uid, async (tx) => {
      await tx.query(
        `insert into public.student_settings (student_id, track, target, hours_weekday, hours_weekend, exam_date, grade, updated_at)
         values ($1, $2, $3, $4, $5, $6, $7, now())
         on conflict (student_id) do update set grade = excluded.grade, track = excluded.track, target = excluded.target,
           hours_weekday = excluded.hours_weekday, hours_weekend = excluded.hours_weekend,
           exam_date = excluded.exam_date, updated_at = now()`,
        [uid, track, target, hw, he, exam, grade],
      );
      await ensurePlan(tx, uid, true);
    });
  } catch {
    return { error: "Ayarlar kaydedilemedi." };
  }
  revalidatePath("/", "layout");
  return { ok: "Kaydedildi. Bu haftanın planı yeni ayarlara göre yeniden oluşturuldu." };
}

export async function setTopicNote(subjectId: string, topic: string, note: string) {
  const uid = await requireUser();
  if (!validTopic(subjectId, topic)) return;
  await asUser(uid, (tx) =>
    tx.query(
      `insert into public.topic_progress (student_id, subject_id, topic, student_note, updated_at) values ($1, $2, $3, $4, now())
       on conflict (student_id, subject_id, topic) do update set student_note = excluded.student_note, updated_at = now()`,
      [uid, subjectId, topic, note.trim().slice(0, 600)],
    ),
  );
  revalidatePath("/konular");
}
