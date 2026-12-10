import Link from "next/link";
import { redirect } from "next/navigation";
import { Header } from "@/components/Header";
import { asUser } from "@/lib/db";
import { headerInfo } from "@/lib/context";
import { requireUser } from "@/lib/session";
import { ensurePlan, loadSettings } from "@/lib/student";
import { thisWeek } from "@/lib/plan";
import { SUBJECTS, gradeLabel, targetExam } from "@/lib/curriculum";
import { dt } from "@/lib/money";
import { PlanCheck } from "../plan/client";

export const dynamic = "force-dynamic";

export default async function Bugun() {
  const uid = await requireUser();
  const head = await asUser(uid, (tx) => headerInfo(tx, uid));
  if (!head.student) redirect("/panel");
  const d = await asUser(uid, async (tx) => {
    const items = await ensurePlan(tx, uid);
    const s = await loadSettings(tx, uid);
    const assigned = (
      await tx.query<{ id: string; title: string; due_on: string | null; done: boolean }>(
        `select t.id, t.title, a.due_on::text,
                exists (select 1 from public.test_attempts x where x.test_id = t.id and x.student_id = $1 and x.finished_at is not null) as done
         from public.test_assignments a join public.tests t on t.id = a.test_id
         join public.class_students cs on cs.class_id = a.class_id and cs.student_id = $1
         order by a.due_on nulls last`,
        [uid],
      )
    ).rows;
    const lessons = (
      await tx.query<{ starts_at: string; display_name: string; mode: string }>(
        `select l.starts_at::text, coalesce(p.display_name, 'Öğretmen') as display_name, l.mode
         from public.lesson_slots l left join public.teacher_profiles p on p.user_id = l.teacher_id
         where l.student_id = $1 and l.starts_at > now() order by l.starts_at limit 3`,
        [uid],
      )
    ).rows;
    const last = (
      await tx.query<{ id: string; title: string; correct: number; wrong: number; net: string }>(
        `select a.id, t.title, a.correct, a.wrong, a.net::text from public.test_attempts a
         join public.tests t on t.id = a.test_id where a.student_id = $1 and a.finished_at is not null
         order by a.finished_at desc limit 3`,
        [uid],
      )
    ).rows;
    const repeat = (
      await tx.query<{ subject_id: string; topic: string }>(
        "select subject_id, topic from public.topic_progress where student_id = $1 and status = 'tekrar' order by updated_at desc limit 5",
        [uid],
      )
    ).rows;
    return { items, s, assigned, lessons, last, repeat };
  });
  const { today } = thisWeek();
  const todays = d.items.filter((i) => i.day === today);
  const exam = targetExam(d.s.grade);
  const days = Math.max(0, Math.round((new Date(`${d.s.exam_date}T00:00:00`).getTime() - new Date().setHours(0, 0, 0, 0)) / 864e5));
  const sub = (id: string | null) => SUBJECTS.find((x) => x.id === id);
  const subLabel = (id: string | null) => {
    const s = sub(id);
    return s ? `${s.exam} ${s.name}` : null;
  };
  const pending = d.assigned.filter((a) => !a.done);
  return (
    <>
      <Header head={head} active="/bugun" />
      <main>
        <div className="wrap">
          <div className="row between" style={{ marginBottom: 14 }}>
            <h2 style={{ margin: 0 }}>Bugün</h2>
            {exam ? (
              <span className="tag big">{exam}&apos;ye {days.toLocaleString("tr-TR")} gün</span>
            ) : (
              <span className="tag big">{gradeLabel(d.s.grade)}</span>
            )}
          </div>
          <div className="grid">
            <section className="card">
              <h3>Bugünün görevleri</h3>
              {todays.length ? (
                todays.map((it) => <PlanCheck key={it.id} id={it.id} label={it.label} done={it.done} tag={subLabel(it.subject_id)} />)
              ) : (
                <p className="empty">
                  Bugün için görev yok. <Link href="/plan">Haftalık plana</Link> bak.
                </p>
              )}
            </section>
            <section className="card">
              <h3>Okulumun verdiği testler</h3>
              {pending.length ? (
                pending.map((a) => (
                  <div key={a.id} className="line">
                    <span>
                      {a.title}
                      {a.due_on && <span className="muted small"> · son gün {new Date(a.due_on).toLocaleDateString("tr-TR")}</span>}
                    </span>
                    <Link className="btn s" href="/testler">Çöz</Link>
                  </div>
                ))
              ) : (
                <p className="empty">Bekleyen test yok.</p>
              )}
              <h3 style={{ marginTop: 14 }}>Tekrar etmen gereken konular</h3>
              {d.repeat.length ? (
                d.repeat.map((r) => (
                  <div key={r.subject_id + r.topic} className="line">
                    <span>{sub(r.subject_id)?.name} · {r.topic}</span>
                    <Link className="btn s" href={`/testler?ders=${r.subject_id}&konu=${encodeURIComponent(r.topic)}`}>Mini test</Link>
                  </div>
                ))
              ) : (
                <p className="empty">Şimdilik yok. Testlerde yanlış yaptığın konular buraya düşer.</p>
              )}
            </section>
            <section className="card">
              <h3>Yaklaşan özel derslerim</h3>
              {d.lessons.length ? (
                d.lessons.map((l, i) => (
                  <div key={i} className="line">
                    <span>{dt(l.starts_at)} · {l.display_name}</span>
                    <span className="tag">{l.mode === "online" ? "Online" : "Yüz yüze"}</span>
                  </div>
                ))
              ) : (
                <p className="empty">
                  Planlanmış ders yok. <Link href="/ozel-ders">Öğretmen bul</Link>
                </p>
              )}
              <h3 style={{ marginTop: 14 }}>Son testlerim</h3>
              {d.last.length ? (
                d.last.map((t) => (
                  <div key={t.id} className="line">
                    <Link href={`/test/${t.id}`}>{t.title}</Link>
                    <span className="n">{t.correct} D · {t.wrong} Y · <b>{Number(t.net).toFixed(2)} net</b></span>
                  </div>
                ))
              ) : (
                <p className="empty">Henüz test çözmedin.</p>
              )}
            </section>
            <section className="card">
              <h3>Hızlı başla</h3>
              <div className="stack">
                <Link className="btn p" href="/testler">AI ile mini test oluştur</Link>
                <Link className="btn" href="/ogretmen">Ders öğretmenlerime soru sor</Link>
                <Link className="btn" href="/cozum">Çözümümün fotoğrafını göster</Link>
              </div>
            </section>
          </div>
        </div>
      </main>
    </>
  );
}
