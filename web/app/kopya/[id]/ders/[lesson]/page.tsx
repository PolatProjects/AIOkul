// Dijital kopyanın tahtalı dersi. Yalnızca paketi olan öğrenci (yayındaki dersler) ve öğretmenin kendisi (önizleme) görür.
import Link from "next/link";
import { notFound } from "next/navigation";
import { Header } from "@/components/Header";
import { asUser } from "@/lib/db";
import { headerInfo } from "@/lib/context";
import { requireUser } from "@/lib/session";
import { SUBJECTS, subjectName } from "@/lib/curriculum";
import type { PlanContent } from "@/lib/lesson-plan";
import { Player } from "../../../../ders/client";

export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function KopyaDers({ params }: { params: Promise<{ id: string; lesson: string }> }) {
  const { id, lesson } = await params;
  if (!UUID.test(id) || !UUID.test(lesson)) notFound();
  const uid = await requireUser();
  const d = await asUser(uid, async (tx) => {
    const head = await headerInfo(tx, uid);
    // RLS: paketsiz öğrenci ve yayında olmayan ders burada boş döner.
    const l = (
      await tx.query<{ subject_id: string; topic: string; content: PlanContent; status: string }>(
        "select subject_id, topic, content, status from public.twin_lessons where id = $1 and teacher_id = $2",
        [lesson, id],
      )
    ).rows[0];
    const card = (await tx.query<{ name: string }>("select name from public.twin_card($1)", [id])).rows[0];
    return { head, l, name: card?.name ?? "Dijital kopya" };
  });
  const subject = d.l ? SUBJECTS.find((s) => s.id === d.l.subject_id) : null;

  return (
    <>
      <Header head={d.head} active={d.head.student ? "/ozel-ders" : "/ogretmenlik"} />
      <main>
        <div className="wrap">
          {!d.l || !subject ? (
            <section className="card">
              <h2>Bu derse erişimin yok</h2>
              <p className="empty">Ders yayından kaldırılmış olabilir ya da bu öğretmenin paketini henüz almadın.</p>
              <Link className="btn s" href={`/kopya/${id}`}>Öğretmenin sayfası</Link>
            </section>
          ) : (
            <>
              <div className="row between" style={{ marginBottom: 8 }}>
                <div>
                  <span className="muted small">{subjectName(subject.id)} · {d.name}{d.l.status !== "yayinda" ? " · önizleme (öğrencilere kapalı)" : ""}</span>
                  <h2 style={{ margin: 0 }}>{d.l.topic}</h2>
                </div>
                <Link className="btn s" href={`/kopya/${id}`}>Geri</Link>
              </div>
              <Player teacher={subject.area} subject={subject.id} topic={d.l.topic} content={d.l.content} nextHref={null} twin={id} />
            </>
          )}
        </div>
      </main>
    </>
  );
}
