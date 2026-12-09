import type { Transaction } from "@electric-sql/pglite";

const ROLE: Record<string, string> = {
  okul_yoneticisi: "Okul yöneticisi", ogretmen: "Öğretmen", sinif_ogretmeni: "Sınıf öğretmeni",
  rehberlik: "Rehberlik", koc: "Koç", ogrenci: "Öğrenci", veli: "Veli",
};

export async function headerInfo(tx: Transaction, uid: string) {
  const me = (await tx.query<{ full_name: string }>("select full_name from public.profiles where id = $1", [uid])).rows[0];
  const admin = (await tx.query<{ a: boolean }>("select public.is_platform_admin() as a")).rows[0].a;
  const roles = (
    await tx.query<{ role: string; tenant: string; kind: string }>(
      `select m.role, t.name as tenant, t.kind from public.memberships m
       join public.tenants t on t.id = m.tenant_id where m.user_id = $1 and m.active order by t.kind desc, t.name`,
      [uid],
    )
  ).rows;
  const sub = admin
    ? "Süper admin"
    : roles.map((r) => `${ROLE[r.role] ?? r.role} · ${r.kind === "kisisel" ? "Kişisel alan" : r.tenant}`).join("  ·  ") ||
      "Veli veya koç olarak bağlı";
  return { name: me?.full_name ?? "AIOkul", sub, student: roles.some((r) => r.role === "ogrenci") };
}
