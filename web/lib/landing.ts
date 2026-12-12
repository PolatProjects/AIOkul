import { asUser } from "./db";

/** Girişten sonra açılacak sayfa: öğrenci Bugün, çalışan Platform yönetimi, onaysız kurum hesabı Başvuru. */
export async function landingFor(uid: string): Promise<string> {
  return asUser(uid, async (tx) => {
    const r = (
      await tx.query<{ student: boolean; staff: boolean; member: boolean; kurum: boolean }>(
        `select exists (select 1 from public.memberships where user_id = $1 and role = 'ogrenci' and active) as student,
                exists (select 1 from public.platform_staff where user_id = $1) as staff,
                exists (select 1 from public.memberships where user_id = $1 and active) as member,
                coalesce((select account_type = 'kurum' from public.profiles where id = $1), false) as kurum`,
        [uid],
      )
    ).rows[0];
    if (r.staff) return "/admin";
    if (r.student) return "/bugun";
    if (r.kurum && !r.member) return "/basvuru";
    return "/panel";
  });
}

/** Yönlendirme hedefini yalnızca site içi yollarla sınırlar. */
export const safeNext = (v: unknown, fallback = "") => {
  const s = String(v ?? "");
  return s.startsWith("/") && !s.startsWith("//") && !s.startsWith("/\\") ? s : fallback;
};
