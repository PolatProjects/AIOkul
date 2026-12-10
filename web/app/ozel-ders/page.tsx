import { redirect } from "next/navigation";
import { Header } from "@/components/Header";
import { asUser } from "@/lib/db";
import { headerInfo } from "@/lib/context";
import { requireUser } from "@/lib/session";
import { SUBJECTS } from "@/lib/curriculum";
import { loadSettings } from "@/lib/student";
import { dt, tl } from "@/lib/money";
import { SlotButton } from "./client";

export const dynamic = "force-dynamic";

type Teacher = {
  user_id: string; display_name: string; headline: string; bio: string; subjects: string[]; hourly_kurus: number;
  city: string; online: boolean; in_person: boolean;
};
type Slot = { id: string; teacher_id: string; starts_at: string; minutes: number; mode: string; price_kurus: number; mine: boolean };

export default async function OzelDers() {
  const uid = await requireUser();
  const head = await asUser(uid, (tx) => headerInfo(tx, uid));
  if (!head.student) redirect("/ogretmenlik");
  const d = await asUser(uid, async (tx) => {
    const teachers = (
      await tx.query<Teacher>(
        "select user_id, display_name, headline, bio, subjects, hourly_kurus, city, online, in_person from public.teacher_profiles where published and user_id <> $1 order by display_name",
        [uid],
      )
    ).rows;
    const slots = (
      await tx.query<Slot>(
        `select id, teacher_id, starts_at::text, minutes, mode, price_kurus, coalesce(student_id = $1, false) as mine
         from public.lesson_slots where starts_at > now() and (student_id is null or student_id = $1) order by starts_at`,
        [uid],
      )
    ).rows;
    return { teachers, slots, grade: (await loadSettings(tx, uid)).grade };
  });
  // Öğrencinin sınıfının derslerini veren öğretmenler önce gelir.
  const ownIds = new Set(SUBJECTS.filter((s) => s.grades.includes(d.grade)).map((s) => s.id));
  const fit = (t: Teacher) => t.subjects.filter((s) => ownIds.has(s)).length;
  d.teachers.sort((a, b) => Number(fit(b) > 0) - Number(fit(a) > 0));
  const sname = (id: string) => {
    const s = SUBJECTS.find((x) => x.id === id);
    return s ? `${s.exam} ${s.name}` : id;
  };
  const mine = d.slots.filter((s) => s.mine);
  const tname = (id: string) => d.teachers.find((t) => t.user_id === id)?.display_name ?? "Öğretmen";

  return (
    <>
      <Header head={head} active="/ozel-ders" />
      <main>
        <div className="wrap">
          <h2>Özel ders</h2>
          <p className="muted">
            Bağımsız öğretmenlerden online veya yüz yüze birebir ders al. Velin rezervasyonlarını görebilir. Ödeme şimdilik demo:
            rezervasyon kaydedilir, para çekilmez.
          </p>
          {mine.length > 0 && (
            <section className="card" style={{ marginBottom: 16 }}>
              <h3>Derslerim</h3>
              {mine.map((s) => (
                <div key={s.id} className="line">
                  <span>{dt(s.starts_at)} · {s.minutes} dk · {tname(s.teacher_id)}</span>
                  <span className="tag">{s.mode === "online" ? "Online" : "Yüz yüze"}</span>
                </div>
              ))}
            </section>
          )}
          <div className="grid">
            {d.teachers.map((t) => {
              const free = d.slots.filter((s) => s.teacher_id === t.user_id && !s.mine).slice(0, 8);
              return (
                <section key={t.user_id} className="card">
                  <div className="row between">
                    <h3 style={{ margin: 0 }}>{t.display_name}</h3>
                    <span className="price">{tl(t.hourly_kurus)}<span className="muted small"> / saat</span></span>
                  </div>
                  <p className="muted small" style={{ margin: "4px 0" }}>
                    {t.headline}
                    {t.city ? ` · ${t.city}` : ""} · {[t.online && "online", t.in_person && "yüz yüze"].filter(Boolean).join(", ")}
                  </p>
                  <p>{t.bio}</p>
                  <div className="row" style={{ flexWrap: "wrap", gap: 6 }}>
                    {t.subjects.map((s) => (
                      <span key={s} className="tag">{sname(s)}</span>
                    ))}
                  </div>
                  <h3 style={{ marginTop: 12 }}>Boş saatler</h3>
                  {free.length ? (
                    <div className="slots">
                      {free.map((s) => (
                        <SlotButton
                          key={s.id}
                          id={s.id}
                          label={`${dt(s.starts_at)}${s.mode === "yuz_yuze" ? " · yüz yüze" : ""}`}
                          detail={`${tl(s.price_kurus)} · ${s.minutes} dk · ${s.mode === "online" ? "online" : "yüz yüze"}`}
                        />
                      ))}
                    </div>
                  ) : (
                    <p className="empty">Şu an boş saat yok.</p>
                  )}
                </section>
              );
            })}
            {!d.teachers.length && <p className="empty">Henüz yayında öğretmen yok.</p>}
          </div>
        </div>
      </main>
    </>
  );
}
