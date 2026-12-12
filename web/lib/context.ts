import type { Transaction } from "@electric-sql/pglite";

const ROLE: Record<string, string> = {
  okul_yoneticisi: "Okul yöneticisi", ogretmen: "Öğretmen", sinif_ogretmeni: "Sınıf öğretmeni",
  rehberlik: "Rehberlik", koc: "Koç", ogrenci: "Öğrenci", veli: "Veli", yayin_editoru: "Yayın editörü",
};

const STUDENT_NAV: [string, string][] = [
  ["/bugun", "Bugün"],
  ["/panel", "Panel"],
  ["/plan", "Haftalık plan"],
  ["/konular", "Konular"],
  ["/testler", "Testler"],
  ["/ogretmen", "AI öğretmenlerim"],
  ["/kamera", "Canlı kamera"],
  ["/cozum", "Çözümümü göster"],
  ["/ozel-ders", "Özel ders"],
  ["/ayarlar", "Ayarlar"],
  ["/yapay-zeka", "AI anahtarı"],
];

export type HeadInfo = Awaited<ReturnType<typeof headerInfo>>;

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
  const teacher = (
    await tx.query<{ t: boolean }>("select exists (select 1 from public.teacher_profiles where user_id = $1) as t", [uid])
  ).rows[0].t;
  const student = roles.some((r) => r.role === "ogrenci");
  const bank = roles.some((r) => ["okul_yoneticisi", "ogretmen", "sinif_ogretmeni", "yayin_editoru"].includes(r.role));
  const sub = admin
    ? "Süper admin"
    : [
        ...roles.map((r) => `${ROLE[r.role] ?? r.role} · ${r.kind === "kisisel" ? "Kişisel alan" : r.tenant}`),
        ...(teacher ? ["Bağımsız öğretmen"] : []),
      ].join("  ·  ") || "Veli veya koç olarak bağlı";
  const nav: [string, string][] = student
    ? STUDENT_NAV
    : [
        ["/panel", "Panel"],
        ...(bank || teacher ? ([["/banka", "Soru bankası ve testler"]] as [string, string][]) : []),
        ...(admin ? [] : ([["/ogretmenlik", "Özel ders ver"]] as [string, string][])),
        ["/yapay-zeka", "AI anahtarı ve kullanım"],
      ];
  return { name: me?.full_name ?? "AIOkul", sub, student, bank, teacher, admin, nav };
}
