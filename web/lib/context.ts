import type { Tx } from "@/lib/db";

import { ROLE_LABEL as ROLE, STAFF_LABEL } from "./roles";
import { SUPABASE } from "./mode";

const STUDENT_NAV: [string, string][] = [
  ["/bugun", "Bugün"],
  ["/okul", "Okul günüm"],
  ["/kampus", "Dünya kampüsü"],
  ["/panel", "Panel"],
  ["/gelisim", "Gelişimim"],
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

export async function headerInfo(tx: Tx, uid: string) {
  // Bağımsız sorgular aynı anda gönderilir (Supabase'te tek gidiş-dönüşte biter).
  const [meR, adminR, rolesR, teacherR, staffR] = await Promise.all([
    tx.query<{ full_name: string }>("select full_name from public.profiles where id = $1", [uid]),
    tx.query<{ a: boolean }>("select public.is_platform_admin() as a"),
    tx.query<{ role: string; tenant: string; kind: string }>(
      `select m.role, t.name as tenant, t.kind from public.memberships m
       join public.tenants t on t.id = m.tenant_id where m.user_id = $1 and m.active order by t.kind desc, t.name`,
      [uid],
    ),
    tx.query<{ t: boolean }>("select exists (select 1 from public.teacher_profiles where user_id = $1) as t", [uid]),
    tx.query<{ role: string }>("select role from public.platform_staff where user_id = $1", [uid]),
  ]);
  const me = meR.rows[0];
  const admin = adminR.rows[0].a;
  const roles = rolesR.rows;
  const teacher = teacherR.rows[0].t;
  const staff = staffR.rows[0]?.role ?? null;
  const student = roles.some((r) => r.role === "ogrenci");
  const bank = roles.some((r) => ["okul_yoneticisi", "ogretmen", "sinif_ogretmeni", "yayin_yoneticisi", "yayin_editoru"].includes(r.role));
  const tenantAdmin = roles.some((r) => ["okul_yoneticisi", "yayin_yoneticisi", "yayin_satis"].includes(r.role));
  const sub = admin || staff
    ? `Platform · ${STAFF_LABEL[staff ?? "superadmin"]}`
    : [
        ...roles.map((r) => `${ROLE[r.role] ?? r.role} · ${r.kind === "kisisel" ? "Kişisel alan" : r.tenant}`),
        ...(teacher ? ["Bağımsız öğretmen"] : []),
      ].join("  ·  ") || "Veli veya koç olarak bağlı";
  const extra: [string, string][] = [
    ...(tenantAdmin ? ([["/yonetim", "Kurum yönetimi"]] as [string, string][]) : []),
    ...(admin || staff ? ([["/admin", "Platform yönetimi"]] as [string, string][]) : []),
    ...(admin || staff === "icerik" || roles.some((r) => ["ogretmen", "sinif_ogretmeni", "okul_yoneticisi"].includes(r.role) && r.kind === "okul")
      ? ([["/ders-onay", "Ders anlatımları"]] as [string, string][])
      : []),
    ...(SUPABASE ? ([["/hesap", "Hesabım"]] as [string, string][]) : []),
  ];
  const nav: [string, string][] = student
    ? [...STUDENT_NAV, ...extra]
    : [
        ["/panel", "Panel"],
        ...(admin || staff ? [] : ([["/gelisim", "Öğrenci gelişimi"]] as [string, string][])),
        ...(admin || staff || teacher ? ([["/kampus", "Dünya kampüsü"]] as [string, string][]) : []),
        ...(bank || teacher ? ([["/banka", "Soru bankası ve testler"]] as [string, string][]) : []),
        ...(admin || staff ? [] : ([["/ogretmenlik", "Özel ders ver"]] as [string, string][])),
        ["/yapay-zeka", "AI anahtarı ve kullanım"],
        ...extra,
      ];
  return { name: me?.full_name || "AIOkul", sub, student, bank, teacher, admin, staff, tenantAdmin, nav, supabase: SUPABASE };
}
