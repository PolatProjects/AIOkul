import { redirect } from "next/navigation";
import { Header } from "@/components/Header";
import { asUser } from "@/lib/db";
import { headerInfo } from "@/lib/context";
import { requireUser } from "@/lib/session";
import { loadSettings } from "@/lib/student";
import { ERROR_LABEL, GATE_TEXT, aiGate } from "@/lib/ai";
import { subjectName, subjectsFor } from "@/lib/curriculum";
import { dt } from "@/lib/money";
import { CameraTeacher } from "./client";

export const dynamic = "force-dynamic";

export default async function Kamera() {
  const uid = await requireUser();
  const d = await asUser(uid, async (tx) => {
    const head = await headerInfo(tx, uid);
    const settings = await loadSettings(tx, uid);
    const gate = (await aiGate(tx, uid, { studentOnly: true, camera: true })).gate;
    const past = (
      await tx.query<{ id: string; subject_id: string | null; topic: string | null; ended_at: string; summary: string | null }>(
        `select id, subject_id, topic, ended_at::text, summary from public.solve_sessions
         where student_id = $1 and source = 'kamera' and ended_at is not null order by ended_at desc limit 5`,
        [uid],
      )
    ).rows;
    const errs = (
      await tx.query<{ error_type: string; c: number }>(
        `select e.error_type, count(*)::int as c from public.error_events e join public.solve_sessions s on s.id = e.session_id
         where e.student_id = $1 and s.source = 'kamera' group by 1 order by 2 desc`,
        [uid],
      )
    ).rows;
    return { head, settings, gate, past, errs };
  });
  if (!d.head.student) redirect("/panel");
  const subjects = subjectsFor(d.settings.grade, d.settings.track).map((s) => ({ id: s.id, label: `${s.exam} ${s.name}` }));

  return (
    <>
      <Header head={d.head} active="/kamera" />
      <main>
        <div className="wrap">
          <h2>Canlı kamera</h2>
          <p className="muted">
            Telefonunu veya kameranı defterine çevir ve soruyu kâğıtta çöz. AI öğretmen çözümünü izler; doğru gittiğin sürece seni bölmez,
            bir hata görünce hemen sesli ve yazılı uyarır ama cevabı söylemez, düşündürür. Görüntü hiçbir yere kaydedilmez; oturum bitince
            yalnızca adımlar, hata türleri ve süre hata profiline eklenir.
          </p>
          {d.gate !== "ok" ? <p className="note">{GATE_TEXT[d.gate as Exclude<typeof d.gate, "ok">]}</p> : <CameraTeacher subjects={subjects} />}
          {(d.past.length > 0 || d.errs.length > 0) && (
            <div className="grid" style={{ marginTop: 16 }}>
              <section className="card">
                <h3>Son kamera oturumlarım</h3>
                {d.past.map((p) => (
                  <div key={p.id} className="line">
                    <span>
                      {p.subject_id ? subjectName(p.subject_id) : "Ders belirsiz"}{p.topic ? ` · ${p.topic}` : ""}
                      <span className="muted small"> · {p.summary}</span>
                    </span>
                    <span className="muted small">{dt(p.ended_at)}</span>
                  </div>
                ))}
              </section>
              {d.errs.length > 0 && (
                <section className="card">
                  <h3>Kamerada en sık yaptığım hatalar</h3>
                  {d.errs.map((e) => (
                    <div key={e.error_type} className="line">
                      <span>{ERROR_LABEL[e.error_type] ?? e.error_type}</span>
                      <b className="n">{e.c}</b>
                    </div>
                  ))}
                </section>
              )}
            </div>
          )}
        </div>
      </main>
    </>
  );
}
