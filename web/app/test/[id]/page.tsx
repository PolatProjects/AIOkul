import Link from "next/link";
import { notFound } from "next/navigation";
import { Header } from "@/components/Header";
import { asUser } from "@/lib/db";
import { headerInfo } from "@/lib/context";
import { requireUser } from "@/lib/session";
import { SUBJECTS } from "@/lib/curriculum";
import { Runner } from "./client";

export const dynamic = "force-dynamic";

type Q = { question_id: string; pos: number; subject_id: string; topic: string; stem: string; choices: string[]; choice: number | null; answer: number | null; explanation: string | null };

export default async function TestPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const uid = await requireUser();
  const d = await asUser(uid, async (tx) => {
    const head = await headerInfo(tx, uid);
    const a = (
      await tx.query<{ student_id: string; test_id: string; finished_at: string | null; started_at: string; correct: number; wrong: number; blank: number; net: string }>(
        "select student_id, test_id, finished_at::text, started_at::text, correct, wrong, blank, net::text from public.test_attempts where id = $1",
        [id],
      )
    ).rows[0];
    if (!a) return { head, a: null };
    const t = (
      await tx.query<{ title: string; duration_min: number; kind: string }>("select title, duration_min, kind from public.tests where id = $1", [a.test_id])
    ).rows[0];
    const qs = (await tx.query<Q>("select * from public.attempt_questions($1)", [id])).rows;
    return { head, a, t, qs };
  });
  if (!d.a) notFound();
  const { a, qs } = d;
  const title = d.t?.title ?? "Test";
  const subj = (sid: string) => SUBJECTS.find((x) => x.id === sid)?.name ?? "";

  return (
    <>
      <Header head={d.head} active="/testler" />
      <main>
        <div className="wrap" style={{ maxWidth: 820 }}>
          <p><Link href={d.head.student ? "/testler" : "/panel"}>← Geri</Link></p>
          <h2>{title}</h2>
          {!a.finished_at ? (
            a.student_id === uid ? (
              <Runner
                attemptId={id}
                startedAt={a.started_at}
                minutes={d.t?.duration_min ?? 20}
                questions={qs.map((q) => ({ id: q.question_id, stem: q.stem, choices: q.choices, topic: `${subj(q.subject_id)} · ${q.topic}` }))}
              />
            ) : (
              <p className="empty">Öğrenci bu testi henüz bitirmedi.</p>
            )
          ) : (
            <>
              <section className="card" style={{ marginBottom: 16 }}>
                <div className="row between">
                  <span><b className="badge-ok">{a.correct} doğru</b> · <b className="badge-bad">{a.wrong} yanlış</b> · {a.blank} boş</span>
                  <span className="price">{Number(a.net).toFixed(2)} net</span>
                </div>
                {a.wrong > 0 && a.student_id === uid && (
                  <p className="muted small" style={{ marginBottom: 0 }}>
                    Yanlış yaptığın konular “tekrar” olarak işaretlendi; haftalık planına ve Bugün ekranına eklenecek.
                    Yanlışının nedenini anlamak için <Link href="/ogretmen">AI öğretmene sor</Link>.
                  </p>
                )}
              </section>
              {qs.map((q, i) => (
                <div key={q.question_id} className="q card">
                  <div className="muted small">{i + 1}. soru · {subj(q.subject_id)} · {q.topic}</div>
                  <div className="stem">{q.stem}</div>
                  {q.choices.map((c, j) => (
                    <div key={j} className={`choice ${j === q.answer ? "right" : ""} ${j === q.choice && j !== q.answer ? "wrongpick" : ""}`}>
                      <span className="letter">{"ABCDE"[j]}</span>
                      <span>{c}{j === q.choice ? " ← senin cevabın" : ""}</span>
                    </div>
                  ))}
                  {q.choice === null && <p className="muted small">Boş bıraktın.</p>}
                  {q.explanation && <p className="pre"><b>Çözüm:</b> {q.explanation}</p>}
                </div>
              ))}
            </>
          )}
        </div>
      </main>
    </>
  );
}
