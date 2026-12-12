// Etkileşimli okul günü: haftalık plandan bugünün ders saatleri, zil, ödevler, kampüs etkinlikleri ve haftalık karne.
import Link from "next/link";
import { redirect } from "next/navigation";
import { Header } from "@/components/Header";
import { asUser } from "@/lib/db";
import { headerInfo } from "@/lib/context";
import { requireUser } from "@/lib/session";
import { ensurePlan, loadSettings } from "@/lib/student";
import { thisWeek } from "@/lib/plan";
import { SUBJECTS, subjectsFor } from "@/lib/curriculum";
import { dt } from "@/lib/money";
import { SchoolDay, type Period } from "./client";

export const dynamic = "force-dynamic";

export default async function Okul() {
  const uid = await requireUser();
  const head = await asUser(uid, (tx) => headerInfo(tx, uid));
  if (!head.student) redirect("/panel");
  const { monday, today } = thisWeek();
  const d = await asUser(uid, async (tx) => {
    const items = await ensurePlan(tx, uid);
    const s = await loadSettings(tx, uid);
    const q = <R,>(t: string, a: unknown[] = []) => tx.query<R>(t, a).then((r) => r.rows);
    const [progress, homework, events, lessons, tests, cams, days, live] = await Promise.all([
      q<{ subject_id: string; topic: string; ai_status: string; status: string }>(
        "select subject_id, topic, ai_status, status from public.topic_progress where student_id = $1",
        [uid],
      ),
      q<{ id: string; title: string; due_on: string | null }>(
        `select t.id, t.title, a.due_on::text from public.test_assignments a join public.tests t on t.id = a.test_id
         join public.class_students cs on cs.class_id = a.class_id and cs.student_id = $1
         where not exists (select 1 from public.test_attempts x where x.test_id = t.id and x.student_id = $1 and x.finished_at is not null)
         order by a.due_on nulls last limit 5`,
        [uid],
      ),
      q<{ id: string; title: string; starts_at: string }>(
        "select id, title, starts_at::text from public.campus_rooms where kind = 'etkinlik' and status = 'acik' and starts_at > now() order by starts_at limit 3",
      ),
      q<{ bitti: number; tekrar: number; toplam: number }>(
        `select count(*) filter (where ai_status = 'bitti')::int as bitti, count(*) filter (where ai_status = 'tekrar')::int as tekrar, count(*)::int as toplam
         from public.topic_progress where student_id = $1 and ai_updated_at >= $2::date`,
        [uid, monday],
      ),
      q<{ n: number; d: number; y: number }>(
        `select count(*)::int as n, coalesce(sum(correct), 0)::int as d, coalesce(sum(wrong), 0)::int as y
         from public.test_attempts where student_id = $1 and finished_at >= $2::date`,
        [uid, monday],
      ),
      q<{ n: number; m: number }>(
        `select count(*)::int as n, coalesce(round(sum(extract(epoch from (ended_at - started_at))) / 60), 0)::int as m
         from public.solve_sessions where student_id = $1 and started_at >= $2::date and ended_at is not null`,
        [uid, monday],
      ),
      q<{ day: string }>(
        `select distinct d::text as day from (
           select created_at::date as d from public.ai_usage where user_id = $1 and created_at >= $2::date
           union select finished_at::date from public.test_attempts where student_id = $1 and finished_at >= $2::date
           union select started_at::date from public.solve_sessions where student_id = $1 and started_at >= $2::date
           union select ai_updated_at::date from public.topic_progress where student_id = $1 and ai_updated_at >= $2::date) x`,
        [uid, monday],
      ),
      q<{ starts_at: string; display_name: string }>(
        `select l.starts_at::text, coalesce(p.display_name, 'Öğretmen') as display_name from public.lesson_slots l
         left join public.teacher_profiles p on p.user_id = l.teacher_id
         where l.student_id = $1 and l.starts_at::date = current_date order by l.starts_at`,
        [uid],
      ),
    ]);
    return { items, s, progress, homework, events, lessons: lessons[0], tests: tests[0], cams: cams[0], days, live };
  });

  const own = subjectsFor(d.s.grade, d.s.track);
  const lessonHref = (subjectId: string | null, topic: string | null) => {
    const s = own.find((x) => x.id === subjectId);
    if (!s) return null;
    // Plandaki konu yoksa dersin sıradaki konusu (AI'ın bitirmediği ilk konu).
    const t = topic && s.topics.includes(topic) ? topic : s.topics.find((x) => !d.progress.some((p) => p.subject_id === s.id && p.topic === x && p.ai_status === "bitti"));
    return t ? `/ders?o=${s.area}&ders=${encodeURIComponent(s.id)}&konu=${encodeURIComponent(t)}` : null;
  };
  let periods: Period[] = d.items
    .filter((i) => i.day === today)
    .slice(0, 6)
    .map((i) => {
      const sub = SUBJECTS.find((x) => x.id === i.subject_id);
      return { id: i.id, label: i.topic || i.label, subject: sub ? `${sub.exam} ${sub.name}` : null, href: lessonHref(i.subject_id, i.topic), done: i.done };
    });
  // Planda bugün ders yoksa: tekrar gereken konular ve her dersin sıradaki konusundan üç ders.
  if (!periods.length) {
    const picks = [
      ...d.progress.filter((p) => p.ai_status === "tekrar" || p.status === "tekrar").map((p) => ({ s: p.subject_id, t: p.topic })),
      ...own.map((s) => ({ s: s.id, t: s.topics.find((x) => !d.progress.some((p) => p.subject_id === s.id && p.topic === x && p.ai_status === "bitti")) ?? null })),
    ].filter((x, i, a) => x.t && a.findIndex((y) => y.s === x.s) === i);
    periods = picks.slice(0, 3).map((x, i) => {
      const sub = SUBJECTS.find((y) => y.id === x.s);
      return { id: `oneri-${i}`, label: x.t!, subject: sub ? `${sub.exam} ${sub.name}` : null, href: lessonHref(x.s, x.t), done: false };
    });
  }

  const weekItems = d.items.length;
  const weekDone = d.items.filter((i) => i.done).length;
  const activeDays = d.days.length;
  const score = (weekItems ? weekDone / weekItems : 0) * 50 + Math.min(activeDays, 5) * 6 + Math.min(d.lessons.bitti, 5) * 4;
  const verdict = score >= 70 ? "Harika bir hafta 🎉" : score >= 40 ? "İyi gidiyorsun 👍" : "Bu hafta biraz daha 💪";

  return (
    <>
      <Header head={head} active="/okul" />
      <main>
        <div className="wrap">
          <h2 style={{ margin: "0 0 4px" }}>Okul günüm</h2>
          <p className="muted" style={{ marginTop: 0 }}>
            Bugünün dersleri haftalık planından gelir. Her ders 40 dakika, aralarda 10 dakika teneffüs. Derse girince AI öğretmenin tahtada anlatır.
          </p>
          <div className="grid">
            <section className="card" style={{ gridColumn: "1 / -1" }}>
              <SchoolDay periods={periods} />
              {d.live.map((l, i) => (
                <p key={i} className="note" style={{ marginTop: 10 }}>📅 Bugün {dt(l.starts_at)} canlı özel dersin var: <b>{l.display_name}</b></p>
              ))}
              <p className="small" style={{ marginTop: 10 }}>
                Programı değiştirmek için <Link href="/plan">Haftalık plan</Link>.
              </p>
            </section>

            <section className="card">
              <h3>Ödevlerim</h3>
              {d.homework.length ? (
                d.homework.map((h) => (
                  <div key={h.id} className="line">
                    <span>{h.title}{h.due_on && <span className="muted small"> · son gün {new Date(`${h.due_on}T12:00:00`).toLocaleDateString("tr-TR")}</span>}</span>
                    <Link className="btn s p" href={`/test/${h.id}`}>Çöz</Link>
                  </div>
                ))
              ) : (
                <p className="empty">Bekleyen ödev yok.</p>
              )}
              <h3 style={{ marginTop: 14 }}>Kampüste yakında</h3>
              {d.events.length ? (
                d.events.map((e) => (
                  <div key={e.id} className="line">
                    <span>{e.title}<span className="muted small"> · {dt(e.starts_at)}</span></span>
                    <Link className="btn s" href={`/kampus/${e.id}`}>Bak</Link>
                  </div>
                ))
              ) : (
                <p className="empty">Yaklaşan etkinlik yok. <Link href="/kampus">Dünya kampüsü</Link></p>
              )}
            </section>

            <section className="card">
              <h3>Haftalık karnem</h3>
              <p style={{ margin: "0 0 8px", fontSize: 18 }}><b>{verdict}</b></p>
              <table>
                <tbody>
                  <tr><td>Plan</td><td className="n">{weekDone} / {weekItems} görev</td></tr>
                  <tr><td>Çalıştığın gün</td><td className="n">{activeDays} / 7</td></tr>
                  <tr><td>AI derslerinde öğrendiğin konu</td><td className="n">{d.lessons.bitti}</td></tr>
                  <tr><td>Tekrar gereken konu</td><td className="n">{d.lessons.tekrar}</td></tr>
                  <tr><td>Test</td><td className="n">{d.tests.n} test · {d.tests.d} D / {d.tests.y} Y</td></tr>
                  <tr><td>Kamerayla çözüm</td><td className="n">{d.cams.n} oturum · {d.cams.m} dk</td></tr>
                </tbody>
              </table>
              <p className="small" style={{ marginTop: 8 }}><Link href="/gelisim">Hata ve alışkanlık profilim →</Link></p>
            </section>
          </div>
        </div>
      </main>
    </>
  );
}
