import Link from "next/link";
import { redirect } from "next/navigation";
import { Header } from "@/components/Header";
import { aiPage } from "@/lib/ai-page";
import { asUser } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { teacherName } from "@/lib/ai";
import { findLesson } from "@/lib/lesson";
import { latestPlan } from "@/lib/lesson-plan";
import { Player, Prepare } from "./client";

export const dynamic = "force-dynamic";

export default async function Ders({ searchParams }: { searchParams: Promise<{ o?: string; ders?: string; konu?: string }> }) {
  const sp = await searchParams;
  const uid = await requireUser();
  const { head, blocked, settings } = await aiPage();
  const lesson = findLesson(settings.grade, settings.track, String(sp.o ?? ""), sp.ders, sp.konu);
  if (!lesson) redirect("/konular");
  const teacher = lesson.subject.area;
  const { plan, state } = await asUser(uid, async (tx) => {
    const plan = await latestPlan(tx, lesson.subject.id, lesson.topic);
    const state = plan ? (await tx.query<{ s: string }>("select public.lesson_state($1) as s", [plan.id])).rows[0].s : null;
    return { plan, state };
  });
  const q = (t: string) => `o=${teacher}&ders=${encodeURIComponent(lesson.subject.id)}&konu=${encodeURIComponent(t)}`;
  const next = lesson.subject.topics[lesson.subject.topics.indexOf(lesson.topic) + 1];

  return (
    <>
      <Header head={head} active="/konular" />
      <main>
        <div className="wrap">
          <div className="row between" style={{ marginBottom: 8 }}>
            <div>
              <span className="muted small">{lesson.subject.exam} {lesson.subject.name} · {teacherName(teacher)}</span>
              <h2 style={{ margin: 0 }}>{lesson.topic}</h2>
            </div>
            <span className="row">
              <Link className="btn s" href="/konular">Konular</Link>
              <Link className="btn s" href={`/ogretmen?${q(lesson.topic)}`}>Sohbetle çalış</Link>
            </span>
          </div>
          {blocked ? (
            <p className="note">{blocked}</p>
          ) : !plan ? (
            <Prepare teacher={teacher} subject={lesson.subject.id} topic={lesson.topic} />
          ) : state === "onay_bekliyor" ? (
            <p className="note">Bu dersin anlatımı hazır ama okulun, anlatımların öğretmen onayından geçmesini istiyor. Öğretmenin onayladığında burada açılacak. O zamana kadar “Sohbetle çalış” ile bu konuyu çalışabilirsin.</p>
          ) : state === "reddedildi" ? (
            <p className="note">Bu dersin anlatımı öğretmen tarafından düzeltilmek üzere geri çevrildi. Yeni anlatım hazırlanana kadar “Sohbetle çalış” ile bu konuyu çalışabilirsin.</p>
          ) : (
            <Player
              teacher={teacher}
              subject={lesson.subject.id}
              topic={lesson.topic}
              content={plan.content}
              nextHref={next ? `/ders?${q(next)}` : null}
            />
          )}
        </div>
      </main>
    </>
  );
}
