import { redirect } from "next/navigation";
import { Header } from "@/components/Header";
import { InviteForm } from "@/components/OrgForms";
import { asUser } from "@/lib/db";
import { headerInfo } from "@/lib/context";
import { requireUser } from "@/lib/session";
import { AUDIT_LABEL, INVITE_ROLES, ROLE_LABEL } from "@/lib/roles";
import { revokeInvitation, setMemberActive } from "../account-actions";

export const dynamic = "force-dynamic";

type Tenant = { id: string; name: string; kind: string; join_code: string | null; status: string; my_role: string };

export default async function Yonetim({ searchParams }: { searchParams: Promise<{ k?: string }> }) {
  const uid = await requireUser();
  const { k } = await searchParams;
  const d = await asUser(uid, async (tx) => {
    const head = await headerInfo(tx, uid);
    const tenants = (
      await tx.query<Tenant>(
        `select t.id, t.name, t.kind, t.join_code, t.status, m.role as my_role from public.memberships m
         join public.tenants t on t.id = m.tenant_id
         where m.user_id = $1 and m.active and m.role in ('okul_yoneticisi', 'yayin_yoneticisi', 'yayin_satis') order by t.name`,
        [uid],
      )
    ).rows;
    const t = tenants.find((x) => x.id === k) ?? tenants[0];
    if (!t) return { head, tenants, t: null };
    const admin = t.my_role !== "yayin_satis";
    const members = admin
      ? (
          await tx.query<{ id: string; user_id: string; name: string | null; role: string; active: boolean }>(
            `select m.id, m.user_id, p.full_name as name, m.role, m.active from public.memberships m
             left join public.profiles p on p.id = m.user_id where m.tenant_id = $1 order by m.role, p.full_name`,
            [t.id],
          )
        ).rows
      : [];
    const invites = admin
      ? (
          await tx.query<{ id: string; role: string; email: string | null; expires_at: Date; used_at: Date | null; revoked: boolean; used_name: string | null }>(
            `select i.id, i.role, i.email, i.expires_at, i.used_at, i.revoked, p.full_name as used_name from public.invitations i
             left join public.profiles p on p.id = i.used_by where i.tenant_id = $1 order by i.created_at desc limit 50`,
            [t.id],
          )
        ).rows
      : [];
    const audit = admin
      ? (
          await tx.query<{ id: string; at: Date; action: string; actor: string | null; detail: Record<string, unknown> }>(
            `select a.id::text, a.at, a.action, p.full_name as actor, a.detail from public.audit_log a
             left join public.profiles p on p.id = a.actor where a.tenant_id = $1 order by a.at desc limit 30`,
            [t.id],
          )
        ).rows
      : [];
    const sales =
      t.kind === "yayinevi"
        ? (
            await tx.query<{ id: string; title: string; n: number; total: number }>(
              `select x.id, x.title, s.n::int as n, s.total_kurus::int as total from public.tests x
               cross join lateral public.test_sales(x.id) s where x.tenant_id = $1 order by s.total_kurus desc`,
              [t.id],
            )
          ).rows
        : [];
    return { head, tenants, t, admin, members, invites, audit, sales };
  });
  if (!d.tenants.length) redirect("/panel");
  const t = d.t!;
  const roles = (INVITE_ROLES[t.kind] ?? []).map((r) => [r, ROLE_LABEL[r] ?? r] as [string, string]);
  const tl = (k: number) => (k / 100).toLocaleString("tr-TR", { style: "currency", currency: "TRY" });
  const now = Date.now();
  return (
    <>
      <Header head={d.head} active="/yonetim" />
      <main>
        <div className="wrap">
          {d.tenants.length > 1 && (
            <form className="row" style={{ marginBottom: 12 }}>
              <select name="k" defaultValue={t.id}>
                {d.tenants.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
              </select>
              <button>Seç</button>
            </form>
          )}
          <div className="grid">
            <section className="card">
              <h2>{t.name}</h2>
              <p className="muted">
                {t.kind === "okul" ? "Okul" : "Yayınevi"} · Rolün: {ROLE_LABEL[t.my_role]} · Durum: {t.status === "aktif" ? "Aktif" : t.status === "askida" ? "Askıda" : "Kapalı"}
              </p>
              {t.join_code && (
                <p>Öğrencilerin kendi hesaplarından okula katılma kodu: <b className="tag">{t.join_code}</b></p>
              )}
            </section>
            {d.admin && (
              <section className="card">
                <h2>Davet et</h2>
                <p className="muted small">Bağlantı 7 gün geçerli ve tek kullanımlıktır. Okula ve yayınevine kimse kendiliğinden yönetici olarak katılamaz.</p>
                <InviteForm tenant={t.id} roles={roles} />
              </section>
            )}
            {d.admin && (
              <section className="card">
                <h2>Üyeler</h2>
                <table>
                  <thead><tr><th>Kişi</th><th>Rol</th><th></th></tr></thead>
                  <tbody>
                    {d.members!.map((m) => (
                      <tr key={m.id}>
                        <td>{m.name || "İsimsiz"}{!m.active && <span className="tag">Pasif</span>}</td>
                        <td>{ROLE_LABEL[m.role] ?? m.role}</td>
                        <td>
                          {m.user_id !== uid && (
                            <form action={setMemberActive}>
                              <input type="hidden" name="id" value={m.id} />
                              <input type="hidden" name="aktif" value={String(!m.active)} />
                              <button className="s">{m.active ? "Pasifleştir" : "Etkinleştir"}</button>
                            </form>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </section>
            )}
            {d.admin && (
              <section className="card">
                <h2>Davetler</h2>
                {d.invites!.length === 0 ? (
                  <p className="empty">Henüz davet yok.</p>
                ) : (
                  <table>
                    <tbody>
                      {d.invites!.map((i) => {
                        const state = i.revoked ? "İptal" : i.used_at ? `Kabul etti: ${i.used_name ?? ""}` : new Date(i.expires_at).getTime() < now ? "Süresi doldu" : "Bekliyor";
                        return (
                          <tr key={i.id}>
                            <td>{ROLE_LABEL[i.role] ?? i.role}<div className="muted small">{i.email ?? "Herkese açık bağlantı"}</div></td>
                            <td>{state}</td>
                            <td>
                              {state === "Bekliyor" && (
                                <form action={revokeInvitation}>
                                  <input type="hidden" name="id" value={i.id} />
                                  <button className="s">İptal et</button>
                                </form>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                )}
              </section>
            )}
            {t.kind === "yayinevi" && (
              <section className="card">
                <h2>Satışlar</h2>
                {d.sales!.length === 0 ? (
                  <p className="empty">Henüz satışta test yok.</p>
                ) : (
                  <table>
                    <thead><tr><th>Test</th><th className="n">Adet</th><th className="n">Net gelir</th></tr></thead>
                    <tbody>
                      {d.sales!.map((s) => (
                        <tr key={s.id}><td>{s.title}</td><td className="n">{s.n}</td><td className="n">{tl(s.total)}</td></tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </section>
            )}
            {d.admin && (
              <section className="card">
                <h2>İşlem kaydı</h2>
                {d.audit!.length === 0 ? (
                  <p className="empty">Kayıt yok.</p>
                ) : (
                  <table>
                    <tbody>
                      {d.audit!.map((a) => (
                        <tr key={a.id}>
                          <td className="muted small">{new Date(a.at).toLocaleString("tr-TR")}</td>
                          <td>{AUDIT_LABEL[a.action] ?? a.action}<div className="muted small">{a.actor ?? "Sistem"}</div></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </section>
            )}
          </div>
        </div>
      </main>
    </>
  );
}
