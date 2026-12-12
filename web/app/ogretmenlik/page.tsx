import Link from "next/link";
import { redirect } from "next/navigation";
import { Header } from "@/components/Header";
import { asUser } from "@/lib/db";
import { headerInfo } from "@/lib/context";
import { requireUser } from "@/lib/session";
import { SUBJECTS } from "@/lib/curriculum";
import { dt, tl } from "@/lib/money";
import { DeleteSlot, ProfileForm, SlotsForm } from "./client";
import { PackageForm, PackageToggle, TwinForm, TwinLessonButtons, TwinLessonMaker } from "./twin";
import { subjectName } from "@/lib/curriculum";

export const dynamic = "force-dynamic";

export default async function Ogretmenlik() {
  const uid = await requireUser();
  const head = await asUser(uid, (tx) => headerInfo(tx, uid));
  if (head.student) redirect("/ozel-ders");
  const d = await asUser(uid, async (tx) => {
    const p = (
      await tx.query<{ display_name: string; headline: string; bio: string; subjects: string[]; hourly_kurus: number; city: string; online: boolean; in_person: boolean; published: boolean }>(
        "select display_name, headline, bio, subjects, hourly_kurus, city, online, in_person, published from public.teacher_profiles where user_id = $1",
        [uid],
      )
    ).rows[0];
    const slots = (
      await tx.query<{ id: string; starts_at: string; minutes: number; mode: string; price_kurus: number; booked: boolean; student: string | null; note: string }>(
        `select id, starts_at::text, minutes, mode, price_kurus, student_id is not null as booked, public.slot_student_name(id) as student, note
         from public.lesson_slots where teacher_id = $1 and starts_at > now() - interval '1 day' order by starts_at`,
        [uid],
      )
    ).rows;
    const q = <R,>(t: string, a: unknown[] = []) => tx.query<R>(t, a).then((r) => r.rows);
    const [twinR, lessons, packages, reviews, ratingR] = await Promise.all([
      q<{ name: string; style: string; phrases: string; samples: string; rules: string; published: boolean; consent: boolean }>(
        "select name, style, phrases, samples, rules, published, consent_at is not null as consent from public.teacher_twins where teacher_id = $1",
        [uid],
      ),
      q<{ id: string; subject_id: string; topic: string; status: string; ai_review: string; created_at: string }>(
        "select id, subject_id, topic, status, ai_review, created_at::text from public.twin_lessons where teacher_id = $1 order by created_at desc",
        [uid],
      ),
      q<{ id: string; title: string; price_kurus: number; live_minutes: number; twin_access: boolean; published: boolean; videos: { title: string }[]; subs: number }>(
        `select p.id, p.title, p.price_kurus, p.live_minutes, p.twin_access, p.published, p.videos,
                (select count(*)::int from public.package_subscriptions s where s.package_id = p.id and s.ends_at > now()) as subs
         from public.teacher_packages p where p.teacher_id = $1 order by p.created_at`,
        [uid],
      ),
      q<{ id: string; rating: number; comment: string; who: string | null }>(
        "select id, rating, comment, public.reviewer_name(id) as who from public.teacher_reviews where teacher_id = $1 and not hidden order by created_at desc limit 10",
        [uid],
      ),
      q<{ avg: string | null; n: number }>("select avg::text, n::int from public.teacher_rating($1)", [uid]),
    ]);
    return { p, slots, twin: twinR[0] ?? null, lessons, packages, reviews, rating: ratingR[0] };
  });
  const booked = d.slots.filter((s) => s.booked);
  const earned = booked.reduce((a, s) => a + s.price_kurus, 0);
  return (
    <>
      <Header head={head} active="/ogretmenlik" />
      <main>
        <div className="wrap">
          <h2>Özel ders ver</h2>
          <p className="muted">
            Okula bağlı olmadan öğretmen olarak katılın: profilinizi yayınlayın, boş saatlerinizi ekleyin, öğrenciler rezervasyon yapsın.
            Kendi sorularınızdan test hazırlayıp satmak için <Link href="/banka?b=kisisel">Soru bankası</Link> sayfasını kullanın.
            Dijital AI kopyanız sizin üslubunuzla ders anlatır ve öğrencilerle çalışır; paket alan öğrencilere açılır.
          </p>
          <div className="grid">
            <section className="card">
              <h3>Profilim</h3>
              <ProfileForm
                p={d.p ?? { display_name: head.name, headline: "", bio: "", subjects: [], hourly_kurus: 0, city: "", online: true, in_person: false, published: false }}
                subjects={SUBJECTS.map((s) => ({
                  id: s.id,
                  label: s.grades[0] >= 9 ? `${s.exam} ${s.name}` : s.name,
                  group: s.grades[0] >= 9 ? "Lise (YKS)" : `${s.grades[0]}. sınıf (${s.grades[0] <= 4 ? "ilkokul" : "ortaokul"})`,
                }))}
              />
            </section>
            <section className="card">
              <h3>Ders saatleri</h3>
              {d.p ? <SlotsForm defaultPrice={(d.p.hourly_kurus / 100).toString()} /> : <p className="empty">Önce profilinizi kaydedin.</p>}
              <h3 style={{ marginTop: 16 }}>Rezervasyonlar · {booked.length} ders · {tl(earned)}</h3>
              {booked.length ? (
                booked.map((s) => (
                  <div key={s.id} className="line">
                    <span>
                      {dt(s.starts_at)} · <b>{s.student ?? "Öğrenci"}</b>
                      {s.note && <span className="muted small"> · “{s.note}”</span>}
                    </span>
                    <span className="tag">{s.mode === "online" ? "Online" : "Yüz yüze"}</span>
                  </div>
                ))
              ) : (
                <p className="empty">Henüz rezervasyon yok.</p>
              )}
              <h3 style={{ marginTop: 16 }}>Boş saatler</h3>
              {d.slots.filter((s) => !s.booked).map((s) => (
                <div key={s.id} className="line">
                  <span>{dt(s.starts_at)} · {s.minutes} dk · {tl(s.price_kurus)} · {s.mode === "online" ? "online" : "yüz yüze"}</span>
                  <DeleteSlot id={s.id} />
                </div>
              ))}
            </section>
          </div>

          <h2 style={{ marginTop: 28 }}>Dijital kopyam</h2>
          <p className="muted">
            Kopyanız, yazdığınız anlatım tarzı ve örneklerle sizin gibi anlatan bir AI öğretmendir. Her dersi önce siz önizleyip onaylarsınız;
            onaylamadığınız ders öğrenciye görünmez. Kopya, öğrencilere yapay zekâ olduğunu her zaman söyler.
          </p>
          <div className="grid">
            <section className="card">
              <h3>Kopyanın üslubu</h3>
              {d.p ? (
                <TwinForm t={d.twin ?? { name: `${d.p.display_name} (AI)`, style: "", phrases: "", samples: "", rules: "", published: false, consent: false }} />
              ) : (
                <p className="empty">Önce profilinizi kaydedin.</p>
              )}
            </section>
            <section className="card">
              <h3>Kopyanın dersleri</h3>
              {d.twin ? (
                <TwinLessonMaker
                  subjects={(d.p?.subjects ?? []).map((id) => ({ id, label: subjectName(id), topics: SUBJECTS.find((s) => s.id === id)?.topics ?? [] }))}
                />
              ) : (
                <p className="empty">Önce kopyanızı kaydedin.</p>
              )}
              {d.lessons.map((l) => (
                <div key={l.id} className="line" style={{ alignItems: "flex-start" }}>
                  <span>
                    <b>{l.topic}</b> <span className={`tag ${l.status === "yayinda" ? "ai-bitti" : "ai-calisiyor"}`}>{l.status === "yayinda" ? "yayında" : l.status === "taslak" ? "onay bekliyor" : "geri çekildi"}</span>
                    <br />
                    <span className="muted small">{subjectName(l.subject_id)} · <Link href={`/kopya/${uid}/ders/${l.id}`}>Önizle</Link></span>
                  </span>
                  <TwinLessonButtons id={l.id} status={l.status} />
                </div>
              ))}
              {d.twin && <p className="small" style={{ marginTop: 10 }}><Link href={`/kopya/${uid}`}>Kopyamla konuşarak dene →</Link></p>}
            </section>
          </div>

          <h2 style={{ marginTop: 28 }}>Paketlerim</h2>
          <p className="muted">
            Aylık paket: dijital kopyanızla sınırsız ders ve sohbet, video kütüphaneniz ve aylık canlı ders dakikası. Ödeme şimdilik demo.
            {d.rating?.n ? ` Puanınız ${d.rating.avg} (${d.rating.n} yorum).` : ""}
          </p>
          <div className="grid">
            <section className="card">
              <h3>Yeni paket</h3>
              {d.p ? <PackageForm /> : <p className="empty">Önce profilinizi kaydedin.</p>}
            </section>
            <section className="card">
              <h3>Paketler</h3>
              {d.packages.length ? d.packages.map((p) => (
                <div key={p.id} className="line">
                  <span>
                    <b>{p.title}</b> · {tl(p.price_kurus)}/ay
                    <br />
                    <span className="muted small">
                      {[p.twin_access && "dijital kopya", p.live_minutes > 0 && `${p.live_minutes} dk canlı`, p.videos.length > 0 && `${p.videos.length} video`].filter(Boolean).join(" · ")}
                      {` · ${p.subs} etkin abone`}
                    </span>
                  </span>
                  <PackageToggle id={p.id} published={p.published} />
                </div>
              )) : <p className="empty">Henüz paket yok.</p>}
              <h3 style={{ marginTop: 14 }}>Öğrenci yorumları</h3>
              {d.reviews.length ? d.reviews.map((r) => (
                <p key={r.id} style={{ margin: "0 0 6px" }}>{"★".repeat(r.rating)}{"☆".repeat(5 - r.rating)} <b>{r.who}</b> {r.comment && `· ${r.comment}`}</p>
              )) : <p className="empty">Henüz yorum yok.</p>}
            </section>
          </div>
        </div>
      </main>
    </>
  );
}
