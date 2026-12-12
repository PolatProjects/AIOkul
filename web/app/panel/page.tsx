import { asUser } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { setAiConsent, setConsent } from "../actions";
import { Header } from "@/components/Header";
import { examKindFor } from "@/lib/curriculum";
import { loadSettings } from "@/lib/student";
import { ExamForm, GuardianCodeForm, InviteButton, JoinForm } from "./forms";
import { headerInfo } from "@/lib/context";

export const dynamic = "force-dynamic";

const ROLE: Record<string, string> = {
  okul_yoneticisi: "Okul yöneticisi",
  ogretmen: "Öğretmen",
  sinif_ogretmeni: "Sınıf öğretmeni",
  rehberlik: "Rehberlik",
  koc: "Koç",
  ogrenci: "Öğrenci",
  veli: "Veli",
  yayin_editoru: "Yayın editörü",
};
const SCOPE: [string, string][] = [
  ["deneme", "Deneme sonuçları"],
  ["konu", "Konu ilerlemesi"],
  ["plan", "Çalışma planı"],
  ["kamera_ozet", "Kamera oturumu özetleri"],
  ["hata", "Hata profili"],
];
const ERR: Record<string, string> = {
  okuma: "Okuma / dikkat", islem: "İşlem", kavram: "Kavram", strateji: "Strateji", zaman: "Zaman", kontrol: "Kontrol etmeme",
};

type Exam = { id: string; student_id: string; kind: string; full_name: string | null; taken_on: string; name: string; net: string; sections: { n: string; net: number }[] };

function localToday() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
const fmtDate = (s: string) => new Date(`${s}T12:00:00`).toLocaleDateString("tr-TR", { day: "numeric", month: "short", year: "numeric" });

export default async function Panel() {
  const uid = await requireUser();
  const data = await asUser(uid, async (tx) => {
    // Sorgular birbirinden bağımsız; aynı anda gönderilir (Supabase'te gidiş-dönüş sayısını azaltır).
    const rows = <R,>(text: string, params: unknown[] = []) => tx.query<R>(text, params).then((r) => r.rows);
    const [meR, adminR, roles, exams, consents, errors, members, children, head, inviteR, guardiansR, attempts, settings] = await Promise.all([
      rows<{ full_name: string }>("select full_name from public.profiles where id = $1", [uid]),
      rows<{ a: boolean }>("select public.is_platform_admin() as a"),
      rows<{ role: string; tenant_id: string; tenant: string; kind: string }>(
        `select m.role, m.tenant_id, t.name as tenant, t.kind from public.memberships m
         join public.tenants t on t.id = m.tenant_id where m.user_id = $1 and m.active order by t.name`,
        [uid],
      ),
      rows<Exam>(
        `select e.id, e.student_id, e.kind, p.full_name, e.taken_on::text, e.name, sum(s.net)::text as net,
                json_agg(json_build_object('n', s.name, 'net', s.net) order by array_position(array['Türkçe','Sosyal Bilimler','Temel Matematik','Matematik','Fen Bilimleri','İnkılap Tarihi','Din Kültürü','İngilizce'], s.name), s.name) as sections
         from public.exams e
         left join public.profiles p on p.id = e.student_id
         join public.exam_sections s on s.exam_id = e.id
         group by e.id, p.full_name order by p.full_name, e.taken_on`,
      ),
      rows<{ tenant_id: string; scope: string; granted: boolean }>("select tenant_id, scope, granted from public.sharing_consents where student_id = $1", [uid]),
      rows<{ error_type: string; c: number }>(
        "select error_type, count(*)::int as c from public.error_events where student_id = $1 group by 1 order by 2 desc",
        [uid],
      ),
      rows<{ tenant: string; full_name: string | null; role: string }>(
        `select t.name as tenant, p.full_name, m.role from public.memberships m
         join public.tenants t on t.id = m.tenant_id left join public.profiles p on p.id = m.user_id
         where m.user_id <> $1 order by t.name, m.role, p.full_name`,
        [uid],
      ),
      rows<{ id: string; full_name: string; ai: boolean; kamera: boolean; kampus: boolean }>(
        `select p.id, p.full_name,
                coalesce((select granted from public.ai_consents c where c.student_id = p.id and c.feature = 'ai_ogretmen'), false) as ai,
                coalesce((select granted from public.ai_consents c where c.student_id = p.id and c.feature = 'kamera'), false) as kamera,
                coalesce((select granted from public.ai_consents c where c.student_id = p.id and c.feature = 'kampus'), false) as kampus
         from public.guardianships g join public.profiles p on p.id = g.student_id
         where g.guardian_id = $1 order by p.full_name`,
        [uid],
      ),
      headerInfo(tx, uid),
      rows<{ code: string; expires_at: string }>(
        "select code, expires_at::text from public.guardian_invites where student_id = $1 and used_by is null and expires_at > now() order by created_at desc limit 1",
        [uid],
      ),
      rows<{ n: number }>("select count(*)::int as n from public.guardianships where student_id = $1", [uid]),
      rows<{ student_id: string; title: string; finished_at: string; correct: number; wrong: number; net: string }>(
        `select a.student_id, coalesce(t.title, 'Test') as title, a.finished_at::text, a.correct, a.wrong, a.net::text
         from public.test_attempts a left join public.tests t on t.id = a.test_id
         where a.finished_at is not null and a.student_id <> $1 order by a.finished_at desc limit 30`,
        [uid],
      ),
      loadSettings(tx, uid),
    ]);
    const me = meR[0];
    const admin = adminR[0].a;
    const tenants = admin
      ? await rows<{ name: string; kind: string; n: number }>(
          `select t.name, t.kind, count(m.id)::int as n from public.tenants t
           left join public.memberships m on m.tenant_id = t.id group by t.id order by t.kind, t.name`,
        )
      : [];
    const invite = inviteR[0];
    const guardians = guardiansR[0].n;
    const grade = settings.grade;
    return { grade, me, admin, roles, exams, consents, errors, members, tenants, children, head, invite, guardians, attempts };
  });

  const isStudent = data.roles.some((r) => r.role === "ogrenci");
  const examKind = examKindFor(data.grade);
  const schools = data.roles.filter((r) => r.role === "ogrenci" && r.kind === "okul");
  const byStudent = new Map<string, Exam[]>();
  for (const e of data.exams) byStudent.set(e.student_id, [...(byStudent.get(e.student_id) ?? []), e]);
  const ownExams = byStudent.get(uid) ?? [];
  const others = [...byStudent.entries()].filter(([id]) => id !== uid);
  const errMax = Math.max(1, ...data.errors.map((e) => e.c));

  const examList = (list: Exam[]) => (
    <>
      <table>
        <thead>
          <tr><th>Tarih</th><th>Deneme</th><th className="n">Net</th></tr>
        </thead>
        <tbody>
          {list.map((e) => (
            <tr key={e.id}>
              <td>{fmtDate(e.taken_on)}</td>
              <td><span className="tag">{e.kind}</span>{e.name || "Deneme"}<div className="muted">{e.sections.map((s) => `${s.n} ${Number(s.net).toFixed(2)}`).join(" · ")}</div></td>
              <td className="n"><b>{Number(e.net).toFixed(2)}</b></td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="bars" aria-label="Net gelişimi">
        {list.map((e) => (
          <div className="bar" key={e.id}>
            <span className="muted">{fmtDate(e.taken_on)}</span>
            <i style={{ width: `${(Number(e.net) / (e.kind === "LGS" ? 90 : 120)) * 100}%` }} />
            <span className="n">{Number(e.net).toFixed(1)}</span>
          </div>
        ))}
      </div>
    </>
  );

  return (
    <>
      <Header head={data.head} active="/panel" />
      <main>
        <div className="wrap">
          <div className="grid">
            {isStudent && (
              <section className="card">
                <h2>Denemelerim</h2>
                {ownExams.length ? examList(ownExams) : <p className="empty">Henüz deneme yok.</p>}
              </section>
            )}
            {isStudent && (
              <section className="card">
                <h2>Yeni deneme</h2>
                {examKind ? (
                  <ExamForm today={localToday()} kind={examKind} />
                ) : (
                  <p className="empty">Deneme takibi 8. sınıftan (LGS) itibaren açılır. Sınıfını Ayarlar sayfasından değiştirebilirsin.</p>
                )}
              </section>
            )}
            {isStudent && (
              <section className="card">
                <h2>Okulum neyi görebilir?</h2>
                {schools.length === 0 && <p className="empty">Bir okula bağlı değilsiniz. Verileriniz yalnızca sizde, velinizde ve koçunuzda.</p>}
                {schools.map((s) => (
                  <div key={s.tenant_id} style={{ marginBottom: 12 }}>
                    <h3>{s.tenant}</h3>
                    {SCOPE.map(([k, label]) => {
                      const on = data.consents.some((c) => c.tenant_id === s.tenant_id && c.scope === k && c.granted);
                      return (
                        <form key={k} action={setConsent} className="consent">
                          <input type="hidden" name="tenant" value={s.tenant_id} />
                          <input type="hidden" name="scope" value={k} />
                          <input type="hidden" name="granted" value={String(!on)} />
                          <span>{label} <span className={on ? "on" : "off"}>{on ? "açık" : "kapalı"}</span></span>
                          <button className="s">{on ? "Kapat" : "Aç"}</button>
                        </form>
                      );
                    })}
                  </div>
                ))}
                <h3 style={{ marginTop: 14 }}>Bir okula katıl</h3>
                <JoinForm />
              </section>
            )}
            {isStudent && (
              <section className="card">
                <h2>Hata profilim <a className="small" href="/gelisim">Ayrıntı →</a></h2>
                {data.errors.length ? (
                  <div className="bars">
                    {data.errors.map((e) => (
                      <div className="bar" key={e.error_type}>
                        <span>{ERR[e.error_type] ?? e.error_type}</span>
                        <i style={{ width: `${(e.c / errMax) * 100}%`, background: "var(--red)" }} />
                        <span className="n">{e.c}</span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="empty">Henüz hata kaydı yok. “Çözümümü göster” sayfasında çözdüğün soruların fotoğrafını gönderdikçe burada birikecek.</p>
                )}
              </section>
            )}

            {isStudent && (
              <section className="card">
                <h2>Velim</h2>
                <p className="muted">
                  {data.guardians > 0
                    ? `${data.guardians} veli hesabı bağlı. Veliler denemelerini, planını ve test sonuçlarını görebilir.`
                    : "Bağlı velin yok. 18 yaşından küçüksen AI öğretmen için velinin izni gerekir."}
                </p>
                {data.invite ? (
                  <p>
                    Velinin kendi hesabıyla girip Panel'de yazacağı kod: <b className="code">{data.invite.code}</b>
                    <span className="muted small"> · 7 gün geçerli</span>
                  </p>
                ) : null}
                <InviteButton again={Boolean(data.invite)} />
              </section>
            )}
            {!isStudent && !data.admin && (
              <section className="card">
                <h2>Çocuğumu bağla</h2>
                <p className="muted">Çocuğunuz kendi hesabında Panel &gt; Velim bölümünden bir kod üretir. O kodu buraya yazın.</p>
                <GuardianCodeForm />
              </section>
            )}
            {data.children.length > 0 && (
              <section className="card">
                <h2>AI ve kampüs izinleri</h2>
                <p className="muted">
                  18 yaşından küçük öğrenciler AI öğretmeni ve kamerayı ancak veli izniyle kullanabilir. Fotoğraflar ve kamera görüntüsü saklanmaz; yalnızca çözüm adımları ve hata türleri kaydedilir.
                </p>
                {data.children.map((c) => (
                  <div key={c.id} style={{ marginBottom: 12 }}>
                    <h3>{c.full_name} <a className="small" href={`/gelisim?s=${c.id}`}>Gelişimini gör →</a></h3>
                    {([["ai_ogretmen", "AI öğretmen ve fotoğrafla çözüm analizi", c.ai], ["kamera", "Canlı kamera oturumları", c.kamera], ["kampus", "Dünya kampüsü (yaşıtlarıyla denetimli soru tartışması ve çalışma odaları)", c.kampus]] as const).map(([k, label, on]) => (
                      <form key={k} action={setAiConsent} className="consent">
                        <input type="hidden" name="student" value={c.id} />
                        <input type="hidden" name="feature" value={k} />
                        <input type="hidden" name="granted" value={String(!on)} />
                        <span>{label} <span className={on ? "on" : "off"}>{on ? "açık" : "kapalı"}</span></span>
                        <button className="s">{on ? "Kapat" : "Aç"}</button>
                      </form>
                    ))}
                  </div>
                ))}
              </section>
            )}

            {(!isStudent || others.length > 0) && (
              <section className="card" style={{ gridColumn: "1 / -1" }}>
                <h2>Görebildiğim öğrenciler</h2>
                <p className="muted">
                  Bu liste tek bir sorguyla geliyor; kimin neyi göreceğine veritabanının yetki kuralları karar veriyor.
                </p>
                {others.length === 0 && (
                  <p className="empty">
                    {data.admin
                      ? "Süper admin öğrencilerin öğrenme verisini görmez."
                      : "Görmeye yetkili olduğunuz bir öğrenci denemesi yok. Öğrenci okulunuza izin vermemiş olabilir."}
                  </p>
                )}
                <div className="grid">
                  {others.map(([id, list]) => (
                    <div key={id} className="card">
                      <h3>{list[0].full_name ?? "Öğrenci"} <a className="small" href={`/gelisim?s=${id}`}>Gelişim →</a></h3>
                      {examList(list)}
                      {data.attempts.filter((a) => a.student_id === id).length > 0 && (
                        <>
                          <h3 style={{ marginTop: 12 }}>Son test sonuçları</h3>
                          <table>
                            <tbody>
                              {data.attempts.filter((a) => a.student_id === id).slice(0, 5).map((a, i) => (
                                <tr key={i}><td>{a.title}</td><td className="n">{a.correct} D · {a.wrong} Y</td><td className="n"><b>{Number(a.net).toFixed(2)}</b></td></tr>
                              ))}
                            </tbody>
                          </table>
                        </>
                      )}
                    </div>
                  ))}
                </div>
              </section>
            )}

            {data.members.length > 0 && (
              <section className="card">
                <h2>Okul üyeleri</h2>
                <table>
                  <tbody>
                    {data.members.map((m, i) => (
                      <tr key={i}><td>{m.full_name ?? "—"}</td><td>{ROLE[m.role] ?? m.role}</td><td className="muted">{m.tenant}</td></tr>
                    ))}
                  </tbody>
                </table>
              </section>
            )}

            {data.admin && (
              <section className="card">
                <h2>Kiracılar</h2>
                <table>
                  <thead><tr><th>Ad</th><th>Tür</th><th className="n">Üye</th></tr></thead>
                  <tbody>
                    {data.tenants.map((t) => (
                      <tr key={t.name}><td>{t.name}</td><td>{t.kind === "okul" ? "Okul" : "Kişisel alan"}</td><td className="n">{t.n}</td></tr>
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
