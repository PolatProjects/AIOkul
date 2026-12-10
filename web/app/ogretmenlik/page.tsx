import Link from "next/link";
import { redirect } from "next/navigation";
import { Header } from "@/components/Header";
import { asUser } from "@/lib/db";
import { headerInfo } from "@/lib/context";
import { requireUser } from "@/lib/session";
import { SUBJECTS } from "@/lib/curriculum";
import { dt, tl } from "@/lib/money";
import { DeleteSlot, ProfileForm, SlotsForm } from "./client";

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
    return { p, slots };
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
            Dijital AI kopyanız (sizin anlatım tarzınızla ders veren AI) sonraki sürümde eklenecek.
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
        </div>
      </main>
    </>
  );
}
