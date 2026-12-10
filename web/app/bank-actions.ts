"use server";

import { revalidatePath } from "next/cache";
import { asUser } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { GATE_TEXT, aiGate, friendlyError } from "@/lib/ai";
import { generateChecked } from "@/lib/ai-questions";
import { SUBJECTS, choiceCount, testExamFor } from "@/lib/curriculum";
import type { FormState } from "./actions";

const validTopic = (s: string, t: string) => SUBJECTS.some((x) => x.id === s && x.topics.includes(t));
const UUID = /^[0-9a-f-]{36}$/;

/** "kisisel" veya bir kiracı id'si → (tenant_id, owner_id) */
function owner(bank: string, uid: string): [string | null, string | null] {
  if (bank === "kisisel") return [null, uid];
  if (UUID.test(bank)) return [bank, null];
  throw new Error("Geçersiz banka");
}

function pgMessage(e: unknown) {
  const m = e instanceof Error ? e.message : String(e);
  if (/onaylanmamış/.test(m)) return "Testte onaylanmamış soru var. Önce bütün soruları onaylayın.";
  if (/Testte soru yok/.test(m)) return "Teste en az bir soru ekleyin.";
  if (/violates foreign key/.test(m)) return "Bu soru bir testte kullanılıyor, silinemez.";
  if (/row-level security|permission/.test(m)) return "Bu işlem için yetkiniz yok.";
  return "İşlem yapılamadı.";
}

export async function addQuestion(_prev: FormState, fd: FormData): Promise<FormState> {
  const uid = await requireUser();
  const [tenant, own] = owner(String(fd.get("bank")), uid);
  const subject = String(fd.get("ders") ?? "");
  const topic = String(fd.get("konu") ?? "");
  const stem = String(fd.get("soru") ?? "").trim();
  const answer = Number(fd.get("cevap"));
  const approve = fd.get("onayla") === "on";
  if (!validTopic(subject, topic)) return { error: "Ders ve konu seçin." };
  const n = choiceCount(subject);
  const choices = Array.from({ length: n }, (_, i) => String(fd.get(`sik${i}`) ?? "").trim());
  if (stem.length < 5 || choices.some((c) => !c)) return { error: `Soru metnini ve ${n} şıkkın hepsini yazın.` };
  if (!(answer >= 0 && answer < n)) return { error: "Doğru şıkkı seçin." };
  try {
    await asUser(uid, (tx) =>
      tx.query(
        `insert into public.questions (tenant_id, owner_id, author_id, subject_id, topic, stem, choices, answer, explanation, difficulty, source, status, approved_by, approved_at)
         values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, 'elle', $11, $12, $13)`,
        [tenant, own, uid, subject, topic, stem, choices, answer, String(fd.get("aciklama") ?? "").trim(),
         Number(fd.get("zorluk") ?? 2), approve ? "onayli" : "taslak", approve ? uid : null, approve ? new Date().toISOString() : null],
      ),
    );
  } catch (e) {
    return { error: pgMessage(e) };
  }
  revalidatePath("/banka");
  return { ok: approve ? "Soru onaylı olarak eklendi." : "Soru taslak olarak eklendi." };
}

/** AI soru önerir; ikinci AI denetiminden geçenler "inceleme" durumunda bankaya düşer, öğretmen/editör onaylar. */
export async function suggestQuestions(_prev: FormState, fd: FormData): Promise<FormState> {
  const uid = await requireUser();
  const [tenant, own] = owner(String(fd.get("bank")), uid);
  const subject = String(fd.get("ders") ?? "");
  const topic = String(fd.get("konu") ?? "");
  const count = Math.min(10, Math.max(1, Number(fd.get("adet") ?? 5)));
  const difficulty = Math.min(3, Math.max(1, Number(fd.get("zorluk") ?? 2)));
  if (!validTopic(subject, topic)) return { error: "Ders ve konu seçin." };
  const { gate, ctx } = await asUser(uid, (tx) => aiGate(tx, uid, { studentOnly: false }));
  if (gate !== "ok" || !ctx) return { error: GATE_TEXT[gate as Exclude<typeof gate, "ok">] };
  try {
    const { passed, failed } = await generateChecked(uid, ctx, "soru_uret", subject, topic, count, difficulty);
    await asUser(uid, async (tx) => {
      for (const q of passed) {
        await tx.query(
          `insert into public.questions (tenant_id, owner_id, author_id, subject_id, topic, stem, choices, answer, explanation, difficulty, source, status, review)
           values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, 'ai', 'inceleme', $11)`,
          [tenant, own, uid, subject, topic, q.stem, q.choices, q.answer, q.explanation, q.difficulty, JSON.stringify(q.review)],
        );
      }
    });
    revalidatePath("/banka");
    return {
      ok: `${passed.length} soru denetimden geçti ve onayınıza düştü.${failed.length ? ` ${failed.length} soru denetimde elendi.` : ""}`,
    };
  } catch (e) {
    return { error: e instanceof Error && !("status" in e) ? e.message : friendlyError(e) };
  }
}

export async function setQuestionStatus(id: string, status: "onayli" | "reddedildi" | "taslak"): Promise<string | null> {
  const uid = await requireUser();
  return asUser(uid, async (tx) => {
    if (status !== "onayli") {
      const used = (
        await tx.query<{ u: boolean }>(
          `select exists (select 1 from public.test_questions tq join public.tests t on t.id = tq.test_id
                          where tq.question_id = $1 and t.published) as u`,
          [id],
        )
      ).rows[0].u;
      if (used) return "Bu soru yayındaki bir testte; önce testi yayından kaldırın.";
    }
    await tx.query(
      "update public.questions set status = $2, approved_by = case when $2 = 'onayli' then $3::uuid end, approved_at = case when $2 = 'onayli' then now() end where id = $1",
      [id, status, uid],
    );
    revalidatePath("/banka");
    return null;
  });
}

export async function deleteQuestion(id: string): Promise<string | null> {
  const uid = await requireUser();
  try {
    await asUser(uid, (tx) => tx.query("delete from public.questions where id = $1", [id]));
  } catch (e) {
    return pgMessage(e);
  }
  revalidatePath("/banka");
  return null;
}

export async function createTest(_prev: FormState, fd: FormData): Promise<FormState> {
  const uid = await requireUser();
  const [tenant, own] = owner(String(fd.get("bank")), uid);
  const title = String(fd.get("baslik") ?? "").trim();
  const qids = fd.getAll("q").map(String).filter((x) => UUID.test(x));
  const price = Math.max(0, Math.round(Number(String(fd.get("fiyat") ?? "0").replace(",", ".")) * 100) || 0);
  const subject = String(fd.get("ders") ?? "");
  if (!title) return { error: "Teste bir ad verin." };
  if (!qids.length) return { error: "En az bir onaylı soru seçin." };
  try {
    await asUser(uid, async (tx) => {
      const isSchool = tenant
        ? (await tx.query<{ kind: string }>("select kind from public.tenants where id = $1", [tenant])).rows[0]?.kind === "okul"
        : false;
      const known = SUBJECTS.some((s) => s.id === subject);
      const first = known
        ? subject
        : (await tx.query<{ subject_id: string }>("select subject_id from public.questions where id = $1", [qids[0]])).rows[0]?.subject_id ?? "tyt-tr";
      const t = (
        await tx.query<{ id: string }>(
          `insert into public.tests (tenant_id, owner_id, title, kind, exam, subject_id, description, duration_min, price_kurus, created_by)
           values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) returning id`,
          [tenant, own, title, fd.get("tur") === "deneme" ? "deneme" : "konu", testExamFor(first),
           known ? subject : null, String(fd.get("aciklama") ?? "").trim(),
           Math.min(300, Math.max(1, Number(fd.get("sure") ?? 20))), isSchool ? 0 : price, uid],
        )
      ).rows[0].id;
      for (const [i, q] of qids.entries()) {
        await tx.query("insert into public.test_questions values ($1, $2, $3)", [t, q, i]);
      }
    });
  } catch (e) {
    return { error: pgMessage(e) };
  }
  revalidatePath("/banka");
  return { ok: "Test taslak olarak oluşturuldu. Yayınlamak için Testler listesinden “Yayınla”ya basın." };
}

export async function setPublished(id: string, published: boolean): Promise<string | null> {
  const uid = await requireUser();
  try {
    await asUser(uid, (tx) => tx.query("update public.tests set published = $2 where id = $1", [id, published]));
  } catch (e) {
    return pgMessage(e);
  }
  revalidatePath("/banka");
  return null;
}

export async function assignTest(_prev: FormState, fd: FormData): Promise<FormState> {
  const uid = await requireUser();
  const test = String(fd.get("test"));
  const cls = String(fd.get("sube"));
  const due = String(fd.get("son") ?? "") || null;
  try {
    await asUser(uid, (tx) =>
      tx.query(
        `insert into public.test_assignments (test_id, class_id, assigned_by, due_on) values ($1, $2, $3, $4)
         on conflict (test_id, class_id) do update set due_on = excluded.due_on`,
        [test, cls, uid, due],
      ),
    );
  } catch (e) {
    return { error: pgMessage(e) };
  }
  revalidatePath("/banka");
  return { ok: "Şubeye atandı." };
}
