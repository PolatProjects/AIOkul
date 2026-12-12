// Öğrencinin kamera ve fotoğraf çözümlerinden çıkan gelişim tablosu: hata türleri, eğilim, takıldığı konular, son oturumlar.
// Öğrenci kendisininkini; veli, koç ve izin verilmiş okul rolleri öğrencininkini görür. Kimin neyi göreceğine RLS karar verir.
import Link from "next/link";
import { Header } from "@/components/Header";
import { asUser } from "@/lib/db";
import { headerInfo } from "@/lib/context";
import { requireUser } from "@/lib/session";
import { ERROR_LABEL } from "@/lib/ai";
import { subjectName } from "@/lib/curriculum";
import { dt } from "@/lib/money";

export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Hata türüne göre ne yapılabilir: öğrenciye ve yetişkine (veli/öğretmen/koç) ayrı dille.
const ADVICE: Record<string, { self: string; adult: string }> = {
  okuma: {
    self: "Soruya başlamadan önce soru kökünün altını çiz; özellikle “değildir, yanlıştır, en az” gibi kelimeleri işaretle.",
    adult: "Soruyu çözmeden önce kendi cümleleriyle ne istendiğini söylemesini isteyin. Olumsuz soru köklerine dikkat çekin.",
  },
  islem: {
    self: "Her satırı bir öncekinin altına düzenli yaz; işaret ve birim değişen yerde dur ve bir kez daha bak.",
    adult: "Hız yerine düzene odaklanın: kısa, düzenli işlem alıştırmaları (günde 10 dakika) işlem hatalarını hızla azaltır.",
  },
  kavram: {
    self: "Bu konunun kuralını kendi cümlelerinle yaz ve bir örnekle dene. AI öğretmenle konuyu baştan çalışmak iyi gelir.",
    adult: "Bu hata ezber değil anlama eksiği. Konuyu tahtalı dersle baştan dinlemesini ve size anlatmasını isteyin.",
  },
  strateji: {
    self: "Çözmeye başlamadan önce 20 saniye düşün: hangi yol en kısa? Çözdükten sonra başka bir yolu da dene.",
    adult: "Farklı çözüm yollarını konuşun; “başka nasıl çözülürdü?” sorusu strateji seçimini geliştirir.",
  },
  zaman: {
    self: "Bir soruda 2-3 dakikayı geçince işaretleyip geç; sonra dön.",
    adult: "Süre tutarak kısa deneme setleri çözmesi, takıldığı soruyu bırakmayı öğrenmesine yardım eder.",
  },
  kontrol: {
    self: "Son adımda sonucu soruya geri koy ya da tersinden kontrol et; 15 saniye yeter.",
    adult: "Her sorunun sonunda “nasıl kontrol ettin?” diye sorun; kontrol alışkanlığı birkaç haftada oturur.",
  },
};

type Session = { id: string; source: string; subject_id: string | null; topic: string | null; started_at: string; mins: number | null; summary: string | null; steps: number; wrong: number };
type Step = { session_id: string; idx: number; text: string; correct: boolean | null; ai_comment: string | null; error_type: string | null };

export default async function Gelisim({ searchParams }: { searchParams: Promise<{ s?: string }> }) {
  const uid = await requireUser();
  const sp = await searchParams;
  const d = await asUser(uid, async (tx) => {
    const rows = <R,>(text: string, params: unknown[] = []) => tx.query<R>(text, params).then((r) => r.rows);
    const [head, students] = await Promise.all([
      headerInfo(tx, uid),
      // Görebildiğim öğrenciler: profil RLS'i ve can_view_student birlikte süzer.
      rows<{ id: string; full_name: string }>(
        `select p.id, p.full_name from public.profiles p
         where p.id <> $1 and (public.can_view_student(p.id, 'hata') or public.can_view_student(p.id, 'kamera_ozet'))
         order by p.full_name`,
        [uid],
      ),
    ]);
    const target = sp.s && UUID.test(sp.s) ? sp.s : head.student ? uid : null;
    if (!target) return { head, students, target: null };
    const [permR, nameR] = await Promise.all([
      rows<{ h: boolean; k: boolean; c: boolean }>(
        "select public.can_view_student($1, 'hata') as h, public.can_view_student($1, 'kamera_ozet') as k, public.can_view_student($1, 'konu') as c",
        [target],
      ),
      rows<{ full_name: string }>("select full_name from public.profiles where id = $1", [target]),
    ]);
    const perm = permR[0];
    if (!perm.h && !perm.k) return { head, students, target, perm, name: nameR[0]?.full_name ?? null };
    const [types, where, sessions, steps, notes] = await Promise.all([
      rows<{ error_type: string; c: number; recent: number; before: number }>(
        `select error_type, count(*)::int as c,
                count(*) filter (where created_at > now() - interval '21 days')::int as recent,
                count(*) filter (where created_at <= now() - interval '21 days' and created_at > now() - interval '42 days')::int as before
         from public.error_events where student_id = $1 group by 1 order by 2 desc`,
        [target],
      ),
      rows<{ subject_id: string | null; topic: string | null; error_type: string; c: number }>(
        `select subject_id, topic, error_type, count(*)::int as c from public.error_events
         where student_id = $1 group by 1, 2, 3 order by 4 desc, 2 limit 6`,
        [target],
      ),
      rows<Session>(
        `select s.id, s.source, s.subject_id, s.topic, s.started_at::text,
                round(extract(epoch from (s.ended_at - s.started_at)) / 60)::int as mins, s.summary,
                (select count(*)::int from public.solve_steps t where t.session_id = s.id) as steps,
                (select count(*)::int from public.solve_steps t where t.session_id = s.id and t.correct = false) as wrong
         from public.solve_sessions s where s.student_id = $1 and s.ended_at is not null
         order by s.started_at desc limit 12`,
        [target],
      ),
      rows<Step>(
        `select t.session_id, t.idx, t.text, t.correct, t.ai_comment,
                (select e.error_type from public.error_events e where e.step_id = t.id limit 1) as error_type
         from public.solve_steps t join public.solve_sessions s on s.id = t.session_id
         where s.student_id = $1 order by t.session_id, t.idx`,
        [target],
      ),
      perm.c
        ? rows<{ subject_id: string; topic: string; ai_status: string; ai_note: string | null }>(
            `select subject_id, topic, ai_status, ai_note from public.topic_progress
             where student_id = $1 and ai_note is not null and ai_note <> '' order by ai_updated_at desc nulls last limit 6`,
            [target],
          )
        : Promise.resolve([]),
    ]);
    return { head, students, target, perm, name: nameR[0]?.full_name ?? null, types, where, sessions, steps, notes };
  });

  const self = d.target === uid;
  const others = d.students;

  const picker =
    others.length > 0 ? (
      <div className="row small" style={{ marginBottom: 14, flexWrap: "wrap" }}>
        {d.head.student && (
          <Link className={`tag${self ? " big" : ""}`} href="/gelisim">Ben</Link>
        )}
        {others.map((s) => (
          <Link key={s.id} className={`tag${d.target === s.id ? " big" : ""}`} href={`/gelisim?s=${s.id}`}>{s.full_name}</Link>
        ))}
      </div>
    ) : null;

  let body: React.ReactNode;
  if (!d.target) {
    body = (
      <section className="card">
        <h2>Öğrenci gelişimi</h2>
        {others.length ? (
          <p className="muted">Bir öğrenci seçin. Kamera ve fotoğrafla çözdüğü soruların özeti, hata türleri ve takıldığı konular burada görünür.</p>
        ) : (
          <p className="empty">
            Gelişimini görebildiğiniz bir öğrenci yok. Veliyseniz Panel&apos;de çocuğunuzun verdiği kodla bağlanın. Okul öğretmeniyseniz öğrencinin
            “Kamera oturumu özetleri” ya da “Hata profili” paylaşımını açması gerekir.
          </p>
        )}
      </section>
    );
  } else if (!("types" in d) || !d.types) {
    body = (
      <section className="card">
        <h2>{d.name ?? "Öğrenci"}</h2>
        <p className="empty">
          Bu öğrencinin hata profilini ve kamera özetlerini görme izniniz yok. Okul rolleri için öğrencinin Panel &gt; “Okulum neyi görebilir?” bölümünden
          izin vermesi gerekir.
        </p>
      </section>
    );
  } else {
    const { types, where, sessions, steps, notes, perm } = d;
    const total = types.reduce((a, t) => a + t.c, 0);
    const max = Math.max(1, ...types.map((t) => t.c));
    const allSteps = sessions.reduce((a, s) => a + s.steps, 0);
    const wrongSteps = sessions.reduce((a, s) => a + s.wrong, 0);
    const minutes = sessions.reduce((a, s) => a + (s.mins ?? 0), 0);
    const recent = types.reduce((a, t) => a + t.recent, 0);
    const before = types.reduce((a, t) => a + t.before, 0);
    const top = types.slice(0, 2);
    const who = self ? "Sen" : (d.name ?? "Öğrenci");

    body = (
      <>
        <h1 style={{ marginTop: 0 }}>{self ? "Gelişimim" : `${d.name ?? "Öğrenci"}: gelişim`}</h1>
        <p className="muted">Kamera ve fotoğrafla çözülen sorulardan çıkar. Görüntü saklanmaz; yalnızca adımlar, AI yorumu ve hata türü kaydedilir.</p>
        <div className="stats">
          <div className="stat"><b>{sessions.length}</b><span>çözüm oturumu</span></div>
          <div className="stat"><b>{minutes} dk</b><span>çözüm süresi</span></div>
          <div className="stat"><b>%{allSteps ? Math.round(((allSteps - wrongSteps) / allSteps) * 100) : 0}</b><span>doğru adım</span></div>
          <div className="stat">
            <b>{recent}</b>
            <span>
              hata, son 3 hafta
              {before > 0 && (recent < before ? <em className="on"> ↓ önceki 3 haftada {before}</em> : recent > before ? <em className="off"> ↑ önceki 3 haftada {before}</em> : null)}
            </span>
          </div>
        </div>

        <div className="grid">
          {perm.h && (
            <section className="card">
              <h2>Hata türleri</h2>
              {total ? (
                <div className="bars">
                  {types.map((t) => (
                    <div className="bar wide" key={t.error_type}>
                      <span>{ERROR_LABEL[t.error_type] ?? t.error_type}</span>
                      <i style={{ width: `${(t.c / max) * 100}%`, background: "var(--red)" }} />
                      <span className="n">
                        {t.c}
                        {t.before > 0 && t.recent < t.before && <span className="on" title="Son 3 haftada azaldı"> ↓</span>}
                        {t.recent > t.before && t.recent > 0 && <span className="off" title="Son 3 haftada arttı"> ↑</span>}
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="empty">Henüz hata kaydı yok.</p>
              )}
            </section>
          )}

          {perm.h && where.length > 0 && (
            <section className="card">
              <h2>Nerede takılıyor?</h2>
              <table>
                <tbody>
                  {where.map((w, i) => (
                    <tr key={i}>
                      <td>
                        {w.topic ?? "Konu belirtilmemiş"}
                        <div className="muted small">{w.subject_id ? subjectName(w.subject_id) : ""}</div>
                      </td>
                      <td><span className="tag">{ERROR_LABEL[w.error_type] ?? w.error_type}</span></td>
                      <td className="n">{w.c}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          )}

          {perm.h && top.length > 0 && (
            <section className="card">
              <h2>{self ? "Sana önerim" : "Ne yapabilirsiniz?"}</h2>
              {top.map((t) => (
                <div key={t.error_type} style={{ marginBottom: 10 }}>
                  <h3 style={{ margin: "0 0 4px" }}>{ERROR_LABEL[t.error_type] ?? t.error_type}</h3>
                  <p style={{ margin: 0 }}>{self ? ADVICE[t.error_type]?.self : ADVICE[t.error_type]?.adult}</p>
                </div>
              ))}
              {self && (
                <p className="small" style={{ marginTop: 8 }}>
                  <Link href="/konular">Konular</Link> sayfasından takıldığın konuyu AI öğretmenle tahtalı ders olarak çalışabilirsin.
                </p>
              )}
            </section>
          )}

          {notes.length > 0 && (
            <section className="card">
              <h2>AI öğretmenin notları</h2>
              {notes.map((n, i) => (
                <p key={i} style={{ margin: "0 0 8px" }}>
                  <b>{n.topic}</b> <span className={`tag ai-${n.ai_status}`}>{n.ai_status === "bitti" ? "öğrendi" : n.ai_status === "tekrar" ? "tekrar" : "çalışıyor"}</span>
                  <br />
                  <span className="muted small">{subjectName(n.subject_id)}</span> · {n.ai_note}
                </p>
              ))}
            </section>
          )}
        </div>

        {perm.k && (
          <section className="card" style={{ marginTop: 16 }}>
            <h2>Son çözüm oturumları</h2>
            {sessions.length === 0 && <p className="empty">{who} henüz kamerayla ya da fotoğrafla soru çözmedi.</p>}
            {sessions.map((s) => {
              const st = steps.filter((x) => x.session_id === s.id);
              return (
                <details key={s.id} className="session">
                  <summary>
                    <span className="tag">{s.source === "kamera" ? "Kamera" : "Fotoğraf"}</span>
                    <b>{s.topic ?? "Soru"}</b>
                    <span className="muted small"> · {s.subject_id ? subjectName(s.subject_id) : ""} · {dt(s.started_at)}{s.mins ? ` · ${s.mins} dk` : ""}</span>
                    <span className={s.wrong ? "off" : "on"} style={{ marginLeft: 8 }}>{s.steps - s.wrong}/{s.steps} adım doğru</span>
                  </summary>
                  {s.summary && <p>{s.summary}</p>}
                  {st.length > 0 && (
                    <ol className="steps">
                      {st.map((x) => (
                        <li key={x.idx} className={x.correct === false ? "bad" : "good"}>
                          <span>{x.correct === false ? "✗" : "✓"} {x.text}</span>
                          {x.error_type && <span className="tag">{ERROR_LABEL[x.error_type] ?? x.error_type}</span>}
                          {x.ai_comment && <div className="muted small">{x.ai_comment}</div>}
                        </li>
                      ))}
                    </ol>
                  )}
                </details>
              );
            })}
          </section>
        )}
      </>
    );
  }

  return (
    <>
      <Header head={d.head} active="/gelisim" />
      <main>
        <div className="wrap">
          {picker}
          {body}
        </div>
      </main>
    </>
  );
}
