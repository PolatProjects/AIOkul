import { redirect } from "next/navigation";
import { Header } from "@/components/Header";
import { InviteForm } from "@/components/OrgForms";
import { asUser } from "@/lib/db";
import { headerInfo } from "@/lib/context";
import { requireUser } from "@/lib/session";
import { AUDIT_LABEL, STAFF_LABEL } from "@/lib/roles";
import { decideApplication, removeStaff, revokeInvitation, setTenantStatus } from "../account-actions";

export const dynamic = "force-dynamic";

const KIND: Record<string, string> = { okul: "Okul", yayinevi: "Yayınevi", kisisel: "Kişisel" };
const TSTATUS: Record<string, string> = { aktif: "Aktif", askida: "Askıda", kapali: "Kapalı" };

export default async function Admin() {
  const uid = await requireUser();
  const d = await asUser(uid, async (tx) => {
    const head = await headerInfo(tx, uid);
    const apps = (
      await tx.query<{ id: string; kind: string; name: string; city: string; official_code: string; phone: string; note: string; status: string; decision_note: string; applicant: string | null; created_at: Date }>(
        `select a.id, a.kind, a.name, a.city, a.official_code, a.phone, a.note, a.status, a.decision_note, p.full_name as applicant, a.created_at
         from public.tenant_applications a left join public.profiles p on p.id = a.applicant_id
         order by (a.status = 'beklemede') desc, a.created_at desc limit 50`,
      )
    ).rows;
    const tenants = (
      await tx.query<{ id: string; name: string; kind: string; status: string; n: number }>(
        `select t.id, t.name, t.kind, t.status, (select count(*) from public.memberships m where m.tenant_id = t.id)::int as n
         from public.tenants t where t.kind <> 'kisisel' order by t.kind, t.name`,
      )
    ).rows;
    const staff = (
      await tx.query<{ user_id: string; role: string; name: string | null }>(
        `select s.user_id, s.role, p.full_name as name from public.platform_staff s left join public.profiles p on p.id = s.user_id order by s.role, p.full_name`,
      )
    ).rows;
    const invites = (
      await tx.query<{ id: string; staff_role: string; email: string | null }>(
        "select id, staff_role, email from public.invitations where tenant_id is null and used_at is null and not revoked and expires_at > now() order by created_at desc",
      )
    ).rows;
    const audit = (
      await tx.query<{ id: string; at: Date; action: string; actor: string | null; tenant: string | null }>(
        `select a.id::text, a.at, a.action, p.full_name as actor, t.name as tenant from public.audit_log a
         left join public.profiles p on p.id = a.actor left join public.tenants t on t.id = a.tenant_id order by a.at desc limit 40`,
      )
    ).rows;
    return { head, apps, tenants, staff, invites, audit };
  });
  if (!d.head.admin && !d.head.staff) redirect("/panel");
  const sa = d.head.admin;
  const staffRoles = Object.entries(STAFF_LABEL) as [string, string][];
  return (
    <>
      <Header head={d.head} active="/admin" />
      <main>
        <div className="wrap">
          <div className="grid">
            <section className="card">
              <h2>Kurum başvuruları</h2>
              {!sa && <p className="muted small">Görüntüleme yetkin var; onay ve ret yalnızca süper admindedir.</p>}
              {d.apps.length === 0 ? (
                <p className="empty">Başvuru yok.</p>
              ) : (
                d.apps.map((a) => (
                  <div key={a.id} className="note" style={{ marginBottom: 10 }}>
                    <b>{a.name}</b> <span className="tag">{KIND[a.kind]}</span>
                    <div className="muted small">
                      {a.applicant ?? "?"} · {a.city || "şehir yok"} · {a.kind === "okul" ? "MEB kodu" : "Vergi no"}: {a.official_code || "-"} · {a.phone || "-"} ·{" "}
                      {new Date(a.created_at).toLocaleDateString("tr-TR")}
                    </div>
                    {a.note && <p className="small">{a.note}</p>}
                    {a.status === "beklemede" && sa ? (
                      <form action={decideApplication} className="row" style={{ marginTop: 6 }}>
                        <input type="hidden" name="id" value={a.id} />
                        <input name="not" placeholder="Not (isteğe bağlı)" maxLength={500} style={{ flex: 1 }} />
                        <button className="p" name="karar" value="onay">Onayla</button>
                        <button name="karar" value="ret">Reddet</button>
                      </form>
                    ) : (
                      <p className="small">{a.status === "beklemede" ? "İnceleniyor" : a.status === "onaylandi" ? "Onaylandı" : "Reddedildi"}{a.decision_note && ` · ${a.decision_note}`}</p>
                    )}
                  </div>
                ))
              )}
            </section>
            <section className="card">
              <h2>Kurumlar</h2>
              {d.tenants.length === 0 ? (
                <p className="empty">Henüz kurum yok.</p>
              ) : (
                <table>
                  <thead><tr><th>Kurum</th><th className="n">Üye</th><th>Durum</th></tr></thead>
                  <tbody>
                    {d.tenants.map((t) => (
                      <tr key={t.id}>
                        <td><span className="tag">{KIND[t.kind]}</span>{t.name}</td>
                        <td className="n">{t.n}</td>
                        <td>
                          {sa ? (
                            <form action={setTenantStatus} className="row">
                              <input type="hidden" name="id" value={t.id} />
                              <select name="durum" defaultValue={t.status}>
                                {Object.entries(TSTATUS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                              </select>
                              <button className="s">Kaydet</button>
                            </form>
                          ) : (
                            TSTATUS[t.status]
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </section>
            <section className="card">
              <h2>Platform ekibi</h2>
              <table>
                <tbody>
                  {d.staff.map((s) => (
                    <tr key={s.user_id}>
                      <td>{s.name || "İsimsiz"}</td>
                      <td>{STAFF_LABEL[s.role]}</td>
                      <td>
                        {sa && s.user_id !== uid && (
                          <form action={removeStaff}>
                            <input type="hidden" name="id" value={s.user_id} />
                            <button className="s">Kaldır</button>
                          </form>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {sa && (
                <>
                  <h3 style={{ marginTop: 14 }}>Çalışan davet et</h3>
                  <p className="muted small">Platform ekibine yalnızca süper admin davet edebilir. Ekip üyeleri girişte iki adımlı doğrulama kullanmak zorundadır.</p>
                  <InviteForm tenant={null} roles={staffRoles} emailRequired />
                  {d.invites.length > 0 && (
                    <table style={{ marginTop: 10 }}>
                      <tbody>
                        {d.invites.map((i) => (
                          <tr key={i.id}>
                            <td>{STAFF_LABEL[i.staff_role]}<div className="muted small">{i.email ?? "Herkese açık bağlantı"}</div></td>
                            <td>
                              <form action={revokeInvitation}>
                                <input type="hidden" name="id" value={i.id} />
                                <button className="s">İptal et</button>
                              </form>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </>
              )}
            </section>
            {sa && (
              <section className="card">
                <h2>İşlem kaydı</h2>
                <table>
                  <tbody>
                    {d.audit.map((a) => (
                      <tr key={a.id}>
                        <td className="muted small">{new Date(a.at).toLocaleString("tr-TR")}</td>
                        <td>{AUDIT_LABEL[a.action] ?? a.action}<div className="muted small">{a.actor ?? "Sistem"}{a.tenant && ` · ${a.tenant}`}</div></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </section>
            )}
          </div>
        </div>
      </main>
    </>
  );
}
