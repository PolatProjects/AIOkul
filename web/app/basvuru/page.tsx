import { Header } from "@/components/Header";
import { ApplicationForm } from "@/components/OrgForms";
import { asUser } from "@/lib/db";
import { headerInfo } from "@/lib/context";
import { requireUser } from "@/lib/session";

export const dynamic = "force-dynamic";

const STATUS: Record<string, string> = { beklemede: "İnceleniyor", onaylandi: "Onaylandı", reddedildi: "Reddedildi" };

export default async function Basvuru() {
  const uid = await requireUser();
  const d = await asUser(uid, async (tx) => ({
    head: await headerInfo(tx, uid),
    apps: (
      await tx.query<{ id: string; kind: string; name: string; status: string; decision_note: string; created_at: Date }>(
        "select id, kind, name, status, decision_note, created_at from public.tenant_applications where applicant_id = $1 order by created_at desc",
        [uid],
      )
    ).rows,
  }));
  const pending = d.apps.some((a) => a.status === "beklemede");
  return (
    <>
      <Header head={d.head} active="/basvuru" />
      <main>
        <div className="wrap">
          <div className="grid">
            <section className="card">
              <h2>Kurum başvurusu</h2>
              <p className="muted">
                Okullar ve yayınevleri platform ekibinin onayıyla açılır. Onaydan sonra kurum yöneticisi olursun ve
                öğretmen, öğrenci veya yayınevi çalışanlarını davet bağlantısıyla eklersin.
              </p>
              {pending ? <p className="note">Bekleyen bir başvurun var. Sonuçlanınca burada göreceksin.</p> : <ApplicationForm />}
            </section>
            <section className="card">
              <h2>Başvurularım</h2>
              {d.apps.length === 0 ? (
                <p className="empty">Henüz başvuru yok.</p>
              ) : (
                <table>
                  <thead><tr><th>Kurum</th><th>Durum</th></tr></thead>
                  <tbody>
                    {d.apps.map((a) => (
                      <tr key={a.id}>
                        <td><span className="tag">{a.kind === "okul" ? "Okul" : "Yayınevi"}</span>{a.name}<div className="muted small">{new Date(a.created_at).toLocaleDateString("tr-TR")}</div></td>
                        <td>{STATUS[a.status]}{a.decision_note && <div className="muted small">{a.decision_note}</div>}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </section>
          </div>
        </div>
      </main>
    </>
  );
}
