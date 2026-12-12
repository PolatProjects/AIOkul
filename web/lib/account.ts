// Hesap yardımcıları: profil, yönetici rolü ve iki adımlı doğrulama zorunluluğu.
import { asUser } from "./db";

export const ADMIN_ROLES = ["okul_yoneticisi", "yayin_yoneticisi"];

/** Kişinin platform çalışanı veya kurum yöneticisi olup olmadığı (iki adımlı doğrulama zorunlu). */
export async function needsMfa(uid: string): Promise<boolean> {
  return asUser(uid, async (tx) => {
    const r = await tx.query<{ m: boolean }>(
      `select exists (select 1 from public.platform_staff where user_id = $1)
           or exists (select 1 from public.platform_admins where user_id = $1)
           or exists (select 1 from public.memberships where user_id = $1 and active and role = any($2)) as m`,
      [uid, ADMIN_ROLES],
    );
    return r.rows[0].m;
  });
}

/** Panelden eklenen kullanıcıların profili yoksa ilk girişte açılır. */
export async function ensureProfile(uid: string, name: string) {
  await asUser(uid, (tx) =>
    tx.query("insert into public.profiles (id, full_name, account_type) values ($1, $2, 'veli') on conflict (id) do nothing", [uid, name]),
  );
}
