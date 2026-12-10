import Link from "next/link";
import { redirect } from "next/navigation";
import { Header } from "@/components/Header";
import { asUser } from "@/lib/db";
import { headerInfo } from "@/lib/context";
import { requireUser } from "@/lib/session";
import { EXAM_LABEL, SUBJECTS, choiceCount } from "@/lib/curriculum";
import { tl } from "@/lib/money";
import { AddQuestionForm, AssignForm, CreateTestForm, PublishButton, QuestionActions, SuggestForm } from "./client";

export const dynamic = "force-dynamic";

type Q = {
  id: string; subject_id: string; topic: string; stem: string; choices: string[]; answer: number; explanation: string;
  difficulty: number; source: string; status: string; review: { verdict: string; issues: string } | null; approver: string | null;
};
type T = {
  id: string; title: string; kind: string; exam: string; duration_min: number; price_kurus: number; published: boolean;
  n: number; sold: number; earned: number; classes: string | null;
};

const STATUS: Record<string, [string, string]> = {
  taslak: ["Taslak", "badge-warn"], inceleme: ["Onay bekliyor", "badge-warn"], onayli: ["Onaylı", "badge-ok"], reddedildi: ["Reddedildi", "badge-bad"],
};
const TABS = [["sorular", "Sorular"], ["ekle", "Soru ekle"], ["ai", "AI ile soru öner"], ["testler", "Testler"]] as const;

export default async function Banka({ searchParams }: { searchParams: Promise<{ b?: string; sekme?: string; durum?: string }> }) {
  const sp = await searchParams;
  const uid = await requireUser();
  const head = await asUser(uid, (tx) => headerInfo(tx, uid));
  if (head.student) redirect("/bugun");

  const banks = await asUser(uid, async (tx) => {
    const t = (
      await tx.query<{ id: string; name: string; kind: string }>(
        `select distinct t.id, t.name, t.kind from public.memberships m join public.tenants t on t.id = m.tenant_id
         where m.user_id = $1 and m.active and m.role in ('okul_yoneticisi', 'ogretmen', 'sinif_ogretmeni', 'yayin_editoru') order by t.name`,
        [uid],
      )
    ).rows;
    return [...t.map((x) => ({ id: x.id, name: x.name, kind: x.kind })), { id: "kisisel", name: "Kişisel bankam (bağımsız öğretmen)", kind: "kisisel" }];
  });
  const bank = banks.find((b) => b.id === sp.b) ?? banks[0];
  const tab = TABS.some(([k]) => k === sp.sekme) ? sp.sekme! : "sorular";
  const own: [string | null, string | null] = bank.id === "kisisel" ? [null, uid] : [bank.id, null];

  const d = await asUser(uid, async (tx) => {
    const qs = (
      await tx.query<Q>(
        `select q.id, q.subject_id, q.topic, q.stem, q.choices, q.answer, q.explanation, q.difficulty, q.source, q.status, q.review,
                (select full_name from public.profiles p where p.id = q.approved_by) as approver
         from public.questions q where q.tenant_id is not distinct from $1 and q.owner_id is not distinct from $2
         order by case q.status when 'inceleme' then 0 when 'taslak' then 1 when 'onayli' then 2 else 3 end, q.created_at desc`,
        own,
      )
    ).rows;
    const tests = (
      await tx.query<T>(
        `select t.id, t.title, t.kind, t.exam, t.duration_min, t.price_kurus, t.published, public.test_question_count(t.id) as n,
                (select n from public.test_sales(t.id))::int as sold, (select total_kurus from public.test_sales(t.id))::int as earned,
                (select string_agg(k.name, ', ') from public.test_assignments a join public.classes k on k.id = a.class_id where a.test_id = t.id) as classes
         from public.tests t where t.tenant_id is not distinct from $1 and t.owner_id is not distinct from $2 and t.kind <> 'mini'
         order by t.created_at desc`,
        own,
      )
    ).rows;
    const classes = own[0]
      ? (await tx.query<{ id: string; name: string }>("select id, name from public.classes where tenant_id = $1 order by name", [own[0]])).rows
      : [];
    return { qs, tests, classes };
  });

  // Lise (YKS) dersleri önce, sonra sınıflar büyükten küçüğe.
  const order = (s: (typeof SUBJECTS)[number]) => (s.grades[0] >= 9 ? 100 : s.grades[0]);
  const subjects = [...SUBJECTS]
    .sort((a, b) => order(b) - order(a))
    .map((s) => ({
      id: s.id, label: `${s.exam} ${s.name}`, topics: s.topics, n: choiceCount(s.id),
      group: s.grades[0] >= 9 ? "Lise (YKS)" : `${s.grades[0]}. sınıf${s.grades[0] === 8 ? " (LGS)" : ""}`,
    }));
  const sname = (id: string) => {
    const s = SUBJECTS.find((x) => x.id === id);
    return s ? `${s.exam} ${s.name}` : id;
  };
  const filtered = sp.durum ? d.qs.filter((q) => q.status === sp.durum) : d.qs;
  const approved = d.qs.filter((q) => q.status === "onayli");
  const waiting = d.qs.filter((q) => q.status === "inceleme" || q.status === "taslak").length;
  const href = (o: Record<string, string>) => `/banka?${new URLSearchParams({ b: bank.id, sekme: tab, ...o })}`;

  return (
    <>
      <Header head={head} active="/banka" />
      <main>
        <div className="wrap">
          <div className="row between">
            <h2 style={{ margin: 0 }}>Soru bankası ve testler</h2>
            {banks.length > 1 && (
              <div className="tabs" style={{ margin: 0 }}>
                {banks.map((b) => (
                  <Link key={b.id} href={`/banka?b=${b.id}`} aria-current={b.id === bank.id ? "page" : undefined}>{b.name}</Link>
                ))}
              </div>
            )}
          </div>
          <p className="muted">
            {bank.kind === "okul"
              ? "Okulunuzun bütün sınav ve testlerinin soruları burada. Öğretmenler soru ekler veya AI'dan önerir; onaylanan sorularla test oluşturup şubelere atarsınız."
              : bank.kind === "yayinevi"
                ? "Yayınevinizin soru bankası. Onaylanan sorulardan test oluşturup fiyat vererek markette satışa çıkarırsınız."
                : "Bağımsız öğretmen olarak kendi sorularınızı yazıp ücretli veya ücretsiz test olarak markette yayınlayabilirsiniz."}{" "}
            Bir test, içindeki bütün sorular onaylanmadan yayınlanamaz.
          </p>
          <div className="tabs">
            {TABS.map(([k, label]) => (
              <Link key={k} href={`/banka?b=${bank.id}&sekme=${k}`} aria-current={tab === k ? "page" : undefined}>
                {label}{k === "sorular" && waiting ? ` (${waiting} onay bekliyor)` : ""}
              </Link>
            ))}
          </div>

          {tab === "sorular" && (
            <>
              <div className="tabs">
                {[["", "Hepsi"], ["inceleme", "Onay bekleyen"], ["taslak", "Taslak"], ["onayli", "Onaylı"], ["reddedildi", "Reddedilen"]].map(([k, l]) => (
                  <Link key={k} href={href(k ? { durum: k } : {})} aria-current={(sp.durum ?? "") === k ? "page" : undefined}>{l}</Link>
                ))}
              </div>
              {!filtered.length && <p className="empty">Bu listede soru yok.</p>}
              {filtered.map((q) => (
                <div key={q.id} className="qitem">
                  <div className="row between">
                    <span className="muted small">
                      {sname(q.subject_id)} · {q.topic} · {["", "kolay", "orta", "zor"][q.difficulty]} · {q.source === "ai" ? "AI önerisi" : "elle"}
                    </span>
                    <span className={STATUS[q.status]?.[1]}>{STATUS[q.status]?.[0]}{q.approver ? ` · ${q.approver}` : ""}</span>
                  </div>
                  <div className="stem" style={{ fontWeight: 600, margin: "6px 0", whiteSpace: "pre-wrap" }}>{q.stem}</div>
                  <ol type="A" style={{ margin: "0 0 6px 20px", padding: 0 }}>
                    {q.choices.map((c, j) => (
                      <li key={j} className={j === q.answer ? "badge-ok" : ""}>{c}</li>
                    ))}
                  </ol>
                  {q.explanation && <p className="muted small pre">Çözüm: {q.explanation}</p>}
                  {q.review && (
                    <p className="small">
                      AI denetimi: <b className={q.review.verdict === "gecti" ? "badge-ok" : "badge-bad"}>{q.review.verdict === "gecti" ? "geçti" : "kaldı"}</b>
                      {q.review.issues ? ` · ${q.review.issues}` : ""}
                    </p>
                  )}
                  <QuestionActions id={q.id} status={q.status} />
                </div>
              ))}
            </>
          )}

          {tab === "ekle" && (
            <section className="card" style={{ maxWidth: 760 }}>
              <AddQuestionForm bank={bank.id} subjects={subjects} />
            </section>
          )}

          {tab === "ai" && (
            <section className="card" style={{ maxWidth: 760 }}>
              <p className="muted small">
                AI soruları konunun sınıf seviyesine ve MEB programına (8. sınıfta LGS, lisede ÖSYM YKS kapsamına) göre yazar. İkinci bir AI her soruyu cevap anahtarını görmeden çözer;
                cevabı tutmayan, birden fazla doğrusu olan, müfredat dışı veya seviyesi uymayan sorular atılır. Kalanlar “Onay bekliyor”
                olarak bankaya düşer; bir öğretmen veya editör okuyup onaylamadan teste giremez.
              </p>
              <SuggestForm bank={bank.id} subjects={subjects} />
            </section>
          )}

          {tab === "testler" && (
            <div className="grid">
              <section className="card">
                <h3>Testler</h3>
                {!d.tests.length && <p className="empty">Henüz test yok.</p>}
                {d.tests.map((t) => (
                  <div key={t.id} className="qitem">
                    <div className="row between">
                      <b>{t.title}</b>
                      <span className={t.published ? "badge-ok" : "badge-warn"}>{t.published ? "Yayında" : "Taslak"}</span>
                    </div>
                    <p className="muted small" style={{ margin: "4px 0" }}>
                      {EXAM_LABEL[t.exam] ?? t.exam} · {t.n} soru · {t.duration_min} dk
                      {bank.kind !== "okul" && <> · {t.price_kurus ? tl(t.price_kurus) : "ücretsiz"} · {t.sold} satış · kazanç {tl(t.earned)}</>}
                      {t.classes && <> · atandığı şubeler: {t.classes}</>}
                    </p>
                    <div className="row">
                      <PublishButton id={t.id} published={t.published} />
                      {bank.kind === "okul" && t.published && d.classes.length > 0 && <AssignForm test={t.id} classes={d.classes} />}
                    </div>
                  </div>
                ))}
              </section>
              <section className="card">
                <h3>Yeni test</h3>
                <CreateTestForm
                  bank={bank.id}
                  paid={bank.kind !== "okul"}
                  subjects={subjects.map((s) => ({ id: s.id, label: s.label }))}
                  questions={approved.map((q) => ({ id: q.id, label: `${sname(q.subject_id)} · ${q.topic} — ${q.stem.slice(0, 90)}${q.stem.length > 90 ? "…" : ""}` }))}
                />
              </section>
            </div>
          )}
        </div>
      </main>
    </>
  );
}
