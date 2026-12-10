import Link from "next/link";
import { redirect } from "next/navigation";
import { Header } from "@/components/Header";
import { asUser } from "@/lib/db";
import { headerInfo } from "@/lib/context";
import { requireUser } from "@/lib/session";
import { EXAM_LABEL, SUBJECTS, subjectsFor } from "@/lib/curriculum";
import { loadSettings } from "@/lib/student";
import { tl } from "@/lib/money";
import { BuyButton, MiniTestForm, StartButton } from "./client";

export const dynamic = "force-dynamic";

type T = {
  id: string; title: string; description: string; kind: string; exam: string; subject_id: string | null;
  duration_min: number; price_kurus: number; seller: string | null; n: number; owned: boolean;
  attempt_id: string | null; finished: boolean; net: string | null; due_on?: string | null;
};

const TEST_COLS = `t.id, t.title, t.description, t.kind, t.exam, t.subject_id, t.duration_min, t.price_kurus,
  coalesce(public.tenant_public_name(t.tenant_id), (select display_name from public.teacher_profiles p where p.user_id = t.owner_id), 'Bağımsız öğretmen') as seller,
  public.test_question_count(t.id) as n,
  exists (select 1 from public.purchases b where b.test_id = t.id and b.buyer_id = $1 and b.status <> 'iade') as owned,
  (select a.id from public.test_attempts a where a.test_id = t.id and a.student_id = $1 order by a.started_at desc limit 1) as attempt_id,
  coalesce((select a.finished_at is not null from public.test_attempts a where a.test_id = t.id and a.student_id = $1 order by a.started_at desc limit 1), false) as finished,
  (select a.net::text from public.test_attempts a where a.test_id = t.id and a.student_id = $1 and a.finished_at is not null order by a.finished_at desc limit 1) as net`;

export default async function Testler({ searchParams }: { searchParams: Promise<{ ders?: string; konu?: string; hata?: string }> }) {
  const sp = await searchParams;
  const uid = await requireUser();
  const head = await asUser(uid, (tx) => headerInfo(tx, uid));
  if (!head.student) redirect("/panel");
  const d = await asUser(uid, async (tx) => {
    const school = (
      await tx.query<T>(
        `select ${TEST_COLS}, a.due_on::text from public.test_assignments a join public.tests t on t.id = a.test_id
         join public.class_students cs on cs.class_id = a.class_id and cs.student_id = $1 order by a.due_on nulls last`,
        [uid],
      )
    ).rows;
    const catalog = (
      await tx.query<T>(
        `select ${TEST_COLS} from public.tests t where t.published and t.kind <> 'mini' and public.test_in_catalog(t.id)
         order by t.price_kurus = 0 desc, t.created_at desc`,
        [uid],
      )
    ).rows;
    const mine = (
      await tx.query<T>(`select ${TEST_COLS} from public.tests t where t.kind = 'mini' and t.owner_id = $1 order by t.created_at desc limit 20`, [uid])
    ).rows;
    const settings = await loadSettings(tx, uid);
    return { school, catalog, mine, settings };
  });
  // Markette yalnızca öğrencinin sınıfına uygun testler görünür.
  const g = d.settings.grade;
  const own = new Set(SUBJECTS.filter((s) => s.grades.includes(g)).map((s) => s.id));
  const exams = g >= 9 ? ["TYT", "AYT", "YDT"] : g === 8 ? ["LGS"] : ["OKUL"];
  const catalog = d.catalog.filter((t) => (t.subject_id ? own.has(t.subject_id) : exams.includes(t.exam)));
  const subjects = subjectsFor(d.settings.grade, d.settings.track).map((s) => ({
    id: s.id, label: `${s.exam} ${s.name}`, topics: s.topics,
  }));
  const subjectName = (id: string | null) => {
    const s = SUBJECTS.find((x) => x.id === id);
    return s ? `${s.exam} ${s.name}` : "";
  };

  const action = (t: T) =>
    t.attempt_id && t.finished ? (
      <span className="row">
        <Link className="btn s" href={`/test/${t.attempt_id}`}>Sonuç · {Number(t.net).toFixed(2)} net</Link>
        <StartButton id={t.id} label="Tekrar çöz" />
      </span>
    ) : t.attempt_id ? (
      <Link className="btn s p" href={`/test/${t.attempt_id}`}>Devam et</Link>
    ) : (
      <StartButton id={t.id} label="Çöz" />
    );

  return (
    <>
      <Header head={head} active="/testler" />
      <main>
        <div className="wrap">
          <h2>Testler</h2>
          {sp.hata && <p className="note">Bu testi çözmek için yetkin yok. Ücretli testleri önce satın almalısın.</p>}
          <div className="grid">
            <section className="card">
              <h3>AI ile mini test</h3>
              <p className="muted small">
                AI soruları seçtiğin konudan, sınıfının MEB programına (8. sınıfta LGS, lisede YKS kapsamına) göre yazar. Sonra ikinci bir AI her soruyu cevabı
                görmeden kendisi çözer; cevabı tutmayan, birden çok doğrusu olan veya müfredat dışı soru atılır. Bu 1-2 dakika sürebilir.
              </p>
              <MiniTestForm subjects={subjects} defSubject={sp.ders} defTopic={sp.konu} />
            </section>

            <section className="card">
              <h3>Okulumun verdiği testler</h3>
              {d.school.length ? (
                d.school.map((t) => (
                  <div key={t.id} className="line">
                    <span>
                      {t.title}
                      <span className="muted small"> · {t.n} soru · {t.duration_min} dk{t.due_on ? ` · son gün ${new Date(t.due_on).toLocaleDateString("tr-TR")}` : ""}</span>
                    </span>
                    {action(t)}
                  </div>
                ))
              ) : (
                <p className="empty">Okulundan atanmış test yok.</p>
              )}
              <h3 style={{ marginTop: 14 }}>Mini testlerim</h3>
              {d.mine.length ? (
                d.mine.map((t) => (
                  <div key={t.id} className="line">
                    <span>{t.title}<span className="muted small"> · {t.n} soru</span></span>
                    {action(t)}
                  </div>
                ))
              ) : (
                <p className="empty">Henüz mini test oluşturmadın.</p>
              )}
            </section>
          </div>

          <h2 style={{ marginTop: 24 }}>Test marketi</h2>
          <p className="muted">
            Yayınevlerinin ve bağımsız öğretmenlerin hazırladığı testler. Her soru yayınlanmadan önce hazırlayan kurumun editörü veya öğretmeni tarafından onaylanır.
            Ödeme şimdilik demo: satın alma kaydedilir, kartınızdan para çekilmez.
          </p>
          <div className="grid">
            {catalog.map((t) => (
              <section key={t.id} className="card">
                <div className="row between">
                  <span className="tag">{subjectName(t.subject_id) || EXAM_LABEL[t.exam] || t.exam}</span>
                  <span className="price">{t.price_kurus ? tl(t.price_kurus) : "Ücretsiz"}</span>
                </div>
                <h3 style={{ marginTop: 8 }}>{t.title}</h3>
                <p className="muted small">{t.seller} · {t.n} soru · {t.duration_min} dk</p>
                <p>{t.description}</p>
                {t.price_kurus > 0 && !t.owned ? <BuyButton id={t.id} price={tl(t.price_kurus)} /> : action(t)}
              </section>
            ))}
            {!catalog.length && <p className="empty">Markette henüz test yok.</p>}
          </div>
        </div>
      </main>
    </>
  );
}
