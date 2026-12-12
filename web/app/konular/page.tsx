import Link from "next/link";
import { redirect } from "next/navigation";
import { Header } from "@/components/Header";
import { asUser } from "@/lib/db";
import { headerInfo } from "@/lib/context";
import { requireUser } from "@/lib/session";
import { loadProgress, loadSettings, type Progress } from "@/lib/student";
import { gradeLabel, subjectGroups, subjectsFor, TRACKS, type Subject } from "@/lib/curriculum";
import { TopicNote, TopicSelect } from "./client";

const AI_LABEL: Record<string, string> = { yok: "", calisiyor: "AI: devam ediyor", bitti: "AI: öğrendi", tekrar: "AI: tekrar gerekli" };
const lessonHref = (s: Subject, t: string) => `/ogretmen?o=${s.area}&ders=${encodeURIComponent(s.id)}&konu=${encodeURIComponent(t)}`;

export const dynamic = "force-dynamic";

export default async function Konular() {
  const uid = await requireUser();
  const { head, settings, progress } = await asUser(uid, async (tx) => {
    const [head, settings, progress] = await Promise.all([headerInfo(tx, uid), loadSettings(tx, uid), loadProgress(tx, uid)]);
    return { head, settings, progress };
  });
  if (!head.student) redirect("/panel");
  const subjects = subjectsFor(settings.grade, settings.track);
  const pr = (s: string, t: string): Progress | undefined => progress.get(`${s}|${t}`);
  const st = (s: string, t: string) => pr(s, t)?.status ?? "yok";
  // Her dersten sıradaki konu: ne öğrencinin ne AI öğretmenin "bitti" dediği ilk konu.
  const nextUp = subjects
    .map((s) => ({ s, t: s.topics.find((t) => st(s.id, t) !== "bitti" && pr(s.id, t)?.ai_status !== "bitti") }))
    .filter((x): x is { s: Subject; t: string } => Boolean(x.t))
    .sort((a, b) => (pr(b.s.id, b.t)?.ai_updated_at ?? "").localeCompare(pr(a.s.id, a.t)?.ai_updated_at ?? ""))
    .slice(0, 6);
  const pct = (id: string, topics: string[]) =>
    Math.round((topics.filter((t) => ["bitti", "tekrar"].includes(st(id, t))).length / topics.length) * 100);
  const total = subjects.reduce((a, s) => a + s.topics.length, 0);
  const done = subjects.reduce((a, s) => a + s.topics.filter((t) => ["bitti", "tekrar"].includes(st(s.id, t))).length, 0);

  const group = (list: Subject[]) =>
    list.map((s) => (
        <details key={s.id} className="subj">
          <summary>
            <b>{s.name}</b>
            <div className="prog"><i style={{ width: `${pct(s.id, s.topics)}%` }} /></div>
            <span className="muted" style={{ textAlign: "right" }}>%{pct(s.id, s.topics)}</span>
          </summary>
          {s.topics.map((t) => {
            const p = pr(s.id, t);
            return (
              <div key={t} className="topic2">
                <div className="topic">
                  <span className={`st-${st(s.id, t)}`}>
                    {t}
                    {p && p.ai_status !== "yok" && <span className={`tag ai-${p.ai_status}`}>{AI_LABEL[p.ai_status]}</span>}
                  </span>
                  <span className="row" style={{ flexWrap: "nowrap" }}>
                    <Link className="btn s" href={lessonHref(s, t)}>{p?.lesson_count ? "Derse devam" : "AI ile çalış"}</Link>
                    <TopicSelect subject={s.id} topic={t} value={st(s.id, t)} />
                  </span>
                </div>
                {p?.ai_note && <p className="ai-note">AI öğretmen: {p.ai_note}</p>}
                <TopicNote subject={s.id} topic={t} value={p?.student_note ?? ""} />
              </div>
            );
          })}
        </details>
      ));

  return (
    <>
      <Header head={head} active="/konular" />
      <main>
        <div className="wrap">
          <div className="row between" style={{ marginBottom: 12 }}>
            <h2 style={{ margin: 0 }}>Konular</h2>
            <span className="muted">
              {done} / {total} konu bitti · {gradeLabel(settings.grade)}
              {settings.grade >= 11 && ` · ${TRACKS[settings.track]} alanı`}
            </span>
          </div>
          {nextUp.length > 0 && (
            <section className="card" style={{ marginBottom: 14 }}>
              <h3>Sıradaki derslerin</h3>
              <p className="muted small">AI öğretmen konuyu sırayla anlatır, birlikte örnek çözersiniz, sonunda birkaç kontrol sorusu sorar ve buraya kısa bir not bırakır.</p>
              <div className="next-lessons">
                {nextUp.map(({ s, t }) => (
                  <Link key={s.id} href={lessonHref(s, t)} className="next-lesson">
                    <span className="muted small">{s.exam} {s.name}</span>
                    <b>{t}</b>
                    <span className="small">{pr(s.id, t)?.lesson_count ? "Derse devam et →" : "Derse başla →"}</span>
                  </Link>
                ))}
              </div>
            </section>
          )}
          <div className="grid">
            {subjectGroups(subjects).map(([label, list]) => (
              <section key={label} className="card"><h3>{label === "Lise" ? "Lise dersleri" : label}</h3>{group(list)}</section>
            ))}
          </div>
          <p className="muted">Konu listesi MEB öğretim programlarına (lisede ÖSYM YKS kapsamına) göre hazırlanmış bir özettir. Sınıfını ve alanını Ayarlar sayfasından değiştirebilirsin. Sağdaki durum seninkidir; “AI:” etiketi ve notu AI öğretmenin değerlendirmesidir. Kendine yazdığın notları velin ve koçun da (izin verdiysen) görebilir.</p>
        </div>
      </main>
    </>
  );
}
