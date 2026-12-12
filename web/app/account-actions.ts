"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { asUser } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { supabaseServer } from "@/lib/supabase/server";
import type { FormState } from "./actions";

export async function removeFactor(fd: FormData) {
  await requireUser();
  const sb = await supabaseServer();
  await sb.auth.mfa.unenroll({ factorId: String(fd.get("id") ?? "") });
  revalidatePath("/hesap");
}

const pg = (e: unknown) => {
  const m = e instanceof Error ? e.message : String(e);
  const known = ["Yetkiniz yok", "Bekleyen bir başvurunuz", "Davet geçersiz", "Bu davet başka", "Kurum aktif değil", "Bu rol için davet", "Geçersiz", "Kendi yetkinizi", "Başvuru bulunamadı", "Davet bulunamadı"];
  const k = known.find((x) => m.includes(x));
  if (k) return m.slice(m.indexOf(k)).split("\n")[0];
  console.error(e);
  return "İşlem yapılamadı.";
};

// ---- Başvuru ----
export async function submitApplication(_prev: FormState, fd: FormData): Promise<FormState> {
  const uid = await requireUser();
  const kind = String(fd.get("tur"));
  const name = String(fd.get("ad") ?? "").trim();
  if (!["okul", "yayinevi"].includes(kind)) return { error: "Başvuru türünü seç." };
  if (name.length < 2) return { error: "Kurumun adını yaz." };
  try {
    await asUser(uid, (tx) =>
      tx.query("select public.submit_application($1, $2, $3, $4, $5, $6)", [
        kind, name, String(fd.get("sehir") ?? ""), String(fd.get("kod") ?? ""), String(fd.get("telefon") ?? ""), String(fd.get("not") ?? ""),
      ]),
    );
  } catch (e) {
    return { error: pg(e) };
  }
  revalidatePath("/basvuru");
  return { ok: "Başvurun alındı. Platform ekibi inceleyip onaylayınca kurum yöneticisi olarak giriş yapabileceksin." };
}

// ---- Davetler ----
export async function createInvitation(_prev: FormState & { link?: string }, fd: FormData): Promise<FormState & { link?: string }> {
  const uid = await requireUser();
  const tenant = String(fd.get("kurum") ?? "") || null;
  const role = String(fd.get("rol") ?? "");
  const email = String(fd.get("email") ?? "").trim();
  try {
    const tok = await asUser(uid, async (tx) =>
      (await tx.query<{ t: string }>("select public.create_invitation($1, $2, $3) as t", [tenant, role, email])).rows[0].t,
    );
    revalidatePath("/yonetim");
    revalidatePath("/admin");
    return { ok: "Davet bağlantısı hazır. Kopyalayıp davet ettiğin kişiye gönder; 7 gün geçerli ve tek kullanımlık.", link: `/davet/${tok}` };
  } catch (e) {
    return { error: pg(e) };
  }
}

export async function revokeInvitation(fd: FormData) {
  const uid = await requireUser();
  await asUser(uid, (tx) => tx.query("select public.revoke_invitation($1)", [String(fd.get("id"))])).catch(() => null);
  revalidatePath("/yonetim");
  revalidatePath("/admin");
}

export async function acceptInvitation(fd: FormData) {
  const uid = await requireUser({ skipMfa: true });
  const tok = String(fd.get("token") ?? "");
  try {
    await asUser(uid, (tx) => tx.query("select public.accept_invitation($1)", [tok]));
  } catch (e) {
    redirect(`/davet/${encodeURIComponent(tok)}?hata=${encodeURIComponent(pg(e))}`);
  }
  redirect("/");
}

export async function setMemberActive(fd: FormData) {
  const uid = await requireUser();
  const id = String(fd.get("id"));
  const active = fd.get("aktif") === "true";
  await asUser(uid, (tx) => tx.query("update public.memberships set active = $2 where id = $1 and user_id <> $3", [id, active, uid]));
  revalidatePath("/yonetim");
}

// ---- Platform ----
export async function decideApplication(fd: FormData) {
  const uid = await requireUser();
  await asUser(uid, (tx) =>
    tx.query("select public.decide_application($1, $2, $3)", [String(fd.get("id")), fd.get("karar") === "onay", String(fd.get("not") ?? "")]),
  );
  revalidatePath("/admin");
}

export async function setTenantStatus(fd: FormData) {
  const uid = await requireUser();
  await asUser(uid, (tx) => tx.query("select public.set_tenant_status($1, $2)", [String(fd.get("id")), String(fd.get("durum"))]));
  revalidatePath("/admin");
}

export async function removeStaff(fd: FormData) {
  const uid = await requireUser();
  await asUser(uid, (tx) => tx.query("select public.remove_staff($1)", [String(fd.get("id"))])).catch(() => null);
  revalidatePath("/admin");
}

// ---- Ders anlatımı onayı ----
export async function decideLesson(fd: FormData) {
  const uid = await requireUser();
  const tenant = String(fd.get("kurum") ?? "") || null;
  await asUser(uid, (tx) =>
    tx.query("select public.decide_lesson($1, $2, $3, $4)", [String(fd.get("id")), tenant, fd.get("karar") === "onay", String(fd.get("not") ?? "")]),
  );
  revalidatePath("/ders-onay");
}

export async function setLessonApproval(fd: FormData) {
  const uid = await requireUser();
  const tenant = String(fd.get("kurum") ?? "") || null;
  await asUser(uid, (tx) => tx.query("select public.set_lesson_approval($1, $2)", [tenant, fd.get("zorunlu") === "true"]));
  revalidatePath("/ders-onay");
}
