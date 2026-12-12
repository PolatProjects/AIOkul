"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { asUser } from "@/lib/db";
import { COOKIE, requireUser } from "@/lib/session";
import { EXAM_SECTIONS } from "@/lib/curriculum";
import { SUPABASE } from "@/lib/mode";

export async function login(formData: FormData) {
  if (SUPABASE) return; // Gerçek hesaplarda örnek kişiyle giriş kapalı.
  const id = String(formData.get("id") ?? "");
  if (!/^[0-9a-f-]{36}$/.test(id)) return;
  (await cookies()).set(COOKIE, id, { httpOnly: true, sameSite: "lax", path: "/" });
  const student = await asUser(id, async (tx) =>
    (await tx.query<{ s: boolean }>(
      "select exists (select 1 from public.memberships where user_id = $1 and role = 'ogrenci' and active) as s", [id],
    )).rows[0].s,
  );
  redirect(student ? "/bugun" : "/panel");
}

export async function logout() {
  if (SUPABASE) {
    const { supabaseServer } = await import("@/lib/supabase/server");
    await (await supabaseServer()).auth.signOut();
    redirect("/giris");
  }
  (await cookies()).delete(COOKIE);
  redirect("/");
}


export type FormState = { error?: string; ok?: string };

export async function addExam(_prev: FormState, formData: FormData): Promise<FormState> {
  const uid = await requireUser();
  const name = String(formData.get("name") ?? "").trim().slice(0, 80);
  const takenOn = String(formData.get("taken_on") ?? "");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(takenOn)) return { error: "Tarih seçin." };
  const kind = String(formData.get("kind")) === "LGS" ? "LGS" : "TYT";
  const { sections: defs, wrongPer } = EXAM_SECTIONS[kind];
  const sections = defs.map(([label, q, key]) => ({
    label,
    q,
    c: Math.max(0, Math.floor(Number(formData.get(`${key}_d`) || 0))),
    w: Math.max(0, Math.floor(Number(formData.get(`${key}_y`) || 0))),
  }));
  const bad = sections.find((s) => s.c + s.w > s.q);
  if (bad) return { error: `${bad.label}: doğru + yanlış ${bad.q} soruyu geçemez.` };
  if (sections.every((s) => s.c + s.w === 0)) return { error: "En az bir dersin sonucunu girin." };
  try {
    await asUser(uid, async (tx) => {
      const r = await tx.query<{ id: string }>(
        "insert into public.exams (student_id, kind, taken_on, name) values ($1, $2, $3, $4) returning id",
        [uid, kind, takenOn, name],
      );
      for (const s of sections) {
        await tx.query(
          "insert into public.exam_sections (exam_id, name, questions, correct, wrong, wrong_per) values ($1, $2, $3, $4, $5, $6)",
          [r.rows[0].id, s.label, s.q, s.c, s.w, wrongPer],
        );
      }
    });
  } catch {
    return { error: "Deneme kaydedilemedi. Yalnızca öğrenciler kendi denemesini girebilir." };
  }
  revalidatePath("/panel");
  return { ok: "Deneme kaydedildi." };
}

export async function setConsent(formData: FormData) {
  const uid = await requireUser();
  const tenant = String(formData.get("tenant") ?? "");
  const scope = String(formData.get("scope") ?? "");
  const granted = formData.get("granted") === "true";
  await asUser(uid, (tx) =>
    tx.query(
      `insert into public.sharing_consents (student_id, tenant_id, scope, granted, updated_at)
       values ($1, $2, $3, $4, now())
       on conflict (student_id, tenant_id, scope) do update set granted = excluded.granted, updated_at = now()`,
      [uid, tenant, scope, granted],
    ),
  );
  revalidatePath("/panel");
}

export async function joinSchool(_prev: FormState, formData: FormData): Promise<FormState> {
  const uid = await requireUser();
  const code = String(formData.get("code") ?? "").trim().toUpperCase();
  if (!code) return { error: "Okulun davet kodunu girin." };
  try {
    await asUser(uid, (tx) => tx.query("select public.join_school($1)", [code]));
  } catch {
    return { error: "Bu kodla aktif bir okul bulunamadı." };
  }
  revalidatePath("/panel");
  return { ok: "Okula katıldınız. Okulun neyi görebileceğini aşağıdan seçebilirsiniz." };
}

/** Veli, çocuğu için AI öğretmen / kamera iznini açar veya kapatır. */
export async function setAiConsent(formData: FormData) {
  const uid = await requireUser();
  const student = String(formData.get("student") ?? "");
  const feature = String(formData.get("feature") ?? "");
  const granted = formData.get("granted") === "true";
  if (!["ai_ogretmen", "kamera", "kampus"].includes(feature)) return;
  await asUser(uid, (tx) =>
    tx.query(
      `insert into public.ai_consents (student_id, feature, granted, granted_by, updated_at)
       values ($1, $2, $3, $4, now())
       on conflict (student_id, feature) do update set granted = excluded.granted, granted_by = excluded.granted_by, updated_at = now()`,
      [student, feature, granted, uid],
    ),
  );
  revalidatePath("/panel");
}

const CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

/** Öğrenci, velisinin hesabını bağlaması için 7 gün geçerli bir kod üretir. */
export async function createGuardianInvite(_prev: FormState): Promise<FormState> {
  const uid = await requireUser();
  const bytes = crypto.getRandomValues(new Uint8Array(6));
  const code = Array.from(bytes, (b) => CODE_CHARS[b % CODE_CHARS.length]).join("");
  await asUser(uid, (tx) => tx.query("insert into public.guardian_invites (code, student_id) values ($1, $2)", [code, uid]));
  revalidatePath("/panel");
  return { ok: "Kod üretildi." };
}

/** Veli, çocuğunun ürettiği kodla hesabını bağlar. */
export async function acceptGuardianInvite(_prev: FormState, formData: FormData): Promise<FormState> {
  const uid = await requireUser();
  const code = String(formData.get("code") ?? "").trim().toUpperCase();
  if (!code) return { error: "Kodu yazın." };
  try {
    await asUser(uid, (tx) => tx.query("select public.accept_guardian_invite($1)", [code]));
  } catch {
    return { error: "Kod geçersiz, kullanılmış veya süresi dolmuş." };
  }
  revalidatePath("/panel");
  return { ok: "Bağlandı. Çocuğunuzun verileri aşağıda görünecek; AI iznini buradan açabilirsiniz." };
}
