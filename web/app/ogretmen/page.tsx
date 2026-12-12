import Link from "next/link";
import { Header } from "@/components/Header";
import { aiPage } from "@/lib/ai-page";
import { COACH, teacherName, type TeacherKey } from "@/lib/ai";
import { AREAS, areasFor, gradeLabel, subjectsFor, targetExam } from "@/lib/curriculum";
import { Chat } from "./client";
import { findLesson } from "@/lib/lesson";

export const dynamic = "force-dynamic";

const INITIALS: Record<string, string> = {
  turkce: "Tü", edebiyat: "Ed", matematik: "Ma", hayat: "Hb", fen: "Fe", fizik: "Fi", kimya: "Ki", biyoloji: "Bi",
  sosyal: "So", tarih: "Ta", cografya: "Co", felsefe: "Fl", din: "Di", ingilizce: "En", koc: "Ko",
};

function starters(key: TeacherKey, grade: number, topics: string[]): string[] {
  if (key === "koc") {
    const exam = targetExam(grade);
    return [
      "Bu hafta hangi konulara öncelik vermeliyim?",
      grade <= 4 ? "Ödevlerimi yaparken sıkılıyorum, ne yapabilirim?" : "Ders çalışırken dikkatim dağılıyor, ne yapmalıyım?",
      exam ? `${exam} için nasıl bir çalışma düzeni kurmalıyım?` : "Okuldan sonra günümü nasıl planlamalıyım?",
    ];
  }
  const [a, b] = topics;
  return [
    a ? `“${a}” konusunu bana anlatır mısın?` : "Bu dersin konularını anlatır mısın?",
    b ? `“${b}” ile ilgili bana bir soru sor.` : "Bana bir soru sor.",
    "Takıldığım bir soruyu yazacağım, adım adım yardım eder misin?",
  ];
}

export default async function Ogretmen({ searchParams }: { searchParams: Promise<{ o?: string; ders?: string; konu?: string }> }) {
  const sp = await searchParams;
  const { head, blocked, settings } = await aiPage();
  const { grade, track } = settings;
  const areas = areasFor(grade, track);
  const keys: TeacherKey[] = [...areas, "koc"];
  const active = keys.find((k) => k === sp.o) ?? null;
  const subjects = subjectsFor(grade, track);
  const lesson = active && sp.ders ? findLesson(grade, track, active, sp.ders, sp.konu) : null;
  const nextTopic = lesson ? lesson.subject.topics[lesson.subject.topics.indexOf(lesson.topic) + 1] : undefined;
  const nextHref = lesson && nextTopic
    ? `/ogretmen?o=${active}&ders=${encodeURIComponent(lesson.subject.id)}&konu=${encodeURIComponent(nextTopic)}`
    : null;
  const topicsOf = (k: TeacherKey) => subjects.filter((s) => s.area === k).flatMap((s) => s.topics);
  const subjectsOf = (k: TeacherKey) =>
    k === "koc" ? "Plan, motivasyon, sınav stratejisi" : subjects.filter((s) => s.area === k).map((s) => `${s.exam} ${s.name}`).join(", ");

  return (
    <>
      <Header head={head} active="/ogretmen" />
      <main>
        <div className="wrap">
          <div className="row between" style={{ marginBottom: 8 }}>
            <h2 style={{ margin: 0 }}>AI öğretmenlerim</h2>
            <span className="tag big">{gradeLabel(grade)}</span>
          </div>
          <p className="muted">
            Her ders için o alanda uzman bir AI öğretmenin var ve seninle {grade <= 4 ? "yaşına uygun, basit bir dille" : "sınıf seviyene uygun"} konuşur.
            Cevabı hemen vermez; önce nerede takıldığını anlar, sonra ipucuyla ilerletir. Konularını, denemelerini ve hata profilini bilir.
          </p>
          {blocked && <p className="note">{blocked}</p>}
          <div className="teachers">
            {keys.map((k) => (
              <Link key={k} href={`/ogretmen?o=${k}`} className={`teacher${k === active ? " on" : ""}`}>
                <span className={`avatar a-${k}`}>{INITIALS[k]}</span>
                <span>
                  <b>{teacherName(k)}</b>
                  <span className="muted small">{subjectsOf(k)}</span>
                </span>
              </Link>
            ))}
          </div>
          {active ? (
            <>
              <div className="row between" style={{ marginTop: 18 }}>
                <h3 style={{ margin: 0 }}>{teacherName(active)}</h3>
                {active !== "koc" && (
                  <span className="row">
                    <Link className={`btn s${lesson ? "" : " on"}`} href={`/ogretmen?o=${active}`}>Serbest soru</Link>
                    <Link className={`btn s${lesson ? " on" : ""}`} href="/konular">Müfredata göre ders</Link>
                  </span>
                )}
              </div>
              {lesson ? (
                <p className="note" style={{ marginTop: 8 }}>
                  <b>Ders: {lesson.subject.exam} {lesson.subject.name} · {lesson.topic}</b>
                  <br />
                  <span className="small">Öğretmen konuyu adım adım anlatacak, birlikte örnek çözeceksiniz ve sonunda 3 kontrol sorusu soracak. Bitince “Dersi bitir”e bas; değerlendirme Konular sayfasına not olarak düşer.</span>
                </p>
              ) : (
                <p className="muted small">Uzmanlığı: {active === "koc" ? COACH.expertise : AREAS[active].expertise}</p>
              )}
              {!blocked &&
                (lesson ? (
                  <Chat
                    key={`${active}-${lesson.subject.id}-${lesson.topic}`}
                    teacher={active}
                    starters={["Derse başlayalım."]}
                    lesson={{ subject: lesson.subject.id, topic: lesson.topic, nextHref }}
                  />
                ) : (
                  <Chat key={active} teacher={active} starters={starters(active, grade, topicsOf(active))} />
                ))}
            </>
          ) : (
            <p className="empty" style={{ marginTop: 16 }}>Konuşmak istediğin öğretmeni seç.</p>
          )}
        </div>
      </main>
    </>
  );
}
