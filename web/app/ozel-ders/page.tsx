import Link from "next/link";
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
  city: string; online: boolean; in_person: boolean; avg: string | null; n: number; twin: string | null; twin_lessons: number | null; min_pkg: number | null;
};
type Slot = { id: string; teacher_id: string; starts_at: string; minutes: number; mode: string; price_kurus: number; mine: boolean };

export default async function OzelDers() {
  const uid = await requireUser();
  const head = await asUser(uid, (tx) => headerInfo(tx, uid));
  if (!head.student) redirect("/ogretmenlik");
  const d = await asUser(uid, async (tx) => {
    const teachers = (
      await tx.query<Teacher>(
        `select t.user_id, t.display_name, t.headline, t.bio, t.subjects, t.hourly_kurus, t.city, t.online, t.in_person,
                r.avg::text, r.n::int, c.name as twin, c.lessons::int as twin_lessons,
                (select min(price_kurus) from public.teacher_packages p where p.teacher_id = t.user_id and p.published) as min_pkg
         from public.teacher_profiles t
         cross join lateral public.teacher_rating(t.user_id) r
         left join lateral public.twin_card(t.user_id) c on c.published
         where t.published and t.user_id <> $1 order by t.display_name`,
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
    const packs = (
      await tx.query<{ teacher_id: string; title: string; ends_at: string }>(
        `select p.teacher_id, p.title, s.ends_at::text from public.package_subscriptions s join public.teacher_packages p on p.id = s.package_id
         where s.student_id = $1 and s.ends_at > now() order by s.ends_at`,
        [uid],
      )
    ).rows;
    return { teachers, slots, packs, grade: (await loadSettings(tx, uid)).grade };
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
            Bağımsız öğretmenlerden online veya yüz yüze birebir ders al ya da aylık paketle öğretmenin dijital AI kopyasıyla çalış. Velin rezervasyonlarını görebilir. Ödeme şimdilik demo:
            rezervasyon kaydedilir, para çekilmez.
          </p>
          {d.packs.length > 0 && (
            <section className="card" style={{ marginBottom: 16 }}>
              <h3>Paketlerim</h3>
              {d.packs.map((p, i) => (
                <div key={i} className="line">
                  <span><b>{p.title}</b> · {tname(p.teacher_id)} · {new Date(p.ends_at).toLocaleDateString("tr-TR")} tarihine kadar</span>
                  <Link className="btn s p" href={`/kopya/${p.teacher_id}`}>Aç</Link>
                </div>
              ))}
            </section>
          )}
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
                  {(t.n > 0 || t.twin || t.min_pkg !== null) && (
                    <p className="small" style={{ margin: "4px 0" }}>
                      {t.n > 0 && <span>★ {t.avg} ({t.n} yorum) </span>}
                      {t.twin && <span className="tag ai-bitti">Dijital AI kopyası · {t.twin_lessons} ders</span>}
                      {t.min_pkg !== null && <span className="tag">Paket {tl(t.min_pkg)}/ay&apos;dan</span>}
                    </p>
                  )}
                  <p>{t.bio}</p>
                  <p className="small" style={{ margin: "0 0 8px" }}><Link href={`/kopya/${t.user_id}`}>Paketler, dijital kopya ve yorumlar →</Link></p>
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
