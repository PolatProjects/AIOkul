import { redirect } from "next/navigation";
import { Header } from "@/components/Header";
import { asUser } from "@/lib/db";
import { headerInfo } from "@/lib/context";
import { requireUser } from "@/lib/session";
import { loadSettings, loadStatus } from "@/lib/student";
import { gradeLabel, subjectGroups, subjectsFor, TRACKS, type Subject } from "@/lib/curriculum";
import { TopicSelect } from "./client";

export const dynamic = "force-dynamic";

export default async function Konular() {
  const uid = await requireUser();
  const { head, settings, status } = await asUser(uid, async (tx) => ({
    head: await headerInfo(tx, uid),
    settings: await loadSettings(tx, uid),
    status: await loadStatus(tx, uid),
  }));
  if (!head.student) redirect("/panel");
  const subjects = subjectsFor(settings.grade, settings.track);
  const st = (s: string, t: string) => status.get(`${s}|${t}`) ?? "yok";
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
          {s.topics.map((t) => (
            <div key={t} className="topic">
              <span className={`st-${st(s.id, t)}`}>{t}</span>
              <TopicSelect subject={s.id} topic={t} value={st(s.id, t)} />
            </div>
          ))}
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
          <div className="grid">
            {subjectGroups(subjects).map(([label, list]) => (
              <section key={label} className="card"><h3>{label === "Lise" ? "Lise dersleri" : label}</h3>{group(list)}</section>
            ))}
          </div>
          <p className="muted">Konu listesi MEB öğretim programlarına (lisede ÖSYM YKS kapsamına) göre hazırlanmış bir özettir. Sınıfını ve alanını Ayarlar sayfasından değiştirebilirsin.</p>
        </div>
      </main>
    </>
  );
}
